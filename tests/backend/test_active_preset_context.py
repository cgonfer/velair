"""Velair library preset provenance on the existing Zone control entity."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import helpers
from . import test_linked_schedule_acceptance as acceptance
from .test_sensor_entities import sensor_module


class ActivePresetControlTest(unittest.IsolatedAsyncioTestCase):
    setUp = acceptance.LinkedScheduleAcceptanceTest.setUp
    save = acceptance.LinkedScheduleAcceptanceTest.save
    link = acceptance.LinkedScheduleAcceptanceTest.link
    profile = acceptance.LinkedScheduleAcceptanceTest.profile

    def attributes(self):
        entry = SimpleNamespace(
            entry_id="entry",
            runtime_data=SimpleNamespace(scheduler=self.scheduler),
        )
        sensor = sensor_module.ZoneControlSensor(entry, "climate.salon")
        self.assertEqual(sensor.native_value, "automatic")
        return sensor.extra_state_attributes

    def assert_preset(self, key, name):
        status = self.scheduler.get_zone_control_status("climate.salon")
        self.assertEqual(status["preset_key"], key)
        self.assertEqual(status["preset_name"], name)
        attributes = self.attributes()
        self.assertEqual(attributes["preset_key"], key)
        self.assertEqual(attributes["preset_name"], name)
        self.assertIsInstance(attributes["preset_key"], str)
        self.assertIsInstance(attributes["preset_name"], str)
        return status

    def assert_no_preset(self):
        status = self.scheduler.get_zone_control_status("climate.salon")
        self.assertNotIn("preset_key", status)
        self.assertNotIn("preset_name", status)

    async def test_default_and_profile_templates_keep_distinct_origins(self):
        self.assert_preset("usual", "Usual")
        await self.scheduler.async_activate_profile("summer")
        self.assert_preset("summer", "Summer")
        self.assertEqual(self.scheduler.get_zone_control_status("climate.salon")["profile_id"], "summer")
        await self.scheduler.async_activate_profile(None)
        self.assert_preset("usual", "Usual")

    async def test_inheriting_profile_uses_default_preset(self):
        profile = self.profile("inherit")
        profile["zones"]["climate.salon"] = {"behavior": "normal"}
        await self.scheduler.async_set_profile(profile)
        await self.scheduler.async_activate_profile("inherit")
        self.assertEqual(self.assert_preset("usual", "Usual")["schedule_source"], "default")

    async def test_full_template_links_keep_preset_origin(self):
        self.data["templates"][0]["blocks"][0] = {
            "slot_id": "morning", "start": "07:00", "preset_key": "usual",
        }
        self.data["zones"]["climate.salon"]["template_links"]["tuesday"] = {
            "template_key": "workday", "mode": "full",
        }
        self.scheduler._prepare_runtime_projection(helpers.NOW, configuration=True)
        self.assert_preset("usual", "Usual")

    async def test_inline_lookalike_does_not_inherit_library_identity(self):
        zone = self.data["zones"]["climate.salon"]
        zone["template_links"] = {}
        zone["schedule"]["tuesday"] = [
            {"start": "07:00", **self.data["block_presets"][0]["config"]},
        ]
        self.scheduler._hass.states["climate.salon"].attributes["preset_mode"] = "usual"
        self.scheduler._prepare_runtime_projection(helpers.NOW, configuration=True)
        self.assert_no_preset()
        self.assertNotIn("preset_key", self.attributes())
        self.assertNotIn("preset_mode", self.attributes())

    async def test_same_temperature_transition_changes_identity(self):
        self.data["block_presets"].append({
            "key": "eco", "name": "Eco", "config": deepcopy(self.data["block_presets"][0]["config"]),
        })
        zone = self.data["zones"]["climate.salon"]
        zone["template_links"] = {}
        zone["schedule"]["tuesday"] = [
            {"start": "07:00", "preset_key": "usual"},
            {"start": "19:00", "preset_key": "eco"},
        ]
        self.scheduler._prepare_runtime_projection(helpers.NOW, configuration=True)
        self.assert_preset("usual", "Usual")
        later = helpers.NOW + timedelta(hours=2)
        with patch("custom_components.velair.scheduler.dt_util.now", return_value=later):
            self.scheduler._prepare_runtime_projection(later)
            self.assert_preset("eco", "Eco")

    async def test_day_carryover_and_restart_use_reference(self):
        zone = self.data["zones"]["climate.salon"]
        zone["template_links"] = {}
        zone["schedule"]["tuesday"] = [{"start": "23:00", "preset_key": "usual"}]
        later = helpers.NOW + timedelta(hours=8)
        with patch("custom_components.velair.scheduler.dt_util.now", return_value=later):
            self.scheduler._prepare_runtime_projection(later, configuration=True)
            self.assert_preset("usual", "Usual")
            self.scheduler = helpers.VelairScheduler(
                self.scheduler._hass, self.data, self.climate, self.save,
            )
            self.assert_preset("usual", "Usual")

    async def test_off_preset_is_present(self):
        self.data["block_presets"][0]["config"] = {"action": "turn_off"}
        self.scheduler._prepare_runtime_projection(helpers.NOW, configuration=True)
        self.assert_preset("usual", "Usual")

    async def test_rename_keeps_key_without_commands_and_reads_are_stable(self):
        self.assert_preset("usual", "Usual")
        self.climate.calls.clear()
        await self.scheduler.async_set_block_preset(
            "Everyday comfort", self.data["block_presets"][0]["config"],
            "usual", expected_revision=self.data["configuration_revision"],
        )
        self.assert_preset("usual", "Everyday comfort")
        self.assertEqual(self.climate.calls, [])
        original_data, saves = deepcopy(self.data), self.saves
        original = self.attributes()
        with patch.object(self.scheduler, "_resolved_resource_week", side_effect=AssertionError("read resolved a week")), \
             patch.object(self.scheduler, "get_configuration_resources", side_effect=AssertionError("read copied all resources")):
            for _ in range(10):
                self.assertEqual(self.attributes(), original)
        self.assertEqual(self.data, original_data)
        self.assertEqual(self.saves, saves)
        self.assertEqual(set(original) - {"runtime_state", "schedule_source"}, {"preset_key", "preset_name"})

    async def test_boost_pause_and_stop_clear_identity_until_resumed(self):
        self.assert_preset("usual", "Usual")
        self.climate.snapshots["climate.salon"] = {"hvac_mode": "heat", "temperature": 20}
        await self.scheduler.async_set_zone_boost("climate.salon", 24, (helpers.NOW + timedelta(hours=1)).isoformat(), hvac_mode="heat")
        self.assert_no_preset()
        await self.scheduler.async_cancel_zone_boost("climate.salon")
        self.assert_preset("usual", "Usual")
        await self.scheduler.async_pause_zone("climate.salon", pause_id="window")
        self.assert_no_preset()
        await self.scheduler.async_resume_zone("climate.salon", pause_id="window")
        self.assert_preset("usual", "Usual")
        await self.scheduler.async_set_mode(helpers.MODE_PAUSED)
        self.assert_no_preset()
        await self.scheduler.async_set_mode(helpers.MODE_AUTO)
        self.assert_preset("usual", "Usual")

    async def test_manual_control_and_disabled_zone_clear_identity(self):
        self.climate.snapshots["climate.salon"] = {"hvac_mode": "heat", "temperature": 20}
        await self.scheduler.async_enter_manual_adjustment("climate.salon")
        self.assertEqual(self.scheduler.get_zone_control_status("climate.salon")["control_mode"], "manual")
        self.assert_no_preset()
        await self.scheduler.async_resume_automatic_control("climate.salon")
        self.assert_preset("usual", "Usual")
        self.data["zones"]["climate.salon"]["enabled"] = False
        self.scheduler._prepare_runtime_projection(helpers.NOW, configuration=True)
        self.assert_no_preset()
