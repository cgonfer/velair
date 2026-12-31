"""Data models for Velair."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import ceil, exp, isfinite
import re
import unicodedata
from copy import deepcopy
from uuid import uuid4
from typing import Any, Literal, NotRequired, TypedDict

from .room_assist_braking import normalize_high_braking_steps
from .preconditioning_evaluation import evaluation_fields
from .planned_return_targets import target_from_mapping, target_mode_id, validate_return_target
from .library_order import library_settings, normalize_library_order
from .hvac_compatibility_config import normalize_hvac_compatibility_groups

from .const import (
    ACTION_SET_CLIMATE_OPTIONS,
    ACTION_SET_HVAC_MODE,
    ACTION_SET_TEMPERATURE,
    ACTION_TURN_OFF,
    ATTR_FAN_MODE,
    ATTR_HUMIDITY,
    ATTR_PRESET_MODE,
    ATTR_SWING_HORIZONTAL_MODE,
    ATTR_SWING_MODE,
    MODE_AUTO,
    MODE_PAUSED,
    MODE_MANUAL_OPTION,
    MODE_DEFAULT_OPTION,
    MAX_PAUSE_ID_LENGTH,
    PAUSE_ID_PATTERN,
    ZONE_PAUSE_ACTION_NONE,
    ZONE_PAUSE_ACTION_TURN_OFF,
    ZONE_PAUSE_ACTION_TURN_OFF_ONCE,
    ZONE_PAUSE_ACTION_OPTIONS,
    DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES,
    EXTERNAL_CHANGE_KEEP_AUTOMATIC,
    EXTERNAL_CHANGE_POLICY_OPTIONS,
    EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK,
    MANUAL_ADJUSTMENT_POLICY_OPTIONS,
    MANUAL_CONTROL_PAUSE_ID,
)

WEEKDAYS = (
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
)

DEFAULT_MIN_TEMPERATURE = 5.0
DEFAULT_MAX_TEMPERATURE = 35.0
DEFAULT_TARGET_TEMP_STEP = 1.0
ENTITY_NAME_DISPLAY_OPTIONS = ("legacy", "legacy_area", "entity_context")
DEFAULT_SCHEDULE_TEMPLATES_VERSION = 2
DEFAULT_SCHEDULE_TEMPLATE_MIGRATIONS = {
    2: ("clear_day",),
}
DEFAULT_PRECONDITIONING_MAX_LEAD_MINUTES = 1440
MAX_PRECONDITIONING_LEAD_MINUTES = 1440
DEFAULT_PRECONDITIONING_MINIMUM_DELTA = 0.3
DEFAULT_PRECONDITIONING_MIN_START_MINUTES = 10
DEFAULT_PRECONDITIONING_HISTORY_SIZE = 120
DEFAULT_PRECONDITIONING_SIMILAR_SAMPLE_COUNT = 25
DEFAULT_PRECONDITIONING_COMFORT_PERCENTILE = 80
DEFAULT_PRECONDITIONING_PARTIAL_EXPIRY_DAYS = 30
DEFAULT_PRECONDITIONING_RECENCY_DECAY_DAYS = 30
DEFAULT_PRECONDITIONING_FALLBACK_MINUTES_PER_DEGREE = 25
DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND = 0.3
DEFAULT_ROOM_SENSOR_ASSIST_MAX_DELTA = 2.0
DEFAULT_ROOM_SENSOR_ASSIST_DEBOUNCE_SECONDS = 20
DEFAULT_COMFORT_TEMPERATURE_MIN = 20.0
DEFAULT_COMFORT_TEMPERATURE_MAX = 24.0
DEFAULT_COMFORT_HUMIDITY_MIN = 40.0
DEFAULT_COMFORT_HUMIDITY_MAX = 60.0
DEFAULT_COMFORT_CO2_ATTENTION = 1000
DEFAULT_COMFORT_CO2_POOR = 1500
DEFAULT_COMFORT_STALE_AFTER_MINUTES = 120
DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD = 1.0
DEFAULT_VENTILATION_HUMIDITY_THRESHOLD = 5.0
DEFAULT_VENTILATION_ABSOLUTE_HUMIDITY_THRESHOLD = 1.0
MAX_PRECONDITIONING_INVALID_OBSERVATIONS = 10
MIN_PRECONDITIONING_COMPLETE_SAMPLES = 5
PARTIAL_PRECONDITIONING_FLOOR_INCREMENT_RATIO = 0.2
PRECONDITIONING_OBSERVATION_QUALITIES = ("complete", "partial", "invalid")
PRECONDITIONING_OBSERVATION_DIRECTIONS = ("heat", "cool")
PRECONDITIONING_LEAD_SOURCES = ("history", "initial_model", "unsupported")
CLIMATE_OPTION_STRING_FIELDS = (
    ATTR_FAN_MODE,
    ATTR_PRESET_MODE,
    ATTR_SWING_MODE,
    ATTR_SWING_HORIZONTAL_MODE,
)
CLIMATE_OPTION_NUMERIC_FIELDS = (ATTR_HUMIDITY,)
CLIMATE_OPTION_FIELDS = CLIMATE_OPTION_STRING_FIELDS + CLIMATE_OPTION_NUMERIC_FIELDS
PROFILE_ACCENT_COLORS = (
    "#3949ab",
    "#00897b",
    "#7b1fa2",
    "#d84315",
    "#00838f",
    "#c2185b",
    "#5d4037",
    "#2e7d32",
)
HEX_COLOR_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")
MODE_RESERVED_NAMES = (
    MODE_DEFAULT_OPTION,
    MODE_MANUAL_OPTION,
    "Predeterminado",
    "unknown",
    "unavailable",
)
MAX_MODE_NAME_LENGTH = 255


class ScheduleBlock(TypedDict):
    """A single schedule change."""

    start: str
    preset_key: NotRequired[str]
    slot_id: NotRequired[str]
    action: NotRequired[str]
    temperature: NotRequired[float]
    target_temp_low: NotRequired[float]
    target_temp_high: NotRequired[float]
    hvac_mode: NotRequired[str]
    temperature_only: NotRequired[bool]
    fan_mode: NotRequired[str]
    preset_mode: NotRequired[str]
    swing_mode: NotRequired[str]
    swing_horizontal_mode: NotRequired[str]
    humidity: NotRequired[float]


class ZoneOverride(TypedDict):
    """A temporary override for one zone."""

    type: str
    started_at: NotRequired[str]
    until: NotRequired[str]
    temperature: NotRequired[float]
    target_temp_low: NotRequired[float]
    target_temp_high: NotRequired[float]
    hvac_mode: NotRequired[str]
    fan_mode: NotRequired[str]
    preset_mode: NotRequired[str]
    swing_mode: NotRequired[str]
    swing_horizontal_mode: NotRequired[str]
    humidity: NotRequired[float]
    action: NotRequired[str]
    pause_id: NotRequired[str]
    previous_state: NotRequired["ClimateStateSnapshot"]


class PendingBoostReturn(TypedDict):
    """Local delivery checkpoint for an ended Boost, never an active override."""

    id: str
    ended_at: str
    reason: Literal["manual", "expired"]
    boost: ZoneOverride
    announced: NotRequired[bool]
    mode_retired: NotRequired[bool]


class ZonePauseReason(TypedDict):
    """One independently owned reason that keeps a zone paused."""

    started_at: str
    action: str
    until: NotRequired[str]
    pause_id: NotRequired[str]
    manual_policy: NotRequired[str]
    manual_source: NotRequired[str]
    targeted_manual: NotRequired[bool]
    duration_minutes: NotRequired[int]
    changed_fields: NotRequired[list[str]]


class ClimateStateSnapshot(TypedDict, total=False):
    """Stored climate state captured before a temporary override."""

    hvac_mode: str
    temperature: float
    target_temp_low: float
    target_temp_high: float
    fan_mode: str
    preset_mode: str
    swing_mode: str
    swing_horizontal_mode: str
    humidity: float
    group_members: dict[str, ClimateStateSnapshot]


class PreconditioningData(TypedDict):
    """Stored preconditioning settings for one climate zone."""

    enabled: bool
    master_entity_id: NotRequired[str | None]
    max_lead_minutes: int
    minimum_delta_temperature: float
    heating_setpoint_offset: float
    cooling_setpoint_offset: float
    learning_history_size: int
    similar_sample_count: int
    comfort_percentile: int
    adaptive_percentile_enabled: bool
    partial_expiry_days: int
    recency_decay_days: int
    min_start_minutes: int
    fallback_minutes_per_degree: float
    use_outdoor_temperature: bool
    use_global_outdoor_temperature: NotRequired[bool]
    outdoor_temperature_entity_id: str | None
    room_temperature_entity_id: str | None
    room_sensor_schedule: NotRequired[dict[str, Any]]
    room_sensor_assist_enabled: bool
    room_sensor_assist_deadband: float
    room_sensor_assist_braking_level: str
    room_sensor_assist_high_braking_steps: int
    room_sensor_assist_minimum_margin: float
    room_sensor_assist_withdrawal_margin: float | None
    room_sensor_assist_target_limit_enabled: bool
    room_sensor_assist_shutdown_enabled: bool
    room_sensor_assist_minimum_on_seconds: int
    room_sensor_assist_minimum_off_seconds: int
    room_sensor_assist_max_delta: float
    room_sensor_assist_debounce_seconds: int


class DerivedMetricData(TypedDict):
    """Stored source selection for one optional derived Comfort metric."""

    enabled: bool
    source: Literal["velair", "entity"]
    entity_id: str | None


class ComfortHumidityRangeData(TypedDict):
    """Stored relative-humidity range at one temperature boundary."""

    minimum: float
    maximum: float


class TemperatureAwareComfortData(TypedDict):
    """Stored humidity limits for the temperature-aware comfort model."""

    at_temperature_min: ComfortHumidityRangeData
    at_temperature_max: ComfortHumidityRangeData


class ComfortData(TypedDict):
    """Stored comfort monitoring settings for one climate zone."""

    enabled: bool
    temperature_entity_id: str | None
    temperature_fallback_enabled: bool
    humidity_enabled: bool
    humidity_entity_id: str | None
    humidity_fallback_enabled: bool
    co2_entity_id: str | None
    temperature_min: float
    temperature_max: float
    humidity_min: float
    humidity_max: float
    comfort_model: Literal["simple", "guided", "temperature_aware"]
    temperature_aware: TemperatureAwareComfortData
    co2_attention: int
    co2_poor: int
    stale_after_minutes: int
    outdoor_comparison_enabled: bool
    use_global_outdoor_temperature: NotRequired[bool]
    use_global_outdoor_humidity: NotRequired[bool]
    outdoor_temperature_entity_id: str | None
    outdoor_humidity_entity_id: str | None
    ventilation_temperature_threshold: float
    ventilation_humidity_threshold: float
    ventilation_absolute_humidity_threshold: float
    derived_metrics: dict[str, DerivedMetricData]


class ExternalChangePolicyData(TypedDict):
    """Persisted response to changes not made by Velair."""

    action: str
    duration_minutes: int


class ZoneExecutionData(TypedDict):
    """Persisted non-default execution ownership for one zone."""

    type: Literal["external"]
    provider: str


class PreconditioningObservation(TypedDict, total=False):
    """One local adaptive preconditioning learning sample."""

    entity_id: str
    mode: str
    created_at: str
    scheduled_time: str
    start_time: str
    target_temp: float
    target_temp_low: float
    target_temp_high: float
    target_boundary: str
    initial_temp: float
    observed_temp: float
    comfort_status: str
    comfort_temp: float
    comfort_freshness: str
    crossing_minutes: int
    outdoor_temp_start: float | None
    outdoor_temp_target: float | None
    temperature_source: str
    temperature_source_entity_id: NotRequired[str]
    room_temperature_entity_id: str | None
    delta_t: float
    startup_minutes: int
    reached: bool
    minutes_to_reach: int | None
    quality: str
    invalid_reason: str


class PreconditioningPredictionDiagnostics(TypedDict):
    """Intermediate adaptive preconditioning prediction values."""

    direction: str
    target_kind: str
    target_boundary: str
    boundary_temperature: float
    current_temperature: float
    delta_temperature: float
    complete_sample_count: int
    partial_sample_count: int
    invalid_sample_count: int
    similar_sample_count: int
    comfort_percentile: int
    complete_rate_minutes_per_degree: float | None
    complete_estimate_minutes: float | None
    partial_floor_minutes: int
    combined_estimate_minutes: float
    rounded_estimate_minutes: int
    final_lead_minutes: int | None
    limited_by_min_start: bool
    limited_by_max_lead: bool
    source: str | None
    used_outdoor_temperature: bool
    initial_model_lead_minutes: int | None


class PreconditioningPrediction(TypedDict):
    """Adaptive preconditioning prediction details."""

    recommended_lead_minutes: int | None
    source: str | None
    complete_sample_count: int
    partial_sample_count: int
    invalid_sample_count: int
    similar_sample_count: int
    comfort_percentile: int
    used_outdoor_temperature: bool
    initial_model_lead_minutes: int | None
    diagnostics: PreconditioningPredictionDiagnostics | None


class PreconditioningDirectionLearningData(TypedDict):
    """Stored local adaptive preconditioning learning data for one direction."""

    observations: list[PreconditioningObservation]


class PreconditioningLearningData(TypedDict):
    """Stored local adaptive preconditioning learning data."""

    heat: PreconditioningDirectionLearningData
    cool: PreconditioningDirectionLearningData


class BlockPresetData(TypedDict):
    """Reusable climate action without schedule timing."""

    key: str
    name: str
    config: dict[str, Any]
    color: NotRequired[str]


class TemplateLinkData(TypedDict):
    """Hours supplied by a daily template, with per-destination actions."""

    template_key: str
    mode: NotRequired[str]
    bindings: NotRequired[dict[str, dict[str, Any]]]


class ZoneData(TypedDict):
    """Stored state for one climate zone."""

    enabled: bool
    schedule: dict[str, list[ScheduleBlock]]
    template_links: NotRequired[dict[str, TemplateLinkData]]
    day_layout_key: NotRequired[str]
    override: NotRequired[ZoneOverride | None]
    pending_boost_return: NotRequired[PendingBoostReturn]
    pauses: NotRequired[list[ZonePauseReason]]
    preconditioning: PreconditioningData
    comfort: ComfortData
    external_change_policy: ExternalChangePolicyData
    automatic_delivery_retries: NotRequired[bool]
    target_range_modes: NotRequired[list[str]]
    target_range_reference: NotRequired[dict[str, str]]
    target_temp_step_alignment: NotRequired[str]
    target_temp_step_override: NotRequired[float]
    last_reported_target_temp_step: NotRequired[float]
    execution: NotRequired[ZoneExecutionData]


class ScheduleTemplateData(TypedDict):
    """A reusable schedule template."""

    key: str
    name: str
    blocks: list[ScheduleBlock]


class PanelSettingsData(TypedDict):
    """Stored panel preferences."""

    first_weekday: str
    zone_order: list[str]
    unit_order: NotRequired[list[str]]
    library_order: NotRequired[dict[str, list[str]]]
    entity_name_display: NotRequired[str]
    min_temperature: float
    max_temperature: float
    shared_demand_groups: NotRequired[list[dict[str, Any]]]
    shared_demand_cleanup: NotRequired[list[str]]
    hvac_compatibility_groups: NotRequired[list[dict[str, Any]]]
    outdoor_sensors: NotRequired[dict[str, str | None]]


class GlobalData(TypedDict):
    """Stored global scheduler state."""

    mode: str
    paused_until: NotRequired[str | None]
    paused_started_at: NotRequired[str | None]
    base_profile_ids: NotRequired[list[str]]
    base_mode_id: NotRequired[str | None]
    zone_profile_overrides: NotRequired[dict[str, str | None]]
    active_profile_ids: NotRequired[list[str]]
    active_mode_id: NotRequired[str | None]


class ClimateProfileZoneData(TypedDict):
    """One sparse zone behavior stored in a climate profile."""

    behavior: str
    schedule: NotRequired[dict[str, list[ScheduleBlock]]]
    template_links: NotRequired[dict[str, TemplateLinkData]]
    day_layout_key: NotRequired[str]
    action: NotRequired[str]


class ClimateProfileData(TypedDict):
    """A reusable whole-home climate profile."""

    key: str
    name: str
    icon: str
    color: str
    description: str
    show_in_active_setup: bool
    zones: dict[str, ClimateProfileZoneData]


class VelairModeData(TypedDict):
    """One user-named selector option mapped to a climate profile."""

    key: str
    name: str
    profile_ids: list[str]


class OperationStatus(TypedDict):
    """Runtime-only progress for a profile or Mode transition."""

    id: str
    kind: Literal["mode_change", "profile_activation", "profile_selection"]
    state: Literal["running", "completed", "completed_with_errors", "failed"]
    target_id: str | None
    completed: int
    total: int
    current_entity_id: str | None
    failed_entity_ids: list[str]
    deferred_entity_ids: list[str]
    started_at: str
    finished_at: str | None
    error_code: Literal["cancelled", "operation_failed"] | None
    error_message: str | None


class SchedulerData(TypedDict):
    """Stored scheduler data."""

    version: int
    block_presets: NotRequired[list[BlockPresetData]]
    configuration_revision: NotRequired[int]
    zones: dict[str, ZoneData]
    room_groups: dict[str, dict[str, Any]]
    member_comfort: dict[str, ComfortData]
    global_: GlobalData
    settings: PanelSettingsData
    templates: list[ScheduleTemplateData]
    templates_seeded: bool
    templates_seeded_version: int
    preconditioning_learning: dict[str, PreconditioningLearningData]
    profiles: list[ClimateProfileData]
    modes: list[VelairModeData]
    planned_return: NotRequired[dict[str, Any]]
    planned_return_episode: NotRequired[dict[str, Any] | None]
    preconditioning_accepted_anchors: NotRequired[dict[str, dict[str, Any]]]


DEFAULT_SCHEDULE_TEMPLATES: list[ScheduleTemplateData] = [
    {
        "key": "home_day",
        "name": "Home day",
        "blocks": [
            {
                "start": "07:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 21,
            },
            {
                "start": "23:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 17,
            },
        ],
    },
    {
        "key": "away_workday",
        "name": "Away workday",
        "blocks": [
            {
                "start": "06:30",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 21,
            },
            {
                "start": "08:30",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 18,
            },
            {
                "start": "17:30",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 21,
            },
            {
                "start": "23:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 17,
            },
        ],
    },
    {
        "key": "all_day_comfort",
        "name": "All-day comfort",
        "blocks": [
            {
                "start": "00:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 21,
            }
        ],
    },
    {
        "key": "night_setback",
        "name": "Night setback",
        "blocks": [
            {
                "start": "00:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 17,
            },
            {
                "start": "06:30",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 21,
            },
            {
                "start": "23:00",
                "action": ACTION_SET_TEMPERATURE,
                "temperature": 17,
            },
        ],
    },
    {
        "key": "off_day",
        "name": "Off all day",
        "blocks": [
            {
                "start": "00:00",
                "action": ACTION_TURN_OFF,
            }
        ],
    },
    {
        "key": "clear_day",
        "name": "Clear day",
        "blocks": [],
    },
]


@dataclass(frozen=True, slots=True)
class ClimateEvent:
    """A resolved climate event."""

    entity_id: str
    when: datetime
    temperature: float | None
    weekday: str
    start: str
    action: str = ACTION_SET_TEMPERATURE
    hvac_mode: str | None = None
    fan_mode: str | None = None
    preset_mode: str | None = None
    swing_mode: str | None = None
    swing_horizontal_mode: str | None = None
    humidity: float | None = None
    target_temp_low: float | None = None
    target_temp_high: float | None = None
    target_when: datetime | None = None
    preconditioning_diagnostics: PreconditioningPredictionDiagnostics | None = None
    preconditioning_dependency: dict[str, Any] | None = None
    temperature_only: bool = False


def empty_week_schedule() -> dict[str, list[ScheduleBlock]]:
    """Return an empty schedule for every weekday."""
    return {day: [] for day in WEEKDAYS}


def normalize_schedule_blocks(raw_blocks: list[dict[str, Any]]) -> list[ScheduleBlock]:
    """Normalize, validate, and sort schedule blocks."""
    normalized: list[ScheduleBlock] = []
    seen_starts: set[str] = set()

    for block in raw_blocks:
        start = normalize_start_time(str(block["start"]))
        if start in seen_starts:
            raise ValueError(f"Duplicate schedule start time: {start}")

        if "preset_key" in block:
            if set(block) != {"start", "preset_key"} or not isinstance(block["preset_key"], str) or not block["preset_key"].strip():
                raise ValueError("Preset reference cannot contain local settings")
            normalized.append({"start": start, "preset_key": block["preset_key"]})
            seen_starts.add(start)
            continue
        action = str(block.get("action", ACTION_SET_TEMPERATURE))
        if "temperature_only" in block:
            if not isinstance(block["temperature_only"], bool):
                raise ValueError("temperature_only must be a boolean")
            if action != ACTION_SET_TEMPERATURE:
                raise ValueError("temperature_only is only valid for temperature blocks")
            if block["temperature_only"] and any(
                field in block for field in ("hvac_mode", *CLIMATE_OPTION_FIELDS)
            ):
                raise ValueError("Temperature-only blocks cannot include HVAC mode or climate options")
        normalized_block: ScheduleBlock = {
            "start": start,
            "action": action,
        }

        if action == ACTION_TURN_OFF:
            normalized.append(normalized_block)
            seen_starts.add(start)
            continue

        if action == ACTION_SET_HVAC_MODE:
            hvac_mode = block.get("hvac_mode")
            if not isinstance(hvac_mode, str) or not hvac_mode or hvac_mode == "off":
                raise ValueError(
                    f"Mode-only schedule block requires a non-off HVAC mode: {start}"
                )
            if any(
                field in block
                for field in ("temperature", "target_temp_low", "target_temp_high")
            ):
                raise ValueError(
                    f"Mode-only schedule block cannot include a temperature target: {start}"
                )
            if any(
                field in block
                for field in (
                    ATTR_FAN_MODE,
                    ATTR_HUMIDITY,
                    ATTR_PRESET_MODE,
                    ATTR_SWING_HORIZONTAL_MODE,
                    ATTR_SWING_MODE,
                )
            ):
                raise ValueError(
                    f"Mode-only schedule block cannot include climate options: {start}"
                )
            normalized_block["hvac_mode"] = hvac_mode
            normalized.append(normalized_block)
            seen_starts.add(start)
            continue

        if action == ACTION_SET_CLIMATE_OPTIONS:
            if any(
                field in block
                for field in ("temperature", "target_temp_low", "target_temp_high", "hvac_mode")
            ):
                raise ValueError(
                    f"Options-only schedule block cannot include a temperature or HVAC mode: {start}"
                )
            for field in CLIMATE_OPTION_STRING_FIELDS:
                if field in block and (
                    not isinstance(block[field], str) or not block[field]
                ):
                    raise ValueError(f"Schedule block {field} must be non-empty text: {start}")
            if ATTR_HUMIDITY in block:
                humidity = block[ATTR_HUMIDITY]
                if (
                    not isinstance(humidity, (int, float))
                    or isinstance(humidity, bool)
                    or not isfinite(float(humidity))
                    or not 0 <= float(humidity) <= 100
                ):
                    raise ValueError(
                        f"Schedule block humidity must be between 0 and 100: {start}"
                    )
            _copy_climate_options(block, normalized_block)
            if not climate_options_from_block(normalized_block):
                raise ValueError(
                    f"Options-only schedule block requires a climate option: {start}"
                )
            normalized.append(normalized_block)
            seen_starts.add(start)
            continue

        if action != ACTION_SET_TEMPERATURE:
            raise ValueError(f"Invalid schedule action: {action}")

        _copy_temperature_target(block, normalized_block, context=f"schedule block: {start}")
        if block.get("temperature_only") is True:
            normalized_block["temperature_only"] = True
        hvac_mode = block.get("hvac_mode")
        if isinstance(hvac_mode, str) and hvac_mode:
            normalized_block["hvac_mode"] = hvac_mode
        _copy_climate_options(block, normalized_block)

        normalized.append(normalized_block)
        seen_starts.add(start)

    return sorted(normalized, key=lambda block: block["start"])


def normalize_start_time(value: str) -> str:
    """Normalize an HH:MM time string."""
    try:
        hour_text, minute_text = value.split(":", 1)
        hour = int(hour_text)
        minute = int(minute_text)
    except ValueError as err:
        raise ValueError(f"Invalid schedule start time: {value}") from err

    if hour < 0 or hour > 23 or minute < 0 or minute > 59:
        raise ValueError(f"Invalid schedule start time: {value}")

    return f"{hour:02d}:{minute:02d}"


def temperature_target_from_mapping(
    source: ScheduleBlock | dict[str, Any],
) -> dict[str, float]:
    """Return one exclusive, validated scalar or range temperature target."""
    has_temperature = "temperature" in source
    has_low = "target_temp_low" in source
    has_high = "target_temp_high" in source
    if has_temperature and (has_low or has_high):
        raise ValueError(
            "Use either temperature or target_temp_low and target_temp_high, not both"
        )
    if has_low != has_high:
        raise ValueError(
            "target_temp_low and target_temp_high must be provided together"
        )
    if not has_temperature and not has_low:
        raise ValueError("Missing temperature target")

    if has_temperature:
        try:
            temperature = float(source["temperature"])
        except (TypeError, ValueError) as err:
            raise ValueError("Temperature must be a finite number") from err
        if not isfinite(temperature):
            raise ValueError("Temperature must be a finite number")
        return {"temperature": temperature}

    try:
        low = float(source["target_temp_low"])
        high = float(source["target_temp_high"])
    except (TypeError, ValueError) as err:
        raise ValueError("Temperature range values must be finite numbers") from err
    if not isfinite(low) or not isfinite(high):
        raise ValueError("Temperature range values must be finite numbers")
    if low > high:
        raise ValueError("target_temp_low must not be greater than target_temp_high")
    return {"target_temp_low": low, "target_temp_high": high}


def _copy_temperature_target(
    source: ScheduleBlock | dict[str, Any],
    target: ScheduleBlock | dict[str, Any],
    *,
    context: str,
) -> None:
    """Copy a validated temperature target into another mapping."""
    try:
        target.update(temperature_target_from_mapping(source))
    except (KeyError, TypeError, ValueError) as err:
        raise ValueError(f"Invalid temperature target for {context}: {err}") from err


def climate_options_from_block(block: ScheduleBlock | dict[str, Any]) -> dict[str, Any]:
    """Return the optional climate settings stored in a schedule block."""
    options: dict[str, Any] = {}
    for field in CLIMATE_OPTION_STRING_FIELDS:
        value = block.get(field)
        if isinstance(value, str) and value:
            options[field] = value

    for field in CLIMATE_OPTION_NUMERIC_FIELDS:
        if field not in block:
            continue
        try:
            value = float(block[field])
        except (TypeError, ValueError):
            continue
        options[field] = value

    return options


def _copy_climate_options(
    source: ScheduleBlock | dict[str, Any],
    target: ScheduleBlock | dict[str, Any],
) -> None:
    """Copy valid optional climate settings from one block into another."""
    target.update(climate_options_from_block(source))


def normalize_schedule_data(
    raw_data: dict[str, Any] | None,
    climate_entities: list[str],
) -> SchedulerData:
    """Normalize stored data and ensure selected zones exist."""
    data: dict[str, Any] = raw_data or {}
    zones: dict[str, ZoneData] = {}

    from .room_groups import normalize_room_groups, control_unit_ids
    physical_entities = list(climate_entities)
    room_groups = normalize_room_groups(data.get("room_groups"), climate_entities)
    climate_entities = control_unit_ids(room_groups, climate_entities)

    configured_entities = set(climate_entities)

    for entity_id, zone_data in data.get("zones", {}).items():
        if not isinstance(entity_id, str) or not isinstance(zone_data, dict):
            continue
        if entity_id not in configured_entities:
            continue

        raw_schedule = zone_data.get("schedule", {})
        schedule = empty_week_schedule()
        if isinstance(raw_schedule, dict):
            for weekday in WEEKDAYS:
                raw_blocks = raw_schedule.get(weekday, [])
                if not isinstance(raw_blocks, list):
                    continue

                valid_blocks = [
                    block
                    for block in raw_blocks
                    if isinstance(block, dict)
                    and "start" in block
                    and (
                        "preset_key" in block
                        or "temperature" in block
                        or "target_temp_low" in block
                        or "target_temp_high" in block
                        or block.get("action") == ACTION_TURN_OFF
                        or block.get("action") == ACTION_SET_HVAC_MODE
                        or block.get("action") == ACTION_SET_CLIMATE_OPTIONS
                    )
                ]
                try:
                    if any(isinstance(block, dict) and "preset_key" in block for block in raw_blocks):
                        valid_blocks = raw_blocks
                    schedule[weekday] = normalize_schedule_blocks(valid_blocks)
                except (ValueError, KeyError, TypeError, AttributeError):
                    schedule[weekday] = deepcopy(raw_blocks) if any(isinstance(block, dict) and "preset_key" in block for block in raw_blocks) else []

        pauses = _normalize_zone_pauses(zone_data)
        override = _normalize_zone_override(zone_data.get("override"))
        if pauses or (
            isinstance(zone_data.get("pauses"), list)
            and isinstance(override, dict)
            and override.get("type") == "pause"
        ):
            override = zone_pause_override_from_reasons(pauses)
        preconditioning = normalize_preconditioning_data(zone_data.get("preconditioning"))
        zones[entity_id] = {
            "enabled": bool(zone_data.get("enabled", True)),
            "schedule": schedule,
            "override": override,
            "pauses": pauses,
            "preconditioning": preconditioning,
            "comfort": normalize_comfort_data(
                zone_data.get("comfort"),
                temperature_default_entity_id=preconditioning.get("room_temperature_entity_id") or entity_id,
                temperature_native_entity_id=entity_id,
                humidity_default_entity_id=entity_id,
            ),
            "external_change_policy": normalize_external_change_policy(
                zone_data.get("external_change_policy")
            ),
        }
        from .day_layouts import normalize_day_layout_key
        pending_return = _normalize_pending_boost_return(zone_data.get("pending_boost_return"))
        if pending_return is not None and override is None and not pauses:
            zones[entity_id]["pending_boost_return"] = pending_return
        zones[entity_id]["day_layout_key"] = normalize_day_layout_key(zone_data.get("day_layout_key"))
        if zone_data.get("automatic_delivery_retries") is False:
            zones[entity_id]["automatic_delivery_retries"] = False
        if "template_links" in zone_data:
            zones[entity_id]["template_links"] = _stored_template_link_modes(zone_data["template_links"])
        if "target_range_modes" in zone_data:
            from .target_format_policy import validate_range_modes
            zones[entity_id]["target_range_modes"] = validate_range_modes(zone_data["target_range_modes"])
        if "target_range_reference" in zone_data:
            from .target_format_policy import validate_range_reference
            zones[entity_id]["target_range_reference"] = validate_range_reference(
                zone_data["target_range_reference"]
            )
        if "target_temp_step_alignment" in zone_data:
            zones[entity_id]["target_temp_step_alignment"] = validate_target_temp_step_alignment(
                zone_data["target_temp_step_alignment"]
            )
        target_temp_step_override = normalize_target_temp_step_override(
            zone_data.get("target_temp_step_override")
        )
        if target_temp_step_override is not None:
            zones[entity_id]["target_temp_step_override"] = target_temp_step_override
        last_reported_target_temp_step = normalize_target_temp_step_override(
            zone_data.get("last_reported_target_temp_step")
        )
        if last_reported_target_temp_step is not None:
            zones[entity_id]["last_reported_target_temp_step"] = (
                last_reported_target_temp_step
            )
        execution = normalize_zone_execution(zone_data.get("execution"))
        if execution is not None:
            zones[entity_id]["execution"] = execution

    for entity_id in climate_entities:
        zones.setdefault(
            entity_id,
            {
                "enabled": True,
                "schedule": empty_week_schedule(),
                "override": None,
                "pauses": [],
                "preconditioning": normalize_preconditioning_data(None),
                "comfort": normalize_comfort_data(None),
                "external_change_policy": normalize_external_change_policy(None),
            },
        )

    global_data = data.get("global", data.get("global_", {}))
    if not isinstance(global_data, dict):
        global_data = {}
    mode = str(global_data.get("mode", MODE_AUTO))
    if mode == "boost":
        mode = MODE_AUTO
    elif mode not in (MODE_AUTO, MODE_PAUSED):
        mode = MODE_PAUSED

    templates_seeded = bool(data.get("templates_seeded"))
    templates_seeded_version = _normalize_templates_seeded_version(
        data.get("templates_seeded_version"),
        templates_seeded,
    )
    templates = normalize_schedule_templates(data.get("templates"))
    default_templates = normalize_schedule_templates(DEFAULT_SCHEDULE_TEMPLATES)
    seeded_template_keys = [item["key"] for item in default_templates] if not templates_seeded else []
    if not templates_seeded:
        templates = [
            *default_templates,
            *templates,
        ]
        templates_seeded = True
        templates_seeded_version = DEFAULT_SCHEDULE_TEMPLATES_VERSION
    elif templates_seeded_version < DEFAULT_SCHEDULE_TEMPLATES_VERSION:
        templates = _add_missing_migrated_default_templates(
            templates,
            default_templates,
            templates_seeded_version,
        )
        templates_seeded_version = DEFAULT_SCHEDULE_TEMPLATES_VERSION

    # A referenced malformed template must survive load for repair; never turn
    # its damaged day into an empty schedule through tolerant legacy filtering.
    linked_keys = set()
    raw_destinations = list(data.get("zones", {}).values())
    for raw_profile in data.get("profiles", []):
        if isinstance(raw_profile, dict) and isinstance(raw_profile.get("zones"), dict):
            raw_destinations.extend(raw_profile["zones"].values())
    for raw_zone in raw_destinations:
        if isinstance(raw_zone, dict) and isinstance(raw_zone.get("template_links"), dict):
            linked_keys.update(link.get("template_key") for link in raw_zone["template_links"].values() if isinstance(link, dict) and isinstance(link.get("template_key"), str))
    preserved_linked_templates = []
    for raw_template in data.get("templates", []) or []:
        if not isinstance(raw_template, dict):
            continue
        raw_blocks = raw_template.get("blocks")
        references = isinstance(raw_blocks, list) and any(isinstance(block, dict) and "preset_key" in block for block in raw_blocks)
        if raw_template.get("key") not in linked_keys and not references:
            continue
        preserved = deepcopy(raw_template)
        if isinstance(preserved.get("blocks"), list):
            for block in preserved["blocks"]:
                if isinstance(block, dict):
                    if raw_template.get("key") not in linked_keys:
                        block.setdefault("slot_id", uuid4().hex)
                    try:
                        block["start"] = normalize_start_time(block["start"])
                    except (KeyError, TypeError, ValueError):
                        pass
        preserved_linked_templates.append(preserved)

    templates = _dedupe_schedule_templates([item for item in templates if item["key"] not in {entry.get("key") for entry in preserved_linked_templates}]) + preserved_linked_templates
    # Preserving referenced resources for repair must not move them in the library.
    template_positions = {key: index for index, key in enumerate(seeded_template_keys)}
    for raw_template in data.get("templates", []) or []:
        if isinstance(raw_template, dict) and isinstance(raw_template.get("key"), str):
            template_positions.setdefault(raw_template["key"], len(template_positions))
    templates.sort(key=lambda item: template_positions.get(item["key"], len(template_positions)))

    profiles = normalize_climate_profiles(data.get("profiles"), climate_entities)
    profile_keys = {profile["key"] for profile in profiles}
    raw_active_profile_ids = global_data.get("base_profile_ids", global_data.get("active_profile_ids"))
    if not isinstance(raw_active_profile_ids, list):
        legacy_active_profile_id = global_data.get("active_profile_id")
        raw_active_profile_ids = (
            [legacy_active_profile_id]
            if isinstance(legacy_active_profile_id, str)
            else []
        )
    active_profile_ids = list(
        dict.fromkeys(
            profile_id
            for profile_id in raw_active_profile_ids
            if isinstance(profile_id, str) and profile_id in profile_keys
        )
    )
    profile_zones = {
        profile["key"]: set(profile["zones"])
        for profile in profiles
    }
    claimed_active_zones: set[str] = set()
    for profile_id in active_profile_ids:
        profile_claimed_zones = profile_zones[profile_id]
        if claimed_active_zones.intersection(profile_claimed_zones):
            active_profile_ids = []
            break
        claimed_active_zones.update(profile_claimed_zones)
    raw_modes = data.get("modes", data.get("profile_modes"))
    modes = normalize_modes(raw_modes, profile_zones)
    modes_by_key = {mode["key"]: mode for mode in modes}
    active_mode_id = global_data.get(
        "base_mode_id",
        global_data.get("active_mode_id", global_data.get("active_profile_mode_id")),
    )
    selected_mode = (
        modes_by_key.get(active_mode_id)
        if isinstance(active_mode_id, str)
        else None
    )
    if (
        selected_mode is None
        or selected_mode["profile_ids"] != active_profile_ids
    ):
        active_mode_id = None

    raw_overrides = global_data.get("zone_profile_overrides", {})
    overrides = {entity: key for entity, key in raw_overrides.items()
                 if entity in zones and (key is None or isinstance(key, str) and entity in profile_zones.get(key, set()))} if isinstance(raw_overrides, dict) else {}

    planned_return = normalize_planned_return(data.get("planned_return"), modes, profiles)
    return {
        "version": 7,
        "block_presets": deepcopy(data.get("block_presets", [])),
        "configuration_revision": int(data.get("configuration_revision", 0)),
        "zones": zones,
        "room_groups": room_groups,
        "member_comfort": {
            member: normalize_comfort_data(
                (data["member_comfort"] if isinstance(data.get("member_comfort"), dict) else {}).get(member, zones[group_id]["comfort"]),
                temperature_default_entity_id=member,
                temperature_native_entity_id=member,
                humidity_default_entity_id=member,
            )
            for group_id, group in room_groups.items()
            for member in group["members"]
        },
        "global_": {
            "mode": mode,
            "paused_until": global_data.get("paused_until"),
            "paused_started_at": global_data.get("paused_started_at"),
            "active_profile_ids": active_profile_ids,
            "active_mode_id": None if overrides else active_mode_id,
            "base_profile_ids": list(active_profile_ids),
            "base_mode_id": active_mode_id,
            "zone_profile_overrides": overrides,
        },
        "settings": library_settings(
            normalize_panel_settings(data.get("settings"), climate_entities,
                                     physical_entities=physical_entities, loading=True),
            {**data, "profiles": profiles, "modes": modes, "templates": templates},
        ),
        "templates": templates,
        "templates_seeded": templates_seeded,
        "templates_seeded_version": templates_seeded_version,
        "preconditioning_learning": normalize_preconditioning_learning_data(
            data.get("preconditioning_learning"),
            climate_entities,
            {
                entity_id: zone["preconditioning"]["learning_history_size"]
                for entity_id, zone in zones.items()
            },
        ),
        "profiles": profiles,
        "modes": modes,
        "planned_return": planned_return,
        "planned_return_episode": normalize_planned_return_episode(data.get("planned_return_episode"), planned_return),
        "preconditioning_accepted_anchors": _normalize_preconditioning_anchors(
            data.get("preconditioning_accepted_anchors"), len(zones)
        ),
    }



def default_planned_return() -> dict[str, Any]:
    """Return a disabled whole-home return routine."""
    return {
        "enabled": False,
        "occupancy_entity_ids": [],
        "away_target": {"kind": "default"},
        "destination_target": {"kind": "default"},
        "away_mode_id": "default",
        "destination_mode_id": "default",
        "absence_delay_minutes": 10,
        "weekly": {day: None for day in WEEKDAYS},
    }


def validate_planned_return(raw: Any, modes: Any, profiles: Any = ()) -> dict[str, Any]:
    """Strictly validate a routine and its stable Mode or Profile references."""
    defaults = default_planned_return()
    if not isinstance(raw, dict) or set(raw) - (set(defaults) | {"occupancy_entity_id"}):
        raise ValueError("Planned return configuration is not valid")
    raw = deepcopy(raw)
    if "occupancy_entity_id" in raw:
        if "occupancy_entity_ids" in raw:
            raise ValueError("Use one occupancy source configuration format")
        legacy_entity = raw.pop("occupancy_entity_id")
        raw["occupancy_entity_ids"] = [] if legacy_entity is None else [legacy_entity]
    result = {**defaults, **raw}
    if not isinstance(result["enabled"], bool):
        raise ValueError("Planned return enabled must be a boolean")
    entities = result["occupancy_entity_ids"]
    if not isinstance(entities, list) or any(
        not isinstance(entity, str) or (
            entity != "zone.home"
            and re.fullmatch(r"(?:binary_sensor|input_boolean|group)\.[a-z0-9_]+", entity) is None
        ) for entity in entities
    ):
        raise ValueError("Select supported occupancy sources or zone.home")
    if len(set(entities)) != len(entities):
        raise ValueError("Occupancy sources must be unique")
    if result["enabled"] and not entities:
        raise ValueError("An occupancy source is required")
    for endpoint in ("away", "destination"):
        target = validate_return_target(target_from_mapping(raw, endpoint), modes, profiles)
        result[f"{endpoint}_target"] = target
        result[f"{endpoint}_mode_id"] = target_mode_id(target)
    delay = result["absence_delay_minutes"]
    if isinstance(delay, bool) or not isinstance(delay, int) or not 0 <= delay <= 1440:
        raise ValueError("Absence confirmation must be between 0 and 1440 minutes")
    weekly = result["weekly"]
    if not isinstance(weekly, dict) or set(weekly) - set(WEEKDAYS):
        raise ValueError("Planned return weekdays are not valid")
    result["weekly"] = {day: weekly.get(day) for day in WEEKDAYS}
    for value in result["weekly"].values():
        if value is not None and (
            not isinstance(value, str)
            or re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value) is None
        ):
            raise ValueError("Return times must use HH:MM")
    return result


def normalize_planned_return(raw: Any, modes: Any, profiles: Any = ()) -> dict[str, Any]:
    """Default legacy or damaged routines to a safe disabled configuration."""
    try:
        return validate_planned_return(raw, modes, profiles)
    except (TypeError, ValueError):
        return default_planned_return()


def normalize_planned_return_episode(raw: Any, config: dict[str, Any]) -> dict[str, Any] | None:
    """Retain only safe persisted absence episodes, including fulfilled ones."""
    if not isinstance(raw, dict):
        return None
    origin = raw.get("origin", "automatic")
    if origin not in ("automatic", "manual"):
        return None
    state = raw.get("state")
    if state not in ("armed", "away", "fulfilled", "cancelled", "skipped"):
        return None
    terminal = state in ("fulfilled", "cancelled", "skipped")
    # Terminal episodes are a presence latch, not an authorization to act.
    # Retain them while disabled so re-enabling outside cannot repeat departure.
    if not terminal:
        if not config["enabled"] and origin != "manual":
            return None
        if state == "armed" and not config.get("occupancy_entity_ids"):
            return None
    if any(f"{endpoint}_target" not in raw and f"{endpoint}_mode_id" not in raw for endpoint in ("away", "destination")):
        return None
    try:
        targets = {endpoint: target_from_mapping(raw, endpoint) for endpoint in ("away", "destination")}
        if any(target != target_from_mapping(config, endpoint) for endpoint, target in targets.items()):
            return None
    except ValueError:
        return None
    for field in ("started_at", "return_at"):
        value = raw.get(field)
        if value is None and field == "return_at":
            continue
        if not isinstance(value, str):
            return None
        try:
            instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        if instant.tzinfo is None:
            return None
    if raw.get("state") == "armed" and (origin != "manual" or not raw.get("return_at")):
        return None
    preparing = raw.get("preparing_entities", [])
    if not isinstance(preparing, list) or any(
        not isinstance(entity, str) or re.fullmatch(r"climate\.[a-z0-9_]+", entity) is None
        for entity in preparing
    ):
        return None
    episode = {key: deepcopy(raw.get(key)) for key in (
        "state", "started_at", "return_at"
    )} | {"origin": origin, "preparing_entities": list(dict.fromkeys(preparing))}
    for endpoint, target in targets.items():
        episode[f"{endpoint}_target"] = target
        episode[f"{endpoint}_mode_id"] = target_mode_id(target)
    if "awaiting_departure_confirmation" in raw:
        if not isinstance(raw["awaiting_departure_confirmation"], bool):
            return None
        if raw["awaiting_departure_confirmation"]:
            if origin != "manual" or state not in ("away", "skipped") or not config.get("occupancy_entity_ids"):
                return None
            episode["awaiting_departure_confirmation"] = True
    # Departure records the saved Away transition, including an immediate manual Start.
    # Its presence-return gate separately records pending monitored confirmation. Old episodes and
    # damaged optional display metadata must not invent a confirmed departure.
    departure_at = raw.get("departure_at")
    if isinstance(departure_at, str) and state != "armed":
        try:
            departure = datetime.fromisoformat(departure_at.replace("Z", "+00:00"))
        except ValueError:
            departure = None
        if departure is None or departure.tzinfo is None:
            departure_at = None
    else:
        departure_at = None
    if departure_at is not None:
        episode["departure_at"] = departure_at
    if terminal and raw.get("dismissed") is True:
        episode["dismissed"] = True
    selection = raw.get("previous_selection")
    if isinstance(selection, dict):
        mode_id = selection.get("base_mode_id", selection.get("mode_id"))
        profile_ids = selection.get("base_profile_ids", selection.get("profile_ids"))
        overrides = selection.get("zone_profile_overrides", {})
        if (("mode_id" in selection or "base_mode_id" in selection) and (mode_id is None or isinstance(mode_id, str) and bool(mode_id.strip()) and mode_id == mode_id.strip())
                and isinstance(profile_ids, list)
                and all(isinstance(key, str) and bool(key.strip()) and key == key.strip() for key in profile_ids)
                and len(set(profile_ids)) == len(profile_ids)):
            if isinstance(overrides, dict) and all(isinstance(entity, str) and entity.startswith(("climate.", "group.")) and (key is None or isinstance(key, str) and bool(key.strip()) and key == key.strip()) for entity, key in overrides.items()):
                episode["previous_selection"] = {"base_mode_id": mode_id, "base_profile_ids": list(profile_ids), "zone_profile_overrides": deepcopy(overrides)}
    return episode


def normalize_zone_execution(raw_execution: Any) -> ZoneExecutionData | None:
    """Normalize optional external ownership; local remains the implicit default."""
    if not isinstance(raw_execution, dict):
        return None
    provider = raw_execution.get("provider")
    if raw_execution.get("type") != "external" or not isinstance(provider, str):
        return None
    provider = provider.strip()
    if not provider or len(provider) > 64 or not re.fullmatch(r"[a-z0-9_]+", provider):
        return None
    return {"type": "external", "provider": provider}


def serialize_schedule_data(data: SchedulerData) -> dict[str, Any]:
    """Serialize scheduler data using storage-friendly keys."""
    return {
        "version": data["version"],
        "block_presets": deepcopy(data.get("block_presets", [])),
        "configuration_revision": data.get("configuration_revision", 0),
        "zones": data["zones"],
        "room_groups": deepcopy(data.get("room_groups", {})),
        "member_comfort": deepcopy(data.get("member_comfort", {})),
        "global": data["global_"],
        "settings": library_settings(data.get(
            "settings", normalize_panel_settings(None, list(data["zones"])),
        ), data),
        "templates": data.get("templates", []),
        "templates_seeded": data.get("templates_seeded", False),
        "templates_seeded_version": data.get("templates_seeded_version", 0),
        "preconditioning_learning": data.get(
            "preconditioning_learning",
            normalize_preconditioning_learning_data(
                None,
                list(data["zones"]),
                {
                    entity_id: zone["preconditioning"]["learning_history_size"]
                    for entity_id, zone in data["zones"].items()
                },
            ),
        ),
        "profiles": data.get("profiles", []),
        "modes": data.get("modes", []),
        "planned_return": deepcopy(data.get("planned_return", default_planned_return())),
        "planned_return_episode": deepcopy(data.get("planned_return_episode")),
        "preconditioning_accepted_anchors": deepcopy(data.get("preconditioning_accepted_anchors", {})),
    }


def normalize_modes(
    raw_modes: Any, profile_zones: dict[str, set[str]] | set[str]
) -> list[VelairModeData]:
    """Normalize valid modes, discarding duplicates and orphan mappings."""
    return _normalize_modes(raw_modes, profile_zones, allow_legacy=True)


def _normalize_modes(
    raw_modes: Any,
    profile_zones: dict[str, set[str]] | set[str],
    *,
    allow_legacy: bool,
) -> list[VelairModeData]:
    """Normalize modes, optionally accepting the unpublished singular mapping."""
    if not isinstance(raw_modes, list):
        return []
    normalized: list[VelairModeData] = []
    zones_by_profile = (
        profile_zones
        if isinstance(profile_zones, dict)
        else {profile_id: set() for profile_id in profile_zones}
    )
    profile_keys = set(zones_by_profile)
    seen_keys: set[str] = set()
    seen_names = {name.casefold() for name in MODE_RESERVED_NAMES}
    for raw_mode in raw_modes:
        if not isinstance(raw_mode, dict):
            continue
        fields = set(raw_mode)
        if fields == {"key", "name", "profile_ids"}:
            raw_profile_ids = raw_mode.get("profile_ids")
        elif allow_legacy and fields == {"key", "name", "profile_id"}:
            raw_profile_ids = [raw_mode.get("profile_id")]
        else:
            continue
        key = raw_mode.get("key")
        name = raw_mode.get("name")
        if (
            not isinstance(key, str)
            or not isinstance(name, str)
            or not isinstance(raw_profile_ids, list)
            or not raw_profile_ids
            or any(not isinstance(profile_id, str) for profile_id in raw_profile_ids)
        ):
            continue
        name_has_control_characters = any(
            unicodedata.category(character) == "Cc" for character in name
        )
        key = key.strip()
        name = name.strip()
        profile_ids = [profile_id.strip() for profile_id in raw_profile_ids]
        folded_name = name.casefold()
        if (
            not key
            or not name
            or any(not profile_id for profile_id in profile_ids)
            or len(name) > MAX_MODE_NAME_LENGTH
            or name_has_control_characters
            or key in seen_keys
            or folded_name in seen_names
            or len(set(profile_ids)) != len(profile_ids)
            or any(profile_id not in profile_keys for profile_id in profile_ids)
        ):
            continue
        claimed_zones: set[str] = set()
        has_zone_conflict = False
        for profile_id in profile_ids:
            zones = zones_by_profile[profile_id]
            if claimed_zones.intersection(zones):
                has_zone_conflict = True
                break
            claimed_zones.update(zones)
        if has_zone_conflict:
            continue
        normalized.append({"key": key, "name": name, "profile_ids": profile_ids})
        seen_keys.add(key)
        seen_names.add(folded_name)
    return normalized


def validate_target_temp_step_alignment(value: Any) -> str:
    """Validate an explicit absolute target alignment without coercion."""
    if value not in ("minimum", "zero"):
        raise ValueError("target_temp_step_alignment must be minimum or zero")
    return value


def normalize_target_temp_step_override(raw_value: Any) -> float | None:
    """Return one persisted positive target-step fallback, when configured."""
    try:
        value = float(raw_value)
    except (TypeError, ValueError):
        return None
    return round(value, 6) if isfinite(value) and value >= 0.001 else None


def validate_modes(
    raw_modes: Any, profile_zones: dict[str, set[str]] | set[str]
) -> list[VelairModeData]:
    """Strictly validate modes without silently dropping input."""
    if not isinstance(raw_modes, list):
        raise ValueError("Modes must be a list")
    normalized = _normalize_modes(raw_modes, profile_zones, allow_legacy=False)
    if len(normalized) != len(raw_modes):
        raise ValueError(
            "Modes require unique keys and names, non-empty text, "
            "names of 255 characters or fewer without control characters, "
            "non-reserved names, one or more unique profile IDs, existing profile mappings, "
            "and no zone configured explicitly by more than one mapped profile"
        )
    return normalized


def normalize_climate_profiles(
    raw_profiles: Any,
    climate_entities: list[str],
) -> list[ClimateProfileData]:
    """Normalize profiles and discard duplicate, malformed, or unmanaged data."""
    if not isinstance(raw_profiles, list):
        return []

    managed = set(climate_entities)
    profiles: list[ClimateProfileData] = []
    seen_keys: set[str] = set()
    for raw_profile in raw_profiles:
        if not isinstance(raw_profile, dict):
            continue
        key = raw_profile.get("key")
        name = raw_profile.get("name")
        if not isinstance(key, str) or not key.strip() or key.strip() in seen_keys:
            continue
        if not isinstance(name, str) or not name.strip():
            continue

        zones: dict[str, ClimateProfileZoneData] = {}
        raw_zones = raw_profile.get("zones")
        if isinstance(raw_zones, dict):
            for entity_id, raw_zone in raw_zones.items():
                if entity_id not in managed or not isinstance(raw_zone, dict):
                    continue
                behavior = raw_zone.get("behavior", "normal")
                if behavior == "normal":
                    zones[entity_id] = {"behavior": "normal"}
                    continue
                if behavior == "pause":
                    action = raw_zone.get("action", ZONE_PAUSE_ACTION_NONE)
                    if action not in ZONE_PAUSE_ACTION_OPTIONS:
                        action = ZONE_PAUSE_ACTION_NONE
                    zones[entity_id] = {"behavior": "pause", "action": action}
                    continue
                if behavior != "schedule":
                    continue

                schedule = empty_week_schedule()
                raw_schedule = raw_zone.get("schedule")
                if isinstance(raw_schedule, dict):
                    for weekday in WEEKDAYS:
                        blocks = raw_schedule.get(weekday, [])
                        if not isinstance(blocks, list):
                            continue
                        valid_blocks = [
                            block
                            for block in blocks
                            if isinstance(block, dict)
                            and "start" in block
                            and (
                                "preset_key" in block
                        or "temperature" in block
                                or "target_temp_low" in block
                                or "target_temp_high" in block
                                or block.get("action") == ACTION_TURN_OFF
                                or block.get("action") == ACTION_SET_HVAC_MODE
                                or block.get("action") == ACTION_SET_CLIMATE_OPTIONS
                            )
                        ]
                        try:
                            if any(isinstance(block, dict) and "preset_key" in block for block in blocks):
                                valid_blocks = blocks
                            schedule[weekday] = normalize_schedule_blocks(valid_blocks)
                        except (ValueError, KeyError, TypeError, AttributeError):
                            schedule[weekday] = deepcopy(blocks) if any(isinstance(block, dict) and "preset_key" in block for block in blocks) else []
                from .day_layouts import normalize_day_layout_key
                zones[entity_id] = {"behavior": "schedule", "schedule": schedule, "day_layout_key": normalize_day_layout_key(raw_zone.get("day_layout_key"))}
                if "template_links" in raw_zone:
                    zones[entity_id]["template_links"] = _stored_template_link_modes(raw_zone["template_links"])

        color = raw_profile.get("color")
        if not is_valid_hex_color(color):
            color = climate_profile_color(key.strip())

        profiles.append(
            {
                "key": key.strip(),
                "name": name.strip(),
                "icon": str(raw_profile.get("icon", "")).strip(),
                "color": color.lower(),
                "description": str(raw_profile.get("description", "")).strip(),
                "show_in_active_setup": raw_profile.get("show_in_active_setup") is not False,
                "zones": zones,
            }
        )
        seen_keys.add(key.strip())
    return profiles


def validate_climate_profiles(
    raw_profiles: Any,
    climate_entities: list[str],
) -> list[ClimateProfileData]:
    """Strictly validate profile input before using tolerant normalization."""
    if not isinstance(raw_profiles, list):
        raise ValueError("Profiles must be a list")

    managed = set(climate_entities)
    seen_keys: set[str] = set()
    prepared: list[dict[str, Any]] = []
    profile_fields = {"key", "name", "icon", "color", "description", "show_in_active_setup", "zones"}
    zone_fields = {"behavior", "action", "schedule", "template_links", "day_layout_key"}
    block_fields = {
        "preset_key",
        "start",
        "action",
        "temperature",
        "target_temp_low",
        "target_temp_high",
        "hvac_mode",
        "temperature_only",
        *CLIMATE_OPTION_FIELDS,
    }

    for index, raw_profile in enumerate(raw_profiles):
        if not isinstance(raw_profile, dict):
            raise ValueError(f"Profile at index {index} must be an object")
        unknown_profile_fields = set(raw_profile) - profile_fields
        if unknown_profile_fields:
            raise ValueError(
                f"Profile contains unsupported fields: {', '.join(sorted(unknown_profile_fields))}"
            )

        key = raw_profile.get("key")
        if not isinstance(key, str) or not key.strip():
            raise ValueError("Profile key is required")
        key = key.strip()
        if key in seen_keys:
            raise ValueError(f"Duplicate climate profile key: {key}")
        seen_keys.add(key)

        name = raw_profile.get("name")
        if not isinstance(name, str) or not name.strip():
            raise ValueError(f"Profile name is required for {key}")
        for field in ("icon", "description"):
            value = raw_profile.get(field, "")
            if not isinstance(value, str):
                raise ValueError(f"Profile {field} must be text for {key}")
        color = raw_profile.get("color")
        if "color" in raw_profile and not is_valid_hex_color(color):
            raise ValueError("Profile color must use the #RRGGBB format")
        if "show_in_active_setup" in raw_profile and not isinstance(raw_profile["show_in_active_setup"], bool):
            raise ValueError(f"Profile show_in_active_setup must be a boolean for {key}")

        raw_zones = raw_profile.get("zones", {})
        if not isinstance(raw_zones, dict):
            raise ValueError(f"Profile zones must be an object for {key}")
        prepared_zones: dict[str, ClimateProfileZoneData] = {}
        for entity_id, raw_zone in raw_zones.items():
            if not isinstance(entity_id, str) or entity_id not in managed:
                raise ValueError(
                    f"Climate entity is not managed by Velair: {entity_id}"
                )
            if not isinstance(raw_zone, dict):
                raise ValueError(f"Invalid profile behavior for {entity_id}")
            unknown_zone_fields = set(raw_zone) - zone_fields
            if unknown_zone_fields:
                raise ValueError(
                    f"Profile zone {entity_id} contains unsupported fields: "
                    f"{', '.join(sorted(unknown_zone_fields))}"
                )

            behavior = raw_zone.get("behavior")
            if behavior not in ("normal", "schedule", "pause"):
                raise ValueError(f"Invalid profile behavior for {entity_id}: {behavior}")
            if behavior == "normal":
                if set(raw_zone) != {"behavior"}:
                    raise ValueError(f"Default profile behavior has extra data for {entity_id}")
                prepared_zones[entity_id] = {"behavior": "normal"}
                continue
            if behavior == "pause":
                if set(raw_zone) - {"behavior", "action"}:
                    raise ValueError(f"Pause profile behavior has extra data for {entity_id}")
                action = raw_zone.get("action", ZONE_PAUSE_ACTION_NONE)
                if action not in ZONE_PAUSE_ACTION_OPTIONS:
                    raise ValueError(f"Invalid profile pause action for {entity_id}")
                prepared_zones[entity_id] = {
                    "behavior": "pause",
                    "action": action,
                }
                continue

            if set(raw_zone) - {"behavior", "schedule", "template_links", "day_layout_key"} or "schedule" not in raw_zone:
                raise ValueError(f"Schedule profile behavior is invalid for {entity_id}")
            raw_schedule = raw_zone.get("schedule")
            if not isinstance(raw_schedule, dict) or set(raw_schedule) != set(WEEKDAYS):
                raise ValueError(
                    f"Profile schedule for {entity_id} must include every weekday"
                )
            schedule = empty_week_schedule()
            for weekday in WEEKDAYS:
                raw_blocks = raw_schedule[weekday]
                if not isinstance(raw_blocks, list):
                    raise ValueError(f"Invalid {weekday} schedule for {entity_id}")
                for block_index, block in enumerate(raw_blocks):
                    if not isinstance(block, dict):
                        raise ValueError(
                            f"Invalid block {block_index} in {weekday} for {entity_id}"
                        )
                    unknown_block_fields = set(block) - block_fields
                    if unknown_block_fields:
                        raise ValueError(
                            f"Schedule block contains unsupported fields for {entity_id}: "
                            f"{', '.join(sorted(unknown_block_fields))}"
                        )
                    if not isinstance(block.get("start"), str):
                        raise ValueError(
                            f"Schedule block start must be text for {entity_id}"
                        )
                    if "preset_key" in block:
                        normalize_schedule_blocks([block])
                        continue
                    action = block.get("action", ACTION_SET_TEMPERATURE)
                    if not isinstance(action, str):
                        raise ValueError(f"Invalid schedule action for {entity_id}")
                    if action == ACTION_TURN_OFF:
                        if set(block) - {"start", "action"}:
                            raise ValueError(
                                f"Turn Off block has unsupported targets for {entity_id}"
                            )
                        continue
                    if action == ACTION_SET_HVAC_MODE:
                        if set(block) != {"start", "action", "hvac_mode"}:
                            raise ValueError(
                                f"Mode-only block must contain only a mode for {entity_id}"
                            )
                        hvac_mode = block.get("hvac_mode")
                        if (
                            not isinstance(hvac_mode, str)
                            or not hvac_mode
                            or hvac_mode == "off"
                        ):
                            raise ValueError(
                                f"Mode-only block requires a non-off HVAC mode for {entity_id}"
                            )
                        continue
                    if action == ACTION_SET_CLIMATE_OPTIONS:
                        if set(block) & {
                            "temperature", "target_temp_low", "target_temp_high", "hvac_mode"
                        }:
                            raise ValueError(
                                f"Options-only block cannot contain a temperature or HVAC mode for {entity_id}"
                            )
                        if not set(block) & set(CLIMATE_OPTION_FIELDS):
                            raise ValueError(
                                f"Options-only block requires a climate option for {entity_id}"
                            )
                    elif action != ACTION_SET_TEMPERATURE:
                        raise ValueError(f"Invalid schedule action for {entity_id}: {action}")
                    if any(
                        isinstance(block.get(field), bool)
                        for field in (
                            "temperature",
                            "target_temp_low",
                            "target_temp_high",
                        )
                        if field in block
                    ):
                        raise ValueError(
                            f"Schedule block temperatures must be numbers for {entity_id}"
                        )
                    if action == ACTION_SET_TEMPERATURE:
                        try:
                            temperature_target_from_mapping(block)
                        except (KeyError, TypeError, ValueError) as err:
                            raise ValueError(
                                f"Invalid schedule block target for {entity_id}: {err}"
                            ) from err
                    for field in ("hvac_mode", *CLIMATE_OPTION_STRING_FIELDS):
                        if field in block and (
                            not isinstance(block[field], str) or not block[field]
                        ):
                            raise ValueError(
                                f"Schedule block {field} must be non-empty text for {entity_id}"
                            )
                    if ATTR_HUMIDITY in block:
                        humidity = block[ATTR_HUMIDITY]
                        if (
                            not isinstance(humidity, (int, float))
                            or isinstance(humidity, bool)
                            or not isfinite(float(humidity))
                        ):
                            raise ValueError(
                                f"Schedule block humidity must be a finite number for {entity_id}"
                            )
                try:
                    schedule[weekday] = normalize_schedule_blocks(raw_blocks)
                except (KeyError, TypeError, ValueError, OverflowError) as err:
                    raise ValueError(
                        f"Invalid {weekday} schedule for {entity_id}: {err}"
                    ) from err
            from .day_layouts import validate_day_layout_key
            prepared_zones[entity_id] = {
                "behavior": "schedule",
                "schedule": schedule,
                "day_layout_key": validate_day_layout_key(raw_zone.get("day_layout_key", "individual")),
            }
            if "template_links" in raw_zone:
                from .schedule_resources import normalize_links
                prepared_zones[entity_id]["template_links"] = normalize_links(raw_zone["template_links"])
                if any(schedule[day] for day in prepared_zones[entity_id]["template_links"]):
                    raise ValueError("Linked days cannot contain local blocks")

        prepared.append(
            {
                "key": key,
                "name": name.strip(),
                "icon": raw_profile.get("icon", "").strip(),
                **({"color": color} if color is not None else {}),
                "description": raw_profile.get("description", "").strip(),
                "show_in_active_setup": raw_profile.get("show_in_active_setup", True),
                "zones": prepared_zones,
            }
        )

    normalized = normalize_climate_profiles(prepared, climate_entities)
    if len(normalized) != len(prepared):
        raise ValueError("Profiles could not be normalized without data loss")
    return normalized


def climate_profile_color(key: str) -> str:
    """Return the stable default accent color for a profile key."""
    hash_value = 0
    for character in key:
        hash_value = ((hash_value << 5) - hash_value + ord(character)) & 0xFFFFFFFF
    if hash_value >= 0x80000000:
        hash_value -= 0x100000000
    return PROFILE_ACCENT_COLORS[abs(hash_value) % len(PROFILE_ACCENT_COLORS)]


def is_valid_hex_color(value: Any) -> bool:
    """Return whether a value is a six-digit RGB hex color."""
    return isinstance(value, str) and HEX_COLOR_PATTERN.fullmatch(value) is not None


def validate_block_preset_color(value: Any) -> str | None:
    """Validate an optional visual accent for a climate preset."""
    if value is not None and not is_valid_hex_color(value):
        raise ValueError("Climate preset color must be a #RRGGBB hex color")
    return value


_OUTDOOR_SENSOR_KEYS = ("temperature_entity_id", "humidity_entity_id")


def normalize_outdoor_sensors(raw, *, loading=False) -> dict[str, str | None]:
    """Validate optional sensor IDs without requiring a current HA reading."""
    if not isinstance(raw, dict) or raw.keys() - set(_OUTDOOR_SENSOR_KEYS):
        if not loading:
            raise ValueError("Invalid outdoor sensor settings")
        raw = raw if isinstance(raw, dict) else {}
    sensors = {}
    for key in _OUTDOOR_SENSOR_KEYS:
        value = raw.get(key)
        sensor = normalize_sensor_entity_id(value)
        if value is not None and sensor is None and not loading:
            raise ValueError(f"{key} must be a sensor entity or null")
        sensors[key] = sensor
    return sensors


def normalize_panel_settings(
    raw_settings: Any,
    climate_entities: list[str],
    *,
    physical_entities: list[str] | None = None,
    loading: bool = False,
) -> PanelSettingsData:
    """Normalize stored panel preferences."""
    settings = raw_settings if isinstance(raw_settings, dict) else {}
    first_weekday = settings.get("first_weekday")
    if first_weekday not in WEEKDAYS:
        first_weekday = "monday"

    known_entities = set(climate_entities)
    physical = known_entities if physical_entities is None else set(physical_entities)
    outdoor = {}
    if "outdoor_sensors" in settings:
        outdoor = normalize_outdoor_sensors(settings["outdoor_sensors"], loading=loading)
    compatibility = []
    if "hvac_compatibility_groups" in settings:
        compatibility = normalize_hvac_compatibility_groups(
            settings["hvac_compatibility_groups"], physical, loading=loading
        )
    raw_zone_order = settings.get("zone_order", [])
    zone_order = (
        [
            entity_id
            for entity_id in raw_zone_order
            if isinstance(entity_id, str) and entity_id in physical
        ]
        if isinstance(raw_zone_order, list)
        else []
    )

    min_temperature = _normalize_temperature_limit(
        settings.get("min_temperature"),
        DEFAULT_MIN_TEMPERATURE,
    )
    max_temperature = _normalize_temperature_limit(
        settings.get("max_temperature"),
        DEFAULT_MAX_TEMPERATURE,
    )
    if min_temperature >= max_temperature:
        min_temperature = DEFAULT_MIN_TEMPERATURE
        max_temperature = DEFAULT_MAX_TEMPERATURE

    return {
        "first_weekday": str(first_weekday),
        "zone_order": zone_order,
        **({"entity_name_display": (
            settings["entity_name_display"]
            if settings["entity_name_display"] in ENTITY_NAME_DISPLAY_OPTIONS
            else "legacy"
        )} if "entity_name_display" in settings else {}),
        **({"unit_order": list(dict.fromkeys(entity for entity in settings["unit_order"]
                                        if isinstance(entity, str) and entity in known_entities))}
           if isinstance(settings.get("unit_order"), list) else {}),
        **({"library_order": normalize_library_order(settings["library_order"])}
           if "library_order" in settings else {}),
        "min_temperature": min_temperature,
        "max_temperature": max_temperature,
        **({"hvac_compatibility_groups": compatibility} if compatibility else {}),
        **({"outdoor_sensors": outdoor} if any(outdoor.values()) else {}),
        **({"shared_demand_groups": deepcopy(settings["shared_demand_groups"])}
           if "shared_demand_groups" in settings else {}),
        **({"shared_demand_cleanup": deepcopy(settings["shared_demand_cleanup"])}
           if "shared_demand_cleanup" in settings else {}),
    }


def normalize_external_change_policy(raw_data: Any) -> ExternalChangePolicyData:
    """Normalize one zone's external-change policy."""
    data = raw_data if isinstance(raw_data, dict) else {}
    action = data.get("action", EXTERNAL_CHANGE_KEEP_AUTOMATIC)
    if action not in EXTERNAL_CHANGE_POLICY_OPTIONS:
        action = EXTERNAL_CHANGE_KEEP_AUTOMATIC
    return {
        "action": str(action),
        "duration_minutes": _normalize_int(
            data.get("duration_minutes"),
            DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES,
            minimum=1,
            maximum=10080,
        ),
    }


