"""Event-driven climate scheduler."""

from __future__ import annotations

import asyncio
from contextlib import ExitStack, asynccontextmanager, contextmanager
from collections.abc import Awaitable, Callable, Collection, Iterator
from copy import deepcopy
from dataclasses import dataclass, replace
import hashlib
from datetime import datetime, time, timedelta, timezone
import logging
import math
from typing import AsyncIterator, Literal
from uuid import uuid4

from .boost_return import (
    is_thermal_keep,
    keep_return_event,
    pending_boost_return,
    return_authority_changed,
)
from .boost_notifications import BoostLimitNotifications
from .relative_boost import resolve_relative_boost

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import (
    async_track_point_in_time,
    async_track_state_change_event,
    async_track_state_report_event,
)
from homeassistant.util import dt as dt_util

from .climate_delivery import ClimateDeliveryCoordinator, CurrentGuard, Delivery
from .planned_return import PlannedReturnRuntime
from .planned_return_targets import target_from_mapping, target_key, target_mode_id
from .runtime_projection import RuntimeScheduleProjection, capability_state_signature
from .schedule_projection import ZoneSchedule
from .prepared_configuration import PreparedConfiguration
from .schedule_issues import TemperatureLimitError
from .schedule_validation import (
    FULL_WEEK, ScheduleEdit, ScheduleScope, application_scope, default_scope, profile_scope, shared_scope,
)
from .comfort_projection import ComfortProjection
from .delivery_guard import (
    DeliverySuperseded, accepted_temperature_target, check_delivery, current_delivery_receipt,
    delivery_guard, delivery_guard_active,
)
from .preconditioning_dependencies import resolve_dependencies, occurrence_id
from .preconditioning_offset import displace_target
from .preconditioning_evaluation import LATE_WINDOW, comfort_reading
from .climate_manager import ClimateManager
from .group_climate_manager import GroupClimateManager
from .target_format_policy import selected_range_boundary
from .save_timing import measure_save_phase, timed_save_lock
from .const import (
    ACTION_SET_CLIMATE_OPTIONS,
    ACTION_SET_HVAC_MODE,
    ACTION_SET_TEMPERATURE,
    ACTION_TURN_OFF,
    ATTR_FAN_MODE,
    ATTR_HUMIDITY,
    ATTR_HVAC_MODE,
    ATTR_PRESET_MODE,
    ATTR_SWING_HORIZONTAL_MODE,
    ATTR_SWING_MODE,
    ATTR_TEMPERATURE,
    ATTR_TARGET_TEMP_HIGH,
    ATTR_TARGET_TEMP_LOW,
    DOMAIN,
    EVENT_TYPE_BOOST_ENDED,
    EVENT_TYPE_BOOST_STARTED,
    EVENT_TYPE_CLIMATE_TARGET_APPLIED,
    EVENT_TYPE_EXTERNAL_CLIMATE_CHANGE_DETECTED,
    EVENT_TYPE_COMFORT_ASSESSMENT_CHANGED,
    EVENT_TYPE_PRECONDITIONING_OBSERVATION_RECORDED,
    EVENT_TYPE_PRECONDITIONING_PLAN_CANCELLED,
    EVENT_TYPE_PRECONDITIONING_PLAN_UPDATED,
    EVENT_TYPE_PROFILE_CHANGED,
    EVENT_TYPE_ROOM_SENSOR_ASSIST_RESTORED,
    EVENT_TYPE_ROOM_SENSOR_ASSIST_STATE_CHANGED,
    EVENT_TYPE_ROOM_SENSOR_ASSIST_UPDATED,
    EVENT_TYPE_SCHEDULER_MODE_CHANGED,
    EVENT_TYPE_ZONE_PAUSED,
    EVENT_TYPE_ZONE_PAUSE_ADDED,
    EVENT_TYPE_ZONE_PAUSE_REMOVED,
    EVENT_TYPE_ZONE_PAUSE_UPDATED,
    EVENT_TYPE_ZONE_RESUMED,
    EVENT_TYPE_ZONE_CONTROL_CHANGED,
    EVENT_VELAIR,
    MODE_AUTO,
    MODE_PAUSED,
    MAX_PROFILE_DESCRIPTION_LENGTH,
    NAME,
    SIGNAL_COMFORT_UPDATED,
    SIGNAL_SCHEDULER_UPDATED,
    SIGNAL_OPERATION_UPDATED,
    ZONE_PAUSE_ACTION_NONE,
    ZONE_PAUSE_ACTION_OPTIONS,
    ZONE_PAUSE_ACTION_TURN_OFF,
    ZONE_PAUSE_ACTION_TURN_OFF_ONCE,
    EXTERNAL_CHANGE_FOR_DURATION,
    EXTERNAL_CHANGE_POLICY_OPTIONS,
    EXTERNAL_CHANGE_KEEP_AUTOMATIC,
    EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK,
    EXTERNAL_CHANGE_UNTIL_RESUMED,
    DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES,
    MANUAL_ADJUSTMENT_POLICY_OPTIONS,
    MANUAL_CONTROL_PAUSE_ID,
)
from .library_order import library_settings, ordered_library_items, reordered_settings
from .outdoor_sensors import assignment_changes, outdoor_source
from .hvac_compatibility_config import normalize_hvac_compatibility_groups
from .schedule_resources import (
    ConfigurationResourceError, destinations, materialize_day, normalize_binding,
    normalize_config, normalize_links, profile_has_resource_references, resource_usages, resolution_metadata, resolve_binding, resolve_week, template_blocks,
    preset_schedule_input, referenced_resource, updated_preset_config,
)
from .template_assignments import allocate_template_update, destination_identity
from .room_assist_braking import HIGH_STEPS_KEY, LEVEL_KEY, braking_policy, validate_braking_settings, validate_high_braking_steps
from .room_assist_margin import margin_correction, margin_step_temperature, margin_status, select_margin, validate_minimum_margin
from .room_assist_target_limit import TargetLimit, project_target_limit
from .equipment_shutdown import EquipmentShutdownRuntime, ENABLED as SHUTDOWN_ENABLED
from .models import validate_equipment_shutdown_settings
from .room_assist_preview import equipment_shutdown_timing_example, PREVIEW_FIELDS, delay_example, effective_delay, evaluate_sequence, example_path, normalize_cursor
from .room_assist_control import (
    _RoomSensorAssistTargetResult, _RoomSensorAssistRangeResult, scalar_target, fixed_phase, compose_range,
    _room_sensor_assist_step_temperature, _room_sensor_assist_nearest_step_temperature,
)
from .models import (
    validate_preconditioning_dependencies,
    normalize_schedule_blocks,
    ClimateEvent,
    ClimateProfileData,
    ClimateProfileZoneData,
    ComfortData,
    DEFAULT_VENTILATION_ABSOLUTE_HUMIDITY_THRESHOLD,
    DEFAULT_VENTILATION_HUMIDITY_THRESHOLD,
    DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD,
    DEFAULT_TARGET_TEMP_STEP,
    DEFAULT_SCHEDULE_TEMPLATES_VERSION,
    PanelSettingsData,
    OperationStatus,
    VelairModeData,
    PreconditioningData,
    PreconditioningPrediction,
    PreconditioningPredictionDiagnostics,
    PreconditioningLearningData,
    PreconditioningObservation,
    ScheduleBlock,
    ScheduleTemplateData,
    SchedulerData,
    ZoneOverride,
    ZonePauseReason,
    ZoneData,
    WEEKDAYS,
    climate_options_from_block,
    empty_preconditioning_learning_data,
    is_valid_hex_color,
    is_room_sensor_assist_deadband_step_aligned,
    normalize_panel_settings,
    normalize_modes,
    validate_block_preset_color,
    validate_climate_profiles,
    validate_modes,
    normalize_comfort_data,
    normalize_preconditioning_data,
    normalize_external_change_policy,
    temperature_target_from_mapping,
    preconditioning_observations_for_direction,
    preconditioning_delta_for_mode,
    predict_preconditioning_lead,
    trim_preconditioning_observations,
    validate_pause_id,
    zone_pause_override_from_reasons,
)
from .temperature import (
    CELSIUS,
    FAHRENHEIT,
    absolute_temperature,
    aligned_temperature_limits,
    snap_temperature_to_step,
    state_temperature_unit,
    temperature_delta,
)
from .room_assist_notifications import (
    async_dismiss_room_assist_limit_notification,
    async_notify_room_assist_limit,
)
from .environmental_metrics import (
    absolute_humidity_g_m3,
    dew_point_celsius,
    humidex_celsius,
    humidex_temperature_range_position,
)
from .comfort_insights import (
    build_comfort_insights,
    build_comfort_range_summary,
    build_outdoor_comparison,
    build_ventilation_opportunity,
)
from .comfort_ranges import build_comfort_zone
from .room_sensor_schedule import (
    RoomSensorScheduleRuntime, copy_room_sensor_schedule, normalize_room_sensor_schedule,
)

_LOGGER = logging.getLogger(__name__)
_MISSING = object()
_RoomSensorAssistRefreshResult = Literal["handled", "not_applicable", "superseded"]
_InitialPause = ZonePauseReason | Literal["profile"]
_MAX_OBSERVATION_WEEKS = 128
LOGBOOK_DOMAIN = "logbook"
LOGBOOK_SERVICE_LOG = "log"

HVAC_MODE_LABELS_EN = {
    "auto": "Auto",
    "cool": "Cool",
    "dry": "Dry",
    "fan_only": "Fan",
    "heat": "Heat",
    "heat_cool": "Heat/Cool",
    "off": "Off",
}

HVAC_MODE_LABELS_ES = {
    "auto": "Automático",
    "cool": "Frío",
    "dry": "Seco",
    "fan_only": "Ventilador",
    "heat": "Calor",
    "heat_cool": "Calor/Frío",
    "off": "Apagado",
}

PRECONDITIONING_HEATING_MODES = {"heat"}
PRECONDITIONING_COOLING_MODES = {"cool"}
PRECONDITIONING_AUTO_MODES = {"auto", "heat_cool"}
PRECONDITIONING_REPLAN_DEBOUNCE = timedelta(seconds=30)
PRECONDITIONING_REPLAN_MIN_TEMPERATURE_CHANGE = 0.2


def _week_input_key(value):
    """Retain typed, immutable raw inputs without accepting new data types."""
    if isinstance(value, dict):
        return (dict, tuple((_week_input_key(key), _week_input_key(item)) for key, item in value.items()))
    if isinstance(value, list):
        return (list, tuple(_week_input_key(item) for item in value))
    if value is None or type(value) in (str, int, float, bool):
        return (type(value), value)
    raise TypeError("Unsupported raw schedule input")


class _ReentrantAsyncLock:
    """Task-reentrant lock used to preserve zone-before-delivery ordering."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._owner: asyncio.Task[object] | None = None
        self._depth = 0

    async def __aenter__(self) -> _ReentrantAsyncLock:
        await self.acquire()
        return self

    async def acquire(self) -> bool:
        """Acquire the lock, allowing the owning task to reenter."""
        current = asyncio.current_task()
        if self._owner is current:
            self._depth += 1
            return True
        await self._lock.acquire()
        self._owner = current
        self._depth = 1
        return True

    async def __aexit__(self, *_args: object) -> None:
        self.release()

    def release(self) -> None:
        """Release one acquisition level."""
        current = asyncio.current_task()
        if self._owner is not current:
            raise RuntimeError("Zone override lock released by a non-owner")
        self._depth -= 1
        if self._depth == 0:
            self._owner = None
            self._lock.release()

    def locked(self) -> bool:
        """Return whether any task owns the lock."""
        return self._lock.locked()


@dataclass(frozen=True, slots=True)
class _ClimateLogbookRequest:
    """Per-attempt explanatory data; never a control or learning target."""

    target: dict[str, float]
    extra: float | None
    limited: bool

    @classmethod
    def from_delivery(cls, entity_id, target, offset):
        # Physical receipts include adapter rounding. Groups have no owner
        # receipt: their existing grid validation guarantees a lossless target
        # round trip to every delivered member, in the logical owner's unit.
        return cls(accepted_temperature_target(entity_id) or dict(target),
                   offset["applied"] if offset is not None else None,
                   bool(offset and offset.get("limited_by")))


@dataclass(frozen=True, slots=True)
class _PreconditioningSession:
    """Runtime-only state for one local learning attempt."""

    entity_id: str
    direction: str
    started_at: datetime
    target_when: datetime
    weekday: str
    start: str
    target_temperature: float
    target_kind: Literal["scalar", "range"]
    target_boundary: Literal["temperature", "low", "high"]
    start_temperature: float
    hvac_mode: str | None
    startup_minutes: int
    outdoor_temp_start: float | None
    target_temp_low: float | None = None
    target_temp_high: float | None = None
    temperature_only: bool = False
    temperature_source_entity_id: str | None = None
    effective_hvac_mode: str | None = None


@dataclass(frozen=True, slots=True)
class _ComfortWatch:
    """Track one saved sample without retaining any authority over the device."""

    session: _PreconditioningSession
    observation: PreconditioningObservation
    late: bool

    @property
    def deadline(self) -> datetime:
        target = dt_util.as_utc(self.session.target_when)
        return target + LATE_WINDOW if self.late else target


@dataclass(frozen=True, slots=True)
class _ResolvedPreconditioningTarget:
    """One scalar prediction boundary resolved from a scalar or range target."""

    kind: Literal["scalar", "range"]
    direction: Literal["heat", "cool"]
    boundary_temperature: float
    boundary: Literal["temperature", "low", "high"]


@dataclass(frozen=True, slots=True)
class _RoomSensorAssistState:
    """Runtime-only state for one assisted climate target."""

    entity_id: str
    target_temperature: float | None
    applied_temperature: float | None
    applied_offset: float | None
    direction: str | None
    hvac_mode: str | None
    room_temperature_entity_id: str
    weekday: str | None
    start: str | None
    target_temp_low: float | None = None
    target_temp_high: float | None = None
    temperature_only: bool = False
    applied_target_temp_low: float | None = None
    applied_target_temp_high: float | None = None
    range_shift: float | None = None
    limited_by: Literal["minimum", "maximum"] | None = None
    limit_temperature: float | None = None
    requested_temperature: float | None = None
    calculated_temperature: float | None = None
    scheduled_target_guard: Literal["heating_ceiling", "cooling_floor"] | None = None
    braking: dict | None = None
    minimum_margin: dict | None = None
    requested_target_temp_low: float | None = None
    requested_target_temp_high: float | None = None
    hysteresis_phase: Literal["towards_lower", "towards_upper"] | None = None
    hysteresis_target: float | None = None
    deadband_low: float | None = None
    deadband_high: float | None = None
    hysteresis_mode: Literal["heat", "cool"] | None = None
    pre_step_temperature: float | None = None
    target_temp_step: float | None = None
    range_reference_temperature: float | None = None
    effective_hvac_mode: str | None = None
    preconditioning_offset: dict | None = None
    effective_control_intent: dict | None = None
    reference_setpoint: dict | None = None
    target_limit: dict | None = None


@dataclass(frozen=True, slots=True)
class _AppliedPreconditioningTarget:
    """Runtime-only marker for an already applied early-start target."""

    active_from: datetime
    target_when: datetime
    dependency: dict | None = None
    event: ClimateEvent | None = None
    direction: str | None = None
    retired: bool = False
    offset: dict | None = None
    accepted_at: datetime | None = None
    completed_at: datetime | None = None
    context: str | None = None
    completion_context: str | None = None
    episode: str | None = None
    completion_save_attempted: bool = False


class VelairScheduler:
    """Calculate and execute climate schedule events."""

    def __init__(
        self,
        hass: HomeAssistant,
        data: SchedulerData,
        climate_manager: ClimateManager,
        async_save_data: Callable[[], Awaitable[None]],
        climate_delivery: ClimateDeliveryCoordinator | None = None,
        external_execution: Any | None = None,
        target_applied_observer: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        """Initialize the scheduler."""
        self._hass = hass
        self._data = data
        self._physical_climate_manager = climate_manager
        self._climate_manager = (GroupClimateManager(hass, data, climate_manager)
                                 if isinstance(climate_manager, ClimateManager) else climate_manager)
        self._climate_manager._boost_return_provider = self._boost_return_snapshot_for_entity
        if hasattr(climate_manager, "target_format_policy"):
            climate_manager._target_policy_provider = lambda entity: self._data["zones"].get(self.owner_for_entity(entity), {})
            self._climate_manager._target_policy_provider = climate_manager._target_policy_provider
        self._climate_delivery = climate_delivery or ClimateDeliveryCoordinator(hass)
        self._climate_delivery._state_provider = self.climate_state
        self._climate_delivery._entity_provider = self.physical_members
        self._climate_delivery._target_valid = lambda entity: entity in self._data["zones"]
        self._climate_delivery._retries_enabled = self._automatic_delivery_retries
        self._climate_delivery._receipt_matcher = getattr(climate_manager, "compare_receipt", lambda _receipt: {"matches": True})
        self._climate_delivery._receipt_confirmed = getattr(climate_manager, "clear_confirmed_mismatches", lambda _receipt: None)
        self._external_execution = external_execution
        self._target_applied_observer = target_applied_observer
        self._execution_authority = getattr(external_execution, "authority", None)
        if external_execution is not None:
            external_execution.set_update_callback(self._async_write_state)
        self._async_save_data = async_save_data
        self._hvac_compatibility_groups = data.get("settings", {}).get("hvac_compatibility_groups", [])
        self.hvac_compatibility_changed: Callable[[list[dict]], None] | None = None
        self._timer_lock = asyncio.Lock()
        self._timer_cursor: datetime | None = None
        self._timer_generation = 0
        self._timer_epoch = 0
        self._attempted_preconditioning_events: set[tuple[object, ...]] = set()
        self._deferred_timer_cursors: dict[str, datetime] = {}
        self._timer_resume_entities: set[str] = set()
        self._deferred_timer_task = None
        self._deferred_timer_wake_revision = 0
        self._unsub_group_listener: CALLBACK_TYPE | None = None
        self._group_entities: tuple[str, ...] = ()
        self._unsub_timer: CALLBACK_TYPE | None = None
        self._unsub_preconditioning_listener: CALLBACK_TYPE | None = None
        self._unsub_preconditioning_replan_listener: CALLBACK_TYPE | None = None
        self._unsub_preconditioning_replan_timer: CALLBACK_TYPE | None = None
        self._unsub_room_sensor_assist_listener: CALLBACK_TYPE | None = None
        self._unsub_room_sensor_assist_timer: CALLBACK_TYPE | None = None
        self._unsub_comfort_listener: CALLBACK_TYPE | None = None
        self._unsub_comfort_report_listener: CALLBACK_TYPE | None = None
        self._unsub_comfort_expiry_timer: CALLBACK_TYPE | None = None
        self._applied_preconditioning_targets: dict[
            str,
            _AppliedPreconditioningTarget,
        ] = {}
        self._preconditioning_sessions: dict[str, _PreconditioningSession] = {}
        self._comfort_watches: dict[str, _ComfortWatch] = {}
        self._preconditioning_offset_calculations: dict[str, ClimateEvent] = {}
        self._preconditioning_offset_delivery_receipts: dict[str, tuple[ClimateEvent, dict | None]] = {}
        self._learning_transition_keys: dict[tuple[str, str], tuple] = {}
        self._preconditioning_replan_entities: tuple[str, ...] = ()
        self._preconditioning_replan_sources: tuple[str, ...] = ()
        self._preconditioning_replan_temperatures: dict[str, float] = {}
        self._preconditioning_plan_snapshots: dict[str, tuple] = {}
        self._room_sensor_listener_batch_depth = 0
        self._room_sensor_listener_dirty = False
        self._pending_room_sensor_sources = None
        self._pending_room_sensor_assist_entities: set[str] = set()
        self._room_sensor_assist_task = None
        self._room_sensor_assist_worker_token = None
        self._room_sensor_assist_states: dict[str, _RoomSensorAssistState] = {}
        self._equipment_shutdown = EquipmentShutdownRuntime(self)
        if isinstance(self._physical_climate_manager, ClimateManager):
            self._physical_climate_manager._mode_transition_observer = self._equipment_shutdown.accepted_member
        self._room_sensor_assist_inflight: dict[str, _RoomSensorAssistState] = {}
        self._room_sensor_assist_entities: tuple[str, ...] = ()
        self._room_sensor_assist_listener_scheduled = False
        self._room_sensor_assist_locks: dict[str, asyncio.Lock] = {}
        self._zone_override_locks: dict[str, _ReentrantAsyncLock] = {}
        self._zone_control_save_lock = asyncio.Lock()
        self._boost_limit_notifications = BoostLimitNotifications(
            self._hass,
            lambda entity_id: self._data["zones"].get(entity_id, {}).get("override"),
        )
        self._room_sensor_assist_generations: dict[str, int] = {}
        self._room_sensor_assist_suppressed: set[str] = set()
        self._room_sensor_assist_limit_notifications: dict[str, tuple[object, ...]] = {}
        self._room_sensor_assist_notification_cleanup_done: set[str] = set()
        self._comfort_entities: tuple[str, ...] = ()
        self._comfort_report_entities: frozenset[str] = frozenset()
        self._comfort_assessment_snapshots: dict[str, tuple[object, ...]] = {}
        self._comfort_source_zones: dict[str, frozenset[str]] = {}
        self._comfort_report_source_zones: dict[str, dict[str, int]] = {}
        self._comfort_expiry_deadlines: dict[str, datetime] = {}
        self._comfort_update_collectors: list[set[str]] = []
        self._comfort_retry_entities: set[str] = set()
        self._comfort_unpublished_changes: set[str] = set()
        self.next_event: ClimateEvent | None = None
        self.next_events: list[ClimateEvent] = []
        self.next_events_by_zone: list[ClimateEvent] = []
        self._next_event_by_entity: dict[str, ClimateEvent] = {}
        self._effective_weekly_snapshot: list[ClimateEvent] = []
        self._next_effective_event_cache: list[dict] | None = None
        self._next_effective_event_cache_revision = None
        self._next_effective_event_cache_at: datetime | None = None
        self._next_effective_event_cache_until: datetime | None = None
        self._temperature_migration_blocked = False
        self._stopped = False
        self._profile_mutation_lock = _ReentrantAsyncLock()
        self._preconditioning_learning_mutation_lock = _ReentrantAsyncLock()
        self._target_temp_step_lock = asyncio.Lock()
        self._target_policy_signatures = {}
        self._operation_status: OperationStatus | None = None
        self._planned_return = PlannedReturnRuntime(self)
        self._climate_delivery.set_intent_changed_callback(self._planned_return.delivery_invalidated)
        self._observation_values: dict[tuple[str, str], object] | None = None
        self._observation_at: datetime | None = None
        self._observation_epoch = 0
        self._projection_save_depth = 0
        self._projection_save_finished = asyncio.Event()
        self._projection_save_finished.set()
        self._projection_started = False
        self._projection_capability_dirty = set()
        self._projection_capability_apply = set()
        self._projection_capability_task = None
        self._unsub_capability_listener = None
        self._capability_entities = ()
        self._capability_waiting_cursors = {}
        self._startup_pending = set()
        self._boost_return_startup_pending = set()
        self._boost_return_cleanup_tasks: dict[str, asyncio.Task] = {}
        self._unsub_projection_horizon = None
        self._projection_horizon_generation = 0
        self._projection_horizon_refresh_pending = False
        self._projection_publish_pending = False
        self._projection_reprepare = False
        self._projection_full_reprepare = False
        self._projection_publish_reprepare = False
        self._projection_pending_scope = set()
        self._projection_weekly_dirty = False
        self._projection_publication_revision = 0
        self._projection_ready_publication_task = None
        self._projection_pending_entities = {}
        self._configuration_resources = PreparedConfiguration()
        self._room_sensor_schedules = RoomSensorScheduleRuntime()
        self._schedule_projection = RuntimeScheduleProjection(
            self, _local_schedule_occurrences, _parse_start_time, self._projection_event)
        self._comfort_projection = ComfortProjection(self, _comfort_state_freshness)
        self._prepare_runtime_projection(configuration=True, hydrate_completed=True)

    def _automatic_delivery_retries(self, entity_id: str) -> bool:
        """Only committed zone settings may change a pending delivery."""
        committed = self._schedule_projection.configuration_data or self._data
        return committed["zones"].get(entity_id, {}).get("automatic_delivery_retries", True)

    @contextmanager
    def _projection_save_scope(self, entities=None):
        """Withdraw only affected authority while proposed data is being saved."""
        projection = self._schedule_projection
        committed = projection.configuration_data or self._data
        if entities is None:
            old_zones = committed.get("zones", {})
            authority_fields = ("enabled", "execution", "schedule", "template_links",
                                "preconditioning", "override", "pauses",
                                "target_range_modes", "target_range_reference", "target_temp_step_alignment")
            entities = {entity for entity in set(old_zones) | set(self._data["zones"])
                        if entity not in old_zones or entity not in self._data["zones"]
                        or any(old_zones[entity].get(key) != self._data["zones"][entity].get(key)
                               for key in authority_fields)}
            global_changed = any(committed.get("global_", {}).get(key) != self._data.get("global_", {}).get(key)
                                 for key in ("mode", "active_profile_ids", "base_profile_ids", "zone_profile_overrides", "active_mode_id"))
            return_changed = committed.get("planned_return_episode") != self._data.get("planned_return_episode")
            if global_changed or return_changed:
                entities.update(self._data["zones"])
            else:
                for entity, zone in self._data["zones"].items():
                    if projection._configuration_input(entity, zone) != projection._configuration_inputs.get(entity):
                        entities.add(entity)
        entities = set(entities)
        completion_revocations = []
        boost_return_revocations = []
        for entity, zone in self._data["zones"].items():
            pending = zone.get("pending_boost_return")
            previous = committed.get("zones", {}).get(entity, {}).get("pending_boost_return")
            if (pending and previous and pending.get("id") == previous.get("id")
                    and return_authority_changed(committed, self._data, entity)):
                boost_return_revocations.append((entity, zone.pop("pending_boost_return")))
                entities.add(entity)
        compared_completion_authorities = {}
        # Compare only persisted own authority. Availability, room readings and
        # learning writes do not revoke a verified arrival. Scope fencing below
        # prevents completion from racing the same proposed authority.
        for key, anchor in list(self._data.get("preconditioning_accepted_anchors", {}).items()):
            if "completed_at" not in anchor or anchor.get("entity_id") not in entities:
                continue
            entity, direction, episode = anchor.get("entity_id"), anchor.get("direction"), anchor.get("episode")
            identity = (entity, direction, episode)
            if identity not in compared_completion_authorities:
                before = committed.get("zones", {}).get(entity, {}).get("preconditioning", {})
                after = self._data.get("zones", {}).get(entity, {}).get("preconditioning", {})
                normalized = (normalize_preconditioning_data(before), normalize_preconditioning_data(after)) if before != after else (None, None)
                compared_completion_authorities[identity] = (
                    self._persisted_completion_authority(committed, *identity, normalized_config=normalized[0])
                    == self._persisted_completion_authority(self._data, *identity, normalized_config=normalized[1]))
            if compared_completion_authorities[identity]:
                continue
            fields = {field: anchor[field] for field in ("completed_at", "weekday", "start", "completion_context") if field in anchor}
            replacement = {field: value for field, value in anchor.items() if field not in fields}
            self._data["preconditioning_accepted_anchors"][key] = replacement
            completion_revocations.append((key, replacement, fields))
        affected = set(entities)
        for entity in list(affected):
            affected.update(self._projection_entities(entity))
        self._projection_save_finished.clear()
        self._projection_save_depth += 1
        for entity in affected:
            self._projection_pending_entities[entity] = self._projection_pending_entities.get(entity, 0) + 1
        try:
            yield
        except BaseException:
            for entity, pending in boost_return_revocations:
                zone = self._data["zones"].get(entity)
                if zone is not None and "pending_boost_return" not in zone:
                    zone["pending_boost_return"] = pending
            # Restore only this transaction's opt-in fields. Never replace an
            # anchor map that may contain an unrelated newly completed room.
            for key, replacement, fields in completion_revocations:
                current = self._data.get("preconditioning_accepted_anchors", {}).get(key)
                if current is replacement:
                    current.update(fields)
            raise
        else:
            # A committed change of schedule, source or manual authority breaks
            # comparability even if the previous settings are restored later.
            for entity in entities & self._comfort_watches.keys():
                self._cancel_comfort_watch(entity)
        finally:
            for entity in affected:
                count = self._projection_pending_entities[entity] - 1
                if count:
                    self._projection_pending_entities[entity] = count
                else:
                    self._projection_pending_entities.pop(entity, None)
            self._projection_save_depth -= 1
            if not self._projection_save_depth:
                self._projection_save_finished.set()
            self._queue_deferred_timer()

    def _timer_authority_pending(self, entity_id: str) -> bool:
        return bool(self._projection_authority_entities(entity_id)
                    & self._projection_pending_entities.keys())

    @callback
    def _defer_timer_entity(self, entity_id: str, cursor: datetime) -> None:
        cursor = dt_util.as_utc(cursor)
        previous = self._deferred_timer_cursors.get(entity_id)
        self._deferred_timer_cursors[entity_id] = min(previous, cursor) if previous is not None else cursor

    @callback
    def _queue_deferred_timer(self) -> None:
        """Resume withheld deadlines after their transaction has settled."""
        if self._stopped or not self._deferred_timer_cursors:
            return
        self._deferred_timer_wake_revision += 1
        if self._deferred_timer_task is not None:
            return

        async def resume():
            revision = self._deferred_timer_wake_revision
            try:
                # A save scope exits before its caller commits or rolls back.
                # Yield even with eager tasks, then wait for the transaction.
                await asyncio.sleep(0)
                while self._projection_save_depth:
                    await self._projection_save_finished.wait()
                async with self._profile_mutation_lock:
                    if self._stopped:
                        return
                    self._prepare_runtime_projection(configuration=True, refresh_horizon=True)
                revision = self._deferred_timer_wake_revision
                if self._deferred_timer_cursors and not self._stopped:
                    await self._handle_timer(dt_util.now(), drain_deferred=True)
            finally:
                self._deferred_timer_task = None
                if (revision != self._deferred_timer_wake_revision
                        and any(not self._timer_authority_pending(entity)
                                for entity in self._deferred_timer_cursors)):
                    self._queue_deferred_timer()

        task = self._hass.async_create_task(resume())
        self._deferred_timer_task = None if task.done() else task

    def projection_horizon_ready(self, now=None):
        """Check a prepared interval without constructing calendar values."""
        now = dt_util.now() if now is None else now
        return all(item.is_current_horizon(now) for item in self._schedule_projection.schedules.values())

    async def async_ensure_projection_ready(self):
        """Await committed inputs before responding across an exceptional jump."""
        while self._projection_save_depth:
            await self._projection_save_finished.wait()
        now = dt_util.now()
        capabilities = any(not self._schedule_projection.capabilities_current(entity) for entity in self._data["zones"])
        if not self.projection_horizon_ready(now) or capabilities:
            self._prepare_runtime_projection(now, configuration=True, refresh_horizon=True)
            if self._projection_started:
                self._arm_projection_horizon_timer(now)
            self._refresh_room_sensor_assist_listener()

    @callback
    def _clear_projection_horizon_timer(self):
        self._projection_horizon_generation += 1
        if self._unsub_projection_horizon is not None:
            self._unsub_projection_horizon()
            self._unsub_projection_horizon = None

    @callback
    def _arm_projection_horizon_timer(self, now=None):
        self._clear_projection_horizon_timer()
        if self._stopped or not self._projection_started:
            return
        now = dt_util.now() if now is None else now
        when = min(_local_schedule_occurrences(now.date() + timedelta(days=1), time.min, now.tzinfo),
                   key=dt_util.as_utc)
        generation = self._projection_horizon_generation

        @callback
        def refresh_horizon(scheduled):
            if self._stopped or generation != self._projection_horizon_generation:
                return
            self._unsub_projection_horizon = None
            current = dt_util.as_local(max(dt_util.as_utc(dt_util.now()), dt_util.as_utc(scheduled)))
            self._prepare_runtime_projection(current, configuration=True, refresh_horizon=True)
            self._arm_projection_horizon_timer(current)
            self._hass.async_create_task(self._handle_timer(current))
            if self._temperature_migration_blocked:
                self._async_write_state()

        self._unsub_projection_horizon = async_track_point_in_time(self._hass, refresh_horizon, when)

    @callback
    def handle_schedule_timezone_change(self):
        now = dt_util.now()
        key = (type(now.tzinfo), repr(now.tzinfo), getattr(now.tzinfo, "key", None))
        if all(item.timezone_key == key for item in self._schedule_projection.schedules.values()):
            return
        self._planned_return.invalidate_configuration()
        self._prepare_runtime_projection(now, configuration=True, refresh_horizon=True)
        self._arm_projection_horizon_timer(now)
        self.async_schedule_next_event()

    @callback
    def _queue_ready_publication(self):
        if self._projection_ready_publication_task is not None:
            return

        async def publish():
            try:
                await self.async_ensure_projection_ready()
            finally:
                self._projection_ready_publication_task = None
            self._async_write_state()

        task = self._hass.async_create_task(publish())
        self._projection_ready_publication_task = None if task.done() else task

    def get_published_configuration(self, *, room_sensor_schedule_summary=False):
        """Return detached committed inputs for public serialization."""
        projection = self._schedule_projection
        if not projection.published_room_sensor_schedules:
            return deepcopy(projection.configuration_data)
        # Generic deepcopy repeatedly dispatches on every string/key in large
        # calendars. Seed it with freshly detached fixed-shape calendar copies;
        # all existing configuration keeps the same generic copy semantics.
        memo = {id(schedule): ({"enabled": schedule.get("enabled", False),
                                "default_source": schedule.get("default_source"),
                                "period_count": len(schedule.get("periods", []))}
                               if room_sensor_schedule_summary else copy_room_sensor_schedule(schedule))
                for schedule in projection.published_room_sensor_schedules}
        return deepcopy(projection.configuration_data, memo)

    def get_published_configuration_summary(self):
        """Keep recurring live responses independent of calendar period count."""
        return self.get_published_configuration(room_sensor_schedule_summary=True)

    def _committed_owner(self, entity_id: str) -> str:
        """Resolve group membership from the same commit as the prepared week."""
        data = self._schedule_projection.configuration_data
        for group_id, group in data.get("room_groups", {}).items():
            if entity_id in group["members"]:
                return group_id
        return entity_id

    def get_zone_schedule(self, entity_id: str, now: datetime) -> ZoneSchedule | None:
        """Read the nominal program without consulting live overrides or delivery."""
        projection = self._schedule_projection
        owner = self._committed_owner(entity_id)
        zone = projection.configuration_data["zones"].get(owner)
        if zone is None or self.temperature_migration_blocked:
            return None
        if not zone["enabled"]:
            return ZoneSchedule()
        prepared = projection.schedules.get(owner)
        if (prepared is None or not prepared.is_current_horizon(now)
                or projection.schedule_resolution[owner]["status"] != "ready"):
            return None
        return prepared.zone_schedule(now)

    def get_room_sensor_schedule_configuration(self, entity_id):
        """Read one detached calendar from committed configuration, including during saves."""
        data = self._schedule_projection.configuration_data
        owner = self._committed_owner(entity_id)
        if owner not in data["zones"]:
            raise ValueError(f"{entity_id} is not managed by Velair")
        schedule = data["zones"][owner].get("preconditioning", {}).get("room_sensor_schedule")
        return {"entity_id": owner,
                "room_sensor_schedule": copy_room_sensor_schedule(schedule) if schedule is not None else None}

    @staticmethod
    def _projection_event(entity_id, weekday, block, when):
        """Build one nominal transition during explicit calendar preparation."""
        return ClimateEvent(
            entity_id=entity_id, when=when, temperature=_event_temperature(block),
            **_event_temperature_range(block), weekday=weekday, start=block["start"],
            action=block.get("action", ACTION_SET_TEMPERATURE), hvac_mode=block.get("hvac_mode"),
            temperature_only=block.get("temperature_only", False), **_event_climate_options(block))

    def _projection_entities(self, entity_id):
        """Read affected configuration ownership from the prepared topology."""
        return set(self._schedule_projection.related_entities(entity_id))

    def _projection_authority_entities(self, entity_id):
        """Read only this owner and its direct supply dependency."""
        return set(self._schedule_projection.authority_entities(entity_id))

    def _dependency_relations_context(self, entity_id):
        return self._schedule_projection.relations_context(entity_id)

    def _refresh_control_projection(self, entity_id):
        self._prepare_runtime_projection(
            entities=self._projection_authority_entities(entity_id), publish=False)

    def _prepared_preconditioning(self, entity_id):
        projection = getattr(self, "_schedule_projection", None)
        config = projection.preconditioning.get(entity_id) if projection is not None else None
        if config is not None:
            if entity_id in self._room_sensor_schedules.entries:
                return self._room_sensor_schedules.config(
                    entity_id, self._observation_at or dt_util.now())
            return config
        return normalize_preconditioning_data(
            self._data["zones"].get(entity_id, {}).get("preconditioning"))

    def _runtime_preconditioning(self, entity_id, zone):
        """Use prepared schedule settings, retaining legacy direct fixture reads."""
        raw = zone.get("preconditioning") if zone is not None else None
        if isinstance(raw, dict) and "room_sensor_schedule" in raw:
            return self._prepared_preconditioning(entity_id)
        return normalize_preconditioning_data(raw)

    @callback
    def _prepare_runtime_projection(self, now=None, *, configuration=False, entities=None,
                                    refresh_horizon=False, clear_applied=True, publish=True, hydrate_completed=False):
        """Prepare selected controls or a coherent complete publication."""
        if configuration:
            self._boost_limit_notifications.reconcile()
        projection = self._schedule_projection
        self._projection_horizon_refresh_pending |= refresh_horizon
        if projection.preparing:
            self._projection_reprepare |= configuration
            self._projection_publish_reprepare |= publish
            if entities is None:
                self._projection_full_reprepare = True
            else:
                self._projection_pending_scope.update(entities)
            return
        if self._projection_save_depth:
            configuration = False
            selected = self._data["zones"] if entities is None else entities
            entities = [entity for entity in selected if entity not in self._projection_pending_entities]
            publish = False
            if not entities:
                return
        now = dt_util.now() if now is None else now
        projection.preparing = True
        try:
            if configuration:
                # Resource deletion/partial replacement retires its display IDs
                # at the explicit producer boundary, never from API readers.
                self._data["settings"] = library_settings(self._data["settings"], self._data)
                if projection.prepare_configuration(now, refresh_horizon=self._projection_horizon_refresh_pending) or self._configuration_resources._resources is None:
                    self._configuration_resources.rebuild(self)
                self._projection_horizon_refresh_pending = False
            if clear_applied:
                self._clear_applied_preconditioning_targets(now, entities=entities)
            generation = projection.generation
            changed = projection.reconcile(now, entities)
            self._projection_weekly_dirty |= generation != projection.generation
            if publish and self._projection_weekly_dirty:
                self._effective_weekly_snapshot = projection.future(now)
                self._projection_weekly_dirty = False
            return_changed = self._planned_return.prepare(now, entities=entities, publish=publish)
            if hydrate_completed:
                self._hydrate_completed_preconditioning(now, entities)
            self._retire_stale_room_assist_sessions(now, entities)
            candidates = None if entities is None else set(entities) | set(changed) | set(return_changed)
            projection.update_candidates(now, candidates)
        finally:
            projection.preparing = False
        if self._projection_reprepare or self._projection_full_reprepare or self._projection_pending_scope:
            configuration = self._projection_reprepare
            full = self._projection_full_reprepare
            pending = set(self._projection_pending_scope)
            republish = self._projection_publish_reprepare
            self._projection_reprepare = self._projection_full_reprepare = False
            self._projection_publish_reprepare = False
            self._projection_pending_scope.clear()
            self._prepare_runtime_projection(
                now, configuration=configuration, entities=None if full else pending, publish=republish,
                hydrate_completed=hydrate_completed)
        if self._projection_publish_pending:
            self._projection_publish_pending = False
            self._async_write_state()

    @callback
    def _retire_stale_room_assist_sessions(self, now, entities=None):
        """Retire obsolete early targets at the explicit producer boundary."""
        selected = set(self._preconditioning_sessions) if entities is None else set(entities)
        for entity_id in selected:
            session = self._preconditioning_sessions.get(entity_id)
            zone = self._data["zones"].get(entity_id)
            # Anticipation learning remains independent of disabled Room Assist.
            if zone is None or not self._prepared_preconditioning(entity_id)["room_sensor_assist_enabled"]:
                continue
            if (session is None or session.target_when <= now or zone is None
                    or self._planned_return.target(entity_id, now) is not None
                    or not self._preconditioning_session_window_is_valid(
                        session, self._schedule_projection.schedule(entity_id))):
                continue
            if not self._room_sensor_assist_scheduled_target_exists(
                    entity_id, session.weekday, session.start,
                    session.target_temperature if session.target_kind == "scalar" else None,
                    session.hvac_mode, target_temp_low=session.target_temp_low,
                    target_temp_high=session.target_temp_high):
                self._preconditioning_sessions.pop(entity_id, None)

    @callback
    def _request_projection_capability_refresh(self, entity_id, *, apply_current_schedule=True):
        """Rebuild changed capabilities in a producer task, outside delivery."""
        if self._stopped:
            return
        self._projection_capability_dirty.add(entity_id)
        if apply_current_schedule:
            self._projection_capability_apply.add(entity_id)
        if self._projection_capability_task is not None and not self._projection_capability_task.done():
            return
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return

        async def refresh():
            try:
                while self._projection_capability_dirty:
                    entities = set(self._projection_capability_dirty)
                    self._projection_capability_dirty.clear()
                    while self._projection_save_depth:
                        await self._projection_save_finished.wait()
                    if self._stopped:
                        return
                    async with self._profile_mutation_lock:
                        self.async_schedule_next_event()
                    recovered = []
                    for entity in entities:
                        if (entity not in self._data["zones"] or self._climate_capabilities_pending(entity)
                                or self.get_schedule_resolution_status(entity)["status"] != "ready"):
                            continue
                        cursor = self._capability_waiting_cursors.pop(entity, None)
                        if cursor is not None and not self._climate_delivery.is_deferred(entity):
                            self._defer_timer_entity(entity, cursor)
                            recovered.append(entity)
                    if recovered:
                        await self._handle_timer(dt_util.now(), drain_deferred=True)
                    await self._async_apply_pending_startup(entities)
                    for entity in entities & self._projection_capability_apply:
                        if (entity in self._data["zones"] and not self._stopped
                                and not self._climate_capabilities_pending(entity)
                                and self.get_schedule_resolution_status(entity)["status"] == "ready"):
                            self._projection_capability_apply.discard(entity)
                            preparation = self._planned_return.target(entity, dt_util.now())
                            return_episode = self._dependency_episode()
                            try:
                                await self.async_apply_current_schedule(entity, source="capabilities_changed")
                            except Exception as err:
                                if (preparation is None
                                        or not self._planned_return.preparation_failed(preparation, return_episode, err)):
                                    raise
                    self._async_write_state()
            finally:
                self._projection_capability_task = None

        task = self._hass.async_create_task(refresh())
        self._projection_capability_task = None if task.done() else task

    def _climate_capabilities_pending(self, entity_id):
        """Wait for delivery-member modes and target capability observations."""
        prepared = self._schedule_projection.schedules.get(entity_id)
        requires_target = (prepared is None
                           or prepared.week is None and self._profile_zone_behavior(entity_id)["behavior"] != "pause"
                           or prepared.has_temperature_target)
        for member in self.physical_members(entity_id):
            state = self._hass.states.get(member)
            if state is None or state.state in ("unknown", "unavailable"):
                return True
            if not self._physical_climate_manager.supported_hvac_modes(member):
                return True
            attributes = state.attributes
            if (requires_target and "supported_features" not in attributes
                    and not any(attributes.get(key) is not None
                                for key in ("temperature", "target_temp_low", "target_temp_high"))):
                return True
        return False

    def _startup_application_allowed(self, entity_id):
        zone = self._data["zones"].get(entity_id)
        return bool(zone is not None and zone["enabled"] and self.mode == MODE_AUTO
                    and not self._stopped and not self._temperature_migration_blocked
                    and not self._is_external_execution(entity_id)
                    and not self._is_zone_override_active(entity_id, dt_util.now()))

    async def _async_apply_pending_startup(self, entities=None):
        """Consume each startup permission once, after resolving fresh authority."""
        await self._async_resume_pending_boost_returns(entities)
        epoch = self._timer_epoch
        selected = self._startup_pending if entities is None else self._startup_pending & set(entities)
        for entity in sorted(selected):
            if self._stopped or epoch != self._timer_epoch:
                return
            if entity not in self._startup_pending:
                continue
            if not self._startup_application_allowed(entity):
                self._startup_pending.discard(entity)
                continue
            if (self._climate_capabilities_pending(entity)
                    or self.get_schedule_resolution_status(entity)["status"] != "ready"
                    or self._completed_preconditioning_pending(entity, dt_util.now())):
                continue
            self._startup_pending.discard(entity)
            await self.async_apply_current_schedule(entity, source="startup")

    @callback
    def _refresh_capability_listener(self):
        """Observe physical capability changes independently of delivery intent."""
        if self._stopped or not self._projection_started:
            return
        entities = tuple(sorted(self._configured_physical_entities()))
        if entities != self._capability_entities:
            if self._unsub_capability_listener is not None:
                self._unsub_capability_listener()
                self._unsub_capability_listener = None
            self._capability_entities = entities
            if entities:
                @callback
                def changed(event):
                    if self._stopped or capability_state_signature(event.data.get("old_state")) == capability_state_signature(event.data.get("new_state")):
                        return
                    entity = self.owner_for_entity(event.data.get("entity_id"))
                    if entity in self._data["zones"]:
                        self._request_projection_capability_refresh(entity, apply_current_schedule=False)
                self._unsub_capability_listener = async_track_state_change_event(self._hass, list(entities), changed)
        self._startup_pending.intersection_update(self._data["zones"])
        for entity in list(self._capability_waiting_cursors):
            if entity not in self._data["zones"] or not self._startup_application_allowed(entity):
                self._capability_waiting_cursors.pop(entity, None)
        for entity in self._data["zones"]:
            if not self._startup_application_allowed(entity):
                self._startup_pending.discard(entity)
            elif (self._climate_capabilities_pending(entity)
                    or self.get_schedule_resolution_status(entity)["status"] == "waiting_capabilities"):
                # A new period starts now, rather than at a possibly stale
                # global timer cursor from before a configuration mutation.
                self._capability_waiting_cursors.setdefault(entity, dt_util.as_utc(dt_util.now()))

    def is_maintaining_off(self, entity_id: str) -> bool:
        """Read conclusive prepared Off authority without refreshing projections.

        The climate monitor also calls this before state listeners run, inside
        delivery guards. Unprepared or stale authority must stay external.
        """
        entity_id = self.owner_for_entity(entity_id)
        zone = self._data["zones"].get(entity_id)
        if (
            zone is None or not zone["enabled"]
            or self._stopped or self._temperature_migration_blocked
            or self.mode != MODE_AUTO or self._is_external_execution(entity_id)
            or self._schedule_projection.preparing
            or self._projection_authority_entities(entity_id) & self._projection_pending_entities.keys()
            or not self._schedule_projection.capabilities_current(entity_id)
        ):
            return False
        now = dt_util.now()
        if (
            self._manual_control_status(entity_id, now) is not None
            or not self._planned_return.control_ready(entity_id, now)
            or self._planned_return.suppress_departure_delivery()
        ):
            return False
        override = self._get_active_zone_override(entity_id, now)
        if _is_pause_override(override):
            return override.get("action") == ZONE_PAUSE_ACTION_TURN_OFF
        if _is_boost_override(override):
            return False
        planned_target = self._planned_return.target(entity_id, now)
        if planned_target is not None:
            return planned_target.action == ACTION_TURN_OFF
        behavior = self._profile_zone_behavior(entity_id)
        if behavior["behavior"] == "pause":
            return behavior.get("action") == ZONE_PAUSE_ACTION_TURN_OFF
        target = self._room_sensor_assist_target_event(
            entity_id, planned_target=planned_target, planned_target_resolved=True, now=now,
        )
        return target is not None and target.action == ACTION_TURN_OFF

    def _pending_external_change_blocks_delivery(self, entity_id, event=None):
        """Yield to unprocessed manual changes without resolving calendars."""
        probe = getattr(self, "pending_external_change_fields", None)
        if not callable(probe):
            return False
        entities = {entity_id}
        master = self._data["zones"].get(entity_id, {}).get("preconditioning", {}).get("master_entity_id")
        if master:
            entities.add(master)
        now = dt_util.now()
        for entity in entities:
            zone = self._data["zones"].get(entity)
            if zone is None or self._is_external_execution(entity):
                continue
            manual = self._manual_control_status(entity, now)
            action = manual["policy"] if manual is not None else zone["external_change_policy"]["action"]
            if action == EXTERNAL_CHANGE_KEEP_AUTOMATIC:
                continue
            target = event if entity == entity_id and event is not None else self._room_sensor_assist_target_event(entity, now=now)
            if target is not None and target.action == ACTION_SET_CLIMATE_OPTIONS:
                continue
            members = self._data.get("room_groups", {}).get(entity, {}).get("members", [entity])
            for member in members:
                changed = probe(member)
                if target is not None and target.temperature_only:
                    changed = changed - {"hvac_mode"}
                if changed:
                    return True
        return False

    def _delivery_authority_context(self, entity_id):
        """Capture prepared authority tokens and immediate runtime gates."""
        return (
            self.mode, self._stopped, self._temperature_migration_blocked,
            self._schedule_projection.authority_context(entity_id),
            self._dependency_episode(), (self._planned_return.episode or {}).get("state"),
        )

    def _delivery_projection_is_current(
        self, entity_id, event, *, requested_at=None, target_accepted=False, initial_pause=None,
    ):
        """Check current authority while preserving an accepted final service."""
        if self._pending_external_change_blocks_delivery(entity_id, event):
            return False
        if self._projection_authority_entities(entity_id) & self._projection_pending_entities.keys():
            return False
        if initial_pause is not None:
            return self._resolve_authoritative_delivery_event(
                entity_id, initial_pause=initial_pause,
            ) is not None
        sources = set(self.physical_members(entity_id))
        sources.add(self._temperature_source_entity_id(entity_id))
        unavailable = any(getattr(self._hass.states.get(source), "state", None) in (None, "unknown", "unavailable")
                          for source in sources if source)
        if unavailable and not delivery_guard_active():
            now = dt_util.now()
            if self._stopped or self._temperature_migration_blocked or self.mode != MODE_AUTO or self._is_external_execution(entity_id):
                return False
            if self._is_zone_override_active(entity_id, now):
                current = self._resolve_authoritative_delivery_event(entity_id, requested_event=event, requested_at=requested_at)
                return current is not None and _event_control_intent(current) == _event_control_intent(event)
            if event.target_when is not None and event.when <= now < event.target_when:
                block = self._schedule_projection.block(entity_id, event.weekday, event.start)
                planned = self._planned_return.prepared_schedule(entity_id) if self._dependency_episode() else None
                if planned is not None:
                    block = next((item for item in planned.get(event.weekday, []) if item.get("start") == event.start), None)
                return block is not None and _event_control_intent(
                    self._projection_event(entity_id, event.weekday, block, event.when)) == _event_control_intent(event)
            current = self._schedule_projection.current(entity_id, now)
            return current is not None and _event_control_intent(current) == _event_control_intent(event) and dt_util.as_utc(current.when) == dt_util.as_utc(event.target_when or event.when)
        current = self._resolve_authoritative_delivery_event(
            entity_id, requested_event=event, requested_at=requested_at,
            target_accepted=target_accepted,
        )
        if current is None:
            return False
        return (
            _event_control_intent(current) == _event_control_intent(event)
            and (current.weekday, current.start) == (event.weekday, event.start)
            and (event.start is None or event.weekday == "override" or
                 dt_util.as_utc(current.target_when or current.when) ==
                 dt_util.as_utc(event.target_when or event.when))
            and self._dependency_delivery_allowed(current))

    @contextmanager
    def observation_snapshot(self, *, prepared=False) -> Iterator[None]:
        """Share detached read projections during one synchronous observation.

        HA callback dispatcher listeners run inline, so one publication can
        share this scope across entities and API subscribers. Never keep the
        scope across an await: control operations must resolve fresh intent.
        No values survive the outermost scope, including on failure.
        """
        if self._observation_values is not None:
            yield
            return
        if not prepared:
            self._prepare_runtime_projection()
        self._observation_values = {}
        self._observation_at = dt_util.now()
        try:
            yield
        finally:
            self._observation_values = None
            self._observation_at = None

    @contextmanager
    def observation_callback_boundary(self) -> Iterator[None]:
        """Keep outward synchronous listeners outside shared read observations."""
        values = self._observation_values
        self._observation_epoch += 1
        if values is not None:
            values.clear()
        self._observation_values = None
        self._observation_at = None
        try:
            yield
        finally:
            # Nested publications may have advanced the epoch; never restore it.
            self._observation_epoch += 1
            if values is not None:
                values.clear()
            self._observation_values = values
            self._observation_at = dt_util.now() if values is not None else None

    def _observe(self, kind: str, entity_id: str, build):
        """Memoize only explicitly scoped observations, never control reads."""
        values = self._observation_values
        if values is None:
            return build()
        key = (kind, entity_id)
        if key not in values:
            epoch = self._observation_epoch
            result = build()
            if epoch != self._observation_epoch:
                # A nested publication rebased this scope while constructing
                # the value; never put the previous state's result back.
                return self._observe(kind, entity_id, build)
            values[key] = deepcopy(result)
        return deepcopy(values[key])

    def _ensure_current_control_unit(self, entity_id, *, requested_entity_id=None):
        if entity_id not in self._data["zones"] or (
            requested_entity_id is not None
            and self.owner_for_entity(requested_entity_id) != entity_id
        ):
            raise ConfigurationResourceError("revision_conflict", "Group membership changed; reload before retrying this action")

    def _configured_physical_entities(self) -> list[str]:
        return list(dict.fromkeys(
            [entity for entity in self._data["zones"] if entity.startswith("climate.")]
            + [member for group in self._data.get("room_groups", {}).values() for member in group["members"]]
        ))

    def get_comfort_settings(self) -> dict[str, ComfortData]:
        """Return independent Comfort settings for every physical climate."""
        with self.observation_snapshot():
            return {
                entity: self._comfort_settings_for_entity(entity)
                for entity in self._configured_physical_entities()
            }

    def _comfort_settings_for_entity(self, entity_id: str) -> ComfortData | None:
        """Validate the physical climate's prepared normalized settings."""
        return self._comfort_projection.settings(entity_id)

    def _comfort_preconditioning(self, entity_id: str) -> PreconditioningData:
        """Keep the existing singleton sensor fallback out of grouped Comfort."""
        raw = self._data["zones"].get(entity_id, {}).get("preconditioning")
        if isinstance(raw, dict) and "room_sensor_schedule" in raw:
            raw = {key: value for key, value in raw.items() if key != "room_sensor_schedule"}
        return normalize_preconditioning_data(raw)

    def preview_room_group(self, group, expected_revision, source_entity_id=None):
        """Review an ownership transformation without changing runtime state."""
        from .room_groups import build_group_candidate
        if expected_revision != self._data.get("configuration_revision", 0):
            raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
        candidate, preview = build_group_candidate(self._data, self._configured_physical_entities(), group, source_entity_id)
        self._validate_group_candidate(candidate)
        return preview

    def _validate_group_candidate(self, candidate):
        from .room_groups import member_to_unit
        for member in member_to_unit(candidate.get("room_groups", {})):
            if self._is_external_execution(member):
                raise ValueError("Externally executed climates cannot join a room group")
        for key in candidate.get("room_groups", {}):
            if candidate["zones"][key].get("execution", {}).get("type") == "external":
                raise ValueError("Room groups use local execution")
        previous_manager = self._climate_manager
        previous_data = self._data
        self._data = candidate
        if isinstance(previous_manager, GroupClimateManager):
            manager = GroupClimateManager(self._hass, candidate, self._physical_climate_manager)
            manager._target_policy_provider = lambda entity: candidate["zones"].get(entity, {})
            self._climate_manager = manager
        try:
            for key in candidate.get("room_groups", {}):
                low, high = self._climate_manager.temperature_limits(key)
                if low > high or not self._climate_manager.supported_hvac_modes(key):
                    raise ValueError("Group members have no common climate capabilities")
                members = self._climate_manager.members(key) if isinstance(self._climate_manager, GroupClimateManager) else [key]
                group_unit = self._climate_manager.temperature_unit(key)
                steps = [temperature_delta(step, self._physical_climate_manager.temperature_unit(member), group_unit)
                         if (step := self._physical_climate_manager.temperature_step(member)) is not None else None
                         for member in members]
                nonempty = [step for step in steps if step is not None]
                # An absent HA step is not a conflicting device grid. The
                # physical adapter already treats it as unconstrained, while
                # the group uses its reported members (or existing fallback).
                if nonempty and any(not math.isclose(step, nonempty[0]) for step in nonempty):
                    reported = "; ".join(
                        f"{member}: {step:.12g}" if step is not None else f"{member}: not reported"
                        for member, step in zip(members, steps))
                    raise ValueError(
                        "Group delivery members must use the same temperature step when reported. "
                        f"Steps in {group_unit}: {reported}")
                self._validate_group_alignment(key, candidate["zones"][key])
            self._validate_configuration_resources(candidate)
            validate_preconditioning_dependencies(candidate["zones"])
        finally:
            self._climate_manager = previous_manager
            self._data = previous_data

    def _validate_group_alignment(self, entity_id, zone):
        """A group uses one alignment for all of its delivery members."""
        manager = self._physical_climate_manager
        members = self.physical_members(entity_id)
        if zone.get("target_temp_step_alignment") == "zero":
            aligned_temperature_limits(
                *self._climate_manager.temperature_limits(entity_id),
                self.get_temperature_step(entity_id, zone_config=zone), "zero",
            )
            return
        if not any(manager.temperature_step(member) is not None for member in members):
            return
        unit = self._climate_manager.temperature_unit(entity_id)
        step = self.get_temperature_step(entity_id, zone_config=zone)
        minimums = [absolute_temperature(manager.temperature_limits(member)[0],
                    manager.temperature_unit(member), unit) for member in members]
        if any(not math.isclose((minimum - minimums[0]) / step, round((minimum - minimums[0]) / step),
                                abs_tol=1e-6) for minimum in minimums):
            grids = "; ".join(f"{member}: {minimum:.12g}" for member, minimum in zip(members, minimums))
            raise ValueError(
                "Group delivery members have incompatible temperature steps: their minimum temperatures "
                f"do not align on the shared step {step:.12g} {unit}. "
                f"Minimum temperatures in {unit}: {grids}")

    async def async_set_room_group(self, group, expected_revision, source_entity_id=None):
        """Persist one group using a serialized ownership transition."""
        from .room_groups import build_group_candidate
        async with self._profile_mutation_lock:
            if expected_revision != self._data.get("configuration_revision", 0):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            candidate, preview = build_group_candidate(self._data, self._configured_physical_entities(), group, source_entity_id)
            self._validate_group_candidate(candidate)
            await self._async_commit_group_candidate(candidate)
            return preview

    async def async_remove_room_group(self, group_id, expected_revision):
        """Dissolve a group without leaving independent and grouped owners."""
        from .room_groups import remove_group_candidate
        async with self._profile_mutation_lock:
            if expected_revision != self._data.get("configuration_revision", 0):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            candidate = remove_group_candidate(self._data, group_id)
            self._validate_group_candidate(candidate)
            await self._async_commit_group_candidate(candidate)

    async def _async_commit_group_candidate(self, candidate, *, portable=False, imported_learning=None):
        task = self._hass.async_create_task(self._async_commit_group_candidate_owned(
            candidate, portable=portable, imported_learning=imported_learning))
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            await task
            raise

    async def _async_commit_group_candidate_owned(self, candidate, *, portable=False, imported_learning=None):
        entities = set(self._data["zones"]) | set(candidate["zones"])
        topology_fields = ("temperature_entity_id", "delivery_mode", "delivery_entity_id")
        changed = {entity for entity in entities if entity not in self._data["zones"] or entity not in candidate["zones"]
                   or set(self._data.get("room_groups", {}).get(entity, {}).get("members", [])) != set(candidate.get("room_groups", {}).get(entity, {}).get("members", []))
                   or any(self._data.get("room_groups", {}).get(entity, {}).get(field) != candidate.get("room_groups", {}).get(entity, {}).get(field)
                          for field in topology_fields)}
        if portable:
            changed.update(entity for entity in entities if self._data["zones"].get(entity) != candidate["zones"].get(entity))
            if any(candidate.get(field) != self._data.get(field) for field in ("profiles", "templates", "block_presets")):
                changed.update(entities)
        async with self._timer_lock:
            async with self._profile_zone_mutation_scope(entities):
                # Retire physical work before publishing a different owner.
                for entity in changed:
                    self._invalidate_climate_delivery(entity)
                async def transition(index=0):
                    targets = sorted(changed)
                    if index < len(targets):
                        await self._climate_delivery.async_serialize(targets[index], lambda: transition(index + 1))
                        return
                    previous = None
                    try:
                        async with self._preconditioning_learning_mutation_lock:
                            if portable:
                                # The caller built its candidate before waiting for timer
                                # authority. Merge retained samples from the latest state.
                                learning = deepcopy(self._data.get("preconditioning_learning", {}))
                                for entity, zone in candidate["zones"].items():
                                    before = normalize_preconditioning_data(self._data["zones"].get(entity, {}).get("preconditioning"))
                                    after = normalize_preconditioning_data(zone.get("preconditioning"))
                                    history = learning.get(entity)
                                    if isinstance(history, dict):
                                        for direction, field in (("heat", "heating_setpoint_offset"), ("cool", "cooling_setpoint_offset")):
                                            if before[field] != after[field]:
                                                history[direction] = {"observations": []}
                                learning.update(deepcopy(imported_learning or {}))
                                candidate["preconditioning_learning"] = learning
                            candidate["preconditioning_accepted_anchors"] = deepcopy(self._data.get("preconditioning_accepted_anchors", {}))
                            if portable:
                                self._strip_completed_anchor_fields(candidate, changed)
                            previous = deepcopy(self._data)
                            # Mutations to unaffected units may finish while acquiring
                            # these locks. Group commits own topology, never their state.
                            if not portable:
                                for entity in set(candidate["zones"]) & set(self._data["zones"]) - changed:
                                    candidate["zones"][entity] = deepcopy(self._data["zones"][entity])
                            if not portable:
                                learning = candidate.setdefault("preconditioning_learning", {})
                                for entity, value in self._data.get("preconditioning_learning", {}).items():
                                    if entity not in changed:
                                        learning[entity] = deepcopy(value)
                            if not portable:
                                candidate["global_"] = {**deepcopy(self._data["global_"]),
                                    "zone_profile_overrides": deepcopy(candidate["global_"].get("zone_profile_overrides", {}))}
                            candidate["configuration_revision"] = self._data.get("configuration_revision", 0) + 1
                            self._data.clear()
                            self._data.update(candidate)
                            try:
                                with self._projection_save_scope():
                                    await self._async_save_data()
                                self._prepare_runtime_projection(configuration=True)
                            except BaseException:
                                self._data.clear()
                                self._data.update(previous)
                                raise
                            if portable:
                                self._publish_hvac_compatibility_groups()
                            if changed:
                                self._planned_return.stop()
                            for entity in changed:
                                self._discard_preconditioning_session(entity, report=False)
                                self._clear_applied_preconditioning_targets_for_entity(entity)
                            for entity in set(imported_learning or {}) - changed:
                                self._discard_preconditioning_session(entity, report=False)
                    except BaseException:
                        if previous is not None:
                            for entity in changed & set(previous["zones"]):
                                await self._async_restore_delivery_after_failed_mutation(entity)
                        raise
                    for entity in changed:
                        await self._async_clear_room_sensor_assist(entity, restore=False, reason="group_changed")
                try:
                    await transition()
                finally:
                    self.async_schedule_next_event()
        self._async_write_state()
        if self.mode == MODE_AUTO:
            for entity in sorted(changed & set(self._data["zones"])):
                await self.async_apply_current_schedule(entity, source="group_changed")

    @callback
    def _refresh_group_listener(self):
        entities = tuple(sorted({entity for group in self._data.get("room_groups", {}).values()
                                 for entity in [*group["members"], group["temperature_entity_id"]]}))
        if entities == self._group_entities:
            return
        if self._unsub_group_listener is not None:
            self._unsub_group_listener()
            self._unsub_group_listener = None
        self._group_entities = entities
        if entities and not self._stopped:
            @callback
            def changed(_event):
                self._async_write_state()
            self._unsub_group_listener = async_track_state_change_event(self._hass, list(entities), changed)

    def owner_for_entity(self, entity_id: str) -> str:
        """Resolve a physical member to its unique logical control owner."""
        for group_id, group in self._data.get("room_groups", {}).items():
            if entity_id in group["members"]:
                return group_id
        return entity_id

    def physical_members(self, entity_id: str) -> list[str]:
        """Return physical delivery targets for a logical control unit."""
        if isinstance(self._climate_manager, GroupClimateManager):
            return self._climate_manager.members(entity_id)
        return [entity_id]

    def climate_state(self, entity_id: str):
        """Return a private logical state projection or an actual HA state."""
        if isinstance(self._climate_manager, GroupClimateManager):
            return self._climate_manager.state(entity_id)
        return self._hass.states.get(entity_id)

    def group_delivery_status(self, entity_id: str) -> dict:
        """Return per-device delivery evidence without exposing mutable state."""
        return deepcopy(getattr(self._climate_manager, "delivery_status", {}).get(entity_id, {}))

    @property
    def mode(self) -> str:
        """Return the current scheduler mode."""
        return self._data["global_"]["mode"]

    @property
    def temperature_migration_blocked(self) -> bool:
        """Return whether temperature migration blocks scheduler operations."""
        return self._temperature_migration_blocked

    @property
    def operation_status(self) -> OperationStatus | None:
        """Return an isolated snapshot of the latest runtime operation."""
        return deepcopy(self._operation_status)

    async def async_start(self, *, apply_current_schedule: bool = False) -> None:
        """Start scheduling events."""
        self._stopped = False
        self._projection_started = True
        self._prepare_runtime_projection(configuration=True, refresh_horizon=True)
        self._arm_projection_horizon_timer()
        self._timer_epoch += 1
        self._timer_cursor = None
        self._attempted_preconditioning_events.clear()
        self._deferred_timer_cursors.clear()
        self._timer_resume_entities.clear()
        self._capability_waiting_cursors.clear()
        self._startup_pending = (set(self._data["zones"])
                                 if apply_current_schedule and self.mode == MODE_AUTO else set())
        self._boost_return_startup_pending = {
            entity for entity, zone in self._data["zones"].items()
            if zone.get("pending_boost_return")}
        self._refresh_capability_listener()
        for entity_id in sorted(self._data["zones"]):
            await self._boost_limit_notifications.async_startup_cleanup(entity_id)
            if entity_id in self._room_sensor_assist_notification_cleanup_done:
                continue
            if await async_dismiss_room_assist_limit_notification(
                self._hass, entity_id
            ):
                self._room_sensor_assist_notification_cleanup_done.add(entity_id)
        if self._temperature_migration_blocked:
            self.async_schedule_next_event()
            return
        # An expired persisted Boost must hand off its saved mode before the
        # ordinary startup Keep path can observe the temporary physical mode.
        await self._async_clear_expired_zone_overrides(dt_util.now(), boosts_only=True)
        self._boost_return_startup_pending.update(
            entity for entity, zone in self._data["zones"].items()
            if zone.get("pending_boost_return"))
        self.async_schedule_next_event()
        await self._async_apply_pending_startup()

    async def async_stop(self) -> None:
        """Stop scheduling events."""
        self._stopped = True
        self._equipment_shutdown.stop()
        await self._boost_limit_notifications.async_stop()
        self._projection_started = False
        self._startup_pending.clear()
        self._boost_return_startup_pending.clear()
        cleanup_tasks = list(self._boost_return_cleanup_tasks.values())
        for task in cleanup_tasks:
            task.cancel()
        if cleanup_tasks:
            await asyncio.gather(*cleanup_tasks, return_exceptions=True)
        self._boost_return_cleanup_tasks.clear()
        self._capability_waiting_cursors.clear()
        if self._unsub_capability_listener is not None:
            self._unsub_capability_listener()
            self._unsub_capability_listener = None
        self._capability_entities = ()
        self._deferred_timer_cursors.clear()
        self._timer_resume_entities.clear()
        self._room_sensor_assist_worker_token = None
        for attribute in ("_deferred_timer_task", "_room_sensor_assist_task"):
            task = getattr(self, attribute)
            setattr(self, attribute, None)
            if task is not None and task is not asyncio.current_task():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
        self._pending_room_sensor_assist_entities.clear()
        self._clear_projection_horizon_timer()
        task = self._projection_capability_task
        if task is not None and task is not asyncio.current_task():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        self._projection_capability_task = None
        self._projection_capability_dirty.clear()
        self._projection_capability_apply.clear()
        task = self._projection_ready_publication_task
        self._projection_ready_publication_task = None
        if task is not None and task is not asyncio.current_task():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        if self._unsub_group_listener is not None:
            self._unsub_group_listener()
            self._unsub_group_listener = None
        self._group_entities = ()
        self._timer_epoch += 1
        self._timer_cursor = None
        self._attempted_preconditioning_events.clear()
        self._planned_return.stop()
        for entity_id in self._data["zones"]:
            self._invalidate_climate_delivery(entity_id)
        try:
            await self._async_clear_room_sensor_assist(
                restore=True, reason="scheduler_stopped"
            )
        except Exception:
            _LOGGER.exception(
                "Failed to restore Room Assist while stopping the scheduler"
            )
        finally:
            # Live failed restores retain ownership until replacement. Once
            # this scheduler has fully stopped, preserve its existing teardown
            # contract and release runtime-only recovery records.
            self._room_sensor_assist_states.clear()
            self._clear_timer()
            self._clear_preconditioning_sessions()
            self._clear_preconditioning_replan_listener()
            self._clear_preconditioning_replan_timer()
            self._clear_room_sensor_assist_listener()
            self._clear_room_sensor_assist_timer()
            self._clear_comfort_listener()
            self._preconditioning_plan_snapshots.clear()

    def handle_temperature_unit_change(self) -> None:
        """Discard unit-bound runtime caches and rebuild scheduler projections."""
        for entity_id, state in self._room_sensor_assist_states.items():
            self._room_sensor_assist_states[entity_id] = replace(
                state, effective_control_intent={"source": "unit_changed", "valid": False})
        self._clear_timer()
        self._clear_preconditioning_sessions()
        self._clear_preconditioning_replan_listener()
        self._clear_preconditioning_replan_timer()
        self._applied_preconditioning_targets.clear()
        # Active assist states are recovery records while a unit operation is
        # blocked. Restore them explicitly after persistence succeeds.
        self._clear_room_sensor_assist_listener()
        self._clear_room_sensor_assist_timer()
        self._clear_comfort_listener()
        self._preconditioning_plan_snapshots.clear()
        self.async_schedule_next_event()
        for entity_id in self._room_sensor_assist_candidate_climates():
            self._hass.async_create_task(
                self._async_refresh_room_sensor_assist_from_current_event(entity_id)
            )

    async def async_apply_current_schedule(
        self,
        entity_id: str | None = None,
        *,
        hvac_mode: str | None = None,
        source: str = "current_schedule",
    ) -> bool:
        """Apply the effective profile behavior or last schedule block now."""
        if not self.projection_horizon_ready():
            await self.async_ensure_projection_ready()
        self._prepare_runtime_projection(configuration=True)
        entity_id = self.owner_for_entity(entity_id)
        if self._temperature_migration_blocked or self._stopped:
            return False
        if entity_id is not None:
            self._ensure_local_execution(entity_id)
        delivery_success = True
        now = dt_util.now()
        target_entities = (
            [entity_id] if entity_id is not None else list(self._data["zones"])
        )
        current_events = {
            event.entity_id: event
            for event in self._iter_current_events(now, entity_id)
        }
        for target_entity_id in target_entities:
            if self._is_external_execution(target_entity_id):
                continue
            zone = self._data["zones"].get(target_entity_id)
            if zone is None or not zone["enabled"]:
                continue
            if self._is_zone_override_active(target_entity_id, now):
                continue

            if self._completed_preconditioning_pending(target_entity_id, now):
                delivery_success = False
                continue
            completed_target = self._completed_preconditioning_event(target_entity_id, now)
            if completed_target is not None:
                applied = await self._async_apply_event(completed_target, hvac_mode=hvac_mode or completed_target.hvac_mode, source=source)
                delivery_success = delivery_success and applied
                continue

            planned_target = self._planned_return.target(target_entity_id, now)
            if planned_target is not None:
                applied = await self._async_apply_event(planned_target, source=source)
                delivery_success = delivery_success and applied
                continue
            behavior = self._profile_zone_behavior(target_entity_id)
            if behavior["behavior"] == "pause":
                if behavior.get("action") == ZONE_PAUSE_ACTION_TURN_OFF:
                    applied = await self._async_apply_event(
                        ClimateEvent(
                            entity_id=target_entity_id,
                            when=now,
                            temperature=None,
                            weekday=None,
                            start=None,
                            action=ACTION_TURN_OFF,
                        ),
                        source=source,
                    )
                    delivery_success = delivery_success and applied
                continue

            event = current_events.get(target_entity_id)
            if event is None:
                continue

            applied = await self._async_apply_event(
                event,
                hvac_mode=hvac_mode or event.hvac_mode,
                source=source,
            )
            delivery_success = delivery_success and applied
        return delivery_success

    def get_planned_return_status(self) -> dict:
        """Return backend-owned routine and absence progress."""
        return self._planned_return.status()

    def get_next_effective_events(self) -> list[dict]:
        """Expose a read-only projection without changing schedule execution."""
        from .effective_events import project_next_effective_events

        now = dt_util.as_utc(dt_util.now())
        revision = (self._schedule_projection.configuration_revision,
                    self._schedule_projection.generation, self._planned_return.generation)
        if (revision != self._next_effective_event_cache_revision
                or self._next_effective_event_cache is None
                or self._next_effective_event_cache_at is None
                or now < self._next_effective_event_cache_at
                or (self._next_effective_event_cache_until is not None
                    and now >= self._next_effective_event_cache_until)):
            rows = project_next_effective_events(self, now, weekly_events=self._effective_weekly_snapshot)
            deadlines = []
            for row in rows:
                for field in ("when", "return_at", "blocked_until"):
                    value = row.get(field)
                    if value is not None and dt_util.as_utc(value) > now:
                        deadlines.append(dt_util.as_utc(value))
                event = row.get("event")
                return_owned = row["source"] == "planned_return"
                # Suspended Return rows retain their prospective destination identity.
                source_event = event
                if return_owned and source_event is None:
                    source_event = self._planned_return.prepared_nominal_target(row["entity_id"])
                if source_event is not None:
                    row.update(self._scheduled_preset_context(row["entity_id"], source_event, return_owned))
                if event is not None and event.target_when is not None and dt_util.as_utc(event.target_when) > now:
                    deadlines.append(dt_util.as_utc(event.target_when))
            self._next_effective_event_cache = rows
            self._next_effective_event_cache_revision = revision
            self._next_effective_event_cache_at = now
            self._next_effective_event_cache_until = min(deadlines, default=None)
        return deepcopy(self._next_effective_event_cache)

    async def async_update_planned_return(self, config: dict) -> dict:
        async with self._profile_mutation_lock:
            return await self._async_update_planned_return_locked(config)

    async def _async_update_planned_return_locked(self, config: dict) -> dict:
        """Validate and persist an occupancy routine before rebinding listeners."""
        from .models import normalize_planned_return, validate_planned_return
        validate_planned_return(config, self.get_modes(), self.get_profiles())
        normalized = normalize_planned_return(config, self.get_modes(), self.get_profiles())
        previous = deepcopy(self._data.get("planned_return"))
        previous_episode = deepcopy(self._data.get("planned_return_episode"))
        identity_fields = ("occupancy_entity_ids", "away_target", "destination_target")
        identity_changed = any((previous or {}).get(field) != normalized[field] for field in identity_fields)
        next_episode = deepcopy(previous_episode)
        invalidated = bool(next_episode and identity_changed)
        self._data["planned_return"] = normalized
        if invalidated:
            if self._planned_return.occupancy() == "home":
                next_episode = None
            else:
                next_episode = deepcopy(previous_episode)
                next_episode.update(state="cancelled", preparing_entities=[],
                                    **self._planned_return.endpoint_fields(normalized))
                next_episode.pop("awaiting_departure_confirmation", None)
        elif previous_episode and previous_episode.get("origin", "automatic") == "automatic" and not normalized["enabled"]:
            next_episode = deepcopy(previous_episode)
            if next_episode["state"] == "away":
                next_episode.update(state="cancelled", preparing_entities=[])
        self._planned_return._persistence_depth += 1
        try:
            if normalized["occupancy_entity_ids"]:
                self._planned_return.validate_sources()
            if normalized["enabled"] or ((next_episode or {}).get("origin") == "manual" and (next_episode or {}).get("state") in ("armed", "away")):
                self._planned_return.validate_transition()
            self._data["planned_return_episode"] = next_episode
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except BaseException:
            self._data["planned_return"] = previous
            self._data["planned_return_episode"] = previous_episode
            raise
        finally:
            self._planned_return._persistence_depth -= 1
        if (previous_episode or {}).get("state") in ("armed", "away") and (next_episode or {}).get("state") not in ("armed", "away"):
            self._planned_return._emit("cancelled", episode=next_episode or previous_episode,
                                       reason="configuration_changed")
        preserve_confirmation = (
            not identity_changed
            and (previous or {}).get("absence_delay_minutes") == normalized["absence_delay_minutes"]
            and (next_episode or {}).get("origin") == "manual"
            and ((next_episode or {}).get("state") == "armed"
                 or (next_episode or {}).get("awaiting_departure_confirmation") is True)
        )
        self._planned_return.stop(preserve_confirmation=preserve_confirmation)
        self._planned_return.error = None
        self._planned_return.notice = "configuration_changed" if invalidated else None
        for entity_id in self._data["zones"]:
            self._invalidate_climate_delivery(entity_id)
        self.async_schedule_next_event()
        if previous_episode and previous_episode.get("state") == "away" and (next_episode or {}).get("state") != "away":
            await self.async_apply_current_schedule(source="planned_return_configuration")
        return normalized

    async def async_start_planned_return(self, return_at: str, *, apply_away_now: bool = False) -> None:
        """Start a return, optionally applying Away before monitored departure."""
        async with self._profile_mutation_lock:
            await self._planned_return.start(return_at, apply_away_now=apply_away_now)
            self.async_schedule_next_event()

    async def async_cancel_planned_return(self) -> None:
        """Withdraw any planned return or acknowledge its terminal episode."""
        async with self._profile_mutation_lock:
            await self._planned_return.cancel_pending()
            self.async_schedule_next_event()

    async def async_adjust_planned_return(self, return_at: str) -> None:
        async with self._profile_mutation_lock:
            await self._planned_return.adjust(return_at)
            self.async_schedule_next_event()

    async def async_skip_planned_return(self) -> None:
        async with self._profile_mutation_lock:
            await self._planned_return.cancel(skipped=True)
            await self.async_apply_current_schedule(source="planned_return_skipped")
            self.async_schedule_next_event()

    async def async_arrive_planned_return(self) -> None:
        async with self._profile_mutation_lock:
            await self._planned_return.arrive()
            self.async_schedule_next_event()

    async def async_set_temperature(
        self,
        entity_id: str,
        temperature: float | None,
        *,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        ensure_on: bool = False,
        fan_mode: str | None = None,
        hvac_mode: str | None = None,
        humidity: float | None = None,
        log_action: bool = True,
        preset_mode: str | None = None,
        swing_mode: str | None = None,
        swing_horizontal_mode: str | None = None,
        event_source: str | None = None,
    ) -> None:
        """Apply a manual temperature."""
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        if self._temperature_migration_blocked:
            raise ValueError("Temperature migration must be resolved before changing targets")
        target = temperature_target_from_mapping(
            {
                **({"temperature": temperature} if temperature is not None else {}),
                **(
                    {ATTR_TARGET_TEMP_LOW: target_temp_low}
                    if target_temp_low is not None
                    else {}
                ),
                **(
                    {ATTR_TARGET_TEMP_HIGH: target_temp_high}
                    if target_temp_high is not None
                    else {}
                ),
            }
        )
        normalized_target = {
            key: self.normalize_target_temperature(entity_id, value)
            for key, value in target.items()
        }
        if (
            ATTR_TARGET_TEMP_LOW in normalized_target
            and normalized_target[ATTR_TARGET_TEMP_LOW]
            > normalized_target[ATTR_TARGET_TEMP_HIGH]
        ):
            raise ValueError("target_temp_low must not be greater than target_temp_high")
        is_range = ATTR_TARGET_TEMP_LOW in normalized_target
        self._climate_manager.validate_temperature_target(
            entity_id,
            range_target=is_range,
            hvac_mode=hvac_mode,
            ensure_on=ensure_on,
        )
        climate_options = self._climate_options_for_entity(
            entity_id,
            _climate_options(
                fan_mode=fan_mode,
                humidity=humidity,
                preset_mode=preset_mode,
                swing_mode=swing_mode,
                swing_horizontal_mode=swing_horizontal_mode,
            ),
        )
        if self._temperature_migration_blocked:
            raise ValueError("Temperature migration must be resolved before changing targets")
        await self._async_clear_pending_boost_return(entity_id)
        self._invalidate_climate_delivery(entity_id)
        await self._async_clear_room_sensor_assist(
            entity_id,
            restore=False,
            reason="manual_target",
        )

        def resolve_manual() -> Delivery:
            async def apply() -> None:
                if "temperature" in normalized_target:
                    await self._climate_manager.async_set_temperature(
                        entity_id,
                        normalized_target["temperature"],
                        ensure_on=ensure_on,
                        hvac_mode=hvac_mode,
                        **climate_options,
                    )
                else:
                    await self._climate_manager.async_set_temperature_range(
                        entity_id,
                        normalized_target[ATTR_TARGET_TEMP_LOW],
                        normalized_target[ATTR_TARGET_TEMP_HIGH],
                        ensure_on=ensure_on,
                        hvac_mode=hvac_mode,
                        **climate_options,
                    )

            async def commit(is_current: CurrentGuard) -> None:
                if not is_current():
                    return
                if log_action:
                    await self._async_log_climate_temperature(
                        entity_id,
                        normalized_target.get("temperature"),
                        target_temp_low=normalized_target.get(ATTR_TARGET_TEMP_LOW),
                        target_temp_high=normalized_target.get(ATTR_TARGET_TEMP_HIGH),
                        hvac_mode=hvac_mode,
                        scheduled=False,
                    )
                if not is_current():
                    return
                if event_source is not None:
                    self._async_fire_climate_target_applied_data(
                        {
                            "entity_id": entity_id,
                            "action": ACTION_SET_TEMPERATURE,
                            **normalized_target,
                            "hvac_mode": hvac_mode,
                            **climate_options,
                            "source": event_source,
                        }
                    )

            return Delivery(apply, commit)

        applied = await self._climate_delivery.async_deliver(
            entity_id,
            resolve_manual,
            resilient=False,
        )
        if not applied:
            raise HomeAssistantError(
                f"Cannot apply manual target while {entity_id} is unavailable"
            )

    async def async_set_hvac_mode(
        self,
        entity_id: str,
        hvac_mode: str,
        *,
        event_source: str | None = None,
    ) -> None:
        """Apply one Velair-owned HVAC mode without changing its target."""
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        group_off = hvac_mode == "off" and entity_id in self._data.get("room_groups", {})
        if hvac_mode == "off" and not group_off:
            raise ValueError("HVAC mode off is not supported by velair.set_hvac_mode")
        supported_modes = self._climate_manager.supported_hvac_modes(entity_id)
        if hvac_mode not in supported_modes:
            raise ValueError(f"{entity_id} does not support HVAC mode {hvac_mode}")

        await self._async_clear_pending_boost_return(entity_id)
        self._invalidate_climate_delivery(entity_id)

        def resolve_manual_mode() -> Delivery:
            async def apply() -> None:
                if group_off:
                    await self._climate_manager.async_turn_off(entity_id)
                else:
                    await self._climate_manager.async_set_hvac_mode(entity_id, hvac_mode)

            async def commit(is_current: CurrentGuard) -> None:
                if not is_current():
                    return
                await self._async_clear_room_sensor_assist(
                    entity_id,
                    restore=False,
                    reason="mode_only",
                )
                if not is_current() or event_source is None:
                    return
                self._async_fire_climate_target_applied_data(
                    {
                        "entity_id": entity_id,
                        "action": ACTION_TURN_OFF if group_off else ACTION_SET_HVAC_MODE,
                        "hvac_mode": hvac_mode,
                        "source": event_source,
                    }
                )

            return Delivery(apply, commit)

        applied = await self._climate_delivery.async_deliver(
            entity_id,
            resolve_manual_mode,
            resilient=False,
        )
        if not applied:
            raise HomeAssistantError(
                f"Cannot apply HVAC mode while {entity_id} is unavailable"
            )

    async def async_set_mode(
        self,
        mode: str,
        *,
        paused_until: str | None = None,
        apply_current_schedule: bool = False,
    ) -> None:
        """Set the scheduler mode."""
        if self._temperature_migration_blocked:
            raise ValueError(
                "Temperature migration is required before changing scheduler mode"
            )
        previous_mode = self._data["global_"]["mode"]
        previous_paused_until = self._data["global_"].get("paused_until")
        previous_paused_started_at = self._data["global_"].get("paused_started_at")
        previous_preconditioning_sessions = deepcopy(
            self._preconditioning_sessions
        )
        offset_session_candidates = {
            entity_id for entity_id, session in previous_preconditioning_sessions.items()
            if self._preconditioning_session_has_active_offset(session)
        }
        intent_changed = (
            previous_mode != mode or previous_paused_until != paused_until
        )
        if intent_changed:
            for entity_id in self._data["zones"]:
                self._invalidate_climate_delivery(entity_id)
        try:
            if mode != MODE_AUTO:
                for entity_id in self._data["zones"]:
                    await self._async_retire_preconditioning_offset(
                        entity_id, dt_util.now(), force=True,
                        restore=entity_id not in self._room_sensor_assist_states,
                    )
                self._clear_preconditioning_sessions(report=False)
                await self._async_clear_room_sensor_assist(
                    restore=True,
                    reason="scheduler_mode_changed",
                )
            self._data["global_"]["mode"] = mode
            self._data["global_"]["paused_until"] = paused_until
            self._data["global_"]["paused_started_at"] = (
                dt_util.now().isoformat()
                if mode == MODE_PAUSED and paused_until is not None
                else None
            )
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except (asyncio.CancelledError, Exception):
            self._data["global_"]["mode"] = previous_mode
            self._data["global_"]["paused_until"] = previous_paused_until
            self._data["global_"]["paused_started_at"] = previous_paused_started_at
            self._preconditioning_sessions = previous_preconditioning_sessions
            for entity_id in offset_session_candidates:
                session = previous_preconditioning_sessions[entity_id]
                if self._preconditioning_session_offset_is_retired(session):
                    self._discard_preconditioning_session(entity_id)
            self._refresh_preconditioning_listener()
            if previous_mode == MODE_AUTO:
                for entity_id in self._data["zones"]:
                    await self._async_restore_delivery_after_failed_mutation(
                        entity_id
                    )
            raise
        if mode != MODE_AUTO:
            self._timer_resume_entities.clear()
            for session in previous_preconditioning_sessions.values():
                self._report_learning_interruption(session)
        self.async_schedule_next_event()

        if intent_changed:
            self._async_fire_scheduler_mode_changed(
                mode,
                previous_mode=previous_mode,
                paused_until=paused_until,
                paused_started_at=self._data["global_"].get("paused_started_at"),
            )
        if apply_current_schedule:
            await self.async_apply_current_schedule(source="scheduler_resumed")
        await self._async_log_mode_change(
            mode,
            previous_mode=previous_mode,
            paused_until=paused_until,
        )

    def get_current_event(self, entity_id: str, *, planned_target=None, planned_target_resolved=False, now: datetime | None = None) -> ClimateEvent | None:
        """Return the active event for one climate entity."""
        entity_id = self.owner_for_entity(entity_id)
        if entity_id not in self._data["zones"]:
            return None

        now = dt_util.now() if now is None else now
        override = self._get_active_zone_override(entity_id, now)
        if _is_boost_override(override):
            target = temperature_target_from_mapping(override)
            return ClimateEvent(
                entity_id=entity_id,
                when=now,
                temperature=target.get("temperature"),
                weekday="override",
                start=override["type"],
                action=ACTION_SET_TEMPERATURE,
                hvac_mode=override.get("hvac_mode"),
                target_temp_low=target.get(ATTR_TARGET_TEMP_LOW),
                target_temp_high=target.get(ATTR_TARGET_TEMP_HIGH),
                **_climate_options_from_mapping(override),
            )
        if _is_pause_override(override):
            return None

        if not planned_target_resolved:
            planned_target = self._planned_return.target(entity_id, now)
        if planned_target is not None:
            return planned_target
        events = self._iter_current_events(now, entity_id)
        return events[0] if events else None

    @property
    def active_profile_ids(self) -> list[str]:
        """Return the stable keys of all active profiles."""
        return list(self._data["global_"].get("base_profile_ids", self._data["global_"].get("active_profile_ids", [])))

    @property
    def active_mode_id(self) -> str | None:
        """Return the selected custom mode key, if any."""
        return None if self._data["global_"].get("zone_profile_overrides") else self._data["global_"].get("base_mode_id", self._data["global_"].get("active_mode_id"))

    def get_profiles(self) -> list[ClimateProfileData]:
        """Return a detached profile list for API consumers."""
        data = self._schedule_projection.configuration_data if self._projection_save_depth else self._data
        return deepcopy(ordered_library_items(data, "profiles"))

    def get_modes(self) -> list[VelairModeData]:
        """Return detached custom modes for API and entity consumers."""
        data = self._schedule_projection.configuration_data if self._projection_save_depth else self._data
        return deepcopy(ordered_library_items(data, "modes"))

    def _profile_by_id(self, profile_id: str | None) -> ClimateProfileData | None:
        if profile_id is None:
            return None
        return next(
            (profile for profile in self._data.get("profiles", []) if profile["key"] == profile_id),
            None,
        )

    @staticmethod
    def _selection_from_data(data) -> dict:
        state = data["global_"]
        return {"base_profile_ids": list(state.get("base_profile_ids", state.get("active_profile_ids", []))),
                "base_mode_id": state.get("base_mode_id", state.get("active_mode_id")),
                "zone_profile_overrides": deepcopy(state.get("zone_profile_overrides", {}))}

    @property
    def profile_selection(self) -> dict:
        """Return the persisted base and explicit zone substitutions."""
        return self._selection_from_data(self._data)

    @property
    def published_profile_selection(self) -> dict:
        """Return detached base, exceptions and effective IDs from one committed revision."""
        projection = self._schedule_projection
        selection = self._selection_from_data(projection.configuration_data)
        selection["effective_profile_ids"] = list(projection.effective_profile_ids)
        return selection

    @property
    def effective_zone_profiles(self) -> dict[str, str | None]:
        return {entity: (profile["key"] if (profile := self._active_profile_for_zone(entity)) else None)
                for entity in self._data["zones"]}

    @property
    def effective_profile_ids(self) -> list[str]:
        return list(dict.fromkeys(key for key in self.effective_zone_profiles.values() if key is not None))

    def _selection_profiles(self, ids=None, overrides=None, *, data=None) -> list[ClimateProfileData]:
        """Materialize disjoint, zone-scoped profiles for execution, never a union."""
        snapshot = self._data if data is None else data
        state = snapshot["global_"]
        ids = state.get("base_profile_ids", state.get("active_profile_ids", [])) if ids is None else ids
        overrides = state.get("zone_profile_overrides", {}) if overrides is None else overrides
        profiles = {item["key"]: item for item in snapshot.get("profiles", [])}
        resolved = {}
        for entity in snapshot["zones"]:
            key = overrides[entity] if entity in overrides else next(
                (key for key in ids if key in profiles and entity in profiles[key]["zones"]), None)
            if key is not None and key in profiles and entity in profiles[key]["zones"]:
                if key not in resolved:
                    resolved[key] = {**{field: deepcopy(value) for field, value in profiles[key].items() if field != "zones"}, "zones": {}}
                resolved[key]["zones"][entity] = deepcopy(profiles[key]["zones"][entity])
        return list(resolved.values())

    def _active_profiles(self) -> list[ClimateProfileData]:
        """Return the effective selection with each profile restricted to owned zones."""
        return self._selection_profiles()

    def _active_profile_for_zone(
        self, entity_id: str
    ) -> ClimateProfileData | None:
        """Resolve one zone without materializing unrelated weekly schedules."""
        overrides = self._data["global_"].get("zone_profile_overrides", {})
        if entity_id in overrides:
            profile = self._profile_by_id(overrides[entity_id])
            return profile if profile is not None and entity_id in profile["zones"] else None
        return next((profile for key in self.active_profile_ids
                     if (profile := self._profile_by_id(key)) is not None and entity_id in profile["zones"]), None)

    def _profile_zone_behavior(
        self,
        entity_id: str,
    ) -> ClimateProfileZoneData:
        """Resolve sparse profile behavior; omitted zones use the default schedule."""
        profile = self._active_profile_for_zone(entity_id)
        if profile is None:
            return {"behavior": "normal"}
        return profile["zones"].get(entity_id, {"behavior": "normal"})

    def _effective_schedule(
        self, entity_id: str, zone: ZoneData
    ) -> dict[str, list[ScheduleBlock]] | None:
        return self._resolve_effective_schedule(entity_id, zone)[0]

    def get_schedule_resolution_status(self, entity_id: str) -> dict:
        """Read the last prepared outcome without rebuilding or authorizing work."""
        return deepcopy(self._schedule_projection.schedule_resolution.get(
            self.owner_for_entity(entity_id), {"status": "ready"}))

    def _resolve_effective_schedule(self, entity_id, zone):
        """Resolve nominal authority and distinguish incomplete observations."""
        behavior = self._profile_zone_behavior(entity_id)
        if behavior["behavior"] == "pause":
            return None, {"status": "ready"}
        if behavior["behavior"] == "schedule":
            source = behavior
        else:
            source = zone
        try:
            return self._resolved_resource_week(self._data, entity_id, source), {"status": "ready"}
        except (ValueError, KeyError, TypeError, AttributeError) as err:
            pending = False
            if isinstance(err, ValueError) and not isinstance(err, ConfigurationResourceError):
                pending = self._climate_capabilities_pending(entity_id)
                state = self.climate_state(entity_id)
                attributes = state.attributes if state is not None else {}
                if ("supported_features" not in attributes
                        and not any(key in attributes for key in ("temperature", "target_temp_low", "target_temp_high"))):
                    pending = True
                modes = self._climate_manager.supported_hvac_modes(entity_id)
                try:
                    raw = self._raw_resource_week(self._data, source)
                except (ValueError, KeyError, TypeError, AttributeError):
                    pending = False
                else:
                    if modes and any(block.get("hvac_mode") and block["hvac_mode"] not in modes
                                     for blocks in raw.values() for block in blocks):
                        pending = False
            if not pending and not isinstance(err, TemperatureLimitError):
                _LOGGER.error("Invalid schedule references for %s: %s", entity_id, err)
            return None, {"status": "waiting_capabilities" if pending else "invalid",
                          "code": getattr(err, "code", "schedule_waiting_for_capabilities" if pending else "schedule_incompatible"),
                          "message": str(err)}

    def _effective_schedule_from_profiles(
        self,
        profiles: list[ClimateProfileData],
        entity_id: str,
        *, data=None, validate=False,
    ) -> dict[str, list[ScheduleBlock]] | None:
        """Resolve one weekly schedule from an explicit profile selection."""
        snapshot = data if data is not None else self._data
        _owner, behavior = self._profile_effect_from_profiles(profiles, entity_id)
        if behavior["behavior"] == "pause":
            return None
        if behavior["behavior"] == "schedule":
            source = behavior
        else:
            source = snapshot["zones"][entity_id]
        return self._resolved_resource_week(snapshot, entity_id, source, validate=validate)

    def _transition_week(self, profiles, entity_id, *, data=None):
        """Compare previous or unchanged state even when a linked week failed.

        As in the runtime projection an unresolved week had no usable intent.
        Validation and external publication always use the strict resolver.
        """
        try:
            return self._effective_schedule_from_profiles(profiles, entity_id, data=data)
        except (ValueError, KeyError, TypeError, AttributeError):
            return None

    def _external_profile_schedule_changes(
        self,
        previous_profiles: list[ClimateProfileData],
        next_profiles: list[ClimateProfileData],
    ) -> set[str]:
        """Return external zones whose complete effective week changes."""
        return {
            entity_id
            for entity_id in self._data["zones"]
            if self._is_external_execution(entity_id)
            and self._transition_week(previous_profiles, entity_id)
            != self._transition_week(next_profiles, entity_id)
        }

    def _profile_transition_zone_changes(
        self,
        previous_profiles: list[ClimateProfileData],
        next_profiles: list[ClimateProfileData],
    ) -> set[str]:
        """Return zones whose Profile owner, behavior, or effective week changes."""
        return {
            entity_id
            for entity_id in self._data["zones"]
            if (
                self._profile_effect_from_profiles(previous_profiles, entity_id)
                != self._profile_effect_from_profiles(next_profiles, entity_id)
                or self._transition_week(previous_profiles, entity_id)
                != self._transition_week(next_profiles, entity_id)
            )
        }

    def _external_profile_publication_targets(
        self,
        previous_profiles: list[ClimateProfileData],
        next_profiles: list[ClimateProfileData],
        *,
        include_unpublished: bool = False,
        publication_scope: set[str] | None = None,
    ) -> set[str]:
        """Return the minimal external set required by one profile mutation."""
        targets = self._external_profile_schedule_changes(
            previous_profiles, next_profiles
        )
        if include_unpublished and self._external_execution is not None:
            needs_publication = getattr(
                self._external_execution, "needs_publication", lambda _entity_id: False
            )
            targets.update(
                entity_id
                for entity_id in self._data["zones"]
                if (publication_scope is None or entity_id in publication_scope)
                and self._is_external_execution(entity_id)
                and needs_publication(entity_id)
            )
        return targets

    async def _async_publish_effective_external_schedule(
        self, entity_id: str, *, zone_locked: bool = False
    ) -> None:
        """Serialize and publish the scheduler-resolved week for one external zone."""
        if self._external_execution is None or not self._is_external_execution(entity_id):
            return
        async def publish() -> None:
            schedule = self._effective_schedule_from_profiles(self._active_profiles(), entity_id, validate=True)
            if schedule is None:
                raise ValueError("Pause profile behavior is unavailable for external execution")
            await self._external_execution.async_schedule_saved(
                entity_id,
                deepcopy(schedule),
            )
        if zone_locked:
            await publish()
        else:
            async with self._zone_override_lock(entity_id):
                await publish()

    def get_active_target_event(self, entity_id: str, *, planned_target=None, planned_target_resolved=False) -> ClimateEvent | None:
        """Return the target Velair is actively managing for one climate."""
        entity_id = self.owner_for_entity(entity_id)
        if self._observation_values is not None and not planned_target_resolved and planned_target is None:
            return self._observe("target", entity_id, lambda: self._room_sensor_assist_target_event(
                entity_id, now=self._observation_at))
        return self._room_sensor_assist_target_event(
            entity_id, planned_target=planned_target, planned_target_resolved=planned_target_resolved)

    def get_active_overrides(self) -> dict[str, dict]:
        """Return active zone overrides keyed by entity ID."""
        now = dt_util.now()
        return {
            entity_id: override
            for entity_id in self._data["zones"]
            if (override := self._get_active_zone_override(entity_id, now)) is not None
            and _is_boost_override(override)
        }

    def get_zone_override_status(self, entity_id: str) -> dict[str, object]:
        """Return the current override state for one managed zone."""
        entity_id = self.owner_for_entity(entity_id)
        zone = self._data["zones"].get(entity_id)
        if zone is None or not zone["enabled"]:
            return {"state": "disabled"}

        override = self._get_active_zone_override(entity_id, dt_util.now())
        if _is_boost_override(override):
            state = "boost"
        elif _is_pause_override(override):
            state = "paused"
        else:
            return {"state": "none"}

        status: dict[str, object] = {
            "state": state,
            "started_at": override.get("started_at"),
            "until": override.get("until"),
            "action": override.get("action"),
        }
        if state == "paused":
            reasons = self._active_zone_pause_reasons(entity_id, dt_util.now())
            status.update(
                {
                    "pause_count": len(reasons),
                    "pause_ids": [
                        value for item in reasons
                        if isinstance((value := item.get("pause_id")), str)
                    ],
                    "manual": any("pause_id" not in item for item in reasons),
                    "pauses": deepcopy(reasons),
                }
            )
        if pause_id := override.get("pause_id"):
            status["pause_id"] = pause_id
        return status

    def get_operational_status(self) -> str:
        """Return a human-readable operational status."""
        if self._temperature_migration_blocked:
            return "temperature_migration_required"
        if self.mode != MODE_AUTO:
            return self.mode

        if self.get_active_overrides():
            return "override_active"

        if self.next_event is not None:
            return "scheduled"

        return "idle"

    def get_room_sensor_assist_statuses(self) -> dict[str, dict[str, object]]:
        """Return runtime Room Sensor Assist status for every managed zone."""
        with self.observation_snapshot():
            return {
                entity_id: self.get_room_sensor_assist_status(entity_id)
                for entity_id in self._data["zones"]
            }

    def preview_room_sensor_assist(self, entity_id, *, hvac_mode=None,
                                  preconditioning=None, example=None, expected_revision=None, cursor=None):
        """Snapshot inputs and evaluate an isolated, bounded illustrative cycle."""
        if self._profile_mutation_lock.locked():
            raise ValueError("Configuration is being saved; refresh the example after it completes")
        cursor = normalize_cursor(cursor)
        requested = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        self._ensure_current_control_unit(entity_id, requested_entity_id=requested)
        self._ensure_local_execution(entity_id)
        if self._temperature_migration_blocked:
            raise ValueError("Resolve the temperature migration before opening an example")
        revision = self._data.get("configuration_revision", 0)
        if expected_revision is not None and (type(expected_revision) is not int or revision != expected_revision):
            raise ValueError("Configuration changed; refresh the example before applying changes")
        patch = {} if preconditioning is None else preconditioning
        example = {} if example is None else example
        if not isinstance(patch, dict) or set(patch) - PREVIEW_FIELDS:
            raise ValueError("Only Room Assist tuning can be changed in an example")
        if not isinstance(example, dict) or set(example) - {"temperature", "target_temp_low", "target_temp_high", "climate_temperature"}:
            raise ValueError("Example temperature fields are not valid")
        self._validate_preconditioning_update(entity_id, patch)
        current = self._normalize_preconditioning_for_entity(entity_id, self._data["zones"][entity_id].get("preconditioning"))
        trial = self._normalize_preconditioning_for_entity(entity_id, {**current, **patch})
        validate_braking_settings(trial)
        validate_equipment_shutdown_settings(trial)
        validate_minimum_margin(trial, 18.0 if self._comfort_temperature_unit(entity_id) == FAHRENHEIT else 10.0)
        available = [mode for mode in self._climate_manager.supported_hvac_modes(entity_id) if mode in ("heat", "cool")]
        if hvac_mode is None:
            actual_mode = self._current_hvac_mode(entity_id)
            hvac_mode = actual_mode if actual_mode in available else next(iter(available), None)
        if hvac_mode not in available:
            raise ValueError("The example requires a supported fixed Heat or Cool mode")
        minimum, maximum = self.get_temperature_limits(entity_id)
        step = self.get_temperature_step(entity_id)
        state = self.climate_state(entity_id)
        attributes = getattr(state, "attributes", {})
        policy = self.get_target_format_policy(entity_id)
        shape = policy.get("formats_by_mode", {}).get(hvac_mode)
        if shape not in ("single", "range"):
            raise ValueError("The equipment target format is not available for this example")
        reference = selected_range_boundary(self._data["zones"][entity_id], hvac_mode) if shape == "range" else None
        if shape == "range" and (reference is None or step is None):
            raise ValueError("Choose a fixed-mode range reference and a valid equipment step before opening this example")
        target_event = self._room_sensor_assist_target_event(entity_id)
        def number(value):
            if isinstance(value, bool):
                return None
            try:
                value = float(value)
            except (TypeError, ValueError):
                return None
            return value if math.isfinite(value) else None
        context = {"entity_id": entity_id, "hvac_mode": hvac_mode, "available_modes": available,
            "temperature_unit": self._comfort_temperature_unit(entity_id),
            "minimum": minimum, "maximum": maximum, "step": step, "reference": reference,
            "illustrative_temperature": False, "illustrative_climate": False,
            "shutdown_supported": "off" in self._climate_manager.supported_hvac_modes(entity_id)}
        if shape == "single":
            target = example.get("temperature", getattr(target_event, "temperature", None))
            if target is None:
                target = number(attributes.get("temperature"))
            if target is None:
                target = snap_temperature_to_step((minimum + maximum) / 2, minimum, maximum, step) if step else (minimum + maximum) / 2
                context["illustrative_temperature"] = True
            target = number(target)
            if target is None or not minimum <= target <= maximum:
                raise ValueError("The example target must be within the equipment limits")
            context["temperature"] = target
            nominal = target
        else:
            for key in ("target_temp_low", "target_temp_high"):
                value = example.get(key, getattr(target_event, key, None))
                value = number(attributes.get(key)) if value is None else number(value)
                if value is None or not minimum <= value <= maximum:
                    raise ValueError("Enter both example range boundaries within the equipment limits")
                context[key] = value
            if context["target_temp_low"] >= context["target_temp_high"]:
                raise ValueError("The example range must have a positive width")
            # Nominal boundaries may be off grid, but the example must retain
            # its width when projected through the device's existing normalizer.
            range_width = context["target_temp_high"] - context["target_temp_low"]
            normalized_low = self.normalize_target_temperature(entity_id, context["target_temp_low"])
            normalized_high = self.normalize_target_temperature(entity_id, normalized_low + range_width)
            if normalized_high <= normalized_low or not math.isclose(
                    normalized_high - normalized_low, range_width, rel_tol=0, abs_tol=.000001):
                raise ValueError("The example range width cannot be preserved on the equipment temperature grid")
            nominal = context["target_temp_low" if reference == "low" else "target_temp_high"]
        climate = number(example.get("climate_temperature", attributes.get("current_temperature")))
        if climate is None:
            if "climate_temperature" in example:
                raise ValueError("The example equipment reading must be a finite temperature")
            climate = nominal
            context["illustrative_climate"] = True
        if not -100 <= climate <= 250:
            raise ValueError("The example equipment reading is outside the supported temperature range")
        context["climate_temperature"] = climate
        readings = example_path(context, current, trial, cursor)
        frames = {"current": evaluate_sequence(context, current, readings),
                  "trial": evaluate_sequence(context, trial, readings)}
        if reference is not None:
            for variant in frames.values():
                for frame in variant:
                    delivered_width = frame["applied_target_temp_high"] - frame["applied_target_temp_low"]
                    if delivered_width <= 0 or not math.isclose(
                            delivered_width, range_width, rel_tol=0, abs_tol=.000001):
                        raise ValueError("The example range width cannot be preserved within the equipment limits and temperature grid")
        # Use the same physical member preflight rule as delivery, without
        # registering expectations, contexts, receipts or service calls.
        if entity_id in self._data.get("room_groups", {}):
            members = self._climate_manager.members(entity_id)
            manager = self._physical_climate_manager
            constraints = [(member, manager.temperature_unit(member)) for member in members]
            for variant in frames.values():
                for frame in variant:
                    values = ([frame["applied_temperature"]] if reference is None else
                              [frame["applied_target_temp_low"], frame["applied_target_temp_high"]])
                    for member, unit in constraints:
                        for value in values:
                            converted = absolute_temperature(value, context["temperature_unit"], unit)
                            normalized = manager.normalize_target_temperature(member, converted)
                            if not math.isclose(absolute_temperature(normalized, unit, context["temperature_unit"]), value, abs_tol=.000001):
                                raise ValueError("Group example is not compatible with every delivery member's temperature grid")
        candidates = self._schedule_projection.candidates | set(self._room_sensor_assist_states)
        other_delays = [self._schedule_projection.preconditioning[entity]["room_sensor_assist_debounce_seconds"]
            for entity in candidates if entity != entity_id and entity in self._schedule_projection.preconditioning]
        result = {"configuration_revision": revision, "context": context,
            "settings": {"current": deepcopy(current), "trial": deepcopy(trial)}, "frames": frames,
            "shutdown_timing_examples": {"current": equipment_shutdown_timing_example(current, context["hvac_mode"], supports_off=context["shutdown_supported"]), "trial": equipment_shutdown_timing_example(trial, context["hvac_mode"], supports_off=context["shutdown_supported"])},
            "delay": {"current": delay_example(current["room_sensor_assist_debounce_seconds"], other_delays),
                      "trial": delay_example(trial["room_sensor_assist_debounce_seconds"], other_delays)}}
        if cursor is not None:
            frame = next(frame for frame in frames["current"]
                if frame["room_temperature"] == cursor["room_temperature"] and frame["leg"] == cursor["leg"])
            result["cursor"] = {**cursor, "index": frame["index"]}
        return result

    def get_room_sensor_assist_status(self, entity_id: str) -> dict[str, object]:
        """Return the Room Sensor Assist runtime status for one zone."""
        entity_id = self.owner_for_entity(entity_id)
        return self._observe("assist", entity_id, lambda: self._room_sensor_assist_status(entity_id))

    def get_shared_demand_room_assist(self, entity_id: str) -> dict[str, object]:
        """Project committed assist intent without calculating preview phases.

        An active but invalid result deliberately prevents use of the corrected
        thermostat setpoint as if it were an ordinary room comfort target.
        """
        entity_id = self.owner_for_entity(entity_id)
        shutdown = self._equipment_shutdown.projection(entity_id)
        if shutdown is not None:
            return shutdown
        zone = self._data["zones"].get(entity_id, {})
        config = zone.get("preconditioning", {})
        if "room_sensor_schedule" in config:
            config = self._prepared_preconditioning(entity_id)
        sensor = config.get("room_temperature_entity_id")
        enabled = bool(config.get("room_sensor_assist_enabled") and sensor)
        target = self._room_sensor_assist_target_event(entity_id) if enabled else None
        state = self._room_sensor_assist_states.get(entity_id)
        supported_target = bool(target is not None and (
            self._room_sensor_assist_supports_single_target(entity_id, getattr(target, "hvac_mode", None))
            if target.temperature is not None else
            self._range_thermal_mode_supported(entity_id, getattr(target, "hvac_mode", None))
        ))
        eligible = bool(
            enabled and zone.get("enabled") and self.mode == MODE_AUTO
            and not self._stopped and not self._is_external_execution(entity_id)
            and not self._is_zone_override_active(entity_id, dt_util.now())
            and target is not None
            and supported_target
            and (target.temperature is not None or (
                target.target_temp_low is not None and target.target_temp_high is not None))
        )
        # Retain the owned-invalid boundary while an old correction is being
        # retired; once cleared, a paused/manual climate uses its own target.
        active = bool(state is not None or entity_id in self._room_sensor_assist_inflight or eligible)
        result = {"active": active, "valid": False, "direction": None,
                  "demand": None, "sensor_entity_id": sensor}
        if not active:
            return result
        if (not eligible or self._temperature_migration_blocked
                or entity_id in self._room_sensor_assist_suppressed
                or not self._room_sensor_assist_state_matches_target_event(state, target)
                or state.room_temperature_entity_id != sensor):
            return result
        room_temperature = self._external_temperature(entity_id, sensor)
        if room_temperature is None:
            return result
        climate = self.climate_state(entity_id)
        current_mode = getattr(climate, "state", None)
        committed_mode = state.effective_hvac_mode or state.hvac_mode or state.hysteresis_mode or current_mode
        target_mode = getattr(target, "hvac_mode", None)
        if (current_mode != committed_mode or current_mode == "off"
                or (target_mode is not None and target_mode != committed_mode)):
            return result
        if state.target_temp_low is not None and state.target_temp_high is not None:
            reference = selected_range_boundary(zone, current_mode)
            if reference is not None and state.range_reference_temperature != (
                    state.target_temp_low if reference == "low" else state.target_temp_high):
                return result
        intent = state.effective_control_intent
        if not intent or not intent.get("valid"):
            return result
        if intent.get("source") == "preconditioning":
            marker = self._applied_preconditioning_targets.get(intent.get("preparation_key"))
            if marker is None or marker.retired or marker.offset is None or marker.target_when <= dt_util.now():
                return result
        return {**result, "valid": True, "direction": intent["direction"],
                "demand": intent["demand"], "source": intent["source"],
                "thresholds": deepcopy(intent["thresholds"]),
                "temperature": room_temperature,
                "temperature_unit": self._comfort_temperature_unit(entity_id)}

    @staticmethod
    def _normal_room_sensor_assist_control_intent(
        state: _RoomSensorAssistState, current_mode: str | None,
        room_temperature: float, deadband: float,
    ) -> dict:
        """Build ordinary control intent from this refresh's resolved phase."""
        phase = state.hysteresis_phase
        direction = state.hysteresis_mode or state.direction
        if phase is not None:
            demand = ((direction == "heat" and phase == "towards_upper")
                      or (direction == "cool" and phase == "towards_lower"))
        elif state.target_temp_low is not None and state.target_temp_high is not None:
            demand = direction in ("heat", "cool")
        elif current_mode in ("heat", "cool") and state.target_temperature is not None:
            temperature = room_temperature
            direction = current_mode
            demand = temperature < state.target_temperature if direction == "heat" else temperature > state.target_temperature
        else:
            return {"source": "normal", "valid": False}
        # Project only the validated, committed comfort boundaries. Preview
        # calculations would advance hysteresis merely by opening a monitor.
        thresholds = {}
        if (state.target_temp_low is not None and state.target_temp_high is not None
                and state.range_reference_temperature is not None):
            comfort = state.range_reference_temperature
            low = state.deadband_low if phase is not None else comfort
            high = state.deadband_high if phase is not None else comfort
            if low is not None and high is not None:
                thresholds[current_mode] = {"target": comfort,
                    "start_temperature": low if current_mode == "heat" else high,
                    "stop_temperature": high if current_mode == "heat" else low}
            if phase is None and comfort is not None:
                temperature = room_temperature
                direction = current_mode
                demand = temperature < comfort if current_mode == "heat" else temperature > comfort
        elif state.target_temp_low is not None and state.target_temp_high is not None:
            for side, comfort, boundary in (
                ("heat", state.target_temp_low, state.target_temp_low - deadband),
                ("cool", state.target_temp_high, state.target_temp_high + deadband),
            ):
                thresholds[side] = {"target": comfort, "start_temperature": boundary,
                                    "stop_temperature": boundary}
        elif state.target_temperature is not None and direction in ("heat", "cool"):
            low = state.deadband_low if phase is not None else state.target_temperature
            high = state.deadband_high if phase is not None else state.target_temperature
            if low is not None and high is not None:
                thresholds[direction] = {"target": state.target_temperature,
                    "start_temperature": low if direction == "heat" else high,
                    "stop_temperature": high if direction == "heat" else low}
        if state.braking and state.braking["effective_level"] != "default" and direction in thresholds:
            thresholds[direction].update(
                start_temperature=state.braking["resume_temperature"],
                stop_temperature=state.braking["stop_temperature"],
            )
        return {"source": "normal", "valid": True, "direction": direction,
                "demand": demand, "thresholds": thresholds}

    def _room_sensor_assist_effective_control_intent(
        self, state: _RoomSensorAssistState, config: PreconditioningData,
        current_mode: str | None, room_temperature: float,
    ) -> dict:
        """Resolve effective intent once alongside a candidate physical target."""
        intent = self._normal_room_sensor_assist_control_intent(
            state, current_mode, room_temperature, config["room_sensor_assist_deadband"])
        offset = state.preconditioning_offset
        if offset is None:
            return intent
        direction = offset["direction"]
        comfort = state.target_temperature
        if comfort is None:
            comfort = state.range_reference_temperature
            if comfort is None:
                comfort = state.target_temp_low if direction == "heat" else state.target_temp_high
        if comfort is None:
            return {"source": "preconditioning", "valid": False}
        event = self._preconditioning_offset_calculations.get(state.entity_id)
        if event is None:
            previous = self._room_sensor_assist_states.get(state.entity_id)
            previous_intent = previous.effective_control_intent if previous is not None else None
            marker = self._applied_preconditioning_targets.get(
                previous_intent.get("preparation_key")) if previous_intent else None
            if (marker is not None and not marker.retired and marker.offset is not None
                    and marker.event is not None
                    and (marker.event.weekday, marker.event.start) == (state.weekday, state.start)):
                event = marker.event
        if event is None:
            # Only unseeded producer state needs discovery. Ordinary refreshes
            # reuse the committed occurrence key without scanning other zones.
            marker = next((value for key, value in self._applied_preconditioning_targets.items()
                           if key.startswith(f"{state.entity_id}|") and not value.retired
                           and value.offset is not None and value.event is not None
                           and (value.event.weekday, value.event.start) == (state.weekday, state.start)), None)
            event = marker.event if marker is not None else None
        if event is None or event.target_when is None:
            return {"source": "preconditioning", "valid": False}
        delta = config["minimum_delta_temperature"]
        stop = comfort - delta if direction == "heat" else comfort + delta
        thresholds = deepcopy(intent.get("thresholds", {}))
        thresholds[direction] = {"target": comfort, "start_temperature": stop, "stop_temperature": stop}
        return {"source": "preconditioning", "valid": True, "direction": direction,
                "demand": preconditioning_delta_for_mode(direction, comfort, room_temperature) > delta,
                "thresholds": thresholds,
                "preparation_key": self._preconditioning_event_key(state.entity_id, event.weekday, event.start, event.target_when)}

    def _invalidate_room_sensor_assist_preparation_intent(self, entity_id: str, keys=None) -> None:
        """Retire only the committed cache belonging to removed prep authority."""
        state = self._room_sensor_assist_states.get(entity_id)
        intent = state.effective_control_intent if state is not None else None
        if intent and intent.get("source") == "preconditioning" and (
                keys is None or intent.get("preparation_key") in keys):
            self._room_sensor_assist_states[entity_id] = replace(
                state, effective_control_intent={"source": "retired", "valid": False})

    def get_comfort_assessments(self) -> dict[str, dict[str, object]]:
        """Return the local comfort assessment for every managed zone."""
        with self.observation_snapshot():
            return {
                entity_id: self.get_comfort_assessment(entity_id)
                for entity_id in self._configured_physical_entities()
            }

    def get_comfort_assessment(self, entity_id: str) -> dict[str, object]:
        """Return the environmental comfort assessment for one zone."""
        return self._comfort_assessment(entity_id)

    def get_zone_runtime_statuses(self) -> dict[str, dict[str, object]]:
        """Return a non-persisted, authoritative overview projection per zone."""
        with self.observation_snapshot():
            return {
                entity_id: self.get_zone_runtime_status(entity_id)
                for entity_id in self._data["zones"]
            }

    def get_zone_runtime_status(self, entity_id: str) -> dict[str, object] | None:
        """Project one exact control-unit key without expanding other zones."""
        if entity_id not in self._data["zones"]:
            return None
        return self._observe("runtime", entity_id, lambda: self._zone_runtime_status(entity_id))

    def get_zone_effective_setup(self, entity_id: str) -> dict[str, object]:
        """Return the Mode, Profile owner and schedule source from one committed revision."""
        entity_id = self._committed_owner(entity_id)
        projection = self._schedule_projection
        data = projection.configuration_data
        state = data["global_"]
        profile_id = projection.effective_zone_profiles.get(entity_id)
        profile = next((item for item in data.get("profiles", []) if item["key"] == profile_id), None)
        behavior = profile["zones"][entity_id].get("behavior", "normal") if profile else "normal"
        mode_id = state.get("active_mode_id")
        mode = next(
            (
                item
                for item in data.get("modes", [])
                if item.get("key") == mode_id
            ),
            None,
        )
        return {
            "scheduler_mode": state.get("mode"),
            "mode_id": mode_id,
            "mode_name": mode.get("name") if mode is not None else None,
            "profile_ids": list(state.get("base_profile_ids", state.get("active_profile_ids", []))),
            "profile_owner_id": profile_id,
            "profile_owner_name": profile.get("name") if profile is not None else None,
            "profile_behavior": behavior,
            "schedule_source": (
                "profile"
                if behavior == "schedule"
                else "profile_pause"
                if behavior == "pause"
                else "default"
            ),
        }

    def get_zone_control_status(self, entity_id: str) -> dict[str, object]:
        """Return the compact, reconstructable control context for one zone."""
        # A group may be in the process of forming or dissolving. Runtime
        # and published Profile metadata must each use their own topology.
        published_owner = self._committed_owner(entity_id)
        entity_id = self.owner_for_entity(entity_id)
        if self._temperature_migration_blocked:
            manual = self._manual_control_status(entity_id, dt_util.now())
            runtime = {
                "state": "temperature_migration_required",
                "manual_control": manual,
            }
        else:
            runtime = self._zone_runtime_status(entity_id, include_override_transition=False)
            manual = runtime.get("manual_control")
        setup = self.get_zone_effective_setup(published_owner)
        if self._is_external_execution(entity_id):
            control_mode = "external"
        elif isinstance(manual, dict):
            control_mode = "manual"
        else:
            control_mode = "automatic"

        status: dict[str, object] = {
            "control_mode": control_mode,
            "runtime_state": (
                runtime.get("state")
                if runtime.get("state") in {
                    "idle",
                    "scheduled",
                    "preconditioning",
                    "boost",
                    "paused",
                    "stopped",
                    "externally_managed",
                    "temperature_migration_required",
                }
                else "unknown"
            ),
            "schedule_source": setup["schedule_source"],
            "profile_id": setup["profile_owner_id"],
            "profile_name": setup["profile_owner_name"],
            "mode_id": setup["mode_id"],
            "mode_name": setup["mode_name"],
        }
        # An explicit Default exception has a null value but still owns the zone.
        committed = self._schedule_projection.configuration_data["global_"]
        if published_owner in committed.get("zone_profile_overrides", {}):
            status["profile_override"] = True
        for key in ("preset_key", "preset_name"):
            if key in runtime:
                status[key] = runtime[key]
        if control_mode == "manual":
            manual_source = manual.get("source")
            manual_policy = manual.get("policy")
            status.update(
                {
                    "manual_source": (
                        manual_source
                        if manual_source in {"explicit", "external_change"}
                        else "other"
                    ),
                    "manual_started_at": manual.get("started_at"),
                    "manual_until": manual.get("until"),
                    "manual_policy": (
                        manual_policy
                        if manual_policy in MANUAL_ADJUSTMENT_POLICY_OPTIONS
                        else "unknown"
                    ),
                }
            )
        return status

    def _scheduled_preset_context(self, entity_id, event, return_owned):
        """Read the governing block's committed preset origin, including Return."""
        if return_owned:
            nominal = self._planned_return.prepared_nominal_target(entity_id)
            if nominal is None or (event.weekday, event.start) != (nominal.weekday, nominal.start):
                return {}
            profile_id, behavior = self._planned_return.prepared_profile_effect(entity_id)
            if behavior.get("behavior") != "schedule":
                profile_id = None
        else:
            profile = self._active_profile_for_zone(entity_id)
            behavior = self._profile_zone_behavior(entity_id)
            profile_id = profile["key"] if profile is not None and behavior.get("behavior") == "schedule" else None
        return self._configuration_resources.preset_context(
            entity_id, event.weekday, event.start, profile_id=profile_id,
        )

    def _zone_runtime_status(
        self, entity_id: str, *, include_override_transition: bool = True
    ) -> dict[str, object]:
        """Project the current scheduler intent and effective climate target."""
        now = self._observation_at if self._observation_values is not None else dt_util.now()
        zone = self._data["zones"][entity_id]
        externally_managed = self._is_external_execution(entity_id)
        profile_behavior = self._profile_zone_behavior(entity_id).get(
            "behavior", "normal"
        )
        override = None if externally_managed else self._get_active_zone_override(entity_id, now)
        assist = {} if externally_managed else self.get_room_sensor_assist_status(entity_id)
        manual_control = None if externally_managed else self._manual_control_status(entity_id, now)
        planned_target = None if externally_managed else self._planned_return.target(entity_id, now)
        target_event = None
        if not externally_managed:
            target_event = (
                self.get_active_target_event(entity_id)
                if self._observation_values is not None
                else self.get_active_target_event(
                    entity_id, planned_target=planned_target, planned_target_resolved=True)
            )
        if externally_managed:
            scheduled_event = self._schedule_projection.current(entity_id, now)
        else:
            current_event = self._iter_current_events(now, entity_id)
            scheduled_event = current_event[0] if current_event else None
        completion_pending = not externally_managed and self._completed_preconditioning_pending(entity_id, now)
        event = None if completion_pending else target_event or scheduled_event
        return_owned = planned_target is not None or (
            not externally_managed
            and self._dependency_episode() is not None
            and self._completed_preconditioning_event(entity_id, now) is not None
        )

        if externally_managed:
            state = "externally_managed"
        elif not zone["enabled"] or self.mode not in (MODE_AUTO, MODE_PAUSED):
            state = "stopped"
        elif (
            self.mode == MODE_PAUSED
            or _is_pause_override(override)
            or (profile_behavior == "pause" and not return_owned)
        ):
            state = "paused"
        elif _is_boost_override(override):
            state = "boost"
        elif completion_pending or event is not None and event.target_when is not None and event.target_when > now:
            state = "preconditioning"
        elif scheduled_event is not None:
            state = "scheduled"
        else:
            state = "idle"

        climate_state = self.climate_state(entity_id)
        reported_target_temperature = self._climate_target_temperature(entity_id)
        reported_target_range = self._climate_target_range(entity_id)
        target_temperature = (
            event.temperature if event is not None else reported_target_temperature
        )
        if completion_pending:
            target_temperature = None
        if manual_control is not None:
            target_temperature = reported_target_temperature
        if _is_boost_override(override):
            target_temperature = (
                float(override["temperature"])
                if "temperature" in override
                else None
            )
        applied_temperature = assist.get("applied_temperature")
        if not isinstance(applied_temperature, int | float):
            applied_temperature = reported_target_temperature
        room_temperature = self._current_temperature(entity_id)

        result: dict[str, object] = {
            "state": state,
            "control_mode": (
                "manual"
                if manual_control is not None
                else "automatic"
            ),
            "room_temperature": room_temperature,
            "target_temperature": target_temperature,
            "applied_temperature": applied_temperature,
            "hvac_mode": (
                event.hvac_mode
                if externally_managed and event is not None and event.hvac_mode
                else self._current_hvac_mode(entity_id)
            ),
        }
        if (
            state in {"scheduled", "preconditioning"}
            and manual_control is None
            and not self._stopped
            and event is not None
        ):
            result.update(self._scheduled_preset_context(entity_id, event, return_owned))
            result["target_action"] = event.action
            if event.hvac_mode:
                result["target_hvac_mode"] = event.hvac_mode
        offset = self._accepted_preconditioning_offset(entity_id) if not externally_managed else None
        if offset is not None:
            result["preconditioning_offset"] = offset
            delivered = {key: value + offset["applied"] for key, value in offset["base_target"].items()}
            if "temperature" in delivered:
                result["applied_temperature"] = delivered["temperature"]
            else:
                result["applied_target_temp_low"] = delivered["target_temp_low"]
                result["applied_target_temp_high"] = delivered["target_temp_high"]
        for name in ("applied_target_temp_low", "applied_target_temp_high"):
            if isinstance(assist.get(name), (float, int)):
                result[name] = assist[name]
            elif name not in result and reported_target_range:
                result[name] = reported_target_range[0 if name.endswith("low") else 1]
        manual_allowed, manual_reason = self._manual_adjustment_availability(
            entity_id, now, manual_control, planned_target=planned_target
        )
        result["manual_adjustment_allowed"] = manual_allowed
        if manual_reason is not None:
            result["manual_adjustment_unavailable_reason"] = manual_reason
        if (
            externally_managed
            and event is not None
            and getattr(event, "target_temp_low", None) is not None
        ):
            result["target_temp_low"] = event.target_temp_low
            result["target_temp_high"] = event.target_temp_high
        elif externally_managed and reported_target_range:
            result["target_temp_low"], result["target_temp_high"] = reported_target_range
        elif manual_control is not None and reported_target_range:
            result["target_temp_low"], result["target_temp_high"] = reported_target_range
        elif manual_control is None and event is not None and getattr(event, "target_temp_low", None) is not None:
            result["target_temp_low"] = event.target_temp_low
            result["target_temp_high"] = event.target_temp_high
        elif _is_boost_override(override) and ATTR_TARGET_TEMP_LOW in override:
            result["target_temp_low"] = override[ATTR_TARGET_TEMP_LOW]
            result["target_temp_high"] = override[ATTR_TARGET_TEMP_HIGH]
        elif not completion_pending and event is None and not _is_boost_override(override) and reported_target_range:
            result["target_temp_low"], result["target_temp_high"] = reported_target_range
        if event is not None:
            result["target_when"] = event.target_when.isoformat() if event.target_when else None
            result["active_from"] = event.when.isoformat()
        if override is not None:
            result["until"] = override.get("until")
            if _is_pause_override(override):
                reasons = self._active_zone_pause_reasons(entity_id, now)
                result["pause_count"] = len(reasons)
                result["pause_ids"] = [
                    value for item in reasons
                    if isinstance((value := item.get("pause_id")), str)
                ]
                result["manual_pause"] = any("pause_id" not in item for item in reasons)
        elif self.mode == MODE_PAUSED:
            result["until"] = self._data["global_"].get("paused_until")
        until = result.get("until")
        transition_override = override
        if include_override_transition and state == "paused":
            until = None
            if profile_behavior != "pause":
                until, transition_override = self._zone_pause_end(override, now)
            result["pause_ends_at"] = until
        if (
            include_override_transition
            and state in ("boost", "paused")
            and profile_behavior != "pause"
            and isinstance(until, str)
        ):
            transition = self._zone_override_transition(entity_id, transition_override, until, now)
            if transition is not None:
                result["override_transition"] = transition
        if manual_control is not None:
            result["manual_control"] = manual_control
        planned_context = self._planned_return.zone_context(
            entity_id, now, planned_target=planned_target,
            effective_event=event,
            blocked=externally_managed or override is not None or manual_control is not None)
        if planned_context is not None:
            result["planned_return"] = planned_context
        return result

    def _zone_pause_end(
        self, override: ZoneOverride | None, now: datetime
    ) -> tuple[str | None, ZoneOverride | None]:
        """Find the final pause deadline and the override expiring at that point."""
        zone_until = override.get("until") if _is_pause_override(override) else None
        zone_end = dt_util.parse_datetime(zone_until) if isinstance(zone_until, str) else None
        if _is_pause_override(override) and zone_end is None:
            return None, override
        if self.mode != MODE_PAUSED:
            return zone_until, override
        global_end = self._get_global_mode_expiration()
        if global_end is None or dt_util.as_utc(global_end) <= dt_util.as_utc(now):
            return None, override
        if zone_end is not None and dt_util.as_utc(zone_end) >= dt_util.as_utc(global_end):
            return zone_until, override
        # A local pause that ends first cannot apply its return while globally paused.
        global_until = self._data["global_"].get("paused_until")
        return global_until, None if _is_pause_override(override) else override

    def _zone_override_transition(
        self, entity_id: str, override: ZoneOverride | None, until: str, now: datetime
    ) -> dict[str, object] | None:
        """Preview what can take authority when a finite override ends."""
        expiration = dt_util.parse_datetime(until)
        if expiration is None or dt_util.as_utc(expiration) <= dt_util.as_utc(now):
            return None
        when = dt_util.as_local(expiration)
        boost = _is_boost_override(override)
        if _is_pause_override(override) and self._active_zone_pause_reasons(entity_id, when):
            return None
        if self.mode == MODE_PAUSED:
            global_expiration = self._get_global_mode_expiration()
            if (
                boost
                or global_expiration is None
                or dt_util.as_utc(global_expiration) > dt_util.as_utc(when)
            ):
                return None

        projection = self._schedule_projection
        if (
            self._stopped
            or self._temperature_migration_blocked
            or self._projection_authority_entities(entity_id) & self._projection_pending_entities.keys()
            or (self._planned_return.episode or {}).get("state") in ("away", "skipped")
            or projection.schedule_resolution.get(entity_id, {}).get("status") != "ready"
            or not projection.capabilities_current(entity_id)
            or self._completed_preconditioning_pending(entity_id, when)
        ):
            return None

        event = projection.current(entity_id, when, copy=False)
        if event is None:
            # Long overrides can extend past the index's current lookup horizon.
            event = self._current_schedule_event_for_schedule(
                entity_id, projection.schedule(entity_id), when
            )
        if boost:
            try:
                event = self._boost_restoration_event(event, {"boost": override})
            except ValueError:
                # The saved Keep mode may no longer be supported.
                return None
            if event is None:
                return self._boost_snapshot_transition(until, override.get("previous_state"))
        else:
            prepared_target = self._completed_preconditioning_event(entity_id, when)
            if prepared_target is None and override is None:
                prepared_target = next(
                    (candidate for candidate in projection.future(when, entity_id)
                     if _is_due_preconditioning_event(candidate, when)
                     and self._dependency_delivery_allowed(candidate)),
                    None,
                )
            event = prepared_target or event
        if event is None:
            return None
        transition: dict[str, object] = {
            "when": until,
            "action": event.action,
            **_event_target_mapping(event),
        }
        if event.action == ACTION_TURN_OFF:
            transition["hvac_mode"] = "off"
        elif event.hvac_mode is not None and not event.temperature_only:
            transition["hvac_mode"] = event.hvac_mode
        return transition

    @staticmethod
    def _boost_snapshot_transition(
        until: str, snapshot: dict | None
    ) -> dict[str, object] | None:
        """Expose the restorable part of a Boost snapshot as a destination."""
        if not isinstance(snapshot, dict) or not snapshot:
            return None
        if "group_members" in snapshot:
            # Physical group restoration can assign different member targets.
            return None
        mode = None if snapshot.get("temperature_only") is True else snapshot.get(ATTR_HVAC_MODE)
        if mode == "off":
            return {"when": until, "action": ACTION_TURN_OFF, "hvac_mode": mode}
        try:
            target = temperature_target_from_mapping(snapshot)
        except ValueError:
            if not isinstance(mode, str) or not mode:
                return None
            return {"when": until, "action": ACTION_SET_HVAC_MODE, "hvac_mode": mode}
        transition: dict[str, object] = {"when": until, "action": ACTION_SET_TEMPERATURE, **target}
        if isinstance(mode, str) and mode:
            transition["hvac_mode"] = mode
        return transition

    def _manual_adjustment_availability(
        self,
        entity_id: str,
        now: datetime,
        manual_control: dict[str, object] | None = None,
        *, planned_target: ClimateEvent | None = None,
    ) -> tuple[bool, str | None]:
        """Project whether an explicit Manual adjustment can start now."""
        if self._manual_control_mutation_blocked():
            return False, "temperature_migration"
        if self._is_external_execution(entity_id):
            return False, "external_execution"
        if manual_control is not None:
            return False, "already_manual"
        climate_state = self.climate_state(entity_id)
        if climate_state is None or climate_state.state in ("unknown", "unavailable"):
            return False, "unavailable"
        zone = self._data["zones"][entity_id]
        if not zone["enabled"]:
            return False, "disabled"
        if self.mode != MODE_AUTO:
            return False, "scheduler_not_auto"
        if self._profile_zone_behavior(entity_id)["behavior"] == "pause" and planned_target is None:
            return False, "profile_paused"
        if any(
            reason.get("pause_id") != MANUAL_CONTROL_PAUSE_ID
            for reason in self._active_zone_pause_reasons(entity_id, now)
        ):
            return False, "zone_paused"
        return True, None

    def _manual_control_mutation_blocked(self) -> bool:
        """Return whether Manual-control state must remain immutable."""
        return self._temperature_migration_blocked

    def _ensure_manual_control_mutation_allowed(self) -> None:
        """Reject Manual-control mutations while temperature data is blocked."""
        if self._manual_control_mutation_blocked():
            raise ValueError(
                "Temperature migration must be resolved before changing Manual control"
            )

    def get_next_event_for_zone(self, entity_id: str) -> ClimateEvent | None:
        """Return the cached next event for one managed zone."""
        entity_id = self.owner_for_entity(entity_id)
        return self._next_event_by_entity.get(entity_id)

    def get_temperature_limits(self, entity_id: str) -> tuple[float, float]:
        """Expose usable endpoints to all calculations that start at the minimum."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        limits = self._climate_manager.temperature_limits(entity_id)
        alignment = self._data["zones"][entity_id].get("target_temp_step_alignment", "minimum")
        if alignment == "minimum":
            return limits
        return aligned_temperature_limits(*limits, self.get_temperature_step(entity_id), alignment)

    def _normalize_preconditioning_for_entity(
        self, entity_id: str, raw_data: object
    ) -> PreconditioningData:
        """Normalize thermal tuning directly in the active runtime unit."""
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        source = dict(raw_data) if isinstance(raw_data, dict) else {}
        normalized = normalize_preconditioning_data(source)
        defaults = (
            (1.0, 1.0, 4.0, 14.0)
            if unit == FAHRENHEIT
            else (0.3, 0.3, 2.0, 25.0)
        )

        def direct_float(
            key: str,
            default: float,
            minimum: float,
            maximum: float,
            *,
            values: dict | None = None,
        ) -> float:
            raw_values = source if values is None else values
            try:
                value = float(raw_values[key])
            except (KeyError, TypeError, ValueError):
                return default
            return value if math.isfinite(value) and minimum <= value <= maximum else default

        minimum_delta_limits = (0.0, 9.0) if unit == FAHRENHEIT else (0.0, 5.0)
        normalized["minimum_delta_temperature"] = direct_float(
            "minimum_delta_temperature", defaults[0], *minimum_delta_limits
        )
        for key in ("heating_setpoint_offset", "cooling_setpoint_offset"):
            normalized[key] = direct_float(key, 0.0, *minimum_delta_limits)
        deadband_value = (
            source["room_sensor_assist_deadband"]
            if "room_sensor_assist_deadband" in source
            else source.get("minimum_delta_temperature", defaults[1])
        )
        normalized["room_sensor_assist_deadband"] = direct_float(
            "room_sensor_assist_deadband",
            defaults[1],
            *minimum_delta_limits,
            values={"room_sensor_assist_deadband": deadband_value},
        )
        normalized["room_sensor_assist_minimum_margin"] = direct_float(
            "room_sensor_assist_minimum_margin", 0.0, 0.0,
            18.0 if unit == FAHRENHEIT else 10.0,
        )
        normalized["room_sensor_assist_withdrawal_margin"] = (
            None if source.get("room_sensor_assist_withdrawal_margin") is None else direct_float(
                "room_sensor_assist_withdrawal_margin", 0.0, 0.0, 18.0 if unit == FAHRENHEIT else 10.0))
        normalized["room_sensor_assist_target_limit_enabled"] = source.get("room_sensor_assist_target_limit_enabled") is True
        normalized["room_sensor_assist_max_delta"] = direct_float(
            "room_sensor_assist_max_delta",
            defaults[2],
            0.1,
            18.0 if unit == FAHRENHEIT else 10.0,
        )
        rate_limits = (0.6, 66.7) if unit == FAHRENHEIT else (1.0, 120.0)
        normalized["fallback_minutes_per_degree"] = direct_float(
            "fallback_minutes_per_degree", defaults[3], *rate_limits
        )
        return normalized

    def _validate_preconditioning_update(
        self, entity_id: str, preconditioning: dict
    ) -> None:
        """Reject explicitly supplied thermal tuning outside runtime-unit bounds."""
        if ("use_global_outdoor_temperature" in preconditioning
                and type(preconditioning["use_global_outdoor_temperature"]) is not bool):
            raise ValueError("use_global_outdoor_temperature must be a boolean")
        validate_equipment_shutdown_settings({
            **self._data["zones"].get(entity_id, {}).get("preconditioning", {}),
            **preconditioning,
        })
        if ("room_sensor_assist_target_limit_enabled" in preconditioning
                and type(preconditioning["room_sensor_assist_target_limit_enabled"]) is not bool):
            raise ValueError("Room Assist target limit must be a boolean")
        if LEVEL_KEY in preconditioning and preconditioning[LEVEL_KEY] not in ("default", "moderate", "high"):
            raise ValueError("Room Assist braking must be default, moderate, or high")
        if HIGH_STEPS_KEY in preconditioning:
            validate_high_braking_steps(preconditioning[HIGH_STEPS_KEY])
        if "room_sensor_schedule" in preconditioning:
            normalize_room_sensor_schedule(preconditioning["room_sensor_schedule"])
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        bounds = {
            "heating_setpoint_offset": (0.0, 9.0 if unit == FAHRENHEIT else 5.0),
            "cooling_setpoint_offset": (0.0, 9.0 if unit == FAHRENHEIT else 5.0),
            "minimum_delta_temperature": (
                0.0,
                9.0 if unit == FAHRENHEIT else 5.0,
            ),
            "room_sensor_assist_deadband": (
                0.0,
                9.0 if unit == FAHRENHEIT else 5.0,
            ),
            "room_sensor_assist_minimum_margin": (0.0, 18.0 if unit == FAHRENHEIT else 10.0),
            "room_sensor_assist_max_delta": (
                0.1,
                18.0 if unit == FAHRENHEIT else 10.0,
            ),
            "fallback_minutes_per_degree": (
                (0.6, 66.7) if unit == FAHRENHEIT else (1.0, 120.0)
            ),
        }
        bounds["room_sensor_assist_withdrawal_margin"] = (0.0, 18.0 if unit == FAHRENHEIT else 10.0)
        for key, (minimum, maximum) in bounds.items():
            if key == "room_sensor_assist_withdrawal_margin" and preconditioning.get(key) is None:
                continue
            if key not in preconditioning:
                continue
            try:
                value = float(preconditioning[key])
            except (TypeError, ValueError) as err:
                raise ValueError(
                    f"{key} must be between {minimum:g} and {maximum:g}"
                ) from err
            if not math.isfinite(value) or value < minimum or value > maximum:
                raise ValueError(
                    f"{key} must be between {minimum:g} and {maximum:g}"
                )
            if key in ("heating_setpoint_offset", "cooling_setpoint_offset"):
                stored = self._data["zones"][entity_id].get("preconditioning", {}).get(key, 0.0)
                step = self.get_temperature_step(entity_id)
                # A later capability change must not rewrite a saved request or
                # prevent an unrelated settings save. New values use a delta grid.
                if (value != stored and step is not None
                        and not math.isclose(value / step, round(value / step), abs_tol=0.000001)):
                    raise ValueError(f"{key} must use {step:g} degree increments")
            if (
                key == "room_sensor_assist_deadband"
                and not is_room_sensor_assist_deadband_step_aligned(value)
            ):
                raise ValueError(
                    "room_sensor_assist_deadband must use 0.1 degree increments"
                )

    def _normalize_comfort_for_entity(
        self, entity_id: str, raw_data: object
    ) -> ComfortData:
        """Normalize Comfort data with absolute defaults in the runtime unit."""
        source = dict(raw_data) if isinstance(raw_data, dict) else {}
        normalized = normalize_comfort_data(
            source,
            temperature_default_entity_id=(
                self._comfort_preconditioning(entity_id).get("room_temperature_entity_id")
                or entity_id
            ),
            temperature_native_entity_id=entity_id,
            humidity_default_entity_id=entity_id,
        )
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        defaults = (68.0, 75.0) if unit == FAHRENHEIT else (20.0, 24.0)
        bounds = (-58.0, 212.0) if unit == FAHRENHEIT else (-50.0, 100.0)

        def direct_temperature(key: str, default: float) -> float:
            try:
                value = float(source[key])
            except (KeyError, TypeError, ValueError):
                return default
            return value if math.isfinite(value) and bounds[0] <= value <= bounds[1] else default

        minimum = direct_temperature("temperature_min", defaults[0])
        maximum = direct_temperature("temperature_max", defaults[1])
        if minimum >= maximum:
            minimum, maximum = defaults
        normalized["temperature_min"] = minimum
        normalized["temperature_max"] = maximum
        threshold_default = (
            temperature_delta(
                DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD,
                CELSIUS,
                FAHRENHEIT,
            )
            if unit == FAHRENHEIT
            else DEFAULT_VENTILATION_TEMPERATURE_THRESHOLD
        )
        threshold_bounds = (0.2, 18.0) if unit == FAHRENHEIT else (0.1, 10.0)

        def direct_threshold(
            key: str,
            default: float,
            minimum_value: float,
            maximum_value: float,
        ) -> float:
            try:
                value = float(source[key])
            except (KeyError, TypeError, ValueError):
                return default
            return (
                value
                if math.isfinite(value) and minimum_value <= value <= maximum_value
                else default
            )

        normalized["ventilation_temperature_threshold"] = direct_threshold(
            "ventilation_temperature_threshold",
            threshold_default,
            *threshold_bounds,
        )
        normalized["ventilation_humidity_threshold"] = direct_threshold(
            "ventilation_humidity_threshold",
            DEFAULT_VENTILATION_HUMIDITY_THRESHOLD,
            0.5,
            50.0,
        )
        normalized["ventilation_absolute_humidity_threshold"] = direct_threshold(
            "ventilation_absolute_humidity_threshold",
            DEFAULT_VENTILATION_ABSOLUTE_HUMIDITY_THRESHOLD,
            0.1,
            10.0,
        )
        return normalized

    def get_temperature_step(self, entity_id: str, *, zone_config=None) -> float:
        """Return the published, last-known, configured, or default target step."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        if hasattr(self._climate_manager, "temperature_step"):
            step = self._climate_manager.temperature_step(entity_id)
            if isinstance(step, int | float) and math.isfinite(step) and step > 0:
                return float(step)
        zone = self._data["zones"][entity_id] if zone_config is None else zone_config
        minimum, maximum = self._climate_manager.temperature_limits(entity_id)
        for key in ("last_reported_target_temp_step", "target_temp_step_override"):
            fallback = zone.get(key)
            if (
                isinstance(fallback, int | float)
                and math.isfinite(fallback)
                and fallback >= 0.001
                and fallback <= maximum - minimum
            ):
                return float(fallback)
        return DEFAULT_TARGET_TEMP_STEP

    async def async_capture_reported_target_temp_steps(
        self, entity_id: str | None = None
    ) -> bool:
        """Persist newly reported steps without overwriting the manual fallback."""
        entity_id = self.owner_for_entity(entity_id)
        if self._temperature_migration_blocked:
            return False
        entity_ids = [entity_id] if entity_id is not None else sorted(self._data["zones"])
        policy_changed = False
        for target in entity_ids:
            if target not in self._data["zones"]:
                continue
            policy = self.get_target_format_policy(target)
            if self._target_policy_signatures.get(target) != policy:
                self._target_policy_signatures[target] = deepcopy(policy)
                policy_changed = True
        if policy_changed:
            self._prepare_runtime_projection(configuration=True)
            self._async_write_state()
            self._refresh_room_sensor_assist_listener()
        async with self._target_temp_step_lock:
            changed: dict[str, object] = {}
            for climate_entity_id in entity_ids:
                zone = self._data["zones"].get(climate_entity_id)
                if zone is None:
                    continue
                step = self._climate_manager.temperature_step(climate_entity_id)
                if not (
                    isinstance(step, int | float)
                    and math.isfinite(step)
                    and step >= 0.001
                ):
                    continue
                value = round(float(step), 6)
                if zone.get("last_reported_target_temp_step") == value:
                    continue
                changed[climate_entity_id] = zone.get(
                    "last_reported_target_temp_step", _MISSING
                )
                zone["last_reported_target_temp_step"] = value
            if not changed:
                return False
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                for climate_entity_id, previous in changed.items():
                    zone = self._data["zones"][climate_entity_id]
                    if previous is _MISSING:
                        zone.pop("last_reported_target_temp_step", None)
                    else:
                        zone["last_reported_target_temp_step"] = previous
                raise
            self._async_write_state()
            # A zero-delay climate listener may have run while the changed
            # capability was fenced by this save. Requeue an already accepted
            # strict assist intent only after that fence has been released.
            refresh_entities = [entity for entity in changed
                if entity in self._room_sensor_assist_states
                and self._data["zones"][entity].get("preconditioning", {}).get("room_sensor_assist_enabled")
                and self._data["zones"][entity].get("preconditioning", {}).get("room_sensor_assist_target_limit_enabled")]
            if refresh_entities:
                self._queue_room_sensor_assist_entities(refresh_entities)
            return True

    def ensure_temperature_in_limits(self, entity_id: str, temperature: float) -> None:
        """Raise if a temperature is outside a climate entity range."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        min_temperature, max_temperature = self._climate_manager.temperature_limits(entity_id)
        if temperature < min_temperature or temperature > max_temperature:
            raise TemperatureLimitError(
                f"Temperature must be between {min_temperature:g} and {max_temperature:g}"
            )

    def normalize_target_temperature(
        self, entity_id: str, temperature: float, *, zone_config=None,
    ) -> float:
        """Snap to the committed or proposed zone grid within physical limits."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        minimum, maximum = self._climate_manager.temperature_limits(entity_id)
        value = float(temperature)
        step = self.get_temperature_step(entity_id, zone_config=zone_config)
        tolerance = step / 2 if step is not None else 0.0
        if not math.isfinite(value) or value < minimum - tolerance or value > maximum + tolerance:
            raise TemperatureLimitError(
                f"Temperature must be between {minimum:g} and {maximum:g}"
            )
        if step is None:
            return round(max(minimum, min(maximum, value)), 6)
        zone = self._data["zones"][entity_id] if zone_config is None else zone_config
        minimum, maximum = aligned_temperature_limits(
            minimum, maximum, step, zone.get("target_temp_step_alignment", "minimum")
        )
        return snap_temperature_to_step(value, minimum, maximum, step)

    async def async_update_zone_target_temp_step_override(
        self,
        entity_id: str,
        target_temp_step: float,
    ) -> float:
        """Persist the fallback step used when Home Assistant omits it."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        value = float(target_temp_step)
        minimum, maximum = self._climate_manager.temperature_limits(entity_id)
        if (
            not math.isfinite(value)
            or value < 0.001
            or value > maximum - minimum
        ):
            raise ValueError(
                f"Temperature step must be between 0.001 and {maximum - minimum:g}"
            )
        zone = self._data["zones"][entity_id]
        async with self._target_temp_step_lock:
            previous = zone.get("target_temp_step_override", _MISSING)
            previous_reported = zone.get("last_reported_target_temp_step", _MISSING)
            zone["target_temp_step_override"] = round(value, 6)
            published = self._climate_manager.temperature_step(entity_id)
            if not (
                isinstance(published, int | float)
                and math.isfinite(published)
                and published >= 0.001
            ):
                zone.pop("last_reported_target_temp_step", None)
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                if previous is _MISSING:
                    zone.pop("target_temp_step_override", None)
                else:
                    zone["target_temp_step_override"] = previous
                if previous_reported is not _MISSING:
                    zone["last_reported_target_temp_step"] = previous_reported
                raise
        self._clear_room_sensor_assist_timer()
        self.async_schedule_next_event()
        if (
            not self._is_external_execution(entity_id)
            and self._normalize_preconditioning_for_entity(
                entity_id, zone.get("preconditioning")
            ).get("room_sensor_assist_enabled")
            and self.mode == MODE_AUTO
            and not self._is_zone_override_active(entity_id, dt_util.now())
        ):
            await self._async_refresh_room_sensor_assist_from_current_event(entity_id)
        self._async_write_state()
        return zone["target_temp_step_override"]

    def _snap_blocks_for_entity(
        self, entity_id: str, blocks: list[ScheduleBlock], *, zone_config=None,
    ) -> list[ScheduleBlock]:
        """Snap set-temperature blocks when they become entity-bound."""
        snapped: list[ScheduleBlock] = []
        for block in blocks:
            next_block = block.copy()
            if next_block.get("action", ACTION_SET_TEMPERATURE) == ACTION_SET_TEMPERATURE:
                for key in ("temperature", ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH):
                    if key in next_block:
                        next_block[key] = self.normalize_target_temperature(
                            entity_id, float(next_block[key]), zone_config=zone_config
                        )
                if (
                    ATTR_TARGET_TEMP_LOW in next_block
                    and next_block[ATTR_TARGET_TEMP_LOW]
                    > next_block[ATTR_TARGET_TEMP_HIGH]
                ):
                    raise ValueError(
                        "target_temp_low must not be greater than target_temp_high"
                    )
            snapped.append(next_block)
        return snapped

    def ensure_blocks_in_temperature_limits(
        self,
        entity_id: str,
        blocks: list[ScheduleBlock],
        *, zone_config=None,
    ) -> None:
        """Raise if any scheduled temperature is outside a climate entity range."""
        entity_id = self.owner_for_entity(entity_id)
        for block in blocks:
            action = block.get("action", ACTION_SET_TEMPERATURE)
            if action == ACTION_TURN_OFF:
                continue

            if action == ACTION_SET_CLIMATE_OPTIONS:
                options = climate_options_from_block(block)
                if (
                    not options
                    or self._climate_options_for_entity(entity_id, options) != options
                ):
                    raise ValueError(
                        f"{entity_id} does not support all requested climate options"
                    )
                continue

            if action == ACTION_SET_HVAC_MODE:
                hvac_mode = block.get("hvac_mode")
                supported_modes = self._climate_manager.supported_hvac_modes(entity_id)
                if not hvac_mode or hvac_mode == "off" or hvac_mode not in supported_modes:
                    raise ValueError(
                        f"{entity_id} does not support HVAC mode {hvac_mode or 'missing'}"
                    )
                continue

            target = temperature_target_from_mapping(block)
            for temperature in target.values():
                self.ensure_temperature_in_limits(entity_id, float(temperature))
            validate_configured_target = getattr(
                self._climate_manager,
                "validate_configured_temperature_target",
                None,
            )
            if callable(validate_configured_target):
                validate_configured_target(
                    entity_id,
                    range_target=ATTR_TARGET_TEMP_LOW in target,
                    hvac_mode=block.get("hvac_mode"),
                    **({"zone_config": zone_config} if zone_config is not None and hasattr(self._climate_manager, "target_format_policy") else {}),
                )
            else:
                validate_target = getattr(
                    self._climate_manager, "validate_temperature_target", None
                )
                if callable(validate_target):
                    validate_target(
                        entity_id,
                        range_target=ATTR_TARGET_TEMP_LOW in target,
                        hvac_mode=block.get("hvac_mode"),
                        ensure_on=True,
                    )
            if ATTR_TARGET_TEMP_LOW in target:
                if not callable(validate_configured_target):
                    supports_range = getattr(
                        self._climate_manager, "supports_temperature_range_target", None
                    )
                    if not callable(supports_range) or not supports_range(entity_id):
                        raise ValueError(
                            f"{entity_id} does not support a temperature range target"
                        )
            elif not callable(validate_configured_target):
                supports_single = getattr(
                    self._climate_manager, "supports_single_temperature_target", None
                )
                if callable(supports_single) and not supports_single(
                    entity_id, block.get("hvac_mode"), ensure_on=True
                ):
                    raise ValueError(
                        f"{entity_id} does not support a single temperature target"
                    )

    def ensure_managed_entity(self, entity_id: str) -> None:
        """Raise if an entity is not managed by this scheduler."""
        entity_id = self.owner_for_entity(entity_id)
        if entity_id not in self._data["zones"]:
            raise ValueError(f"{entity_id} is not managed by Velair")

    def _is_external_execution(self, entity_id: str) -> bool:
        """Return whether another system owns physical execution."""
        return bool(
            self._execution_authority is not None
            and self._execution_authority.is_external(entity_id)
        )

    def _ensure_local_execution(self, entity_id: str) -> None:
        """Reject per-zone actions for externally executed climates."""
        self.ensure_managed_entity(entity_id)
        if self._execution_authority is not None:
            self._execution_authority.ensure_local(entity_id)

    def _invalidate_climate_delivery(self, entity_id: str) -> None:
        """Synchronously supersede physical and Room Assist work."""
        self._preconditioning_offset_delivery_receipts.pop(entity_id, None)
        self._startup_pending.discard(entity_id)
        self._projection_capability_apply.discard(entity_id)
        self._capability_waiting_cursors.pop(entity_id, None)
        self._climate_delivery.cancel(entity_id)
        self._attempted_preconditioning_events = {
            key for key in self._attempted_preconditioning_events if key[0] != entity_id
        }
        self._room_sensor_assist_generations[entity_id] = (
            self._room_sensor_assist_generation(entity_id) + 1
        )

    def _invalidate_changed_schedule_delivery(self, entity_id, previous_event):
        """Compare candidate authority explicitly at the mutation boundary."""
        now = dt_util.now()
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            self._invalidate_climate_delivery(entity_id)
            return
        if self._is_zone_override_active(entity_id, now):
            candidate = self.get_current_event(entity_id, planned_target_resolved=True, now=now)
        else:
            planned = self._planned_return.target(entity_id, now)
            if planned is not None:
                episode = self._planned_return.episode or {}
                try:
                    profiles = self._planned_return.profiles(target_from_mapping(episode, "destination"))
                    week = self._effective_schedule_from_profiles(profiles, entity_id)
                    arrival = dt_util.parse_datetime(episode.get("return_at"))
                    candidate = self._current_schedule_event_for_schedule(entity_id, week, dt_util.as_local(arrival)) if arrival is not None else None
                    if candidate is not None and candidate.action != ACTION_SET_TEMPERATURE:
                        candidate = None
                except (ValueError, KeyError, TypeError):
                    candidate = None
            else:
                week = self._effective_schedule(entity_id, zone)
                candidate = self._current_schedule_event_for_schedule(entity_id, week, now)
                if previous_event is not None and previous_event.target_when is not None and previous_event.target_when > now:
                    source = next((block for block in (week or {}).get(previous_event.weekday, [])
                                   if block.get("start") == previous_event.start), None)
                    if source is not None and self._preconditioning_window_is_valid(
                        entity_id, week, previous_event.when, previous_event.target_when):
                        candidate = replace(self._projection_event(entity_id, previous_event.weekday, source, previous_event.when),
                                            target_when=previous_event.target_when)
        if _event_control_intent(candidate) != _event_control_intent(previous_event):
            self._invalidate_climate_delivery(entity_id)

    def _blocks_for_entity_capabilities(
        self,
        entity_id: str,
        blocks: list[ScheduleBlock],
    ) -> list[ScheduleBlock]:
        """Return blocks with unsupported optional climate settings removed."""
        supported_options = self._supported_climate_options(entity_id)
        return [
            _filter_block_climate_options(block, supported_options)
            for block in blocks
        ]

    def _supported_climate_options(self, entity_id: str) -> dict[str, list[str]]:
        """Return supported optional climate settings for one entity."""
        supported = getattr(self._climate_manager, "supported_climate_options", None)
        if not callable(supported):
            return {}
        options = supported(entity_id)
        return options if isinstance(options, dict) else {}

    def _climate_options_for_entity(
        self,
        entity_id: str,
        options: dict[str, object],
    ) -> dict[str, object]:
        """Return only options supported by one entity."""
        supported_options = self._supported_climate_options(entity_id)
        if not supported_options:
            return {}
        return _filter_climate_options(options, supported_options)

    def _check_quick_adjustment(
        self, entity_id: str, expected_boost_start: str | None,
        expected_manual_start: str | None,
    ) -> None:
        """Check authority and version under the same lock as replacement."""
        self.ensure_managed_entity(entity_id)
        self._ensure_manual_control_mutation_allowed()
        now = dt_util.now()
        reasons = self._zone_pause_reasons(entity_id)
        if expected_manual_start is not None:
            manual = self._manual_control_status(entity_id, now)
            if (expected_boost_start is not None or len(reasons) != 1 or not manual
                    or manual["started_at"] != expected_manual_start
                    or manual["source"] != "explicit" or manual.get("until") is not None
                    or manual["policy"] != EXTERNAL_CHANGE_UNTIL_RESUMED):
                raise ValueError(f"The Manual adjustment for {entity_id} has changed or ended")
        else:
            active = self._get_active_zone_override(entity_id, now)
            if reasons or expected_boost_start is None or (
                expected_boost_start == "none" and active is not None
            ) or (
                expected_boost_start != "none" and (
                    not _is_boost_override(active) or active.get("started_at") != expected_boost_start
                )
            ):
                raise ValueError(f"The Boost for {entity_id} has changed or ended")
        allowed, reason = self._manual_adjustment_availability(
            entity_id, now, planned_target=self._planned_return.target(entity_id, now),
        )
        if not allowed or self._stopped:
            raise ValueError(f"Quick adjustment unavailable for {entity_id}: {reason or 'stopped'}")

    @staticmethod
    def _adjustment_start(now: datetime, previous_override: ZoneOverride | None) -> str:
        """Keep guarded edits distinct even on the same clock tick."""
        previous_start = (previous_override or {}).get("started_at")
        if previous_start:
            previous = dt_util.parse_datetime(previous_start)
            if previous is not None and previous.tzinfo is not None and previous >= now:
                now = previous + timedelta(microseconds=1)
        return now.isoformat()

    async def async_set_zone_boost(
        self,
        entity_id: str,
        temperature: float | None,
        until: str | None,
        hvac_mode: str | None = None,
        *,
        expected_boost_start: str | None = None,
        expected_manual_start: str | None = None,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        temperature_offset: float | None = None,
        fan_mode: str | None = None,
        humidity: float | None = None,
        preset_mode: str | None = None,
        swing_mode: str | None = None,
        swing_horizontal_mode: str | None = None,
    ) -> None:
        """Set a temporary boost override for one zone."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        # Expiry owns removal and lifecycle events. Do not overwrite even an
        # already-due canonical reason before that transaction completes.
        if expected_manual_start is None and self._zone_pause_reasons(entity_id):
            raise ValueError(f"Cannot start boost while {entity_id} is paused")
        relative_result = None
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            self._ensure_local_execution(entity_id)
            # Compare inside the same lock as replacement and cancellation. A
            # delayed card edit must never restart an expired or replaced Boost.
            editing = None
            if expected_manual_start is not None:
                if temperature_offset is not None:
                    raise ValueError("Changing Manual adjustment to Boost requires an absolute target")
                self._check_quick_adjustment(entity_id, expected_boost_start, expected_manual_start)
            if expected_boost_start is not None:
                active = self._get_active_zone_override(entity_id, dt_util.now())
                if expected_boost_start == "none":
                    if active is not None:
                        raise ValueError(f"A Boost is already active for {entity_id}")
                else:
                    if not _is_boost_override(active) or active.get("started_at") != expected_boost_start:
                        raise ValueError(f"The Boost for {entity_id} has changed or ended")
                    editing = active
                    if until is None:
                        until = active["until"]
                    if hvac_mode is None:
                        hvac_mode = active.get("hvac_mode")
            if not until:
                raise ValueError("A new Boost requires an end time")
            if temperature_offset is not None:
                if any(value is not None for value in (temperature, target_temp_low, target_temp_high)):
                    raise ValueError("temperature_offset cannot be combined with absolute targets")
                # Read once, before any await or retirement of assisted targets.
                # This reference is distinct from Boost's existing restore state.
                state = self.climate_state(entity_id)
                snapshot = self._climate_manager.climate_state_snapshot_from_state(entity_id, state)
                reference = {key: snapshot[key] for key in (
                    "temperature", ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH,
                ) if key in snapshot}
                if state is not None and any(
                    isinstance(state.attributes.get(key), bool) for key in reference
                ):
                    raise ValueError("A valid current equipment target is required for a relative Boost")
                minimum, maximum = self._climate_manager.temperature_limits(entity_id)
                relative_result = resolve_relative_boost(
                    reference, temperature_offset, minimum, maximum,
                    self.get_temperature_step(entity_id),
                    alignment=self._data["zones"][entity_id].get("target_temp_step_alignment", "minimum"),
                )
                normalized_target = relative_result.target
            else:
                target = temperature_target_from_mapping({
                    **({"temperature": temperature} if temperature is not None else {}),
                    **({ATTR_TARGET_TEMP_LOW: target_temp_low} if target_temp_low is not None else {}),
                    **({ATTR_TARGET_TEMP_HIGH: target_temp_high} if target_temp_high is not None else {}),
                })
                normalized_target = {
                    key: self.normalize_target_temperature(entity_id, value)
                    for key, value in target.items()
                }
            is_range = ATTR_TARGET_TEMP_LOW in normalized_target
            self._climate_manager.validate_temperature_target(
                entity_id,
                range_target=is_range,
                hvac_mode=hvac_mode,
                ensure_on=True,
            )
            if relative_result is not None and isinstance(self._climate_manager, GroupClimateManager):
                unit = self._climate_manager.temperature_unit(entity_id)
                for member in self._climate_manager.members(entity_id):
                    manager = self._physical_climate_manager
                    member_unit = manager.temperature_unit(member)
                    member_state = self._hass.states.get(member)
                    if member_state is None or member_state.state in ("unknown", "unavailable") or any(
                        isinstance(member_state.attributes.get(key), bool) for key in normalized_target
                    ):
                        raise ValueError("A valid current equipment target is required for every group member")
                    manager.validate_temperature_target(
                        member, range_target=is_range, hvac_mode=hvac_mode, ensure_on=True,
                    )
                    for value in normalized_target.values():
                        converted = absolute_temperature(value, unit, member_unit)
                        normalized = manager.normalize_target_temperature(member, converted)
                        if not math.isclose(normalized, converted, rel_tol=0, abs_tol=1e-6):
                            raise ValueError("Relative Boost target is incompatible with a group member's temperature grid")
            climate_options = self._climate_options_for_entity(
                entity_id,
                _climate_options(
                    fan_mode=fan_mode,
                    humidity=humidity,
                    preset_mode=preset_mode,
                    swing_mode=swing_mode,
                    swing_horizontal_mode=swing_horizontal_mode,
                ),
            )
            if editing is not None:
                climate_options = {**_climate_options_from_mapping(editing), **climate_options}
            await self._async_store_zone_boost(
                entity_id,
                until=until,
                target=normalized_target,
                hvac_mode=hvac_mode,
                climate_options=climate_options,
                editing=editing,
                expected_manual_start=expected_manual_start,
            )
            boost_override = self._data["zones"][entity_id]["override"]
        self.async_schedule_next_event()
        announced = False

        def resolve_boost() -> Delivery | None:
            current = self._get_active_zone_override(entity_id, dt_util.now())
            if not _is_boost_override(current):
                return None
            event = ClimateEvent(
                entity_id=entity_id,
                when=dt_util.now(),
                temperature=current.get("temperature"),
                target_temp_low=current.get(ATTR_TARGET_TEMP_LOW),
                target_temp_high=current.get(ATTR_TARGET_TEMP_HIGH),
                weekday="",
                start="",
                action=ACTION_SET_TEMPERATURE,
                hvac_mode=current.get("hvac_mode"),
                **_climate_options_from_mapping(current),
            )
            logbook_request = None

            async def apply() -> None:
                nonlocal logbook_request
                logbook_request = await self._async_apply_resolved_event_call(
                    event,
                    hvac_mode=event.hvac_mode,
                    source="boost",
                )

            async def commit(is_current: CurrentGuard) -> None:
                nonlocal announced
                await self._async_commit_resolved_event(
                    event,
                    hvac_mode=event.hvac_mode,
                    source="boost",
                    is_current=is_current,
                    logbook_request=logbook_request,
                )
                if announced or not is_current():
                    return
                await self._async_log_boost(
                    entity_id,
                    event.temperature,
                    str(current["until"]),
                    target_temp_low=event.target_temp_low,
                    target_temp_high=event.target_temp_high,
                    hvac_mode=event.hvac_mode,
                )
                if not is_current():
                    return
                announced = True
                self._async_fire_boost_started(
                    entity_id,
                    event.temperature
                    if event.temperature is not None
                    else event.target_temp_low,
                    str(current["until"]),
                    target_temp_low=event.target_temp_low,
                    target_temp_high=event.target_temp_high,
                    hvac_mode=event.hvac_mode,
                    fan_mode=event.fan_mode,
                    humidity=event.humidity,
                    preset_mode=event.preset_mode,
                    started_at=current["started_at"],
                    swing_mode=event.swing_mode,
                    swing_horizontal_mode=event.swing_horizontal_mode,
                )
                if current is boost_override:
                    unit_getter = getattr(self._climate_manager, "temperature_unit", None)
                    await self._boost_limit_notifications.async_update(
                        entity_id, boost_override, relative_result,
                        unit_getter(entity_id) if unit_getter else CELSIUS,
                        lambda: is_current() and not self._stopped,
                    )

            return Delivery(apply, commit)

        await self._climate_delivery.async_deliver(entity_id, resolve_boost)
        if entity_id in self._equipment_shutdown.timers:
            async def resume_boost():
                if self._data["zones"].get(entity_id, {}).get("override") is boost_override:
                    await self._climate_delivery.async_deliver(entity_id, resolve_boost)
            self._equipment_shutdown.continuations[entity_id] = resume_boost

    async def _async_store_zone_boost(
        self,
        entity_id: str,
        *,
        until: str,
        target: dict[str, float],
        hvac_mode: str | None,
        climate_options: dict[str, object],
        editing: ZoneOverride | None,
        expected_manual_start: str | None = None,
    ) -> None:
        """Persist one boost while the shared zone-override lock is held."""
        previous_reasons = self._zone_pause_reasons(entity_id)
        if previous_reasons and expected_manual_start is None:
            raise ValueError(f"Cannot start boost while {entity_id} is paused")
        previous_override = deepcopy(
            self._data["zones"][entity_id].get("override")
        )
        previous_session = self._preconditioning_sessions.get(entity_id)
        self._discard_preconditioning_session(entity_id, report=False)
        self._invalidate_climate_delivery(entity_id)
        try:
            await self._async_clear_room_sensor_assist(
                entity_id,
                restore=expected_manual_start is None,
                reason="boost_started",
            )
            stored_previous_state = (
                previous_override.get("previous_state")
                if _is_boost_override(previous_override)
                else None
            )
            previous_state = (
                dict(stored_previous_state)
                if isinstance(stored_previous_state, dict)
                else self._climate_manager.climate_state_snapshot(entity_id)
            )
            if not previous_state:
                raise ValueError(
                    f"Cannot start boost while {entity_id} state is unavailable"
                )

            now = dt_util.now()
            if editing is not None and self._get_active_zone_override(entity_id, now) is not editing:
                raise ValueError(f"The Boost for {entity_id} has changed or ended")
            if expected_manual_start is not None:
                self._check_quick_adjustment(entity_id, None, expected_manual_start)
                self._data["zones"][entity_id]["pauses"] = []
            override: ZoneOverride = {
                "type": "boost",
                "started_at": self._adjustment_start(now, previous_override),
                "until": until,
                **target,
                "previous_state": previous_state,
            }
            if hvac_mode is not None:
                override["hvac_mode"] = hvac_mode
            override.update(climate_options)

            self._data["zones"][entity_id]["override"] = override
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except (asyncio.CancelledError, Exception):
            self._data["zones"][entity_id]["override"] = previous_override
            if expected_manual_start is not None:
                self._data["zones"][entity_id]["pauses"] = previous_reasons
            if previous_session is not None:
                self._preconditioning_sessions[entity_id] = previous_session
            await self._async_restore_delivery_after_failed_mutation(entity_id)
            raise

        if expected_manual_start is not None:
            reason = "automatic_control_resumed"
            self._async_fire_zone_pause_reason(
                entity_id, previous_reasons[0], operation="removed", reason=reason,
            )
            self._async_fire_zone_resumed(entity_id, previous_override, reason=reason)
            await self._async_log_zone_resume(entity_id, reason=reason)
            self._async_fire_event(EVENT_TYPE_ZONE_CONTROL_CHANGED, {
                "entity_id": entity_id, "control_mode": "automatic",
                "previous_control_mode": "manual", "reason": "resumed",
            })
        if previous_session is not None:
            self._report_learning_interruption(previous_session)

    async def async_cancel_zone_boost(self, entity_id: str) -> None:
        """Cancel one active boost and restore the scheduled or previous state."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            override = self._data["zones"][entity_id].get("override")
            if not _is_boost_override(override):
                return

            self._invalidate_climate_delivery(entity_id)
            previous_return = self._data["zones"][entity_id].get("pending_boost_return")
            self._data["zones"][entity_id]["pending_boost_return"] = pending_boost_return(
                override, dt_util.now(), "manual")
            self._data["zones"][entity_id]["override"] = None
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                self._data["zones"][entity_id]["override"] = override
                if previous_return is None:
                    self._data["zones"][entity_id].pop("pending_boost_return", None)
                else:
                    self._data["zones"][entity_id]["pending_boost_return"] = previous_return
                await self._async_restore_delivery_after_failed_mutation(entity_id)
                raise
            await self._async_finish_zone_boost(
                entity_id,
                override,
                dt_util.now(),
                reason="manual",
            )
            self.async_schedule_next_event()

    async def _async_save_zone_pauses(
        self, entity_id: str, reasons: list[ZonePauseReason], override: ZoneOverride | None,
    ) -> None:
        """Commit a pause change while the caller owns the zone override lock."""
        # Storage writes the whole configuration. Don't expose a second zone's
        # proposed pause to the first write, even if the second write fails.
        # Device commands run outside this lock so unrelated rooms can proceed.
        async with self._zone_control_save_lock:
            zone = self._data["zones"][entity_id]
            previous_reasons = zone.get("pauses")
            previous_override = zone.get("override")
            zone["pauses"] = reasons
            zone["override"] = override
            try:
                with self._projection_save_scope(entities={entity_id}):
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                if previous_reasons is None:
                    zone.pop("pauses", None)
                else:
                    zone["pauses"] = previous_reasons
                zone["override"] = previous_override
                raise

    async def async_pause_zone(
        self,
        entity_id: str,
        *,
        until: str | None = None,
        until_next_block: bool = False,
        action: str = ZONE_PAUSE_ACTION_NONE,
        pause_id: str | None = None,
        expected_unpaused: bool = False,
        preserve_current_climate_state: bool = False,
        internal: bool = False,
        manual_policy: str | None = None,
        manual_source: str | None = None,
        duration_minutes: int | None = None,
        changed_fields: list[str] | None = None,
        adjustment_guard: tuple[str | None, str | None] | None = None,
    ) -> None:
        """Add or update one independently owned zone-pause reason."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        if until_next_block and (until is not None or duration_minutes is not None):
            raise ValueError("until_next_block cannot be combined with an explicit expiry or duration")
        if action not in ZONE_PAUSE_ACTION_OPTIONS:
            raise ValueError(f"Invalid zone pause action: {action}")
        if pause_id is not None:
            pause_id = validate_pause_id(pause_id)
            if pause_id == MANUAL_CONTROL_PAUSE_ID and not internal:
                raise ValueError("pause_id is reserved for Velair Manual adjustment")

        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            now = dt_util.now()
            current_reasons = self._active_zone_pause_reasons(entity_id, now)
            if expected_unpaused and current_reasons:
                raise ConfigurationResourceError("revision_conflict", "This zone already has an active pause")
            if until_next_block:
                until = self._next_schedule_block_until(entity_id, now)
                if until is None:
                    raise ValueError("No future schedule block is available for this zone")
            previous_override = deepcopy(
                self._data["zones"][entity_id].get("override")
            )
            was_paused = bool(current_reasons)
            previous_effective_action = (
                zone_pause_override_from_reasons(current_reasons) or {}
            ).get("action")
            operation = "added"
            turn_off_once = action == ZONE_PAUSE_ACTION_TURN_OFF_ONCE
            replaced_reasons: list[ZonePauseReason] = []
            # Only targeted holds use started_at as a revision. Ordinary
            # Manual sessions keep their original start on external changes.
            renew_manual_start = (
                pause_id == MANUAL_CONTROL_PAUSE_ID and manual_source == "explicit"
                and manual_policy == EXTERNAL_CHANGE_UNTIL_RESUMED
                and (adjustment_guard is not None or any(
                    reason.get("targeted_manual") for reason in current_reasons
                ))
            )
            started_at = self._adjustment_start(now, previous_override) if renew_manual_start else now.isoformat()
            next_reason: ZonePauseReason = {
                "started_at": started_at,
                "action": action,
            }
            if until is not None:
                next_reason["until"] = until
            if pause_id is not None:
                next_reason["pause_id"] = pause_id
                if pause_id == MANUAL_CONTROL_PAUSE_ID:
                    next_reason["manual_policy"] = (
                        manual_policy or EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK
                    )
                    next_reason["manual_source"] = manual_source or "external_change"
                    if renew_manual_start:
                        next_reason["targeted_manual"] = True
                    if duration_minutes is not None:
                        next_reason["duration_minutes"] = duration_minutes
                    next_reason["changed_fields"] = list(changed_fields or [])
                existing_index = next(
                    (index for index, reason in enumerate(current_reasons)
                     if reason.get("pause_id") == pause_id),
                    None,
                )
                if existing_index is not None:
                    existing = current_reasons[existing_index]
                    # Renewing the same hold must not undo an external turn-on.
                    turn_off_once = turn_off_once and existing.get("action") != action
                    unchanged = (
                        existing.get("action") == action
                        and existing.get("until") == until
                        and (
                            pause_id != MANUAL_CONTROL_PAUSE_ID
                            or (
                                existing.get("manual_policy")
                                == next_reason.get("manual_policy")
                                and existing.get("manual_source")
                                == next_reason.get("manual_source")
                                and existing.get("duration_minutes")
                                == next_reason.get("duration_minutes")
                                and existing.get("changed_fields", [])
                                == next_reason.get("changed_fields", [])
                            )
                        )
                    )
                    if unchanged and not renew_manual_start:
                        return
                    if not renew_manual_start:
                        next_reason["started_at"] = existing["started_at"]
                    current_reasons[existing_index] = next_reason
                    operation = "updated"
                else:
                    current_reasons.append(next_reason)
            else:
                # Calls without an ID retain their published manual authority.
                reserved_reasons = [
                    item for item in current_reasons
                    if item.get("pause_id") == MANUAL_CONTROL_PAUSE_ID
                ]
                replaced_reasons = [
                    item for item in current_reasons
                    if item.get("pause_id") != MANUAL_CONTROL_PAUSE_ID
                ]
                current_reasons = [*reserved_reasons, next_reason]

            override = zone_pause_override_from_reasons(current_reasons)
            next_effective_action = (override or {}).get("action")
            turn_off_once = turn_off_once and next_effective_action == ZONE_PAUSE_ACTION_TURN_OFF_ONCE
            delivery_changed = (
                not was_paused
                or turn_off_once
                or previous_effective_action != next_effective_action
            )

            previous_session = self._preconditioning_sessions.get(entity_id)
            offset_session_candidate = previous_session is not None and self._preconditioning_session_has_active_offset(previous_session)
            if not was_paused:
                self._discard_preconditioning_session(entity_id, report=False)
            if delivery_changed:
                self._invalidate_climate_delivery(entity_id)
            try:
                if not was_paused:
                    await self._async_retire_preconditioning_offset(
                        entity_id, now, force=True,
                        restore=(entity_id not in self._room_sensor_assist_states
                                 and action == ZONE_PAUSE_ACTION_NONE
                                 and not preserve_current_climate_state),
                    )
                    await self._async_clear_room_sensor_assist(
                        entity_id,
                        restore=(
                            action == ZONE_PAUSE_ACTION_NONE
                            and not preserve_current_climate_state
                        ),
                        reason="zone_paused",
                    )
                if adjustment_guard is not None:
                    self._check_quick_adjustment(entity_id, *adjustment_guard)
                await self._async_save_zone_pauses(entity_id, current_reasons, override)
            except (asyncio.CancelledError, Exception):
                if previous_session is not None:
                    if offset_session_candidate and self._preconditioning_session_offset_is_retired(previous_session):
                        self._report_learning_interruption(previous_session)
                    else:
                        self._preconditioning_sessions[entity_id] = previous_session
                    self._refresh_preconditioning_listener()
                if delivery_changed:
                    await self._async_restore_delivery_after_failed_mutation(entity_id)
                raise
            if not was_paused and previous_session is not None:
                self._report_learning_interruption(previous_session)
            if _is_boost_override(previous_override):
                await self._async_logbook(
                    self._message(
                        "Boost ended because the zone was paused",
                        "Refuerzo finalizado porque se pausó la zona",
                    ),
                    entity_id=entity_id,
                )
                self._async_fire_boost_ended(
                    entity_id,
                    previous_override,
                    reason="zone_paused",
                    restoration={"type": "none"},
                )
            if turn_off_once or (
                next_effective_action == ZONE_PAUSE_ACTION_TURN_OFF
                and previous_effective_action != ZONE_PAUSE_ACTION_TURN_OFF
            ):
                if self._temperature_migration_blocked:
                    return
                try:
                    await self._async_apply_event(
                        ClimateEvent(
                            entity_id=entity_id,
                            when=dt_util.now(),
                            temperature=None,
                            weekday=None,
                            start=None,
                            action=ACTION_TURN_OFF,
                        ),
                        source="zone_paused",
                        initial_pause=next_reason if turn_off_once else None,
                    )
                except HomeAssistantError:
                    # The pause was saved. Its expiry and notifications still
                    # apply even when the single physical attempt failed.
                    if not turn_off_once:
                        raise
                    _LOGGER.warning("Initial pause turn-off failed for %s", entity_id, exc_info=True)

            self.async_schedule_next_event()
            for replaced_reason in replaced_reasons:
                self._async_fire_zone_pause_reason(
                    entity_id,
                    replaced_reason,
                    operation="removed",
                    reason="replaced",
                )
            self._async_fire_zone_pause_reason(entity_id, next_reason, operation=operation)
            if not was_paused:
                self._async_fire_zone_paused(entity_id, override)
                await self._async_log_zone_pause(entity_id, override)

    async def async_update_external_change_policy(
        self, entity_id: str, policy: dict[str, object]
    ) -> dict[str, object]:
        """Serialize policy updates with external control transitions."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            self._ensure_manual_control_mutation_allowed()
            return await self._async_update_external_change_policy_locked(
                entity_id, policy
            )

    async def _async_update_external_change_policy_locked(
        self, entity_id: str, policy: dict[str, object]
    ) -> dict[str, object]:
        """Persist the default policy used by future external changes."""
        self.ensure_managed_entity(entity_id)
        if policy.get("action") not in EXTERNAL_CHANGE_POLICY_OPTIONS:
            raise ValueError("Invalid external change policy")
        zone = self._data["zones"][entity_id]
        previous_policy = deepcopy(zone["external_change_policy"])
        normalized = normalize_external_change_policy(
            {
                **previous_policy,
                **policy,
            }
        )
        # A concurrent policy write must not capture an uncommitted pause.
        async with self._zone_control_save_lock:
            zone["external_change_policy"] = normalized
            try:
                with self._projection_save_scope(entities={entity_id}):
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                zone["external_change_policy"] = previous_policy
                raise
        self._async_write_state()
        return normalized

    async def async_enter_manual_adjustment(
        self,
        entity_id: str,
        *,
        temperature: float | None = None,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        hvac_mode: str | None = None,
        expected_boost_start: str | None = None,
        expected_manual_start: str | None = None,
    ) -> None:
        """Hold live state by policy or apply a guarded target until resumed."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            self._ensure_manual_control_mutation_allowed()
            self.ensure_managed_entity(entity_id)
            fields = {
                ATTR_TEMPERATURE: temperature, ATTR_TARGET_TEMP_LOW: target_temp_low,
                ATTR_TARGET_TEMP_HIGH: target_temp_high,
            }
            target = {key: value for key, value in fields.items() if value is not None}
            if target or any(value is not None for value in (hvac_mode, expected_boost_start, expected_manual_start)):
                self._check_quick_adjustment(entity_id, expected_boost_start, expected_manual_start)
                if not hvac_mode or hvac_mode == "off":
                    raise ValueError("An explicit target requires an active HVAC mode")
                normalized = {
                    key: self.normalize_target_temperature(entity_id, value)
                    for key, value in temperature_target_from_mapping(target).items()
                }
                self._climate_manager.validate_temperature_target(
                    entity_id, range_target=ATTR_TARGET_TEMP_LOW in normalized,
                    hvac_mode=hvac_mode, ensure_on=True,
                )
                await self._async_enter_manual_adjustment_locked(
                    entity_id, policy={"action": EXTERNAL_CHANGE_UNTIL_RESUMED},
                    source="explicit", changed_fields=list(normalized),
                    observed_snapshot={ATTR_HVAC_MODE: hvac_mode, **normalized},
                    expected_boost_start=expected_boost_start, expected_manual_start=expected_manual_start,
                )
                return
            if self._manual_control_status(entity_id, dt_util.now()) is not None:
                raise ValueError(f"Manual adjustment is already active for {entity_id}")
            zone = self._data.get("zones", {}).get(entity_id)
            persisted_policy = normalize_external_change_policy(
                zone.get("external_change_policy") if isinstance(zone, dict) else None
            )
            if persisted_policy["action"] == EXTERNAL_CHANGE_KEEP_AUTOMATIC:
                persisted_policy = {
                    **persisted_policy,
                    "action": EXTERNAL_CHANGE_UNTIL_RESUMED,
                }
            await self._async_enter_manual_adjustment_locked(
                entity_id,
                policy=persisted_policy,
                source="explicit",
                changed_fields=[],
                live_snapshot=True,
            )

    def _next_schedule_block_until(self, entity_id: str, now: datetime) -> str | None:
        """Resolve the next nominal start independently of active overrides."""
        schedule = self._effective_schedule(entity_id, self._data["zones"][entity_id])
        if schedule is None:
            return None
        now_utc = dt_util.as_utc(now)
        for day_offset in range(8):
            event_date = now.date() + timedelta(days=day_offset)
            starts: list[datetime] = []
            for block in schedule[WEEKDAYS[event_date.weekday()]]:
                start = _parse_start_time(block["start"])
                if start is None:
                    continue
                occurrences = _local_schedule_occurrences(event_date, start, now.tzinfo)
                # A repeated DST wall time represents only one weekly transition.
                if any(dt_util.as_utc(item) <= now_utc for item in occurrences):
                    continue
                starts.append(min(occurrences, key=dt_util.as_utc))
            if starts:
                return min(starts, key=dt_util.as_utc).isoformat()
        return None

    def _manual_control_until(
        self,
        entity_id: str,
        policy: dict[str, object],
        now: datetime,
        *,
        preserve_existing: bool,
    ) -> str | None:
        action = policy["action"]
        if action == EXTERNAL_CHANGE_FOR_DURATION:
            return (now + timedelta(minutes=int(policy["duration_minutes"]))).isoformat()
        if action != EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK:
            return None
        existing = self._manual_control_status(entity_id, now)
        if preserve_existing and existing is not None:
            until = existing.get("until")
            return until if isinstance(until, str) else None

        zone = self._data["zones"][entity_id]
        previous_reasons = zone.get("pauses", [])
        previous_override = zone.get("override")
        remaining = [
            item for item in previous_reasons
            if item.get("pause_id") != MANUAL_CONTROL_PAUSE_ID
        ]
        zone["pauses"] = remaining
        zone["override"] = zone_pause_override_from_reasons(remaining)
        try:
            next_event = next(
                (
                    event for event in sorted(
                        self._iter_future_events(now),
                        key=lambda item: dt_util.as_utc(item.target_when or item.when),
                    )
                    if event.entity_id == entity_id
                ),
                None,
            )
        finally:
            zone["pauses"] = previous_reasons
            zone["override"] = previous_override
        return (
            (next_event.target_when or next_event.when).isoformat()
            if next_event is not None
            else (
                existing.get("until")
                if existing is not None and isinstance(existing.get("until"), str)
                else None
            )
        )

    async def async_handle_external_climate_change(
        self,
        entity_id: str,
        *,
        changed_fields: list[str],
        previous: dict[str, object],
        current: dict[str, object],
        observed_snapshot: dict[str, object] | None = None,
        change_context: dict[str, object] | None = None,
        reassert_if_current: Callable[[], bool] | None = None,
    ) -> None:
        """Serialize an external control transition with other zone overrides."""
        physical_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        if physical_entity_id != entity_id and observed_snapshot is not None:
            group_snapshot = self._climate_manager.climate_state_snapshot(entity_id)
            if isinstance(self._climate_manager, GroupClimateManager):
                observed_snapshot = self._climate_manager._convert_snapshot(observed_snapshot,
                    self._physical_climate_manager.temperature_unit(physical_entity_id),
                    self._climate_manager.temperature_unit(entity_id))
            group_snapshot.setdefault("group_members", {})[physical_entity_id] = observed_snapshot
            observed_snapshot = group_snapshot
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=physical_entity_id)
            if self._manual_control_mutation_blocked():
                return
            await self._async_handle_external_climate_change_locked(
                entity_id,
                changed_fields=changed_fields,
                previous=previous,
                current=current,
                observed_snapshot=observed_snapshot,
                change_context=change_context,
                reassert_if_current=reassert_if_current,
            )

    async def _async_handle_external_climate_change_locked(
        self,
        entity_id: str,
        *,
        changed_fields: list[str],
        previous: dict[str, object],
        current: dict[str, object],
        observed_snapshot: dict[str, object] | None = None,
        change_context: dict[str, object] | None = None,
        reassert_if_current: Callable[[], bool] | None = None,
    ) -> None:
        """Apply the configured policy to an external climate change."""
        self.ensure_managed_entity(entity_id)
        self._prepare_runtime_projection(configuration=True, refresh_horizon=True)
        zone = self._data["zones"][entity_id]
        # Options-only blocks are point-in-time commands. They own neither
        # target nor HVAC mode, including device-derived changes after a preset.
        suspended_return = False
        if "hvac_mode" in changed_fields and self._current_hvac_mode(entity_id) == "off":
            suspended_return = self._planned_return.mark_temperature_only_suspended(entity_id)
        active_event = self._resolve_authoritative_delivery_event(entity_id)
        if (
            active_event is not None
            and active_event.action == ACTION_SET_CLIMATE_OPTIONS
        ):
            return
        configured_policy = zone["external_change_policy"]
        now = dt_util.now()
        existing_override = self._get_active_zone_override(entity_id, now)
        existing_manual = self._manual_control_status(entity_id, now)
        session_policy: dict[str, object] = configured_policy
        source = "external_change"
        if existing_manual is not None:
            session_policy = {
                "action": existing_manual["policy"],
                "duration_minutes": existing_manual.get(
                    "duration_minutes",
                    configured_policy.get(
                        "duration_minutes", DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES
                    ),
                ),
            }
            source = str(existing_manual.get("source", source))
        event_data: dict[str, object] = {
            "entity_id": entity_id,
            "changed_fields": changed_fields,
            "previous": previous,
            "current": current,
            "policy": session_policy["action"],
        }
        if change_context:
            event_data["ha_context"] = change_context
        self._async_fire_event(
            EVENT_TYPE_EXTERNAL_CLIMATE_CHANGE_DETECTED,
            event_data,
        )
        if suspended_return or (active_event is not None and active_event.temperature_only):
            # HVAC remains externally owned. Disappearing targets during a power
            # transition describe capabilities, rather than a manual setpoint.
            owned_fields = [field for field in changed_fields if field != "hvac_mode"
                            and not ("hvac_mode" in changed_fields and
                                     (_finite_float_or_none(current.get(field)) is None or
                                      _finite_float_or_none(previous.get(field)) is None))]
            if "hvac_mode" in changed_fields:
                self._discard_preconditioning_session(entity_id)
            if "hvac_mode" in changed_fields and self._current_hvac_mode(entity_id) == "off":
                await self._async_clear_room_sensor_assist(
                    entity_id, restore=False, reason="temperature_only_off"
                )
            if not owned_fields:
                if self._current_hvac_mode(entity_id) != "off":
                    await self._async_refresh_room_sensor_assist_from_current_event(entity_id)
                self.async_schedule_next_event()
                return
            changed_fields = owned_fields
            if suspended_return and session_policy["action"] == EXTERNAL_CHANGE_KEEP_AUTOMATIC:
                self.async_schedule_next_event()
                return
        if (
            existing_manual is None
            and session_policy["action"] == EXTERNAL_CHANGE_KEEP_AUTOMATIC
        ):
            if not zone["enabled"]:
                return
            if reassert_if_current is not None and not reassert_if_current():
                return
            authoritative_event = self._resolve_authoritative_delivery_event(entity_id)
            if authoritative_event is None:
                return
            await self._async_apply_event(
                authoritative_event,
                source="external_change_reasserted",
            )
            return
        profile_paused = self._profile_zone_behavior(entity_id)["behavior"] == "pause"
        eligible = existing_manual is not None or (
            zone["enabled"]
            and self.mode == MODE_AUTO
            and not profile_paused
        )
        if (
            existing_override is not None
            and existing_manual is None
            and not _is_boost_override(existing_override)
        ):
            if (
                _is_pause_override(existing_override)
                and existing_override.get("action") == ZONE_PAUSE_ACTION_TURN_OFF
            ):
                await self._climate_delivery.async_serialize(
                    entity_id,
                    lambda: self._climate_manager.async_turn_off(entity_id),
                )
            return
        if not eligible:
            return
        if observed_snapshot is not None:
            # Captured in the state-change callback before Room Assist or
            # another Velair delivery can mutate the live entity state.
            external_snapshot = dict(observed_snapshot)
        else:
            # Compatibility for internal callers: changed event values remain
            # safer than rebuilding intent from a potentially newer live state.
            external_snapshot = {
                field: value for field, value in current.items() if value is not None
            }
        if active_event is not None and active_event.temperature_only:
            external_snapshot = {key: value for key, value in external_snapshot.items()
                                 if key in ("temperature", "target_temp_low", "target_temp_high") and value is not None}
            external_snapshot["temperature_only"] = True
        await self._async_enter_manual_adjustment_locked(
            entity_id,
            policy=session_policy,
            source=source,
            changed_fields=changed_fields,
            observed_snapshot=external_snapshot,
        )

    async def _async_enter_manual_adjustment_locked(
        self,
        entity_id: str,
        *,
        policy: dict[str, object],
        source: str,
        changed_fields: list[str],
        observed_snapshot: dict[str, object] | None = None,
        live_snapshot: bool = False,
        expected_boost_start: str | None = None,
        expected_manual_start: str | None = None,
    ) -> None:
        """Enter Manual adjustment through the shared serialized delivery path."""
        self.ensure_managed_entity(entity_id)
        zone = self._data["zones"][entity_id]
        action = policy.get("action")
        if action not in MANUAL_ADJUSTMENT_POLICY_OPTIONS:
            raise ValueError("Invalid Manual adjustment policy")
        now = dt_util.now()
        existing_manual = self._manual_control_status(entity_id, now)
        other_reasons = [
            reason
            for reason in self._active_zone_pause_reasons(entity_id, now)
            if reason.get("pause_id") != MANUAL_CONTROL_PAUSE_ID
        ]
        if existing_manual is None:
            if not zone["enabled"]:
                raise ValueError(f"Manual adjustment is not allowed while {entity_id} is disabled")
            if self.mode != MODE_AUTO:
                raise ValueError("Manual adjustment requires Automatic scheduling")
            if self._profile_zone_behavior(entity_id)["behavior"] == "pause" and self._planned_return.target(entity_id, now) is None:
                raise ValueError("Manual adjustment is not allowed while the active Profile pauses this climate")
            if other_reasons:
                raise ValueError("Manual adjustment is not allowed while the climate is paused")

        duration_minutes = int(
            policy.get("duration_minutes", DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES)
        )
        until = self._manual_control_until(
            entity_id,
            {"action": action, "duration_minutes": duration_minutes},
            now,
            preserve_existing=(
                existing_manual is not None
                and action == EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK
            ),
        )

        async def transition() -> None:
            guarded = expected_boost_start is not None or expected_manual_start is not None
            snapshot = (
                self._climate_manager.climate_state_snapshot(entity_id)
                if live_snapshot
                else dict(observed_snapshot or {})
            )
            if not snapshot:
                raise ValueError(
                    f"Manual adjustment is unavailable while {entity_id} is unknown or unavailable"
                )
            await self.async_pause_zone(
                entity_id,
                until=until,
                pause_id=MANUAL_CONTROL_PAUSE_ID,
                preserve_current_climate_state=True,
                internal=True,
                manual_policy=str(action),
                manual_source=source,
                duration_minutes=(
                    duration_minutes
                    if action == EXTERNAL_CHANGE_FOR_DURATION
                    else None
                ),
                changed_fields=changed_fields,
                adjustment_guard=(expected_boost_start, expected_manual_start) if guarded else None,
            )
            # Preserve this observation only while no newer intent supersedes it.
            generation = self._room_sensor_assist_generation(entity_id)
            context = self._delivery_authority_context(entity_id)

            def current():
                return (generation == self._room_sensor_assist_generation(entity_id)
                        and context == self._delivery_authority_context(entity_id)
                        and not self._stopped and not self._temperature_migration_blocked
                        and self.mode == MODE_AUTO
                        and not self._is_external_execution(entity_id)
                        and not self._pending_external_change_blocks_delivery(entity_id))

            try:
                with delivery_guard(current):
                    check_delivery()
                    effective = self._get_active_zone_override(entity_id, dt_util.now())
                    if (_is_pause_override(effective)
                            and effective.get("action") == ZONE_PAUSE_ACTION_TURN_OFF):
                        await self._climate_manager.async_turn_off(entity_id)
                    else:
                        await self._climate_manager.async_restore_state(entity_id, snapshot)
            except DeliverySuperseded:
                return

        transition_error: Exception | None = None
        try:
            await self._climate_delivery.async_serialize(entity_id, transition)
        except Exception as err:
            transition_error = err
        manual = self._manual_control_status(entity_id, dt_util.now())
        if transition_error is not None and manual is not None:
            _LOGGER.error(
                "Failed to preserve the climate state for %s after Manual adjustment was persisted",
                entity_id,
                exc_info=(
                    type(transition_error),
                    transition_error,
                    transition_error.__traceback__,
                ),
            )
        if existing_manual is None and manual is not None:
            event_data: dict[str, object] = {
                "entity_id": entity_id,
                "control_mode": "manual",
                "previous_control_mode": "automatic",
                "policy": action,
                "source": source,
                "started_at": manual.get("started_at"),
            }
            if until is not None:
                event_data["until"] = until
            if action == EXTERNAL_CHANGE_FOR_DURATION:
                event_data["duration_minutes"] = duration_minutes
            self._async_fire_event(EVENT_TYPE_ZONE_CONTROL_CHANGED, event_data)
        self._async_write_state()
        if transition_error is not None:
            raise transition_error

    async def async_resume_automatic_control(self, entity_id: str) -> None:
        """Serialize automatic resume with other zone control transitions."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            self._ensure_manual_control_mutation_allowed()
            await self._async_resume_automatic_control_locked(entity_id)

    async def _async_resume_automatic_control_locked(self, entity_id: str) -> None:
        """Return one zone to automatic control and apply current intent."""
        self.ensure_managed_entity(entity_id)
        was_active = self._manual_control_status(entity_id, dt_util.now()) is not None
        await self.async_resume_zone(
            entity_id,
            pause_id=MANUAL_CONTROL_PAUSE_ID,
            apply_current_schedule=False,
            reason="automatic_control_resumed",
            internal=True,
        )
        if (
            was_active
            and self.mode == MODE_AUTO
            and not self._is_zone_override_active(entity_id, dt_util.now())
        ):
            try:
                await self.async_apply_current_schedule(
                    entity_id, source="automatic_control_resumed"
                )
            except Exception:
                _LOGGER.exception(
                    "Failed to reapply current intent after resuming %s",
                    entity_id,
                )
        if was_active:
            self._async_fire_event(
                EVENT_TYPE_ZONE_CONTROL_CHANGED,
                {
                    "entity_id": entity_id,
                    "control_mode": "automatic",
                    "previous_control_mode": "manual",
                    "reason": "resumed",
                },
            )
        self._async_write_state()

    async def async_resume_zone(
        self,
        entity_id: str,
        *,
        apply_current_schedule: bool = True,
        pause_id: str | None = None,
        resume_all: bool | None = None,
        reason: str = "manual",
        internal: bool = False,
        expected_pause: dict | None = None,
    ) -> None:
        """Resume automatic schedule execution for one zone."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        if expected_pause is not None:
            if entity_id != requested_entity_id:
                raise ConfigurationResourceError("revision_conflict", "Zone ownership changed")
            if not isinstance(expected_pause, dict) or resume_all is not None:
                raise ValueError("A targeted resume requires a single pause")
            if pause_id is not None and pause_id != expected_pause.get("pause_id"):
                raise ValueError("pause_id must match the selected pause")
            pause_id = expected_pause.get("pause_id")
        if pause_id is not None:
            pause_id = validate_pause_id(pause_id)
            if pause_id == MANUAL_CONTROL_PAUSE_ID and (not internal or expected_pause is not None):
                raise ValueError("pause_id is reserved for Velair Manual adjustment")
        if pause_id is not None and resume_all is not None:
            raise ValueError("pause_id and resume_all cannot be used together")
        if pause_id is None and resume_all is False:
            raise ValueError("resume_all: false requires pause_id")

        async with self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            reasons = self._zone_pause_reasons(entity_id)
            if pause_id is not None or expected_pause is not None:
                # The UI can select an unnamed pause without clearing owners
                # added after it opened. Check the selection under the same lock.
                removed = [item for item in reasons if item.get("pause_id") == pause_id]
                remaining = [item for item in reasons if item.get("pause_id") != pause_id]
                if expected_pause is not None and (
                    len(removed) != 1
                    or self._pause_reason_expired(removed[0], dt_util.now())
                    or any(removed[0].get(key) != expected_pause.get(key)
                           for key in ("pause_id", "started_at", "action", "until"))
                ):
                    raise ConfigurationResourceError("revision_conflict", "The selected pause changed or ended")
            else:
                removed = [
                    item for item in reasons
                    if item.get("pause_id") != MANUAL_CONTROL_PAUSE_ID
                ]
                remaining = [
                    item for item in reasons
                    if item.get("pause_id") == MANUAL_CONTROL_PAUSE_ID
                ]
            if not removed:
                return

            previous_override = deepcopy(self._data["zones"][entity_id].get("override"))
            remaining_override = zone_pause_override_from_reasons(remaining)
            # Another owner may still need a pending Off on reconnect.
            if not remaining_override or remaining_override["action"] != ZONE_PAUSE_ACTION_TURN_OFF:
                self._invalidate_climate_delivery(entity_id)
            try:
                await self._async_save_zone_pauses(entity_id, remaining, remaining_override)
            except (asyncio.CancelledError, Exception):
                await self._async_restore_delivery_after_failed_mutation(entity_id)
                raise
            for removed_reason in removed:
                self._async_fire_zone_pause_reason(
                    entity_id, removed_reason, operation="removed", reason=reason
                )

            if not remaining:
                self._async_fire_zone_resumed(entity_id, previous_override, reason=reason)
                await self._async_log_zone_resume(entity_id, reason=reason)
            if not remaining and apply_current_schedule and self.mode == MODE_AUTO:
                await self.async_apply_current_schedule(
                    entity_id,
                    source="zone_resumed",
                )

            self.async_schedule_next_event()

    def get_target_format_policy(self, entity_id, zone_config=None):
        """Expose backend-owned representation policy for one managed climate."""
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        resolver = getattr(self._climate_manager, "target_format_policy", None)
        if resolver is not None:
            return resolver(entity_id, self._data["zones"][entity_id] if zone_config is None else zone_config)
        from .target_format_policy import resolve_target_format_policy
        state = self.climate_state(entity_id)
        return resolve_target_format_policy(entity_id, state.attributes if state else {},
            self._data["zones"][entity_id] if zone_config is None else zone_config,
            available=state is not None)

    def preview_target_range_policy(self, entity_id, target_range_modes, expected_revision, corrections=None):
        entity_id = self.owner_for_entity(entity_id)
        from .target_policy_review import build_policy_review
        return build_policy_review(self, entity_id, target_range_modes, expected_revision, corrections)[1]

    async def async_update_zone_delivery_retries(
        self, entity_id: str, enabled: bool, expected_revision: int,
    ) -> None:
        """Change retry policy without reapplying or superseding the current target."""
        if not isinstance(enabled, bool):
            raise ValueError("automatic_delivery_retries must be a boolean")
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        async with self._profile_mutation_lock, self._zone_override_lock(entity_id):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            self._ensure_local_execution(entity_id)
            revision = self._data.get("configuration_revision", 0)
            if type(expected_revision) is not int or expected_revision != revision:
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            zone = self._data["zones"][entity_id]
            previous = zone.get("automatic_delivery_retries", _MISSING)
            if zone.get("automatic_delivery_retries", True) == enabled:
                return
            if enabled:
                zone.pop("automatic_delivery_retries", None)
            else:
                zone["automatic_delivery_retries"] = False
            self._data["configuration_revision"] = revision + 1
            try:
                with self._projection_save_scope(entities=[]):
                    await self._async_save_data()
            except (asyncio.CancelledError, Exception):
                if previous is _MISSING:
                    zone.pop("automatic_delivery_retries", None)
                else:
                    zone["automatic_delivery_retries"] = previous
                self._data["configuration_revision"] = revision
                raise
            self._schedule_projection.publish_delivery_retries(entity_id, enabled, revision + 1)
            self._configuration_resources.publish_revision(revision + 1)
            if not enabled:
                self._climate_delivery.disable_retries(entity_id)
            self._async_write_state()

    async def async_update_zone_target_temp_step_alignment(
        self, entity_id: str, target_temp_step_alignment: str, expected_revision: int,
    ) -> None:
        """Realign zone-owned targets in the same transaction as the policy."""
        from .models import validate_target_temp_step_alignment

        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        alignment = validate_target_temp_step_alignment(target_temp_step_alignment)
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            if expected_revision != self._data.get("configuration_revision", 0):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            if self._data["zones"][entity_id].get("target_temp_step_alignment", "minimum") == alignment:
                return
            candidate = deepcopy(self._data)
            zone = candidate["zones"][entity_id]
            if alignment == "zero":
                zone["target_temp_step_alignment"] = alignment
            else:
                zone.pop("target_temp_step_alignment", None)
            if entity_id in candidate.get("room_groups", {}):
                self._validate_group_alignment(entity_id, zone)
            # Normal validation writes back independent days only. A day can
            # also mix a preset with local blocks, or bind local targets to
            # shared hours. Keep those references and realign only local data.
            scope: ScheduleScope = {}
            for destination, source in destinations(candidate):
                if destination["entity_id"] != entity_id:
                    continue
                scope[(destination.get("profile_key"), entity_id)] = ScheduleEdit(FULL_WEEK)
                for day, blocks in source["schedule"].items():
                    if any("preset_key" in block for block in blocks):
                        source["schedule"][day] = self._snap_blocks_for_entity(
                            entity_id, blocks, zone_config=zone,
                        )
                for link in source.get("template_links", {}).values():
                    for slot, binding in link.get("bindings", {}).items():
                        link["bindings"][slot] = self._snap_blocks_for_entity(
                            entity_id, [binding], zone_config=zone,
                        )[0]
            await self._async_commit_configuration(
                candidate, expected_revision, allow_room_assist_stop=True, scope=scope,
            )

    async def async_update_zone_range_reference(self, entity_id, target_range_reference, expected_revision):
        """Persist the shared thermal reference before retiring runtime intent."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        from .target_format_policy import validate_range_reference
        self.ensure_managed_entity(entity_id)
        reference = validate_range_reference(target_range_reference)
        modes = self._climate_manager.supported_hvac_modes(entity_id)
        saved = self._data["zones"][entity_id].get("target_range_reference", {})
        if any(mode not in modes and saved.get(mode) != boundary for mode, boundary in reference.items()):
            raise ValueError("Range references require an advertised heating or cooling mode")
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            candidate = deepcopy(self._data)
            candidate["zones"][entity_id]["target_range_reference"] = reference
            await self._async_commit_configuration(candidate, expected_revision, allow_room_assist_stop=True)
        self._async_write_state()

    async def async_apply_target_range_policy(self, entity_id, target_range_modes, expected_revision, corrections=None):
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        from .target_policy_review import build_policy_review
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            candidate, preview = build_policy_review(self, entity_id, target_range_modes, expected_revision, corrections)
            if not preview["can_apply"]:
                raise ConfigurationResourceError("incompatible_configuration",
                    "Resolve affected schedules and active temporary targets before saving", preview["affected_blocks"] + preview["temporary_blockers"])
            await self._async_commit_configuration(candidate, expected_revision, allow_room_assist_stop=True)
        self._async_write_state()

    def _resolved_resource_week(self, data, entity_id, zone, *, validate=False, days=FULL_WEEK):
        """Resolve a week, or validate selected local days without adapting siblings."""
        schedule = self._raw_resource_week(data, zone, validate=validate)
        references = bool(zone.get("template_links")) or any("preset_key" in block for blocks in zone.get("schedule", {}).values() for block in blocks)
        zero_aligned = data["zones"][entity_id].get("target_temp_step_alignment") == "zero"
        if not validate and not references and not zero_aligned:
            return schedule
        if zero_aligned:
            aligned_temperature_limits(
                *self._climate_manager.temperature_limits(entity_id),
                self.get_temperature_step(entity_id, zone_config=data["zones"][entity_id]), "zero",
            )
        strict_week = validate or self._is_external_execution(entity_id)
        validate = validate or references
        if days != FULL_WEEK and not self._is_external_execution(entity_id):
            # A partial validation result is for the editor only. Providers take
            # complete weeks, so their capability checks must include every day.
            schedule = {day: schedule[day] for day in WEEKDAYS if day in days}
        for day, raw in schedule.items():
            try:
                schedule[day] = self._adapt_resource_blocks(
                    entity_id, raw, validate=validate, zone_config=data["zones"][entity_id],
                )
            except TemperatureLimitError:
                # A first link elsewhere must not disable an independent day.
                # Preserve its original timeline. Delivery checks each target.
                if (strict_week or day in zone.get("template_links", {})
                        or any("preset_key" in block for block in zone["schedule"][day])):
                    raise
        if validate and self._is_external_execution(entity_id) and self._external_execution is not None:
            self._external_execution.ensure_schedule_supported(entity_id, schedule)
        return schedule

    def _raw_resource_week(self, data, source, *, validate=False):
        """Reuse only pure materialization; climate adaptation stays fresh.

        A content key also protects private control readers from in-place
        changes while an observation scope is active. Candidate validation is
        deliberately independent, and no result survives that scope.
        """
        values = self._observation_values
        if values is None or validate or data is not self._data:
            return resolve_week(data, source)
        try:
            signature = _week_input_key([
                source.get("schedule", {}), source.get("template_links", {}),
                data.get("templates", []), data.get("block_presets", []),
            ])
        except TypeError:
            # Keep the original resolver's behavior for malformed or unusual
            # inputs instead of letting cache-key construction replace errors.
            return resolve_week(data, source)
        weeks = values.setdefault(("raw_weeks", ""), {})
        if signature not in weeks:
            if len(weeks) >= _MAX_OBSERVATION_WEEKS:
                return resolve_week(data, source)
            epoch = self._observation_epoch
            result = resolve_week(data, source)
            if epoch != self._observation_epoch:
                return self._raw_resource_week(data, source, validate=validate)
            weeks[signature] = deepcopy(result)
        return deepcopy(weeks[signature])

    def _adapt_resource_blocks(self, entity_id, raw, *, validate=True, zone_config=None):
        blocks = self._blocks_for_entity_capabilities(entity_id, raw)
        if validate:
            self.ensure_blocks_in_temperature_limits(entity_id, blocks, zone_config=zone_config)
            supported_modes = getattr(self._climate_manager, "supported_hvac_modes", lambda _id: [])(entity_id)
            for block in blocks:
                if block.get("hvac_mode") and supported_modes and block["hvac_mode"] not in supported_modes:
                    raise ValueError(f"HVAC mode {block['hvac_mode']} is not supported by {entity_id}")
        return self._snap_blocks_for_entity(entity_id, blocks, zone_config=zone_config)

    @measure_save_phase("validation")
    def _validate_configuration_resources(self, data, *, scope: ScheduleScope | None = None):
        """Keep global integrity checks, limit adaptation to submitted schedules."""
        validate_preconditioning_dependencies(data.get("zones", {}))
        from .schedule_resources import validate_reference_graph
        validate_reference_graph(data)
        from .day_layouts import validate_day_layout_references
        validate_day_layout_references(data)
        names = set()
        keys = set()
        if not isinstance(data.get("block_presets", []), list):
            raise ConfigurationResourceError("incompatible_configuration", "Stored preset library must be a list")
        for preset in data.get("block_presets", []):
            if not isinstance(preset, dict):
                raise ConfigurationResourceError("incompatible_configuration", "Invalid stored climate preset")
            if not isinstance(preset.get("key"), str) or not preset["key"] or preset["key"] in keys:
                raise ValueError("Duplicate or invalid preset key")
            if not isinstance(preset.get("name"), str) or not preset["name"].strip() or preset["name"].strip().casefold() in names:
                raise ValueError("Preset names must be non-empty and unique")
            keys.add(preset["key"])
            names.add(preset["name"].strip().casefold())
            validate_block_preset_color(preset.get("color"))
            normalize_config(preset["config"])
        failures = []
        error_code = "incompatible_configuration"
        for destination, zone in destinations(data):
            try:
                self.ensure_managed_entity(destination["entity_id"])
                key = (destination.get("profile_key"), destination["entity_id"])
                if scope is not None and key not in scope:
                    continue
                edit = scope[key] if scope is not None else None
                days = edit.days if edit else FULL_WEEK
                entity = destination["entity_id"]
                if edit and edit.preset_key:
                    if not self._is_external_execution(entity):
                        # All references share exactly the same configuration.
                        # Validate it once per destination, including indirect uses.
                        config = resolve_binding(data, {"preset_key": edit.preset_key})
                        self._adapt_resource_blocks(
                            entity, [{"start": "00:00", **config}], zone_config=data["zones"][entity],
                        )
                    else:
                        self._resolved_resource_week(data, entity, zone, validate=True)
                    continue
                links = zone.get("template_links")
                if links:
                    links.update(normalize_links({day: links[day] for day in days if day in links}))
                resolved = self._resolved_resource_week(
                    data, destination["entity_id"], zone, validate=True, days=days,
                )
                for day in days:
                    if day not in zone.get("template_links", {}) and not any("preset_key" in block for block in zone["schedule"][day]):
                        zone["schedule"][day] = resolved[day]
            except (ValueError, KeyError, TypeError, AttributeError) as err:
                failures.append({**destination, "message": str(err)})
                if isinstance(err, ConfigurationResourceError):
                    error_code = err.code
        if failures:
            messages = "; ".join(f"{failure['entity_id']}: {failure['message']}" for failure in failures)
            raise ConfigurationResourceError(error_code, f"Configuration is invalid for one or more destinations: {messages}", failures)

    def _validate_carried_targets(self, candidate, scope, affected, before, selected):
        """An edit can uncover yesterday's target by moving or clearing a block."""
        now = dt_util.now()
        for entity in affected:
            profile_key, behavior = self._profile_effect_from_profiles(selected, entity)
            uses_profile = behavior["behavior"] == "schedule"
            edit = scope.get((profile_key if uses_profile else None, entity))
            if not edit or edit.days == FULL_WEEK or self._is_external_execution(entity):
                continue
            week = resolve_week(candidate, behavior if uses_profile else candidate["zones"][entity])
            active = self._current_schedule_event_for_schedule(entity, week, now)
            if active is None or active.weekday in edit.days:
                continue
            old = self._current_schedule_event_for_schedule(entity, before[entity], now)
            if old and (old.weekday, old.start) == (active.weekday, active.start):
                continue
            block = next(b for b in week[active.weekday] if b["start"] == active.start)
            self._adapt_resource_blocks(entity, [block], zone_config=candidate["zones"][entity])

    async def _async_commit_configuration(self, candidate, expected_revision=None, *, allow_room_assist_stop=False,
                                          preset_appearance_only=False, scope: ScheduleScope | None = None):
        state = {"persisted": False}
        options = {"preset_appearance_only": True} if preset_appearance_only else {}
        if scope is not None:
            options["scope"] = scope
        task = asyncio.create_task(self._async_commit_configuration_owned(
            candidate, expected_revision, commit_state=state, allow_room_assist_stop=allow_room_assist_stop,
            **options))
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            if not state["persisted"]:
                task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
            raise

    async def _async_commit_configuration_owned(self, candidate, expected_revision=None, *, commit_state,
                                                allow_room_assist_stop=False, preset_appearance_only=False,
                                                scope: ScheduleScope | None = None):
        if expected_revision is not None and expected_revision != self._data.get("configuration_revision", 0):
            raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
        if not preset_appearance_only:
            self._prepare_runtime_projection(configuration=True, refresh_horizon=True)
        from .day_layouts import validate_day_layout_references
        def execution_configuration(data):
            # Resource commits own only these fields. Settings, return routines
            # and portable replacement have separate mutation paths; runtime
            # overrides can change after the candidate snapshot is captured.
            presets = data.get("block_presets", [])
            if isinstance(presets, list):
                presets = [preset_schedule_input(preset) for preset in presets]
            comparable = {
                "zones": {entity: {field: deepcopy(zone[field]) for field in (
                    "schedule", "template_links", "target_range_modes", "target_range_reference",
                    "target_temp_step_alignment",
                ) if field in zone} for entity, zone in data["zones"].items()},
                "profiles": deepcopy(data.get("profiles", [])),
                "templates": deepcopy(data.get("templates", [])),
                "block_presets": presets,
            }
            for profile in comparable["profiles"]:
                # Chooser visibility changes presentation, never execution.
                profile.pop("show_in_active_setup", None)
            for _destination, zone in destinations(comparable):
                zone.pop("day_layout_key", None)
                # UI drafts emit an empty map for unlinked schedules; it has
                # the same execution meaning as a missing optional field.
                if zone.get("template_links") == {}:
                    zone.pop("template_links")
            return comparable
        if preset_appearance_only or execution_configuration(candidate) == execution_configuration(self._data):
            fields = ("block_presets", "configuration_revision")
            previous_layouts = {}
            if not preset_appearance_only:
                if scope:
                    self._validate_configuration_resources(candidate, scope=scope)
                validate_day_layout_references(candidate)
                fields += ("profiles",)
                for entity, zone in self._data["zones"].items():
                    previous_layouts[entity] = zone.get("day_layout_key", _MISSING)
                    zone["day_layout_key"] = candidate["zones"][entity].get("day_layout_key", "individual")
            previous = {field: self._data[field] for field in fields if field in self._data}
            if not preset_appearance_only:
                self._data["profiles"] = deepcopy(candidate.get("profiles", []))
            self._data["block_presets"] = deepcopy(candidate.get("block_presets", []))
            self._data["configuration_revision"] = self._data.get("configuration_revision", 0) + 1
            try:
                with measure_save_phase("storage"):
                    with self._projection_save_scope(entities=() if preset_appearance_only else None):
                        await self._async_save_data()
                    if preset_appearance_only:
                        presets = self._data["block_presets"]
                        revision = self._data["configuration_revision"]
                        self._schedule_projection.publish_preset_appearance(presets, revision)
                        self._configuration_resources.publish_preset_appearance(presets, revision)
                    else:
                        self._prepare_runtime_projection(configuration=True)
                commit_state["persisted"] = True
            except (asyncio.CancelledError, Exception):
                for field in fields:
                    if field in previous:
                        self._data[field] = previous[field]
                    else:
                        self._data.pop(field, None)
                for entity, layout in previous_layouts.items():
                    zone = self._data["zones"][entity]
                    if layout is _MISSING:
                        zone.pop("day_layout_key", None)
                    else:
                        zone["day_layout_key"] = layout
                raise
            self._async_write_state()
            return
        self._validate_configuration_resources(candidate, scope=scope)
        previous = deepcopy(self._data)
        # Compare only the affected destinations. A broken, unrelated linked
        # week must not prevent a repair, or be normalized by another edit.
        targets = set(candidate["zones"]) if scope is None else {entity for _, entity in scope}
        selected = self._selection_profiles(data=candidate)
        alignment_changed = {
            entity for entity, zone in candidate["zones"].items()
            if zone.get("target_temp_step_alignment", "minimum")
            != self._data["zones"][entity].get("target_temp_step_alignment", "minimum")
        }
        before = {}
        affected = set()
        for entity in targets:
            # Alignment belongs to the zone even when a Profile pauses its schedule.
            if scope is not None and entity not in alignment_changed:
                owner, behavior = self._profile_effect_from_profiles(selected, entity)
                key = owner if behavior["behavior"] == "schedule" else None
                if behavior["behavior"] == "pause" or (key, entity) not in scope:
                    continue
            before[entity] = self._effective_schedule(entity, self._data["zones"][entity])
            try:
                next_week = self._effective_schedule_from_profiles(selected, entity, data=candidate)
            except TemperatureLimitError:
                # An already unresolved week can be repaired over several edits.
                # Never turn a working week into an unresolvable one.
                if scope is None or before[entity] is not None:
                    raise
                next_week = None
            if before[entity] != next_week:
                affected.add(entity)
        candidate["configuration_revision"] = self._data.get("configuration_revision", 0) + 1
        policy_changed = {entity for entity in candidate["zones"] if candidate["zones"][entity].get("target_range_modes") != self._data["zones"][entity].get("target_range_modes")}
        reference_changed = {entity for entity in candidate["zones"] if candidate["zones"][entity].get("target_range_reference") != self._data["zones"][entity].get("target_range_reference")}
        reference_changed.update(alignment_changed)
        policy_changed.update(reference_changed)
        affected.update(policy_changed)
        lock_targets = targets if scope is not None else set(affected)
        async with timed_save_lock(self._profile_zone_mutation_scope(lock_targets), "zone_lock_wait"):
            events = {}
            automatic_actions = []
            deferred_entities = policy_changed if allow_room_assist_stop else set()
            async def commit_serialized():
                nonlocal events, automatic_actions
                for entity in alignment_changed:
                    now = dt_util.now()
                    if (_is_boost_override(self._get_active_zone_override(entity, now))
                            or self._manual_control_status(entity, now) is not None):
                        raise ValueError("End Boost or manual adjustment before changing temperature step alignment")
                self._validate_configuration_resources(candidate, scope=scope)
                if scope is not None:
                    self._validate_carried_targets(candidate, scope, affected, before, selected)
                automatic_actions = []
                if policy_changed:
                    from .target_policy_review import temporary_policy_review
                    blockers, automatic_actions = temporary_policy_review(
                        self, candidate, policy_changed, allow_room_assist_stop=allow_room_assist_stop)
                    if blockers:
                        raise ConfigurationResourceError("incompatible_configuration", "Resolve active temporary targets before changing their format", blockers)
                automatic_actions.extend({"entity_id": entity} for entity in reference_changed
                    if not any(action["entity_id"] == entity for action in automatic_actions))
                events = {entity: self.get_active_target_event(entity) for entity in affected}
                # Keep runtime zone dictionaries live across an awaited storage save.
                configuration_fields = ("schedule", "template_links", "day_layout_key", "target_range_modes",
                                        "target_range_reference", "target_temp_step_alignment")
                library_fields = ("block_presets", "templates", "profiles", "configuration_revision")
                for entity, zone in self._data["zones"].items():
                    for field in configuration_fields:
                        if field in candidate["zones"][entity]:
                            zone[field] = deepcopy(candidate["zones"][entity][field])
                        else:
                            zone.pop(field, None)
                for field in library_fields:
                    if field in candidate:
                        self._data[field] = deepcopy(candidate[field])
                for entity in affected - deferred_entities:
                    self._invalidate_changed_schedule_delivery(entity, events[entity])
                try:
                    with measure_save_phase("storage"):
                        with self._projection_save_scope():
                            await self._async_save_data()
                        self._prepare_runtime_projection(configuration=True)
                    commit_state["persisted"] = True
                except (asyncio.CancelledError, Exception):
                    for entity, zone in self._data["zones"].items():
                        for field in configuration_fields:
                            if field in previous["zones"][entity]:
                                zone[field] = previous["zones"][entity][field]
                            else:
                                zone.pop(field, None)
                    for field in library_fields:
                        if field in previous:
                            self._data[field] = previous[field]
                        else:
                            self._data.pop(field, None)
                    for entity in affected - deferred_entities:
                        await self._async_restore_delivery_after_failed_mutation(entity)
                    raise
                for entity in reference_changed:
                    self._discard_preconditioning_session(entity, report=False)
                for action in automatic_actions:
                    self._invalidate_climate_delivery(action["entity_id"])
                    try:
                        await self._async_clear_room_sensor_assist(
                            action["entity_id"], restore=False, reason="target_format_changed"
                        )
                    except Exception:
                        _LOGGER.exception("Failed to finish Room Assist cleanup after saving target format for %s", action["entity_id"])
                for entity in deferred_entities:
                    self._invalidate_changed_schedule_delivery(entity, events[entity])
            # Policy transitions wait for physical Room Assist work before
            # rechecking live state, persisting, and retiring incompatible work.
            # This must run in the shielded commit's task: nested delivery is
            # reentrant only for its current owner.
            policy_entities = sorted(deferred_entities)
            async def serialize_policy(index=0):
                if index == len(policy_entities):
                    await commit_serialized()
                else:
                    await self._climate_delivery.async_serialize(
                        policy_entities[index], lambda: serialize_policy(index + 1)
                    )
            await serialize_policy()
            # Base delivery attempts acquire their own lock; release the policy
            # boundary before reconciling through the normal recovery path.
            now = dt_util.now()
            for entity in affected:
                zone = self._data["zones"][entity]
                after = self._effective_schedule(entity, zone)
                if before[entity] == after and entity not in policy_changed:
                    continue
                with measure_save_phase("reconcile"):
                    await self._async_finalize_schedule_mutation(
                        entity, events[entity], now, reason="schedule_changed",
                        force_apply=any(action["entity_id"] == entity for action in automatic_actions),
                    )
                if self._is_external_execution(entity) and self._external_execution is not None and after is not None:
                    try:
                        with measure_save_phase("external_publish"):
                            await self._async_publish_effective_external_schedule(entity, zone_locked=True)
                    except Exception:
                        _LOGGER.exception("Failed to publish updated schedule for %s", entity)

        if lock_targets:
            self.async_schedule_next_event()
        self._async_write_state()

    async def async_set_block_preset(self, name, config, key=None, *, expected_revision=None, color=_MISSING):
        """Create or edit a preset while retaining the color of legacy edits."""
        async with self._profile_mutation_lock:
            if expected_revision is None:
                raise ConfigurationResourceError("revision_conflict", "Preset edits require a configuration revision")
            key = key or uuid4().hex
            presets = list(self._data.get("block_presets", []))
            preset = {"key": key, "name": name.strip(), "config": normalize_config(config)}
            index = next((index for index, item in enumerate(presets) if item["key"] == key), None)
            appearance_only = (
                color is not _MISSING and index is not None
                and preset == preset_schedule_input(presets[index])
            )
            if color is _MISSING:
                color = presets[index].get("color") if index is not None else None
            if (color := validate_block_preset_color(color)) is not None:
                preset["color"] = color
            if index is None:
                presets.append(preset)
            else:
                presets[index] = preset
            candidate = {"block_presets": presets}
            if not appearance_only:
                candidate = deepcopy({**self._data, **candidate})
            await self._async_commit_configuration(
                candidate, expected_revision, preset_appearance_only=appearance_only,
                scope=None if appearance_only else shared_scope(candidate, "presets", key),
            )
            return key

    async def async_update_block_preset(self, key, fields, *, operation="update", clear_fields=()):
        """Atomically patch an existing preset using the current stored snapshot."""
        async with self._profile_mutation_lock:
            if self._temperature_migration_blocked:
                raise ValueError("Velair is stopped until the temperature-data migration is resolved")
            preset = referenced_resource(self._data, "block_presets", key)
            if preset is None:
                raise ConfigurationResourceError("reference_not_found", f"Unknown climate preset: {key}")
            config = updated_preset_config(preset["config"], fields, operation=operation, clear_fields=clear_fields)
            if config == preset["config"]:
                return
            candidate = deepcopy(self._data)
            referenced_resource(candidate, "block_presets", key)["config"] = config
            await self._async_commit_configuration(
                candidate, self._data.get("configuration_revision", 0), scope=shared_scope(candidate, "presets", key),
            )

    async def async_delete_block_preset(self, key, *, expected_revision=None):
        async with self._profile_mutation_lock:
            if expected_revision is None:
                raise ConfigurationResourceError("revision_conflict", "Preset edits require a configuration revision")
            usages = resource_usages(self._data)["presets"].get(key, [])
            if usages:
                raise ConfigurationResourceError("resource_in_use", "Climate preset is in use", usages)
            candidate = deepcopy(self._data)
            candidate["block_presets"] = [item for item in candidate.get("block_presets", []) if item["key"] != key]
            if len(candidate["block_presets"]) == len(self._data.get("block_presets", [])):
                raise ValueError(f"Unknown climate preset: {key}")
            await self._async_commit_configuration(candidate, expected_revision, scope={})

    def _schedule_template_update_candidate(self, name, blocks, key=None, *, assignments=None, expected_revision=None):
        if expected_revision is not None and expected_revision != self._data.get("configuration_revision", 0):
            raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Template name is required")
        key = key or uuid4().hex
        usages = resource_usages(self._data)["templates"].get(key, [])
        existing = next((item for item in self._data.get("templates", []) if item["key"] == key), None)
        if usages and any(not block.get("slot_id") for block in blocks):
            # New slots may omit identity; existing ones must explicitly preserve it.
            existing_starts = {block["start"] for block in existing["blocks"]}
            if any(not block.get("slot_id") and block["start"] in existing_starts for block in blocks):
                raise ValueError("Linked template edits require stable slot IDs")
        normalized = template_blocks(blocks)
        old_ids = {block["slot_id"] for block in existing["blocks"]} if existing else set()
        new_ids = {block["slot_id"] for block in normalized}
        template = {"key": key, "name": name.strip(), "blocks": normalized}
        provider_errors = {}
        for usage in usages:
            entity = usage["entity_id"]
            if self._is_external_execution(entity) and self._external_execution is not None:
                try:
                    execution = self._data["zones"][entity].get("execution", {})
                    available = getattr(self._external_execution, "ensure_provider_available", None)
                    if available is not None:
                        available(entity, execution.get("provider"))
                except ValueError as err:
                    provider_errors[entity] = str(err)

        def validate_binding(destination, binding):
            entity = destination["entity_id"]
            self.ensure_managed_entity(entity)
            config = resolve_binding(self._data, binding)
            effective = self._adapt_resource_blocks(entity, [{"start": "00:00", **config}])[0]
            effective = {field: value for field, value in effective.items() if field != "start"}
            if entity not in provider_errors and self._is_external_execution(entity) and self._external_execution is not None:
                self._external_execution.ensure_block_supported(entity, effective)
            return effective

        candidate, allocation = allocate_template_update(self._data, template, validate_binding, assignments, blocked_entities=set(provider_errors))
        destination_errors = []
        resolved_destinations = []
        pending = {destination_identity(item["destination"]) for item in allocation["pending"]}
        for destination, zone in destinations(candidate):
            affected = [usage for usage in usages if all(usage.get(field) == value for field, value in destination.items())]
            if not affected:
                continue
            entity = destination["entity_id"]
            ready = [usage for usage in affected if destination_identity(usage) not in pending]
            if not ready and entity not in provider_errors:
                continue
            if entity in provider_errors:
                error = {"code": "provider_unavailable", "message": provider_errors[entity]}
            else:
                try:
                    week = self._resolved_resource_week(
                        candidate, entity, zone, validate=True, days={usage["weekday"] for usage in ready},
                    )
                    metadata = resolution_metadata(candidate, zone, week)
                except (ValueError, KeyError, TypeError, AttributeError) as err:
                    error = {"code": getattr(err, "code", "incompatible_configuration"), "message": str(err)}
                else:
                    for usage in ready:
                        day = usage["weekday"]
                        resolved_destinations.append({"destination": usage, "blocks": week[day], "metadata": metadata[day]})
                    continue
            for usage in affected:
                failure = {"destination": usage, **error}
                destination_errors.append(failure)
                resolved_destinations.append({"destination": usage, "error": failure})
        resolved_template_blocks = [{"start": slot["start"], "slot_id": slot["slot_id"], **resolve_binding(candidate, {field: value for field, value in slot.items() if field not in ("start", "slot_id")})} for slot in normalized]
        preview = {"template": template, "resolved_template_blocks": resolved_template_blocks, "resolved_destinations": resolved_destinations, "usages": usages, "required_assignments": [{**usage, "slot_ids": sorted(new_ids - old_ids)} for usage in usages if new_ids - old_ids and usage.get("mode", "hours") == "hours"], "added_slot_ids": sorted(new_ids - old_ids), "removed_slot_ids": sorted(old_ids - new_ids), "configuration_revision": self._data.get("configuration_revision", 0), **allocation, "destination_errors": destination_errors}
        return candidate, preview

    def preview_schedule_template_update(self, name, blocks, key=None, *, assignments=None, expected_revision=None):
        return self._schedule_template_update_candidate(name, blocks, key, assignments=assignments, expected_revision=expected_revision)[1]

    def preview_template_application(self, **request):
        from .template_application import build_template_application
        return build_template_application(self, request)[1]

    async def async_apply_template_application(self, **request):
        from .template_application import build_template_application
        async with self._profile_mutation_lock:
            if self._temperature_migration_blocked:
                raise ValueError("Resolve the temperature-data migration before applying a template")
            candidate, preview = build_template_application(self, request)
            if not preview["can_apply"]:
                error = ConfigurationResourceError("incomplete_application", "Review all groups before applying the template")
                error.details = preview
                raise error
            await self._async_commit_configuration(
                candidate, request["expected_revision"], scope=application_scope(candidate, request),
            )

    def preview_daily_schedule(self, entity_id, weekday, blocks=None, *, template_link=None):
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        if weekday not in WEEKDAYS or (blocks is None) == (template_link is None):
            raise ValueError("Provide blocks or template_link")
        candidate = deepcopy(self._data)
        zone = candidate["zones"][entity_id]
        zone.setdefault("template_links", {}).pop(weekday, None)
        zone["schedule"][weekday] = normalize_schedule_blocks(blocks) if blocks is not None else []
        if template_link is not None:
            zone["template_links"].update(normalize_links({weekday: template_link}))
        resolved = self._resolved_resource_week(candidate, entity_id, zone, validate=True, days={weekday})
        return {"blocks": resolved[weekday], "materialized_blocks": self._materialized_resource_day(candidate, entity_id, zone, weekday, resolved=resolved), "configuration_revision": self._data.get("configuration_revision", 0)}

    def _materialized_resource_day(self, data, entity_id, zone, weekday, *, resolved=None):
        """Keep live presets, but use destination-adapted values for manual copies."""
        concrete = (resolved if resolved is not None else self._resolved_resource_week(data, entity_id, zone, validate=True))[weekday]
        by_start = {block["start"]: block for block in concrete}
        raw = materialize_day(data, zone, weekday, resolve_presets=False)
        return [deepcopy(block if "preset_key" in block else by_start[block["start"]]) for block in raw]

    def preview_profile(self, profile):
        raw = deepcopy(profile)
        raw.setdefault("key", uuid4().hex)
        normalized = validate_climate_profiles([raw], list(self._data["zones"]))[0]
        self._validate_profile(normalized)
        resolved = {entity: self._resolved_resource_week(self._data, entity, zone, validate=True) for entity, zone in normalized["zones"].items() if zone["behavior"] == "schedule"}
        materialized = {entity: {day: self._materialized_resource_day(self._data, entity, zone, day, resolved=resolved[entity]) for day in WEEKDAYS} for entity, zone in normalized["zones"].items() if zone["behavior"] == "schedule"}
        return {"profile": normalized, "resolved_schedules": resolved, "materialized_schedules": materialized, "configuration_revision": self._data.get("configuration_revision", 0)}

    def get_configuration_resources(self):
        """Read detached resources built by the committed producer."""
        return self._configuration_resources.snapshot()

    def _resolved_template_blocks_safe(self, template):
        try:
            return [{"start": slot["start"], "slot_id": slot["slot_id"], **resolve_binding(self._data, {field: value for field, value in slot.items() if field not in ("start", "slot_id")})} for slot in template_blocks(template["blocks"])]
        except (ValueError, KeyError, TypeError, AttributeError):
            return None

    async def async_set_daily_schedule(self, entity_id, weekday, blocks=None, *, template_link=None, unlink_template=False, expected_revision=None):
        return await self.async_set_schedule_days(entity_id, [weekday], blocks, template_link=template_link, unlink_template=unlink_template, expected_revision=expected_revision, _legacy=True)

    async def async_set_schedule_days(self, entity_id, weekdays=None, blocks=None, *, template_link=None, unlink_template=False, day_layout_key=None, expected_revision=None, _legacy=False):
        """Commit selected days and presentation together, without partial saves."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        days = weekdays if weekdays is not None else []
        if not isinstance(days, (list, tuple)) or any(day not in WEEKDAYS for day in days) or len(set(days)) != len(days):
            raise ValueError("Provide unique valid weekdays")
        if days and (blocks is None) == (template_link is None):
            raise ValueError("Provide blocks or template_link")
        if not days and (day_layout_key is None or blocks is not None or template_link is not None):
            raise ValueError("Provide days or a day layout change")
        async with timed_save_lock(self._profile_mutation_lock, "configuration_lock_wait"):
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            if not _legacy and expected_revision is None:
                raise ConfigurationResourceError("revision_conflict", "Grouped edits require a configuration revision")
            candidate = deepcopy(self._data)
            zone = candidate["zones"][entity_id]
            links = zone.setdefault("template_links", {}) if days else zone.get("template_links", {})
            if (template_link is not None or any(day in links for day in days) or any("preset_key" in block for block in blocks or [])) and expected_revision is None:
                raise ConfigurationResourceError("revision_conflict", "Linked day edits require a configuration revision")
            for day in days:
                if template_link is not None:
                    links.update(normalize_links({day: template_link}))
                    zone["schedule"][day] = []
                else:
                    if day in links and not unlink_template:
                        raise ConfigurationResourceError("unlink_required", "Explicitly unlink template hours first")
                    links.pop(day, None)
                    zone["schedule"][day] = normalize_schedule_blocks(blocks)
            if day_layout_key is not None:
                zone["day_layout_key"] = day_layout_key
            await self._async_commit_configuration(
                candidate, expected_revision, scope=default_scope([entity_id], days) if days else None,
            )

    async def async_copy_day_schedule(self, entity_id, source_weekday, target_weekdays, *, target_entity_ids=None, expected_revision=None):
        """Clone a saved day atomically, preserving its resource references."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            if self._temperature_migration_blocked:
                raise ValueError("Velair is stopped until the temperature-data migration is resolved")
            self.ensure_managed_entity(entity_id)
            if source_weekday not in WEEKDAYS:
                raise ValueError("Invalid source weekday")
            if not isinstance(target_weekdays, (list, tuple)) or not target_weekdays or any(day not in WEEKDAYS for day in target_weekdays):
                raise ValueError("Provide one or more valid target weekdays")
            targets = [entity_id] if target_entity_ids is None else target_entity_ids
            if not isinstance(targets, (list, tuple)) or not targets:
                raise ValueError("Provide one or more managed target climates")
            targets = list(dict.fromkeys(self.owner_for_entity(target) for target in targets))
            for target in targets:
                self.ensure_managed_entity(target)
            source = self._data["zones"][entity_id]
            link = deepcopy(source.get("template_links", {}).get(source_weekday))
            blocks = deepcopy(source["schedule"][source_weekday])
            candidate = deepcopy(self._data)
            for target in targets:
                zone = candidate["zones"][target]
                for day in target_weekdays:
                    if link is None:
                        zone.setdefault("template_links", {}).pop(day, None)
                        zone["schedule"][day] = deepcopy(blocks)
                    else:
                        zone.setdefault("template_links", {})[day] = deepcopy(link)
                        zone["schedule"][day] = []
            await self._async_commit_configuration(
                candidate, self._data.get("configuration_revision", 0) if expected_revision is None else expected_revision,
                scope=default_scope(targets, target_weekdays),
            )

    async def async_clear_schedule(self, entity_id, weekday=None):
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self.ensure_managed_entity(entity_id)
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            candidate = deepcopy(self._data)
            zone = candidate["zones"][entity_id]
            for day in WEEKDAYS if weekday is None else [weekday]:
                if day not in WEEKDAYS:
                    raise ValueError("Invalid weekday")
                zone.setdefault("template_links", {}).pop(day, None)
                zone["schedule"][day] = []
            await self._async_commit_configuration(
                candidate, scope=default_scope([entity_id], WEEKDAYS if weekday is None else [weekday]),
            )

    async def async_set_schedule_template(self, name, blocks, key=None, *, assignments=None, expected_revision=None):
        async with self._profile_mutation_lock:
            candidate, preview = self._schedule_template_update_candidate(name, blocks, key, assignments=assignments, expected_revision=expected_revision)
            if preview["usages"] and expected_revision is None:
                raise ConfigurationResourceError("revision_conflict", "Linked template edits require a revision")
            if assignments is not None:
                supplied = {destination_identity(item): set(item["bindings"]) for item in assignments}
                required = set(preview["added_slot_ids"])
                if any(supplied.get(destination_identity(usage), set()) != required for usage in preview["usages"] if usage.get("mode", "hours") == "hours"):
                    raise ConfigurationResourceError("incomplete_assignments", "Explicit assignments must cover every new slot and linked destination")
            if preview["pending"]:
                raise ConfigurationResourceError("incomplete_assignments", "Complete the pending template assignments before saving", preview["pending"])
            if preview["destination_errors"]:
                raise ConfigurationResourceError("incompatible_configuration", "Linked schedules are incompatible", preview["destination_errors"])
            template = preview["template"]
            await self._async_commit_configuration(
                candidate, expected_revision, scope=shared_scope(candidate, "templates", template["key"]),
            )
            return template["key"]

    async def async_reorder_library(self, library: str, ordered_ids: list[str], *, expected_revision: int) -> None:
        """Persist display metadata without editing resources or executing schedules."""
        async with self._profile_mutation_lock:
            if type(expected_revision) is not int or expected_revision != self._data.get("configuration_revision", 0):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            next_settings = reordered_settings(self._data, library, ordered_ids)
            if ordered_ids == [item["id" if library in ("room_groups", "shared_demand_groups") else "key"]
                               for item in ordered_library_items(self._data, library)]:
                return
            previous_settings = self._data["settings"]
            previous_revision = self._data.get("configuration_revision", 0)
            committed = {"persisted": False}

            async def save_order():
                self._data["settings"] = next_settings
                self._data["configuration_revision"] = previous_revision + 1
                try:
                    with self._projection_save_scope(entities=[]):
                        await self._async_save_data()
                    committed["persisted"] = True
                except BaseException:
                    self._data["settings"] = previous_settings
                    self._data["configuration_revision"] = previous_revision
                    raise
                self._prepare_runtime_projection(configuration=True, entities=[], clear_applied=False)
                self._async_write_state()

            task = asyncio.create_task(save_order())
            try:
                await asyncio.shield(task)
            except asyncio.CancelledError:
                if not committed["persisted"]:
                    task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
                raise

    def get_hvac_compatibility_groups(self) -> list[dict]:
        """Return committed physical membership, never a staged settings edit."""
        return deepcopy(self._hvac_compatibility_groups)

    @callback
    def _publish_hvac_compatibility_groups(self) -> None:
        """Reconfigure observation only after a successful settings commit."""
        groups = self._data["settings"].get("hvac_compatibility_groups", [])
        if groups == self._hvac_compatibility_groups:
            return
        self._hvac_compatibility_groups = groups
        if self.hvac_compatibility_changed is not None:
            try:
                self.hvac_compatibility_changed(self.get_hvac_compatibility_groups())
            except Exception:
                _LOGGER.exception("Could not refresh the HVAC compatibility monitor")

    async def async_update_settings(
        self, settings: dict, *, expected_revision: int | None = None
    ) -> PanelSettingsData:
        """Update persisted panel settings."""
        async with self._profile_mutation_lock:
            if expected_revision is not None and (
                type(expected_revision) is not int
                or expected_revision != self._data.get("configuration_revision", 0)
            ):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed, reload before saving")
            return await self._async_update_settings_locked(settings)

    async def _async_update_settings_locked(self, settings: dict) -> PanelSettingsData:
        """Serialize panel settings with configuration and supply transactions."""
        if "library_order" in settings:
            raise ValueError("Use the library reorder operation to change display order")
        if isinstance(settings.get("outdoor_sensors"), dict):
            settings = {**settings, "outdoor_sensors": {
                **self._data["settings"].get("outdoor_sensors", {}),
                **settings["outdoor_sensors"],
            }}
        next_settings = normalize_panel_settings(
            {
                **self._data["settings"],
                **settings,
            },
            list(self._data["zones"]),
            physical_entities=self._configured_physical_entities(),
        )
        previous_settings = self._data["settings"]
        previous_revision = self._data.get("configuration_revision", 0)
        revision_changed = any(
            next_settings.get(field) != previous_settings.get(field)
            for field in ("unit_order", "zone_order", "hvac_compatibility_groups", "outdoor_sensors")
        )
        self._data["settings"] = next_settings
        if revision_changed:
            self._data["configuration_revision"] = previous_revision + 1
        try:
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except BaseException:
            self._data["settings"] = previous_settings
            self._data["configuration_revision"] = previous_revision
            raise
        self._publish_hvac_compatibility_groups()
        previous = previous_settings.get("outdoor_sensors", {})
        current = next_settings.get("outdoor_sensors", {})
        if previous != current:
            replan = previous.get("temperature_entity_id") != current.get("temperature_entity_id") and any(
                config.get("enabled") and config.get("use_outdoor_temperature")
                and config.get("use_global_outdoor_temperature")
                for config in self._schedule_projection.preconditioning.values()
            )
            self._publish_outdoor_sources(replan)
        else:
            self._async_write_state()
        return next_settings

    @callback
    def _publish_outdoor_sources(self, replan: bool) -> None:
        """Refresh readings and subscriptions only after a successful save."""
        self._async_update_comfort_snapshots(fire_events=True)
        if replan:
            self.async_schedule_next_event(configuration=False)
        else:
            self._refresh_comfort_listener()
            self._async_write_state()

    async def async_apply_outdoor_sensors(
        self, zone_ids: list[str] | None = None, fields: list[str] | None = None,
        replace_custom=_MISSING, *, expected_revision: int, assignments: list[dict] | None = None,
    ) -> None:
        """Assign references once, retaining each zone's explicit IDs and switches."""
        async with self._profile_mutation_lock, self._preconditioning_learning_mutation_lock:
            revision = self._data.get("configuration_revision", 0)
            if type(expected_revision) is not int or expected_revision != revision:
                raise ConfigurationResourceError("revision_conflict", "Configuration changed, reload before saving")
            if assignments is not None and replace_custom is not _MISSING:
                raise ValueError("Specify replacement per assignment")
            changes = list(assignment_changes(
                self._data, zone_ids, fields,
                False if replace_custom is _MISSING else replace_custom, assignments,
            ))
            if not changes:
                return
            previous = [(container, key, container.get(key)) for container, key, _ in changes]
            for container, key, value in changes:
                container[key] = value
            self._data["configuration_revision"] = revision + 1
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
            except BaseException:
                self._data["configuration_revision"] = revision
                for container, key, value in previous:
                    if value is None:
                        container.pop(key, None)
                    else:
                        container[key] = value
                raise
            self._prepare_runtime_projection(configuration=True)
            self._publish_outdoor_sources(any(key == "preconditioning" for _, key, _ in changes))

    async def async_set_zone_execution(
        self, entity_id: str, provider: str | None
    ) -> None:
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        async with self._profile_mutation_lock:
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            await self._async_set_zone_execution_locked(entity_id, provider)

    async def _async_set_zone_execution_locked(
        self, entity_id: str, provider: str | None
    ) -> None:
        """Change persisted execution ownership through the provider subsystem."""
        # This endpoint is also the escape hatch back to local execution, so it
        # must remain callable while the zone is externally owned.
        self.ensure_managed_entity(entity_id)
        if provider is not None and entity_id in self._data.get("room_groups", {}):
            raise ValueError("Room groups use local execution")
        if provider is not None and (self._data["zones"][entity_id].get("preconditioning", {}).get("master_entity_id") or any(zone.get("preconditioning", {}).get("master_entity_id") == entity_id for zone in self._data["zones"].values())):
            raise ValueError("Unlink preconditioning dependencies before changing execution ownership")
        if self._external_execution is None:
            raise ValueError("External schedule execution is unavailable")
        if provider is not None:
            self._external_execution.ensure_provider_available(entity_id, provider)

        try:
            async with self._zone_override_lock(entity_id):
                zone = self._data["zones"][entity_id]
                effective_schedule = (
                    self._effective_schedule(entity_id, zone)
                    if provider is not None
                    else None
                )
                if provider is not None:
                    if effective_schedule is None:
                        raise ValueError(
                            "Pause profile behavior is unavailable for external execution"
                        )
                    self._external_execution.ensure_schedule_supported(
                        entity_id, effective_schedule, provider
                    )
                previous_override = deepcopy(zone.get("override"))
                previous_pauses = deepcopy(zone.get("pauses"))
                was_assist_suppressed = entity_id in self._room_sensor_assist_suppressed

                async def transition() -> None:
                    self._invalidate_climate_delivery(entity_id)
                    try:
                        with ExitStack() as pending:
                            pending.enter_context(self._projection_save_scope((entity_id,)))

                            async def committed() -> None:
                                # Provider publication may be slow or fail after storage
                                # succeeds. Publish durable ownership before awaiting it.
                                pending.close()
                                self._prepare_runtime_projection(configuration=True)
                                if provider is not None:
                                    await self._async_clear_room_sensor_assist_after_external_commit(entity_id)

                            if provider is not None:
                                self._room_sensor_assist_suppressed.add(entity_id)
                                self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
                                # Temporary Velair actions must not remain latent and revive
                                # if the zone later returns to local ownership.
                                zone["override"] = None
                                zone["pauses"] = []
                            else:
                                self._room_sensor_assist_suppressed.discard(entity_id)
                                self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
                            await self._external_execution.async_set_execution(
                                entity_id,
                                provider,
                                schedule=(
                                    deepcopy(effective_schedule)
                                    if effective_schedule is not None
                                    else None
                                ),
                                async_after_persist=committed,
                            )
                    except (asyncio.CancelledError, Exception):
                        ownership_committed = (
                            provider is not None
                            and self._external_execution.authority.is_external(entity_id)
                        )
                        if not ownership_committed:
                            zone["override"] = previous_override
                            if previous_pauses is None:
                                zone.pop("pauses", None)
                            else:
                                zone["pauses"] = previous_pauses
                            if was_assist_suppressed:
                                self._room_sensor_assist_suppressed.add(entity_id)
                                self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
                            else:
                                self._room_sensor_assist_suppressed.discard(entity_id)
                                self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
                            await self._async_restore_delivery_after_failed_mutation(
                                entity_id
                            )
                        else:
                            self._discard_preconditioning_session(entity_id)
                            self._clear_applied_preconditioning_targets_for_entity(
                                entity_id
                            )
                        raise
                    self._discard_preconditioning_session(entity_id)
                    self._clear_applied_preconditioning_targets_for_entity(entity_id)

                await self._climate_delivery.async_serialize(entity_id, transition)
        except (asyncio.CancelledError, Exception):
            if (
                provider is not None
                and self._external_execution.authority.is_external(entity_id)
            ):
                self.async_schedule_next_event()
                self._async_write_state()
            raise
        if provider is None and self.mode == MODE_AUTO:
            await self.async_apply_current_schedule(
                entity_id,
                source="external_execution_disabled",
            )
        self.async_schedule_next_event()
        self._async_write_state()

    async def _async_clear_room_sensor_assist_after_external_commit(
        self, entity_id: str
    ) -> None:
        """Finish Room Assist teardown after ownership commits, even if cancelled."""
        cancelled = False
        while True:
            try:
                await self._async_clear_room_sensor_assist(
                    entity_id, restore=False, reason="external_execution"
                )
                break
            except asyncio.CancelledError:
                # Ownership is already external. Finish teardown in this same
                # re-entrant delivery-lock owner before propagating cancellation.
                cancelled = True
        if cancelled:
            raise asyncio.CancelledError

    async def async_update_zone_preconditioning(
        self, entity_id: str, preconditioning: dict, *, expected_revision: int | None = None,
    ) -> PreconditioningData:
        """Serialize graph edits with configuration and import mutations."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        await self._profile_mutation_lock.acquire()
        mutation_owned = True

        def persisted() -> None:
            nonlocal mutation_owned
            if mutation_owned:
                mutation_owned = False
                self._profile_mutation_lock.release()

        try:
            if expected_revision is not None and (type(expected_revision) is not int or expected_revision != self._data.get("configuration_revision", 0)):
                raise ValueError("Configuration changed; refresh the example before applying changes")
            self._ensure_current_control_unit(entity_id, requested_entity_id=requested_entity_id)
            return await self._async_update_zone_preconditioning_locked(
                entity_id, preconditioning, on_persisted=persisted)
        finally:
            persisted()

    async def _async_update_zone_preconditioning_locked(
        self,
        entity_id: str,
        preconditioning: dict,
        *, on_persisted: Callable[[], None] | None = None,
    ) -> PreconditioningData:
        """Update persisted preconditioning settings for one zone."""
        self._ensure_local_execution(entity_id)
        self._validate_preconditioning_update(entity_id, preconditioning)
        previous_runtime_source = self._temperature_source_entity_id(entity_id)
        previous_schedule_active = entity_id in self._room_sensor_schedules.entries
        had_revision = "configuration_revision" in self._data
        previous_revision = self._data.get("configuration_revision", 0)
        previous_stored_preconditioning = deepcopy(
            self._data["zones"][entity_id].get("preconditioning")
        )
        previous_stored_comfort = deepcopy(
            self._data["zones"][entity_id].get("comfort")
        )
        previous_has_comfort = "comfort" in self._data["zones"][entity_id]
        previous_preconditioning = self._normalize_preconditioning_for_entity(
            entity_id,
            previous_stored_preconditioning,
        )
        next_preconditioning = self._normalize_preconditioning_for_entity(
            entity_id,
            {
                **previous_preconditioning,
                **preconditioning,
            }
        )
        offset_directions = {
            direction for direction, key in (
                ("heat", "heating_setpoint_offset"), ("cool", "cooling_setpoint_offset")
            ) if previous_preconditioning[key] != next_preconditioning[key]
        }
        control_tuning_keys = {"room_sensor_assist_minimum_margin", "room_sensor_assist_withdrawal_margin", "room_sensor_assist_target_limit_enabled", "room_sensor_assist_max_delta", HIGH_STEPS_KEY, SHUTDOWN_ENABLED, "room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds"}
        only_control_tuning_changed = (any(previous_preconditioning.get(key) != next_preconditioning.get(key) for key in control_tuning_keys)
            and {key: value for key, value in previous_preconditioning.items() if key not in control_tuning_keys}
            == {key: value for key, value in next_preconditioning.items() if key not in control_tuning_keys})
        offset_keys = {"heating_setpoint_offset", "cooling_setpoint_offset"}
        only_offsets_changed = bool(offset_directions) and (
            {key: value for key, value in previous_preconditioning.items() if key not in offset_keys}
            == {key: value for key, value in next_preconditioning.items() if key not in offset_keys}
        )
        active_offset_keys = {
            key for key, marker in self._applied_preconditioning_targets.items()
            if key.startswith(f"{entity_id}|") and marker.offset is not None and not marker.retired
            and not only_control_tuning_changed
            and (not only_offsets_changed or marker.direction in offset_directions)
        }
        reconcile_offset = bool(active_offset_keys)
        validate_braking_settings(next_preconditioning)
        validate_equipment_shutdown_settings(next_preconditioning)
        validate_minimum_margin(next_preconditioning, 18.0 if self._comfort_temperature_unit(entity_id) == FAHRENHEIT else 10.0)
        normalize_physical_comfort = (
            entity_id in self._configured_physical_entities()
            and previous_preconditioning.get("room_temperature_entity_id")
            != next_preconditioning.get("room_temperature_entity_id")
        )
        candidate_zones = deepcopy(self._data["zones"])
        candidate_zones[entity_id]["preconditioning"] = next_preconditioning
        validate_preconditioning_dependencies(candidate_zones)
        invalidated_sources = {entity_id}
        if previous_preconditioning.get("master_entity_id") != next_preconditioning.get("master_entity_id"):
            invalidated_sources.update((previous_preconditioning.get("master_entity_id"), next_preconditioning.get("master_entity_id")))
        self._invalidate_climate_delivery(entity_id)
        try:
            async with self._preconditioning_learning_mutation_lock:
                previous_anchors = deepcopy(self._data.get("preconditioning_accepted_anchors", {}))
                coherent_opposite_anchors = {
                    key for key, value in previous_anchors.items()
                    if value.get("entity_id") == entity_id
                    and (only_control_tuning_changed or (only_offsets_changed
                         and value.get("direction") in {"heat", "cool"} - offset_directions))
                    and value.get("context") == self._compute_dependency_context(entity_id, value.get("episode"))
                }
                previous_learning = deepcopy(self._data.get("preconditioning_learning", {}))
                try:
                    self._data["configuration_revision"] = previous_revision + 1
                    self._data["zones"][entity_id]["preconditioning"] = next_preconditioning
                    zone_learning = self._data.get("preconditioning_learning", {}).get(entity_id)
                    if isinstance(zone_learning, dict):
                        for direction in offset_directions:
                            zone_learning[direction] = {"observations": []}
                    if normalize_physical_comfort:
                        self._data["zones"][entity_id]["comfort"] = self._normalize_comfort_for_entity(
                            entity_id, previous_stored_comfort
                        )
                    next_anchors = {}
                    for key, value in previous_anchors.items():
                        if value.get("entity_id") not in invalidated_sources:
                            next_anchors[key] = value
                        elif key in coherent_opposite_anchors:
                            # Only the other thermal rule changed. Its accepted start
                            # remains evidence for dependents under the new fingerprint.
                            next_anchors[key] = {
                                **value,
                                "context": self._compute_dependency_context(entity_id, value.get("episode")),
                                **({"completion_context": self._compute_completion_context(entity_id, value.get("episode"))}
                                   if "completed_at" in value else {}),
                            }
                    self._data["preconditioning_accepted_anchors"] = next_anchors
                    with self._projection_save_scope():
                        await self._async_save_data()
                    self._prepare_runtime_projection(configuration=True)
                except (asyncio.CancelledError, Exception):
                    if had_revision:
                        self._data["configuration_revision"] = previous_revision
                    else:
                        self._data.pop("configuration_revision", None)
                    self._data["zones"][entity_id]["preconditioning"] = (
                        previous_stored_preconditioning
                    )
                    self._data["preconditioning_learning"] = previous_learning
                    if normalize_physical_comfort:
                        if previous_has_comfort:
                            self._data["zones"][entity_id]["comfort"] = previous_stored_comfort
                        else:
                            self._data["zones"][entity_id].pop("comfort", None)
                    self._data["preconditioning_accepted_anchors"] = previous_anchors
                    raise
        except (asyncio.CancelledError, Exception):
            await self._async_restore_delivery_after_failed_mutation(entity_id)
            if any((marker := self._applied_preconditioning_targets.get(key)) is not None
                   and marker.retired for key in active_offset_keys):
                # Arrival can retire control while the proposed configuration
                # temporarily withdraws delivery authority. Complete its restore
                # using the rolled-back live intent before returning the error.
                target = self._resolve_authoritative_delivery_event(entity_id)
                if target is not None:
                    await self._async_apply_event(target, source="preconditioning_offset_retired")
            raise
        # Persistence establishes the new authority. Register it before any
        # physical Room Assist reconciliation so a recoverable restore failure
        # cannot leave the entity without an eligible current intent.
        # Forget the old rule's observation only after the atomic save succeeds.
        # Observation completion uses this same mutation lock before persisting.
        session = self._preconditioning_sessions.get(entity_id)
        if session is not None and session.direction in offset_directions:
            self._discard_preconditioning_session(entity_id)
        if only_control_tuning_changed:
            for key, marker in list(self._applied_preconditioning_targets.items()):
                if key.startswith(f"{entity_id}|"):
                    self._applied_preconditioning_targets[key] = replace(
                        marker, context=self._dependency_context(entity_id, marker.episode),
                        completion_context=self._completion_context(entity_id, marker.episode))
        if only_offsets_changed:
            for key, marker in list(self._applied_preconditioning_targets.items()):
                if key.startswith(f"{entity_id}|") and marker.direction in {"heat", "cool"} - offset_directions:
                    self._applied_preconditioning_targets[key] = replace(
                        marker, context=self._dependency_context(entity_id, marker.episode),
                        completion_context=self._completion_context(entity_id, marker.episode))
            keys = {
                key for key, marker in self._applied_preconditioning_targets.items()
                if key.startswith(f"{entity_id}|") and marker.direction in offset_directions
            }
            self._invalidate_room_sensor_assist_preparation_intent(entity_id, keys)
            for key in keys:
                marker = self._applied_preconditioning_targets.pop(key)
                if marker.event is not None:
                    self._attempted_preconditioning_events.discard(
                        self._preconditioning_attempt_key(marker.event)
                    )
            state = self._room_sensor_assist_states.get(entity_id)
            if state is not None and state.direction in offset_directions:
                self._room_sensor_assist_states[entity_id] = replace(
                    state, preconditioning_offset=None
                )
            self._refresh_preconditioning_listener()
        await self._async_restore_delivery_after_failed_mutation(entity_id)
        only_relation_changed = (
            {key: value for key, value in previous_preconditioning.items() if key != "master_entity_id"}
            == {key: value for key, value in next_preconditioning.items() if key != "master_entity_id"}
            and previous_preconditioning.get("master_entity_id") != next_preconditioning.get("master_entity_id")
        )
        has_active_marker = any(key.startswith(f"{entity_id}|") and value.target_when > dt_util.now() for key, value in self._applied_preconditioning_targets.items())
        if not only_offsets_changed and not only_control_tuning_changed and not (only_relation_changed and has_active_marker):
            self._clear_applied_preconditioning_targets_for_entity(entity_id)
        self._clear_room_sensor_assist_timer()
        if (not next_preconditioning["enabled"]
                or self._effective_room_temperature_entity_id(previous_preconditioning)
                != self._effective_room_temperature_entity_id(next_preconditioning)):
            self._discard_preconditioning_session(entity_id)
        runtime_preconditioning = self._prepared_preconditioning(entity_id)
        reference_changed = (
            (previous_schedule_active or entity_id in self._room_sensor_schedules.entries)
            and previous_runtime_source != self._temperature_source_entity_id(entity_id)
        )
        committed_authority = self._delivery_authority_context(entity_id)

        def committed_is_current() -> bool:
            zone = self._data["zones"].get(entity_id)
            return bool(zone is not None and zone.get("preconditioning") is next_preconditioning
                        and self.owner_for_entity(entity_id) == entity_id
                        and not self._is_external_execution(entity_id)
                        and committed_authority == self._delivery_authority_context(entity_id))

        if on_persisted is not None:
            on_persisted()
        if not committed_is_current():
            return next_preconditioning
        if reference_changed:
            self._discard_preconditioning_session(entity_id, report=False)
            if runtime_preconditioning["room_sensor_assist_enabled"]:
                await self._async_clear_room_sensor_assist(
                    entity_id, restore=False, reason="sensor_reference_changed")
                if not committed_is_current():
                    return next_preconditioning
        if (
            not runtime_preconditioning["room_sensor_assist_enabled"]
            or not runtime_preconditioning.get("room_temperature_entity_id")
        ):
            try:
                await self._async_clear_room_sensor_assist(
                    entity_id,
                    restore=True,
                    reason="settings_updated",
                )
            except HomeAssistantError:
                if not committed_is_current():
                    return next_preconditioning
                if not self._climate_delivery.retry_current(entity_id):
                    raise
                _LOGGER.warning(
                    "Room Assist restore failed for %s after preconditioning "
                    "settings were saved",
                    entity_id,
                    exc_info=True,
                )
            if not committed_is_current():
                return next_preconditioning
        if (
            previous_preconditioning["room_sensor_assist_enabled"]
            != next_preconditioning["room_sensor_assist_enabled"]
        ):
            self._async_fire_room_sensor_assist_state_changed(
                entity_id,
                previous_enabled=previous_preconditioning[
                    "room_sensor_assist_enabled"
                ],
                config=next_preconditioning,
            )
        self.async_schedule_next_event()
        if (
            next_preconditioning["room_sensor_assist_enabled"]
            and runtime_preconditioning.get("room_temperature_entity_id")
            and self.mode == MODE_AUTO
            and not self._is_zone_override_active(entity_id, dt_util.now())
        ):
            self._room_sensor_assist_suppressed.discard(entity_id)
            self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
            await self._async_refresh_room_sensor_assist_from_current_event(entity_id)
            if not committed_is_current():
                return next_preconditioning
        elif (reference_changed and runtime_preconditioning["room_sensor_assist_enabled"]
                and self.mode == MODE_AUTO and not self._is_zone_override_active(entity_id, dt_util.now())):
            event = self._room_sensor_assist_target_event(entity_id)
            if event is not None:
                await self._async_apply_event(event, source="sensor_reference_changed")
                if not committed_is_current():
                    return next_preconditioning
        if reconcile_offset and not (only_relation_changed and has_active_marker):
            target = self._resolve_authoritative_delivery_event(entity_id)
            if target is not None:
                await self._async_apply_event(target, source="preconditioning_offset_settings_updated")
        return next_preconditioning

    async def async_update_zone_comfort(self, entity_id: str, comfort: dict) -> ComfortData:
        """Serialize physical Comfort changes with ownership transformations."""
        async with self._profile_mutation_lock:
            return await self._async_update_zone_comfort_locked(entity_id, comfort)

    async def _async_update_zone_comfort_locked(
        self,
        entity_id: str,
        comfort: dict,
    ) -> ComfortData:
        """Update persisted comfort monitoring settings for one zone."""
        if entity_id not in self._configured_physical_entities():
            raise ValueError("Comfort requires a configured physical climate entity")
        for field in ("temperature_fallback_enabled", "humidity_fallback_enabled",
                      "use_global_outdoor_temperature", "use_global_outdoor_humidity"):
            if field in comfort and not isinstance(comfort[field], bool):
                raise ValueError(f"{field} must be a boolean")
        if (
            "comfort_model" in comfort
            and comfort["comfort_model"]
            not in ("simple", "guided", "temperature_aware")
        ):
            raise ValueError(
                "comfort_model must be simple, guided, or temperature_aware"
            )
        if (
            "temperature_aware" in comfort
            and not isinstance(comfort["temperature_aware"], dict)
        ):
            raise ValueError("temperature_aware must be an object")
        unit = self._comfort_temperature_unit(entity_id)
        threshold_ranges = {
            "ventilation_temperature_threshold": (
                (0.2, 18.0) if unit == FAHRENHEIT else (0.1, 10.0)
            ),
            "ventilation_humidity_threshold": (0.5, 50.0),
            "ventilation_absolute_humidity_threshold": (0.1, 10.0),
        }
        for key, (minimum, maximum) in threshold_ranges.items():
            if key not in comfort:
                continue
            value = comfort[key]
            if (
                isinstance(value, bool)
                or not isinstance(value, int | float)
                or not math.isfinite(float(value))
                or not minimum <= float(value) <= maximum
            ):
                raise ValueError(
                    f"{key} must be between {minimum:g} and {maximum:g}"
                )
        current_comfort = self._normalize_comfort_for_entity(
            entity_id,
            self.get_comfort_settings()[entity_id],
        )
        patch = deepcopy(comfort)
        current_temperature_aware = current_comfort["temperature_aware"]
        temperature_aware_follows_simple = all(
            boundary["minimum"] == current_comfort["humidity_min"]
            and boundary["maximum"] == current_comfort["humidity_max"]
            for boundary in current_temperature_aware.values()
        )
        if isinstance(patch.get("temperature_aware"), dict):
            current_temperature_aware = current_comfort.get("temperature_aware")
            current_temperature_aware = (
                deepcopy(current_temperature_aware)
                if isinstance(current_temperature_aware, dict)
                else {}
            )
            for boundary, boundary_patch in patch["temperature_aware"].items():
                if not isinstance(boundary_patch, dict):
                    raise ValueError(
                        f"temperature_aware {boundary} must be an object"
                    )
                previous = current_temperature_aware.get(boundary)
                previous = deepcopy(previous) if isinstance(previous, dict) else {}
                current_temperature_aware[boundary] = {
                    **previous,
                    **boundary_patch,
                }
            patch["temperature_aware"] = current_temperature_aware
        if isinstance(patch.get("derived_metrics"), dict):
            current_derived = current_comfort.get("derived_metrics")
            current_derived = (
                deepcopy(current_derived) if isinstance(current_derived, dict) else {}
            )
            for metric, metric_patch in patch["derived_metrics"].items():
                if not isinstance(metric_patch, dict):
                    continue
                previous = current_derived.get(metric)
                previous = deepcopy(previous) if isinstance(previous, dict) else {}
                current_derived[metric] = {**previous, **metric_patch}
            patch["derived_metrics"] = current_derived
        merged_comfort = {**current_comfort, **patch}
        if (
            merged_comfort["comfort_model"] == "guided"
            and not merged_comfort["humidity_enabled"]
        ):
            raise ValueError("guided comfort requires humidity monitoring")
        if (
            temperature_aware_follows_simple
            and "temperature_aware" not in comfort
            and ("humidity_min" in comfort or "humidity_max" in comfort)
        ):
            merged_comfort["temperature_aware"] = {
                boundary: {
                    "minimum": merged_comfort["humidity_min"],
                    "maximum": merged_comfort["humidity_max"],
                }
                for boundary in ("at_temperature_min", "at_temperature_max")
            }
        for boundary in ("at_temperature_min", "at_temperature_max"):
            humidity_range = merged_comfort["temperature_aware"][boundary]
            minimum = humidity_range.get("minimum")
            maximum = humidity_range.get("maximum")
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
                    f"temperature_aware {boundary} must use a valid 0-100 range"
                )
        next_comfort = self._normalize_comfort_for_entity(
            entity_id, merged_comfort
        )
        container = (self._data.setdefault("member_comfort", {})
                     if self.owner_for_entity(entity_id) != entity_id
                     else self._data["zones"][entity_id])
        key = entity_id if self.owner_for_entity(entity_id) != entity_id else "comfort"
        previous = deepcopy(container.get(key))
        revision = self._data.get("configuration_revision", 0)
        if any(current_comfort.get(field) != next_comfort.get(field) for field in (
            "outdoor_temperature_entity_id", "outdoor_humidity_entity_id",
            "use_global_outdoor_temperature", "use_global_outdoor_humidity",
        )):
            self._data["configuration_revision"] = revision + 1
        container[key] = next_comfort
        try:
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except BaseException:
            self._data["configuration_revision"] = revision
            if previous is None:
                container.pop(key, None)
            else:
                container[key] = previous
            raise
        self._async_update_comfort_snapshots(fire_events=True)
        self._refresh_comfort_listener()
        self._async_write_state()
        return next_comfort

    async def async_set_room_sensor_assist(
        self,
        entity_id: str,
        enabled: bool,
    ) -> PreconditioningData:
        """Enable or disable Room Sensor Assist for one zone."""
        requested_entity_id = entity_id
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        current = self._normalize_preconditioning_for_entity(
            entity_id,
            self._data["zones"][entity_id].get("preconditioning")
        )
        if (enabled and not current.get("room_temperature_entity_id")
                and not current.get("room_sensor_schedule", {}).get("enabled")):
            raise ValueError(
                "Room Sensor Assist requires a configured room temperature sensor"
            )
        return await self.async_update_zone_preconditioning(
            requested_entity_id,
            {"room_sensor_assist_enabled": enabled},
        )

    async def async_reset_zone_preconditioning_learning(
        self,
        entity_id: str,
        direction: str,
    ) -> None:
        """Delete local adaptive preconditioning observations for one zone direction."""
        async with self._profile_mutation_lock:
            await self._async_reset_zone_preconditioning_learning_locked(entity_id, direction)

    async def _async_reset_zone_preconditioning_learning_locked(
        self, entity_id: str, direction: str,
    ) -> None:
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        if direction not in ("heat", "cool"):
            raise ValueError(f"Unsupported preconditioning direction: {direction}")

        self._invalidate_climate_delivery(entity_id)
        try:
            async with self._preconditioning_learning_mutation_lock:
                previous_learning = deepcopy(self._data.get("preconditioning_learning", {}))
                previous_session = self._preconditioning_sessions.get(entity_id)
                try:
                    session = self._preconditioning_sessions.get(entity_id)
                    if session is not None and session.direction == direction:
                        self._discard_preconditioning_session(entity_id, report=False)

                    learning = self._data.setdefault("preconditioning_learning", {})
                    zone_learning = learning.get(entity_id)
                    if isinstance(zone_learning, dict):
                        zone_learning[direction] = {"observations": []}
                    with self._projection_save_scope():
                        await self._async_save_data()
                    self._prepare_runtime_projection(configuration=True)
                except (asyncio.CancelledError, Exception):
                    self._data["preconditioning_learning"] = previous_learning
                    if previous_session is not None:
                        self._preconditioning_sessions[entity_id] = previous_session
                        self._refresh_preconditioning_listener()
                    raise
        except (asyncio.CancelledError, Exception):
            await self._async_restore_delivery_after_failed_mutation(entity_id)
            raise
        if previous_session is not None and previous_session.direction == direction:
            self._report_learning_interruption(previous_session)
        watch = self._comfort_watches.get(entity_id)
        if watch and watch.session.direction == direction:
            self._cancel_comfort_watch(entity_id)
        await self._async_restore_delivery_after_failed_mutation(entity_id)
        self.async_schedule_next_event()

    async def async_reset_zone_preconditioning_settings(
        self,
        entity_id: str,
    ) -> PreconditioningData:
        """Restore tuning defaults, preserving Room Assist's separate settings."""
        async with self._profile_mutation_lock:
            return await self._async_reset_zone_preconditioning_settings_locked(entity_id)

    async def _async_reset_zone_preconditioning_settings_locked(
        self, entity_id: str,
    ) -> PreconditioningData:
        entity_id = self.owner_for_entity(entity_id)
        self._ensure_local_execution(entity_id)
        had_revision = "configuration_revision" in self._data
        previous_revision = self._data.get("configuration_revision", 0)
        previous_stored_preconditioning = deepcopy(
            self._data["zones"][entity_id].get("preconditioning")
        )
        current = self._normalize_preconditioning_for_entity(
            entity_id,
            previous_stored_preconditioning,
        )
        defaults = self._normalize_preconditioning_for_entity(entity_id, None)
        defaults["enabled"] = current["enabled"]
        defaults["room_temperature_entity_id"] = current["room_temperature_entity_id"]
        defaults["room_sensor_assist_enabled"] = current["room_sensor_assist_enabled"]
        defaults[LEVEL_KEY] = current[LEVEL_KEY]
        if "room_sensor_schedule" in current:
            defaults["room_sensor_schedule"] = deepcopy(current["room_sensor_schedule"])
        # Room Assist is configured in its own tab and is not reset by the
        # Adaptive Preconditioning restore action.
        defaults["room_sensor_assist_deadband"] = current[
            "room_sensor_assist_deadband"
        ]
        defaults["room_sensor_assist_minimum_margin"] = current["room_sensor_assist_minimum_margin"]
        defaults["room_sensor_assist_withdrawal_margin"] = current.get("room_sensor_assist_withdrawal_margin")
        defaults["room_sensor_assist_target_limit_enabled"] = current.get("room_sensor_assist_target_limit_enabled", False)
        for key in (SHUTDOWN_ENABLED, "room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds"):
            defaults[key] = current.get(key, False if key == SHUTDOWN_ENABLED else 0)
        defaults[HIGH_STEPS_KEY] = current[HIGH_STEPS_KEY]
        defaults["room_sensor_assist_max_delta"] = current[
            "room_sensor_assist_max_delta"
        ]
        defaults["room_sensor_assist_debounce_seconds"] = current[
            "room_sensor_assist_debounce_seconds"
        ]
        previous_applied_targets = deepcopy(self._applied_preconditioning_targets)
        changed_directions = {
            direction for direction, key in (("heat", "heating_setpoint_offset"),
                                             ("cool", "cooling_setpoint_offset"))
            if current[key] != defaults[key]
        }
        reconcile_offset = any(
            key.startswith(f"{entity_id}|") and marker.direction in changed_directions
            and marker.offset is not None and not marker.retired
            for key, marker in previous_applied_targets.items()
        )
        self._invalidate_climate_delivery(entity_id)
        try:
            async with self._preconditioning_learning_mutation_lock:
                previous_learning = deepcopy(self._data.get("preconditioning_learning", {}))
                previous_session = self._preconditioning_sessions.get(entity_id)
                try:
                    self._data["configuration_revision"] = previous_revision + 1
                    self._data["zones"][entity_id]["preconditioning"] = defaults
                    zone_learning = self._data.get("preconditioning_learning", {}).get(entity_id)
                    if isinstance(zone_learning, dict):
                        for direction in changed_directions:
                            zone_learning[direction] = {"observations": []}
                    with self._projection_save_scope():
                        await self._async_save_data()
                    self._prepare_runtime_projection(configuration=True)
                except (asyncio.CancelledError, Exception):
                    if had_revision:
                        self._data["configuration_revision"] = previous_revision
                    else:
                        self._data.pop("configuration_revision", None)
                    self._data["zones"][entity_id]["preconditioning"] = (
                        previous_stored_preconditioning
                    )
                    self._data["preconditioning_learning"] = previous_learning
                    if previous_session is not None:
                        self._preconditioning_sessions[entity_id] = previous_session
                        self._refresh_preconditioning_listener()
                    raise
        except (asyncio.CancelledError, Exception):
            await self._async_restore_delivery_after_failed_mutation(entity_id)
            if any(
                old.offset is not None and not old.retired
                and (current_marker := self._applied_preconditioning_targets.get(key)) is not None
                and current_marker.retired
                for key, old in previous_applied_targets.items() if key.startswith(f"{entity_id}|")
            ):
                target = self._resolve_authoritative_delivery_event(entity_id)
                if target is not None:
                    await self._async_apply_event(target, source="preconditioning_offset_retired")
            raise
        self._clear_applied_preconditioning_targets_for_entity(entity_id)
        if previous_session is not None and previous_session.direction in changed_directions:
            self._discard_preconditioning_session(entity_id)
        await self._async_restore_delivery_after_failed_mutation(entity_id)
        self.async_schedule_next_event()
        if reconcile_offset:
            target = self._resolve_authoritative_delivery_event(entity_id)
            if target is not None:
                await self._async_apply_event(target, source="preconditioning_offset_settings_reset")
        return defaults

    async def async_delete_schedule_template(self, key, *, expected_revision=None):
        async with self._profile_mutation_lock:
            usages = resource_usages(self._data)["templates"].get(key, [])
            if usages:
                raise ConfigurationResourceError("resource_in_use", "Schedule template is in use", usages)
            candidate = deepcopy(self._data)
            candidate["templates"] = [item for item in candidate.get("templates", []) if item["key"] != key]
            if len(candidate["templates"]) == len(self._data.get("templates", [])):
                raise ValueError(f"Unknown schedule template: {key}")
            await self._async_commit_configuration(candidate, expected_revision, scope={})

    async def async_set_velair_mode(self, mode: dict) -> str:
        """Create or replace one user-named mode."""
        async with self._profile_mutation_lock:
            if not isinstance(mode, dict):
                raise ValueError("Mode must be an object")
            raw_mode = deepcopy(mode)
            key = raw_mode.get("key", uuid4().hex)
            if not isinstance(key, str) or not key.strip():
                raise ValueError("Mode key must be non-empty text")
            key = key.strip()
            raw_mode["key"] = key
            modes = self._data.setdefault("modes", [])
            existing = next((item for item in modes if item["key"] == key), None)
            candidate = [
                raw_mode if item["key"] == key else item for item in modes
            ]
            if existing is None:
                candidate.append(raw_mode)
            validated = validate_modes(
                candidate,
                {
                    profile["key"]: set(profile["zones"])
                    for profile in self._data.get("profiles", [])
                },
            )
            next_mode = next(item for item in validated if item["key"] == key)
            if modes == validated:
                return key
            previous_data = deepcopy(self._data)
            if (
                existing is not None
                and self.profile_selection["base_mode_id"] == key
                and existing["profile_ids"] != next_mode["profile_ids"]
            ):
                previous_profiles = deepcopy(self._active_profiles())
                next_profiles = self._selection_profiles(next_mode["profile_ids"], self.profile_selection["zone_profile_overrides"])
                for profile in next_profiles:
                    self._validate_profile(profile)
                self._validate_external_profile_targets(next_profiles, self._external_profile_publication_targets(
                    previous_profiles, next_profiles, include_unpublished=True))
                transition_targets = self._profile_transition_zone_changes(
                    previous_profiles, next_profiles
                )
                mode_persisted = False

                @callback
                def persisted():
                    nonlocal mode_persisted
                    mode_persisted = True

                async with self._profile_zone_mutation_scope(transition_targets):
                    self._data["modes"] = validated
                    try:
                        await self._async_activate_profiles_locked(
                            next_mode["profile_ids"],
                            source="mode_updated",
                            mode_id=key,
                            rollback_data=previous_data,
                            zone_profile_overrides=self.profile_selection["zone_profile_overrides"],
                            on_persisted=persisted,
                        )
                    except (asyncio.CancelledError, Exception):
                        if not mode_persisted:
                            self._restore_profile_mutation_data(previous_data)
                        raise
                return key
            self._data["modes"] = validated
            await self._async_save_profile_mutation(previous_data)
            self._async_write_state()
            return next_mode["key"]

    async def async_delete_velair_mode(self, key: str) -> None:
        """Delete one custom mode while retaining its active profile set."""
        async with self._profile_mutation_lock:
            routine = self._data.get("planned_return", {})
            if any(target_key(target_from_mapping(routine, endpoint)) == ("mode", key)
                   for endpoint in ("away", "destination")):
                raise ValueError("Change the Return home routine before deleting this mode")
            modes = self._data.setdefault("modes", [])
            next_modes = [mode for mode in modes if mode["key"] != key]
            if len(next_modes) == len(modes):
                raise ValueError(f"Unknown mode: {key}")
            previous_data = deepcopy(self._data)
            self._data["modes"] = next_modes
            if self.profile_selection["base_mode_id"] == key:
                self._data["global_"]["active_mode_id"] = None
                self._data["global_"]["base_mode_id"] = None
            await self._async_save_profile_mutation(previous_data)
            self._async_write_state()
            self._async_fire_selection_changed(self._selection_from_data(previous_data), "mode_deleted")

    async def async_select_velair_mode(
        self, key: str, *, source: str = "select"
    ) -> None:
        """Atomically select a custom mode and its mapped climate profile."""
        async with self._profile_mutation_lock:
            mode = next(
                (
                    item
                    for item in self._data.get("modes", [])
                    if item["key"] == key
                ),
                None,
            )
            if mode is None:
                raise ValueError(f"Unknown mode: {key}")
            await self._async_activate_profiles_locked(
                mode["profile_ids"],
                source=source,
                mode_id=key,
                operation_kind="mode_change",
                operation_target_id=key,
            )

    async def async_clear_velair_mode(self) -> None:
        """Select Manual by clearing only the custom mode marker."""
        async with self._profile_mutation_lock:
            await self._planned_return.cancel()
            if self.profile_selection["base_mode_id"] is None:
                return
            self._begin_operation("mode_change", "manual", 0)
            previous_data = deepcopy(self._data)
            try:
                self._data["global_"]["active_mode_id"] = None
                self._data["global_"]["base_mode_id"] = None
                await self._async_save_profile_mutation(previous_data)
            except asyncio.CancelledError:
                self._finish_operation(failed=True, error_code="cancelled")
                raise
            except Exception as err:
                self._finish_operation(
                    failed=True,
                    error_code="operation_failed",
                    error_message=str(err) or type(err).__name__,
                )
                raise
            self._finish_operation()
            self._async_fire_selection_changed(self._selection_from_data(previous_data), "manual")

    async def async_set_profile(self, profile: dict, *, expected_revision=None) -> str:
        """Serialize creation and replacement of climate profiles."""
        async with self._profile_mutation_lock:
            existing = next((item for item in self._data.get("profiles", []) if item["key"] == profile.get("key")), None)
            if expected_revision is None and (profile_has_resource_references(profile) or profile_has_resource_references(existing)):
                raise ConfigurationResourceError("revision_conflict", "Linked Profile edits require a configuration revision")
            if expected_revision is not None and expected_revision != self._data.get("configuration_revision", 0):
                raise ConfigurationResourceError("revision_conflict", "Configuration changed; reload before saving")
            return await self._async_set_profile_locked(profile)

    async def _async_set_profile_locked(self, profile: dict) -> str:
        """Create or replace a validated climate profile."""
        raw_profile = deepcopy(profile)
        if "key" in raw_profile:
            key = raw_profile["key"]
            if not isinstance(key, str) or not key.strip():
                raise ValueError("Profile key must be non-empty text")
        else:
            key = uuid4().hex
            raw_profile["key"] = key
        key = key.strip()
        profiles = self._data.setdefault("profiles", [])
        existing = next((item for item in profiles if item["key"] == key), None)
        if "color" in raw_profile and not is_valid_hex_color(raw_profile["color"]):
            raise ValueError("Profile color must use the #RRGGBB format")
        if "color" not in raw_profile and existing is not None:
            raw_profile["color"] = existing["color"]
        if "show_in_active_setup" not in raw_profile and existing is not None:
            raw_profile["show_in_active_setup"] = existing.get("show_in_active_setup", True)
        old_active = deepcopy(self._active_profiles())
        next_profile = validate_climate_profiles(
            [raw_profile],
            list(self._data["zones"]),
        )[0]
        next_profile["key"] = key
        if existing is not None:
            old_execution, new_execution = validate_climate_profiles([deepcopy(existing)], list(self._data["zones"]))[0], deepcopy(next_profile)
            for profile in (old_execution, new_execution):
                profile.pop("show_in_active_setup", None)
                for zone in profile["zones"].values():
                    zone.pop("day_layout_key", None)
                    if zone.get("template_links") == {}:
                        zone.pop("template_links")
            if old_execution == new_execution:
                same_visibility = existing.get("show_in_active_setup", True) == next_profile["show_in_active_setup"]
                same_layouts = all(zone.get("day_layout_key", "individual") == existing["zones"][entity].get("day_layout_key", "individual") for entity, zone in next_profile["zones"].items())
                if same_visibility and same_layouts:
                    self._validate_profile(next_profile)
                    return key
                metadata_profile = deepcopy(existing)
                metadata_profile["show_in_active_setup"] = next_profile["show_in_active_setup"]
                for entity, zone in next_profile["zones"].items():
                    if zone["behavior"] == "schedule":
                        metadata_profile["zones"][entity]["day_layout_key"] = zone.get("day_layout_key", "individual")
                next_profile = metadata_profile
                candidate = deepcopy(self._data)
                candidate["profiles"] = [next_profile if item["key"] == key else deepcopy(item) for item in profiles]
                await self._async_commit_configuration(candidate, self._data.get("configuration_revision", 0))
                return key
        referenced = {entity for entity, profile_id in self.profile_selection["zone_profile_overrides"].items()
                      if profile_id == key and entity not in next_profile["zones"]}
        if referenced:
            raise ValueError("Clear Profile overrides before removing zones: " + ", ".join(sorted(referenced)))
        self._validate_profile(next_profile)
        if existing == next_profile:
            return key
        candidate_profiles = [
            next_profile if item["key"] == key else deepcopy(item)
            for item in profiles
        ]
        if existing is None:
            candidate_profiles.append(next_profile)
        validate_modes(
            self._data.get("modes", []),
            {
                item["key"]: set(item["zones"])
                for item in candidate_profiles
            },
        )
        conflicting_active_zones = self._conflicting_profile_zones(
            candidate_profiles,
            self.active_profile_ids,
        )
        if conflicting_active_zones:
            raise ValueError(
                "Active profiles cannot configure the same zone: "
                + ", ".join(sorted(conflicting_active_zones))
            )
        candidate = deepcopy(self._data)
        candidate["profiles"] = candidate_profiles
        scope = profile_scope(next_profile)
        # _validate_profile has already checked and adapted the complete edit.
        # Recheck shared integrity here, then device limits again after any lock wait.
        self._validate_configuration_resources(candidate, scope={})
        previous_data = deepcopy(self._data)
        cancelled = False
        if key in self.active_profile_ids or key in self.profile_selection["zone_profile_overrides"].values():
            next_active = self._selection_profiles(data=candidate)
            transition_targets = self._profile_transition_zone_changes(
                old_active, next_active
            )
            self._validate_external_profile_targets(next_active, {entity for entity in transition_targets if self._is_external_execution(entity)})
            async with self._profile_zone_mutation_scope(transition_targets):
                self._validate_external_profile_targets(next_active, {entity for entity in transition_targets if self._is_external_execution(entity)})
                self._validate_configuration_resources(candidate, scope=scope)
                self._validate_exposed_defaults(old_active, next_active, transition_targets)
                self._data["configuration_revision"] = previous_data.get("configuration_revision", 0) + 1
                external_targets = {
                    entity_id
                    for entity_id in transition_targets
                    if self._is_external_execution(entity_id)
                    and self._transition_week(old_active, entity_id)
                    != self._transition_week(next_active, entity_id)
                }
                self._data["profiles"] = candidate_profiles
                cancelled = await self._async_apply_profile_transition(
                    old_active,
                    next_active,
                    source="profile_updated",
                    persist_change=True,
                    rollback_data=previous_data,
                    external_targets=external_targets,
                    zone_transitions_locked=True,
                )
        elif profile_has_resource_references(next_profile) or profile_has_resource_references(existing):
            await self._async_commit_configuration(
                candidate, previous_data.get("configuration_revision", 0), scope=scope,
            )
        else:
            self._data["configuration_revision"] = previous_data.get("configuration_revision", 0) + 1
            self._data["profiles"] = candidate_profiles
            await self._async_save_profile_mutation(previous_data)
            self._async_write_state()
        if cancelled:
            raise asyncio.CancelledError
        return key

    async def async_delete_profile(self, key: str) -> None:
        """Serialize deletion of one climate profile."""
        async with self._profile_mutation_lock:
            await self._async_delete_profile_locked(key)

    async def _async_delete_profile_locked(self, key: str) -> None:
        """Delete a profile, returning to Default when it was active."""
        profiles = self._data.setdefault("profiles", [])
        old_profile = next((profile for profile in profiles if profile["key"] == key), None)
        if old_profile is None:
            raise ValueError(f"Unknown climate profile: {key}")
        was_active = key in self.active_profile_ids or key in self.profile_selection["zone_profile_overrides"].values()
        routine = self._data.get("planned_return", {})
        targets = [target_from_mapping(routine, endpoint) for endpoint in ("away", "destination")]
        referenced_modes = {target["id"] for target in targets if target["kind"] == "mode"}
        if any(target_key(target) == ("profile", key) for target in targets) or any(
                mode["key"] in referenced_modes and key in mode["profile_ids"] for mode in self.get_modes()):
            raise ValueError("Change the Return home routine before deleting this Profile")
        previous_profile_ids = self.active_profile_ids
        previous_active_profiles = deepcopy(self._active_profiles())
        previous_data = deepcopy(self._data)
        next_profiles_data = [profile for profile in profiles if profile["key"] != key]
        removed_mode_keys = {
            mode["key"]
            for mode in self._data.get("modes", [])
            if key in mode["profile_ids"]
        }
        next_modes = [
            mode
            for mode in self._data.get("modes", [])
            if key not in mode["profile_ids"]
        ]
        base_mode_id = self.profile_selection["base_mode_id"]
        next_active_mode_id = None if base_mode_id in removed_mode_keys else base_mode_id
        next_overrides = {entity: profile_id for entity, profile_id in self.profile_selection["zone_profile_overrides"].items() if profile_id != key}
        next_active_ids = previous_profile_ids
        if was_active:
            next_active_ids = [
                profile_id
                for profile_id in previous_profile_ids
                if profile_id != key
            ]
        if was_active:
            cancelled = False
            candidate = deepcopy(self._data)
            candidate["profiles"] = next_profiles_data
            next_active = self._selection_profiles(next_active_ids, next_overrides, data=candidate)
            transition_targets = self._profile_transition_zone_changes(
                previous_active_profiles, next_active
            )
            for profile in next_active:
                self._validate_profile(profile)
            self._validate_external_profile_targets(next_active, {
                entity for entity in transition_targets if self._is_external_execution(entity)})
            async with self._profile_zone_mutation_scope(transition_targets):
                external_targets = {
                    entity_id
                    for entity_id in transition_targets
                    if self._is_external_execution(entity_id)
                    and self._transition_week(
                        previous_active_profiles, entity_id
                    )
                    != self._transition_week(next_active, entity_id)
                }
                self._validate_external_profile_targets(next_active, external_targets)
                self._validate_exposed_defaults(previous_active_profiles, next_active, transition_targets)
                self._data["configuration_revision"] = previous_data.get("configuration_revision", 0) + 1
                self._data["profiles"] = next_profiles_data
                self._data["modes"] = next_modes
                self._data["global_"]["active_mode_id"] = None if next_overrides else next_active_mode_id
                self._data["global_"]["base_mode_id"] = next_active_mode_id
                self._data["global_"]["zone_profile_overrides"] = next_overrides
                self._data["global_"]["active_profile_ids"] = next_active_ids
                self._data["global_"]["base_profile_ids"] = list(next_active_ids)
                cancelled = await self._async_apply_profile_transition(
                    previous_active_profiles,
                    next_active,
                    source="profile_deleted",
                    persist_change=True,
                    rollback_data=previous_data,
                    external_targets=external_targets,
                    zone_transitions_locked=True,
                )
            if self.active_profile_ids != previous_profile_ids:
                self._async_fire_profile_changed(
                    self.active_profile_ids,
                    previous_profile_ids=previous_profile_ids,
                    source="profile_deleted",
                )
            if cancelled:
                self._async_fire_selection_changed(self._selection_from_data(previous_data), "profile_deleted")
                raise asyncio.CancelledError
        else:
            self._data["configuration_revision"] = previous_data.get("configuration_revision", 0) + 1
            self._data["profiles"] = next_profiles_data
            self._data["modes"] = next_modes
            self._data["global_"]["active_mode_id"] = None if next_overrides else next_active_mode_id
            self._data["global_"]["base_mode_id"] = next_active_mode_id
            await self._async_save_profile_mutation(previous_data)
            self._async_write_state()
        self._async_fire_selection_changed(self._selection_from_data(previous_data), "profile_deleted")

    def _validate_selection_ids(self, profile_ids) -> list[str]:
        if not isinstance(profile_ids, list) or any(not isinstance(key, str) or not key.strip() or key != key.strip() for key in profile_ids):
            raise ValueError("Profile IDs must be a list of non-empty identifiers")
        if len(set(profile_ids)) != len(profile_ids):
            raise ValueError("Profile IDs must be unique")
        claimed = set()
        for key in profile_ids:
            profile = self._profile_by_id(key)
            if profile is None:
                raise ValueError(f"Unknown climate profile: {key}")
            overlap = claimed.intersection(profile["zones"])
            if overlap:
                raise ValueError("Profiles cannot configure the same zone: " + ", ".join(sorted(overlap)))
            claimed.update(profile["zones"])
        return profile_ids

    def _validate_zone_profile_overrides(self, overrides: dict[str, str | None]) -> None:
        for entity, key in overrides.items():
            if entity not in self._data["zones"]:
                raise ValueError(f"Unmanaged climate entity: {entity}")
            if key is not None:
                profile = self._profile_by_id(key)
                if profile is None or entity not in profile["zones"]:
                    raise ValueError(f"Profile {key} does not configure {entity}")
                self._validate_profile({**deepcopy(profile), "zones": {entity: deepcopy(profile["zones"][entity])}})

    async def async_activate_profiles(self, profile_ids: list[str], *, source: str = "service") -> None:
        """Replace the complete base selection and remove every exception."""
        async with self._profile_mutation_lock:
            self._validate_selection_ids(profile_ids)
            await self._async_activate_profiles_locked(profile_ids, source=source, operation_kind="profile_selection")

    async def async_apply_profiles(self, profile_ids: list[str], *, source: str = "service") -> None:
        """Apply each Profile only to its explicitly configured zones."""
        async with self._profile_mutation_lock:
            self._validate_selection_ids(profile_ids)
            if not profile_ids:
                return
            selection = self.profile_selection
            overrides = selection["zone_profile_overrides"]
            for key in profile_ids:
                for entity in self._profile_by_id(key)["zones"]:
                    overrides[entity] = key
            await self._async_activate_profiles_locked(
                selection["base_profile_ids"], source=source, mode_id=selection["base_mode_id"],
                operation_kind="profile_selection", zone_profile_overrides=overrides,
                publication_scope={entity for key in profile_ids for entity in self._profile_by_id(key)["zones"]},
            )

    async def async_set_zone_profile(self, entity_id: str, profile_id: str | None, *, source: str = "service") -> None:
        """Substitute one zone with a Profile slice or explicit Default."""
        async with self._profile_mutation_lock:
            # A queued group edit may change the physical climate's owner.
            entity_id = self.owner_for_entity(entity_id)
            self._ensure_current_control_unit(entity_id)
            if not isinstance(entity_id, str) or not isinstance(profile_id, (str, type(None))) or profile_id == "":
                raise ValueError("A managed entity and Profile identifier or null are required")
            selection = self.profile_selection
            overrides = selection["zone_profile_overrides"]
            overrides[entity_id] = profile_id
            self._validate_zone_profile_overrides(overrides)
            await self._async_activate_profiles_locked(
                selection["base_profile_ids"], source=source, mode_id=selection["base_mode_id"],
                operation_kind="profile_selection", zone_profile_overrides=overrides,
                publication_scope={entity_id},
            )

    async def async_clear_profile_overrides(self, entity_ids: str | list[str], *, source: str = "service") -> None:
        """Restore the current base for the explicitly requested zones."""
        async with self._profile_mutation_lock:
            entities = [entity_ids] if isinstance(entity_ids, str) else entity_ids
            if not isinstance(entities, list) or any(not isinstance(entity, str) for entity in entities):
                raise ValueError("A managed climate entity or list is required")
            if len(set(entities)) != len(entities):
                raise ValueError("Climate entities must be unique")
            # Different members (or the group itself) may name the same owner.
            entities = list(dict.fromkeys(self.owner_for_entity(entity) for entity in entities))
            if any(entity not in self._data["zones"] for entity in entities):
                raise ValueError("A managed climate entity or list is required")
            if not entities:
                return
            selection = self.profile_selection
            overrides = selection["zone_profile_overrides"]
            for entity in entities:
                overrides.pop(entity, None)
            await self._async_activate_profiles_locked(
                selection["base_profile_ids"], source=source, mode_id=selection["base_mode_id"],
                operation_kind="profile_selection", zone_profile_overrides=overrides,
                publication_scope=set(entities),
            )

    def _async_fire_selection_changed(self, previous_selection, source):
        if previous_selection == self.profile_selection:
            return
        self._async_fire_event("selection_changed", {
            "selection": self.profile_selection, "previous_selection": previous_selection,
            "effective_zone_profiles": self.effective_zone_profiles, "source": source})

    async def async_activate_profile(
        self, profile_id: str | None, *, source: str = "service"
    ) -> None:
        """Serialize profile selection and its runtime transition."""
        async with self._profile_mutation_lock:
            await self._async_activate_profiles_locked(
                [profile_id] if isinstance(profile_id, str) and profile_id.strip() else [],
                source=source,
                operation_kind="profile_activation",
                operation_target_id=(
                    profile_id.strip()
                    if isinstance(profile_id, str) and profile_id.strip()
                    else None
                ),
            )

    async def async_deactivate_profile(self, *, source: str = "service") -> None:
        """Return to default schedules through the public profile API."""
        async with self._profile_mutation_lock:
            await self._async_activate_profiles_locked(
                [],
                source=source,
                operation_kind=(
                    "mode_change" if source in ("panel", "select") else "profile_activation"
                ),
                operation_target_id=(
                    "default" if source in ("panel", "select") else None
                ),
            )

    async def _async_activate_profiles_locked(
        self,
        profile_ids: list[str],
        *,
        source: str,
        mode_id: str | None = None,
        rollback_data: SchedulerData | None = None,
        operation_kind: Literal["mode_change", "profile_activation", "profile_selection"] | None = None,
        operation_target_id: str | None = None,
        on_persisted: Callable[[], None] | None = None,
        zone_profile_overrides: dict[str, str | None] | None = None,
        include_unpublished: bool = True,
        publication_scope: set[str] | None = None,
    ) -> None:
        """Activate a conflict-free profile set atomically; empty selects Default."""
        normalized_ids = [
            profile_id.strip()
            for profile_id in profile_ids
            if isinstance(profile_id, str) and profile_id.strip()
        ]
        if len(set(normalized_ids)) != len(normalized_ids):
            raise ValueError("Active profile IDs must be unique")
        next_profiles: list[ClimateProfileData] = []
        claimed_zones: set[str] = set()
        for profile_id in normalized_ids:
            profile = self._profile_by_id(profile_id)
            if profile is None:
                raise ValueError(f"Unknown climate profile: {profile_id}")
            duplicate_zones = claimed_zones.intersection(profile["zones"])
            if duplicate_zones:
                raise ValueError(
                    "Active profiles cannot configure the same zone: "
                    + ", ".join(sorted(duplicate_zones))
                )
            claimed_zones.update(profile["zones"])
            next_profiles.append(profile)
        overrides = {} if zone_profile_overrides is None else deepcopy(zone_profile_overrides)
        self._validate_zone_profile_overrides(overrides)
        next_profiles = self._selection_profiles(normalized_ids, overrides)
        for profile in next_profiles:
            self._validate_profile(profile)
        previous_selection = self.profile_selection
        previous_ids = self.active_profile_ids
        previous_profiles = deepcopy(self._active_profiles())
        previous_data = (
            deepcopy(self._data) if rollback_data is None else rollback_data
        )
        explicit_publication_targets = self._external_profile_publication_targets(
            previous_profiles,
            next_profiles,
            include_unpublished=include_unpublished,
            publication_scope=publication_scope,
        )
        transition_targets = self._profile_transition_zone_changes(
            previous_profiles, next_profiles
        )
        lock_targets = transition_targets | explicit_publication_targets
        self._validate_external_profile_targets(next_profiles, explicit_publication_targets)
        selection_unchanged = (
            normalized_ids == previous_ids and mode_id == previous_selection["base_mode_id"]
            and overrides == previous_selection["zone_profile_overrides"]
        )
        if selection_unchanged and not explicit_publication_targets:
            if source != "planned_return":
                await self._planned_return.cancel()
            return
        transition_now = dt_util.now()
        affected_candidates = set()
        for entity_id in self._data["zones"]:
            before = self._profile_transition_effect(previous_profiles, entity_id, transition_now)
            after = self._profile_transition_effect(next_profiles, entity_id, transition_now)
            if before[1:3] != after[1:3] or _event_control_intent(before[3]) != _event_control_intent(after[3]):
                affected_candidates.add(entity_id)
        affected = {
            entity_id
            for entity_id in affected_candidates
            if not self._is_external_execution(entity_id)
            and not (source == "planned_return" and self._is_zone_override_active(entity_id, dt_util.now()))
        }
        if operation_kind is None:
            operation_kind = "mode_change" if mode_id is not None else "profile_activation"
        if operation_target_id is None:
            operation_target_id = mode_id or (
                normalized_ids[0] if len(normalized_ids) == 1 else None
            )
        self._begin_operation(operation_kind, operation_target_id, len(affected))
        cancelled = False
        selection_persisted = False

        @callback
        def persisted():
            nonlocal selection_persisted
            selection_persisted = True
            if on_persisted is not None:
                on_persisted()

        try:
            async with self._profile_zone_mutation_scope(lock_targets):
                # Revalidate ownership after waiting for a handoff lock. A zone
                # that became local must not be published by this transition.
                external_targets = self._external_profile_publication_targets(
                    previous_profiles,
                    next_profiles,
                    include_unpublished=include_unpublished,
                    publication_scope=publication_scope,
                )
                self._validate_external_profile_targets(next_profiles, external_targets)
                self._validate_exposed_defaults(previous_profiles, next_profiles, transition_targets)
                if source != "planned_return":
                    await self._planned_return.cancel()
                affected = {
                    entity_id
                    for entity_id in affected_candidates
                    if not self._is_external_execution(entity_id)
                    and not (source == "planned_return" and self._is_zone_override_active(entity_id, dt_util.now()))
                }
                self._set_operation_total(len(affected))
                if selection_unchanged:
                    work = self._async_publish_profile_external_targets(
                        external_targets
                    )
                    cancelled = await self._async_finish_profile_work_before_cancellation(
                        work
                    )
                else:
                    for entity_id in affected:
                        self._invalidate_climate_delivery(entity_id)
                    self._data["global_"]["active_profile_ids"] = normalized_ids
                    self._data["global_"]["base_profile_ids"] = list(normalized_ids)
                    self._data["global_"]["base_mode_id"] = mode_id
                    self._data["global_"]["zone_profile_overrides"] = overrides
                    self._data["global_"]["active_mode_id"] = None if overrides else mode_id
                    cancelled = await self._async_apply_profile_transition(
                        previous_profiles,
                        deepcopy(next_profiles),
                        source=(
                            "profile_activated"
                            if normalized_ids
                            else "profile_deactivated"
                        ),
                        persist_change=True,
                        rollback_data=previous_data,
                        track_operation=True,
                        external_targets=external_targets,
                        zone_transitions_locked=True,
                        preserve_overrides=source == "planned_return",
                        on_persisted=persisted,
                    )
        except asyncio.CancelledError:
            if not selection_persisted:
                self._restore_profile_mutation_data(previous_data)
            for entity_id in affected:
                await self._async_restore_delivery_after_failed_mutation(
                    entity_id
                )
            self._finish_operation(failed=True, error_code="cancelled")
            raise
        except Exception as err:
            if not selection_persisted:
                self._restore_profile_mutation_data(previous_data)
            for entity_id in affected:
                await self._async_restore_delivery_after_failed_mutation(
                    entity_id
                )
            self._finish_operation(
                failed=True,
                error_code="operation_failed",
                error_message=str(err) or type(err).__name__,
            )
            raise
        self._finish_operation()
        if not selection_unchanged:
            self._async_fire_selection_changed(previous_selection, source)
        if normalized_ids == previous_ids:
            if cancelled:
                raise asyncio.CancelledError
            return
        self._async_fire_profile_changed(
            normalized_ids,
            previous_profile_ids=previous_ids,
            source=source,
        )
        if cancelled:
            raise asyncio.CancelledError

    def _validate_exposed_defaults(self, previous, current, entities):
        """A removal, pause release or exception may hand control back to Default."""
        for entity in entities:
            _, old = self._profile_effect_from_profiles(previous, entity)
            _, new = self._profile_effect_from_profiles(current, entity)
            if old["behavior"] != "normal" and new["behavior"] == "normal":
                self._resolved_resource_week(self._data, entity, self._data["zones"][entity], validate=True)

    def _validate_external_profile_targets(self, profiles, entities):
        """Reject unsupported effective weeks before changing selection or return authority."""
        if self._external_execution is None:
            return
        for entity in entities:
            schedule = self._effective_schedule_from_profiles(profiles, entity, validate=True)
            if schedule is None:
                raise ValueError(f"Pause profile behavior is unavailable for external zone {entity}")

    def _validate_profile(self, profile: ClimateProfileData, *, data=None) -> None:
        """Validate and snap every entity-bound schedule in a profile."""
        if not is_valid_hex_color(profile.get("color")):
            raise ValueError("Profile color must use the #RRGGBB format")
        if len(profile.get("description", "")) > MAX_PROFILE_DESCRIPTION_LENGTH:
            raise ValueError(
                "Profile description must be "
                f"{MAX_PROFILE_DESCRIPTION_LENGTH} characters or fewer"
            )
        for entity_id, behavior in profile["zones"].items():
            self.ensure_managed_entity(entity_id)
            if (
                self._is_external_execution(entity_id)
                and behavior["behavior"] == "pause"
            ):
                raise ValueError(
                    f"Pause profile behavior is unavailable for external zone {entity_id}"
                )
            if behavior["behavior"] != "schedule":
                continue
            resolved = self._resolved_resource_week(data if data is not None else self._data, entity_id, behavior, validate=True)
            for day in WEEKDAYS:
                if day not in behavior.get("template_links", {}) and not any("preset_key" in block for block in behavior["schedule"][day]):
                    behavior["schedule"][day] = resolved[day]

    @staticmethod
    def _conflicting_profile_zones(
        profiles: list[ClimateProfileData],
        profile_ids: list[str],
    ) -> set[str]:
        """Return zones explicitly claimed by more than one selected profile."""
        profiles_by_id = {profile["key"]: profile for profile in profiles}
        claimed_zones: set[str] = set()
        conflicting_zones: set[str] = set()
        for profile_id in profile_ids:
            profile = profiles_by_id.get(profile_id)
            if profile is None:
                continue
            profile_zones = set(profile["zones"])
            conflicting_zones.update(claimed_zones.intersection(profile_zones))
            claimed_zones.update(profile_zones)
        return conflicting_zones

    @staticmethod
    def _profile_effect_from_profiles(
        profiles: list[ClimateProfileData], entity_id: str
    ) -> tuple[str | None, ClimateProfileZoneData]:
        profile = next(
            (profile for profile in profiles if entity_id in profile["zones"]),
            None,
        )
        return (
            (
                profile["key"],
                profile["zones"][entity_id],
            )
            if profile is not None
            else (None, {"behavior": "normal"})
        )

    def _profile_transition_effect(
        self,
        profiles: list[ClimateProfileData],
        entity_id: str,
        now: datetime,
        *, data=None,
    ) -> tuple[str | None, str, str | None, ClimateEvent | None]:
        """Return owner, behavior and current intent for transition decisions."""
        owner, behavior = self._profile_effect_from_profiles(profiles, entity_id)
        behavior_kind = behavior["behavior"]
        pause_action = (
            behavior.get("action") if behavior_kind == "pause" else None
        )
        schedule = self._transition_week(profiles, entity_id, data=data)
        event = self._current_schedule_event_for_schedule(entity_id, schedule, now)
        return owner, behavior_kind, pause_action, event

    async def _async_apply_profile_transition(
        self,
        previous_profiles: list[ClimateProfileData],
        next_profiles: list[ClimateProfileData],
        *,
        source: str,
        persist_change: bool = False,
        rollback_data: SchedulerData | None = None,
        track_operation: bool = False,
        publish_external: bool = True,
        external_targets: set[str] | None = None,
        zone_transitions_locked: bool = False,
        preserve_overrides: bool = False,
        on_persisted: Callable[[], None] | None = None,
    ) -> bool:
        """Reset affected runtime state and immediately enact effective behavior."""
        try:
            now = dt_util.now()
            affected: set[str] = set()
            metadata_only: set[str] = set()
            for entity_id in self._data["zones"]:
                previous_effect = self._profile_transition_effect(
                    previous_profiles, entity_id, now, data=rollback_data
                )
                next_effect = self._profile_transition_effect(
                    next_profiles, entity_id, now
                )
                previous_owner, previous_kind, previous_pause, previous_event = (
                    previous_effect
                )
                next_owner, next_kind, next_pause, next_event = next_effect
                behavior_changed = (
                    previous_kind != next_kind
                    or previous_pause != next_pause
                )
                if behavior_changed or _event_control_intent(
                    previous_event
                ) != _event_control_intent(next_event):
                    affected.add(entity_id)
                elif (
                    previous_event is not None
                    and next_event is not None
                    and (previous_event.weekday, previous_event.start)
                    != (next_event.weekday, next_event.start)
                ):
                    metadata_only.add(entity_id)

            schedule_changed = {
                entity for entity in self._data["zones"]
                if not self._is_external_execution(entity)
                and not (preserve_overrides and self._is_zone_override_active(entity, now))
                and self._transition_week(previous_profiles, entity, data=rollback_data)
                != self._transition_week(next_profiles, entity)
            }
            if schedule_changed and self._applied_preconditioning_targets:
                # Matching nominal blocks can hide an accepted early target.
                # Reconcile it before discarding its marker after persistence,
                # including completed preparation still holding until arrival.
                now_utc = dt_util.as_utc(now)
                for key, marker in self._applied_preconditioning_targets.items():
                    entity_id = key.split("|", 1)[0]
                    if (
                        entity_id in schedule_changed
                        and dt_util.as_utc(marker.active_from) <= now_utc
                        < dt_util.as_utc(marker.target_when)
                        and not self._is_zone_override_active(entity_id, now)
                    ):
                        affected.add(entity_id)
            external_affected = (
                {entity for entity in self._data["zones"] if self._is_external_execution(entity) and self._transition_week(previous_profiles, entity, data=rollback_data) != self._transition_week(next_profiles, entity)}
                if external_targets is None
                else set(external_targets)
            )
            if self._external_execution is not None:
                for entity_id in external_affected:
                    schedule = self._effective_schedule_from_profiles(
                        next_profiles, entity_id
                    )
                    if schedule is None:
                        raise ValueError(
                            f"Pause profile behavior is unavailable for external zone {entity_id}"
                        )
                    self._external_execution.ensure_schedule_supported(
                        entity_id, schedule
                    )

            # Profile and Mode metadata remains global, while physical transition
            # work is strictly limited to zones owned by Velair.
            affected = {
                entity_id for entity_id in affected
                if not self._is_external_execution(entity_id)
                and not (preserve_overrides and self._is_zone_override_active(entity_id, now))
            }
            metadata_only = {
                entity_id for entity_id in metadata_only
                if not self._is_external_execution(entity_id)
                and not (preserve_overrides and self._is_zone_override_active(entity_id, now))
            } - affected
            if track_operation:
                self._set_operation_total(len(affected))

        except (asyncio.CancelledError, Exception):
            if rollback_data is not None:
                self._restore_profile_mutation_data(rollback_data)
            raise

        cancelled_boosts: list[tuple[str, ZoneOverride]] = []
        try:
            async with self._profile_zone_mutation_scope(affected):
                for entity_id in affected:
                    self._invalidate_climate_delivery(entity_id)
                    override = self._data["zones"][entity_id].get("override")
                    if _is_boost_override(override) and not preserve_overrides:
                        self._data["zones"][entity_id]["override"] = None
                        cancelled_boosts.append((entity_id, override))
                if affected or persist_change:
                    if rollback_data is None:
                        with self._projection_save_scope():
                            await self._async_save_data()
                        self._prepare_runtime_projection(configuration=True)
                    else:
                        await self._async_save_profile_mutation(rollback_data)
        except (asyncio.CancelledError, Exception):
            for entity_id, override in cancelled_boosts:
                self._data["zones"][entity_id]["override"] = override
            for entity_id in affected:
                await self._async_restore_delivery_after_failed_mutation(entity_id)
            raise

        if on_persisted is not None:
            on_persisted()
        completion = self._async_complete_profile_transition(
            now=now,
            affected=affected,
            metadata_only=metadata_only,
            schedule_changed=schedule_changed,
            cancelled_boosts=cancelled_boosts,
            external_affected=(external_affected if publish_external else set()),
            source=source,
            track_operation=track_operation,
            zone_transitions_locked=zone_transitions_locked,
        )
        if external_affected and publish_external:
            return await self._async_finish_profile_work_before_cancellation(completion)
        await completion
        return False

    async def _async_complete_profile_transition(
        self,
        *,
        now: datetime,
        affected: set[str],
        metadata_only: set[str],
        schedule_changed: set[str],
        cancelled_boosts: list[tuple[str, ZoneOverride]],
        external_affected: set[str],
        source: str,
        track_operation: bool,
        zone_transitions_locked: bool,
    ) -> None:
        """Finish runtime work after the profile selection is durably saved."""
        async def complete_local() -> None:
            for entity_id in affected | schedule_changed:
                self._discard_preconditioning_session(entity_id)
                self._clear_applied_preconditioning_targets_for_entity(entity_id)
                if entity_id not in affected and not self._is_zone_override_active(entity_id, now):
                    self._invalidate_climate_delivery(entity_id)
                    await self._async_restore_delivery_after_failed_mutation(entity_id)
            for entity_id, override in cancelled_boosts:
                self._async_fire_boost_ended(
                    entity_id, override, reason="profile_changed",
                    restoration={"type": "none"},
                )
            for entity_id in affected:
                behavior = self._profile_zone_behavior(entity_id)
                replacement_follows = (
                    behavior["behavior"] == "pause"
                    and behavior.get("action") in (ZONE_PAUSE_ACTION_TURN_OFF, ZONE_PAUSE_ACTION_TURN_OFF_ONCE)
                ) or bool(self._iter_current_events(now, entity_id))
                try:
                    await self._async_clear_room_sensor_assist(
                        entity_id,
                        restore=not replacement_follows,
                        reason="profile_changed",
                    )
                except Exception:
                    if track_operation:
                        self._mark_operation_entity_failed(entity_id)
                    _LOGGER.exception(
                        "Failed to clear Room Assist after profile change for %s",
                        entity_id,
                    )
            for entity_id in metadata_only:
                if self.mode == MODE_AUTO and entity_id in self._room_sensor_assist_states:
                    await self._async_refresh_room_sensor_assist_from_current_event(entity_id)
            if self.mode == MODE_AUTO and not self._temperature_migration_blocked:
                for entity_id in affected:
                    if track_operation:
                        self._start_operation_entity(entity_id)
                    if self._is_zone_override_active(entity_id, now):
                        if track_operation:
                            self._advance_operation(entity_id)
                        continue
                    try:
                        behavior = self._profile_zone_behavior(entity_id)
                        if (
                            behavior["behavior"] == "pause"
                            and behavior.get("action") in (ZONE_PAUSE_ACTION_TURN_OFF, ZONE_PAUSE_ACTION_TURN_OFF_ONCE)
                        ):
                            once = behavior["action"] == ZONE_PAUSE_ACTION_TURN_OFF_ONCE
                            applied = await self._async_apply_event(
                                ClimateEvent(
                                    entity_id=entity_id,
                                    when=now,
                                    temperature=None,
                                    weekday=None,
                                    start=None,
                                    action=ACTION_TURN_OFF,
                                ),
                                source=source,
                                initial_pause="profile" if once else None,
                            )
                            if once and not applied and track_operation:
                                self._mark_operation_entity_failed(entity_id)
                        elif behavior["behavior"] != "pause":
                            applied = await self.async_apply_current_schedule(
                                entity_id, source=source
                            )
                        else:
                            applied = True
                        if track_operation and not applied and self._climate_delivery.is_deferred(entity_id):
                            if self._climate_delivery.can_redeliver(entity_id):
                                self._mark_operation_entity_deferred(entity_id)
                            else:
                                self._mark_operation_entity_failed(entity_id)
                    except Exception:
                        if track_operation:
                            self._mark_operation_entity_failed(entity_id)
                        _LOGGER.exception(
                            "Failed to apply profile behavior for %s", entity_id
                        )
                    if track_operation:
                        self._advance_operation(entity_id)
            elif track_operation:
                for entity_id in affected:
                    self._start_operation_entity(entity_id)
                    self._advance_operation(entity_id)

        if zone_transitions_locked:
            await complete_local()
        else:
            async with self._profile_zone_mutation_scope(affected | schedule_changed):
                await complete_local()

        await self._async_publish_profile_external_targets(external_affected)

    async def _async_publish_profile_external_targets(
        self, entity_ids: set[str]
    ) -> None:
        """Publish explicit effective weeks while caller owns external zone locks."""
        for entity_id in sorted(entity_ids):
            if not self._is_external_execution(entity_id):
                continue
            try:
                await self._async_publish_effective_external_schedule(
                    entity_id, zone_locked=True
                )
            except asyncio.CancelledError:
                raise
            except Exception:
                _LOGGER.exception(
                    "Failed to publish profile schedule for external zone %s",
                    entity_id,
                )
        self.async_schedule_next_event()

    async def _async_save_profile_mutation(self, previous_data: SchedulerData) -> None:
        """Persist a profile mutation, restoring runtime state if storage fails."""
        try:
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except asyncio.CancelledError:
            self._restore_profile_mutation_data(previous_data)
            raise
        except Exception:
            self._restore_profile_mutation_data(previous_data)
            raise

    def _restore_profile_mutation_data(self, previous_data: SchedulerData) -> None:
        """Roll back only fields owned by Profile and Mode mutations."""
        for key in ("profiles", "modes", "configuration_revision"):
            if key in previous_data:
                self._data[key] = deepcopy(previous_data[key])
            else:
                self._data.pop(key, None)
        current_global = self._data.setdefault("global_", {})
        previous_global = previous_data.get("global_", {})
        for key in ("active_profile_ids", "active_mode_id", "base_profile_ids", "base_mode_id", "zone_profile_overrides"):
            if key in previous_global:
                current_global[key] = deepcopy(previous_global[key])
            else:
                current_global.pop(key, None)

    def _reconcile_portable_selection(self, data, *, profiles_replaced, modes_replaced):
        state = data["global_"]
        profiles = data.get("profiles", [])
        profile_zones = {profile["key"]: profile["zones"] for profile in profiles}
        if profiles_replaced:
            if not modes_replaced:
                data["modes"] = normalize_modes(data.get("modes", []),
                    {key: set(zones) for key, zones in profile_zones.items()})
            retained = [key for key in state.get("base_profile_ids", state.get("active_profile_ids", []))
                        if key in profile_zones]
            if self._conflicting_profile_zones(profiles, retained):
                raise ValueError("Imported profiles would make the active set configure the same zone")
            state["active_profile_ids"] = retained
            state["base_profile_ids"] = list(retained)
            state["zone_profile_overrides"] = {entity: key for entity, key in state.get("zone_profile_overrides", {}).items()
                if entity in data["zones"] and (key is None or entity in profile_zones.get(key, {}))}
        if profiles_replaced or modes_replaced:
            selected = next((mode for mode in data.get("modes", [])
                             if mode["key"] == state.get("base_mode_id", state.get("active_mode_id"))), None)
            if selected is None or selected["profile_ids"] != state.get("base_profile_ids", state.get("active_profile_ids", [])):
                state["base_mode_id"] = None
            state["active_mode_id"] = None if state.get("zone_profile_overrides") else state.get("base_mode_id")

    async def async_replace_portable_data(
        self,
        *,
        zones: dict[str, ZoneData] | None = None,
        templates: list[ScheduleTemplateData] | None = None,
        block_presets: list[dict] | None = None,
        settings: PanelSettingsData | None = None,
        preconditioning_learning: dict[str, PreconditioningLearningData]
        | None = None,
        profiles: list[ClimateProfileData] | None = None,
        modes: list[VelairModeData] | None = None,
        planned_return: dict | None = None,
        room_groups: dict | None = None,
        member_comfort: dict | None = None,
    ) -> None:
        """Serialize portable replacement with profile mutations."""
        async with self._profile_mutation_lock:
            if settings is not None and "hvac_compatibility_groups" in settings:
                groups = normalize_hvac_compatibility_groups(
                    settings["hvac_compatibility_groups"], self._configured_physical_entities()
                )
                settings = {**settings, "hvac_compatibility_groups": groups}
            if preconditioning_learning is not None:
                preconditioning_learning = deepcopy(preconditioning_learning)
                target_zones = zones if zones is not None else self._data["zones"]
                for entity_id, histories in preconditioning_learning.items():
                    config = normalize_preconditioning_data(
                        target_zones.get(entity_id, {}).get("preconditioning")
                    )
                    for direction, key in (("heat", "heating_setpoint_offset"),
                                           ("cool", "cooling_setpoint_offset")):
                        history = histories.get(direction, {})
                        if "setpoint_offset" not in history:
                            continue
                        offset = history.pop("setpoint_offset")
                        if (not isinstance(offset, (int, float)) or not math.isfinite(offset)
                                or not math.isclose(offset, config[key], rel_tol=0, abs_tol=0.000001)):
                            raise ValueError(
                                f"Preconditioning learning offset for {entity_id} ({direction}) "
                                "does not match its configured offset"
                            )
            if room_groups is not None:
                from .room_groups import normalize_room_groups
                candidate = deepcopy(self._data)
                candidate["room_groups"] = normalize_room_groups(room_groups, self._configured_physical_entities())
                for field, value in (("zones", zones), ("member_comfort", member_comfort), ("templates", templates), ("block_presets", block_presets),
                                     ("settings", settings), ("preconditioning_learning", preconditioning_learning),
                                     ("profiles", profiles), ("modes", modes), ("planned_return", planned_return)):
                    if value is not None:
                        candidate[field] = deepcopy(value)
                retained_learning = deepcopy(self._data.get("preconditioning_learning", {}))
                for entity_id, zone in candidate["zones"].items():
                    before = normalize_preconditioning_data(
                        self._data["zones"].get(entity_id, {}).get("preconditioning")
                    )
                    after = normalize_preconditioning_data(zone.get("preconditioning"))
                    history = retained_learning.get(entity_id)
                    if isinstance(history, dict):
                        for direction, key in (("heat", "heating_setpoint_offset"),
                                               ("cool", "cooling_setpoint_offset")):
                            if before[key] != after[key]:
                                history[direction] = {"observations": []}
                candidate["preconditioning_learning"] = retained_learning
                if preconditioning_learning is not None:
                    candidate["preconditioning_learning"].update(deepcopy(preconditioning_learning))
                if modes is not None:
                    candidate["modes"] = validate_modes(candidate["modes"],
                        {profile["key"]: set(profile["zones"]) for profile in candidate.get("profiles", [])})
                self._reconcile_portable_selection(candidate, profiles_replaced=profiles is not None, modes_replaced=modes is not None)
                if planned_return is not None or modes is not None or profiles is not None:
                    from .models import validate_planned_return
                    candidate["planned_return"] = validate_planned_return(candidate.get("planned_return", {}), candidate.get("modes", []), candidate.get("profiles", []))
                    if planned_return is not None or modes is not None:
                        candidate["planned_return_episode"] = None
                self._validate_group_candidate(candidate)
                await self._async_commit_group_candidate(
                    candidate, portable=True, imported_learning=preconditioning_learning)
                return
            if block_presets is not None or self._data.get("block_presets") or any(zone.get("template_links") for _destination, zone in destinations({**self._data, **({"zones": zones} if zones is not None else {}), **({"profiles": profiles} if profiles is not None else {})})):
                async with self._profile_zone_mutation_scope(set(self._data["zones"])):
                    await self._async_replace_portable_data_locked(zones=zones, templates=templates, block_presets=block_presets, settings=settings, preconditioning_learning=preconditioning_learning, profiles=profiles, modes=modes, planned_return=planned_return, profile_transition_locked=True)
                return
            profile_transition_locked = profiles is not None and zones is None
            profile_transition_targets: set[str] = set()
            if profile_transition_locked:
                preview_profiles = validate_climate_profiles(
                    deepcopy(profiles), list(self._data["zones"])
                )
                preview_by_id = {
                    profile["key"]: profile for profile in preview_profiles
                }
                preview_data = deepcopy(self._data)
                preview_data["profiles"] = preview_profiles
                preview_overrides = {entity: key for entity, key in self.profile_selection["zone_profile_overrides"].items()
                    if key is None or key in preview_by_id and entity in preview_by_id[key]["zones"]}
                preview_active = self._selection_profiles(
                    [key for key in self.active_profile_ids if key in preview_by_id], preview_overrides, data=preview_data)
                profile_transition_targets = self._profile_transition_zone_changes(
                    deepcopy(self._active_profiles()), preview_active
                )
                profiles = preview_profiles
            lock_entity_ids = (
                set(self._data["zones"]) | set(zones)
                if zones is not None
                else profile_transition_targets
            )
            locks = [
                self._zone_override_lock(entity_id)
                for entity_id in sorted(lock_entity_ids)
            ]
            acquired: list[_ReentrantAsyncLock] = []
            try:
                for lock in locks:
                    await lock.acquire()
                    acquired.append(lock)
                await self._async_replace_portable_data_locked(
                    zones=zones,
                    templates=templates,
                    settings=settings,
                    preconditioning_learning=preconditioning_learning,
                    profiles=profiles,
                    modes=modes,
                    planned_return=planned_return,
                    profile_transition_locked=profile_transition_locked,
                )
            finally:
                for lock in reversed(acquired):
                    lock.release()

    async def _async_replace_portable_data_locked(
        self,
        *,
        zones: dict[str, ZoneData] | None = None,
        templates: list[ScheduleTemplateData] | None = None,
        block_presets: list[dict] | None = None,
        settings: PanelSettingsData | None = None,
        preconditioning_learning: dict[str, PreconditioningLearningData]
        | None = None,
        profiles: list[ClimateProfileData] | None = None,
        modes: list[VelairModeData] | None = None,
        planned_return: dict | None = None,
        profile_transition_locked: bool = False,
    ) -> None:
        """Replace persisted sections from a portable import."""
        resource_candidate = deepcopy(self._data)
        for field, value in (("zones", zones), ("templates", templates), ("block_presets", block_presets), ("profiles", profiles)):
            if value is not None:
                resource_candidate[field] = deepcopy(value)
        self._validate_configuration_resources(resource_candidate)
        validate_preconditioning_dependencies(resource_candidate["zones"])
        previous_resource_events = {entity: self.get_active_target_event(entity) for entity in self._data["zones"]}
        resource_changed_targets = set()
        if templates is not None or block_presets is not None:
            for entity, zone in self._data["zones"].items():
                old = self._effective_schedule(entity, zone)
                next_source = resource_candidate["zones"][entity]
                for profile in self._selection_profiles(data=resource_candidate):
                    if entity in profile["zones"]:
                        behavior = profile["zones"][entity]
                        if behavior["behavior"] == "schedule":
                            next_source = behavior
                        elif behavior["behavior"] == "pause":
                            next_source = None
                        break
                next_week = self._resolved_resource_week(resource_candidate, entity, next_source) if next_source is not None else None
                if old != next_week:
                    resource_changed_targets.add(entity)

        if zones is not None:
            validated_zones = deepcopy(zones)
            for entity_id, zone in validated_zones.items():
                for weekday in WEEKDAYS:
                    if weekday in zone.get("template_links", {}) or any("preset_key" in block for block in zone["schedule"][weekday]):
                        continue
                    blocks = self._blocks_for_entity_capabilities(
                        entity_id, zone["schedule"][weekday]
                    )
                    self.ensure_blocks_in_temperature_limits(entity_id, blocks, zone_config=zone)
                    zone["schedule"][weekday] = self._snap_blocks_for_entity(
                        entity_id, blocks, zone_config=zone
                    )
            zones = validated_zones
        if profiles is not None:
            # Validate the complete profile section before mutating any other
            # imported section so a rejected import remains atomic in memory.
            profiles = validate_climate_profiles(
                profiles,
                list((zones if zones is not None else self._data["zones"])),
            )
            for profile in profiles:
                self._validate_profile(profile, data=resource_candidate)
        target_zones = zones if zones is not None else self._data["zones"]
        if self._external_execution is not None:
            for entity_id, target_zone in target_zones.items():
                execution = target_zone.get("execution")
                if not isinstance(execution, dict) or execution.get("type") != "external":
                    continue
                provider_key = execution.get("provider")
                self._external_execution.ensure_schedule_supported(
                    entity_id,
                    self._resolved_resource_week(resource_candidate, entity_id, target_zone),
                    provider_key if isinstance(provider_key, str) else None,
                )
                for profile in profiles or []:
                    behavior = profile["zones"].get(entity_id)
                    if behavior is None or behavior["behavior"] == "normal":
                        continue
                    if behavior["behavior"] == "pause":
                        raise ValueError(
                            f"Pause profile behavior is unavailable for external zone {entity_id}"
                        )
                    self._external_execution.ensure_schedule_supported(
                        entity_id,
                        self._resolved_resource_week(resource_candidate, entity_id, behavior),
                        provider_key if isinstance(provider_key, str) else None,
                    )
        target_profiles = (
            profiles if profiles is not None else self._data.get("profiles", [])
        )
        target_profile_zones = {
            profile["key"]: set(profile["zones"])
            for profile in target_profiles
        }
        if modes is not None:
            modes = validate_modes(modes, target_profile_zones)
        effective_modes = (modes if modes is not None else
                           normalize_modes(self.get_modes(), target_profile_zones) if profiles is not None else self.get_modes())
        from .models import validate_planned_return
        if planned_return is not None or modes is not None or profiles is not None:
            validated_return = validate_planned_return(
                planned_return if planned_return is not None else self._data.get("planned_return", {}),
                effective_modes, target_profiles)
            if planned_return is not None or modes is not None:
                planned_return = validated_return
        if profiles is not None:
            retained_active_profile_ids = [
                profile_id
                for profile_id in self.active_profile_ids
                if profile_id in target_profile_zones
            ]
            duplicate_zones = self._conflicting_profile_zones(
                target_profiles,
                retained_active_profile_ids,
            )
            if duplicate_zones:
                raise ValueError(
                    "Imported profiles would make the active set configure "
                    "the same zone: " + ", ".join(sorted(duplicate_zones))
                )
        # Restore the old physical Room Assist target before taking learning
        # ownership; climate delivery must never wait under the learning lock.
        if zones is not None:
            restore_entities = set(self._data["zones"])
            for entity_id in restore_entities | set(zones):
                self._invalidate_climate_delivery(entity_id)
            if not self._temperature_migration_blocked:
                try:
                    await self._async_clear_room_sensor_assist(restore=True, reason="portable_import")
                except (asyncio.CancelledError, Exception):
                    for entity_id in restore_entities:
                        await self._async_restore_delivery_after_failed_mutation(entity_id)
                    raise

        await self._preconditioning_learning_mutation_lock.acquire()
        learning_lock_held = True

        def release_learning_lock() -> None:
            nonlocal learning_lock_held
            if learning_lock_held:
                learning_lock_held = False
                self._preconditioning_learning_mutation_lock.release()

        try:
            previous_data = deepcopy(self._data)
            previous_profile_ids = self.active_profile_ids
            previous_active_profiles = deepcopy(self._active_profiles())
            previous_preconditioning_sessions = deepcopy(
                self._preconditioning_sessions
            )
            previous_applied_preconditioning_targets = deepcopy(
                self._applied_preconditioning_targets
            )
            previous_comfort_snapshots = deepcopy(
                self._comfort_assessment_snapshots
            )
            portable_delivery_entities = (
                set(previous_data["zones"])
                if zones is not None or profiles is not None
                else set()
            )

            async def rollback_portable_mutation() -> None:
                nonlocal learning_lock_held
                if not learning_lock_held:
                    await self._preconditioning_learning_mutation_lock.acquire()
                    learning_lock_held = True
                self._data.clear()
                self._data.update(previous_data)
                self._preconditioning_sessions = previous_preconditioning_sessions
                self._applied_preconditioning_targets = (
                    previous_applied_preconditioning_targets
                )
                self._comfort_assessment_snapshots = previous_comfort_snapshots
                release_learning_lock()
                for restored_entity_id in portable_delivery_entities:
                    await self._async_restore_delivery_after_failed_mutation(
                        restored_entity_id
                    )

            def report_import_interruptions() -> None:
                for entity_id, session in previous_preconditioning_sessions.items():
                    if entity_id not in self._preconditioning_sessions:
                        self._report_learning_interruption(session)

            async def publish_imported_external_schedules() -> None:
                if self._external_execution is None:
                    return
                candidates = set(zones or {}) | resource_changed_targets
                if profiles is not None:
                    candidates.update(self._data["zones"])
                for imported_entity_id in sorted(candidates):
                    await self._async_publish_effective_external_schedule(imported_entity_id)

            if zones is not None:
                self._strip_completed_anchor_fields(self._data, set(self._data["zones"]) | set(zones))
                for entity_id in portable_delivery_entities | set(zones):
                    self._invalidate_climate_delivery(entity_id)
                self._clear_preconditioning_sessions(report=False)
                self._applied_preconditioning_targets.clear()
                self._comfort_assessment_snapshots.clear()
                self._data["zones"] = zones
                # Retained local samples belong to their configured control rule.
                # Compatible imported learning is installed afterwards, so a combined
                # import keeps its supplied samples rather than clearing them again.
                retained_learning = self._data.get("preconditioning_learning", {})
                for entity_id, zone in zones.items():
                    before = normalize_preconditioning_data(
                        previous_data["zones"].get(entity_id, {}).get("preconditioning")
                    )
                    after = normalize_preconditioning_data(zone.get("preconditioning"))
                    zone_learning = retained_learning.get(entity_id)
                    if not isinstance(zone_learning, dict):
                        continue
                    for direction, key in (("heat", "heating_setpoint_offset"),
                                           ("cool", "cooling_setpoint_offset")):
                        if before[key] != after[key]:
                            zone_learning[direction] = {"observations": []}
            if planned_return is not None:
                self._data["planned_return"] = deepcopy(planned_return)
                self._data["planned_return_episode"] = None
            if block_presets is not None:
                self._data["block_presets"] = deepcopy(block_presets)
            self._data["configuration_revision"] = self._data.get("configuration_revision", 0) + 1
            if templates is not None:
                self._data["templates"] = templates
                self._data["templates_seeded"] = True
                self._data["templates_seeded_version"] = DEFAULT_SCHEDULE_TEMPLATES_VERSION
            if settings is not None:
                settings = deepcopy(settings)
                current_settings = self._data["settings"]
                cleanup = set(current_settings.get("shared_demand_cleanup", []))
                next_outputs = {group["switch_entity_id"] for group in settings.get("shared_demand_groups", []) if group.get("enabled")}
                cleanup.update(group["switch_entity_id"] for group in current_settings.get("shared_demand_groups", [])
                               if isinstance(group, dict) and group.get("enabled") and group.get("switch_entity_id") not in next_outputs)
                settings.pop("shared_demand_cleanup", None)
                if cleanup:
                    settings["shared_demand_cleanup"] = sorted(cleanup - next_outputs)
                self._data["settings"] = settings
            if preconditioning_learning is not None:
                current_learning = self._data.setdefault(
                    "preconditioning_learning",
                    {},
                )
                current_learning.update(preconditioning_learning)
                for entity_id in preconditioning_learning:
                    self._preconditioning_sessions.pop(entity_id, None)
                self._refresh_preconditioning_listener()
            if profiles is not None:
                self._data["profiles"] = profiles
            if modes is not None:
                self._data["modes"] = modes
            self._data["settings"] = library_settings(self._data["settings"], self._data)
            self._reconcile_portable_selection(self._data, profiles_replaced=profiles is not None, modes_replaced=modes is not None)
            if profiles is not None:
                next_active_profiles = deepcopy(self._active_profiles())
                cancelled = False
                import_persisted = False

                def profile_import_persisted() -> None:
                    nonlocal import_persisted
                    import_persisted = True
                    release_learning_lock()
                    self._publish_hvac_compatibility_groups()

                try:
                    cancelled = await self._async_apply_profile_transition(
                        previous_active_profiles,
                        next_active_profiles,
                        source="portable_import",
                        persist_change=True,
                        rollback_data=previous_data,
                        publish_external=zones is None,
                        zone_transitions_locked=profile_transition_locked,
                        on_persisted=profile_import_persisted,
                    )
                except (asyncio.CancelledError, Exception) as err:
                    # Completion runs after storage committed and learning
                    # ownership was released. Rolling back then would erase
                    # newer observations and contradict the saved configuration.
                    if not import_persisted:
                        await rollback_portable_mutation()
                    else:
                        setattr(err, "velair_import_persisted", True)
                        if not self._stopped:
                            self.async_schedule_next_event()
                    raise
                report_import_interruptions()
                self._async_fire_selection_changed(self._selection_from_data(previous_data), "portable_import")
                if previous_profile_ids != self.active_profile_ids:
                    self._async_fire_profile_changed(
                        self.active_profile_ids,
                        previous_profile_ids=previous_profile_ids,
                        source="portable_import",
                    )
                if zones is not None:
                    await publish_imported_external_schedules()
                if cancelled:
                    raise asyncio.CancelledError
                return

            if modes is not None:
                try:
                    await self._async_save_profile_mutation(previous_data)
                except (asyncio.CancelledError, Exception):
                    await rollback_portable_mutation()
                    raise
                release_learning_lock()
                self._publish_hvac_compatibility_groups()
                await publish_imported_external_schedules()
                self._async_write_state()
                report_import_interruptions()
                self._async_fire_selection_changed(self._selection_from_data(previous_data), "portable_import")
                return

            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                await rollback_portable_mutation()
                raise
            release_learning_lock()
            self._publish_hvac_compatibility_groups()
            report_import_interruptions()
            await publish_imported_external_schedules()
            for entity in resource_changed_targets:
                await self._async_finalize_schedule_mutation(entity, previous_resource_events[entity], dt_util.now(), reason="portable_import")
            self.async_schedule_next_event()

        finally:
            release_learning_lock()

    async def async_prepare_data_reset(self) -> None:
        """Clear runtime-only state before storage-owned reset replacement."""
        self._publish_hvac_compatibility_groups()
        for entity_id in self._data["zones"]:
            self._invalidate_climate_delivery(entity_id)
        self._clear_preconditioning_sessions()
        self._applied_preconditioning_targets.clear()
        self._comfort_assessment_snapshots.clear()
        if not self._temperature_migration_blocked:
            await self._async_clear_room_sensor_assist(
                restore=True, reason="data_reset"
            )

    async def _async_finalize_schedule_mutation(
        self,
        entity_id: str,
        previous_event: ClimateEvent | None,
        now: datetime,
        *,
        reason: str,
        force_apply: bool = False,
    ) -> None:
        """Reconcile runtime state after one persisted schedule mutation."""
        self._prepare_runtime_projection(now, configuration=True, refresh_horizon=True)
        if self._is_external_execution(entity_id):
            self.async_schedule_next_event()
            return
        zone = self._data["zones"][entity_id]
        schedule = self._effective_schedule(entity_id, zone)
        session = self._preconditioning_sessions.get(entity_id)
        if session is not None and not self._preconditioning_session_window_is_valid(session, schedule):
            self._discard_preconditioning_session(entity_id)
        for key, marker in list(self._applied_preconditioning_targets.items()):
            planned_target = self._planned_return.target(entity_id)
            owns_return_marker = planned_target is not None and key == self._preconditioning_event_key(
                entity_id, planned_target.weekday, planned_target.start, planned_target.target_when,
            )
            if key.startswith(f"{entity_id}|") and not owns_return_marker and not self._preconditioning_window_is_valid(
                entity_id, schedule, marker.active_from, marker.target_when,
            ):
                self._applied_preconditioning_targets.pop(key, None)
        event = self.get_active_target_event(entity_id)
        intent_changed = _event_control_intent(event) != _event_control_intent(
            previous_event
        )
        source_changed = (
            event is not None
            and previous_event is not None
            and (event.weekday, event.start)
            != (previous_event.weekday, previous_event.start)
        )

        if force_apply and not intent_changed:
            self._invalidate_climate_delivery(entity_id)
        if intent_changed:
            self._invalidate_climate_delivery(entity_id)
            self._discard_preconditioning_session(entity_id)
            self._clear_applied_preconditioning_targets_for_entity(entity_id)
            if not force_apply:
                with measure_save_phase("room_assist"):
                    await self._async_clear_room_sensor_assist(
                        entity_id,
                        restore=event is None,
                        reason=reason,
                    )
        elif (
            source_changed
            and self.mode == MODE_AUTO
            and entity_id in self._room_sensor_assist_states
        ):
            # The physical target is unchanged, but Room Assist must follow the
            # new authoritative source block without restoring or resending it.
            with measure_save_phase("room_assist"):
                await self._async_refresh_room_sensor_assist_from_current_event(entity_id)

        self.async_schedule_next_event()

        if not (intent_changed or force_apply) or event is None or self.mode != MODE_AUTO:
            return

        try:
            with measure_save_phase("climate_apply"):
                await self.async_apply_current_schedule(
                    entity_id,
                    source="schedule_saved",
                )
        except Exception:
            _LOGGER.exception(
                "Failed to apply current schedule after saving a schedule for %s",
                entity_id,
            )

    async def _async_restore_delivery_after_failed_mutation(
        self,
        entity_id: str,
    ) -> None:
        """Re-register restored intent after save rollback without reapplying it."""
        self._prepare_runtime_projection(configuration=True, hydrate_completed=True)
        if self.mode != MODE_AUTO:
            return

        def resolve_restored() -> Delivery | None:
            restored_event = self._resolve_authoritative_delivery_event(entity_id)
            if restored_event is None:
                return None
            logbook_request = None

            async def apply() -> None:
                nonlocal logbook_request
                logbook_request = await self._async_apply_resolved_event_call(
                    restored_event,
                    hvac_mode=restored_event.hvac_mode,
                    source="mutation_rollback",
                )

            async def commit(is_current: CurrentGuard) -> None:
                await self._async_commit_resolved_event(
                    restored_event,
                    hvac_mode=restored_event.hvac_mode,
                    source="mutation_rollback",
                    is_current=is_current,
                    logbook_request=logbook_request,
                )

            return Delivery(apply, commit)

        if resolve_restored() is not None:
            self._climate_delivery.register_current(entity_id, resolve_restored)

    @measure_save_phase("reschedule")
    def async_schedule_next_event(self, *, configuration: bool = True) -> None:
        """Schedule the next scheduler action."""
        now = dt_util.now()
        configuration = configuration or self._sensor_replan_configuration_required(now)
        self._prepare_runtime_projection(now, configuration=configuration, refresh_horizon=configuration, hydrate_completed=True)
        self._refresh_capability_listener()
        self._refresh_group_listener()
        self._clear_timer()
        if self._temperature_migration_blocked:
            self._planned_return.stop()
            self._clear_preconditioning_sessions()
            self._clear_preconditioning_replan_listener()
            self._clear_preconditioning_replan_timer()
            self._clear_room_sensor_assist_listener()
            self._clear_room_sensor_assist_timer()
            self._clear_comfort_listener()
            self.next_events_by_zone = []
            self._effective_weekly_snapshot = []
            self._next_event_by_entity = {}
            self.next_events = []
            self.next_event = None
            self._async_write_state()
            return
        if self._timer_cursor is None:
            self._timer_cursor = dt_util.as_utc(now)
        self._planned_return.refresh()
        self._refresh_preconditioning_replan_listener()

        if self.mode == MODE_AUTO:
            future_events = (self._iter_future_events(now) if configuration
                             else self._iter_future_events(now, configuration=False))
            self._effective_weekly_snapshot = future_events
            zone_events = self.calculate_next_events_by_zone(now, future_events=future_events)
            self.next_events_by_zone = zone_events
            self._next_event_by_entity = {
                event.entity_id: event
                for event in zone_events
            }
            next_time = min((event.when for event in zone_events), default=None)
            self.next_events = (
                [event for event in zone_events if event.when == next_time]
                if next_time is not None
                else []
            )
            self.next_event = self.next_events[0] if self.next_events else None
            self._async_update_preconditioning_plans(zone_events)
        else:
            self.next_events_by_zone = []
            self._effective_weekly_snapshot = []
            self._next_event_by_entity = {}
            self.next_events = []
            self.next_event = None
            self._async_cancel_preconditioning_plans(reason="scheduler_not_auto")
        next_action = (self._calculate_next_action_time(now) if configuration
                       else self._calculate_next_action_time(now, configuration=False))
        self._refresh_room_sensor_assist_listener()
        self._refresh_comfort_listener()
        if next_action is None:
            self._async_write_state()
            return

        generation = self._timer_generation

        async def handle_timer(scheduled: datetime) -> None:
            await self._handle_timer(scheduled, generation=generation)

        if dt_util.as_utc(next_action) <= dt_util.as_utc(now):
            self._hass.async_create_task(handle_timer(now))
            self._async_write_state()
            return

        self._unsub_timer = async_track_point_in_time(
            self._hass,
            handle_timer,
            next_action,
        )
        self._async_write_state()

    def calculate_next_event(self, now: datetime) -> ClimateEvent | None:
        """Return the next schedule event after now."""
        next_events = self.calculate_next_events(now)
        return next_events[0] if next_events else None

    def calculate_next_events(self, now: datetime) -> list[ClimateEvent]:
        """Return all next schedule events sharing the earliest timestamp."""
        candidates = [
            event
            for event in self._iter_future_events(now)
            if event.when > now or _is_due_preconditioning_event(event, now)
        ]
        if not candidates:
            return []

        next_time = min(event.when for event in candidates)
        return [event for event in candidates if event.when == next_time]

    def calculate_next_events_by_zone(self, now: datetime, *, future_events: list[ClimateEvent] | None = None) -> list[ClimateEvent]:
        """Return the next schedule event for each zone."""
        events_by_entity: dict[str, ClimateEvent] = {}
        for event in self._iter_future_events(now) if future_events is None else future_events:
            if event.when <= now and not _is_due_preconditioning_event(event, now):
                continue

            current = events_by_entity.get(event.entity_id)
            if current is None or event.when < current.when:
                events_by_entity[event.entity_id] = event

        return sorted(events_by_entity.values(), key=lambda event: event.when)

    async def _async_drain_room_sensor_sources(self, now):
        """Retire crossed reference authority once, without restoring old intent."""
        changed = self._room_sensor_schedules.drain(now)
        for entity_id in changed:
            zone = self._data["zones"].get(entity_id)
            if (self.mode != MODE_AUTO or not zone or not zone.get("enabled")
                    or self._stopped or self._temperature_migration_blocked
                    or self._is_external_execution(entity_id)
                    or self._is_zone_override_active(entity_id, now)):
                # Only automatic delivery depends on the selected room. Boost,
                # Manual and pause retain their own delivery/assist generations;
                # their entry/resume paths own retirement and reconciliation.
                continue
            self._invalidate_climate_delivery(entity_id)
            self._discard_preconditioning_session(entity_id, report=False)
            self._clear_applied_preconditioning_targets_for_entity(entity_id)
            await self._async_clear_room_sensor_assist(
                entity_id, restore=False, reason="sensor_reference_changed")
        if changed:
            self._prepare_runtime_projection(now, entities=set(changed), publish=False)
        return changed

    @contextmanager
    def _room_sensor_listener_batch(self):
        enabled = bool(self._room_sensor_schedules.entries)
        if enabled:
            self._room_sensor_listener_batch_depth += 1
        try:
            yield
        finally:
            if enabled:
                self._room_sensor_listener_batch_depth -= 1
                if not self._room_sensor_listener_batch_depth and self._room_sensor_listener_dirty:
                    self._room_sensor_listener_dirty = False
                    self._refresh_room_sensor_assist_listener()

    def _blocks_after_expired_preconditioning(
        self, cursor: datetime, now: datetime,
    ) -> dict[str, ClimateEvent]:
        """Keep crossed blocks when learning or offset retirement refreshes the forecast."""
        # A temporary offset can outlive its learning session.
        targets = {
            marker.event.entity_id: marker.target_when
            for marker in self._applied_preconditioning_targets.values()
            if marker.event is not None and not marker.retired and marker.offset is not None
        }
        targets.update((entity, session.target_when) for entity, session in self._preconditioning_sessions.items())
        crossed = {}
        cutoff = dt_util.as_utc(now)
        for entity_id, target_when in targets.items():
            nominal = dt_util.as_utc(target_when)
            if nominal >= cutoff:
                continue
            current = self._current_schedule_event(entity_id, now)
            if current is not None and dt_util.as_utc(current.when) > max(cursor, nominal):
                crossed[entity_id] = current
        return crossed

    async def _handle_timer(
        self, now: datetime, *, generation: int | None = None,
        drain_deferred: bool = False,
    ) -> None:
        """Drain crossed deadlines once, resolving each zone's latest intent."""
        async with self._timer_lock:
            with self._room_sensor_listener_batch():
                if (
                    self._temperature_migration_blocked or self._stopped
                    or (generation is not None and generation != self._timer_generation)
                ):
                    return
                epoch = self._timer_epoch
                now = dt_util.as_local(now)
                cutoff = max(dt_util.as_utc(now), dt_util.as_utc(dt_util.now()))
                cursor = self._timer_cursor
                if cursor is None:
                    # Direct callers retain the historical one-minute due window.
                    cursor = dt_util.as_utc(now) - timedelta(minutes=1)
                delivered_intents: dict[str, tuple[object, ...]] = {}
                first_scan = True
                while first_scan or cutoff > cursor:
                    if self._stopped or self._temperature_migration_blocked or epoch != self._timer_epoch:
                        return
                    first_scan = False
                    action_now = cutoff.astimezone(now.tzinfo)
                    reference_changes = await self._async_drain_room_sensor_sources(action_now)
                    expired_overrides = await self._async_clear_expired_zone_overrides(action_now)
                    resumed = await self._async_clear_expired_global_mode(action_now)
                    crossed = self._blocks_after_expired_preconditioning(cursor, action_now)
                    await self._async_expire_preconditioning_sessions(action_now, timer_owned=crossed.keys())
                    if self._stopped or self._temperature_migration_blocked or epoch != self._timer_epoch:
                        return
                    if resumed and self.mode == MODE_AUTO:
                        self._timer_resume_entities.update(self._data["zones"])
                    due_by_entity: dict[str, tuple[datetime, ClimateEvent]] = {}
                    if self.mode == MODE_AUTO:
                        scan_cursor = min((cursor, *self._deferred_timer_cursors.values())) if drain_deferred else cursor
                        scan_from = (scan_cursor - timedelta(microseconds=1)).astimezone(now.tzinfo)
                        events = self._iter_future_events(scan_from, clear_applied=False)
                        events.extend(crossed.values())
                        for event in events:
                            entity_cursor = self._deferred_timer_cursors.get(event.entity_id, cursor) if drain_deferred else cursor
                            if self._timer_authority_pending(event.entity_id):
                                self._defer_timer_entity(event.entity_id, entity_cursor)
                                continue
                            if not drain_deferred and event.entity_id in self._deferred_timer_cursors:
                                continue
                            nominal = dt_util.as_utc(event.target_when or event.when)
                            application = dt_util.as_utc(event.when)
                            if event.entity_id in expired_overrides:
                                continue
                            if self._is_zone_override_active(event.entity_id, cutoff):
                                continue
                            if self._is_applied_preconditioning_event(event):
                                continue
                            if entity_cursor < nominal <= cutoff:
                                due_at = nominal
                            elif event.target_when is not None and application <= cutoff < nominal:
                                if application <= entity_cursor and self._was_preconditioning_attempted(event):
                                    continue
                                due_at = application
                            else:
                                continue
                            previous = due_by_entity.get(event.entity_id)
                            if previous is None or due_at > previous[0]:
                                due_by_entity[event.entity_id] = (due_at, event)
                    for entity_id in reference_changes:
                        zone = self._data["zones"].get(entity_id)
                        if (self.mode != MODE_AUTO or not zone or not zone.get("enabled")
                                or self._is_external_execution(entity_id)
                                or self._is_zone_override_active(entity_id, action_now)
                                or entity_id in expired_overrides):
                            continue
                        target = self._room_sensor_assist_target_event(entity_id, now=action_now)
                        if target is not None:
                            due_by_entity.setdefault(entity_id, (cutoff, target))
                    if drain_deferred:
                        # A refreshed forecast may no longer contain nominal
                        # transitions crossed while its configuration was held.
                        # Only its latest committed current block can own them.
                        for entity_id, deferred_cursor in list(self._deferred_timer_cursors.items()):
                            if (self._timer_authority_pending(entity_id)
                                    or self.mode != MODE_AUTO
                                    or self._is_zone_override_active(entity_id, action_now)):
                                continue
                            current = self._current_schedule_event(entity_id, action_now)
                            if (current is not None and deferred_cursor < dt_util.as_utc(current.when) <= cutoff
                                    and not self._is_applied_preconditioning_event(current)):
                                due_by_entity.setdefault(entity_id, (dt_util.as_utc(current.when), current))
                    # Publish the scan boundary before yielding to climate delivery.
                    self._timer_cursor = cutoff
                    self._prepare_runtime_projection(action_now, configuration=True, refresh_horizon=True)
                    resuming_entities = self._collect_timer_resumptions(
                        action_now, expired_overrides, due_by_entity,
                    )
                    if drain_deferred:
                        for entity_id in list(self._deferred_timer_cursors):
                            if not self._timer_authority_pending(entity_id) and entity_id not in due_by_entity:
                                self._deferred_timer_cursors.pop(entity_id, None)
                    for _, event in sorted(due_by_entity.values(), key=lambda item: (bool(self._data["zones"][item[1].entity_id].get("preconditioning", {}).get("master_entity_id")), item[0])):
                        if self._stopped or self._temperature_migration_blocked or epoch != self._timer_epoch:
                            return
                        try:
                            resuming = event.entity_id in resuming_entities
                            if resuming and event.entity_id not in self._timer_resume_entities:
                                continue
                            if self._timer_authority_pending(event.entity_id):
                                self._defer_timer_entity(event.entity_id, cursor)
                                continue
                            self._timer_resume_entities.discard(event.entity_id)
                            if resuming:
                                # A preceding zone can release dependent preparation during delivery.
                                live_at = max(action_now, dt_util.now(), key=dt_util.as_utc)
                                released_preparation = self._room_sensor_assist_due_preconditioning_event(
                                    event.entity_id, live_at,
                                )
                                event = released_preparation or event
                            resolved = self._resolve_authoritative_delivery_event(
                                event.entity_id, requested_event=event, requested_at=action_now,
                            )
                            if resolved is None and resuming and event.target_when is not None:
                                resolved = self._resolve_authoritative_delivery_event(
                                    event.entity_id, requested_at=action_now,
                                )
                                if resolved is not None:
                                    event = resolved
                            if resolved is None:
                                continue
                            self._deferred_timer_cursors.pop(event.entity_id, None)
                            intent = (
                                dt_util.as_utc(resolved.when),
                                dt_util.as_utc(resolved.target_when) if resolved.target_when else None,
                                resolved.weekday, resolved.start, _event_control_intent(resolved),
                            )
                            if delivered_intents.get(event.entity_id) == intent:
                                continue
                            # The coordinator owns recovery after this exact handoff;
                            # subsequent timer scans must not replace its retries.
                            if resolved.target_when is not None:
                                self._attempted_preconditioning_events.add(self._preconditioning_attempt_key(resolved))
                            applied = await self._async_apply_event(
                                event,
                                source="scheduler_resumed" if resuming else "scheduled_event",
                                applied_at=action_now,
                            )
                            if applied:
                                delivered_intents[event.entity_id] = intent
                        except Exception:
                            _LOGGER.exception("Failed to apply climate event for %s", event.entity_id)
                    for entity_id, override in expired_overrides.items():
                        if self._stopped or self._temperature_migration_blocked or epoch != self._timer_epoch:
                            return
                        async with self._zone_override_lock(entity_id):
                            if self._data["zones"][entity_id].get("override") is not None:
                                continue
                            if _is_boost_override(override):
                                await self._async_finish_zone_boost(
                                    entity_id, override, action_now, reason="expired",
                                )
                            elif _is_pause_override(override):
                                await self._async_apply_expired_zone_pause(entity_id)
                    cursor = cutoff
                    live_now = dt_util.now()
                    cutoff = max(cutoff, dt_util.as_utc(live_now))
                    if not self._has_crossed_scheduler_deadline(cursor, live_now):
                        break
                if not self._stopped and not self._temperature_migration_blocked and epoch == self._timer_epoch:
                    self.async_schedule_next_event()

    def _collect_timer_resumptions(
        self,
        now: datetime,
        expired_overrides: dict[str, ZoneOverride],
        due_by_entity: dict[str, tuple[datetime, ClimateEvent]],
    ) -> set[str]:
        """Reconcile a resumed zone even when its current block is no longer due."""
        resuming_entities = set()
        for entity_id in sorted(self._timer_resume_entities):
            if (
                entity_id in expired_overrides
                or not self._can_apply_scheduler_resume(entity_id, now)
            ):
                self._timer_resume_entities.discard(entity_id)
                continue
            if self._timer_authority_pending(entity_id):
                self._defer_timer_entity(entity_id, now)
                continue
            due = due_by_entity.get(entity_id)
            event = due[1] if due else self._resolve_authoritative_delivery_event(
                entity_id, requested_at=now,
            )
            if event is None:
                self._timer_resume_entities.discard(entity_id)
                continue
            due_by_entity[entity_id] = (dt_util.as_utc(now), event)
            resuming_entities.add(entity_id)
        return resuming_entities

    def _can_apply_scheduler_resume(self, entity_id: str, now: datetime) -> bool:
        return (
            self.mode == MODE_AUTO
            and bool(self._data["zones"].get(entity_id, {}).get("enabled"))
            and not self._is_external_execution(entity_id)
            and not self._is_zone_override_active(entity_id, now)
        )

    def _has_crossed_scheduler_deadline(self, cursor: datetime, now: datetime) -> bool:
        """Detect real work after a scan without looping on clock advancement."""
        cutoff = dt_util.as_utc(now)
        if cutoff <= cursor:
            return False
        if self.mode == MODE_AUTO:
            scan_from = (cursor - timedelta(microseconds=1)).astimezone(now.tzinfo)
            for event in self._iter_future_events(scan_from, clear_applied=False):
                if self._timer_authority_pending(event.entity_id):
                    self._defer_timer_entity(event.entity_id, cursor)
                    continue
                if event.entity_id in self._deferred_timer_cursors:
                    continue
                if self._is_applied_preconditioning_event(event):
                    continue
                if any(cursor < dt_util.as_utc(instant) <= cutoff for instant in (
                    event.when, event.target_when or event.when,
                )):
                    return True
        reference_deadline = self._room_sensor_schedules.next_deadline()
        if reference_deadline is not None and dt_util.as_utc(reference_deadline) <= cutoff:
            return True
        expirations = [self._get_global_mode_expiration(), self._get_next_zone_override_expiration()]
        expirations.extend(session.target_when for session in self._preconditioning_sessions.values())
        expirations.extend(watch.deadline for watch in self._comfort_watches.values())
        expirations.extend(marker.target_when for marker in self._applied_preconditioning_targets.values()
                           if not marker.retired and marker.offset is not None)
        return any(instant is not None and dt_util.as_utc(instant) <= cutoff for instant in expirations)

    async def _async_finish_zone_boost(
        self,
        entity_id: str,
        override: ZoneOverride,
        now: datetime,
        *,
        reason: str,
    ) -> None:
        """Finalize a boost through the same path for expiry and cancellation."""
        _restoration, scheduled_event = self._resolve_ended_zone_boost_restoration(
            entity_id,
            override,
            now,
        )

        async def announce(is_current: CurrentGuard) -> None:
            if not is_current():
                return
            restoration, _event = self._resolve_ended_zone_boost_restoration(
                entity_id, override, dt_util.now())
            pending = self._data["zones"].get(entity_id, {}).get("pending_boost_return")
            if pending is not None:
                if pending.get("announced"):
                    return
                pending["announced"] = True
                try:
                    with self._projection_save_scope():
                        await self._async_save_data()
                except (asyncio.CancelledError, Exception):
                    pending.pop("announced", None)
                    raise
            await self._async_logbook(
                self._message(
                    "Boost cancelled" if reason == "manual" else "Boost ended",
                    "Refuerzo cancelado" if reason == "manual" else "Refuerzo finalizado",
                ),
                entity_id=entity_id,
            )
            if not is_current():
                return
            self._async_fire_boost_ended(
                entity_id,
                override,
                reason=reason,
                restoration=restoration,
            )

        await self._async_apply_ended_zone_boost(
            entity_id,
            override,
            scheduled_event=scheduled_event,
            on_success=announce,
        )

    def _resolve_ended_zone_boost_restoration(
        self,
        entity_id: str,
        override: ZoneOverride,
        now: datetime,
    ) -> tuple[dict[str, object], ClimateEvent | None]:
        """Resolve what Velair will apply after a boost ends."""
        if self.mode == MODE_AUTO:
            events = self._iter_current_events(now, entity_id)
            event = events[0] if events else None
            effective = self._boost_restoration_event(
                event, self._data["zones"][entity_id].get("pending_boost_return")
            )
            if event is not None and effective is not None:
                return (
                    {
                        "type": "schedule",
                        "source": "boost_ended",
                        "target": {
                            "action": event.action,
                            **_event_target_mapping(effective),
                            "hvac_mode": effective.hvac_mode,
                            **({"temperature_only": True} if event.temperature_only else {}),
                            **_climate_options_from_event(effective),
                            "weekday": event.weekday,
                            "start": event.start,
                        },
                    },
                    event,
                )

        previous_state = override.get("previous_state")
        if isinstance(previous_state, dict) and previous_state:
            return (
                {
                    "type": "previous_state",
                    "state": dict(previous_state),
                },
                None,
            )
        return ({"type": "none"}, None)

    def _boost_restoration_event(
        self, event: ClimateEvent | None, pending: dict | None
    ) -> ClimateEvent | None:
        """Select the schedule intents allowed to replace a Boost snapshot."""
        if event is None or not (_event_has_explicit_target(event) or is_thermal_keep(event)):
            return None
        return keep_return_event(event, pending, self._climate_manager)

    async def _async_apply_ended_zone_boost(
        self,
        entity_id: str,
        override: ZoneOverride,
        *,
        scheduled_event: ClimateEvent | None,
        on_success: Callable[[CurrentGuard], Awaitable[None]],
    ) -> None:
        """Apply the correct target after one temporary zone override ends."""
        if scheduled_event is not None:
            await self._async_apply_event(
                scheduled_event,
                source="boost_ended",
                on_success=on_success,
            )
            return

        if override.get("previous_state"):
            await self._async_restore_previous_climate_state(
                entity_id,
                override,
                on_success=on_success,
            )
            return
        await on_success(lambda: True)

    async def _async_apply_expired_zone_pause(self, entity_id: str) -> None:
        """Apply the current schedule after a temporary zone pause ends."""
        if self.mode != MODE_AUTO:
            return

        await self.async_apply_current_schedule(
            entity_id,
            source="zone_pause_expired",
        )

    async def _async_restore_previous_climate_state(
        self,
        entity_id: str,
        override: ZoneOverride,
        *,
        on_success: Callable[[CurrentGuard], Awaitable[None]] | None = None,
    ) -> None:
        """Restore the climate state captured before a temporary override."""
        previous_state = override.get("previous_state")
        if not previous_state:
            return
        preparation = self._planned_return.target(entity_id)

        def handed_off(is_current):
            self._planned_return.preparation_handed_off(preparation, is_current)

        def resolve_restore() -> Delivery | None:
            current_event = self._resolve_authoritative_delivery_event(entity_id)
            if current_event is not None and (_event_has_explicit_target(current_event) or is_thermal_keep(current_event)):
                effective = keep_return_event(
                    current_event, self._data["zones"][entity_id].get("pending_boost_return"),
                    self._climate_manager)
                return_preparation = self._planned_return.preparation_for_delivery(current_event)
                return_episode = self._dependency_episode()
                logbook_request = None
                async def apply_current() -> None:
                    nonlocal logbook_request
                    await self._async_retire_boost_return_mode(current_event)
                    logbook_request = await self._async_apply_resolved_event_call(
                        effective,
                        hvac_mode=effective.hvac_mode,
                        source="boost_ended",
                    )

                async def commit_current(is_current: CurrentGuard) -> None:
                    await self._async_commit_resolved_event(
                        effective,
                        hvac_mode=effective.hvac_mode,
                        source="boost_ended",
                        is_current=is_current,
                        logbook_request=logbook_request,
                    )
                    if return_preparation is not None:
                        self._planned_return.preparation_accepted(current_event, return_episode, is_current)

                async def commit_and_announce(is_current: CurrentGuard) -> None:
                    await commit_current(is_current)
                    if on_success is not None and is_current():
                        await on_success(is_current)

                return Delivery(apply_current, commit_and_announce,
                                confirmed=self._boost_return_confirmation(entity_id, current_event))
            if (
                self._stopped
                or self._temperature_migration_blocked
                or self.mode != MODE_AUTO
            ):
                return None
            pending = self._data["zones"].get(entity_id, {}).get("pending_boost_return")
            if pending and pending.get("mode_retired"):
                # A later explicit authority already replaced this snapshot;
                # unresolved capabilities must not bring its old state back.
                return None

            async def deliver_previous() -> None:
                await self._climate_manager.async_restore_state(
                    entity_id, previous_state
                )

            return Delivery(deliver_previous, on_success,
                            confirmed=self._boost_return_confirmation(entity_id))

        await self._climate_delivery.async_deliver(
            entity_id, resolve_restore,
            on_handoff=handed_off if preparation is not None else None)

    def _boost_return_snapshot_for_entity(self, entity_id):
        """Expose saved option defaults only for the currently owned Keep return."""
        pending = self._data["zones"].get(entity_id, {}).get("pending_boost_return")
        event = self._current_schedule_event(entity_id, dt_util.now()) if pending and not pending.get("mode_retired") else None
        return ((pending.get("boost", {}).get("previous_state"), _climate_options_from_event(event))
                if is_thermal_keep(event) else None)

    async def _async_resume_pending_boost_returns(self, entities=None):
        selected = self._boost_return_startup_pending.copy()
        if entities is not None:
            selected.intersection_update(entities)
        for entity_id in selected:
            pending = self._data["zones"].get(entity_id, {}).get("pending_boost_return")
            if not pending or not self._startup_application_allowed(entity_id):
                self._boost_return_startup_pending.discard(entity_id)
                continue
            if (self._climate_capabilities_pending(entity_id)
                    or self.get_schedule_resolution_status(entity_id)["status"] != "ready"):
                continue
            self._boost_return_startup_pending.discard(entity_id)
            self._startup_pending.discard(entity_id)
            try:
                await self._async_finish_zone_boost(
                    entity_id, pending["boost"], dt_util.now(), reason=pending["reason"])
            except (ValueError, HomeAssistantError):
                _LOGGER.exception("Unable to finish pending Boost return for %s", entity_id)

    async def _async_clear_pending_boost_return(self, entity_id, expected_id=None, *, confirmed_intent=_MISSING):
        async with self._zone_override_lock(entity_id):
            zone = self._data["zones"].get(entity_id)
            pending = zone.get("pending_boost_return") if zone is not None else None
            if not pending or expected_id is not None and pending["id"] != expected_id:
                return
            if confirmed_intent is not _MISSING:
                if self._stopped:
                    return
                current = self._resolve_authoritative_delivery_event(entity_id)
                if (None if current is None else _event_control_intent(current)) != confirmed_intent:
                    return
            zone.pop("pending_boost_return")
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except (asyncio.CancelledError, Exception):
                zone["pending_boost_return"] = pending
                raise

    async def _async_retire_boost_return_mode(self, event):
        """A newly resolved explicit mode cannot later resurrect the old mode."""
        if event.hvac_mode is None and event.action != ACTION_TURN_OFF:
            return
        # This runs under the delivery guard. Acquiring the zone lock here
        # would invert the established zone-before-delivery lock ordering.
        check_delivery()
        zone = self._data["zones"].get(event.entity_id, {})
        pending = zone.get("pending_boost_return")
        if not pending or pending.get("mode_retired"):
            return
        replacement = {**pending, "mode_retired": True}
        zone["pending_boost_return"] = replacement
        try:
            with self._projection_save_scope():
                await self._async_save_data()
        except (asyncio.CancelledError, Exception):
            if zone.get("pending_boost_return") is replacement:
                zone["pending_boost_return"] = pending
            raise
        check_delivery()

    def _boost_return_confirmation(self, entity_id, event=None):
        pending = self._data["zones"].get(entity_id, {}).get("pending_boost_return")
        if not pending:
            return None
        token = pending["id"]
        intent = _event_control_intent(event) if event is not None else None

        @callback
        def confirmed():
            previous = self._boost_return_cleanup_tasks.get(token)
            if previous is not None and not previous.done():
                return

            async def clean():
                try:
                    await self._projection_save_finished.wait()
                    if self._stopped:
                        return
                    await self._async_clear_pending_boost_return(
                        entity_id, token, confirmed_intent=intent)
                except Exception:
                    # Persisting cleanup must never replay accepted physical work.
                    _LOGGER.exception("Unable to save confirmed Boost return for %s", entity_id)
                finally:
                    self._boost_return_cleanup_tasks.pop(token, None)

            self._boost_return_cleanup_tasks[token] = self._hass.async_create_task(clean())

        return confirmed

    async def _async_clear_expired_global_mode(self, now: datetime) -> bool:
        """Return to auto mode when a temporary global mode expires."""
        paused_until = self._data["global_"].get("paused_until")
        expiration = dt_util.parse_datetime(paused_until) if paused_until else None
        if expiration is None or dt_util.as_utc(expiration) > dt_util.as_utc(now):
            return False

        previous_mode = self._data["global_"]["mode"]
        paused_started_at = self._data["global_"].get("paused_started_at")
        for entity_id in self._data["zones"]:
            self._invalidate_climate_delivery(entity_id)
        self._data["global_"]["mode"] = MODE_AUTO
        self._data["global_"]["paused_until"] = None
        self._data["global_"]["paused_started_at"] = None
        try:
            with self._projection_save_scope():
                await self._async_save_data()
            self._prepare_runtime_projection(configuration=True)
        except (asyncio.CancelledError, Exception):
            self._data["global_"]["mode"] = previous_mode
            self._data["global_"]["paused_until"] = paused_until
            self._data["global_"]["paused_started_at"] = paused_started_at
            for entity_id in self._data["zones"]:
                await self._async_restore_delivery_after_failed_mutation(
                    entity_id
                )
            raise
        self._async_fire_scheduler_mode_changed(
            MODE_AUTO,
            previous_mode=previous_mode,
            paused_until=None,
            paused_started_at=paused_started_at,
        )
        await self._async_logbook(
            self._message(
                "Scheduler resumed automatically",
                "Planificador reanudado automáticamente",
            )
        )
        return previous_mode == MODE_PAUSED

    @measure_save_phase("future_events")
    def _iter_future_events(self, now: datetime, *, clear_applied: bool = True,
                            entity_id_filter: str | None = None,
                            configuration: bool = True) -> list[ClimateEvent]:
        """Consume prepared forecasts at the scheduling producer boundary."""
        configuration = configuration or self._sensor_replan_configuration_required(now)
        self._prepare_runtime_projection(now, configuration=configuration,
                                         refresh_horizon=configuration, clear_applied=clear_applied)
        return self._schedule_projection.future(now, entity_id_filter)

    def _sensor_replan_configuration_required(self, now):
        """Guard a sensor-only producer without walking stored calendar settings."""
        projection = self._schedule_projection
        if (self._projection_horizon_refresh_pending
                or projection.schedules.keys() != self._data["zones"].keys()):
            return True
        cursor = self._timer_cursor.astimezone(now.tzinfo) if self._timer_cursor is not None else None
        return any(prepared.needs_horizon_refresh(now)
                   or cursor is not None and not prepared.is_current_horizon(cursor)
                   or not projection.capabilities_current(entity)
                   for entity, prepared in projection.schedules.items())

    def _dependency_context(self, entity_id, episode=None):
        """Read the exact persisted anchor fingerprint prepared by its producer."""
        if episode is not None:
            read = getattr(self._planned_return, "prepared_dependency_context", None)
            return (read(entity_id) if callable(read) else None) or "invalid_destination"
        return self._schedule_projection.dependency_contexts.get(entity_id, "invalid_destination")

    def _compute_dependency_context(self, entity_id: str, episode: str | None = None, *, legacy_return=False) -> str:
        """Fingerprint authority, rather than transient sensor readings."""
        zone = self._data["zones"].get(entity_id, {})
        profile = self._active_profile_for_zone(entity_id) if zone else None
        schedule = self._schedule_projection.schedule(entity_id) if zone else None
        behavior = self._profile_zone_behavior(entity_id) if zone else None
        if episode and self._planned_return.episode:
            try:
                profiles = self._planned_return.prepared_profiles()
                profile = next((item for item in profiles if entity_id in item["zones"]), None)
                schedule = self._planned_return.prepared_schedule(entity_id)
                behavior = profile["zones"][entity_id] if profile else {"behavior": "normal"}
            except ValueError:
                return "invalid_destination"
        payload = (zone.get("enabled"), zone.get("execution"), zone.get("preconditioning"),
                   schedule, behavior, profile["key"] if profile else None, episode,
                   self._dependency_relations_context(entity_id))
        if episode and not legacy_return:
            payload += (target_key(target_from_mapping(self._planned_return.episode or {}, "destination")),)
        return hashlib.sha256(repr(payload).encode()).hexdigest()

    def _compute_completion_context(self, entity_id: str, episode: str | None = None, *, dependency_context=None, legacy_return_mode=False) -> str:
        """Add own-target authority without changing legacy source fingerprints."""
        zone = self._data["zones"].get(entity_id, {})
        group = self._data.get("room_groups", {}).get(entity_id, {})
        profile = self._active_profile_for_zone(entity_id) if zone and not episode else None
        target = target_from_mapping(self._planned_return.episode or {}, "destination") if episode else None
        mode = ((target_mode_id(target) if legacy_return_mode else target_key(target)) if episode else
                self._data["global_"].get("active_mode_id") if profile else None)
        payload = (dependency_context if dependency_context is not None else self._compute_dependency_context(entity_id, episode),
                   zone.get("target_range_modes"), zone.get("target_range_reference"), mode,
                   tuple(sorted(group.get("members", []))), group.get("temperature_entity_id"),
                   group.get("delivery_mode"), group.get("delivery_entity_id"))
        if zone.get("target_temp_step_alignment") == "zero":
            payload += ("zero",)
        return hashlib.sha256(repr(payload).encode()).hexdigest()

    @callback
    def _migrate_legacy_return_anchors(self, episode, contexts, completions):
        """Verify old Mode receipts against current rules before upgrading identity."""
        returned = self._planned_return.episode
        if not episode or not returned:
            return
        target = target_from_mapping(returned, "destination")
        if target["kind"] in ("profile", "previous"):
            return
        legacy_episode = f"{returned.get('started_at')}|{returned.get('return_at')}|{target_mode_id(target)}"
        anchors = self._data.get("preconditioning_accepted_anchors", {})
        for key, anchor in list(anchors.items()):
            entity = anchor.get("entity_id")
            if anchor.get("episode") != legacy_episode or entity not in contexts:
                continue
            legacy_context = self._compute_dependency_context(entity, legacy_episode, legacy_return=True)
            if anchor.get("context") != legacy_context:
                continue
            replacement = {**anchor, "episode": episode, "context": contexts[entity]}
            if "completed_at" in anchor:
                legacy_completion = self._compute_completion_context(
                    entity, legacy_episode, dependency_context=legacy_context, legacy_return_mode=True)
                if anchor.get("completion_context") == legacy_completion:
                    replacement["completion_context"] = completions[entity]
                else:
                    # Invalid completion cannot erase a separately verified source start.
                    for field in ("completed_at", "weekday", "start", "completion_context"):
                        replacement.pop(field, None)
            anchors[key] = replacement

    def _completion_context(self, entity_id: str, episode: str | None = None):
        """Read only a prepared completion fingerprint."""
        if episode:
            return self._planned_return.prepared_completion_context(entity_id)
        return self._schedule_projection.completion_contexts.get(entity_id)

    @staticmethod
    def _persisted_completion_authority(data: dict, entity_id: str, direction: str, episode, *, normalized_config=None):
        """Pure write-boundary comparison, excluding readings and other rules."""
        zone = data.get("zones", {}).get(entity_id)
        if zone is None:
            return None
        globals_ = data.get("global_", {})
        returned = data.get("planned_return_episode") or {}
        episode_key = (f"{returned.get('started_at')}|{returned.get('return_at')}|{target_key(target_from_mapping(returned, 'destination'))}"
                       if returned else None)
        ids = globals_.get("base_profile_ids", globals_.get("active_profile_ids", []))
        overrides = globals_.get("zone_profile_overrides", {})
        mode = globals_.get("active_mode_id")
        if episode:
            target = target_from_mapping(returned, "destination")
            mode = target_key(target)
            if target["kind"] == "previous":
                selection = returned.get("previous_selection")
                if selection is None:
                    return None
                ids = selection.get("base_profile_ids", selection.get("profile_ids", []))
                overrides = selection.get("zone_profile_overrides", {})
            else:
                selected_mode = next((item for item in data.get("modes", []) if target["kind"] == "mode" and item.get("key") == target["id"]), {})
                ids = [target["id"]] if target["kind"] == "profile" else selected_mode.get("profile_ids", [])
                overrides = {}
        profiles = {item["key"]: item for item in data.get("profiles", [])}
        profile_key = overrides.get(entity_id) if entity_id in overrides else next(
            (key for key in ids if entity_id in profiles.get(key, {}).get("zones", {})), None)
        profile = profiles.get(profile_key, {})
        behavior = profile.get("zones", {}).get(entity_id, {"behavior": "normal"})
        source = behavior if behavior.get("behavior") == "schedule" else zone
        links = source.get("template_links", {})
        keys = {link.get("template_key") for link in links.values() if isinstance(link, dict)}
        templates = [item for item in data.get("templates", []) if item.get("key") in keys]
        def preset_keys(value):
            if isinstance(value, dict):
                if isinstance(value.get("preset_key"), str):
                    yield value["preset_key"]
                for child in value.values():
                    yield from preset_keys(child)
            elif isinstance(value, list):
                for child in value:
                    yield from preset_keys(child)
        preset_ids = set(preset_keys([source.get("schedule", {}), links, templates]))
        resources = [preset_schedule_input(item) for item in data.get("block_presets", []) if item.get("key") in preset_ids]
        week = (source.get("schedule", {}), links, templates, resources)
        ignored = "cooling_setpoint_offset" if direction == "heat" else "heating_setpoint_offset"
        config = {key: value for key, value in (normalized_config if normalized_config is not None else zone.get("preconditioning", {})).items() if key != ignored}
        group = data.get("room_groups", {}).get(entity_id, {})
        return (globals_.get("mode"), zone.get("enabled"), zone.get("execution"), config,
                zone.get("override"), zone.get("pauses"), profile_key, behavior, week,
                mode if profile_key is not None or episode else None, episode_key,
                zone.get("target_range_modes"), zone.get("target_range_reference"), zone.get("target_temp_step_alignment"),
                tuple(sorted(group.get("members", []))), group.get("temperature_entity_id"),
                group.get("delivery_mode"), group.get("delivery_entity_id"))

    @staticmethod
    def _strip_completed_anchor_fields(data, entities):
        for anchor in data.get("preconditioning_accepted_anchors", {}).values():
            if anchor.get("entity_id") in entities:
                for field in ("completed_at", "weekday", "start", "completion_context"):
                    anchor.pop(field, None)

    def _bound_preconditioning_anchors(self, now: datetime) -> None:
        """Keep independent source and own lifetimes within the existing bound."""
        ordinary, completed = [], []
        for key, value in self._data.get("preconditioning_accepted_anchors", {}).items():
            if self._completed_anchor_instants(key, value, now) is not None:
                completed.append((key, value))
                continue
            try:
                expiry = datetime.fromisoformat(value["expires_at"])
                if expiry.tzinfo is not None and dt_util.as_utc(expiry) > dt_util.as_utc(now):
                    ordinary.append((key, value))
            except (KeyError, ValueError, TypeError):
                continue
        limit = max(32, len(self._data["zones"]) * 16)
        completed = completed[-limit:]
        ordinary = ordinary[-(limit - len(completed)):] if len(completed) < limit else []
        self._data["preconditioning_accepted_anchors"] = dict(ordinary + completed)

    def _accepted_dependency_anchors(self, now: datetime, episode: str | None = None, *, entities=None) -> dict:
        """Read only validated continuity evidence; never restore observations."""
        accepted = {}
        for key, anchor in self._data.get("preconditioning_accepted_anchors", {}).items():
            entity = anchor.get("entity_id")
            if (entities is not None and entity not in entities) or entity not in self._data["zones"] or anchor.get("episode") != episode:
                continue
            state = self.climate_state(entity)
            if state is None or state.state in ("unknown", "unavailable"):
                continue
            try:
                expires = datetime.fromisoformat(anchor["expires_at"])
                started = datetime.fromisoformat(anchor["accepted_start"])
            except (ValueError, KeyError, TypeError):
                continue
            if expires.tzinfo and started.tzinfo and expires > now and anchor.get("context") == self._dependency_context(entity, episode):
                accepted[key] = started
        return accepted

    def _preconditioning_master_reason_detail(self, master: str, now: datetime, *, episode: str | None = None) -> str | None:
        """Explain known source conditions without changing planning eligibility."""
        zone = self._data["zones"].get(master)
        if zone is None:
            return "master_not_managed"
        config = self._prepared_preconditioning(master)
        if self._is_external_execution(master) or config.get("master_entity_id"):
            return "master_ineligible"
        state = self.climate_state(master)
        if state is None:
            return "master_entity_missing"
        if state.state == "unavailable":
            return "master_unavailable"
        if state.state == "unknown":
            return "master_state_unknown"
        if not zone["enabled"]:
            return "master_scheduling_disabled"
        if not config["enabled"]:
            return "master_preconditioning_disabled"
        if self._is_zone_override_active(master, now):
            return "master_override_active"
        if episode is None:
            behavior = self._profile_zone_behavior(master)
        else:
            try:
                read_effect = getattr(self._planned_return, "prepared_profile_effect", None)
                if callable(read_effect):
                    _profile, behavior = read_effect(master)
                else:
                    profiles = self._planned_return.prepared_profiles()
                    _profile, behavior = self._profile_effect_from_profiles(profiles, master)
            except (ValueError, KeyError, TypeError):
                return None
        if behavior["behavior"] == "pause":
            return "master_profile_paused"
        return None

    def _resolve_preconditioning_dependencies(self, events: list[ClimateEvent], now: datetime, *, episode: str | None = None, entities=None) -> list[ClimateEvent]:
        """Apply one shared, nonrecursive dependency pass to raw candidates."""
        selected = self._data["zones"] if entities is None else entities
        relations = {entity: self._data["zones"][entity].get("preconditioning", {}).get("master_entity_id")
                     for entity in selected if entity in self._data["zones"]}
        if not any(relations.values()):
            return events
        master_details = {
            master: self._preconditioning_master_reason_detail(master, now, episode=episode)
            for master in set(filter(None, relations.values()))
        }
        retained = []
        for item in events:
            nominal = item.target_when or item.when
            marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(item.entity_id, item.weekday, item.start, nominal))
            if relations.get(item.entity_id) and marker and marker.target_when > now:
                item = replace(item, when=marker.active_from, target_when=marker.target_when, preconditioning_dependency=deepcopy(marker.dependency))
            retained.append(item)
        events = retained
        sources = []
        if episode is None:
            for master in set(filter(None, relations.values())):
                zone = self._data["zones"].get(master)
                if not zone or not zone["enabled"] or self._is_external_execution(master) or self._is_zone_override_active(master, now):
                    continue
                current = self._current_schedule_event(master, now)
                if current:
                    # A past nominal block cannot acquire an early start from
                    # today's temperature. Only accepted continuity evidence
                    # can identify preconditioning for this current occurrence.
                    sources.append(current)
        accepted = self._accepted_dependency_anchors(now, episode, entities=entities)
        # Each occurrence can use a different direction (including range targets).
        directions = {occurrence_id(item): (item.preconditioning_diagnostics or {}).get("direction") or item.hvac_mode for item in [*events, *sources]}
        for key in accepted:
            anchored_direction = self._data.get("preconditioning_accepted_anchors", {}).get(key, {}).get("direction")
            if anchored_direction:
                directions[key] = anchored_direction
        result = []
        for event, resolved in zip(events, resolve_dependencies(events, relations, source_events=sources, accepted=accepted, directions=directions)):
            if resolved.preconditioning_dependency and resolved.target_when and resolved.when <= now and not resolved.preconditioning_dependency["master_start_accepted"]:
                resolved.preconditioning_dependency["reason"] = "waiting_for_master"
            metadata = resolved.preconditioning_dependency
            if metadata and not metadata.get("master_start_accepted") and metadata["reason"] in (
                "master_missing", "master_no_preconditioning", "waiting_for_master", "planned",
            ):
                detail = master_details.get(metadata["master_entity_id"])
                if metadata["master_entity_id"] == event.entity_id:
                    detail = "master_ineligible"
                if detail is None and metadata["reason"] == "master_missing":
                    detail = "master_no_transition"
                if detail:
                    metadata["reason_detail"] = detail
            # Once this dependent action has been accepted, source completion or
            # a later source stop must not truncate its own normal window.
            if self._is_applied_preconditioning_event(event):
                metadata = deepcopy(event.preconditioning_dependency or resolved.preconditioning_dependency)
                if metadata:
                    metadata.update(effective_start=event.when.isoformat(), effective_lead_minutes=max(0, (dt_util.as_utc(event.target_when)-dt_util.as_utc(event.when)).total_seconds()/60), result="constrained")
                resolved = replace(resolved, when=event.when, target_when=event.target_when, preconditioning_diagnostics=event.preconditioning_diagnostics, preconditioning_dependency=metadata)
            result.append(resolved)
        return sorted(result, key=lambda item: bool(relations.get(item.entity_id)))

    def _dependency_delivery_allowed(self, event: ClimateEvent) -> bool:
        metadata = event.preconditioning_dependency
        return event.target_when is None or not metadata or bool(metadata.get("master_start_accepted")) or self._is_applied_preconditioning_event(event)

    def _iter_current_events(
        self,
        now: datetime,
        entity_id_filter: str | None = None,
    ) -> list[ClimateEvent]:
        """Return the active schedule block for each zone."""
        current_events: list[ClimateEvent] = []

        for entity_id, zone in self._data["zones"].items():
            if entity_id_filter is not None and entity_id != entity_id_filter:
                continue

            if not zone["enabled"]:
                continue

            candidate = self._current_schedule_event(entity_id, now)
            if candidate is not None:
                current_events.append(candidate)

        return current_events

    def _current_schedule_event(self, entity_id: str, now: datetime) -> ClimateEvent | None:
        """Read the maintained nominal occurrence of one enabled zone."""
        zone = self._data["zones"].get(entity_id)
        if zone is None or not zone["enabled"]:
            return None
        return self._schedule_projection.current(entity_id, now, copy=False)

    def _current_schedule_event_for_schedule(
        self,
        entity_id: str,
        schedule: dict[str, list[ScheduleBlock]] | None,
        now: datetime,
    ) -> ClimateEvent | None:
        """Resolve one current event from an explicit effective schedule."""
        if schedule is None:
            return None

        today = now.date()
        now_utc = dt_util.as_utc(now)
        for days_ago in range(8):
            source_date = today - timedelta(days=days_ago)
            weekday = WEEKDAYS[source_date.weekday()]
            candidate: ClimateEvent | None = None
            for block in schedule[weekday]:
                event_time = _parse_start_time(block["start"])
                if event_time is None:
                    continue

                occurrences = _local_schedule_occurrences(
                    source_date,
                    event_time,
                    now.tzinfo,
                )
                # One wall-clock block is one weekly transition. During a
                # fall-back overlap, its first valid occurrence is canonical;
                # the repeated fold must not change the event's active time.
                event_when = min(occurrences, key=dt_util.as_utc)
                if dt_util.as_utc(event_when) > now_utc:
                    continue

                event = ClimateEvent(
                    entity_id=entity_id,
                    when=event_when,
                    temperature=_event_temperature(block),
                    **_event_temperature_range(block),
                    weekday=weekday,
                    start=block["start"],
                    action=block.get("action", ACTION_SET_TEMPERATURE),
                    hvac_mode=block.get("hvac_mode"),
                    temperature_only=block.get("temperature_only", False),
                    **_event_climate_options(block),
                )
                candidate_start = (
                    _parse_start_time(candidate.start) if candidate is not None else None
                )
                if (
                    candidate is None
                    or dt_util.as_utc(event.when) > dt_util.as_utc(candidate.when)
                    or (
                        dt_util.as_utc(event.when) == dt_util.as_utc(candidate.when)
                        and (candidate_start is None or event_time >= candidate_start)
                    )
                ):
                    candidate = event

            if candidate is not None:
                return candidate

        return None

    def _preconditioning_event_key(
        self,
        entity_id: str,
        weekday: str,
        start: str,
        target_when: datetime,
    ) -> str:
        """Return a stable runtime key for one preconditioning target."""
        return f"{entity_id}|{weekday}|{start}|{target_when.isoformat()}"

    def _mark_preconditioning_applied(self, event: ClimateEvent, *, accepted_at: datetime | None = None) -> None:
        """Remember one applied preconditioning target until its comfort time passes."""
        if event.target_when is None:
            return
        key = self._preconditioning_event_key(event.entity_id, event.weekday, event.start, event.target_when)
        if (previous := self._applied_preconditioning_targets.get(key)) is not None and previous.retired:
            return

        state = self._room_sensor_assist_states.get(event.entity_id)
        receipt = self._preconditioning_offset_delivery_receipts.pop(event.entity_id, None)
        offset = state.preconditioning_offset if self._room_sensor_assist_state_matches_target_event(state, event) else None
        if offset is None and receipt is not None:
            accepted_event, accepted_offset = receipt
            if (accepted_event.weekday, accepted_event.start, accepted_event.target_when) == (event.weekday, event.start, event.target_when):
                offset = accepted_offset
        self._applied_preconditioning_targets[
            self._preconditioning_event_key(
                event.entity_id,
                event.weekday,
                event.start,
                event.target_when,
            )
        ] = _AppliedPreconditioningTarget(
            active_from=event.when,
            target_when=event.target_when,
            dependency=deepcopy(getattr(event, "preconditioning_dependency", None)),
            event=event,
            direction=offset["direction"] if offset else (getattr(event, "preconditioning_diagnostics", None) or {}).get("direction") or (
                getattr(event, "hvac_mode", None) if getattr(event, "hvac_mode", None) in ("heat", "cool") else None),
            offset=deepcopy(offset),
            accepted_at=accepted_at or dt_util.now(),
            context=self._dependency_context(event.entity_id, self._dependency_episode() if self._planned_return.episode else None),
            completion_context=self._completion_context(event.entity_id, self._dependency_episode() if self._planned_return.episode else None),
            episode=self._dependency_episode() if self._planned_return.episode else None,
        )
        self._refresh_preconditioning_listener()
        # The final service may itself deliver the last sensor update before
        # this marker/listener existed. Catch up through the normal producer
        # after commit rather than issuing another climate call inside commit.
        marker = self._applied_preconditioning_targets[key]
        if marker.direction in ("heat", "cool"):
            current = self._current_temperature(event.entity_id)
            boundary_name = ((event.preconditioning_diagnostics or {}).get("target_boundary")
                             or selected_range_boundary(self._data["zones"].get(event.entity_id, {}), event.hvac_mode or self._current_hvac_mode(event.entity_id))
                             or ("low" if marker.direction == "heat" else "high"))
            boundary = event.temperature if event.temperature is not None else (
                event.target_temp_low if boundary_name == "low" else event.target_temp_high)
            delta = self._preconditioning_minimum_delta(event.entity_id)
            if (current is not None and boundary is not None
                    and preconditioning_delta_for_mode(marker.direction, boundary, current) <= delta):
                self._hass.async_create_task(self._async_observe_preconditioning_temperature(
                    event.entity_id, dt_util.now(), current))

    def _offset_preparation(self, entity_id: str, event: ClimateEvent | None = None):
        """Resolve temporary control independently of the learning observation."""
        now = dt_util.now()
        if (self.mode != MODE_AUTO or self._stopped or self._temperature_migration_blocked
                or not self._data["zones"].get(entity_id, {}).get("enabled")
                or self._is_external_execution(entity_id) or self._is_zone_override_active(entity_id, now)):
            return None
        if event is None:
            event = self._preconditioning_offset_calculations.get(entity_id)
            if event is None:
                marker = next((value for key, value in self._applied_preconditioning_targets.items()
                               if key.startswith(f"{entity_id}|") and not value.retired
                               and value.target_when > dt_util.now()), None)
                event = marker.event if marker else None
        if event is None or event.target_when is None or event.target_when <= dt_util.now():
            return None
        key = self._preconditioning_event_key(entity_id, event.weekday, event.start, event.target_when)
        marker = self._applied_preconditioning_targets.get(key)
        if marker is not None and marker.retired:
            return None
        if marker is not None:
            if not self._room_sensor_assist_scheduled_target_exists(
                    entity_id, event.weekday, event.start, event.temperature, event.hvac_mode,
                    target_temp_low=event.target_temp_low, target_temp_high=event.target_temp_high):
                return None
            planned = self._planned_return.target(entity_id, now)
            planned_matches = planned is not None and (planned.weekday, planned.start, planned.target_when) == (event.weekday, event.start, event.target_when)
            if not planned_matches and not self._preconditioning_window_is_valid(
                    entity_id, self._schedule_projection.schedule(entity_id), marker.active_from, marker.target_when):
                return None
        config = self._prepared_preconditioning(entity_id)
        if not config.get("enabled") or not (config.get("heating_setpoint_offset", 0) or config.get("cooling_setpoint_offset", 0)):
            return None
        block = {"temperature": event.temperature, "target_temp_low": event.target_temp_low,
                 "target_temp_high": event.target_temp_high, "hvac_mode": event.hvac_mode,
                 "temperature_only": event.temperature_only}
        block = {key: value for key, value in block.items() if value is not None}
        direction = marker.direction if marker is not None else (event.preconditioning_diagnostics or {}).get("direction")
        if direction in ("heat", "cool"):
            boundary_name = ((event.preconditioning_diagnostics or {}).get("target_boundary")
                             or selected_range_boundary(self._data["zones"].get(entity_id, {}), event.hvac_mode or self._current_hvac_mode(entity_id))
                             or ("low" if direction == "heat" else "high"))
            boundary = event.temperature if event.temperature is not None else (event.target_temp_low if boundary_name == "low" else event.target_temp_high)
            resolved = _ResolvedPreconditioningTarget("scalar" if event.temperature is not None else "range", direction, boundary,
                                                     "temperature" if event.temperature is not None else boundary_name)
        else:
            resolved = self._resolve_preconditioning_target(entity_id, config, block)
        if resolved is None or config.get(f"{'heating' if resolved.direction == 'heat' else 'cooling'}_setpoint_offset", 0) <= 0:
            return None
        temperature = self._current_temperature(entity_id)
        delta = config["minimum_delta_temperature"]
        if temperature is None or preconditioning_delta_for_mode(
            resolved.direction, resolved.boundary_temperature, temperature
        ) <= delta:
            return None
        return resolved

    def _offset_target(self, entity_id: str, base: dict, event: ClimateEvent | None = None):
        preparation = self._offset_preparation(entity_id, event)
        if preparation is None:
            return base, None
        config = self._prepared_preconditioning(entity_id)
        requested = config.get(f"{'heating' if preparation.direction == 'heat' else 'cooling'}_setpoint_offset", 0)
        minimum, maximum = self.get_temperature_limits(entity_id)
        step = self.get_temperature_step(entity_id)
        # A changed device step may leave the persisted nominal target off its
        # current grid. Describe the same deliverable base the climate manager
        # would send without the extra, then displace that pair or scalar.
        tolerance = step / 2 if step is not None else 0.0
        deliverable_base = {}
        for key, raw_value in base.items():
            value = float(raw_value)
            if not math.isfinite(value) or value < minimum - tolerance or value > maximum + tolerance:
                raise ValueError(f"Temperature must be between {minimum:g} and {maximum:g}")
            deliverable_base[key] = (snap_temperature_to_step(value, minimum, maximum, step)
                                     if step is not None else round(max(minimum, min(maximum, value)), 6))
        return displace_target(deliverable_base, preparation.direction, requested, minimum, maximum, step or 1)

    def _limit_room_sensor_assist_target(self, entity_id, config, target, offset, direction, nominal, reference):
        """Resolve one final boundary and keep offset metadata in its delivery frame."""
        enabled = config.get("room_sensor_assist_target_limit_enabled", False)
        applicable = direction in ("heat", "cool") and nominal is not None
        metadata = {"enabled": enabled, "applicable": applicable, "active": False,
                    "reason": "disabled" if not enabled else "unsupported_mode" if not applicable else "within_limit",
                    "direction": direction, "boundary": None, "requested_target": dict(target),
                    "applied_target": dict(target), "absorbed_extra": 0.0}
        if not enabled or not applicable:
            return target, offset, metadata
        minimum, maximum = self.get_temperature_limits(entity_id)
        projector = TargetLimit.prepare(direction, nominal, reference, minimum, maximum,
                                        self.get_temperature_step(entity_id))
        # Compare with ordinary deliverable grid normalization, not rounded
        # controller display precision: grid repair alone is not intervention.
        target = projector.project(target, enforce_boundary=False)
        final, offset, absorbed = project_target_limit(projector, target, offset)
        active = any(abs(final[key] - target[key]) > .000001 for key in target)
        metadata.update(boundary=projector.boundary, active=active,
                        reason="target_limit" if active else "within_limit",
                        requested_target=target, applied_target=final, absorbed_extra=absorbed)
        return final, offset, metadata

    def _accepted_preconditioning_offset(self, entity_id: str) -> dict | None:
        """Expose accepted temporary policy; readers never advance its lifecycle."""
        if (self.mode != MODE_AUTO or self._is_zone_override_active(entity_id, dt_util.now())
                or not self._data["zones"].get(entity_id, {}).get("enabled")):
            return None
        marker = next((value for key, value in self._applied_preconditioning_targets.items()
                       if key.startswith(f"{entity_id}|") and not value.retired
                       and value.target_when > dt_util.now() and value.offset is not None), None)
        if marker is None:
            return None
        state = self._room_sensor_assist_states.get(entity_id)
        if state is not None and marker.event is not None and (state.weekday, state.start) == (marker.event.weekday, marker.event.start):
            return deepcopy(state.preconditioning_offset)
        return deepcopy(marker.offset)

    def _preconditioning_session_has_active_offset(self, session: _PreconditioningSession) -> bool:
        marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(
            session.entity_id, session.weekday, session.start, session.target_when))
        return bool(marker is not None and not marker.retired and marker.offset is not None
                    and marker.direction == session.direction)

    def _preconditioning_session_offset_is_retired(self, session: _PreconditioningSession) -> bool:
        marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(
            session.entity_id, session.weekday, session.start, session.target_when))
        return bool(marker is not None and marker.retired and marker.direction == session.direction)

    @staticmethod
    def _completed_anchor_instants(key: str, anchor: dict, now: datetime):
        """Validate explicit completion opt-in without reading temperatures."""
        try:
            started, completed, target = (datetime.fromisoformat(anchor[field].replace("Z", "+00:00"))
                                          for field in ("accepted_start", "completed_at", "target_when"))
            if any(value.tzinfo is None for value in (started, completed, target)):
                return None
            expected = f"{anchor['entity_id']}|{anchor['weekday']}|{anchor['start']}|{dt_util.as_utc(target).isoformat()}"
            if (key != expected or anchor["weekday"] not in WEEKDAYS
                    or _parse_start_time(anchor["start"]) is None or anchor.get("direction") not in ("heat", "cool")
                    or not isinstance(anchor.get("completion_context"), str)
                    or len(anchor["completion_context"]) != 64 or any(character not in "0123456789abcdef" for character in anchor["completion_context"])
                    or not dt_util.as_utc(started) <= dt_util.as_utc(completed) <= dt_util.as_utc(now) < dt_util.as_utc(target)):
                return None
            return started, completed, target
        except (ValueError, KeyError, TypeError, AttributeError):
            return None

    def _completed_preconditioning_allowed(self, entity_id: str, now: datetime) -> bool:
        zone = self._data["zones"].get(entity_id)
        return bool(zone and zone.get("enabled") and self.mode == MODE_AUTO and not self._stopped
                    and not self._temperature_migration_blocked and not self._is_external_execution(entity_id)
                    and zone.get("preconditioning", {}).get("enabled", False)
                    and not self._is_zone_override_active(entity_id, now)
                    and (self._profile_zone_behavior(entity_id).get("behavior") != "pause"
                         or self._dependency_episode() is not None
                         and self._planned_return.prepared_nominal_target(entity_id) is not None))

    def _completed_preconditioning_pending(self, entity_id: str, now: datetime) -> bool:
        """Keep startup permission while a known checkpoint awaits preparation."""
        if not self._completed_preconditioning_allowed(entity_id, now):
            return False
        if (not self._climate_capabilities_pending(entity_id)
                and self.get_schedule_resolution_status(entity_id)["status"] == "ready"
                and self._planned_return.control_ready(entity_id, now)):
            return False
        episode = self._dependency_episode()
        return any(anchor.get("entity_id") == entity_id and anchor.get("episode") == episode
                   and self._completed_anchor_instants(key, anchor, now) is not None
                   for key, anchor in self._data.get("preconditioning_accepted_anchors", {}).items())

    def _completed_preconditioning_event(self, entity_id: str, now: datetime) -> ClimateEvent | None:
        """Read producer-validated nominal continuity, never hydrate on a read."""
        if not self._completed_preconditioning_allowed(entity_id, now) or self._completed_preconditioning_pending(entity_id, now):
            return None
        episode = self._dependency_episode()
        for key, marker in self._applied_preconditioning_targets.items():
            if (not key.startswith(f"{entity_id}|") or marker.completed_at is None or marker.event is None
                    or marker.episode != episode or dt_util.as_utc(marker.target_when) <= dt_util.as_utc(now)
                    or marker.context != self._dependency_context(entity_id, episode)
                    or marker.completion_context != self._completion_context(entity_id, episode)):
                continue
            anchor_key = occurrence_id(marker.event)
            anchor = self._data.get("preconditioning_accepted_anchors", {}).get(anchor_key, {})
            if self._completed_anchor_instants(anchor_key, anchor, now) is not None:
                return marker.event
        return None

    def _hydrate_completed_preconditioning(self, now: datetime, entities=None) -> None:
        """Reconstruct only nominal retired markers from current prepared sources."""
        selected = set(self._data["zones"] if entities is None else entities)
        valid = set()
        for key, anchor in self._data.get("preconditioning_accepted_anchors", {}).items():
            entity = anchor.get("entity_id")
            instants = self._completed_anchor_instants(key, anchor, now)
            if (entity not in selected or instants is None or not self._completed_preconditioning_allowed(entity, now)
                    or anchor.get("episode") != self._dependency_episode()):
                continue
            if self._completed_preconditioning_pending(entity, now):
                continue
            episode = anchor.get("episode")
            if anchor.get("context") != self._dependency_context(entity, episode):
                continue
            if anchor.get("completion_context") != self._completion_context(entity, episode):
                continue
            started, completed, target_when = instants
            if episode:
                nominal = self._planned_return.prepared_nominal_target(entity)
                candidates = [replace(nominal, when=target_when, target_when=None)] if nominal is not None else []
            else:
                prepared = self._schedule_projection.schedules.get(entity)
                candidates = [row.event for row in prepared.future(now)] if prepared is not None else []
            nominal = next((item for item in candidates if occurrence_id(item) == key), None)
            if nominal is None or nominal.action != ACTION_SET_TEMPERATURE:
                continue
            if nominal.hvac_mode in ("heat", "cool") and nominal.hvac_mode != anchor["direction"]:
                continue
            event = replace(nominal, when=started, target_when=nominal.when)
            runtime_key = self._preconditioning_event_key(entity, event.weekday, event.start, event.target_when)
            valid.add(runtime_key)
            old = self._applied_preconditioning_targets.get(runtime_key)
            if (old is not None and old.completed_at == completed and old.context == anchor["context"]
                    and old.completion_context == anchor["completion_context"]):
                continue
            self._applied_preconditioning_targets[runtime_key] = _AppliedPreconditioningTarget(
                active_from=started, target_when=event.target_when, event=event, direction=anchor["direction"],
                retired=True, accepted_at=started, completed_at=completed, context=anchor["context"],
                completion_context=anchor["completion_context"],
                episode=episode, completion_save_attempted=True)
        for key, marker in list(self._applied_preconditioning_targets.items()):
            entity = key.split("|", 1)[0]
            if (entity in selected and marker.completed_at is not None and key not in valid
                    and not self._completed_preconditioning_pending(entity, now)):
                self._applied_preconditioning_targets.pop(key, None)

    def _stage_completed_preconditioning_save(self, entity_id: str) -> bool:
        changed = False
        for key, marker in list(self._applied_preconditioning_targets.items()):
            if key.startswith(f"{entity_id}|") and marker.completed_at is not None and not marker.completion_save_attempted:
                self._applied_preconditioning_targets[key] = replace(marker, completion_save_attempted=True)
                anchor = self._data.get("preconditioning_accepted_anchors", {}).get(occurrence_id(marker.event), {})
                changed |= anchor.get("completed_at") == marker.completed_at.isoformat()
        return changed

    async def _async_save_completed_preconditioning(self, entity_id: str) -> None:
        """Attempt one bounded checkpoint save; failure cannot undo withdrawal."""
        if not any(key.startswith(f"{entity_id}|") and marker.completed_at is not None and not marker.completion_save_attempted
                   for key, marker in self._applied_preconditioning_targets.items()):
            return
        async with self._preconditioning_learning_mutation_lock:
            changed = self._stage_completed_preconditioning_save(entity_id)
            if not changed:
                return
            try:
                with self._projection_save_scope():
                    await self._async_save_data()
                self._prepare_runtime_projection(configuration=True)
            except Exception:
                _LOGGER.warning("Completed preconditioning for %s could not be saved; its nominal target remains active in memory, but restart continuity is unavailable", entity_id, exc_info=True)

    async def _async_retire_preconditioning_offset(
        self, entity_id: str, now: datetime, temperature: float | None = None,
        *, force: bool = False, restore: bool = True, persist_completion: bool = True,
    ) -> None:
        """Record observed completion independently of sample validity and extra."""
        retired_keys, withdraw = set(), False
        async with self._preconditioning_learning_mutation_lock:
            for key, marker in list(self._applied_preconditioning_targets.items()):
                if not key.startswith(f"{entity_id}|") or marker.event is None:
                    continue
                if marker.retired:
                    if force and marker.completed_at is not None:
                        self._applied_preconditioning_targets[key] = replace(marker, completed_at=None)
                    continue
                event = marker.event
                boundary_name = ((event.preconditioning_diagnostics or {}).get("target_boundary")
                                 or selected_range_boundary(self._data["zones"].get(entity_id, {}), event.hvac_mode or self._current_hvac_mode(entity_id))
                                 or ("low" if marker.direction == "heat" else "high"))
                boundary = event.temperature if event.temperature is not None else (
                    event.target_temp_low if boundary_name == "low" else event.target_temp_high)
                delta = self._preconditioning_minimum_delta(entity_id)
                reached = (temperature is not None and math.isfinite(temperature) and boundary is not None
                           and marker.direction in ("heat", "cool")
                           and preconditioning_delta_for_mode(marker.direction, boundary, temperature) <= delta)
                completed = (not force and reached and dt_util.as_utc(now) < dt_util.as_utc(marker.target_when)
                             and marker.accepted_at is not None and dt_util.as_utc(marker.accepted_at) <= dt_util.as_utc(now)
                             and self._completed_preconditioning_allowed(entity_id, now)
                             and not self._timer_authority_pending(entity_id)
                             and marker.context == self._dependency_context(entity_id, marker.episode)
                             and marker.completion_context == self._completion_context(entity_id, marker.episode)
                             and marker.episode == self._dependency_episode())
                if not (force or dt_util.as_utc(marker.target_when) <= dt_util.as_utc(now) or reached):
                    continue
                if completed:
                    anchors = self._data.setdefault("preconditioning_accepted_anchors", {})
                    anchor_key = occurrence_id(event)
                    previous = anchors.get(anchor_key, {})
                    anchors[anchor_key] = {**previous, "entity_id": entity_id, "direction": marker.direction,
                        "accepted_start": previous.get("accepted_start", marker.accepted_at.isoformat()), "target_when": marker.target_when.isoformat(),
                        "expires_at": previous.get("expires_at", marker.target_when.isoformat()),
                        "context": marker.context, "episode": marker.episode,
                        "completion_context": marker.completion_context,
                        "completed_at": now.isoformat(), "weekday": event.weekday, "start": event.start}
                    self._bound_preconditioning_anchors(now)
                self._applied_preconditioning_targets[key] = replace(
                    marker, retired=True, offset=None, completed_at=now if completed else None)
                retired_keys.add(key)
                withdraw |= marker.offset is not None
        if retired_keys:
            self._invalidate_room_sensor_assist_preparation_intent(entity_id, retired_keys)
            self._refresh_preconditioning_listener()
        if withdraw:
            self._invalidate_climate_delivery(entity_id)
            if (restore and self.mode == MODE_AUTO and not self._stopped and not self._temperature_migration_blocked
                    and not self._is_zone_override_active(entity_id, now)):
                target = self._resolve_authoritative_delivery_event(entity_id)
                if target is not None:
                    await self._async_apply_event(target, source="preconditioning_offset_retired")
        if persist_completion:
            await self._async_save_completed_preconditioning(entity_id)

    def _preconditioning_window_is_valid(
        self,
        entity_id: str,
        schedule: dict[str, list[ScheduleBlock]] | None,
        active_from: datetime,
        target_when: datetime,
    ) -> bool:
        """Keep an early start strictly after the preceding weekly transition."""
        if dt_util.as_utc(active_from) >= dt_util.as_utc(target_when):
            return True
        prepared = self._schedule_projection.schedules.get(entity_id)
        if prepared is not None and schedule == prepared.week:
            return prepared.window_is_valid(active_from, target_when)
        predecessor = self._current_schedule_event_for_schedule(
            entity_id, schedule,
            (dt_util.as_utc(target_when) - timedelta(microseconds=1)).astimezone(target_when.tzinfo),
        )
        return predecessor is None or dt_util.as_utc(active_from) > dt_util.as_utc(predecessor.when)

    def _preconditioning_session_window_is_valid(
        self,
        session: _PreconditioningSession,
        schedule: dict[str, list[ScheduleBlock]] | None,
    ) -> bool:
        """Validate the predicted window, including a late accepted start."""
        planned_target = self._planned_return.target(session.entity_id)
        if planned_target is not None and (
            planned_target.weekday, planned_target.start, planned_target.target_when,
            planned_target.temperature, planned_target.target_temp_low,
            planned_target.target_temp_high, planned_target.hvac_mode, planned_target.temperature_only,
        ) == (
            session.weekday, session.start, session.target_when,
            session.target_temperature if session.target_kind == "scalar" else None,
            session.target_temp_low, session.target_temp_high, session.hvac_mode, session.temperature_only,
        ):
            # Arrival preparation belongs to the destination intent, rather
            # than to transitions in the currently selected Away week.
            return True
        marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(
            session.entity_id, session.weekday, session.start, session.target_when,
        ))
        return self._preconditioning_window_is_valid(
            session.entity_id, schedule,
            marker.active_from if marker is not None else session.started_at,
            session.target_when,
        )

    @staticmethod
    def _preconditioning_attempt_key(event: ClimateEvent) -> tuple[object, ...]:
        """Identify the exact early plan already handed to climate delivery."""
        return (
            event.entity_id, event.weekday, event.start,
            dt_util.as_utc(event.target_when) if event.target_when else None,
            dt_util.as_utc(event.when), _event_control_intent(event),
        )

    def _was_preconditioning_attempted(self, event: ClimateEvent) -> bool:
        return self._preconditioning_attempt_key(event) in self._attempted_preconditioning_events

    def _clear_applied_preconditioning_targets(self, now: datetime, *, entities=None) -> None:
        """Forget applied preconditioning targets after their comfort time."""
        self._attempted_preconditioning_events = {
            key for key in self._attempted_preconditioning_events
            if (entities is not None and key[0] not in entities) or key[3] is not None and key[3] > dt_util.as_utc(now)
        }
        expired_keys = [
            key
            for key, marker in self._applied_preconditioning_targets.items()
            if (entities is None or key.split("|", 1)[0] in entities) and marker.target_when <= now
            and (marker.retired or marker.offset is None)
        ]
        for key in expired_keys:
            self._invalidate_room_sensor_assist_preparation_intent(key.split("|", 1)[0], {key})
            self._applied_preconditioning_targets.pop(key, None)

    def _clear_applied_preconditioning_targets_for_entity(self, entity_id: str) -> None:
        """Forget applied early-start markers for one zone after schedule changes."""
        self._cancel_comfort_watch(entity_id)
        self._invalidate_room_sensor_assist_preparation_intent(entity_id)
        self._preconditioning_offset_delivery_receipts.pop(entity_id, None)
        self._attempted_preconditioning_events = {
            key for key in self._attempted_preconditioning_events if key[0] != entity_id
        }
        key_prefix = f"{entity_id}|"
        for key in list(self._applied_preconditioning_targets):
            if key.startswith(key_prefix):
                self._applied_preconditioning_targets.pop(key, None)

    def _is_applied_preconditioning_event(self, event: ClimateEvent) -> bool:
        """Return whether an early-start event already applied its target."""
        return (
            event.target_when is not None
            and self._preconditioning_event_key(
                event.entity_id,
                event.weekday,
                event.start,
                event.target_when,
            )
            in self._applied_preconditioning_targets
        )

    def _preconditioned_event_details(
        self,
        entity_id: str,
        zone: ZoneData,
        block: ScheduleBlock,
        target_when: datetime,
    ) -> tuple[datetime, PreconditioningPredictionDiagnostics | None]:
        """Return the apply time and prediction diagnostics for a scheduled block."""
        config = self._runtime_preconditioning(entity_id, zone)
        if not config["enabled"]:
            return target_when, None
        if block.get("action", ACTION_SET_TEMPERATURE) != ACTION_SET_TEMPERATURE:
            return target_when, None
        resolved_target = self._resolve_preconditioning_target(entity_id, config, block)
        if resolved_target is None:
            return target_when, None

        prediction = self._adaptive_preconditioning_prediction(
            entity_id,
            config,
            block,
            resolved_target,
        )
        lead_minutes = (
            prediction["recommended_lead_minutes"] if prediction is not None else 0
        )
        if lead_minutes is None or lead_minutes <= 0:
            return target_when, None

        return (
            target_when - timedelta(minutes=lead_minutes),
            prediction["diagnostics"] if prediction is not None else None,
        )

    def _compatible_preconditioning_observations(self, entity_id, observations):
        """Filter only opted-in histories; keep archives and legacy predictions intact."""
        if entity_id not in self._room_sensor_schedules.entries:
            return observations
        source = self._temperature_source_entity_id(entity_id)
        return [row for row in observations if isinstance(row, dict)
                and row.get("temperature_source_entity_id", row.get("room_temperature_entity_id")) == source]

    def _preconditioning_learning_for_current_source(self, entity_id, learning):
        if entity_id not in self._room_sensor_schedules.entries:
            return learning
        return {direction: {"observations": self._compatible_preconditioning_observations(
                    entity_id, preconditioning_observations_for_direction(learning, direction))}
                for direction in ("heat", "cool")}

    def _adaptive_preconditioning_prediction(
        self,
        entity_id: str,
        config: PreconditioningData,
        block: ScheduleBlock,
        resolved_target: _ResolvedPreconditioningTarget,
    ) -> PreconditioningPrediction | None:
        """Return adaptive prediction data for one direction."""
        current_temperature = self._current_temperature(entity_id)
        if current_temperature is None:
            return None
        learning = self._data.get("preconditioning_learning", {}).get(entity_id, {})
        raw_observations = preconditioning_observations_for_direction(
            learning,
            resolved_target.direction,
        )

        raw_observations = self._compatible_preconditioning_observations(entity_id, raw_observations)

        prediction = predict_preconditioning_lead(
            raw_observations,
            resolved_target.direction,
            target_temp=resolved_target.boundary_temperature,
            current_temp=current_temperature,
            config=config,
            now=dt_util.now(),
            outdoor_temp_target=self._outdoor_temperature(entity_id, config),
            temperature_delta_scale=self._preconditioning_temperature_delta_scale(
                entity_id
            ),
        )
        diagnostics = prediction.get("diagnostics")
        if diagnostics is not None:
            diagnostics.update(
                {
                    "target_kind": resolved_target.kind,
                    "target_boundary": resolved_target.boundary,
                    "boundary_temperature": round(
                        resolved_target.boundary_temperature, 3
                    ),
                }
            )
        return prediction

    def _preconditioning_temperature_delta_scale(self, entity_id: str) -> float:
        """Return the scale that expresses runtime deltas as Celsius deltas."""
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        return 5 / 9 if unit == FAHRENHEIT else 1.0

    def _range_effective_mode(self, entity_id: str, hvac_mode: str | None, *, temperature_only: bool | None = None) -> str | None:
        """Resolve the actual mode using range delivery rules."""
        temperature_only = self._temperature_only_target(entity_id) if temperature_only is None else temperature_only
        if temperature_only:
            return self._current_hvac_mode(entity_id)
        getter = getattr(self._climate_manager, "effective_hvac_mode", None)
        return (getter(entity_id, hvac_mode, ensure_on=True, range_target=True)
                if callable(getter) else hvac_mode or self._current_hvac_mode(entity_id))

    def _range_thermal_mode_supported(self, entity_id: str, hvac_mode: str | None, *, temperature_only: bool | None = None) -> bool:
        """Require an explicit reference for a fixed-direction range."""
        mode = self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        return mode == "heat_cool" or selected_range_boundary(self._data["zones"].get(entity_id, {}), mode) is not None

    def _range_unsupported_reason(self, entity_id: str, hvac_mode: str | None, *, temperature_only: bool | None = None) -> str:
        return ("range_reference_not_configured" if self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only) in ("heat", "cool")
                else "unsupported_range_mode")

    def _range_session_supported(self, session: _PreconditioningSession) -> bool:
        """A learning attempt must keep its original mode and reference."""
        mode = self._current_hvac_mode(session.entity_id)
        if mode != (session.effective_hvac_mode or session.hvac_mode or "heat_cool"):
            return False
        if (session.temperature_source_entity_id is not None
                and session.temperature_source_entity_id != self._temperature_source_entity_id(session.entity_id)):
            return False
        return mode == "heat_cool" or selected_range_boundary(
            self._data["zones"].get(session.entity_id, {}), mode
        ) == session.target_boundary

    def _resolve_preconditioning_target(
        self,
        entity_id: str,
        config: PreconditioningData,
        block: ScheduleBlock,
        *,
        current_temperature: float | None = None,
        hvac_mode: str | None = None,
    ) -> _ResolvedPreconditioningTarget | None:
        """Resolve the scalar boundary used to predict a scalar or range target."""
        if current_temperature is None:
            current_temperature = self._current_temperature(entity_id)
        if current_temperature is None:
            return None

        target_range = _event_temperature_range(block)
        temperature_only = block.get("temperature_only", False)
        if temperature_only and self._current_hvac_mode(entity_id) == "off":
            return None
        requested_mode = None if temperature_only else hvac_mode or block.get("hvac_mode")
        effective_mode_getter = getattr(
            self._climate_manager, "effective_hvac_mode", None
        )
        mode = (
            effective_mode_getter(
                entity_id,
                requested_mode,
                ensure_on=not temperature_only,
                range_target=bool(target_range),
            )
            if callable(effective_mode_getter)
            else requested_mode or self._current_hvac_mode(entity_id)
        )
        minimum_delta = config["minimum_delta_temperature"]
        if target_range:
            reference = selected_range_boundary(self._data["zones"].get(entity_id, {}), mode)
            if reference is not None:
                target = target_range[f"target_temp_{reference}"]
                needs = preconditioning_delta_for_mode(mode, target, current_temperature) > minimum_delta
                return _ResolvedPreconditioningTarget("range", mode, target, reference) if needs else None
            if mode != "heat_cool":
                return None
            low = target_range["target_temp_low"]
            high = target_range["target_temp_high"]
            if low is None or high is None:
                return None
            if preconditioning_delta_for_mode("heat", low, current_temperature) > minimum_delta:
                return _ResolvedPreconditioningTarget("range", "heat", low, "low")
            if preconditioning_delta_for_mode("cool", high, current_temperature) > minimum_delta:
                return _ResolvedPreconditioningTarget("range", "cool", high, "high")
            return None

        target_temperature = _event_temperature(block)
        if target_temperature is None:
            return None

        if mode in PRECONDITIONING_HEATING_MODES:
            return (
                _ResolvedPreconditioningTarget(
                    "scalar", "heat", target_temperature, "temperature"
                )
                if preconditioning_delta_for_mode("heat", target_temperature, current_temperature) > minimum_delta
                else None
            )

        if mode in PRECONDITIONING_COOLING_MODES:
            return (
                _ResolvedPreconditioningTarget(
                    "scalar", "cool", target_temperature, "temperature"
                )
                if preconditioning_delta_for_mode("cool", target_temperature, current_temperature) > minimum_delta
                else None
            )

        if mode not in PRECONDITIONING_AUTO_MODES:
            return None

        if preconditioning_delta_for_mode("heat", target_temperature, current_temperature) > minimum_delta:
            return _ResolvedPreconditioningTarget(
                "scalar", "heat", target_temperature, "temperature"
            )
        if preconditioning_delta_for_mode("cool", target_temperature, current_temperature) > minimum_delta:
            return _ResolvedPreconditioningTarget(
                "scalar", "cool", target_temperature, "temperature"
            )

        return None

    def _current_hvac_mode(self, entity_id: str) -> str | None:
        """Return the current HVAC mode for one climate entity."""
        state = self.climate_state(entity_id)
        mode = getattr(state, "state", None)
        if not isinstance(mode, str) or mode in ("unknown", "unavailable"):
            return None

        return mode

    def _current_temperature(self, entity_id: str) -> float | None:
        """Return the effective room temperature for one climate entity."""
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            return self._climate_current_temperature(entity_id)
        config = self._prepared_preconditioning(entity_id)
        room_entity_id = self._effective_room_temperature_entity_id(config)
        if room_entity_id:
            return self._external_temperature(entity_id, room_entity_id)
        return self._climate_current_temperature(entity_id)

    def _climate_current_temperature(self, entity_id: str) -> float | None:
        """Return the current measured temperature reported by the climate entity."""
        return _state_temperature(self.climate_state(entity_id))

    def _climate_target_temperature(self, entity_id: str) -> float | None:
        """Return a reported scalar only when it represents the current policy."""
        range_only = getattr(self._climate_manager, "requires_range_target", None)
        if callable(range_only) and range_only(entity_id):
            return None
        state = self.climate_state(entity_id)
        policy = self.get_target_format_policy(entity_id)
        if state is not None and policy["formats_by_mode"].get(state.state) == "range":
            return None
        temperature = _state_target_temperature(state)
        if temperature is None:
            return None
        minimum, maximum = self._climate_manager.temperature_limits(entity_id)
        if minimum <= temperature <= maximum:
            return temperature
        _LOGGER.debug(
            "Ignoring target temperature reported by %s outside its supported "
            "range: %s (expected %s..%s)",
            entity_id,
            temperature,
            minimum,
            maximum,
        )
        return None

    def _climate_target_range(self, entity_id: str) -> tuple[float, float] | None:
        """Return a valid native target range reported by Home Assistant."""
        state = self.climate_state(entity_id)
        range_only = getattr(self._climate_manager, "requires_range_target", None)
        policy = self.get_target_format_policy(entity_id)
        if state is None or not (policy["formats_by_mode"].get(state.state) == "range"
            or state.state == "heat_cool" and "target_range_modes" not in self._data["zones"][entity_id]
            or callable(range_only) and range_only(entity_id)):
            return None
        try:
            low = float(state.attributes[ATTR_TARGET_TEMP_LOW])
            high = float(state.attributes[ATTR_TARGET_TEMP_HIGH])
        except (KeyError, TypeError, ValueError):
            return None
        if not math.isfinite(low) or not math.isfinite(high):
            return None
        minimum, maximum = self._climate_manager.temperature_limits(entity_id)
        if minimum <= low <= high <= maximum:
            return low, high
        _LOGGER.debug(
            "Ignoring target temperature range reported by %s outside its supported "
            "range: %s..%s (expected %s..%s)",
            entity_id,
            low,
            high,
            minimum,
            maximum,
        )
        return None

    def _temperature_source_entity_id(self, entity_id: str) -> str:
        """Return the entity whose state represents room temperature for a zone."""
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            return entity_id
        config = self._prepared_preconditioning(entity_id)
        native_source = self._data.get("room_groups", {}).get(entity_id, {}).get("temperature_entity_id", entity_id)
        return self._effective_room_temperature_entity_id(config) or native_source

    def _temperature_source_label(self, entity_id: str) -> str:
        """Return the source name used for stored observations and events."""
        zone = self._data["zones"].get(entity_id, {})
        config = self._prepared_preconditioning(entity_id)
        if self._effective_room_temperature_entity_id(config):
            return "room_sensor"
        return "climate" if self._temperature_source_entity_id(entity_id).startswith("climate.") else "room_sensor"

    def _effective_room_temperature_entity_id(
        self,
        config: PreconditioningData,
    ) -> str | None:
        """Return the configured room sensor only when Room Sensor Assist is active."""
        if not config["room_sensor_assist_enabled"]:
            return None
        return config.get("room_temperature_entity_id")

    @property
    def _outdoor_data(self):
        """Keep live sensor callbacks on committed sources until storage succeeds."""
        return self._schedule_projection.configuration_data if self._projection_save_depth else self._data

    def _outdoor_temperature(
        self,
        entity_id: str,
        config: PreconditioningData,
    ) -> float | None:
        """Return optional local outdoor temperature for adaptive prediction."""
        if not config["use_outdoor_temperature"]:
            return None
        outdoor_entity_id = outdoor_source(self._outdoor_data, config, "temperature")
        if not outdoor_entity_id:
            return None
        return self._external_temperature(entity_id, outdoor_entity_id)

    def _external_temperature(
        self,
        climate_entity_id: str,
        sensor_entity_id: str,
        *,
        state=None,
    ) -> float | None:
        """Return an external reading converted to the climate temperature unit."""
        if state is None:
            state = self.climate_state(sensor_entity_id)
        value = (_state_temperature(state) if sensor_entity_id.startswith("climate.") else _state_numeric_temperature(state))
        if value is None:
            return None
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        climate_unit = unit_getter(climate_entity_id) if unit_getter else state_temperature_unit(state, "°C")
        source_unit = state_temperature_unit(state, climate_unit)
        return round(absolute_temperature(value, source_unit, climate_unit), 6)

    def _temperature_from_source_state(
        self,
        climate_entity_id: str,
        source_entity_id: str,
        state,
    ) -> float | None:
        """Read a climate value directly or convert a distinct sensor value."""
        if source_entity_id == climate_entity_id:
            return _state_temperature(state)
        return self._external_temperature(
            climate_entity_id,
            source_entity_id,
            state=state,
        )

    async def _async_apply_event(
        self,
        event: ClimateEvent,
        *,
        hvac_mode: str | None = None,
        source: str = "schedule",
        applied_at: datetime | None = None,
        on_success: Callable[[CurrentGuard], Awaitable[None]] | None = None,
        on_handoff: Callable[[CurrentGuard], None] | None = None,
        initial_pause: _InitialPause | None = None,
    ) -> bool:
        """Deliver the current authoritative scheduler event."""
        def resume_allowed() -> bool:
            return source != "scheduler_resumed" or self._can_apply_scheduler_resume(
                event.entity_id, dt_util.now(),
            )

        if not resume_allowed():
            return False
        pending = self._data["zones"].get(event.entity_id, {}).get("pending_boost_return")
        if (pending and source not in ("boost_ended", "startup")
                and (event.hvac_mode is not None or event.action == ACTION_TURN_OFF)):
            await self._async_clear_pending_boost_return(event.entity_id, pending["id"])
        if source != "startup":
            self._startup_pending.discard(event.entity_id)
        self._refresh_control_projection(event.entity_id)
        preparation = (self._planned_return.target(event.entity_id)
                       or self._planned_return.preparation_for_delivery(event))
        def handed_off(is_current):
            if not self._timer_authority_pending(event.entity_id):
                self._deferred_timer_cursors.pop(event.entity_id, None)
                self._timer_resume_entities.discard(event.entity_id)
            if preparation is not None:
                self._planned_return.preparation_handed_off(preparation, is_current)
            if on_handoff is not None:
                on_handoff(is_current)
        accepted_intent = None
        resumed_modes: dict[str, str] = {}

        def delivery_for(
            resolved: ClimateEvent | None,
            mode_override: str | None,
        ) -> Delivery | None:
            if resolved is None or not self._dependency_delivery_allowed(resolved):
                return None
            if resolved.action == ACTION_SET_TEMPERATURE:
                # Device bounds can change after saving. Skip this occurrence
                # without aborting startup or falling back to an older target.
                low, high = self._climate_manager.temperature_limits(resolved.entity_id)
                if any(not low <= value <= high for value in _event_target_mapping(resolved).values()):
                    return None
            if (source != "preconditioning_offset_retired" and resolved.preconditioning_dependency and self._is_applied_preconditioning_event(resolved)
                and accepted_intent != _event_control_intent(resolved)):
                return None
            authority_context = self._delivery_authority_context(resolved.entity_id)
            capabilities = {
                member: capability_state_signature(self._hass.states.get(member))
                for member in self.physical_members(resolved.entity_id)
            } if resolved.action == ACTION_SET_TEMPERATURE else {}
            pending = self._data["zones"].get(resolved.entity_id, {}).get("pending_boost_return")
            effective = keep_return_event(resolved, pending, self._climate_manager)
            previous_receipt = self._preconditioning_offset_delivery_receipts.get(resolved.entity_id)
            return_preparation = self._planned_return.preparation_for_delivery(resolved)
            return_episode = self._dependency_episode()
            acceptance = None
            logbook_request = None

            async def apply() -> None:
                nonlocal acceptance, logbook_request
                await self._async_retire_boost_return_mode(resolved)
                logbook_request = await self._async_apply_resolved_event_call(
                    effective,
                    hvac_mode=mode_override or effective.hvac_mode,
                    source=source,
                )
                if resolved.preconditioning_dependency or any(zone.get("preconditioning", {}).get("master_entity_id") == resolved.entity_id for zone in self._data["zones"].values()):
                    acceptance = (max(applied_at or dt_util.now(), dt_util.now()), self._current_temperature(resolved.entity_id))

            async def commit(is_current: CurrentGuard) -> None:
                nonlocal accepted_intent
                accepted_intent = _event_control_intent(resolved)
                await self._async_commit_resolved_event(
                    effective,
                    hvac_mode=mode_override or effective.hvac_mode,
                    source=source,
                    applied_at=applied_at,
                    is_current=is_current,
                    acceptance=acceptance,
                    logbook_request=logbook_request,
                )
                if return_preparation is not None:
                    self._planned_return.preparation_accepted(resolved, return_episode, is_current)
                if on_success is not None and is_current():
                    await on_success(is_current)

            def interrupted_members(receipt):
                return {
                    member for member, fields in receipt.items()
                    if member in capabilities
                    and fields.get(ATTR_HVAC_MODE) not in (None, "off")
                    and not {ATTR_TEMPERATURE, ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH} & fields.keys()
                    and capabilities[member] != capability_state_signature(self._hass.states.get(member))
                }

            def is_current():
                # A mode echo can change limits before the next physical call,
                # even if the capability listener has already rebuilt the schedule.
                receipt = self._preconditioning_offset_delivery_receipts.get(resolved.entity_id)
                return (
                    resume_allowed()
                    and not interrupted_members(current_delivery_receipt())
                    and authority_context == self._delivery_authority_context(resolved.entity_id)
                    and self._delivery_projection_is_current(
                        resolved.entity_id, resolved, requested_at=applied_at,
                        initial_pause=initial_pause,
                        target_accepted=(receipt is not None and receipt is not previous_receipt
                                         and receipt[0] is effective),
                    )
                )

            def retry_interrupted_mode(receipt):
                # Each continuation must advance a physical member. Usual
                # delivery retries remain available for service failures.
                if (
                    not interrupted_members(receipt).difference(resumed_modes)
                    or self._pending_external_change_blocks_delivery(resolved.entity_id, resolved)
                ):
                    return False
                resumed_modes.update({
                    member: mode for member, fields in receipt.items()
                    if member in capabilities and (mode := fields.get(ATTR_HVAC_MODE)) not in (None, "off")
                })
                if not self._schedule_projection.capabilities_current(resolved.entity_id):
                    self._prepare_runtime_projection(configuration=True, publish=False)
                return True

            return Delivery(
                apply, commit, is_current,
                (_event_control_intent(resolved), resolved.weekday, resolved.start,
                 dt_util.as_utc(resolved.target_when or resolved.when) if resolved.start is not None else None),
                self._boost_return_confirmation(resolved.entity_id, resolved),
                retry_interrupted_mode=retry_interrupted_mode,
                resumed_modes=resumed_modes,
            )

        def resolve_delivery(*, initial: bool) -> Delivery | None:
            if not resume_allowed():
                return None
            resolved = self._resolve_authoritative_delivery_event(
                event.entity_id, requested_event=event, requested_at=applied_at,
                initial_pause=initial_pause,
            )
            if resolved is None:
                return None
            use_requested_mode = initial
            if resumed_modes:
                use_requested_mode = (
                    resolved.weekday, resolved.start, resolved.target_when or resolved.when,
                ) == (event.weekday, event.start, event.target_when or event.when)
            return delivery_for(resolved, hvac_mode if use_requested_mode else None)

        return await self._climate_delivery.async_deliver(
            event.entity_id,
            lambda: resolve_delivery(initial=True),
            # A delayed retry or reconnect could undo the user's next adjustment.
            resilient=initial_pause is None,
            recovery_resolver=lambda: resolve_delivery(initial=False),
            on_handoff=handed_off if (
                preparation is not None or on_handoff is not None
                or event.entity_id in self._deferred_timer_cursors
                or event.entity_id in self._timer_resume_entities
            ) else None,
        )

    def _resolve_authoritative_delivery_event(
        self,
        entity_id: str,
        *,
        requested_event: ClimateEvent | None = None,
        requested_at: datetime | None = None,
        fallback_target=_MISSING,
        target_accepted: bool = False,
        initial_pause: _InitialPause | None = None,
    ) -> ClimateEvent | None:
        """Resolve the physical intent that currently owns one climate."""
        if self._projection_authority_entities(entity_id) & self._projection_pending_entities.keys():
            return None
        if self._completed_preconditioning_pending(entity_id, dt_util.now()):
            return None
        if not self._schedule_projection.capabilities_current(entity_id):
            self._request_projection_capability_refresh(entity_id)
            return None
        self._refresh_control_projection(entity_id)
        if not self._planned_return.control_ready(entity_id, dt_util.now()):
            return None
        if (
            self._temperature_migration_blocked
            or self._stopped
            or self.mode != MODE_AUTO
            or self._is_external_execution(entity_id)
            or self._planned_return.suppress_departure_delivery()
        ):
            return None
        now = dt_util.now()
        override = self._get_active_zone_override(entity_id, now)
        # Only the creating call holds this authority. Never project it
        # from stored data or fall through to a schedule after expiry.
        if initial_pause == "profile":
            behavior = self._profile_zone_behavior(entity_id)
            if (
                override is not None
                or not self._data["zones"][entity_id]["enabled"]
                or behavior["behavior"] != "pause"
                or behavior.get("action") != ZONE_PAUSE_ACTION_TURN_OFF_ONCE
                or self._completed_preconditioning_event(entity_id, now) is not None
                or self._planned_return.target(entity_id, now) is not None
            ):
                return None
        elif initial_pause is not None and (
            not _is_pause_override(override)
            or override.get("action") != ZONE_PAUSE_ACTION_TURN_OFF_ONCE
            or initial_pause not in self._active_zone_pause_reasons(entity_id, now)
        ):
            return None
        if initial_pause is not None or _is_pause_override(override):
            if initial_pause is None and override.get("action") != ZONE_PAUSE_ACTION_TURN_OFF:
                return None
            return ClimateEvent(
                entity_id=entity_id,
                when=now,
                temperature=None,
                weekday=None,
                start=None,
                action=ACTION_TURN_OFF,
            )
        if _is_boost_override(override):
            return ClimateEvent(
                entity_id=entity_id,
                when=now,
                temperature=override.get("temperature"),
                target_temp_low=override.get(ATTR_TARGET_TEMP_LOW),
                target_temp_high=override.get(ATTR_TARGET_TEMP_HIGH),
                weekday=None,
                start=None,
                action=ACTION_SET_TEMPERATURE,
                hvac_mode=override.get("hvac_mode"),
                **_climate_options_from_mapping(override),
            )
        completed_target = self._completed_preconditioning_event(entity_id, now)
        if completed_target is not None:
            return completed_target
        planned_at = requested_at or now
        if (requested_event is not None and requested_event.target_when is not None
                and dt_util.as_utc(planned_at) < dt_util.as_utc(now)):
            # A return can take control while a weekly start is in flight.
            planned_at = now
        planned_target = self._planned_return.target(entity_id, planned_at)
        if planned_target is not None:
            return planned_target
        behavior = self._profile_zone_behavior(entity_id)
        if behavior["behavior"] == "pause":
            if behavior.get("action") != ZONE_PAUSE_ACTION_TURN_OFF:
                return None
            return ClimateEvent(
                entity_id=entity_id,
                when=now,
                temperature=None,
                weekday=None,
                start=None,
                action=ACTION_TURN_OFF,
            )
        authority_now = dt_util.now()
        if (
            requested_at is not None
            and dt_util.as_utc(requested_at) > dt_util.as_utc(authority_now)
        ):
            # Timer callbacks pass their scheduled instant. Test clocks and a
            # delayed HA callback can otherwise lag behind that authoritative
            # instant; retries still use a freshly recalculated plan.
            authority_now = requested_at
        if (
            requested_event is not None
            and requested_event.target_when is not None
            and requested_event.target_when > authority_now
        ):
            marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(
                entity_id, requested_event.weekday, requested_event.start, requested_event.target_when))
            # A reading during the final service may move or remove the
            # forecast. Keep the accepted occurrence through commit and any
            # confirmation retries, subject to the same live control checks.
            if target_accepted or marker is not None:
                block = self._schedule_projection.block(entity_id, requested_event.weekday, requested_event.start)
                if (block is not None and self._data["zones"].get(entity_id, {}).get("enabled")
                        and self._preconditioning_window_is_valid(
                            entity_id, self._schedule_projection.schedule(entity_id),
                            marker.active_from if marker is not None else requested_event.when,
                            requested_event.target_when)
                        and _event_control_intent(self._projection_event(
                            entity_id, requested_event.weekday, block, requested_event.when,
                        )) == _event_control_intent(requested_event)):
                    return requested_event
            fresh_due = next(
                (
                    candidate
                    for candidate in self._schedule_projection.future(
                        authority_now - timedelta(minutes=1), entity_id,
                    )
                    if candidate.entity_id == entity_id
                    and candidate.weekday == requested_event.weekday
                    and candidate.start == requested_event.start
                    and candidate.target_when == requested_event.target_when
                    and _is_due_preconditioning_event(candidate, authority_now)
                ),
                None,
            )
            # A captured early-start event is authoritative only while the
            # current schedule and freshly calculated preconditioning plan say
            # that exact source block is due now.
            return fresh_due if fresh_due is None or self._dependency_delivery_allowed(fresh_due) else None
        if requested_at is not None:
            # Use the timer's current block at the callback instant or later live clock.
            return self._current_schedule_event(entity_id, authority_now)
        # Observation previews may already have resolved the same generic
        # target. Eligibility and ownership checks above still apply; physical
        # delivery callers omit this argument and always resolve fresh intent.
        return self._room_sensor_assist_target_event(entity_id) if fallback_target is _MISSING else fallback_target

    async def _async_apply_resolved_event_call(
        self,
        event: ClimateEvent,
        *,
        hvac_mode: str | None = None,
        source: str,
    ) -> _ClimateLogbookRequest | None:
        """Apply the physical call sequence without publishing success effects."""
        if self._temperature_migration_blocked or self._stopped:
            return
        self._ensure_local_execution(event.entity_id)
        if event.action == ACTION_TURN_OFF:
            self._equipment_shutdown.cancel(event.entity_id)
            await self._climate_manager.async_turn_off(event.entity_id)
            self._equipment_shutdown._accepted(event.entity_id, "off")
            return

        if event.action == ACTION_SET_HVAC_MODE:
            target_mode = event.hvac_mode
            if not target_mode or target_mode == "off":
                raise ValueError(
                    f"Missing non-off HVAC mode for {event.entity_id} schedule event"
                )
            supported_modes = self._climate_manager.supported_hvac_modes(
                event.entity_id
            )
            if target_mode not in supported_modes:
                raise ValueError(
                    f"{event.entity_id} does not support HVAC mode {target_mode}"
                )
            self._equipment_shutdown.guard_start(event.entity_id)
            await self._climate_manager.async_set_hvac_mode(
                event.entity_id, target_mode
            )
            self._equipment_shutdown._accepted(event.entity_id, target_mode)
            return

        if event.action == ACTION_SET_CLIMATE_OPTIONS:
            options = {
                key: value for key, value in (
                    (ATTR_FAN_MODE, event.fan_mode),
                    (ATTR_PRESET_MODE, event.preset_mode),
                    (ATTR_SWING_MODE, event.swing_mode),
                    (ATTR_SWING_HORIZONTAL_MODE, event.swing_horizontal_mode),
                    (ATTR_HUMIDITY, event.humidity),
                )
                if value is not None
            }
            if (
                not options
                or self._climate_options_for_entity(event.entity_id, options) != options
            ):
                raise ValueError(
                    f"{event.entity_id} does not support all requested climate options"
                )
            await self._climate_manager.async_apply_climate_options(
                event.entity_id,
                fan_mode=event.fan_mode,
                humidity=event.humidity,
                preset_mode=event.preset_mode,
                swing_mode=event.swing_mode,
                swing_horizontal_mode=event.swing_horizontal_mode,
            )
            return

        is_range = (
            event.target_temp_low is not None and event.target_temp_high is not None
        )
        if event.temperature is None and not is_range:
            raise ValueError(f"Missing temperature target for {event.entity_id} schedule event")

        target_mode = None if event.temperature_only else hvac_mode or event.hvac_mode
        config = self._data["zones"].get(event.entity_id, {}).get("preconditioning", {})
        if config.get("room_sensor_assist_enabled", False):
            result = await self._async_refresh_room_sensor_assist(
                event.entity_id,
                target_temperature=event.temperature,
                target_temp_low=event.target_temp_low,
                target_temp_high=event.target_temp_high,
                hvac_mode=target_mode or event.hvac_mode,
                weekday=event.weekday,
                start=event.start,
                reason=source,
                force_apply=True,
                restore_on_skip=False,
                climate_options=_climate_options_from_event(event),
                delivery_event=event,
            )
            if result == "handled":
                state = self._room_sensor_assist_states.get(event.entity_id)
                if state is not None:
                    target = ({"target_temp_low": state.applied_target_temp_low,
                               "target_temp_high": state.applied_target_temp_high}
                              if state.applied_target_temp_low is not None
                              and state.applied_target_temp_high is not None else
                              {"temperature": state.applied_temperature})
                    return _ClimateLogbookRequest.from_delivery(
                        event.entity_id, target, state.preconditioning_offset)
                return None
            if result == "superseded":
                raise DeliverySuperseded
        # Inapplicable assistance must not restore the preceding block before
        # the current unassisted target is delivered.
        if (event.entity_id in self._room_sensor_assist_states
                or event.entity_id in self._room_sensor_assist_inflight):
            await self._async_clear_room_sensor_assist(
                event.entity_id, restore=False, reason=source,
                defer_until_replacement=True,
            )
        check_delivery()
        base_target = ({"temperature": event.temperature} if not is_range else
                       {"target_temp_low": event.target_temp_low, "target_temp_high": event.target_temp_high})
        physical_target, offset_receipt = self._offset_target(event.entity_id, base_target, event)
        if not event.temperature_only:
            self._equipment_shutdown.guard_start(event.entity_id)
        if is_range:
            self._climate_manager.validate_temperature_target(
                event.entity_id,
                range_target=True,
                hvac_mode=target_mode,
                ensure_on=not event.temperature_only,
                **({"temperature_only": True} if event.temperature_only else {}),
            )
            await self._climate_manager.async_set_temperature_range(
                event.entity_id,
                physical_target["target_temp_low"],
                physical_target["target_temp_high"],
                ensure_on=not event.temperature_only,
                **({"temperature_only": True} if event.temperature_only else {}),
                fan_mode=event.fan_mode,
                hvac_mode=target_mode,
                humidity=event.humidity,
                preset_mode=event.preset_mode,
                swing_mode=event.swing_mode,
                swing_horizontal_mode=event.swing_horizontal_mode,
            )
        else:
            await self._climate_manager.async_set_temperature(
                event.entity_id,
                physical_target["temperature"],
                ensure_on=not event.temperature_only,
                **({"temperature_only": True} if event.temperature_only else {}),
                fan_mode=event.fan_mode,
                hvac_mode=target_mode,
                humidity=event.humidity,
                preset_mode=event.preset_mode,
                swing_mode=event.swing_mode,
                swing_horizontal_mode=event.swing_horizontal_mode,
            )

        self._preconditioning_offset_delivery_receipts[event.entity_id] = (event, offset_receipt)
        if not event.temperature_only and self._equipment_shutdown.native_fallback_needed(event.entity_id, target_mode):
            self._equipment_shutdown.release_native(event.entity_id, target_mode or "heat")
        return _ClimateLogbookRequest.from_delivery(event.entity_id, physical_target, offset_receipt)

    async def _async_commit_resolved_event(
        self,
        event: ClimateEvent,
        *,
        hvac_mode: str | None,
        source: str,
        applied_at: datetime | None = None,
        is_current: CurrentGuard,
        acceptance: tuple[datetime, float | None] | None = None,
        logbook_request: _ClimateLogbookRequest | None = None,
    ) -> None:
        """Publish effects only after the complete physical call succeeds."""
        def delivery_is_current() -> bool:
            return (
                is_current()
                and not self._stopped
                and not self._temperature_migration_blocked
            )

        if not delivery_is_current():
            return
        if event.action == ACTION_TURN_OFF:
            await self._async_clear_room_sensor_assist(
                event.entity_id,
                restore=False,
                reason="turn_off",
            )
            if not delivery_is_current():
                return
            await self._async_logbook(
                self._message(
                    f"Turned off {self._friendly_entity_name(event.entity_id)}",
                    f"Apagado {self._friendly_entity_name(event.entity_id)}",
                ),
                entity_id=event.entity_id,
            )
            if not delivery_is_current():
                return
            self._async_fire_climate_target_applied(
                event,
                hvac_mode=None,
                source=source,
            )
            return

        if event.action == ACTION_SET_HVAC_MODE:
            await self._async_clear_room_sensor_assist(
                event.entity_id,
                restore=False,
                reason="mode_only",
            )
            if not delivery_is_current():
                return
            await self._async_logbook(
                self._message(
                    f"Set {self._friendly_entity_name(event.entity_id)} to "
                    f"{event.hvac_mode} without changing its target",
                    f"Cambiado {self._friendly_entity_name(event.entity_id)} a "
                    f"{event.hvac_mode} sin cambiar su consigna",
                ),
                entity_id=event.entity_id,
            )
            if not delivery_is_current():
                return
            self._async_fire_climate_target_applied(
                event,
                hvac_mode=event.hvac_mode,
                source=source,
            )
            return

        if event.action == ACTION_SET_CLIMATE_OPTIONS:
            await self._async_clear_room_sensor_assist(
                event.entity_id, restore=False, reason="options_only"
            )
            if not delivery_is_current():
                return
            await self._async_logbook(
                self._message(
                    f"Set climate options for {self._friendly_entity_name(event.entity_id)} without changing its target",
                    f"Opciones de clima aplicadas a {self._friendly_entity_name(event.entity_id)} sin cambiar su consigna",
                ),
                entity_id=event.entity_id,
            )
            if not delivery_is_current():
                return
            self._async_fire_climate_target_applied(event, hvac_mode=None, source=source)
            return

        retiring = self._room_sensor_assist_states.get(event.entity_id)
        if retiring is not None and (retiring.effective_control_intent or {}).get("source") == "retiring":
            # The complete replacement target has now been accepted. Until
            # this boundary its old correction remained owned but invalid.
            await self._async_clear_room_sensor_assist(
                event.entity_id, restore=False, reason=source)
            if not delivery_is_current():
                return

        target_mode = None if event.temperature_only else hvac_mode or event.hvac_mode
        await self._async_log_climate_temperature(
            event.entity_id,
            None if event.target_temp_low is not None and event.target_temp_high is not None else event.temperature,
            target_temp_low=event.target_temp_low,
            target_temp_high=event.target_temp_high,
            hvac_mode=target_mode,
            scheduled=True,
            request=logbook_request,
            preparing=event.target_when is not None,
            extra_removed=source == "preconditioning_offset_retired",
        )
        if not delivery_is_current():
            return
        self._async_fire_climate_target_applied(
            event,
            hvac_mode=target_mode,
            source=source,
        )
        linked = bool(event.preconditioning_dependency) or any(
            zone.get("preconditioning", {}).get("master_entity_id") == event.entity_id
            for zone in self._data["zones"].values())
        accepted_at = acceptance[0] if acceptance else (max(applied_at or dt_util.now(), dt_util.now()) if linked else applied_at or dt_util.now())
        if source == "preconditioning_offset_retired":
            return
        if linked and event.target_when is not None:
            self._mark_preconditioning_applied(replace(event, when=accepted_at), accepted_at=accepted_at)
        else:
            self._mark_preconditioning_applied(event, accepted_at=accepted_at)
        self._start_preconditioning_session(
            event,
            target_mode,
            accepted_at,
            initial_temperature=(acceptance[1],) if acceptance else None,
        )
        self._record_learning_transition(event, target_mode, accepted_at)
        if event.target_when is not None and any(zone.get("preconditioning", {}).get("master_entity_id") == event.entity_id for zone in self._data["zones"].values()):
            episode = self._dependency_episode() if source == "planned_return" else None
            pending = self._planned_return.plans(accepted_at) if episode else self._iter_future_events(accepted_at, clear_applied=False)
            dependent_targets = [item.target_when or item.when for item in pending
                if item.preconditioning_dependency and item.preconditioning_dependency.get("master_occurrence_id") == occurrence_id(event)]
            try:
                async with self._preconditioning_learning_mutation_lock:
                    anchors = self._data.setdefault("preconditioning_accepted_anchors", {})
                    previous = anchors.get(occurrence_id(event), {})
                    context = self._dependency_context(event.entity_id, episode)
                    retained = previous if (previous.get("context") == context and
                        previous.get("completion_context") == self._completion_context(event.entity_id, episode)) else {}
                    anchors[occurrence_id(event)] = {**retained, "entity_id": event.entity_id,
                        "direction": (event.preconditioning_diagnostics or {}).get("direction") or target_mode,
                        "accepted_start": previous.get("accepted_start", accepted_at.isoformat()) if retained else accepted_at.isoformat(),
                        "target_when": event.target_when.isoformat(),
                        "expires_at": max(dependent_targets, default=event.target_when).isoformat(),
                        "context": context, "episode": episode}
                    self._bound_preconditioning_anchors(accepted_at)
                    with self._projection_save_scope():
                        await self._async_save_data()
                    self._prepare_runtime_projection(configuration=True)
            except Exception:
                _LOGGER.warning("Accepted preconditioning continuity could not be persisted for %s", event.entity_id, exc_info=True)
            finally:
                # Accepted physical intent remains valid in memory even when
                # continuity evidence could not be saved for the next restart.
                self._hass.async_create_task(self._async_release_preconditioning_dependents(event.entity_id))

    def _dependency_episode(self) -> str | None:
        episode = self._planned_return.episode
        return f"{episode.get('started_at')}|{episode.get('return_at')}|{target_key(target_from_mapping(episode, 'destination'))}" if episode else None

    async def _async_release_preconditioning_dependents(self, master: str) -> None:
        if self._stopped or self._temperature_migration_blocked or self.mode != MODE_AUTO:
            return
        now = dt_util.now()
        if self._planned_return.episode and self._planned_return.episode.get("state") == "away":
            await self._planned_return._tick(now, self._planned_return._generation)
        plans = self._iter_future_events(now)
        for event in plans:
            if self._data["zones"][event.entity_id].get("preconditioning", {}).get("master_entity_id") != master:
                continue
            if (event.target_when and event.when <= now < event.target_when
                    and not self._is_applied_preconditioning_event(event)
                    and not self._was_preconditioning_attempted(event)):
                await self._async_apply_event(event, source="dependency_release", applied_at=now)
        if not self._stopped and not self._temperature_migration_blocked and self.mode == MODE_AUTO:
            self.async_schedule_next_event()

    @callback
    def preconditioning_learning_activity(self, entity_id: str, direction: str) -> dict[str, Any] | None:
        """Describe live learning activity without reconstructing past decisions."""
        entity_id = self.owner_for_entity(entity_id)
        zone = self._data["zones"].get(entity_id, {})
        modes = self._climate_manager.supported_hvac_modes(entity_id)
        if modes and not {direction, "auto", "heat_cool"}.intersection(modes):
            return None
        if not self._runtime_preconditioning(entity_id, zone)["enabled"]:
            return {"state": "disabled"}
        if (not zone.get("enabled", True) or self.mode != MODE_AUTO
            or self._temperature_migration_blocked or self._is_external_execution(entity_id)
            or self._profile_zone_behavior(entity_id)["behavior"] == "pause"
            or self._is_zone_override_active(entity_id, dt_util.now())):
            return {"state": "unavailable", "reason": "learning_suspended"}
        session = self._preconditioning_sessions.get(entity_id)
        if session is not None and session.direction == direction:
            if session.target_kind == "range" and not self._range_session_supported(session):
                return {"state": "unavailable", "reason": "unsupported_range_mode"}
            return {"state": "observing", "at": session.started_at.isoformat()}
        target = self.get_current_event(entity_id)
        if (target is not None and target.target_temp_low is not None
                and target.target_temp_high is not None
                and not self._range_thermal_mode_supported(entity_id, target.hvac_mode)):
            return {"state": "unavailable", "reason": self._range_unsupported_reason(entity_id, target.hvac_mode)}
        if self._current_temperature(entity_id) is None:
            return {"state": "unavailable", "reason": "temperature_unavailable"}
        return {"state": "waiting"}

    @callback
    def _record_learning_transition(self, event: ClimateEvent, hvac_mode: str | None, at: datetime) -> None:
        """Record an executed transition, never a prediction or future plan."""
        config = self._runtime_preconditioning(event.entity_id, self._data["zones"][event.entity_id])
        if not config["enabled"] or event.start is None:
            return
        initial = self._current_temperature(event.entity_id)
        block = {"action": event.action, "temperature_only": event.temperature_only, **_event_target_mapping(event)}
        resolved = self._resolve_preconditioning_target(event.entity_id, config, block, hvac_mode=hvac_mode)
        if event.target_temp_low is not None and event.target_temp_high is not None and resolved is None:
            return
        mode = hvac_mode or event.hvac_mode or self._current_hvac_mode(event.entity_id)
        direction = resolved.direction if resolved else (mode if mode in ("heat", "cool") else None)
        if direction is None:
            return
        key = (event.entity_id, direction)
        signature = ((event.target_when or event.when).date(), event.weekday, event.start,
                     event.temperature, event.target_temp_low, event.target_temp_high)
        if self._learning_transition_keys.get(key) == signature:
            return
        self._learning_transition_keys[key] = signature
        session = self._preconditioning_sessions.get(event.entity_id)
        observing = session is not None and session.target_when == event.target_when
        target = resolved.boundary_temperature if resolved else event.temperature
        delta = None if initial is None or target is None else preconditioning_delta_for_mode(direction, target, initial)
        reason = None
        if not observing:
            if initial is None:
                reason = "temperature_unavailable"
            elif event.temperature_only and self._current_hvac_mode(event.entity_id) == "off":
                reason = "climate_off"
            elif delta is not None and delta <= config["minimum_delta_temperature"]:
                reason = "delta_too_small"
            elif resolved is None:
                reason = "target_not_resolved"
            else:
                reason = "no_lead_time"
        self._async_fire_event("preconditioning_observation_started" if observing else "preconditioning_observation_skipped", {
            "entity_id": event.entity_id, "direction": direction,
            "status": "started" if observing else "skipped", "reason": reason,
            "created_at": at.isoformat(), "initial_temp": initial, "target_temp": target,
            "delta_t": delta, "minimum_delta_temperature": config["minimum_delta_temperature"],
            "max_lead_minutes": config["max_lead_minutes"],
            "scheduled_time": (event.target_when or event.when).isoformat(),
            **({"start_time": session.started_at.isoformat(), "startup_minutes": session.startup_minutes} if observing else {}),
        })

    def _start_preconditioning_session(
        self,
        event: ClimateEvent,
        hvac_mode: str | None,
        started_at: datetime,
        *, initial_temperature: tuple[float | None] | None = None,
    ) -> None:
        """Start a runtime learning session for one preconditioning event."""
        if (event.target_temp_low is not None and event.target_temp_high is not None
                and not self._range_thermal_mode_supported(event.entity_id, hvac_mode or event.hvac_mode)):
            self._discard_preconditioning_session(event.entity_id, report=False)
            return
        if event.target_when is None:
            return
        marker = self._applied_preconditioning_targets.get(self._preconditioning_event_key(
            event.entity_id, event.weekday, event.start, event.target_when))
        if marker is not None and marker.retired:
            return
        if event.temperature_only and self._current_hvac_mode(event.entity_id) == "off":
            self._discard_preconditioning_session(event.entity_id)
            return
        config = self._runtime_preconditioning(event.entity_id, self._data["zones"][event.entity_id])
        if not config["enabled"]:
            return

        start_temperature = initial_temperature[0] if initial_temperature else self._current_temperature(event.entity_id)
        if start_temperature is None:
            return

        block: ScheduleBlock = {
            "start": event.start,
            "action": event.action,
            "temperature_only": event.temperature_only,
            **_event_target_mapping(event),
        }
        if event.hvac_mode is not None:
            block["hvac_mode"] = event.hvac_mode
        resolved_target = self._resolve_preconditioning_target(
            event.entity_id,
            config,
            block,
            current_temperature=start_temperature,
            hvac_mode=hvac_mode,
        )
        if resolved_target is None:
            return
        startup_minutes = max(
            0,
            int(round((dt_util.as_utc(event.target_when) - dt_util.as_utc(started_at)).total_seconds() / 60)),
        )
        if startup_minutes <= 0:
            return

        self._cancel_comfort_watch(event.entity_id)
        previous_session = self._preconditioning_sessions.get(event.entity_id)
        if previous_session is not None and (
            previous_session.target_when != event.target_when
            or previous_session.direction != resolved_target.direction
            or previous_session.target_temperature != resolved_target.boundary_temperature
        ):
            self._report_learning_interruption(previous_session)
        self._preconditioning_sessions[event.entity_id] = _PreconditioningSession(
            entity_id=event.entity_id,
            direction=resolved_target.direction,
            started_at=started_at,
            target_when=event.target_when,
            weekday=event.weekday,
            start=event.start,
            target_temperature=resolved_target.boundary_temperature,
            target_kind=resolved_target.kind,
            target_boundary=resolved_target.boundary,
            start_temperature=start_temperature,
            hvac_mode=hvac_mode or event.hvac_mode,
            effective_hvac_mode=self._range_effective_mode(event.entity_id, hvac_mode or event.hvac_mode) if resolved_target.kind == "range" else None,
            startup_minutes=startup_minutes,
            temperature_only=event.temperature_only,
            temperature_source_entity_id=self._temperature_source_entity_id(event.entity_id),
            outdoor_temp_start=self._outdoor_temperature(
                event.entity_id,
                config,
            ),
            target_temp_low=event.target_temp_low,
            target_temp_high=event.target_temp_high,
        )
        self._refresh_preconditioning_listener()

    def _preconditioning_listener_entities(self) -> set[str]:
        """Only late crossings need a listener after learning has ended."""
        active = set(self._preconditioning_sessions) | {
            key.split("|", 1)[0] for key, marker in self._applied_preconditioning_targets.items()
            if not marker.retired and marker.accepted_at is not None and marker.direction in ("heat", "cool")}
        active.update(entity for entity, watch in self._comfort_watches.items() if watch.late)
        return active

    def _refresh_preconditioning_listener(self) -> None:
        """Subscribe to temperature changes for active and late observations."""
        if self._unsub_preconditioning_listener is not None:
            self._unsub_preconditioning_listener()
            self._unsub_preconditioning_listener = None

        active_entities = self._preconditioning_listener_entities()
        if not active_entities:
            return

        source_entity_ids = sorted(
            {
                self._temperature_source_entity_id(entity_id)
                for entity_id in active_entities
            }
        )
        self._unsub_preconditioning_listener = async_track_state_change_event(
            self._hass,
            source_entity_ids,
            self._handle_preconditioning_state_change,
        )

    @callback
    def _handle_preconditioning_state_change(self, event) -> None:
        """Handle a Home Assistant state change for a learning session."""
        source_entity_id = event.data.get("entity_id")
        new_state = event.data.get("new_state")
        if not isinstance(source_entity_id, str):
            return

        for entity_id in self._preconditioning_listener_entities():
            if self._temperature_source_entity_id(entity_id) != source_entity_id:
                continue
            watch = self._comfort_watches.get(entity_id)
            if watch and watch.late and entity_id not in self._preconditioning_sessions:
                # This path must never re-enter offset retirement or learning.
                now = dt_util.now()
                reading = self._scheduled_comfort_reading(watch.session, now, new_state, late=True)
                if not reading or dt_util.as_utc(now) > watch.deadline:
                    self._cancel_comfort_watch(entity_id)
                elif reading["comfort_status"] != "shortfall":
                    self._hass.async_create_task(self._async_store_comfort_readings([(watch, reading)], now))
                continue
            temperature = self._temperature_from_source_state(
                entity_id,
                source_entity_id,
                new_state,
            )
            if temperature is None:
                continue
            self._hass.async_create_task(
                self._async_observe_preconditioning_temperature(
                    entity_id,
                    dt_util.now(),
                    temperature,
                )
            )

    def _refresh_preconditioning_replan_listener(self) -> None:
        """Subscribe to useful temperature changes while preconditioning is enabled."""
        entity_ids = self._preconditioning_replan_entity_ids(dt_util.now())
        source_entity_ids = sorted({physical for entity in
            ({self._temperature_source_entity_id(entity_id) for entity_id in entity_ids}
             | {zone.get("preconditioning", {}).get("master_entity_id") for zone in self._data["zones"].values() if zone.get("preconditioning", {}).get("master_entity_id")})
            for physical in self.physical_members(entity)})
        if (entity_ids == self._preconditioning_replan_entities
                and tuple(source_entity_ids) == self._preconditioning_replan_sources):
            return

        self._clear_preconditioning_replan_listener()
        self._preconditioning_replan_entities = entity_ids
        self._preconditioning_replan_sources = tuple(source_entity_ids)
        self._preconditioning_replan_temperatures = {
            entity_id: temperature
            for entity_id in entity_ids
            if (temperature := self._current_temperature(entity_id)) is not None
        }

        if not entity_ids:
            self._clear_preconditioning_replan_timer()
            return

        self._unsub_preconditioning_replan_listener = async_track_state_change_event(
            self._hass,
            source_entity_ids,
            self._handle_preconditioning_replan_state_change,
        )

    def _preconditioning_replan_entity_ids(self, now: datetime) -> tuple[str, ...]:
        """Return climates whose temperature changes can affect preconditioning."""
        if self.mode != MODE_AUTO:
            return ()
        return tuple(
            sorted(
                entity_id
                for entity_id, zone in self._data["zones"].items()
                if zone["enabled"]
                and self._runtime_preconditioning(entity_id, zone)["enabled"]
                and self._zone_has_future_preconditioning_candidate(
                    entity_id,
                    zone,
                    now,
                )
            )
        )

    def _zone_has_future_preconditioning_candidate(self, entity_id, zone, now):
        """Read recurring target eligibility from the prepared nominal week."""
        if self._planned_return.has_preparation_plan(entity_id, now):
            return True
        prepared = self._schedule_projection.schedules.get(entity_id)
        return bool(prepared is not None and prepared.is_current_horizon(now)
                    and prepared.has_temperature_target)

    @callback
    def _handle_preconditioning_replan_state_change(self, event) -> None:
        """Debounce scheduler recalculation after relevant temperature changes."""
        source_entity_id = event.data.get("entity_id")
        new_state = event.data.get("new_state")
        if not isinstance(source_entity_id, str):
            return

        old_state = event.data.get("old_state")
        source_is_master = any(zone.get("preconditioning", {}).get("master_entity_id") == self.owner_for_entity(source_entity_id) for zone in self._data["zones"].values())
        changed = source_is_master and ((getattr(old_state, "state", None) in (None, "unavailable", "unknown")) != (getattr(new_state, "state", None) in (None, "unavailable", "unknown")))
        for entity_id in self._preconditioning_replan_entities:
            temperature = self._temperature_from_source_state(
                entity_id,
                source_entity_id,
                new_state,
            )
            if temperature is None:
                continue
            if entity_id in self._preconditioning_sessions:
                continue
            if self._temperature_source_entity_id(entity_id) != source_entity_id:
                continue

            previous_temperature = self._preconditioning_replan_temperatures.get(entity_id)
            threshold = self._preconditioning_replan_temperature_threshold(entity_id)
            if (
                previous_temperature is not None
                and abs(temperature - previous_temperature) < threshold
            ):
                continue

            self._preconditioning_replan_temperatures[entity_id] = temperature
            changed = True

        if changed:
            self._schedule_preconditioning_replan()

    def _preconditioning_replan_temperature_threshold(self, entity_id: str) -> float:
        """Return the minimum temperature movement that should trigger replan."""
        configured_delta = self._preconditioning_minimum_delta(entity_id)
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        physical_minimum = temperature_delta(
            PRECONDITIONING_REPLAN_MIN_TEMPERATURE_CHANGE,
            CELSIUS,
            unit,
        )
        if configured_delta <= 0:
            return physical_minimum
        return min(
            physical_minimum,
            configured_delta,
        )

    def _schedule_preconditioning_replan(self) -> None:
        """Schedule one debounced recalculation for adaptive preconditioning."""
        if self._unsub_preconditioning_replan_timer is not None:
            return

        self._unsub_preconditioning_replan_timer = async_track_point_in_time(
            self._hass,
            self._handle_preconditioning_replan_timer,
            dt_util.now() + PRECONDITIONING_REPLAN_DEBOUNCE,
        )

    @callback
    def _handle_preconditioning_replan_timer(self, now: datetime) -> None:
        """Recalculate the next scheduler timer after debounced temperature changes."""
        self._unsub_preconditioning_replan_timer = None
        self.async_schedule_next_event(configuration=False)

    async def _async_observe_preconditioning_temperature(
        self,
        entity_id: str,
        now: datetime,
        temperature: float,
    ) -> None:
        """Close a learning session when its target has been reached."""
        try:
            await self._async_retire_preconditioning_offset(entity_id, now, temperature, persist_completion=False)
            session = self._preconditioning_sessions.get(entity_id)
            if (session is not None and entity_id in self._room_sensor_schedules.entries
                    and session.temperature_source_entity_id != self._temperature_source_entity_id(entity_id)):
                self._discard_preconditioning_session(entity_id, report=False)
                return
            if session is not None and session.target_kind == "range" and not self._range_session_supported(session):
                self._discard_preconditioning_session(entity_id, report=False)
                return
            if session is not None and session.temperature_only and self._current_hvac_mode(entity_id) == "off":
                self._discard_preconditioning_session(entity_id)
                return
            if session is None:
                return
            zone = self._data["zones"].get(entity_id)
            if zone is None or not self._runtime_preconditioning(entity_id, zone)["enabled"]:
                self._discard_preconditioning_session(entity_id)
                return
            if self.mode != MODE_AUTO or self._is_zone_override_active(entity_id, now):
                self._discard_preconditioning_session(entity_id)
                return
            if not self._preconditioning_session_reached_target(session, temperature):
                return

            await self._async_finish_preconditioning_session(
                session,
                now,
                temperature,
                quality="complete",
            )

        finally:
            await self._async_save_completed_preconditioning(entity_id)

    def _cancel_comfort_watch(self, entity_id: str) -> None:
        watch = self._comfort_watches.pop(entity_id, None)
        if watch and watch.late:
            self._refresh_preconditioning_listener()

    def _comparable_comfort_target(self, session: _PreconditioningSession, now: datetime) -> bool:
        """Reject a new occurrence, changed reference or loss of scheduled control."""
        entity = session.entity_id
        if (not self._completed_preconditioning_allowed(entity, now)
                or self._timer_authority_pending(entity)
                or session.temperature_source_entity_id != self._temperature_source_entity_id(entity)):
            return False
        mode = self._current_hvac_mode(entity)
        if mode not in (session.direction, "auto", "heat_cool"):
            return False
        if session.hvac_mode is not None and mode != session.hvac_mode:
            return False
        event = self._current_schedule_event(entity, now)
        if (event is None or dt_util.as_utc(event.when) != dt_util.as_utc(session.target_when)
                or (event.weekday, event.start) != (session.weekday, session.start)):
            return False
        if session.target_kind == "range":
            return (self._range_session_supported(session)
                    and (event.target_temp_low, event.target_temp_high)
                    == (session.target_temp_low, session.target_temp_high))
        return event.temperature == session.target_temperature

    def _scheduled_comfort_reading(
        self, session: _PreconditioningSession, now: datetime, state, *, late: bool = False,
    ) -> dict:
        if not _comfort_state_available(state) or not self._comparable_comfort_target(session, now):
            return {}
        reported = getattr(state, "last_reported", None)
        if isinstance(reported, datetime) and reported.tzinfo is not None:
            # A delayed timer cannot backdate a new report. Likewise a reading
            # from before the scheduled start cannot establish a late crossing.
            if (dt_util.as_utc(reported) > dt_util.as_utc(session.target_when)) != late:
                return {}
        temperature = self._temperature_from_source_state(
            session.entity_id, session.temperature_source_entity_id, state)
        if temperature is None:
            return {}
        low = high = session.target_temperature
        if session.target_kind == "range" and self._current_hvac_mode(session.entity_id) == "heat_cool":
            low, high = session.target_temp_low, session.target_temp_high
        return comfort_reading(
            session.direction, temperature, low, high,
            self._preconditioning_minimum_delta(session.entity_id),
            reported, now,
        )

    def _begin_comfort_assessment(
        self, session: _PreconditioningSession, sample: PreconditioningObservation, now: datetime,
        scheduled_reading: dict | None,
    ) -> None:
        """Remember the first crossing without extending the learning session."""
        elapsed = dt_util.as_utc(now) - dt_util.as_utc(session.target_when)
        sample["comfort_status"] = "unknown"
        if elapsed < timedelta(0) and sample["reached"]:
            sample["crossing_minutes"] = min(-1, round(elapsed.total_seconds() / 60))
            self._comfort_watches[session.entity_id] = _ComfortWatch(session, sample, late=False)
        elif timedelta(0) <= elapsed < timedelta(minutes=1):
            if scheduled_reading is None:
                state = self.climate_state(session.temperature_source_entity_id)
                scheduled_reading = self._scheduled_comfort_reading(session, now, state)
            sample.update(scheduled_reading)
            if sample["reached"] and sample["comfort_status"] in ("comfortable", "overshoot"):
                sample["crossing_minutes"] = 0
            if sample["quality"] == "partial" and sample["comfort_status"] == "shortfall":
                self._comfort_watches[session.entity_id] = _ComfortWatch(session, sample, late=True)

    async def _async_store_comfort_readings(
        self, readings: list[tuple[_ComfortWatch, dict]], now: datetime,
    ) -> None:
        """Batch same-time assessments. Never recreate reset or imported rows."""
        async with self._preconditioning_learning_mutation_lock:
            changed = False
            for watch, reading in readings:
                session, sample = watch.session, watch.observation
                entity = session.entity_id
                if self._comfort_watches.get(entity) is not watch:
                    continue
                self._cancel_comfort_watch(entity)
                learning = self._data.get("preconditioning_learning", {}).get(entity, {})
                history = preconditioning_observations_for_direction(learning, session.direction)
                if not reading or not any(row is sample for row in history):
                    continue
                elapsed = dt_util.as_utc(now) - dt_util.as_utc(session.target_when)
                if watch.late and timedelta(0) < elapsed <= LATE_WINDOW:
                    sample["crossing_minutes"] = max(1, round(elapsed.total_seconds() / 60))
                elif not watch.late and timedelta(0) <= elapsed < timedelta(minutes=1):
                    sample.update(reading)
                else:
                    continue
                changed = True
            if not changed:
                return
            try:
                with self._projection_save_scope(entities=()):
                    await self._async_save_data()
            except Exception:
                _LOGGER.warning("Could not save scheduled comfort assessments", exc_info=True)
            self._async_write_state()

    async def _async_expire_preconditioning_sessions(
        self, now: datetime, *, timer_owned: Collection[str] = (),
    ) -> None:
        """Close learning sessions whose comfort time has passed."""
        readings = []
        for watch in list(self._comfort_watches.values()):
            if dt_util.as_utc(now) < watch.deadline:
                continue
            if watch.late:
                self._cancel_comfort_watch(watch.session.entity_id)
            else:
                state = self.climate_state(watch.session.temperature_source_entity_id)
                readings.append((watch, self._scheduled_comfort_reading(watch.session, now, state)))
        # Capture the nominal readings together. A device acknowledgement
        # during offset withdrawal can otherwise overwrite its last report.
        expired_sessions = [
            (session, self._scheduled_comfort_reading(
                session, now, self.climate_state(session.temperature_source_entity_id)))
            for session in self._preconditioning_sessions.values()
            if dt_util.as_utc(session.target_when) <= dt_util.as_utc(now)
        ]
        for entity_id in {key.split("|", 1)[0] for key, marker in self._applied_preconditioning_targets.items()
                          if not marker.retired and marker.offset is not None and dt_util.as_utc(marker.target_when) <= dt_util.as_utc(now)}:
            # A later block in this timer scan owns the replacement command.
            await self._async_retire_preconditioning_offset(entity_id, now, restore=entity_id not in timer_owned)
        for session, reading in expired_sessions:
            if self._preconditioning_sessions.get(session.entity_id) is not session:
                continue
            if session.target_kind == "range" and not self._range_session_supported(session):
                self._discard_preconditioning_session(session.entity_id, report=False)
                continue
            current_temperature = self._current_temperature(session.entity_id)
            if current_temperature is None:
                self._discard_preconditioning_session(session.entity_id)
                continue
            quality = (
                "complete"
                if self._preconditioning_session_reached_target(
                    session,
                    current_temperature,
                )
                else "partial"
            )
            await self._async_finish_preconditioning_session(
                session, now, current_temperature, quality=quality, scheduled_reading=reading)
        if readings:
            await self._async_store_comfort_readings(readings, now)

    async def _async_finish_preconditioning_session(
        self, session: _PreconditioningSession, completed_at: datetime,
        observed_temperature: float, *, quality: str, scheduled_reading: dict | None = None,
    ) -> None:
        try:
            await self._async_retire_preconditioning_offset(
                session.entity_id, completed_at, observed_temperature, persist_completion=False)
            async with self._preconditioning_learning_mutation_lock:
                if self._preconditioning_sessions.get(session.entity_id) is not session:
                    return
                await self._async_finish_preconditioning_session_locked(
                    session, completed_at, observed_temperature, quality=quality, scheduled_reading=scheduled_reading)
        finally:
            await self._async_save_completed_preconditioning(session.entity_id)

    async def _async_finish_preconditioning_session_locked(
        self,
        session: _PreconditioningSession,
        completed_at: datetime,
        observed_temperature: float,
        *,
        quality: str,
        scheduled_reading: dict | None = None,
    ) -> None:
        """Persist one useful local learning observation and close the session."""
        if (session.entity_id in self._room_sensor_schedules.entries
                and session.temperature_source_entity_id != self._temperature_source_entity_id(session.entity_id)):
            self._discard_preconditioning_session(session.entity_id, report=False)
            return
        if session.target_kind == "range" and not self._range_session_supported(session):
            self._discard_preconditioning_session(session.entity_id, report=False)
            return
        if session.temperature_only:
            mode = self._current_hvac_mode(session.entity_id)
            if mode == "off" or (mode == "heat" and session.direction == "cool") or (mode == "cool" and session.direction == "heat"):
                self._discard_preconditioning_session(session.entity_id)
                return
        zone = self._data["zones"].get(session.entity_id)
        if zone is None or not self._runtime_preconditioning(session.entity_id, zone)["enabled"]:
            self._discard_preconditioning_session(session.entity_id)
            return
        minutes_observed = max(
            0,
            int(round((dt_util.as_utc(completed_at) - dt_util.as_utc(session.started_at)).total_seconds() / 60)),
        )
        reached = quality == "complete"
        observation: PreconditioningObservation = {
            "entity_id": session.entity_id,
            "mode": session.direction,
            "created_at": completed_at.isoformat(),
            "scheduled_time": session.target_when.isoformat(),
            "start_time": session.started_at.isoformat(),
            "target_temp": session.target_temperature,
            "initial_temp": session.start_temperature,
            "observed_temp": observed_temperature,
            "outdoor_temp_start": session.outdoor_temp_start,
            "outdoor_temp_target": self._outdoor_temperature(
                session.entity_id,
                self._runtime_preconditioning(session.entity_id, self._data["zones"][session.entity_id]),
            ),
            "delta_t": round(max(0.0, self._preconditioning_session_delta(session)), 3),
            "startup_minutes": session.startup_minutes,
            "reached": reached,
            "minutes_to_reach": minutes_observed if reached else None,
            "quality": quality,
        }
        if (
            session.target_kind == "range"
            and session.target_temp_low is not None
            and session.target_temp_high is not None
        ):
            observation["target_temp_low"] = session.target_temp_low
            observation["target_temp_high"] = session.target_temp_high
            observation["target_boundary"] = session.target_boundary
        temperature_source_entity_id = self._temperature_source_entity_id(
            session.entity_id
        )
        if session.entity_id in self._room_sensor_schedules.entries:
            observation["temperature_source_entity_id"] = temperature_source_entity_id
        if self._temperature_source_label(session.entity_id) == "room_sensor":
            observation["temperature_source"] = "room_sensor"
            observation["room_temperature_entity_id"] = temperature_source_entity_id
        if (
            observation["delta_t"] <= self._preconditioning_minimum_delta(session.entity_id)
            or (reached and minutes_observed < 3)
            or (reached and minutes_observed > self._preconditioning_max_lead_minutes(session.entity_id))
        ):
            observation["quality"] = "invalid"
            observation["invalid_reason"] = (
                "delta_too_small" if observation["delta_t"] <= self._preconditioning_minimum_delta(session.entity_id)
                else "duration_too_short" if minutes_observed < 3 else "duration_too_long"
            )

        learning = self._data.setdefault("preconditioning_learning", {})
        zone_learning = learning.setdefault(
            session.entity_id,
            empty_preconditioning_learning_data(),
        )
        direction_learning = zone_learning.setdefault(
            session.direction,
            {"observations": []},
        )
        observations = direction_learning.setdefault("observations", [])
        observations.append(observation)
        direction_learning["observations"] = trim_preconditioning_observations(
            observations,
            self._preconditioning_history_size(session.entity_id),
        )
        stored_sample_count = len(direction_learning["observations"])
        self._begin_comfort_assessment(session, observation, completed_at, scheduled_reading)
        self._discard_preconditioning_session(session.entity_id, report=False)
        completion_staged = self._stage_completed_preconditioning_save(session.entity_id)
        try:
            with self._projection_save_scope():
                await self._async_save_data()
        except BaseException as err:
            # Expiry supplies a scheduled reading (possibly empty). A failed
            # sample write must not interrupt delivery or disarm the next timer.
            if scheduled_reading is not None and isinstance(err, Exception):
                _LOGGER.warning("Could not save expired preconditioning observation for %s",
                                session.entity_id, exc_info=True)
                return
            if completion_staged:
                _LOGGER.warning("Completed preconditioning for %s could not be saved; restart continuity is unavailable", session.entity_id, exc_info=True)
            raise
        self._prepare_runtime_projection(configuration=True)
        self._async_fire_preconditioning_observation_recorded(
            observation,
            stored_sample_count=stored_sample_count,
        )
        self._async_write_state()

    def set_temperature_migration_blocked(self, blocked: bool) -> None:
        """Block or unblock all automatic scheduling for temperature migration."""
        if self._temperature_migration_blocked == blocked:
            return
        self._temperature_migration_blocked = blocked
        if blocked:
            for entity_id in self._data["zones"]:
                self._climate_delivery.cancel(entity_id)
                self._room_sensor_assist_generations[entity_id] = (
                    self._room_sensor_assist_generation(entity_id) + 1
                )
            self._applied_preconditioning_targets.clear()
            self._comfort_assessment_snapshots.clear()
            self._preconditioning_plan_snapshots.clear()
            self._clear_preconditioning_sessions()
            self._clear_preconditioning_replan_listener()
            self._clear_preconditioning_replan_timer()
            self._clear_room_sensor_assist_listener()
            self._clear_room_sensor_assist_timer()
            self._clear_comfort_listener()
            self.async_schedule_next_event()

    async def async_restore_room_sensor_assist_after_temperature_operation(
        self,
        source_unit: str,
        target_unit: str,
        *,
        reason: str,
    ) -> None:
        """Restore assisted climates to their scheduled target, then clear state."""
        entity_ids = sorted(
            set(self._data["zones"])
            | set(self._room_sensor_assist_states)
            | set(self._room_sensor_assist_locks)
            | set(self._room_sensor_assist_limit_notifications)
        )
        for entity_id in entity_ids:
            self._room_sensor_assist_generations[entity_id] = (
                self._room_sensor_assist_generation(entity_id) + 1
            )

            async def restore(assisted_entity_id: str = entity_id) -> None:
                async with self._room_sensor_assist_lock(assisted_entity_id):
                    inflight = self._room_sensor_assist_inflight.pop(
                        assisted_entity_id, None
                    )
                    state = inflight or self._room_sensor_assist_states.get(
                        assisted_entity_id
                    )
                    if inflight is not None:
                        self._room_sensor_assist_states.pop(assisted_entity_id, None)
                    if state is None:
                        await self._async_dismiss_room_sensor_assist_limit_notification(
                            assisted_entity_id
                        )
                        return
                    await self._async_restore_room_sensor_assist_state_after_temperature_operation(
                        state,
                        source_unit,
                        target_unit,
                        reason=reason,
                    )
                    self._room_sensor_assist_generations[assisted_entity_id] = (
                        self._room_sensor_assist_generation(assisted_entity_id) + 1
                    )

            await self._climate_delivery.async_serialize(entity_id, restore)
        self._refresh_room_sensor_assist_listener()

    async def _async_restore_room_sensor_assist_state_after_temperature_operation(
        self,
        state: _RoomSensorAssistState,
        source_unit: str,
        target_unit: str,
        *,
        reason: str,
    ) -> None:
        """Restore one migrated target while holding its entity assist lock."""
        generation = self._room_sensor_assist_generation(state.entity_id)
        context = self._delivery_authority_context(state.entity_id)

        def current():
            return (generation == self._room_sensor_assist_generation(state.entity_id)
                    and context == self._delivery_authority_context(state.entity_id)
                    and not self._is_external_execution(state.entity_id)
                    and not self._pending_external_change_blocks_delivery(state.entity_id))

        try:
            with delivery_guard(current):
                climate_options = (
                    self._room_sensor_assist_scheduled_target_options(
                        state.entity_id, state.weekday, state.start
                    )
                    if state.weekday is not None and state.start is not None
                    else {}
                )
                target = None
                target_low = None
                target_high = None
                if state.target_temp_low is not None and state.target_temp_high is not None:
                    target_low = self.normalize_target_temperature(
                        state.entity_id,
                        absolute_temperature(state.target_temp_low, source_unit, target_unit),
                    )
                    target_high = self.normalize_target_temperature(
                        state.entity_id,
                        absolute_temperature(state.target_temp_high, source_unit, target_unit),
                    )
                    await self._climate_delivery.async_serialize(
                        state.entity_id,
                        lambda: self._climate_manager.async_set_temperature_range(
                            state.entity_id,
                            target_low,
                            target_high,
                            ensure_on=False,
                            **({"temperature_only": True} if self._temperature_only_assist_restore(state) else {}),
                            hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                            **climate_options,
                        ),
                    )
                elif state.target_temperature is not None:
                    target = self.normalize_target_temperature(
                        state.entity_id,
                        absolute_temperature(state.target_temperature, source_unit, target_unit),
                    )
                    await self._climate_delivery.async_serialize(
                        state.entity_id,
                        lambda: self._climate_manager.async_set_temperature(
                            state.entity_id,
                            target,
                            ensure_on=False,
                            **({"temperature_only": True} if self._temperature_only_assist_restore(state) else {}),
                            hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                            **climate_options,
                        ),
                    )
                if not current():
                    return
                self._room_sensor_assist_states.pop(state.entity_id, None)
                await self._async_dismiss_room_sensor_assist_limit_notification(
                    state.entity_id
                )
                if not current():
                    return
                self._async_fire_room_sensor_assist_event(
                    EVENT_TYPE_ROOM_SENSOR_ASSIST_RESTORED,
                    entity_id=state.entity_id,
                    room_temperature_entity_id=state.room_temperature_entity_id,
                    target_temperature=target,
                    applied_temperature=target,
                    target_temp_low=target_low,
                    target_temp_high=target_high,
                    applied_target_temp_low=target_low,
                    applied_target_temp_high=target_high,
                    range_shift=0.0 if target_low is not None else None,
                    room_temperature=self._current_temperature(state.entity_id),
                    climate_temperature=self._climate_current_temperature(state.entity_id),
                    assist_delta=0.0,
                    applied_offset=None if target_low is not None else 0.0,
                    direction=state.direction,
                    hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                    reason=reason,
                )

        except DeliverySuperseded:
            return

    def _preconditioning_session_reached_target(
        self,
        session: _PreconditioningSession,
        temperature: float,
    ) -> bool:
        """Return whether a learning session reached its comfort threshold."""
        minimum_delta = self._preconditioning_minimum_delta(session.entity_id)
        return preconditioning_delta_for_mode(
            session.direction, session.target_temperature, temperature
        ) <= minimum_delta

    def _preconditioning_session_delta(self, session: _PreconditioningSession) -> float:
        """Return initial required temperature movement for one session."""
        return preconditioning_delta_for_mode(
            session.direction, session.target_temperature, session.start_temperature
        )

    def _preconditioning_minimum_delta(self, entity_id: str) -> float:
        """Return the configured target threshold for one zone."""
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            return 0.0
        return self._runtime_preconditioning(entity_id, zone)[
            "minimum_delta_temperature"
        ]

    def _preconditioning_max_lead_minutes(self, entity_id: str) -> int:
        """Return maximum adaptive lead minutes for one zone."""
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            return normalize_preconditioning_data(None)["max_lead_minutes"]
        return self._runtime_preconditioning(entity_id, zone)[
            "max_lead_minutes"
        ]

    def _preconditioning_history_size(self, entity_id: str) -> int:
        """Return learning history size for one zone."""
        zone = self._data["zones"].get(entity_id)
        if zone is None:
            return normalize_preconditioning_data(None)["learning_history_size"]
        return self._runtime_preconditioning(entity_id, zone)[
            "learning_history_size"
        ]

    @callback
    def _discard_preconditioning_session(self, entity_id: str, *, report: bool = True) -> None:
        """Forget one runtime learning session without persisting it."""
        if entity_id not in self._preconditioning_sessions:
            return
        session = self._preconditioning_sessions.pop(entity_id)
        if report:
            self._report_learning_interruption(session)
        self._refresh_preconditioning_listener()

    @callback
    def _report_learning_interruption(self, session: _PreconditioningSession) -> None:
        """Publish only committed observation cancellation decisions."""
        self._learning_transition_keys.pop((session.entity_id, session.direction), None)
        self._async_fire_event("preconditioning_observation_interrupted", {
            "entity_id": session.entity_id, "direction": session.direction,
            "status": "interrupted", "reason": "observation_interrupted",
            "created_at": dt_util.now().isoformat(), "start_time": session.started_at.isoformat(),
            "scheduled_time": session.target_when.isoformat(), "initial_temp": session.start_temperature,
            "target_temp": session.target_temperature,
        })

    @callback
    def _clear_preconditioning_sessions(self, *, report: bool = True) -> None:
        """Forget all runtime learning sessions."""
        sessions = list(self._preconditioning_sessions.values())
        self._preconditioning_sessions.clear()
        self._comfort_watches.clear()
        if report:
            for session in sessions:
                self._report_learning_interruption(session)
        self._refresh_preconditioning_listener()

    def _clear_preconditioning_replan_listener(self) -> None:
        """Stop listening for preconditioning replan state changes."""
        if self._unsub_preconditioning_replan_listener is not None:
            self._unsub_preconditioning_replan_listener()
            self._unsub_preconditioning_replan_listener = None
        self._preconditioning_replan_entities = ()
        self._preconditioning_replan_sources = ()
        self._preconditioning_replan_temperatures = {}

    def _clear_preconditioning_replan_timer(self) -> None:
        """Cancel a pending debounced preconditioning replan."""
        if self._unsub_preconditioning_replan_timer is not None:
            self._unsub_preconditioning_replan_timer()
            self._unsub_preconditioning_replan_timer = None

    async def _async_refresh_room_sensor_assist_from_current_event(
        self,
        entity_id: str,
    ) -> None:
        """Refresh room sensor assist from the active schedule block."""
        self._refresh_control_projection(entity_id)
        current_event = self._room_sensor_assist_target_event(entity_id)
        if current_event is None or (
            current_event.temperature is None
            and (
                current_event.target_temp_low is None
                or current_event.target_temp_high is None
            )
        ):
            _LOGGER.debug(
                "Room Sensor Assist skipped for %s: no active scheduled target",
                entity_id,
            )
            await self._async_clear_room_sensor_assist(
                entity_id,
                restore=True,
                reason="no_active_target",
            )
            return
        await self._async_refresh_room_sensor_assist(
            entity_id,
            target_temperature=current_event.temperature,
            target_temp_low=current_event.target_temp_low,
            target_temp_high=current_event.target_temp_high,
            hvac_mode=current_event.hvac_mode,
            weekday=current_event.weekday,
            start=current_event.start,
            reason="current_schedule",
        )

    def _room_sensor_assist_target_event(self, entity_id: str, *, planned_target=None, planned_target_resolved=False, now: datetime | None = None) -> ClimateEvent | None:
        """Return the current target Room Sensor Assist should follow."""
        now = dt_util.now() if now is None else now
        if self._completed_preconditioning_pending(entity_id, now):
            return None
        completed_target = self._completed_preconditioning_event(entity_id, now)
        if completed_target is not None:
            return completed_target
        if not planned_target_resolved:
            planned_target = self._planned_return.target(entity_id, now)
        if planned_target is not None:
            return planned_target
        session = self._preconditioning_sessions.get(entity_id)
        zone = self._data["zones"].get(entity_id)
        if (
            session is not None and session.target_when > now
            and zone is not None
            and self._preconditioning_session_window_is_valid(
                session, self._schedule_projection.schedule(entity_id),
            )
        ):
            if not self._room_sensor_assist_scheduled_target_exists(
                entity_id,
                session.weekday,
                session.start,
                session.target_temperature if session.target_kind == "scalar" else None,
                session.hvac_mode,
                target_temp_low=session.target_temp_low,
                target_temp_high=session.target_temp_high,
            ):
                pass  # Producer/finalization owns session retirement.
            else:
                applied_preconditioning_event = (
                    self._room_sensor_assist_applied_preconditioning_event(
                        entity_id,
                        session.weekday,
                        session.start,
                        session.target_temperature if session.target_kind == "scalar" else None,
                        session.hvac_mode,
                        target_temp_low=session.target_temp_low,
                        target_temp_high=session.target_temp_high,
                    )
                )
                if applied_preconditioning_event is not None:
                    return applied_preconditioning_event

                return ClimateEvent(
                    entity_id=entity_id,
                    when=session.started_at,
                    temperature=(
                        session.target_temperature
                        if session.target_kind == "scalar"
                        else None
                    ),
                    target_temp_low=session.target_temp_low,
                    target_temp_high=session.target_temp_high,
                    weekday=session.weekday,
                    start=session.start,
                    action=ACTION_SET_TEMPERATURE,
                    hvac_mode=session.hvac_mode,
                    temperature_only=session.temperature_only,
                    **self._room_sensor_assist_scheduled_target_options(
                        entity_id,
                        session.weekday,
                        session.start,
                    ),
                    target_when=session.target_when,
                )

        due_event = self._room_sensor_assist_due_preconditioning_event(entity_id, now)
        if due_event is not None:
            return due_event

        state = self._room_sensor_assist_states.get(entity_id)
        if (
            state is not None
            and (state.target_temperature is not None or state.target_temp_low is not None and state.target_temp_high is not None)
            and state.weekday is not None
            and state.start is not None
            and self._room_sensor_assist_scheduled_target_exists(
                entity_id,
                state.weekday,
                state.start,
                state.target_temperature,
                state.hvac_mode,
                target_temp_low=state.target_temp_low,
                target_temp_high=state.target_temp_high,
            )
        ):
            applied_preconditioning_event = (
                self._room_sensor_assist_applied_preconditioning_event(
                    entity_id,
                    state.weekday,
                    state.start,
                    state.target_temperature,
                    state.hvac_mode,
                    target_temp_low=state.target_temp_low,
                    target_temp_high=state.target_temp_high,
                )
            )
            if applied_preconditioning_event is not None:
                return applied_preconditioning_event

        return self.get_current_event(entity_id, planned_target=planned_target, planned_target_resolved=True, now=now)

    def _room_sensor_assist_applied_preconditioning_event(
        self,
        entity_id: str,
        weekday: str,
        start: str,
        target_temperature: float | None,
        hvac_mode: str | None,
        *,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
    ) -> ClimateEvent | None:
        """Return an already applied early-start event for a Room Assist state."""
        if not self._room_sensor_assist_scheduled_target_exists(
            entity_id,
            weekday,
            start,
            target_temperature,
            hvac_mode,
            target_temp_low=target_temp_low,
            target_temp_high=target_temp_high,
        ):
            return None

        key_prefix = f"{entity_id}|{weekday}|{start}|"
        for key, marker in list(self._applied_preconditioning_targets.items()):
            if not key.startswith(key_prefix):
                continue
            zone = self._data["zones"][entity_id]
            planned_target = self._planned_return.target(entity_id)
            owns_return_marker = planned_target is not None and (
                planned_target.weekday, planned_target.start, planned_target.target_when,
                planned_target.temperature, planned_target.target_temp_low,
                planned_target.target_temp_high, planned_target.hvac_mode,
            ) == (
                weekday, start, marker.target_when, target_temperature,
                target_temp_low, target_temp_high, hvac_mode,
            )
            if not owns_return_marker and not self._preconditioning_window_is_valid(
                entity_id, self._schedule_projection.schedule(entity_id),
                marker.active_from, marker.target_when,
            ):
                continue
            return ClimateEvent(
                entity_id=entity_id,
                when=marker.active_from,
                temperature=target_temperature,
                target_temp_low=target_temp_low,
                target_temp_high=target_temp_high,
                weekday=weekday,
                start=start,
                action=ACTION_SET_TEMPERATURE,
                hvac_mode=hvac_mode,
                temperature_only=self._scheduled_temperature_only(entity_id, weekday, start),
                **self._room_sensor_assist_scheduled_target_options(
                    entity_id,
                    weekday,
                    start,
                ),
                target_when=marker.target_when,
            )

        return None

    def _scheduled_temperature_only(self, entity_id: str, weekday: str, start: str) -> bool:
        block = self._schedule_projection.block(entity_id, weekday, start)
        return bool(block and block.get("temperature_only", False))

    def _room_sensor_assist_scheduled_target_options(self, entity_id: str, weekday: str, start: str) -> dict[str, object]:
        """Read optional climate settings from a prepared block."""
        block = self._schedule_projection.block(entity_id, weekday, start)
        return _event_climate_options(block) if block is not None else {}

    def _room_sensor_assist_due_preconditioning_event(self, entity_id: str, now: datetime) -> ClimateEvent | None:
        """Read a due early target from the maintained per-zone forecast."""
        if self.mode != MODE_AUTO or self._is_zone_override_active(entity_id, now):
            return None
        zone = self._data["zones"].get(entity_id)
        if not zone or not zone["enabled"] or self._is_external_execution(entity_id):
            return None
        event = self._schedule_projection.due(entity_id, now)
        return event if event is not None and self._dependency_delivery_allowed(event) else None

    def _room_sensor_assist_scheduled_target_exists(
        self, entity_id: str, weekday: str, start: str,
        target_temperature: float | None, hvac_mode: str | None, *,
        target_temp_low: float | None = None, target_temp_high: float | None = None,
    ) -> bool:
        """Match a prepared block or Return intent without materialization."""
        planned_target = self._planned_return.target(entity_id)
        if planned_target is not None and (
            planned_target.weekday, planned_target.start, planned_target.hvac_mode
        ) == (weekday, start, hvac_mode):
            if (planned_target.temperature, planned_target.target_temp_low, planned_target.target_temp_high) == (
                target_temperature, target_temp_low, target_temp_high):
                return True
        block = self._schedule_projection.block(entity_id, weekday, start)
        if block is None or block.get("action", ACTION_SET_TEMPERATURE) != ACTION_SET_TEMPERATURE:
            return False
        if target_temp_low is not None and target_temp_high is not None:
            actual = _event_temperature_range(block)
            if actual.get(ATTR_TARGET_TEMP_LOW) is None or actual.get(ATTR_TARGET_TEMP_HIGH) is None:
                return False
            if abs(actual[ATTR_TARGET_TEMP_LOW]-target_temp_low) >= 0.000001 or abs(actual[ATTR_TARGET_TEMP_HIGH]-target_temp_high) >= 0.000001:
                return False
        else:
            actual = _event_temperature(block)
            if actual is None or target_temperature is None or abs(actual-target_temperature) >= 0.000001:
                return False
        mode = block.get("hvac_mode")
        return mode is None or hvac_mode is None or mode == hvac_mode

    def _room_sensor_assist_state_matches_target_event(
        self,
        state: _RoomSensorAssistState | None,
        target_event: ClimateEvent | None,
    ) -> bool:
        """Return whether a runtime assist state belongs to a target event."""
        if state is None or target_event is None:
            return False
        config = self._prepared_preconditioning(state.entity_id)
        # Scalar and fixed-reference policies carry braking identity. A native
        # bidirectional band has no scalar braking policy to invalidate when
        # an unsupported configured level is retained.
        scalar_policy = state.target_temperature is not None or state.range_reference_temperature is not None
        if scalar_policy:
            if (state.braking or {}).get("configured_level", "default") != config.get(LEVEL_KEY, "default"):
                return False
            if state.hysteresis_phase is not None and config.get(LEVEL_KEY, "default") != "default":
                center = state.target_temperature if state.target_temperature is not None else state.range_reference_temperature
                if center is not None and (state.deadband_low != round(center - config["room_sensor_assist_deadband"], 6)
                                           or state.deadband_high != round(center + config["room_sensor_assist_deadband"], 6)):
                    return False
        if state.temperature_only != target_event.temperature_only:
            return False
        if state.weekday != target_event.weekday or state.start != target_event.start:
            return False
        if target_event.temperature is not None:
            return (
                state.target_temperature is not None
                and abs(state.target_temperature - target_event.temperature) < 0.000001
            )
        return (
            target_event.target_temp_low is not None
            and target_event.target_temp_high is not None
            and state.target_temp_low is not None
            and state.target_temp_high is not None
            and abs(state.target_temp_low - target_event.target_temp_low) < 0.000001
            and abs(state.target_temp_high - target_event.target_temp_high) < 0.000001
        )

    def room_sensor_assist_owned_state_change_fields(
        self,
        entity_id: str,
        new_state: object,
    ) -> set[str]:
        """Return control fields that match the active Room Sensor Assist intent."""
        entity_id = self.owner_for_entity(entity_id)
        context = getattr(new_state, "context", None)
        if context is not None and (
            getattr(context, "user_id", None) is not None
            or getattr(context, "parent_id", None) is not None
        ):
            return set()

        assist_state = self._room_sensor_assist_inflight.get(
            entity_id
        ) or self._room_sensor_assist_states.get(entity_id)
        if assist_state is None or not self._room_sensor_assist_state_matches_target_event(
            assist_state,
            self._room_sensor_assist_target_event(entity_id),
        ):
            return set()

        attributes = getattr(new_state, "attributes", {})
        owned: set[str] = set()
        if (
            assist_state.applied_temperature is not None
            and self._climate_manager._target_values_match(
                entity_id,
                attributes.get(ATTR_TEMPERATURE),
                assist_state.applied_temperature,
            )
        ):
            owned.add(ATTR_TEMPERATURE)

        range_fields = (
            (ATTR_TARGET_TEMP_LOW, assist_state.applied_target_temp_low),
            (ATTR_TARGET_TEMP_HIGH, assist_state.applied_target_temp_high),
        )
        for field, expected in range_fields:
            if expected is None:
                continue
            if self._climate_manager._target_values_match(
                entity_id,
                attributes.get(field),
                expected,
            ):
                owned.add(field)

        return owned

    def _room_sensor_assist_status(self, entity_id: str) -> dict[str, object]:
        """Return a user-facing Room Sensor Assist runtime snapshot."""
        zone = self._data["zones"].get(entity_id)
        config = self._runtime_preconditioning(entity_id, zone)
        room_entity_id = config.get("room_temperature_entity_id")
        target_step_available = self.get_temperature_step(entity_id) is not None
        target_event = self.get_active_target_event(entity_id)
        temperature_only = None
        if self._observation_values is not None:
            # Mode previews share the resolved target, but still check the
            # same delivery eligibility and ownership as unscoped reads.
            preview_event = self._resolve_authoritative_delivery_event(
                entity_id, fallback_target=target_event,
            )
            temperature_only = preview_event is not None and preview_event.temperature_only
        stored_runtime_state = self._room_sensor_assist_states.get(entity_id)
        runtime_state = (
            stored_runtime_state
            if target_step_available and self._room_sensor_assist_state_matches_target_event(
                stored_runtime_state,
                target_event,
            )
            else None
        )
        target_temperature = (
            target_event.temperature
            if target_event is not None and target_event.temperature is not None
            else None
        )
        hvac_mode = target_event.hvac_mode if target_event is not None else None
        target_temp_low = target_event.target_temp_low if target_event is not None else None
        target_temp_high = target_event.target_temp_high if target_event is not None else None
        range_target = target_temp_low is not None and target_temp_high is not None
        range_mode_supported = not range_target or self._range_thermal_mode_supported(entity_id, hvac_mode, temperature_only=temperature_only)
        range_mode = self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only) if range_target else None
        range_reference = selected_range_boundary(zone or {}, range_mode) if range_target else None
        if range_target and runtime_state is not None:
            reference_temperature = (target_temp_low if range_reference == "low" else target_temp_high) if range_reference else None
            if (runtime_state.room_temperature_entity_id != room_entity_id
                    or (runtime_state.effective_hvac_mode or runtime_state.hvac_mode) != range_mode
                    or runtime_state.range_reference_temperature != reference_temperature
                    or (runtime_state.hysteresis_phase is not None and config["room_sensor_assist_deadband"] <= 0)):
                runtime_state = None
        if not range_mode_supported:
            runtime_state = None
        single_target_supported = (
            not range_target
            and self._room_sensor_assist_supports_single_target(
                entity_id,
                hvac_mode,
            )
        )
        room_temperature = (
            self._external_temperature(entity_id, room_entity_id)
            if room_entity_id
            else None
        )
        climate_temperature = self._climate_current_temperature(entity_id)
        climate_target_temperature = self._climate_target_temperature(entity_id)
        climate_target_range = self._climate_target_range(entity_id)
        direction = (
            self._room_sensor_assist_range_direction(
                config,
                target_temp_low,
                target_temp_high,
                room_temperature,
            )
            if range_target and range_mode_supported and room_temperature is not None
            else self._room_sensor_assist_direction(
                entity_id, config, target_temperature, hvac_mode, temperature_only=temperature_only,
            )
            if (
                target_step_available
                and single_target_supported
                and target_temperature is not None
            )
            else None
        )
        candidate_temperature: float | None = None
        calculated_low: float | None = None
        calculated_high: float | None = None
        assist_delta = 0.0
        calculated_offset = 0.0
        calculated_range_shift: float | None = None
        hysteresis_phase = None
        hysteresis_target = None
        deadband_low = None
        deadband_high = None
        hysteresis_mode = None
        if (
            config["room_sensor_assist_enabled"]
            and range_mode_supported
            and target_step_available
            and room_temperature is not None
            and climate_temperature is not None
        ):
            if range_target:
                range_result = self._room_sensor_assist_range_target(
                    entity_id,
                    config,
                    target_temp_low,
                    target_temp_high,
                    room_temperature,
                    climate_temperature,
                    holding_state=runtime_state,
                    hvac_mode=hvac_mode,
                    weekday=target_event.weekday if target_event else None,
                    start=target_event.start if target_event else None,
                    temperature_only=temperature_only,
                )
                if range_result.scalar_result is not None:
                    direction = range_mode
                    scalar_result = range_result.scalar_result
                    # Preview never advances a committed hysteresis phase.
                    phase_state = runtime_state if runtime_state is not None else scalar_result
                    hysteresis_phase = phase_state.hysteresis_phase
                    hysteresis_target = phase_state.hysteresis_target
                    deadband_low = phase_state.deadband_low
                    deadband_high = phase_state.deadband_high
                calculated_low = range_result.applied_low
                calculated_high = range_result.applied_high
                assist_delta = range_result.assist_delta
                calculated_range_shift = range_result.range_shift
            elif single_target_supported and target_temperature is not None and direction:
                (
                    hysteresis_phase,
                    hysteresis_target,
                    deadband_low,
                    deadband_high,
                    hysteresis_mode,
                ) = self._room_sensor_assist_hysteresis(
                    entity_id,
                    config,
                    target_temperature,
                    room_temperature,
                    hvac_mode,
                    room_entity_id,
                    target_event.weekday if target_event is not None else None,
                    target_event.start if target_event is not None else None,
                    runtime_state,
                    temperature_only=temperature_only,
                )
                committed_hysteresis_matches = (
                    self._room_sensor_assist_hysteresis_state_matches(
                        runtime_state,
                        config=config,
                        target_temperature=target_temperature,
                        fixed_mode=hysteresis_mode,
                        room_temperature_entity_id=room_entity_id,
                        weekday=(
                            target_event.weekday
                            if target_event is not None
                            else None
                        ),
                        start=(
                            target_event.start if target_event is not None else None
                        ),
                    )
                    and runtime_state is not None
                )
                if committed_hysteresis_matches and runtime_state is not None:
                    # Until the debounced refresh commits a transition, all
                    # status calculations stay anchored to the applied phase.
                    hysteresis_phase = runtime_state.hysteresis_phase
                    hysteresis_target = runtime_state.hysteresis_target
                    deadband_low = runtime_state.deadband_low
                    deadband_high = runtime_state.deadband_high
                elif runtime_state is not None and (
                    runtime_state.hysteresis_phase is not None
                    or hysteresis_phase is not None
                ):
                    # A changed effective mode or zero/non-zero deadband path
                    # makes the previous applied phase stale. Do not combine
                    # its target with a newly calculated phase before refresh.
                    runtime_state = None
                target_result = self._room_sensor_assist_target(
                    entity_id,
                    config,
                    direction,
                    target_temperature,
                    room_temperature,
                    climate_temperature,
                    fixed_direction=self._room_sensor_assist_uses_fixed_direction(
                        entity_id, hvac_mode, temperature_only=temperature_only,
                    ),
                    hysteresis_phase=hysteresis_phase,
                    hysteresis_target=hysteresis_target,
                    deadband_low=deadband_low,
                    deadband_high=deadband_high,
                )
                candidate_temperature = target_result.applied_temperature
                assist_delta = target_result.assist_delta
                calculated_offset = target_result.applied_offset

        if not zone or not zone["enabled"]:
            status = "unavailable"
        elif not room_entity_id:
            status = "not_configured"
        elif not config["room_sensor_assist_enabled"]:
            status = "disabled"
        elif not target_step_available:
            status = "unavailable"
        elif not range_mode_supported:
            status = "unavailable"
        elif not range_target and not single_target_supported:
            status = "unavailable"
        elif self.mode != MODE_AUTO or self._is_zone_override_active(
            entity_id, self._observation_at if self._observation_values is not None else dt_util.now()
        ):
            status = "blocked"
        elif target_temperature is None and not range_target:
            status = "idle"
        elif runtime_state is not None and (
            assist_delta == 0 or runtime_state.scheduled_target_guard is not None
        ):
            status = "holding"
        elif runtime_state is not None:
            status = "assisting"
        elif candidate_temperature is not None or calculated_low is not None:
            status = "ready"
        else:
            status = "idle"

        if range_target:
            visible_applied_offset = None
        elif runtime_state is not None and climate_temperature is not None:
            visible_applied_offset = round(
                runtime_state.applied_temperature - climate_temperature,
                3,
            )
        elif runtime_state is not None:
            visible_applied_offset = runtime_state.applied_offset
        else:
            visible_applied_offset = calculated_offset

        status_data = {
            "status": status,
            "reason": (
                self._range_unsupported_reason(entity_id, hvac_mode, temperature_only=temperature_only)
                if config["room_sensor_assist_enabled"] and not range_mode_supported
                else "missing_target_step"
                if config["room_sensor_assist_enabled"] and not target_step_available
                else "unsupported_temperature_range"
                if (
                    config["room_sensor_assist_enabled"]
                    and not range_target
                    and not single_target_supported
                )
                else None
            ),
            "enabled": config["room_sensor_assist_enabled"],
            "configured": bool(room_entity_id),
            "room_temperature_entity_id": room_entity_id,
            "target_temperature": target_temperature,
            "applied_temperature": (
                runtime_state.applied_temperature
                if runtime_state is not None
                else None
            ),
            "climate_target_temperature": climate_target_temperature,
            "room_temperature": room_temperature,
            "climate_temperature": climate_temperature,
            "assist_delta": assist_delta,
            "applied_offset": visible_applied_offset,
            "direction": direction,
            "limited_by": runtime_state.limited_by if runtime_state is not None else None,
            "limit_temperature": (
                runtime_state.limit_temperature if runtime_state is not None else None
            ),
            "requested_temperature": (
                runtime_state.requested_temperature if runtime_state is not None else None
            ),
            "calculated_temperature": (
                runtime_state.calculated_temperature if runtime_state is not None else None
            ),
            "scheduled_target_guard": (
                runtime_state.scheduled_target_guard if runtime_state is not None else None
            ),
            "hysteresis_phase": hysteresis_phase,
            "hysteresis_target": hysteresis_target,
            "deadband_low": deadband_low,
            "deadband_high": deadband_high,
            "hvac_mode": hvac_mode,
            "weekday": target_event.weekday if target_event is not None else None,
            "start": target_event.start if target_event is not None else None,
            "active_from": (
                target_event.when.isoformat() if target_event is not None else None
            ),
            "target_when": (
                target_event.target_when.isoformat()
                if target_event is not None and target_event.target_when is not None
                else None
            ),
        }
        offset = self._accepted_preconditioning_offset(entity_id)
        if offset is not None:
            status_data["preconditioning_offset"] = offset
        if (
            not range_target
            and runtime_state is not None
            and runtime_state.pre_step_temperature is not None
            and runtime_state.target_temp_step is not None
        ):
            status_data.update(
                {
                    "pre_step_temperature": runtime_state.pre_step_temperature,
                    "target_temp_step": runtime_state.target_temp_step,
                }
            )
        if range_target:
            status_data.update(
                {
                    "target_temp_low": target_temp_low,
                    "target_boundary": range_reference,
                    "effective_hvac_mode": range_mode,
                    "target_temp_high": target_temp_high,
                    "applied_target_temp_low": (
                        runtime_state.applied_target_temp_low
                        if runtime_state is not None
                        else None
                    ),
                    "applied_target_temp_high": (
                        runtime_state.applied_target_temp_high
                        if runtime_state is not None
                        else None
                    ),
                    "climate_target_temp_low": (
                        climate_target_range[0]
                        if climate_target_range is not None
                        else None
                    ),
                    "climate_target_temp_high": (
                        climate_target_range[1]
                        if climate_target_range is not None
                        else None
                    ),
                    "range_shift": (
                        runtime_state.range_shift
                        if runtime_state is not None
                        else calculated_range_shift
                    ),
                    "requested_target_temp_low": (
                        runtime_state.requested_target_temp_low
                        if runtime_state is not None
                        else None
                    ),
                    "requested_target_temp_high": (
                        runtime_state.requested_target_temp_high
                        if runtime_state is not None
                        else None
                    ),
                }
            )
        schedule = config.get("room_sensor_schedule")
        if schedule is not None:
            entry = self._room_sensor_schedules.entries.get(entity_id)
            resolution = self._room_sensor_schedules.resolve(
                entity_id, self._observation_at or dt_util.now()) if entry else None
            status_data["room_sensor_schedule"] = {
                "enabled": schedule["enabled"],
                "effective_source": resolution.source if resolution else room_entity_id,
                "next_change": resolution.next_change.isoformat() if resolution and resolution.next_change else None,
                "next_source": resolution.next_source if resolution else None,
            }
            if entry:
                authority = bool(zone and zone.get("enabled") and self.mode == MODE_AUTO
                    and not self._stopped and not self._temperature_migration_blocked
                    and not self._is_external_execution(entity_id)
                    and not self._is_zone_override_active(entity_id, self._observation_at or dt_util.now()))
                if not room_entity_id:
                    status_data["configured"] = True
                if not authority:
                    if zone and zone.get("enabled"):
                        status_data["status"] = "blocked"
                elif not room_entity_id:
                    status_data.update(status="idle", reason="native_reference")
                elif room_temperature is None:
                    status_data.update(status="unavailable", reason="room_sensor_unavailable")
        braking_target = (target_temp_low if range_reference == "low" else target_temp_high) if range_reference else target_temperature
        braking_mode = range_mode if range_reference else self._room_sensor_assist_fixed_direction_mode(
            entity_id, hvac_mode, temperature_only=temperature_only)
        braking_reason = (
            "disabled" if not config["room_sensor_assist_enabled"] else
            "native_reference" if status_data.get("reason") == "native_reference" else
            "missing_target" if braking_target is None else
            "blocked" if status_data["status"] == "blocked" else
            "room_sensor_unavailable" if room_temperature is None else
            "climate_temperature_unavailable" if climate_temperature is None else None)
        status_data["braking"] = (
            dict(runtime_state.braking)
            if runtime_state is not None and runtime_state.braking is not None and braking_reason is None
            else braking_policy(config, braking_mode, braking_target, self.get_temperature_step(entity_id),
                                reason=braking_reason)
        )
        status_data["minimum_margin"] = (
            dict(runtime_state.minimum_margin)
            if (runtime_state is not None and runtime_state.minimum_margin is not None
                and config["room_sensor_assist_enabled"]
                and room_temperature is not None and climate_temperature is not None
                and status_data["status"] in ("assisting", "holding"))
            else margin_status(config)
        )
        # A complete native band is a target even though scalar braking has
        # no reference for it. Preserve its accepted unsupported-mode explanation.
        target_limit_reason = (
            "disabled" if not config["room_sensor_assist_enabled"] else
            "native_reference" if status_data.get("reason") == "native_reference" else
            "missing_target" if target_temperature is None and (target_temp_low is None or target_temp_high is None) else
            "blocked" if status_data["status"] == "blocked" else
            "room_sensor_unavailable" if room_temperature is None else
            "climate_temperature_unavailable" if climate_temperature is None else None)
        status_data["target_limit"] = (deepcopy(runtime_state.target_limit)
            if runtime_state is not None and runtime_state.target_limit is not None and target_limit_reason is None
            else {"enabled": config.get("room_sensor_assist_target_limit_enabled", False),
                  "applicable": target_limit_reason is None and braking_mode in ("heat", "cool"),
                  "active": False, "reason": target_limit_reason or ("awaiting_delivery" if braking_mode in ("heat", "cool") else "unsupported_mode"),
                  "direction": braking_mode, "boundary": None, "requested_target": None,
                  "applied_target": None, "absorbed_extra": 0.0})
        # Display the accepted control intent, never a newly calculated preview.
        # The shared projection validates delivery ownership even when Climate
        # Supply is disabled; its unknown result must remain unknown in the UI.
        control_intent = self.get_shared_demand_room_assist(entity_id)
        status_data["equipment_shutdown"] = self._equipment_shutdown.status(entity_id, config, target_event)
        status_data["control_intent"] = {
            key: control_intent[key]
            for key in ("active", "valid", "demand", "direction", "source", "thresholds")
            if key in control_intent
        }
        if (control_intent["valid"] and runtime_state is not None
                and runtime_state.reference_setpoint is not None):
            status_data["reference_setpoint"] = dict(runtime_state.reference_setpoint)
        return status_data

    def _room_sensor_assist_lock(self, entity_id: str) -> asyncio.Lock:
        """Return the per-climate lock that serializes Room Assist services."""
        return self._room_sensor_assist_locks.setdefault(entity_id, asyncio.Lock())

    def _zone_override_lock(self, entity_id: str) -> _ReentrantAsyncLock:
        """Return the per-zone lock that serializes pause and resume services."""
        return self._zone_override_locks.setdefault(entity_id, _ReentrantAsyncLock())

    @asynccontextmanager
    async def _profile_zone_mutation_scope(
        self, entity_ids: set[str]
    ) -> AsyncIterator[None]:
        """Lock only affected zones after the global Profile mutation lock."""
        locks = [
            self._zone_override_lock(entity_id)
            for entity_id in sorted(entity_ids)
        ]
        acquired: list[_ReentrantAsyncLock] = []
        try:
            for lock in locks:
                await lock.acquire()
                acquired.append(lock)
            yield
        finally:
            for lock in reversed(acquired):
                lock.release()

    async def _async_finish_profile_work_before_cancellation(
        self,
        work: Awaitable[None],
    ) -> bool:
        """Finish one serialized Profile transition before propagating cancellation."""
        task = asyncio.create_task(work)
        try:
            await asyncio.shield(task)
            return False
        except asyncio.CancelledError:
            await task
            return True

    async def _async_update_room_sensor_assist_limit_notification(
        self,
        state: _RoomSensorAssistState,
    ) -> None:
        """Synchronize one event-driven persistent target-limit notification."""
        current_fingerprint = self._room_sensor_assist_limit_notifications.get(
            state.entity_id
        )
        if state.limited_by is None:
            if current_fingerprint is None:
                return
            if await async_dismiss_room_assist_limit_notification(
                self._hass, state.entity_id
            ):
                self._room_sensor_assist_limit_notifications.pop(state.entity_id, None)
            return

        fingerprint = (
            state.limited_by,
            state.weekday,
            state.start,
            "range" if state.target_temp_low is not None else "scalar",
            state.target_temperature,
            state.target_temp_low,
            state.target_temp_high,
            state.requested_temperature,
            state.requested_target_temp_low,
            state.requested_target_temp_high,
            state.applied_temperature,
            state.applied_target_temp_low,
            state.applied_target_temp_high,
            state.limit_temperature,
        )
        if current_fingerprint == fingerprint:
            return
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(state.entity_id) if unit_getter else CELSIUS
        if (
            state.requested_target_temp_low is not None
            and state.requested_target_temp_high is not None
            and state.applied_target_temp_low is not None
            and state.applied_target_temp_high is not None
        ):
            requested = (
                f"{state.requested_target_temp_low:g}–"
                f"{state.requested_target_temp_high:g} {unit}"
            )
            applied = (
                f"{state.applied_target_temp_low:g}–"
                f"{state.applied_target_temp_high:g} {unit}"
            )
        else:
            requested_value = state.requested_temperature
            applied_value = state.applied_temperature
            if requested_value is None or applied_value is None:
                return
            requested = f"{requested_value:g} {unit}"
            applied = f"{applied_value:g} {unit}"
        if state.limit_temperature is None:
            return
        limit = f"{state.limit_temperature:g} {unit}"
        if await async_notify_room_assist_limit(
            self._hass,
            state.entity_id,
            state.limited_by,
            requested=requested,
            applied=applied,
            limit=limit,
        ):
            self._room_sensor_assist_limit_notifications[state.entity_id] = fingerprint
            self._room_sensor_assist_notification_cleanup_done.add(state.entity_id)

    async def _async_dismiss_room_sensor_assist_limit_notification(
        self,
        entity_id: str,
    ) -> None:
        """Dismiss a tracked target-limit notification after Room Assist clears."""
        if entity_id not in self._room_sensor_assist_limit_notifications:
            return
        if await async_dismiss_room_assist_limit_notification(self._hass, entity_id):
            self._room_sensor_assist_limit_notifications.pop(entity_id, None)
            self._room_sensor_assist_notification_cleanup_done.add(entity_id)

    def _room_sensor_assist_generation(self, entity_id: str) -> int:
        """Return the current invalidation generation for one climate."""
        return self._room_sensor_assist_generations.get(entity_id, 0)

    def _temperature_only_assist_restore(self, state: _RoomSensorAssistState) -> bool:
        """Never replay a captured mode after mode ownership was relinquished."""
        current = self._current_schedule_event(state.entity_id, dt_util.now())
        return state.temperature_only or (current is not None and current.temperature_only)

    def _temperature_only_target(self, entity_id: str) -> bool:
        """Resolve mode ownership at the serialized delivery boundary."""
        event = self._resolve_authoritative_delivery_event(entity_id)
        return event is not None and event.temperature_only

    def _room_sensor_assist_request_is_authoritative(
        self,
        entity_id: str,
        *,
        target_temperature: float | None,
        target_temp_low: float | None,
        target_temp_high: float | None,
        hvac_mode: str | None,
        weekday: str | None,
        start: str | None,
    ) -> bool:
        """Return whether a queued refresh still describes the active target."""
        if self._pending_external_change_blocks_delivery(entity_id):
            return False
        if self._projection_authority_entities(entity_id) & self._projection_pending_entities.keys():
            return False
        if not self._schedule_projection.capabilities_current(entity_id):
            self._request_projection_capability_refresh(entity_id)
            return False
        self._refresh_control_projection(entity_id)
        if not self._planned_return.control_ready(entity_id, dt_util.now()):
            return False
        zone = self._data["zones"].get(entity_id)
        if (
            zone is None
            or not zone["enabled"]
            or self.mode != MODE_AUTO
            or self._stopped
            or self._temperature_migration_blocked
            or self._is_zone_override_active(entity_id, dt_util.now())
        ):
            return False
        event = self._room_sensor_assist_target_event(entity_id)
        if (
            event is None
            # Only the scheduler may start a forecast. Recheck under the
            # delivery lock so queued sensor updates follow committed starts.
            or (event.target_when is not None and not self._is_applied_preconditioning_event(event))
            or event.weekday != weekday
            or event.start != start
            or event.hvac_mode != hvac_mode
        ):
            return False
        if target_temperature is not None:
            return (
                event.temperature is not None
                and abs(event.temperature - target_temperature) < 0.000001
                and event.target_temp_low is None
                and event.target_temp_high is None
            )
        return (
            target_temp_low is not None
            and target_temp_high is not None
            and event.target_temp_low is not None
            and event.target_temp_high is not None
            and abs(event.target_temp_low - target_temp_low) < 0.000001
            and abs(event.target_temp_high - target_temp_high) < 0.000001
        )

    async def _async_refresh_room_sensor_assist(
        self,
        entity_id: str,
        *,
        target_temperature: float | None,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        hvac_mode: str | None,
        weekday: str | None = None,
        start: str | None = None,
        reason: str,
        force_apply: bool = False,
        restore_on_skip: bool = True,
        climate_options: dict[str, object] | None = None,
        delivery_event: ClimateEvent | None = None,
    ) -> _RoomSensorAssistRefreshResult:
        """Serialize and revalidate one queued Room Assist refresh."""
        generation = self._room_sensor_assist_generation(entity_id)
        result: _RoomSensorAssistRefreshResult = "superseded"
        use_delivery_event = delivery_event is not None and delivery_guard_active()
        temperature_only = (delivery_event.temperature_only if use_delivery_event
                            else self._temperature_only_target(entity_id))

        def request_is_authoritative() -> bool:
            if use_delivery_event:
                # The enclosing delivery guard owns this freshly resolved event.
                # Its first early target has no committed Room Assist session yet.
                zone = self._data["zones"].get(entity_id)
                return bool(zone and zone["enabled"] and self.mode == MODE_AUTO
                            and not self._stopped and not self._temperature_migration_blocked
                            and not self._is_zone_override_active(entity_id, dt_util.now()))
            return self._room_sensor_assist_request_is_authoritative(
                entity_id, target_temperature=target_temperature,
                target_temp_low=target_temp_low, target_temp_high=target_temp_high,
                hvac_mode=hvac_mode, weekday=weekday, start=start,
            )

        async def refresh() -> None:
            nonlocal result
            async with self._room_sensor_assist_lock(entity_id):
                target_accepted = False
                if generation != self._room_sensor_assist_generation(entity_id):
                    return
                if force_apply:
                    self._room_sensor_assist_suppressed.discard(entity_id)
                    self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
                elif entity_id in self._room_sensor_assist_suppressed:
                    return
                check_delivery()
                if not request_is_authoritative():
                    # A valid base delivery can be inapplicable to assistance
                    # (for example a Boost). Its enclosing guard decides whether
                    # fallback still owns the climate.
                    check_delivery()
                    result = "not_applicable"
                    return
                config = self._prepared_preconditioning(entity_id)
                room_id = config.get("room_temperature_entity_id")
                reading = (self._external_temperature(entity_id, room_id) if room_id else None,
                           self._climate_current_temperature(entity_id))
                initial_mode = self._current_hvac_mode(entity_id)
                expected_mode = (self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only)
                                 if target_temp_low is not None and target_temp_high is not None
                                 else self._room_sensor_assist_effective_hvac_mode(entity_id, hvac_mode, temperature_only=temperature_only))

                def authority_current() -> bool:
                    return (
                        generation == self._room_sensor_assist_generation(entity_id)
                        and request_is_authoritative()
                        and (entity_id not in self._room_sensor_schedules.entries
                             or room_id == self._prepared_preconditioning(entity_id).get("room_temperature_entity_id")))

                def readings_current() -> bool:
                    return reading == (
                        self._external_temperature(entity_id, room_id) if room_id else None,
                        self._climate_current_temperature(entity_id))

                def still_current() -> bool:
                    return (
                        authority_current()
                        and (target_accepted or readings_current())
                        and self._current_hvac_mode(entity_id) in (initial_mode, expected_mode))

                def on_target_accepted() -> None:
                    nonlocal target_accepted
                    # New readings must not erase a fully accepted target. The
                    # next debounced refresh evaluates them under current control.
                    target_accepted = True

                with delivery_guard(still_current):
                    if delivery_event is not None:
                        self._preconditioning_offset_calculations[entity_id] = delivery_event
                    try:
                        result = await self._async_refresh_room_sensor_assist_locked(
                            entity_id,
                            target_temperature=target_temperature,
                            target_temp_low=target_temp_low,
                            target_temp_high=target_temp_high,
                            hvac_mode=hvac_mode,
                            weekday=weekday,
                            start=start,
                            reason=reason,
                            force_apply=force_apply,
                            restore_on_skip=restore_on_skip,
                            climate_options=climate_options,
                            temperature_only=temperature_only,
                            on_target_accepted=on_target_accepted,
                        )
                    finally:
                        self._preconditioning_offset_calculations.pop(entity_id, None)

        # Always acquire delivery before the Room Assist lock. The coordinator
        # treats calls made by its current owner as reentrant, so schedule
        # delivery and listener refreshes share one physical-call boundary
        # without lock inversion.
        try:
            await self._climate_delivery.async_serialize(entity_id, refresh)
        except DeliverySuperseded:
            self._room_sensor_assist_inflight.pop(entity_id, None)
            return "superseded"
        return result

    async def _async_refresh_room_sensor_assist_locked(
        self,
        entity_id: str,
        *,
        target_temperature: float | None,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        hvac_mode: str | None,
        weekday: str | None = None,
        start: str | None = None,
        reason: str,
        force_apply: bool = False,
        restore_on_skip: bool = True,
        climate_options: dict[str, object] | None = None,
        temperature_only: bool | None = None,
        on_target_accepted: Callable[[], None],
    ) -> _RoomSensorAssistRefreshResult:
        """Apply a dynamic target while holding the entity Room Assist lock."""
        temperature_only = (self._temperature_only_target(entity_id)
                            if temperature_only is None else temperature_only)
        if (target_temp_low is not None and target_temp_high is not None
                and not self._range_thermal_mode_supported(entity_id, hvac_mode, temperature_only=temperature_only)):
            previous = self._room_sensor_assist_inflight.get(entity_id) or self._room_sensor_assist_states.get(entity_id)
            authoritative = self._room_sensor_assist_target_event(entity_id)
            restore_current = self._room_sensor_assist_state_matches_target_event(previous, authoritative)
            await self._async_clear_room_sensor_assist_locked(
                entity_id, restore=False, reason="unsupported_range_mode"
            )
            supports_mode = getattr(self._climate_manager, "supports_range_in_mode", None)
            if (restore_on_skip and restore_current and callable(supports_mode)
                    and supports_mode(entity_id, self._current_hvac_mode(entity_id))
                    and self._climate_target_range(entity_id) != (target_temp_low, target_temp_high)):
                # Remove a former band's shift using today's authoritative
                # target; never replay the former state's HVAC mode or target.
                await self._climate_manager.async_set_temperature_range(
                    entity_id, target_temp_low, target_temp_high,
                    ensure_on=False, temperature_only=True,
                )
            return "not_applicable"
        if temperature_only and self._current_hvac_mode(entity_id) == "off":
            await self._async_clear_room_sensor_assist_locked(
                entity_id, restore=False, reason="temperature_only_off"
            )
            return "not_applicable"
        if temperature_only:
            hvac_mode = None
        zone = self._data["zones"].get(entity_id)
        if zone is None or not zone["enabled"]:
            _LOGGER.debug("Room Sensor Assist skipped for %s: zone unavailable", entity_id)
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="zone_unavailable",
            )
            return "not_applicable"
        if self.mode != MODE_AUTO or self._is_zone_override_active(entity_id, dt_util.now()):
            _LOGGER.debug("Room Sensor Assist skipped for %s: scheduler not auto", entity_id)
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="not_auto",
            )
            return "not_applicable"

        config = self._runtime_preconditioning(entity_id, zone)
        room_entity_id = config.get("room_temperature_entity_id")
        if (
            not config["room_sensor_assist_enabled"]
            or not room_entity_id
        ):
            _LOGGER.debug("Room Sensor Assist skipped for %s: assist disabled", entity_id)
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="assist_disabled",
            )
            return "not_applicable"

        if self.get_temperature_step(entity_id) is None:
            _LOGGER.debug(
                "Room Sensor Assist skipped for %s: climate has no valid target_temp_step",
                entity_id,
            )
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="missing_target_step",
            )
            return "not_applicable"

        if target_temp_low is not None and target_temp_high is not None:
            return await self._async_refresh_room_sensor_assist_range(
                entity_id,
                config=config,
                room_entity_id=room_entity_id,
                target_temp_low=target_temp_low,
                target_temp_high=target_temp_high,
                hvac_mode=hvac_mode,
                weekday=weekday,
                start=start,
                reason=reason,
                force_apply=force_apply,
                restore_on_skip=restore_on_skip,
                climate_options=climate_options,
                temperature_only=temperature_only,
                on_target_accepted=on_target_accepted,
            )

        if target_temperature is None:
            await self._async_clear_room_sensor_assist_locked(
                entity_id, restore=restore_on_skip, reason="missing_target"
            )
            return "not_applicable"

        single_target_supported = self._room_sensor_assist_supports_single_target(
            entity_id, hvac_mode,
        )
        if (not single_target_supported and not restore_on_skip
                and not temperature_only and self._current_hvac_mode(entity_id) == "off"):
            # Initial block delivery may turn on a scalar climate whose target
            # feature is hidden while Off. Use the same transport validation as
            # the base delivery rather than sending a preliminary setpoint.
            try:
                self._climate_manager.validate_temperature_target(
                    entity_id, range_target=False, hvac_mode=hvac_mode, ensure_on=True,
                )
            except ValueError:
                pass
            else:
                single_target_supported = True
        if not single_target_supported:
            _LOGGER.debug(
                "Room Sensor Assist skipped for %s: effective mode requires a "
                "temperature range",
                entity_id,
            )
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=False,
                reason="unsupported_temperature_range",
            )
            return "not_applicable"

        direction = self._room_sensor_assist_direction(
            entity_id,
            config,
            target_temperature,
            hvac_mode,
            temperature_only=temperature_only,
        )
        if direction is None:
            _LOGGER.debug("Room Sensor Assist skipped for %s: unsupported mode", entity_id)
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="unsupported_mode",
            )
            return "not_applicable"

        room_temperature = self._external_temperature(entity_id, room_entity_id)
        climate_temperature = self._climate_current_temperature(entity_id)
        shutdown_native_missing = (climate_temperature is None and room_temperature is not None
            and self._equipment_shutdown.reason(entity_id, config, hvac_mode, temperature_only) is None)
        if shutdown_native_missing:
            climate_temperature = room_temperature
        if room_temperature is None or climate_temperature is None:
            _LOGGER.debug(
                "Room Sensor Assist skipped for %s: missing temperature "
                "(room=%s, climate=%s)",
                entity_id,
                room_temperature,
                climate_temperature,
            )
            await self._async_clear_room_sensor_assist_locked(
                entity_id,
                restore=restore_on_skip,
                reason="missing_temperature",
            )
            return "not_applicable"

        current_state = self._room_sensor_assist_states.get(entity_id)
        (
            hysteresis_phase,
            hysteresis_target,
            deadband_low,
            deadband_high,
            hysteresis_mode,
        ) = self._room_sensor_assist_hysteresis(
            entity_id,
            config,
            target_temperature,
            room_temperature,
            hvac_mode,
            room_entity_id,
            weekday,
            start,
            current_state,
            temperature_only=temperature_only,
        )
        fixed_mode = self._room_sensor_assist_fixed_direction_mode(
            entity_id, hvac_mode, temperature_only=temperature_only)
        target_result = self._room_sensor_assist_target(
            entity_id,
            config,
            direction,
            target_temperature,
            room_temperature,
            climate_temperature,
            fixed_direction=fixed_mode is not None,
            hysteresis_phase=hysteresis_phase,
            hysteresis_target=hysteresis_target,
            deadband_low=deadband_low,
            deadband_high=deadband_high,
        )
        physical_target, offset_status = self._offset_target(entity_id, {"temperature": target_result.applied_temperature})
        physical_target, offset_status, target_limit = self._limit_room_sensor_assist_target(
            entity_id, config, physical_target, offset_status, fixed_mode,
            target_temperature, "temperature")
        desired_temperature = physical_target["temperature"]
        if shutdown_native_missing:
            desired_temperature = self.normalize_target_temperature(entity_id, target_temperature)
        assist_delta = target_result.assist_delta
        applied_offset = round(desired_temperature - climate_temperature, 3)

        refreshed_state = _RoomSensorAssistState(
            entity_id=entity_id,
            target_temperature=target_temperature,
            applied_temperature=desired_temperature,
            applied_offset=applied_offset,
            preconditioning_offset=offset_status,
            direction=direction,
            hvac_mode=hvac_mode,
            temperature_only=temperature_only,
            room_temperature_entity_id=room_entity_id,
            weekday=weekday,
            start=start,
            limited_by=target_result.limited_by,
            limit_temperature=target_result.limit_temperature,
            requested_temperature=target_result.requested_temperature,
            calculated_temperature=target_result.calculated_temperature,
            scheduled_target_guard=target_result.scheduled_target_guard,
            braking=target_result.braking,
            minimum_margin=target_result.minimum_margin,
            target_limit=target_limit,
            hysteresis_phase=hysteresis_phase,
            hysteresis_target=hysteresis_target,
            deadband_low=deadband_low,
            deadband_high=deadband_high,
            hysteresis_mode=hysteresis_mode,
            pre_step_temperature=target_result.pre_step_temperature,
            target_temp_step=target_result.target_temp_step,
        )
        effective_mode = self._room_sensor_assist_effective_hvac_mode(
            entity_id, hvac_mode, temperature_only=temperature_only)
        effective_intent = self._room_sensor_assist_effective_control_intent(
            refreshed_state, config, effective_mode, room_temperature)
        refreshed_state = replace(refreshed_state, effective_hvac_mode=effective_mode,
                                  effective_control_intent=effective_intent)
        if await self._equipment_shutdown.apply(refreshed_state, config, force_apply=force_apply):
            return "superseded" if self._equipment_shutdown.waiting_start(entity_id) else "handled"
        force_apply = force_apply or self._equipment_shutdown.needs_on(entity_id)
        temperature_step = self.get_temperature_step(entity_id)
        movement_threshold = (.000002 if target_limit["enabled"] and target_limit["applicable"] else temperature_step or 0.000001)
        if (
            (not force_apply or (reason == "preconditioning_offset_retired"
                and current_state is not None and current_state.preconditioning_offset is not None
                and abs(current_state.preconditioning_offset.get("applied", 0)) <= .000001
                and config.get("room_sensor_assist_target_limit_enabled", False)))
            and current_state is not None
            and current_state.applied_temperature is not None
            and abs(desired_temperature - current_state.applied_temperature)
            < movement_threshold - 0.000001
        ):
            unchanged_target_matches_calculation = (
                abs(desired_temperature - current_state.applied_temperature)
                <= 0.000001
            )
            unchanged_state = _RoomSensorAssistState(
                entity_id=entity_id,
                target_temperature=target_temperature,
                applied_temperature=current_state.applied_temperature,
                applied_offset=round(
                    current_state.applied_temperature - climate_temperature,
                    3,
                ),
                direction=direction,
                preconditioning_offset=offset_status,
                hvac_mode=hvac_mode,
                temperature_only=temperature_only,
                room_temperature_entity_id=room_entity_id,
                weekday=weekday,
                start=start,
                limited_by=target_result.limited_by,
                limit_temperature=target_result.limit_temperature,
                requested_temperature=target_result.requested_temperature,
                calculated_temperature=target_result.calculated_temperature,
                scheduled_target_guard=target_result.scheduled_target_guard,
                braking=target_result.braking,
                minimum_margin=target_result.minimum_margin,
                target_limit=target_limit,
                hysteresis_phase=hysteresis_phase,
                hysteresis_target=hysteresis_target,
                deadband_low=deadband_low,
                deadband_high=deadband_high,
                hysteresis_mode=hysteresis_mode,
                pre_step_temperature=(
                    target_result.pre_step_temperature
                    if unchanged_target_matches_calculation
                    else None
                ),
                target_temp_step=(
                    target_result.target_temp_step
                    if unchanged_target_matches_calculation
                    else None
                ),
            )
            unchanged_state = replace(unchanged_state, effective_hvac_mode=effective_mode,
                                      effective_control_intent=effective_intent)
            self._room_sensor_assist_states[entity_id] = unchanged_state
            await self._async_update_room_sensor_assist_limit_notification(
                unchanged_state
            )
            self._refresh_room_sensor_assist_listener()
            return "handled"

        if self._temperature_migration_blocked or self._stopped:
            return "superseded"
        if climate_options is None:
            climate_options = (
                self._room_sensor_assist_scheduled_target_options(entity_id, weekday, start)
                if weekday is not None and start is not None else {}
            )
        generation = self._room_sensor_assist_generation(entity_id)
        check_delivery()
        self._room_sensor_assist_inflight[entity_id] = refreshed_state
        await self._climate_delivery.async_serialize(
            entity_id,
            lambda: self._equipment_shutdown.deliver_on(entity_id, lambda: self._climate_manager.async_set_temperature(
                entity_id,
                desired_temperature,
                ensure_on=not temperature_only,
                **({"temperature_only": True} if temperature_only else {}),
                **climate_options,
                hvac_mode=None if temperature_only else hvac_mode,
            )),
        )
        on_target_accepted()
        if entity_id in self._equipment_shutdown.records:
            self._equipment_shutdown.accepted_on(entity_id)
        if (accepted_event := self._preconditioning_offset_calculations.get(entity_id)) is not None:
            self._preconditioning_offset_delivery_receipts[entity_id] = (accepted_event, offset_status)
        if generation != self._room_sensor_assist_generation(entity_id):
            return "superseded"
        self._room_sensor_assist_inflight.pop(entity_id, None)
        check_delivery()
        _LOGGER.debug(
            "Room Sensor Assist set %s to %s "
            "(target=%s, room=%s, climate=%s, assist_delta=%s)",
            entity_id,
            desired_temperature,
            target_temperature,
            room_temperature,
            climate_temperature,
            assist_delta,
        )
        self._room_sensor_assist_states[entity_id] = refreshed_state
        await self._async_update_room_sensor_assist_limit_notification(refreshed_state)
        check_delivery()
        self._refresh_room_sensor_assist_listener()
        self._async_fire_room_sensor_assist_event(
            EVENT_TYPE_ROOM_SENSOR_ASSIST_UPDATED,
            entity_id=entity_id,
            room_temperature_entity_id=room_entity_id,
            target_temperature=target_temperature,
            applied_temperature=desired_temperature,
            room_temperature=room_temperature,
            climate_temperature=climate_temperature,
            assist_delta=assist_delta,
            applied_offset=applied_offset,
            calculated_temperature=target_result.calculated_temperature,
            scheduled_target_guard=target_result.scheduled_target_guard,
            braking=target_result.braking,
            minimum_margin=target_result.minimum_margin,
            target_limit=target_limit,
            hysteresis_phase=hysteresis_phase,
            hysteresis_target=hysteresis_target,
            deadband_low=deadband_low,
            deadband_high=deadband_high,
            direction=direction,
            hvac_mode=hvac_mode,
            reason=reason,
        )
        return "handled"

    async def _async_refresh_room_sensor_assist_range(
        self,
        entity_id: str,
        *,
        config: PreconditioningData,
        room_entity_id: str,
        target_temp_low: float,
        target_temp_high: float,
        hvac_mode: str | None,
        weekday: str | None,
        start: str | None,
        reason: str,
        force_apply: bool = False,
        restore_on_skip: bool = True,
        climate_options: dict[str, object] | None = None,
        temperature_only: bool | None = None,
        on_target_accepted: Callable[[], None],
    ) -> _RoomSensorAssistRefreshResult:
        """Apply a Room Sensor Assist shift to one native target range."""
        temperature_only = (self._temperature_only_target(entity_id)
                            if temperature_only is None else temperature_only)
        room_temperature = self._external_temperature(entity_id, room_entity_id)
        climate_temperature = self._climate_current_temperature(entity_id)
        shutdown_native_missing = (climate_temperature is None and room_temperature is not None
            and self._equipment_shutdown.reason(entity_id, config, hvac_mode, temperature_only) is None)
        if shutdown_native_missing:
            climate_temperature = room_temperature
        if room_temperature is None or climate_temperature is None:
            await self._async_clear_room_sensor_assist_locked(
                entity_id, restore=restore_on_skip, reason="missing_temperature"
            )
            return "not_applicable"

        current_state = self._room_sensor_assist_states.get(entity_id)
        holding_state = (
            current_state
            if current_state is not None
            and current_state.room_temperature_entity_id == room_entity_id
            and (current_state.effective_hvac_mode or current_state.hvac_mode) == self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only)
            and current_state.weekday == weekday
            and current_state.start == start
            and current_state.target_temp_low is not None
            and current_state.target_temp_high is not None
            and abs(current_state.target_temp_low - target_temp_low) < 0.000001
            and abs(current_state.target_temp_high - target_temp_high) < 0.000001
            else None
        )
        if holding_state is not None and holding_state.preconditioning_offset is not None:
            reference = selected_range_boundary(self._data["zones"].get(entity_id, {}),
                                               self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only))
            if reference is None and self._offset_preparation(entity_id) is None:
                # A base forced towards a preparation boundary is not a normal
                # holding cache. Recompute holding once temporary priority ends.
                holding_state = None
            else:
                base = holding_state.preconditioning_offset["base_target"]
                holding_state = replace(holding_state, applied_target_temp_low=base["target_temp_low"],
                                        applied_target_temp_high=base["target_temp_high"])
        range_result = self._room_sensor_assist_range_target(
            entity_id,
            config,
            target_temp_low,
            target_temp_high,
            room_temperature,
            climate_temperature,
            holding_state=holding_state,
            hvac_mode=hvac_mode,
            weekday=weekday,
            start=start,
            temperature_only=temperature_only,
        )
        physical_target, offset_status = self._offset_target(entity_id, {
            "target_temp_low": range_result.applied_low, "target_temp_high": range_result.applied_high})
        effective_mode = self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        reference = selected_range_boundary(self._data["zones"].get(entity_id, {}), effective_mode)
        physical_target, offset_status, target_limit = self._limit_room_sensor_assist_target(
            entity_id, config, physical_target, offset_status, effective_mode if reference else None,
            target_temp_low if reference == "low" else target_temp_high,
            "target_temp_low" if reference == "low" else "target_temp_high")
        applied_low = physical_target["target_temp_low"]
        applied_high = physical_target["target_temp_high"]
        if shutdown_native_missing:
            applied_low, applied_high = target_temp_low, target_temp_high
        assist_delta = range_result.assist_delta
        range_shift = round(applied_low - target_temp_low, 6)
        direction = self._room_sensor_assist_range_direction(
            config,
            target_temp_low,
            target_temp_high,
            room_temperature,
        )
        scalar_result = range_result.scalar_result
        if reference is not None:
            direction = effective_mode
        refreshed_state = _RoomSensorAssistState(
            entity_id=entity_id,
            target_temperature=None,
            range_reference_temperature=(target_temp_low if reference == "low" else target_temp_high) if reference else None,
            applied_temperature=None,
            applied_offset=None,
            direction=direction,
            hvac_mode=hvac_mode,
            effective_hvac_mode=effective_mode,
            temperature_only=temperature_only,
            room_temperature_entity_id=room_entity_id,
            weekday=weekday,
            start=start,
            target_temp_low=target_temp_low,
            target_temp_high=target_temp_high,
            applied_target_temp_low=applied_low,
            applied_target_temp_high=applied_high,
            range_shift=range_shift,
            preconditioning_offset=offset_status,
            reference_setpoint={
                "boundary": reference,
                "calculated_temperature": scalar_result.calculated_temperature,
                "requested_temperature": scalar_result.requested_temperature,
                "applied_temperature": applied_low if reference == "low" else applied_high,
                "scheduled_target_guard": scalar_result.scheduled_target_guard,
                "pre_step_temperature": scalar_result.pre_step_temperature,
                "target_temp_step": scalar_result.target_temp_step,
            } if reference is not None and scalar_result is not None else None,
            braking=scalar_result.braking if scalar_result else None,
            minimum_margin=range_result.minimum_margin,
            target_limit=target_limit,
            limited_by=range_result.limited_by,
            limit_temperature=range_result.limit_temperature,
            requested_target_temp_low=range_result.requested_low,
            requested_target_temp_high=range_result.requested_high,
            hysteresis_phase=scalar_result.hysteresis_phase if scalar_result else None,
            hysteresis_target=scalar_result.hysteresis_target if scalar_result else None,
            deadband_low=scalar_result.deadband_low if scalar_result else None,
            deadband_high=scalar_result.deadband_high if scalar_result else None,
            hysteresis_mode=effective_mode if scalar_result else None,
        )
        refreshed_state = replace(refreshed_state, effective_control_intent=
                                  self._room_sensor_assist_effective_control_intent(
                                      refreshed_state, config, effective_mode, room_temperature))
        if await self._equipment_shutdown.apply(refreshed_state, config, force_apply=force_apply):
            return "superseded" if self._equipment_shutdown.waiting_start(entity_id) else "handled"
        force_apply = force_apply or self._equipment_shutdown.needs_on(entity_id)
        step = (.000002 if target_limit["enabled"] and target_limit["applicable"]
                else self.get_temperature_step(entity_id) or 0.000001)
        if (
            (not force_apply or (reason == "preconditioning_offset_retired"
                and current_state is not None and current_state.preconditioning_offset is not None
                and abs(current_state.preconditioning_offset.get("applied", 0)) <= .000001
                and config.get("room_sensor_assist_target_limit_enabled", False)))
            and current_state is not None
            and current_state.applied_target_temp_low is not None
            and current_state.applied_target_temp_high is not None
            and abs(applied_low - current_state.applied_target_temp_low)
            < step - 0.000001
            and abs(applied_high - current_state.applied_target_temp_high)
            < step - 0.000001
        ):
            self._room_sensor_assist_states[entity_id] = refreshed_state
            await self._async_update_room_sensor_assist_limit_notification(
                refreshed_state
            )
            self._refresh_room_sensor_assist_listener()
            return "handled"

        if self._temperature_migration_blocked or self._stopped:
            return "superseded"
        if climate_options is None:
            climate_options = (
                self._room_sensor_assist_scheduled_target_options(entity_id, weekday, start)
                if weekday is not None and start is not None else {}
            )
        generation = self._room_sensor_assist_generation(entity_id)
        check_delivery()
        self._room_sensor_assist_inflight[entity_id] = refreshed_state
        await self._climate_delivery.async_serialize(
            entity_id,
            lambda: self._equipment_shutdown.deliver_on(entity_id, lambda: self._climate_manager.async_set_temperature_range(
                entity_id,
                applied_low,
                applied_high,
                ensure_on=not temperature_only,
                **({"temperature_only": True} if temperature_only else {}),
                hvac_mode=None if temperature_only else hvac_mode,
                **climate_options,
            )),
        )
        on_target_accepted()
        if entity_id in self._equipment_shutdown.records:
            self._equipment_shutdown.accepted_on(entity_id)
        if (accepted_event := self._preconditioning_offset_calculations.get(entity_id)) is not None:
            self._preconditioning_offset_delivery_receipts[entity_id] = (accepted_event, offset_status)
        if generation != self._room_sensor_assist_generation(entity_id):
            return "superseded"
        self._room_sensor_assist_inflight.pop(entity_id, None)
        check_delivery()
        self._room_sensor_assist_states[entity_id] = refreshed_state
        await self._async_update_room_sensor_assist_limit_notification(refreshed_state)
        check_delivery()
        self._refresh_room_sensor_assist_listener()
        self._async_fire_room_sensor_assist_event(
            EVENT_TYPE_ROOM_SENSOR_ASSIST_UPDATED,
            entity_id=entity_id,
            room_temperature_entity_id=room_entity_id,
            target_temperature=None,
            applied_temperature=None,
            target_temp_low=target_temp_low,
            target_temp_high=target_temp_high,
            applied_target_temp_low=applied_low,
            applied_target_temp_high=applied_high,
            range_shift=range_shift,
            braking=scalar_result.braking if scalar_result else None,
            minimum_margin=range_result.minimum_margin,
            target_limit=target_limit,
            room_temperature=room_temperature,
            climate_temperature=climate_temperature,
            assist_delta=assist_delta,
            applied_offset=None,
            direction=direction,
            hvac_mode=hvac_mode,
            reason=reason,
        )
        return "handled"

    def _room_sensor_assist_direction(
        self,
        entity_id: str,
        config: PreconditioningData,
        target_temperature: float,
        hvac_mode: str | None,
        *,
        temperature_only: bool | None = None,
    ) -> str | None:
        """Return heat/cool direction for a room sensor assist target."""
        preparation = self._offset_preparation(entity_id)
        if preparation is not None:
            return preparation.direction
        mode = self._room_sensor_assist_effective_hvac_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        if mode in PRECONDITIONING_HEATING_MODES:
            return "heat"
        if mode in PRECONDITIONING_COOLING_MODES:
            return "cool"
        if mode not in PRECONDITIONING_AUTO_MODES:
            return None

        room_temperature = self._current_temperature(entity_id)
        if room_temperature is None:
            return None
        deadband = config["room_sensor_assist_deadband"]
        error = target_temperature - room_temperature
        if error > deadband:
            return "heat"
        if error < -deadband:
            return "cool"

        current_state = self._room_sensor_assist_states.get(entity_id)
        if current_state is not None:
            return current_state.direction
        if error > 0:
            return "heat"
        if error < 0:
            return "cool"

        state = self.climate_state(entity_id)
        hvac_action = getattr(state, "attributes", {}).get("hvac_action")
        if hvac_action in ("heating", "heat"):
            return "heat"
        if hvac_action in ("cooling", "cool"):
            return "cool"
        return "heat"

    def _room_sensor_assist_effective_hvac_mode(
        self,
        entity_id: str,
        hvac_mode: str | None,
        *,
        temperature_only: bool | None = None,
    ) -> str | None:
        """Return the mode a scalar Room Assist operation would use."""
        temperature_only = self._temperature_only_target(entity_id) if temperature_only is None else temperature_only
        if temperature_only:
            return self._current_hvac_mode(entity_id)
        effective_mode_getter = getattr(
            self._climate_manager,
            "effective_hvac_mode",
            None,
        )
        if callable(effective_mode_getter):
            return effective_mode_getter(
                entity_id,
                hvac_mode,
                ensure_on=True,
                range_target=False,
            )
        return hvac_mode or self._current_hvac_mode(entity_id)

    def _room_sensor_assist_uses_fixed_direction(
        self,
        entity_id: str,
        hvac_mode: str | None,
        *,
        temperature_only: bool | None = None,
    ) -> bool:
        """Return whether one scalar target has a single safe HVAC side."""
        mode = self._room_sensor_assist_effective_hvac_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        return mode in PRECONDITIONING_HEATING_MODES | PRECONDITIONING_COOLING_MODES

    def _room_sensor_assist_fixed_direction_mode(
        self,
        entity_id: str,
        hvac_mode: str | None,
        *,
        temperature_only: bool | None = None,
    ) -> Literal["heat", "cool"] | None:
        """Return the effective fixed scalar direction, if one exists."""
        mode = self._room_sensor_assist_effective_hvac_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        if mode in PRECONDITIONING_HEATING_MODES:
            return "heat"
        if mode in PRECONDITIONING_COOLING_MODES:
            return "cool"
        return None

    def _room_sensor_assist_hysteresis(
        self,
        entity_id: str,
        config: PreconditioningData,
        target_temperature: float,
        room_temperature: float,
        hvac_mode: str | None,
        room_temperature_entity_id: str,
        weekday: str | None,
        start: str | None,
        current_state: _RoomSensorAssistState | None,
        *,
        temperature_only: bool | None = None,
    ) -> tuple[
        Literal["towards_lower", "towards_upper"] | None,
        float | None,
        float | None,
        float | None,
        Literal["heat", "cool"] | None,
    ]:
        """Resolve the retained external-sensor hysteresis phase and boundary."""
        deadband = config["room_sensor_assist_deadband"]
        fixed_mode = self._room_sensor_assist_fixed_direction_mode(
            entity_id, hvac_mode, temperature_only=temperature_only,
        )
        if deadband <= 0 or fixed_mode is None:
            return None, None, None, None, None

        retained_phase = None
        if self._room_sensor_assist_hysteresis_state_matches(
            current_state,
            config=config,
            target_temperature=target_temperature,
            fixed_mode=fixed_mode,
            room_temperature_entity_id=room_temperature_entity_id,
            weekday=weekday,
            start=start,
        ) and current_state is not None:
            retained_phase = current_state.hysteresis_phase

        return fixed_phase(config, target_temperature, room_temperature, fixed_mode,
                           self.get_temperature_step(entity_id), retained_phase)

    @staticmethod
    def _room_sensor_assist_hysteresis_state_matches(
        state: _RoomSensorAssistState | None,
        *,
        target_temperature: float,
        fixed_mode: Literal["heat", "cool"] | None,
        room_temperature_entity_id: str,
        weekday: str | None,
        start: str | None,
        config: dict | None = None,
    ) -> bool:
        """Return whether a committed phase belongs to the current intent."""
        return bool(
            state is not None
            and (config is None or (
                (state.braking or {}).get("configured_level", "default") == config.get(LEVEL_KEY, "default")
                and (config.get(LEVEL_KEY, "default") == "default" or (
                    state.deadband_low is not None and state.deadband_high is not None
                    and abs(state.deadband_low - (target_temperature - config["room_sensor_assist_deadband"])) < .000001
                    and abs(state.deadband_high - (target_temperature + config["room_sensor_assist_deadband"])) < .000001))))
            and fixed_mode is not None
            and state.hysteresis_phase in ("towards_lower", "towards_upper")
            and state.hysteresis_mode == fixed_mode
            and (state.target_temperature if state.target_temperature is not None else state.range_reference_temperature) is not None
            and abs((state.target_temperature if state.target_temperature is not None else state.range_reference_temperature) - target_temperature) < 0.000001
            and state.room_temperature_entity_id == room_temperature_entity_id
            and state.weekday == weekday
            and state.start == start
        )

    def _room_sensor_assist_target(
        self, entity_id, config, direction, target_temperature, room_temperature,
        climate_temperature, *, fixed_direction=True, hysteresis_phase=None,
        hysteresis_target=None, deadband_low=None, deadband_high=None,
    ) -> _RoomSensorAssistTargetResult:
        """Resolve live context once and delegate the pure scalar decision."""
        preparation = self._offset_preparation(entity_id)
        minimum, maximum = self.get_temperature_limits(entity_id)
        return scalar_target(config, direction, target_temperature, room_temperature,
            climate_temperature, min_temperature=minimum, max_temperature=maximum,
            temperature_step=self.get_temperature_step(entity_id),
            preparation_direction=preparation.direction if preparation else None,
            fixed_direction=fixed_direction, hysteresis_phase=hysteresis_phase,
            hysteresis_target=hysteresis_target, deadband_low=deadband_low,
            deadband_high=deadband_high)

    def _room_sensor_assist_range_direction(
        self,
        config: PreconditioningData,
        target_temp_low: float,
        target_temp_high: float,
        room_temperature: float,
    ) -> str | None:
        """Return the active range boundary, or None while holding the band."""
        deadband = config["room_sensor_assist_deadband"]
        if room_temperature < target_temp_low - deadband:
            return "heat"
        if room_temperature > target_temp_high + deadband:
            return "cool"
        return None

    def _room_sensor_assist_stable_holding_range(
        self,
        entity_id: str,
        target_temp_low: float,
        target_temp_high: float,
        holding_state: _RoomSensorAssistState | None,
    ) -> _RoomSensorAssistRangeResult | None:
        """Return the existing valid holding band without following sensor drift."""
        if (
            holding_state is None
            or holding_state.direction is not None
            or holding_state.limited_by is not None
            or holding_state.target_temp_low is None
            or holding_state.target_temp_high is None
            or holding_state.applied_target_temp_low is None
            or holding_state.applied_target_temp_high is None
            or abs(holding_state.target_temp_low - target_temp_low) >= 0.000001
            or abs(holding_state.target_temp_high - target_temp_high) >= 0.000001
        ):
            return None

        applied_low = holding_state.applied_target_temp_low
        applied_high = holding_state.applied_target_temp_high
        width = target_temp_high - target_temp_low
        minimum, maximum = self.get_temperature_limits(entity_id)
        if not (
            minimum - 0.000001 <= applied_low <= applied_high <= maximum + 0.000001
            and abs((applied_high - applied_low) - width) < 0.000001
            and abs(
                self.normalize_target_temperature(entity_id, applied_low) - applied_low
            )
            < 0.000001
            and abs(
                self.normalize_target_temperature(entity_id, applied_high) - applied_high
            )
            < 0.000001
        ):
            return None

        return _RoomSensorAssistRangeResult(
            applied_low=applied_low,
            applied_high=applied_high,
            assist_delta=0.0,
            range_shift=round(applied_low - target_temp_low, 6),
            requested_low=applied_low,
            requested_high=applied_high,
            limited_by=None,
            limit_temperature=None,
        )

    def _room_sensor_assist_range_target(
        self,
        entity_id: str,
        config: PreconditioningData,
        target_temp_low: float,
        target_temp_high: float,
        room_temperature: float,
        climate_temperature: float,
        holding_state: _RoomSensorAssistState | None = None,
        hvac_mode: str | None = None,
        weekday: str | None = None,
        start: str | None = None,
        *,
        temperature_only: bool | None = None,
    ) -> _RoomSensorAssistRangeResult:
        """Return one width-preserving, step-aligned assisted target band."""
        step = self.get_temperature_step(entity_id)
        if step is None:
            return _RoomSensorAssistRangeResult(
                applied_low=target_temp_low,
                applied_high=target_temp_high,
                assist_delta=0.0,
                range_shift=0.0,
                requested_low=target_temp_low,
                requested_high=target_temp_high,
                limited_by=None,
                limit_temperature=None,
            )

        width = target_temp_high - target_temp_low
        minimum, maximum = self.get_temperature_limits(entity_id)
        lower_shift = math.ceil(
            ((minimum - target_temp_low) / step) - 0.000001
        ) * step
        upper_shift = math.floor(
            ((maximum - target_temp_high) / step) + 0.000001
        ) * step
        mode = self._range_effective_mode(entity_id, hvac_mode, temperature_only=temperature_only)
        reference = selected_range_boundary(self._data["zones"].get(entity_id, {}), mode)
        scalar_result = None
        if reference is not None:
            target = target_temp_low if reference == "low" else target_temp_high
            sensor = config.get("room_temperature_entity_id")
            phase, phase_target, deadband_low, deadband_high, _ = self._room_sensor_assist_hysteresis(
                entity_id, config, target, room_temperature, mode, sensor,
                weekday, start, holding_state, temperature_only=temperature_only,
            )
            scalar_result = self._room_sensor_assist_target(
                entity_id, config, mode, target, room_temperature, climate_temperature,
                fixed_direction=True, hysteresis_phase=phase, hysteresis_target=phase_target,
                deadband_low=deadband_low, deadband_high=deadband_high,
            )
            # Apply the scalar request to the complete pair. Both boundaries
            # constrain the shift, including when the active scalar is in bounds.
            desired_shift = scalar_result.requested_temperature - target
            assist_delta = scalar_result.assist_delta
        else:
            desired_shift = None
        direction = self._room_sensor_assist_range_direction(
            config, target_temp_low, target_temp_high, room_temperature
        )
        preparation = self._offset_preparation(entity_id)
        if preparation is not None:
            direction = preparation.direction
        if scalar_result is None:
            assist_delta = 0.0

        if scalar_result is None and direction is None:
            # The climate sensor can move as a consequence of the unit
            # running (for example in a split AC return-air path). Following
            # that reading while holding creates a feedback loop that walks
            # the complete range. Keep the first valid holding band stable
            # until the external room leaves the scheduled band.
            stable_holding_range = self._room_sensor_assist_stable_holding_range(
                entity_id,
                target_temp_low,
                target_temp_high,
                holding_state,
            )
            if stable_holding_range is not None:
                return replace(stable_holding_range, minimum_margin=margin_status(config))

        margin_active = False
        correction = 0.0
        if scalar_result is None and direction == "heat":
            boundary_error = target_temp_low - room_temperature
            correction = min(config["room_sensor_assist_max_delta"], boundary_error)
            anchor = _room_sensor_assist_step_temperature(
                climate_temperature + correction, step, "heat", minimum
            )
            correction, margin_active = margin_correction(config, correction)
            if margin_active:
                anchor = margin_step_temperature(climate_temperature, correction,
                    config["room_sensor_assist_max_delta"], step, minimum,
                    ordinary_temperature=anchor,
                    minimum_margin=config.get("room_sensor_assist_minimum_margin", 0.0))
            desired_shift = anchor - target_temp_low
            assist_delta = correction
        elif scalar_result is None and direction == "cool":
            boundary_error = room_temperature - target_temp_high
            correction = -min(config["room_sensor_assist_max_delta"], boundary_error)
            anchor = _room_sensor_assist_step_temperature(
                climate_temperature + correction, step, "cool", minimum
            )
            correction, margin_active = margin_correction(config, correction)
            if margin_active:
                anchor = margin_step_temperature(climate_temperature, correction,
                    config["room_sensor_assist_max_delta"], step, minimum,
                    ordinary_temperature=anchor,
                    minimum_margin=config.get("room_sensor_assist_minimum_margin", 0.0))
            desired_shift = anchor - target_temp_high
            assist_delta = abs(correction)
        elif scalar_result is None:
            interior_lower = math.ceil(
                ((climate_temperature + step - target_temp_high) / step)
                - 0.000001
            ) * step
            interior_upper = math.floor(
                ((climate_temperature - step - target_temp_low) / step)
                + 0.000001
            ) * step
            feasible_lower = max(lower_shift, interior_lower)
            feasible_upper = min(upper_shift, interior_upper)
            if feasible_lower <= feasible_upper + 0.000001:
                desired_shift = max(feasible_lower, min(feasible_upper, 0.0))
            elif interior_lower > upper_shift + 0.000001:
                # Preserve the unconstrained request needed to place the climate
                # reading one step below the high boundary. Physical max clamping
                # is reported after this calculation.
                desired_shift = interior_lower
            elif interior_upper < lower_shift - 0.000001:
                # Preserve the unconstrained request needed to place the climate
                # reading one step above the low boundary. Physical min clamping
                # is reported after this calculation.
                desired_shift = interior_upper
            else:
                desired_shift = max(lower_shift, min(upper_shift, 0.0))

        return compose_range(config, target_temp_low, target_temp_high, climate_temperature,
            desired_shift, assist_delta=assist_delta, minimum=minimum, maximum=maximum, step=step,
            lower_shift=lower_shift, upper_shift=upper_shift, scalar_result=scalar_result,
            direction=direction, reference=reference,
            preparation_direction=preparation.direction if preparation else None,
            margin_active=margin_active, correction=correction,
            anchor=anchor if scalar_result is None and direction is not None else 0.0)

    def _room_sensor_assist_candidate_climates(self) -> set[str]:
        """Read maintained candidates instead of discovering every zone."""
        return set(self._schedule_projection.candidates)

    def _room_sensor_assist_supports_single_target(
        self,
        entity_id: str,
        hvac_mode: str | None,
    ) -> bool:
        """Return whether Room Assist can apply one target in the effective mode."""
        checker = getattr(
            self._climate_manager,
            "supports_single_temperature_target",
            None,
        )
        if not callable(checker):
            return True
        return bool(checker(entity_id, hvac_mode, ensure_on=True))

    def _room_sensor_assist_candidate_entities(self) -> set[str]:
        """Read maintained listener contributions of active assisted zones."""
        sources = self._schedule_projection.candidate_sources
        return set().union(*sources.values()) if sources else set()

    def _refresh_room_sensor_assist_listener(self) -> None:
        """Listen only to entities that can affect active room sensor assist."""
        if self._room_sensor_listener_batch_depth:
            self._room_sensor_listener_dirty = True
            return
        demand_changed = getattr(self, "shared_demand_changed", None)
        if demand_changed is not None:
            demand_changed()
        if self._temperature_migration_blocked:
            self._clear_room_sensor_assist_listener()
            self._clear_room_sensor_assist_timer()
            return
        entity_ids = sorted(
            self._room_sensor_assist_candidate_entities()
            | {
                entity_id
                for state in self._room_sensor_assist_states.values()
                for entity_id in (state.entity_id, state.room_temperature_entity_id)
            }
        )
        entity_ids = sorted({physical for entity in entity_ids
                             for physical in [*self.physical_members(entity),
                                 self._data.get("room_groups", {}).get(entity, {}).get("temperature_entity_id", entity)]})
        next_entities = tuple(entity_ids)
        scheduled = bool(self._room_sensor_schedules.entries)
        if (next_entities == self._room_sensor_assist_entities
                and scheduled == self._room_sensor_assist_listener_scheduled):
            return

        self._clear_room_sensor_assist_listener()
        self._room_sensor_assist_entities = next_entities
        self._room_sensor_assist_listener_scheduled = scheduled
        self._pending_room_sensor_sources = None
        if not entity_ids:
            self._clear_room_sensor_assist_timer()
            return

        self._unsub_room_sensor_assist_listener = async_track_state_change_event(
            self._hass,
            entity_ids,
            (self._handle_scheduled_room_sensor_assist_state_change if scheduled
             else self._handle_room_sensor_assist_state_change),
        )

    @callback
    def _handle_room_sensor_assist_state_change(self, event) -> None:
        """Debounce assisted target updates after room or climate changes."""
        entity_id = event.data.get("entity_id")
        if not isinstance(entity_id, str):
            return

        if entity_id not in self._room_sensor_assist_entities:
            _LOGGER.debug(
                "Room Sensor Assist ignored state change for untracked entity %s",
                entity_id,
            )
            return

        _LOGGER.debug("Room Sensor Assist scheduling refresh after %s changed", entity_id)
        self._schedule_room_sensor_assist_refresh()

    @callback
    def _handle_scheduled_room_sensor_assist_state_change(self, event) -> None:
        """Coalesce affected sources only for installations using sensor schedules."""
        if not self._room_sensor_assist_listener_scheduled:
            # HA may already have queued this callback when configuration
            # rebound the same entity set to the ordinary global callback.
            self._handle_room_sensor_assist_state_change(event)
            return
        entity_id = event.data.get("entity_id")
        if not isinstance(entity_id, str) or entity_id not in self._room_sensor_assist_entities:
            return
        if self._unsub_room_sensor_assist_timer is not None:
            sources = self._pending_room_sensor_sources
            if sources is not None:
                sources.add(entity_id)
            return
        self._pending_room_sensor_sources = {entity_id}
        _LOGGER.debug("Room Sensor Assist scheduling refresh after %s changed", entity_id)
        self._schedule_room_sensor_assist_refresh()

    def _schedule_room_sensor_assist_refresh(self) -> None:
        """Schedule one debounced room sensor assist refresh."""
        if self._unsub_room_sensor_assist_timer is not None:
            return

        debounce = self._room_sensor_assist_debounce()
        if debounce.total_seconds() <= 0:
            self._handle_room_sensor_assist_timer(dt_util.now())
            return

        self._unsub_room_sensor_assist_timer = async_track_point_in_time(
            self._hass,
            self._handle_room_sensor_assist_timer,
            dt_util.now() + debounce,
        )

    def _room_sensor_assist_debounce(self) -> timedelta:
        """Preserve the global minimum over maintained candidates and states."""
        entities = self._schedule_projection.candidates | set(self._room_sensor_assist_states)
        seconds = [self._schedule_projection.preconditioning[entity]["room_sensor_assist_debounce_seconds"]
                   for entity in entities if entity in self._schedule_projection.preconditioning]
        return timedelta(seconds=effective_delay(seconds))

    @callback
    def _handle_room_sensor_assist_timer(self, now: datetime) -> None:
        """Refresh all active assisted targets."""
        self._unsub_room_sensor_assist_timer = None
        if self._stopped:
            return
        entity_ids = sorted(
            set(self._room_sensor_assist_states)
            | self._room_sensor_assist_candidate_climates()
        )
        sources = self._pending_room_sensor_sources
        self._pending_room_sensor_sources = None
        if sources is not None:
            entity_ids = [entity for entity in entity_ids
                if sources.intersection(self._schedule_projection.candidate_sources.get(entity, ()))
                or sources.intersection(self.physical_members(entity))
                or (entity in self._room_sensor_assist_states
                    and self._room_sensor_assist_states[entity].room_temperature_entity_id in sources)]
        if not entity_ids:
            _LOGGER.debug("Room Sensor Assist refresh skipped: no active candidates")
            return
        self._queue_room_sensor_assist_entities(entity_ids)

    @callback
    def _queue_room_sensor_assist_entities(self, entity_ids) -> None:
        """Coalesce a resolved entity scope into the existing assist worker."""
        if self._stopped or not entity_ids:
            return
        self._pending_room_sensor_assist_entities.update(entity_ids)
        if self._room_sensor_assist_worker_token is not None:
            return
        token = object()
        self._room_sensor_assist_worker_token = token

        async def refresh_pending():
            current = asyncio.current_task()
            self._room_sensor_assist_task = current
            try:
                while self._pending_room_sensor_assist_entities and not self._stopped:
                    selected = sorted(self._pending_room_sensor_assist_entities)
                    self._pending_room_sensor_assist_entities.clear()
                    await self._async_refresh_room_sensor_assist_candidates(selected)
            finally:
                if self._room_sensor_assist_worker_token is token:
                    self._room_sensor_assist_worker_token = None
                if self._room_sensor_assist_task is current:
                    self._room_sensor_assist_task = None

        coroutine = refresh_pending()
        try:
            task = self._hass.async_create_task(coroutine)
        except BaseException:
            coroutine.close()
            if self._room_sensor_assist_worker_token is token:
                self._room_sensor_assist_worker_token = None
            raise
        if self._room_sensor_assist_worker_token is token and not task.done():
            self._room_sensor_assist_task = task

    async def _async_refresh_room_sensor_assist_candidates(
        self,
        entity_ids: list[str],
    ) -> None:
        """Refresh one debounced batch and publish its resulting runtime state."""
        try:
            for entity_id in entity_ids:
                try:
                    await self._async_refresh_room_sensor_assist_from_current_event(
                        entity_id
                    )
                except HomeAssistantError:
                    if not self._climate_delivery.retry_current(entity_id):
                        _LOGGER.exception(
                            "Room Sensor Assist failed for %s without a current "
                            "recoverable scheduler intent",
                            entity_id,
                        )
                except Exception:  # noqa: BLE001 - isolate one climate integration
                    _LOGGER.exception(
                        "Failed to refresh Room Sensor Assist for %s",
                        entity_id,
                    )
        finally:
            self._async_write_state()

    async def _async_clear_room_sensor_assist(
        self,
        entity_id: str | None = None,
        *,
        restore: bool,
        reason: str,
        defer_until_replacement: bool = False,
    ) -> None:
        """Serialize and invalidate assisted targets before clearing them."""
        if entity_id is None:
            entity_ids = sorted(
                set(self._data["zones"])
                | set(self._room_sensor_assist_states)
                | set(self._room_sensor_assist_inflight)
                | set(self._room_sensor_assist_locks)
                | set(self._room_sensor_assist_limit_notifications)
            )
            first_error: Exception | None = None
            for assisted_entity_id in entity_ids:
                try:
                    await self._async_clear_room_sensor_assist(
                        assisted_entity_id,
                        restore=restore,
                        reason=reason,
                        defer_until_replacement=defer_until_replacement,
                    )
                except Exception as err:  # Isolate cleanup across managed climates.
                    if first_error is None:
                        first_error = err
                    _LOGGER.exception(
                        "Failed to clear Room Sensor Assist for %s",
                        assisted_entity_id,
                    )
            if first_error is not None:
                raise first_error
            return

        self._room_sensor_assist_generations[entity_id] = (
            self._room_sensor_assist_generation(entity_id) + 1
        )
        self._room_sensor_assist_suppressed.add(entity_id)
        self._schedule_projection.update_candidates(dt_util.now(), (entity_id,))
        clear_generation = self._room_sensor_assist_generation(entity_id)
        clear_context = self._delivery_authority_context(entity_id)

        async def clear() -> None:
            async with self._room_sensor_assist_lock(entity_id):
                if clear_generation != self._room_sensor_assist_generation(entity_id):
                    return
                try:
                    with delivery_guard(lambda: clear_generation == self._room_sensor_assist_generation(entity_id)
                                        and clear_context == self._delivery_authority_context(entity_id)
                                        and not self._is_external_execution(entity_id)
                                        and not self._pending_external_change_blocks_delivery(entity_id)):
                        await self._async_clear_room_sensor_assist_locked(
                            entity_id, restore=restore, reason=reason,
                            defer_until_replacement=defer_until_replacement)
                except DeliverySuperseded:
                    return
                finally:
                    if clear_generation == self._room_sensor_assist_generation(entity_id):
                        self._room_sensor_assist_generations[entity_id] = clear_generation + 1

        await self._climate_delivery.async_serialize(entity_id, clear)

    async def _async_clear_room_sensor_assist_locked(
        self,
        entity_id: str,
        *,
        restore: bool,
        reason: str,
        defer_until_replacement: bool = False,
    ) -> None:
        """Clear one assisted target while holding its entity lock."""
        entity_ids = (
            [entity_id]
            if entity_id is not None
            else list(self._room_sensor_assist_states)
        )
        try:
            for assisted_entity_id in entity_ids:
                if assisted_entity_id in self._equipment_shutdown.records:
                    if not restore and reason == "missing_temperature":
                        self._equipment_shutdown.records[assisted_entity_id].update(
                            fallback=True, accepted_on=False, status="fallback", demand=None)
                    if restore and await self._equipment_shutdown.restore(assisted_entity_id, reason=reason):
                        continue
                    if not self._equipment_shutdown.records.get(assisted_entity_id, {}).get("fallback"):
                        self._equipment_shutdown.cancel(assisted_entity_id)
                inflight = self._room_sensor_assist_inflight.pop(
                    assisted_entity_id, None
                )
                state = inflight or self._room_sensor_assist_states.get(
                    assisted_entity_id, None
                )
                if state is not None and (restore or defer_until_replacement):
                    retained = replace(state, effective_control_intent={"source": "retiring", "valid": False})
                    self._room_sensor_assist_states[assisted_entity_id] = retained
                    # Notify the existing demand producer before a slow/failing
                    # service, rather than leaving its public status stale.
                    self._refresh_room_sensor_assist_listener()
                else:
                    retained = None
                    self._room_sensor_assist_states.pop(assisted_entity_id, None)
                generation = self._room_sensor_assist_generation(assisted_entity_id)
                try:
                    if state is None:
                        continue
                    if defer_until_replacement:
                        continue
                    if restore:
                        climate_options = (
                            self._room_sensor_assist_scheduled_target_options(
                                assisted_entity_id,
                                state.weekday,
                                state.start,
                            )
                            if state.weekday is not None and state.start is not None
                            else {}
                        )
                        if (
                            state.target_temp_low is not None
                            and state.target_temp_high is not None
                        ):
                            await self._climate_delivery.async_serialize(
                                assisted_entity_id,
                                lambda: self._climate_manager.async_set_temperature_range(
                                    assisted_entity_id,
                                    state.target_temp_low,
                                    state.target_temp_high,
                                    ensure_on=False,
                                    **({"temperature_only": True} if self._temperature_only_assist_restore(state) else {}),
                                    hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                                    **climate_options,
                                ),
                            )
                        elif state.target_temperature is not None:
                            await self._climate_delivery.async_serialize(
                                assisted_entity_id,
                                lambda: self._climate_manager.async_set_temperature(
                                    assisted_entity_id,
                                    state.target_temperature,
                                    ensure_on=False,
                                    **({"temperature_only": True} if self._temperature_only_assist_restore(state) else {}),
                                    hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                                    **climate_options,
                                ),
                            )
                    if generation != self._room_sensor_assist_generation(
                        assisted_entity_id
                    ):
                        continue
                    check_delivery()
                    if retained is not None and self._room_sensor_assist_states.get(assisted_entity_id) is retained:
                        self._room_sensor_assist_states.pop(assisted_entity_id, None)
                    self._async_fire_room_sensor_assist_event(
                        EVENT_TYPE_ROOM_SENSOR_ASSIST_RESTORED,
                        entity_id=assisted_entity_id,
                        room_temperature_entity_id=state.room_temperature_entity_id,
                        target_temperature=state.target_temperature,
                        applied_temperature=state.target_temperature,
                        target_temp_low=state.target_temp_low,
                        target_temp_high=state.target_temp_high,
                        applied_target_temp_low=state.target_temp_low,
                        applied_target_temp_high=state.target_temp_high,
                        range_shift=(
                            0.0 if state.target_temp_low is not None else None
                        ),
                        room_temperature=self._current_temperature(
                            assisted_entity_id
                        ),
                        climate_temperature=self._climate_current_temperature(
                            assisted_entity_id
                        ),
                        assist_delta=0.0,
                        applied_offset=(
                            None if state.target_temp_low is not None else 0.0
                        ),
                        direction=state.direction,
                        hvac_mode=None if self._temperature_only_assist_restore(state) else state.hvac_mode,
                        reason=reason,
                    )
                finally:
                    try:
                        await self._async_dismiss_room_sensor_assist_limit_notification(
                            assisted_entity_id
                        )
                    except Exception:
                        if restore:
                            raise
                        # Notification cleanup must not block the following
                        # authoritative target after non-restoring retirement.
                        _LOGGER.exception(
                            "Failed to dismiss Room Assist notification for %s",
                            assisted_entity_id,
                        )
        finally:
            self._refresh_room_sensor_assist_listener()

    def _clear_room_sensor_assist_listener(self) -> None:
        """Stop listening for room sensor assist state changes."""
        if self._unsub_room_sensor_assist_listener is not None:
            self._unsub_room_sensor_assist_listener()
            self._unsub_room_sensor_assist_listener = None
        self._room_sensor_assist_entities = ()
        self._room_sensor_assist_listener_scheduled = False

    def _clear_room_sensor_assist_timer(self) -> None:
        """Cancel a pending room sensor assist refresh."""
        self._pending_room_sensor_sources = None
        if self._unsub_room_sensor_assist_timer is not None:
            self._unsub_room_sensor_assist_timer()
            self._unsub_room_sensor_assist_timer = None

    def _comfort_assessment(self, entity_id: str) -> dict[str, object]:
        """Read a prepared assessment after reconciling its live dependencies."""
        return self._comfort_projection.current(entity_id)

    def _comfort_state(self, entity_id: str):
        """Read a Comfort source and record its consumed dependency values."""
        return self._comfort_projection.read_state(entity_id)

    def _build_comfort_assessment(self, entity_id: str) -> dict[str, object]:
        """Return the environmental comfort assessment for one managed zone."""
        config = self._comfort_settings_for_entity(entity_id)
        if config is None:
            return {
                "enabled": False,
                "condition": "monitoring_off",
                "air_quality": "not_monitored",
                "data_quality": "unavailable",
                "data_issues": [],
                "range_summary": build_comfort_range_summary({}),
                "ventilation_opportunity": build_ventilation_opportunity(
                    {"enabled": False},
                    humidity_monitored=False,
                    outdoor_humidity_configured=False,
                    outdoor_comfort_zone=None,
                ),
                "insights": [],
            }

        if not config["enabled"]:
            return {
                "enabled": False,
                "condition": "monitoring_off",
                "air_quality": "not_monitored",
                "data_quality": "unavailable",
                "data_issues": [],
                "range_summary": build_comfort_range_summary({}),
                "ventilation_opportunity": build_ventilation_opportunity(
                    {"enabled": False},
                    humidity_monitored=False,
                    outdoor_humidity_configured=False,
                    outdoor_comfort_zone=None,
                ),
                "insights": [],
            }

        temperature = self._comfort_temperature_metric(entity_id, config)
        comfort_zone = build_comfort_zone(
            config,
            temperature.get("value")
            if temperature.get("availability") == "current"
            else None,
            self._comfort_temperature_unit(entity_id),
        )
        metrics = {
            "temperature": temperature,
            "humidity": self._comfort_humidity_metric(
                entity_id, config, comfort_zone
            ),
            "co2": self._comfort_co2_metric(config),
        }
        derived_metrics = {
            metric: self._comfort_derived_metric(
                entity_id,
                config,
                metric,
                metrics["temperature"],
                metrics["humidity"],
            )
            for metric in ("dew_point", "absolute_humidity", "humidex")
        }
        derived_metrics["humidex"]["temperature_range_position"] = (
            self._comfort_humidex_range_position(
                entity_id,
                config,
                derived_metrics["humidex"],
            )
        )
        monitored_metrics = [
            metric
            for metric in metrics.values()
            if metric["availability"] != "not_monitored"
        ]
        current_metrics = [
            metric
            for metric in monitored_metrics
            if metric["availability"] == "current"
        ]
        data_issues = sorted(
            [
                f"{metric['metric']}_{metric['availability']}"
                for metric in monitored_metrics
                if metric["availability"] in ("missing", "stale")
            ]
            + [
                f"{metric['metric']}_unverified"
                for metric in current_metrics
                if metric.get("freshness") == "unverified"
            ]
        )
        if not current_metrics:
            data_quality = (
                "stale"
                if monitored_metrics
                and all(metric["availability"] == "stale" for metric in monitored_metrics)
                else "unavailable"
            )
        elif any(metric["availability"] != "current" for metric in monitored_metrics):
            data_quality = "partial"
        elif data_issues:
            data_quality = "unverified"
        else:
            data_quality = "complete"

        assessment: dict[str, object] = {
            "enabled": True,
            "condition": self._comfort_environment_condition(
                metrics["temperature"],
                metrics["humidity"],
            ),
            "air_quality": self._comfort_air_quality(metrics["co2"]),
            "data_quality": data_quality,
            "data_issues": data_issues,
            "temperature": metrics["temperature"],
            "humidity": metrics["humidity"],
            "co2": metrics["co2"],
            "derived_metrics": derived_metrics,
            "comfort_zone": comfort_zone,
        }
        if config["outdoor_comparison_enabled"]:
            assessment["outdoor"] = self._comfort_outdoor_assessment(
                entity_id,
                config,
                metrics["temperature"],
                metrics["humidity"],
                comfort_zone,
            )
        outdoor = assessment.get("outdoor")
        outdoor_temperature = (
            outdoor.get("temperature") if isinstance(outdoor, dict) else None
        )
        outdoor_comfort_zone = (
            build_comfort_zone(
                config,
                outdoor_temperature.get("value"),
                self._comfort_temperature_unit(entity_id),
            )
            if isinstance(outdoor_temperature, dict)
            and outdoor_temperature.get("availability") == "current"
            else None
        )
        assessment["ventilation_opportunity"] = build_ventilation_opportunity(
            assessment,
            humidity_monitored=config["humidity_enabled"],
            outdoor_humidity_configured=bool(
                config.get("use_global_outdoor_humidity") or config.get("outdoor_humidity_entity_id")
            ),
            outdoor_comfort_zone=outdoor_comfort_zone,
        )
        assessment["range_summary"] = build_comfort_range_summary(assessment)
        assessment["insights"] = build_comfort_insights(
            assessment,
            temperature_unit=self._comfort_temperature_unit(entity_id),
        )
        return assessment

    def _comfort_outdoor_assessment(
        self,
        entity_id: str,
        config: ComfortData,
        indoor_temperature: dict[str, object],
        indoor_humidity: dict[str, object],
        comfort_zone: dict[str, object],
    ) -> dict[str, object]:
        """Return optional explicit outdoor readings and conservative comparisons."""
        temperature = self._comfort_outdoor_temperature_metric(entity_id, config)
        humidity = self._comfort_outdoor_humidity_metric(config)
        absolute_humidity = self._comfort_outdoor_absolute_humidity_metric(
            entity_id, temperature, humidity
        )
        configured_metrics = [temperature]
        if humidity["availability"] != "not_monitored":
            configured_metrics.append(humidity)
        current_metrics = [
            metric for metric in configured_metrics
            if metric["availability"] == "current"
        ]
        issues = sorted(
            [f"{metric['metric']}_{metric['availability']}"
             for metric in configured_metrics
             if metric["availability"] in ("missing", "stale", "invalid")]
            + [f"{metric['metric']}_unverified" for metric in current_metrics
               if metric.get("freshness") == "unverified"]
        )
        if not current_metrics:
            data_quality = (
                "stale"
                if configured_metrics
                and all(metric["availability"] == "stale" for metric in configured_metrics)
                else "unavailable"
            )
        elif any(metric["availability"] != "current" for metric in configured_metrics):
            data_quality = "partial"
        elif issues:
            data_quality = "unverified"
        else:
            data_quality = "complete"

        indoor_absolute_humidity = self._comfort_native_absolute_humidity_metric(
            entity_id, indoor_temperature, indoor_humidity
        )
        effective_humidity_range = comfort_zone.get("effective_humidity_range")
        effective_humidity_range = (
            effective_humidity_range
            if isinstance(effective_humidity_range, dict)
            else {}
        )
        comparison = build_outdoor_comparison(
            indoor_temperature=indoor_temperature,
            indoor_humidity=indoor_humidity,
            indoor_absolute_humidity=indoor_absolute_humidity,
            outdoor_temperature=temperature,
            outdoor_humidity=humidity,
            outdoor_absolute_humidity=absolute_humidity,
            temperature_min=config["temperature_min"],
            temperature_max=config["temperature_max"],
            humidity_min=_finite_float_or_none(
                effective_humidity_range.get("minimum")
            ),
            humidity_max=_finite_float_or_none(
                effective_humidity_range.get("maximum")
            ),
            temperature_unit=self._comfort_temperature_unit(entity_id),
            temperature_threshold=config["ventilation_temperature_threshold"],
            humidity_threshold=config["ventilation_humidity_threshold"],
            absolute_humidity_threshold=config[
                "ventilation_absolute_humidity_threshold"
            ],
        )
        public_indoor_absolute_humidity = dict(indoor_absolute_humidity)
        if isinstance(public_indoor_absolute_humidity.get("value"), int | float):
            public_indoor_absolute_humidity["value"] = round(
                float(public_indoor_absolute_humidity["value"]), 2
            )
        return {
            "enabled": True,
            "data_quality": data_quality,
            "data_issues": issues,
            "temperature": temperature,
            "humidity": humidity,
            "indoor_absolute_humidity": public_indoor_absolute_humidity,
            "absolute_humidity": absolute_humidity,
            "comparison": comparison,
            "guidance_thresholds": {
                "temperature_delta": config[
                    "ventilation_temperature_threshold"
                ],
                "temperature_unit": self._comfort_temperature_unit(entity_id),
                "humidity_delta_percentage_points": config[
                    "ventilation_humidity_threshold"
                ],
                "absolute_humidity_delta_g_m3": config[
                    "ventilation_absolute_humidity_threshold"
                ],
            },
        }

    def _comfort_outdoor_temperature_metric(
        self, entity_id: str, config: ComfortData
    ) -> dict[str, object]:
        """Return a validated explicit outdoor temperature sensor reading."""
        source_entity_id = outdoor_source(self._outdoor_data, config, "temperature")
        unit = self._comfort_temperature_unit(entity_id)
        if not source_entity_id:
            metric = self._unavailable_comfort_metric(
                "outdoor_temperature", source="sensor", entity_id=None,
                availability="missing",
            )
            metric["unit"] = unit
            return metric
        state = self._comfort_state(source_entity_id)
        if not _comfort_state_available(state):
            metric = self._unavailable_comfort_metric(
                "outdoor_temperature", source="sensor",
                entity_id=source_entity_id, availability="missing",
            )
            metric["unit"] = unit
            return metric
        attributes = getattr(state, "attributes", {})
        source_unit = attributes.get("unit_of_measurement")
        value = _state_numeric_value(state)
        if source_unit not in (CELSIUS, FAHRENHEIT) or value is None:
            availability = "invalid"
        else:
            value_c = absolute_temperature(float(value), source_unit, CELSIUS)
            availability = "current" if -100 < value_c < 100 else "invalid"
        freshness = _comfort_state_freshness(state, config["stale_after_minutes"])
        if availability == "current" and freshness == "stale":
            availability = "stale"
        if availability != "current":
            metric = self._unavailable_comfort_metric(
                "outdoor_temperature", source="sensor",
                entity_id=source_entity_id, availability=availability,
            )
            metric["unit"] = unit
            return metric
        return {
            "availability": "current", "freshness": freshness, "condition": None,
            "entity_id": source_entity_id, "metric": "outdoor_temperature",
            "source": "sensor", "unit": unit,
            "value": round(absolute_temperature(value_c, CELSIUS, unit), 2),
        }

    def _comfort_outdoor_humidity_metric(
        self, config: ComfortData
    ) -> dict[str, object]:
        """Return a validated optional explicit outdoor humidity reading."""
        source_entity_id = outdoor_source(self._outdoor_data, config, "humidity")
        if not source_entity_id:
            metric = self._unavailable_comfort_metric(
                "outdoor_humidity", source="sensor", entity_id=None,
                availability="missing" if config.get("use_global_outdoor_humidity") else "not_monitored",
            )
            metric["unit"] = "%"
            return metric
        state = self._comfort_state(source_entity_id)
        freshness = "unverified"
        value = None
        if not _comfort_state_available(state):
            availability = "missing"
        else:
            attributes = getattr(state, "attributes", {})
            value = _state_numeric_value(state)
            if attributes.get("unit_of_measurement") != "%" or value is None or not 0 <= value <= 100:
                availability = "invalid"
            else:
                freshness = _comfort_state_freshness(state, config["stale_after_minutes"])
                availability = "stale" if freshness == "stale" else "current"
        return {
            "availability": availability,
            **({"freshness": freshness} if availability == "current" else {}),
            "condition": None, "entity_id": source_entity_id,
            "metric": "outdoor_humidity", "source": "sensor", "unit": "%",
            "value": round(value, 2) if availability == "current" else None,
        }

    def _comfort_outdoor_absolute_humidity_metric(
        self,
        entity_id: str,
        temperature: dict[str, object],
        humidity: dict[str, object],
    ) -> dict[str, object]:
        """Return outdoor absolute humidity from current explicit readings."""
        availability = self._comfort_dependency_availability(temperature, humidity)
        input_ids = [temperature.get("entity_id"), humidity.get("entity_id")]
        if availability != "current":
            metric = self._unavailable_comfort_metric(
                "outdoor_absolute_humidity", source="velair", entity_id=None,
                availability=availability
            )
            metric["unit"] = "g/m³"
            issue = {
                "missing": "source_or_input_missing",
                "stale": "source_or_input_stale",
                "invalid": "invalid_unit_or_value",
            }.get(availability)
            metric["issues"] = [issue] if issue else []
            metric["input_entity_ids"] = [
                item for item in dict.fromkeys(input_ids)
                if isinstance(item, str) and item
            ]
            return metric
        unit = self._comfort_temperature_unit(entity_id)
        value = absolute_humidity_g_m3(
            absolute_temperature(float(temperature["value"]), unit, CELSIUS),
            float(humidity["value"]),
        )
        return {
            "availability": "current" if value is not None else "invalid",
            **({"freshness": _comfort_combined_freshness(temperature, humidity)}
               if value is not None else {}),
            "condition": None, "entity_id": None,
            "metric": "outdoor_absolute_humidity", "source": "velair",
            "unit": "g/m³", "value": round(value, 2) if value is not None else None,
            "issues": [] if value is not None else ["invalid_unit_or_value"],
            "input_entity_ids": [
                item for item in dict.fromkeys(input_ids)
                if isinstance(item, str) and item
            ],
        }

    def _comfort_native_absolute_humidity_metric(
        self,
        entity_id: str,
        temperature: dict[str, object],
        humidity: dict[str, object],
    ) -> dict[str, object]:
        """Return a runtime-only indoor absolute-humidity dependency."""
        availability = self._comfort_dependency_availability(temperature, humidity)
        input_ids = [temperature.get("entity_id"), humidity.get("entity_id")]
        input_ids = [
            item for item in dict.fromkeys(input_ids)
            if isinstance(item, str) and item
        ]
        if availability != "current":
            issue = {
                "missing": "source_or_input_missing",
                "stale": "source_or_input_stale",
                "invalid": "invalid_unit_or_value",
            }.get(availability)
            return {
                "availability": availability,
                "condition": None,
                "entity_id": None,
                "metric": "indoor_absolute_humidity",
                "source": "velair",
                "unit": "g/m³",
                "value": None,
                "issues": [issue] if issue else [],
                "input_entity_ids": input_ids,
            }
        unit = self._comfort_temperature_unit(entity_id)
        value = absolute_humidity_g_m3(
            absolute_temperature(float(temperature["value"]), unit, CELSIUS),
            float(humidity["value"]),
        )
        return {
            "availability": "current" if value is not None else "invalid",
            **({"freshness": _comfort_combined_freshness(temperature, humidity)}
               if value is not None else {}),
            "condition": None,
            "entity_id": None,
            "metric": "indoor_absolute_humidity",
            "source": "velair",
            "unit": "g/m³",
            "value": value,
            "issues": [] if value is not None else ["invalid_unit_or_value"],
            "input_entity_ids": input_ids,
        }

    @staticmethod
    def _comfort_dependency_availability(*metrics: dict[str, object]) -> str:
        """Combine dependency availability for calculated outdoor data."""
        values = {metric.get("availability") for metric in metrics}
        if "not_monitored" in values:
            return "not_monitored"
        if "stale" in values:
            return "stale"
        if "invalid" in values:
            return "invalid"
        if values == {"current"}:
            return "current"
        return "missing"

    def _comfort_humidex_range_position(
        self,
        entity_id: str,
        config: ComfortData,
        humidex: dict[str, object],
    ) -> str | None:
        """Return the current Humidex position against configured temperature bounds."""
        value = humidex.get("value")
        minimum = config.get("temperature_min")
        maximum = config.get("temperature_max")
        if (
            humidex.get("availability") != "current"
            or not isinstance(value, int | float)
            or isinstance(value, bool)
            or not isinstance(minimum, int | float)
            or isinstance(minimum, bool)
            or not isinstance(maximum, int | float)
            or isinstance(maximum, bool)
        ):
            return None
        unit = self._comfort_temperature_unit(entity_id)
        return humidex_temperature_range_position(
            float(value),
            absolute_temperature(float(minimum), unit, CELSIUS),
            absolute_temperature(float(maximum), unit, CELSIUS),
        )

    def _comfort_derived_metric(
        self,
        entity_id: str,
        config: ComfortData,
        metric: str,
        temperature: dict[str, object],
        humidity: dict[str, object],
    ) -> dict[str, object]:
        """Return one optional derived environmental metric."""
        metric_config = config["derived_metrics"][metric]
        if not metric_config["enabled"]:
            return self._complete_derived_metric_payload(
                entity_id,
                metric,
                self._unavailable_comfort_metric(
                    metric,
                    source=metric_config["source"],
                    entity_id=metric_config.get("entity_id"),
                    availability="not_monitored",
                ),
                [],
            )

        if metric_config["source"] == "entity":
            source_entity_id = metric_config.get("entity_id")
            return self._complete_derived_metric_payload(
                entity_id,
                metric,
                self._comfort_external_derived_metric(
                    entity_id,
                    config,
                    metric,
                    source_entity_id,
                ),
                [source_entity_id],
            )

        input_entity_ids = [
            temperature.get("entity_id"),
            humidity.get("entity_id"),
        ]
        availability = self._native_derived_availability(temperature, humidity)
        if availability != "current":
            return self._complete_derived_metric_payload(
                entity_id,
                metric,
                self._unavailable_comfort_metric(
                    metric,
                    source="velair",
                    entity_id=None,
                    availability=availability,
                ),
                input_entity_ids,
            )
        temperature_value = temperature.get("value")
        humidity_value = humidity.get("value")
        if not isinstance(temperature_value, int | float) or not isinstance(
            humidity_value, int | float
        ):
            return self._complete_derived_metric_payload(
                entity_id,
                metric,
                self._unavailable_comfort_metric(
                    metric,
                    source="velair",
                    entity_id=None,
                    availability="missing",
                ),
                input_entity_ids,
            )
        unit = self._comfort_temperature_unit(entity_id)
        temperature_c = absolute_temperature(float(temperature_value), unit, CELSIUS)
        calculators = {
            "dew_point": dew_point_celsius,
            "absolute_humidity": absolute_humidity_g_m3,
            "humidex": humidex_celsius,
        }
        value = calculators[metric](temperature_c, float(humidity_value))
        if value is None:
            return self._complete_derived_metric_payload(
                entity_id,
                metric,
                self._unavailable_comfort_metric(
                    metric,
                    source="velair",
                    entity_id=None,
                    availability="invalid",
                ),
                input_entity_ids,
            )
        display_value = (
            absolute_temperature(value, CELSIUS, unit)
            if metric == "dew_point"
            else value
        )
        return self._complete_derived_metric_payload(
            entity_id,
            metric,
            {
                "availability": "current",
                "freshness": _comfort_combined_freshness(temperature, humidity),
                "condition": None,
                "entity_id": None,
                "metric": metric,
                "source": "velair",
                "issues": [],
                "unit": (
                    unit
                    if metric == "dew_point"
                    else "g/m³" if metric == "absolute_humidity" else None
                ),
                "value": round(display_value, 2),
            },
            input_entity_ids,
        )

    def _complete_derived_metric_payload(
        self,
        entity_id: str,
        metric: str,
        payload: dict[str, object],
        input_entity_ids: list[object],
    ) -> dict[str, object]:
        """Complete the stable runtime contract for one derived metric."""
        default_unit = (
            self._comfort_temperature_unit(entity_id)
            if metric == "dew_point"
            else ("g/m³" if metric == "absolute_humidity" else None)
        )
        payload.setdefault("issues", [])
        payload.setdefault("unit", default_unit)
        payload["input_entity_ids"] = list(
            dict.fromkeys(
                candidate
                for candidate in input_entity_ids
                if isinstance(candidate, str) and candidate
            )
        )
        return payload

    @staticmethod
    def _native_derived_availability(
        temperature: dict[str, object],
        humidity: dict[str, object],
    ) -> str:
        """Combine native source availability without hiding stale input."""
        availabilities = {
            temperature.get("availability"),
            humidity.get("availability"),
        }
        if "stale" in availabilities:
            return "stale"
        if availabilities == {"current"}:
            return "current"
        return "missing"

    def _comfort_external_derived_metric(
        self,
        entity_id: str,
        config: ComfortData,
        metric: str,
        source_entity_id: str | None,
    ) -> dict[str, object]:
        """Validate and normalize an external derived-metric entity."""
        if not source_entity_id:
            return self._unavailable_comfort_metric(
                metric, source="entity", entity_id=None, availability="missing",
            )
        state = self._comfort_state(source_entity_id)
        if not _comfort_state_available(state):
            return self._unavailable_comfort_metric(
                metric, source="entity", entity_id=source_entity_id,
                availability="missing",
            )
        value = _state_numeric_value(state)
        attributes = getattr(state, "attributes", {})
        source_unit = str(attributes.get("unit_of_measurement") or "").strip()
        target_unit = self._comfort_temperature_unit(entity_id)
        if metric == "dew_point":
            if source_unit not in (CELSIUS, FAHRENHEIT):
                value = None
            elif value is not None:
                value_c = absolute_temperature(value, source_unit, CELSIUS)
                value = absolute_temperature(value_c, CELSIUS, target_unit)
            unit = target_unit
        elif metric == "humidex":
            if source_unit in (CELSIUS, FAHRENHEIT) and value is not None:
                value = absolute_temperature(value, source_unit, CELSIUS)
            elif source_unit:
                value = None
            unit = None
        else:
            normalized_unit = source_unit.lower().replace(" ", "").replace("³", "3")
            if normalized_unit in ("mg/m3", "mg/m^3") and value is not None:
                value /= 1000
            elif normalized_unit not in ("g/m3", "g/m^3"):
                value = None
            if value is not None and value < 0:
                value = None
            unit = "g/m³"
        if value is None:
            payload = self._unavailable_comfort_metric(
                metric, source="entity", entity_id=source_entity_id,
                availability="invalid",
            )
            payload["unit"] = unit
            payload["issues"] = ["invalid_unit_or_value"]
            return payload
        freshness = _comfort_state_freshness(state, config["stale_after_minutes"])
        if freshness == "stale":
            return self._unavailable_comfort_metric(
                metric, source="entity", entity_id=source_entity_id,
                availability="stale", value=value,
            )
        return {
            "availability": "current", "freshness": freshness,
            "condition": None, "entity_id": source_entity_id,
            "metric": metric, "source": "entity", "issues": [],
            "unit": unit, "value": round(value, 2),
        }

    def _comfort_temperature_unit(self, entity_id: str) -> str:
        """Return a supported runtime temperature unit for Comfort output."""
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if callable(unit_getter) else CELSIUS
        return FAHRENHEIT if unit == FAHRENHEIT else CELSIUS

    @staticmethod
    def _comfort_environment_condition(
        temperature: dict[str, object],
        humidity: dict[str, object],
    ) -> str:
        """Combine current temperature and humidity into a human condition."""
        temperature_condition = (
            temperature.get("condition")
            if temperature.get("availability") == "current"
            else None
        )
        humidity_condition = (
            humidity.get("condition")
            if humidity.get("availability") == "current"
            else None
        )
        if isinstance(temperature_condition, str) and isinstance(
            humidity_condition, str
        ):
            combinations = {
                ("cold", "dry"): "cold_and_dry",
                ("cold", "comfortable"): "cold",
                ("cold", "humid"): "cold_and_humid",
                ("comfortable", "dry"): "dry",
                ("comfortable", "comfortable"): "comfortable",
                ("comfortable", "humid"): "humid",
                ("hot", "dry"): "hot_and_dry",
                ("hot", "comfortable"): "hot",
                ("hot", "humid"): "hot_and_humid",
            }
            return combinations[(temperature_condition, humidity_condition)]
        if isinstance(temperature_condition, str):
            if (
                temperature_condition == "comfortable"
                and humidity.get("availability") != "not_monitored"
            ):
                return "temperature_comfortable"
            return temperature_condition
        if isinstance(humidity_condition, str):
            if humidity_condition == "comfortable":
                return "humidity_comfortable"
            return humidity_condition
        return "no_readings"

    @staticmethod
    def _comfort_air_quality(co2: dict[str, object]) -> str:
        """Return the current air-quality assessment from CO2."""
        if co2.get("availability") == "not_monitored":
            return "not_monitored"
        if co2.get("availability") != "current":
            return "unavailable"
        condition = co2.get("condition")
        return condition if isinstance(condition, str) else "unavailable"

    def _comfort_temperature_sources(
        self, entity_id: str, config: ComfortData,
    ) -> tuple[str, str | None]:
        """Resolve one preferred source and one distinct physical backup."""
        room_sensor = self._comfort_preconditioning(entity_id).get(
            "room_temperature_entity_id"
        )
        default = room_sensor or entity_id
        preferred = config.get("temperature_entity_id") or default
        if preferred == entity_id:
            return preferred, None
        fallback = default if preferred != default else entity_id
        if fallback == entity_id:
            state = self._comfort_state(entity_id)
            if "current_temperature" not in getattr(state, "attributes", {}):
                return preferred, None
        return preferred, fallback

    def _comfort_temperature_metric(
        self,
        entity_id: str,
        config: ComfortData,
    ) -> dict[str, object]:
        """Use the preferred reading, with an explicitly enabled default backup."""
        preferred, fallback = self._comfort_temperature_sources(entity_id, config)
        source = "sensor" if config.get("temperature_entity_id") else "room_sensor"
        metric = self._comfort_temperature_reading(entity_id, config, preferred, source)
        fallback_source = (
            "climate" if fallback == entity_id else "room_sensor"
        ) if fallback else None
        using_fallback = False
        if (
            config["temperature_fallback_enabled"]
            and fallback
            and metric["availability"] == "missing"
        ):
            backup = self._comfort_temperature_reading(
                entity_id, config, fallback, fallback_source
            )
            if backup["availability"] == "current":
                metric = backup
                using_fallback = True
        return {
            **metric,
            "fallback_entity_id": fallback,
            "fallback_source": fallback_source,
            "using_fallback": using_fallback,
        }

    def _comfort_temperature_reading(
        self, entity_id: str, config: ComfortData, source_entity_id: str, source: str,
    ) -> dict[str, object]:
        """Normalize a Comfort reading without changing any control reference."""
        if source_entity_id.startswith("climate."):
            source = "climate"

        state = self._comfort_state(source_entity_id)
        value = None
        freshness = "unverified"
        if _comfort_state_available(state):
            if source == "climate":
                value = _state_temperature(state)
                if value is not None and source_entity_id != entity_id:
                    target_unit = self._comfort_temperature_unit(entity_id)
                    source_unit = state_temperature_unit(state, target_unit)
                    value = round(
                        absolute_temperature(value, source_unit, target_unit), 6
                    )
            else:
                reading = _state_numeric_value(state)
                if reading is not None:
                    target_unit = self._comfort_temperature_unit(entity_id)
                    source_unit = state_temperature_unit(state, target_unit)
                    value = round(
                        absolute_temperature(reading, source_unit, target_unit), 6
                    )
                freshness = _comfort_state_freshness(
                    state, config["stale_after_minutes"]
                )
        return self._comfort_range_metric(
            value,
            freshness == "stale" and value is not None,
            freshness=freshness,
            source=source,
            entity_id=source_entity_id,
            metric="temperature",
            minimum=config["temperature_min"],
            maximum=config["temperature_max"],
        )

    def _comfort_humidity_metric(
        self,
        entity_id: str,
        config: ComfortData,
        comfort_zone: dict[str, object],
    ) -> dict[str, object]:
        """Use an optional measured-humidity backup without changing sources."""
        if not config["humidity_enabled"]:
            return {
                **self._unavailable_comfort_metric(
                    "humidity", source="disabled", entity_id=None,
                    availability="not_monitored",
                ),
                "fallback_entity_id": None,
                "fallback_source": None,
                "using_fallback": False,
            }

        preferred, fallback = self._comfort_humidity_sources(entity_id, config)
        metric = self._comfort_humidity_reading(
            preferred, config, comfort_zone,
            automatic_source=not config.get("humidity_entity_id"),
        )
        using_fallback = False
        if (
            config["humidity_fallback_enabled"]
            and fallback
            and metric["availability"] == "missing"
        ):
            backup = self._comfort_humidity_reading(fallback, config, comfort_zone)
            if backup["availability"] == "current":
                metric = backup
                using_fallback = True
        return {
            **metric,
            "fallback_entity_id": fallback,
            "fallback_source": "climate" if fallback else None,
            "using_fallback": using_fallback,
        }

    def _comfort_humidity_sources(
        self, entity_id: str, config: ComfortData,
    ) -> tuple[str, str | None]:
        """Offer only the physical climate's measured humidity as a backup."""
        preferred = config.get("humidity_entity_id") or entity_id
        if not config["humidity_enabled"] or preferred == entity_id:
            return preferred, None
        state = self._comfort_state(entity_id)
        has_measurement = "current_humidity" in getattr(state, "attributes", {})
        return preferred, entity_id if has_measurement else None

    def _comfort_humidity_reading(
        self, source_entity_id: str, config: ComfortData,
        comfort_zone: dict[str, object], *, automatic_source: bool = False,
    ) -> dict[str, object]:
        """Read measured humidity, never the climate target humidity."""
        source = "sensor"
        if source_entity_id.startswith("climate."):
            source = "climate"
            state = self._comfort_state(source_entity_id)
            if not _comfort_state_available(state):
                return self._unavailable_comfort_metric(
                    "humidity", source="climate", entity_id=source_entity_id,
                    availability="missing",
                )
            if automatic_source and "current_humidity" not in getattr(state, "attributes", {}):
                return self._unavailable_comfort_metric(
                    "humidity", source="missing", entity_id=None,
                    availability="not_monitored",
                )

        state = self._comfort_state(source_entity_id)
        freshness = "unverified"
        value = None
        if _comfort_state_available(state):
            if source == "climate":
                value = _state_numeric_humidity(state)
            else:
                value = _state_numeric_value(state)
                freshness = _comfort_state_freshness(
                    state, config["stale_after_minutes"]
                )
        if value is not None and not 0 <= value <= 100:
            value = None
        stale = freshness == "stale" and value is not None
        effective = comfort_zone.get("effective_humidity_range")
        if not isinstance(effective, dict):
            if stale:
                return self._unavailable_comfort_metric(
                    "humidity", source=source, entity_id=source_entity_id,
                    availability="stale", value=value,
                )
            if value is None:
                return self._unavailable_comfort_metric(
                    "humidity", source=source, entity_id=source_entity_id,
                    availability="missing",
                )
            return {
                "availability": "current", "freshness": freshness,
                "condition": None, "entity_id": source_entity_id,
                "metric": "humidity", "source": source, "value": value,
                "effective_range_available": False,
            }
        return self._comfort_range_metric(
            value, stale, freshness=freshness,
            source=source, entity_id=source_entity_id,
            metric="humidity",
            minimum=float(effective["minimum"]),
            maximum=float(effective["maximum"]),
        )

    def _comfort_co2_metric(self, config: ComfortData) -> dict[str, object]:
        """Return comfort CO2 metric details."""
        source_entity_id = config.get("co2_entity_id")
        if not source_entity_id:
            return self._unavailable_comfort_metric(
                "co2",
                source="missing",
                entity_id=None,
                availability="not_monitored",
            )

        value, freshness = self._comfort_numeric_state_value(
            source_entity_id, "co2", config
        )
        if freshness == "stale" and value is not None:
            return self._unavailable_comfort_metric(
                "co2",
                source="sensor",
                entity_id=source_entity_id,
                availability="stale",
                value=value,
            )
        if value is None:
            return self._unavailable_comfort_metric(
                "co2",
                source="sensor",
                entity_id=source_entity_id,
                availability="missing",
            )
        if value >= config["co2_poor"]:
            condition = "poor"
        elif value >= config["co2_attention"]:
            condition = "elevated"
        else:
            condition = "good"

        return {
            "availability": "current",
            "freshness": freshness,
            "condition": condition,
            "entity_id": source_entity_id,
            "max": config["co2_poor"],
            "attention": config["co2_attention"],
            "metric": "co2",
            "source": "sensor",
            "value": value,
        }

    def _comfort_range_metric(
        self,
        value: float | None,
        stale: bool,
        *,
        freshness: str,
        source: str,
        entity_id: str | None,
        metric: str,
        minimum: float,
        maximum: float,
    ) -> dict[str, object]:
        """Return the condition for one ranged comfort metric."""
        if stale:
            return self._unavailable_comfort_metric(
                metric,
                source=source,
                entity_id=entity_id,
                availability="stale",
                value=value,
                minimum=minimum,
                maximum=maximum,
            )
        if value is None:
            return self._unavailable_comfort_metric(
                metric,
                source=source,
                entity_id=entity_id,
                availability="missing",
                minimum=minimum,
                maximum=maximum,
            )

        condition = "comfortable"
        if value < minimum:
            condition = "cold" if metric == "temperature" else "dry"
        elif value > maximum:
            condition = "hot" if metric == "temperature" else "humid"

        return {
            "availability": "current",
            "freshness": freshness,
            "condition": condition,
            "entity_id": entity_id,
            "metric": metric,
            "min": minimum,
            "max": maximum,
            "source": source,
            "value": value,
        }

    def _unavailable_comfort_metric(
        self,
        metric: str,
        *,
        source: str,
        entity_id: str | None,
        availability: str,
        value: float | None = None,
        minimum: float | None = None,
        maximum: float | None = None,
    ) -> dict[str, object]:
        """Return a missing, stale, or unmonitored metric payload."""
        payload: dict[str, object] = {
            "availability": availability,
            "condition": None,
            "entity_id": entity_id,
            "metric": metric,
            "source": source,
            "value": value,
        }
        if metric in ("dew_point", "absolute_humidity", "humidex"):
            issue = {
                "missing": "source_or_input_missing",
                "stale": "source_or_input_stale",
                "invalid": "invalid_unit_or_value",
            }.get(availability)
            payload["issues"] = [issue] if issue is not None else []
        if minimum is not None:
            payload["min"] = minimum
        if maximum is not None:
            payload["max"] = maximum
        return payload

    def _comfort_numeric_state_value(
        self,
        entity_id: str,
        metric: str,
        config: ComfortData,
    ) -> tuple[float | None, str]:
        """Return a direct sensor reading and report freshness."""
        state = self._comfort_state(entity_id)
        if not _comfort_state_available(state):
            return None, "unverified"
        return (
            _state_numeric_value(state),
            _comfort_state_freshness(state, config["stale_after_minutes"]),
        )

    def _comfort_candidate_entities(self) -> set[str]:
        """Return entities that should wake comfort recalculation."""
        entity_ids: set[str] = set()
        for entity_id, config in self.get_comfort_settings().items():
            if not config["enabled"]:
                continue

            entity_ids.add(entity_id)
            preconditioning = self._comfort_preconditioning(entity_id)
            for candidate in (
                config.get("temperature_entity_id"),
                config.get("humidity_entity_id") if config["humidity_enabled"] else None,
                config.get("co2_entity_id"),
                outdoor_source(self._outdoor_data, config, "temperature")
                if config["outdoor_comparison_enabled"] else None,
                outdoor_source(self._outdoor_data, config, "humidity")
                if config["outdoor_comparison_enabled"] else None,
                preconditioning.get("room_temperature_entity_id"),
                *(
                    metric_config.get("entity_id")
                    for metric_config in config["derived_metrics"].values()
                    if metric_config["enabled"]
                    and metric_config["source"] == "entity"
                ),
            ):
                if candidate:
                    entity_ids.add(candidate)
        return entity_ids

    def _comfort_report_sources(self) -> list[tuple[str, int]]:
        """Return direct monitored sources and their per-zone expiry limits."""
        sources: list[tuple[str, int]] = []
        for entity_id, config in self.get_comfort_settings().items():
            if not config["enabled"]:
                continue
            preferred, fallback = self._comfort_temperature_sources(entity_id, config)
            candidates = [
                preferred,
                fallback if config["temperature_fallback_enabled"] else None,
                config.get("humidity_entity_id") if config["humidity_enabled"] else None,
                config.get("co2_entity_id"),
            ]
            if config["outdoor_comparison_enabled"]:
                candidates.extend((
                    outdoor_source(self._outdoor_data, config, "temperature"),
                    outdoor_source(self._outdoor_data, config, "humidity"),
                ))
            candidates.extend(
                metric_config.get("entity_id")
                for metric_config in config["derived_metrics"].values()
                if metric_config["enabled"] and metric_config["source"] == "entity"
            )
            sources.extend(
                (candidate, config["stale_after_minutes"])
                for candidate in candidates
                if isinstance(candidate, str) and not candidate.startswith("climate.")
            )
        return sources

    def _refresh_comfort_listener(self) -> None:
        """Prepare conservative source ownership when Comfort settings change."""
        source_zones: dict[str, set[str]] = {}
        report_zones: dict[str, dict[str, int]] = {}
        for entity_id, config in self.get_comfort_settings().items():
            if not config["enabled"]:
                continue
            preferred, fallback = self._comfort_temperature_sources(entity_id, config)
            sources = {entity_id, preferred,
                       self._comfort_preconditioning(entity_id).get("room_temperature_entity_id")}
            direct = {preferred}
            if config["temperature_fallback_enabled"]:
                sources.add(fallback)
                direct.add(fallback)
            for source in (config.get("humidity_entity_id") if config["humidity_enabled"] else None,
                           config.get("co2_entity_id")):
                sources.add(source)
                direct.add(source)
            if config["outdoor_comparison_enabled"]:
                for source in (outdoor_source(self._outdoor_data, config, "temperature"),
                               outdoor_source(self._outdoor_data, config, "humidity")):
                    sources.add(source)
                    direct.add(source)
            for metric in config["derived_metrics"].values():
                if metric["enabled"] and metric["source"] == "entity":
                    sources.add(metric.get("entity_id"))
                    direct.add(metric.get("entity_id"))
            for source in sources:
                if isinstance(source, str) and source:
                    source_zones.setdefault(source, set()).add(entity_id)
            for source in direct:
                if isinstance(source, str) and source and not source.startswith("climate."):
                    report_zones.setdefault(source, {})[entity_id] = config["stale_after_minutes"]
        entity_ids = sorted(source_zones)
        report_ids = frozenset(report_zones)
        next_entities = tuple(entity_ids)
        if next_entities == self._comfort_entities and report_ids == self._comfort_report_entities:
            self._comfort_source_zones = {source: frozenset(zones) for source, zones in source_zones.items()}
            self._comfort_report_source_zones = report_zones
            self._schedule_comfort_expiry()
            return
        self._clear_comfort_listener()
        # Clearing old listeners must not discard the newly prepared ownership.
        self._comfort_source_zones = {source: frozenset(zones) for source, zones in source_zones.items()}
        self._comfort_report_source_zones = report_zones
        self._comfort_entities = next_entities
        self._comfort_report_entities = report_ids
        if not entity_ids:
            self._comfort_assessment_snapshots.clear()
            return
        self._async_update_comfort_snapshots(fire_events=False)
        self._unsub_comfort_listener = async_track_state_change_event(
            self._hass, entity_ids, self._handle_comfort_state_change)
        if report_ids:
            self._unsub_comfort_report_listener = async_track_state_report_event(
                self._hass, sorted(report_ids), self._handle_comfort_state_reported)
        self._schedule_comfort_expiry()

    def _comfort_affected_entities(self, source):
        """Include pending configuration edits without evaluating foreign zones."""
        return (set(self._comfort_source_zones.get(source, ()))
                | self._comfort_projection.configuration_changes() | self._comfort_retry_entities)

    @callback
    def _publish_comfort_updates(self, entities) -> None:
        """Publish only physical Comfort changes, without scheduler planning."""
        entities = set(entities) | self._comfort_unpublished_changes
        if not entities:
            return
        if self._projection_save_depth or self._schedule_projection.preparing:
            self._comfort_unpublished_changes.update(entities)
            self._queue_ready_publication()
            return
        self._observation_epoch += 1
        if self._observation_values is not None:
            self._observation_values.clear()
        with self.observation_snapshot(prepared=True):
            async_dispatcher_send(self._hass, SIGNAL_COMFORT_UPDATED, frozenset(entities))
        self._comfort_unpublished_changes.difference_update(entities)

    @callback
    def _handle_comfort_state_change(self, event) -> None:
        """Refresh the assessment after a tracked entity changes."""
        entity_id = event.data.get("entity_id")
        if not isinstance(entity_id, str) or entity_id not in self._comfort_entities:
            return
        with self.observation_snapshot(prepared=True):
            changed = set()
            self._async_update_comfort_snapshots(
                fire_events=True, entities=self._comfort_affected_entities(entity_id), changed_entities=changed)
            self._publish_comfort_updates(changed)
            if entity_id in self._comfort_report_entities:
                self._schedule_comfort_expiry()

    @callback
    def _handle_comfort_state_reported(self, event) -> None:
        """Refresh freshness when a direct sensor republishes the same value."""
        entity_id = event.data.get("entity_id")
        if entity_id not in self._comfort_report_entities:
            return
        with self.observation_snapshot(prepared=True):
            changed = set()
            self._async_update_comfort_snapshots(
                fire_events=True, entities=self._comfort_affected_entities(entity_id), changed_entities=changed)
            self._publish_comfort_updates(changed)
            self._schedule_comfort_expiry()

    def _schedule_comfort_expiry(self) -> None:
        """Arm one timer for the next direct-source report deadline."""
        self._clear_comfort_expiry_timer()
        if self._stopped:
            return
        now = dt_util.now()
        deadlines = {}
        for entity_id, zones in self._comfort_report_source_zones.items():
            state = self.climate_state(entity_id)
            if not _comfort_state_available(state) or _state_numeric_value(state) is None:
                continue
            last_reported = getattr(state, "last_reported", None)
            if last_reported is None:
                continue
            for zone, minutes in zones.items():
                try:
                    deadline = last_reported + timedelta(minutes=minutes)
                    if deadline > now:
                        deadlines[zone] = min(deadlines.get(zone, deadline), deadline)
                except TypeError:
                    continue
        self._comfort_expiry_deadlines = deadlines
        if deadlines:
            self._unsub_comfort_expiry_timer = async_track_point_in_time(
                self._hass, self._handle_comfort_expiry, min(deadlines.values()))

    @callback
    def _handle_comfort_expiry(self, now: datetime) -> None:
        """Publish only assessments whose direct-source deadline was crossed."""
        self._unsub_comfort_expiry_timer = None
        if self._stopped:
            return
        with self.observation_snapshot(prepared=True):
            changed = set()
            affected = {entity for entity, deadline in self._comfort_expiry_deadlines.items()
                        if deadline <= now}
            affected.update(self._comfort_projection.configuration_changes())
            self._async_update_comfort_snapshots(
                fire_events=True, entities=affected, changed_entities=changed)
            self._publish_comfort_updates(changed)
            self._schedule_comfort_expiry()

    def _clear_comfort_expiry_timer(self) -> None:
        """Cancel the pending Comfort freshness deadline."""
        if self._unsub_comfort_expiry_timer is not None:
            self._unsub_comfort_expiry_timer()
            self._unsub_comfort_expiry_timer = None

    def _async_update_comfort_snapshots(self, *, fire_events: bool, entities=None,
                                       changed_entities=None) -> bool:
        """Reconcile affected assessments, broadening after outward callbacks."""
        with self.observation_snapshot(prepared=True):
            changed = set()
            pending = []
            visited = set()
            entity_id = None
            self._comfort_update_collectors.append(changed)
            try:
                configured = self._configured_physical_entities() if entities is None else None
                selected = (self._comfort_projection.enabled_entities(configured) if configured is not None
                            else tuple(entity for entity in entities
                                       if self._comfort_projection._context(entity)[0][0]))
                pending = list(selected)
                visited = set()
                broadened = False
                for entity_id in pending:
                    if entity_id in visited:
                        continue
                    visited.add(entity_id)
                    assessment = self._comfort_projection.current(entity_id, detached=False)
                    self._comfort_retry_entities.discard(entity_id)
                    snapshot = self._comfort_snapshot(assessment)
                    previous = self._comfort_assessment_snapshots.get(entity_id)
                    self._comfort_assessment_snapshots[entity_id] = snapshot
                    if previous is None or previous == snapshot:
                        continue
                    changed.add(entity_id)
                    if fire_events and self._comfort_event_snapshot(previous) != self._comfort_event_snapshot(snapshot):
                        with self.observation_callback_boundary():
                            self._async_fire_comfort_assessment_changed(
                                entity_id, deepcopy(assessment),
                                previous_range_summary=self._comfort_range_summary_from_snapshot(previous))
                        if not broadened:
                            # External synchronous listeners can change another
                            # zone before its ordinary HA/config listener runs.
                            pending.extend(entity for entity in self._configured_physical_entities()
                                           if entity not in visited)
                            broadened = True
                if configured is not None:
                    enabled = set(self._comfort_projection.enabled_entities(configured))
                    for entity_id in set(self._comfort_assessment_snapshots) - enabled:
                        self._comfort_assessment_snapshots.pop(entity_id, None)
                        changed.add(entity_id)
                else:
                    for entity_id in set(entities) - visited:
                        if self._comfort_assessment_snapshots.pop(entity_id, None) is not None:
                            changed.add(entity_id)
            except Exception:
                self._comfort_retry_entities.update(set(pending) - visited)
                if entity_id is not None:
                    self._comfort_retry_entities.add(entity_id)
                self._comfort_unpublished_changes.update(changed)
                raise
            finally:
                self._comfort_update_collectors.pop()
                for collector in self._comfort_update_collectors:
                    collector.update(changed)
                if changed_entities is not None:
                    changed_entities.update(changed)
            return bool(changed)

    def _comfort_snapshot(self, assessment: dict[str, object]) -> tuple[object, ...]:
        """Return a snapshot that changes when visible comfort data changes."""
        return (
            assessment.get("condition"),
            assessment.get("air_quality"),
            assessment.get("data_quality"),
            tuple(assessment.get("data_issues", [])),
            self._comfort_range_summary_snapshot(assessment.get("range_summary")),
            self._comfort_metric_snapshot(assessment.get("temperature")),
            self._comfort_metric_snapshot(assessment.get("humidity")),
            self._comfort_metric_snapshot(assessment.get("co2")),
            tuple(
                self._comfort_metric_snapshot(metric)
                for metric in (
                    assessment.get("derived_metrics", {}).values()
                    if isinstance(assessment.get("derived_metrics"), dict)
                    else ()
                )
            ),
            tuple(
                self._comfort_derived_event_metric_snapshot(metric)
                for metric in (
                    assessment.get("derived_metrics", {}).values()
                    if isinstance(assessment.get("derived_metrics"), dict)
                    else ()
                )
            ),
            tuple(
                (
                    insight.get("code"),
                    insight.get("kind"),
                    insight.get("tone"),
                    tuple(insight.get("metrics", [])),
                )
                for insight in (
                    assessment.get("insights", [])
                    if isinstance(assessment.get("insights"), list)
                    else ()
                )
                if isinstance(insight, dict)
            ),
            self._comfort_outdoor_snapshot(assessment.get("outdoor")),
            self._comfort_outdoor_event_snapshot(assessment.get("outdoor")),
            self._comfort_zone_snapshot(assessment.get("comfort_zone")),
            self._comfort_ventilation_snapshot(
                assessment.get("ventilation_opportunity")
            ),
        )

    @staticmethod
    def _comfort_event_snapshot(snapshot: tuple[object, ...]) -> tuple[object, ...]:
        """Return the public automation-event portion of a comfort snapshot."""
        return (
            *snapshot[:4],
            snapshot[4] if len(snapshot) > 4 else (),
            snapshot[9] if len(snapshot) > 9 else (),
            snapshot[10] if len(snapshot) > 10 else (),
            snapshot[12] if len(snapshot) > 12 else (),
            snapshot[14] if len(snapshot) > 14 else (),
        )

    @staticmethod
    def _comfort_ventilation_snapshot(
        projection: object,
    ) -> tuple[object, ...] | None:
        """Return stable automation semantics for ventilation guidance."""
        if not isinstance(projection, dict):
            return None
        return (
            projection.get("state"),
            projection.get("evaluation_scope"),
            tuple(projection.get("potential_effects", [])),
            tuple(projection.get("blocked_by", [])),
            projection.get("reason"),
        )

    @staticmethod
    def _comfort_zone_snapshot(zone: object) -> tuple[object, ...] | None:
        """Return stable configured and effective comfort-zone semantics."""
        if not isinstance(zone, dict):
            return None
        points = zone.get("points")
        points = points if isinstance(points, list) else []
        effective = zone.get("effective_humidity_range")
        effective = effective if isinstance(effective, dict) else {}
        return (
            zone.get("model"),
            zone.get("temperature_min"),
            zone.get("temperature_max"),
            tuple(
                (
                    point.get("temperature"),
                    point.get("humidity_min"),
                    point.get("humidity_max"),
                )
                for point in points
                if isinstance(point, dict)
            ),
            effective.get("temperature"),
            effective.get("minimum"),
            effective.get("maximum"),
        )

    @staticmethod
    def _comfort_range_summary_snapshot(summary: object) -> tuple[object, ...] | None:
        """Return stable backend-owned range semantics."""
        if not isinstance(summary, dict):
            return None
        positions = summary.get("positions")
        positions = positions if isinstance(positions, dict) else {}
        return (
            summary.get("status"),
            summary.get("thermal_relation"),
            positions.get("temperature"),
            positions.get("humidity"),
            positions.get("humidex"),
        )

    @staticmethod
    def _comfort_range_summary_from_snapshot(
        snapshot: tuple[object, ...],
    ) -> dict[str, object] | None:
        """Restore the previous public range summary from a cached snapshot."""
        if len(snapshot) <= 4:
            return None
        summary = snapshot[4]
        if not isinstance(summary, tuple) or len(summary) != 5:
            return None
        return {
            "status": summary[0],
            "thermal_relation": summary[1],
            "positions": {
                "temperature": summary[2],
                "humidity": summary[3],
                "humidex": summary[4],
            },
        }

    @classmethod
    def _comfort_outdoor_snapshot(cls, outdoor: object) -> tuple[object, ...] | None:
        """Return visible outdoor values for entity refreshes."""
        if not isinstance(outdoor, dict):
            return None
        comparison = outdoor.get("comparison")
        comparison = comparison if isinstance(comparison, dict) else {}
        return (
            outdoor.get("data_quality"),
            tuple(outdoor.get("data_issues", [])),
            cls._comfort_metric_snapshot(outdoor.get("temperature")),
            cls._comfort_metric_snapshot(outdoor.get("humidity")),
            cls._comfort_metric_snapshot(outdoor.get("indoor_absolute_humidity")),
            cls._comfort_metric_snapshot(outdoor.get("absolute_humidity")),
            tuple(
                sorted(
                    (
                        outdoor.get("guidance_thresholds")
                        if isinstance(outdoor.get("guidance_thresholds"), dict)
                        else {}
                    ).items()
                )
            ),
            tuple(
                tuple(sorted(item.items())) if isinstance(item, dict) else None
                for item in comparison.values()
            ),
        )

    @staticmethod
    def _comfort_outdoor_event_snapshot(outdoor: object) -> tuple[object, ...] | None:
        """Return semantic outdoor state without volatile numeric deltas."""
        if not isinstance(outdoor, dict):
            return None
        comparison = outdoor.get("comparison")
        comparison = comparison if isinstance(comparison, dict) else {}
        return (
            outdoor.get("data_quality"),
            tuple(outdoor.get("data_issues", [])),
            tuple(
                (
                    name,
                    metric.get("availability"),
                    tuple(metric.get("issues", [])),
                )
                for name in (
                    "temperature",
                    "humidity",
                    "indoor_absolute_humidity",
                    "absolute_humidity",
                )
                if isinstance((metric := outdoor.get(name)), dict)
            ),
            tuple(
                (
                    name,
                    item.get("availability"),
                    item.get("effect"),
                    item.get("potential"),
                    tuple(item.get("blocked_by", [])),
                )
                for name, item in comparison.items()
                if isinstance(item, dict)
            ),
        )

    @staticmethod
    def _comfort_derived_event_metric_snapshot(
        metric: object,
    ) -> tuple[object, ...] | None:
        """Return semantic derived state without volatile numeric readings."""
        if not isinstance(metric, dict):
            return None
        return (
            metric.get("availability"),
            metric.get("condition"),
            metric.get("source"),
            metric.get("entity_id"),
            metric.get("unit"),
            metric.get("temperature_range_position"),
            tuple(metric.get("issues", [])),
        )

    @staticmethod
    def _comfort_metric_snapshot(metric: object) -> tuple[object, ...] | None:
        """Return the visible payload portion for one comfort metric."""
        if not isinstance(metric, dict):
            return None
        return (
            metric.get("availability"),
            metric.get("freshness"),
            metric.get("condition"),
            metric.get("value"),
            metric.get("entity_id"),
            metric.get("unit"),
            metric.get("fallback_entity_id"),
            metric.get("fallback_source"),
            metric.get("using_fallback"),
        )

    def _clear_comfort_listener(self) -> None:
        """Stop Comfort state/report listeners and its one-shot timer."""
        self._clear_comfort_expiry_timer()
        if self._unsub_comfort_listener is not None:
            self._unsub_comfort_listener()
            self._unsub_comfort_listener = None
        if self._unsub_comfort_report_listener is not None:
            self._unsub_comfort_report_listener()
            self._unsub_comfort_report_listener = None
        self._comfort_entities = ()
        self._comfort_report_entities = frozenset()
        self._comfort_source_zones.clear()
        self._comfort_report_source_zones.clear()
        self._comfort_expiry_deadlines.clear()
        self._comfort_retry_entities.clear()
        self._comfort_unpublished_changes.clear()

    def _clear_timer(self) -> None:
        """Cancel the active timer if one exists."""
        self._timer_generation += 1
        if self._unsub_timer is not None:
            self._unsub_timer()
            self._unsub_timer = None

    @callback
    @measure_save_phase("notify")
    def _async_write_state(self) -> None:
        """Notify entities that scheduler state changed."""
        if self._schedule_projection.preparing:
            self._projection_publish_pending = True
            self._projection_full_reprepare = True
            self._projection_publish_reprepare = True
            self._observation_epoch += 1
            if self._observation_values is not None:
                self._observation_values.clear()
            return
        if self._projection_save_depth or self._projection_started and not self.projection_horizon_ready():
            self._queue_ready_publication()
            return
        publication = self._projection_publication_revision
        self._prepare_runtime_projection()
        if publication != self._projection_publication_revision:
            return
        self._projection_publication_revision += 1
        self._next_effective_event_cache = None
        self._observation_epoch += 1
        if self._observation_values is not None:
            self._observation_values.clear()
            self._observation_at = dt_util.now()
        # The full publication includes all Comfort observations. Clear only
        # prior work; callbacks may enqueue new changes while dispatching.
        self._comfort_unpublished_changes.clear()
        with self.observation_snapshot(prepared=True):
            async_dispatcher_send(self._hass, SIGNAL_SCHEDULER_UPDATED)

    @callback
    def _async_publish_operation_status(self) -> None:
        """Publish progress without rebuilding climate scheduling or entities."""
        self._observation_epoch += 1
        if self._observation_values is not None:
            self._observation_values.clear()
        with self.observation_snapshot(prepared=True):
            async_dispatcher_send(self._hass, SIGNAL_OPERATION_UPDATED)

    def _begin_operation(
        self,
        kind: Literal["mode_change", "profile_activation", "profile_selection"],
        target_id: str | None,
        total: int,
    ) -> None:
        """Publish the start of one runtime-only sequential operation."""
        self._operation_status = {
            "id": uuid4().hex,
            "kind": kind,
            "state": "running",
            "target_id": target_id,
            "completed": 0,
            "total": total,
            "current_entity_id": None,
            "failed_entity_ids": [],
            "deferred_entity_ids": [],
            "started_at": dt_util.now().isoformat(),
            "finished_at": None,
            "error_code": None,
            "error_message": None,
        }
        self._async_publish_operation_status()

    def _mark_operation_entity_failed(self, entity_id: str) -> None:
        """Record one per-climate processing failure without stopping the operation."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        if entity_id not in operation["failed_entity_ids"]:
            operation["failed_entity_ids"].append(entity_id)

    def _set_operation_total(self, total: int) -> None:
        """Reconcile progress after execution authority is revalidated."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        if operation["total"] == total:
            return
        operation["total"] = total
        operation["completed"] = min(operation["completed"], total)
        self._async_publish_operation_status()

    def _mark_operation_entity_deferred(self, entity_id: str) -> None:
        """Record delivery queued for retry/reconnection, not a transition error."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        if entity_id not in operation["deferred_entity_ids"]:
            operation["deferred_entity_ids"].append(entity_id)

    def _start_operation_entity(self, entity_id: str) -> None:
        """Publish the climate currently being processed."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        operation["current_entity_id"] = entity_id
        self._async_publish_operation_status()

    def _advance_operation(self, entity_id: str) -> None:
        """Publish that one climate has been processed."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        operation["current_entity_id"] = entity_id
        operation["completed"] = min(
            operation["completed"] + 1,
            operation["total"],
        )
        self._async_publish_operation_status()

    def _finish_operation(
        self,
        *,
        failed: bool = False,
        error_code: Literal["cancelled", "operation_failed"] | None = None,
        error_message: str | None = None,
    ) -> None:
        """Publish the terminal state of the current runtime-only operation."""
        operation = self._operation_status
        if operation is None or operation["state"] != "running":
            return
        operation["state"] = (
            "failed"
            if failed
            else (
                "completed_with_errors"
                if operation["failed_entity_ids"]
                else "completed"
            )
        )
        operation["current_entity_id"] = None
        operation["finished_at"] = dt_util.now().isoformat()
        operation["error_code"] = error_code if failed else None
        operation["error_message"] = error_message if failed else None
        self._async_write_state()

    def _async_fire_event(self, event_name: str, event_data: dict) -> None:
        """Fire a Home Assistant event for automation triggers."""
        self._hass.bus.async_fire(
            EVENT_VELAIR,
            {
                "domain": DOMAIN,
                "event": event_name,
                **event_data,
            },
        )

    def _async_fire_scheduler_mode_changed(
        self,
        mode: str,
        *,
        previous_mode: str,
        paused_until: str | None,
        paused_started_at: str | None,
    ) -> None:
        """Fire an event when the scheduler mode changes."""
        data = {
            "mode": mode,
            "previous_mode": previous_mode,
            "paused_until": paused_until,
            "paused_started_at": paused_started_at,
        }
        self._async_fire_event(EVENT_TYPE_SCHEDULER_MODE_CHANGED, data)

    def _async_fire_profile_changed(
        self,
        profile_ids: list[str],
        *,
        previous_profile_ids: list[str],
        source: str = "internal",
    ) -> None:
        """Fire the stable automation event for profile selection changes."""
        self._async_fire_event(
            EVENT_TYPE_PROFILE_CHANGED,
            {
                "profile_ids": list(profile_ids),
                "previous_profile_ids": list(previous_profile_ids),
                "source": source,
            },
        )

    def _async_fire_comfort_assessment_changed(
        self,
        entity_id: str,
        assessment: dict[str, object],
        *,
        previous_range_summary: dict[str, object] | None,
    ) -> None:
        """Fire an event when a zone comfort assessment changes."""
        range_summary = assessment.get("range_summary")
        range_summary_changed = range_summary != previous_range_summary
        current_status = (
            range_summary.get("status") if isinstance(range_summary, dict) else None
        )
        previous_status = (
            previous_range_summary.get("status")
            if isinstance(previous_range_summary, dict)
            else None
        )
        self._async_fire_event(
            EVENT_TYPE_COMFORT_ASSESSMENT_CHANGED,
            {
                "entity_id": entity_id,
                "condition": assessment.get("condition"),
                "air_quality": assessment.get("air_quality"),
                "data_quality": assessment.get("data_quality"),
                "data_issues": assessment.get("data_issues", []),
                "range_summary": range_summary,
                "previous_range_summary": previous_range_summary,
                "range_summary_changed": range_summary_changed,
                "range_status_changed": current_status != previous_status,
                "temperature": assessment.get("temperature"),
                "humidity": assessment.get("humidity"),
                "co2": assessment.get("co2"),
                "derived_metrics": assessment.get("derived_metrics", {}),
                "comfort_zone": assessment.get("comfort_zone"),
                "outdoor": assessment.get("outdoor"),
                "ventilation_opportunity": assessment.get(
                    "ventilation_opportunity"
                ),
                "insights": assessment.get("insights", []),
            },
        )

    def _async_fire_boost_started(
        self,
        entity_id: str,
        temperature: float,
        until: str,
        *,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        fan_mode: str | None,
        hvac_mode: str | None,
        humidity: float | None,
        preset_mode: str | None,
        started_at: str | None,
        swing_mode: str | None,
        swing_horizontal_mode: str | None,
    ) -> None:
        """Fire an event when a zone boost starts."""
        self._async_fire_event(
            EVENT_TYPE_BOOST_STARTED,
            {
                "entity_id": entity_id,
                **(
                    {
                        "target_temp_low": target_temp_low,
                        "target_temp_high": target_temp_high,
                    }
                    if target_temp_low is not None and target_temp_high is not None
                    else {"temperature": temperature}
                ),
                "hvac_mode": hvac_mode,
                **_climate_options(
                    fan_mode=fan_mode,
                    humidity=humidity,
                    preset_mode=preset_mode,
                    swing_mode=swing_mode,
                    swing_horizontal_mode=swing_horizontal_mode,
                ),
                "started_at": started_at,
                "until": until,
            },
        )

    def _async_fire_boost_ended(
        self,
        entity_id: str,
        override: ZoneOverride,
        *,
        reason: str,
        restoration: dict[str, object],
    ) -> None:
        """Fire an event when a zone boost ends."""
        self._async_fire_event(
            EVENT_TYPE_BOOST_ENDED,
            {
                "entity_id": entity_id,
                **temperature_target_from_mapping(override),
                "hvac_mode": override.get("hvac_mode"),
                **_climate_options_from_mapping(override),
                "started_at": override.get("started_at"),
                "until": override.get("until"),
                "reason": reason,
                "restoration": restoration,
            },
        )

    def _async_fire_zone_paused(
        self,
        entity_id: str,
        override: ZoneOverride,
    ) -> None:
        """Fire an event when one zone scheduler is paused."""
        data: dict[str, object] = {
            "entity_id": entity_id,
            "started_at": override.get("started_at"),
            "until": override.get("until"),
            "action": override.get("action", ZONE_PAUSE_ACTION_NONE),
        }
        if pause_id := override.get("pause_id"):
            data["pause_id"] = pause_id
        self._async_fire_event(EVENT_TYPE_ZONE_PAUSED, data)

    def _async_fire_zone_pause_reason(
        self,
        entity_id: str,
        pause: ZonePauseReason | dict,
        *,
        operation: str,
        reason: str | None = None,
    ) -> None:
        """Fire one reason-level pause lifecycle event."""
        event_types = {
            "added": EVENT_TYPE_ZONE_PAUSE_ADDED,
            "updated": EVENT_TYPE_ZONE_PAUSE_UPDATED,
            "removed": EVENT_TYPE_ZONE_PAUSE_REMOVED,
        }
        data: dict[str, object] = {
            "entity_id": entity_id,
            "started_at": pause.get("started_at"),
            "until": pause.get("until"),
            "action": pause.get("action", ZONE_PAUSE_ACTION_NONE),
        }
        if pause_id := pause.get("pause_id"):
            data["pause_id"] = pause_id
        if reason is not None:
            data["reason"] = reason
        self._async_fire_event(event_types[operation], data)

    def _async_fire_zone_resumed(
        self,
        entity_id: str,
        override: ZoneOverride,
        *,
        reason: str,
    ) -> None:
        """Fire an event when one zone scheduler resumes."""
        data: dict[str, object] = {
            "entity_id": entity_id,
            "started_at": override.get("started_at"),
            "until": override.get("until"),
            "action": override.get("action", ZONE_PAUSE_ACTION_NONE),
            "reason": reason,
        }
        if pause_id := override.get("pause_id"):
            data["pause_id"] = pause_id
        self._async_fire_event(EVENT_TYPE_ZONE_RESUMED, data)

    def _async_fire_climate_target_applied(
        self,
        event: ClimateEvent,
        *,
        hvac_mode: str | None,
        source: str,
    ) -> None:
        """Fire an event when Velair applies a climate target."""
        data = {
            "entity_id": event.entity_id,
            "action": event.action,
            **(
                _event_target_mapping(event)
                if event.action != ACTION_TURN_OFF
                else {"temperature": None}
            ),
            **(
                {"hvac_mode": hvac_mode}
                if event.action != ACTION_SET_CLIMATE_OPTIONS
                else {}
            ),
            **_climate_options_from_event(event),
            "weekday": event.weekday,
            "start": event.start,
            "source": source,
        }
        if event.temperature_only:
            data["temperature_only"] = True
        if event.target_when is not None:
            data["target_when"] = event.target_when.isoformat()

        self._async_fire_climate_target_applied_data(data)

    def _async_fire_climate_target_applied_data(self, data: dict) -> None:
        """Fire a target-applied event from arbitrary scheduler data."""
        if self._target_applied_observer is not None:
            try:
                self._target_applied_observer(data)
            except Exception:
                _LOGGER.exception("Failed to record climate target evidence")
        self._async_fire_event(
            EVENT_TYPE_CLIMATE_TARGET_APPLIED,
            data,
        )

    def _async_fire_room_sensor_assist_event(
        self,
        event_name: str,
        *,
        entity_id: str,
        room_temperature_entity_id: str,
        target_temperature: float | None,
        applied_temperature: float | None,
        room_temperature: float | None,
        climate_temperature: float | None,
        assist_delta: float,
        applied_offset: float | None,
        direction: str | None,
        hvac_mode: str | None,
        reason: str,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        applied_target_temp_low: float | None = None,
        applied_target_temp_high: float | None = None,
        range_shift: float | None = None,
        calculated_temperature: float | None = None,
        scheduled_target_guard: Literal[
            "heating_ceiling", "cooling_floor"
        ] | None = None,
        hysteresis_phase: Literal["towards_lower", "towards_upper"] | None = None,
        hysteresis_target: float | None = None,
        deadband_low: float | None = None,
        deadband_high: float | None = None,
        braking: dict | None = None,
        minimum_margin: dict | None = None,
        target_limit: dict | None = None,
    ) -> None:
        """Fire a room sensor assist automation event."""
        data = {
            "entity_id": entity_id,
            "room_temperature_entity_id": room_temperature_entity_id,
            "room_temperature": room_temperature,
            "climate_temperature": climate_temperature,
            "assist_delta": assist_delta,
            "direction": direction,
            "hvac_mode": hvac_mode,
            "reason": reason,
        }
        if target_temp_low is not None and target_temp_high is not None:
            data.update(
                {
                    "target_temp_low": target_temp_low,
                    "target_temp_high": target_temp_high,
                    "applied_target_temp_low": applied_target_temp_low,
                    "applied_target_temp_high": applied_target_temp_high,
                    "range_shift": range_shift,
                }
            )
        else:
            data.update(
                {
                    "target_temperature": target_temperature,
                    "applied_temperature": applied_temperature,
                    "applied_offset": applied_offset,
                }
            )
            if scheduled_target_guard is not None:
                data["scheduled_target_guard"] = scheduled_target_guard
                data["calculated_temperature"] = calculated_temperature
            if hysteresis_phase is not None:
                data.update(
                    {
                        "hysteresis_phase": hysteresis_phase,
                        "hysteresis_target": hysteresis_target,
                        "deadband_low": deadband_low,
                        "deadband_high": deadband_high,
                    }
                )
        if minimum_margin is not None:
            data["minimum_margin"] = dict(minimum_margin)
        if target_limit is not None:
            data["target_limit"] = deepcopy(target_limit)
        if braking is not None:
            data["braking"] = dict(braking)
        self._async_fire_event(event_name, data)

    def _async_fire_room_sensor_assist_state_changed(
        self,
        entity_id: str,
        *,
        previous_enabled: bool,
        config: PreconditioningData,
    ) -> None:
        """Fire an event when Room Sensor Assist enablement changes."""
        self._async_fire_event(
            EVENT_TYPE_ROOM_SENSOR_ASSIST_STATE_CHANGED,
            {
                "entity_id": entity_id,
                "enabled": config["room_sensor_assist_enabled"],
                "previous_enabled": previous_enabled,
                "room_temperature_entity_id": config.get(
                    "room_temperature_entity_id"
                ),
                "deadband": config["room_sensor_assist_deadband"],
                "max_delta": config["room_sensor_assist_max_delta"],
                "debounce_seconds": config["room_sensor_assist_debounce_seconds"],
            },
        )

    def _async_fire_preconditioning_observation_recorded(
        self,
        observation: PreconditioningObservation,
        *,
        stored_sample_count: int,
    ) -> None:
        """Fire an event after a learning observation is persisted."""
        data = dict(observation)
        data["direction"] = data.pop("mode")
        data["stored_sample_count"] = stored_sample_count
        data["status"] = observation["quality"]
        data["reason"] = observation.get("invalid_reason") or ("target_reached" if observation["reached"] else "target_not_reached")
        data["minimum_delta_temperature"] = self._preconditioning_minimum_delta(observation["entity_id"])
        data["max_lead_minutes"] = self._preconditioning_max_lead_minutes(observation["entity_id"])
        data["minutes_observed"] = max(0, int(round((datetime.fromisoformat(observation["created_at"]) - datetime.fromisoformat(observation["start_time"])).total_seconds() / 60)))
        self._async_fire_event(
            EVENT_TYPE_PRECONDITIONING_OBSERVATION_RECORDED,
            data,
        )

    def _async_update_preconditioning_plans(
        self,
        events: list[ClimateEvent],
    ) -> None:
        """Fire automation events for new or changed preconditioning plans."""
        next_snapshots: dict[str, tuple] = {}
        for event in events:
            data = self._preconditioning_plan_event_data(event)
            if data is None:
                continue
            snapshot = tuple(sorted(data.items()))
            next_snapshots[event.entity_id] = snapshot
            if self._preconditioning_plan_snapshots.get(event.entity_id) == snapshot:
                continue
            self._async_fire_event(EVENT_TYPE_PRECONDITIONING_PLAN_UPDATED, data)

        removed_entity_ids = (
            self._preconditioning_plan_snapshots.keys() - next_snapshots.keys()
        )
        for entity_id in removed_entity_ids:
            previous_data = dict(self._preconditioning_plan_snapshots[entity_id])
            self._async_fire_event(
                EVENT_TYPE_PRECONDITIONING_PLAN_CANCELLED,
                {
                    **previous_data,
                    "reason": "no_longer_planned",
                },
            )

        self._preconditioning_plan_snapshots = next_snapshots

    def _async_cancel_preconditioning_plans(self, *, reason: str) -> None:
        """Fire cancellation events for every currently published plan."""
        for snapshot in self._preconditioning_plan_snapshots.values():
            self._async_fire_event(
                EVENT_TYPE_PRECONDITIONING_PLAN_CANCELLED,
                {
                    **dict(snapshot),
                    "reason": reason,
                },
            )
        self._preconditioning_plan_snapshots.clear()

    def _preconditioning_plan_event_data(
        self,
        event: ClimateEvent,
    ) -> dict | None:
        """Build the available prediction context for one early-start event."""
        if event.target_when is None:
            if event.preconditioning_dependency:
                return {"entity_id": event.entity_id, "scheduled_when": event.when.isoformat(),
                    "preconditioning_when": None, "lead_minutes": 0,
                    "preconditioning_dependency": deepcopy(event.preconditioning_dependency)}
            return None
        zone = self._data["zones"].get(event.entity_id)
        if zone is None:
            return None
        config = self._runtime_preconditioning(event.entity_id, zone)
        if not config["enabled"]:
            return None

        diagnostics = event.preconditioning_diagnostics
        if diagnostics is None:
            return None

        outdoor_temperature = self._outdoor_temperature(event.entity_id, config)
        lead_minutes = max(
            0,
            int(round((event.target_when - event.when).total_seconds() / 60)),
        )
        return {
            "entity_id": event.entity_id,
            "scheduled_when": event.target_when.isoformat(),
            "preconditioning_when": event.when.isoformat(),
            "lead_minutes": lead_minutes,
            "direction": diagnostics["direction"],
            "target_kind": diagnostics["target_kind"],
            "target_boundary": diagnostics["target_boundary"],
            "boundary_temperature": diagnostics["boundary_temperature"],
            "target_temperature": (
                event.temperature if event.temperature is not None else None
            ),
            **(
                {
                    ATTR_TARGET_TEMP_LOW: event.target_temp_low,
                    ATTR_TARGET_TEMP_HIGH: event.target_temp_high,
                }
                if event.target_temp_low is not None
                and event.target_temp_high is not None
                else {}
            ),
            "current_temperature": diagnostics["current_temperature"],
            "temperature_delta": diagnostics["delta_temperature"],
            "hvac_mode": event.hvac_mode,
            **({"temperature_only": True} if event.temperature_only else {}),
            **_climate_options_from_event(event),
            "model_source": diagnostics["source"],
            "complete_sample_count": diagnostics["complete_sample_count"],
            "partial_sample_count": diagnostics["partial_sample_count"],
            "invalid_sample_count": diagnostics["invalid_sample_count"],
            "similar_sample_count": diagnostics["similar_sample_count"],
            "comfort_percentile": diagnostics["comfort_percentile"],
            "used_outdoor_temperature": diagnostics["used_outdoor_temperature"],
            "preconditioning_diagnostics": diagnostics,
            **({"preconditioning_dependency": deepcopy(event.preconditioning_dependency)} if event.preconditioning_dependency else {}),
            "outdoor_temperature": outdoor_temperature,
            "weekday": event.weekday,
            "start": event.start,
        }

    async def _async_log_mode_change(
        self,
        mode: str,
        *,
        previous_mode: str,
        paused_until: str | None = None,
    ) -> None:
        """Write a scheduler mode change to the Home Assistant logbook."""
        if mode == MODE_PAUSED and paused_until is not None:
            await self._async_logbook(
                self._message(
                    f"Scheduler paused until {paused_until}",
                    f"Planificador pausado hasta {paused_until}",
                )
            )
            return

        if mode == MODE_PAUSED:
            await self._async_logbook(
                self._message("Scheduler paused", "Planificador pausado")
            )
            return

        if mode == MODE_AUTO and previous_mode == MODE_PAUSED:
            await self._async_logbook(
                self._message("Scheduler resumed", "Planificador reanudado")
            )

    async def _async_log_boost(
        self,
        entity_id: str,
        temperature: float | None,
        until: str,
        *,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        hvac_mode: str | None = None,
    ) -> None:
        """Write a boost action to the Home Assistant logbook."""
        target = self._format_temperature_target(
            entity_id,
            temperature,
            target_temp_low=target_temp_low,
            target_temp_high=target_temp_high,
        )
        mode = (
            f" ({self._format_hvac_mode(hvac_mode)})"
            if hvac_mode is not None
            else ""
        )
        await self._async_logbook(
            self._message(
                f"Boost set to {target}{mode} until {until}",
                f"Refuerzo ajustado a {target}{mode} hasta {until}",
            ),
            entity_id=entity_id,
        )

    async def _async_log_zone_pause(
        self,
        entity_id: str,
        override: ZoneOverride,
    ) -> None:
        """Write a zone pause action to the Home Assistant logbook."""
        until = override.get("until")
        action = override.get("action", ZONE_PAUSE_ACTION_NONE)
        action_text = " and turned off" if action == ZONE_PAUSE_ACTION_TURN_OFF else ""
        action_text_es = " y apagado" if action == ZONE_PAUSE_ACTION_TURN_OFF else ""
        if until:
            english = (
                f"Paused {self._friendly_entity_name(entity_id)}{action_text} until {until}"
            )
            spanish = (
                f"Pausado {self._friendly_entity_name(entity_id)}{action_text_es} hasta {until}"
            )
        else:
            english = f"Paused {self._friendly_entity_name(entity_id)}{action_text}"
            spanish = f"Pausado {self._friendly_entity_name(entity_id)}{action_text_es}"

        await self._async_logbook(
            self._message(english, spanish),
            entity_id=entity_id,
        )

    async def _async_log_zone_resume(
        self,
        entity_id: str,
        *,
        reason: str,
    ) -> None:
        """Write a zone resume action to the Home Assistant logbook."""
        if reason == "expired":
            reason_text = "automatically"
            reason_text_es = "automáticamente"
        elif reason == "service":
            reason_text = "through a service or automation"
            reason_text_es = "mediante un servicio o automatización"
        else:
            reason_text = "manually"
            reason_text_es = "manualmente"
        await self._async_logbook(
            self._message(
                f"Resumed {self._friendly_entity_name(entity_id)} {reason_text}",
                f"Reanudado {self._friendly_entity_name(entity_id)} {reason_text_es}",
            ),
            entity_id=entity_id,
        )

    async def _async_log_climate_temperature(
        self,
        entity_id: str,
        temperature: float | None,
        *,
        target_temp_low: float | None = None,
        target_temp_high: float | None = None,
        hvac_mode: str | None = None,
        scheduled: bool,
        request: _ClimateLogbookRequest | None = None,
        preparing: bool = False,
        extra_removed: bool = False,
    ) -> None:
        """Write an applied climate target to the Home Assistant logbook."""
        target = self._format_temperature_target(
            entity_id,
            temperature,
            target_temp_low=target_temp_low,
            target_temp_high=target_temp_high,
        )
        mode = (
            f" ({self._format_hvac_mode(hvac_mode)})"
            if hvac_mode is not None
            else ""
        )
        if scheduled:
            english = f"Adjusted {self._friendly_entity_name(entity_id)} to {target}{mode}"
            spanish = f"Ajustado {self._friendly_entity_name(entity_id)} a {target}{mode}"
        else:
            english = f"Set {self._friendly_entity_name(entity_id)} to {target}{mode}"
            spanish = f"Configurado {self._friendly_entity_name(entity_id)} a {target}{mode}"

        if scheduled and request is not None:
            equipment = self._format_temperature_target(
                entity_id, request.target.get("temperature"),
                target_temp_low=request.target.get("target_temp_low"),
                target_temp_high=request.target.get("target_temp_high"))
            if equipment != target or request.extra is not None or extra_removed:
                name = self._friendly_entity_name(entity_id)
                if extra_removed:
                    english = f"Preparation extra removed for {name}"
                    spanish = f"Extra de preparación retirado de {name}"
                elif preparing:
                    english = f"Preparing {name}"
                    spanish = f"Preparando {name}"
                else:
                    english = f"Adjusted {name}"
                    spanish = f"Ajustado {name}"
                english += f": room target {target}; requested from equipment {equipment}{mode}"
                spanish += f": objetivo {target}; solicitado al equipo {equipment}{mode}"
                if request.extra is not None:
                    extra = self._format_temperature(entity_id, request.extra)
                    if request.extra > 0:
                        extra = f"+{extra}"
                    english += f"; preparation extra {extra}"
                    spanish += f"; extra de preparación {extra}"
                    if request.limited:
                        english += " (limited by device limits or step)"
                        spanish += " (limitado por los límites o el paso del equipo)"

        await self._async_logbook(
            self._message(english, spanish),
            entity_id=entity_id,
        )

    async def _async_logbook(
        self,
        message: str,
        *,
        entity_id: str | None = None,
    ) -> None:
        """Write a lightweight logbook entry when the logbook integration is loaded."""
        services = getattr(self._hass, "services", None)
        has_service = getattr(services, "has_service", None)
        async_call = getattr(services, "async_call", None)
        if not callable(has_service) or not callable(async_call):
            return
        if not has_service(LOGBOOK_DOMAIN, LOGBOOK_SERVICE_LOG):
            return

        data = {
            "name": NAME,
            "message": message,
        }
        if entity_id is not None:
            data["entity_id"] = entity_id

        await async_call(
            LOGBOOK_DOMAIN,
            LOGBOOK_SERVICE_LOG,
            data,
            blocking=False,
        )

    def _message(self, english: str, spanish: str) -> str:
        """Return a short user-facing message for the configured HA language."""
        return spanish if self._is_spanish() else english

    def _is_spanish(self) -> bool:
        """Return whether Home Assistant is configured in Spanish."""
        language = getattr(getattr(self._hass, "config", None), "language", None)
        return str(language).lower().startswith("es")

    def _friendly_entity_name(self, entity_id: str) -> str:
        """Return a friendly climate name when Home Assistant has one."""
        states = getattr(self._hass, "states", None)
        state = states.get(entity_id) if states is not None else None
        return getattr(state, "attributes", {}).get("friendly_name", entity_id)

    def _format_hvac_mode(self, hvac_mode: str) -> str:
        """Return a short HVAC mode label."""
        labels = HVAC_MODE_LABELS_ES if self._is_spanish() else HVAC_MODE_LABELS_EN
        return labels.get(hvac_mode, hvac_mode)

    def _format_temperature(self, entity_id: str, temperature: float) -> str:
        """Return a compact temperature label for logbook messages."""
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if unit_getter else "°C"
        return f"{temperature:g} {unit}"

    def _format_temperature_target(
        self,
        entity_id: str,
        temperature: float | None,
        *,
        target_temp_low: float | None,
        target_temp_high: float | None,
    ) -> str:
        """Return a compact scalar or range target label."""
        if temperature is not None:
            return self._format_temperature(entity_id, temperature)
        if target_temp_low is None or target_temp_high is None:
            raise ValueError("A complete temperature target is required for logbook output")
        unit_getter = getattr(self._climate_manager, "temperature_unit", None)
        unit = unit_getter(entity_id) if unit_getter else "°C"
        return f"{target_temp_low:g}–{target_temp_high:g} {unit}"

    @measure_save_phase("next_action")
    def _calculate_next_action_time(self, now: datetime, *, configuration: bool = True) -> datetime | None:
        """Return the next timer action."""
        candidates: list[datetime] = []
        reference_deadline = self._room_sensor_schedules.next_deadline()
        if reference_deadline is not None:
            candidates.append(reference_deadline)

        if self.mode == MODE_AUTO:
            events = (self._iter_future_events(now, clear_applied=False) if configuration
                      else self._iter_future_events(now, clear_applied=False, configuration=False))
            if self._timer_cursor is not None and self._timer_cursor < dt_util.as_utc(now):
                scan_from = (self._timer_cursor - timedelta(microseconds=1)).astimezone(now.tzinfo)
                scanned = (self._iter_future_events(scan_from, clear_applied=False) if configuration
                           else self._iter_future_events(scan_from, clear_applied=False, configuration=False))
                for event in scanned:
                    if (not self._timer_cursor < dt_util.as_utc(event.target_when or event.when) <= dt_util.as_utc(now)
                            or self._is_applied_preconditioning_event(event)):
                        continue
                    if self._timer_authority_pending(event.entity_id):
                        self._defer_timer_entity(event.entity_id, self._timer_cursor)
                    elif event.entity_id not in self._deferred_timer_cursors:
                        candidates.append(now)
                        break
            # Retain the direct-call fallback used by scheduler consumers/tests.
            if not events and self.next_event is not None:
                events = [self.next_event]
            for event in events:
                if self._timer_authority_pending(event.entity_id):
                    self._defer_timer_entity(event.entity_id, self._timer_cursor or dt_util.as_utc(now))
                    continue
                if event.entity_id in self._deferred_timer_cursors:
                    continue
                action = event.when
                if self._is_applied_preconditioning_event(event) or (
                    event.target_when is not None
                    and dt_util.as_utc(event.when) <= dt_util.as_utc(now)
                    and (self._was_preconditioning_attempted(event) or not self._dependency_delivery_allowed(event))
                ):
                    action = event.target_when
                if action is not None:
                    candidates.append(action)

        if self._preconditioning_sessions:
            candidates.append(
                min(
                    session.target_when
                    for session in self._preconditioning_sessions.values()
                )
            )

        candidates.extend(watch.deadline for watch in self._comfort_watches.values())
        candidates.extend(marker.target_when for marker in self._applied_preconditioning_targets.values()
                          if not marker.retired and marker.offset is not None)

        global_expiration = self._get_global_mode_expiration()
        if global_expiration is not None:
            candidates.append(global_expiration)

        zone_expiration = self._get_next_zone_override_expiration()
        if zone_expiration is not None:
            candidates.append(zone_expiration)

        return min(candidates, key=dt_util.as_utc) if candidates else None

    def _get_global_mode_expiration(self) -> datetime | None:
        """Return the temporary global mode expiration time."""
        paused_until = self._data["global_"].get("paused_until")
        if paused_until is None:
            return None

        expiration = dt_util.parse_datetime(paused_until)
        return dt_util.as_local(expiration) if expiration is not None else None

    def _get_next_zone_override_expiration(self) -> datetime | None:
        """Return the next zone override expiration time."""
        expirations = []
        for entity_id, zone in self._data["zones"].items():
            override_expiration = self._parse_zone_override_expiration(entity_id)
            if _is_boost_override(zone.get("override")) and override_expiration is not None:
                expirations.append(override_expiration)
            if _is_pause_override(zone.get("override")):
                for pause in zone.get("pauses", []):
                    until = pause.get("until")
                    parsed = dt_util.parse_datetime(until) if isinstance(until, str) else None
                    if parsed is not None:
                        expirations.append(dt_util.as_local(parsed))
        return min(expirations) if expirations else None

    async def _async_clear_expired_zone_overrides(
        self,
        now: datetime,
        *,
        boosts_only: bool = False,
    ) -> dict[str, ZoneOverride]:
        """Clear expired zone overrides and return affected entity overrides."""
        candidates = []
        for entity_id, zone in self._data["zones"].items():
            override = zone.get("override")
            if boosts_only and not _is_boost_override(override):
                continue
            if _is_pause_override(override):
                if any(
                    self._pause_reason_expired(item, now)
                    for item in self._zone_pause_reasons(entity_id)
                ):
                    candidates.append(entity_id)
            else:
                expiration = self._parse_zone_override_expiration(entity_id)
                if expiration is not None and expiration <= now:
                    candidates.append(entity_id)
        expired: dict[str, ZoneOverride] = {}

        for entity_id in candidates:
            async with self._zone_override_lock(entity_id):
                override = self._data["zones"][entity_id].get("override")
                if not isinstance(override, dict):
                    continue
                if _is_pause_override(override):
                    reasons = self._zone_pause_reasons(entity_id)
                    expired_reasons = [item for item in reasons if self._pause_reason_expired(item, now)]
                    if not expired_reasons:
                        continue
                    remaining = [item for item in reasons if item not in expired_reasons]
                else:
                    expiration = self._parse_zone_override_expiration(entity_id)
                    if expiration is None or expiration > now:
                        continue
                    expired_reasons = []
                    remaining = []
                remaining_override = zone_pause_override_from_reasons(remaining)
                if not remaining_override or remaining_override["action"] != ZONE_PAUSE_ACTION_TURN_OFF:
                    self._invalidate_climate_delivery(entity_id)
                previous_reasons = deepcopy(self._data["zones"][entity_id].get("pauses", []))
                had_pauses_key = "pauses" in self._data["zones"][entity_id]
                previous_return = self._data["zones"][entity_id].get("pending_boost_return")
                if _is_boost_override(override):
                    self._data["zones"][entity_id]["pending_boost_return"] = pending_boost_return(
                        override, now, "expired")
                self._data["zones"][entity_id]["pauses"] = remaining
                self._data["zones"][entity_id]["override"] = remaining_override
                manual_expired = any(
                    item.get("pause_id") == MANUAL_CONTROL_PAUSE_ID
                    for item in expired_reasons
                )
                try:
                    with self._projection_save_scope():
                        await self._async_save_data()
                    self._prepare_runtime_projection(configuration=True)
                except (asyncio.CancelledError, Exception):
                    if had_pauses_key:
                        self._data["zones"][entity_id]["pauses"] = previous_reasons
                    else:
                        self._data["zones"][entity_id].pop("pauses", None)
                    self._data["zones"][entity_id]["override"] = override
                    if previous_return is None:
                        self._data["zones"][entity_id].pop("pending_boost_return", None)
                    else:
                        self._data["zones"][entity_id]["pending_boost_return"] = previous_return
                    await self._async_restore_delivery_after_failed_mutation(
                        entity_id
                    )
                    raise
                if _is_pause_override(override):
                    for pause in expired_reasons:
                        self._async_fire_zone_pause_reason(
                            entity_id, pause, operation="removed", reason="expired"
                        )
                    if manual_expired:
                        self._async_fire_event(
                            EVENT_TYPE_ZONE_CONTROL_CHANGED,
                            {
                                "entity_id": entity_id,
                                "control_mode": "automatic",
                                "previous_control_mode": "manual",
                                "reason": "expired",
                            },
                        )
                    if remaining:
                        continue
                    await self._async_log_zone_resume(entity_id, reason="expired")
                    self._async_fire_zone_resumed(entity_id, override, reason="expired")
                expired[entity_id] = override

        return expired

    def _is_zone_override_active(self, entity_id: str, now: datetime) -> bool:
        """Return whether one zone has an active override."""
        override = self._data["zones"][entity_id].get("override")
        if not isinstance(override, dict):
            return False

        if _is_pause_override(override):
            return bool(self._active_zone_pause_reasons(entity_id, now))
        expiration = self._parse_zone_override_expiration(entity_id)
        if expiration is None:
            return _is_pause_override(override)

        return expiration > now

    def _active_zone_pause_reasons(
        self, entity_id: str, now: datetime
    ) -> list[ZonePauseReason]:
        """Return canonical reasons that have not independently expired."""
        reasons = self._zone_pause_reasons(entity_id)
        return [item for item in reasons if not self._pause_reason_expired(item, now)]

    def _zone_pause_reasons(self, entity_id: str) -> list[ZonePauseReason]:
        """Return canonical reasons with a legacy runtime-fixture fallback."""
        zone = self._data["zones"][entity_id]
        reasons = zone.get("pauses")
        if isinstance(reasons, list):
            return list(reasons)
        override = zone.get("override")
        if not _is_pause_override(override):
            return []
        legacy: ZonePauseReason = {
            "started_at": str(override.get("started_at", dt_util.now().isoformat())),
            "action": str(override.get("action", ZONE_PAUSE_ACTION_NONE)),
        }
        if isinstance(override.get("until"), str):
            legacy["until"] = override["until"]
        if isinstance(override.get("pause_id"), str):
            legacy["pause_id"] = override["pause_id"]
        return [legacy]

    def _manual_control_status(
        self, entity_id: str, now: datetime
    ) -> dict[str, object] | None:
        """Project Manual adjustment from its single authoritative pause."""
        reason = next(
            (
                item for item in self._active_zone_pause_reasons(entity_id, now)
                if item.get("pause_id") == MANUAL_CONTROL_PAUSE_ID
            ),
            None,
        )
        if reason is None:
            return None
        status: dict[str, object] = {
            "active": True,
            "started_at": reason["started_at"],
            "policy": reason.get("manual_policy", EXTERNAL_CHANGE_UNTIL_NEXT_BLOCK),
            "source": reason.get("manual_source", "external_change"),
            "changed_fields": list(reason.get("changed_fields", [])),
        }
        if isinstance(reason.get("duration_minutes"), int):
            status["duration_minutes"] = reason["duration_minutes"]
        if isinstance(reason.get("until"), str):
            status["until"] = reason["until"]
        return status

    @staticmethod
    def _pause_reason_expired(pause: dict, now: datetime) -> bool:
        until = pause.get("until")
        if not isinstance(until, str) or not until:
            return False
        expiration = dt_util.parse_datetime(until)
        return expiration is not None and dt_util.as_local(expiration) <= now

    def _get_active_zone_override(
        self,
        entity_id: str,
        now: datetime,
    ) -> ZoneOverride | None:
        """Return an active zone override."""
        override = self._data["zones"][entity_id].get("override")
        if _is_pause_override(override):
            return zone_pause_override_from_reasons(
                self._active_zone_pause_reasons(entity_id, now)
            )
        if not self._is_zone_override_active(entity_id, now):
            return None

        return override

    def _parse_zone_override_expiration(self, entity_id: str) -> datetime | None:
        """Return a zone override expiration datetime."""
        override = self._data["zones"][entity_id].get("override")
        if not isinstance(override, dict):
            return None

        until = override.get("until")
        if not isinstance(until, str) or not until:
            return None

        expiration = dt_util.parse_datetime(until)
        return dt_util.as_local(expiration) if expiration is not None else None


def _parse_start_time(value: str) -> time | None:
    """Parse an HH:MM start time."""
    try:
        hour, minute = value.split(":", 1)
        return time(hour=int(hour), minute=int(minute))
    except (TypeError, ValueError):
        return None


def _local_schedule_occurrences(
    event_date,
    event_time: time,
    local_tz,
) -> tuple[datetime, ...]:
    """Return valid instants for a local schedule wall time.

    Fall-back overlaps expose both folds so callers can choose relative to
    ``now`` using UTC instants. Spring-forward gaps advance minute by minute to
    the first valid local instant, matching Velair's minute-resolution blocks.
    """
    naive = datetime.combine(event_date, event_time)
    if local_tz is None:
        return (naive,)

    for minute_offset in range(181):
        wall_time = naive + timedelta(minutes=minute_offset)
        occurrences: dict[datetime, datetime] = {}
        for fold in (0, 1):
            candidate = wall_time.replace(tzinfo=local_tz, fold=fold)
            utc_candidate = candidate.astimezone(timezone.utc)
            normalized = utc_candidate.astimezone(local_tz)
            if normalized.replace(tzinfo=None) != wall_time:
                continue
            occurrences[utc_candidate] = normalized
        if occurrences:
            return tuple(
                occurrences[key]
                for key in sorted(occurrences)
            )

    # Timezone transitions are much shorter than three hours in supported
    # Home Assistant zones. Keep a defensive fallback for custom tzinfo types.
    return (naive.replace(tzinfo=local_tz),)


def _event_temperature(block: ScheduleBlock) -> float | None:
    """Return a block temperature when the block uses one."""
    if block.get("action", ACTION_SET_TEMPERATURE) != ACTION_SET_TEMPERATURE:
        return None

    temperature = block.get("temperature")
    return float(temperature) if temperature is not None else None


def _event_control_intent(event: ClimateEvent | None) -> tuple[object, ...] | None:
    """Return normalized physical climate intent without schedule metadata."""
    if event is None:
        return None
    return (
        event.action,
        event.temperature,
        event.target_temp_low,
        event.target_temp_high,
        event.hvac_mode,
        event.temperature_only,
        event.fan_mode,
        event.preset_mode,
        event.swing_mode,
        event.swing_horizontal_mode,
        event.humidity,
    )


def _event_temperature_range(block: ScheduleBlock) -> dict[str, float | None]:
    """Return range fields for a schedule event without mixing scalar targets."""
    if block.get("action", ACTION_SET_TEMPERATURE) != ACTION_SET_TEMPERATURE:
        return {}
    if "target_temp_low" not in block or "target_temp_high" not in block:
        return {}
    return {
        "target_temp_low": float(block["target_temp_low"]),
        "target_temp_high": float(block["target_temp_high"]),
    }


def _event_target_mapping(event: ClimateEvent) -> dict[str, float]:
    """Return the event's exclusive scalar or range target fields."""
    if event.temperature is not None:
        return {"temperature": event.temperature}
    if event.target_temp_low is not None and event.target_temp_high is not None:
        return {
            "target_temp_low": event.target_temp_low,
            "target_temp_high": event.target_temp_high,
        }
    return {}


def _event_climate_options(block: ScheduleBlock) -> dict[str, object]:
    """Return optional climate settings for a schedule event."""
    return climate_options_from_block(block)


def _climate_options_from_mapping(values: dict) -> dict[str, object]:
    """Return optional climate settings from a generic mapping."""
    return _climate_options(
        fan_mode=values.get(ATTR_FAN_MODE),
        humidity=values.get(ATTR_HUMIDITY),
        preset_mode=values.get(ATTR_PRESET_MODE),
        swing_mode=values.get(ATTR_SWING_MODE),
        swing_horizontal_mode=values.get(ATTR_SWING_HORIZONTAL_MODE),
    )


def _climate_options_from_event(event: ClimateEvent) -> dict[str, object]:
    """Return optional climate settings from an event."""
    return _climate_options(
        fan_mode=getattr(event, ATTR_FAN_MODE, None),
        humidity=getattr(event, ATTR_HUMIDITY, None),
        preset_mode=getattr(event, ATTR_PRESET_MODE, None),
        swing_mode=getattr(event, ATTR_SWING_MODE, None),
        swing_horizontal_mode=getattr(event, ATTR_SWING_HORIZONTAL_MODE, None),
    )


def _climate_options(
    *,
    fan_mode: object = None,
    humidity: object = None,
    preset_mode: object = None,
    swing_mode: object = None,
    swing_horizontal_mode: object = None,
) -> dict[str, object]:
    """Return non-empty optional climate settings."""
    options: dict[str, object] = {}
    for attr, value in (
        (ATTR_FAN_MODE, fan_mode),
        (ATTR_PRESET_MODE, preset_mode),
        (ATTR_SWING_MODE, swing_mode),
        (ATTR_SWING_HORIZONTAL_MODE, swing_horizontal_mode),
    ):
        if isinstance(value, str) and value:
            options[attr] = value
    if humidity is not None:
        try:
            options[ATTR_HUMIDITY] = float(humidity)
        except (TypeError, ValueError):
            pass
    return options


def _block_without_climate_options(block: ScheduleBlock) -> ScheduleBlock:
    """Return a block without optional climate settings."""
    clean_block: ScheduleBlock = {
        "start": block["start"],
        "action": block.get("action", ACTION_SET_TEMPERATURE),
    }
    action = block.get("action", ACTION_SET_TEMPERATURE)
    if action == ACTION_SET_HVAC_MODE:
        if block.get("hvac_mode"):
            clean_block["hvac_mode"] = block["hvac_mode"]
    elif action == ACTION_SET_TEMPERATURE:
        clean_block.update(temperature_target_from_mapping(block))
        if block.get("temperature_only"):
            clean_block["temperature_only"] = True
        if block.get("hvac_mode"):
            clean_block["hvac_mode"] = block["hvac_mode"]
    return clean_block


def _filter_block_climate_options(
    block: ScheduleBlock,
    supported_options: dict[str, list[str]],
) -> ScheduleBlock:
    """Return a block with only supported optional climate settings."""
    clean_block = _block_without_climate_options(block)
    action = clean_block.get("action")
    if action not in (ACTION_SET_TEMPERATURE, ACTION_SET_CLIMATE_OPTIONS):
        return clean_block

    for attr, value in climate_options_from_block(block).items():
        clean_block.update(_filter_climate_options({attr: value}, supported_options))
    if (
        action == ACTION_SET_CLIMATE_OPTIONS
        and not climate_options_from_block(clean_block)
    ):
        raise ValueError("Options-only schedule block has no supported climate options")
    return clean_block


def _filter_climate_options(
    options: dict[str, object],
    supported_options: dict[str, list[str]],
) -> dict[str, object]:
    """Return only optional climate settings that are supported."""
    filtered: dict[str, object] = {}
    for attr, value in options.items():
        supported_values = supported_options.get(attr)
        if not supported_values:
            continue
        if attr == ATTR_HUMIDITY:
            if _humidity_is_supported(value, supported_values):
                filtered[attr] = float(value)
            continue
        if isinstance(value, str) and value in supported_values:
            filtered[attr] = value
    return filtered


def _humidity_is_supported(value: object, supported_values: list[str]) -> bool:
    """Return whether a humidity value is within the supported range."""
    try:
        humidity = float(value)
        min_humidity = float(supported_values[0])
        max_humidity = float(supported_values[1])
    except (IndexError, TypeError, ValueError):
        return False
    return min_humidity <= humidity <= max_humidity


def _state_temperature(state) -> float | None:
    """Return current temperature from a Home Assistant climate state."""
    attributes = getattr(state, "attributes", {}) if state is not None else {}
    try:
        temperature = float(attributes["current_temperature"])
    except (KeyError, TypeError, ValueError):
        return None
    return temperature if math.isfinite(temperature) else None


def _state_target_temperature(state) -> float | None:
    """Return the target temperature from a Home Assistant climate state."""
    attributes = getattr(state, "attributes", {}) if state is not None else {}
    try:
        temperature = float(attributes["temperature"])
    except (KeyError, TypeError, ValueError):
        return None
    return temperature if math.isfinite(temperature) else None


def _state_numeric_temperature(state) -> float | None:
    """Return a numeric temperature from a state or current_temperature attribute."""
    if state is None:
        return None
    attribute_temperature = _state_temperature(state)
    if attribute_temperature is not None:
        return attribute_temperature
    value = getattr(state, "state", None)
    if isinstance(value, str) and value in ("unknown", "unavailable"):
        return None
    if not isinstance(value, (int, float, str)):
        return None
    try:
        temperature = float(value)
    except (TypeError, ValueError):
        return None
    return temperature if math.isfinite(temperature) else None


def _state_numeric_humidity(state) -> float | None:
    """Return measured humidity from a climate's current_humidity attribute."""
    if state is None:
        return None
    attributes = getattr(state, "attributes", {})
    try:
        value = attributes["current_humidity"]
        if isinstance(value, bool):
            return None
        humidity = float(value)
    except (KeyError, TypeError, ValueError):
        return None
    return humidity if math.isfinite(humidity) else None


def _state_numeric_value(state) -> float | None:
    """Return a numeric value from a Home Assistant state."""
    value = getattr(state, "state", None)
    if isinstance(value, str) and value in ("unknown", "unavailable"):
        return None
    if not isinstance(value, (int, float, str)):
        return None
    try:
        temperature = float(value)
    except (TypeError, ValueError):
        return None
    return temperature if math.isfinite(temperature) else None


def _finite_float_or_none(value: object) -> float | None:
    """Return one finite non-boolean float or None."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    numeric = float(value)
    return numeric if math.isfinite(numeric) else None


def _comfort_combined_freshness(*metrics: dict[str, object]) -> str:
    """A computed reading cannot be better verified than its inputs."""
    return (
        "reported" if all(metric.get("freshness") == "reported" for metric in metrics)
        else "unverified"
    )


def _comfort_state_available(state) -> bool:
    """Reject unavailable sources before reading retained attributes."""
    return state is not None and str(getattr(state, "state", "")).lower() not in (
        "unknown", "unavailable"
    )


def _comfort_state_freshness(state, stale_after_minutes: int) -> str:
    """Classify the age of a direct source's latest Home Assistant report."""
    last_reported = getattr(state, "last_reported", None)
    if last_reported is None:
        return "unverified"
    try:
        age = dt_util.now() - last_reported
    except TypeError:
        return "unverified"
    return "stale" if age >= timedelta(minutes=stale_after_minutes) else "reported"


def _event_has_explicit_target(event: ClimateEvent) -> bool:
    """Return whether a current event should replace an expired boost."""
    return event.temperature_only or event.action == ACTION_TURN_OFF or event.hvac_mode is not None


def _is_due_preconditioning_event(event: ClimateEvent, now: datetime) -> bool:
    """Return whether an early-start event is inside its target window."""
    return (
        event.target_when is not None
        and event.when <= now
        and event.target_when > now
    )


def _is_boost_override(override: ZoneOverride | dict | None) -> bool:
    """Return whether a zone override is a boost."""
    if not isinstance(override, dict) or override.get("type") != "boost":
        return False
    try:
        temperature_target_from_mapping(override)
    except ValueError:
        return False
    return True


def _is_pause_override(override: ZoneOverride | dict | None) -> bool:
    """Return whether a zone override is a schedule pause."""
    return isinstance(override, dict) and override.get("type") == "pause"
