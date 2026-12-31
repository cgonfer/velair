"""Requirements-first QA for the Zone control library-preset context.

Scenarios were recorded with the primary agent before implementation inspection.
Expected identities below are fixture literals, never production-derived values.
"""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import (
    FakeClimateManager, FakeHass, NOW, VelairScheduler,
    empty_week_schedule, normalize_schedule_data, scheduler_module,
)
from .test_sensor_entities import sensor_module
from custom_components.velair.execution import ExecutionAuthority
from custom_components.velair.models import default_planned_return


class ActivePresetIndependentTest(unittest.IsolatedAsyncioTestCase):
    """Exercise public sensor attributes through real scheduling transitions."""

    def setUp(self):
        self.entity = "climate.study"
        self.now = NOW
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(
            state="heat", attributes={"temperature": 20, "current_temperature": 18,
                                       "preset_mode": "native_eco"})
        self.climate = FakeClimateManager()
        self.climate.snapshots[self.entity] = {"hvac_mode": "heat", "temperature": 20}
        self.save = AsyncMock()
        self.data = normalize_schedule_data(None, [self.entity])
        self.data["templates"] = []
        self.data["block_presets"] = [
            {"key": "warm", "name": "Evening warmth", "config": {
                "action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}},
            {"key": "cool", "name": "Summer rest", "config": {
                "action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}},
            {"key": "off", "name": "All off", "config": {"action": "turn_off"}},
        ]
        self.zone = self.data["zones"][self.entity]
        self.zone["schedule"] = empty_week_schedule()
        self.zone["schedule"]["tuesday"] = [{"start": "17:00", "preset_key": "warm"}]
        self.data = normalize_schedule_data(self.data, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.new_scheduler()

    def new_scheduler(self):
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)
        self.entry = SimpleNamespace(entry_id="qa_entry", data={"climate_entities": [self.entity]},
                                     options={}, runtime_data=SimpleNamespace(scheduler=self.scheduler))

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def attributes(self):
        # Raw fixture edits must enter the configuration-publication boundary.
        self.scheduler._prepare_runtime_projection(self.now, configuration=True)
        sensor = sensor_module.ZoneControlSensor(self.entry, self.entity)
        return sensor.native_value, sensor.extra_state_attributes or {}

    def assert_preset(self, key, name, mode="automatic"):
        state, attrs = self.attributes()
        self.assertEqual(state, mode)
        self.assertEqual({k: v for k, v in attrs.items() if k.startswith("preset")},
                         {"preset_key": key, "preset_name": name})

    def assert_no_preset(self, mode="automatic"):
        state, attrs = self.attributes()
        self.assertEqual(state, mode)
        self.assertNotIn("preset_key", attrs)
        self.assertNotIn("preset_name", attrs)

    async def test_default_heat_cool_and_off_reference_keep_sensor_identity(self):
        before = sensor_module.ZoneControlSensor(self.entry, self.entity)
        self.assertEqual(before._attr_unique_id, "qa_entry_climate_study_control")
        self.assertEqual(before._attr_options, ["automatic", "manual", "external"])
        for key, name in (("warm", "Evening warmth"), ("cool", "Summer rest"), ("off", "All off")):
            with self.subTest(key=key):
                self.zone["schedule"]["tuesday"][0]["preset_key"] = key
                await self.scheduler.async_apply_current_schedule()
                self.assert_preset(key, name)

    async def test_inline_equal_temperature_and_native_preset_never_infer_identity(self):
        self.assert_preset("warm", "Evening warmth")
        self.zone["schedule"]["tuesday"] = [{"start": "17:00", "action": "set_temperature",
                                                "temperature": 21, "hvac_mode": "heat"}]
        self.assert_no_preset()
        self.zone["schedule"]["tuesday"] = []
        self.assert_no_preset()

    async def test_rename_keeps_key_and_publishes_latest_name(self):
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_set_block_preset(
            "Cosy evening", {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"},
            "warm", expected_revision=self.data["configuration_revision"])
        self.assert_preset("warm", "Cosy evening")

    async def test_day_carryover_and_restart_derive_reference(self):
        self.zone["schedule"]["tuesday"] = [{"start": "23:30", "preset_key": "cool"}]
        self.zone["schedule"]["wednesday"] = [{"start": "08:00", "action": "turn_off"}]
        self.now = NOW + timedelta(hours=12)  # Wednesday 06:00, before today's block.
        self.assert_preset("cool", "Summer rest")
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(deepcopy(self.data), [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.new_scheduler()
        self.assert_preset("cool", "Summer rest")
        self.now += timedelta(hours=2)
        self.assert_no_preset()

    async def test_profile_full_and_hours_templates_and_default_inheritance(self):
        self.data["templates"] = [{"key": "daily", "name": "Daily", "blocks": [
            {"slot_id": "arrival", "start": "17:00", "preset_key": "cool"}]}]
        for link in ({"mode": "full", "template_key": "daily"},
                     {"mode": "hours", "template_key": "daily", "bindings": {
                         "arrival": {"preset_key": "cool"}}}):
            with self.subTest(link=link):
                profile = {"key": "summer", "name": "Summer", "zones": {self.entity: {
                    "behavior": "schedule", "schedule": empty_week_schedule(),
                    "template_links": {"tuesday": link}}}}
                await self.scheduler.async_set_profile(
                    profile, expected_revision=self.data["configuration_revision"])
                await self.scheduler.async_activate_profile("summer")
                self.assert_preset("cool", "Summer rest")
                await self.scheduler.async_activate_profile(None)
                self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_set_profile({"key": "inherit", "name": "Inherit", "zones": {
            self.entity: {"behavior": "normal"}}})
        await self.scheduler.async_activate_profile("inherit")
        self.assert_preset("warm", "Evening warmth")

    async def test_boost_pause_stop_disable_and_resume_remove_stale_identity(self):
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_set_zone_boost(
            self.entity, 25, (self.now + timedelta(hours=1)).isoformat(), hvac_mode="heat")
        self.assert_no_preset()
        await self.scheduler.async_cancel_zone_boost(self.entity)
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_pause_zone(self.entity, pause_id="qa_window")
        self.assert_no_preset()
        await self.scheduler.async_resume_zone(self.entity, pause_id="qa_window")
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_set_mode("paused")
        self.assert_no_preset()
        await self.scheduler.async_set_mode("auto", apply_current_schedule=True)
        self.assert_preset("warm", "Evening warmth")
        self.zone["enabled"] = False
        self.assert_no_preset()
        self.zone["enabled"] = True
        self.assert_preset("warm", "Evening warmth")

    async def test_manual_and_external_owners_never_expose_local_preset(self):
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_enter_manual_adjustment(self.entity)
        await self.scheduler.async_set_temperature(self.entity, 23, hvac_mode="heat")
        self.assert_no_preset("manual")
        await self.scheduler.async_resume_automatic_control(self.entity)
        self.assert_preset("warm", "Evening warmth")
        self.zone["execution"] = {"type": "external", "provider": "qa"}
        self.scheduler._execution_authority = ExecutionAuthority(self.data)
        self.assert_no_preset("external")
        del self.zone["execution"]
        self.assert_preset("warm", "Evening warmth")

    def preparation(self, mode, assist):
        future_key = "warm" if mode == "heat" else "cool"
        previous_key = "cool" if mode == "heat" else "warm"
        self.hass.states[self.entity].state = mode
        current = 18 if mode == "heat" else 27
        self.hass.states[self.entity].attributes["current_temperature"] = current
        self.hass.states["sensor.qa_room"] = SimpleNamespace(
            state=str(current), attributes={"unit_of_measurement": "°C"})
        self.zone["schedule"]["tuesday"] = [
            {"start": "17:00", "preset_key": previous_key},
            {"start": "19:00", "preset_key": future_key}]
        self.zone["preconditioning"].update(
            enabled=True, max_lead_minutes=180, minimum_delta_temperature=.1,
            fallback_minutes_per_degree=20.0, room_temperature_entity_id="sensor.qa_room",
            room_sensor_assist_enabled=assist, room_sensor_assist_max_delta=2.0)
        self.scheduler._prepare_runtime_projection(self.now, configuration=True)
        event = self.scheduler.calculate_next_event(self.now)
        self.assertIsNotNone(event.target_when)
        return event

    async def test_future_preconditioning_and_completed_context_preserve_origin(self):
        event = self.preparation("heat", False)
        await self.scheduler._async_apply_event(event, applied_at=self.now)
        self.assert_preset("warm", "Evening warmth")
        self.now += timedelta(minutes=5)
        self.hass.states[self.entity].attributes["current_temperature"] = 21
        self.hass.states["sensor.qa_room"].state = "21"
        await self.scheduler._async_observe_preconditioning_temperature(self.entity, self.now, 21)
        self.assertNotIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(deepcopy(self.data), [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.new_scheduler()
        await self.scheduler.async_start(apply_current_schedule=False)
        self.assert_preset("warm", "Evening warmth")

    async def test_cooling_preconditioning_with_room_assist_preserves_origin(self):
        event = self.preparation("cool", True)
        await self.scheduler._async_apply_event(event, applied_at=self.now)
        self.assertTrue(self.scheduler._room_sensor_assist_states)
        self.assert_preset("cool", "Summer rest")

    async def test_same_context_is_compact_stable_and_does_not_persist_identity(self):
        first = self.attributes()
        before = deepcopy(self.data)
        for _ in range(3):
            self.now += timedelta(minutes=1)
            self.assertEqual(self.attributes(), first)
        self.assertEqual(self.data, before)
        self.assert_preset("warm", "Evening warmth")
        self.assertEqual(set(first[1]), {"runtime_state", "schedule_source", "preset_key", "preset_name"})
        self.save.assert_not_awaited()

    async def test_second_zone_with_native_preset_and_inline_target_remains_optional(self):
        other = "climate.nursery"
        await self.scheduler.async_stop()
        self.data["zones"][other] = deepcopy(self.zone)
        self.data["zones"][other]["schedule"]["tuesday"] = [
            {"start": "17:00", "action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}]
        self.hass.states[other] = SimpleNamespace(
            state="heat", attributes={"temperature": 21, "preset_mode": "warm"})
        self.new_scheduler()
        self.assert_preset("warm", "Evening warmth")
        sensor = sensor_module.ZoneControlSensor(self.entry, other)
        self.assertEqual(sensor.native_value, "automatic")
        self.assertNotIn("preset_key", sensor.extra_state_attributes)
        self.assertNotIn("preset_name", sensor.extra_state_attributes)

    async def test_direct_planned_return_target_never_claims_same_temperature_preset(self):
        self.assert_preset("warm", "Evening warmth")
        direct = scheduler_module.ClimateEvent(
            entity_id=self.entity, when=self.now, temperature=21, hvac_mode="heat",
            weekday="tuesday", start="17:00", target_when=self.now + timedelta(hours=1))
        # Isolate the existing Planned Return target boundary: this direct target
        # has no library origin even though its value/start match the schedule.
        with patch.object(self.scheduler._planned_return, "target", return_value=direct):
            self.assert_no_preset()
        self.assert_preset("warm", "Evening warmth")

    async def test_sensor_update_callback_refreshes_cached_identity_and_removes_it(self):
        # Post-inspection addition: prove the entity refresh path, not only new
        # sensor construction. The HA base write is replaced by a capture sink.
        self.scheduler._prepare_runtime_projection(self.now, configuration=True)
        sensor = sensor_module.ZoneControlSensor(self.entry, self.entity)
        self.assertEqual(sensor.extra_state_attributes["preset_key"], "warm")
        writes = []
        with patch.object(sensor_module.VelairEntity, "_handle_scheduler_update",
                          lambda entity: writes.append(dict(entity.extra_state_attributes)), create=True):
            self.zone["schedule"]["tuesday"][0]["preset_key"] = "cool"
            self.scheduler._prepare_runtime_projection(self.now, configuration=True)
            sensor._handle_scheduler_update()
            self.assertEqual(writes[-1]["preset_key"], "cool")
            self.assertEqual(writes[-1]["preset_name"], "Summer rest")
            self.zone["schedule"]["tuesday"][0] = {
                "start": "17:00", "action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}
            self.scheduler._prepare_runtime_projection(self.now, configuration=True)
            sensor._handle_scheduler_update()
            self.assertNotIn("preset_key", writes[-1])
            self.assertNotIn("preset_name", writes[-1])

    async def configure_return(self, destination, *, away_key="cool", inline=False, pause_away=False):
        """Arrange actual Return preparation with deliberately conflicting origins."""
        def profile(key, block):
            week = empty_week_schedule()
            week["tuesday"] = [block]
            return {"key": key, "name": key, "zones": {self.entity: {
                "behavior": "schedule", "schedule": week}}}

        away = profile("qa_away", {"start": "17:00", "preset_key": away_key})
        if pause_away:
            away["zones"][self.entity] = {"behavior": "pause", "action": "turn_off"}
        await self.scheduler.async_set_profile(
            away,
            expected_revision=self.data["configuration_revision"])
        block = ({"start": "17:00", "action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}
                 if inline else {"start": "17:00", "preset_key": "cool"})
        await self.scheduler.async_set_profile(profile("qa_destination", block),
                                              expected_revision=self.data["configuration_revision"])
        await self.scheduler.async_set_velair_mode({
            "key": "qa_destination_mode", "name": "Destination", "profile_ids": ["qa_destination"]})
        self.zone["preconditioning"]["enabled"] = True
        config = default_planned_return()
        config.update(enabled=False, occupancy_entity_ids=[],
                      away_target={"kind": "profile", "id": "qa_away"},
                      destination_target=destination)
        # Typed targets replace the compatibility aliases in this fixture.
        config.pop("away_mode_id", None)
        config.pop("destination_mode_id", None)
        await self.scheduler.async_update_planned_return(config)
        await self.scheduler.async_start_planned_return(
            (self.now + timedelta(minutes=45)).isoformat(), apply_away_now=True)
        self.scheduler._prepare_runtime_projection(self.now, configuration=True)
        await self.scheduler._planned_return._tick(self.now, self.scheduler._planned_return._generation)
        self.assertIsNotNone(self.scheduler._planned_return.target(self.entity, self.now))

    async def test_return_default_destination_uses_reference_instead_of_away_at_same_start(self):
        # Contract clarification R1 recorded before the Return implementation fix.
        await self.configure_return({"kind": "default"})
        self.assertEqual(self.scheduler.effective_zone_profiles[self.entity], "qa_away")
        self.assert_preset("warm", "Evening warmth")
        await self.scheduler.async_cancel_planned_return()
        self.assert_preset("warm", "Evening warmth")

    async def test_return_profile_and_mode_destination_use_destination_reference(self):
        # R2: Away warm and destination cool intentionally share 17:00.
        self.hass.states[self.entity].state = "cool"
        self.hass.states[self.entity].attributes["current_temperature"] = 27
        for destination in ({"kind": "profile", "id": "qa_destination"},
                            {"kind": "mode", "id": "qa_destination_mode"}):
            with self.subTest(destination=destination):
                await self.configure_return(destination, away_key="warm")
                self.assertEqual(self.scheduler.effective_zone_profiles[self.entity], "qa_away")
                self.assert_preset("cool", "Summer rest")
                await self.scheduler.async_arrive_planned_return()
                self.assert_preset("cool", "Summer rest")

    async def test_return_inline_destination_omits_same_temperature_library_identity(self):
        # R3/R4: an inline destination remains inline during and after Return.
        self.hass.states[self.entity].state = "cool"
        self.hass.states[self.entity].attributes["current_temperature"] = 27
        await self.configure_return({"kind": "profile", "id": "qa_destination"}, inline=True)
        self.assert_no_preset()
        await self.scheduler.async_arrive_planned_return()
        self.assert_no_preset()

    async def test_completed_return_before_arrival_and_restart_keep_destination_origin(self):
        # R5 recorded after review, before inspecting any subsequent change.
        self.hass.states[self.entity].state = "cool"
        self.hass.states[self.entity].attributes["current_temperature"] = 27
        await self.configure_return({"kind": "profile", "id": "qa_destination"}, away_key="warm")
        self.assertIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_preset("cool", "Summer rest")
        self.now += timedelta(minutes=5)
        self.hass.states[self.entity].attributes["current_temperature"] = 24
        await self.scheduler._async_observe_preconditioning_temperature(self.entity, self.now, 24)
        self.assertNotIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_preset("cool", "Summer rest")
        saved = deepcopy(self.data)
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(saved, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.new_scheduler()
        await self.scheduler.async_start(apply_current_schedule=False)
        self.assert_preset("cool", "Summer rest")
        await self.scheduler.async_arrive_planned_return()
        self.assert_preset("cool", "Summer rest")

    async def test_completed_inline_return_never_falls_back_to_away_preset(self):
        # Post-inspection companion R6: equal-valued Away origin stays excluded.
        self.hass.states[self.entity].state = "cool"
        self.hass.states[self.entity].attributes["current_temperature"] = 27
        await self.configure_return({"kind": "profile", "id": "qa_destination"}, inline=True)
        self.assertIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_no_preset()
        self.now += timedelta(minutes=5)
        self.hass.states[self.entity].attributes["current_temperature"] = 24
        await self.scheduler._async_observe_preconditioning_temperature(self.entity, self.now, 24)
        self.assertNotIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_no_preset()

    async def assert_completed_return_with_away_pause(self, destination, mode, goal, key, name, pause):
        self.hass.states[self.entity].state = mode
        self.hass.states[self.entity].attributes["current_temperature"] = 18 if mode == "heat" else 27
        await self.configure_return(destination, pause_away=True)
        self.assertIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_preset(key, name)
        self.now += timedelta(minutes=5)
        self.hass.states[self.entity].attributes["current_temperature"] = goal
        await self.scheduler._async_observe_preconditioning_temperature(self.entity, self.now, goal)
        self.assertNotIn(self.entity, self.scheduler._preconditioning_sessions)
        self.assert_preset(key, name)
        saved = deepcopy(self.data)
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(saved, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.new_scheduler()
        await self.scheduler.async_start(apply_current_schedule=False)
        self.assert_preset(key, name)
        if pause == "zone":
            await self.scheduler.async_pause_zone(self.entity, pause_id="qa_window")
        else:
            await self.scheduler.async_set_mode("paused")
        self.assert_no_preset()

    async def test_completed_default_return_overrides_away_pause_until_explicit_zone_pause(self):
        # R7: recorded product expectation before inspecting this boundary fix.
        await self.assert_completed_return_with_away_pause(
            {"kind": "default"}, "heat", 21, "warm", "Evening warmth", "zone")

    async def test_completed_profile_return_overrides_away_pause_until_global_stop(self):
        await self.assert_completed_return_with_away_pause(
            {"kind": "profile", "id": "qa_destination"}, "cool", 24, "cool", "Summer rest", "global")