def validate_preconditioning_dependencies(zones: dict[str, Any]) -> None:
    """Validate the complete, single-level graph before changing configuration.

    Loading deliberately retains dangling references so unavailable or removed
    masters remain visible rather than silently becoming independent climates.
    """
    links: dict[str, str] = {}
    for entity_id, zone in zones.items():
        settings = zone.get("preconditioning", {})
        master = settings.get("master_entity_id") if isinstance(settings, dict) else None
        if master is None:
            continue
        if not isinstance(master, str) or master not in zones:
            raise ValueError("Preconditioning master must be a managed climate")
        if master == entity_id:
            raise ValueError("A climate cannot be its own preconditioning master")
        if any(
            isinstance(execution := zones[target].get("execution"), dict)
            and execution.get("type") == "external"
            for target in (entity_id, master)
        ):
            raise ValueError("Preconditioning dependencies require locally managed climates")
        links[entity_id] = master
    if any(master in links for master in links.values()):
        raise ValueError("Preconditioning dependencies cannot form chains or cycles")


def _normalize_preconditioning_anchors(raw: Any, zone_count: int) -> dict[str, dict[str, Any]]:
    """Keep bounded technical delivery evidence; runtime revalidates its context."""
    if not isinstance(raw, dict):
        return {}
    result: dict[str, dict[str, Any]] = {}
    for key, value in raw.items():
        if not isinstance(key, str) or not isinstance(value, dict):
            continue
        try:
            instants = [datetime.fromisoformat(value[field].replace("Z", "+00:00"))
                        for field in ("accepted_start", "target_when", "expires_at")]
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        if any(instant.tzinfo is None for instant in instants):
            continue
        anchor = deepcopy(value)
        if any(field in anchor for field in ("completed_at", "weekday", "start", "completion_context")):
            try:
                completed = datetime.fromisoformat(anchor["completed_at"].replace("Z", "+00:00"))
                weekday = anchor["weekday"]
                start = normalize_start_time(anchor["start"])
                entity = anchor["entity_id"]
                expected = f"{entity}|{weekday}|{start}|{instants[1].astimezone(timezone.utc).isoformat()}"
                valid = (completed.tzinfo is not None and weekday in WEEKDAYS
                         and anchor.get("direction") in ("heat", "cool")
                         and isinstance(anchor.get("completion_context"), str)
                         and re.fullmatch(r"[0-9a-f]{64}", anchor["completion_context"]) is not None
                         and instants[0].astimezone(timezone.utc) <= completed.astimezone(timezone.utc)
                         < instants[1].astimezone(timezone.utc) and key == expected)
            except (KeyError, TypeError, ValueError, AttributeError):
                valid = False
            if not valid:
                # Corrupt completion opt-in must not erase legacy source-start
                # evidence or manufacture a completed preparation.
                for field in ("completed_at", "weekday", "start", "completion_context"):
                    anchor.pop(field, None)
        result[key] = anchor
    limit = max(32, zone_count * 16)
    # Give live own continuity priority without allowing old completed records
    # to displace still-live dependency evidence at the load boundary.
    now = datetime.now(timezone.utc)
    completed, sources, expired = [], [], []
    for key, anchor in result.items():
        target = datetime.fromisoformat(anchor["target_when"].replace("Z", "+00:00"))
        expiry = datetime.fromisoformat(anchor["expires_at"].replace("Z", "+00:00"))
        completed_at = datetime.fromisoformat(anchor["completed_at"].replace("Z", "+00:00")) if "completed_at" in anchor else None
        if completed_at is not None and completed_at <= now < target:
            completed.append(key)
        elif expiry > now:
            sources.append(key)
        else:
            expired.append(key)
    selected = completed[-limit:]
    for entries in (sources, expired):
        capacity = limit - len(selected)
        if capacity:
            selected.extend(entries[-capacity:])
    retained = set(selected)
    return {key: value for key, value in result.items() if key in retained}


