"""Exercise late Home Assistant callbacks after an accepted weekly early start."""

from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import patch

from . import test_room_group_runtime as groups
from .helpers import EVENT_TYPE_CLIMATE_TARGET_APPLIED, NOW, scheduler_module
from .test_room_group_runtime import GROUP


class DelayedPreconditioningTest(unittest.IsolatedAsyncioTestCase):
    asyncTearDown = groups.RoomGroupRuntimeTest.asyncTearDown

    def setUp(self):
        groups.RoomGroupRuntimeTest.setUp(self)
        self.now = NOW - timedelta(minutes=1)
        self.enterContext(patch.object(scheduler_module.dt_util, "now", lambda: self.now))
        self.timers = {}

        def track(_hass, callback, when):
            self.timers[callback] = when
            return lambda: self.timers.pop(callback, None)

        self.enterContext(patch.object(scheduler_module, "async_track_point_in_time", track))

    async def wake(self, scheduled, actual):
        self.now = actual
        callbacks = [cb for cb, deadline in self.timers.items() if deadline == scheduled]
        self.assertEqual(len(callbacks), 1, (scheduled, self.timers))
        callback = callbacks[0]
        self.timers.pop(callback)
        await callback(scheduled)

    @property
    def applied(self):
        return [data["start"] for _, data in self.hass.bus.events
                if data.get("event") == EVENT_TYPE_CLIMATE_TARGET_APPLIED]

    def assert_commands(self, mode, target=None):
        commands = [(name, data["entity_id"], data.get("temperature", data.get("hvac_mode")))
                    for domain, name, data, _ in self.hass.services.calls if domain == "climate"]
        expected = [("set_hvac_mode", member, mode) for member in GROUP["members"]]
        if target is not None:
            expected.extend(("set_temperature", member, target) for member in GROUP["members"])
        self.assertCountEqual(commands, expected)

    async def start_early(self, *, cool=False, later_block=False, second_zone=False, assisted_offset=False):
        mode = "cool" if cool else "heat"
        previous, current, target = (28, 26, 23) if cool else (15, 17, 20)
        zone = self.data["zones"][GROUP["id"]]
        zone["preconditioning"].update(enabled=True, fallback_minutes_per_degree=10)
        delivered = target
        if assisted_offset:
            # The thermostat is one degree closer to target than the room.
            self.hass.states["sensor.room"].state = str(current)
            current = 25 if cool else 18
            delivered = 20 if cool else 23
            zone["preconditioning"].update(
                room_temperature_entity_id="sensor.room", room_sensor_assist_enabled=True,
                room_sensor_assist_deadband=0, room_sensor_assist_max_delta=4,
                heating_setpoint_offset=2, cooling_setpoint_offset=2,
            )
        for member in GROUP["members"]:
            state = self.hass.states[member]
            state.state = mode
            state.attributes.update(temperature=previous, current_temperature=current)
        zone["schedule"]["tuesday"] = [
            {"start": "12:00", "action": "set_temperature", "temperature": previous, "hvac_mode": mode},
            {"start": "19:00", "action": "set_temperature", "temperature": target, "hvac_mode": mode},
            {"start": "19:15", "action": "turn_off"},
        ]
        if later_block:
            zone["schedule"]["tuesday"].append(
                {"start": "19:30", "action": "set_temperature", "temperature": 25 if cool else 18,
                 "hvac_mode": mode}
            )
        if second_zone:
            other = self.data["zones"]["climate.other"] = deepcopy(zone)
            other["preconditioning"]["enabled"] = False
            other["schedule"]["tuesday"] = [{"start": "19:45", "action": "turn_off"}]
            self.hass.states["climate.other"] = deepcopy(self.hass.states[GROUP["members"][0]])
        self.scheduler.async_schedule_next_event()
        await self.wake(NOW, NOW)
        self.assertEqual(self.applied, ["19:00"])
        self.assert_commands(mode, delivered)
        # Thermostats acknowledge the setting, but the room remains three degrees away.
        for member in GROUP["members"]:
            self.hass.states[member].attributes["temperature"] = delivered
        self.hass.services.calls.clear()

    async def test_heat_exact_off_boundary_and_repeated_callback(self):
        await self.start_early()
        off = NOW + timedelta(minutes=75)
        await self.wake(NOW + timedelta(hours=1), off)
        self.assert_commands("off")
        await self.scheduler._handle_timer(off)
        self.assert_commands("off")
        self.assertEqual(self.applied, ["19:00", "19:15"])

    async def test_cooling_after_off_preserves_future_zone_deadline(self):
        await self.start_early(cool=True, second_zone=True)
        await self.wake(NOW + timedelta(hours=1), NOW + timedelta(minutes=80))
        self.assert_commands("off")
        self.assertEqual(self.applied, ["19:00", "19:15"])
        self.assertIn(NOW + timedelta(minutes=105), self.timers.values())

    async def test_no_nominal_replay_one_second_before_off(self):
        await self.start_early()
        off = NOW + timedelta(minutes=75)
        await self.wake(NOW + timedelta(hours=1), off - timedelta(seconds=1))
        self.assertFalse([call for call in self.hass.services.calls if call[0] == "climate"])
        await self.wake(off, off)
        self.assert_commands("off")
        self.assertEqual(self.applied, ["19:00", "19:15"])

    async def test_later_target_supersedes_missed_off(self):
        await self.start_early(later_block=True)
        await self.wake(NOW + timedelta(hours=1), NOW + timedelta(minutes=95))
        self.assert_commands("heat", 18)
        self.assertEqual(self.applied, ["19:00", "19:30"])

    async def check_offset_retirement(self, *, cool, later_block):
        await self.start_early(cool=cool, later_block=later_block, assisted_offset=True)
        await self.wake(NOW + timedelta(hours=1), NOW + timedelta(minutes=95 if later_block else 80))
        if later_block:
            # Room Assist still compensates one degree. The early-start offset has ended.
            self.assert_commands("cool" if cool else "heat", 24 if cool else 19)
        else:
            self.assert_commands("off")
        self.assertEqual(self.applied, ["19:00", "19:30" if later_block else "19:15"])

    async def test_heating_offset_does_not_duplicate_off(self):
        await self.check_offset_retirement(cool=False, later_block=False)

    async def test_cooling_offset_does_not_duplicate_off(self):
        await self.check_offset_retirement(cool=True, later_block=False)

    async def test_offset_without_learning_session_does_not_duplicate_off(self):
        await self.start_early(assisted_offset=True)
        self.scheduler._discard_preconditioning_session(GROUP["id"], report=False)
        await self.wake(NOW + timedelta(hours=1), NOW + timedelta(minutes=80))
        self.assert_commands("off")
        self.assertEqual(self.applied, ["19:00", "19:15"])

    async def test_heating_offset_does_not_duplicate_later_target(self):
        await self.check_offset_retirement(cool=False, later_block=True)

    async def test_cooling_offset_does_not_duplicate_later_target(self):
        await self.check_offset_retirement(cool=True, later_block=True)

    async def test_active_member_boost_wins_over_group_off(self):
        await self.start_early()
        until = NOW + timedelta(hours=2)
        await self.scheduler.async_set_zone_boost(GROUP["members"][0], 22, until.isoformat(), "heat")
        self.hass.services.calls.clear()
        self.now = NOW + timedelta(minutes=80)
        await self.scheduler._handle_timer(NOW + timedelta(hours=1))
        self.assertFalse([call for call in self.hass.services.calls if call[0] == "climate"])
        self.assertEqual(self.data["zones"][GROUP["id"]]["override"]["temperature"], 22)
