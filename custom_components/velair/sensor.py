"""Sensor entities for Velair."""

from __future__ import annotations

from copy import deepcopy

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.const import UnitOfTemperature
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity import EntityCategory
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from . import VelairConfigEntry
from .config_helpers import get_configured_climate_entities
from .const import ACTION_OPTIONS, SIGNAL_COMFORT_UPDATED, SIGNAL_DIAGNOSTICS_UPDATED
from .entity import VelairEntity
from .entity_registry import zone_sensor_object_id
from .zone_schedule import UNRECORDED_SCHEDULE_ATTRIBUTES, ZoneScheduleClock, schedule_attributes


async def async_setup_entry(
    hass: HomeAssistant,
    entry: VelairConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up Velair sensors."""
    climate_entities = get_configured_climate_entities(entry)
    schedule_clock = ZoneScheduleClock(hass)
    entities: list[SensorEntity] = [
        NextClimateEventSensor(entry),
        CurrentScheduleStateSensor(entry),
        DiagnosticsStatusSensor(entry),
    ]
    entities.extend(
        sensor
        for entity_id in climate_entities
        for sensor in (
            ZoneActiveTargetTemperatureSensor(
                entry,
                entity_id,
                temperature_unit=_climate_temperature_unit(hass, entity_id),
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneScheduleSensor(
                entry, entity_id, clock=schedule_clock, zone_name=_climate_name(hass, entity_id),
            ),
            ZoneEnvironmentalConditionSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneVentilationOpportunitySensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneAirQualitySensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneOverrideStateSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneControlSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneDeliveryDiagnosticsSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZonePreconditioningStartSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
            ZoneRoomAssistStateSensor(
                entry,
                entity_id,
                zone_name=_climate_name(hass, entity_id),
            ),
        )
    )
    async_add_entities(entities)


class NextClimateEventSensor(VelairEntity, SensorEntity):
    """Sensor exposing the next scheduled climate event."""

    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_translation_key = "next_climate_event"

    def __init__(self, entry: VelairConfigEntry) -> None:
        """Initialize the sensor."""
        super().__init__(entry, "next_climate_event")

    @property
    def native_value(self):
        """Return the next event timestamp."""
        event = self.scheduler.next_event
        return event.when if event is not None else None

    @property
    def extra_state_attributes(self) -> dict[str, str | float | int | list | None] | None:
        """Return details about the next event time."""
        event = self.scheduler.next_event
        if event is None:
            return None

        events = self.scheduler.next_events
        return {
            **_serialize_event(event),
            "event_count": len(events),
            "events": [_serialize_event(next_event) for next_event in events],
        }


class CurrentScheduleStateSensor(VelairEntity, SensorEntity):
    """Sensor exposing the current operational scheduler status."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [
        "paused",
        "override_active",
        "scheduled",
        "idle",
        "temperature_migration_required",
    ]
    _attr_translation_key = "scheduler_status"

    def __init__(self, entry: VelairConfigEntry) -> None:
        """Initialize the sensor."""
        super().__init__(entry, "current_schedule_state")

    @property
    def native_value(self) -> str:
        """Return the current operational status."""
        return self.scheduler.get_operational_status()

    @property
    def extra_state_attributes(self) -> dict[str, str | dict | None] | None:
        """Return mode expiration details."""
        attributes: dict[str, str | dict | None] = {}
        paused_until = self._entry.runtime_data.storage.data["global_"].get(
            "paused_until"
        )
        if paused_until is not None:
            attributes["paused_until"] = paused_until
        paused_started_at = self._entry.runtime_data.storage.data["global_"].get(
            "paused_started_at"
        )
        if paused_started_at is not None:
            attributes["paused_started_at"] = paused_started_at

        attributes["global_mode"] = self.scheduler.mode

        return attributes or None


