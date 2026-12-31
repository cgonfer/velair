"""Independent pause acceptance tests at the Home Assistant service boundary."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeHass, NOW, VelairScheduler, empty_week_schedule, normalize_schedule_data
from custom_components.velair import api, scheduler as scheduler_module
from custom_components.velair.climate_manager import ClimateManager


ENTITY = "climate.study"
OFF = ("set_hvac_mode", "off")


class PauseOnceAcceptanceTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.hass = FakeHass()
        self.device = SimpleNamespace(
            state="heat",
            attributes={
                "hvac_modes": ["off", "cool", "heat"],
                "temperature": 20,
                "current_temperature": 19,
                "supported_features": 1,
            },
        )
        self.hass.states[ENTITY] = self.device
        self.commands = []
        self.hass.services.async_call = self._device_call
        schedule = empty_week_schedule()
        schedule["tuesday"] = [
            {"start": "08:00", "action": "set_temperature", "temperature": 21},
            {"start": "19:00", "action": "set_temperature", "temperature": 24, "hvac_mode": "cool"},
        ]
        self.save = AsyncMock()
        self._load({"zones": {ENTITY: {"enabled": True, "schedule": schedule}}})

    def _load(self, stored):
        self.data = normalize_schedule_data(deepcopy(stored), [ENTITY])
        self.zone = self.data["zones"][ENTITY]
        self.scheduler = VelairScheduler(self.hass, self.data, ClimateManager(self.hass), self.save)
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def _device_call(self, domain, service, data, **kwargs):
        if domain != "climate":
            return
        self.assertEqual(data["entity_id"], ENTITY)
        if service == "set_hvac_mode":
            self.device.state = data["hvac_mode"]
        elif service == "set_temperature":
            self.device.attributes["temperature"] = data["temperature"]
        self.commands.append((service, data.get("hvac_mode", data.get("temperature"))))

    async def _external_on(self, mode):
        self.device.state = mode
        await self.scheduler.async_handle_external_climate_change(
            ENTITY, changed_fields=["hvac_mode"], previous={"hvac_mode": "off"},
            current={"hvac_mode": mode},
        )

    async def _once(self, **kwargs):
        await self.scheduler.async_pause_zone(
            ENTITY, pause_id="window", action="turn_off_once", **kwargs
        )

    async def test_external_changes_and_restart_do_not_replay_off_or_enter_manual(self):
        await self.scheduler.async_update_external_change_policy(
            ENTITY, {"action": "for_duration", "duration_minutes": 30}
        )
        await asyncio.gather(self._once(), self._once())
        self.assertEqual(self.commands, [OFF])
        await self._external_on("heat")
        self.device.attributes["temperature"] = 23
        await self.scheduler.async_handle_external_climate_change(
            ENTITY, changed_fields=["temperature"], previous={"temperature": 20},
            current={"temperature": 23},
        )
        await self.scheduler.async_stop()
        self._load(self.data)
        await self.scheduler.async_start(apply_current_schedule=True)
        await self._once()
        self.assertEqual(self.commands, [OFF])
        self.assertEqual([(r["pause_id"], r["action"]) for r in self.zone["pauses"]],
                         [("window", "turn_off_once")])
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW + timedelta(hours=1)) as clock:
            await self.scheduler._handle_timer(clock.return_value)
            self.assertEqual(self.commands, [OFF])
            await self.scheduler.async_resume_zone(ENTITY, pause_id="window")
            self.assertEqual(self.commands[1:], [("set_hvac_mode", "cool"), ("set_temperature", 24)])

    async def test_current_mode_is_kept_on_resume_and_first_non_off_is_used_after_expiry(self):
        self.device.state = "cool"
        await self._once()
        await self._external_on("heat")
        await self.scheduler.async_resume_zone(ENTITY, pause_id="window")
        self.assertEqual(self.commands, [OFF, ("set_temperature", 21)])
        self.assertEqual(self.device.state, "heat")
        expiry = NOW + timedelta(minutes=10)
        await self._once(until=expiry.isoformat())
        self.assertEqual(self.commands[-1], OFF)
        with patch.object(scheduler_module.dt_util, "now", return_value=expiry):
            await self.scheduler._handle_timer(expiry)
        self.assertEqual(self.commands[2:], [OFF, ("set_hvac_mode", "cool"), ("set_temperature", 21)])

    async def test_keep_pause_does_not_swallow_new_off_and_wrong_owner_cannot_resume(self):
        await self.scheduler.async_pause_zone(ENTITY, pause_id="holiday")
        self.assertFalse(self.commands)
        await self._once()
        self.assertEqual(self.commands, [OFF])
        await self._external_on("cool")
        await self.scheduler.async_resume_zone(ENTITY, pause_id="unrelated")
        await self.scheduler.async_resume_zone(ENTITY, pause_id="window")
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.commands, [OFF])
        self.assertEqual([r["pause_id"] for r in self.zone["pauses"]], ["holiday"])
        await self.scheduler.async_set_mode("paused")
        await self.scheduler.async_resume_zone(ENTITY, pause_id="holiday")
        self.assertEqual(self.commands, [OFF])
        await self.scheduler.async_set_mode("auto", apply_current_schedule=True)
        self.assertEqual(self.commands[-1], ("set_temperature", 21))

    async def test_enforcement_is_limited_to_its_own_lifetime_in_either_order(self):
        for enforcing_first in (True, False):
            with self.subTest(enforcing_first=enforcing_first):
                if not enforcing_first:
                    await self._once()
                    await self._external_on("heat")
                    self.assertEqual(self.device.state, "heat")
                await self.scheduler.async_pause_zone(ENTITY, pause_id="lock", action="turn_off")
                if enforcing_first:
                    await self._once()
                self.commands.clear()
                await self._external_on("cool")
                self.assertEqual(self.commands, [OFF])
                await self.scheduler.async_resume_zone(ENTITY, pause_id="lock")
                await self._external_on("heat")
                await self.scheduler.async_apply_current_schedule()
                self.assertEqual(self.commands, [OFF])
                await self.scheduler.async_resume_zone(ENTITY, pause_id="window")
                self.assertEqual(self.commands[-1], ("set_temperature", 21))

    async def test_rejected_pause_and_failed_save_cannot_power_off_or_replace_an_owner(self):
        await self.scheduler.async_pause_zone(ENTITY, pause_id="holiday")
        initial = deepcopy(self.zone["pauses"])
        with self.assertRaises(ValueError):
            await self.scheduler.async_pause_zone("climate.unknown", action="turn_off_once")
        with self.assertRaises(ValueError):
            await self.scheduler.async_pause_zone(ENTITY, action="once")
        self.save.side_effect = RuntimeError("unavailable store")
        with self.assertRaisesRegex(RuntimeError, "unavailable store"):
            await self._once()
        self.assertEqual(self.zone["pauses"], initial)
        self.assertEqual(self.commands, [])

    async def test_overview_selection_does_not_clear_new_or_renewed_pauses(self):
        await self.scheduler.async_pause_zone(ENTITY)
        unnamed = deepcopy(self.zone["pauses"][0])
        await self._once()
        await self._external_on("heat")
        await self.scheduler.async_resume_zone(ENTITY, expected_pause=unnamed)
        self.assertEqual([r.get("pause_id") for r in self.zone["pauses"]], ["window"])
        displayed = deepcopy(self.zone["pauses"][0])
        await self._once(until=(NOW + timedelta(hours=2)).isoformat())
        renewed = deepcopy(self.zone["pauses"][0])
        for stale in (unnamed, displayed):
            with self.assertRaises(ValueError):
                await self.scheduler.async_resume_zone(ENTITY, expected_pause=stale)
            self.assertEqual(self.zone["pauses"], [renewed])
        self.assertEqual(self.commands, [OFF])
        await self.scheduler.async_resume_zone(ENTITY, expected_pause=renewed)
        self.assertEqual(self.commands, [OFF, ("set_temperature", 21)])

    async def test_websocket_returns_surviving_owner_and_rejects_replayed_selection(self):
        self.hass.data = {"velair": {"entry": {
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(data=self.data, temperature_migration_required=False),
            "entry": SimpleNamespace(options={}, data={}),
        }}}
        await self._once()
        await self.scheduler.async_pause_zone(ENTITY, pause_id="away")
        connection = Mock()
        message = {
            "id": 13, "entity_id": ENTITY, "type": "velair/resume_zone_pause",
            "expected_pause": deepcopy(self.zone["pauses"][0]),
        }
        await api.ws_resume_zone_pause(self.hass, connection, message)
        connection.send_error.assert_not_called()
        request, response = connection.send_result.call_args.args
        self.assertEqual(request, 13)
        self.assertEqual(response["zone_runtime"][ENTITY]["state"], "paused")
        self.assertEqual([r["pause_id"] for r in response["zones"][ENTITY]["pauses"]], ["away"])
        await api.ws_resume_zone_pause(self.hass, connection, {**message, "id": 14})
        self.assertEqual(connection.send_error.call_args.args[:2], (14, "invalid_pause"))
        connection.send_result.assert_called_once()
        self.assertEqual(self.commands, [OFF])

    async def test_two_cards_opening_at_once_cannot_replace_the_first_accepted_pause(self):
        results = await asyncio.gather(*(
            self.scheduler.async_pause_zone(
                ENTITY, pause_id=owner, action="turn_off_once", expected_unpaused=True,
            ) for owner in ("velair.card.everyday", None)
        ), return_exceptions=True)
        self.assertEqual(sum(isinstance(result, ValueError) for result in results), 1)
        self.assertEqual(results.count(None), 1)
        self.assertEqual(len(self.zone["pauses"]), 1)
        self.assertEqual(self.commands, [OFF])

    # Profile support was added to the acceptance scope after the zone-only tests.
    async def _profile(self, key, *, name=None, action="turn_off_once"):
        await self.scheduler.async_set_profile({
            "key": key, "name": name or key, "icon": "mdi:home",
            "zones": {ENTITY: {"behavior": "pause", "action": action}},
        })

    async def test_profile_pause_only_turns_off_on_entry_into_that_behavior(self):
        await self._profile("holiday")
        await self._profile("travel")
        await self.scheduler.async_activate_profile("holiday")
        self.assertEqual(self.commands, [OFF])
        await self._external_on("cool")
        await self.scheduler.async_apply_current_schedule()
        await self._profile("holiday", name="Long holiday")
        await self.scheduler.async_activate_profile("travel")
        await self.scheduler.async_stop()
        self._load(self.data)
        await self.scheduler.async_start(apply_current_schedule=True)
        self.assertEqual(self.commands, [OFF])
        self.assertFalse(self.zone["pauses"])
        await self.scheduler.async_deactivate_profile()
        self.assertEqual(self.commands, [OFF, ("set_temperature", 21)])
        await self.scheduler.async_activate_profile("holiday")
        self.assertEqual(self.commands[2:], [OFF])

    async def test_changing_active_profile_action_enters_once_then_restores_enforcement(self):
        await self._profile("travel", action="none")
        await self.scheduler.async_activate_profile("travel")
        self.assertFalse(self.commands)
        await self._profile("travel")
        self.assertEqual(self.commands, [OFF])
        await self._external_on("cool")
        self.assertEqual(self.commands, [OFF])
        await self._profile("travel", action="turn_off")
        self.assertEqual(self.commands, [OFF, OFF])
        await self._external_on("heat")
        self.assertEqual(self.commands, [OFF, OFF, OFF])

    async def test_profile_pause_does_not_defer_an_off_under_an_existing_pause(self):
        await self._profile("holiday")
        for blocker in ("global", "zone"):
            with self.subTest(blocker=blocker):
                if blocker == "global":
                    await self.scheduler.async_set_mode("paused")
                else:
                    await self.scheduler.async_pause_zone(ENTITY, pause_id="window")
                self.commands.clear()
                await self.scheduler.async_activate_profile("holiday")
                if blocker == "global":
                    await self.scheduler.async_set_mode("auto", apply_current_schedule=True)
                else:
                    await self.scheduler.async_resume_zone(ENTITY, pause_id="window")
                await self.scheduler.async_apply_current_schedule()
                self.assertEqual(self.commands, [])
                await self.scheduler.async_deactivate_profile()
                self.assertEqual(self.commands, [("set_temperature", 21)])
