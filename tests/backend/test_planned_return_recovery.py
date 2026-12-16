"""Arrival persistence and lifecycle recovery without another presence transition."""
import asyncio
from copy import deepcopy
from datetime import datetime, timedelta, UTC
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import (
    FakeClimateManager,
    FakeHass,
    VelairScheduler,
    empty_week_schedule,
    normalize_schedule_data,
    scheduler_module,
)
from custom_components.velair import planned_return as planned_return_module
from custom_components.velair.models import default_planned_return


class PlannedReturnRecoveryTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.scheduler = None
        self.timers = []
        self.tasks = []
        self.now = datetime(2026, 12, 4, 8, tzinfo=UTC)
        self.clock = patch.object(scheduler_module.dt_util, "now", side_effect=lambda: self.now)
        self.timer_patch = patch.object(
            planned_return_module, "async_track_point_in_time", side_effect=self.track_timer)
        self.clock.start()
        self.timer_patch.start()
        await self.reset()

    async def asyncTearDown(self):
        try:
            await self.scheduler.async_stop()
            await self.drain_tasks()
        finally:
            self.timer_patch.stop()
            self.clock.stop()

    async def reset(self, hvac_mode="heat"):
        if self.scheduler is not None:
            await self.scheduler.async_stop()
            await self.drain_tasks()
        self.now = datetime(2026, 12, 4, 8, tzinfo=UTC)
        self.timers.clear()
        self.hass = FakeHass()
        self.hass.async_create_task = self.create_task
        self.hass.states["zone.home"] = SimpleNamespace(state="1", attributes={})
        self.hass.states["climate.room"] = SimpleNamespace(
            state=hvac_mode,
            attributes={"current_temperature": 28 if hvac_mode == "cool" else 16,
                        "hvac_modes": ["off", "heat", "cool"]})
        self.climate = FakeClimateManager()
        self.target = 24 if hvac_mode == "cool" else 20
        self.climate.snapshots["climate.room"] = {
            "state": hvac_mode, "hvac_mode": hvac_mode, "temperature": self.target}
        schedule = empty_week_schedule()
        for day in schedule:
            schedule[day] = [{"start": "00:00", "temperature": self.target, "hvac_mode": hvac_mode}]
        self.data = normalize_schedule_data(
            {"zones": {"climate.room": {"enabled": True, "schedule": schedule}}},
            ["climate.room"])
        self.failures = 0
        self.storage_error = OSError("arrival storage unavailable")
        self.fail_cleanup = False
        self.durable = None
        self.save = AsyncMock(side_effect=self.persist)
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)
        self.runtime = self.scheduler._planned_return
        await self.scheduler.async_set_profile({
            "key": "away_profile", "name": "Away", "color": "#336699",
            "zones": {"climate.room": {"behavior": "pause", "action": "turn_off"}}})
        await self.scheduler.async_set_velair_mode({
            "key": "away", "name": "Away", "profile_ids": ["away_profile"]})
        config = default_planned_return()
        config.update(enabled=True, occupancy_entity_ids=["zone.home"], absence_delay_minutes=15,
                      away_target={"kind": "mode", "id": "away"}, away_mode_id="away")
        for day in config["weekly"]:
            config["weekly"][day] = "21:15"
        await self.scheduler.async_update_planned_return(config)
        await self.pump()

    async def persist(self):
        if self.failures:
            self.failures -= 1
            raise self.storage_error
        if self.fail_cleanup and self.data["planned_return_episode"] is None:
            self.fail_cleanup = False
            raise OSError("arrival cleanup unavailable")
        self.durable = deepcopy(self.data)

    def create_task(self, awaitable):
        task = asyncio.create_task(awaitable)
        self.tasks.append(task)
        return task

    async def drain_tasks(self):
        while self.tasks:
            tasks, self.tasks = self.tasks, []
            await asyncio.gather(*tasks)

    def track_timer(self, _hass, action, when):
        timer = SimpleNamespace(action=action, when=when, active=True)
        self.timers.append(timer)

        def cancel():
            timer.active = False

        return cancel

    def active_timers(self):
        return [timer for timer in self.timers if timer.active]

    async def pump(self):
        for _ in range(20):
            await self.drain_tasks()
            due = sorted((t for t in self.active_timers() if t.when <= self.now), key=lambda t: t.when)
            if not due:
                return
            timer = due[0]
            timer.active = False
            timer.action(self.now)
        self.fail("Planned Return repeatedly scheduled an already-due timer")

    async def presence(self, count):
        self.hass.states["zone.home"].state = count
        self.runtime._state_changed(SimpleNamespace(data={"entity_id": "zone.home"}))
        await self.pump()

    async def advance(self, seconds):
        self.now += timedelta(seconds=seconds)
        await self.pump()

    async def depart(self):
        await self.presence("0")
        await self.advance(15 * 60)
        self.assertEqual(self.scheduler.active_mode_id, "away")
        self.assertEqual(self.runtime.episode["state"], "away")
        self.climate.calls.clear()

    def transitions(self):
        return [data["transition"] for _, data in self.hass.bus.events
                if data.get("event") == "planned_return_changed"]

    def assert_pending_arrival(self, accepted):
        self.assertEqual(self.scheduler.active_mode_id, "away")
        self.assertEqual(self.runtime.episode, accepted)
        self.assertEqual(self.durable["planned_return_episode"], accepted)
        self.assertIsNotNone(self.runtime.error)
        self.assertNotIn("cancelled", self.transitions())

    async def test_early_arrival_save_failure_retries_without_presence_change(self):
        for mode in ("heat", "cool"):
            with self.subTest(hvac_mode=mode):
                await self.reset(mode)
                await self.depart()
                accepted = deepcopy(self.runtime.episode)
                self.failures = 1
                await self.presence("1")
                self.assert_pending_arrival(accepted)
                self.assertEqual(len(self.active_timers()), 1)
                self.assertEqual(self.active_timers()[0].when, self.now + timedelta(seconds=5))
                self.assertEqual(self.climate.calls, [])
                await self.advance(5)
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertIsNone(self.runtime.episode)
                self.assertIsNone(self.runtime.error)
                self.assertEqual(self.transitions().count("fulfilled"), 1)
                self.assertTrue(any(call[0] == "set_temperature" and call[2] == self.target and call[4] == mode
                                    for call in self.climate.calls))

    async def test_due_sensorless_arrival_retries_and_keeps_fulfilled_latch(self):
        for mode in ("heat", "cool"):
            with self.subTest(hvac_mode=mode):
                await self.reset(mode)
                config = deepcopy(self.runtime.config)
                config.update(enabled=False, occupancy_entity_ids=[])
                await self.scheduler.async_update_planned_return(config)
                await self.scheduler.async_start_planned_return((self.now + timedelta(hours=1)).isoformat())
                accepted = deepcopy(self.runtime.episode)
                self.climate.calls.clear()
                self.failures = 1
                await self.advance(60 * 60)
                self.assert_pending_arrival(accepted)
                await self.advance(5)
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertEqual(self.runtime.episode["state"], "fulfilled")
                self.assertEqual(self.durable["planned_return_episode"]["state"], "fulfilled")
                self.assertIsNone(self.runtime.error)
                self.assertEqual(self.active_timers(), [])
                self.assertTrue(any(call[0] == "set_temperature" and call[2] == self.target and call[4] == mode
                                    for call in self.climate.calls))

    async def test_repeated_storage_failures_are_bounded_and_preserve_intent(self):
        await self.depart()
        accepted = deepcopy(self.runtime.episode)
        self.failures = 20
        await self.presence("1")
        for delay in (5, 30, 120):
            self.assert_pending_arrival(accepted)
            self.assertEqual(len(self.active_timers()), 1)
            self.assertEqual(self.active_timers()[0].when, self.now + timedelta(seconds=delay))
            await self.advance(delay)
        self.assert_pending_arrival(accepted)
        self.assertEqual(self.active_timers(), [])
        attempts = self.save.await_count
        await self.advance(24 * 60 * 60)
        self.assertEqual(self.save.await_count, attempts)
        self.assertEqual(self.transitions().count("error"), 1)
        self.failures = 0
        await self.presence("2")
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.episode)
        self.assertIsNone(self.runtime.error)

    async def test_reload_recovers_persisted_failed_arrival(self):
        await self.depart()
        self.failures = 1
        await self.presence("1")
        stored = normalize_schedule_data(deepcopy(self.durable), ["climate.room"])
        await self.scheduler.async_stop()
        self.data = stored
        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, self.save)
        self.runtime = self.scheduler._planned_return
        await self.scheduler.async_start()
        await self.pump()
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.episode)
        self.assertIsNone(self.runtime.error)

    async def test_empty_message_timeouts_do_not_bypass_bounded_backoff(self):
        await self.depart()
        accepted = deepcopy(self.runtime.episode)
        self.storage_error = TimeoutError()
        self.failures = 20
        await self.presence("1")
        for delay in (5, 30, 120):
            self.assert_pending_arrival(accepted)
            self.assertEqual(self.runtime.status()["state"], "error")
            self.assertEqual(len(self.active_timers()), 1)
            self.assertEqual(self.active_timers()[0].when, self.now + timedelta(seconds=delay))
            await self.advance(delay)
        self.assert_pending_arrival(accepted)
        self.assertEqual(self.active_timers(), [])

    async def test_stop_and_start_recovers_failed_arrival_without_presence_change(self):
        await self.depart()
        self.failures = 1
        await self.presence("1")
        accepted = deepcopy(self.runtime.episode)
        await self.scheduler.async_stop()
        self.assertEqual(self.runtime.episode, accepted)
        self.assertEqual(self.active_timers(), [])
        await self.scheduler.async_start()
        await self.pump()
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.episode)
        self.assertIsNone(self.runtime.error)

    async def test_explicit_arrival_failure_retries_without_occupied_source(self):
        await self.depart()
        accepted = deepcopy(self.runtime.episode)
        self.failures = 1
        with self.assertRaisesRegex(OSError, "arrival storage unavailable"):
            await self.scheduler.async_arrive_planned_return()
        self.assert_pending_arrival(accepted)
        self.assertEqual(len(self.active_timers()), 1)
        await self.advance(5)
        self.assertEqual(self.runtime.occupancy(), "away")
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertEqual(self.runtime.episode["state"], "fulfilled")
        self.assertIsNone(self.runtime.error)
        self.assertEqual(self.transitions().count("fulfilled"), 1)

    async def test_stop_during_arrival_retains_episode_until_restart_commits_destination(self):
        for mode, at_deadline in (("heat", False), ("cool", False), ("heat", True), ("cool", True)):
            with self.subTest(hvac_mode=mode, at_deadline=at_deadline):
                await self.reset(mode)
                await self.depart()
                accepted = deepcopy(self.runtime.episode)
                if at_deadline:
                    self.now = self.now.replace(hour=21, minute=15)
                entered, release = asyncio.Event(), asyncio.Event()
                expire = self.scheduler._async_expire_preconditioning_sessions

                async def pause_expiry(*args, **kwargs):
                    entered.set()
                    await release.wait()
                    return await expire(*args, **kwargs)

                with patch.object(self.scheduler, "_async_expire_preconditioning_sessions", side_effect=pause_expiry):
                    arrival = asyncio.create_task(self.presence("1"))
                    try:
                        await asyncio.wait_for(entered.wait(), 2)
                        await self.scheduler.async_stop()
                    finally:
                        release.set()
                        await asyncio.wait_for(arrival, 2)
                self.assertEqual(self.runtime.episode, accepted)
                self.assertEqual(self.durable["planned_return_episode"], accepted)
                self.assertEqual(self.scheduler.active_mode_id, "away")
                self.assertEqual(self.active_timers(), [])
                self.assertEqual(self.climate.calls, [])
                await self.scheduler.async_start()
                await self.pump()
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertIsNone(self.runtime.episode)
                self.assertEqual(self.transitions().count("fulfilled"), 1)

    async def test_failed_cleanup_retries_without_reselecting_or_redelivering_destination(self):
        await self.depart()
        self.fail_cleanup = True
        with patch.object(self.runtime, "_select", wraps=self.runtime._select) as select:
            await self.presence("1")
            self.assertIsNone(self.scheduler.active_mode_id)
            self.assertEqual(self.runtime.episode["state"], "fulfilled")
            self.assertEqual(self.durable["planned_return_episode"]["state"], "fulfilled")
            self.assertIsNotNone(self.runtime.error)
            delivered = list(self.climate.calls)
            self.assertEqual(select.await_count, 1)
            await self.advance(5)
            self.assertIsNone(self.runtime.episode)
            self.assertIsNone(self.runtime.error)
            self.assertEqual(self.climate.calls, delivered)
            self.assertEqual(select.await_count, 1)
        self.assertEqual(self.transitions().count("fulfilled"), 1)

    async def test_stop_after_destination_commit_does_not_restore_away_or_complete_twice(self):
        await self.depart()
        entered, release = asyncio.Event(), asyncio.Event()
        complete = self.scheduler._async_complete_profile_transition

        async def pause_delivery(*args, **kwargs):
            entered.set()
            await release.wait()
            return await complete(*args, **kwargs)

        with patch.object(self.scheduler, "_async_complete_profile_transition", side_effect=pause_delivery):
            arrival = asyncio.create_task(self.presence("1"))
            try:
                await asyncio.wait_for(entered.wait(), 2)
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertEqual(self.durable["planned_return_episode"]["state"], "fulfilled")
                self.assertEqual(self.transitions().count("fulfilled"), 1)
                await self.scheduler.async_stop()
            finally:
                release.set()
                await asyncio.wait_for(arrival, 2)
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertEqual(self.active_timers(), [])
        await self.scheduler.async_start()
        await self.pump()
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.episode)
        self.assertEqual(self.transitions().count("fulfilled"), 1)

    async def test_cancel_during_retry_withdraws_recovery_and_stale_callback(self):
        await self.depart()
        self.failures = 1
        await self.presence("1")
        self.assertEqual(len(self.active_timers()), 1)
        retry = self.active_timers()[0]
        await self.scheduler.async_cancel_planned_return()
        await self.pump()
        self.assertFalse(retry.active)
        selection = deepcopy(self.scheduler.profile_selection)
        episode = deepcopy(self.runtime.episode)
        writes = self.save.await_count
        self.now += timedelta(seconds=5)
        retry.action(self.now)
        await self.pump()
        self.assertEqual(self.scheduler.profile_selection, selection)
        self.assertEqual(self.runtime.episode, episode)
        self.assertEqual(self.save.await_count, writes)

    async def test_explicit_mode_selection_supersedes_failed_return(self):
        await self.depart()
        self.failures = 1
        await self.presence("1")
        self.assertEqual(len(self.active_timers()), 1)
        retry = self.active_timers()[0]
        await self.scheduler.async_select_velair_mode("away")
        await self.pump()
        self.assertEqual(self.scheduler.active_mode_id, "away")
        self.assertIsNone(self.runtime.episode)
        writes = self.save.await_count
        self.now += timedelta(seconds=5)
        retry.action(self.now)
        await self.pump()
        self.assertEqual(self.scheduler.active_mode_id, "away")
        self.assertIsNone(self.runtime.episode)
        self.assertEqual(self.save.await_count, writes)

    async def test_presence_refresh_can_recover_before_retry_without_duplicate_completion(self):
        await self.depart()
        self.failures = 1
        await self.presence("1")
        self.assertEqual(len(self.active_timers()), 1)
        retry = self.active_timers()[0]
        await self.presence("2")
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.episode)
        writes = self.save.await_count
        delivered = list(self.climate.calls)
        self.now += timedelta(seconds=5)
        retry.action(self.now)
        await self.pump()
        self.assertEqual(self.save.await_count, writes)
        self.assertEqual(self.climate.calls, delivered)
        self.assertEqual(self.transitions().count("fulfilled"), 1)