class DiagnosticsStatusSensor(VelairEntity, SensorEntity):
    """Sensor exposing Velair's authoritative diagnostic health."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_options = ["ok", "warning", "error"]
    _attr_translation_key = "diagnostics_status"

    def __init__(self, entry: VelairConfigEntry) -> None:
        """Initialize the diagnostics sensor."""
        super().__init__(entry, "diagnostics_status")

    @property
    def native_value(self) -> str:
        """Return the current aggregate diagnostic state."""
        return self._entry.runtime_data.diagnostics.automation_summary()["status"]

    @property
    def extra_state_attributes(self) -> dict[str, object]:
        """Return compact counts and evidence codes without raw error text."""
        summary = self._entry.runtime_data.diagnostics.automation_summary()
        unit_counts = summary["unit_counts"]
        return {
            "scheduler_mode": summary["scheduler_mode"],
            "scheduler_status": summary["scheduler_status"],
            "units_ok": unit_counts["ok"],
            "units_warning": unit_counts["warning"],
            "units_error": unit_counts["error"],
            "issue_count": summary["issue_count"],
            "warning_count": summary["warning_count"],
            "error_count": summary["error_count"],
            "issue_codes": summary["issue_codes"],
        }

    async def async_added_to_hass(self) -> None:
        """Subscribe only to coalesced diagnostic changes."""
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                SIGNAL_DIAGNOSTICS_UPDATED,
                self._handle_diagnostics_update,
            )
        )

    @callback
    def _handle_diagnostics_update(self) -> None:
        """Write the latest diagnostic state."""
        self.async_write_ha_state()


class _ZoneSensor(VelairEntity, SensorEntity):
    """Base sensor associated with one managed climate zone."""

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        key: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize a zone sensor."""
        self._climate_entity_id = climate_entity_id
        self._sensor_key = key
        zone_key = climate_entity_id.replace(".", "_")
        super().__init__(entry, f"{zone_key}_{key}")
        self._attr_translation_placeholders = {
            "zone": zone_name or climate_entity_id
        }

    @property
    def suggested_object_id(self) -> str:
        """Suggest descriptive IDs for new entities; preserve registry identity."""
        return zone_sensor_object_id(self._climate_entity_id, self._sensor_key)

    @property
    def available(self) -> bool:
        """Hide unit-bound zone projections while scheduler data is blocked."""
        return not bool(
            getattr(self.scheduler, "temperature_migration_blocked", False)
        )


class ZoneActiveTargetTemperatureSensor(_ZoneSensor):
    """Sensor exposing the active scheduled target temperature for one zone."""

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_suggested_display_precision = 1
    _attr_translation_key = "zone_active_target_temperature"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        temperature_unit: str = UnitOfTemperature.CELSIUS,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the sensor."""
        self._attr_native_unit_of_measurement = temperature_unit
        super().__init__(
            entry,
            climate_entity_id,
            "active_target_temperature",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> float | None:
        """Return the active scheduled target temperature."""
        event = self.scheduler.get_active_target_event(self._climate_entity_id)
        return event.temperature if event is not None else None

    @property
    def extra_state_attributes(self) -> dict[str, str | float | None] | None:
        """Return details about the active schedule block."""
        event = self.scheduler.get_active_target_event(self._climate_entity_id)
        if event is None:
            return None

        return _serialize_event(event)


class ZoneScheduleSensor(_ZoneSensor):
    """Expose the nominal weekly program while temporary controls are active."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [*ACTION_OPTIONS, "no_schedule"]
    _attr_translation_key = "zone_schedule"
    _unrecorded_attributes = UNRECORDED_SCHEDULE_ATTRIBUTES

    def __init__(self, entry, climate_entity_id, *, clock: ZoneScheduleClock, zone_name=None):
        super().__init__(entry, climate_entity_id, "schedule", zone_name=zone_name)
        self._clock = clock
        self._view = None

    @property
    def available(self) -> bool:
        return self._view is not None

    @property
    def native_value(self) -> str | None:
        return self._view.action if self._view is not None else None

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        if self._view is None:
            return None
        return schedule_attributes(self._view) or None

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(lambda: self._clock.track(self._refresh, None))
        self._refresh(dt_util.now(), initial=True)

    @callback
    def _handle_scheduler_update(self) -> None:
        self._refresh(dt_util.now())

    @callback
    def _refresh(self, now, *, initial=False) -> None:
        view = self.scheduler.get_zone_schedule(self._climate_entity_id, now)
        self._clock.track(self._refresh, view.next_boundary if view else None)
        previous, self._view = self._view, view
        if initial or previous is view:
            return
        if (previous is None or view is None or previous.action != view.action
                or schedule_attributes(previous) != schedule_attributes(view)):
            try:
                self.async_write_ha_state()
            except Exception:
                self._view = previous
                raise


