"""Regression tests for shutdown integration at scheduler delivery boundaries."""
from datetime import timedelta
import unittest
from unittest.mock import patch

from . import test_room_assist_single_delivery as transport
from .helpers import NOW, scheduler_module
from custom_components.velair.delivery_guard import DeliverySuperseded
from custom_components.velair.models import ClimateEvent
from custom_components.velair.climate_manager import ClimateManager


class EquipmentShutdownRuntimeTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def setup_shutdown(self, *, room="22", state="heat", minimum_off=0):
        block = self.configure(target=21, room=room, state=state)
        self.data["zones"][self.entity_id]["preconditioning"].update(
            room_sensor_assist_shutdown_enabled=True,
            room_sensor_assist_deadband=1,
            room_sensor_assist_braking_level="high",
            room_sensor_assist_minimum_off_seconds=minimum_off,
        )
        return block

    async def test_internal_reading_hidden_while_off_does_not_prevent_external_cycle(self):
        self.setup_shutdown(state="off")
        self.hass.states[self.entity_id].attributes["current_temperature"] = None
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])
        self.hass.states["sensor.room"].state = "20"
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)
        self.assertEqual(self.climate.calls[-1], ("set_temperature", self.entity_id, 21, True, "heat"))

    async def test_physical_mode_observer_records_only_accepted_mode_commands(self):
        self.setup_shutdown()
        manager = ClimateManager(self.hass)
        accepted = []
        manager._mode_transition_observer = lambda entity, mode: accepted.append((entity, mode))
        await manager.async_turn_off(self.entity_id)
        self.assertEqual(accepted, [(self.entity_id, "off")])
        with patch.object(self.hass.services, "async_call", side_effect=RuntimeError("rejected")):
            with self.assertRaises(RuntimeError):
                await manager.async_set_hvac_mode(self.entity_id, "heat")
        self.assertEqual(accepted, [(self.entity_id, "off")])

    def test_disabled_shutdown_status_does_not_read_or_copy_supply_state(self):
        self.configure()
        def unexpected():
            self.fail("Disabled shutdown copied shared supply state")
        self.scheduler.shared_demand_statuses = unexpected
        status = self.scheduler.get_room_sensor_assist_status(self.entity_id)
        self.assertFalse(status["equipment_shutdown"]["enabled"])

    async def test_protected_start_is_not_announced_as_an_accepted_schedule_target(self):
        self.setup_shutdown(room="19", state="off", minimum_off=60)
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            self.assertFalse(await self.scheduler.async_apply_current_schedule())
            self.assertEqual(self.climate.calls, [])
            applied = transport.RoomAssistSingleDeliveryTest.applied_events(self)
            self.assertEqual(applied, [])
            self.assertTrue(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW + timedelta(seconds=60)):
            await self.scheduler._equipment_shutdown._wake(self.entity_id)
            self.assertEqual(len(transport.RoomAssistSingleDeliveryTest.applied_events(self)), 1)

    async def test_mode_only_block_cannot_bypass_off_protection_before_readback(self):
        self.setup_shutdown(minimum_off=60)
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            await self.scheduler.async_apply_current_schedule()
            self.climate.calls.clear()
            event = ClimateEvent(self.entity_id, NOW, None, None, None,
                                 action="set_hvac_mode", hvac_mode="heat")
            with self.assertRaises(DeliverySuperseded):
                await self.scheduler._async_apply_resolved_event_call(event, source="schedule")
            self.assertEqual(self.climate.calls, [])
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW + timedelta(seconds=60)):
            await self.scheduler._async_apply_resolved_event_call(event, source="schedule")
        self.assertEqual(self.climate.calls, [("set_hvac_mode", self.entity_id, "heat")])

    async def test_lost_authority_during_initial_off_wait_cannot_restore_saved_mode(self):
        self.setup_shutdown(room="19", state="off", minimum_off=60)
        with patch.object(scheduler_module.dt_util, "now", return_value=NOW):
            await self.scheduler.async_apply_current_schedule()
            self.climate.calls.clear()
            with patch.object(self.scheduler, "_resolve_authoritative_delivery_event", return_value=None):
                await self.scheduler._async_clear_room_sensor_assist(
                    self.entity_id, restore=True, reason="no_active_target")
            self.assertEqual(self.climate.calls, [])
            self.assertNotIn(self.entity_id, self.scheduler._equipment_shutdown.timers)

    async def test_zero_minimum_off_repeated_sensor_refresh_keeps_owned_off_without_pulses(self):
        self.setup_shutdown()
        await self.scheduler.async_apply_current_schedule()
        self.hass.states[self.entity_id].state = "off"
        for reading in ("21.8", "21.5", "20.2"):
            self.hass.states["sensor.room"].state = reading
            await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)
        self.assertEqual(self.climate.calls, [("turn_off", self.entity_id)])
        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])

    async def test_native_fallback_mode_in_graph_follows_current_schedule(self):
        block = self.setup_shutdown()
        await self.scheduler.async_apply_current_schedule()
        self.hass.states["sensor.room"].state = "unavailable"
        block.update(hvac_mode="cool", temperature=24)
        await self.scheduler.async_apply_current_schedule()
        status = self.scheduler.get_room_sensor_assist_status(self.entity_id)["equipment_shutdown"]
        self.assertEqual(self.climate.calls[-1], ("set_temperature", self.entity_id, 24, True, "cool"))
        self.assertEqual(status["requested_hvac_mode"], "cool")
