"""A room reading can move a forecast up to the final temperature service."""

from dataclasses import replace
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_scheduler_application as application
from .helpers import EVENT_TYPE_CLIMATE_TARGET_APPLIED, NOW, scheduler_module


class AssistedStartTest(unittest.IsolatedAsyncioTestCase):
    setUp = application.VelairSchedulerPreconditioningTest.setUp
    _async_save = application.VelairSchedulerPreconditioningTest._async_save

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def configure(self, *, assist=True, pair=False):
        self.climate.steps[self.entity_id] = 1
        self.climate.limits[self.entity_id] = (5, 35)
        self.device = self.hass.states[self.entity_id]
        self.device.attributes.update(current_temperature=18, temperature=18)
        self.room = self.hass.states["sensor.room"] = SimpleNamespace(
            state="18", attributes={"unit_of_measurement": "°C"})
        zone = self.data["zones"][self.entity_id]
        zone["preconditioning"].update(
            room_temperature_entity_id="sensor.room", room_sensor_assist_enabled=assist,
            room_sensor_assist_target_limit_enabled=False, room_sensor_assist_deadband=0,
        )
        target = {"temperature": 20, "hvac_mode": "heat"}
        if pair:
            self.device.state = "heat_cool"
            self.climate.temperature_range_support[self.entity_id] = True
            self.climate.hvac_modes[self.entity_id] = ["off", "heat_cool"]
            target = {"target_temp_low": 20, "target_temp_high": 25, "hvac_mode": "heat_cool"}
        zone["schedule"]["tuesday"] = [
            {"start": "12:00", "action": "set_temperature", "temperature": 18, "hvac_mode": "heat"},
            {"start": "19:10", "action": "set_temperature", **target},
        ]
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        event = self.scheduler.calculate_next_event(NOW)
        self.assertEqual((event.when, event.target_when), (NOW, NOW + timedelta(minutes=70)))

    def warm_up(self):
        self.device.attributes["current_temperature"] = 18.3
        self.room.state = "18.3"

    async def test_refresh_before_scheduler_waits_for_replanned_start(self):
        self.configure()
        self.device.attributes["current_temperature"] = 18.3
        await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)
        self.assertEqual(self.climate.calls, [])
        self.warm_up()
        await self.scheduler._handle_timer(NOW)
        self.assertEqual(self.climate.calls, [])
        later = NOW + timedelta(minutes=5)
        with patch.object(scheduler_module.dt_util, "now", return_value=later):
            await self.scheduler._handle_timer(later)
        self.assertEqual(self.climate.calls, [("set_temperature", self.entity_id, 20, True, "heat")])

    async def accepted_start(self, *, assist=True, pair=False):
        self.configure(assist=assist, pair=pair)
        method = "async_set_temperature_range" if pair else "async_set_temperature"
        send = getattr(self.climate, method)

        async def warming_service(*args, **kwargs):
            await send(*args, **kwargs)
            self.warm_up()

        with patch.object(self.climate, method, warming_service):
            await self.scheduler._handle_timer(NOW)
        self.assertEqual([data["start"] for _, data in self.hass.bus.events
                          if data.get("event") == EVENT_TYPE_CLIMATE_TARGET_APPLIED], ["19:10"])
        self.assertEqual(self.scheduler._preconditioning_sessions[self.entity_id].target_when,
                         NOW + timedelta(minutes=70))
        if assist:
            await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)
        self.assertEqual(len(self.climate.calls), 1, self.climate.calls)
        self.assertEqual(self.climate.calls[0][2:4] if pair else self.climate.calls[0][2],
                         (20, 25) if pair else 20)

    async def test_accepted_assisted_start_survives_five_minute_shift(self):
        await self.accepted_start()

    async def test_accepted_unassisted_start_survives_five_minute_shift(self):
        await self.accepted_start(assist=False)

    async def test_accepted_range_start_survives_five_minute_shift(self):
        await self.accepted_start(pair=True)

    async def test_final_service_cannot_commit_outdated_temperature_limits(self):
        self.configure()
        send = self.climate.async_set_temperature

        async def change_limits(*args, **kwargs):
            await send(*args, **kwargs)
            self.climate.limits[self.entity_id] = (5, 19)
            self.device.attributes["max_temp"] = 19

        with patch.object(self.climate, "async_set_temperature", change_limits):
            await self.scheduler._handle_timer(NOW)
        self.assertEqual(len(self.climate.calls), 1)
        self.assertNotIn(self.entity_id, self.scheduler._preconditioning_sessions)
        self.assertFalse(any(data.get("event") == EVENT_TYPE_CLIMATE_TARGET_APPLIED
                             for _, data in self.hass.bus.events))

    async def test_return_taking_control_during_weekly_start_wins(self):
        self.configure()
        weekly = self.scheduler.calculate_next_event(NOW)
        returning = replace(weekly, when=NOW + timedelta(seconds=1), temperature=21,
                            target_when=NOW + timedelta(minutes=45))
        send = self.climate.async_set_temperature

        def return_target(entity_id, now=None):
            return returning if (now or clock()) >= returning.when else None

        async def slow_service(*args, **kwargs):
            await send(*args, **kwargs)
            clock.return_value = NOW + timedelta(seconds=2)

        with (
            patch.object(scheduler_module.dt_util, "now", return_value=NOW) as clock,
            patch.object(self.scheduler._planned_return, "target", return_target),
            patch.object(self.climate, "async_set_temperature", slow_service),
        ):
            await self.scheduler._async_apply_event(weekly, applied_at=NOW)
        self.assertEqual(len(self.climate.calls), 1)
        self.assertNotIn(self.entity_id, self.scheduler._preconditioning_sessions)
        self.assertFalse(any(data.get("event") == EVENT_TYPE_CLIMATE_TARGET_APPLIED
                             for _, data in self.hass.bus.events))