def validate_equipment_shutdown_seconds(value: Any) -> int:
    """Accept only whole seconds, without truncating or coercing public values."""
    if type(value) is not int or not 0 <= value <= 86400:
        raise ValueError("Equipment shutdown times must be integer seconds between 0 and 86400")
    return value


def validate_equipment_shutdown_settings(settings: dict[str, Any]) -> None:
    """Validate the final merged Room Assist settings before any mutation."""
    enabled = settings.get("room_sensor_assist_shutdown_enabled", False)
    if type(enabled) is not bool:
        raise ValueError("Equipment shutdown enabled must be a boolean")
    for key in ("room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds"):
        validate_equipment_shutdown_seconds(settings.get(key, 0))
    if enabled:
        try:
            deadband = float(settings.get("room_sensor_assist_deadband", DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND))
        except (TypeError, ValueError, OverflowError) as err:
            raise ValueError("Equipment shutdown requires a positive Room Assist deadband") from err
        if not isfinite(deadband) or deadband <= 0:
            raise ValueError("Equipment shutdown requires a positive Room Assist deadband")


def _normalize_equipment_shutdown_seconds(value: Any) -> int:
    """Leave malformed storage on the disabled-timing default."""
    try:
        return validate_equipment_shutdown_seconds(value)
    except ValueError:
        return 0


