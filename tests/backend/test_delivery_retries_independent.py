"""Exercise per-zone retry choices through scheduler, HA calls and reports."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import (
    FakeHass, NOW, VelairScheduler, empty_week_schedule, normalize_schedule_data, scheduler_module,
)
from . import test_runtime_diagnostics as diagnostics_tests
from . import test_unload as unload_tests
from custom_components.velair import api, climate_delivery
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.models import serialize_schedule_data
from homeassistant.exceptions import HomeAssistantError


HEAT = "climate.study"
COOL = "climate.loft"
SETTING = "automatic_delivery_retries"


class DeliveryRetryAcceptanceTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.now = NOW
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.enterContext(patch.object(climate_delivery, "RETRY_DELAYS", (0, 0)))
        self.enterContext(patch.object(climate_delivery, "FINAL_CONFIRMATION_DELAY", 0))
        self.hass = FakeHass()
        self.hass.loop = asyncio.get_running_loop()
        self.hass.services.async_call = self.service
        self.subscribers = {}
        self.enterContext(patch.object(climate_delivery, "async_track_state_change_event", self.track))
        self.failures = set()
        self.sent = {HEAT: [], COOL: []}
        self.modes = {HEAT: [], COOL: []}
        self.saves = []
        zones = {}
        for entity, mode, target in ((HEAT, "heat", 21), (COOL, "cool", 24)):
            self.hass.states[entity] = SimpleNamespace(state=mode, attributes={
                "temperature": 22, "current_temperature": 22, "supported_features": 1,
                "hvac_modes": ["off", "cool", "heat"], "target_temp_step": 0.5,
                "min_temp": 5, "max_temp": 32,
            })
            zones[entity] = {"enabled": True, "schedule": {"tuesday": [
                {"start": "17:00", "temperature": target, "hvac_mode": mode},
                {"start": "19:00", "temperature": target + 1, "hvac_mode": mode},
            ]}}
        self.load({"zones": zones})

    def load(self, saved):
        self.data = normalize_schedule_data(saved, [HEAT, COOL])
        self.diagnostics = diagnostics_tests.diagnostics_module.RuntimeDiagnosticsManager(
            self.hass, [HEAT, COOL],
        )
        self.addCleanup(self.diagnostics.async_stop)
        self.delivery = climate_delivery.ClimateDeliveryCoordinator(
            self.hass, self.diagnostics.observe_delivery,
        )
        self.scheduler = VelairScheduler(
            self.hass, self.data, ClimateManager(self.hass), self.save, self.delivery,
        )
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def save(self):
        self.saves.append(deepcopy(serialize_schedule_data(self.data)))

    async def service(self, domain, name, data, **kwargs):
        if domain == "climate" and name == "set_hvac_mode":
            self.modes[data["entity_id"]].append(data["hvac_mode"])
        if domain == "climate" and name == "set_temperature":
            entity = data["entity_id"]
            self.sent[entity].append(data["temperature"])
            if entity in self.failures:
                raise HomeAssistantError("Device did not accept target")
            # Service succeeded, but state changes arrive separately.

    def track(self, hass, entities, callback):
        self.subscribers[callback] = tuple(entities)
        return lambda: self.subscribers.pop(callback, None)

    def report(self, entity, mode, temperature=22):
        old = self.hass.states[entity]
        new = SimpleNamespace(state=mode, attributes={**old.attributes, "temperature": temperature})
        self.hass.states[entity] = new
        event = SimpleNamespace(data={"entity_id": entity, "old_state": old, "new_state": new})
        for callback, entities in list(self.subscribers.items()):
            if entity in entities:
                callback(event)

    async def drain(self):
        # Allow zero-delay timers, retry workers and their completion callbacks to run.
        for _ in range(30):
            await asyncio.sleep(0)

    async def test_saved_switch_and_legacy_default_control_real_calls_after_reload(self):
        runtime = {
            "entry": SimpleNamespace(data={}, options={}),
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(data=self.data, temperature_migration_required=False,
                                       _climate_entities=[HEAT, COOL]),
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        message = {"id": 7, "type": "velair/update_zone_delivery_retries",
                   "entity_id": COOL, SETTING: False, "expected_revision": 0}
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_update_zone_delivery_retries(self.hass, connection, message)
            connection.send_error.assert_not_called()
            response = connection.send_result.call_args.args[1]
            self.assertIs(response["zones"][COOL][SETTING], False)
            self.assertIs(response["zones"][HEAT].get(SETTING, True), True)
            await api.ws_update_zone_delivery_retries(self.hass, connection, {**message, SETTING: True})
            self.assertEqual(connection.send_error.call_args.args[1], "revision_conflict")
        with self.assertRaises(ValueError):
            await self.scheduler.async_update_zone_delivery_retries("climate.unknown", False, 1)
        self.assertEqual(len(self.saves), 1)
        self.assertEqual(self.sent, {HEAT: [], COOL: []})
        await self.scheduler.async_stop()
        self.load(self.saves[0])
        await self.scheduler.async_apply_current_schedule()
        await self.drain()
        self.assertEqual(self.sent, {HEAT: [21, 21, 21], COOL: [24]})
        self.assertEqual(self.modes, {HEAT: ["heat"] * 3, COOL: ["cool"]})
        evidence = self.diagnostics._delivery[COOL]
        self.assertEqual(evidence["confirmation"]["status"], "unconfirmed")
        self.assertEqual(evidence["confirmation"]["retry_count"], 0)
        self.report(COOL, "cool", 24)
        await self.drain()
        self.assertEqual(evidence["confirmation"]["status"], "confirmed")
        self.assertEqual(self.sent[COOL], [24])

    async def test_first_connection_uses_current_block_but_later_flaps_do_not_replay(self):
        await self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0)
        self.report(HEAT, "unavailable")
        await self.scheduler.async_apply_current_schedule(HEAT)
        await self.drain()
        self.assertFalse(self.sent[HEAT])
        self.now += timedelta(hours=1)
        self.report(HEAT, "heat", 20)
        await self.drain()
        self.assertEqual(self.sent[HEAT], [22])
        self.report(HEAT, "unknown")
        self.report(HEAT, "heat", 20)
        await self.drain()
        self.assertEqual(self.sent[HEAT], [22])
        self.report(HEAT, "heat", 22)
        self.assertEqual(self.diagnostics._delivery[HEAT]["confirmation"]["status"], "confirmed")

    async def test_editing_inactive_assist_preserves_which_targets_were_already_sent(self):
        await self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0)
        await self.scheduler.async_update_zone_delivery_retries(COOL, False, 1)
        self.report(COOL, "unavailable")
        await self.scheduler.async_apply_current_schedule()
        await self.drain()
        self.assertEqual(self.sent, {HEAT: [21], COOL: []})
        for entity in (HEAT, COOL):
            await self.scheduler.async_update_zone_preconditioning(
                entity, {"enabled": False, "room_sensor_assist_max_delta": 3},
            )
        self.assertEqual(self.sent, {HEAT: [21], COOL: []})
        self.report(HEAT, "unavailable")
        self.report(HEAT, "heat", 20)
        self.report(COOL, "cool")
        await self.drain()
        self.assertEqual(self.sent, {HEAT: [21], COOL: [24]})

    async def test_disable_after_failure_stops_retry_but_next_block_gets_its_own_attempt(self):
        self.failures.add(COOL)
        with self.assertLogs(climate_delivery.__name__, level="WARNING"):
            await self.scheduler.async_apply_current_schedule(COOL)
            await self.scheduler.async_update_zone_delivery_retries(COOL, False, 0)
            await self.drain()
            self.report(COOL, "unavailable")
            self.report(COOL, "cool")
            await self.drain()
            self.assertEqual(self.sent[COOL], [24])
            self.now += timedelta(hours=1)
            await self.scheduler._handle_timer(self.now)
            await self.drain()
            await self.scheduler._handle_timer(self.now)
            await self.drain()
        self.assertEqual(self.sent[COOL], [24, 25])
        self.assertEqual(self.diagnostics._delivery[COOL]["retry_count"], 0)
        self.assertTrue(self.diagnostics._delivery[COOL]["last_error"])

    async def test_failed_disable_does_not_cancel_pending_confirmation_or_retries(self):
        await self.scheduler.async_apply_current_schedule(HEAT)
        with patch.object(self.scheduler, "_async_save_data", AsyncMock(side_effect=OSError)):
            with self.assertRaises(OSError):
                await self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0)
        await self.drain()
        self.assertEqual(self.sent[HEAT], [21, 21, 21])
        self.assertEqual(self.data["configuration_revision"], 0)
        self.assertIs(self.data["zones"][HEAT].get(SETTING, True), True)

    async def test_profile_distinguishes_failed_single_attempt_from_unsent_target(self):
        await self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0)
        await self.scheduler.async_update_zone_delivery_retries(COOL, False, 1)
        await self.scheduler.async_set_profile({
            "key": "away", "name": "Away", "zones": {
                entity: {"behavior": "schedule", "schedule": {**empty_week_schedule(), "tuesday": [
                    {"start": "17:00", "temperature": target, "hvac_mode": mode},
                ]}}
                for entity, target, mode in ((HEAT, 18, "heat"), (COOL, 27, "cool"))
            },
        })
        self.failures.add(COOL)
        self.report(HEAT, "unavailable")
        with self.assertLogs(climate_delivery.__name__, level="WARNING"):
            await self.scheduler.async_activate_profile("away")
            await self.drain()
        self.assertEqual(self.sent, {COOL: [27], HEAT: []})
        status = self.scheduler.operation_status
        self.assertEqual(status["deferred_entity_ids"], [HEAT])
        self.assertEqual(status["failed_entity_ids"], [COOL])
        self.assertEqual(status["state"], "completed_with_errors")

    async def test_failed_room_assist_restore_is_not_replayed_on_reconnect(self):
        self.hass.states["sensor.study"] = SimpleNamespace(
            state="16", attributes={"unit_of_measurement": "°C"},
        )
        await self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0)
        await self.scheduler.async_update_zone_preconditioning(HEAT, {
            "room_temperature_entity_id": "sensor.study",
            "room_sensor_assist_enabled": True, "room_sensor_assist_max_delta": 3,
        })
        await self.scheduler.async_apply_current_schedule(HEAT)
        await self.drain()
        self.assertGreater(self.sent[HEAT][-1], 21)
        self.report(HEAT, "heat", self.sent[HEAT][-1])
        self.sent[HEAT].clear()
        self.failures.add(HEAT)
        try:
            with self.assertLogs(scheduler_module.__name__, level="WARNING"):
                saved = await self.scheduler.async_update_zone_preconditioning(
                    HEAT, {"room_sensor_assist_enabled": False},
                )
        finally:
            self.failures.clear()
        await self.drain()
        self.assertIs(saved["room_sensor_assist_enabled"], False)
        self.assertIs(self.saves[-1]["zones"][HEAT]["preconditioning"]["room_sensor_assist_enabled"], False)
        self.assertEqual(self.diagnostics._delivery[HEAT]["last_error"]["code"], "failed")
        self.assertEqual(self.diagnostics._delivery[HEAT]["retry_count"], 0)
        self.assertEqual(self.sent[HEAT], [21])
        self.report(HEAT, "unavailable")
        self.report(HEAT, "heat", 24)
        await self.drain()
        self.assertEqual(self.sent[HEAT], [21])

    async def test_saving_during_a_retry_preserves_its_receipt_and_suppresses_next_retry(self):
        started = asyncio.Event()
        finish = asyncio.Event()

        async def hold_second_call(domain, name, data, **kwargs):
            await self.service(domain, name, data, **kwargs)
            if name == "set_temperature" and len(self.sent[HEAT]) == 2:
                started.set()
                await finish.wait()

        self.hass.services.async_call = hold_second_call
        await self.scheduler.async_apply_current_schedule(HEAT)
        await asyncio.wait_for(started.wait(), 1)
        try:
            await asyncio.wait_for(
                self.scheduler.async_update_zone_delivery_retries(HEAT, False, 0), 1,
            )
        finally:
            finish.set()
        await self.drain()
        evidence = self.diagnostics._delivery[HEAT]
        self.assertEqual(self.sent[HEAT], [21, 21])
        self.assertEqual(evidence["confirmation"]["status"], "unconfirmed")
        self.assertEqual(evidence["confirmation"]["retry_count"], 1)
        self.report(HEAT, "heat", 21)
        await self.drain()
        self.assertEqual(evidence["confirmation"]["status"], "recovered")
        self.assertEqual(self.sent[HEAT], [21, 21])

    async def test_manual_submissions_remain_one_shot_across_switch_change(self):
        for mode in ("cool", "off"):
            if mode == "off":
                await self.scheduler.async_update_zone_delivery_retries(COOL, False, 0)
                self.report(COOL, mode)
            await self.scheduler.async_set_temperature(COOL, 23, ensure_on=True)
            self.report(COOL, "unavailable")
            with self.assertRaises(HomeAssistantError):
                await self.scheduler.async_set_temperature(COOL, 26, ensure_on=True)
            self.report(COOL, "cool")
            await self.drain()
        self.assertEqual(self.sent[COOL], [23, 23])
        self.assertEqual(self.modes[COOL], ["cool"])

    async def test_stop_event_releases_offline_wait_and_unconfirmed_retry_before_unload(self):
        integration = unload_tests._load_integration_init()
        unloads = []
        entry = SimpleNamespace(entry_id="entry", async_on_unload=unloads.append)
        self.hass.is_stopping = False
        self.hass.data = {}
        self.hass.bus.async_listen = Mock()
        self.hass.bus.async_listen_once = Mock()
        storage = SimpleNamespace(
            data=self.data, async_load=AsyncMock(return_value=self.data),
            async_save=self.save, temperature_migration_required=False,
        )
        shared = Mock(async_start=AsyncMock(), async_stop=AsyncMock())
        diagnostics = Mock(async_load_policy=AsyncMock())
        self.enterContext(patch.multiple(
            integration, PLATFORMS=(), VelairStorage=Mock(return_value=storage),
            ClimateDeliveryCoordinator=Mock(return_value=self.delivery),
            ClimateManager=Mock(return_value=ClimateManager(self.hass)),
            VelairScheduler=Mock(return_value=self.scheduler),
            RuntimeDiagnosticsManager=Mock(return_value=diagnostics),
            TemperatureMigrationNotifications=Mock(return_value=Mock(async_stop=AsyncMock())),
            ClimateChangeMonitor=Mock(), SharedDemandController=Mock(return_value=shared),
            ExternalExecutionManager=Mock(), build_provider_registry=Mock(), async_setup_api=Mock(),
        ))
        with patch.object(self.scheduler, "async_start", AsyncMock()), \
                patch.object(self.scheduler, "async_capture_reported_target_temp_steps", AsyncMock()):
            await integration.async_setup_entry(self.hass, entry)
        kind, stop = self.hass.bus.async_listen_once.call_args.args
        self.assertEqual(kind, "homeassistant_stop")
        # A failed heat request goes offline before retry, while cooling never confirms.
        self.failures.add(HEAT)
        workers = []
        original = self.hass.async_create_background_task

        def spawn(*args, **kwargs):
            task = original(*args, **kwargs)
            workers.append(task)
            return task

        self.hass.async_create_background_task = spawn
        with patch.object(climate_delivery, "RETRY_DELAYS", (0, 60)), \
                self.assertLogs(climate_delivery.__name__, level="WARNING"):
            await self.scheduler.async_apply_current_schedule()
            self.report(HEAT, "unavailable")
            await self.drain()
            self.assertEqual(self.sent, {HEAT: [21], COOL: [24, 24]})
            self.assertTrue(any(not task.done() for task in workers))
            queued_callbacks = list(self.subscribers)
            self.hass.is_stopping = True
            stop(SimpleNamespace(event_type=kind))
            await self.drain()
            self.assertTrue(all(task.done() for task in workers))
            self.assertFalse(self.subscribers)
            self.report(HEAT, "heat")
            self.report(COOL, "cool", 24)
            for callback in queued_callbacks:
                callback(SimpleNamespace(data={"entity_id": HEAT}))
            await self.drain()
            self.assertEqual(self.sent, {HEAT: [21], COOL: [24, 24]})
        self.assertTrue(await asyncio.wait_for(integration.async_unload_entry(self.hass, entry), 1))
        shared.async_stop.assert_awaited_once()
        self.assertNotIn(entry.entry_id, self.hass.data["velair"])
