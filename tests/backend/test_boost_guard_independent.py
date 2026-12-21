"""Exercise guarded Boost calls from service registration through climate delivery."""

import asyncio
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeHass, NOW, VelairScheduler, empty_week_schedule
from .test_services import _ServiceRegistry

import voluptuous as vol

from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.models import normalize_schedule_data
from custom_components.velair.services import HomeAssistantError, async_setup_services


class BoostServiceGuardTests(unittest.IsolatedAsyncioTestCase):
    entity = "climate.study"

    async def asyncSetUp(self):
        self.now = NOW.replace(microsecond=123456)
        self.enterContext(patch("custom_components.velair.scheduler.dt_util.now", lambda: self.now))
        clock = self.enterContext(patch("custom_components.velair.services.datetime", wraps=datetime))
        clock.now.side_effect = lambda tz: self.now.astimezone(tz)
        self.hass = FakeHass()
        self.device = SimpleNamespace(state="heat", attributes={
            "hvac_modes": ["off", "cool", "heat", "heat_cool"],
            "supported_features": 3, "temperature": 20, "target_temp_step": 0.5,
            "min_temp": 15, "max_temp": 30, "humidity": 40,
            "fan_modes": ["quiet", "high"], "preset_modes": ["eco", "none"],
            "swing_modes": ["vertical", "off"], "swing_horizontal_modes": ["left", "right"],
        })
        self.hass.states[self.entity] = self.device
        self.calls = []

        async def deliver(domain, service, data, **kwargs):
            if domain == "climate":
                self.calls.append((service, dict(data)))
                if service == "set_hvac_mode":
                    self.device.state = data["hvac_mode"]
                else:
                    self.device.attributes.update({k: v for k, v in data.items() if k != "entity_id"})

        registry = _ServiceRegistry()
        self.hass.services = registry
        registry.async_call = deliver
        data = normalize_schedule_data({"zones": {self.entity: {
            "enabled": True, "schedule": empty_week_schedule(),
        }}}, [self.entity])
        self.zone = data["zones"][self.entity]
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(self.hass, data, ClimateManager(self.hass), self.save)
        self.addAsyncCleanup(self.scheduler._climate_delivery.async_stop)
        self.hass.data = {"velair": {"entry": {
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
        }}}
        await async_setup_services(self.hass)
        self.handler, self.schema = registry.handlers["velair", "boost"]

    async def boost(self, **fields):
        payload = self.schema({"entity_id": self.entity, **fields})
        await self.handler(SimpleNamespace(data=payload))

    def effects(self):
        return deepcopy((self.zone.get("override"), self.zone.get("pauses"),
                         self.calls, self.hass.bus.events))

    async def test_edit_preserves_exact_deadline_original_state_and_individual_options(self):
        options = dict(fan_mode="quiet", preset_mode="eco", humidity=55,
                       swing_mode="vertical", swing_horizontal_mode="left")
        await self.boost(expected_boost_start="none", duration_minutes=12,
                         temperature=24, hvac_mode="cool", **options)
        original = deepcopy(self.zone["override"])
        self.assertEqual(original["until"], (self.now + timedelta(minutes=12)).isoformat())
        self.assertEqual(original["previous_state"]["temperature"], 20)
        self.device.state = "heat"
        self.device.attributes.update(humidity=37, fan_mode="high")
        self.now += timedelta(minutes=11, seconds=59, microseconds=999999)
        await self.boost(expected_boost_start=original["started_at"], temperature=23.5)
        edited = self.zone["override"]
        self.assertEqual(edited["until"], original["until"])
        self.assertEqual(edited["previous_state"], original["previous_state"])
        self.assertEqual(edited["hvac_mode"], "cool")
        self.assertEqual(self.device.state, "cool")
        self.assertEqual(self.device.attributes["temperature"], 23.5)
        for field, value in options.items():
            self.assertEqual(edited[field], value)
            self.assertEqual(self.device.attributes[field], value)

    async def test_edit_replaces_only_explicit_options_and_restarts_duration(self):
        await self.boost(temperature=24, duration_minutes=60, hvac_mode="cool",
                         fan_mode="quiet", humidity=55, swing_horizontal_mode="left")
        original = deepcopy(self.zone["override"])
        self.now += timedelta(minutes=3, seconds=17)
        await self.boost(expected_boost_start=original["started_at"], temperature=21,
                         duration_minutes=15, hvac_mode="heat", fan_mode="high")
        edited = self.zone["override"]
        self.assertEqual(edited["until"], (self.now + timedelta(minutes=15)).isoformat())
        self.assertEqual(edited["previous_state"], original["previous_state"])
        self.assertEqual(edited["humidity"], 55)
        self.assertEqual(edited["swing_horizontal_mode"], "left")
        self.assertEqual(edited["fan_mode"], "high")
        self.assertEqual(self.device.state, "heat")
        self.assertEqual(self.device.attributes["fan_mode"], "high")

    async def test_range_edit_uses_saved_mode_even_when_current_mode_is_scalar(self):
        await self.boost(expected_boost_start="none", hvac_mode="heat_cool",
                         target_temp_low=19, target_temp_high=25, duration_minutes=30)
        original = deepcopy(self.zone["override"])
        self.device.state = "heat"
        self.now += timedelta(minutes=2)
        await self.boost(expected_boost_start=original["started_at"],
                         target_temp_low=20, target_temp_high=24)
        self.assertEqual(self.zone["override"]["until"], original["until"])
        self.assertEqual(self.device.state, "heat_cool")
        self.assertEqual(self.calls[-1], ("set_temperature", {
            "entity_id": self.entity, "target_temp_low": 20, "target_temp_high": 24,
        }))

    async def test_create_and_unguarded_replacement_keep_normal_mode_fallback(self):
        self.device.state = "off"
        await self.boost(expected_boost_start="none", duration_minutes=15, temperature=24)
        self.assertEqual(self.device.state, "cool")
        self.device.state = "heat"
        self.now += timedelta(minutes=1)
        await self.boost(duration_minutes=20, temperature=22)
        self.assertEqual(self.device.state, "heat")
        self.assertEqual(self.device.attributes["temperature"], 22)
        self.assertEqual(self.zone["override"]["until"], (self.now + timedelta(minutes=20)).isoformat())

    async def test_failure_after_waiting_for_zone_lock_has_no_side_effects(self):
        for change in ("create", "replace", "cancel", "expire"):
            with self.subTest(change=change):
                self.now += timedelta(hours=1)
                expected = "none"
                if change != "create":
                    await self.boost(temperature=21, duration_minutes=10)
                    expected = self.zone["override"]["started_at"]
                async with self.scheduler._zone_override_lock(self.entity):
                    pending = asyncio.create_task(self.boost(
                        expected_boost_start=expected, temperature=29, duration_minutes=5,
                    ))
                    await asyncio.sleep(0)
                    self.assertFalse(pending.done())
                    if change == "expire":
                        self.now += timedelta(minutes=10)
                    elif change == "cancel":
                        await self.scheduler.async_cancel_zone_boost(self.entity)
                    else:
                        self.now += timedelta(microseconds=1)
                        await self.boost(temperature=22, duration_minutes=10)
                    before = self.effects()
                    saves = self.save.await_count
                with self.assertRaises(HomeAssistantError):
                    await pending
                self.assertEqual(self.effects(), before)
                # Cancellation may finish saving its confirmed return asynchronously.
                if change != "cancel":
                    self.assertEqual(self.save.await_count, saves)

    async def test_missing_deadline_cannot_create_indefinite_boost(self):
        await self.boost(temperature=21, duration_minutes=10)
        self.zone["override"].pop("until")
        before = self.effects()
        with self.assertRaises(HomeAssistantError):
            await self.boost(expected_boost_start=self.zone["override"]["started_at"], temperature=23)
        self.assertEqual(self.effects(), before)

    async def test_expiry_during_preparation_cannot_be_renewed_by_relative_edit(self):
        await self.boost(temperature=21, duration_minutes=10)
        before = self.effects()
        saves = self.save.await_count

        async def finish_preparation(*args, **kwargs):
            self.now += timedelta(minutes=10)

        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", finish_preparation):
            with self.assertRaises(HomeAssistantError):
                await self.boost(expected_boost_start=self.zone["override"]["started_at"],
                                 temperature_offset=2, duration_minutes=30)
        self.assertEqual(self.effects(), before)
        self.assertEqual(self.save.await_count, saves)

    async def test_invalid_and_inexact_guards_cannot_replace_live_boost(self):
        await self.boost(temperature=21, duration_minutes=10)
        before = self.effects()
        for invalid in ("", "None", " ", "2026-03-26T19:50:00", False):
            with self.subTest(invalid=invalid), self.assertRaises(vol.Invalid):
                await self.boost(temperature=26, expected_boost_start=invalid, duration_minutes=2)
        for stale in (self.now.isoformat(timespec="milliseconds"),
                      self.now.isoformat().replace("+00:00", "Z")):
            with self.subTest(stale=stale), self.assertRaises(HomeAssistantError):
                await self.boost(temperature=26, expected_boost_start=stale)
        self.assertEqual(self.effects(), before)

    async def test_pause_unmanaged_entity_and_missing_duration_are_rejected(self):
        await self.scheduler.async_pause_zone(self.entity)
        before = self.effects()
        for fields in ({"expected_boost_start": "none"},
                       {"expected_boost_start": self.now.isoformat()},
                       {"entity_id": "climate.other", "expected_boost_start": "none"}):
            with self.subTest(fields=fields), self.assertRaises(HomeAssistantError):
                await self.boost(temperature=21, duration_minutes=10, **fields)
            self.assertEqual(self.effects(), before)
        for fields in ({}, {"expected_boost_start": "none"}):
            with self.subTest(fields=fields), self.assertRaises(vol.Invalid):
                await self.boost(temperature=21, **fields)
        self.assertEqual(self.effects(), before)