def normalize_preconditioning_data(raw_data: Any) -> PreconditioningData:
    """Normalize stored preconditioning settings."""
    data = raw_data if isinstance(raw_data, dict) else {}

    max_lead_minutes = _normalize_minutes(
        data.get("max_lead_minutes"),
        DEFAULT_PRECONDITIONING_MAX_LEAD_MINUTES,
    )

    normalized = {
        "enabled": bool(data.get("enabled", False)),
        "master_entity_id": _normalize_optional_entity_id(data.get("master_entity_id")),
        "max_lead_minutes": max_lead_minutes,
        "minimum_delta_temperature": _normalize_preconditioning_delta(
            data.get("minimum_delta_temperature")
        ),
        # Storage can contain either runtime unit. Unit-specific bounds and the
        # current device step are enforced at explicit configuration writes.
        "heating_setpoint_offset": _normalize_preconditioning_offset(
            data.get("heating_setpoint_offset")
        ),
        "cooling_setpoint_offset": _normalize_preconditioning_offset(
            data.get("cooling_setpoint_offset")
        ),
        "learning_history_size": _normalize_int(
            data.get("learning_history_size"),
            DEFAULT_PRECONDITIONING_HISTORY_SIZE,
            minimum=10,
            maximum=500,
        ),
        "similar_sample_count": _normalize_int(
            data.get("similar_sample_count"),
            DEFAULT_PRECONDITIONING_SIMILAR_SAMPLE_COUNT,
            minimum=5,
            maximum=100,
        ),
        "comfort_percentile": _normalize_int(
            data.get("comfort_percentile"),
            DEFAULT_PRECONDITIONING_COMFORT_PERCENTILE,
            minimum=50,
            maximum=95,
        ),
        "adaptive_percentile_enabled": bool(
            data.get("adaptive_percentile_enabled", True)
        ),
        "partial_expiry_days": _normalize_int(
            data.get("partial_expiry_days"),
            DEFAULT_PRECONDITIONING_PARTIAL_EXPIRY_DAYS,
            minimum=1,
            maximum=365,
        ),
        "recency_decay_days": _normalize_int(
            data.get("recency_decay_days"),
            DEFAULT_PRECONDITIONING_RECENCY_DECAY_DAYS,
            minimum=1,
            maximum=365,
        ),
        "min_start_minutes": _normalize_int(
            data.get("min_start_minutes"),
            DEFAULT_PRECONDITIONING_MIN_START_MINUTES,
            minimum=0,
            maximum=MAX_PRECONDITIONING_LEAD_MINUTES,
        ),
        "fallback_minutes_per_degree": _normalize_float(
            data.get("fallback_minutes_per_degree"),
            DEFAULT_PRECONDITIONING_FALLBACK_MINUTES_PER_DEGREE,
            # Model normalization operates in canonical minutes per °C.
            minimum=1,
            maximum=120,
        ),
        "use_outdoor_temperature": bool(data.get("use_outdoor_temperature", True)),
        **({"use_global_outdoor_temperature": True}
           if data.get("use_global_outdoor_temperature") is True else {}),
        "outdoor_temperature_entity_id": _normalize_optional_entity_id(
            data.get("outdoor_temperature_entity_id")
        ),
        "room_temperature_entity_id": _normalize_optional_entity_id(
            data.get("room_temperature_entity_id")
        ),
        "room_sensor_assist_enabled": bool(data.get("room_sensor_assist_enabled", False)),
        "room_sensor_assist_braking_level": (
            data.get("room_sensor_assist_braking_level", "default")
            if data.get("room_sensor_assist_braking_level", "default") in ("default", "moderate", "high")
            else "default"
        ),
        "room_sensor_assist_deadband": _normalize_room_sensor_assist_deadband(
            data.get("room_sensor_assist_deadband")
        ),
        "room_sensor_assist_high_braking_steps": normalize_high_braking_steps(
            data.get("room_sensor_assist_high_braking_steps", 2)
        ),
        "room_sensor_assist_minimum_margin": _normalize_float(
            data.get("room_sensor_assist_minimum_margin"), 0.0, minimum=0.0, maximum=18.0,
        ),
        "room_sensor_assist_withdrawal_margin": _normalize_withdrawal_margin(
            data.get("room_sensor_assist_withdrawal_margin")
        ),
        "room_sensor_assist_target_limit_enabled": data.get("room_sensor_assist_target_limit_enabled") is True,
        "room_sensor_assist_shutdown_enabled": data.get("room_sensor_assist_shutdown_enabled") is True,
        "room_sensor_assist_minimum_on_seconds": _normalize_equipment_shutdown_seconds(
            data.get("room_sensor_assist_minimum_on_seconds", 0)
        ),
        "room_sensor_assist_minimum_off_seconds": _normalize_equipment_shutdown_seconds(
            data.get("room_sensor_assist_minimum_off_seconds", 0)
        ),
        "room_sensor_assist_max_delta": _normalize_float(
            data.get("room_sensor_assist_max_delta"),
            DEFAULT_ROOM_SENSOR_ASSIST_MAX_DELTA,
            minimum=0.1,
            maximum=18.0,
        ),
        "room_sensor_assist_debounce_seconds": _normalize_int(
            data.get("room_sensor_assist_debounce_seconds"),
            DEFAULT_ROOM_SENSOR_ASSIST_DEBOUNCE_SECONDS,
            minimum=0,
            maximum=300,
        ),
    }

    if "room_sensor_schedule" in data:
        from .room_sensor_schedule import normalize_room_sensor_schedule
        normalized["room_sensor_schedule"] = normalize_room_sensor_schedule(data["room_sensor_schedule"])
    return normalized


