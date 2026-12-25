"""Persistence, portable format and websocket contracts for thermostat alignment."""

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeHass
from custom_components.velair import api
from custom_components.velair.models import normalize_schedule_data, serialize_schedule_data
from custom_components.velair.storage import convert_portable_temperature_data


class StepAlignmentPersistenceTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.entity = "climate.room"
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(
            state="heat", attributes={"min_temp": 44.6, "max_temp": 95, "target_temp_step": .5}
        )
        self.data = normalize_schedule_data({}, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.runtime = {
            "entry": SimpleNamespace(options={}, data={}),
            "scheduler": SimpleNamespace(async_update_zone_target_temp_step_alignment=AsyncMock()),
            "storage": SimpleNamespace(
                data=self.data, effective_temperature_unit="°F", _hass=self.hass,
                temperature_migration_required=False,
            ),
        }

    def test_only_zero_needs_new_portable_version_and_import_uses_incoming_grid(self):
        self.zone["schedule"]["monday"] = [
            {"action": "set_temperature", "start": "06:00", "temperature": 68}
        ]
        legacy = api._build_export_payload(self.runtime, ["zones"])
        self.assertEqual(legacy["model_version"], 33)
        self.zone["target_temp_step_alignment"] = "zero"
        stored = normalize_schedule_data(serialize_schedule_data(self.data), [self.entity])
        self.assertEqual(stored["zones"][self.entity]["target_temp_step_alignment"], "zero")
        payload = api._build_export_payload(self.runtime, ["zones"])
        self.assertEqual(payload["model_version"], 35)
        self.assertEqual(api._build_export_payload(self.runtime, ["settings"])["model_version"], 33)
        old = api._build_import_data(self.runtime, legacy, ["zones"])["zones"][self.entity]
        self.assertNotIn("target_temp_step_alignment", old)
        self.assertEqual(old["schedule"]["monday"][0]["temperature"], 68.1)
        del self.zone["target_temp_step_alignment"]
        new = api._build_import_data(self.runtime, payload, ["zones"])["zones"][self.entity]
        self.assertEqual(new["target_temp_step_alignment"], "zero")
        self.assertEqual(new["schedule"]["monday"][0]["temperature"], 68)
        payload["model_version"] = 34
        with self.assertRaisesRegex(ValueError, "model 35"):
            api._build_import_data(self.runtime, payload, ["zones"])

    def test_invalid_values_rejected_before_conversion(self):
        payload = api._build_export_payload(self.runtime, ["zones"])
        payload["model_version"] = 35
        for value in ("auto", None, {}, [], 0, False):
            payload["sections"]["zones"][self.entity]["target_temp_step_alignment"] = value
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "alignment"):
                api._build_import_data(self.runtime, payload, ["zones"])

    def test_migration_uses_one_alignment_for_templates_profiles_and_overrides(self):
        del self.hass.states[self.entity].attributes["target_temp_step"]
        zone = {
            "target_temp_step_alignment": "zero",
            "target_temp_step_override": .5 / 1.8,
            "override": {"temperature": 20},
            "schedule": {"monday": [{"target_temp_low": 20, "target_temp_high": 25}]},
        }
        source = {
            "zones": {self.entity: zone},
            "profiles": [{"zones": {self.entity: {"schedule": deepcopy(zone["schedule"])}}}],
            "templates": [{"blocks": [{"temperature": 20}]}],
        }
        result = convert_portable_temperature_data(source, "°C", "°F", self.hass)
        self.assertEqual(result["templates"][0]["blocks"][0]["temperature"], 68)
        self.assertEqual(result["zones"][self.entity]["override"]["temperature"], 68)
        for zones in (result["zones"], result["profiles"][0]["zones"]):
            self.assertEqual(zones[self.entity]["schedule"]["monday"][0],
                             {"target_temp_low": 68, "target_temp_high": 77})
        partial = convert_portable_temperature_data(
            {"profiles": source["profiles"]}, "°C", "°F", self.hass, current_zones=result["zones"]
        )
        self.assertEqual(partial["profiles"], result["profiles"])
        self.assertNotIn("zones", partial)

    async def test_revision_and_entity_forwarded_and_migration_blocks_write(self):
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 1, "type": "velair/update_zone_target_temp_step_alignment",
               "entity_id": self.entity, "target_temp_step_alignment": "zero", "expected_revision": 9}
        save = self.runtime["scheduler"].async_update_zone_target_temp_step_alignment
        with patch.object(api, "_get_runtime", return_value=self.runtime), \
                patch.object(api, "_build_schedule_response", return_value={"saved": True}):
            await api.ws_update_zone_target_temp_step_alignment(self.hass, connection, msg)
            connection.send_result.assert_called_once_with(1, {"saved": True})
            self.runtime["storage"].temperature_migration_required = True
            await api.ws_update_zone_target_temp_step_alignment(self.hass, connection, msg)
            connection.send_error.assert_called_once()
            save.assert_awaited_once_with(self.entity, "zero", 9)
