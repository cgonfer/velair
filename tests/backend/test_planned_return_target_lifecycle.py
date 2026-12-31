"""Profile endpoint regressions across automatic authority and real delivery paths."""
import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_planned_return_runtime as runtime_fixture
from . import test_planned_return_delivery as delivery_fixture
from . import test_temperature_only_runtime as policy_fixture
from .helpers import NOW, VelairScheduler, empty_week_schedule, normalize_schedule_data, scheduler_module
from custom_components.velair.models import serialize_schedule_data


class PlannedReturnTargetLifecycleTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.clock = NOW
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.clock))
        await self.reset_fixture()

    async def reset_fixture(self):
        if hasattr(self, "scheduler"):
            await self.scheduler.async_stop()
        self.clock = NOW
        self.fixture = runtime_fixture.PlannedReturnRuntimeTest()
        await self.fixture.asyncSetUp()
        for field in ("scheduler", "runtime", "data", "hass", "climate", "save"):
            setattr(self, field, getattr(self.fixture, field))
        self.entity = "climate.salon"
        week = empty_week_schedule()
        week["tuesday"] = [{"start": "00:00", "temperature": 22, "hvac_mode": "heat"}]
        await self.scheduler.async_set_profile({"key": "home_profile", "name": "Home", "zones": {
            self.entity: {"behavior": "schedule", "schedule": week}}})

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def configure(self, away=None, destination=None, *, enabled=False, sources=True, delay=0):
        config = {key: deepcopy(value) for key, value in self.runtime.config.items()
                  if key not in ("away_mode_id", "destination_mode_id")}
        config.update(enabled=enabled, absence_delay_minutes=delay,
                      occupancy_entity_ids=["binary_sensor.occupied"] if sources else [],
                      away_target=away or {"kind": "profile", "id": "away_profile"},
                      destination_target=destination or {"kind": "profile", "id": "home_profile"})
        await self.scheduler.async_update_planned_return(config)

    async def tick(self, when):
        self.clock = when
        await self.runtime._tick(when, self.runtime._generation)
        for _ in range(8):
            await asyncio.sleep(0)

    async def presence(self, state, when):
        self.clock = when
        self.hass.states["binary_sensor.occupied"].state = state
        self.runtime._state_changed(SimpleNamespace(data={"entity_id": "binary_sensor.occupied"}))
        await self.tick(when)

    def assert_base(self, target):
        expected = [] if target["kind"] == "default" else (
            ["away_profile"] if target["kind"] == "mode" else [target["id"]])
        self.assertEqual(self.scheduler.active_profile_ids, expected)
        self.assertEqual(self.scheduler.active_mode_id, target.get("id") if target["kind"] == "mode" else None)

    async def test_nine_endpoint_pairs_through_weekly_confirmation_and_presence_arrival(self):
        targets = ({"kind": "default"}, {"kind": "mode", "id": "away"},
                   {"kind": "profile", "id": "away"})
        for away in targets:
            for destination in targets:
                with self.subTest(away=away, destination=destination):
                    await self.reset_fixture()
                    profile = deepcopy(self.scheduler._profile_by_id("home_profile"))
                    profile.update(key="away", name="Away")
                    await self.scheduler.async_set_profile(profile)
                    await self.configure(away, destination, enabled=True, delay=5)
                    await self.tick(NOW)
                    self.assertIsNone(self.runtime.episode)
                    self.assertEqual(self.scheduler.active_profile_ids, [])
                    await self.tick(NOW + timedelta(minutes=5))
                    self.assertEqual(self.runtime.episode["origin"], "automatic")
                    self.assertEqual(self.runtime.episode["away_target"], away)
                    self.assert_base(away)
                    await self.presence("on", NOW + timedelta(minutes=10))
                    self.assertIsNone(self.runtime.episode)
                    self.assert_base(destination)
                    await self.tick(NOW + timedelta(minutes=11))
                    self.assertIsNone(self.runtime.episode)

    async def test_profile_manual_confirmation_and_immediate_departures_reach_timed_arrival(self):
        for immediate in (False, True):
            with self.subTest(immediate=immediate):
                await self.reset_fixture()
                self.hass.states["binary_sensor.occupied"].state = "on"
                await self.configure(delay=5)
                arrival = NOW + timedelta(minutes=30)
                self.climate.calls.clear()
                await self.scheduler.async_start_planned_return(arrival.isoformat(), apply_away_now=immediate)
                self.assertEqual(self.runtime.episode["state"], "away" if immediate else "armed")
                await self.tick(NOW + timedelta(minutes=1))
                self.assertEqual(self.scheduler.active_profile_ids, ["away_profile"] if immediate else [])
                if not immediate:
                    self.assertEqual(self.climate.calls, [])
                    await self.presence("off", NOW + timedelta(minutes=2))
                    await self.tick(NOW + timedelta(minutes=7))
                    self.assertEqual(self.runtime.episode["state"], "away")
                    self.assertEqual(self.scheduler.active_profile_ids, ["away_profile"])
                else:
                    self.assertTrue(self.runtime.episode["awaiting_departure_confirmation"])
                # The saved time remains authoritative even while monitored presence
                # is unknown or immediate departure has never been confirmed.
                self.hass.states["binary_sensor.occupied"].state = "unknown" if not immediate else "on"
                await self.tick(arrival)
                self.assertEqual(self.runtime.episode["state"], "fulfilled")
                self.assertEqual(self.scheduler.active_profile_ids, ["home_profile"])
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertTrue(any(call[0] == "set_temperature" and call[2] == 22 for call in self.climate.calls))

    async def test_profile_preparation_uses_live_destination_edit_without_restarting_episode(self):
        await self.configure(sources=False)
        self.data["zones"][self.entity]["preconditioning"]["enabled"] = True
        await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
        with patch.object(self.scheduler, "_preconditioned_event_details", return_value=(NOW, None)):
            await self.tick(NOW)
            self.assertIn(self.entity, self.runtime.episode["preparing_entities"])
            episode = deepcopy(self.runtime.episode)
            profile = deepcopy(self.scheduler._profile_by_id("home_profile"))
            profile["zones"][self.entity]["schedule"]["tuesday"][0]["temperature"] = 24
            await self.scheduler.async_set_profile(profile)
            self.assertEqual(self.runtime.episode, episode)
            self.climate.calls.clear()
            await self.tick(NOW + timedelta(minutes=1))
            self.assertEqual(self.scheduler.get_active_target_event(self.entity).temperature, 24)
            self.assertTrue(any(call[0] == "set_temperature" and call[2] == 24 for call in self.climate.calls))
            self.assertFalse(any(call[0] == "set_temperature" and call[2] == 22 for call in self.climate.calls))

    async def test_default_schedule_edits_preserve_profile_authority_or_update_normal_fallback(self):
        for normal in (False, True):
            with self.subTest(profile_uses_default=normal):
                await self.reset_fixture()
                if normal:
                    profile = deepcopy(self.scheduler._profile_by_id("home_profile"))
                    profile["zones"][self.entity] = {"behavior": "normal"}
                    await self.scheduler.async_set_profile(profile)
                await self.configure(sources=False)
                await self.scheduler.async_update_zone_preconditioning(self.entity, {"enabled": True})
                await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
                with patch.object(self.scheduler, "_preconditioned_event_details", return_value=(NOW, None)):
                    await self.tick(NOW)
                    self.assertIn(self.entity, self.runtime.episode["preparing_entities"])
                    episode = deepcopy(self.runtime.episode)
                    self.climate.calls.clear()
                    await self.scheduler.async_set_daily_schedule(self.entity, "tuesday", [
                        {"start": "00:00", "temperature": 24, "hvac_mode": "heat"},
                    ])
                    await self.tick(NOW + timedelta(minutes=1))
                    self.assertEqual(self.runtime.episode, episode)
                    expected = 24 if normal else 22
                    self.assertEqual(self.scheduler.get_active_target_event(self.entity).temperature, expected)
                    self.assertEqual(self.runtime.target(self.entity).temperature, expected)
                    self.assertEqual(self.runtime.status()["preparation"]["target"],
                                     {"kind": "profile", "id": "home_profile"})
                    if normal:
                        self.assertTrue(any(call[0] == "set_temperature" and call[2] == 24 for call in self.climate.calls))
                    else:
                        self.assertFalse(any(call[0] == "set_temperature" and call[2] == 24 for call in self.climate.calls))

    async def test_missing_profile_preparation_fails_closed_without_mutating_episode_or_delivery(self):
        from custom_components.velair.planned_return_preparation import preparation_status
        await self.configure(sources=False)
        await self.scheduler.async_update_zone_preconditioning(self.entity, {"enabled": True})
        arrival = NOW + timedelta(minutes=30)
        await self.scheduler.async_start_planned_return(arrival.isoformat())
        # Simulate damaged retained storage, bypassing the ordinary deletion guard.
        self.data["profiles"] = [profile for profile in self.data["profiles"] if profile["key"] != "home_profile"]
        before = deepcopy(self.data)
        self.climate.calls.clear()
        self.save.reset_mock()
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        target = {"kind": "profile", "id": "home_profile"}
        direct = preparation_status(self.runtime, NOW, arrival, target, [])
        published = self.runtime.status()["preparation"]
        for result in (direct, published):
            self.assertEqual(result["target"], target)
            self.assertIsNone(result["mode_id"])
            row = next(item for item in result["zones"] if item["entity_id"] == self.entity)
            self.assertEqual(row["state"], "unavailable")
            self.assertEqual(row["reason"], "missing_target")
            self.assertIsNone(row["start_at"])
            self.assertNotIn("target", row)
        self.assertFalse(self.runtime.status()["can_start"])
        self.assertIsNone(self.runtime.target(self.entity))
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])
        self.save.assert_not_awaited()

    async def test_kind_change_through_public_save_cancels_equal_profile_set_and_stale_tick(self):
        await self.scheduler.async_set_velair_mode({"key": "home_profile", "name": "Home", "profile_ids": ["home_profile"]})
        await self.configure(destination={"kind": "mode", "id": "home_profile"}, sources=False)
        arrival = NOW + timedelta(minutes=30)
        await self.scheduler.async_start_planned_return(arrival.isoformat())
        generation = self.runtime._generation
        config = {key: deepcopy(value) for key, value in self.runtime.config.items()
                  if key not in ("away_mode_id", "destination_mode_id")}
        config["destination_target"] = {"kind": "profile", "id": "home_profile"}
        await self.scheduler.async_update_planned_return(config)
        self.assertEqual(self.runtime.episode["state"], "cancelled")
        self.assertEqual(self.runtime.status()["notice"], "configuration_changed")
        self.climate.calls.clear()
        self.clock = arrival
        await self.runtime._tick(arrival, generation)
        self.assertEqual(self.climate.calls, [])
        self.assertEqual(self.scheduler.active_profile_ids, ["away_profile"])

    async def test_conflicting_alias_and_failed_identity_save_leave_profile_episode_authoritative(self):
        await self.configure(sources=False)
        arrival = NOW + timedelta(minutes=30)
        await self.scheduler.async_start_planned_return(arrival.isoformat())
        before = deepcopy(self.data)
        generation = self.runtime._generation
        bad = deepcopy(self.runtime.config)
        bad["destination_mode_id"] = "default"
        with self.assertRaisesRegex(ValueError, "conflicts"):
            await self.scheduler.async_update_planned_return(bad)
        self.assertEqual(self.data, before)
        config = {key: deepcopy(value) for key, value in self.runtime.config.items()
                  if key not in ("away_mode_id", "destination_mode_id")}
        config["destination_target"] = {"kind": "default"}
        self.save.side_effect = OSError("configuration write rejected")
        with self.assertRaisesRegex(OSError, "configuration write rejected"):
            await self.scheduler.async_update_planned_return(config)
        self.save.side_effect = None
        self.assertEqual(self.data, before)
        self.assertEqual(self.runtime._generation, generation)
        await self.tick(arrival)
        self.assertEqual(self.scheduler.active_profile_ids, ["home_profile"])

    async def test_profile_boost_manual_and_pause_retain_authority_then_resume_preparation(self):
        for gate in ("boost", "pause", "manual"):
            with self.subTest(gate=gate):
                await self.reset_fixture()
                await self.configure(sources=False)
                self.data["zones"][self.entity]["preconditioning"]["enabled"] = True
                if gate == "boost":
                    await self.scheduler.async_set_zone_boost(self.entity, temperature=25, until=(NOW + timedelta(hours=2)).isoformat())
                elif gate == "pause":
                    await self.scheduler.async_pause_zone(self.entity)
                else:
                    await self.scheduler.async_enter_manual_adjustment(self.entity)
                await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
                self.climate.calls.clear()
                with patch.object(self.scheduler, "_preconditioned_event_details", return_value=(NOW, None)):
                    await self.tick(NOW)
                    self.assertIsNone(self.runtime.target(self.entity))
                    self.assertFalse(any(call[0] == "set_temperature" and call[2] == 22 for call in self.climate.calls))
                    if gate == "boost":
                        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 25)
                        await self.scheduler.async_cancel_zone_boost(self.entity)
                    elif gate == "pause":
                        self.assertTrue(self.data["zones"][self.entity]["pauses"])
                        await self.scheduler.async_resume_zone(self.entity)
                    else:
                        self.assertIsNotNone(self.scheduler._manual_control_status(self.entity, NOW))
                        await self.scheduler.async_resume_automatic_control(self.entity)
                    await self.tick(NOW + timedelta(minutes=1))
                    self.assertEqual(self.runtime.episode["state"], "away")
                    self.assertEqual(self.runtime.target(self.entity).temperature, 22)
                    self.assertTrue(any(call[0] == "set_temperature" and call[2] == 22 for call in self.climate.calls))

    async def test_profile_skip_ignores_timed_arrival_but_restores_destination_on_presence(self):
        await self.configure(enabled=True)
        await self.tick(NOW)
        self.assertEqual(self.scheduler.active_profile_ids, ["away_profile"])
        await self.scheduler.async_skip_planned_return()
        await self.tick(NOW + timedelta(minutes=90))
        self.assertEqual(self.runtime.episode["state"], "skipped")
        self.assertEqual(self.scheduler.active_profile_ids, ["away_profile"])
        await self.presence("on", NOW + timedelta(minutes=91))
        self.assertIsNone(self.runtime.episode)
        self.assertEqual(self.scheduler.active_profile_ids, ["home_profile"])

    async def test_disabling_weekly_profile_routine_cancels_automatic_but_preserves_manual_episode(self):
        for manual in (False, True):
            with self.subTest(manual=manual):
                await self.reset_fixture()
                await self.configure(enabled=True)
                arrival = NOW + timedelta(minutes=30)
                if manual:
                    await self.scheduler.async_start_planned_return(arrival.isoformat())
                await self.tick(NOW)
                self.assertEqual(self.runtime.episode["state"], "away")
                await self.scheduler.async_update_planned_return(self.runtime.config | {"enabled": False})
                self.assertEqual(self.runtime.episode["state"], "away" if manual else "cancelled")
                await self.tick(arrival)
                self.assertEqual(self.scheduler.active_profile_ids, ["home_profile"] if manual else ["away_profile"])

    async def test_external_profile_effect_rejects_start_before_any_episode_or_climate_change(self):
        from custom_components.velair.execution import ExecutionAuthority
        await self.configure(sources=False)
        self.data["zones"][self.entity]["execution"] = {"type": "external", "provider": "test"}
        self.scheduler._execution_authority = ExecutionAuthority(self.data)
        before = deepcopy(self.data)
        self.climate.calls.clear()
        with self.assertRaises(ValueError):
            await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])


