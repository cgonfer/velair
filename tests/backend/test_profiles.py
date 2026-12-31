"""Climate profile backend tests."""

from __future__ import annotations

import asyncio
from copy import deepcopy
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

from .helpers import (
    ACTION_SET_HVAC_MODE,
    ACTION_SET_TEMPERATURE,
    ACTION_TURN_OFF,
    FakeClimateManager,
    FakeHass,
    MODE_PAUSED,
    NOW,
    VelairScheduler,
    normalize_schedule_data,
)
from custom_components.velair.models import (
    climate_profile_color,
    normalize_climate_profiles,
    validate_climate_profiles,
)
from custom_components.velair.const import MAX_PROFILE_DESCRIPTION_LENGTH
from custom_components.velair.climate_change_monitor import ClimateChangeMonitor
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.scheduler import _RoomSensorAssistState
import custom_components.velair.scheduler as scheduler_module
from custom_components.velair.storage import convert_portable_temperature_data
from custom_components.velair.temperature import CELSIUS, FAHRENHEIT


def _available_hass(*entity_ids: str) -> FakeHass:
    """Return a fake Home Assistant with explicit available climates."""
    hass = FakeHass()
    for entity_id in entity_ids:
        hass.states[entity_id] = SimpleNamespace(
            state="heat", attributes={"current_temperature": 20, "supported_features": 1}
        )
    return hass


def _profile(
    *,
    key: str = "away",
    behavior: str = "schedule",
    temperature: float = 18,
    action: str = "none",
) -> dict:
    zone: dict = {"behavior": behavior}
    if behavior == "schedule":
        zone["schedule"] = {
            weekday: (
                [{"start": "17:00", "temperature": temperature, "hvac_mode": "heat"}]
                if weekday == "tuesday"
                else []
            )
            for weekday in (
                "monday", "tuesday", "wednesday", "thursday",
                "friday", "saturday", "sunday",
            )
        }
    if behavior == "pause":
        zone["action"] = action
    return {
        "key": key,
        "name": "Away",
        "icon": "mdi:home-export-outline",
        "description": "Reduced climate use",
        "zones": {"climate.salon": zone},
    }


class ProfileNormalizationTest(unittest.TestCase):
    def test_normalization_persists_explicit_or_stable_default_color(self) -> None:
        legacy_profile = _profile()
        explicit_profile = _profile(key="summer")
        explicit_profile["color"] = "#ABCDEF"

        normalized = normalize_climate_profiles(
            [legacy_profile, explicit_profile],
            ["climate.salon"],
        )

        self.assertEqual(normalized[0]["color"], climate_profile_color("away"))
        self.assertEqual(normalized[1]["color"], "#abcdef")

    def test_normalization_drops_unmanaged_zones_and_hydrates_week(self) -> None:
        profile = _profile()
        profile["zones"]["climate.unmanaged"] = {"behavior": "pause"}
        profile["zones"]["climate.salon"]["schedule"] = {
            "tuesday": [{"start": "7:00", "temperature": 24, "hvac_mode": "cool"}]
        }

        normalized = normalize_climate_profiles([profile], ["climate.salon"])

        self.assertEqual(set(normalized[0]["zones"]), {"climate.salon"})
        schedule = normalized[0]["zones"]["climate.salon"]["schedule"]
        self.assertEqual(set(schedule), {
            "monday", "tuesday", "wednesday", "thursday",
            "friday", "saturday", "sunday",
        })
        self.assertEqual(schedule["tuesday"][0]["hvac_mode"], "cool")

    def test_active_profile_is_persisted_only_when_definition_exists(self) -> None:
        data = normalize_schedule_data(
            {"global": {"mode": "auto", "active_profile_id": "away"}, "profiles": [_profile()]},
            ["climate.salon"],
        )
        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertEqual(data["version"], 7)

        missing = normalize_schedule_data(
            {"global": {"mode": "auto", "active_profile_id": "missing"}, "profiles": [_profile()]},
            ["climate.salon"],
        )
        self.assertEqual(missing["global_"]["active_profile_ids"], [])

    def test_profile_schedule_temperatures_convert_and_snap(self) -> None:
        profile = _profile(temperature=20)
        hass = SimpleNamespace(
            states={
                "climate.salon": SimpleNamespace(
                    attributes={"min_temp": 41, "max_temp": 95, "target_temp_step": 1}
                )
            }
        )

        converted = convert_portable_temperature_data(
            {"profiles": [profile]}, CELSIUS, FAHRENHEIT, hass
        )

        self.assertEqual(
            converted["profiles"][0]["zones"]["climate.salon"]["schedule"]["tuesday"][0]["temperature"],
            68,
        )

    def test_strict_validation_rejects_malformed_or_lossy_profiles(self) -> None:
        duplicate = [_profile(), _profile()]
        null_temperature = _profile()
        null_temperature["zones"]["climate.salon"]["schedule"]["tuesday"][0][
            "temperature"
        ] = None
        malformed_block = _profile()
        malformed_block["zones"]["climate.salon"]["schedule"]["tuesday"] = [None]
        unsupported_field = _profile()
        unsupported_field["unexpected"] = True
        invalid_color = _profile()
        invalid_color["color"] = None

        cases = (
            ([None], "must be an object"),
            (duplicate, "Duplicate climate profile key"),
            ([null_temperature], "finite number"),
            ([malformed_block], "Invalid block"),
            ([unsupported_field], "unsupported fields"),
            ([_profile(behavior="pause", action="unknown")], "Invalid profile pause action"),
            ([invalid_color], "#RRGGBB"),
        )
        for profiles, message in cases:
            with self.subTest(message=message):
                with self.assertRaisesRegex(ValueError, message):
                    validate_climate_profiles(profiles, ["climate.salon"])

    def test_strict_validation_preserves_valid_profile_data(self) -> None:
        profile = _profile()
        profile["color"] = "#ABCDEF"

        validated = validate_climate_profiles([profile], ["climate.salon"])

        self.assertEqual(len(validated), 1)
        self.assertEqual(validated[0]["key"], "away")
        self.assertEqual(validated[0]["color"], "#abcdef")
        self.assertEqual(
            validated[0]["zones"]["climate.salon"]["schedule"]["tuesday"][0][
                "temperature"
            ],
            18.0,
        )


