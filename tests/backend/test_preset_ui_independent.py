"""Independent preset UI contract QA; scenarios recorded before source inspection.

Original scenarios: each future source owns its identity; equal temperatures do
not identify presets; renamed resources are fresh; old inline blocks remain
unlabelled; heat/cool/range/Off/options preserve action semantics; Return uses
destination provenance even when Away pauses; reads do not persist or deliver.
"""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import (FakeClimateManager, FakeHass, NOW, VelairScheduler,
                      empty_week_schedule, normalize_schedule_data, scheduler_module)
from custom_components.velair.api import _serialize_effective_event
from custom_components.velair.models import serialize_schedule_data


class PresetUiIndependentTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.entity = "climate.qa_room"
        self.now = NOW
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(state="heat", attributes={
            "current_temperature": 18, "temperature": 20, "hvac_modes": ["off", "heat", "cool", "heat_cool"]})
        self.climate = FakeClimateManager()
        self.climate.hvac_modes[self.entity] = ["off", "heat", "cool", "heat_cool"]
        self.climate.temperature_range_support[self.entity] = True
        self.climate.climate_options[self.entity] = {"fan_mode": ["low", "auto"]}
        self.save = AsyncMock()
        self.data = normalize_schedule_data(None, [self.entity])
        self.data["templates"] = []
        self.data["block_presets"] = [
            {"key": key, "name": name, "config": {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}}
            for key, name in (("present", "Current comfort"), ("future", "Arrival comfort"), ("later", "Evening comfort"))]
        self.zone = self.data["zones"][self.entity]
        self.zone["schedule"] = empty_week_schedule()
        self.zone["schedule"]["tuesday"] = [
            {"start": "17:00", "preset_key": "present"},
            {"start": "19:00", "preset_key": "future"},
            {"start": "22:00", "preset_key": "later"}]
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def project(self):
        self.scheduler._prepare_runtime_projection(self.now, configuration=True, refresh_horizon=True)
        return self.read_rows()

    def read_rows(self):
        return [_serialize_effective_event(row) for row in self.scheduler.get_next_effective_events()]

    def assert_identity(self, mapping, key, name):
        self.assertEqual({field: mapping.get(field) for field in ("preset_key", "preset_name")},
                         {"preset_key": key, "preset_name": name})

    def test_equal_temperatures_keep_each_future_block_identity(self):
        row = self.project()[0]
        self.assert_identity(self.scheduler.get_zone_runtime_status(self.entity), "present", "Current comfort")
        self.assert_identity(row, "future", "Arrival comfort")
        self.assertEqual(row["event"]["temperature"], 21)
        self.now += timedelta(hours=2)
        row = self.project()[0]
        self.assert_identity(row, "later", "Evening comfort")
        self.assertEqual(row["event"]["temperature"], 21)

    def test_inline_lookalike_does_not_inherit_active_or_matching_preset(self):
        self.zone["schedule"]["tuesday"][1] = {"start": "19:00", "action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}
        row = self.project()[0]
        self.assertNotIn("preset_key", row)
        self.assertNotIn("preset_name", row)
        self.assertEqual(row["event"]["temperature"], 21)

    async def test_future_rename_is_fresh_without_device_command(self):
        self.assert_identity(self.project()[0], "future", "Arrival comfort")
        self.climate.calls.clear()
        await self.scheduler.async_set_block_preset("Welcome home", self.data["block_presets"][1]["config"],
            "future", expected_revision=self.data["configuration_revision"])
        self.assert_identity(self.read_rows()[0], "future", "Welcome home")
        self.assertEqual(self.climate.calls, [])

    def test_future_action_and_target_shapes_do_not_change_identity(self):
        configs = [
            {"action": "set_temperature", "temperature": 24, "hvac_mode": "cool"},
            {"action": "set_temperature", "target_temp_low": 19, "target_temp_high": 24, "hvac_mode": "heat_cool"},
            {"action": "turn_off"},
            {"action": "set_climate_options", "fan_mode": "low"},
        ]
        for config in configs:
            with self.subTest(config=config):
                self.data["block_presets"][1]["config"] = config
                row = self.project()[0]
                self.assert_identity(row, "future", "Arrival comfort")
                event = row["event"]
                for field, expected in config.items():
                    self.assertEqual(event[field], expected)
                if config["action"] in ("turn_off", "set_climate_options"):
                    self.assertIsNone(event["temperature"])

    def test_runtime_action_explains_off_and_options_without_a_temperature_goal(self):
        # Post-design public contract clarification: target_action is optional.
        for config in ({"action": "turn_off"}, {"action": "set_climate_options", "fan_mode": "low"},
                       {"action": "set_hvac_mode", "hvac_mode": "cool"}):
            with self.subTest(config=config):
                self.data["block_presets"][0]["config"] = config
                self.project()
                runtime = self.scheduler.get_zone_runtime_status(self.entity)
                self.assert_identity(runtime, "present", "Current comfort")
                self.assertEqual(runtime["target_action"], config["action"])
                self.assertIsNone(runtime["target_temperature"])

    def test_explicit_mode_goal_remains_distinct_from_physical_mode(self):
        # Post-inspection defect regression. Original invariant: nominal intent
        # remains distinct from actual device state. Root approved additive
        # target_hvac_mode; the pre-existing hvac_mode field stays physical.
        self.data["block_presets"][0]["config"] = {"action": "set_hvac_mode", "hvac_mode": "cool"}
        self.project()
        runtime = self.scheduler.get_zone_runtime_status(self.entity)
        self.assertEqual(runtime["target_action"], "set_hvac_mode")
        self.assertEqual(runtime["target_hvac_mode"], "cool")
        self.assertEqual(runtime["hvac_mode"], "heat")
        self.assertNotIn("target_hvac_mode", self.scheduler.get_zone_control_status(self.entity))

    def test_profile_full_and_hours_templates_use_future_slot_not_active(self):
        self.data["templates"] = [{"key": "shared", "name": "Shared hours", "blocks": [
            {"slot_id": "a", "start": "17:00", "preset_key": "present"},
            {"slot_id": "b", "start": "19:00", "preset_key": "future"}]}]
        for link in ({"mode": "full", "template_key": "shared"},
                     {"mode": "hours", "template_key": "shared", "bindings": {
                         "a": {"preset_key": "present"}, "b": {"preset_key": "future"}}}):
            with self.subTest(link=link):
                self.data["profiles"] = [{"key": "destination", "name": "Destination", "color": "#336699", "zones": {self.entity: {
                    "behavior": "schedule", "schedule": empty_week_schedule(), "template_links": {"tuesday": link}}}}]
                self.data["global_"].update(active_profile_ids=["destination"], base_profile_ids=["destination"])
                self.assert_identity(self.project()[0], "future", "Arrival comfort")

    def configure_return(self):
        destination_week = empty_week_schedule()
        destination_week["tuesday"] = [{"start": "00:00", "preset_key": "future"}]
        self.data["profiles"] = [
            {"key": "away", "name": "Away", "color": "#336699", "zones": {self.entity: {"behavior": "pause", "action": "turn_off"}}},
            {"key": "home", "name": "Home", "color": "#669933", "zones": {self.entity: {"behavior": "schedule", "schedule": destination_week}}}]
        self.data["global_"].update(active_profile_ids=["away"], base_profile_ids=["away"])
        self.data["planned_return"].update(
            away_target={"kind": "profile", "id": "away"}, away_mode_id=None,
            destination_target={"kind": "profile", "id": "home"}, destination_mode_id=None)
        self.data["planned_return_episode"] = {"state": "away", "origin": "manual", "started_at": self.now.isoformat(),
            "departure_at": self.now.isoformat(), "return_at": (self.now + timedelta(hours=3)).isoformat(),
            "away_target": {"kind": "profile", "id": "away"}, "away_mode_id": None,
            "destination_target": {"kind": "profile", "id": "home"}, "destination_mode_id": None,
            "preparing_entities": []}

    def test_return_arrival_uses_destination_while_away_pauses(self):
        self.configure_return()
        row = self.project()[0]
        self.assertEqual(row["source"], "planned_return")
        self.assert_identity(row, "future", "Arrival comfort")
        zone = self.scheduler.get_planned_return_status()["preparation"]["zones"][0]
        self.assert_identity(zone, "future", "Arrival comfort")
        self.assertEqual(zone["target"]["temperature"], 21)
        self.assertNotIn("preset_key", self.scheduler.get_zone_runtime_status(self.entity))

    async def test_return_suspension_retains_prospective_destination_identity(self):
        self.configure_return()
        self.project()
        await self.scheduler.async_pause_zone(self.entity, pause_id="qa_window")
        row = self.project()[0]
        self.assertEqual(row["phase"], "suspended")
        self.assertIsNone(row["event"])
        self.assert_identity(row, "future", "Arrival comfort")
        zone = self.scheduler.get_planned_return_status()["preparation"]["zones"][0]
        self.assertEqual(zone["state"], "suspended")
        self.assert_identity(zone, "future", "Arrival comfort")

    def test_return_nonthermal_destination_keeps_identity_and_action_without_fake_target(self):
        # Added after approved contract clarification: Return target_action is
        # informational even when adaptive thermal preparation is ineligible.
        self.configure_return()
        for config in ({"action": "turn_off"}, {"action": "set_climate_options", "fan_mode": "low"},
                       {"action": "set_hvac_mode", "hvac_mode": "cool"}):
            with self.subTest(config=config):
                self.data["block_presets"][1]["config"] = config
                row = self.project()[0]
                self.assert_identity(row, "future", "Arrival comfort")
                self.assertEqual(row["event"]["action"], config["action"])
                zone = self.scheduler.get_planned_return_status()["preparation"]["zones"][0]
                self.assert_identity(zone, "future", "Arrival comfort")
                self.assertEqual(zone["target_action"], config["action"])
                self.assertNotIn("temperature", zone.get("target", {}))
                self.assertNotIn("target_temp_low", zone.get("target", {}))
                if config["action"] == "set_hvac_mode":
                    self.assertEqual(zone["target"]["hvac_mode"], "cool")

    def test_preconditioning_projection_keeps_future_block_identity(self):
        self.zone["preconditioning"]["enabled"] = True
        # Only the timing predictor is controlled; real source resolution runs.
        with patch.object(self.scheduler, "_preconditioned_event_details",
                          side_effect=lambda entity, zone, block, target_when: (target_when - timedelta(minutes=40), None)):
            row = self.project()[0]
        self.assert_identity(row, "future", "Arrival comfort")
        self.assertEqual(row["event"]["target_when"], "2026-05-19T19:00:00+00:00")
        self.assertEqual(row["event"]["when"], "2026-05-19T18:20:00+00:00")

    async def test_restart_rebuilds_return_identity_without_persisted_metadata(self):
        self.configure_return()
        self.assert_identity(self.project()[0], "future", "Arrival comfort")
        stored = serialize_schedule_data(self.data)
        self.assertNotIn("preset_name", repr(stored))
        await self.scheduler.async_stop()
        self.data = normalize_schedule_data(deepcopy(stored), [self.entity])
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)
        self.assert_identity(self.project()[0], "future", "Arrival comfort")

    def test_repeated_publication_reads_do_not_save_or_send_commands(self):
        expected = self.project()
        before = deepcopy(self.data)
        self.climate.calls.clear()
        for _ in range(5):
            self.assertEqual(self.read_rows(), expected)
            self.scheduler.get_planned_return_status()
            self.scheduler.get_zone_runtime_status(self.entity)
        self.assertEqual(self.data, before)
        self.save.assert_not_awaited()
        self.assertEqual(self.climate.calls, [])
