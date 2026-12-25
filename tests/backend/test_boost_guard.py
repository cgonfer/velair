"""Guarded Quick Boost edits use the active override as their only authority."""

import asyncio
from copy import deepcopy
from datetime import timedelta
import unittest

from . import test_boost_return as fixtures
from custom_components.velair.services import BOOST_SCHEMA


class GuardedBoostTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixtures.BoostReturnTests.asyncSetUp
    asyncTearDown = fixtures.BoostReturnTests.asyncTearDown
    track = fixtures.BoostReturnTests.track
    save = fixtures.BoostReturnTests.save
    make_scheduler = fixtures.BoostReturnTests.make_scheduler
    route_service = fixtures.BoostReturnTests.route_service
    report = fixtures.BoostReturnTests.report
    drain = fixtures.BoostReturnTests.drain
    begin_boost = fixtures.BoostReturnTests.begin_boost
    target_calls = fixtures.BoostReturnTests.target_calls
    restart = fixtures.BoostReturnTests.restart

    async def test_external_change_invalidates_targeted_revision_after_restart(self):
        await self.scheduler.async_enter_manual_adjustment(
            self.entity, temperature=23, hvac_mode="cool", expected_boost_start="none",
        )
        await self.report()
        start = self.data["zones"][self.entity]["pauses"][0]["started_at"]
        await self.restart(apply_current_schedule=False)
        await self.scheduler.async_handle_external_climate_change(
            self.entity, changed_fields=["temperature"],
            previous={"temperature": 23}, current={"temperature": 24},
        )
        with self.assertRaises(ValueError):
            await self.scheduler.async_enter_manual_adjustment(
                self.entity, temperature=25, hvac_mode="cool", expected_manual_start=start,
            )

    async def test_boost_manual_boost_switch_delivers_only_requested_temperatures(self):
        await self.begin_boost(mode="cool")
        zone = self.data["zones"][self.entity]
        initial = zone["override"]["started_at"]
        await self.scheduler.async_enter_manual_adjustment(
            self.entity, temperature=23, hvac_mode="cool", expected_boost_start=initial,
        )
        await self.report()
        held = zone["pauses"][0]["started_at"]
        self.assertNotEqual(initial, held)
        await self.scheduler.async_enter_manual_adjustment(
            self.entity, temperature=24, hvac_mode="cool", expected_manual_start=held,
        )
        await self.report()
        updated = zone["pauses"][0]["started_at"]
        self.assertNotEqual(held, updated)
        end = (self.now + timedelta(minutes=45)).isoformat()
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_zone_boost(
                self.entity, 25, end, "cool", expected_manual_start=held,
            )
        await self.scheduler.async_set_zone_boost(
            self.entity, 25, end, "cool", expected_manual_start=updated,
        )
        await self.report()
        self.assertEqual(self.persisted[-1]["zones"][self.entity]["pauses"], [])
        self.assertEqual(zone["override"]["until"], end)
        self.assertEqual([call["temperature"] for call in self.target_calls()], [23, 24, 25])

    async def test_guarded_hold_resumes_schedule_without_reviving_previous_boost(self):
        await self.begin_boost(mode="heat")
        zone = self.data["zones"][self.entity]
        previous_policy = deepcopy(zone.get("external_change_policy"))
        await self.scheduler.async_enter_manual_adjustment(
            self.entity, temperature=23, hvac_mode="heat",
            expected_boost_start=zone["override"]["started_at"],
        )
        await self.report()
        self.assertEqual(zone["pauses"][0]["manual_policy"], "until_resumed")
        self.assertEqual(zone.get("external_change_policy"), previous_policy)
        await self.scheduler.async_resume_automatic_control(self.entity)
        await self.report()
        self.assertIsNone(zone["override"])
        self.assertEqual([call["temperature"] for call in self.target_calls()], [23, 20])

    def test_only_timestamp_guard_allows_omitting_duration(self):
        data = {"entity_id": self.entity, "temperature": 21}
        with self.assertRaises(ValueError):
            BOOST_SCHEMA(data)
        for invalid in ("none", "", None, 1, "2026-01-01", "garbage"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                BOOST_SCHEMA({**data, "expected_boost_start": invalid})
        edit = {**data, "expected_boost_start": self.now.isoformat()}
        self.assertEqual(BOOST_SCHEMA(edit), edit)

    async def test_preserves_exact_end_and_restore_state_across_edits(self):
        end = (self.now + timedelta(minutes=45, seconds=17)).isoformat()
        await self.scheduler.async_set_zone_boost(
            self.entity, 22, end, "heat", expected_boost_start="none",
        )
        await self.report()
        initial = self.scheduler.get_active_overrides()[self.entity]
        self.now += timedelta(minutes=12, seconds=44)
        await self.scheduler.async_set_zone_boost(
            self.entity, 21, None, expected_boost_start=initial["started_at"],
        )
        edited = self.scheduler.get_active_overrides()[self.entity]
        self.assertEqual(edited["until"], end)
        self.assertEqual(edited["temperature"], 21)
        self.assertEqual(edited["hvac_mode"], "heat")
        self.assertEqual(edited["previous_state"], initial["previous_state"])
        replacement_end = (self.now + timedelta(minutes=10)).isoformat()
        await self.scheduler.async_set_zone_boost(
            self.entity, 21, replacement_end, expected_boost_start=edited["started_at"],
        )
        replacement = self.scheduler.get_active_overrides()[self.entity]
        self.assertEqual(replacement["until"], replacement_end)
        self.assertNotEqual(replacement["started_at"], edited["started_at"])
        for stale in ("none", edited["started_at"], initial["started_at"]):
            with self.subTest(stale=stale), self.assertRaises(ValueError):
                await self.scheduler.async_set_zone_boost(
                    self.entity, 23, end, expected_boost_start=stale,
                )
        self.assertIs(self.scheduler.get_active_overrides()[self.entity], replacement)

    async def test_queued_edit_cannot_renew_expired_boost(self):
        await self.begin_boost(mode="cool")
        active = deepcopy(self.scheduler.get_active_overrides()[self.entity])
        async with self.scheduler._zone_override_lock(self.entity):
            task = asyncio.create_task(self.scheduler.async_set_zone_boost(
                self.entity, 23, (self.now + timedelta(hours=2)).isoformat(),
                expected_boost_start=active["started_at"],
            ))
            await asyncio.sleep(0)
            self.assertFalse(task.done())
            self.now += timedelta(hours=1)
        with self.assertRaises(ValueError):
            await task
        self.assertEqual(self.data["zones"][self.entity]["override"], active)
        self.assertEqual(self.device.calls, [])