def normalize_comfort_data(
    raw_data: Any, *, temperature_default_entity_id: str | None = None,
    temperature_native_entity_id: str | None = None,
    humidity_default_entity_id: str | None = None,
) -> ComfortData:
    """Normalize stored comfort monitoring settings."""
    data = raw_data if isinstance(raw_data, dict) else {}

    temperature_min = _normalize_temperature_limit(
        data.get("temperature_min"),
        DEFAULT_COMFORT_TEMPERATURE_MIN,
    )
    temperature_max = _normalize_temperature_limit(
        data.get("temperature_max"),
        DEFAULT_COMFORT_TEMPERATURE_MAX,
    )
    if temperature_min >= temperature_max:
        temperature_min = DEFAULT_COMFORT_TEMPERATURE_MIN
        temperature_max = DEFAULT_COMFORT_TEMPERATURE_MAX

    humidity_min = _normalize_float(
        data.get("humidity_min"),
        DEFAULT_COMFORT_HUMIDITY_MIN,
        minimum=0,
        maximum=100,
    )
    humidity_max = _normalize_float(
        data.get("humidity_max"),
        DEFAULT_COMFORT_HUMIDITY_MAX,
        minimum=0,
        maximum=100,
    )
    if humidity_min >= humidity_max:
        humidity_min = DEFAULT_COMFORT_HUMIDITY_MIN
        humidity_max = DEFAULT_COMFORT_HUMIDITY_MAX

    raw_temperature_aware = data.get("temperature_aware")
    raw_temperature_aware = (
        raw_temperature_aware if isinstance(raw_temperature_aware, dict) else {}
    )

    def normalize_temperature_aware_boundary(key: str) -> ComfortHumidityRangeData:
        raw_boundary = raw_temperature_aware.get(key)
        raw_boundary = raw_boundary if isinstance(raw_boundary, dict) else {}
        minimum = _normalize_float(
            raw_boundary.get("minimum"), humidity_min, minimum=0, maximum=100
        )
        maximum = _normalize_float(
            raw_boundary.get("maximum"), humidity_max, minimum=0, maximum=100
        )
        if minimum >= maximum:
            minimum, maximum = humidity_min, humidity_max
        return {"minimum": minimum, "maximum": maximum}

    temperature_aware: TemperatureAwareComfortData = {
        "at_temperature_min": normalize_temperature_aware_boundary(
            "at_temperature_min"
        ),
        "at_temperature_max": normalize_temperature_aware_boundary(
            "at_temperature_max"
        ),
    }

    co2_attention = _normalize_int(
        data.get("co2_attention"),
        DEFAULT_COMFORT_CO2_ATTENTION,
        minimum=400,
        maximum=10000,
    )
    co2_poor = _normalize_int(
        data.get("co2_poor"),
        DEFAULT_COMFORT_CO2_POOR,
        minimum=400,
        maximum=10000,
    )
    if co2_attention >= co2_poor:
        co2_attention = DEFAULT_COMFORT_CO2_ATTENTION
        co2_poor = DEFAULT_COMFORT_CO2_POOR

    raw_derived = data.get("derived_metrics")
    raw_derived = raw_derived if isinstance(raw_derived, dict) else {}
    derived_metrics: dict[str, DerivedMetricData] = {}
    for metric in ("dew_point", "absolute_humidity", "humidex"):
        raw_metric = raw_derived.get(metric)
        raw_metric = raw_metric if isinstance(raw_metric, dict) else {}
        source = raw_metric.get("source")
        derived_metrics[metric] = {
            "enabled": bool(raw_metric.get("enabled", False)),
            "source": "entity" if source == "entity" else "velair",
            "entity_id": normalize_sensor_entity_id(
                raw_metric.get("entity_id")
            ),
        }

    temperature_source = _normalize_optional_entity_id(data.get("temperature_entity_id"))
    preferred_temperature_source = temperature_source or temperature_default_entity_id
    if temperature_native_entity_id is not None:
        temperature_backup_allowed = (
            preferred_temperature_source is not None
            and preferred_temperature_source != temperature_native_entity_id
        )
    else:
        temperature_backup_allowed = (
            temperature_source is not None
            and temperature_source != temperature_default_entity_id
        )
    humidity_source = _normalize_optional_entity_id(data.get("humidity_entity_id"))
    humidity_enabled = bool(data.get("humidity_enabled", True))
    return {
        "enabled": bool(data.get("enabled", False)),
        "temperature_entity_id": temperature_source,
        "temperature_fallback_enabled": (
            data.get("temperature_fallback_enabled") is True
            and temperature_backup_allowed
        ),
        "humidity_enabled": humidity_enabled,
        "humidity_entity_id": humidity_source,
        "humidity_fallback_enabled": (
            data.get("humidity_fallback_enabled") is True
            and humidity_enabled
            and humidity_source is not None
            and humidity_source != humidity_default_entity_id
        ),
        "co2_entity_id": _normalize_optional_entity_id(data.get("co2_entity_id")),
        "temperature_min": temperature_min,
        "temperature_max": temperature_max,
        "humidity_min": humidity_min,
        "humidity_max": humidity_max,
        "comfort_model": (
            data["comfort_model"]
            if data.get("comfort_model") in ("guided", "temperature_aware")
            else "simple"
        ),
        "temperature_aware": temperature_aware,
        "co2_attention": co2_attention,
        "co2_poor": co2_poor,
        "stale_after_minutes": _normalize_int(
            data.get("stale_after_minutes"),
            DEFAULT_COMFORT_STALE_AFTER_MINUTES,
            minimum=5,
            maximum=1440,
        ),
        "outdoor_comparison_enabled": bool(
            data.get("outdoor_comparison_enabled", False)
        ),
        **({"use_global_outdoor_temperature": True}
           if data.get("use_global_outdoor_temperature") is True else {}),
        **({"use_global_outdoor_humidity": True}
           if data.get("use_global_outdoor_humidity") is True else {}),
        "outdoor_temperature_entity_id": normalize_sensor_entity_id(
            data.get("outdoor_temperature_entity_id")
        ),
        "outdoor_humidity_entity_id": normalize_sensor_entity_id(
            data.get("outdoor_humidity_entity_id")
        ),
        "ventilation_temperature_threshold": _normalize_float(
            data.get("ventilation_temperature_threshold"),
            DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD,
            minimum=0.1,
            maximum=18.0,
        ),
        "ventilation_humidity_threshold": _normalize_float(
            data.get("ventilation_humidity_threshold"),
            DEFAULT_VENTILATION_HUMIDITY_THRESHOLD,
            minimum=0.5,
            maximum=50.0,
        ),
        "ventilation_absolute_humidity_threshold": _normalize_float(
            data.get("ventilation_absolute_humidity_threshold"),
            DEFAULT_VENTILATION_ABSOLUTE_HUMIDITY_THRESHOLD,
            minimum=0.1,
            maximum=10.0,
        ),
        "derived_metrics": derived_metrics,
    }