class _ComfortSensor(_ZoneSensor):
    """Write only the affected physical assessment, borrowing during one write."""

    _comfort_write_assessment = None

    def _comfort_assessment(self):
        if self._comfort_write_assessment is not None:
            return self._comfort_write_assessment
        projection = getattr(self.scheduler, "_comfort_projection", None)
        if projection is not None:
            return projection.current(self._climate_entity_id, detached=False)
        return self.scheduler.get_comfort_assessment(self._climate_entity_id)

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(
            self.hass, SIGNAL_COMFORT_UPDATED, self._handle_comfort_update))

    @callback
    def _handle_comfort_update(self, entities) -> None:
        if self._climate_entity_id in entities:
            self._handle_scheduler_update()

    @callback
    def _handle_scheduler_update(self) -> None:
        # This reference never escapes the synchronous HA state write. Public
        # attributes below detach only the fields actually exposed by the sensor.
        previous = self._comfort_write_assessment
        self._comfort_write_assessment = None
        try:
            self._comfort_write_assessment = self._comfort_assessment()
            self.async_write_ha_state()
        finally:
            self._comfort_write_assessment = previous


class ZoneEnvironmentalConditionSensor(_ComfortSensor):
    """Sensor exposing the environmental condition for one zone."""

    # Keep detailed payloads live without repeating them in Recorder history.
    _unrecorded_attributes = frozenset({
        "range_summary",
        "ventilation_opportunity",
        "comfort_zone",
        "temperature_source",
        "humidity_source",
        "derived_metrics",
        "outdoor",
        "insights",
    })
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [
        "monitoring_off",
        "no_readings",
        "temperature_comfortable",
        "humidity_comfortable",
        "comfortable",
        "cold",
        "hot",
        "dry",
        "humid",
        "cold_and_dry",
        "cold_and_humid",
        "hot_and_dry",
        "hot_and_humid",
    ]
    _attr_translation_key = "zone_environmental_condition"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the environmental condition sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "environmental_condition",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current human environmental condition."""
        assessment = self._comfort_assessment()
        condition = assessment.get("condition")
        return condition if isinstance(condition, str) else "no_readings"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact source and reading-quality context."""
        assessment = self._comfort_assessment()
        return deepcopy(_compact_attributes(
            {
                "data_quality": assessment.get("data_quality"),
                "data_issues": assessment.get("data_issues"),
                "range_summary": assessment.get("range_summary"),
                "ventilation_opportunity": assessment.get(
                    "ventilation_opportunity"
                ),
                "comfort_zone": assessment.get("comfort_zone"),
                "temperature_source": _metric_entity_id(
                    assessment.get("temperature")
                ),
                "humidity_source": _metric_entity_id(
                    assessment.get("humidity")
                ),
                "derived_metrics": _active_derived_metrics(
                    assessment.get("derived_metrics")
                ),
                "outdoor": assessment.get("outdoor"),
                "insights": assessment.get("insights"),
            }
        ))


class ZoneVentilationOpportunitySensor(_ComfortSensor):
    """Sensor exposing cautious, observational ventilation guidance."""

    _unrecorded_attributes = frozenset({
        "evaluation_scope",
        "data_quality",
        "data_issues",
        "outdoor_temperature_source",
        "outdoor_humidity_source",
        "potential_effects",
    })
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [
        "unavailable",
        "no_opportunity",
        "may_help",
        "comfort_possible",
        "trade_off",
        "already_comfortable",
    ]
    _attr_translation_key = "zone_ventilation_opportunity"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the ventilation opportunity sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "ventilation_opportunity",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current ventilation opportunity."""
        assessment = self._comfort_assessment()
        projection = assessment.get("ventilation_opportunity")
        state = projection.get("state") if isinstance(projection, dict) else None
        return state if state in self._attr_options else "unavailable"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact evidence for the projected state."""
        assessment = self._comfort_assessment()
        projection = assessment.get("ventilation_opportunity")
        projection = projection if isinstance(projection, dict) else {}
        outdoor = assessment.get("outdoor")
        outdoor = outdoor if isinstance(outdoor, dict) else {}
        attributes = _compact_attributes(
            {
                "evaluation_scope": projection.get("evaluation_scope"),
                "reason": projection.get("reason"),
                "data_quality": outdoor.get("data_quality"),
                "data_issues": outdoor.get("data_issues"),
                "outdoor_temperature_source": _metric_entity_id(
                    outdoor.get("temperature")
                ),
                "outdoor_humidity_source": _metric_entity_id(
                    outdoor.get("humidity")
                ),
            }
        ) or {}
        potential_effects = projection.get("potential_effects")
        blocked_by = projection.get("blocked_by")
        attributes["potential_effects"] = (
            list(potential_effects) if isinstance(potential_effects, list) else []
        )
        attributes["blocked_by"] = (
            list(blocked_by) if isinstance(blocked_by, list) else []
        )
        return deepcopy(attributes)


