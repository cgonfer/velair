"""Passive evaluations survive export, never extend active control and stay local."""

from copy import deepcopy
from datetime import timedelta
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch

from . import test_preconditioning_continuity as continuity
from . import test_preconditioning_offset_config as offsets
from .test_preconditioning_acceptance import _comfort_time, _morning
from .helpers import NOW, normalize_schedule_data, scheduler_module
from .test_runtime_diagnostics import diagnostics_module as runtime_diagnostics
from custom_components.velair import api
from custom_components.velair.preconditioning_evaluation import comfort_reading
from custom_components.velair.storage import convert_portable_temperature_data


class PassiveStorageTest(TestCase):
    def test_round_trip_evaluation_and_old_rows_across_units(self):
        entity = "climate.salon"
        data = normalize_schedule_data(None, [entity])
        history = offsets.learning()
        data["preconditioning_learning"] = {entity: history}
        sample = history["heat"]["observations"][0]
        sample.update(comfort_status="overshoot", comfort_freshness="reported",
                      comfort_temp=22.5, crossing_minutes=-7)
        exported = api._export_preconditioning_learning(data)
        converted = convert_portable_temperature_data(
            {"preconditioning_learning": exported}, "°C", "°F", None)
        imported = api._normalize_import_preconditioning_learning(
            converted["preconditioning_learning"], data["zones"])
        heat = imported[entity]["heat"]["observations"][0]
        self.assertEqual(heat["comfort_temp"], 72.5)
        self.assertEqual(sample["comfort_temp"], 22.5)
        summary = runtime_diagnostics._learning_summary(imported[entity])
        self.assertEqual(summary["heat"]["last_evaluation"], {
            "scheduled_time": sample["scheduled_time"], "comfort_status": "overshoot",
            "comfort_freshness": "reported", "comfort_temp": 72.5, "crossing_minutes": -7,
        })
        self.assertEqual(summary["cool"], {"observation_count": 1})

    def test_corrupt_extra_fields_cannot_spoil_the_original_learning(self):
        entity = "climate.salon"
        data = normalize_schedule_data(None, [entity])
        history = offsets.learning()
        data["preconditioning_learning"] = {entity: history}
        original = api._export_preconditioning_learning(data)[entity]["heat"]["observations"][0]
        sample = history["heat"]["observations"][0]
        for value in (True, "21", float("inf"), float("nan"), -200, 1_000):
            with self.subTest(value=value):
                sample.update(comfort_temp=value, comfort_status="comfortable",
                              comfort_freshness="reported", crossing_minutes=15)
                clean = api._export_preconditioning_learning(data)[entity]["heat"]["observations"][0]
                self.assertEqual(clean, {**original, "comfort_status": "unknown"})

    def test_both_sides_of_the_comfort_band_and_stale_or_future_readings(self):
        for direction in ("heat", "cool"):
            for temperature, heat, cool in (
                (20.89, "shortfall", "overshoot"), (20.9, "comfortable", "comfortable"),
                (25.1, "comfortable", "comfortable"), (25.11, "overshoot", "shortfall"),
            ):
                reading = comfort_reading(direction, temperature, 21, 25, .1, None, NOW)
                self.assertEqual(reading["comfort_status"], heat if direction == "heat" else cool)
                self.assertEqual(reading["comfort_freshness"], "unverified")
            for age in (-1, 15, 20):
                reported = NOW - timedelta(minutes=age)
                self.assertEqual(comfort_reading(direction, 22, 21, 25, .1, reported, NOW), {})


