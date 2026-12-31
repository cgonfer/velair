"""Event-driven equipment shutdown using Room Assist's committed demand.

This module owns actuator deadlines, never a second temperature hysteresis.
Mode durations describe Home Assistant commands/readback, not compressor runtime.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from homeassistant.core import callback
from homeassistant.helpers.event import async_track_point_in_time
from homeassistant.util import dt as dt_util

from .delivery_guard import DeliverySuperseded, accepted_temperature_target, check_delivery

ENABLED = "room_sensor_assist_shutdown_enabled"
MIN_ON = "room_sensor_assist_minimum_on_seconds"
MIN_OFF = "room_sensor_assist_minimum_off_seconds"


@dataclass
class Transition:
    mode: str
    since: datetime
    observed: str | None


class EquipmentShutdownRuntime:
    """One scheduler-owned actuator state with one deadline per logical zone."""

    def __init__(self, scheduler):
        self.owner = scheduler
        self.records: dict[str, dict] = {}
        self.transitions: dict[str, Transition] = {}
        self.timers: dict[str, tuple[datetime, object]] = {}
        self.continuations = {}

    def config(self, entity):
        return self.owner._data["zones"].get(entity, {}).get("preconditioning", {})

    def members(self, entity):
        return self.owner.physical_members(entity)

    def _mode(self, member):
        state = self.owner._hass.states.get(member)
        return getattr(state, "state", None)

    def _transition(self, member, now):
        state = self.owner._hass.states.get(member)
        mode = getattr(state, "state", None)
        previous = self.transitions.get(member)
        if mode not in (None, "unknown", "unavailable"):
            if previous is None or previous.observed != mode:
                # Matching delayed readback must not restart an accepted cycle.
                if previous is not None and previous.mode == mode:
                    previous.observed = mode
                else:
                    changed = getattr(state, "last_changed", None)
                    since = changed if isinstance(changed, datetime) and changed.tzinfo and changed <= now else now
                    previous = Transition(mode, since, mode)
                    self.transitions[member] = previous
        return previous

    def _accepted(self, entity, mode):
        for member in self.members(entity):
            self.accepted_member(member, mode)

    @callback
    def accepted_member(self, member, mode):
        """Record each accepted physical mode, including partial group actions."""
        now = dt_util.now()
        previous = self._transition(member, now)
        if previous is None or (previous.mode == "off") != (mode == "off"):
            self.transitions[member] = Transition(mode, now, self._mode(member))

    def deadline(self, entity, turning_on):
        """A group changes together after its latest member protection."""
        now = dt_util.now()
        seconds = self.config(entity).get(MIN_OFF if turning_on else MIN_ON, 0)
        if not seconds:
            return None
        deadlines = []
        for member in self.members(entity):
            transition = self._transition(member, now)
            if transition is not None and ((transition.mode == "off") == turning_on):
                deadline = transition.since + timedelta(seconds=seconds)
                if deadline > now:
                    deadlines.append(deadline)
        return max(deadlines) if deadlines else None

    def reason(self, entity, config, mode, temperature_only=False):
        if not config.get(ENABLED):
            return "disabled"
        if not config.get("room_sensor_assist_enabled"):
            return "assist_disabled"
        if temperature_only or mode not in ("heat", "cool"):
            return "unsupported_mode"
        if config.get("room_sensor_assist_deadband", 0) <= 0:
            return "zero_deadband"
        if "off" not in self.owner._climate_manager.supported_hvac_modes(entity):
            return "unsupported_off"
        return None

    @callback
    def cancel_timer(self, entity):
        previous = self.timers.pop(entity, None)
        if previous:
            previous[1]()

    @callback
    def schedule(self, entity, deadline):
        if self.timers.get(entity, (None,))[0] == deadline:
            return
        self.cancel_timer(entity)
        @callback
        def wake(_now):
            self.timers.pop(entity, None)
            if not self.owner._stopped:
                self.owner._hass.async_create_task(self._wake(entity))
        self.timers[entity] = (deadline, async_track_point_in_time(self.owner._hass, wake, deadline))

    async def _wake(self, entity):
        # Always resolve current authority: never replay the target at arming time.
        event = self.owner._resolve_authoritative_delivery_event(entity)
        if event is None:
            self.cancel(entity)
            return
        continuation = self.continuations.pop(entity, None)
        if continuation is not None:
            await continuation()
        else:
            await self.owner._async_apply_event(event, source="equipment_shutdown_timer")
        self.owner._async_write_state()

    @callback
    def cancel(self, entity):
        self.cancel_timer(entity)
        self.continuations.pop(entity, None)
        self.records.pop(entity, None)

    @callback
    def stop(self):
        # Teardown must not turn a regulated-Off climate on via legacy target restoration.
        for entity, record in self.records.items():
            if record.get("owned_off") or record.get("status") == "minimum_off":
                self.owner._room_sensor_assist_states.pop(entity, None)
                self.owner._room_sensor_assist_inflight.pop(entity, None)
        for entity in list(self.timers):
            self.cancel_timer(entity)
        self.records.clear()
        self.continuations.clear()

    def needs_on(self, entity):
        record = self.records.get(entity)
        return bool(record and record.get("demand") and not record.get("accepted_on"))

    def waiting_start(self, entity):
        return self.records.get(entity, {}).get("status") == "minimum_off"

    async def apply(self, state, config, *, force_apply=False):
        """Consume an Off/wait decision; On uses normal assisted delivery."""
        entity, mode = state.entity_id, state.hvac_mode
        if self.reason(entity, config, mode, state.temperature_only):
            if entity in self.records:
                self.cancel(entity)
            return False
        intent = state.effective_control_intent or {}
        if not intent.get("valid"):
            return False
        demand = bool(intent["demand"])
        old = self.records.get(entity, {})
        same_target = (old.get("signature") == self._signature(state))
        record = {"state": state, "mode": mode, "demand": demand,
                  "signature": self._signature(state), "fallback": False,
                  "generation": self.owner._room_sensor_assist_generation(entity),
                  "accepted_on": bool(same_target and old.get("accepted_on") and all(self._mode(member) == mode for member in self.members(entity))),
                  "ready_members": {member for member in old.get("ready_members", set()) if self._mode(member) == mode} if same_target else set(),
                  "owned_off": bool(old.get("owned_off")),
                  "off_observed": bool(old.get("off_observed")) or (bool(old.get("owned_off")) and all(self._mode(member) == "off" for member in self.members(entity))),
                  "status": "requesting" if demand else "off",
                  "ready_at": None, "hold_until": None}
        self.records[entity] = record
        deadline = self.deadline(entity, demand)
        if deadline:
            record.update(status="minimum_off" if demand else "minimum_on",
                          ready_at=deadline if demand else None,
                          hold_until=None if demand else deadline)
            self.schedule(entity, deadline)
            if demand:
                self.owner._room_sensor_assist_states[entity] = state
                self.owner._refresh_room_sensor_assist_listener()
                return True
            # Keep current withdrawal setpoint during a minimum-On hold.
            return False
        self.cancel_timer(entity)
        if demand:
            return False
        check_delivery()
        if not record["owned_off"] or ((force_apply or record["off_observed"]) and any(self._mode(member) != "off" for member in self.members(entity))):
            try:
                await self.owner._climate_manager.async_turn_off(entity)
            except Exception:
                record["status"] = "delivery_failed"
                record["accepted_on"] = False
                raise
            self._accepted(entity, "off")
        record.update(owned_off=True, accepted_on=False)
        self.owner._room_sensor_assist_states[entity] = state
        self.owner._refresh_room_sensor_assist_listener()
        return True

    @staticmethod
    def _signature(state):
        return (state.hvac_mode, state.target_temperature, state.target_temp_low,
                state.target_temp_high, state.weekday, state.start,
                state.room_temperature_entity_id, state.applied_temperature,
                state.applied_target_temp_low, state.applied_target_temp_high)

    def accepted_on(self, entity):
        record = self.records.get(entity)
        if record:
            record.update(accepted_on=True, owned_off=False, ready_members=set(self.members(entity)))
        self._accepted(entity, (record or {}).get("mode", "heat"))

    def failed_on(self, entity):
        """A group failure may still include individually accepted terminal targets."""
        record = self.records.get(entity)
        if record:
            record.update(status="delivery_failed", accepted_on=False,
                ready_members={member for member in self.members(entity)
                               if accepted_temperature_target(member) is not None})
            now = dt_util.now()
            for member in record["ready_members"]:
                previous = self._transition(member, now)
                if previous is None or previous.mode == "off":
                    self.transitions[member] = Transition(record["mode"], now, self._mode(member))

    async def deliver_on(self, entity, deliver):
        self.guard_start(entity)
        try:
            await deliver()
        except Exception:
            self.failed_on(entity)
            raise
        if entity in self.records:
            self.accepted_on(entity)

    def guard_start(self, entity):
        deadline = self.deadline(entity, True)
        if deadline:
            self.schedule(entity, deadline)
            raise DeliverySuperseded

    async def restore(self, entity, *, reason=None):
        """Release assisted ownership only after CURRENT native intent succeeds."""
        record = self.records.get(entity)
        if not record:
            return False
        if reason in ("scheduler_mode_changed", "zone_disabled"):
            owned_off = record.get("owned_off") or record.get("status") == "minimum_off"
            self.cancel(entity)
            if owned_off:
                self.owner._room_sensor_assist_states.pop(entity, None)
                self.owner._room_sensor_assist_inflight.pop(entity, None)
            return bool(owned_off)
        if record.get("released"):
            return True
        protected_off = record.get("owned_off") or record.get("status") == "minimum_off"
        record.update(fallback=True, accepted_on=False, status="fallback", demand=None)
        event = self.owner._resolve_authoritative_delivery_event(entity)
        if event is None or event.action != "set_temperature" or event.temperature_only:
            owned_off = protected_off
            self.cancel(entity)
            if owned_off:
                self.owner._room_sensor_assist_states.pop(entity, None)
                self.owner._room_sensor_assist_inflight.pop(entity, None)
                return True
            return False
        deadline = self.deadline(entity, True)
        if deadline:
            record.update(status="minimum_off", ready_at=deadline, hold_until=None)
            self.schedule(entity, deadline)
            return True
        options = self.owner._room_sensor_assist_scheduled_target_options(entity, event.weekday, event.start)
        if event.temperature is not None:
            await self.owner._climate_manager.async_set_temperature(
                entity, event.temperature, ensure_on=True, hvac_mode=event.hvac_mode, **options)
        elif event.target_temp_low is not None and event.target_temp_high is not None:
            await self.owner._climate_manager.async_set_temperature_range(
                entity, event.target_temp_low, event.target_temp_high,
                ensure_on=True, hvac_mode=event.hvac_mode, **options)
        else:
            self.cancel(entity)
            return False
        self.release_native(entity, event.hvac_mode or "heat")
        self.owner._room_sensor_assist_states.pop(entity, None)
        self.owner._room_sensor_assist_inflight.pop(entity, None)
        self.owner._refresh_room_sensor_assist_listener()
        return True

    def release_native(self, entity, mode):
        self._accepted(entity, mode)
        record = self.records.setdefault(entity, {})
        record.update(released=True, fallback=True, accepted_on=False, status="fallback", ready_at=None, mode=mode)
        self.cancel_timer(entity)
        self.owner._room_sensor_assist_states.pop(entity, None)
        self.owner._room_sensor_assist_inflight.pop(entity, None)
        self.owner._refresh_room_sensor_assist_listener()

    def native_fallback_needed(self, entity, mode):
        if self.records.get(entity, {}).get("fallback"):
            return True
        config = self.config(entity)
        if "room_sensor_schedule" in config:
            config = self.owner._prepared_preconditioning(entity)
        return bool(config.get(ENABLED) and config.get("room_sensor_assist_enabled")
                    and mode in ("heat", "cool")
                    and self.owner._external_temperature(entity, config.get("room_temperature_entity_id")) is None)

    def projection(self, entity):
        record = self.records.get(entity)
        if not record:
            return None
        if record.get("released"):
            return {"active": False, "valid": False, "direction": None, "demand": None}
        state = record["state"]
        intent = state.effective_control_intent or {}
        zone = self.owner._data["zones"].get(entity, {})
        config = zone.get("preconditioning", {})
        if "room_sensor_schedule" in config:
            config = self.owner._prepared_preconditioning(entity)
        eligible = (not self.owner._stopped and self.owner.mode == "auto"
                    and zone.get("enabled") and config.get(ENABLED)
                    and config.get("room_sensor_assist_enabled")
                    and config.get("room_temperature_entity_id") == state.room_temperature_entity_id
                    and not self.owner._is_external_execution(entity)
                    and not self.owner._temperature_migration_blocked
                    and record.get("generation") == self.owner._room_sensor_assist_generation(entity)
                    and not self.owner._is_zone_override_active(entity, dt_util.now())
                    and self.owner._room_sensor_assist_state_matches_target_event(
                        state, self.owner._room_sensor_assist_target_event(entity)))
        room = self.owner._external_temperature(entity, state.room_temperature_entity_id)
        valid = bool(eligible and room is not None and not record.get("fallback"))
        ready = any(self._mode(member) == record["mode"]
                    for member in record.get("ready_members", set()))
        return {"active": True, "valid": valid, "direction": record["mode"],
                "demand": record["demand"] if valid else None,
                "thermal_demand": record["demand"] if valid else None,
                "shutdown_controlled": True, "ready": ready and valid,
                "ready_at": self._iso(record.get("ready_at")),
                "hold_until": self._iso(record.get("hold_until")) if valid else None,
                "equipment_state": self.owner._current_hvac_mode(entity),
                "source": intent.get("source", "normal"),
                "thresholds": intent.get("thresholds", {}),
                "temperature": room,
                "temperature_unit": self.owner._comfort_temperature_unit(entity),
                "sensor_entity_id": state.room_temperature_entity_id}

    @staticmethod
    def _iso(value):
        return value.isoformat() if value is not None else None

    def status(self, entity, config, event):
        record = self.records.get(entity)
        reason = self.reason(entity, config, getattr(event, "hvac_mode", None),
                             getattr(event, "temperature_only", False))
        result = {"enabled": bool(config.get(ENABLED)), "applicable": reason is None,
                  "reason": reason, "status": "inactive", "thermal_demand": None,
                  "requested_hvac_mode": None,
                  "observed_hvac_mode": self.owner._current_hvac_mode(entity),
                  "pending_until": None}
        if record:
            result.update(status=record["status"], thermal_demand=record.get("demand"),
                          requested_hvac_mode=record["mode"] if record.get("demand") or record.get("hold_until") or record.get("fallback") else "off",
                          pending_until=self._iso(record.get("ready_at") or record.get("hold_until")))
        groups = [group for group in self.owner._data.get("settings", {}).get("shared_demand_groups", [])
                  if entity in group.get("zones", {})]
        # Preserve the default observation cost: disabled zones must not copy
        # every source and its room readings just to render an invisible section.
        if not result["enabled"] or not groups:
            result["supplies"] = []
            return result
        provider = getattr(self.owner, "shared_demand_statuses", None)
        statuses = provider() if provider else {}
        result["supplies"] = [{"id": group["id"], "name": group["name"],
            **{key: statuses.get(group["id"], {}).get(key) for key in ("status", "output_state", "pending_until")}}
            for group in groups]
        return result