class ZoneAirQualitySensor(_ComfortSensor):
    """Sensor exposing the CO2-derived air-quality state for one zone."""

    _unrecorded_attributes = frozenset({"co2_source"})
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["not_monitored", "unavailable", "good", "elevated", "poor"]
    _attr_translation_key = "zone_air_quality"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the air-quality sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "air_quality",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current CO2-derived air quality."""
        assessment = self._comfort_assessment()
        air_quality = assessment.get("air_quality")
        return air_quality if isinstance(air_quality, str) else "unavailable"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact CO2 source context."""
        assessment = self._comfort_assessment()
        co2 = assessment.get("co2")
        return _compact_attributes(
            {
                "availability": (
                    co2.get("availability") if isinstance(co2, dict) else None
                ),
                "co2_source": _metric_entity_id(co2),
            }
        )


class ZoneOverrideStateSensor(_ZoneSensor):
    """Sensor exposing whether one zone has an active override."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["none", "boost", "paused", "disabled"]
    _attr_translation_key = "zone_override_state"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the zone override sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "override_state",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current override state."""
        status = self.scheduler.get_zone_override_status(self._climate_entity_id)
        state = status.get("state")
        return state if isinstance(state, str) else "none"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact active override context."""
        status = self.scheduler.get_zone_override_status(self._climate_entity_id)
        return _compact_attributes(
            {
                key: status.get(key)
                for key in (
                    "started_at", "until", "action", "pause_id",
                    "pause_count", "pause_ids", "manual",
                )
            }
        )


class ZoneControlSensor(_ZoneSensor):
    """Sensor exposing the compact control context for one zone."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["automatic", "manual", "external"]
    _attr_translation_key = "zone_control"

    @property
    def available(self) -> bool:
        """Keep non-temperature control ownership available during migration."""
        return True

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the zone control sensor."""
        self._status_cache: dict[str, object] | None = None
        super().__init__(
            entry,
            climate_entity_id,
            "control",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current control owner."""
        status = self._status()
        value = status.get("control_mode")
        return value if isinstance(value, str) else "automatic"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return low-churn schedule and Manual-control context."""
        status = self._status()
        return _compact_attributes(
            {
                key: status.get(key)
                for key in (
                    "runtime_state",
                    "schedule_source",
                    "profile_id",
                    "profile_name",
                    "profile_override",
                    "mode_id",
                    "mode_name",
                    "preset_key",
                    "preset_name",
                    "manual_source",
                    "manual_started_at",
                    "manual_until",
                    "manual_policy",
                )
            }
        )

    def _status(self) -> dict[str, object]:
        if self._status_cache is None:
            self._status_cache = self.scheduler.get_zone_control_status(
                self._climate_entity_id
            )
        return self._status_cache

    @callback
    def _handle_scheduler_update(self) -> None:
        """Refresh the shared property snapshot before writing state."""
        self._status_cache = self.scheduler.get_zone_control_status(
            self._climate_entity_id
        )
        super()._handle_scheduler_update()


class ZoneDeliveryDiagnosticsSensor(_ZoneSensor):
    """Sensor exposing safe, runtime-only delivery evidence for one zone."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_entity_registry_enabled_default = False
    _attr_options = [
        "idle",
        "success",
        "failed",
        "retrying",
        "exhausted",
        "invalid_intent",
        "cancelled",
        "unavailable",
    ]
    _attr_translation_key = "zone_delivery_diagnostics"

    @property
    def available(self) -> bool:
        """Keep unit-labelled runtime evidence available during migration."""
        return True

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the zone delivery diagnostics sensor."""
        self._status_cache: dict[str, object] | None = None
        super().__init__(
            entry,
            climate_entity_id,
            "delivery_diagnostics",
            zone_name=zone_name,
        )

    def _status(self) -> dict[str, object]:
        if self._status_cache is None:
            self._status_cache = (
                self._entry.runtime_data.diagnostics.zone_delivery_diagnostics(
                    self._climate_entity_id
                )
            )
        return self._status_cache

    @property
    def native_value(self) -> str:
        """Return the latest delivery outcome."""
        value = self._status().get("status")
        return value if isinstance(value, str) else "idle"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return safe delivery timestamps, codes, and accepted target context."""
        status = self._status()
        return _compact_attributes(
            {
                key: status.get(key)
                for key in (
                    "updated_at",
                    "retry_count",
                    "last_error_at",
                    "last_error_code",
                    "last_accepted_at",
                    "last_accepted_source",
                    "last_accepted_action",
                    "last_accepted_hvac_mode",
                    "last_accepted_temperature_unit",
                    "last_accepted_temperature",
                    "last_accepted_target_temp_low",
                    "last_accepted_target_temp_high",
                )
            }
        )

    async def async_added_to_hass(self) -> None:
        """Subscribe only to diagnostic changes without polling."""
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                SIGNAL_DIAGNOSTICS_UPDATED,
                self._handle_diagnostics_update,
            )
        )

    @callback
    def _handle_diagnostics_update(self) -> None:
        """Write the latest delivery state."""
        self._status_cache = (
            self._entry.runtime_data.diagnostics.zone_delivery_diagnostics(
                self._climate_entity_id
            )
        )
        self.async_write_ha_state()


