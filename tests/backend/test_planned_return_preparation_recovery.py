"""One room's preparation failure must not withdraw a household return."""
import asyncio
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_planned_return_recovery as recovery_tests
from custom_components.velair.climate_manager import ClimateManager


class PlannedReturnPreparationRecoveryTest(unittest.IsolatedAsyncioTestCase):
    bad = "climate.room"
    healthy = ("climate.room_b", "climate.room_c")

    async def asyncSetUp(self):
        self.fixture = recovery_tests.PlannedReturnRecoveryTest()
        await self.fixture.asyncSetUp()
        self.addAsyncCleanup(self.fixture.asyncTearDown)

    async def configure(self, mode="heat", *, sensorless=False, dependent=False, same_target=False):
        fixture = self.fixture
        await fixture.reset(mode)
        self.mode = mode
        self.sensorless = sensorless
        self.scheduler, self.runtime = fixture.scheduler, fixture.runtime
        self.data, self.hass = fixture.data, fixture.hass
        self.climate, self.save = fixture.climate, fixture.save
        base = self.data["zones"][self.bad]
        away = self.scheduler._profile_by_id("away_profile")
        for entity in self.healthy:
            self.data["zones"][entity] = deepcopy(base)
            self.hass.states[entity] = deepcopy(self.hass.states[self.bad])
            self.climate.snapshots[entity] = deepcopy(self.climate.snapshots[self.bad])
            away["zones"][entity] = {"behavior": "pause", "action": "turn_off"}
        for entity in (self.bad, *self.healthy):
            self.hass.states[entity].attributes.update(
                temperature=fixture.target, min_temp=5, max_temp=35,
                temperature_unit="°C", supported_features=1)
        self.scheduler._prepare_runtime_projection(configuration=True)
        if same_target:
            config = deepcopy(self.runtime.config)
            config.update(away_target={"kind": "default"}, away_mode_id="default")
            await self.scheduler.async_update_planned_return(config)
        if sensorless:
            config = deepcopy(self.runtime.config)
            config.update(enabled=False, occupancy_entity_ids=[])
            await self.scheduler.async_update_planned_return(config)
            await self.scheduler.async_start_planned_return(
                (fixture.now + timedelta(hours=1)).isoformat())
        elif same_target:
            await fixture.presence("0")
            await fixture.advance(15 * 60)
            self.assertEqual(self.runtime.episode["state"], "away")
        else:
            await fixture.depart()
        self.arrival = datetime.fromisoformat(self.runtime.episode["return_at"])
        for zone in self.data["zones"].values():
            zone["preconditioning"]["enabled"] = True
        if dependent:
            self.data["zones"][self.healthy[0]]["preconditioning"]["master_entity_id"] = self.bad
        self.prediction = patch.object(
            self.scheduler, "_preconditioned_event_details", side_effect=lambda *args: (fixture.now, None))
        self.predict = self.prediction.start()
        self.addCleanup(self.prediction.stop)
        self.scheduler._prepare_runtime_projection(configuration=True)
        self.assertEqual(self.runtime.plans(fixture.now)[0].entity_id, self.bad)
        self.climate.calls.clear()

    async def prepare(self):
        self.runtime.refresh()
        await self.fixture.pump()
        await self.settle()

    async def settle(self):
        for _ in range(5):
            await asyncio.sleep(0)
            await self.fixture.drain_tasks()

    def prepared_entities(self):
        return {call[1] for call in self.climate.calls if call[0] == "set_temperature"}

    def assert_return_retained(self):
        self.assertEqual(self.scheduler.active_mode_id, "away")
        self.assertEqual(self.runtime.episode["state"], "away")
        self.assertIsNone(self.runtime.error)
        self.assertNotIn("cancelled", self.fixture.transitions())

    def assert_future_timer(self):
        active = self.fixture.active_timers()
        self.assertEqual(len(active), 1)
        self.assertGreater(active[0].when, self.fixture.now)
        return active[0]

    async def finish(self, *, early=False):
        if early:
            self.fixture.now += timedelta(minutes=5)
            await self.fixture.presence("1")
        else:
            await self.fixture.advance((self.arrival - self.fixture.now).total_seconds())
        self.assertIsNone(self.scheduler.active_mode_id)
        self.assertIsNone(self.runtime.error)
        if early:
            self.assertIsNone(self.runtime.episode)
        else:
            self.assertEqual(self.runtime.episode["state"], "fulfilled")
        self.assertEqual(self.fixture.transitions().count("fulfilled"), 1)

    def capability_change(self):
        """Change the adapter's real supported modes only at delivery time."""
        adapter = ClimateManager(self.hass)
        original = self.climate.async_set_temperature
        self.adapter_errors = []

        async def changed(entity, *args, **kwargs):
            if entity != self.bad:
                return await original(entity, *args, **kwargs)
            state = self.hass.states[entity]
            state.attributes["hvac_modes"] = ["off", "cool" if self.mode == "heat" else "heat"]
            try:
                return await adapter.async_set_temperature(entity, *args, **kwargs)
            except ValueError as err:
                self.adapter_errors.append(str(err))
                raise

        return patch.object(self.climate, "async_set_temperature", side_effect=changed)

    async def test_real_capability_failure_does_not_block_peers_or_early_arrival(self):
        for mode in ("heat", "cool"):
            with self.subTest(hvac_mode=mode):
                await self.configure(mode)
                with self.capability_change():
                    await self.prepare()
                    self.assertTrue(any("does not support HVAC mode" in err for err in self.adapter_errors))
                    self.assert_return_retained()
                    self.assertEqual(self.prepared_entities(), set(self.healthy))
                    self.assert_future_timer()
                    await self.finish(early=True)

    async def test_real_capability_failure_keeps_scheduled_and_sensorless_arrivals(self):
        for mode, sensorless in (("heat", False), ("cool", False), ("heat", True), ("cool", True)):
            with self.subTest(hvac_mode=mode, sensorless=sensorless):
                await self.configure(mode, sensorless=sensorless)
                with self.capability_change():
                    await self.prepare()
                    self.assertTrue(self.adapter_errors)
                    self.assert_return_retained()
                    self.assertEqual(self.prepared_entities(), set(self.healthy))
                    await self.finish()

    async def test_failed_preparation_latch_save_is_retried_without_blocking_healthy_rooms(self):
        for mode in ("heat", "cool"):
            with self.subTest(hvac_mode=mode):
                await self.configure(mode)
                failed = []
                persist = self.fixture.persist

                async def fail_one_room_marker():
                    episode = self.data["planned_return_episode"] or {}
                    if self.bad in episode.get("preparing_entities", []) and not failed:
                        failed.append(True)
                        raise OSError("room preparation marker unavailable")
                    await persist()

                self.save.side_effect = fail_one_room_marker
                await self.prepare()
                self.assertEqual(failed, [True])
                self.assert_return_retained()
                self.assertEqual(self.prepared_entities(), set(self.healthy))
                self.assertNotIn(self.bad, self.runtime.episode["preparing_entities"])
                self.assertCountEqual(self.fixture.durable["planned_return_episode"]["preparing_entities"], self.healthy)
                timer = self.assert_future_timer()
                await self.fixture.advance((timer.when - self.fixture.now).total_seconds())
                self.assert_return_retained()
                self.assertEqual(self.prepared_entities(), {self.bad, *self.healthy})
                self.assertCountEqual(self.runtime.episode["preparing_entities"], (self.bad, *self.healthy))
                await self.finish(early=True)

    async def test_repeated_room_marker_timeouts_are_bounded_and_do_not_cancel_arrival(self):
        await self.configure(sensorless=True)
        persist = self.fixture.persist

        async def fail_room_marker():
            episode = self.data["planned_return_episode"] or {}
            if self.bad in episode.get("preparing_entities", []):
                raise TimeoutError()
            await persist()

        self.save.side_effect = fail_room_marker
        await self.prepare()
        self.assert_return_retained()
        self.assertEqual(self.prepared_entities(), set(self.healthy))
        for _ in range(3):
            timer = self.assert_future_timer()
            self.assertLess(timer.when, self.arrival)
            await self.fixture.advance((timer.when - self.fixture.now).total_seconds())
            self.assert_return_retained()
        self.assertEqual(self.assert_future_timer().when, self.arrival)
        await self.finish()

    async def test_async_accepted_marker_failure_keeps_peers_running_without_redelivery(self):
        await self.configure()
        accepted = next(event for event in self.runtime.plans(self.fixture.now) if event.entity_id == self.bad)
        self.fixture.failures = 1
        self.runtime.preparation_accepted(accepted, self.scheduler._dependency_episode(), lambda: True)
        await self.settle()
        self.assert_return_retained()
        # A newly warm room no longer needs a predicted early start. Its
        # already accepted delivery still needs the metadata-only retry.
        self.hass.states[self.bad].attributes["current_temperature"] = self.fixture.target
        self.predict.side_effect = lambda entity, *args: (
            self.arrival if entity == self.bad else self.fixture.now, None)
        self.scheduler._prepare_runtime_projection(configuration=True)
        await self.prepare()
        self.assertEqual(self.prepared_entities(), set(self.healthy))
        self.assertNotIn(self.bad, self.runtime.episode["preparing_entities"])
        timer = self.assert_future_timer()
        await self.fixture.advance((timer.when - self.fixture.now).total_seconds())
        self.assertCountEqual(self.runtime.episode["preparing_entities"], (self.bad, *self.healthy))
        self.assertEqual(self.prepared_entities(), set(self.healthy))
        await self.finish(early=True)

    async def test_failed_master_does_not_release_dependent_but_independent_room_prepares(self):
        await self.configure(dependent=True)
        with self.capability_change():
            await self.prepare()
            self.assertTrue(self.adapter_errors)
            self.assert_return_retained()
            self.assertEqual(self.prepared_entities(), {self.healthy[1]})
            self.assertNotIn(self.healthy[0], self.runtime.episode["preparing_entities"])
            self.assert_future_timer()
            await self.finish(early=True)

    async def test_zone_pause_supersedes_failed_room_preparation(self):
        await self.configure()
        with self.capability_change():
            await self.prepare()
            self.assert_return_retained()
            await self.scheduler.async_pause_zone(self.bad)
            self.climate.calls.clear()
            await self.fixture.advance(5)
            self.assert_return_retained()
            self.assertNotIn(self.bad, self.prepared_entities())
            await self.finish(early=True)

    async def test_cancel_invalidates_failed_room_timer_and_queued_accepted_callback(self):
        await self.configure()
        with self.capability_change():
            await self.prepare()
            self.assert_return_retained()
            retry = self.assert_future_timer()
            old_episode = self.scheduler._dependency_episode()
            old_event = next(event for event in self.runtime.plans(self.fixture.now) if event.entity_id == self.bad)
            await self.scheduler.async_cancel_planned_return()
            await self.fixture.pump()
            snapshot = deepcopy(self.data)
            writes = self.save.await_count
            self.fixture.now = retry.when
            retry.action(self.fixture.now)
            self.runtime.preparation_accepted(old_event, old_episode, lambda: True)
            await self.fixture.pump()
            await self.settle()
            self.assertEqual(self.data, snapshot)
            self.assertEqual(self.save.await_count, writes)

    async def test_failed_dependent_does_not_suspend_healthy_master_or_independent_room(self):
        await self.configure()
        self.data["zones"][self.bad]["preconditioning"]["master_entity_id"] = self.healthy[0]
        self.scheduler._prepare_runtime_projection(configuration=True)
        with self.capability_change():
            await self.prepare()
            self.assertTrue(self.adapter_errors)
            self.assert_return_retained()
            self.assertEqual(self.prepared_entities(), set(self.healthy))
            self.assertNotIn(self.bad, self.runtime.episode["preparing_entities"])
            self.assert_future_timer()
            await self.finish(early=True)

    async def test_only_failed_room_source_update_retries_before_backoff(self):
        await self.configure()
        with self.capability_change():
            await self.prepare()
            self.assert_return_retained()
            errors = len(self.adapter_errors)
            delivered = list(self.climate.calls)
            self.runtime._state_changed(SimpleNamespace(data={"entity_id": self.healthy[0]}))
            await self.fixture.pump()
            self.assertEqual(len(self.adapter_errors), errors)
            self.assertEqual(self.climate.calls, delivered)
        self.hass.states[self.bad].attributes["hvac_modes"] = ["off", "heat", "cool"]
        self.runtime._state_changed(SimpleNamespace(data={"entity_id": self.bad}))
        await self.fixture.pump()
        await self.settle()
        self.assert_return_retained()
        self.assertEqual(self.prepared_entities(), {self.bad, *self.healthy})
        for entity in self.healthy:
            self.assertEqual(sum(call[0] == "set_temperature" and call[1] == entity
                                 for call in self.climate.calls), 1)
        await self.finish(early=True)

    async def test_temperature_only_suspension_write_failure_does_not_block_peers(self):
        await self.configure()
        original_set = self.climate.async_set_temperature

        async def temperature_only_fixture(*args, temperature_only=False, **kwargs):
            return await original_set(*args, **kwargs)

        self.enterContext(patch.object(self.climate, "async_set_temperature", new=temperature_only_fixture))
        for blocks in self.data["zones"][self.bad]["schedule"].values():
            for block in blocks:
                block.pop("hvac_mode", None)
                block["temperature_only"] = True
        self.predict.side_effect = lambda entity, *args: (
            self.fixture.now if entity == self.bad else self.arrival - timedelta(hours=1), None)
        for entity in (self.bad, *self.healthy):
            self.hass.states[entity].attributes["current_temperature"] += 0.1
        self.scheduler._prepare_runtime_projection(configuration=True)
        await self.prepare()
        self.assertEqual(self.prepared_entities(), {self.bad})
        self.assertIn(self.bad, self.runtime.episode["preparing_entities"])
        failed = []
        persist = self.fixture.persist

        async def fail_suspension_once():
            episode = self.data["planned_return_episode"] or {}
            if self.bad not in episode.get("preparing_entities", []) and not failed:
                failed.append(True)
                raise OSError("room suspension marker unavailable")
            await persist()

        self.save.side_effect = fail_suspension_once
        self.predict.side_effect = lambda *args: (self.fixture.now, None)
        for entity in self.healthy:
            self.hass.states[entity].attributes["current_temperature"] += 0.1
        self.hass.states[self.bad].state = "off"
        self.climate.current_hvac_modes[self.bad] = "off"
        self.climate.snapshots[self.bad].update(state="off", hvac_mode="off")
        self.climate.calls.clear()
        self.runtime._state_changed(SimpleNamespace(data={"entity_id": self.bad}))
        await self.fixture.pump()
        await self.settle()
        self.assertEqual(failed, [True])
        self.assert_return_retained()
        self.assertEqual(self.prepared_entities(), set(self.healthy))
        self.assertIsNone(self.runtime.target(self.bad, self.fixture.now))
        timer = self.assert_future_timer()
        await self.fixture.advance((timer.when - self.fixture.now).total_seconds())
        self.assertNotIn(self.bad, self.runtime.episode["preparing_entities"])
        self.assert_return_retained()
        await self.finish(early=True)

    async def test_arrival_restores_unchanged_healthy_targets_after_first_room_delivery_fails(self):
        for mode in ("heat", "cool"):
            with self.subTest(hvac_mode=mode):
                await self.configure(mode, same_target=True)
                comfort = self.fixture.target - 2 if mode == "cool" else self.fixture.target + 2
                for zone in self.data["zones"].values():
                    for day in zone["schedule"]:
                        zone["schedule"][day] = [
                            {"start": "00:00", "temperature": self.fixture.target, "hvac_mode": mode},
                            {"start": "21:15", "temperature": comfort, "hvac_mode": mode}]
                self.scheduler._prepare_runtime_projection(configuration=True)
                await self.prepare()
                self.assertEqual(self.prepared_entities(), {self.bad, *self.healthy})
                self.climate.calls.clear()
                original = self.scheduler._async_apply_event
                adapter = ClimateManager(self.hass)
                restored = []

                async def first_restoration_fails(event, *args, **kwargs):
                    if kwargs.get("source") == "planned_return_arrived":
                        restored.append(event.entity_id)
                        if len(restored) == 1:
                            self.hass.states[event.entity_id].attributes["hvac_modes"] = [
                                "off", "heat" if mode == "cool" else "cool"]
                            return await adapter.async_set_temperature(
                                event.entity_id, event.temperature, ensure_on=True, hvac_mode=mode)
                    return await original(event, *args, **kwargs)

                with patch.object(self.scheduler, "_async_apply_event", side_effect=first_restoration_fails):
                    await self.fixture.presence("1")
                self.assertEqual(len(restored), 3)
                self.assertIsNone(self.scheduler.active_mode_id)
                self.assertIsNone(self.runtime.episode)
                self.assertIsNone(self.runtime.error)
                self.assertEqual(self.prepared_entities(), {self.bad, *self.healthy} - {restored[0]})
                self.assertTrue(all(call[2] == self.fixture.target for call in self.climate.calls
                                    if call[0] == "set_temperature"))
                self.assertEqual(self.fixture.transitions().count("fulfilled"), 1)

    async def test_already_queued_stale_metadata_callback_does_not_clear_current_room_quarantine(self):
        await self.configure()
        with self.capability_change():
            await self.prepare()
            self.assert_return_retained()
            retry = self.assert_future_timer()
            errors, writes = len(self.adapter_errors), self.save.await_count
            old_event = next(event for event in self.runtime.plans(self.fixture.now) if event.entity_id == self.bad)
            # The task passed preparation_accepted's gate when it was queued,
            # but a newer episode now owns this room's failure and retry budget.
            await self.runtime._persist_accepted_preparation(old_event, "superseded episode")
            self.runtime.refresh()
            await self.fixture.pump()
            self.assert_return_retained()
            self.assertEqual(self.save.await_count, writes)
            self.assertEqual(len(self.adapter_errors), errors)
            self.assertEqual(self.assert_future_timer().when, retry.when)

    async def test_capability_worker_during_failed_room_retry_does_not_drop_future_peer(self):
        await self.configure()
        self.predict.side_effect = lambda entity, *args: (
            self.fixture.now + timedelta(seconds=60) if entity == self.healthy[0] else self.fixture.now,
            None)
        self.hass.states[self.healthy[0]].attributes["current_temperature"] += 0.1
        self.scheduler._prepare_runtime_projection(configuration=True)
        with self.capability_change():
            await self.prepare()
            self.assert_return_retained()
            self.assertEqual(self.prepared_entities(), {self.healthy[1]})
            await self.fixture.advance(5)
            await self.settle()
            self.assert_return_retained()
            self.assertEqual(self.prepared_entities(), {self.healthy[1]})
            await self.fixture.advance(55)
            await self.settle()
            self.assert_return_retained()
            self.assertEqual(self.prepared_entities(), set(self.healthy))
            await self.finish(early=True)

    async def test_queued_accepted_marker_does_not_write_after_same_episode_guard_expires(self):
        await self.configure()
        event = next(event for event in self.runtime.plans(self.fixture.now) if event.entity_id == self.bad)
        episode = self.scheduler._dependency_episode()
        guard = [True]
        writes = self.save.await_count
        async with self.runtime._lock:
            self.runtime.preparation_accepted(event, episode, lambda: guard[0])
            await asyncio.sleep(0)
            # The accepted request is replaced before its queued metadata task
            # obtains the lock, while the household return itself stays active.
            guard[0] = False
        await self.settle()
        self.assertEqual(self.scheduler._dependency_episode(), episode)
        self.assertEqual(self.save.await_count, writes)
        self.assertNotIn(self.bad, self.runtime.episode["preparing_entities"])
        self.assert_return_retained()
