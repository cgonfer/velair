"""Step alignment through zone configuration and delivery."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeHass, NOW, VelairScheduler, normalize_schedule_data
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.scheduler import dt_util


class StepAlignmentConfigurationTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.object(dt_util, "now", return_value=NOW))
        self.hass = FakeHass()
        self.hass.config.units = SimpleNamespace(temperature_unit="°F")
        self.entity = "climate.room"
        self.attrs = {
            "min_temp": 44.6, "max_temp": 95, "target_temp_step": .5,
            "hvac_modes": ["heat", "cool", "off"], "supported_features": 1,
            "current_temperature": 65, "temperature": 64,
        }
        self.hass.states[self.entity] = SimpleNamespace(state="heat", attributes=self.attrs)
        self.data = normalize_schedule_data(None, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.zone["target_temp_step_override"] = 1
        self.scheduler = VelairScheduler(self.hass, self.data, ClimateManager(self.hass), AsyncMock())
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def test_reported_ecobee_targets_and_converted_celsius_step(self):
        normalize = self.scheduler.normalize_target_temperature
        self.assertEqual(normalize(self.entity, 68), 68.1)
        await self.scheduler.async_update_zone_target_temp_step_alignment(self.entity, "zero", 0)
        for value in (45, 55, 60, 62, 64, 64.5, 66, 67, 68, 69, 80, 85, 95):
            self.assertEqual(normalize(self.entity, value), value)
        await self.scheduler.async_update_zone_target_temp_step_alignment(self.entity, "minimum", 1)
        self.attrs["target_temp_step"] = .9
        self.assertEqual(normalize(self.entity, 68), 68)
        self.assertEqual(self.zone["target_temp_step_override"], 1)

    async def test_first_floor_alignment_preserves_second_floor_whole_degree_targets(self):
        other = "climate.second_floor"
        self.hass.states[other] = deepcopy(self.hass.states[self.entity])
        self.data["zones"][other] = deepcopy(self.zone)
        for zone in self.data["zones"].values():
            zone["schedule"]["tuesday"] = [
                {"start": start, "action": "set_temperature", "temperature": target}
                for start, target in (("00:00", 64), ("20:00", 62), ("22:00", 67))
            ]
        original = deepcopy(self.data["zones"][other])
        await self.scheduler.async_update_zone_target_temp_step_alignment(self.entity, "zero", 0)
        self.assertEqual(self.data["zones"][other], original)
        self.assertFalse(any(
            domain == "climate" and payload["entity_id"] == other
            for domain, _, payload, _ in self.hass.services.calls
        ))

    async def test_alignment_during_profile_pause_updates_default_without_delivery(self):
        self.zone["schedule"]["tuesday"] = [
            {"start": "00:00", "action": "set_temperature", "temperature": 64.1},
        ]
        self.data["profiles"] = [{
            "key": "away", "name": "Away", "color": "#123456",
            "zones": {self.entity: {"behavior": "pause", "action": "none"}},
        }]
        await self.scheduler.async_activate_profile("away")
        self.hass.services.calls.clear()
        await self.scheduler.async_update_zone_target_temp_step_alignment(
            self.entity, "zero", self.data["configuration_revision"],
        )
        self.assertEqual(self.zone["schedule"]["tuesday"][0]["temperature"], 64)
        self.assertFalse(any(domain == "climate" for domain, *_ in self.hass.services.calls))

    async def test_inactive_profile_targets_are_realigned_and_boost_blocks_changes(self):
        schedule = deepcopy(self.zone["schedule"])
        schedule["sunday"] = [{
            "action": "set_temperature", "start": "12:00", "temperature": 64.6, "hvac_mode": "cool",
        }]
        self.data["profiles"] = [{
            "key": "away", "name": "Away", "color": "#123456",
            "zones": {self.entity: {"behavior": "schedule", "schedule": schedule}},
        }]
        update = self.scheduler.async_update_zone_target_temp_step_alignment
        await update(self.entity, "zero", 0)
        saved = self.data["profiles"][0]["zones"][self.entity]["schedule"]
        self.assertEqual(saved["sunday"][0]["temperature"], 64.5)
        await self.scheduler.async_set_zone_boost(
            self.entity, 68, (NOW + timedelta(minutes=45)).isoformat(), "heat"
        )
        self.assertEqual(self.zone["override"]["temperature"], 68)
        with self.assertRaisesRegex(ValueError, "Boost"):
            await update(self.entity, "minimum", self.data["configuration_revision"])
        self.assertEqual(self.zone["target_temp_step_alignment"], "zero")
        self.assertEqual(self.zone["override"]["temperature"], 68)

    async def test_mixed_days_and_local_hour_bindings_preserve_shared_resources(self):
        target = {"action": "set_temperature", "temperature": 68.1}
        self.data["block_presets"] = [{"key": "warm", "name": "Warm", "config": target.copy()}]
        self.data["templates"] = [{"key": "day", "name": "Day", "blocks": [
            {"slot_id": "morning", "start": "06:00", **target},
        ]}]
        self.zone["schedule"]["monday"] = [
            {"start": "06:00", "preset_key": "warm"}, {"start": "09:00", **target},
        ]
        self.zone["template_links"] = {
            "sunday": {"template_key": "day", "mode": "hours", "bindings": {"morning": target.copy()}},
        }
        await self.scheduler.async_update_zone_target_temp_step_alignment(self.entity, "zero", 0)
        monday = self.zone["schedule"]["monday"]
        self.assertEqual(monday[0], {"start": "06:00", "preset_key": "warm"})
        self.assertEqual(monday[1]["temperature"], 68)
        self.assertEqual(self.zone["template_links"]["sunday"]["bindings"]["morning"]["temperature"], 68)
        self.assertEqual(self.data["block_presets"][0]["config"], target)
        self.assertEqual(self.data["templates"][0]["blocks"][0]["temperature"], 68.1)
