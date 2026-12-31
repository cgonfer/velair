"""Informational preset origins for current and future frontend targets."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import (
    FakeClimateManager, FakeHass, NOW, VelairScheduler, empty_week_schedule,
    normalize_schedule_data,
)
from custom_components.velair.api import _serialize_effective_event
from custom_components.velair.models import default_planned_return


class PresetUiContractsTest(unittest.IsolatedAsyncioTestCase):
    entity = "climate.salon"

    async def asyncSetUp(self):
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(
            state="heat", attributes={"current_temperature": 20, "temperature": 21},
        )
        self.climate = FakeClimateManager()
        self.climate.snapshots[self.entity] = {"state": "heat", "hvac_mode": "heat", "temperature": 21}
        self.climate.climate_options[self.entity] = {"fan_mode": ["low"]}
        self.save = AsyncMock()
        week = empty_week_schedule()
        week["tuesday"] = [
            {"start": "17:00", "preset_key": "warm"},
            {"start": "19:00", "preset_key": "evening"},
        ]
        config = {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}
        self.data = normalize_schedule_data({
            "zones": {self.entity: {"enabled": True, "schedule": week}},
            "block_presets": [
                {"key": "warm", "name": "Warm", "config": config},
                {"key": "evening", "name": "Evening", "config": config},
                {"key": "off", "name": "Away", "config": {"action": "turn_off"}},
                {"key": "mode", "name": "Ventilation", "config": {"action": "set_hvac_mode", "hvac_mode": "heat"}},
                {"key": "options", "name": "Quiet", "config": {"action": "set_climate_options", "fan_mode": "low"}},
            ],
        }, [self.entity])
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def prepare(self):
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)

    def next_row(self):
        return next(row for row in self.scheduler.get_next_effective_events()
                    if row["entity_id"] == self.entity)

    def preparation_row(self):
        return next(row for row in self.scheduler._planned_return.status()["preparation"]["zones"]
                    if row["entity_id"] == self.entity)

    async def configure_return(self, *, destination="default", inline=False, preset="evening"):
        await self.scheduler.async_set_profile({
            "key": "away", "name": "Away", "zones": {
                self.entity: {"behavior": "pause", "action": "turn_off"},
            },
        }, expected_revision=self.data["configuration_revision"])
        if destination != "default":
            week = empty_week_schedule()
            week["tuesday"] = [{"start": "19:00", **(
                {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}
                if inline else {"preset_key": preset})}]
            await self.scheduler.async_set_profile({
                "key": destination, "name": "Destination", "zones": {
                    self.entity: {"behavior": "schedule", "schedule": week},
                },
            }, expected_revision=self.data["configuration_revision"])
        self.data["zones"][self.entity]["preconditioning"]["enabled"] = True
        config = default_planned_return()
        config.update(enabled=False, occupancy_entity_ids=[],
                      away_target={"kind": "profile", "id": "away"},
                      destination_target=({"kind": "default"} if destination == "default"
                                          else {"kind": "profile", "id": destination}))
        config.pop("away_mode_id", None)
        config.pop("destination_mode_id", None)
        await self.scheduler.async_update_planned_return(config)
        await self.scheduler.async_start_planned_return(
            (NOW + timedelta(hours=2)).isoformat(), apply_away_now=True,
        )
        self.prepare()

    async def test_future_same_temperature_uses_its_own_reference(self):
        current = self.scheduler.get_zone_runtime_status(self.entity)
        self.assertEqual(current["preset_key"], "warm")
        row = self.next_row()
        self.assertEqual(row["preset_key"], "evening")
        self.assertEqual(row["preset_name"], "Evening")
        self.assertEqual(row["event"].temperature, current["target_temperature"])

    async def test_inline_future_has_no_library_identity(self):
        self.data["zones"][self.entity]["schedule"]["tuesday"][1] = {
            "start": "19:00", "action": "set_temperature", "temperature": 21, "hvac_mode": "heat",
        }
        self.prepare()
        row = self.next_row()
        self.assertNotIn("preset_key", row)
        self.assertNotIn("preset_name", row)

    async def test_serialized_row_retains_identity_outside_delivery_event(self):
        row = self.next_row()
        payload = _serialize_effective_event(row)
        self.assertEqual(payload["preset_key"], "evening")
        self.assertEqual(payload["preset_name"], "Evening")
        self.assertNotIn("preset_key", payload["event"])
        self.assertFalse(hasattr(row["event"], "preset_key"))

    async def test_rename_refreshes_future_metadata_without_commands(self):
        self.assertEqual(self.next_row()["preset_name"], "Evening")
        self.climate.calls.clear()
        await self.scheduler.async_set_block_preset(
            "Evening comfort", self.data["block_presets"][1]["config"], "evening",
            expected_revision=self.data["configuration_revision"],
        )
        self.assertEqual(self.next_row()["preset_name"], "Evening comfort")
        self.assertEqual(self.climate.calls, [])

    async def test_runtime_exposes_action_for_thermal_off_and_options_targets(self):
        for key, action in (("warm", "set_temperature"), ("off", "turn_off"),
                            ("options", "set_climate_options")):
            with self.subTest(key=key):
                self.data["zones"][self.entity]["schedule"]["tuesday"] = [
                    {"start": "17:00", "preset_key": key},
                ]
                self.prepare()
                runtime = self.scheduler.get_zone_runtime_status(self.entity)
                self.assertEqual(runtime["preset_key"], key)
                self.assertEqual(runtime["target_action"], action)
                self.assertNotIn("target_action", self.scheduler.get_zone_control_status(self.entity))

    async def test_default_return_preparation_identifies_future_destination_before_start(self):
        await self.configure_return()
        self.assertNotIn("preset_key", self.scheduler.get_zone_control_status(self.entity))
        row = self.preparation_row()
        self.assertEqual(row["preset_key"], "evening")
        self.assertEqual(row["preset_name"], "Evening")
        self.assertEqual(self.next_row()["preset_key"], "evening")

    async def test_profile_return_preparation_uses_destination_profile_metadata(self):
        await self.configure_return(destination="destination")
        self.assertEqual(self.scheduler.effective_zone_profiles[self.entity], "away")
        self.assertEqual(self.preparation_row()["preset_key"], "evening")
        self.assertEqual(self.next_row()["preset_key"], "evening")

    async def test_inline_return_destination_has_no_preset(self):
        await self.configure_return(destination="destination", inline=True)
        for row in (self.preparation_row(), self.next_row()):
            self.assertNotIn("preset_key", row)
            self.assertNotIn("preset_name", row)

    async def test_return_rename_invalidates_prepared_row_name_only(self):
        await self.configure_return(destination="destination")
        original_target = deepcopy(self.preparation_row()["target"])
        self.assertEqual(self.preparation_row()["preset_name"], "Evening")
        self.climate.calls.clear()
        await self.scheduler.async_set_block_preset(
            "Evening comfort", self.data["block_presets"][1]["config"], "evening",
            expected_revision=self.data["configuration_revision"],
        )
        self.assertEqual(self.preparation_row()["preset_name"], "Evening comfort")
        self.assertEqual(self.preparation_row()["target"], original_target)
        self.assertEqual(self.climate.calls, [])

    async def test_return_nonthermal_destination_exposes_own_action_without_temperature(self):
        for key, action in (("off", "turn_off"), ("mode", "set_hvac_mode"),
                            ("options", "set_climate_options")):
            with self.subTest(key=key):
                await self.configure_return(destination="destination", preset=key)
                row = self.preparation_row()
                self.assertEqual(row["target_action"], action)
                self.assertEqual(row["preset_key"], key)
                self.assertNotIn("temperature", row.get("target", {}))
                if key == "mode":
                    self.assertEqual(row["target"]["hvac_mode"], "heat")
                await self.scheduler.async_cancel_planned_return()

    async def test_suspended_return_retains_prospective_destination_identity(self):
        await self.configure_return(destination="destination")
        await self.scheduler.async_pause_zone(self.entity, pause_id="window")
        row = self.next_row()
        self.assertEqual(row["phase"], "suspended")
        self.assertIsNone(row["event"])
        self.assertEqual(row["preset_key"], "evening")
        self.assertEqual(self.preparation_row()["preset_key"], "evening")
        self.assertNotIn("preset_key", self.scheduler.get_zone_control_status(self.entity))

    async def test_provenance_reads_do_not_materialize_or_persist_configuration(self):
        await self.configure_return(destination="destination")
        before, saves = deepcopy(self.data), self.save.await_count
        with patch.object(self.scheduler, "_resolved_resource_week", side_effect=AssertionError("reader materialized resources")):
            for _ in range(5):
                self.assertEqual(self.next_row()["preset_key"], "evening")
                self.assertEqual(self.preparation_row()["preset_key"], "evening")
        self.assertEqual(self.data, before)
        self.assertEqual(self.save.await_count, saves)