class ZonePreconditioningStartSensor(_ZoneSensor):
    """Sensor exposing the next or active preconditioning start."""

    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_translation_key = "zone_preconditioning_start"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the preconditioning start sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "preconditioning_start",
            zone_name=zone_name,
        )

    @property
    def native_value(self):
        """Return the calculated preconditioning start timestamp."""
        event = self._preconditioning_event()
        return event.when if event is not None else None

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact prediction context."""
        event = self._preconditioning_event()
        if event is None or event.target_when is None:
            next_event = self.scheduler.get_next_event_for_zone(self._climate_entity_id)
            dependency = getattr(next_event, "preconditioning_dependency", None)
            return {"preconditioning_dependency": dependency} if dependency is not None else None

        diagnostics = event.preconditioning_diagnostics or {}
        return _compact_attributes(
            {
                "status": "active" if event.when <= dt_util.now() else "planned",
                "scheduled_for": event.target_when.isoformat(),
                "lead_minutes": round(
                    (event.target_when - event.when).total_seconds() / 60
                ),
                "direction": diagnostics.get("direction"),
                "target_kind": diagnostics.get("target_kind"),
                "target_boundary": diagnostics.get("target_boundary"),
                "boundary_temperature": diagnostics.get("boundary_temperature"),
                "model_source": diagnostics.get("source"),
                "target_temperature": event.temperature,
                "target_temp_low": event.target_temp_low,
                "target_temp_high": event.target_temp_high,
                "hvac_mode": event.hvac_mode,
                "preconditioning_dependency": getattr(event, "preconditioning_dependency", None),
            }
        )

    def _preconditioning_event(self):
        """Return the cached preconditioning event for this zone."""
        event = self.scheduler.get_next_event_for_zone(self._climate_entity_id)
        if (
            event is not None
            and event.target_when is not None
            and event.when < event.target_when
        ):
            return event
        return None


class ZoneRoomAssistStateSensor(_ZoneSensor):
    """Sensor exposing the Room Assist runtime state for one zone."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [
        "unavailable",
        "not_configured",
        "disabled",
        "blocked",
        "idle",
        "holding",
        "assisting",
        "ready",
    ]
    _attr_translation_key = "zone_room_assist_state"

    def __init__(
        self,
        entry: VelairConfigEntry,
        climate_entity_id: str,
        *,
        zone_name: str | None = None,
    ) -> None:
        """Initialize the Room Assist state sensor."""
        super().__init__(
            entry,
            climate_entity_id,
            "room_assist_state",
            zone_name=zone_name,
        )

    @property
    def native_value(self) -> str:
        """Return the current Room Assist state."""
        status = self.scheduler.get_room_sensor_assist_status(
            self._climate_entity_id
        )
        value = status.get("status")
        return value if isinstance(value, str) else "unavailable"

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Return compact Room Assist target context."""
        status = self.scheduler.get_room_sensor_assist_status(
            self._climate_entity_id
        )
        attributes = {
            key: status.get(key)
            for key in (
                "room_temperature_entity_id",
                "target_temperature",
                "applied_temperature",
                "applied_offset",
                "calculated_temperature",
                "scheduled_target_guard",
                "hysteresis_phase",
                "hysteresis_target",
                "deadband_low",
                "deadband_high",
                "target_temp_low",
                "target_temp_high",
                "applied_target_temp_low",
                "applied_target_temp_high",
                "climate_target_temp_low",
                "climate_target_temp_high",
                "range_shift",
                "preconditioning_offset",
                "direction",
                "hvac_mode",
                "active_from",
                "target_when",
            )
        }
        assist_delta = status.get("assist_delta")
        if isinstance(assist_delta, int | float) and assist_delta > 0:
            attributes["assist_delta"] = assist_delta
        return _compact_attributes(attributes)


def _serialize_event(event) -> dict[str, object]:
    """Serialize a climate event for entity attributes."""
    payload = {
        "entity_id": event.entity_id,
        "action": event.action,
        "hvac_mode": event.hvac_mode,
        "temperature": event.temperature,
        "weekday": event.weekday,
        "start": event.start,
        "when": event.when.isoformat(),
        "target_when": (
            event.target_when.isoformat()
            if event.target_when is not None
            else None
        ),
    }
    target_temp_low = getattr(event, "target_temp_low", None)
    target_temp_high = getattr(event, "target_temp_high", None)
    if target_temp_low is not None and target_temp_high is not None:
        payload["target_temp_low"] = target_temp_low
        payload["target_temp_high"] = target_temp_high
    dependency = getattr(event, "preconditioning_dependency", None)
    if dependency is not None:
        payload["preconditioning_dependency"] = dependency
    return payload


def _metric_entity_id(metric: object) -> str | None:
    """Return a comfort metric source entity ID."""
    if not isinstance(metric, dict):
        return None
    entity_id = metric.get("entity_id")
    return entity_id if isinstance(entity_id, str) else None


def _active_derived_metrics(metrics: object) -> dict[str, object] | None:
    """Return only configured derived metrics for compact entity attributes."""
    if not isinstance(metrics, dict):
        return None
    active = {
        metric: value
        for metric, value in metrics.items()
        if isinstance(value, dict) and value.get("availability") != "not_monitored"
    }
    return active or None


def _compact_attributes(values: dict[str, object]) -> dict[str, object] | None:
    """Drop unavailable optional attributes."""
    attributes = {
        key: value
        for key, value in values.items()
        if value is not None and value != []
    }
    return attributes or None


def _climate_temperature_unit(hass: HomeAssistant, entity_id: str) -> str:
    """Return the climate unit, falling back to the Home Assistant unit system."""
    state = hass.states.get(entity_id)
    attributes = getattr(state, "attributes", {}) if state is not None else {}
    unit = attributes.get("unit_of_measurement")
    if unit in (UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT):
        return unit

    configured_unit = getattr(
        getattr(getattr(hass, "config", None), "units", None),
        "temperature_unit",
        None,
    )
    if configured_unit in (
        UnitOfTemperature.CELSIUS,
        UnitOfTemperature.FAHRENHEIT,
    ):
        return configured_unit
    return UnitOfTemperature.CELSIUS


def _climate_name(hass: HomeAssistant, entity_id: str) -> str:
    """Return a readable climate name for entity translation placeholders."""
    state = hass.states.get(entity_id)
    attributes = getattr(state, "attributes", {}) if state is not None else {}
    friendly_name = attributes.get("friendly_name")
    if isinstance(friendly_name, str) and friendly_name:
        return friendly_name
    return entity_id.partition(".")[2] or entity_id