class PlannedReturnProfilePolicyTest(unittest.IsolatedAsyncioTestCase):
    """Use ClimateManager service calls, rather than fake manager policy assumptions."""
    setUp = policy_fixture.TemperatureOnlyRuntimeTest.setUp
    save = policy_fixture.TemperatureOnlyRuntimeTest.save

    async def asyncTearDown(self):
        self.clock.stop()
        await self.scheduler.async_stop()

    async def configure_profile(self, behavior):
        await self.scheduler.async_set_profile({"key": "destination", "name": "Destination", "zones": {self.entity: behavior}})
        config = {"enabled": False, "occupancy_entity_ids": [], "away_target": {"kind": "default"},
                  "destination_target": {"kind": "profile", "id": "destination"}}
        await self.scheduler.async_update_planned_return(config)
        await self.scheduler.async_start_planned_return((NOW + timedelta(minutes=30)).isoformat())
        self.calls.clear()

    async def test_temperature_only_direct_profile_arrival_preserves_off_heat_and_cool(self):
        week = empty_week_schedule()
        week["tuesday"] = [{"start": "00:00", "temperature": 24, "temperature_only": True}]
        for mode in ("off", "heat", "cool"):
            with self.subTest(mode=mode):
                self.state.state = mode
                await self.configure_profile({"behavior": "schedule", "schedule": week})
                await self.scheduler.async_arrive_planned_return()
                self.assertEqual(self.scheduler.active_profile_ids, ["destination"])
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertEqual(self.state.state, mode)
                self.assertTrue(self.calls)
                self.assertTrue(all(service == "set_temperature" and "hvac_mode" not in data for service, data in self.calls), self.calls)
                self.assertEqual(self.state.attributes["temperature"], 24)

    async def test_pause_and_turn_off_profile_arrival_do_not_invent_temperature_commands(self):
        for action in ("none", "turn_off"):
            with self.subTest(action=action):
                self.state.state = "heat"
                await self.configure_profile({"behavior": "pause", "action": action})
                await self.scheduler.async_arrive_planned_return()
                self.assertEqual(self.scheduler.active_profile_ids, ["destination"])
                self.assertFalse(any(service == "set_temperature" for service, _ in self.calls))
                self.assertEqual(self.state.state, "off" if action == "turn_off" else "heat")

    async def test_mode_only_and_options_only_profile_arrival_preserve_other_controls(self):
        self.state.attributes.update(fan_modes=["auto", "low"], fan_mode="auto", supported_features=9)
        for action, option, expected_service in (
            ("set_hvac_mode", {"hvac_mode": "cool"}, "set_hvac_mode"),
            ("set_climate_options", {"fan_mode": "low"}, "set_fan_mode"),
        ):
            with self.subTest(action=action):
                self.state.state = "heat"
                self.state.attributes["temperature"] = 21
                week = empty_week_schedule()
                week["tuesday"] = [{"start": "00:00", "action": action, **option}]
                await self.configure_profile({"behavior": "schedule", "schedule": week})
                await self.scheduler.async_arrive_planned_return()
                self.assertEqual(self.scheduler.active_profile_ids, ["destination"])
                self.assertTrue(any(service == expected_service for service, _ in self.calls), self.calls)
                self.assertFalse(any(service == "set_temperature" for service, _ in self.calls))
                self.assertEqual(self.state.attributes["temperature"], 21)
                self.assertEqual(self.state.state, "cool" if action == "set_hvac_mode" else "heat")


