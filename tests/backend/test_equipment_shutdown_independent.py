"""Independent Equipment shutdown acceptance scenarios.

Design recorded with the primary agent before implementation inspection:
fixed Heat/Cool hysteresis governs Off/resume; protection clocks overlap;
sensor fallback restores the current schedule and releases demand ownership;
configuration is strict, portable and disabled for older installations.
Fixture reuse supplies HA/climate plumbing only, never expected decisions.
"""

from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import patch

from . import test_room_assist_single_delivery as transport
from . import test_shared_demand as supply_fixture
from . import test_room_group_runtime as group_fixture
from . import test_fixed_range_reference as range_fixture
from .helpers import NOW, scheduler_module
from custom_components.velair.models import normalize_preconditioning_data
from custom_components.velair.models import (
    normalize_schedule_data, serialize_schedule_data,
    validate_equipment_shutdown_seconds, validate_equipment_shutdown_settings,
)


ENABLED = "room_sensor_assist_shutdown_enabled"
MIN_ON = "room_sensor_assist_minimum_on_seconds"
MIN_OFF = "room_sensor_assist_minimum_off_seconds"


class EquipmentShutdownIndependentConfigurationTest(unittest.TestCase):
    def test_old_configuration_is_disabled_and_never_restores_a_runtime_phase(self):
        normalized = normalize_preconditioning_data({})
        self.assertIs(normalized[ENABLED], False)
        self.assertEqual((normalized[MIN_ON], normalized[MIN_OFF]), (0, 0))
        stored = normalize_schedule_data(None, ["climate.room"])
        stored["zones"]["climate.room"]["preconditioning"].update({
            ENABLED: True, MIN_ON: 86400, MIN_OFF: 37,
        })
        restored = normalize_schedule_data(serialize_schedule_data(stored), ["climate.room"])
        config = restored["zones"]["climate.room"]["preconditioning"]
        self.assertEqual((config[ENABLED], config[MIN_ON], config[MIN_OFF]), (True, 86400, 37))

    def test_public_durations_reject_coercion_and_fractional_or_out_of_range_values(self):
        for value in (0, 1, 86400):
            self.assertEqual(validate_equipment_shutdown_seconds(value), value)
        for value in (False, True, 1.0, .5, -1, 86401, "30", None, float("nan"), float("inf")):
            with self.subTest(value=value), self.assertRaises(ValueError):
                validate_equipment_shutdown_seconds(value)
        for key in (MIN_ON, MIN_OFF):
            for value in (.1, True, -1, 86401):
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    validate_equipment_shutdown_settings({key: value})

    def test_enabling_requires_boolean_and_positive_deadband(self):
        for enabled in (0, 1, "false", None):
            with self.subTest(enabled=enabled), self.assertRaises(ValueError):
                validate_equipment_shutdown_settings({ENABLED: enabled})
        for deadband in (0, -1, float("nan"), float("inf")):
            with self.subTest(deadband=deadband), self.assertRaises(ValueError):
                validate_equipment_shutdown_settings({ENABLED: True, "room_sensor_assist_deadband": deadband})
        validate_equipment_shutdown_settings({ENABLED: True, "room_sensor_assist_deadband": .1})

    def test_portable_roundtrip_preserves_seconds_across_temperature_units_and_old_files_default_off(self):
        from . import test_api as api_fixture
        from types import SimpleNamespace

        api = api_fixture.api_module
        fixture = api_fixture.PortableTemperatureContractTest()
        runtime = fixture._runtime(api.CELSIUS)
        runtime["entry"] = SimpleNamespace(options={})
        config = runtime["storage"].data["zones"]["climate.salon"]["preconditioning"]
        config.update({ENABLED: True, MIN_ON: 35, MIN_OFF: 86400})
        payload = api._build_export_payload(runtime, ["zones"])
        self.assertEqual(payload["model_version"], 33)
        imported = api._build_import_data(fixture._runtime(api.FAHRENHEIT), payload, ["zones"])
        restored = imported["zones"]["climate.salon"]["preconditioning"]
        self.assertEqual((restored[ENABLED], restored[MIN_ON], restored[MIN_OFF]), (True, 35, 86400))
        old = deepcopy(payload)
        old["model_version"] = 32
        old_config = old["sections"]["zones"]["climate.salon"]["preconditioning"]
        for key in (ENABLED, MIN_ON, MIN_OFF):
            old_config.pop(key)
        imported = api._build_import_data(fixture._runtime(api.CELSIUS), old, ["zones"])
        restored = imported["zones"]["climate.salon"]["preconditioning"]
        self.assertEqual((restored[ENABLED], restored[MIN_ON], restored[MIN_OFF]), (False, 0, 0))
        for key, value in ((ENABLED, True), (MIN_ON, 1), (MIN_OFF, 1)):
            smuggled = deepcopy(old)
            smuggled["sections"]["zones"]["climate.salon"]["preconditioning"][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                api._build_import_data(fixture._runtime(api.CELSIUS), smuggled, ["zones"])


class EquipmentShutdownIndependentRuntimeTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def configure(self, mode="heat", room=None, *, target=21, level="default", **options):
        block = transport.RoomAssistSingleDeliveryTest.configure(
            self, mode=mode, target=target,
            room=str(room if room is not None else (18 if mode == "heat" else 24)),
            climate_temperature=target,
        )
        self.hass.states[self.entity_id].attributes.update(
            hvac_modes=["off", "heat", "cool"], supported_features=1,
        )
        self.config = self.data["zones"][self.entity_id]["preconditioning"]
        self.data["zones"][self.entity_id].setdefault("external_change_policy", {
            "action": "keep_automatic", "duration_minutes": 120,
        })
        self.config.update(room_sensor_assist_deadband=.5,
                           room_sensor_assist_braking_level=level, **options)
        return block

    async def refresh(self, reading):
        self.hass.states["sensor.room"].state = str(reading)
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)

    async def test_disabled_default_never_powers_off_at_withdrawal(self):
        for mode, withdrawal in (("heat", 21.5), ("cool", 20.5)):
            with self.subTest(mode=mode):
                self.configure(mode)
                await self.scheduler.async_apply_current_schedule()
                self.climate.calls.clear()
                await self.refresh(withdrawal)
                self.assertNotIn(("turn_off", self.entity_id), self.climate.calls)

    async def test_lost_sensor_restores_current_schedule_and_releases_demand_ownership(self):
        block = self.configure("heat", **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        await self.refresh(21.5)
        self.assertEqual(self.climate.calls[-1], ("turn_off", self.entity_id))
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        block["temperature"] = 23
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        self.climate.calls.clear()
        await self.refresh("unavailable")
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity_id, 23.0, True, "heat")])
        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["active"])
        self.hass.states[self.entity_id].state = "heat"
        self.hass.states[self.entity_id].attributes.update(current_temperature=18, temperature=23)
        controller = supply_fixture.SharedDemandController(self.hass, self.data, self._async_save, self.scheduler)
        native = controller._zone_demand({"id": "source", "direction": "heat", "hysteresis": .3}, self.entity_id, {})
        self.assertEqual(native["source"], "estimated")
        self.assertTrue(native["demand"])

    async def test_preview_enabled_shutdown_is_readonly_and_keeps_thresholds_unchanged(self):
        self.configure("heat")
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        before = deepcopy(self.data)
        event_count = len(self.hass.bus.events)
        result = self.scheduler.preview_room_sensor_assist(self.entity_id, preconditioning={
            ENABLED: True, MIN_ON: 35, MIN_OFF: 60,
        })
        self.assertEqual(self.data, before)
        self.assertEqual(self.save_count, 0)
        self.assertEqual(self.climate.calls, [])
        self.assertEqual(len(self.hass.bus.events), event_count)
        self.assertEqual(self.scheduler._room_sensor_assist_states, {})
        for current, trial in zip(result["frames"]["current"], result["frames"]["trial"]):
            self.assertEqual(current["thresholds"], trial["thresholds"])
            self.assertEqual(current["demand"], trial["demand"])
            shutdown = trial["equipment_shutdown"]
            self.assertIsNone(shutdown["observed_hvac_mode"])
            self.assertIsNone(shutdown["pending_until"])
            self.assertEqual(shutdown["requested_hvac_mode"], "heat" if trial["demand"] else "off")
        timing = result["shutdown_timing_examples"]["trial"]
        self.assertEqual((timing["minimum_on_seconds"], timing["minimum_off_seconds"]), (35, 60))

    async def test_minimum_on_defers_only_thermostat_withdrawal(self):
        self.configure("heat", **{ENABLED: True, MIN_ON: 60})
        self.hass.states[self.entity_id].last_changed = NOW
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            self.climate.calls.clear()
            clock.return_value = NOW + timedelta(seconds=10)
            await self.refresh(21.5)
            self.assertNotIn(("turn_off", self.entity_id), self.climate.calls)
            clock.return_value = NOW + timedelta(seconds=59)
            await self.refresh(21.5)
            self.assertNotIn(("turn_off", self.entity_id), self.climate.calls)
            self.climate.calls.clear()
            clock.return_value = NOW + timedelta(seconds=60)
            await self.refresh(21.5)
            self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])

    async def test_sensor_restoration_observes_minimum_off_and_uses_latest_target(self):
        block = self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            await self.refresh(21.5)
            self.assertEqual(self.climate.calls[-1], ("turn_off", self.entity_id))
            self.hass.states[self.entity_id].state = "off"
            self.hass.states[self.entity_id].last_changed = NOW
            self.climate.current_hvac_modes[self.entity_id] = "off"
            self.climate.calls.clear()
            block["temperature"] = 23
            self.scheduler._prepare_runtime_projection(NOW, configuration=True)
            clock.return_value = NOW + timedelta(seconds=10)
            await self.refresh("unavailable")
            self.assertEqual(self.climate.calls, [])
            clock.return_value = NOW + timedelta(seconds=59)
            await self.refresh("unavailable")
            self.assertEqual(self.climate.calls, [])
            clock.return_value = NOW + timedelta(seconds=60)
            await self.refresh("unavailable")
            self.assertEqual(self.climate.calls, [("set_temperature", self.entity_id, 23.0, True, "heat")])
            self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["active"])

    async def test_explicit_scheduled_off_cancels_pending_thermostat_hold(self):
        block = self.configure("heat", **{ENABLED: True, MIN_ON: 60})
        self.hass.states[self.entity_id].last_changed = NOW
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            clock.return_value = NOW + timedelta(seconds=10)
            await self.refresh(21.5)
            block.clear()
            block.update(start="17:00", action="turn_off")
            self.scheduler._prepare_runtime_projection(clock.return_value, configuration=True)
            self.climate.calls.clear()
            await self.scheduler.async_apply_current_schedule()
            self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])
            self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["active"])
            self.assertNotIn(self.entity_id, self.scheduler._equipment_shutdown.timers)

    async def test_pause_cancels_pending_thermostat_hold(self):
        self.configure("heat", **{ENABLED: True, MIN_ON: 60})
        self.hass.states[self.entity_id].last_changed = NOW
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            await self.scheduler.async_apply_current_schedule()
            await self.refresh(21.5)
            self.climate.calls.clear()
            await self.scheduler.async_pause_zone(self.entity_id, action="turn_off")
            self.assertIn(("turn_off", self.entity_id), self.climate.calls)
            self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["active"])
            self.assertNotIn(self.entity_id, self.scheduler._equipment_shutdown.timers)

    async def test_keep_temperature_only_and_auto_do_not_gain_shutdown_authority(self):
        for variant in ("keep", "temperature_only", "auto"):
            with self.subTest(variant=variant):
                block = self.configure("heat", room=25, **{ENABLED: True})
                if variant == "keep":
                    block.pop("hvac_mode")
                elif variant == "temperature_only":
                    block.pop("hvac_mode")
                    block["temperature_only"] = True
                else:
                    block["hvac_mode"] = "auto"
                    self.climate.hvac_modes[self.entity_id] = ["off", "heat", "cool", "auto"]
                self.climate.calls.clear()
                # The shared legacy fake predates the adapter's
                # temperature_only keyword; consume it in fixture plumbing.
                original = self.climate.async_set_temperature
                async def capture(*args, temperature_only=False, **kwargs):
                    if temperature_only:
                        self.assertFalse(kwargs.get("ensure_on", False))
                    await original(*args, **kwargs)
                with patch.object(self.climate, "async_set_temperature", side_effect=capture):
                    await self.scheduler.async_apply_current_schedule()
                self.assertNotIn(("turn_off", self.entity_id), self.climate.calls)

    async def test_device_without_off_support_never_receives_shutdown(self):
        self.configure("heat", room=25, **{ENABLED: True})
        self.climate.hvac_modes[self.entity_id] = ["heat", "cool"]
        await self.scheduler.async_apply_current_schedule()
        self.assertNotIn(("turn_off", self.entity_id), self.climate.calls)

    async def test_shutdown_settings_reject_unmanaged_target(self):
        before = deepcopy(self.data)
        with self.assertRaises(ValueError):
            await self.scheduler.async_update_zone_preconditioning("climate.unmanaged", {ENABLED: True})
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])

    async def test_automatic_boost_honors_existing_off_deadline(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            await self.refresh(21.5)
            self.hass.states[self.entity_id].state = "off"
            self.climate.current_hvac_modes[self.entity_id] = "off"
            self.climate.snapshots[self.entity_id] = {"hvac_mode": "off", "temperature": 21}
            self.climate.calls.clear()
            clock.return_value = NOW + timedelta(seconds=10)
            await self.scheduler.async_set_zone_boost(
                self.entity_id, 24, (NOW + timedelta(minutes=20)).isoformat(), "heat")
            self.assertEqual(self.climate.calls, [])
            # Reviewer-derived lifecycle assertion, added after inspection.
            self.assertEqual(sum(payload.get("event") == "boost_started" for _, payload in self.hass.bus.events), 0)
            clock.return_value = NOW + timedelta(seconds=60)
            await self.scheduler._equipment_shutdown._wake(self.entity_id)
            self.assertEqual(self.climate.calls, [("set_temperature", self.entity_id, 24.0, True, "heat")])
            self.assertEqual(sum(payload.get("event") == "boost_started" for _, payload in self.hass.bus.events), 1)

    async def test_unknown_off_history_requires_full_interval(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            self.assertEqual(self.climate.calls, [])
            self.assertEqual(self.scheduler.get_shared_demand_room_assist(self.entity_id)["ready_at"],
                             (NOW + timedelta(seconds=60)).isoformat())
            clock.return_value = NOW + timedelta(seconds=59)
            await self.refresh(18)
            self.assertEqual(self.climate.calls, [])
            clock.return_value = NOW + timedelta(seconds=60)
            await self.refresh(18)
            self.assertEqual(len(self.climate.calls), 1)

    async def test_disabled_startup_application_does_not_resume_observed_off_device(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            await self.scheduler.async_start(apply_current_schedule=False)
            self.assertEqual(self.climate.calls, [])
            self.assertNotIn(self.entity_id, self.scheduler._equipment_shutdown.timers)

    async def test_enabled_startup_reconstructs_known_off_elapsed_time(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        self.hass.states[self.entity_id].state = "off"
        self.hass.states[self.entity_id].last_changed = NOW - timedelta(seconds=40)
        self.climate.current_hvac_modes[self.entity_id] = "off"
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            await self.scheduler.async_start(apply_current_schedule=True)
            self.assertEqual(self.climate.calls, [])
            self.assertEqual(self.scheduler.get_shared_demand_room_assist(self.entity_id)["ready_at"],
                             (NOW + timedelta(seconds=20)).isoformat())

    # Post-inspection additions requested by the primary agent after code review.
    # These extend the independent design; they are not claimed as blind cases.
    async def test_review_regression_update_and_preview_reject_raw_invalid_seconds(self):
        self.configure("heat")
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        before = deepcopy(self.data)
        for field in (MIN_ON, MIN_OFF):
            for value in (-1, .5, True, 86401):
                with self.subTest(field=field, value=value):
                    with self.assertRaises(ValueError):
                        await self.scheduler.async_update_zone_preconditioning(self.entity_id, {field: value})
                    with self.assertRaises(ValueError):
                        self.scheduler.preview_room_sensor_assist(self.entity_id, preconditioning={field: value})
                    self.assertEqual(self.data, before)
                    self.assertEqual(self.climate.calls, [])
                    self.assertEqual(self.save_count, 0)

    async def test_review_regression_disabled_zone_cannot_publish_stale_shutdown_demand(self):
        self.configure("heat", **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        self.assertTrue(self.scheduler.get_shared_demand_room_assist(self.entity_id)["thermal_demand"])
        self.data["zones"][self.entity_id]["enabled"] = False
        projected = self.scheduler.get_shared_demand_room_assist(self.entity_id)
        self.assertFalse(projected["valid"])
        self.assertIsNot(projected.get("thermal_demand"), True)

    async def test_review_regression_unload_owned_off_does_not_turn_equipment_on(self):
        self.configure("heat", **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        await self.refresh(21.5)
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        self.climate.calls.clear()
        await self.scheduler.async_stop()
        self.assertEqual(self.climate.calls, [])

    async def test_review_regression_external_heat_without_demand_is_switched_off_again(self):
        self.configure("heat", **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        await self.refresh(21.5)
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        await self.refresh(21.5)
        self.hass.states[self.entity_id].state = "heat"
        self.climate.current_hvac_modes[self.entity_id] = "heat"
        self.climate.calls.clear()
        await self.scheduler.async_handle_external_climate_change(self.entity_id,
            changed_fields=["hvac_mode"], previous={"hvac_mode": "off"}, current={"hvac_mode": "heat"})
        self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])

    async def test_review_regression_external_off_demand_restarts_after_minimum_off(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            clock.return_value = NOW + timedelta(seconds=10)
            self.hass.states[self.entity_id].state = "off"
            self.hass.states[self.entity_id].last_changed = clock.return_value
            self.climate.current_hvac_modes[self.entity_id] = "off"
            self.climate.calls.clear()
            await self.scheduler.async_handle_external_climate_change(self.entity_id,
                changed_fields=["hvac_mode"], previous={"hvac_mode": "heat"}, current={"hvac_mode": "off"})
            self.assertEqual(self.climate.calls, [])
            clock.return_value = NOW + timedelta(seconds=69)
            await self.refresh(18)
            self.assertEqual(self.climate.calls, [])
            clock.return_value = NOW + timedelta(seconds=70)
            await self.refresh(18)
            self.assertEqual(len(self.climate.calls), 1)
            self.assertEqual(self.climate.calls[0][3:5], (True, "heat"))

    async def test_review_regression_released_fallback_stays_native_across_next_block(self):
        block = self.configure("heat", **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        await self.refresh(21.5)
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        await self.refresh("unavailable")
        self.hass.states[self.entity_id].state = "heat"
        self.climate.current_hvac_modes[self.entity_id] = "heat"
        block["temperature"] = 23
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        self.climate.calls.clear()
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity_id, 23.0, True, "heat")])
        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["active"])

    async def test_review_regression_timer_rechecks_sensor_recovery_before_native_fallback(self):
        self.configure("heat", **{ENABLED: True, MIN_OFF: 60})
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            await self.refresh(21.5)
            self.hass.states[self.entity_id].state = "off"
            self.climate.current_hvac_modes[self.entity_id] = "off"
            self.climate.calls.clear()
            clock.return_value = NOW + timedelta(seconds=10)
            await self.refresh("unavailable")
            self.assertEqual(self.climate.calls, [])
            self.hass.states["sensor.room"].state = "18"
            clock.return_value = NOW + timedelta(seconds=60)
            await self.scheduler._equipment_shutdown._wake(self.entity_id)
            self.assertEqual(len(self.climate.calls), 1)
            self.assertGreater(self.climate.calls[0][2], 21)
            self.assertTrue(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])


def _thermal_cycle(mode, level, stop, resume):
    async def scenario(self):
        self.configure(mode, level=level, **{ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        self.assertTrue(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])
        self.climate.calls.clear()
        await self.refresh(stop)
        self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])
        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])
        self.hass.states[self.entity_id].state = "off"
        self.climate.current_hvac_modes[self.entity_id] = "off"
        self.climate.calls.clear()
        # A reading inside the deadband retains the withdrawal phase even when
        # the physical device is Off. This must not create another thermostat.
        await self.refresh((stop + resume) / 2)
        self.assertEqual(self.climate.calls, [])
        await self.refresh(resume)
        self.assertEqual(len(self.climate.calls), 1)
        self.assertEqual(self.climate.calls[0][0], "set_temperature")
        self.assertEqual(self.climate.calls[0][3:5], (True, mode))
        self.assertTrue(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])
    return scenario


