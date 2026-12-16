"""Independent native °C/°F goldens through actual Home Assistant dispatch.

Run separately from tests/backend (whose helpers install HA stubs):
python -B -m unittest discover -s tests/ha_integration -p test_relative_boost_mixed_native_units.py

Phase-1 goldens were recorded before implementation inspection. Later explicit
contract correction: HA publishes absolute climate targets/limits in configured
units and converts climate service targets to device-native units. Therefore
native goldens belong at ClimateEntity.async_set_temperature, not HA state.
No production converter/resolver is used to calculate expected results.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import timedelta
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

from homeassistant.core import HomeAssistant
from homeassistant import loader
from homeassistant.config_entries import ConfigEntries
from homeassistant.components.climate import ClimateEntity, ClimateEntityFeature, HVACMode
from homeassistant.components.climate.const import DATA_COMPONENT
from homeassistant.const import UnitOfTemperature
from homeassistant.helpers import device_registry, entity_registry
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_system import METRIC_SYSTEM, US_CUSTOMARY_SYSTEM

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.models import normalize_schedule_data
from custom_components.velair.room_groups import build_group_candidate
from custom_components.velair.scheduler import VelairScheduler


class _NativeClimate(ClimateEntity):
    """Virtual hardware: receive native commands and report through HA itself."""

    _attr_should_poll = False
    _attr_precision = .1

    def __init__(self, entity_id, unit, *, temperature, low, high, minimum, maximum, logical_step):
        self.entity_id = entity_id
        self._attr_name = entity_id.split(".")[1]
        self._attr_native_temperature_unit = unit
        self._attr_hvac_mode = HVACMode.HEAT
        self._attr_hvac_modes = [HVACMode.OFF, HVACMode.HEAT, HVACMode.COOL, HVACMode.HEAT_COOL]
        self._attr_supported_features = (ClimateEntityFeature.TARGET_TEMPERATURE
                                        | ClimateEntityFeature.TARGET_TEMPERATURE_RANGE)
        self._attr_native_current_temperature = temperature
        self._attr_native_target_temperature = temperature
        self._attr_native_target_temperature_low = low
        self._attr_native_target_temperature_high = high
        self._attr_min_temp = minimum
        self._attr_max_temp = maximum
        # HA's target_temperature_step is a display/control capability; native
        # physical equivalents are .5°C / .9°F. Publish the logical-unit step.
        self._attr_target_temperature_step = logical_step
        self.received = []

    async def async_set_hvac_mode(self, hvac_mode):
        self._attr_hvac_mode = HVACMode(hvac_mode)
        self.async_write_ha_state()

    async def async_set_temperature(self, **kwargs):
        self.received.append(dict(kwargs))
        if "temperature" in kwargs:
            self._attr_native_target_temperature = kwargs["temperature"]
        if "target_temp_low" in kwargs:
            self._attr_native_target_temperature_low = kwargs["target_temp_low"]
            self._attr_native_target_temperature_high = kwargs["target_temp_high"]
        if "hvac_mode" in kwargs:
            self._attr_hvac_mode = HVACMode(kwargs["hvac_mode"])
        self.async_write_ha_state()


class RealHAMixedNativeBoostQA(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.task_config = TemporaryDirectory(prefix="velair-mixed-native-qa-")
        self.addCleanup(self.task_config.cleanup)
        # Local test config only; no household HA or persisted configuration.
        custom = Path(self.task_config.name) / "custom_components"
        custom.mkdir()
        (custom / "velair").symlink_to(ROOT / "custom_components/velair", target_is_directory=True)
        self.hass = HomeAssistant(self.task_config.name)
        self.hass.config.units = METRIC_SYSTEM
        self.hass.config.time_zone = "UTC"
        self.hass.config.language = "en"
        loader.async_setup(self.hass)
        self.addAsyncCleanup(self.hass.async_stop)
        await loader.async_get_custom_components(self.hass)
        self.hass.config_entries = ConfigEntries(self.hass, {})
        await self.hass.config_entries.async_initialize()
        device_registry.async_setup(self.hass)
        await device_registry.async_load(self.hass)
        await entity_registry.async_load(self.hass)
        self.assertTrue(await async_setup_component(self.hass, "persistent_notification", {}))
        self.assertTrue(await async_setup_component(self.hass, "climate", {}))
        self.schedulers = []
        self.addAsyncCleanup(self.stop_schedulers)
        self.persisted = []

    async def stop_schedulers(self):
        for scheduler in reversed(self.schedulers):
            await scheduler.async_stop()

    async def group(self, *, logical="°C", mode=HVACMode.HEAT, c=20, f=68,
                    c_range=(18, 23), f_range=(64.4, 73.4),
                    c_limits=(10, 30), f_limits=(50, 86), selected=None):
        self.hass.config.units = METRIC_SYSTEM if logical == "°C" else US_CUSTOMARY_SYSTEM
        step = .5 if logical == "°C" else .9
        self.celsius = _NativeClimate("climate.qa_celsius", UnitOfTemperature.CELSIUS,
            temperature=c, low=c_range[0], high=c_range[1],
            minimum=c_limits[0], maximum=c_limits[1], logical_step=step)
        self.fahrenheit = _NativeClimate("climate.qa_fahrenheit", UnitOfTemperature.FAHRENHEIT,
            temperature=f, low=f_range[0], high=f_range[1],
            minimum=f_limits[0], maximum=f_limits[1], logical_step=step)
        for device in (self.celsius, self.fahrenheit):
            device._attr_hvac_mode = mode
        component = self.hass.data[DATA_COMPONENT]
        await component.async_add_entities([self.celsius, self.fahrenheit])
        await self.hass.async_block_till_done()
        self.members = [self.celsius.entity_id, self.fahrenheit.entity_id]
        for member in self.members:
            self.assertIsNotNone(self.hass.states.get(member), f"Virtual device failed HA registration: {member}")
        group = {"id": "group.qa", "name": "QA room", "members": self.members,
                 "temperature_entity_id": self.members[0], "delivery_mode": "all"}
        if selected:
            group.update(delivery_mode="selected", delivery_entity_id=selected)
        self.data, _ = build_group_candidate(normalize_schedule_data(None, self.members),
                                             self.members, group, self.members[0])
        self.data["zones"]["group.qa"]["enabled"] = True

        async def save():
            self.persisted.append(deepcopy(self.data))

        self.manager = ClimateManager(self.hass)
        self.scheduler = VelairScheduler(self.hass, self.data, self.manager, save)
        self.schedulers.append(self.scheduler)

    async def relative(self, offset, **options):
        await self.scheduler.async_set_zone_boost(self.members[1], None,
            (dt_util.now() + timedelta(minutes=35)).isoformat(),
            temperature_offset=offset, **options)
        await self.hass.async_block_till_done()

    def assert_native(self, device, **expected):
        self.assertTrue(device.received, f"No native command reached {device.entity_id}")
        actual = device.received[-1]
        for key, value in expected.items():
            self.assertIn(key, actual)
            self.assertAlmostEqual(actual[key], value, places=6)
        if "temperature" in expected:
            self.assertNotIn("target_temp_low", actual)
            self.assertNotIn("target_temp_high", actual)
        else:
            self.assertNotIn("temperature", actual)

    def assert_logical(self, **expected):
        override = self.data["zones"]["group.qa"]["override"]
        self.assertNotIn("temperature_offset", override)
        self.assertTrue(self.persisted)
        for key, value in expected.items():
            self.assertEqual(override[key], value)
            self.assertEqual(self.persisted[-1]["zones"]["group.qa"]["override"][key], value)
            for member in self.scheduler._climate_manager.members("group.qa"):
                self.assertEqual(self.hass.states.get(member).attributes[key], value)

    async def test_native_scalar_positive_with_ha_celsius(self):
        await self.group()
        for member in self.members:
            self.assertEqual(self.hass.states.get(member).attributes["temperature"], 20)
        await self.relative(1.5)
        self.assert_native(self.celsius, temperature=21.5)
        self.assert_native(self.fahrenheit, temperature=70.7)
        self.assert_logical(temperature=21.5)

    async def test_native_scalar_negative_cooling_with_ha_celsius(self):
        await self.group(mode=HVACMode.COOL)
        await self.relative(-2.5)
        self.assert_native(self.celsius, temperature=17.5)
        self.assert_native(self.fahrenheit, temperature=63.5)
        self.assert_logical(temperature=17.5)

    async def test_native_scalar_positive_with_ha_fahrenheit(self):
        await self.group(logical="°F")
        for member in self.members:
            self.assertEqual(self.hass.states.get(member).attributes["temperature"], 68)
        await self.relative(2.7)
        self.assert_native(self.celsius, temperature=21.5)
        self.assert_native(self.fahrenheit, temperature=70.7)
        self.assert_logical(temperature=70.7)

    async def test_native_scalar_negative_cooling_with_ha_fahrenheit(self):
        await self.group(logical="°F", mode=HVACMode.COOL)
        await self.relative(-4.5)
        self.assert_native(self.celsius, temperature=17.5)
        self.assert_native(self.fahrenheit, temperature=63.5)
        self.assert_logical(temperature=63.5)

    async def test_equivalent_native_decimal_reports_have_consensus(self):
        await self.group(c=21.5, f=70.7)
        await self.relative(1.5)
        self.assert_native(self.celsius, temperature=23)
        self.assert_native(self.fahrenheit, temperature=73.4)
        self.assert_logical(temperature=23)

    async def test_native_range_shift_with_ha_celsius(self):
        await self.group(mode=HVACMode.HEAT_COOL)
        await self.relative(1.5)
        self.assert_native(self.celsius, target_temp_low=19.5, target_temp_high=24.5)
        self.assert_native(self.fahrenheit, target_temp_low=67.1, target_temp_high=76.1)
        self.assert_logical(target_temp_low=19.5, target_temp_high=24.5)

    async def test_native_range_negative_shift_with_ha_fahrenheit(self):
        await self.group(logical="°F", mode=HVACMode.HEAT_COOL)
        await self.relative(-2.7)
        self.assert_native(self.celsius, target_temp_low=16.5, target_temp_high=21.5)
        self.assert_native(self.fahrenheit, target_temp_low=61.7, target_temp_high=70.7)
        self.assert_logical(target_temp_low=61.7, target_temp_high=70.7)

    async def test_native_upper_limit_intersection(self):
        await self.group(c=24, f=75.2, f_limits=(59, 77))
        await self.relative(3)
        self.assert_native(self.celsius, temperature=25)
        self.assert_native(self.fahrenheit, temperature=77)
        self.assert_logical(temperature=25)

    async def test_native_lower_limit_intersection(self):
        await self.group(c=16, f=60.8, f_limits=(59, 77))
        await self.relative(-3)
        self.assert_native(self.celsius, temperature=15)
        self.assert_native(self.fahrenheit, temperature=59)
        self.assert_logical(temperature=15)

    async def test_native_range_limit_preserves_five_celsius_nine_fahrenheit_width(self):
        await self.group(mode=HVACMode.HEAT_COOL, f_limits=(59, 77))
        await self.relative(4)
        self.assert_native(self.celsius, target_temp_low=20, target_temp_high=25)
        self.assert_native(self.fahrenheit, target_temp_low=68, target_temp_high=77)
        self.assert_logical(target_temp_low=20, target_temp_high=25)

    async def test_selected_celsius_controller_ignores_fahrenheit_disagreement(self):
        await self.group(f=73.4, selected="climate.qa_celsius")
        await self.relative(1.5)
        self.assert_native(self.celsius, temperature=21.5)
        self.assertEqual(self.fahrenheit.received, [])
        self.assert_logical(temperature=21.5)

    async def test_selected_fahrenheit_controller_with_ha_fahrenheit(self):
        await self.group(logical="°F", c=23, selected="climate.qa_fahrenheit")
        await self.relative(2.7)
        self.assert_native(self.fahrenheit, temperature=70.7)
        self.assertEqual(self.celsius.received, [])
        self.assert_logical(temperature=70.7)

    async def test_inconsistent_native_targets_reject_before_persistence(self):
        await self.group(f=69)
        before = deepcopy(self.data)
        with self.assertRaises(ValueError):
            await self.relative(1.5)
        self.assertEqual(self.data, before)
        self.assertEqual(self.persisted, [])
        self.assertEqual(self.celsius.received, [])
        self.assertEqual(self.fahrenheit.received, [])


if __name__ == "__main__":
    unittest.main()