class CompletedProfileReturnContinuityTest(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = delivery_fixture.PlannedReturnDeliveryTest.asyncSetUp
    track_timer = delivery_fixture.PlannedReturnDeliveryTest.track_timer
    track_listener = delivery_fixture.PlannedReturnDeliveryTest.track_listener
    settle = delivery_fixture.PlannedReturnDeliveryTest.settle
    tick = delivery_fixture.PlannedReturnDeliveryTest.tick

    async def test_direct_profile_completed_preparation_roundtrip_recovers_nominal_without_extra(self):
        await self.scheduler.async_update_zone_preconditioning(self.entity, {
            "enabled": True, "fallback_minutes_per_degree": 25, "heating_setpoint_offset": 2,
        })
        await self.scheduler.async_set_profile({"key": "arrival_profile", "name": "Arrival", "zones": {self.entity: {"behavior": "normal"}}})
        config = {key: deepcopy(value) for key, value in self.runtime.config.items()
                  if key not in ("away_mode_id", "destination_mode_id")}
        config["destination_target"] = {"kind": "profile", "id": "arrival_profile"}
        await self.scheduler.async_update_planned_return(config)
        await self.scheduler.async_start_planned_return(self.arrival.isoformat())
        await self.tick()
        self.assertTrue(self.scheduler._applied_preconditioning_targets)
        self.assertTrue(any(call[0] == "set_temperature" and call[2] == 20 for call in self.climate.calls))
        self.clock[0] += timedelta(minutes=5)
        self.hass.states[self.entity].attributes["current_temperature"] = 17.9
        await self.scheduler._async_observe_preconditioning_temperature(self.entity, self.clock[0], 17.9)
        self.assertIsNotNone(self.scheduler._completed_preconditioning_event(self.entity, self.clock[0]))
        saved = normalize_schedule_data(serialize_schedule_data(self.data), [self.entity])
        await self.scheduler.async_stop()
        self.hass.states[self.entity].attributes["current_temperature"] = 10
        self.climate.calls.clear()
        restored = VelairScheduler(self.hass, saved, self.climate, self.save)
        self.addAsyncCleanup(restored.async_stop)
        self.assertEqual(restored._planned_return.episode["destination_target"], {"kind": "profile", "id": "arrival_profile"})
        self.assertIsNotNone(restored._completed_preconditioning_event(self.entity, self.clock[0]))
        await restored.async_start(apply_current_schedule=False)
        await restored._planned_return._tick(self.clock[0], restored._planned_return._generation)
        self.assertEqual(self.climate.calls, [])
        self.assertFalse(restored._preconditioning_sessions)