for _mode, _level, _stop, _resume in (
    ("heat", "default", 21.5, 20.5), ("heat", "moderate", 21.5, 20.5), ("heat", "high", 21, 20.5),
    ("cool", "default", 20.5, 21.5), ("cool", "moderate", 20.5, 21.5), ("cool", "high", 21, 21.5),
):
    setattr(EquipmentShutdownIndependentRuntimeTest, f"test_{_mode}_{_level}_thermal_cycle",
            _thermal_cycle(_mode, _level, _stop, _resume))


class EquipmentShutdownIndependentSupplyTest(unittest.IsolatedAsyncioTestCase):
    setUp = supply_fixture.SharedDemandRuntimeTests.setUp
    asyncTearDown = supply_fixture.SharedDemandRuntimeTests.asyncTearDown
    flush = supply_fixture.SharedDemandRuntimeTests.flush
    start = supply_fixture.SharedDemandRuntimeTests.start

    def clock(self, seconds):
        supply_fixture.module.dt_util.now.return_value = NOW + timedelta(seconds=seconds)

    def projection(self, *, demand=True, ready=False, hold=None):
        self.assist = dict(active=True, valid=True, shutdown_controlled=True,
            direction="heat", thermal_demand=demand, demand=demand, ready=ready,
            ready_at=(NOW + timedelta(seconds=60)).isoformat() if demand and not ready else None,
            hold_until=(NOW + timedelta(seconds=hold)).isoformat() if hold is not None else None,
            equipment_state="minimum_off" if demand and not ready else "minimum_on" if hold else "off")

    async def refresh(self, seconds):
        self.clock(seconds)
        self.controller.request_refresh()
        await self.flush()

    async def test_source_on_delay_overlaps_both_minimum_off_windows(self):
        self.hass.states["climate.room"] = supply_fixture.state("off")
        self.hass.states["switch.boiler"].last_changed = NOW
        self.data["settings"]["shared_demand_groups"][0].update(
            on_delay_seconds=30, minimum_off_seconds=40)
        self.projection()
        await self.start()
        self.assertEqual(self.calls, [])
        await self.refresh(40)
        self.assertEqual(self.calls, [])
        self.hass.states["climate.room"] = supply_fixture.state("heat")
        self.projection(ready=True)
        await self.refresh(60)
        self.assertEqual([call[1] for call in self.calls], ["turn_on"])

    async def test_demand_interrupt_during_terminal_wait_restarts_only_confirmation(self):
        self.data["settings"]["shared_demand_groups"][0].update(on_delay_seconds=30)
        self.projection()
        await self.start()
        self.projection(demand=False)
        await self.refresh(20)
        self.projection()
        await self.refresh(40)
        self.projection(ready=True)
        await self.refresh(60)
        self.assertEqual(self.calls, [])
        await self.refresh(70)
        self.assertEqual([call[1] for call in self.calls], ["turn_on"])

    async def test_source_stop_delay_and_climate_minimum_on_overlap(self):
        self.hass.states["switch.boiler"] = supply_fixture.state("on")
        self.data["settings"]["shared_demand_groups"][0].update(off_delay_seconds=30)
        self.projection(demand=False, hold=60)
        await self.start()
        await self.refresh(30)
        self.assertEqual(self.calls, [])
        await self.refresh(59)
        self.assertEqual(self.calls, [])
        # A stale withdrawal/failed Off receipt cannot extend a deadline that
        # has already elapsed or restart a second full source off-delay.
        await self.refresh(60)
        self.assertEqual([call[1] for call in self.calls], ["turn_off"])

    async def test_minimum_on_hold_alone_cannot_start_an_off_source(self):
        self.projection(demand=False, hold=60)
        await self.start()
        await self.refresh(30)
        await self.refresh(60)
        self.assertEqual(self.calls, [])

    async def test_other_ready_room_can_start_source_while_shutdown_room_waits(self):
        self.data["zones"]["climate.other"] = {"enabled": True}
        group = self.data["settings"]["shared_demand_groups"][0]
        group["zones"]["climate.other"] = {}
        group["on_delay_seconds"] = 30
        self.hass.states["climate.other"] = supply_fixture.state("heat", 20, 21)
        self.hass.states["climate.room"] = supply_fixture.state("off")
        self.scheduler.get_shared_demand_room_assist = lambda entity: self.assist if entity == "climate.room" else {"active": False}
        self.projection()
        await self.start()
        self.assertEqual(self.calls, [])
        await self.refresh(30)
        self.assertEqual([call[1] for call in self.calls], ["turn_on"])


