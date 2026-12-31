"""Split-margin inheritance remains a configuration contract, not a snapshot."""
from copy import deepcopy
from types import SimpleNamespace
import math
import unittest
from unittest.mock import AsyncMock, patch

from . import test_room_assist_single_delivery as transport
from . import test_api as api_tests
from custom_components.velair.models import normalize_preconditioning_data, normalize_schedule_data, serialize_schedule_data
from custom_components.velair.room_assist_margin import select_margin

api_module = api_tests.api_module


class SettingsStorageContractTest(unittest.TestCase):
    def test_inheritance_and_explicit_zero_survive_normalization_and_storage(self):
        for value in (None, 0, .5):
            data = normalize_schedule_data(None, ["climate.room"])
            data["zones"]["climate.room"]["preconditioning"].update(
                room_sensor_assist_minimum_margin=1,
                room_sensor_assist_withdrawal_margin=value,
                room_sensor_assist_target_limit_enabled=True,
            )
            restored = normalize_schedule_data(serialize_schedule_data(data), ["climate.room"])
            config = restored["zones"]["climate.room"]["preconditioning"]
            self.assertEqual(config["room_sensor_assist_withdrawal_margin"], value)
            self.assertTrue(config["room_sensor_assist_target_limit_enabled"])
        legacy = normalize_preconditioning_data({"room_sensor_assist_minimum_margin": 1})
        self.assertIsNone(legacy["room_sensor_assist_withdrawal_margin"])
        self.assertFalse(legacy["room_sensor_assist_target_limit_enabled"])

    def payload(self, withdrawal=None, limit=False):
        fixture = api_tests.PortableTemperatureContractTest()
        runtime = fixture._runtime(api_module.CELSIUS)
        runtime["entry"] = SimpleNamespace(options={})
        runtime["storage"].data["zones"]["climate.salon"]["preconditioning"].update(
            room_sensor_assist_minimum_margin=1,
            room_sensor_assist_withdrawal_margin=withdrawal,
            room_sensor_assist_target_limit_enabled=limit,
        )
        return api_module._build_export_payload(runtime, ["zones"])

    def imported(self, payload, unit=None):
        runtime = api_tests.PortableTemperatureContractTest()._runtime(unit or api_module.CELSIUS)
        return api_module._build_import_data(runtime, payload, ["zones"])["zones"]["climate.salon"]["preconditioning"]

    def test_portable_32_converts_deltas_and_keeps_null(self):
        for withdrawal in (None, 0, .5):
            payload = self.payload(withdrawal, True)
            self.assertEqual(payload["model_version"], 33)
            config = self.imported(payload, api_module.FAHRENHEIT)
            self.assertEqual(config["room_sensor_assist_minimum_margin"], 1.8)
            self.assertEqual(config["room_sensor_assist_withdrawal_margin"], None if withdrawal is None else withdrawal * 1.8)
            self.assertTrue(config["room_sensor_assist_target_limit_enabled"])

    def test_old_portable_files_inherit_and_new_features_require_32(self):
        payload = self.payload()
        payload["model_version"] = 31
        config = self.imported(payload)
        self.assertIsNone(config["room_sensor_assist_withdrawal_margin"])
        self.assertFalse(config["room_sensor_assist_target_limit_enabled"])
        for withdrawal, limit in ((0, False), (None, True)):
            payload = self.payload(withdrawal, limit)
            payload["model_version"] = 31
            with self.assertRaisesRegex(ValueError, "model 32"):
                self.imported(payload)

    def test_import_rejects_bad_withdrawal_and_nonboolean_limit(self):
        for value in (-1, 10.1, 3, math.nan, math.inf, "bad"):
            payload = self.payload()
            payload["sections"]["zones"]["climate.salon"]["preconditioning"]["room_sensor_assist_withdrawal_margin"] = value
            with self.assertRaises(ValueError):
                self.imported(payload)
        for value in (0, 1, None, "false"):
            payload = self.payload()
            payload["sections"]["zones"]["climate.salon"]["preconditioning"]["room_sensor_assist_target_limit_enabled"] = value
            with self.assertRaisesRegex(ValueError, "boolean"):
                self.imported(payload)


class SettingsPatchContractTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def config(self):
        return self.data["zones"][self.entity_id]["preconditioning"]

    async def update(self, **fields):
        await self.scheduler.async_update_zone_preconditioning(self.entity_id, fields)

    async def test_old_patches_inherit_until_customized_and_null_restores_inheritance(self):
        self.configure()
        await self.update(room_sensor_assist_minimum_margin=1)
        self.assertIsNone(self.config()["room_sensor_assist_withdrawal_margin"])
        self.assertEqual(select_margin(self.config(), -1, direction="heat")["configured"], 1)
        await self.update(room_sensor_assist_withdrawal_margin=0)
        await self.update(room_sensor_assist_minimum_margin=2)
        self.assertEqual(select_margin(self.config(), -1, direction="heat")["configured"], 0)
        await self.update(room_sensor_assist_withdrawal_margin=None)
        self.assertEqual(select_margin(self.config(), -1, direction="heat")["configured"], 2)
        self.assertIsNone(self.config()["room_sensor_assist_withdrawal_margin"])

    async def test_failed_save_and_invalid_combined_cap_preserve_configuration(self):
        self.configure()
        await self.update(room_sensor_assist_minimum_margin=1, room_sensor_assist_withdrawal_margin=.5)
        before = deepcopy(self.config())
        for fields in ({"room_sensor_assist_withdrawal_margin": 3}, {"room_sensor_assist_max_delta": .1},
                       {"room_sensor_assist_withdrawal_margin": math.nan}, {"room_sensor_assist_target_limit_enabled": "false"}):
            with self.assertRaises(ValueError):
                await self.update(**fields)
            self.assertEqual(self.config(), before)
        with patch.object(self.scheduler, "_async_save_data", new=AsyncMock(side_effect=OSError("disk unavailable"))):
            with self.assertRaises(OSError):
                await self.update(room_sensor_assist_withdrawal_margin=None, room_sensor_assist_target_limit_enabled=True)
        self.assertEqual(self.config(), before)
