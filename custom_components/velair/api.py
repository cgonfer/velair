"""WebSocket API for Velair."""

from __future__ import annotations

from copy import deepcopy
from contextlib import nullcontext
from datetime import UTC, datetime
import json
import logging
import math
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.const import ATTR_ENTITY_ID
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.util import dt as dt_util

from .const import (
    ACTION_OPTIONS,
    ACTION_SET_TEMPERATURE,
    ATTR_BLOCKS,
    ATTR_ACTION,
    ATTR_FAN_MODE,
    ATTR_HVAC_MODE,
    ATTR_HUMIDITY,
    ATTR_KEY,
    ATTR_NAME,
    ATTR_PROFILE_ID,
    ATTR_PRESET_MODE,
    ATTR_SOURCE_WEEKDAY,
    ATTR_SWING_HORIZONTAL_MODE,
    ATTR_SWING_MODE,
    ATTR_TARGET_TEMP_HIGH,
    ATTR_TARGET_TEMP_LOW,
    ATTR_TARGET_WEEKDAYS,
    ATTR_TEMPERATURE,
    ATTR_WEEKDAY,
    CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP,
    DIAGNOSTIC_HISTORY_CATEGORIES,
    DOMAIN,
    HVAC_MODE_OPTIONS,
    SIGNAL_SCHEDULER_UPDATED,
    SIGNAL_COMFORT_UPDATED,
    SIGNAL_OPERATION_UPDATED,
    SIGNAL_DIAGNOSTICS_UPDATED,
    EXTERNAL_CHANGE_POLICY_OPTIONS,
    ZONE_PAUSE_ACTION_OPTIONS,
    ZONE_PAUSE_ACTION_TURN_OFF_ONCE,
)
from .config_helpers import (
    get_configured_climate_entities,
    should_apply_active_schedule_on_startup,
)
from .external_execution.models import ExternalScheduleRequiredError
from .preconditioning_evaluation import last_evaluation
from .models import (
    DEFAULT_COMFORT_TEMPERATURE_MAX,
    DEFAULT_COMFORT_TEMPERATURE_MIN,
    DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD,
    DEFAULT_MAX_TEMPERATURE,
    DEFAULT_MIN_TEMPERATURE,
    DEFAULT_PRECONDITIONING_FALLBACK_MINUTES_PER_DEGREE,
    DEFAULT_PRECONDITIONING_MINIMUM_DELTA,
    DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND,
    DEFAULT_ROOM_SENSOR_ASSIST_MAX_DELTA,
    ENTITY_NAME_DISPLAY_OPTIONS,
    WEEKDAYS,
    ClimateEvent,
    MIN_PRECONDITIONING_COMPLETE_SAMPLES,
    is_room_sensor_assist_deadband_step_aligned,
    normalize_comfort_data,
    normalize_panel_settings,
    normalize_preconditioning_data,
    validate_preconditioning_dependencies,
    validate_equipment_shutdown_seconds,
    validate_equipment_shutdown_settings,
    validate_target_temp_step_alignment,
    normalize_preconditioning_learning_data,
    normalize_sensor_entity_id,
    preconditioning_comfort_percentile,
    preconditioning_observations_for_direction,
    normalize_schedule_blocks,
    normalize_schedule_data,
    normalize_schedule_templates,
    normalize_modes,
    serialize_schedule_data,
    validate_block_preset_color,
    validate_climate_profiles,
    validate_modes,
    validate_planned_return,
)
from .room_sensor_schedule import normalize_room_sensor_schedule
from .panel_navigation import valid_navigation_update
from .planned_return_targets import target_from_mapping
from .library_order import LIBRARIES, library_settings, ordered_library_items, project_library_order
from .room_assist_braking import validate_high_braking_steps
from .storage import STORAGE_VERSION, convert_portable_temperature_data
from .outdoor_sensors import OUTDOOR_FIELDS
from .selection_requests import climate_entity_id, climate_entity_ids, profile_id, profile_ids
from .room_groups import member_to_unit, normalize_room_groups, control_unit_ids
from .save_timing import measure_save_phase, trace_save_operation, trace_schedule_save
from .temperature import (
    CELSIUS,
    FAHRENHEIT,
    absolute_temperature,
    rate_per_degree,
    temperature_delta,
)
from .temperature_migration import (
    async_dismiss_temperature_migration_notification,
)

API_REGISTERED = f"{DOMAIN}_websocket_api_registered"
_LOGGER = logging.getLogger(__name__)
EXPORT_FORMAT = "velair_portable_data"
EXPORT_MODEL_VERSION = 40
DEFAULT_EXPORT_MODEL_VERSION = 33
EXPORT_SECTIONS = (
    "member_comfort",
    "room_groups",
    "zones",
    "templates",
    "settings",
    "preconditioning_learning",
    "profiles",
    "modes",
    "block_presets",
    "planned_return",
)
EXPORT_SECTION_SCHEMA = vol.All(
    cv.ensure_list,
    [vol.In(EXPORT_SECTIONS)],
    vol.Length(min=1),
)
INTEGRATION_VERSION = "unknown"
try:
    INTEGRATION_VERSION = str(
        json.loads(Path(__file__).with_name("manifest.json").read_text())["version"]
    )
except (OSError, KeyError, TypeError, json.JSONDecodeError):
    pass


def _finite_float(value: Any) -> float:
    """Coerce a finite numeric API value."""
    try:
        number = float(value)
    except (TypeError, ValueError) as err:
        raise vol.Invalid("expected a finite number") from err
    if not math.isfinite(number):
        raise vol.Invalid("expected a finite number")
    return number


def _room_sensor_assist_deadband(value: Any) -> float:
    """Validate the public deadband precision."""
    number = _finite_float(value)
    if not is_room_sensor_assist_deadband_step_aligned(number):
        raise vol.Invalid("expected 0.1 degree increments")
    return number


def _high_braking_steps(value: Any) -> int:
    """Reject fractional, boolean and out-of-range public step counts."""
    try:
        return validate_high_braking_steps(value)
    except ValueError as err:
        raise vol.Invalid(str(err)) from err


def _equipment_shutdown_seconds(value: Any) -> int:
    """Validate shutdown timing without accepting booleans or fractional input."""
    try:
        return validate_equipment_shutdown_seconds(value)
    except ValueError as err:
        raise vol.Invalid(str(err)) from err


def _equipment_shutdown_enabled(value: Any) -> bool:
    """Do not coerce strings, numbers or null into an actuator option."""
    if type(value) is not bool:
        raise vol.Invalid("Equipment shutdown enabled must be a boolean")
    return value


def _sensor_entity_id(value: Any) -> str:
    """Validate that a configured generic source is a sensor entity."""
    entity_id = cv.entity_id(value)
    normalized = normalize_sensor_entity_id(entity_id)
    if normalized is None:
        raise vol.Invalid("expected a sensor entity")
    return normalized

INLINE_SCHEDULE_BLOCK_SCHEMA = vol.Schema(
    {
        vol.Required("start"): cv.string,
        vol.Optional("slot_id"): cv.string,
        vol.Optional(ATTR_ACTION, default=ACTION_SET_TEMPERATURE): vol.In(ACTION_OPTIONS),
        vol.Optional(ATTR_TEMPERATURE): vol.Coerce(float),
        vol.Optional(ATTR_TARGET_TEMP_LOW): vol.Coerce(float),
        vol.Optional(ATTR_TARGET_TEMP_HIGH): vol.Coerce(float),
        vol.Optional(ATTR_HVAC_MODE): vol.In(HVAC_MODE_OPTIONS),
        vol.Optional("temperature_only"): bool,
        vol.Optional(ATTR_FAN_MODE): cv.string,
        vol.Optional(ATTR_PRESET_MODE): cv.string,
        vol.Optional(ATTR_SWING_MODE): cv.string,
        vol.Optional(ATTR_SWING_HORIZONTAL_MODE): cv.string,
        vol.Optional(ATTR_HUMIDITY): vol.All(vol.Coerce(float), vol.Range(min=0, max=100)),
    }
)

def _exclusive_preset_reference(block):
    if "preset_key" in block and set(block) != {"start", "preset_key"}:
        raise vol.Invalid("Preset references cannot contain inline settings")
    return block


SCHEDULE_BLOCK_SCHEMA = vol.All(_exclusive_preset_reference, vol.Any(
    vol.Schema({vol.Required("start"): cv.string, vol.Required("preset_key"): cv.string}),
    INLINE_SCHEDULE_BLOCK_SCHEMA,
))


TEMPLATE_BLOCK_SCHEMA = vol.Any(
    vol.Schema({vol.Required("start"): cv.string, vol.Optional("slot_id"): cv.string, vol.Required("preset_key"): cv.string}),
    INLINE_SCHEDULE_BLOCK_SCHEMA,
)


def _daily_schedule_choice(data: dict[str, Any]) -> dict[str, Any]:
    """Keep linked and independent day writes mutually exclusive."""
    if (ATTR_BLOCKS in data) == ("template_link" in data):
        raise vol.Invalid("Provide exactly one of blocks or template_link")
    return data

PRECONDITIONING_SCHEMA = vol.Schema(
    {
        vol.Optional("enabled"): bool,
        vol.Optional("master_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("max_lead_minutes"): vol.All(
            vol.Coerce(int),
            vol.Range(min=0, max=1440),
        ),
        vol.Optional("minimum_delta_temperature"): vol.All(
            vol.Coerce(float),
            vol.Range(min=0, max=9),
        ),
        vol.Optional("heating_setpoint_offset"): vol.All(
            vol.Coerce(float), vol.Range(min=0, max=9),
        ),
        vol.Optional("cooling_setpoint_offset"): vol.All(
            vol.Coerce(float), vol.Range(min=0, max=9),
        ),
        vol.Optional("learning_history_size"): vol.All(
            vol.Coerce(int),
            vol.Range(min=10, max=500),
        ),
        vol.Optional("similar_sample_count"): vol.All(
            vol.Coerce(int),
            vol.Range(min=5, max=100),
        ),
        vol.Optional("comfort_percentile"): vol.All(
            vol.Coerce(int),
            vol.Range(min=50, max=95),
        ),
        vol.Optional("adaptive_percentile_enabled"): bool,
        vol.Optional("partial_expiry_days"): vol.All(
            vol.Coerce(int),
            vol.Range(min=1, max=365),
        ),
        vol.Optional("recency_decay_days"): vol.All(
            vol.Coerce(int),
            vol.Range(min=1, max=365),
        ),
        vol.Optional("min_start_minutes"): vol.All(
            vol.Coerce(int),
            vol.Range(min=0, max=1440),
        ),
        vol.Optional("fallback_minutes_per_degree"): vol.All(
            vol.Coerce(float),
            vol.Range(min=5 / 9, max=120),
        ),
        vol.Optional("use_outdoor_temperature"): bool,
        vol.Optional("use_global_outdoor_temperature"): bool,
        vol.Optional("outdoor_temperature_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("room_temperature_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("room_sensor_schedule"): normalize_room_sensor_schedule,
        vol.Optional("room_sensor_assist_enabled"): bool,
        vol.Optional("room_sensor_assist_braking_level"): vol.In(("default", "moderate", "high")),
        vol.Optional("room_sensor_assist_high_braking_steps"): _high_braking_steps,
        vol.Optional("room_sensor_assist_deadband"): vol.All(
            _room_sensor_assist_deadband,
            vol.Range(min=0, max=9.0),
        ),
        vol.Optional("room_sensor_assist_minimum_margin"): vol.All(
            vol.Coerce(float), vol.Range(min=0, max=18.0),
        ),
        vol.Optional("room_sensor_assist_withdrawal_margin"): vol.Any(
            None, vol.All(vol.Coerce(float), vol.Range(min=0, max=18.0)),
        ),
        vol.Optional("room_sensor_assist_target_limit_enabled"): bool,
        vol.Optional("room_sensor_assist_shutdown_enabled"): _equipment_shutdown_enabled,
        vol.Optional("room_sensor_assist_minimum_on_seconds"): _equipment_shutdown_seconds,
        vol.Optional("room_sensor_assist_minimum_off_seconds"): _equipment_shutdown_seconds,
        vol.Optional("room_sensor_assist_max_delta"): vol.All(
            vol.Coerce(float),
            vol.Range(min=0.1, max=18.0),
        ),
        vol.Optional("room_sensor_assist_debounce_seconds"): vol.All(
            vol.Coerce(int),
            vol.Range(min=0, max=300),
        ),
    }
)

COMFORT_SCHEMA = vol.Schema(
    {
        vol.Optional("enabled"): bool,
        vol.Optional("temperature_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("temperature_fallback_enabled"): bool,
        vol.Optional("humidity_enabled"): bool,
        vol.Optional("humidity_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("humidity_fallback_enabled"): bool,
        vol.Optional("co2_entity_id"): vol.Any(None, cv.entity_id),
        vol.Optional("temperature_min"): vol.All(
            vol.Coerce(float),
            vol.Range(min=-58, max=212),
        ),
        vol.Optional("temperature_max"): vol.All(
            vol.Coerce(float),
            vol.Range(min=-58, max=212),
        ),
        vol.Optional("humidity_min"): vol.All(
            vol.Coerce(float),
            vol.Range(min=0, max=100),
        ),
        vol.Optional("humidity_max"): vol.All(
            vol.Coerce(float),
            vol.Range(min=0, max=100),
        ),
        vol.Optional("comfort_model"): vol.In(
            ("simple", "guided", "temperature_aware")
        ),
        vol.Optional("temperature_aware"): {
            vol.Optional(boundary): {
                vol.Optional("minimum"): vol.All(
                    _finite_float, vol.Range(min=0, max=100)
                ),
                vol.Optional("maximum"): vol.All(
                    _finite_float, vol.Range(min=0, max=100)
                ),
            }
            for boundary in ("at_temperature_min", "at_temperature_max")
        },
        vol.Optional("co2_attention"): vol.All(
            vol.Coerce(float),
            vol.Range(min=400, max=10000),
        ),
        vol.Optional("co2_poor"): vol.All(
            vol.Coerce(int),
            vol.Range(min=400, max=10000),
        ),
        vol.Optional("stale_after_minutes"): vol.All(
            vol.Coerce(int),
            vol.Range(min=5, max=1440),
        ),
        vol.Optional("outdoor_comparison_enabled"): bool,
        vol.Optional("use_global_outdoor_temperature"): bool,
        vol.Optional("use_global_outdoor_humidity"): bool,
        vol.Optional("outdoor_temperature_entity_id"): vol.Any(
            None, _sensor_entity_id
        ),
        vol.Optional("outdoor_humidity_entity_id"): vol.Any(
            None, _sensor_entity_id
        ),
        vol.Optional("ventilation_temperature_threshold"): vol.All(
            _finite_float,
            vol.Range(min=0.1, max=18.0),
        ),
        vol.Optional("ventilation_humidity_threshold"): vol.All(
            _finite_float,
            vol.Range(min=0.5, max=50.0),
        ),
        vol.Optional("ventilation_absolute_humidity_threshold"): vol.All(
            _finite_float,
            vol.Range(min=0.1, max=10.0),
        ),
        vol.Optional("derived_metrics"): {
            vol.Optional(metric): {
                vol.Optional("enabled"): bool,
                vol.Optional("source"): vol.In(("velair", "entity")),
                vol.Optional("entity_id"): vol.Any(None, _sensor_entity_id),
            }
            for metric in ("dew_point", "absolute_humidity", "humidex")
        },
    }
)


def async_setup_api(hass: HomeAssistant) -> None:
    """Register WebSocket API commands."""
    if hass.data.get(API_REGISTERED):
        return

    websocket_api.async_register_command(hass, ws_preview_target_range_policy)
    websocket_api.async_register_command(hass, ws_apply_target_range_policy)
    websocket_api.async_register_command(hass, ws_update_zone_range_reference)
    websocket_api.async_register_command(hass, ws_update_zone_target_temp_step_alignment)
    websocket_api.async_register_command(hass, ws_update_zone_delivery_retries)
    websocket_api.async_register_command(hass, ws_get_schedule)
    websocket_api.async_register_command(hass, ws_get_panel_navigation)
    websocket_api.async_register_command(hass, ws_update_panel_navigation)
    websocket_api.async_register_command(hass, ws_preview_room_group)
    websocket_api.async_register_command(hass, ws_set_room_group)
    websocket_api.async_register_command(hass, ws_remove_room_group)
    websocket_api.async_register_command(hass, ws_get_diagnostics)
    websocket_api.async_register_command(hass, ws_export_diagnostics)
    websocket_api.async_register_command(hass, ws_subscribe_diagnostics)
    websocket_api.async_register_command(hass, ws_update_diagnostics_history)
    websocket_api.async_register_command(hass, ws_clear_diagnostics_history)
    websocket_api.async_register_command(hass, ws_resolve_temperature_migration)
    websocket_api.async_register_command(hass, ws_set_schedule_days)
    websocket_api.async_register_command(hass, ws_set_daily_schedule)
    websocket_api.async_register_command(hass, ws_copy_day_schedule)
    websocket_api.async_register_command(hass, ws_clear_schedule)
    websocket_api.async_register_command(hass, ws_set_schedule_template)
    websocket_api.async_register_command(hass, ws_delete_schedule_template)
    websocket_api.async_register_command(hass, ws_set_block_preset)
    websocket_api.async_register_command(hass, ws_delete_block_preset)
    websocket_api.async_register_command(hass, ws_preview_schedule_template_update)
    websocket_api.async_register_command(hass, ws_preview_template_application)
    websocket_api.async_register_command(hass, ws_apply_template_application)
    websocket_api.async_register_command(hass, ws_preview_profile)
    websocket_api.async_register_command(hass, ws_preview_daily_schedule)
    websocket_api.async_register_command(hass, ws_set_profile)
    websocket_api.async_register_command(hass, ws_delete_profile)
    websocket_api.async_register_command(hass, ws_activate_profile)
    websocket_api.async_register_command(hass, ws_activate_profiles)
    websocket_api.async_register_command(hass, ws_apply_profiles)
    websocket_api.async_register_command(hass, ws_set_zone_profile)
    websocket_api.async_register_command(hass, ws_clear_profile_overrides)
    websocket_api.async_register_command(hass, ws_set_mode)
    websocket_api.async_register_command(hass, ws_delete_mode)
    websocket_api.async_register_command(hass, ws_select_mode)
    websocket_api.async_register_command(hass, ws_start_planned_return)
    websocket_api.async_register_command(hass, ws_cancel_planned_return)
    websocket_api.async_register_command(hass, ws_update_planned_return)
    websocket_api.async_register_command(hass, ws_adjust_planned_return)
    websocket_api.async_register_command(hass, ws_skip_planned_return)
    websocket_api.async_register_command(hass, ws_arrive_planned_return)
    websocket_api.async_register_command(hass, ws_update_settings)
    websocket_api.async_register_command(hass, ws_apply_outdoor_sensors)
    websocket_api.async_register_command(hass, ws_reorder_library)
    websocket_api.async_register_command(hass, ws_update_shared_demand)
    websocket_api.async_register_command(hass, ws_resume_shared_demand)
    websocket_api.async_register_command(hass, ws_subscribe_shared_demand)
    websocket_api.async_register_command(hass, ws_set_zone_execution)
    websocket_api.async_register_command(hass, ws_update_external_change_policy)
    websocket_api.async_register_command(hass, ws_update_zone_target_temp_step)
    websocket_api.async_register_command(hass, ws_enter_manual_adjustment)
    websocket_api.async_register_command(hass, ws_resume_automatic_control)
    websocket_api.async_register_command(hass, ws_resume_zone_pause)
    websocket_api.async_register_command(hass, ws_update_zone_preconditioning)
    websocket_api.async_register_command(hass, ws_preview_room_sensor_assist)
    websocket_api.async_register_command(hass, ws_get_room_sensor_schedule)
    websocket_api.async_register_command(hass, ws_update_zone_comfort)
    websocket_api.async_register_command(hass, ws_reset_zone_preconditioning_settings)
    websocket_api.async_register_command(hass, ws_reset_zone_preconditioning_learning)
    websocket_api.async_register_command(hass, ws_export_data)
    websocket_api.async_register_command(hass, ws_import_data)
    websocket_api.async_register_command(hass, ws_reset_data)
    websocket_api.async_register_command(hass, ws_subscribe_updates)
    websocket_api.async_register_command(hass, ws_preview_sensor_entity_ids)
    websocket_api.async_register_command(hass, ws_apply_sensor_entity_ids)
    hass.data[API_REGISTERED] = True


def _sensor_id_review_runtime(hass, connection, msg):
    """Authorize registry maintenance without touching scheduler lifecycle."""
    if not getattr(getattr(connection, "user", None), "is_admin", False):
        connection.send_error(msg["id"], "unauthorized", "Administrator access is required")
        return None
    runtime = _get_runtime(hass, synchronize_blocking=False)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return None
    if runtime.get("operation_active") or runtime.get("operation_recovery"):
        _reject_temperature_migration_mutation(runtime, connection, msg)
        return None
    return runtime


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview_sensor_entity_ids"})
@callback
def ws_preview_sensor_entity_ids(hass, connection, msg) -> None:
    """Review native sensor ID proposals for the active integration."""
    from .entity_registry import preview_sensor_entity_ids

    runtime = _sensor_id_review_runtime(hass, connection, msg)
    if runtime is not None:
        connection.send_result(msg["id"], preview_sensor_entity_ids(hass, runtime["entry"]))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/apply_sensor_entity_ids",
    vol.Required("preview_id"): str,
    vol.Required("entity_ids"): [cv.entity_id],
})
@callback
def ws_apply_sensor_entity_ids(hass, connection, msg) -> None:
    """Apply only explicitly selected, freshly reviewed registry ID changes."""
    from .entity_registry import apply_sensor_entity_ids

    runtime = _sensor_id_review_runtime(hass, connection, msg)
    if runtime is None:
        return
    try:
        result = apply_sensor_entity_ids(hass, runtime["entry"], msg["preview_id"], msg["entity_ids"])
    except ValueError as err:
        code = str(err)
        connection.send_error(msg["id"], code, "Review sensor entity IDs again" if code == "sensor_entity_ids_stale" else "Select valid sensor entity IDs from the current review")
        return
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe_shared_demand"})
@callback
def ws_subscribe_shared_demand(hass, connection, msg) -> None:
    """Stream committed supply readings without rebuilding scheduler responses."""
    from .shared_demand import SIGNAL_SHARED_DEMAND_LIVE_UPDATED

    @callback
    def _send_update() -> None:
        runtime = _get_runtime(hass)
        controller = runtime.get("shared_demand") if runtime is not None else None
        payload = ({"loaded": True, "shared_demand": controller.get_live_statuses()}
                   if controller is not None else {"loaded": False})
        connection.send_message(websocket_api.event_message(msg["id"], payload))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_SHARED_DEMAND_LIVE_UPDATED, _send_update
    )
    connection.send_result(msg["id"])
    _send_update()


