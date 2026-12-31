"""Zone pause delivery and targeted removal under concurrent ownership."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeClimateManager, FakeHass, NOW, VelairScheduler, normalize_schedule_data
from custom_components.velair import scheduler as scheduler_module
from custom_components.velair.const import MANUAL_CONTROL_PAUSE_ID
from custom_components.velair.schedule_resources import ConfigurationResourceError


class ZonePauseActionTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.entity = "climate.desk"
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(
            state="cool", attributes={"temperature": 23, "current_temperature": 26}
        )
        self.climate = FakeClimateManager()
        self.data = normalize_schedule_data(None, [self.entity])
        self.zone = self.data["zones"][self.entity]
        self.zone["schedule"]["tuesday"] = [
            {"start": "12:00", "action": "set_temperature", "temperature": 23, "hvac_mode": "cool"},
            {"start": "19:00", "action": "set_temperature", "temperature": 20, "hvac_mode": "heat"},
        ]
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def test_overlapping_zone_saves_deliver_each_pause_and_resume(self):
        targets = {
            "climate.desk": ("cool", 23, "turn_off_once"),
            "climate.hall": ("heat", 21, "turn_off"),
            "climate.bedroom": ("heat", 19, "turn_off_once"),
        }
        data = normalize_schedule_data(None, list(targets))
        for entity, (mode, temperature, _) in targets.items():
            self.hass.states[entity] = SimpleNamespace(state=mode, attributes={})
            data["zones"][entity]["schedule"]["tuesday"] = [
                {"start": "00:00", "action": "set_temperature", "temperature": temperature, "hvac_mode": mode},
            ]

        async def save():
            # Give the other requests a chance to run during each write.
            await asyncio.sleep(0)

        scheduler = VelairScheduler(self.hass, data, self.climate, save)
        self.addAsyncCleanup(scheduler.async_stop)
        await asyncio.gather(*(
            scheduler.async_pause_zone(entity, pause_id="window", action=action)
            for entity, (_, _, action) in targets.items()
        ))
        with self.subTest(operation="pause"):
            self.assertCountEqual(self.climate.calls, [("turn_off", entity) for entity in targets])

        self.climate.calls.clear()
        await asyncio.gather(*(
            scheduler.async_resume_zone(entity, expected_pause=deepcopy(data["zones"][entity]["pauses"][0]))
            for entity in reversed(targets)
        ))
        self.assertCountEqual(self.climate.calls, [
            ("set_temperature", entity, temperature, True, mode)
            for entity, (mode, temperature, _) in targets.items()
        ])
        for entity in targets:
            self.assertFalse(data["zones"][entity]["pauses"])

    async def test_slow_device_does_not_block_another_zones_pause(self):
        entities = [self.entity, "climate.hall"]
        self.hass.states["climate.hall"] = SimpleNamespace(state="heat", attributes={})
        data = normalize_schedule_data(None, entities)
        scheduler = VelairScheduler(self.hass, data, self.climate, self.save)
        self.addAsyncCleanup(scheduler.async_stop)
        started = asyncio.Event()
        release = asyncio.Event()

        async def turn_off(entity):
            if entity == self.entity:
                started.set()
                await release.wait()
            self.climate.calls.append(("turn_off", entity))

        self.climate.async_turn_off = turn_off
        slow = asyncio.create_task(scheduler.async_pause_zone(self.entity, action="turn_off_once"))
        try:
            async with asyncio.timeout(3):
                await started.wait()
                await scheduler.async_pause_zone("climate.hall", action="turn_off_once")
            self.assertEqual(self.climate.calls, [("turn_off", "climate.hall")])
        finally:
            release.set()
            await slow

    async def test_failed_concurrent_pause_is_absent_from_the_last_saved_snapshot(self):
        entities = [self.entity, "climate.hall", "climate.bedroom"]
        data = normalize_schedule_data(None, entities)
        snapshots = []

        async def save():
            await asyncio.sleep(0)
            if len(snapshots) == 2:
                raise OSError("third write failed")
            snapshots.append(deepcopy(data))

        scheduler = VelairScheduler(self.hass, data, self.climate, save)
        self.addAsyncCleanup(scheduler.async_stop)
        first, second, third = await asyncio.gather(*(
            scheduler.async_pause_zone(entity, pause_id="window") for entity in entities
        ), return_exceptions=True)
        self.assertIsNone(first)
        self.assertIsNone(second)
        self.assertIsInstance(third, OSError)
        restored = normalize_schedule_data(snapshots[-1], entities)
        for current in (data, restored):
            for entity in entities[:2]:
                self.assertEqual(current["zones"][entity]["pauses"][0]["pause_id"], "window")
            self.assertFalse(current["zones"]["climate.bedroom"]["pauses"])
            self.assertIsNone(current["zones"]["climate.bedroom"]["override"])

    async def test_policy_save_cannot_commit_a_failed_resume_of_another_zone(self):
        entities = [self.entity, "climate.hall"]
        data = normalize_schedule_data(None, entities)
        scheduler = VelairScheduler(self.hass, data, self.climate, self.save)
        self.addAsyncCleanup(scheduler.async_stop)
        await scheduler.async_pause_zone(self.entity, pause_id="window")
        snapshots = []

        async def save():
            await asyncio.sleep(0)
            if snapshots:
                raise OSError("resume failed")
            snapshots.append(deepcopy(data))

        self.save.side_effect = save
        policy, resume = await asyncio.gather(
            scheduler.async_update_external_change_policy("climate.hall", {"action": "until_next_block"}),
            scheduler.async_resume_zone(self.entity, pause_id="window"),
            return_exceptions=True,
        )
        self.assertEqual(policy["action"], "until_next_block")
        self.assertIsInstance(resume, OSError)
        restored = normalize_schedule_data(snapshots[0], entities)
        for current in (data, restored):
            self.assertEqual(current["zones"][self.entity]["pauses"][0]["pause_id"], "window")
            self.assertEqual(current["zones"]["climate.hall"]["external_change_policy"]["action"], "until_next_block")

    async def test_only_new_once_reason_turns_off_even_after_reload(self):
        await self.scheduler.async_pause_zone(self.entity, pause_id="quiet")
        await self.scheduler.async_pause_zone(self.entity, pause_id="away", action="turn_off_once")
        self.assertEqual(self.climate.calls, [("turn_off", self.entity)])
        self.assertEqual(self.zone["override"]["action"], "turn_off_once")
        self.assertFalse(self.scheduler.is_maintaining_off(self.entity))
        self.climate.calls.clear()
        await self.scheduler.async_pause_zone(
            self.entity, pause_id="away", action="turn_off_once", until_next_block=True,
        )
        restored = normalize_schedule_data(deepcopy(self.data), [self.entity])
        scheduler = VelairScheduler(self.hass, restored, self.climate, self.save)
        self.addAsyncCleanup(scheduler.async_stop)
        await scheduler.async_start(apply_current_schedule=True)
        await scheduler.async_pause_zone(
            self.entity, pause_id="away", action="turn_off_once", until_next_block=True,
        )
        await scheduler.async_resume_zone(self.entity, pause_id="quiet")
        self.assertEqual(restored["zones"][self.entity]["override"]["action"], "turn_off_once")
        self.assertEqual(self.climate.calls, [])
        boundary = NOW + timedelta(hours=1)
        with patch.object(scheduler_module.dt_util, "now", return_value=boundary):
            await scheduler._handle_timer(boundary)
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity, 20, True, "heat")])

    async def test_external_on_cannot_be_undone_by_an_off_retry(self):
        for policy in ("keep_automatic", "for_duration", "until_next_block"):
            with self.subTest(policy=policy):
                await self.scheduler.async_update_external_change_policy(self.entity, {"action": policy})
                self.climate.calls.clear()
                await self.scheduler.async_pause_zone(self.entity, action="turn_off_once")
                await self.scheduler.async_handle_external_climate_change(
                    self.entity, changed_fields=["hvac_mode"],
                    previous={"hvac_mode": "off"}, current={"hvac_mode": "cool"},
                )
                self.assertEqual(self.climate.calls, [("turn_off", self.entity)])
                self.assertIsNone(self.scheduler._resolve_authoritative_delivery_event(self.entity))
                self.assertFalse(self.scheduler._climate_delivery.is_deferred(self.entity))
                self.assertEqual(self.scheduler.get_zone_runtime_statuses()[self.entity]["control_mode"], "automatic")
                await self.scheduler.async_resume_zone(self.entity, expected_pause=self.zone["pauses"][0])
                self.assertEqual(self.climate.calls[-1], ("set_temperature", self.entity, 23, True, "cool"))

    async def test_failed_attempt_does_not_cancel_expiry_or_register_a_retry(self):
        self.climate.async_turn_off = AsyncMock(side_effect=scheduler_module.HomeAssistantError("blocked"))
        with self.assertLogs(scheduler_module.__name__, level="WARNING"):
            await self.scheduler.async_pause_zone(self.entity, action="turn_off_once", until_next_block=True)
        self.assertFalse(self.scheduler._climate_delivery.is_deferred(self.entity))
        self.assertEqual(self.zone["override"]["action"], "turn_off_once")
        boundary = NOW + timedelta(hours=1)
        with patch.object(scheduler_module.dt_util, "now", return_value=boundary):
            await self.scheduler._handle_timer(boundary)
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity, 20, True, "heat")])
        self.climate.async_turn_off.assert_awaited_once()

    async def test_targeted_unnamed_resume_keeps_later_owner_and_guard(self):
        await self.scheduler.async_pause_zone(self.entity, action="turn_off_once")
        selected = dict(self.zone["pauses"][0])
        await self.scheduler.async_pause_zone(self.entity, action="turn_off", pause_id="window")
        owner = dict(self.zone["pauses"][1])
        self.climate.calls.clear()
        await self.scheduler.async_resume_zone(self.entity, expected_pause=selected)
        self.assertEqual(self.zone["pauses"], [owner])
        self.assertTrue(self.scheduler.is_maintaining_off(self.entity))
        self.assertTrue(self.scheduler._climate_delivery.is_deferred(self.entity))
        with self.assertRaises(ConfigurationResourceError):
            await self.scheduler.async_resume_zone(self.entity, expected_pause=selected)
        self.assertEqual(self.climate.calls, [])
        await self.scheduler.async_resume_zone(self.entity, expected_pause=owner)
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity, 23, True, "cool")])

    async def test_guarded_pause_creation_rejects_all_active_owners(self):
        for owner in (None, "window", MANUAL_CONTROL_PAUSE_ID):
            with self.subTest(owner=owner):
                manual = owner == MANUAL_CONTROL_PAUSE_ID
                await self.scheduler.async_pause_zone(
                    self.entity, expected_unpaused=True, pause_id=owner, internal=manual,
                )
                selected = deepcopy(self.zone["pauses"])
                self.save.reset_mock()
                for requested in (None, "window"):
                    with self.assertRaises(ConfigurationResourceError):
                        await self.scheduler.async_pause_zone(
                            self.entity, pause_id=requested, action="turn_off_once", expected_unpaused=True,
                        )
                self.save.assert_not_awaited()
                self.assertEqual(self.zone["pauses"], selected)
                self.assertEqual(self.climate.calls, [])
                await self.scheduler.async_resume_zone(
                    self.entity, pause_id=owner, internal=manual, apply_current_schedule=False,
                )

    async def test_expiry_preserves_an_off_request_waiting_for_reconnect(self):
        self.hass.states[self.entity].state = "unavailable"
        await self.scheduler.async_pause_zone(self.entity, action="turn_off_once", until_next_block=True)
        self.assertFalse(self.scheduler._climate_delivery.is_deferred(self.entity))
        await self.scheduler.async_pause_zone(self.entity, action="turn_off", pause_id="window")
        self.assertTrue(self.scheduler._climate_delivery.is_deferred(self.entity))
        boundary = NOW + timedelta(hours=1)
        with patch.object(scheduler_module.dt_util, "now", return_value=boundary):
            await self.scheduler._handle_timer(boundary)
        self.assertEqual(self.zone["override"]["pause_id"], "window")
        self.assertTrue(self.scheduler._climate_delivery.is_deferred(self.entity))
        self.assertEqual(self.climate.calls, [])

    async def test_once_cancels_boost_and_assist_without_restoring_temporary_target(self):
        self.climate.snapshots[self.entity] = {"hvac_mode": "cool", "temperature": 23}
        await self.scheduler.async_set_zone_boost(
            self.entity, 20, (NOW + timedelta(hours=2)).isoformat(), hvac_mode="cool",
        )
        self.scheduler._room_sensor_assist_states[self.entity] = scheduler_module._RoomSensorAssistState(
            entity_id=self.entity, target_temperature=20, applied_temperature=18, applied_offset=-2,
            direction="cool", hvac_mode="cool", room_temperature_entity_id="sensor.desk_temperature",
            weekday="tuesday", start="12:00",
        )
        self.climate.calls.clear()
        await self.scheduler.async_pause_zone(self.entity, action="turn_off_once")
        self.assertNotIn(self.entity, self.scheduler._room_sensor_assist_states)
        self.assertEqual(self.climate.calls, [("turn_off", self.entity)])
        await self.scheduler.async_resume_zone(self.entity)
        self.assertEqual(self.climate.calls[-1], ("set_temperature", self.entity, 23, True, "cool"))

    async def test_resume_rejects_stale_expired_and_reserved_reason(self):
        await self.scheduler.async_pause_zone(self.entity, pause_id="window", until_next_block=True)
        selected = dict(self.zone["pauses"][0])
        self.save.reset_mock()
        for changes in ({"started_at": "old"}, {"action": "turn_off"}, {"until": None},
                        {"pause_id": "other"}, {"pause_id": MANUAL_CONTROL_PAUSE_ID}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                await self.scheduler.async_resume_zone(self.entity, expected_pause={**selected, **changes})
        with self.assertRaises(ValueError):
            await self.scheduler.async_resume_zone(self.entity, expected_pause=selected, resume_all=True)
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW + timedelta(hours=1)):
            with self.assertRaises(ConfigurationResourceError):
                await self.scheduler.async_resume_zone(self.entity, expected_pause=selected)
        self.save.assert_not_awaited()
        self.assertEqual(self.zone["pauses"], [selected])
        self.assertEqual(self.climate.calls, [])
