"""Equipment shutdown settings remain explicit, portable and illustrative."""
from copy import deepcopy
from types import SimpleNamespace
import unittest

from . import helpers
import voluptuous as vol
from . import test_api as api_tests
from custom_components.velair.models import (
    normalize_preconditioning_data,
    validate_equipment_shutdown_settings,
)
from custom_components.velair.room_assist_preview import (
    equipment_shutdown_timing_example,
    evaluate_sequence,
)
from custom_components.velair.storage import convert_portable_temperature_data


ENABLED = "room_sensor_assist_shutdown_enabled"
MIN_ON = "room_sensor_assist_minimum_on_seconds"
MIN_OFF = "room_sensor_assist_minimum_off_seconds"
api_module = api_tests.api_module


class ShutdownSettingsContractTest(unittest.TestCase):
    def test_old_and_malformed_storage_defaults_do_not_enable_an_actuator(self):
        settings = normalize_preconditioning_data({})
        self.assertIs(settings[ENABLED], False)
        self.assertEqual((settings[MIN_ON], settings[MIN_OFF]), (0, 0))
        for value in (True, None, -1, 86401, 2.5, "3"):
            with self.subTest(value=value):
                settings = normalize_preconditioning_data({ENABLED: "true", MIN_ON: value, MIN_OFF: value})
                self.assertIs(settings[ENABLED], False)
                self.assertEqual((settings[MIN_ON], settings[MIN_OFF]), (0, 0))

    def test_public_schema_and_merged_validation_reject_coercion(self):
        for field in (MIN_ON, MIN_OFF):
            for value in (True, False, None, -1, 86401, 2.5, 3.0, "3", float("nan"), float("inf")):
                with self.subTest(field=field, value=value):
                    with self.assertRaises(vol.Invalid):
                        api_module._equipment_shutdown_seconds(value)
                    with self.assertRaises(ValueError):
                        validate_equipment_shutdown_settings({field: value})
            for value in (0, 1, 86400):
                self.assertEqual(api_module._equipment_shutdown_seconds(value), value)
        for value in (None, 0, 1, "true", "false"):
            with self.subTest(enabled=value):
                with self.assertRaises(vol.Invalid):
                    api_module._equipment_shutdown_enabled(value)
                with self.assertRaises(ValueError):
                    validate_equipment_shutdown_settings({ENABLED: value})
        for deadband in (0, -1, float("nan"), float("inf")):
            with self.subTest(deadband=deadband), self.assertRaises(ValueError):
                validate_equipment_shutdown_settings({ENABLED: True, "room_sensor_assist_deadband": deadband})
        validate_equipment_shutdown_settings({ENABLED: False, "room_sensor_assist_deadband": 0})
        validate_equipment_shutdown_settings({ENABLED: True, "room_sensor_assist_deadband": .1})

    def test_portable_roundtrip_and_conversion_preserve_seconds(self):
        fixture = api_tests.PortableTemperatureContractTest()
        runtime = fixture._runtime(api_module.CELSIUS)
        runtime["entry"] = SimpleNamespace(options={})
        pre = runtime["storage"].data["zones"]["climate.salon"]["preconditioning"]
        pre.update({ENABLED: True, MIN_ON: 120, MIN_OFF: 300})
        payload = api_module._build_export_payload(runtime, ["zones"])
        self.assertEqual(payload["model_version"], 33)
        destination = fixture._runtime(api_module.FAHRENHEIT)
        imported = api_module._build_import_data(destination, payload, ["zones"])
        restored = imported["zones"]["climate.salon"]["preconditioning"]
        self.assertEqual((restored[ENABLED], restored[MIN_ON], restored[MIN_OFF]), (True, 120, 300))
        converted = convert_portable_temperature_data(imported, api_module.FAHRENHEIT, api_module.CELSIUS, None)
        pre = converted["zones"]["climate.salon"]["preconditioning"]
        self.assertEqual((pre[ENABLED], pre[MIN_ON], pre[MIN_OFF]), (True, 120, 300))

    def test_old_payload_cannot_smuggle_new_actuation_or_protection(self):
        fixture = api_tests.PortableTemperatureContractTest()
        runtime = fixture._runtime(api_module.CELSIUS)
        runtime["entry"] = SimpleNamespace(options={})
        payload = api_module._build_export_payload(runtime, ["zones"])
        payload["model_version"] = 32
        for field, value in ((ENABLED, True), (MIN_ON, 1), (MIN_OFF, 1)):
            bad = deepcopy(payload)
            bad["sections"]["zones"]["climate.salon"]["preconditioning"][field] = value
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "model 33"):
                api_module._build_import_data(fixture._runtime(api_module.CELSIUS), bad, ["zones"])
        for field in (ENABLED, MIN_ON, MIN_OFF):
            payload["sections"]["zones"]["climate.salon"]["preconditioning"].pop(field, None)
        restored = api_module._build_import_data(fixture._runtime(api_module.CELSIUS), payload, ["zones"])
        pre = normalize_preconditioning_data(restored["zones"]["climate.salon"]["preconditioning"])
        self.assertEqual((pre[ENABLED], pre[MIN_ON], pre[MIN_OFF]), (False, 0, 0))

    def test_import_rejects_bad_types_and_zero_band_even_when_option_dormant(self):
        fixture = api_tests.PortableTemperatureContractTest()
        runtime = fixture._runtime(api_module.CELSIUS)
        runtime["entry"] = SimpleNamespace(options={})
        payload = api_module._build_export_payload(runtime, ["zones"])
        for patch in ({ENABLED: "true"}, {MIN_ON: True}, {MIN_OFF: 1.5},
                      {ENABLED: True, "room_sensor_assist_deadband": 0}):
            bad = deepcopy(payload)
            bad["sections"]["zones"]["climate.salon"]["preconditioning"].update(patch)
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                api_module._build_import_data(fixture._runtime(api_module.CELSIUS), bad, ["zones"])