class PassiveLifecycleTest(IsolatedAsyncioTestCase):
    fixture = continuity.CompletedPreconditioningContinuityTest
    setUp = fixture.setUp
    configure = fixture.configure
    _async_save = fixture._async_save
    preparation = fixture.preparation
    prepare = fixture.prepare
    complete = fixture.complete
    asyncTearDown = fixture.asyncTearDown

    def sample(self):
        return self.data["preconditioning_learning"][self.entity_id]["heat"]["observations"][-1]

    async def test_december_18_plan_and_early_loss_at_0645(self):
        target = _comfort_time(18)
        now = target - timedelta(hours=3)
        entity = self.entity_id
        block = self.configure(enabled=False, climate_temperature=17.65, target=18.5)
        block["start"] = "06:45"
        zone = self.data["zones"][entity]
        zone["schedule"] = {key: [deepcopy(block)] for key in zone["schedule"]}
        zone["preconditioning"].update(enabled=True, minimum_delta_temperature=.1,
                                       fallback_minutes_per_degree=65, max_lead_minutes=180)
        earlier = [(0.8, 55), (1.05, 77), (1.2, 86), (1.35, 97), (1.5, 110), (1.65, 119)]
        history = [_morning("heat", day, gap, duration)
                   for day, (gap, duration) in enumerate(earlier, 1)]
        history.extend([_morning("heat", 10, 2.5, None, startup=150), _morning("heat", 17, 1.9, 132)])
        self.data["preconditioning_learning"] = {
            entity: {"heat": {"observations": [dict(row, entity_id=entity) for row in history]}}}
        with patch.object(scheduler_module.dt_util, "now", return_value=now) as clock:
            self.scheduler._prepare_runtime_projection(now, configuration=True, refresh_horizon=True)
            event = self.scheduler.calculate_next_event(now)
            self.assertEqual(event.when, target - timedelta(minutes=80))
            clock.return_value = event.when
            await self.scheduler._async_apply_event(event, source="test")
            state = self.hass.states[entity]
            state.last_reported = clock.return_value = event.when + timedelta(minutes=70)
            state.attributes["current_temperature"] = 18.5
            await self.scheduler._async_observe_preconditioning_temperature(entity, state.last_reported, 18.5)
            self.climate.calls.clear()
            state.last_reported = clock.return_value = target
            state.attributes["current_temperature"] = 17.95
            await self.scheduler._handle_timer(target)
        self.assertEqual(self.sample()["quality"], "complete")
        self.assertEqual(self.sample()["comfort_status"], "shortfall")
        self.assertEqual(self.sample()["crossing_minutes"], -10)
        self.assertFalse(self.climate.calls)

    async def test_report_updated_by_offset_withdrawal_cannot_replace_nominal_snapshot(self):
        event = self.prepare(offset=2)
        await self.scheduler._async_apply_event(event, source="test")
        state = self.hass.states[self.entity_id]
        state.attributes["current_temperature"] = 20.2
        state.last_reported = event.target_when
        retire = self.scheduler._async_retire_preconditioning_offset

        async def acknowledge(*args, **kwargs):
            state.last_reported = event.target_when + timedelta(seconds=2)
            await retire(*args, **kwargs)

        with patch.object(scheduler_module.dt_util, "now", return_value=event.target_when), \
                patch.object(self.scheduler, "_async_retire_preconditioning_offset", side_effect=acknowledge):
            await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
        self.assertEqual(self.sample()["comfort_status"], "shortfall")
        self.assertEqual(self.sample()["comfort_temp"], 20.2)
        self.assertIsNone(self.scheduler._accepted_preconditioning_offset(self.entity_id))

    async def test_newer_report_cannot_be_backdated_within_the_scheduled_minute(self):
        event, _ = await self.complete()
        later = event.target_when + timedelta(seconds=12)
        self.hass.states[self.entity_id].last_reported = later
        await self.scheduler._async_expire_preconditioning_sessions(later)
        self.assertEqual(self.sample()["comfort_status"], "unknown")
        self.assertLess(self.sample()["crossing_minutes"], 0)

    async def test_assist_measures_room_and_failed_save_does_not_restart_or_resend(self):
        event, _ = await self.complete(offset=2, assist=True)
        self.hass.states["sensor.room"].state = "21.6"
        self.hass.states["sensor.room"].last_reported = None
        self.climate.calls.clear()
        self.scheduler._async_save_data = AsyncMock(side_effect=OSError("test storage outage"))
        with self.assertLogs(scheduler_module._LOGGER, level="WARNING"):
            await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
        self.assertEqual(self.sample()["comfort_status"], "overshoot")
        self.assertEqual(self.sample()["comfort_temp"], 21.6)
        self.assertEqual(self.sample()["comfort_freshness"], "unverified")
        self.assertFalse(self.scheduler._comfort_watches)
        self.assertFalse(self.scheduler._preconditioning_sessions)
        self.assertFalse(self.climate.calls)

    async def test_reset_and_replacement_do_not_recreate_a_pending_observation(self):
        event, _ = await self.complete()
        await self.scheduler.async_reset_zone_preconditioning_learning(self.entity_id, "cool")
        self.assertIn(self.entity_id, self.scheduler._comfort_watches)
        await self.scheduler.async_reset_zone_preconditioning_learning(self.entity_id, "heat")
        self.assertFalse(self.scheduler._comfort_watches)
        await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
        self.assertEqual(self.data["preconditioning_learning"][self.entity_id]["heat"]["observations"], [])

    async def test_an_imported_copy_does_not_inherit_the_original_watch(self):
        event, _ = await self.complete()
        history = self.data["preconditioning_learning"][self.entity_id]["heat"]
        history["observations"] = deepcopy(history["observations"])
        await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
        self.assertEqual(self.sample()["comfort_status"], "unknown")

    async def test_simultaneous_early_arrivals_share_one_passive_write(self):
        first = self.prepare()
        other = "climate.other"
        self.data["zones"][other] = deepcopy(self.data["zones"][self.entity_id])
        self.hass.states[other] = deepcopy(self.hass.states[self.entity_id])
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        second = next(event for event in self.scheduler._iter_future_events(NOW) if event.entity_id == other)
        for event in (first, second):
            await self.scheduler._async_apply_event(event, source="test")
            state = self.hass.states[event.entity_id]
            state.attributes["current_temperature"] = 21
            state.last_reported = NOW + timedelta(minutes=5)
            await self.scheduler._async_observe_preconditioning_temperature(
                event.entity_id, state.last_reported, 21)
            state.last_reported = first.target_when
        self.hass.states[other].attributes["current_temperature"] = 19
        self.scheduler._async_save_data = AsyncMock()
        await self.scheduler._async_expire_preconditioning_sessions(first.target_when)
        self.scheduler._async_save_data.assert_awaited_once()
        self.assertEqual(self.sample()["comfort_status"], "comfortable")
        other_sample = self.data["preconditioning_learning"][other]["heat"]["observations"][-1]
        self.assertEqual(other_sample["comfort_status"], "shortfall")

    async def test_late_window_expires_without_a_sensor_event_or_command(self):
        event = self.prepare()
        await self.scheduler._async_apply_event(event, source="test")
        self.hass.states[self.entity_id].last_reported = event.target_when
        self.climate.calls.clear()
        await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
        self.assertTrue(self.scheduler._comfort_watches[self.entity_id].late)
        await self.scheduler._async_expire_preconditioning_sessions(event.target_when + timedelta(minutes=15))
        self.assertFalse(self.scheduler._comfort_watches)
        self.assertFalse(self.climate.calls)
        self.assertNotIn("crossing_minutes", self.sample())


class PassiveRangeTest(IsolatedAsyncioTestCase):
    fixture = continuity.CompletedRangeContinuityTest
    setUp = fixture.setUp
    save = fixture.save
    configure = fixture.configure
    block = fixture.block
    asyncTearDown = fixture.asyncTearDown

    async def test_range_uses_both_limits_only_in_native_heat_cool(self):
        for mode, expected in (("heat_cool", "comfortable"), ("heat", "overshoot")):
            with self.subTest(mode=mode):
                self.configure(mode, "low", 18)
                self.block()["start"] = "19:00"
                self.state.attributes["hvac_modes"].append("heat_cool")
                self.scheduler._prepare_runtime_projection(NOW, configuration=True)
                event = self.scheduler.calculate_next_event(NOW)
                await self.scheduler._async_apply_event(event, source="test")
                self.hass.states["sensor.room"].state = "23"
                self.hass.states["sensor.room"].last_reported = event.target_when
                await self.scheduler._async_expire_preconditioning_sessions(event.target_when)
                sample = self.data["preconditioning_learning"][self.entity]["heat"]["observations"][-1]
                self.assertEqual(sample["comfort_status"], expected)
                self.scheduler._clear_applied_preconditioning_targets_for_entity(self.entity)
