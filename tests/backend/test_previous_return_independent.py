"""Acceptance scenarios for returning to the household's pre-absence selection."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from . import test_temperature_only_runtime as temperature_fixture
from .helpers import (
    NOW, FakeClimateManager, FakeHass, VelairScheduler, empty_week_schedule,
    normalize_schedule_data, scheduler_module,
)
from custom_components.velair.models import serialize_schedule_data


HALL, OFFICE, BED = ROOMS = ("climate.hall", "climate.office", "climate.bedroom")
PREVIOUS = {"kind": "previous"}
HOME = {
    "base_mode_id": "home",
    "base_profile_ids": ["upstairs", "downstairs"],
    "zone_profile_overrides": {OFFICE: "work", BED: None},
}


def routine(temperature, mode="heat"):
    week = empty_week_schedule()
    week["tuesday"] = [{"start": "00:00", "temperature": temperature - 1, "hvac_mode": mode}]
    week["wednesday"] = [{"start": "00:00", "temperature": temperature, "hvac_mode": mode}]
    return {"behavior": "schedule", "schedule": week}


class PreviousReturnTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.now = NOW  # Tuesday, 18:00
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.hass = FakeHass()
        self.climate = FakeClimateManager()
        self.hass.states["zone.home"] = SimpleNamespace(state="0", attributes={})
        for room in ROOMS:
            self.hass.states[room] = SimpleNamespace(state="heat", attributes={
                "current_temperature": 29 if room == OFFICE else 15,
                "hvac_modes": ["off", "heat", "cool"],
            })
            self.climate.snapshots[room] = {"state": "heat", "hvac_mode": "heat", "temperature": 18}
        self.data = normalize_schedule_data({"zones": {
            room: {"enabled": True, "schedule": routine(19)["schedule"]} for room in ROOMS
        }}, list(ROOMS))
        self.make_scheduler()
        for key, zones in {
            "upstairs": {BED: routine(22)},
            "downstairs": {HALL: routine(21), OFFICE: routine(20)},
            "work": {OFFICE: routine(24, "cool"), HALL: routine(26)},
            "away": {room: {"behavior": "pause", "action": "turn_off"} for room in ROOMS},
        }.items():
            await self.scheduler.async_set_profile({"key": key, "name": key.title(), "zones": zones})
        await self.scheduler.async_set_velair_mode({
            "key": "home", "name": "Home", "profile_ids": HOME["base_profile_ids"].copy(),
        })
        await self.scheduler.async_select_velair_mode("home")
        await self.scheduler.async_set_zone_profile(OFFICE, "work")
        await self.scheduler.async_set_zone_profile(BED, None)
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.config = {"away_target": {"kind": "profile", "id": "away"},
                       "destination_target": PREVIOUS, "absence_delay_minutes": 0}
        self.arrival = NOW + timedelta(hours=1)

    def make_scheduler(self):
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, AsyncMock())
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.runtime = self.scheduler._planned_return

    async def restart(self):
        saved = deepcopy(serialize_schedule_data(self.data))
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(saved, list(ROOMS))
        self.make_scheduler()
        await self.scheduler.async_start(apply_current_schedule=False)

    async def depart(self):
        await self.scheduler.async_update_planned_return(self.config)
        await self.scheduler.async_start_planned_return(self.arrival.isoformat())
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.assertEqual(self.scheduler.profile_selection["zone_profile_overrides"], {})
        self.climate.calls.clear()

    async def tick(self, when):
        self.now = when
        await self.runtime._tick(when, self.runtime._generation)

    def commands(self):
        return {(call[1], call[2], call[4]) for call in self.climate.calls if call[0] == "set_temperature"}

    async def test_reschedule_across_midnight_and_restart_keep_exact_room_ownership(self):
        for room in ROOMS:
            await self.scheduler.async_update_zone_preconditioning(
                room, {"enabled": True, "fallback_minutes_per_degree": 10})
        await self.depart()
        tomorrow = NOW + timedelta(hours=6, minutes=10)
        await self.scheduler.async_adjust_planned_return(tomorrow.isoformat())
        await self.restart()
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.climate.calls.clear()
        await self.tick(tomorrow - timedelta(minutes=15))
        preparation = self.runtime.status()["preparation"]
        self.assertEqual(preparation["target"], PREVIOUS)
        self.assertEqual({row["entity_id"]: row["profile_id"] for row in preparation["zones"]},
                         {HALL: "downstairs", OFFICE: "work", BED: None})
        expected = {(HALL, 21, "heat"), (OFFICE, 24, "cool"), (BED, 19, "heat")}
        self.assertEqual(self.commands(), expected)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.climate.calls.clear()
        await self.tick(tomorrow)
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertEqual(self.commands(), expected)
        await self.restart()
        self.assertEqual(self.scheduler.profile_selection, HOME)

    async def test_weekly_arrival_uses_live_exception_and_stays_fulfilled_while_empty(self):
        await self.scheduler.async_update_zone_preconditioning(OFFICE, {
            "enabled": True, "fallback_minutes_per_degree": 10,
        })
        await self.scheduler.async_update_planned_return(self.config | {
            "enabled": True, "occupancy_entity_ids": ["zone.home"], "weekly": {"tuesday": "19:00"},
        })
        await self.tick(NOW)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        await self.scheduler.async_set_profile({
            "key": "work", "name": "Office hours",
            "zones": {OFFICE: routine(26, "cool"), HALL: routine(26)},
        })
        self.climate.calls.clear()
        await self.tick(self.arrival - timedelta(minutes=5))
        self.assertEqual(self.commands(), {(OFFICE, 25, "cool")})
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertEqual(self.runtime.episode["state"], "fulfilled")
        self.climate.calls.clear()
        await self.tick(self.arrival + timedelta(minutes=1))
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertFalse(self.climate.calls)

    async def test_weekly_skip_defers_restoration_until_presence(self):
        await self.scheduler.async_update_planned_return(self.config | {
            "enabled": True, "occupancy_entity_ids": ["zone.home"], "weekly": {"tuesday": "19:00"},
        })
        await self.tick(NOW)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        await self.scheduler.async_skip_planned_return()
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.hass.states["zone.home"].state = "1"
        await self.tick(self.arrival + timedelta(minutes=10))
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertIsNone(self.runtime.episode)

    async def test_fresh_plan_after_skip_ignores_deleted_exception_from_old_trip(self):
        await self.depart()
        await self.scheduler.async_skip_planned_return()
        await self.scheduler.async_delete_profile("work")
        self.assertTrue(self.runtime.status()["can_start"])
        later = self.arrival + timedelta(hours=1)
        await self.scheduler.async_start_planned_return(later.isoformat())
        await self.tick(later)
        self.assertEqual(self.runtime.episode["state"], "fulfilled")
        self.assertEqual(self.scheduler.profile_selection, {
            "base_mode_id": None, "base_profile_ids": ["away"], "zone_profile_overrides": {},
        })

    async def test_remapped_mode_restores_original_profiles_as_manual(self):
        await self.depart()
        await self.scheduler.async_set_velair_mode({
            "key": "home", "name": "Home", "profile_ids": ["work"],
        })
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.profile_selection, HOME | {"base_mode_id": None})

    async def test_each_new_trip_uses_its_own_selection_even_for_genuine_default(self):
        await self.scheduler.async_update_planned_return(self.config)
        for ids in (["downstairs", "upstairs"], ["work"], []):
            with self.subTest(profiles=ids):
                await self.scheduler.async_activate_profiles(ids)
                await self.scheduler.async_start_planned_return(self.arrival.isoformat())
                self.assertEqual(self.scheduler.active_profile_ids, ["away"])
                await self.scheduler.async_arrive_planned_return()
                self.assertEqual(self.scheduler.profile_selection, {
                    "base_profile_ids": ids, "base_mode_id": None, "zone_profile_overrides": {},
                })

    async def test_same_mode_as_away_still_restores_the_two_room_exceptions(self):
        await self.scheduler.async_update_planned_return(self.config | {
            "away_target": {"kind": "mode", "id": "home"},
        })
        await self.scheduler.async_start_planned_return(self.arrival.isoformat())
        self.assertEqual(self.scheduler.active_mode_id, "home")
        self.assertEqual(self.scheduler.profile_selection["zone_profile_overrides"], {})
        self.climate.calls.clear()
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertEqual(self.commands(), {(OFFICE, 23, "cool"), (BED, 18, "heat")})

    async def test_cancel_restores_exceptions_but_external_selection_wins(self):
        self.hass.states["zone.home"].state = "1"
        await self.scheduler.async_update_planned_return(self.config | {"occupancy_entity_ids": ["zone.home"]})
        await self.scheduler.async_start_planned_return(self.arrival.isoformat())
        await self.scheduler.async_cancel_planned_return()
        self.assertEqual(self.scheduler.profile_selection, HOME)
        await self.scheduler.async_start_planned_return(self.arrival.isoformat(), apply_away_now=True)
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        await self.scheduler.async_cancel_planned_return()
        self.assertEqual(self.scheduler.profile_selection, HOME)
        await self.scheduler.async_start_planned_return(self.arrival.isoformat(), apply_away_now=True)
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_zone_profile("climate.unknown", None)
        self.assertEqual(self.runtime.episode["state"], "away")
        await self.scheduler.async_activate_profiles(["upstairs"])
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.active_profile_ids, ["upstairs"])
        self.assertEqual(self.scheduler.profile_selection["zone_profile_overrides"], {})

    async def test_boost_and_pause_expire_independently_across_arrival(self):
        until = self.arrival + timedelta(minutes=20)
        await self.scheduler.async_set_zone_boost(HALL, temperature=27, until=until.isoformat())
        await self.scheduler.async_pause_zone(OFFICE, until=until.isoformat())
        await self.scheduler.async_pause_zone(BED, until=(NOW + timedelta(minutes=10)).isoformat())
        await self.depart()
        self.now += timedelta(minutes=11)
        await self.scheduler._async_clear_expired_zone_overrides(self.now)
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.profile_selection, HOME)
        self.assertEqual(self.commands(), {(BED, 18, "heat")})
        self.assertEqual(self.data["zones"][HALL]["override"]["until"], until.isoformat())
        self.assertEqual(self.data["zones"][OFFICE]["pauses"][0]["until"], until.isoformat())
        self.now = until
        await self.scheduler._async_clear_expired_zone_overrides(until)
        await self.scheduler.async_apply_current_schedule()
        self.assertIn((HALL, 20, "heat"), self.commands())
        self.assertIn((OFFICE, 23, "cool"), self.commands())

    async def test_missing_snapshot_after_restart_never_authorizes_default(self):
        await self.scheduler.async_update_zone_preconditioning(HALL, {"enabled": True})
        await self.depart()
        del self.runtime.episode["previous_selection"]
        await self.restart()
        await self.tick(self.arrival - timedelta(minutes=1))
        self.assertIsNone(self.runtime.target(HALL))
        for row in self.runtime.status()["preparation"]["zones"]:
            self.assertEqual(row["schedule_source"], "unavailable")
            self.assertNotIn("target", row)
        with self.assertLogs("custom_components.velair.planned_return", level="ERROR"):
            await self.tick(self.arrival)
        self.assertTrue(self.runtime.status()["error"])
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.assertFalse(self.commands())

    async def test_invalid_exception_after_restart_blocks_partial_restore(self):
        await self.depart()
        self.data["profiles"] = [p for p in self.data["profiles"] if p["key"] != "work"]
        await self.restart()
        with self.assertLogs("custom_components.velair.planned_return", level="ERROR"):
            await self.tick(self.arrival)
        self.assertTrue(self.runtime.status()["error"])
        self.assertEqual(self.scheduler.active_profile_ids, ["away"])
        self.assertFalse(self.commands())

    async def test_bad_endpoint_edits_cannot_replace_the_pending_return(self):
        await self.depart()
        episode = deepcopy(self.runtime.episode)
        for invalid in ({"away_target": PREVIOUS}, {"destination_target": PREVIOUS | {"id": "default"}},
                        {"destination_target": PREVIOUS, "destination_mode_id": "default"}):
            with self.subTest(config=invalid), self.assertRaises(ValueError):
                await self.scheduler.async_update_planned_return(self.config | invalid)
            self.assertEqual(self.runtime.episode, episode)
        await self.tick(self.arrival)
        self.assertEqual(self.scheduler.profile_selection, HOME)


class PreviousReturnModePolicyTest(unittest.IsolatedAsyncioTestCase):
    """Observe the real ClimateManager's service calls at arrival."""

    setUp = temperature_fixture.TemperatureOnlyRuntimeTest.setUp
    save = temperature_fixture.TemperatureOnlyRuntimeTest.save

    async def asyncTearDown(self):
        self.clock.stop()
        await self.scheduler.async_stop()

    async def test_previous_exception_honors_temperature_only_and_hvac_fallbacks(self):
        await self.scheduler.async_update_planned_return({"destination_target": PREVIOUS})
        for policy, initial, expected in (
            ({"temperature_only": True}, "off", "off"),
            ({}, "off", "heat"),
            ({}, "cool", "cool"),
            ({"hvac_mode": "cool"}, "heat", "cool"),
        ):
            with self.subTest(policy=policy, initial=initial):
                week = empty_week_schedule()
                week["tuesday"] = [{"start": "00:00", "temperature": 23, **policy}]
                await self.scheduler.async_set_profile({
                    "key": "study", "name": "Study",
                    "zones": {self.entity: {"behavior": "schedule", "schedule": week}},
                })
                await self.scheduler.async_set_zone_profile(self.entity, "study")
                await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
                self.state.state = initial
                self.calls.clear()
                await self.scheduler.async_arrive_planned_return()
                self.assertEqual(self.state.state, expected)
                self.assertEqual(self.state.attributes["temperature"], 23)
                if initial == expected:
                    self.assertTrue(all(service == "set_temperature" and "hvac_mode" not in data
                                        for service, data in self.calls))
