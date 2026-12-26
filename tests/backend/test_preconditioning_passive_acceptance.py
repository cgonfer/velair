"""Scheduled comfort evidence must remain separate from learning and control."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_scheduler_application as application
from .helpers import NOW, scheduler_module


class PassiveComfortAcceptanceTest(unittest.IsolatedAsyncioTestCase):
    _async_save = application.VelairSchedulerPreconditioningTest._async_save

    def setUp(self):
        self.clock = self.enterContext(patch.object(scheduler_module.dt_util, "now", return_value=NOW))
        application.VelairSchedulerPreconditioningTest.setUp(self)
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def begin(self, mode, *, target=21, tolerance=0.1):
        self.mode = mode
        self.state = self.hass.states[self.entity_id]
        self.state.state = mode
        self.state.attributes.update(current_temperature=target - 3 if mode == "heat" else target + 3,
                                     temperature=target)
        zone = self.data["zones"][self.entity_id]
        zone["preconditioning"].update(minimum_delta_temperature=tolerance)
        zone["schedule"]["tuesday"] = [{
            "start": "19:00", "action": "set_temperature", "temperature": target, "hvac_mode": mode,
        }]
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        event = self.scheduler.calculate_next_event(NOW)
        self.scheduled = NOW + timedelta(hours=1)
        self.assertEqual(event.target_when, self.scheduled)
        await self.scheduler._async_apply_event(event, source="test")
        self.assertEqual(len(self.climate.calls), 1)
        self.climate.calls.clear()

    def report(self, minute, value, *, age=0):
        when = self.scheduled + timedelta(minutes=minute)
        self.clock.return_value = when
        self.state.last_reported = when - timedelta(minutes=age)
        self.state.attributes["current_temperature"] = value
        return when

    async def arrive_early(self):
        when = self.report(-18, 21)
        await self.scheduler._async_observe_preconditioning_temperature(self.entity_id, when, 21)
        self.assertEqual(self.observation()["quality"], "complete")
        self.assertEqual(self.observation()["minutes_to_reach"], 42)

    def observation(self):
        history = self.data["preconditioning_learning"][self.entity_id][self.mode]
        self.assertEqual(len(history["observations"]), 1)
        return history["observations"][0]

    async def after_schedule(self, minute, value):
        self.report(minute, value)
        event = SimpleNamespace(data={"entity_id": self.entity_id, "new_state": self.state})
        tasks = []

        def capture(awaitable):
            task = asyncio.create_task(awaitable)
            tasks.append(task)
            return task

        with patch.object(self.hass, "async_create_task", side_effect=capture):
            self.scheduler._handle_preconditioning_state_change(event)
            await asyncio.gather(*tasks)

    async def test_heat_reaches_early_then_loses_comfort_without_a_second_sample_or_command(self):
        await self.begin("heat")
        await self.arrive_early()
        await self.scheduler._handle_timer(self.report(0, 20.8))
        saved = deepcopy(self.observation())
        self.assertEqual(saved["comfort_status"], "shortfall")
        self.assertEqual(saved["comfort_temp"], 20.8)
        self.assertEqual(saved["comfort_freshness"], "reported")
        self.assertEqual(saved["crossing_minutes"], -18)
        self.assertEqual(saved["quality"], "complete")
        self.assertEqual(saved["minutes_to_reach"], 42)
        await self.scheduler._async_expire_preconditioning_sessions(self.report(1, 21))
        self.assertEqual(self.observation(), saved)
        recorded = [data for _, data in self.hass.bus.events
                    if data.get("event") == "preconditioning_observation_recorded"]
        self.assertEqual(len(recorded), 1)
        self.assertEqual(recorded[0]["comfort_status"], "unknown")
        self.assertEqual(recorded[0]["crossing_minutes"], -18)
        self.assertEqual(self.climate.calls, [])

    async def test_cooling_exactly_at_the_comfort_boundary_is_on_time(self):
        await self.begin("cool")
        await self.arrive_early()
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 21.1))
        self.assertEqual(self.observation()["comfort_status"], "comfortable")
        self.assertEqual(self.observation()["crossing_minutes"], -18)
        self.assertEqual(self.climate.calls, [])

    async def test_report_at_exact_decimal_boundary_agrees_with_learning_at_schedule(self):
        await self.begin("heat", target=18.1, tolerance=0.2)
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 17.9))
        saved = self.observation()
        self.assertEqual(saved["quality"], "complete")
        self.assertEqual(saved["comfort_status"], "comfortable")
        self.assertEqual(saved["crossing_minutes"], 0)
        self.assertEqual(self.climate.calls, [])

    async def test_first_late_cooling_reading_does_not_convert_partial_learning_to_success(self):
        await self.begin("cool")
        await self.scheduler._handle_timer(self.report(0, 21.5))
        self.assertEqual(self.observation()["quality"], "partial")
        self.assertIsNone(self.observation().get("crossing_minutes"))
        await self.after_schedule(2, 21.2)
        self.assertIsNone(self.observation().get("crossing_minutes"))
        await self.after_schedule(7, 21.1)
        await self.after_schedule(9, 21)
        saved = self.observation()
        self.assertEqual(saved["comfort_status"], "shortfall")
        self.assertEqual(saved["comfort_temp"], 21.5)
        self.assertEqual(saved["crossing_minutes"], 7)
        self.assertEqual(saved["quality"], "partial")
        self.assertFalse(saved["reached"])
        self.assertIsNone(saved["minutes_to_reach"])
        self.assertEqual(self.climate.calls, [])

    async def test_beyond_observation_horizon_does_not_infer_a_delay(self):
        await self.begin("heat")
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 20))
        await self.after_schedule(16, 21)
        self.assertEqual(self.observation()["comfort_status"], "shortfall")
        self.assertIsNone(self.observation().get("crossing_minutes"))
        self.assertEqual(self.climate.calls, [])

    async def test_stale_report_at_nominal_time_cannot_confirm_early_comfort(self):
        await self.begin("heat")
        await self.arrive_early()
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 21, age=15))
        self.assertEqual(self.observation()["comfort_status"], "unknown")
        self.assertEqual(self.observation()["quality"], "complete")
        self.assertEqual(self.climate.calls, [])

    async def test_stale_reading_alone_cannot_establish_an_on_time_crossing(self):
        await self.begin("cool")
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 21, age=15))
        self.assertEqual(self.observation()["comfort_status"], "unknown")
        self.assertIsNone(self.observation().get("crossing_minutes"))
        self.assertEqual(self.climate.calls, [])

    async def test_timer_first_run_five_minutes_late_cannot_backdate_comfort(self):
        await self.begin("heat")
        await self.arrive_early()
        await self.scheduler._async_expire_preconditioning_sessions(self.report(5, 21))
        self.assertEqual(self.observation()["comfort_status"], "unknown")
        self.assertEqual(self.observation()["crossing_minutes"], -18)
        self.assertEqual(self.climate.calls, [])

    async def test_restart_after_crossing_keeps_learning_without_reconstructing_a_watch(self):
        await self.begin("heat")
        await self.arrive_early()
        saved = deepcopy(self.data)
        await self.scheduler.async_stop()
        self.data = saved
        self.scheduler = scheduler_module.VelairScheduler(
            self.hass, self.data, self.climate, self._async_save,
        )
        self.addAsyncCleanup(self.scheduler.async_stop)
        await self.scheduler.async_start(apply_current_schedule=False)
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 21))
        self.assertEqual(self.observation()["comfort_status"], "unknown")
        self.assertEqual(self.observation()["crossing_minutes"], -18)
        self.assertEqual(self.observation()["minutes_to_reach"], 42)
        self.assertEqual(self.climate.calls, [])

    async def test_pause_between_early_arrival_and_schedule_invalidates_passive_check(self):
        await self.begin("heat")
        await self.arrive_early()
        self.clock.return_value = self.scheduled - timedelta(minutes=3)
        await self.scheduler.async_pause_zone(self.entity_id)
        self.climate.calls.clear()
        await self.scheduler._async_expire_preconditioning_sessions(self.report(0, 21))
        self.assertEqual(self.observation()["comfort_status"], "unknown")
        self.assertEqual(self.observation()["quality"], "complete")
        self.assertEqual(self.climate.calls, [])