class ShutdownPreviewContractTest(unittest.TestCase):
    def context(self, mode):
        return {"hvac_mode": mode, "step": .5, "minimum": 5, "maximum": 35,
                "reference": None, "temperature": 21, "climate_temperature": 21}

    def test_shutdown_changes_the_action_not_the_existing_thermal_cycle(self):
        for mode in ("heat", "cool"):
            for braking in ("default", "moderate", "high"):
                with self.subTest(mode=mode, braking=braking):
                    config = normalize_preconditioning_data({
                        "room_sensor_assist_deadband": 1,
                        "room_sensor_assist_braking_level": braking,
                    })
                    readings = [19, 20, 21, 22, 23, 22, 21, 20, 19]
                    if mode == "cool":
                        readings.reverse()
                    base = evaluate_sequence(self.context(mode), config, readings)
                    config[ENABLED] = True
                    before = deepcopy(config)
                    frames = evaluate_sequence(self.context(mode), config, readings)
                    self.assertEqual(config, before)
                    self.assertEqual([x["demand"] for x in base], [x["demand"] for x in frames])
                    self.assertEqual([x["thresholds"] for x in base], [x["thresholds"] for x in frames])
                    self.assertFalse(any("equipment_shutdown" in frame for frame in base))
                    for frame in frames:
                        shutdown = frame["equipment_shutdown"]
                        self.assertEqual(shutdown["requested_hvac_mode"], mode if frame["demand"] else "off")
                        self.assertIsNone(shutdown["observed_hvac_mode"])
                        self.assertIsNone(shutdown["pending_until"])
                        self.assertIs(shutdown["illustrative"], True)
                        self.assertNotIn("time", frame)

    def test_timing_example_has_its_own_clock_and_no_fake_readback(self):
        for mode in ("heat", "cool"):
            config = normalize_preconditioning_data({ENABLED: True, MIN_ON: 60, MIN_OFF: 120})
            before = deepcopy(config)
            events = equipment_shutdown_timing_example(config, mode)["events"]
            self.assertEqual([(event["time"], event["status"]) for event in events],
                             [(0, "requesting"), (1, "minimum_on"), (60, "off"),
                              (61, "minimum_off"), (180, "requesting")])
            self.assertEqual(events[1]["pending_seconds"], 59)
            self.assertEqual(events[3]["pending_seconds"], 119)
            self.assertEqual(events[-1]["requested_hvac_mode"], mode)
            self.assertEqual(config, before)
        disabled = normalize_preconditioning_data({MIN_ON: 60})
        self.assertEqual(equipment_shutdown_timing_example(disabled, "heat")["events"], [])
        zero = normalize_preconditioning_data({ENABLED: True})
        self.assertEqual([event["status"] for event in equipment_shutdown_timing_example(zero, "heat")["events"]],
                         ["requesting", "off", "requesting"])