class ProfileSchedulerTest(unittest.IsolatedAsyncioTestCase):
    def _scheduler(self):
        data = normalize_schedule_data(None, ["climate.salon", "climate.bedroom"])
        data["zones"]["climate.salon"]["schedule"]["tuesday"] = [
            {"start": "17:00", "action": ACTION_SET_TEMPERATURE, "temperature": 21.0}
        ]
        data["zones"]["climate.bedroom"]["schedule"]["tuesday"] = [
            {"start": "17:00", "action": ACTION_SET_TEMPERATURE, "temperature": 20.0}
        ]
        manager = FakeClimateManager()
        saves: list[bool] = []

        async def save() -> None:
            saves.append(True)

        scheduler = VelairScheduler(
            _available_hass("climate.salon", "climate.bedroom"),
            data,
            manager,
            save,
        )
        return scheduler, data, manager, saves

    async def test_activation_uses_profile_schedule_and_omitted_zone_normal(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))

        await scheduler.async_activate_profile("away")

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertIn(("set_temperature", "climate.salon", 18.0, True, "heat"), manager.calls)
        self.assertEqual(scheduler.get_current_event("climate.bedroom").temperature, 20.0)
        self.assertTrue(
            scheduler._room_sensor_assist_scheduled_target_exists(
                "climate.salon",
                "tuesday",
                "17:00",
                18.0,
                "heat",
            )
        )
        self.assertFalse(
            scheduler._room_sensor_assist_scheduled_target_exists(
                "climate.salon",
                "tuesday",
                "17:00",
                21.0,
                None,
            )
        )

    async def test_failed_profile_save_preserves_concurrent_owned_pause(self) -> None:
        data = normalize_schedule_data(None, ["climate.salon"])
        manager = FakeClimateManager()
        profile_save_started = asyncio.Event()
        release_profile_save = asyncio.Event()
        save_calls = 0

        async def save() -> None:
            nonlocal save_calls
            save_calls += 1
            if save_calls == 1:
                profile_save_started.set()
                await release_profile_save.wait()
                raise RuntimeError("profile save failed")

        scheduler = VelairScheduler(
            _available_hass("climate.salon"),
            data,
            manager,
            save,
        )
        profile_task = asyncio.create_task(
            scheduler.async_set_profile(_profile(temperature=18))
        )
        await profile_save_started.wait()

        pause_task = asyncio.create_task(
            scheduler.async_pause_zone("climate.salon", pause_id="window_guard")
        )
        await asyncio.sleep(0)
        await pause_task
        release_profile_save.set()
        with self.assertRaisesRegex(RuntimeError, "profile save failed"):
            await profile_task

        self.assertEqual(
            data["zones"]["climate.salon"]["pauses"][0]["pause_id"],
            "window_guard",
        )
        self.assertEqual(data["zones"]["climate.salon"]["override"]["type"], "pause")

    async def test_activation_applies_a_cooling_profile_schedule(self) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        profile = _profile(temperature=24)
        profile["zones"]["climate.salon"]["schedule"]["tuesday"][0][
            "hvac_mode"
        ] = "cool"
        await scheduler.async_set_profile(profile)

        await scheduler.async_activate_profile("away")

        self.assertIn(
            ("set_temperature", "climate.salon", 24.0, True, "cool"),
            manager.calls,
        )

    async def test_activation_applies_profile_block_inherited_from_previous_day(
        self,
    ) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        schedule = profile["zones"]["climate.salon"]["schedule"]
        schedule["monday"] = schedule["tuesday"]
        schedule["tuesday"] = []
        await scheduler.async_set_profile(profile)

        await scheduler.async_activate_profile("away")

        self.assertIn(
            ("set_temperature", "climate.salon", 18.0, True, "heat"),
            manager.calls,
        )
        event = scheduler.get_current_event("climate.salon")
        self.assertEqual(event.weekday, "monday")
        self.assertEqual(event.start, "17:00")

    async def test_updating_the_active_profile_reapplies_its_changed_schedule(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        await scheduler.async_activate_profile("away")
        manager.calls.clear()

        await scheduler.async_set_profile(_profile(temperature=19))

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertIn(
            ("set_temperature", "climate.salon", 19.0, True, "heat"),
            manager.calls,
        )

    async def test_active_profile_off_to_heat_echo_stays_automatic(self) -> None:
        entity_id = "climate.salon"
        hass = FakeHass()
        hass.config.units = SimpleNamespace(temperature_unit="°C")
        hass.states[entity_id] = SimpleNamespace(
            entity_id=entity_id,
            state="heat",
            attributes={
                "temperature": 20.0,
                "current_temperature": 20.0,
                "target_temp_step": 0.5,
                "min_temp": 5,
                "max_temp": 35,
                "supported_features": 1,
                "hvac_modes": ["off", "heat", "cool"],
            },
            context=None,
        )
        data = normalize_schedule_data(None, [entity_id])
        saves: list[bool] = []

        async def save() -> None:
            saves.append(True)

        manager = ClimateManager(hass)
        scheduler = VelairScheduler(hass, data, manager, save)
        off_profile = _profile()
        off_profile["zones"][entity_id]["schedule"]["tuesday"] = [
            {"start": "17:00", "action": ACTION_TURN_OFF}
        ]
        await scheduler.async_set_profile(off_profile)
        await scheduler.async_activate_profile("away")

        hass.states[entity_id].state = "off"
        hass.states[entity_id].attributes.pop("temperature", None)
        monitor = ClimateChangeMonitor(hass, [entity_id], manager, scheduler)

        class _EchoFirstModeChange:
            async def async_call(
                self, _domain, service, call_data, *, blocking=False, context=None
            ) -> None:
                if service not in {"set_hvac_mode", "set_temperature"}:
                    return
                old = hass.states[entity_id]
                attributes = dict(old.attributes)
                if service == "set_hvac_mode":
                    state = call_data["hvac_mode"]
                    attributes["temperature"] = 20.0
                else:
                    state = old.state
                    attributes["temperature"] = call_data["temperature"]
                new = SimpleNamespace(
                    entity_id=entity_id,
                    state=state,
                    attributes=attributes,
                    context=context,
                )
                hass.states[entity_id] = new
                monitor._handle_state_change(
                    SimpleNamespace(data={"old_state": old, "new_state": new})
                )

        hass.services = _EchoFirstModeChange()
        heat_profile = _profile(temperature=21)
        await scheduler.async_set_profile(heat_profile)
        await asyncio.sleep(0)
        await asyncio.sleep(0)

        runtime = scheduler.get_zone_runtime_statuses()[entity_id]
        self.assertEqual("automatic", runtime["control_mode"])
        self.assertFalse(any(
            pause.get("pause_id") == "velair.manual_adjustment"
            for pause in data["zones"][entity_id]["pauses"]
        ))

    async def test_active_mode_only_profile_restored_target_stays_automatic(
        self,
    ) -> None:
        entity_id = "climate.salon"
        hass = FakeHass()
        hass.config.units = SimpleNamespace(temperature_unit="°C")
        hass.states[entity_id] = SimpleNamespace(
            entity_id=entity_id,
            state="off",
            attributes={
                "current_temperature": 20.0,
                "target_temp_step": 0.5,
                "min_temp": 5,
                "max_temp": 35,
                "supported_features": 1,
                "hvac_modes": ["off", "heat", "cool"],
            },
            context=None,
        )
        data = normalize_schedule_data(None, [entity_id])

        async def save() -> None:
            return None

        manager = ClimateManager(hass)
        scheduler = VelairScheduler(hass, data, manager, save)
        monitor = ClimateChangeMonitor(hass, [entity_id], manager, scheduler)

        class _ContextlessRestoredTarget:
            async def async_call(
                self, _domain, service, call_data, *, blocking=False, context=None
            ) -> None:
                if service != "set_hvac_mode":
                    return
                old = hass.states[entity_id]
                target_echo = SimpleNamespace(
                    entity_id=entity_id,
                    state=old.state,
                    attributes={
                        **old.attributes,
                        "temperature": 21.0,
                    },
                    context=None,
                )
                hass.states[entity_id] = target_echo
                monitor._handle_state_change(
                    SimpleNamespace(
                        data={"old_state": old, "new_state": target_echo}
                    )
                )
                mode_echo = SimpleNamespace(
                    entity_id=entity_id,
                    state=call_data["hvac_mode"],
                    attributes=dict(target_echo.attributes),
                    context=None,
                )
                hass.states[entity_id] = mode_echo
                monitor._handle_state_change(
                    SimpleNamespace(
                        data={"old_state": target_echo, "new_state": mode_echo}
                    )
                )

        hass.services = _ContextlessRestoredTarget()
        profile = _profile()
        profile["zones"][entity_id]["schedule"]["tuesday"] = [
            {
                "start": "17:00",
                "action": ACTION_SET_HVAC_MODE,
                "hvac_mode": "heat",
            }
        ]

        await scheduler.async_set_profile(profile)
        await scheduler.async_activate_profile("away")
        await asyncio.sleep(0)
        await asyncio.sleep(0)

        runtime = scheduler.get_zone_runtime_statuses()[entity_id]
        self.assertEqual("automatic", runtime["control_mode"])
        self.assertFalse(any(
            pause.get("pause_id") == "velair.manual_adjustment"
            for pause in data["zones"][entity_id]["pauses"]
        ))
        self.assertFalse(any(
            event_data.get("event") == "external_climate_change_detected"
            for _event_type, event_data in hass.bus.events
        ))

    async def test_active_profile_heat_to_off_echo_stays_automatic(self) -> None:
        entity_id = "climate.salon"
        hass = FakeHass()
        hass.config.units = SimpleNamespace(temperature_unit="°C")
        hass.states[entity_id] = SimpleNamespace(
            entity_id=entity_id,
            state="heat",
            attributes={
                "temperature": 21.0,
                "current_temperature": 20.0,
                "target_temp_step": 0.5,
                "min_temp": 5,
                "max_temp": 35,
                "supported_features": 1,
                "hvac_modes": ["off", "heat", "cool"],
            },
            context=None,
        )
        data = normalize_schedule_data(None, [entity_id])

        async def save() -> None:
            return None

        manager = ClimateManager(hass)
        scheduler = VelairScheduler(hass, data, manager, save)
        await scheduler.async_set_profile(_profile(temperature=21))
        await scheduler.async_activate_profile("away")
        manager._contexts.clear()
        manager._expected.clear()
        monitor = ClimateChangeMonitor(hass, [entity_id], manager, scheduler)

        class _EchoOffWithTargetDisappearance:
            async def async_call(
                self, _domain, service, _call_data, *, blocking=False, context=None
            ) -> None:
                if service not in {"set_hvac_mode", "turn_off"}:
                    return
                old = hass.states[entity_id]
                new = SimpleNamespace(
                    entity_id=entity_id,
                    state="off",
                    attributes={
                        key: value
                        for key, value in old.attributes.items()
                        if key != "temperature"
                    },
                    context=context,
                )
                hass.states[entity_id] = new
                monitor._handle_state_change(
                    SimpleNamespace(data={"old_state": old, "new_state": new})
                )

        hass.services = _EchoOffWithTargetDisappearance()
        off_profile = _profile()
        off_profile["zones"][entity_id]["schedule"]["tuesday"] = [
            {"start": "17:00", "action": ACTION_TURN_OFF}
        ]
        await scheduler.async_set_profile(off_profile)
        await asyncio.sleep(0)
        await asyncio.sleep(0)

        runtime = scheduler.get_zone_runtime_statuses()[entity_id]
        self.assertEqual("automatic", runtime["control_mode"])
        self.assertFalse(any(
            pause.get("pause_id") == "velair.manual_adjustment"
            for pause in data["zones"][entity_id]["pauses"]
        ))

    async def test_one_climate_failure_does_not_block_other_affected_zones(self) -> None:
        scheduler, data, manager, saves = self._scheduler()
        profile = _profile(temperature=18)
        profile["zones"]["climate.bedroom"] = deepcopy(
            profile["zones"]["climate.salon"]
        )
        profile["zones"]["climate.bedroom"]["schedule"]["tuesday"][0][
            "temperature"
        ] = 19
        await scheduler.async_set_profile(profile)
        manager.calls.clear()
        original_set_temperature = manager.async_set_temperature

        async def fail_salon(entity_id, temperature, **kwargs):
            if entity_id == "climate.salon":
                raise RuntimeError("device unavailable")
            await original_set_temperature(entity_id, temperature, **kwargs)

        manager.async_set_temperature = fail_salon

        await scheduler.async_activate_profile("away")

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertTrue(saves)
        self.assertIn(
            ("set_temperature", "climate.bedroom", 19.0, True, "heat"),
            manager.calls,
        )
        self.assertEqual(scheduler.operation_status["state"], "completed")
        self.assertEqual(scheduler.operation_status["completed"], 2)
        self.assertEqual(scheduler.operation_status["total"], 2)
        self.assertEqual(
            scheduler.operation_status["deferred_entity_ids"],
            ["climate.salon"],
        )
        self.assertEqual(scheduler.operation_status["failed_entity_ids"], [])
        self.assertIsNone(scheduler.operation_status["error_code"])
        self.assertIsNone(scheduler.operation_status["error_message"])

    async def test_activation_publishes_start_each_processed_climate_and_finish(
        self,
    ) -> None:
        scheduler, _data, _manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        profile["zones"]["climate.bedroom"] = deepcopy(
            profile["zones"]["climate.salon"]
        )
        await scheduler.async_set_profile(profile)
        snapshots = []
        original_dispatcher = scheduler_module.async_dispatcher_send

        def capture_operation(*_args) -> None:
            snapshots.append(scheduler.operation_status)

        scheduler_module.async_dispatcher_send = capture_operation
        self.addCleanup(
            setattr,
            scheduler_module,
            "async_dispatcher_send",
            original_dispatcher,
        )

        await scheduler.async_activate_profile("away")

        operation_updates = [
            snapshot for snapshot in snapshots if snapshot is not None
        ]
        self.assertTrue(
            all(
                snapshot["state"] == "running"
                for snapshot in operation_updates[:-1]
            )
        )
        self.assertEqual(operation_updates[-1]["state"], "completed")
        completed_updates = [
            snapshot["completed"] for snapshot in operation_updates
        ]
        self.assertEqual(completed_updates, sorted(completed_updates))
        self.assertEqual(completed_updates[0], 0)
        self.assertEqual(completed_updates[-1], 2)
        self.assertEqual(operation_updates[0]["kind"], "profile_activation")
        self.assertEqual(operation_updates[0]["target_id"], "away")
        self.assertEqual(operation_updates[0]["total"], 2)
        self.assertEqual(
            {
                snapshot["current_entity_id"]
                for snapshot in operation_updates
                if snapshot["state"] == "running"
                and snapshot["current_entity_id"] is not None
            },
            {"climate.salon", "climate.bedroom"},
        )
        self.assertIsNone(operation_updates[-1]["current_entity_id"])
        self.assertIsNotNone(operation_updates[-1]["finished_at"])
        self.assertIsNone(operation_updates[-1]["error_code"])
        self.assertIsNone(operation_updates[-1]["error_message"])

    async def test_cancelled_climate_application_finishes_operation_and_releases_lock(
        self,
    ) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        climate_started = asyncio.Event()
        block_climate = asyncio.Event()
        original_set_temperature = manager.async_set_temperature

        async def blocked_set_temperature(entity_id, temperature, **kwargs):
            climate_started.set()
            await block_climate.wait()
            await original_set_temperature(entity_id, temperature, **kwargs)

        manager.async_set_temperature = blocked_set_temperature
        activation = asyncio.create_task(
            scheduler.async_activate_profile("away")
        )
        await climate_started.wait()

        activation.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await activation

        self.assertEqual(scheduler.operation_status["state"], "failed")
        self.assertEqual(scheduler.operation_status["completed"], 0)
        self.assertEqual(scheduler.operation_status["error_code"], "cancelled")
        self.assertIsNone(scheduler.operation_status["error_message"])
        self.assertEqual(
            scheduler.operation_status["current_entity_id"],
            None,
        )
        self.assertIsNotNone(scheduler.operation_status["finished_at"])

        manager.async_set_temperature = original_set_temperature
        await asyncio.wait_for(
            scheduler.async_activate_profile(None),
            timeout=1,
        )
        self.assertEqual(scheduler.operation_status["state"], "completed")

    async def test_next_events_use_profile_schedule_normal_fallback_and_pause(self) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        await scheduler.async_activate_profile("away")

        events = {
            event.entity_id: event
            for event in scheduler.calculate_next_events_by_zone(NOW)
        }
        self.assertEqual(events["climate.salon"].temperature, 18.0)
        self.assertEqual(events["climate.salon"].hvac_mode, "heat")
        self.assertEqual(events["climate.bedroom"].temperature, 20.0)

        manager.calls.clear()
        await scheduler.async_set_profile(
            _profile(behavior="pause", action="none")
        )
        self.assertEqual(manager.calls, [])
        events = {
            event.entity_id: event
            for event in scheduler.calculate_next_events_by_zone(NOW)
        }
        self.assertNotIn("climate.salon", events)
        self.assertEqual(events["climate.bedroom"].temperature, 20.0)

    async def test_next_events_resolve_disjoint_heating_and_cooling_profiles(self) -> None:
        scheduler, _data, _manager, _saves = self._scheduler()
        heating = _profile(key="heating", temperature=18)
        cooling = _profile(key="cooling", temperature=25)
        cooling["zones"]["climate.bedroom"] = cooling["zones"].pop(
            "climate.salon"
        )
        for blocks in cooling["zones"]["climate.bedroom"]["schedule"].values():
            for block in blocks:
                block["hvac_mode"] = "cool"
        await scheduler.async_set_profile(heating)
        await scheduler.async_set_profile(cooling)
        await scheduler.async_set_velair_mode(
            {
                "key": "mixed",
                "name": "Mixed",
                "profile_ids": ["heating", "cooling"],
            }
        )
        await scheduler.async_select_velair_mode("mixed")

        events = {
            event.entity_id: event
            for event in scheduler.calculate_next_events_by_zone(NOW)
        }

        self.assertEqual(events["climate.salon"].temperature, 18.0)
        self.assertEqual(events["climate.salon"].hvac_mode, "heat")
        self.assertEqual(events["climate.bedroom"].temperature, 25.0)
        self.assertEqual(events["climate.bedroom"].hvac_mode, "cool")

    async def test_preconditioning_replan_candidates_use_profile_schedule(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        for blocks in data["zones"]["climate.salon"]["schedule"].values():
            blocks.clear()
        data["zones"]["climate.salon"]["preconditioning"]["enabled"] = True
        await scheduler.async_set_profile(_profile(temperature=18))
        await scheduler.async_activate_profile("away")

        self.assertIn(
            "climate.salon",
            scheduler._preconditioning_replan_entity_ids(NOW),
        )

    async def test_options_only_profile_filters_per_entity_and_rejects_empty(self) -> None:
        scheduler, data, manager, saves = self._scheduler()
        manager.climate_options["climate.salon"] = {
            "preset_mode": ["sleep"], "fan_mode": ["low"]
        }
        manager.climate_options["climate.bedroom"] = {
            "preset_mode": ["sleep"]
        }
        manager.async_apply_climate_options = AsyncMock()
        profile = _profile()
        options_block = {
            "start": "17:00", "action": "set_climate_options",
            "preset_mode": "sleep", "fan_mode": "low",
        }
        profile["zones"]["climate.salon"]["schedule"]["tuesday"] = [
            dict(options_block)
        ]
        profile["zones"]["climate.bedroom"] = {
            "behavior": "schedule",
            "schedule": {
                weekday: ([dict(options_block)] if weekday == "tuesday" else [])
                for weekday in data["zones"]["climate.bedroom"]["schedule"]
            },
        }
        await scheduler.async_set_profile(profile)
        saved = data["profiles"][0]["zones"]
        self.assertEqual(
            saved["climate.salon"]["schedule"]["tuesday"][0],
            options_block,
        )
        self.assertEqual(
            saved["climate.bedroom"]["schedule"]["tuesday"][0],
            {"start": "17:00", "action": "set_climate_options",
             "preset_mode": "sleep"},
        )
        before = deepcopy(data)
        save_count = len(saves)
        manager.climate_options["climate.bedroom"] = {}
        with self.assertRaisesRegex(ValueError, "no supported climate options"):
            await scheduler.async_set_profile(profile)
        self.assertEqual(data, before)
        self.assertEqual(len(saves), save_count)

    async def test_profile_write_rejects_unmanaged_zone(self) -> None:
        scheduler, _data, _manager, _saves = self._scheduler()
        profile = _profile()
        profile["zones"]["climate.unmanaged"] = {"behavior": "pause"}

        with self.assertRaisesRegex(ValueError, "not managed"):
            await scheduler.async_set_profile(profile)

    async def test_profile_write_rejects_null_temperature_without_mutation(self) -> None:
        scheduler, data, manager, saves = self._scheduler()
        profile = _profile()
        profile["zones"]["climate.salon"]["schedule"]["tuesday"][0][
            "temperature"
        ] = None
        before = deepcopy(data)

        with self.assertRaisesRegex(ValueError, "finite number"):
            await scheduler.async_set_profile(profile)

        self.assertEqual(data, before)
        self.assertEqual(manager.calls, [])
        self.assertEqual(saves, [])

    async def test_profile_write_rejects_unsupported_hvac_mode_without_mutation(
        self,
    ) -> None:
        scheduler, data, manager, saves = self._scheduler()
        manager.supported_hvac_modes = lambda _entity_id: ["off", "heat"]
        profile = _profile(temperature=24)
        for blocks in profile["zones"]["climate.salon"]["schedule"].values():
            for block in blocks:
                block["hvac_mode"] = "cool"
        before = deepcopy(data)

        with self.assertRaisesRegex(ValueError, "not supported"):
            await scheduler.async_set_profile(profile)

        self.assertEqual(data, before)
        self.assertEqual(manager.calls, [])
        self.assertEqual(saves, [])

    async def test_profile_write_rejects_an_explicit_invalid_key(self) -> None:
        scheduler, data, _manager, saves = self._scheduler()
        profile = _profile()
        profile["key"] = 123
        before = deepcopy(data)

        with self.assertRaisesRegex(ValueError, "key must be non-empty text"):
            await scheduler.async_set_profile(profile)

        self.assertEqual(data, before)
        self.assertEqual(saves, [])

    async def test_unknown_profile_activation_and_deletion_are_rejected(self) -> None:
        scheduler, data, manager, saves = self._scheduler()

        with self.assertRaisesRegex(ValueError, "Unknown climate profile"):
            await scheduler.async_activate_profile("missing")
        with self.assertRaisesRegex(ValueError, "Unknown climate profile"):
            await scheduler.async_delete_profile("missing")

        self.assertEqual(data["global_"]["active_profile_ids"], [])
        self.assertEqual(manager.calls, [])
        self.assertEqual(saves, [])

    async def test_profile_color_is_persisted_and_validated(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        profile = _profile()
        profile["color"] = "#A1B2C3"

        await scheduler.async_set_profile(profile)
        self.assertEqual(data["profiles"][0]["color"], "#a1b2c3")

        profile["color"] = "blue"
        with self.assertRaisesRegex(ValueError, "#RRGGBB"):
            await scheduler.async_set_profile(profile)
        with self.assertRaisesRegex(ValueError, "#RRGGBB"):
            await scheduler.async_replace_portable_data(profiles=[profile])

    async def test_profile_description_length_is_enforced_for_writes_and_imports(self) -> None:
        scheduler, _data, _manager, _saves = self._scheduler()
        profile = _profile()
        profile["description"] = "a" * MAX_PROFILE_DESCRIPTION_LENGTH
        await scheduler.async_set_profile(profile)

        profile["description"] += "a"
        with self.assertRaisesRegex(ValueError, "characters or fewer"):
            await scheduler.async_set_profile(profile)
        with self.assertRaisesRegex(ValueError, "characters or fewer"):
            await scheduler.async_replace_portable_data(profiles=[profile])

    async def test_invalid_profile_keeps_multisection_import_atomic(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        before = deepcopy(data)
        profile = _profile()
        profile["description"] = "a" * (MAX_PROFILE_DESCRIPTION_LENGTH + 1)
        replacement_zones = deepcopy(data["zones"])
        replacement_zones["climate.salon"]["schedule"]["tuesday"] = []

        with self.assertRaisesRegex(ValueError, "characters or fewer"):
            await scheduler.async_replace_portable_data(
                zones=replacement_zones,
                settings={
                    **data["settings"],
                    "first_weekday": "sunday",
                },
                profiles=[profile],
            )

        self.assertEqual(data, before)

    async def test_activation_rolls_back_runtime_when_storage_fails(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))

        async def fail_save() -> None:
            raise RuntimeError("storage unavailable")

        scheduler._async_save_data = fail_save
        with self.assertRaisesRegex(RuntimeError, "storage unavailable"):
            await scheduler.async_activate_profile("away")

        self.assertEqual(data["global_"]["active_profile_ids"], [])
        self.assertEqual(manager.calls, [])
        self.assertEqual(scheduler.operation_status["state"], "failed")
        self.assertEqual(scheduler.operation_status["completed"], 0)
        self.assertEqual(
            scheduler.operation_status["error_code"],
            "operation_failed",
        )
        self.assertEqual(
            scheduler.operation_status["error_message"],
            "storage unavailable",
        )
        self.assertIsNotNone(scheduler.operation_status["finished_at"])

    async def test_profile_definition_mutations_roll_back_when_storage_fails(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        before = deepcopy(data)

        async def fail_save() -> None:
            raise RuntimeError("storage unavailable")

        scheduler._async_save_data = fail_save
        with self.assertRaisesRegex(RuntimeError, "storage unavailable"):
            await scheduler.async_set_profile(_profile(key="summer", temperature=24))
        self.assertEqual(data, before)

        with self.assertRaisesRegex(RuntimeError, "storage unavailable"):
            await scheduler.async_delete_profile("away")
        self.assertEqual(data, before)

    async def test_profile_turn_off_once_only_on_effective_transition(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        self.addAsyncCleanup(scheduler.async_stop)
        entity = "climate.salon"
        away = _profile(behavior="pause", action="turn_off_once")
        await scheduler.async_set_profile(away)
        await scheduler.async_set_profile(_profile(key="holiday", behavior="pause", action="turn_off_once"))
        await scheduler.async_activate_profile("away")
        self.assertEqual(manager.calls, [("turn_off", entity)])
        self.assertFalse(scheduler.is_maintaining_off(entity))
        self.assertFalse(scheduler._climate_delivery.is_deferred(entity))
        manager.calls.clear()
        for policy in ("keep_automatic", "for_duration", "until_next_block"):
            await scheduler.async_update_external_change_policy(entity, {"action": policy})
            await scheduler.async_handle_external_climate_change(
                entity, changed_fields=["hvac_mode"],
                previous={"hvac_mode": "off"}, current={"hvac_mode": "heat"},
            )
        self.assertEqual(data["zones"][entity]["pauses"], [])
        await scheduler.async_apply_current_schedule(entity)
        await scheduler.async_activate_profile("away")
        await scheduler.async_set_profile({**away, "name": "Away updated"})
        await scheduler.async_activate_profile("holiday")
        self.assertEqual(manager.calls, [])
        reloaded = normalize_schedule_data(deepcopy(data), list(data["zones"]))
        self.assertEqual(reloaded["profiles"][0]["zones"][entity]["action"], "turn_off_once")
        restored = VelairScheduler(_available_hass(*data["zones"]), reloaded, manager, AsyncMock())
        self.addAsyncCleanup(restored.async_stop)
        await restored.async_start(apply_current_schedule=True)
        self.assertFalse(any(call[1] == entity for call in manager.calls))
        await restored.async_activate_profile(None)
        manager.calls.clear()
        await restored.async_activate_profile("away")
        self.assertEqual(manager.calls, [("turn_off", entity)])

    async def test_profile_turn_off_once_yields_to_existing_pause_without_replay(self) -> None:
        for pause in ("global", "zone"):
            with self.subTest(pause=pause):
                scheduler, data, manager, _saves = self._scheduler()
                self.addAsyncCleanup(scheduler.async_stop)
                entity = "climate.salon"
                await scheduler.async_set_profile(_profile(behavior="pause", action="turn_off_once"))
                if pause == "zone":
                    await scheduler.async_pause_zone(entity, pause_id="window")
                else:
                    data["global_"]["mode"] = MODE_PAUSED
                await scheduler.async_activate_profile("away")
                if pause == "zone":
                    await scheduler.async_resume_zone(entity, pause_id="window")
                else:
                    await scheduler.async_set_mode("auto")
                self.assertFalse(any(call[1] == entity for call in manager.calls))

    async def test_startup_applies_persisted_profile_pause_off_when_enabled(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(behavior="pause", action="turn_off"))
        data["global_"]["active_profile_ids"] = ["away"]
        data["global_"]["base_profile_ids"] = ["away"]
        manager.calls.clear()

        await scheduler.async_start(apply_current_schedule=True)

        self.assertIn(("turn_off", "climate.salon"), manager.calls)

    async def test_startup_keeps_inherited_profile_without_forcing_when_disabled(
        self,
    ) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        schedule = profile["zones"]["climate.salon"]["schedule"]
        schedule["monday"] = schedule["tuesday"]
        schedule["tuesday"] = []
        await scheduler.async_set_profile(profile)
        data["global_"]["active_profile_ids"] = ["away"]
        data["global_"]["base_profile_ids"] = ["away"]
        manager.calls.clear()

        await scheduler.async_start(apply_current_schedule=False)

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertEqual(manager.calls, [])
        event = scheduler.get_current_event("climate.salon")
        self.assertEqual(event.temperature, 18.0)
        self.assertEqual(event.weekday, "monday")

    async def test_startup_applies_inherited_profile_schedule_when_enabled(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        schedule = profile["zones"]["climate.salon"]["schedule"]
        schedule["monday"] = schedule["tuesday"]
        schedule["tuesday"] = []
        await scheduler.async_set_profile(profile)
        data["global_"]["active_profile_ids"] = ["away"]
        data["global_"]["base_profile_ids"] = ["away"]
        manager.calls.clear()

        await scheduler.async_start(apply_current_schedule=True)

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertIn(
            ("set_temperature", "climate.salon", 18.0, True, "heat"),
            manager.calls,
        )

    async def test_concurrent_activations_are_serialized(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(key="away", temperature=18))
        await scheduler.async_set_profile(_profile(key="summer", temperature=24))
        first_save_started = asyncio.Event()
        release_first_save = asyncio.Event()
        save_count = 0

        async def gated_save() -> None:
            nonlocal save_count
            save_count += 1
            if save_count == 1:
                first_save_started.set()
                await release_first_save.wait()

        scheduler._async_save_data = gated_save
        first = asyncio.create_task(scheduler.async_activate_profile("away"))
        await first_save_started.wait()
        second = asyncio.create_task(scheduler.async_activate_profile("summer"))
        await asyncio.sleep(0)

        self.assertFalse(second.done())
        release_first_save.set()
        await asyncio.gather(first, second)

        self.assertEqual(data["global_"]["active_profile_ids"], ["summer"])
        self.assertEqual(save_count, 2)

    async def test_profile_pause_restores_room_assist_target_before_holding(self) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(behavior="pause", action="none"))
        scheduler._room_sensor_assist_states["climate.salon"] = _RoomSensorAssistState(
            entity_id="climate.salon",
            target_temperature=21.0,
            applied_temperature=23.0,
            applied_offset=2.0,
            direction="heat",
            hvac_mode="heat",
            room_temperature_entity_id="sensor.salon_temperature",
            weekday="tuesday",
            start="17:00",
        )

        await scheduler.async_activate_profile("away")

        self.assertIn(
            ("set_temperature", "climate.salon", 21.0, False, "heat"),
            manager.calls,
        )
        self.assertNotIn("climate.salon", scheduler._room_sensor_assist_states)

    async def test_portable_replacement_reapplies_active_profile_or_normal(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        await scheduler.async_activate_profile("away")
        manager.calls.clear()

        imported = normalize_climate_profiles(
            [_profile(temperature=24)],
            list(data["zones"]),
        )
        await scheduler.async_replace_portable_data(profiles=imported)

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertIn(("set_temperature", "climate.salon", 24.0, True, "heat"), manager.calls)

        manager.calls.clear()
        await scheduler.async_replace_portable_data(profiles=[])

        self.assertEqual(data["global_"]["active_profile_ids"], [])
        self.assertIn(("set_temperature", "climate.salon", 21.0, True, None), manager.calls)

    async def test_profile_pause_turns_off_and_clears_boost_without_restoration(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(behavior="pause", action="turn_off"))
        data["zones"]["climate.salon"]["override"] = {
            "type": "boost", "temperature": 23, "previous_state": {"temperature": 21}
        }

        await scheduler.async_activate_profile("away")

        self.assertIsNone(data["zones"]["climate.salon"]["override"])
        self.assertIn(("turn_off", "climate.salon"), manager.calls)
        self.assertFalse(any(call[0] == "restore_state" for call in manager.calls))
        self.assertIsNone(scheduler.get_current_event("climate.salon"))

    async def test_activation_preserves_boosts_in_unchanged_zones(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        salon_boost = {"type": "boost", "temperature": 23, "previous_state": {}}
        bedroom_boost = {"type": "boost", "temperature": 22, "previous_state": {}}
        data["zones"]["climate.salon"]["override"] = deepcopy(salon_boost)
        data["zones"]["climate.bedroom"]["override"] = deepcopy(bedroom_boost)
        await scheduler.async_set_profile(_profile(temperature=18))

        await scheduler.async_activate_profile("away")

        self.assertIsNone(data["zones"]["climate.salon"]["override"])
        self.assertEqual(
            data["zones"]["climate.bedroom"]["override"],
            bedroom_boost,
        )

    async def test_active_profile_future_edit_preserves_boost_and_current_intent(
        self,
    ) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        await scheduler.async_set_profile(profile)
        await scheduler.async_activate_profile("away")
        boost = {"type": "boost", "temperature": 23, "previous_state": {}}
        data["zones"]["climate.salon"]["override"] = deepcopy(boost)
        manager.calls.clear()
        profile["zones"]["climate.salon"]["schedule"]["wednesday"] = [
            {"start": "09:00", "temperature": 20, "hvac_mode": "heat"}
        ]

        await scheduler.async_set_profile(profile)

        self.assertEqual(data["zones"]["climate.salon"]["override"], boost)
        self.assertEqual(manager.calls, [])

    async def test_active_profile_future_edit_preserves_room_assist_runtime(
        self,
    ) -> None:
        scheduler, _data, manager, _saves = self._scheduler()
        profile = _profile(temperature=18)
        await scheduler.async_set_profile(profile)
        await scheduler.async_activate_profile("away")
        state = _RoomSensorAssistState(
            entity_id="climate.salon",
            target_temperature=18.0,
            applied_temperature=20.0,
            applied_offset=2.0,
            direction="heat",
            hvac_mode="heat",
            room_temperature_entity_id="sensor.salon_temperature",
            weekday="tuesday",
            start="17:00",
        )
        scheduler._room_sensor_assist_states["climate.salon"] = state
        manager.calls.clear()
        profile["zones"]["climate.salon"]["schedule"]["wednesday"] = [
            {"start": "09:00", "temperature": 20, "hvac_mode": "heat"}
        ]

        await scheduler.async_set_profile(profile)

        self.assertIs(
            scheduler._room_sensor_assist_states["climate.salon"],
            state,
        )
        self.assertEqual(manager.calls, [])

    async def test_changing_profile_owner_preserves_boost_with_identical_behavior(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(key="away", temperature=18))
        await scheduler.async_set_profile(_profile(key="summer", temperature=18))
        await scheduler.async_activate_profile("away")
        data["zones"]["climate.salon"]["override"] = {
            "type": "boost",
            "temperature": 23,
            "previous_state": {},
        }

        await scheduler.async_activate_profile("summer")

        self.assertEqual(data["global_"]["active_profile_ids"], ["summer"])
        self.assertEqual(data["zones"]["climate.salon"]["override"]["temperature"], 23)

    async def test_zone_pause_outranks_profile_activation(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        pause = {
            "started_at": NOW.isoformat(),
            "action": "none",
        }
        data["zones"]["climate.salon"]["pauses"] = [pause]
        data["zones"]["climate.salon"]["override"] = {
            "type": "pause",
            "started_at": NOW.isoformat(),
            "until": None,
            "action": "none",
        }
        manager.calls.clear()

        await scheduler.async_activate_profile("away")

        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])
        self.assertEqual(manager.calls, [])

    async def test_global_pause_outranks_profile_activation(self) -> None:
        scheduler, data, manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(behavior="pause", action="turn_off"))
        data["global_"]["mode"] = MODE_PAUSED

        await scheduler.async_activate_profile("away")

        self.assertEqual(manager.calls, [])
        self.assertEqual(data["global_"]["active_profile_ids"], ["away"])

    async def test_deactivation_is_idempotent_and_applies_normal_schedule(self) -> None:
        scheduler, data, manager, saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        await scheduler.async_activate_profile("away")
        manager.calls.clear()
        before = len(saves)

        await scheduler.async_activate_profile(None)
        await scheduler.async_activate_profile(None)

        self.assertEqual(data["global_"]["active_profile_ids"], [])
        self.assertIn(("set_temperature", "climate.salon", 21.0, True, None), manager.calls)
        self.assertEqual(len(saves), before + 1)

    async def test_activation_and_active_deletion_fire_profile_changed_events(self) -> None:
        scheduler, data, _manager, _saves = self._scheduler()
        await scheduler.async_set_profile(_profile(temperature=18))
        scheduler._hass.bus.events.clear()

        await scheduler.async_activate_profile("away")
        await scheduler.async_delete_profile("away")

        events = [
            event_data
            for event_type, event_data in scheduler._hass.bus.events
            if event_type == "velair_event"
            and event_data.get("event") == "profile_changed"
        ]
        self.assertEqual(
            events,
            [
                {
                    "domain": "velair",
                    "event": "profile_changed",
                    "profile_ids": ["away"],
                    "previous_profile_ids": [],
                    "source": "service",
                },
                {
                    "domain": "velair",
                    "event": "profile_changed",
                    "profile_ids": [],
                    "previous_profile_ids": ["away"],
                    "source": "profile_deleted",
                },
            ],
        )
        self.assertEqual(data["profiles"], [])
        self.assertEqual(data["global_"]["active_profile_ids"], [])


if __name__ == "__main__":
    unittest.main()
