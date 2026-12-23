"""Regression coverage for nominal publication and the shared read-only clock."""

from datetime import datetime, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch
from zoneinfo import ZoneInfo

from .helpers import FakeClimateManager, NOW, VelairScheduler, normalize_schedule_data
from .test_profiles import _available_hass
from .test_sensor_entities import sensor_module
from custom_components.velair import zone_schedule


class ZoneSchedulePublicationTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.entities = ["climate.living", "climate.bedroom"]
        self.hass = _available_hass(*self.entities)
        self.now = NOW
        self.enterContext(patch.object(zone_schedule.dt_util, "now", lambda: self.now))
        self.alarm = self.enterContext(patch.object(zone_schedule, "async_track_point_in_time"))
        self.clock = zone_schedule.ZoneScheduleClock(self.hass)
        self.data = normalize_schedule_data(None, self.entities)
        for zone in self.data["zones"].values():
            zone["schedule"]["tuesday"] = [
                {"start": "17:00", "temperature": 19, "hvac_mode": "heat"},
                {"start": "18:10", "temperature": 21, "hvac_mode": "heat"},
                {"start": "20:00", "action": "turn_off"},
            ]

    def start(self):
        self.manager = FakeClimateManager()
        self.scheduler = VelairScheduler(self.hass, self.data, self.manager, AsyncMock())
        self.addAsyncCleanup(self.scheduler.async_stop)
        entry = SimpleNamespace(entry_id="entry", runtime_data=SimpleNamespace(scheduler=self.scheduler))
        sensors = []
        for entity in self.entities:
            sensor = sensor_module.ZoneScheduleSensor(entry, entity, clock=self.clock)
            sensor.async_write_ha_state = Mock()
            sensor._refresh(self.now, initial=True)
            sensors.append(sensor)
        return sensors

    async def test_one_alarm_survives_simultaneous_write_failure_and_retries(self):
        failed, other = self.start()
        self.alarm.assert_called_once()
        _, wake, deadline = self.alarm.call_args.args
        failed.async_write_ha_state.side_effect = RuntimeError("write failed")
        self.now = deadline
        with self.assertLogs(zone_schedule.__name__, level="ERROR"):
            wake(deadline)
        self.assertEqual(self.alarm.call_count, 2)
        self.assertEqual(self.alarm.call_args.args[-1], NOW.replace(hour=20))
        other.async_write_ha_state.assert_called_once_with()
        self.assertEqual(other.extra_state_attributes["scheduled_temperature"], 21)
        failed.async_write_ha_state.side_effect = None
        for _ in range(100):
            failed._handle_scheduler_update()
            other._handle_scheduler_update()
        self.assertEqual(failed.async_write_ha_state.call_count, 2)
        self.assertEqual(failed.extra_state_attributes["scheduled_temperature"], 21)
        other.async_write_ha_state.assert_called_once_with()
        self.assertEqual(self.alarm.call_count, 2)
        self.assertEqual(self.manager.calls, [])

    async def test_manual_hold_survives_nominal_transition(self):
        sensor, _ = self.start()
        entity = self.entities[0]
        self.manager.snapshots[entity] = {"hvac_mode": "heat", "temperature": 23}
        await self.scheduler.async_enter_manual_adjustment(entity)
        self.manager.calls.clear()
        sensor._handle_scheduler_update()
        sensor.async_write_ha_state.assert_not_called()
        self.now += timedelta(minutes=10)
        sensor._handle_scheduler_update()
        self.assertEqual(sensor.extra_state_attributes["scheduled_temperature"], 21)
        self.assertEqual(self.scheduler.get_zone_control_status(entity)["control_mode"], "manual")
        self.assertEqual(self.manager.calls, [])

    async def test_fall_back_uses_first_occurrence_once_and_keeps_correct_offset(self):
        tz = ZoneInfo("Europe/Madrid")
        self.now = datetime(2026, 10, 25, 1, 50, tzinfo=tz)
        self.data["zones"][self.entities[0]]["schedule"]["sunday"] = [
            {"start": "02:30", "temperature": 20, "hvac_mode": "heat"},
            {"start": "03:30", "action": "turn_off"},
        ]
        sensor, _ = self.start()
        self.assertEqual(sensor.extra_state_attributes["scheduled_next_change"],
                         "2026-10-25T02:30:00+02:00")
        self.now = self.now.replace(hour=2, minute=30)
        sensor._handle_scheduler_update()
        self.now = self.now.replace(fold=1)
        sensor._handle_scheduler_update()
        sensor.async_write_ha_state.assert_called_once_with()
        self.assertEqual(sensor.extra_state_attributes["scheduled_next_change"],
                         "2026-10-25T03:30:00+01:00")