def predict_preconditioning_lead(
    raw_observations: Any,
    mode: str,
    *,
    target_temp: float,
    current_temp: float,
    config: PreconditioningData,
    now: datetime | None = None,
    outdoor_temp_target: float | None = None,
    temperature_delta_scale: float = 1.0,
) -> PreconditioningPrediction:
    """Predict adaptive lead minutes using similar local learning samples."""
    prediction_now = now or datetime.now().astimezone()
    delta_t = preconditioning_delta_for_mode(mode, target_temp, current_temp)
    observations = raw_observations if isinstance(raw_observations, list) else []
    comfort_percentile = preconditioning_comfort_percentile(
        observations,
        mode,
        config,
    )
    empty_prediction: PreconditioningPrediction = {
        "recommended_lead_minutes": None,
        "source": None,
        "complete_sample_count": 0,
        "partial_sample_count": 0,
        "invalid_sample_count": 0,
        "similar_sample_count": 0,
        "comfort_percentile": comfort_percentile,
        "used_outdoor_temperature": False,
        "initial_model_lead_minutes": None,
        "diagnostics": None,
    }
    if mode not in PRECONDITIONING_OBSERVATION_DIRECTIONS:
        return empty_prediction
    if delta_t <= config["minimum_delta_temperature"]:
        return empty_prediction

    valid_samples = [
        observation
        for observation in observations
        if _preconditioning_observation_is_valid(observation, mode, config)
    ]
    invalid_count = sum(
        1
        for observation in observations
        if isinstance(observation, dict)
        and observation.get("mode") == mode
        and observation.get("quality") == "invalid"
    )
    current_context = {
        "delta_t": round(delta_t, 3),
        "target_temp": target_temp,
        "outdoor_temp_target": outdoor_temp_target,
    }
    similar_samples, rate_samples, used_outdoor = _similar_preconditioning_samples(
        valid_samples,
        current_context,
        config,
        prediction_now,
        comfort_percentile,
        temperature_delta_scale,
    )
    complete_samples = [sample for sample in similar_samples if sample["quality"] == "complete"]
    partial_samples = [
        sample
        for sample in similar_samples
        if sample.get("quality") == "partial" and sample.get("reached") is False
    ]

    initial_model_lead = _initial_preconditioning_model_lead(
        delta_t,
        config,
    )
    if len(rate_samples) >= MIN_PRECONDITIONING_COMPLETE_SAMPLES:
        complete_rate = _complete_preconditioning_rate(
            rate_samples, current_context, config, prediction_now,
            comfort_percentile, temperature_delta_scale,
        )
        complete_estimate = complete_rate * delta_t
        source = "history"
    else:
        complete_rate = None
        complete_estimate = initial_model_lead
        source = "initial_model"

    partial_floor = _partial_preconditioning_floor(
        partial_samples,
        valid_samples,
        complete_samples,
        complete_estimate,
        delta_t,
        config,
        prediction_now,
        temperature_delta_scale,
    )
    if (complete_rate is not None and config["adaptive_percentile_enabled"]
            and partial_floor < round(complete_estimate, 9) and len(valid_samples) >= 10
            and _round_up_to_next_5(complete_estimate) >= config["min_start_minutes"]):
        partial_floor = max(partial_floor, _recent_preconditioning_margin(
            valid_samples[-10:], current_context, complete_estimate,
            config, prediction_now, temperature_delta_scale, used_outdoor,
        ))
    combined_estimate = max(complete_estimate, partial_floor)
    rounded_estimate = _round_up_to_next_5(combined_estimate)
    limited_by_min_start = rounded_estimate < config["min_start_minutes"]
    limited_by_max_lead = rounded_estimate > config["max_lead_minutes"]
    if limited_by_min_start:
        final_estimate = 0
    else:
        final_estimate = max(
            config["min_start_minutes"],
            min(config["max_lead_minutes"], rounded_estimate),
        )
    recommended_lead = final_estimate if final_estimate > 0 else None
    diagnostics: PreconditioningPredictionDiagnostics = {
        "direction": mode,
        "target_kind": "scalar",
        "target_boundary": "temperature",
        "boundary_temperature": round(target_temp, 3),
        "current_temperature": round(current_temp, 3),
        "delta_temperature": round(delta_t, 3),
        "complete_sample_count": len(complete_samples),
        "partial_sample_count": len(partial_samples),
        "invalid_sample_count": invalid_count,
        "similar_sample_count": len(similar_samples),
        "comfort_percentile": empty_prediction["comfort_percentile"],
        "complete_rate_minutes_per_degree": (
            round(complete_rate, 3) if complete_rate is not None else None
        ),
        "complete_estimate_minutes": round(complete_estimate, 3),
        "partial_floor_minutes": partial_floor,
        "combined_estimate_minutes": round(combined_estimate, 3),
        "rounded_estimate_minutes": rounded_estimate,
        "final_lead_minutes": recommended_lead,
        "limited_by_min_start": limited_by_min_start,
        "limited_by_max_lead": limited_by_max_lead,
        "source": source if recommended_lead is not None else None,
        "used_outdoor_temperature": used_outdoor,
        "initial_model_lead_minutes": initial_model_lead,
    }

    return {
        "recommended_lead_minutes": recommended_lead,
        "source": source if recommended_lead is not None else None,
        "complete_sample_count": len(complete_samples),
        "partial_sample_count": len(partial_samples),
        "invalid_sample_count": invalid_count,
        "similar_sample_count": len(similar_samples),
        "comfort_percentile": empty_prediction["comfort_percentile"],
        "used_outdoor_temperature": used_outdoor,
        "initial_model_lead_minutes": initial_model_lead,
        "diagnostics": diagnostics,
    }


def preconditioning_delta_for_mode(
    mode: str,
    target_temp: float,
    current_temp: float,
) -> float:
    """Return positive useful delta for heating or cooling."""
    # Subtracting decimal readings can put an exact deadband edge just above it.
    if mode == "heat":
        return round(target_temp - current_temp, 9)
    if mode == "cool":
        return round(current_temp - target_temp, 9)
    return 0.0


def _preconditioning_observation_is_valid(
    observation: Any,
    mode: str,
    config: PreconditioningData,
) -> bool:
    """Return whether one observation can participate in prediction."""
    if not isinstance(observation, dict):
        return False
    if observation.get("quality") not in ("complete", "partial"):
        return False
    if observation.get("mode") != mode:
        return False
    if not isinstance(observation.get("delta_t"), (int, float)):
        return False
    if float(observation["delta_t"]) <= config["minimum_delta_temperature"]:
        return False
    if not isinstance(observation.get("startup_minutes"), int):
        return False
    if int(observation["startup_minutes"]) <= 0:
        return False
    if observation.get("quality") == "complete":
        return (
            observation.get("reached") is True
            and isinstance(observation.get("minutes_to_reach"), int)
            and 3 <= int(observation["minutes_to_reach"]) <= config["max_lead_minutes"]
        )
    return observation.get("reached") is False


def _preconditioning_minutes_per_degree(
    sample: PreconditioningObservation,
) -> float:
    """Return the thermal effort rate represented by one complete sample."""
    return int(sample["minutes_to_reach"]) / float(sample["delta_t"])


def _complete_preconditioning_rate(
    samples: list[PreconditioningObservation],
    current_context: dict[str, float | None],
    config: PreconditioningData,
    now: datetime,
    percentile: int,
    temperature_delta_scale: float,
) -> float:
    """Estimate minutes per degree, including the reference for an exact tie."""
    # Remove the common exponential decay factor to avoid drift and underflow
    # as a fixed history ages. Future samples still need the actual clock.
    recency_reference = min(now, max(
        (created for sample in samples
         if (created := _parse_datetime(str(sample["created_at"]))) is not None),
        default=now,
    ))
    return _weighted_percentile(
        [_preconditioning_minutes_per_degree(sample) for sample in samples],
        [
            _preconditioning_recency_weight(
                str(sample["created_at"]), recency_reference, config["recency_decay_days"]
            )
            * _preconditioning_similarity_weight(
                _preconditioning_distance(current_context, sample) * temperature_delta_scale
            )
            for sample in samples
        ],
        percentile,
    )


def _similar_preconditioning_samples(
    samples: list[PreconditioningObservation],
    current_context: dict[str, float | None],
    config: PreconditioningData,
    now: datetime,
    percentile: int,
    temperature_delta_scale: float = 1.0,
) -> tuple[list[PreconditioningObservation], list[PreconditioningObservation], bool]:
    """Return the selected window, completed rate evidence and outdoor usage."""
    candidate_samples = samples
    used_outdoor = False
    current_outdoor = current_context.get("outdoor_temp_target")
    if current_outdoor is not None:
        outdoor_samples = [
            sample
            for sample in samples
            if sample.get("outdoor_temp_target") is not None
        ]
        outdoor_complete_count = sum(
            1 for sample in outdoor_samples if sample.get("quality") == "complete"
        )
        if outdoor_complete_count >= MIN_PRECONDITIONING_COMPLETE_SAMPLES:
            candidate_samples = outdoor_samples
            used_outdoor = True

    ordered = sorted(
        candidate_samples,
        key=lambda sample: (
            _preconditioning_distance(current_context, sample)
            * temperature_delta_scale
        ),
    )
    limit = config["similar_sample_count"]
    selected = ordered[:limit]
    complete = [sample for sample in selected if sample["quality"] == "complete"]
    # A stable distance sort can permanently exclude new evidence when every
    # slot is an exact match. Leave all other selections (including near ties)
    # alone. Compare at the precision stored by the scheduler.
    if (
        len(ordered) <= limit
        or _preconditioning_distance(current_context, ordered[limit]) > 1e-9
    ):
        return selected, complete, used_outdoor
    tied = [
        sample for sample in ordered
        if _preconditioning_distance(current_context, sample) <= 1e-9
    ]
    if len(complete) < MIN_PRECONDITIONING_COMPLETE_SAMPLES:
        # Expired failures must not keep an otherwise trained zone in fallback.
        tied_count = sum(sample["quality"] == "complete" for sample in tied)
        if tied_count < MIN_PRECONDITIONING_COMPLETE_SAMPLES:
            return selected, complete, used_outdoor
        recoveries = _completed_preconditioning_by_gap(samples)
        tied = [
            sample for sample in tied
            if sample["quality"] == "complete"
            or _partial_preconditioning_support(
                sample, recoveries, config, now, temperature_delta_scale
            ) is None
        ]
        selected = tied[:limit]
        complete = [sample for sample in selected if sample["quality"] == "complete"]
    if len(tied) > limit and len(complete) >= MIN_PRECONDITIONING_COMPLETE_SAMPLES:
        reference = _complete_preconditioning_rate(
            complete, current_context, config, now, percentile, temperature_delta_scale
        )
        recent = _recent_preconditioning_shift(tied, reference, config, now)
        if recent:
            selected = recent[:limit]
            complete = [sample for sample in selected if sample["quality"] == "complete"]

    if len(complete) < MIN_PRECONDITIONING_COMPLETE_SAMPLES:
        # A constrained attempt can displace the fifth completion in a small
        # window. Keep every selected partial for its floor and diagnostics,
        # but retain a trained rate using only the latest identical recoveries.
        completed_ties = [
            (created, sample) for sample in tied
            if sample["quality"] == "complete"
            and (created := _parse_datetime(str(sample.get("created_at", "")))) is not None
            and created <= now
        ]
        completed_ties.sort(key=lambda item: item[0], reverse=True)
        complete = [sample for _, sample in completed_ties[:MIN_PRECONDITIONING_COMPLETE_SAMPLES]]
    return selected, complete, used_outdoor