class EquipmentShutdownIndependentGroupTest(unittest.IsolatedAsyncioTestCase):
    setUp = group_fixture.RoomGroupRuntimeTest.setUp
    asyncTearDown = group_fixture.RoomGroupRuntimeTest.asyncTearDown

    def configure(self, minimum_off=0):
        zone = self.data["zones"]["group.room"]
        zone["schedule"]["tuesday"] = [{"start": "17:00", "action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}]
        zone["preconditioning"].update(room_temperature_entity_id="sensor.room",
            room_sensor_assist_enabled=True, room_sensor_assist_deadband=.5,
            **{ENABLED: True, MIN_OFF: minimum_off})

    async def test_group_waits_for_latest_member_minimum_off(self):
        self.configure(60)
        for member, age in (("climate.a", 50), ("climate.b", 20)):
            self.hass.states[member].state = "off"
            self.hass.states[member].last_changed = NOW - timedelta(seconds=age)
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock:
            await self.scheduler.async_apply_current_schedule()
            self.assertEqual(self.hass.services.calls, [])
            projected = self.scheduler.get_shared_demand_room_assist("group.room")
            self.assertTrue(projected["demand"])
            self.assertFalse(projected["ready"])
            self.assertEqual(projected["ready_at"], (NOW + timedelta(seconds=40)).isoformat())
            clock.return_value = NOW + timedelta(seconds=10)
            await self.scheduler._async_refresh_room_sensor_assist_from_current_event("group.room")
            self.assertEqual(self.hass.services.calls, [])
            clock.return_value = NOW + timedelta(seconds=40)
            await self.scheduler._async_refresh_room_sensor_assist_from_current_event("group.room")
            calls = [call for call in self.hass.services.calls if call[0] == "climate"]
            self.assertEqual({call[2]["entity_id"] for call in calls}, {"climate.a", "climate.b"})

    async def test_partial_group_delivery_preserves_healthy_terminal_readiness(self):
        self.configure()
        accepted = []
        original_service = self.hass.services.async_call
        async def service(domain, action, data, **kwargs):
            if domain != "climate":
                return
            if data["entity_id"] == "climate.b":
                raise RuntimeError("rejected target")
            accepted.append(dict(data))
            member = self.hass.states[data["entity_id"]]
            if action == "set_hvac_mode":
                member.state = data["hvac_mode"]
            elif action == "set_temperature":
                member.attributes.update({key: value for key, value in data.items() if key != "entity_id"})
        self.hass.services.async_call = service
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            try:
                await self.scheduler.async_apply_current_schedule()
            except RuntimeError as err:
                self.assertIn("incomplete", str(err))
            status = self.scheduler.group_delivery_status("group.room")
            self.assertEqual(status["climate.a"]["status"], "success")
            self.assertEqual(status["climate.b"]["status"], "failed")
            self.assertTrue(accepted)
            projected = self.scheduler.get_shared_demand_room_assist("group.room")
            self.assertTrue(projected["valid"])
            self.assertTrue(projected["thermal_demand"])
            self.assertTrue(projected["ready"], "A healthy member accepted the current On target")
        self.hass.services.async_call = original_service


class EquipmentShutdownIndependentFixedRangeTest(unittest.IsolatedAsyncioTestCase):
    setUp = range_fixture.FixedRangeReferenceTest.setUp
    asyncTearDown = range_fixture.FixedRangeReferenceTest.asyncTearDown
    save = range_fixture.FixedRangeReferenceTest.save
    block = range_fixture.FixedRangeReferenceTest.block

    async def cycle(self, mode, reference, stop):
        zone = range_fixture.FixedRangeReferenceTest.configure(self, mode, reference, 17 if mode == "heat" else 29)
        zone["preconditioning"].update({ENABLED: True})
        await self.scheduler.async_apply_current_schedule()
        self.calls.clear()
        self.hass.states["sensor.room"].state = str(stop)
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity)
        self.assertIn(("set_hvac_mode", {"entity_id": self.entity, "hvac_mode": "off"}), self.calls)
        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity)["demand"])

    async def test_heat_low_reference(self):
        await self.cycle("heat", "low", 21.5)

    async def test_heat_high_reference(self):
        await self.cycle("heat", "high", 25.5)

    async def test_cool_low_reference(self):
        await self.cycle("cool", "low", 20.5)

    async def test_cool_high_reference(self):
        await self.cycle("cool", "high", 24.5)
