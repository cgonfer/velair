"""Profile transitions must reconcile accepted early heating and cooling targets."""

from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import NOW, scheduler_module
from . import test_room_assist_single_delivery as delivery_fixture
from custom_components.velair.models import normalize_climate_profiles


class ProfilePreconditioningTransitionTest(unittest.IsolatedAsyncioTestCase):
    configure = delivery_fixture.RoomAssistSingleDeliveryTest.configure
    _async_save = delivery_fixture.RoomAssistSingleDeliveryTest._async_save
    applied_events = delivery_fixture.RoomAssistSingleDeliveryTest.applied_events

    def setUp(self):
        delivery_fixture.RoomAssistSingleDeliveryTest.setUp(self)
        self.enterContext(patch.object(scheduler_module.dt_util, "now", return_value=NOW))

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def profiles(self, mode="heat", *, identical=False):
        self.nominal, self.early, room = (
            (16.5, 20.5, 17.8) if mode == "heat" else (26, 22, 24.8)
        )
        self.configure(mode=mode, enabled=False, target=self.nominal,
                       room=str(room), climate_temperature=room)
        base = {"start": "00:00", "temperature": self.nominal, "hvac_mode": mode}
        future = {"start": "19:00", "temperature": self.early, "hvac_mode": mode}
        week = {day: [] for day in ("monday", "tuesday", "wednesday", "thursday",
                                    "friday", "saturday", "sunday")}
        week["tuesday"] = [base, future]
        vacation = deepcopy(week)
        if not identical:
            vacation["tuesday"] = [deepcopy(base)]
        self.data["profiles"] = normalize_climate_profiles([
            {"key": key, "name": key,
             "zones": {self.entity_id: {"behavior": "schedule", "schedule": schedule}}}
            for key, schedule in (("home", week), ("vacation", vacation))
        ], [self.entity_id])
        self.data["global_"].update(active_profile_ids=["home"],
                                     base_profile_ids=["home"], zone_profile_overrides={})
        self.data["zones"][self.entity_id]["preconditioning"].update(
            enabled=True, fallback_minutes_per_degree=30,
            heating_setpoint_offset=0, cooling_setpoint_offset=0)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)

    async def start_preconditioning(self):
        event = self.scheduler.calculate_next_event(NOW)
        self.assertIsNotNone(event.target_when)
        self.assertLessEqual(event.when, NOW)
        await self.scheduler._async_apply_event(event, source="scheduled_event")
        self.assertEqual(self.climate.calls[-1][2], self.early)
        self.assertIn(self.entity_id, self.scheduler._preconditioning_sessions)
        self.hass.states[self.entity_id].attributes["temperature"] = self.early
        self.scheduler.async_schedule_next_event()
        self.climate.calls.clear()
        self.hass.bus.events.clear()

    async def assert_transition_restores_target(self, mode, *, via_mode=False):
        self.profiles(mode)
        if via_mode:
            await self.scheduler.async_set_velair_mode(
                {"key": "vacation-mode", "name": "Vacation", "profile_ids": ["vacation"]})
        await self.start_preconditioning()
        if via_mode:
            await self.scheduler.async_select_velair_mode("vacation-mode")
        else:
            await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [
            ("set_temperature", self.entity_id, self.nominal, True, mode)])
        self.assertEqual(self.scheduler.get_current_event(self.entity_id).temperature, self.nominal)
        self.assertFalse(self.scheduler._preconditioning_sessions)
        self.assertFalse(self.scheduler._applied_preconditioning_targets)
        self.assertEqual(len(self.applied_events()), 1)
        self.assertEqual(self.applied_events()[0]["source"], "profile_activated")
        self.assertTrue(any(data.get("event") == "preconditioning_plan_cancelled"
                            for _, data in self.hass.bus.events))
        self.assertEqual(self.scheduler.operation_status["total"], 1)
        self.assertEqual(self.scheduler.operation_status["completed"], 1)

    async def test_profile_cancels_heating_and_delivers_matching_nominal_target(self):
        await self.assert_transition_restores_target("heat")

    async def test_profile_cancels_cooling_and_delivers_matching_nominal_target(self):
        await self.assert_transition_restores_target("cool")

    async def test_mode_cancels_heating_and_delivers_matching_nominal_target(self):
        await self.assert_transition_restores_target("heat", via_mode=True)

    async def test_mode_cancels_cooling_and_delivers_matching_nominal_target(self):
        await self.assert_transition_restores_target("cool", via_mode=True)

    async def test_unchanged_schedule_preserves_preconditioning_without_delivery(self):
        self.profiles(identical=True)
        await self.start_preconditioning()
        await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [])
        self.assertIn(self.entity_id, self.scheduler._preconditioning_sessions)
        self.assertTrue(self.scheduler._applied_preconditioning_targets)

    async def test_unapplied_preconditioning_plan_does_not_force_delivery(self):
        self.profiles()
        self.scheduler.async_schedule_next_event()
        await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [])
        self.assertEqual(self.applied_events(), [])

    async def test_failed_save_preserves_preconditioning_without_delivery(self):
        self.profiles()
        await self.start_preconditioning()
        session = self.scheduler._preconditioning_sessions[self.entity_id]
        markers = deepcopy(self.scheduler._applied_preconditioning_targets)
        self.scheduler._async_save_data = AsyncMock(side_effect=RuntimeError("storage unavailable"))
        with self.assertRaisesRegex(RuntimeError, "storage unavailable"):
            await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.data["global_"]["active_profile_ids"], ["home"])
        self.assertEqual(self.climate.calls, [])
        self.assertIs(self.scheduler._preconditioning_sessions[self.entity_id], session)
        self.assertEqual(self.scheduler._applied_preconditioning_targets, markers)

    async def assert_completed_transition_restores_target(self, mode):
        self.profiles(mode)
        await self.start_preconditioning()
        when = NOW + timedelta(minutes=5)
        arrival = self.early - 0.1 if mode == "heat" else self.early + 0.1
        self.hass.states[self.entity_id].attributes["current_temperature"] = arrival
        with patch.object(scheduler_module.dt_util, "now", return_value=when):
            await self.scheduler._async_observe_preconditioning_temperature(
                self.entity_id, when, arrival)
            self.assertFalse(self.scheduler._preconditioning_sessions)
            self.assertIsNotNone(self.scheduler._completed_preconditioning_event(self.entity_id, when))
            self.climate.calls.clear()
            await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [
            ("set_temperature", self.entity_id, self.nominal, True, mode)])

    async def test_completed_heating_still_restores_new_schedule(self):
        await self.assert_completed_transition_restores_target("heat")

    async def test_completed_cooling_still_restores_new_schedule(self):
        await self.assert_completed_transition_restores_target("cool")

    async def test_override_survives_future_only_profile_change(self):
        self.profiles()
        await self.start_preconditioning()
        override = {"type": "boost", "temperature": 23, "previous_state": {},
                    "until": (NOW + timedelta(hours=1)).isoformat()}
        self.data["zones"][self.entity_id]["override"] = deepcopy(override)
        await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.data["zones"][self.entity_id]["override"], override)
        self.assertEqual(self.climate.calls, [])

    async def test_zone_pause_blocks_restoration(self):
        self.profiles()
        await self.start_preconditioning()
        self.data["zones"][self.entity_id]["override"] = {
            "type": "pause", "action": "none", "started_at": NOW.isoformat()}
        await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [])

    async def test_global_pause_blocks_restoration(self):
        self.profiles()
        await self.start_preconditioning()
        self.data["global_"]["mode"] = "paused"
        await self.scheduler.async_activate_profile("vacation")
        self.assertEqual(self.climate.calls, [])
