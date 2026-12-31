"""Scheduler ownership and service acceptance at a weekly early start."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_room_group_runtime as groups
from .helpers import EVENT_TYPE_CLIMATE_TARGET_APPLIED, NOW, scheduler_module
from .test_room_group_runtime import GROUP
from homeassistant.exceptions import HomeAssistantError


class AssistedStartTest(unittest.IsolatedAsyncioTestCase):
    """Run through the physical adapter and keep thermostat reports separate."""

    setUp = groups.RoomGroupRuntimeTest.setUp
    asyncTearDown = groups.RoomGroupRuntimeTest.asyncTearDown

    def configure(self, *, cool=False, previous_off=False):
        mode = "cool" if cool else "heat"
        previous, target = (28, 23) if cool else (16, 21)
        self.zone = GROUP["id"]
        for member in GROUP["members"]:
            state = self.hass.states[member]
            state.state = "off" if previous_off else mode
            state.attributes.update(temperature=previous, current_temperature=24 if cool else 20)
        self.room = self.hass.states["sensor.room"]
        self.room.state = "25" if cool else "19"
        zone = self.data["zones"][self.zone]
        zone["schedule"]["tuesday"] = [
            {"start": "15:00", "action": "turn_off"} if previous_off else
            {"start": "15:00", "action": "set_temperature", "temperature": previous,
             "hvac_mode": mode},
            {"start": "19:00", "action": "set_temperature", "temperature": target,
             "hvac_mode": mode},
        ]
        zone["preconditioning"].update(
            enabled=True, fallback_minutes_per_degree=15, minimum_delta_temperature=0.1,
            room_temperature_entity_id="sensor.room", room_sensor_assist_enabled=True,
            room_sensor_assist_deadband=0, room_sensor_assist_max_delta=4,
        )
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        # Two degrees at 15 min/degree plus the initial 30 min is exactly one hour.
        event = self.scheduler.calculate_next_event(NOW)
        self.assertEqual((event.when, event.target_when), (NOW, NOW + timedelta(hours=1)))
        return event

    @property
    def commands(self):
        return [(data["entity_id"], data["temperature"])
                for domain, service, data, _ in self.hass.services.calls
                if domain == "climate" and service == "set_temperature"]

    @property
    def applied(self):
        return [data for _, data in self.hass.bus.events
                if data.get("event") == EVENT_TYPE_CLIMATE_TARGET_APPLIED]

    def change_room_during_delivery(self, reading, *, replace_with_off=False):
        send = self.hass.services.async_call

        async def service(domain, name, data, **kwargs):
            await send(domain, name, data, **kwargs)
            if name == "set_temperature" and data["entity_id"] == GROUP["members"][-1]:
                self.hass.services.async_call = send
                self.room.state = str(reading)
                if replace_with_off:
                    blocks = self.data["zones"][self.zone]["schedule"]["tuesday"]
                    blocks[-1] = {"start": "19:00", "action": "turn_off"}
                    self.scheduler._prepare_runtime_projection(NOW, configuration=True)

        self.hass.services.async_call = service

    async def assert_postponed_start(self):
        later = NOW + timedelta(minutes=15)
        with patch.object(scheduler_module.dt_util, "now", return_value=later):
            await self.scheduler._handle_timer(later)
        self.assertCountEqual(self.commands, [(member, 21) for member in GROUP["members"]])
        self.assertEqual([event["temperature"] for event in self.applied], [21])

    async def test_assist_alone_cannot_wake_group_during_due_forecast(self):
        self.configure(previous_off=True)
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.zone)
        self.assertEqual([call for call in self.hass.services.calls if call[0] == "climate"], [])
        self.assertEqual(self.applied, [])
        await self.scheduler._handle_timer(NOW)
        self.assertCountEqual(self.commands, [(member, 22) for member in GROUP["members"]])
        self.assertEqual([event["temperature"] for event in self.applied], [21])

    async def test_room_improvement_before_dispatch_postpones_start(self):
        captured = self.configure()
        self.room.state = "20"
        await self.scheduler._async_apply_event(captured, applied_at=NOW)
        self.assertEqual(self.commands, [])
        self.assertEqual(self.applied, [])
        await self.assert_postponed_start()

    async def test_accepted_cooling_before_reports_regulates_the_new_block(self):
        self.configure(cool=True)
        self.change_room_during_delivery(24)
        listeners = []

        def listen(_hass, _entities, callback):
            listeners.append(callback)
            return lambda: listeners.remove(callback)

        with patch("custom_components.velair.climate_delivery.async_track_state_change_event", listen):
            await self.scheduler._handle_timer(NOW)
        # The equipment reads 24. Room Assist asks it to cool by two degrees.
        self.assertCountEqual(self.commands, [(member, 22) for member in GROUP["members"]])
        self.assertEqual([event["temperature"] for event in self.applied], [23])
        status = self.scheduler.get_zone_runtime_status(self.zone)
        self.assertEqual(status["target_temperature"], 23)
        self.assertEqual(status["target_when"], (NOW + timedelta(hours=1)).isoformat())
        receipts = self.scheduler._climate_delivery._receipt_evidence
        self.assertFalse(receipts[self.zone]["matches"])
        self.assertTrue(listeners)
        for member in GROUP["members"]:
            state = self.hass.states[member]
            old = deepcopy(state)
            state.attributes["temperature"] = 22
            for callback in list(listeners):
                callback(SimpleNamespace(data={
                    "entity_id": member, "old_state": old, "new_state": state,
                }))
            self.assertEqual(receipts[self.zone]["matches"], member == GROUP["members"][-1])
        self.assertEqual(len(self.commands), 2)
        self.hass.services.calls.clear()
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.zone)
        # The new gap is one degree. The previous 28 degree block would stop cooling.
        self.assertCountEqual(self.commands, [(member, 23) for member in GROUP["members"]])
        self.assertEqual(self.scheduler.get_zone_runtime_status(self.zone)["target_temperature"], 23)

    async def test_partial_failure_replans_instead_of_claiming_start(self):
        self.configure()
        send = self.hass.services.async_call

        async def service(domain, name, data, **kwargs):
            await send(domain, name, data, **kwargs)
            if name == "set_temperature" and len(self.commands) == 2:
                raise HomeAssistantError("Second member rejected the command")

        with (
            patch.object(self.hass.services, "async_call", service),
            patch("custom_components.velair.climate_delivery.RETRY_DELAYS", (0,)),
        ):
            with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
                await self.scheduler._handle_timer(NOW)
            self.room.state = "20"
            retries = self.scheduler._climate_delivery._tasks[self.zone]
            self.assertTrue(retries)
            await asyncio.gather(*retries)
        self.assertEqual(self.applied, [])
        self.assertCountEqual(self.commands, [(member, 22) for member in GROUP["members"]])
        self.assertEqual(self.scheduler.get_zone_runtime_status(self.zone)["target_temperature"], 16)
        self.hass.services.calls.clear()
        await self.assert_postponed_start()

    async def test_missing_reports_retry_the_accepted_block_after_forecast_shift(self):
        self.configure(cool=True)
        self.change_room_during_delivery(24)
        outcomes = []
        finished = asyncio.Event()

        def observe(entity, status, _details):
            if entity == self.zone:
                outcomes.append(status)
                if status in ("cancelled", "unconfirmed", "recovered", "invalid_intent"):
                    finished.set()

        with (
            patch.object(self.scheduler._climate_delivery, "_observer", observe),
            patch("custom_components.velair.climate_delivery.RETRY_DELAYS", (0,)),
            patch("custom_components.velair.climate_delivery.FINAL_CONFIRMATION_DELAY", 0),
        ):
            await self.scheduler._handle_timer(NOW)
            await asyncio.wait_for(finished.wait(), timeout=2)
        # Neither thermostat reported a target. The retry should use the new
        # one-degree cooling gap without publishing a second block start.
        self.assertEqual(outcomes[-1], "unconfirmed", outcomes)
        self.assertCountEqual(self.commands, [
            (member, target) for member in GROUP["members"] for target in (22, 23)
        ])
        self.assertEqual([event["temperature"] for event in self.applied], [23])

    async def test_replacing_block_with_off_during_delivery_revokes_it(self):
        self.configure()
        self.change_room_during_delivery(20, replace_with_off=True)
        await self.scheduler._handle_timer(NOW)
        self.assertCountEqual(self.commands, [(member, 22) for member in GROUP["members"]])
        self.assertEqual(self.applied, [])
        self.assertEqual(self.scheduler.get_zone_runtime_status(self.zone)["target_temperature"], 16)
        nominal = NOW + timedelta(hours=1)
        with patch.object(scheduler_module.dt_util, "now", return_value=nominal):
            await self.scheduler._handle_timer(nominal)
        self.assertEqual([event["action"] for event in self.applied], ["turn_off"])

    async def test_manual_member_cancels_assisted_group_before_nominal_time(self):
        self.configure()
        await self.scheduler._handle_timer(NOW)
        self.assertEqual([event["temperature"] for event in self.applied], [21])
        for member in GROUP["members"]:
            self.hass.states[member].attributes["temperature"] = 22
        await self.scheduler.async_enter_manual_adjustment(GROUP["members"][-1])
        self.assertEqual(self.scheduler.get_zone_runtime_status(self.zone)["control_mode"], "manual")
        self.hass.services.calls.clear()
        self.room.state = "17"
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.zone)
        nominal = NOW + timedelta(hours=1)
        with patch.object(scheduler_module.dt_util, "now", return_value=nominal):
            await self.scheduler._handle_timer(nominal)
        self.assertEqual(self.commands, [])