def _recent_preconditioning_shift(
    tied: list[PreconditioningObservation],
    reference: float,
    config: PreconditioningData,
    now: datetime,
) -> list[PreconditioningObservation]:
    """Prefer recent ties only if five of the last seven agree on a change."""
    timed = []
    for sample in tied:
        created = _parse_datetime(str(sample.get("created_at", "")))
        if created is None or created > now:
            return []
        timed.append((created, sample))
    timed.sort(key=lambda item: item[0], reverse=True)

    # Once completions corroborate the new regime, ageing alone should not
    # undo it. These partials are evidence only, never reactivated floors.
    confirmed = sum(sample["quality"] == "complete" for _, sample in timed[:5]) >= 3
    anchor = timed[0][0] if confirmed else now
    slower = faster = 0
    for created, sample in timed[:7]:
        if sample["quality"] == "partial":
            if (anchor - created).total_seconds() <= config["partial_expiry_days"] * 86400:
                # Failing despite at least the usual time is one-sided evidence.
                slower += sample["startup_minutes"] / sample["delta_t"] >= reference - 1e-9
        else:
            rate = _preconditioning_minutes_per_degree(sample)
            slower += rate >= reference * 1.2 - 1e-9
            faster += rate <= reference * 0.8 + 1e-9
    return [sample for _, sample in timed] if max(slower, faster) >= 5 else []


def _preconditioning_distance(
    current_context: dict[str, float | None],
    sample: PreconditioningObservation,
) -> float:
    """Return similarity distance between a prediction context and a sample."""
    current_delta = float(current_context["delta_t"] or 0)
    current_target = float(current_context["target_temp"] or 0)
    sample_delta = float(sample.get("delta_t", 0))
    sample_target = float(sample.get("target_temp", 0))
    distance = abs(current_delta - sample_delta) + abs(current_target - sample_target)
    current_outdoor = current_context.get("outdoor_temp_target")
    sample_outdoor = sample.get("outdoor_temp_target")
    if current_outdoor is not None and sample_outdoor is not None:
        distance += abs(float(current_outdoor) - float(sample_outdoor)) / 5
    return distance


def _preconditioning_similarity_weight(distance: float) -> float:
    """Return a smooth weight multiplier for one similarity distance."""
    return exp(-max(0.0, distance))


def _sample_to_sample_preconditioning_distance(
    sample: PreconditioningObservation,
    other: PreconditioningObservation,
) -> float:
    """Return similarity distance between two stored samples."""
    context = {
        "delta_t": sample.get("delta_t"),
        "target_temp": sample.get("target_temp"),
        "outdoor_temp_target": sample.get("outdoor_temp_target"),
    }
    return _preconditioning_distance(context, other)


def _recent_preconditioning_margin(
    recent: list[PreconditioningObservation],
    context: dict[str, float | None],
    estimate: float,
    config: PreconditioningData,
    now: datetime,
    scale: float,
    used_outdoor: bool,
) -> int:
    """Reserve one measured minute only when a close miss has corroboration."""
    # A complete time is measured to the minute. Do not rely on an exact
    # rounding boundary if a comparable attempt missed with nearly this lead
    # and a recent completion also needed a slower rate.
    gap = float(context["delta_t"] or 0)
    longer = near_miss = False
    for sample in recent:
        if used_outdoor and sample.get("outdoor_temp_target") is None:
            continue
        created = _parse_datetime(str(sample.get("created_at", "")))
        if not created or not 0 <= (now - created).total_seconds() <= config["partial_expiry_days"] * 86400:
            continue
        distance = round(_preconditioning_distance(context, sample) * scale, 9)
        if sample["quality"] == "complete":
            if distance < 2 and _preconditioning_minutes_per_degree(sample) * gap >= estimate + 1 - 1e-9:
                longer = True
        elif distance < 0.5 and sample["startup_minutes"] >= estimate - 5 - 1e-9:
            near_miss = True
        if longer and near_miss:
            return ceil(round(estimate, 9)) + 1
    return 0


def _partial_preconditioning_floor(
    partial_samples: list[PreconditioningObservation],
    valid_samples: list[PreconditioningObservation],
    complete_samples: list[PreconditioningObservation],
    complete_estimate: float,
    delta_t: float,
    config: PreconditioningData,
    now: datetime,
    temperature_delta_scale: float = 1.0,
) -> int:
    """Keep the strongest relevant lower bound from unfinished recoveries."""
    if not partial_samples:
        return 0
    gap = round(delta_t, 3)
    durations = sorted(int(sample["minutes_to_reach"]) for sample in complete_samples)
    recoveries = _completed_preconditioning_by_gap(valid_samples)
    floor = 0.0
    for sample in partial_samples:
        supported = _partial_preconditioning_support(
            sample, recoveries, config, now, temperature_delta_scale
        )
        original = sample["delta_t"]
        if supported is not None and supported >= min(original, gap):
            continue
        startup_minutes = int(sample["startup_minutes"])
        increment = max(
            1,
            ceil(startup_minutes * PARTIAL_PRECONDITIONING_FLOOR_INCREMENT_RATIO),
        )
        bound: float = startup_minutes + increment
        if gap < original and len(durations) >= MIN_PRECONDITIONING_COMPLETE_SAMPLES:
            # Scale only the variable effort. A slow system needs warm-up time
            # even for a small gap. One exceptionally fast recovery is not proof.
            scaled = 20 + (bound - 20) * gap / original
            bound = min(bound, max(durations[1], scaled))
        if supported is not None:
            # Above the proven range retain protection for long failures,
            # ramping it from 60 to 90 minutes over at least half a degree C.
            if bound <= complete_estimate or startup_minutes <= 60:
                continue
            uncovered = min(original, gap) - supported
            span = max(0.5 / temperature_delta_scale, original - supported)
            weight = (uncovered / span) * min(1.0, (startup_minutes - 60) / 30)
            bound = complete_estimate + (bound - complete_estimate) * weight
        floor = max(floor, bound)
    return ceil(round(floor, 9))


def _completed_preconditioning_by_gap(
    samples: list[PreconditioningObservation],
) -> list[tuple[datetime, PreconditioningObservation]]:
    """Parse each recovery once and check the largest gaps first."""
    completed = [
        (created, sample)
        for sample in samples
        if sample["quality"] == "complete"
        and (created := _parse_datetime(str(sample.get("created_at", "")))) is not None
    ]
    return sorted(completed, key=lambda item: item[1]["delta_t"], reverse=True)


def _partial_preconditioning_support(
    sample: PreconditioningObservation,
    recoveries: list[tuple[datetime, PreconditioningObservation]],
    config: PreconditioningData,
    now: datetime,
    temperature_delta_scale: float,
) -> float | None:
    """Return the gap covered by three later successes, or None without proof."""
    created = _parse_datetime(str(sample.get("created_at", "")))
    if created is None or (now - created).total_seconds() > config["partial_expiry_days"] * 86400:
        # Age retires the entire floor, even for an equally difficult day.
        return sample["delta_t"]
    count = 0
    for other_created, other in recoveries:
        if other_created <= created:
            continue
        distance = _sample_to_sample_preconditioning_distance(sample, other)
        if round(distance * temperature_delta_scale, 9) < 2.0:
            count += 1
            if count == 3:
                return other["delta_t"]
    return None


def _initial_preconditioning_model_lead(
    delta_t: float,
    config: PreconditioningData,
) -> int:
    """Return fallback prediction before enough complete samples exist."""
    estimate = 30 + (config["fallback_minutes_per_degree"] * delta_t)
    return _round_up_to_next_5(max(30, min(config["max_lead_minutes"], estimate)))


def preconditioning_comfort_percentile(
    observations: list[Any],
    mode: str,
    config: PreconditioningData,
) -> int:
    """Return the active comfort percentile from recent local sample quality."""
    default_percentile = config["comfort_percentile"]
    if not config["adaptive_percentile_enabled"]:
        return default_percentile

    recent_qualities = [
        observation.get("quality")
        for observation in observations
        if isinstance(observation, dict)
        and observation.get("mode") == mode
        and observation.get("quality") in ("complete", "partial")
    ][-10:]
    if not recent_qualities:
        return default_percentile

    failure_rate = recent_qualities.count("partial") / len(recent_qualities)
    if failure_rate > 0.2:
        return max(default_percentile, 90)
    if failure_rate < 0.1:
        return min(default_percentile, 80)
    return default_percentile


def _preconditioning_recency_weight(
    created_at: str,
    now: datetime,
    decay_days: int,
) -> float:
    """Return recency weight for a stored observation."""
    created = _parse_datetime(created_at)
    if created is None:
        return 0.0
    age_days = max(0.0, (now - created).total_seconds() / 86400)
    return exp(-age_days / decay_days)


def _weighted_percentile(
    values: list[float],
    weights: list[float],
    percentile: int,
) -> float:
    """Return weighted percentile using ascending cumulative weight."""
    if not values:
        return 0
    weighted_values = sorted(zip(values, weights, strict=False), key=lambda item: item[0])
    total_weight = sum(max(0.0, weight) for _, weight in weighted_values)
    if total_weight <= 0:
        return weighted_values[-1][0]
    threshold = total_weight * (percentile / 100)
    cumulative = 0.0
    for value, weight in weighted_values:
        cumulative += max(0.0, weight)
        if cumulative + 1e-9 >= threshold:
            return value
    return weighted_values[-1][0]


def _round_up_to_next_5(value: float) -> int:
    """Ceil to five minutes without promoting floating-point residue."""
    return ceil(round(value, 9) / 5) * 5


def _parse_datetime(value: str) -> datetime | None:
    """Parse an ISO datetime string."""
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.astimezone()
    return parsed


def normalize_preconditioning_learning_data(
    raw_data: Any,
    climate_entities: list[str],
    history_sizes: dict[str, int] | None = None,
) -> dict[str, PreconditioningLearningData]:
    """Normalize stored local adaptive preconditioning observations."""
    data = raw_data if isinstance(raw_data, dict) else {}
    learning: dict[str, PreconditioningLearningData] = {}

    for entity_id in climate_entities:
        raw_learning = data.get(entity_id)
        learning[entity_id] = empty_preconditioning_learning_data()
        if not isinstance(raw_learning, dict):
            continue
        for direction in PRECONDITIONING_OBSERVATION_DIRECTIONS:
            raw_direction_learning = raw_learning.get(direction)
            raw_observations = (
                raw_direction_learning.get("observations")
                if isinstance(raw_direction_learning, dict)
                else []
            )
            observations = (
                [
                    observation
                    for raw_observation in raw_observations
                    if isinstance(raw_observation, dict)
                    and (
                        observation := _normalize_preconditioning_observation(
                            raw_observation
                        )
                    )
                    is not None
                    and observation["mode"] == direction
                ]
                if isinstance(raw_observations, list)
                else []
            )
            learning[entity_id][direction] = {
                "observations": trim_preconditioning_observations(
                    observations,
                    (history_sizes or {}).get(
                        entity_id,
                        DEFAULT_PRECONDITIONING_HISTORY_SIZE,
                    ),
                ),
            }

    return learning


def empty_preconditioning_learning_data() -> PreconditioningLearningData:
    """Return empty local adaptive preconditioning learning data."""
    return {
        "heat": {"observations": []},
        "cool": {"observations": []},
    }


def preconditioning_observations_for_direction(
    learning: Any,
    direction: str,
) -> list[Any]:
    """Return stored observations for one preconditioning direction."""
    if direction not in PRECONDITIONING_OBSERVATION_DIRECTIONS:
        return []
    if not isinstance(learning, dict):
        return []
    direction_learning = learning.get(direction)
    if not isinstance(direction_learning, dict):
        return []
    observations = direction_learning.get("observations")
    return observations if isinstance(observations, list) else []


def preconditioning_prediction_time_input(
    learning: Any,
    config: PreconditioningData,
    now: datetime,
) -> tuple[tuple[bool, ...], datetime | None] | None:
    """Describe time changes that can affect otherwise identical predictions.

    Relative complete-sample weights are stable after their creation dates.
    Partial samples retain the predictor's strict expiry boundary, including
    after a clock rollback. Future samples conservatively keep the exact clock
    until their age clamp and eligibility for recent ties have stabilized.
    """
    if not config.get("enabled"):
        return None
    expiry_flags = []
    future_sample = False
    for direction in PRECONDITIONING_OBSERVATION_DIRECTIONS:
        recent = []
        for sample in preconditioning_observations_for_direction(learning, direction):
            if not _preconditioning_observation_is_valid(sample, direction, config):
                continue
            created = _parse_datetime(str(sample.get("created_at", "")))
            expired = created is None or (now - created).total_seconds() > config["partial_expiry_days"] * 86400
            if sample["quality"] == "partial":
                expiry_flags.append(expired)
            if config["adaptive_percentile_enabled"]:
                recent.append((sample["quality"], expired))
            if created is not None and created > now:
                future_sample = True
        # A completion ages out of the one-minute margin only. Its relative
        # weight in the thermal estimate remains independent of the clock.
        if len(recent) >= 10 and ("partial", False) in recent[-10:]:
            expiry_flags.extend(expired for quality, expired in recent[-10:] if quality == "complete")
    return tuple(expiry_flags), now if future_sample else None


def trim_preconditioning_observations(
    observations: list[PreconditioningObservation],
    history_size: int = DEFAULT_PRECONDITIONING_HISTORY_SIZE,
) -> list[PreconditioningObservation]:
    """Keep useful learning history plus a small bounded diagnostic history."""
    useful_count = 0
    invalid_count = 0
    kept_reversed: list[PreconditioningObservation] = []
    for observation in reversed(observations):
        if observation.get("quality") == "invalid":
            if invalid_count >= MAX_PRECONDITIONING_INVALID_OBSERVATIONS:
                continue
            invalid_count += 1
        else:
            if useful_count >= history_size:
                continue
            useful_count += 1
        kept_reversed.append(observation)

    return list(reversed(kept_reversed))


def _normalize_preconditioning_observation(
    raw_observation: dict[str, Any],
) -> PreconditioningObservation | None:
    """Normalize one stored preconditioning observation."""
    quality = str(raw_observation.get("quality", ""))
    mode = str(raw_observation.get("mode", ""))
    if quality not in PRECONDITIONING_OBSERVATION_QUALITIES:
        return None
    if mode not in PRECONDITIONING_OBSERVATION_DIRECTIONS:
        return None

    entity_id = raw_observation.get("entity_id")
    created_at = raw_observation.get("created_at")
    scheduled_time = raw_observation.get("scheduled_time")
    start_time = raw_observation.get("start_time")
    if not all(
        isinstance(value, str) and value
        for value in (entity_id, created_at, scheduled_time, start_time)
    ):
        return None

    try:
        target_temp = float(raw_observation["target_temp"])
        initial_temp = float(raw_observation["initial_temp"])
        delta_t = float(raw_observation["delta_t"])
        startup_minutes = int(raw_observation["startup_minutes"])
    except (KeyError, TypeError, ValueError):
        return None

    if startup_minutes < 0:
        return None

    observation: PreconditioningObservation = {
        "entity_id": entity_id,
        "mode": mode,
        "created_at": created_at,
        "scheduled_time": scheduled_time,
        "start_time": start_time,
        "target_temp": target_temp,
        "initial_temp": initial_temp,
        "outdoor_temp_start": _optional_float(raw_observation.get("outdoor_temp_start")),
        "outdoor_temp_target": _optional_float(raw_observation.get("outdoor_temp_target")),
        "delta_t": max(0.0, delta_t),
        "startup_minutes": startup_minutes,
        "reached": bool(raw_observation.get("reached", False)),
        "minutes_to_reach": None,
        "quality": quality,
    }

    optional_low = _optional_float(raw_observation.get("target_temp_low"))
    optional_high = _optional_float(raw_observation.get("target_temp_high"))
    target_boundary = raw_observation.get("target_boundary")
    if (
        optional_low is not None
        and optional_high is not None
        and optional_low <= optional_high
        and target_boundary in ("low", "high")
    ):
        observation["target_temp_low"] = optional_low
        observation["target_temp_high"] = optional_high
        observation["target_boundary"] = target_boundary

    source_identity = _normalize_optional_entity_id(raw_observation.get("temperature_source_entity_id"))
    if source_identity is not None:
        observation["temperature_source_entity_id"] = source_identity

    temperature_source = raw_observation.get("temperature_source")
    if isinstance(temperature_source, str) and temperature_source:
        observation["temperature_source"] = temperature_source

    room_temperature_entity_id = _normalize_optional_entity_id(
        raw_observation.get("room_temperature_entity_id")
    )
    if room_temperature_entity_id is not None:
        observation["room_temperature_entity_id"] = room_temperature_entity_id

    try:
        minutes_to_reach = int(raw_observation["minutes_to_reach"])
    except (KeyError, TypeError, ValueError):
        minutes_to_reach = None
    if minutes_to_reach is not None and minutes_to_reach >= 0:
        observation["minutes_to_reach"] = minutes_to_reach

    try:
        observed_temp = float(raw_observation["observed_temp"])
    except (KeyError, TypeError, ValueError):
        observed_temp = None
    if observed_temp is not None:
        observation["observed_temp"] = observed_temp
    observation.update(evaluation_fields({**raw_observation, "startup_minutes": startup_minutes}))

    invalid_reason = raw_observation.get("invalid_reason")
    if isinstance(invalid_reason, str) and invalid_reason:
        observation["invalid_reason"] = invalid_reason

    return observation