async def _async_ready_runtime(hass):
    """Wait for a stable loaded runtime across persistence and reloads."""
    while (runtime := _get_runtime(hass)) is not None:
        ensure_ready = getattr(runtime["scheduler"], "async_ensure_projection_ready", None)
        if callable(ensure_ready):
            await ensure_ready()
        current = _get_runtime(hass)
        if current is runtime:
            return runtime
    return None


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/get_schedule",
    }
)
@websocket_api.async_response
async def ws_get_schedule(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle schedule state requests."""
    runtime = await _async_ready_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return


    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/get_panel_navigation"})
@websocket_api.async_response
async def ws_get_panel_navigation(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the connected account's navigation preferences."""
    if set(msg) - {"id", "type"}:
        connection.send_error(msg["id"], "invalid_panel_navigation", "Unexpected navigation fields")
        return
    await _async_panel_navigation_request(hass, connection, msg)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_panel_navigation",
        vol.Required("operation"): str,
        vol.Optional("view"): str,
        vol.Optional("pinned"): bool,
        vol.Optional("shortcut"): str,
        vol.Optional("shown"): bool,
        vol.Optional("group"): str,
        vol.Optional("mode"): str,
        vol.Optional("subsection"): str,
        vol.Optional("action"): str,
        vol.Optional("tab"): str,
        vol.Optional("direction"): str,
        vol.Optional("display"): str,
    }
)
@websocket_api.async_response
async def ws_update_panel_navigation(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Persist one navigation choice for the connected account."""
    if not valid_navigation_update(msg):
        connection.send_error(msg["id"], "invalid_panel_navigation", "Invalid navigation operation")
        return
    await _async_panel_navigation_request(hass, connection, msg, msg)


async def _async_panel_navigation_request(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    update: dict[str, Any] | None = None,
) -> None:
    account_id = getattr(getattr(connection, "user", None), "id", None)
    if not isinstance(account_id, str) or not account_id:
        connection.send_error(msg["id"], "unauthorized", "An authenticated account is required")
        return
    runtime = _get_runtime(hass, synchronize_blocking=False)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    def configuration() -> dict[str, Any]:
        scheduler = runtime.get("scheduler")
        if scheduler is not None:
            return scheduler.get_published_configuration()
        return runtime["storage"].data

    try:
        preferences = await runtime["panel_navigation"].async_request(
            account_id, configuration, update
        )
    except Exception:
        _LOGGER.exception("Unable to persist or load Velair panel navigation")
        connection.send_error(
            msg["id"],
            "panel_navigation_load_failed" if update is None else "panel_navigation_save_failed",
            "Unable to load panel navigation" if update is None else "Unable to save panel navigation",
        )
        return
    connection.send_result(msg["id"], preferences)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/set_zone_execution",
        vol.Required(ATTR_ENTITY_ID): str,
        vol.Required("provider"): vol.Any(None, str),
    }
)
@websocket_api.async_response
async def ws_set_zone_execution(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict,
) -> None:
    """Persist per-zone execution ownership and publish when external."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_set_zone_execution(
            msg[ATTR_ENTITY_ID], msg["provider"]
        )
    except ExternalScheduleRequiredError as err:
        connection.send_error(msg["id"], err.code, str(err))
        return
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_external_execution", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/get_diagnostics",
    }
)
@callback
def ws_get_diagnostics(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the runtime-only, read-only diagnostics snapshot."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    connection.send_result(msg["id"], runtime["diagnostics"].snapshot(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/export_diagnostics",
        vol.Optional("redact_entity_ids", default=True): bool,
    }
)
@callback
def ws_export_diagnostics(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return an entity-redacted report suitable for issue attachments."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    connection.send_result(
        msg["id"],
        runtime["diagnostics"].export_snapshot(
            runtime,
            redact_entity_ids=msg.get("redact_entity_ids", True),
        ),
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_diagnostics_history",
        vol.Required("enabled_categories"): vol.All(
            cv.ensure_list,
            [vol.In(DIAGNOSTIC_HISTORY_CATEGORIES)],
        ),
    }
)
@websocket_api.async_response
async def ws_update_diagnostics_history(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Persist which runtime event categories Diagnostics retains."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    await runtime["diagnostics"].async_update_history_categories(
        msg["enabled_categories"]
    )
    connection.send_result(msg["id"], runtime["diagnostics"].snapshot(runtime))


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/clear_diagnostics_history"}
)
@callback
def ws_clear_diagnostics_history(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Clear retained runtime history while keeping current health evidence."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    runtime["diagnostics"].async_clear_history()
    connection.send_result(msg["id"], runtime["diagnostics"].snapshot(runtime))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe_diagnostics"})
@callback
def ws_subscribe_diagnostics(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Subscribe only to lightweight diagnostics updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    @callback
    def _send_update(*, cached: bool = True) -> None:
        current_runtime = _get_runtime(hass)
        if current_runtime is None:
            connection.send_message(websocket_api.event_message(msg["id"], {"loaded": False}))
            return
        diagnostics = (
            current_runtime["diagnostics"].cached_snapshot(current_runtime)
            if cached
            else current_runtime["diagnostics"].snapshot(current_runtime)
        )
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {
                    "loaded": True,
                    "diagnostics": diagnostics,
                },
            )
        )

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_DIAGNOSTICS_UPDATED, _send_update
    )
    connection.send_result(msg["id"])
    _send_update(cached=False)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/subscribe_updates",
        vol.Optional("partial_updates", default=False): cv.boolean,
    }
)
@websocket_api.async_response
async def ws_subscribe_updates(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Subscribe a frontend client to scheduler updates."""
    runtime = await _async_ready_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return


    last_learning_evidence = None
    pending_update_task = None
    subscribed = True
    partial_updates = msg.get("partial_updates", False)

    def learning_evidence(current_runtime):
        diagnostics = current_runtime.get("diagnostics")
        transition = getattr(diagnostics, "learning_transition", None)
        activity = getattr(current_runtime.get("scheduler"), "preconditioning_learning_activity", None)
        if not callable(transition) and not callable(activity):
            return None
        return {
            (entity_id, direction): {
                "last_transition": transition(entity_id, direction) if callable(transition) else None,
                "activity": activity(entity_id, direction) if callable(activity) else None,
            }
            for entity_id in current_runtime["storage"].data["zones"]
            for direction in ("heat", "cool")
        }

    @callback
    def _send_update() -> None:
        nonlocal last_learning_evidence, pending_update_task
        current_runtime = _get_runtime(hass)
        if current_runtime is None:
            connection.send_message(
                websocket_api.event_message(
                    msg["id"],
                    {"loaded": False},
                )
            )
            return

        scheduler = current_runtime["scheduler"]
        ready = getattr(scheduler, "projection_horizon_ready", None)
        pending = getattr(scheduler, "_projection_save_depth", 0)
        if pending or callable(ready) and not ready():
            if pending_update_task is not None and not pending_update_task.done():
                return

            async def send_when_ready():
                nonlocal pending_update_task
                try:
                    await scheduler.async_ensure_projection_ready()
                finally:
                    pending_update_task = None
                if subscribed:
                    _send_update()

            task = hass.async_create_task(send_when_ready())
            pending_update_task = None if task.done() else task
            return

        last_learning_evidence = learning_evidence(current_runtime)
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {
                    "loaded": True,
                    "schedule": _build_schedule_response(current_runtime),
                },
            )
        )

    @callback
    def _send_learning_update() -> None:
        current_runtime = _get_runtime(hass)
        if current_runtime is not None and learning_evidence(current_runtime) != last_learning_evidence:
            _send_update()

    @callback
    def _send_comfort_update(entities) -> None:
        if not partial_updates:
            _send_update()
            return
        current_runtime = _get_runtime(hass)
        if current_runtime is None:
            connection.send_message(websocket_api.event_message(msg["id"], {"loaded": False}))
            return
        scheduler = current_runtime["scheduler"]
        with scheduler.observation_snapshot(prepared=True):
            comfort = {entity: scheduler.get_comfort_assessment(entity) for entity in entities}
        connection.send_message(websocket_api.event_message(
            msg["id"], {"loaded": True, "comfort": comfort}))

    @callback
    def _send_operation_update() -> None:
        if not partial_updates:
            _send_update()
            return
        current_runtime = _get_runtime(hass)
        if current_runtime is None:
            connection.send_message(websocket_api.event_message(msg["id"], {"loaded": False}))
            return
        connection.send_message(websocket_api.event_message(msg["id"], {
            "loaded": True,
            "operation_status": current_runtime["scheduler"].operation_status,
        }))

    unsubs = [
        async_dispatcher_connect(hass, SIGNAL_SCHEDULER_UPDATED, _send_update),
        async_dispatcher_connect(hass, SIGNAL_COMFORT_UPDATED, _send_comfort_update),
        async_dispatcher_connect(hass, SIGNAL_OPERATION_UPDATED, _send_operation_update),
        async_dispatcher_connect(hass, SIGNAL_DIAGNOSTICS_UPDATED, _send_learning_update),
        async_dispatcher_connect(hass, "velair_shared_demand_updated", _send_update),
    ]

    @callback
    def unsubscribe() -> None:
        nonlocal subscribed, pending_update_task
        subscribed = False
        if pending_update_task is not None:
            pending_update_task.cancel()
            pending_update_task = None
        for unsub in unsubs:
            unsub()

    connection.subscriptions[msg["id"]] = unsubscribe
    connection.send_result(msg["id"])
    _send_update()


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/set_schedule_days",
    vol.Required(ATTR_ENTITY_ID): cv.entity_id,
    vol.Optional("weekdays", default=[]): [vol.In(WEEKDAYS)],
    vol.Optional(ATTR_BLOCKS): vol.All(cv.ensure_list, [SCHEDULE_BLOCK_SCHEMA]),
    vol.Optional("template_link"): dict,
    vol.Optional("unlink_template", default=False): bool,
    vol.Optional("day_layout_key"): str,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
@trace_schedule_save("grouped")
async def ws_set_schedule_days(hass, connection, msg):
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        with measure_save_phase("mutation"):
            await runtime["scheduler"].async_set_schedule_days(
                msg[ATTR_ENTITY_ID], msg.get("weekdays", []), msg.get(ATTR_BLOCKS),
                **{key: msg[key] for key in ("template_link", "unlink_template", "day_layout_key", "expected_revision") if key in msg})
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_schedule")
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/set_daily_schedule",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required(ATTR_WEEKDAY): vol.In(WEEKDAYS),
        vol.Optional(ATTR_BLOCKS): vol.All(cv.ensure_list, [SCHEDULE_BLOCK_SCHEMA]),
        vol.Optional("template_link"): dict,
        vol.Optional("unlink_template", default=False): bool,
        vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
    }
)
@websocket_api.async_response
@trace_schedule_save("daily")
async def ws_set_daily_schedule(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle daily schedule updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        _daily_schedule_choice(msg)
        blocks = normalize_schedule_blocks(msg[ATTR_BLOCKS]) if ATTR_BLOCKS in msg else None
        options = {key: msg[key] for key in ("template_link", "unlink_template", "expected_revision") if key in msg}
        with measure_save_phase("mutation"):
            await scheduler.async_set_daily_schedule(
                msg[ATTR_ENTITY_ID],
                msg[ATTR_WEEKDAY],
                blocks,
                **options,
            )
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_schedule")
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/copy_day_schedule",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required(ATTR_SOURCE_WEEKDAY): vol.In(WEEKDAYS),
        vol.Optional("target_entity_ids"): vol.All(cv.ensure_list, [cv.entity_id], vol.Length(min=1)),
        vol.Optional("expected_revision"): vol.All(vol.Coerce(int), vol.Range(min=0)),
        vol.Required(ATTR_TARGET_WEEKDAYS): vol.All(
            cv.ensure_list,
            [vol.In(WEEKDAYS)],
            vol.Length(min=1),
        ),
    }
)
@websocket_api.async_response
async def ws_copy_day_schedule(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle day schedule copies."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_copy_day_schedule(
            msg[ATTR_ENTITY_ID],
            msg[ATTR_SOURCE_WEEKDAY],
            msg[ATTR_TARGET_WEEKDAYS],
            target_entity_ids=msg.get("target_entity_ids"),
            expected_revision=msg.get("expected_revision"),
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_schedule")
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/clear_schedule",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Optional(ATTR_WEEKDAY): vol.In(WEEKDAYS),
    }
)
@websocket_api.async_response
async def ws_clear_schedule(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle schedule clearing."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_clear_schedule(
            msg[ATTR_ENTITY_ID],
            msg.get(ATTR_WEEKDAY),
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_schedule", str(err))
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/set_schedule_template",
        vol.Optional(ATTR_KEY): cv.string,
        vol.Required(ATTR_NAME): cv.string,
        vol.Required(ATTR_BLOCKS): vol.All(cv.ensure_list, [TEMPLATE_BLOCK_SCHEMA]),
        vol.Optional("assignments"): [dict],
        vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_set_schedule_template(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle custom schedule template creation and updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    name = msg[ATTR_NAME].strip()
    if not name:
        connection.send_error(msg["id"], "invalid_template", "Template name is required")
        return

    scheduler = runtime["scheduler"]
    try:
        blocks = deepcopy(msg[ATTR_BLOCKS])
        await scheduler.async_set_schedule_template(
            name,
            blocks,
            msg.get(ATTR_KEY),
            **{key: msg[key] for key in ("assignments", "expected_revision") if key in msg},
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_template")
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/set_profile",
        vol.Required("profile"): dict,
        vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_set_profile(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create or update one persisted climate profile."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        key = await runtime["scheduler"].async_set_profile(msg["profile"], **({"expected_revision": msg["expected_revision"]} if "expected_revision" in msg else {}))
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_profile")
        return
    response = _build_schedule_response(runtime)
    response["profile_id"] = key
    connection.send_result(msg["id"], response)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delete_profile",
        vol.Required(ATTR_KEY): cv.string,
    }
)
@websocket_api.async_response
async def ws_delete_profile(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete one persisted climate profile."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_delete_profile(msg[ATTR_KEY])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_profile", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/activate_profile",
        vol.Optional(ATTR_PROFILE_ID): vol.Any(None, cv.string),
    }
)
@websocket_api.async_response
async def ws_activate_profile(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Select a profile, with a missing/empty key selecting Default."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_activate_profile(
            msg.get(ATTR_PROFILE_ID), source="panel"
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_profile", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


async def _profile_selection_mutation(hass, connection, msg, method, *args):
    """Apply selection actions through the same backend path as HA services."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await getattr(runtime["scheduler"], method)(*args, source="panel")
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_profile", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/activate_profiles",
    vol.Required("profile_ids"): profile_ids,
})
@websocket_api.async_response
async def ws_activate_profiles(hass, connection, msg):
    """Replace the complete base and clear its exceptions."""
    await _profile_selection_mutation(hass, connection, msg, "async_activate_profiles", msg["profile_ids"])


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/apply_profiles",
    vol.Required("profile_ids"): profile_ids,
})
@websocket_api.async_response
async def ws_apply_profiles(hass, connection, msg):
    """Apply whole Profile scopes as per-zone exceptions."""
    await _profile_selection_mutation(hass, connection, msg, "async_apply_profiles", msg["profile_ids"])


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/set_zone_profile",
    vol.Required(ATTR_ENTITY_ID): climate_entity_id,
    vol.Required(ATTR_PROFILE_ID): vol.Any(None, profile_id),
})
@websocket_api.async_response
async def ws_set_zone_profile(hass, connection, msg):
    """Assign one zone to a Profile fragment or explicitly to Default."""
    await _profile_selection_mutation(hass, connection, msg, "async_set_zone_profile", msg[ATTR_ENTITY_ID], msg[ATTR_PROFILE_ID])


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/clear_profile_overrides",
    vol.Required(ATTR_ENTITY_ID): climate_entity_ids,
})
@websocket_api.async_response
async def ws_clear_profile_overrides(hass, connection, msg):
    """Restore the base for an explicit set of zones."""
    await _profile_selection_mutation(hass, connection, msg, "async_clear_profile_overrides", msg[ATTR_ENTITY_ID])


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/set_mode",
        vol.Required("mode"): dict,
    }
)
@websocket_api.async_response
async def ws_set_mode(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create or update one native mode."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        key = await runtime["scheduler"].async_set_velair_mode(msg["mode"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_mode", str(err))
        return
    response = _build_schedule_response(runtime)
    response["mode_id"] = key
    connection.send_result(msg["id"], response)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delete_mode",
        vol.Required(ATTR_KEY): cv.string,
    }
)
@websocket_api.async_response
async def ws_delete_mode(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete one native mode."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_delete_velair_mode(msg[ATTR_KEY])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_mode", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/select_mode",
        vol.Required("selection"): {
            vol.Required("kind"): vol.In(("default", "manual", "custom")),
            vol.Optional(ATTR_KEY): cv.string,
        },
    }
)
@websocket_api.async_response
async def ws_select_mode(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Select a built-in or custom Mode from the Velair panel."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        selection = msg["selection"]
        kind = selection["kind"]
        key = selection.get(ATTR_KEY)
        if kind == "custom":
            if not isinstance(key, str) or not key.strip():
                raise ValueError("Custom Mode selection requires a key")
            await runtime["scheduler"].async_select_velair_mode(
                key.strip(), source="panel"
            )
        elif key is not None:
            raise ValueError("Built-in Mode selection cannot include a key")
        elif kind == "default":
            await runtime["scheduler"].async_deactivate_profile(source="panel")
        else:
            await runtime["scheduler"].async_clear_velair_mode()
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_mode", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))



async def _planned_return_mutation(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    method: str,
    *args: Any,
    **kwargs: Any,
) -> None:
    """Authorize and route routine changes through scheduler-owned persistence."""
    if not getattr(getattr(connection, "user", None), "is_admin", False):
        connection.send_error(msg["id"], "unauthorized", "Administrator access is required")
        return
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if (method != "async_cancel_planned_return" or runtime.get("operation_active")
            or runtime.get("operation_recovery")) and _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        if method in ("async_update_planned_return", "async_start_planned_return"):
            raw_config = args[0] if method == "async_update_planned_return" else runtime["storage"].data.get("planned_return", {})
            config = validate_planned_return(
                raw_config, runtime["storage"].data.get("modes", []),
                runtime["storage"].data.get("profiles", []),
            )
            if method == "async_start_planned_return" or config["enabled"]:
                sources = config["occupancy_entity_ids"]
                if any(hass.states.get(entity) is None for entity in sources):
                    raise ValueError("Configured occupancy sources must exist in Home Assistant")
        await getattr(runtime["scheduler"], method)(*args, **kwargs)
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_planned_return", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/start_planned_return",
    vol.Required("return_at"): str,
    vol.Optional("apply_away_now"): bool,
})
@websocket_api.async_response
async def ws_start_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Start a one-time return using the persisted occupancy and mode configuration."""
    options = {"apply_away_now": msg["apply_away_now"]} if "apply_away_now" in msg else {}
    await _planned_return_mutation(hass, connection, msg, "async_start_planned_return", msg["return_at"], **options)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/cancel_planned_return"})
@websocket_api.async_response
async def ws_cancel_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Withdraw a planned return or close a terminal notice."""
    await _planned_return_mutation(hass, connection, msg, "async_cancel_planned_return")


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/update_planned_return",
    vol.Required("planned_return"): dict,
})
@websocket_api.async_response
async def ws_update_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Update the whole-home planned return configuration."""
    await _planned_return_mutation(hass, connection, msg, "async_update_planned_return", msg["planned_return"])


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/adjust_planned_return",
    vol.Required("return_at"): str,
})
@websocket_api.async_response
async def ws_adjust_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Adjust the current episode without modifying the weekly routine."""
    await _planned_return_mutation(hass, connection, msg, "async_adjust_planned_return", msg["return_at"])


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/skip_planned_return"})
@websocket_api.async_response
async def ws_skip_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Skip preparation and the timed return for this absence."""
    await _planned_return_mutation(hass, connection, msg, "async_skip_planned_return")


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/arrive_planned_return"})
@websocket_api.async_response
async def ws_arrive_planned_return(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Resume the destination immediately for the current absence."""
    await _planned_return_mutation(hass, connection, msg, "async_arrive_planned_return")


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/update_shared_demand",
    vol.Required("groups"): list,
    vol.Optional("expected_revision"): int,
})
@websocket_api.async_response
async def ws_update_shared_demand(hass, connection, msg) -> None:
    """Validate and persist explicitly selected shared supply switches."""
    await _shared_demand_mutation(hass, connection, msg, resume=False)


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/resume_shared_demand",
    vol.Required("group_id"): str,
    vol.Optional("expected_revision"): int,
})
@websocket_api.async_response
async def ws_resume_shared_demand(hass, connection, msg) -> None:
    """Explicitly resume a group suspended by a manual off command."""
    await _shared_demand_mutation(hass, connection, msg, resume=True)


