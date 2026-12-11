"""A target sent before the new mode is reported must name that mode."""

from __future__ import annotations

from types import SimpleNamespace
import unittest

from . import helpers  # noqa: F401
from custom_components.velair.climate_manager import ClimateManager

ENTITY = "climate.room"


class ModeEchoRaceTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.calls = []
        self.echo_immediately = False
        self.state = SimpleNamespace(state="off", attributes={
            "hvac_modes": ["off", "heat_cool", "cool", "heat"], "supported_features": 395,
            "min_temp": 7, "max_temp": 35, "target_temp_step": 0.5,
            "temperature": None, "current_temperature": 20,
        }, context=None)
        self.hass = SimpleNamespace(states={ENTITY: self.state})

        async def call(domain, service, data, *, blocking=False, context=None):
            self.calls.append((service, dict(data)))
            if service == "set_hvac_mode" and self.echo_immediately:
                self.state.state = data["hvac_mode"]
            if service == "set_temperature" and "temperature" in data:
                # ESPHome dual setpoint: needs heat or cool to pick a target.
                if (data.get("hvac_mode") or self.state.state) not in ("heat", "cool"):
                    raise ValueError("Setting target_temperature is only supported in heat or cool modes")

        self.hass.services = SimpleNamespace(async_call=call)
        self.manager = ClimateManager(self.hass)

    async def test_late_mode_echo_names_mode_with_target(self):
        await self.manager.async_set_temperature(ENTITY, 19, hvac_mode="cool", ensure_on=True)
        self.assertEqual([s for s, _ in self.calls], ["set_hvac_mode", "set_temperature"])
        self.assertEqual(self.calls[1][1].get("hvac_mode"), "cool")
        self.assertEqual(self.calls[1][1]["temperature"], 19)

    async def test_late_echo_is_still_owned(self):
        await self.manager.async_set_temperature(ENTITY, 19, hvac_mode="cool", ensure_on=True)
        new = SimpleNamespace(state="cool", attributes={**self.state.attributes, "temperature": 19}, context=None)
        owned = self.manager.owned_state_change_fields(ENTITY, new, self.state)
        self.assertLessEqual({"hvac_mode", "temperature"}, owned)

    async def test_reported_mode_keeps_plain_target(self):
        self.echo_immediately = True
        await self.manager.async_set_temperature(ENTITY, 19, hvac_mode="cool", ensure_on=True)
        self.assertNotIn("hvac_mode", self.calls[1][1])