def _normalize_temperature_limit(value: Any, fallback: float) -> float:
    """Normalize one temperature limit."""
    try:
        temperature = float(value)
    except (TypeError, ValueError):
        return fallback

    # Broad runtime envelope covering -50..100 °C and -58..212 °F.
    if temperature < -58 or temperature > 212:
        return fallback

    return temperature


def _optional_float(value: Any) -> float | None:
    """Return a float or None for optional numeric storage fields."""
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _normalize_optional_entity_id(value: Any) -> str | None:
    """Return a simple Home Assistant entity id string or None."""
    if not isinstance(value, str):
        return None
    entity_id = value.strip()
    if not entity_id or "." not in entity_id:
        return None
    return entity_id


def normalize_sensor_entity_id(value: Any) -> str | None:
    """Return a syntactically valid sensor entity ID or None."""
    if not isinstance(value, str):
        return None
    entity_id = value.strip()
    if re.fullmatch(r"sensor\.[a-z0-9_]+", entity_id) is None:
        return None
    return entity_id


def _normalize_int(value: Any, fallback: int, *, minimum: int, maximum: int) -> int:
    """Normalize a bounded integer field."""
    try:
        number = int(value)
    except (TypeError, ValueError):
        return fallback
    return max(minimum, min(number, maximum))


def _normalize_float(
    value: Any,
    fallback: float,
    *,
    minimum: float,
    maximum: float,
) -> float:
    """Normalize a bounded float field."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    return max(minimum, min(number, maximum))


def _normalize_withdrawal_margin(value: Any) -> float | None:
    """Keep inheritance explicit; an invalid stored override safely inherits."""
    try:
        margin = float(value)
    except (TypeError, ValueError):
        return None
    return margin if isfinite(margin) and 0 <= margin <= 18.0 else None


def _normalize_preconditioning_offset(value: Any) -> float:
    """Preserve stored delta precision, repairing invalid offsets to disabled."""
    try:
        offset = float(value)
    except (TypeError, ValueError):
        return 0.0
    return offset if isfinite(offset) and 0 <= offset <= 9.0 else 0.0


def _normalize_room_sensor_assist_deadband(value: Any) -> float:
    """Repair a corrupt stored deadband to its safe Celsius default."""
    try:
        deadband = float(value)
    except (TypeError, ValueError):
        return DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND
    if not isfinite(deadband) or not 0 <= deadband <= 9.0:
        return DEFAULT_ROOM_SENSOR_ASSIST_DEADBAND
    return deadband


def is_room_sensor_assist_deadband_step_aligned(value: float) -> bool:
    """Return whether a deadband uses the public 0.1-degree increment."""
    units = value / 0.1
    return abs(units - round(units)) <= 0.000001


def _normalize_minutes(value: Any, fallback: int) -> int:
    """Normalize a bounded minute value."""
    try:
        minutes = int(value)
    except (TypeError, ValueError):
        return fallback

    return max(0, min(minutes, MAX_PRECONDITIONING_LEAD_MINUTES))


def _normalize_preconditioning_delta(value: Any) -> float:
    """Normalize the minimum temperature delta used before starting early."""
    try:
        delta = float(value)
    except (TypeError, ValueError):
        return DEFAULT_PRECONDITIONING_MINIMUM_DELTA

    if delta < 0 or delta > 9:
        return DEFAULT_PRECONDITIONING_MINIMUM_DELTA

    return delta


def _stored_template_link_modes(links):
    """Add the legacy hours mode without discarding malformed repair data."""
    result = deepcopy(links)
    if isinstance(result, dict):
        for link in result.values():
            if isinstance(link, dict):
                link.setdefault("mode", "hours")
    return result


def normalize_schedule_templates(raw_templates: Any) -> list[ScheduleTemplateData]:
    """Normalize stored custom schedule templates."""
    if not isinstance(raw_templates, list):
        return []

    templates: list[ScheduleTemplateData] = []
    seen_keys: set[str] = set()

    for raw_template in raw_templates:
        if not isinstance(raw_template, dict):
            continue

        key = str(raw_template.get("key", "")).strip()
        name = str(raw_template.get("name", "")).strip()
        raw_blocks = raw_template.get("blocks", [])
        if not key or not name or key in seen_keys or not isinstance(raw_blocks, list):
            continue

        valid_blocks = [
            block
            for block in raw_blocks
            if isinstance(block, dict)
            and "start" in block
            and (
                "preset_key" in block
                        or "temperature" in block
                or "target_temp_low" in block
                or "target_temp_high" in block
                or block.get("action") == ACTION_TURN_OFF
                or block.get("action") == ACTION_SET_HVAC_MODE
                or block.get("action") == ACTION_SET_CLIMATE_OPTIONS
            )
        ]

        try:
            blocks = normalize_schedule_blocks([{key: value for key, value in block.items() if key != "slot_id"} for block in valid_blocks])
            slot_ids = {normalize_start_time(block["start"]): block.get("slot_id") or uuid4().hex for block in valid_blocks}
            blocks = [{**block, "slot_id": slot_ids[block["start"]]} for block in blocks]
        except ValueError:
            continue

        templates.append(
            {
                "key": key,
                "name": name,
                "blocks": blocks,
            }
        )
        seen_keys.add(key)

    return templates


def _dedupe_schedule_templates(
    templates: list[ScheduleTemplateData],
) -> list[ScheduleTemplateData]:
    """Return templates without duplicate keys, preserving first occurrence."""
    deduped: list[ScheduleTemplateData] = []
    seen_keys: set[str] = set()
    for template in templates:
        if template["key"] in seen_keys:
            continue

        deduped.append(template)
        seen_keys.add(template["key"])

    return deduped


def _normalize_templates_seeded_version(value: Any, templates_seeded: bool) -> int:
    """Normalize the default template seed version."""
    if not templates_seeded:
        return 0

    try:
        version = int(value)
    except (TypeError, ValueError):
        return 1

    if version < 1:
        return 1

    return min(version, DEFAULT_SCHEDULE_TEMPLATES_VERSION)


def _add_missing_migrated_default_templates(
    templates: list[ScheduleTemplateData],
    default_templates: list[ScheduleTemplateData],
    current_version: int,
) -> list[ScheduleTemplateData]:
    """Add only newly introduced default templates for legacy seeded data."""
    existing_keys = {template["key"] for template in templates}
    migration_keys = {
        key
        for version, keys in DEFAULT_SCHEDULE_TEMPLATE_MIGRATIONS.items()
        if version > current_version
        for key in keys
    }
    missing_defaults = [
        template
        for template in default_templates
        if template["key"] in migration_keys and template["key"] not in existing_keys
    ]

    return [*templates, *missing_defaults]


def _normalize_zone_override(raw_override: Any) -> ZoneOverride | None:
    """Normalize a stored zone override."""
    if not isinstance(raw_override, dict):
        return None

    override_type = str(raw_override.get("type", "boost"))
    if override_type == "pause":
        return _normalize_zone_pause_override(raw_override)
    if override_type != "boost":
        return None

    if "until" not in raw_override:
        return None

    override: ZoneOverride = {
        "type": "boost",
        "until": str(raw_override["until"]),
    }

    try:
        override.update(temperature_target_from_mapping(raw_override))
    except (KeyError, TypeError, ValueError):
        return None

    started_at = raw_override.get("started_at")
    if isinstance(started_at, str) and started_at:
        override["started_at"] = started_at

    hvac_mode = raw_override.get("hvac_mode")
    if isinstance(hvac_mode, str) and hvac_mode:
        override["hvac_mode"] = hvac_mode

    previous_state = _normalize_climate_state_snapshot(
        raw_override.get("previous_state")
    )
    if previous_state:
        override["previous_state"] = previous_state

    return override


def _normalize_pending_boost_return(raw: Any) -> PendingBoostReturn | None:
    """Read bounded, valid local checkpoints without reviving a Boost."""
    if not isinstance(raw, dict):
        return None
    token, ended_at, reason = raw.get("id"), raw.get("ended_at"), raw.get("reason")
    if not isinstance(token, str) or not token or len(token) > 128:
        return None
    if not isinstance(ended_at, str) or reason not in ("manual", "expired"):
        return None
    try:
        ended = datetime.fromisoformat(ended_at.replace("Z", "+00:00"))
    except ValueError:
        return None
    if ended.tzinfo is None:
        return None
    raw_boost = raw.get("boost")
    boost = _normalize_zone_override(raw_boost)
    if not boost or boost.get("type") != "boost" or not boost.get("previous_state"):
        return None
    _copy_climate_options(raw_boost, boost)
    pending: PendingBoostReturn = {"id": token, "ended_at": ended_at, "reason": reason, "boost": boost}
    if raw.get("announced") is True:
        pending["announced"] = True
    if raw.get("mode_retired") is True:
        pending["mode_retired"] = True
    return pending


def _normalize_zone_pause_override(raw_override: dict[str, Any]) -> ZoneOverride | None:
    """Normalize a stored zone pause override."""
    override: ZoneOverride = {"type": "pause"}

    started_at = raw_override.get("started_at")
    if isinstance(started_at, str) and started_at:
        override["started_at"] = started_at

    until = raw_override.get("until")
    if isinstance(until, str) and until:
        override["until"] = until

    action = str(raw_override.get("action", ZONE_PAUSE_ACTION_NONE))
    override["action"] = (
        action if action in ZONE_PAUSE_ACTION_OPTIONS else ZONE_PAUSE_ACTION_NONE
    )

    pause_id = raw_override.get("pause_id")
    if isinstance(pause_id, str):
        try:
            override["pause_id"] = validate_pause_id(pause_id)
        except ValueError:
            pass

    return override


def _normalize_zone_pauses(raw_zone: dict[str, Any]) -> list[ZonePauseReason]:
    """Normalize canonical reasons, migrating one legacy pause override."""
    raw_pauses = raw_zone.get("pauses")
    if isinstance(raw_pauses, list):
        # Once the canonical field exists it is authoritative, including an
        # explicitly empty list. The legacy override is only a downgrade mirror
        # and must not resurrect a pause that a newer Velair already removed.
        candidates = raw_pauses
    else:
        legacy = _normalize_zone_override(raw_zone.get("override"))
        candidates = [legacy] if legacy and legacy.get("type") == "pause" else []

    reasons: list[ZonePauseReason] = []
    seen_ids: set[str] = set()
    manual_seen = False
    for candidate in candidates:
        if not isinstance(candidate, dict):
            continue
        started_at = candidate.get("started_at")
        if not isinstance(started_at, str) or not started_at:
            continue
        action = str(candidate.get("action", ZONE_PAUSE_ACTION_NONE))
        if action not in ZONE_PAUSE_ACTION_OPTIONS:
            action = ZONE_PAUSE_ACTION_NONE
        reason: ZonePauseReason = {"started_at": started_at, "action": action}
        until = candidate.get("until")
        if isinstance(until, str) and until:
            reason["until"] = until
        raw_pause_id = candidate.get("pause_id")
        if isinstance(raw_pause_id, str):
            try:
                pause_id = validate_pause_id(raw_pause_id)
            except ValueError:
                pause_id = None
            if pause_id is not None:
                if pause_id in seen_ids:
                    continue
                seen_ids.add(pause_id)
                reason["pause_id"] = pause_id
                if pause_id == MANUAL_CONTROL_PAUSE_ID:
                    manual_policy = candidate.get("manual_policy")
                    reason["manual_policy"] = (
                        str(manual_policy)
                        if manual_policy in MANUAL_ADJUSTMENT_POLICY_OPTIONS
                        else EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK
                    )
                    manual_source = candidate.get("manual_source")
                    if manual_source in ("external_change", "explicit"):
                        reason["manual_source"] = str(manual_source)
                    if manual_source == "explicit" and candidate.get("targeted_manual") is True:
                        reason["targeted_manual"] = True
                    duration_minutes = candidate.get("duration_minutes")
                    if isinstance(duration_minutes, int) and 1 <= duration_minutes <= 10080:
                        reason["duration_minutes"] = duration_minutes
                    changed_fields = candidate.get("changed_fields")
                    if isinstance(changed_fields, list):
                        reason["changed_fields"] = [
                            field for field in changed_fields
                            if isinstance(field, str)
                        ]
        elif manual_seen:
            continue
        else:
            manual_seen = True
        reasons.append(reason)
    return reasons


def zone_pause_override_from_reasons(
    reasons: list[ZonePauseReason] | list[dict[str, Any]],
) -> ZoneOverride | None:
    """Build the compatibility pause projection from canonical reasons."""
    if not reasons:
        return None
    started_values = [
        value for reason in reasons
        if isinstance((value := reason.get("started_at")), str) and value
    ]
    until_values = [
        value for reason in reasons
        if isinstance((value := reason.get("until")), str) and value
    ]
    action = ZONE_PAUSE_ACTION_NONE
    for reason in reasons:
        if reason.get("action") == ZONE_PAUSE_ACTION_TURN_OFF:
            action = ZONE_PAUSE_ACTION_TURN_OFF
            break
        if reason.get("action") == ZONE_PAUSE_ACTION_TURN_OFF_ONCE:
            action = ZONE_PAUSE_ACTION_TURN_OFF_ONCE
    override: ZoneOverride = {"type": "pause", "action": action}
    if started_values:
        override["started_at"] = _pause_timestamp_extreme(started_values, latest=False)
    if len(until_values) == len(reasons):
        override["until"] = _pause_timestamp_extreme(until_values, latest=True)
    if len(reasons) == 1 and isinstance(reasons[0].get("pause_id"), str):
        override["pause_id"] = reasons[0]["pause_id"]
    return override


def _pause_timestamp_extreme(values: list[str], *, latest: bool) -> str:
    """Return an ISO timestamp extreme by absolute time, not text offset."""
    parsed: list[tuple[datetime, str]] = []
    for value in values:
        try:
            instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            continue
        if instant.tzinfo is None:
            instant = instant.replace(tzinfo=timezone.utc)
        parsed.append((instant.astimezone(timezone.utc), value))
    if parsed:
        return (max if latest else min)(parsed, key=lambda item: item[0])[1]
    return (max if latest else min)(values)


def validate_pause_id(value: Any) -> str:
    """Validate and normalize an automation-owned pause identifier."""
    if not isinstance(value, str):
        raise ValueError("pause_id must be a string")
    pause_id = value.strip()
    if not pause_id or len(pause_id) > MAX_PAUSE_ID_LENGTH:
        raise ValueError(
            f"pause_id must contain between 1 and {MAX_PAUSE_ID_LENGTH} characters"
        )
    if re.fullmatch(PAUSE_ID_PATTERN, pause_id) is None:
        raise ValueError(
            "pause_id must start with an alphanumeric character and contain only "
            "letters, numbers, dots, underscores, colons, or hyphens"
        )
    return pause_id


def _normalize_climate_state_snapshot(raw_state: Any, *, _allow_group: bool = True) -> ClimateStateSnapshot | None:
    """Normalize a stored climate state snapshot."""
    if not isinstance(raw_state, dict):
        return None

    snapshot: ClimateStateSnapshot = {}
    if _allow_group and isinstance(raw_state.get("group_members"), dict):
        members = {}
        for entity_id, member_state in raw_state["group_members"].items():
            if isinstance(entity_id, str) and re.fullmatch(r"climate\.[a-z0-9_]+", entity_id):
                normalized = _normalize_climate_state_snapshot(member_state, _allow_group=False)
                if normalized is not None:
                    members[entity_id] = normalized
        if members:
            snapshot["group_members"] = members

    hvac_mode = raw_state.get("hvac_mode")
    if isinstance(hvac_mode, str) and hvac_mode:
        snapshot["hvac_mode"] = hvac_mode

    if any(
        key in raw_state
        for key in ("temperature", "target_temp_low", "target_temp_high")
    ):
        try:
            snapshot.update(temperature_target_from_mapping(raw_state))
        except (KeyError, TypeError, ValueError):
            pass

    _copy_climate_options(raw_state, snapshot)

    return snapshot or None