async def _shared_demand_mutation(hass, connection, msg, *, resume: bool) -> None:
    runtime = _get_runtime(hass)
    if runtime is None or runtime.get("shared_demand") is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    if connection.user is None or not connection.user.is_admin:
        connection.send_error(msg["id"], "unauthorized", "Administrator access is required")
        return
    scheduler = runtime["scheduler"]
    try:
        async with scheduler._profile_mutation_lock:
            if _reject_temperature_migration_mutation(runtime, connection, msg):
                return
            revision = runtime["storage"].data.get("configuration_revision", 0)
            if msg.get("expected_revision", revision) != revision:
                raise ValueError("Configuration changed; reload settings before saving")
            if resume:
                await runtime["shared_demand"].async_resume(msg["group_id"])
            else:
                from .shared_demand_config import normalize_groups
                from homeassistant.helpers import entity_registry as er

                groups = normalize_groups(msg["groups"], list(runtime["storage"].data["zones"]))
                registry = er.async_get(hass)
                previous_outputs = {group["switch_entity_id"] for group in runtime["storage"].data["settings"].get("shared_demand_groups", [])}
                for group in groups:
                    entity = group["switch_entity_id"]
                    registered = registry.async_get(entity)
                    if registered is not None and registered.platform == DOMAIN:
                        raise ValueError("Velair control switches cannot be shared supply outputs")
                    if entity not in previous_outputs and hass.states.get(entity) is None:
                        raise ValueError("Select an existing supply switch")
                await runtime["shared_demand"].async_update_groups(groups)
    except (ValueError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_shared_demand", str(err))
        return
    except Exception:
        _LOGGER.exception("Failed to %s shared supply settings", "resume" if resume else "save")
        connection.send_error(msg["id"], "shared_demand_save_failed", "Unable to save shared supply settings. See Home Assistant logs for details.")
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


def _entity_name_display(value: Any) -> str:
    """Reject unsupported climate naming preferences at the API boundary."""
    if not isinstance(value, str) or value not in ENTITY_NAME_DISPLAY_OPTIONS:
        raise vol.Invalid("Unsupported climate name display format")
    return value


PANEL_SETTINGS_WS_SCHEMA = {
    vol.Required("type"): f"{DOMAIN}/update_settings",
    vol.Optional("outdoor_sensors"): {
        vol.Optional("temperature_entity_id"): vol.Any(None, _sensor_entity_id),
        vol.Optional("humidity_entity_id"): vol.Any(None, _sensor_entity_id),
    },
    vol.Optional("hvac_compatibility_groups"): [dict],
    vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
    vol.Optional("first_weekday"): vol.In(WEEKDAYS),
    vol.Optional("zone_order"): vol.All(cv.ensure_list, [cv.entity_id]),
    vol.Optional("unit_order"): vol.All(cv.ensure_list, [climate_entity_id]),
    vol.Optional("entity_name_display"): _entity_name_display,
    vol.Optional("min_temperature"): vol.Coerce(float),
    vol.Optional("max_temperature"): vol.Coerce(float),
    vol.Optional(CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP): bool,
}


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/apply_outdoor_sensors",
    vol.Optional("zone_ids"): vol.All([climate_entity_id], vol.Length(min=1)),
    vol.Optional("fields"): vol.All([vol.In(OUTDOOR_FIELDS)], vol.Length(min=1)),
    vol.Optional("replace_custom"): bool,
    vol.Optional("assignments"): vol.All([{
        vol.Required("zone_id"): climate_entity_id,
        vol.Required("field"): vol.In(OUTDOOR_FIELDS),
        vol.Optional("replace_custom"): bool,
    }], vol.Length(min=1)),
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_apply_outdoor_sensors(hass, connection, msg) -> None:
    """Assign global references to the selected outdoor sources in one save."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        if "assignments" in msg:
            if any(key in msg for key in ("zone_ids", "fields", "replace_custom")):
                raise ValueError("Do not combine assignments with bulk zone or field options")
            options = {"assignments": msg["assignments"]}
        else:
            options = {
                "zone_ids": msg.get("zone_ids"),
                "fields": msg.get("fields"),
                "replace_custom": msg.get("replace_custom", False),
            }
        await runtime["scheduler"].async_apply_outdoor_sensors(
            **options, expected_revision=msg["expected_revision"],
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_settings")
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


REORDER_LIBRARY_WS_SCHEMA = {
    vol.Required("type"): f"{DOMAIN}/reorder_library",
    vol.Required("library"): vol.In(LIBRARIES),
    vol.Required("ordered_ids"): [str],
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
}


@websocket_api.websocket_command(REORDER_LIBRARY_WS_SCHEMA)
@websocket_api.async_response
async def ws_reorder_library(hass, connection, msg) -> None:
    """Change only the display order of a complete current resource library."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_reorder_library(
            msg["library"], msg["ordered_ids"], expected_revision=msg["expected_revision"])
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(PANEL_SETTINGS_WS_SCHEMA)
@websocket_api.async_response
async def ws_update_settings(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle persisted panel setting updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    updates = {
        key: msg[key]
        for key in (
            "outdoor_sensors",
            "hvac_compatibility_groups",
            "first_weekday",
            "zone_order",
            "unit_order",
            "entity_name_display",
            "min_temperature",
            "max_temperature",
        )
        if key in msg
    }

    scheduler = runtime["scheduler"]
    try:
        if "expected_revision" in msg:
            await scheduler.async_update_settings(updates, expected_revision=msg["expected_revision"])
        else:
            await scheduler.async_update_settings(updates)
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_settings")
        return

    if CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP in msg:
        entry = runtime["entry"]
        next_options = {
            **entry.options,
            CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP: bool(
                msg[CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP]
            ),
        }
        hass.config_entries.async_update_entry(entry, options=next_options)
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_external_change_policy",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("policy"): vol.In(EXTERNAL_CHANGE_POLICY_OPTIONS),
        vol.Optional("duration_minutes"): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=10080)
        ),
    }
)
@websocket_api.async_response
async def ws_update_external_change_policy(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Persist one zone's response to external climate changes."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        policy = {"action": msg["policy"]}
        if "duration_minutes" in msg:
            policy["duration_minutes"] = msg["duration_minutes"]
        await runtime["scheduler"].async_update_external_change_policy(
            msg[ATTR_ENTITY_ID], policy
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_external_change_policy", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_zone_target_temp_step",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("target_temp_step"): vol.All(
            _finite_float, vol.Range(min=0.001)
        ),
    }
)
@websocket_api.async_response
async def ws_update_zone_target_temp_step(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Persist one zone's target-step fallback."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_update_zone_target_temp_step_override(
            msg[ATTR_ENTITY_ID], msg["target_temp_step"]
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_target_temp_step", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


ENTER_MANUAL_ADJUSTMENT_WS_SCHEMA = {
    vol.Required("type"): f"{DOMAIN}/enter_manual_adjustment",
    vol.Required(ATTR_ENTITY_ID): cv.entity_id,
}


@websocket_api.websocket_command(ENTER_MANUAL_ADJUSTMENT_WS_SCHEMA)
@websocket_api.async_response
async def ws_enter_manual_adjustment(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Hold the live state of one managed climate."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_enter_manual_adjustment(msg[ATTR_ENTITY_ID])
    except ValueError as err:
        connection.send_error(msg["id"], "manual_adjustment_not_allowed", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/resume_automatic_control",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
    }
)
@websocket_api.async_response
async def ws_resume_automatic_control(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Resume automatic control for one managed zone."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await runtime["scheduler"].async_resume_automatic_control(msg[ATTR_ENTITY_ID])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_entity", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/resume_zone_pause",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("expected_pause"): {
            vol.Required("started_at"): str,
            vol.Required(ATTR_ACTION): vol.In(ZONE_PAUSE_ACTION_OPTIONS),
            vol.Optional("until"): str,
            vol.Optional("pause_id"): str,
        },
    }
)
@websocket_api.async_response
async def ws_resume_zone_pause(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Release exactly the pause displayed by the panel or card."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_resume_zone(
            msg[ATTR_ENTITY_ID], expected_pause=msg["expected_pause"]
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_pause", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/get_room_sensor_schedule",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
    }
)
@websocket_api.async_response
async def ws_get_room_sensor_schedule(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Read a full calendar on demand without expanding recurring live responses."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        result = runtime["scheduler"].get_room_sensor_schedule_configuration(msg[ATTR_ENTITY_ID])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_entity", str(err))
        return
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_zone_preconditioning",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("preconditioning"): PRECONDITIONING_SCHEMA,
        vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_update_zone_preconditioning(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle persisted zone preconditioning setting updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_update_zone_preconditioning(
            msg[ATTR_ENTITY_ID],
            msg["preconditioning"],
            **({"expected_revision": msg["expected_revision"]} if "expected_revision" in msg else {}),
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_preconditioning", str(err))
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/preview_room_sensor_assist",
    vol.Required(ATTR_ENTITY_ID): cv.entity_id,
    vol.Optional("hvac_mode"): vol.In(("heat", "cool")),
    vol.Optional("preconditioning"): PRECONDITIONING_SCHEMA,
    vol.Optional("example"): {
        vol.Optional("temperature"): vol.Coerce(float),
        vol.Optional("target_temp_low"): vol.Coerce(float),
        vol.Optional("target_temp_high"): vol.Coerce(float),
        vol.Optional("climate_temperature"): vol.Coerce(float),
    },
    vol.Optional("cursor"): {
        vol.Required("room_temperature"): vol.Any(int, float),
        vol.Required("leg"): vol.In(("outbound", "return")),
    },
    vol.Optional("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@callback
def ws_preview_room_sensor_assist(hass, connection, msg):
    """Return illustrative decisions without touching configuration or delivery."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    try:
        result = runtime["scheduler"].preview_room_sensor_assist(msg[ATTR_ENTITY_ID],
            **{key: msg[key] for key in ("hvac_mode", "preconditioning", "example", "expected_revision", "cursor") if key in msg})
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_room_assist_example", str(err))
        return
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/resolve_temperature_migration",
        vol.Required("source_unit"): vol.In((CELSIUS, FAHRENHEIT)),
        vol.Required("migration_id"): cv.string,
        vol.Required("expected_revision"): vol.All(vol.Coerce(int), vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_resolve_temperature_migration(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Resolve ambiguous legacy temperatures and restart automatic scheduling."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    storage = runtime["storage"]
    scheduler = runtime["scheduler"]
    entry = runtime["entry"]
    if not _begin_exclusive_operation(
        runtime, connection, msg, "temperature_migration"
    ):
        return
    source_unit = msg["source_unit"]
    target_unit = getattr(storage, "home_assistant_temperature_unit", CELSIUS)
    persisted = False
    try:
        async with getattr(scheduler, "_profile_mutation_lock", nullcontext()):
            applied = await storage.async_resolve_temperature_migration(
                source_unit,
                migration_id=msg["migration_id"],
                expected_revision=msg["expected_revision"],
            )
    except ValueError as err:
        runtime["operation_active"] = None
        scheduler.set_temperature_migration_blocked(
            storage.temperature_migration_required
        )
        connection.send_error(msg["id"], "invalid_temperature_migration", str(err))
        return
    except Exception as err:
        runtime["operation_active"] = None
        scheduler.set_temperature_migration_blocked(
            storage.temperature_migration_required
        )
        connection.send_error(msg["id"], "temperature_migration_failed", str(err))
        return
    try:
        persisted = applied
        if applied:
            if not storage.temperature_migration_required:
                await scheduler.async_restore_room_sensor_assist_after_temperature_operation(
                    source_unit, target_unit, reason="temperature_migration"
                )
                scheduler.handle_temperature_unit_change()
        blocked = _finish_exclusive_operation(runtime)
        if not blocked:
            await async_dismiss_temperature_migration_notification(hass, entry.entry_id)
            await scheduler.async_start(
                apply_current_schedule=should_apply_active_schedule_on_startup(entry)
            )
    except Exception as err:  # Recovery must remain visible after persistence.
        if persisted:
            _mark_operation_recovery(runtime, "temperature_migration", err)
            connection.send_error(
                msg["id"],
                "operation_recovery_required",
                "Velair saved the data but could not restore climate state. "
                "The scheduler remains stopped. Reload the Velair integration or "
                "restart Home Assistant to recover. "
                f"Details: {err}",
            )
            return
        raise
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_zone_comfort",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("comfort"): COMFORT_SCHEMA,
    }
)
@websocket_api.async_response
async def ws_update_zone_comfort(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle persisted zone comfort monitoring setting updates."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_update_zone_comfort(
            msg[ATTR_ENTITY_ID],
            msg["comfort"],
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_comfort", str(err))
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/reset_zone_preconditioning_settings",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
    }
)
@websocket_api.async_response
async def ws_reset_zone_preconditioning_settings(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Restore default preconditioning settings without deleting learning data."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_reset_zone_preconditioning_settings(
            msg[ATTR_ENTITY_ID]
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_preconditioning", str(err))
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/reset_zone_preconditioning_learning",
        vol.Required(ATTR_ENTITY_ID): cv.entity_id,
        vol.Required("direction"): vol.In(("heat", "cool")),
    }
)
@websocket_api.async_response
async def ws_reset_zone_preconditioning_learning(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete local adaptive preconditioning observations for one zone."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_reset_zone_preconditioning_learning(
            msg[ATTR_ENTITY_ID],
            msg["direction"],
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_preconditioning", str(err))
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/export_data",
        vol.Required("sections"): EXPORT_SECTION_SCHEMA,
    }
)
@callback
def ws_export_data(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Build a portable Velair export payload."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if runtime.get("operation_active"):
        connection.send_error(
            msg["id"],
            "operation_in_progress",
            "Another Velair data operation is in progress",
        )
        return
    connection.send_result(
        msg["id"],
        _build_export_payload(runtime, msg["sections"]),
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/import_data",
        vol.Required("payload"): dict,
        vol.Required("sections"): EXPORT_SECTION_SCHEMA,
    }
)
@websocket_api.async_response
async def ws_import_data(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Import selected sections from a portable Velair payload."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        import_data = _build_import_data(runtime, msg["payload"], msg["sections"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_import", str(err))
        return

    if not _begin_exclusive_operation(runtime, connection, msg, "portable_import"):
        return

    startup_option = import_data.pop("apply_active_schedule_on_startup", None)
    scheduler = runtime["scheduler"]
    source_unit = getattr(runtime["storage"], "effective_temperature_unit", CELSIUS)
    target_unit = getattr(runtime["storage"], "effective_temperature_unit", CELSIUS)
    persisted = False
    try:
        await scheduler.async_replace_portable_data(**import_data)
        persisted = True
        if startup_option is not None:
            entry = runtime["entry"]
            next_options = {
                **entry.options,
                CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP: bool(startup_option),
            }
            hass.config_entries.async_update_entry(entry, options=next_options)
        if not runtime["storage"].temperature_migration_required:
            await scheduler.async_restore_room_sensor_assist_after_temperature_operation(
                source_unit, target_unit, reason="portable_import"
            )
        blocked = _finish_exclusive_operation(runtime)
        if not blocked:
            await scheduler.async_start(apply_current_schedule=False)
    except Exception as err:
        if persisted or getattr(err, "velair_import_persisted", False):
            _mark_operation_recovery(runtime, "portable_import", err)
            connection.send_error(
                msg["id"],
                "operation_recovery_required",
                "Velair saved the imported data but could not restore climate state. "
                "The scheduler remains stopped. Reload the Velair integration or "
                "restart Home Assistant to recover. "
                f"Details: {err}",
            )
            return
        runtime["operation_active"] = None
        scheduler.set_temperature_migration_blocked(
            runtime["storage"].temperature_migration_required
        )
        connection.send_error(msg["id"], "invalid_import", str(err))
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/reset_data",
        vol.Required("confirmation"): vol.Equal("reset"),
    }
)
@websocket_api.async_response
async def ws_reset_data(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Reset stored Velair data to defaults for the configured thermostats."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    storage = runtime["storage"]
    if (
        storage.temperature_migration_required
        and not getattr(storage, "legacy_temperature_reset_required", False)
    ):
        _reject_temperature_migration_mutation(runtime, connection, msg)
        return

    entry = runtime["entry"]
    next_options = {
        **entry.options,
        CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP: False,
    }

    scheduler = runtime["scheduler"]
    if not _begin_exclusive_operation(runtime, connection, msg, "data_reset"):
        return
    source_unit = getattr(storage, "effective_temperature_unit", CELSIUS)
    persisted = False
    try:
        async with getattr(scheduler, "_profile_mutation_lock", nullcontext()):
            await storage.async_reset_to_defaults()
        persisted = True
        hass.config_entries.async_update_entry(entry, options=next_options)
        await scheduler.async_prepare_data_reset()
        target_unit = getattr(storage, "effective_temperature_unit", CELSIUS)
        if not storage.temperature_migration_required:
            await scheduler.async_restore_room_sensor_assist_after_temperature_operation(
                source_unit, target_unit, reason="data_reset"
            )
            scheduler.handle_temperature_unit_change()
        runtime["diagnostics"].async_reset_runtime_evidence()
        blocked = _finish_exclusive_operation(runtime)
        if not blocked:
            await async_dismiss_temperature_migration_notification(hass, entry.entry_id)
            await scheduler.async_start(apply_current_schedule=False)
    except Exception as err:
        if persisted:
            _mark_operation_recovery(runtime, "data_reset", err)
            connection.send_error(
                msg["id"],
                "operation_recovery_required",
                "Velair reset the stored data but could not restore climate state. "
                "The scheduler remains stopped. Reload the Velair integration or "
                "restart Home Assistant to recover. "
                f"Details: {err}",
            )
            return
        runtime["operation_active"] = None
        blocker = getattr(scheduler, "set_temperature_migration_blocked", None)
        if blocker is not None:
            blocker(storage.temperature_migration_required)
        raise
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delete_schedule_template",
        vol.Required(ATTR_KEY): cv.string,
        vol.Optional("expected_revision"): int,
    }
)
@websocket_api.async_response
async def ws_delete_schedule_template(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handle custom schedule template deletion."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return

    scheduler = runtime["scheduler"]
    try:
        if _reject_temperature_migration_mutation(runtime, connection, msg):
            return
        await scheduler.async_delete_schedule_template(msg[ATTR_KEY], **({"expected_revision": msg["expected_revision"]} if "expected_revision" in msg else {}))
    except ValueError as err:
        _send_configuration_error(connection, msg, err, "invalid_template")
        return

    connection.send_result(msg["id"], _build_schedule_response(runtime))


def _get_runtime(hass: HomeAssistant, *, synchronize_blocking: bool = True) -> dict[str, Any] | None:
    """Return the active runtime dictionary."""
    entries = hass.data.get(DOMAIN, {})
    entry_runtimes = [
        runtime
        for key, runtime in entries.items()
        if isinstance(key, str) and key != API_REGISTERED
    ]
    runtime = entry_runtimes[0] if entry_runtimes else None
    if runtime is not None and synchronize_blocking:
        runtime["scheduler"].set_temperature_migration_blocked(bool(
            runtime["storage"].temperature_migration_required
            or runtime.get("operation_active")
            or runtime.get("operation_recovery")
        ))
    return runtime


def _reject_temperature_migration_mutation(
    runtime: dict[str, Any],
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> bool:
    """Reject writes while the source unit of legacy temperatures is unresolved."""
    if runtime.get("operation_active"):
        connection.send_error(
            msg["id"],
            "operation_in_progress",
            "Another Velair data operation is in progress",
        )
        return True
    if runtime.get("operation_recovery"):
        connection.send_error(
            msg["id"],
            "operation_recovery_required",
            "Velair is stopped because a persisted data operation needs recovery",
        )
        return True
    if not runtime["storage"].temperature_migration_required:
        return False
    connection.send_error(
        msg["id"],
        "temperature_migration_required",
        "The Velair scheduler is stopped until the existing temperature unit is confirmed",
    )
    return True


def _begin_exclusive_operation(
    runtime: dict[str, Any],
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    operation: str,
) -> bool:
    """Acquire the runtime-wide write guard and stop scheduler side effects."""
    if runtime.get("operation_active") or runtime.get("operation_recovery"):
        _reject_temperature_migration_mutation(runtime, connection, msg)
        return False
    runtime["operation_active"] = operation
    blocker = getattr(runtime["scheduler"], "set_temperature_migration_blocked", None)
    if blocker is not None:
        blocker(True)
    return True


def _finish_exclusive_operation(runtime: dict[str, Any]) -> bool:
    """Release a successful operation and return whether scheduling stays blocked."""
    runtime["operation_active"] = None
    blocked = bool(
        runtime["storage"].temperature_migration_required
        or runtime.get("operation_recovery")
    )
    blocker = getattr(runtime["scheduler"], "set_temperature_migration_blocked", None)
    if blocker is not None:
        blocker(blocked)
    return blocked


def _mark_operation_recovery(
    runtime: dict[str, Any], operation: str, err: Exception
) -> None:
    """Keep scheduling stopped after a failure following persisted mutation."""
    runtime["operation_active"] = None
    runtime["operation_recovery"] = {
        "operation": operation,
        "phase": "recovery",
        "persisted": True,
        "message": str(err),
    }
    blocker = getattr(runtime["scheduler"], "set_temperature_migration_blocked", None)
    if blocker is not None:
        blocker(True)
    diagnostics = runtime.get("diagnostics")
    if diagnostics is not None:
        diagnostics.async_runtime_changed()



def _send_configuration_error(connection, msg, err, fallback="invalid_configuration") -> None:
    """Expose typed dependency errors without losing their affected destinations."""
    details = getattr(err, "details", getattr(err, "usages", None))
    if details and hasattr(connection, "send_message"):
        connection.send_message({"id": msg["id"], "type": "result", "success": False, "error": {"code": getattr(err, "code", fallback), "message": str(err), "details": details}})
    else:
        connection.send_error(msg["id"], getattr(err, "code", fallback), str(err))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/set_block_preset",
    vol.Optional("key"): cv.string,
    vol.Required("name"): cv.string,
    vol.Required("config"): dict,
    vol.Optional("color"): vol.Any(None, str),
    vol.Required("expected_revision"): int,
})
@websocket_api.async_response
async def ws_set_block_preset(hass, connection, msg) -> None:
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        appearance = {"color": msg["color"]} if "color" in msg else {}
        await runtime["scheduler"].async_set_block_preset(
            msg["name"], msg["config"], msg.get("key"),
            expected_revision=msg["expected_revision"], **appearance,
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/delete_block_preset",
    vol.Required("key"): cv.string,
    vol.Required("expected_revision"): int,
})
@websocket_api.async_response
async def ws_delete_block_preset(hass, connection, msg) -> None:
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_delete_block_preset(msg["key"], expected_revision=msg["expected_revision"])
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/preview_schedule_template_update",
    vol.Optional("key"): cv.string,
    vol.Required("name"): cv.string,
    vol.Required("blocks"): [TEMPLATE_BLOCK_SCHEMA],
    vol.Optional("assignments"): [dict],
    vol.Optional("expected_revision"): vol.All(vol.Coerce(int), vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_preview_schedule_template_update(hass, connection, msg) -> None:
    await _configuration_preview(hass, connection, msg, "preview_schedule_template_update", msg["name"], msg["blocks"], msg.get("key"), **{key: msg[key] for key in ("assignments", "expected_revision") if key in msg})


TEMPLATE_APPLICATION_WS_FIELDS = {
    vol.Required("template_key"): str,
    vol.Required("source"): vol.In(("default", "profile")),
    vol.Optional("profile_key"): str,
    vol.Required("day_layout_key"): vol.In(("individual", "weekdays_weekend", "all")),
    vol.Required("mode"): vol.In(("copy", "hours", "full")),
    vol.Required("groups"): [dict],
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
}


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/preview_template_application",
    **TEMPLATE_APPLICATION_WS_FIELDS,
})
@websocket_api.async_response
async def ws_preview_template_application(hass, connection, msg):
    await _configuration_preview(hass, connection, msg, "preview_template_application", **{key: value for key, value in msg.items() if key not in ("id", "type")})


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/apply_template_application",
    **TEMPLATE_APPLICATION_WS_FIELDS,
})
@websocket_api.async_response
async def ws_apply_template_application(hass, connection, msg):
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_apply_template_application(**{key: value for key, value in msg.items() if key not in ("id", "type")})
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/preview_profile",
    vol.Required("profile"): dict,
})
@websocket_api.async_response
async def ws_preview_profile(hass, connection, msg) -> None:
    await _configuration_preview(hass, connection, msg, "preview_profile", msg["profile"])


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/preview_daily_schedule",
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("weekday"): vol.In(WEEKDAYS),
    vol.Optional("blocks"): [SCHEDULE_BLOCK_SCHEMA],
    vol.Optional("template_link"): dict,
})
@websocket_api.async_response
async def ws_preview_daily_schedule(hass, connection, msg) -> None:
    try:
        _daily_schedule_choice(msg)
    except (ValueError, vol.Invalid) as err:
        _send_configuration_error(connection, msg, err)
        return
    await _configuration_preview(hass, connection, msg, "preview_daily_schedule", msg["entity_id"], msg["weekday"], msg.get("blocks"), template_link=msg.get("template_link"))


TARGET_RANGE_POLICY_FIELDS = {
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("target_range_modes"): [vol.In([mode for mode in HVAC_MODE_OPTIONS if mode != "off"])],
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
    vol.Optional("corrections"): dict,
}


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview_target_range_policy", **TARGET_RANGE_POLICY_FIELDS})
@websocket_api.async_response
async def ws_preview_target_range_policy(hass, connection, msg):
    await _configuration_preview(hass, connection, msg, "preview_target_range_policy",
        **{key: value for key, value in msg.items() if key not in ("id", "type")})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/apply_target_range_policy", **TARGET_RANGE_POLICY_FIELDS})
@websocket_api.async_response
async def ws_apply_target_range_policy(hass, connection, msg):
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_apply_target_range_policy(
            **{key: value for key, value in msg.items() if key not in ("id", "type")})
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/update_zone_range_reference",
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("target_range_reference"): {
        vol.Optional("heat"): vol.In(["low", "high"]),
        vol.Optional("cool"): vol.In(["low", "high"]),
    },
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_update_zone_range_reference(hass, connection, msg):
    """Save the device's shared Room Assist and preparation interpretation."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_update_zone_range_reference(
            msg["entity_id"], msg["target_range_reference"], msg["expected_revision"]
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/update_zone_target_temp_step_alignment",
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("target_temp_step_alignment"): vol.In(["minimum", "zero"]),
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_update_zone_target_temp_step_alignment(hass, connection, msg):
    """Save the zone's absolute temperature increment origin."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_update_zone_target_temp_step_alignment(
            msg["entity_id"], msg["target_temp_step_alignment"], msg["expected_revision"]
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/update_zone_delivery_retries",
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("automatic_delivery_retries"): bool,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_update_zone_delivery_retries(hass, connection, msg):
    """Save automatic delivery retries for one locally controlled zone."""
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await runtime["scheduler"].async_update_zone_delivery_retries(
            msg["entity_id"], msg["automatic_delivery_retries"], msg["expected_revision"]
        )
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], _build_schedule_response(runtime))


ROOM_GROUP_FIELDS = {
    vol.Required("group"): dict,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
    vol.Optional("source_entity_id"): climate_entity_id,
}


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview_room_group", **ROOM_GROUP_FIELDS})
@websocket_api.async_response
async def ws_preview_room_group(hass, connection, msg):
    """Review membership, adopted configuration and discarded learning."""
    try:
        await _configuration_preview(hass, connection, msg, "preview_room_group",
            **{key: value for key, value in msg.items() if key not in ("id", "type")})
    except Exception as err:
        _send_room_group_operation_error(connection, msg, err,
            "room_group_preview_failed", "Could not preview the room group.")


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/set_room_group", **ROOM_GROUP_FIELDS})
@websocket_api.async_response
async def ws_set_room_group(hass, connection, msg):
    await _room_group_mutation(hass, connection, msg, "async_set_room_group",
        **{key: value for key, value in msg.items() if key not in ("id", "type")})


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/remove_room_group",
    vol.Required("group_id"): climate_entity_id,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def ws_remove_room_group(hass, connection, msg):
    await _room_group_mutation(hass, connection, msg, "async_remove_room_group",
        group_id=msg["group_id"], expected_revision=msg["expected_revision"])


async def _room_group_mutation(hass, connection, msg, method, **kwargs):
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        await getattr(runtime["scheduler"], method)(**kwargs)
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    except Exception as err:
        saving = method == "async_set_room_group"
        _send_room_group_operation_error(connection, msg, err,
            "room_group_save_failed" if saving else "room_group_remove_failed",
            "Could not complete the room group save." if saving else "Could not complete dissolving the room group.",
            "Reload the panel before retrying.")
        return
    try:
        response = _build_schedule_response(runtime)
    except Exception as err:
        action = "saved" if method == "async_set_room_group" else "dissolved"
        _send_room_group_operation_error(connection, msg, err,
            "room_group_response_failed",
            f"The room group was {action}, but Velair could not refresh its state.",
            "Reload the panel before making further changes.")
        return
    connection.send_result(msg["id"], response)


def _send_room_group_operation_error(connection, msg, err, code, message, recovery=""):
    """Keep unexpected group failures actionable while logging their traceback."""
    _LOGGER.exception("%s", message)
    reason = str(err).strip() or type(err).__name__
    connection.send_error(msg["id"], code,
        " ".join(part for part in (message, recovery, f"Reason: {reason}") if part))


async def _configuration_preview(hass, connection, msg, method, *args, **kwargs) -> None:
    runtime = _get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], "not_loaded", "Integration is not loaded")
        return
    if _reject_temperature_migration_mutation(runtime, connection, msg):
        return
    try:
        result = getattr(runtime["scheduler"], method)(*args, **kwargs)
    except ValueError as err:
        _send_configuration_error(connection, msg, err)
        return
    connection.send_result(msg["id"], result)


@trace_save_operation("response")
def _build_schedule_response(runtime: dict[str, Any]) -> dict[str, Any]:
    """Build the schedule API response."""
    snapshot = getattr(runtime["scheduler"], "observation_snapshot", nullcontext)
    with snapshot():
        observe = getattr(runtime["scheduler"], "_observe", None)
        if callable(observe):
            return observe("api_schedule", "", lambda: _build_schedule_response_snapshot(runtime))
        return _build_schedule_response_snapshot(runtime)


def _build_schedule_response_snapshot(runtime: dict[str, Any]) -> dict[str, Any]:
    """Serialize one synchronous scheduler observation."""
    scheduler = runtime["scheduler"]
    storage = runtime["storage"]
    entry = runtime["entry"]
    configuration_getter = getattr(scheduler, "get_published_configuration_summary", None)
    if not callable(configuration_getter):
        configuration_getter = getattr(scheduler, "get_published_configuration", None)
    configuration = configuration_getter() if callable(configuration_getter) else storage.data
    stored_data = serialize_schedule_data(configuration)
    project_library_order(stored_data)
    resources = getattr(scheduler, "get_configuration_resources", lambda: {})()
    if "block_presets" in resources:
        resources["block_presets"] = ordered_library_items(
            {**stored_data, "block_presets": resources["block_presets"]}, "block_presets")
    settings = {
        **stored_data["settings"],
        CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP: (
            should_apply_active_schedule_on_startup(entry)
        ),
    }

    return {
        **resources,
        "configured_entities": list(getattr(storage, "_climate_entities", []) or get_configured_climate_entities(entry)),
        "control_units": list(configuration["zones"]),
        "room_groups": deepcopy(stored_data.get("room_groups", {})),
        "comfort_settings": (scheduler.get_comfort_settings() if scheduler is not None and callable(getattr(scheduler, "get_comfort_settings", None)) else {}),
        "member_to_unit": member_to_unit(stored_data.get("room_groups", {})),
        "control_unit_states": {
            entity: {"state": state.state, "attributes": dict(state.attributes)}
            for entity in stored_data.get("room_groups", {})
            if hasattr(scheduler, "climate_state") and (state := scheduler.climate_state(entity)) is not None
        },
        "group_delivery_status": {
            entity: scheduler.group_delivery_status(entity)
            for entity in stored_data.get("room_groups", {})
        } if hasattr(scheduler, "group_delivery_status") else {},
        "temperature_unit": getattr(storage, "effective_temperature_unit", CELSIUS),
        "home_assistant_temperature_unit": getattr(
            storage, "home_assistant_temperature_unit", CELSIUS
        ),
        "temperature_migration": (
            storage.temperature_migration_status()
            if hasattr(storage, "temperature_migration_status")
            else {"required": False, "reason": None}
        ),
        "operation_recovery": runtime.get("operation_recovery"),
        "operation_status": getattr(scheduler, "operation_status", None),
        "global": stored_data["global"],
        "planned_return": stored_data["planned_return"],
        "planned_return_status": getattr(scheduler, "get_planned_return_status", lambda: {"state": "disabled", "occupancy": "unknown", "return_at": None, "absence_confirm_at": None, "zones": [], "error": None, "origin": None, "sources": [], "can_start": False})(),
        "profiles": stored_data.get("profiles", []),
        "active_profile_ids": stored_data["global"].get("active_profile_ids", []),
        "profile_selection": deepcopy(getattr(scheduler, "profile_selection", {
            "base_profile_ids": stored_data["global"].get("active_profile_ids", []),
            "base_mode_id": stored_data["global"].get("active_mode_id"),
            "zone_profile_overrides": {},
        })),
        "effective_zone_profiles": deepcopy(getattr(scheduler, "effective_zone_profiles", {})),
        "effective_profile_ids": list(getattr(scheduler, "effective_profile_ids", [])),
        "modes": stored_data.get("modes", []),
        "active_mode_id": stored_data["global"].get(
            "active_mode_id"
        ),
        "settings": settings,
        "shared_demand_status": runtime["shared_demand"].get_statuses() if runtime.get("shared_demand") else {},
        "zones": {entity: {**zone, "target_format_policy": scheduler.get_target_format_policy(entity)}
                  for entity, zone in stored_data["zones"].items()} if hasattr(scheduler, "get_target_format_policy") else stored_data["zones"],
        "external_execution": (
            runtime["external_execution"].describe(configuration)
            if runtime.get("external_execution") is not None
            else {"systems": [], "zones": {}}
        ),
        "operational_status": scheduler.get_operational_status(),
        "next_event": _serialize_event(scheduler.next_event),
        "next_events": [
            _serialize_event(event)
            for event in _schedule_response_next_events(scheduler)
        ],
        "next_effective_events": [
            _serialize_effective_event(row)
            for row in getattr(scheduler, "get_next_effective_events", lambda: [])()
        ],
        "active_overrides": scheduler.get_active_overrides(),
        "room_sensor_assist": (
            {} if getattr(scheduler, "temperature_migration_blocked", False)
            else scheduler.get_room_sensor_assist_statuses()
        ),
        "comfort": (
            {} if getattr(scheduler, "temperature_migration_blocked", False)
            else scheduler.get_comfort_assessments()
        ),
        "zone_runtime": (
            {} if getattr(scheduler, "temperature_migration_blocked", False)
            else getattr(scheduler, "get_zone_runtime_statuses", lambda: {})()
        ),
        "preconditioning_learning": _build_preconditioning_learning_response(
            stored_data,
            _runtime_climate_manager(runtime),
            scheduler,
            runtime.get("diagnostics"),
        ),
        "templates": stored_data.get("templates", []),
        "versions": {
            "export_format": EXPORT_FORMAT,
            "portable_model": EXPORT_MODEL_VERSION,
            "storage": STORAGE_VERSION,
            "model": stored_data["version"],
            "integration": INTEGRATION_VERSION,
        },
    }


def _reference_dependencies(value: Any) -> tuple[set[str], set[str]]:
    """Find resource references in raw portable configuration."""
    presets: set[str] = set()
    templates: set[str] = set()
    if isinstance(value, dict):
        if isinstance(value.get("preset_key"), str):
            presets.add(value["preset_key"])
        if isinstance(value.get("template_key"), str):
            templates.add(value["template_key"])
        for item in value.values():
            found_presets, found_templates = _reference_dependencies(item)
            presets.update(found_presets)
            templates.update(found_templates)
    elif isinstance(value, list):
        for item in value:
            found_presets, found_templates = _reference_dependencies(item)
            presets.update(found_presets)
            templates.update(found_templates)
    return presets, templates


def _with_dependency_sections(sections: list[str], payload: dict[str, Any]) -> list[str]:
    selected = list(sections)
    if "planned_return" in selected:
        routine = payload.get("planned_return", {})
        for endpoint in ("away", "destination"):
            target = target_from_mapping(routine, endpoint)
            dependencies = ("modes", "profiles") if target["kind"] == "mode" else ("profiles",) if target["kind"] == "profile" else ()
            for section in dependencies:
                # Export always supplies its catalogues. Partial imports may
                # intentionally resolve a target against existing local data.
                if section in payload and section not in selected:
                    selected.append(section)
    if "member_comfort" in selected or "room_groups" in selected or (payload.get("room_groups") and any(section in selected for section in ("zones", "profiles", "preconditioning_learning"))):
        for section in ("room_groups", "zones", "profiles"):
            if section not in payload:
                raise ValueError(f"Room group portability requires {section}")
            if section not in selected:
                selected.append(section)
    if "room_groups" in selected and "member_comfort" in payload and "member_comfort" not in selected:
        selected.append("member_comfort")
    while True:
        presets, templates = _reference_dependencies({key: payload.get(key) for key in selected})
        previous = len(selected)
        for section, needed in (("templates", templates), ("block_presets", presets)):
            if needed and section not in selected:
                if section not in payload:
                    raise ValueError(f"Referenced {section} are missing from the portable file")
                selected.append(section)
        if len(selected) == previous:
            break
    return selected


def _normalize_portable_day_layouts(data):
    """Ignore retired libraries and repair their references during portability."""
    from .day_layouts import normalize_day_layout_key
    data.pop("day_layouts", None)
    zones = data.get("zones", {})
    if isinstance(zones, dict):
        for zone in zones.values():
            if isinstance(zone, dict):
                zone["day_layout_key"] = normalize_day_layout_key(zone.get("day_layout_key"))
    profiles = data.get("profiles", [])
    if isinstance(profiles, list):
        for profile in profiles:
            if not isinstance(profile, dict) or not isinstance(profile.get("zones"), dict):
                continue
            for zone in profile["zones"].values():
                if isinstance(zone, dict) and zone.get("behavior") == "schedule":
                    zone["day_layout_key"] = normalize_day_layout_key(zone.get("day_layout_key"))


def _build_export_payload(
    runtime: dict[str, Any],
    sections: list[str],
) -> dict[str, Any]:
    """Build a versioned portable export payload."""
    storage = runtime["storage"]
    entry = runtime["entry"]
    raw_data = getattr(storage, "raw_data", None)
    stored_data = (
        raw_data()
        if callable(raw_data)
        else serialize_schedule_data(storage.data)
    )
    stored_data = deepcopy(stored_data)
    _normalize_portable_day_layouts(stored_data)
    sections = _with_dependency_sections(sections, stored_data)
    exported_sections: dict[str, Any] = {}
    if "member_comfort" in sections:
        exported_sections["member_comfort"] = deepcopy(stored_data.get("member_comfort", {}))
    if "room_groups" in sections:
        exported_sections["room_groups"] = deepcopy(stored_data.get("room_groups", {}))
    if "block_presets" in sections:
        exported_sections["block_presets"] = deepcopy(stored_data.get("block_presets", []))

    if "zones" in sections:
        exported_sections["zones"] = _export_zones(stored_data["zones"])
    if "templates" in sections:
        exported_sections["templates"] = deepcopy(stored_data["templates"])
    if "settings" in sections:
        exported_sections["settings"] = {
            **deepcopy(stored_data["settings"]),
            CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP: (
                should_apply_active_schedule_on_startup(entry)
            ),
        }
        exported_sections["settings"].pop("shared_demand_cleanup", None)
    if "preconditioning_learning" in sections:
        exported_sections["preconditioning_learning"] = (
            _export_preconditioning_learning(stored_data)
        )
    if "profiles" in sections:
        exported_sections["profiles"] = deepcopy(stored_data.get("profiles", []))
    if "modes" in sections:
        exported_sections["modes"] = deepcopy(
            stored_data.get("modes", [])
        )

    if "planned_return" in sections:
        exported_sections["planned_return"] = deepcopy(stored_data.get("planned_return", {}))

    # Keep exports readable by the oldest importer supporting the selected settings.
    model_version = DEFAULT_EXPORT_MODEL_VERSION
    supplies = exported_sections.get("settings", {}).get("shared_demand_groups", [])
    for supply in supplies if isinstance(supplies, list) else ():
        if not isinstance(supply, dict):
            continue
        zones = supply.get("zones")
        if "demand_source" in supply or (
            isinstance(zones, dict)
            and any(isinstance(zone, dict) and "demand_source" in zone for zone in zones.values())
        ):
            model_version = 34
            break
    if any("target_temp_step_alignment" in zone for zone in exported_sections.get("zones", {}).values()):
        model_version = 35
    if exported_sections.get("planned_return", {}).get("destination_target") == {"kind": "previous"}:
        model_version = 36
    if any("automatic_delivery_retries" in zone for zone in exported_sections.get("zones", {}).values()):
        model_version = 37
    if exported_sections.get("settings", {}).get("hvac_compatibility_groups"):
        model_version = 38
    if _exports_outdoor_sensors(exported_sections):
        model_version = 39
    if _has_initial_profile_shutdown(exported_sections.get("profiles", [])):
        model_version = 40
    return {
        "format": EXPORT_FORMAT,
        "model_version": model_version,
        "temperature_unit": getattr(storage, "effective_temperature_unit", CELSIUS),
        "exported_at": datetime.now(UTC).isoformat(),
        "sections": exported_sections,
    }


def _has_initial_profile_shutdown(profiles: list[dict[str, Any]]) -> bool:
    return any(
        zone.get("behavior") == "pause" and zone.get("action") == ZONE_PAUSE_ACTION_TURN_OFF_ONCE
        for profile in profiles for zone in profile["zones"].values()
    )


def _exports_outdoor_sensors(sections: dict[str, Any]) -> bool:
    """A reference needs model 39 even in a zones-only export."""
    if "outdoor_sensors" in sections.get("settings", {}):
        return True
    for zone in sections.get("zones", {}).values():
        if zone.get("preconditioning", {}).get("use_global_outdoor_temperature"):
            return True
        if _uses_global_comfort_sensor(zone.get("comfort", {})):
            return True
    return any(_uses_global_comfort_sensor(config)
               for config in sections.get("member_comfort", {}).values())


def _uses_global_comfort_sensor(config: dict[str, Any]) -> bool:
    return bool(config.get("use_global_outdoor_temperature") or config.get("use_global_outdoor_humidity"))


def _build_import_data(
    runtime: dict[str, Any],
    payload: dict[str, Any],
    sections: list[str],
) -> dict[str, Any]:
    """Validate a portable import payload and return normalized scheduler data."""
    payload_sections = deepcopy(_validate_import_payload(payload))
    _normalize_portable_day_layouts(payload_sections)
    if payload["model_version"] < 14:
        raw_zones = payload_sections.get("zones", {})
        legacy_zones = list(raw_zones.values()) if isinstance(raw_zones, dict) else []
        raw_profiles = payload_sections.get("profiles", [])
        for profile in raw_profiles if isinstance(raw_profiles, list) else []:
            if isinstance(profile, dict) and isinstance(profile.get("zones"), dict):
                legacy_zones.extend(profile["zones"].values())
        for zone in legacy_zones:
            links = zone.get("template_links", {}) if isinstance(zone, dict) else {}
            for link in links.values() if isinstance(links, dict) else []:
                if isinstance(link, dict):
                    if link.get("mode", "hours") != "hours":
                        raise ValueError("Older portable models only support template hours links")
                    link["mode"] = "hours"
    sections = _with_dependency_sections(sections, payload_sections)
    storage = runtime["storage"]
    payload_unit = payload.get("temperature_unit", CELSIUS)
    target_unit = getattr(storage, "effective_temperature_unit", CELSIUS)
    current_zones = storage.data["zones"]
    import_data: dict[str, Any] = {}
    if "room_groups" in sections:
        physical = list(getattr(storage, "_climate_entities", []) or get_configured_climate_entities(runtime["entry"]))
        imported_groups = normalize_room_groups(payload_sections.get("room_groups"), physical)
        if "zones" not in sections or "profiles" not in sections:
            raise ValueError("Room group import requires zones and profiles")
        from .room_groups import remove_group_candidate
        baseline = deepcopy(storage.data)
        for group_id in list(baseline.get("room_groups", {})):
            baseline = remove_group_candidate(baseline, group_id)
        baseline["room_groups"] = imported_groups
        baseline = normalize_schedule_data(baseline, physical)
        current_zones = baseline["zones"]
        import_data["room_groups"] = imported_groups
        # Local profile references cannot outlive a replaced ownership graph.
        import_data["zones"] = deepcopy(current_zones)

    missing_sections = [
        section for section in sections if section not in payload_sections
    ]
    if missing_sections:
        raise ValueError(
            f"Import file does not contain: {', '.join(missing_sections)}"
        )

    selected_payload = {
        section: deepcopy(payload_sections[section]) for section in sections
    }
    if "zones" in sections and payload["model_version"] < 33:
        raw_zones = selected_payload["zones"]
        if isinstance(raw_zones, dict):
            for entity_id, zone in raw_zones.items():
                if entity_id not in current_zones or not isinstance(zone, dict):
                    continue
                pre = zone.get("preconditioning")
                if isinstance(pre, dict) and (
                    pre.get("room_sensor_assist_shutdown_enabled") is True
                    or pre.get("room_sensor_assist_minimum_on_seconds", 0) != 0
                    or pre.get("room_sensor_assist_minimum_off_seconds", 0) != 0
                ):
                    raise ValueError("Room Assist equipment shutdown requires portable model 33")
    if "zones" in sections and payload["model_version"] < 32:
        raw_zones = selected_payload["zones"]
        if isinstance(raw_zones, dict):
            for entity_id, zone in raw_zones.items():
                if entity_id not in current_zones or not isinstance(zone, dict):
                    continue
                pre = zone.get("preconditioning")
                if isinstance(pre, dict) and (
                    pre.get("room_sensor_assist_withdrawal_margin") is not None
                    or pre.get("room_sensor_assist_target_limit_enabled") is True
                ):
                    raise ValueError("Split Room Assist margins and target limits require portable model 32")
    validated_selected_profiles = None
    if "profiles" in sections:
        validated_selected_profiles = validate_climate_profiles(
            selected_payload["profiles"],
            list(current_zones),
        )
        if payload["model_version"] < 40 and _has_initial_profile_shutdown(validated_selected_profiles):
            raise ValueError("Turning off once on Profile pause requires portable model 40")
    target_profiles = (
        validated_selected_profiles
        if validated_selected_profiles is not None
        else storage.data.get("profiles", [])
    )
    if "modes" in sections:
        validate_modes(
            selected_payload["modes"],
            {
                profile["key"]: set(profile.get("zones", {}))
                for profile in target_profiles
                if isinstance(profile, dict) and isinstance(profile.get("key"), str)
            },
        )
    if "zones" in sections:
        _validate_portable_zone_schedules(
            selected_payload["zones"], current_zones, payload_unit, payload["model_version"]
        )
    if "templates" in sections:
        _validate_portable_templates(selected_payload["templates"])
    if "member_comfort" in selected_payload:
        members = selected_payload["member_comfort"]
        owned = member_to_unit(import_data.get("room_groups", {}))
        if (not isinstance(members, dict)
                or any(entity not in owned or not isinstance(config, dict)
                       for entity, config in members.items())):
            raise ValueError("Member Comfort settings must belong to configured grouped climates")
        _validate_portable_zone_schedules(
            {entity: {"comfort": config} for entity, config in members.items()},
            {entity: {} for entity in owned}, payload_unit, payload["model_version"],
        )
    _hydrate_portable_temperature_defaults(selected_payload, payload_unit)
    payload_sections = convert_portable_temperature_data(
        selected_payload,
        payload_unit,
        target_unit,
        getattr(storage, "_hass", None),
        current_zones=current_zones,
    )

    if "zones" in sections:
        import_data["zones"] = _normalize_import_zones(
            payload_sections["zones"],
            current_zones,
        )
    if "room_groups" in sections:
        physical = list(getattr(storage, "_climate_entities", []) or get_configured_climate_entities(runtime["entry"]))
        imported = normalize_schedule_data({**import_data, "member_comfort": payload_sections.get("member_comfort", {})}, physical)
        import_data["member_comfort"] = imported["member_comfort"]
    if "templates" in sections:
        raw_templates = payload_sections["templates"]
        if not isinstance(raw_templates, list):
            raise ValueError("Templates section is not valid")
        import_data["templates"] = normalize_schedule_templates(raw_templates)
    if "settings" in sections:
        raw_settings = payload_sections["settings"]
        if not isinstance(raw_settings, dict):
            raise ValueError("Settings section is not valid")
        if "hvac_compatibility_groups" in raw_settings and payload["model_version"] < 38:
            raise ValueError("HVAC compatibility groups require portable model 38")
        if "outdoor_sensors" in raw_settings and payload["model_version"] < 39:
            raise ValueError("Global outdoor sensors require portable model 39")
        from .shared_demand_config import normalize_groups

        # Importing configuration must not energize a physical supply.
        groups = normalize_groups(raw_settings.get("shared_demand_groups", []), list(current_zones))
        for group in groups:
            group["enabled"] = False
            group["suspended"] = True
            group["suspension_reason"] = "imported"
        raw_settings["shared_demand_groups"] = groups
        raw_settings.pop("shared_demand_cleanup", None)
        # Local retirement intent is merged at the locked scheduler commit,
        # never from an unlocked preview of a concurrent staged save.
        physical = getattr(storage, "_climate_entities", None)
        if physical is None:
            physical = [entity for entity in storage.data["zones"] if entity.startswith("climate.")]
            physical.extend(member_to_unit(storage.data.get("room_groups", {})))
        import_data["settings"] = normalize_panel_settings(
            raw_settings, list(current_zones), physical_entities=physical
        )
        if CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP in raw_settings:
            import_data[CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP] = bool(
                raw_settings[CONF_APPLY_ACTIVE_SCHEDULE_ON_STARTUP]
            )
    if "preconditioning_learning" in sections:
        import_data["preconditioning_learning"] = (
            _normalize_import_preconditioning_learning(
                payload_sections["preconditioning_learning"],
                import_data.get("zones", current_zones),
                model_version=payload["model_version"],
            )
        )
    if "profiles" in sections:
        raw_profiles = payload_sections["profiles"]
        if not isinstance(raw_profiles, list):
            raise ValueError("Profiles section is not valid")
        import_data["profiles"] = validate_climate_profiles(
            raw_profiles,
            list(current_zones),
        )
    if "block_presets" in sections:
        from .schedule_resources import normalize_config
        raw_presets = payload_sections["block_presets"]
        if not isinstance(raw_presets, list):
            raise ValueError("Block presets section is not valid")
        merged_presets = {preset["key"]: deepcopy(preset) for preset in storage.data.get("block_presets", [])}
        imported_keys = set()
        for preset in raw_presets:
            if not isinstance(preset, dict) or not isinstance(preset.get("key"), str) or not preset["key"] or not isinstance(preset.get("name"), str) or not preset["name"].strip():
                raise ValueError("Block preset is not valid")
            if preset["key"] in imported_keys:
                raise ValueError("Duplicate block preset key")
            imported_keys.add(preset["key"])
            restored = {
                "key": preset["key"],
                "name": preset["name"].strip(),
                "config": normalize_config(preset.get("config")),
            }
            color = validate_block_preset_color(preset.get("color"))
            if color is not None:
                restored["color"] = color
            merged_presets[preset["key"]] = restored
        names = [preset["name"].casefold() for preset in merged_presets.values()]
        if len(names) != len(set(names)):
            raise ValueError("Block preset names must be unique")
        import_data["block_presets"] = list(merged_presets.values())
    if "modes" in sections:
        raw_modes = payload_sections["modes"]
        profile_zones = {
            profile["key"]: set(profile.get("zones", {}))
            for profile in import_data.get(
                "profiles", storage.data.get("profiles", [])
            )
        }
        import_data["modes"] = validate_modes(
            raw_modes, profile_zones
        )

    if "planned_return" in sections:
        import_data["planned_return"] = validate_planned_return(
            payload_sections["planned_return"],
            import_data.get("modes", storage.data.get("modes", [])),
            import_data.get("profiles", storage.data.get("profiles", [])),
        )
        if payload["model_version"] < 36 and import_data["planned_return"]["destination_target"]["kind"] == "previous":
            raise ValueError("Restoring the previous setup requires portable model 36")
        # Portability must never authorize a presence automation on another home.
        import_data["planned_return"]["enabled"] = False

    candidate = deepcopy(storage.data)
    candidate.update({key: value for key, value in import_data.items() if key in EXPORT_SECTIONS})
    if "profiles" in import_data and "modes" not in import_data:
        # Match the locked commit: replacing Profiles prunes Modes whose
        # referenced Profiles no longer exist before validating the routine.
        candidate["modes"] = normalize_modes(candidate.get("modes", []), {
            profile["key"]: set(profile.get("zones", {}))
            for profile in candidate.get("profiles", [])
        })
    if "settings" in import_data:
        # Settings may be selected without every resource section. Prune only
        # after selected and retained inventories have been combined.
        import_data["settings"] = library_settings(import_data["settings"], candidate)
        candidate["settings"] = import_data["settings"]
    validate_preconditioning_dependencies(candidate["zones"])
    validate_planned_return(candidate.get("planned_return", {}), candidate.get("modes", []), candidate.get("profiles", []))
    from .schedule_resources import validate_reference_graph
    validate_reference_graph(candidate)
    from .day_layouts import validate_day_layout_references
    validate_day_layout_references(candidate)
    validator = getattr(runtime.get("scheduler"),
                        "_validate_group_candidate" if "room_groups" in import_data else "_validate_configuration_resources", None)
    if callable(validator):
        validator(candidate)
    return import_data


def _hydrate_portable_temperature_defaults(
    sections: dict[str, Any], source_unit: str
) -> None:
    """Add source-unit defaults before a portable payload is converted."""
    settings = sections.get("settings")
    if isinstance(settings, dict):
        settings.setdefault(
            "min_temperature",
            absolute_temperature(DEFAULT_MIN_TEMPERATURE, CELSIUS, source_unit),
        )
        settings.setdefault(
            "max_temperature",
            absolute_temperature(DEFAULT_MAX_TEMPERATURE, CELSIUS, source_unit),
        )

    members = sections.get("member_comfort")
    if isinstance(members, dict):
        _hydrate_portable_temperature_defaults(
            {"zones": {entity: {"comfort": config} for entity, config in members.items()}},
            source_unit,
        )
    zones = sections.get("zones")
    if not isinstance(zones, dict):
        return
    for zone in zones.values():
        if not isinstance(zone, dict):
            continue
        comfort = zone.setdefault("comfort", {})
        if isinstance(comfort, dict):
            comfort.setdefault(
                "temperature_min",
                absolute_temperature(
                    DEFAULT_COMFORT_TEMPERATURE_MIN, CELSIUS, source_unit
                ),
            )
            comfort.setdefault(
                "temperature_max",
                absolute_temperature(
                    DEFAULT_COMFORT_TEMPERATURE_MAX, CELSIUS, source_unit
                ),
            )
            comfort.setdefault(
                "ventilation_temperature_threshold",
                temperature_delta(
                    DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD,
                    CELSIUS,
                    source_unit,
                ),
            )
        preconditioning = zone.setdefault("preconditioning", {})
        if isinstance(preconditioning, dict):
            if "room_sensor_assist_deadband" not in preconditioning:
                legacy_deadband = preconditioning.get(
                    "minimum_delta_temperature"
                )
                try:
                    legacy_deadband = float(legacy_deadband)
                except (TypeError, ValueError):
                    legacy_deadband = None
                maximum = 9.0 if source_unit == FAHRENHEIT else 5.0
                if (
                    legacy_deadband is None
                    or not math.isfinite(legacy_deadband)
                    or not 0 <= legacy_deadband <= maximum
                ):
                    legacy_deadband = (
                        1.0
                        if source_unit == FAHRENHEIT
                        else DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND
                    )
                preconditioning["room_sensor_assist_deadband"] = legacy_deadband
            preconditioning.setdefault(
                "minimum_delta_temperature",
                temperature_delta(
                    DEFAULT_PRECONDITIONING_MINIMUM_DELTA, CELSIUS, source_unit
                ),
            )
            preconditioning.setdefault(
                "room_sensor_assist_max_delta",
                temperature_delta(
                    DEFAULT_ROOM_SENSOR_ASSIST_MAX_DELTA, CELSIUS, source_unit
                ),
            )
            preconditioning.setdefault(
                "fallback_minutes_per_degree",
                rate_per_degree(
                    DEFAULT_PRECONDITIONING_FALLBACK_MINUTES_PER_DEGREE,
                    CELSIUS,
                    source_unit,
                ),
            )


def _validate_import_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate portable payload metadata and return its sections."""
    if payload.get("format") != EXPORT_FORMAT:
        raise ValueError("Import file is not a Velair export")

    model_version = payload.get("model_version")
    if not isinstance(model_version, int) or model_version < 1:
        raise ValueError("Import file has an invalid model version")
    if model_version > EXPORT_MODEL_VERSION:
        raise ValueError("Import file was created by a newer Velair version")
    if model_version == 2 and payload.get("temperature_unit", CELSIUS) != CELSIUS:
        raise ValueError("Portable model version 2 contains Celsius data")
    if payload.get("temperature_unit", CELSIUS) not in (CELSIUS, FAHRENHEIT):
        raise ValueError("Portable temperature_unit must be °C or °F")

    sections = payload.get("sections")
    if not isinstance(sections, dict) or not sections:
        raise ValueError("Import file does not contain importable data")

    return sections


def _export_zones(zones: dict[str, Any]) -> dict[str, Any]:
    """Return portable zone data without temporary runtime overrides."""
    return {
        entity_id: {
            "enabled": bool(zone.get("enabled", True)),
            "schedule": deepcopy(zone.get("schedule", {})),
            "template_links": deepcopy(zone.get("template_links", {})),
            "day_layout_key": zone.get("day_layout_key", "individual"),
            **({"target_range_modes": list(zone["target_range_modes"])} if "target_range_modes" in zone else {}),
            **({"target_range_reference": dict(zone["target_range_reference"])} if "target_range_reference" in zone else {}),
            **({"target_temp_step_alignment": "zero"} if zone.get("target_temp_step_alignment") == "zero" else {}),
            **({"automatic_delivery_retries": False} if zone.get("automatic_delivery_retries") is False else {}),
            "preconditioning": deepcopy(zone.get("preconditioning", {})),
            "comfort": deepcopy(zone.get("comfort", {})),
            "external_change_policy": deepcopy(
                zone.get("external_change_policy", {})
            ),
            **(
                {"target_temp_step_override": zone["target_temp_step_override"]}
                if "target_temp_step_override" in zone
                else {}
            ),
        }
        for entity_id, zone in zones.items()
    }


def _export_preconditioning_learning(
    stored_data: dict[str, Any],
) -> dict[str, Any]:
    """Export normalized learning only for managed climates with samples."""
    zones = stored_data["zones"]
    history_sizes = {
        entity_id: normalize_preconditioning_data(zone.get("preconditioning"))[
            "learning_history_size"
        ]
        for entity_id, zone in zones.items()
    }
    normalized = normalize_preconditioning_learning_data(
        stored_data.get("preconditioning_learning"),
        list(zones),
        history_sizes,
    )
    exported = {
        entity_id: learning
        for entity_id, learning in normalized.items()
        if any(
            learning[direction]["observations"]
            for direction in ("heat", "cool")
        )
    }
    for entity_id, learning in exported.items():
        config = normalize_preconditioning_data(zones[entity_id].get("preconditioning"))
        for direction, key in (("heat", "heating_setpoint_offset"),
                               ("cool", "cooling_setpoint_offset")):
            learning[direction]["setpoint_offset"] = config[key]
    return exported


def _normalize_import_preconditioning_learning(
    raw_learning: Any,
    current_zones: dict[str, Any],
    *,
    model_version: int = EXPORT_MODEL_VERSION,
) -> dict[str, Any]:
    """Normalize learning for matching managed climates and ignore the rest."""
    if not isinstance(raw_learning, dict):
        raise ValueError("Preconditioning learning section is not valid")

    matched_entities = [
        entity_id for entity_id in current_zones if entity_id in raw_learning
    ]
    history_sizes = {
        entity_id: normalize_preconditioning_data(
            current_zones[entity_id].get("preconditioning")
        )["learning_history_size"]
        for entity_id in matched_entities
    }
    normalized = normalize_preconditioning_learning_data(
        raw_learning,
        matched_entities,
        history_sizes,
    )
    for entity_id, learning in normalized.items():
        config = normalize_preconditioning_data(current_zones[entity_id].get("preconditioning"))
        for direction in ("heat", "cool"):
            if learning[direction]["observations"]:
                raw_direction = raw_learning[entity_id].get(direction, {})
                raw_offset = (
                    raw_direction.get("setpoint_offset", 0.0)
                    if model_version >= 28 and isinstance(raw_direction, dict)
                    else 0.0
                )
                try:
                    offset = float(raw_offset)
                except (TypeError, ValueError) as err:
                    raise ValueError("Preconditioning learning offset is not valid") from err
                key = "heating_setpoint_offset" if direction == "heat" else "cooling_setpoint_offset"
                if (not math.isfinite(offset) or offset < 0
                        or not math.isclose(offset, config[key], rel_tol=0, abs_tol=0.000001)):
                    raise ValueError(
                        f"Preconditioning learning offset for {entity_id} ({direction}) "
                        "does not match its configured offset"
                    )
                # Carry the rule through the unlocked preview. The scheduler
                # revalidates it after acquiring its mutation lock, then removes
                # this portable-only metadata before saving internal learning.
                learning[direction]["setpoint_offset"] = offset
            for observation in learning[direction]["observations"]:
                observation["entity_id"] = entity_id
    return {
        entity_id: learning
        for entity_id, learning in normalized.items()
        if any(
            learning[direction]["observations"]
            for direction in ("heat", "cool")
        )
    }


def _build_preconditioning_learning_response(
    stored_data: dict[str, Any],
    climate_manager,
    scheduler=None,
    diagnostics=None,
) -> dict[str, Any]:
    """Build non-portable local adaptive preconditioning status."""
    zones = stored_data["zones"]
    learning = stored_data.get("preconditioning_learning", {})
    response = {
        entity_id: _build_zone_preconditioning_learning_summary(
            zone,
            (scheduler._preconditioning_learning_for_current_source(entity_id, learning.get(entity_id, {}))
             if callable(getattr(scheduler, "_preconditioning_learning_for_current_source", None))
             else learning.get(entity_id, {})),
            climate_manager.supported_hvac_modes(entity_id),
        )
        for entity_id, zone in zones.items()
    }
    activity = getattr(scheduler, "preconditioning_learning_activity", None)
    transition = getattr(diagnostics, "learning_transition", None)
    for entity_id, summary in response.items():
        for direction in ("heat", "cool"):
            if callable(activity):
                current_activity = activity(entity_id, direction)
                if current_activity is not None:
                    summary[direction]["activity"] = current_activity
            if callable(transition):
                last_transition = transition(entity_id, direction)
                if last_transition is not None:
                    summary[direction]["last_transition"] = last_transition
    return response


def _runtime_climate_manager(runtime: dict[str, Any]):
    """Return the climate manager from current or legacy runtime data."""
    scheduler_manager = getattr(runtime.get("scheduler"), "_climate_manager", None)
    if scheduler_manager is not None:
        return scheduler_manager
    climate_manager = runtime.get("climate_manager")
    if climate_manager is not None:
        return climate_manager

    entry = runtime.get("entry")
    runtime_data = getattr(entry, "runtime_data", None)
    climate_manager = getattr(runtime_data, "climate_manager", None)
    if climate_manager is not None:
        return climate_manager

    return getattr(runtime["scheduler"], "_climate_manager")


def _schedule_response_next_events(scheduler) -> list[ClimateEvent]:
    """Return upcoming events intended for the UI response."""
    cached = getattr(scheduler, "next_events_by_zone", None)
    if isinstance(cached, list):
        return cached

    calculate_by_zone = getattr(scheduler, "calculate_next_events_by_zone", None)
    if callable(calculate_by_zone):
        return calculate_by_zone(dt_util.now())

    return list(getattr(scheduler, "next_events", []))


def _build_zone_preconditioning_learning_summary(
    zone: dict[str, Any],
    learning: dict[str, Any],
    supported_hvac_modes: list[str],
) -> dict[str, Any]:
    """Build learning status for one zone."""
    heat_observations = preconditioning_observations_for_direction(learning, "heat")
    cool_observations = preconditioning_observations_for_direction(learning, "cool")

    heat_supported = _supports_preconditioning_direction(supported_hvac_modes, "heat")
    cool_supported = _supports_preconditioning_direction(supported_hvac_modes, "cool")
    raw_preconditioning = zone.get("preconditioning")
    if isinstance(raw_preconditioning, dict) and "room_sensor_schedule" in raw_preconditioning:
        raw_preconditioning = {key: value for key, value in raw_preconditioning.items() if key != "room_sensor_schedule"}
    preconditioning = normalize_preconditioning_data(raw_preconditioning)
    heat = _build_preconditioning_direction_summary(
        heat_observations,
        preconditioning,
        direction="heat",
        supported=heat_supported,
    )
    cool = _build_preconditioning_direction_summary(
        cool_observations,
        preconditioning,
        direction="cool",
        supported=cool_supported,
    )
    ready = heat["status"] == "ready" or cool["status"] == "ready"

    return {
        "status": "ready" if ready else ("learning" if preconditioning["enabled"] else "disabled"),
        "required_samples": MIN_PRECONDITIONING_COMPLETE_SAMPLES,
        "total_samples": len(heat_observations) + len(cool_observations),
        "heat": heat,
        "cool": cool,
    }


def _build_preconditioning_direction_summary(
    observations: list[Any],
    preconditioning: dict[str, Any],
    *,
    direction: str,
    supported: bool,
) -> dict[str, Any]:
    """Build learning status for one preconditioning direction."""
    directional = [
        observation
        for observation in observations
        if isinstance(observation, dict)
    ]
    complete_count = sum(
        1
        for observation in directional
        if observation.get("quality") == "complete" and observation.get("reached") is True
    )
    partial_count = sum(
        1
        for observation in directional
        if observation.get("quality") == "partial" and observation.get("reached") is False
    )
    invalid_count = sum(
        1 for observation in directional if observation.get("quality") == "invalid"
    )
    status = (
        "ready"
        if complete_count >= MIN_PRECONDITIONING_COMPLETE_SAMPLES
        else "learning"
    )
    model_source = "history" if status == "ready" else "initial_model"
    last_observation = directional[-1] if directional else None
    active_comfort_percentile = preconditioning_comfort_percentile(
        directional,
        direction,
        preconditioning,
    )
    if not supported:
        return {
            "status": "unsupported",
            "sample_count": complete_count,
            "total_samples": len(directional),
            "required_samples": MIN_PRECONDITIONING_COMPLETE_SAMPLES,
            "effective_lead_minutes": None,
            "effective_lead_source": "unsupported",
            "partial_sample_count": partial_count,
            "complete_sample_count": complete_count,
            "invalid_sample_count": invalid_count,
            "lead_limited_by_max": False,
            "last_quality": None,
            "model_source": None,
            "comfort_percentile": active_comfort_percentile,
            "similar_sample_count": preconditioning["similar_sample_count"],
        }

    return {
        "status": status,
        "sample_count": complete_count,
        "total_samples": len(directional),
        "required_samples": MIN_PRECONDITIONING_COMPLETE_SAMPLES,
        "effective_lead_minutes": None,
        "effective_lead_source": model_source,
        "partial_sample_count": partial_count,
        "complete_sample_count": complete_count,
        "invalid_sample_count": invalid_count,
        "lead_limited_by_max": False,
        "last_quality": (
            last_observation.get("quality")
            if isinstance(last_observation, dict)
            else None
        ),
        "model_source": model_source,
        "comfort_percentile": active_comfort_percentile,
        "similar_sample_count": preconditioning["similar_sample_count"],
        **last_evaluation(directional),
    }


def _supports_preconditioning_direction(
    supported_hvac_modes: list[str],
    direction: str,
) -> bool:
    """Return whether a climate supports a preconditioning direction."""
    if not supported_hvac_modes:
        return True

    supported_modes = set(supported_hvac_modes)
    if direction == "heat":
        return bool({"heat", "heat_cool", "auto"}.intersection(supported_modes))
    return bool({"cool", "heat_cool", "auto"}.intersection(supported_modes))


def _normalize_import_zones(
    raw_zones: Any,
    current_zones: dict[str, Any],
) -> dict[str, Any]:
    """Normalize imported zones while preserving non-matching local zones."""
    if not isinstance(raw_zones, dict):
        raise ValueError("Thermostat schedules section is not valid")

    matched_entities = set(raw_zones).intersection(current_zones)
    if not matched_entities:
        raise ValueError("No matching managed thermostats found in import file")

    normalized_zones = normalize_schedule_data(
        {
            "zones": raw_zones,
            "templates_seeded": True,
        },
        list(current_zones),
    )["zones"]

    merged_zones: dict[str, Any] = {}
    for entity_id, zone in current_zones.items():
        merged = (
            deepcopy(normalized_zones[entity_id])
            if entity_id in matched_entities
            else deepcopy(zone)
        )
        # Execution ownership is installation-local and intentionally absent
        # from portable exports. Importing a schedule must not silently hand an
        # externally owned climate back to Velair.
        execution = zone.get("execution") if isinstance(zone, dict) else None
        if isinstance(execution, dict):
            merged["execution"] = deepcopy(execution)
        merged_zones[entity_id] = merged
    return merged_zones


def _validate_portable_outdoor_flags(
    config: dict[str, Any], model_version: int, *, comfort: bool
) -> None:
    """Reject malformed or unsupported references before normalization."""
    for key in ("use_global_outdoor_temperature", "use_global_outdoor_humidity"):
        if key not in config:
            continue
        if model_version < 39:
            raise ValueError("Global outdoor sensors require portable model 39")
        if not comfort and key == "use_global_outdoor_humidity":
            raise ValueError("Preconditioning does not use outdoor humidity")
        if not isinstance(config[key], bool):
            raise ValueError(f"{key} must be a boolean")


def _validate_portable_zone_schedules(
    raw_zones: Any,
    current_zones: dict[str, Any],
    temperature_unit: str,
    model_version: int = EXPORT_MODEL_VERSION,
) -> None:
    """Reject malformed imported schedules instead of silently dropping blocks."""
    if not isinstance(raw_zones, dict):
        raise ValueError("Thermostat schedules section is not valid")
    for entity_id in set(raw_zones).intersection(current_zones):
        zone = raw_zones[entity_id]
        if not isinstance(zone, dict):
            raise ValueError(f"Schedule for {entity_id} is not valid")
        if "target_range_reference" in zone:
            from .target_format_policy import validate_range_reference
            validate_range_reference(zone["target_range_reference"])
        if "target_temp_step_alignment" in zone:
            if model_version < 35:
                raise ValueError("Temperature step alignment requires portable model 35")
            validate_target_temp_step_alignment(zone["target_temp_step_alignment"])
        if "automatic_delivery_retries" in zone:
            if model_version < 37:
                raise ValueError("Automatic delivery retries require portable model 37")
            if not isinstance(zone["automatic_delivery_retries"], bool):
                raise ValueError("automatic_delivery_retries must be a boolean")
        if "target_temp_step_override" in zone:
            try:
                fallback_step = float(zone["target_temp_step_override"])
            except (TypeError, ValueError) as err:
                raise ValueError(
                    f"Temperature step fallback for {entity_id} is not valid"
                ) from err
            if not math.isfinite(fallback_step) or fallback_step < 0.001:
                raise ValueError(
                    f"Temperature step fallback for {entity_id} must be at least 0.001"
                )
        preconditioning = zone.get("preconditioning")
        if preconditioning is not None and not isinstance(preconditioning, dict):
            raise ValueError(f"Preconditioning for {entity_id} is not valid")
        if isinstance(preconditioning, dict) and "room_sensor_schedule" in preconditioning:
            normalize_room_sensor_schedule(preconditioning["room_sensor_schedule"])
        if isinstance(preconditioning, dict) and "master_entity_id" in preconditioning:
            master = preconditioning["master_entity_id"]
            if master is not None and (
                not isinstance(master, str)
                or master != master.strip()
                or master not in current_zones
            ):
                raise ValueError("Preconditioning master must be a managed climate")
        if (
            isinstance(preconditioning, dict)
            and "room_sensor_assist_deadband" in preconditioning
        ):
            try:
                deadband = float(preconditioning["room_sensor_assist_deadband"])
            except (TypeError, ValueError) as err:
                raise ValueError(
                    f"Room Assist deadband for {entity_id} is not valid"
                ) from err
            maximum = 9.0 if temperature_unit == FAHRENHEIT else 5.0
            if (
                not math.isfinite(deadband)
                or not 0 <= deadband <= maximum
            ):
                raise ValueError(
                    f"Room Assist deadband for {entity_id} must be between 0 and {maximum:g}"
                )
        if isinstance(preconditioning, dict):
            _validate_portable_outdoor_flags(preconditioning, model_version, comfort=False)
            maximum = 9.0 if temperature_unit == FAHRENHEIT else 5.0
            for key in ("heating_setpoint_offset", "cooling_setpoint_offset"):
                if key not in preconditioning:
                    continue
                try:
                    offset = float(preconditioning[key])
                except (TypeError, ValueError) as err:
                    raise ValueError(f"{key} for {entity_id} is not valid") from err
                if not math.isfinite(offset) or not 0 <= offset <= maximum:
                    raise ValueError(f"{key} for {entity_id} must be between 0 and {maximum:g}")
            from .room_assist_braking import validate_braking_settings
            validate_braking_settings(preconditioning)
            validate_equipment_shutdown_settings(preconditioning)
            from .room_assist_margin import validate_minimum_margin
            validate_minimum_margin(preconditioning, 18.0 if temperature_unit == FAHRENHEIT else 10.0)
            if ("room_sensor_assist_target_limit_enabled" in preconditioning
                    and type(preconditioning["room_sensor_assist_target_limit_enabled"]) is not bool):
                raise ValueError(f"Room Assist target limit for {entity_id} must be a boolean")
        comfort = zone.get("comfort")
        if comfort is not None and not isinstance(comfort, dict):
            raise ValueError(f"Comfort settings for {entity_id} are not valid")
        derived_metrics = (
            comfort.get("derived_metrics") if isinstance(comfort, dict) else None
        )
        if derived_metrics is not None and not isinstance(derived_metrics, dict):
            raise ValueError(f"Derived Comfort metrics for {entity_id} are not valid")
        if isinstance(derived_metrics, dict):
            for metric in ("dew_point", "absolute_humidity", "humidex"):
                metric_config = derived_metrics.get(metric)
                if metric_config is None:
                    continue
                if not isinstance(metric_config, dict):
                    raise ValueError(
                        f"Derived Comfort metric {metric} for {entity_id} is not valid"
                    )
                if (
                    metric_config.get("enabled") is True
                    and metric_config.get("source") == "entity"
                ):
                    source_entity_id = metric_config.get("entity_id")
                    if source_entity_id is not None and (
                        not isinstance(source_entity_id, str)
                        or normalize_sensor_entity_id(source_entity_id)
                        != source_entity_id
                    ):
                        raise ValueError(
                            f"Derived Comfort metric {metric} for {entity_id} must use a sensor entity"
                        )
        if isinstance(comfort, dict):
            _validate_portable_outdoor_flags(comfort, model_version, comfort=True)
            for field in ("temperature_fallback_enabled", "humidity_fallback_enabled"):
                if field in comfort and not isinstance(comfort[field], bool):
                    raise ValueError(
                        f"Comfort {field} for {entity_id} must be a boolean"
                    )
            comfort_model = comfort.get("comfort_model")
            if comfort_model is not None and comfort_model not in (
                "simple",
                "guided",
                "temperature_aware",
            ):
                raise ValueError(
                    f"Comfort model for {entity_id} is not valid"
                )
            if (
                comfort_model == "guided"
                and comfort.get("humidity_enabled") is False
            ):
                raise ValueError(
                    f"Guided Comfort for {entity_id} requires humidity monitoring"
                )
            temperature_aware = comfort.get("temperature_aware")
            if temperature_aware is not None and not isinstance(
                temperature_aware, dict
            ):
                raise ValueError(
                    f"Temperature-aware Comfort settings for {entity_id} are not valid"
                )
            if isinstance(temperature_aware, dict):
                for boundary in (
                    "at_temperature_min",
                    "at_temperature_max",
                ):
                    humidity_range = temperature_aware.get(boundary)
                    if humidity_range is None:
                        continue
                    if not isinstance(humidity_range, dict):
                        raise ValueError(
                            f"Temperature-aware Comfort range {boundary} for "
                            f"{entity_id} is not valid"
                        )
                    minimum = humidity_range.get("minimum")
                    maximum = humidity_range.get("maximum")
                    if minimum is None or maximum is None:
                        raise ValueError(
                            f"Temperature-aware Comfort range {boundary} for "
                            f"{entity_id} must include minimum and maximum"
                        )
                    if (
                        isinstance(minimum, bool)
                        or isinstance(maximum, bool)
                        or not isinstance(minimum, int | float)
                        or not isinstance(maximum, int | float)
                        or not math.isfinite(float(minimum))
                        or not math.isfinite(float(maximum))
                        or not 0 <= float(minimum) < float(maximum) <= 100
                    ):
                        raise ValueError(
                            f"Temperature-aware Comfort range {boundary} for "
                            f"{entity_id} must use a valid 0-100 range"
                        )
            temperature_bounds = (
                (0.2, 18.0)
                if temperature_unit == FAHRENHEIT
                else (0.1, 10.0)
            )
            threshold_ranges = {
                "ventilation_temperature_threshold": temperature_bounds,
                "ventilation_humidity_threshold": (0.5, 50.0),
                "ventilation_absolute_humidity_threshold": (0.1, 10.0),
            }
            for field, (minimum, maximum) in threshold_ranges.items():
                if field not in comfort:
                    continue
                raw_value = comfort[field]
                try:
                    value = float(raw_value)
                except (TypeError, ValueError) as err:
                    raise ValueError(
                        f"Comfort threshold {field} for {entity_id} is not valid"
                    ) from err
                if (
                    isinstance(raw_value, bool)
                    or not math.isfinite(value)
                    or not minimum <= value <= maximum
                ):
                    raise ValueError(
                        f"Comfort threshold {field} for {entity_id} must be "
                        f"between {minimum:g} and {maximum:g}"
                    )
            for field in (
                "outdoor_temperature_entity_id",
                "outdoor_humidity_entity_id",
            ):
                source_entity_id = comfort.get(field)
                if source_entity_id is not None and (
                    not isinstance(source_entity_id, str)
                    or normalize_sensor_entity_id(source_entity_id)
                    != source_entity_id
                ):
                    raise ValueError(
                        f"Outdoor Comfort source {field} for {entity_id} must use a sensor entity"
                    )
        raw_schedule = zone.get("schedule", {})
        if not isinstance(raw_schedule, dict):
            raise ValueError(f"Schedule for {entity_id} is not valid")
        for weekday, raw_blocks in raw_schedule.items():
            if weekday not in WEEKDAYS:
                continue
            _validate_portable_blocks(raw_blocks, context=f"{entity_id} {weekday}")


def _validate_portable_templates(raw_templates: Any) -> None:
    """Reject malformed imported templates instead of silently dropping them."""
    if not isinstance(raw_templates, list):
        raise ValueError("Templates section is not valid")
    seen_keys: set[str] = set()
    for index, template in enumerate(raw_templates):
        if not isinstance(template, dict):
            raise ValueError(f"Template {index + 1} is not valid")
        key = template.get("key")
        name = template.get("name")
        if not isinstance(key, str) or not key.strip():
            raise ValueError(f"Template {index + 1} has no valid key")
        if not isinstance(name, str) or not name.strip():
            raise ValueError(f"Template {key} has no valid name")
        if key in seen_keys:
            raise ValueError(f"Template key is duplicated: {key}")
        seen_keys.add(key)
        raw_blocks = template.get("blocks")
        _validate_portable_blocks([{field: value for field, value in block.items() if field != "slot_id"} if isinstance(block, dict) else block for block in raw_blocks] if isinstance(raw_blocks, list) else raw_blocks, context=f"template {key}")
        from .schedule_resources import normalize_binding, template_blocks
        for block in template["blocks"]:
            normalize_binding({field: value for field, value in block.items() if field not in ("start", "slot_id")})
        template_blocks(template["blocks"])


def _validate_portable_blocks(raw_blocks: Any, *, context: str) -> None:
    """Validate every imported block with contextual errors."""
    if not isinstance(raw_blocks, list):
        raise ValueError(f"Blocks for {context} are not valid")
    if any(not isinstance(block, dict) for block in raw_blocks):
        raise ValueError(f"Blocks for {context} are not valid")
    try:
        normalized = normalize_schedule_blocks(raw_blocks)
    except ValueError as err:
        raise ValueError(f"Invalid block in {context}: {err}") from err
    if len(normalized) != len(raw_blocks):
        raise ValueError(f"Invalid block in {context}")


def _serialize_effective_event(row: dict) -> dict[str, Any]:
    """Serialize the additive, informational next-control contract."""
    return {
        **row,
        **({"target": deepcopy(row["target"])} if "target" in row else {}),
        "event": _serialize_event(row.get("event")),
        "weekly_event": _serialize_event(row.get("weekly_event")),
        **{key: value.isoformat() if value is not None else None
           for key in ("when", "blocked_until", "return_at")
           for value in (row.get(key),)},
    }


def _serialize_event(event: ClimateEvent | None) -> dict[str, Any] | None:
    """Serialize a scheduler event for the API."""
    if event is None:
        return None

    payload: dict[str, Any] = {
        "entity_id": event.entity_id,
        "when": event.when.isoformat(),
        "action": event.action,
        "temperature": event.temperature,
        "hvac_mode": event.hvac_mode,
        "weekday": event.weekday,
        "start": event.start,
        "target_when": (
            event.target_when.isoformat() if event.target_when is not None else None
        ),
    }
    target_temp_low = getattr(event, "target_temp_low", None)
    if getattr(event, "temperature_only", False):
        payload["temperature_only"] = True
    target_temp_high = getattr(event, "target_temp_high", None)
    if target_temp_low is not None and target_temp_high is not None:
        payload[ATTR_TARGET_TEMP_LOW] = target_temp_low
        payload[ATTR_TARGET_TEMP_HIGH] = target_temp_high
    for attr in (
        ATTR_FAN_MODE,
        ATTR_PRESET_MODE,
        ATTR_SWING_MODE,
        ATTR_SWING_HORIZONTAL_MODE,
        ATTR_HUMIDITY,
    ):
        value = getattr(event, attr, None)
        if value not in (None, ""):
            payload[attr] = value
    if event.preconditioning_diagnostics is not None:
        payload["preconditioning_diagnostics"] = event.preconditioning_diagnostics
    dependency = getattr(event, "preconditioning_dependency", None)
    if dependency is not None:
        payload["preconditioning_dependency"] = dependency
    return payload
