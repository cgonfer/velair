"""Exercise Everyday indefinite control through the registered HA actions."""

import asyncio
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from .helpers import FakeHass, NOW, VelairScheduler, normalize_schedule_data
from .test_services import _ServiceRegistry

import voluptuous as vol

from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.room_groups import build_group_candidate
from custom_components.velair.services import HomeAssistantError, async_setup_services


MANUAL = "enter_manual_adjustment"
RESUME = "resume_automatic_control"


class QuickHoldActionTests(unittest.IsolatedAsyncioTestCase):
    entity = "climate.office"

    async def asyncSetUp(self):
        self.now = NOW.replace(microsecond=123456)
        self.enterContext(patch("custom_components.velair.scheduler.dt_util.now", lambda: self.now))
        clock = self.enterContext(patch("custom_components.velair.services.datetime", wraps=datetime))
        clock.now.side_effect = lambda tz: self.now.astimezone(tz)
        self.hass = FakeHass()
        self.hass.config.units = SimpleNamespace(temperature_unit="°C")
        self.hass.services = _ServiceRegistry()
        self.hass.services.async_call = self.deliver
        self.commands = []
        self.device = SimpleNamespace(state="heat", attributes={
            "hvac_modes": ["off", "cool", "heat", "heat_cool"],
            "supported_features": 3, "temperature": 20, "target_temp_step": 0.5,
            "min_temp": 15, "max_temp": 30,
        })
        self.hass.states[self.entity] = self.device
        self.storage = SimpleNamespace(temperature_migration_required=False)
        self.saved = []
        self.fail_save = False
        self.load(normalize_schedule_data(None, [self.entity]))
        self.zone["schedule"]["tuesday"] = [
            {"start": "17:00", "action": "set_temperature", "temperature": 19, "hvac_mode": "heat"},
            {"start": "19:00", "action": "set_temperature", "temperature": 25, "hvac_mode": "cool"},
        ]
        await async_setup_services(self.hass)

    def load(self, data, owner=None):
        self.data = data
        self.zone = data["zones"][owner or self.entity]
        self.scheduler = VelairScheduler(self.hass, data, ClimateManager(self.hass), self.save)
        self.addAsyncCleanup(self.scheduler._climate_delivery.async_stop)
        self.hass.data = {"velair": {"entry": {"scheduler": self.scheduler, "storage": self.storage}}}

    async def save(self):
        if self.fail_save:
            raise RuntimeError("Storage unavailable")
        self.saved.append(deepcopy(self.data))

    async def deliver(self, domain, service, data, **kwargs):
        if domain != "climate":
            return
        self.commands.append((service, dict(data)))
        device = self.hass.states[data["entity_id"]]
        if "hvac_mode" in data:
            device.state = data["hvac_mode"]
        if service == "turn_off":
            device.state = "off"
        if service == "set_temperature":
            device.attributes.update(data)

    async def call(self, service, **fields):
        handler, schema = self.hass.services.handlers["velair", service]
        await handler(SimpleNamespace(data=schema({"entity_id": self.entity, **fields})))

    def manual(self, owner=None):
        status = self.scheduler.get_zone_runtime_statuses()[owner or self.entity]
        self.assertEqual(status["control_mode"], "manual")
        return status["manual_control"]

    async def assert_rejected(self, service, **fields):
        before = deepcopy((self.zone, self.commands, self.hass.bus.events, len(self.saved)))
        with self.assertRaises((vol.Invalid, HomeAssistantError)):
            await self.call(service, **fields)
        self.assertEqual((self.zone, self.commands, self.hass.bus.events, len(self.saved)), before)

    async def test_saved_hold_crosses_next_block_and_restart_then_resumes_current_schedule(self):
        policy = {"action": "for_duration", "duration_minutes": 10}
        self.zone["external_change_policy"] = dict(policy)
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22.5)
        self.assertEqual(self.device.attributes["temperature"], 22.5)
        manual = self.manual()
        self.assertEqual(manual["source"], "explicit")
        self.assertEqual(manual["policy"], "until_resumed")
        self.assertNotIn("until", manual)
        self.now += timedelta(hours=2)
        self.device.attributes["temperature"] = 21
        self.commands.clear()
        self.load(normalize_schedule_data(deepcopy(self.saved[-1]), [self.entity]))
        await self.scheduler.async_apply_current_schedule(self.entity, source="startup")
        self.assertEqual(self.manual(), manual)
        self.assertEqual(self.zone["external_change_policy"], policy)
        self.assertEqual(self.commands, [])
        await self.call(RESUME)
        self.assertEqual(self.device.state, "cool")
        self.assertEqual(self.device.attributes["temperature"], 25)
        self.assertFalse(self.zone["pauses"])
        await self.call(MANUAL)
        self.assertEqual(self.manual()["policy"], "for_duration")
        self.assertEqual(self.manual()["until"], (self.now + timedelta(minutes=10)).isoformat())

    async def test_timed_range_to_indefinite_and_back_sends_only_selected_limits(self):
        self.device.state = "heat_cool"
        self.device.attributes.update(target_temp_low=16, target_temp_high=28)
        await self.call("boost", duration_minutes=5, hvac_mode="heat_cool",
                        target_temp_low=17, target_temp_high=26)
        boost = self.zone["override"]["started_at"]
        self.now += timedelta(minutes=1)
        await self.call(MANUAL, expected_boost_start=boost, hvac_mode="heat_cool",
                        target_temp_low=18, target_temp_high=25)
        revision = self.manual()["started_at"]
        self.now += timedelta(minutes=10)
        await self.scheduler._async_clear_expired_zone_overrides(self.now)
        self.assertEqual(self.manual()["started_at"], revision)
        await self.call("boost", expected_manual_start=revision, duration_minutes=30,
                        hvac_mode="heat_cool", target_temp_low=20, target_temp_high=24)
        self.assertFalse(self.zone["pauses"])
        self.assertEqual(self.zone["override"]["until"], (self.now + timedelta(minutes=30)).isoformat())
        # A timed Boost may also reassert the selected mode. No other mode,
        # schedule target, off or previous-state restoration is appropriate.
        targets = []
        for service, data in self.commands:
            if service == "set_hvac_mode":
                self.assertEqual(data, {"entity_id": self.entity, "hvac_mode": "heat_cool"})
            else:
                self.assertEqual(service, "set_temperature")
                targets.append(data)
        self.assertEqual(targets, [
            {"entity_id": self.entity, "target_temp_low": low, "target_temp_high": high}
            for low, high in ((17, 26), (18, 25), (20, 24))
        ])

    async def test_same_revision_cannot_be_used_by_two_clients_even_in_one_clock_tick(self):
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="cool", temperature=23)
        revision = self.manual()["started_at"]
        self.commands.clear()
        results = await asyncio.gather(*(
            self.call(MANUAL, expected_manual_start=revision, hvac_mode="cool", temperature=value)
            for value in (21, 22)
        ), return_exceptions=True)
        self.assertEqual(results.count(None), 1, results)
        self.assertEqual(sum(isinstance(item, HomeAssistantError) for item in results), 1)
        winner = (21, 22)[results.index(None)]
        self.assertEqual(self.commands, [
            ("set_temperature", {"entity_id": self.entity, "temperature": winner}),
        ])
        self.assertNotEqual(self.manual()["started_at"], revision)
        await self.assert_rejected("boost", expected_manual_start=revision, duration_minutes=20,
                                   hvac_mode="cool", temperature=24)

    async def test_window_during_hold_blocks_edits_and_survives_resume(self):
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
        revision = self.manual()["started_at"]
        await self.scheduler.async_pause_zone(self.entity, pause_id="window", action="turn_off")
        self.commands.clear()
        await self.assert_rejected(MANUAL, expected_manual_start=revision, hvac_mode="heat", temperature=23)
        await self.assert_rejected("boost", expected_manual_start=revision, duration_minutes=15,
                                   hvac_mode="heat", temperature=24)
        await self.call(RESUME)
        self.assertEqual([item["pause_id"] for item in self.zone["pauses"]], ["window"])
        self.assertTrue(all(service == "turn_off" for service, _ in self.commands))

    async def test_off_start_uses_selected_mode_and_resume_uses_live_mode_fallback(self):
        self.zone["schedule"]["tuesday"][0].pop("hvac_mode")
        self.zone["external_change_policy"] = {"action": "until_next_block", "duration_minutes": 40}
        self.device.state = "off"
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
        self.assertEqual(self.device.state, "heat")
        self.assertEqual(self.manual()["policy"], "until_resumed")
        self.assertNotIn("until", self.manual())
        self.assertEqual(self.zone["external_change_policy"]["action"], "until_next_block")
        self.device.state = "off"
        await self.call(RESUME)
        self.assertEqual(self.device.state, "cool")
        self.assertEqual(self.device.attributes["temperature"], 19)

    async def test_old_manual_cannot_replace_new_session_after_resume(self):
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
        revision = self.manual()["started_at"]
        await self.call(RESUME)
        self.now += timedelta(minutes=1)
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="cool", temperature=23)
        await self.assert_rejected(MANUAL, expected_manual_start=revision, hvac_mode="heat", temperature=24)
        await self.assert_rejected("boost", expected_manual_start=revision, duration_minutes=5, temperature=24)

    async def test_invalid_conversion_does_not_consume_timed_boost(self):
        await self.call("boost", duration_minutes=15, temperature=21)
        revision = self.zone["override"]["started_at"]
        valid = dict(expected_boost_start=revision, hvac_mode="heat", temperature=24)
        for fields in (
            {"entity_id": "climate.unmanaged"}, {"expected_boost_start": "none"},
            {"expected_manual_start": revision}, {"target_temp_low": 18, "target_temp_high": 25},
            {"temperature": float("nan")}, {"temperature": float("inf")},
            {"hvac_mode": "heat_cool"}, {"hvac_mode": "auto"},
        ):
            with self.subTest(fields=fields):
                await self.assert_rejected(MANUAL, **{**valid, **fields})
        self.now += timedelta(minutes=15)
        await self.assert_rejected(MANUAL, **valid)

    async def test_expiry_during_transition_preparation_blocks_conversion(self):
        await self.call("boost", duration_minutes=5, temperature=21)
        revision = self.zone["override"]["started_at"]
        self.now += timedelta(minutes=5) - timedelta(microseconds=1)
        clear = self.scheduler._async_clear_room_sensor_assist

        async def cross_deadline(*args, **kwargs):
            await clear(*args, **kwargs)
            self.now += timedelta(microseconds=1)

        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", cross_deadline):
            await self.assert_rejected(MANUAL, expected_boost_start=revision,
                                       hvac_mode="heat", temperature=22)

    async def test_external_change_during_explicit_hold_supersedes_an_older_edit(self):
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
        revision = self.manual()["started_at"]
        self.now += timedelta(minutes=2)
        self.device.attributes["temperature"] = 20
        await self.scheduler.async_handle_external_climate_change(
            self.entity, changed_fields=["temperature"],
            previous={"temperature": 22}, current={"temperature": 20},
        )
        await self.assert_rejected(MANUAL, expected_manual_start=revision, hvac_mode="heat", temperature=24)

    async def test_eligibility_checked_for_start_and_each_replacement(self):
        for active in (False, True):
            if active:
                await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
                guard = {"expected_manual_start": self.manual()["started_at"]}
            else:
                guard = {"expected_boost_start": "none"}
            gates = {
                "disabled": patch.dict(self.zone, enabled=False),
                "paused": patch.dict(self.data["global_"], mode="paused"),
                "profile": patch.object(self.scheduler, "_profile_zone_behavior",
                                        return_value={"behavior": "pause"}),
                "migration": patch.object(self.storage, "temperature_migration_required", True),
                "unavailable": patch.object(self.device, "state", "unavailable"),
            }
            for name, gate in gates.items():
                with self.subTest(active=active, gate=name), gate:
                    await self.assert_rejected(MANUAL, **guard, hvac_mode="cool", temperature=23)
                    if active:
                        await self.assert_rejected("boost", **guard, hvac_mode="cool",
                                                   temperature=24, duration_minutes=10)

    async def test_existing_finite_or_external_manual_cannot_be_taken_over(self):
        for action in ("for_duration", "until_resumed"):
            with self.subTest(action=action):
                self.now += timedelta(minutes=1)
                await self.scheduler.async_update_external_change_policy(
                    self.entity, {"action": action, "duration_minutes": 30},
                )
                if action == "for_duration":
                    await self.call(MANUAL)
                else:
                    await self.scheduler.async_handle_external_climate_change(
                        self.entity, changed_fields=["temperature"],
                        previous={"temperature": 21}, current={"temperature": 20},
                    )
                revision = self.manual()["started_at"]
                await self.assert_rejected(MANUAL, expected_manual_start=revision,
                                           hvac_mode="heat", temperature=26)
                await self.assert_rejected("boost", expected_manual_start=revision,
                                           hvac_mode="heat", temperature=26, duration_minutes=20)
                await self.call(RESUME)

    async def test_failed_save_leaves_manual_intact_and_retryable(self):
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="cool", temperature=24)
        revision = self.manual()["started_at"]
        self.commands.clear()
        self.fail_save = True
        fields = dict(expected_manual_start=revision, hvac_mode="cool", temperature=23, duration_minutes=5)
        with self.assertRaisesRegex(RuntimeError, "Storage unavailable"):
            await self.call("boost", **fields)
        self.assertEqual(self.manual()["started_at"], revision)
        self.assertEqual(self.commands, [])
        self.fail_save = False
        await self.call("boost", **fields)
        self.assertEqual(self.device.attributes["temperature"], 23)

    async def test_group_member_targets_only_the_selected_destination(self):
        peer = "climate.second"
        self.hass.states[peer] = deepcopy(self.device)
        members = [self.entity, peer]
        group = {"id": "group.office", "name": "Office", "members": members,
                 "temperature_entity_id": self.entity, "delivery_mode": "selected",
                 "delivery_entity_id": peer}
        data, _ = build_group_candidate(normalize_schedule_data(None, members), members, group, self.entity)
        self.load(data, group["id"])
        await self.call(MANUAL, expected_boost_start="none", hvac_mode="heat", temperature=22)
        self.assertEqual(self.manual(group["id"])["policy"], "until_resumed")
        self.assertEqual(self.commands, [("set_temperature", {"entity_id": peer, "temperature": 22})])
        self.assertEqual(self.device.attributes["temperature"], 20)
