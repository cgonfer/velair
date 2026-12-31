"""Zone Schedule acceptance at the Home Assistant sensor boundary."""

from datetime import datetime, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, NOW, VelairScheduler, normalize_schedule_data, scheduler_module
from .test_profiles import _available_hass, _profile
from .test_sensor_entities import sensor_module
from custom_components.velair import zone_schedule
from custom_components.velair.room_groups import build_group_candidate


class NominalScheduleTest(unittest.IsolatedAsyncioTestCase):
    zone = "climate.salon"

    def setUp(self):
        self.now = NOW
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.manager = FakeClimateManager()
        self.manager.temperature_range_support[self.zone] = True
        self.manager.hvac_modes[self.zone] = ["off", "heat", "cool", "heat_cool"]
        self.manager.current_hvac_modes[self.zone] = "off"
        self.save = AsyncMock()
        self.data = normalize_schedule_data(None, [self.zone])
        self.week = self.data["zones"][self.zone]["schedule"]

    def start(self, *entities):
        hass = _available_hass(*(entities or [self.zone]))
        self.clock = sensor_module.ZoneScheduleClock(hass)
        self.sensors = {}
        self.scheduler = VelairScheduler(hass, self.data, self.manager, self.save)
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.entry = SimpleNamespace(
            entry_id="test", runtime_data=SimpleNamespace(scheduler=self.scheduler)
        )

    def published_sensor(self, entity):
        if entity not in self.sensors:
            sensor = sensor_module.ZoneScheduleSensor(self.entry, entity, clock=self.clock)
            sensor.async_write_ha_state = Mock()
            self.sensors[entity] = sensor
        sensor = self.sensors[entity]
        sensor._handle_scheduler_update()
        return sensor

    def assert_snapshot(self, state, *, entity=None, **attributes):
        sensor = self.published_sensor(entity or self.zone)
        self.assertTrue(sensor.available)
        self.assertEqual(sensor.native_value, state)
        published = sensor.extra_state_attributes or {}
        self.assertEqual(
            published,
            {f"scheduled_{key}": value for key, value in attributes.items()},
        )
        recorded = {"scheduled_hvac_mode", "scheduled_temperature",
                    "scheduled_target_temp_low", "scheduled_target_temp_high"}
        self.assertEqual(set(published) - sensor._unrecorded_attributes, set(published) & recorded)

    def test_sunday_carry_repeats_and_device_control_in_local_time(self):
        self.now = datetime.fromisoformat("2026-05-17T23:59:59+05:30")
        self.week["sunday"] = [
            {"start": "20:30", "action": "set_temperature", "temperature": 25, "hvac_mode": "cool"}
        ]
        self.week["monday"] = [
            {"start": "00:00", "action": "set_climate_options", "fan_mode": "low",
             "swing_mode": "vertical", "swing_horizontal_mode": "auto",
             "preset_mode": "sleep", "humidity": 52},
            {"start": "00:05", "action": "set_temperature", "temperature": 25,
             "hvac_mode": "cool", "fan_mode": "high"},
            {"start": "00:10", "action": "set_hvac_mode", "hvac_mode": "cool"},
            {"start": "00:15", "action": "set_temperature", "hvac_mode": "heat_cool",
             "target_temp_low": 18, "target_temp_high": 24},
            {"start": "00:20", "action": "turn_off"},
        ]
        self.start()
        next_mode = dict(next_change="2026-05-18T00:10:00+05:30",
                         next_action="set_hvac_mode", next_hvac_mode="cool")
        self.assert_snapshot("set_temperature", weekday="sunday", start="20:30",
                             temperature=25, hvac_mode="cool", **next_mode)
        self.now += timedelta(seconds=1)
        self.assert_snapshot("set_climate_options", weekday="monday", start="00:00",
                             fan_mode="low", swing_mode="vertical", swing_horizontal_mode="auto",
                             preset_mode="sleep", humidity=52, **next_mode)
        self.now += timedelta(minutes=5)
        self.assert_snapshot("set_temperature", weekday="monday", start="00:05",
                             temperature=25, hvac_mode="cool", fan_mode="high", **next_mode)
        self.now += timedelta(minutes=5)
        self.assert_snapshot("set_hvac_mode", weekday="monday", start="00:10", hvac_mode="cool",
                             next_change="2026-05-18T00:15:00+05:30", next_action="set_temperature",
                             next_hvac_mode="heat_cool", next_target_temp_low=18, next_target_temp_high=24)
        self.now += timedelta(minutes=5)
        self.assert_snapshot("set_temperature", weekday="monday", start="00:15",
                             hvac_mode="heat_cool", target_temp_low=18, target_temp_high=24,
                             next_change="2026-05-18T00:20:00+05:30", next_action="turn_off",
                             next_hvac_mode="off")
        self.now += timedelta(minutes=5)
        self.assert_snapshot("turn_off", weekday="monday", start="00:20", hvac_mode="off",
                             next_change="2026-05-24T20:30:00+05:30", next_action="set_temperature",
                             next_hvac_mode="cool", next_temperature=25)
        self.assertEqual(self.manager.calls, [])
        self.save.assert_not_awaited()

    def test_policy_change_counts_even_without_mode_or_temperature_change(self):
        self.week["tuesday"] = [
            {"start": "17:59", "action": "set_temperature", "temperature": 21},
            {"start": "18:01", "action": "set_temperature", "temperature": 21,
             "temperature_only": True},
        ]
        self.start()
        self.assert_snapshot("set_temperature", weekday="tuesday", start="17:59", temperature=21,
                             next_change="2026-05-19T18:01:00+00:00", next_action="set_temperature",
                             next_temperature=21, next_temperature_only=True)
        self.now += timedelta(minutes=1)
        self.assert_snapshot("set_temperature", weekday="tuesday", start="18:01", temperature=21,
                             temperature_only=True, next_change="2026-05-26T17:59:00+00:00",
                             next_action="set_temperature", next_temperature=21)

    def test_weekly_options_never_manufacture_a_future_target(self):
        self.week["tuesday"] = [
            {"start": "18:00", "action": "set_climate_options", "fan_mode": "low"},
            {"start": "18:01", "action": "set_temperature", "temperature": 20, "hvac_mode": "heat"},
        ]
        self.start()
        # The previous thermal target was almost seven days ago.
        self.assert_snapshot("set_climate_options", weekday="tuesday", start="18:00", fan_mode="low")

    def test_early_target_and_room_assist_do_not_replace_nominal_values(self):
        self.week["tuesday"] = [
            {"start": "15:00", "action": "set_temperature", "temperature": 18, "hvac_mode": "heat"},
            {"start": "18:30", "action": "set_temperature", "temperature": 22, "hvac_mode": "heat"},
        ]
        self.data["zones"][self.zone]["preconditioning"].update(
            enabled=True, max_lead_minutes=120, fallback_minutes_per_degree=20
        )
        self.start()
        early = self.scheduler.calculate_next_event(self.now)
        self.assertEqual(early.target_when, NOW + timedelta(minutes=30))
        self.assertLess(early.when, early.target_when)
        self.scheduler._mark_preconditioning_applied(early)
        self.scheduler._room_sensor_assist_states[self.zone] = scheduler_module._RoomSensorAssistState(
            entity_id=self.zone, target_temperature=22, applied_temperature=23,
            applied_offset=1, direction="heat", hvac_mode="heat",
            room_temperature_entity_id="sensor.room", weekday="tuesday", start="18:30",
        )
        self.assert_snapshot("set_temperature", weekday="tuesday", start="15:00",
                             temperature=18, hvac_mode="heat", next_action="set_temperature",
                             next_temperature=22, next_hvac_mode="heat",
                             next_change="2026-05-19T18:30:00+00:00")
        self.assertEqual(self.manager.calls, [])

    async def test_linked_profile_preset_change_during_boost_does_not_command_device(self):
        profile = _profile(key="summer")
        profile["color"] = "#224466"
        source = profile["zones"][self.zone]
        source["schedule"]["tuesday"] = []
        source["template_links"] = {"tuesday": {
            "template_key": "day", "bindings": {"lunch": {"preset_key": "comfort"}},
        }}
        self.data["profiles"] = [profile]
        self.data["templates"] = [{
            "key": "day", "name": "Day",
            "blocks": [{"slot_id": "lunch", "action": "turn_off", "start": "12:30"}],
        }]
        config = {"action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}
        self.data["block_presets"] = [{"key": "comfort", "name": "Comfort", "config": config}]
        self.start()
        await self.scheduler.async_set_zone_profile(self.zone, "summer")
        self.manager.snapshots[self.zone] = {"hvac_mode": "cool", "temperature": 24}
        await self.scheduler.async_set_zone_boost(
            self.zone, 21, "2026-05-19T20:00:00+00:00", hvac_mode="cool"
        )
        self.manager.calls.clear()
        self.assert_snapshot("set_temperature", weekday="tuesday", start="12:30",
                             temperature=24, hvac_mode="cool")
        await self.scheduler.async_set_block_preset(
            "Comfort", {**config, "temperature": 25}, "comfort",
            expected_revision=self.data["configuration_revision"],
        )
        self.assert_snapshot("set_temperature", weekday="tuesday", start="12:30",
                             temperature=25, hvac_mode="cool")
        self.assertEqual(self.manager.calls, [])

    def test_broken_link_is_unavailable_even_with_prior_inline_block(self):
        self.week["monday"] = [{"start": "07:00", "action": "turn_off"}]
        self.data["zones"][self.zone]["template_links"] = {
            "tuesday": {"template_key": "missing", "bindings": {}}
        }
        with self.assertLogs("custom_components.velair", level="ERROR"):
            self.start()
        sensor = self.published_sensor(self.zone)
        self.assertFalse(sensor.available)
        self.assertFalse(sensor.extra_state_attributes)

    async def test_group_members_track_local_profile_exception_under_global_pause(self):
        members = [self.zone, "climate.office"]
        data = normalize_schedule_data({"profiles": [
            _profile(key="quiet", behavior="pause"),
            _profile(key="closed", behavior="pause", action="turn_off"),
        ]}, members)
        data["zones"][self.zone]["schedule"]["monday"] = [
            {"start": "09:00", "action": "set_temperature", "temperature": 19, "hvac_mode": "heat"}
        ]
        self.data, _ = build_group_candidate(data, members, {
            "id": "group.work", "name": "Work", "members": members,
            "temperature_entity_id": self.zone, "delivery_mode": "all",
        }, self.zone)
        self.start(*members)
        await self.scheduler.async_set_mode("paused")
        await self.scheduler.async_activate_profile("closed")
        for member in members:
            self.assert_snapshot("turn_off", entity=member, hvac_mode="off")
        await self.scheduler.async_set_zone_profile("climate.office", "quiet")
        for member in members:
            self.assert_snapshot("no_schedule", entity=member)
        await self.scheduler.async_set_zone_profile(self.zone, None)
        for member in members:
            self.assert_snapshot("set_temperature", entity=member, weekday="monday",
                                 start="09:00", temperature=19, hvac_mode="heat")

    async def test_paused_sensor_publishes_raw_boundaries_and_coalesces_late_wakeup(self):
        self.week["tuesday"] = [
            {"start": "17:00", "action": "set_temperature", "temperature": 20, "hvac_mode": "heat"},
            {"start": "18:01", "action": "set_temperature", "temperature": 20, "hvac_mode": "heat"},
            {"start": "18:02", "action": "set_climate_options", "fan_mode": "low"},
            {"start": "18:03", "action": "turn_off"},
        ]
        self.start()
        await self.scheduler.async_pause_zone(self.zone, pause_id="window")
        self.manager.calls.clear()
        self.save.reset_mock()
        alarm = self.enterContext(patch.object(zone_schedule, "async_track_point_in_time"))
        self.enterContext(patch.object(sensor_module.VelairEntity, "async_added_to_hass",
                                       new=AsyncMock(), create=True))
        sensor = sensor_module.ZoneScheduleSensor(self.entry, self.zone, clock=self.clock)
        remove = []
        sensor.async_on_remove = remove.append
        sensor.async_write_ha_state = Mock()
        await sensor.async_added_to_hass()
        self.assertEqual(sensor.extra_state_attributes["scheduled_start"], "17:00")
        self.assertEqual(sensor.extra_state_attributes["scheduled_next_action"], "turn_off")
        sensor._handle_scheduler_update()
        sensor.async_write_ha_state.assert_not_called()
        _, wake, deadline = alarm.call_args.args
        self.assertEqual(deadline, NOW + timedelta(minutes=1))
        self.now = deadline
        wake(deadline)
        sensor._handle_scheduler_update()
        sensor.async_write_ha_state.assert_called_once_with()
        self.assertEqual(sensor.extra_state_attributes["scheduled_start"], "18:01")
        _, wake, deadline = alarm.call_args.args
        self.assertEqual(deadline, NOW + timedelta(minutes=2))
        self.now = NOW + timedelta(minutes=4)
        wake(deadline)
        self.assertEqual(sensor.async_write_ha_state.call_count, 2)
        self.assertEqual(sensor.native_value, "turn_off")
        self.assertNotIn("scheduled_temperature", sensor.extra_state_attributes)
        self.assertNotIn("scheduled_fan_mode", sensor.extra_state_attributes)
        self.assertEqual(self.manager.calls, [])
        self.save.assert_not_awaited()
        for callback in remove:
            callback()
        alarm.return_value.assert_called_once_with()
