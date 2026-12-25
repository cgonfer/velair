"""Independent QA: expectations frozen before implementation inspection.

Scenarios and expected values were recorded before implementation inspection.
Fixture reuse is limited to setup, observation delivery and restart machinery.
Literal expected temperatures below are not calculated by production helpers.
Clarifications received before inspection: numeric strings are accepted; grids
start at effective minimum and ties round upward; existing absolute transport
failure semantics apply; notices are best-effort after complete delivery.
"""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from . import test_boost_return as infrastructure
from . import test_room_group_runtime as group_infrastructure
from .helpers import FakeHass
from custom_components.velair.boost_notifications import BoostLimitNotifications
from custom_components.velair.relative_boost import RelativeBoostTarget, resolve_relative_boost
from custom_components.velair.services import BOOST_SCHEMA


class IndependentRelativeArithmeticTests(unittest.TestCase):
    def test_literal_scalar_cases_and_minimum_anchored_grid(self):
        cases = [
            (19, 1.5, 7, 26, .5, 20.5, None),
            (76, -3, 50, 90, 1, 73, None),
            (19, 0, 7, 26, .5, 19, None),
            (21, 10, 7, 26, .5, 26, "maximum"),
            (19, -20, 7, 26, .5, 7, "minimum"),
            (20, .8, 7, 26, .5, 21, None),
            # Clarified rounding oracle, including a nonzero grid origin/tie.
            (20.2, .5, 7.2, 26.2, 1, 21.2, None),
            (20, .25, 7, 26, .5, 20.5, None),
            # Rounding toward the final valid grid point alone is not limiting.
            (25.5, .2, 7, 25.8, .5, 25.5, None),
        ]
        for current, offset, low, high, step, applied, limited in cases:
            with self.subTest(current=current, offset=offset, minimum=low):
                result = resolve_relative_boost({"temperature": current}, offset, low, high, step)
                self.assertEqual(result.target, {"temperature": applied})
                self.assertEqual(result.limited_by, limited)

    def test_whole_range_shifts_and_clamps_without_changing_width(self):
        for offset, expected, limit in [
            (2, {"target_temp_low": 19, "target_temp_high": 23}, None),
            (5, {"target_temp_low": 20, "target_temp_high": 24}, "maximum"),
            (-12, {"target_temp_low": 8, "target_temp_high": 12}, "minimum"),
            (.8, {"target_temp_low": 18, "target_temp_high": 22}, None),
        ]:
            with self.subTest(offset=offset):
                result = resolve_relative_boost(
                    {"target_temp_low": 17, "target_temp_high": 21}, offset, 8, 24, .5)
                self.assertEqual(result.target, expected)
                self.assertEqual(result.limited_by, limit)

    def test_invalid_baselines_and_unrepresentable_range_reject(self):
        for reference in [{}, {"temperature": True}, {"temperature": float("nan")},
                          {"target_temp_low": 17},
                          {"target_temp_low": 21, "target_temp_high": 17},
                          {"target_temp_low": 17, "target_temp_high": 21.3}]:
            with self.subTest(reference=reference), self.assertRaises(ValueError):
                resolve_relative_boost(reference, 2, 8, 24, .5)

    def test_public_schema_preserves_absolute_targets_and_coerces_finite_strings(self):
        base = {"entity_id": "climate.room", "duration_minutes": 35}
        for target in [{"temperature": 20.5}, {"target_temp_low": 17, "target_temp_high": 21}]:
            with self.subTest(target=target):
                self.assertEqual(BOOST_SCHEMA({**base, **target}), {**base, **target})
        self.assertEqual(BOOST_SCHEMA({**base, "temperature_offset": "-3"})["temperature_offset"], -3.)
        for value in [True, False, float("nan"), float("inf"), -float("inf"), "not numeric", None]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                BOOST_SCHEMA({**base, "temperature_offset": value})
        for target in [{"temperature": 20}, {"target_temp_low": 17},
                       {"target_temp_high": 21}, {"target_temp_low": 17, "target_temp_high": 21}]:
            with self.subTest(target=target), self.assertRaises(ValueError):
                BOOST_SCHEMA({**base, **target, "temperature_offset": 2})


class IndependentRelativeRuntimeTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = infrastructure.BoostReturnTests.asyncSetUp
    asyncTearDown = infrastructure.BoostReturnTests.asyncTearDown
    track = infrastructure.BoostReturnTests.track
    save = infrastructure.BoostReturnTests.save
    make_scheduler = infrastructure.BoostReturnTests.make_scheduler
    route_service = infrastructure.BoostReturnTests.route_service
    report = infrastructure.BoostReturnTests.report
    drain = infrastructure.BoostReturnTests.drain
    target_calls = infrastructure.BoostReturnTests.target_calls
    restart = infrastructure.BoostReturnTests.restart

    def equipment(self, target=19, mode="heat", **attributes):
        self.hass.states[self.entity].state = mode
        self.hass.states[self.entity].attributes.update(
            temperature=target, min_temp=7, max_temp=26, target_temp_step=.5,
            current_temperature=11, **attributes)
        self.device.device = deepcopy(self.hass.states[self.entity])

    async def relative(self, offset, **options):
        await self.scheduler.async_set_zone_boost(
            self.entity, None, (self.now + timedelta(minutes=35)).isoformat(),
            temperature_offset=offset, **options)

    def capture_notices(self, *, fail=False):
        self.notices = []
        self.notice_created = asyncio.Event()
        self.active_notices = {"velair_room_assist_sentinel": "Room Assist"}
        async def route(domain, action, data, **kwargs):
            if domain != "persistent_notification":
                return await self.route_service(domain, action, data, **kwargs)
            self.notices.append((action, dict(data)))
            if fail:
                raise RuntimeError("independent QA notification outage")
            if action == "create":
                self.active_notices[data["notification_id"]] = data["message"]
                self.notice_created.set()
            elif action == "dismiss":
                self.active_notices.pop(data["notification_id"], None)
        self.hass.services.async_call = route

    async def test_reported_target_wins_over_sensor_schedule_and_retirement(self):
        self.equipment()
        self.data["zones"][self.entity]["schedule"]["tuesday"][0]["temperature"] = 23
        self.hass.states["sensor.room"] = SimpleNamespace(state="11", attributes={"unit_of_measurement": "°C"})
        self.data["zones"][self.entity]["preconditioning"]["room_temperature_entity_id"] = "sensor.room"
        order = []
        original = self.scheduler._climate_manager.climate_state_snapshot_from_state
        def capture(*args, **kwargs):
            order.append("capture")
            return original(*args, **kwargs)
        async def retire(*args, **kwargs):
            order.append("retire")
            self.hass.states[self.entity].attributes["temperature"] = 25
        with patch.object(self.scheduler._climate_manager, "climate_state_snapshot_from_state", side_effect=capture), \
             patch.object(self.scheduler, "_async_clear_room_sensor_assist", side_effect=retire):
            await self.relative(2)
        self.assertLess(order.index("capture"), order.index("retire"))
        self.assertEqual(self.target_calls()[-1], {"entity_id": self.entity, "temperature": 21})
        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 21)

    async def test_calls_accumulate_only_when_equipment_has_reported_new_target(self):
        self.equipment(20)
        await self.relative(2)
        await self.relative(2)  # Delayed HA state still reports 20.
        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 22)
        await self.report()
        await self.relative(2)
        self.assertEqual(self.target_calls()[-1]["temperature"], 24)
        self.assertEqual(self.data["zones"][self.entity]["override"]["previous_state"]["temperature"], 20)

    async def test_invalid_offset_is_transactionally_inert_with_active_boost(self):
        self.equipment()
        self.capture_notices()
        await self.relative(50)
        before, calls, saves, notices = deepcopy(self.data), len(self.device.calls), len(self.persisted), len(self.notices)
        for invalid in [True, False, float("nan"), float("inf"), -float("inf"), "bad"]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                await self.relative(invalid)
            self.assertEqual(self.data, before)
            self.assertEqual((len(self.device.calls), len(self.persisted), len(self.notices)), (calls, saves, notices))

    async def test_invalid_reference_never_retires_assist_or_uses_fallback(self):
        self.equipment()
        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", new_callable=AsyncMock) as retire:
            for value in [None, True, float("nan"), float("inf")]:
                self.hass.states[self.entity].attributes["temperature"] = value
                before = deepcopy(self.data)
                with self.subTest(value=value), self.assertRaises(ValueError):
                    await self.relative(2)
                self.assertEqual(self.data, before)
                retire.assert_not_awaited()
        self.assertEqual(self.device.calls, [])
        self.assertEqual(self.persisted, [])

    async def test_native_fahrenheit_cooling_offset_is_literal(self):
        self.hass.config.units.temperature_unit = "°F"
        self.equipment(76, "cool", temperature_unit="°F")
        self.hass.states[self.entity].attributes.update(min_temp=50, max_temp=90, target_temp_step=1)
        await self.relative(-3)
        self.assertEqual(self.target_calls()[-1]["temperature"], 73)
        self.assertEqual(self.device.device.state, "cool")

    async def test_mode_policy_and_option_delivery_remain_absolute_boost_policy(self):
        self.equipment()
        await self.relative(2, hvac_mode="cool", preset_mode="temporary")
        self.assertEqual(self.device.device.state, "cool")
        self.assertEqual(self.device.device.attributes["preset_mode"], "temporary")
        self.assertEqual(self.device.calls[-1][0], "set_temperature")
        self.assertEqual(self.target_calls()[-1]["temperature"], 21)

    async def test_off_equipment_uses_first_nonoff_mode(self):
        self.equipment(19, "off", hvac_modes=["off", "cool", "heat"])
        await self.relative(2)
        self.assertEqual(self.device.device.state, "cool")
        self.assertEqual(self.target_calls()[-1]["temperature"], 21)

    async def test_incompatible_mode_and_impossible_range_grid_have_no_mutation(self):
        self.equipment(19, "heat_cool", supported_features=3,
                       target_temp_low=17, target_temp_high=21.3)
        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", new_callable=AsyncMock) as retire:
            before = deepcopy(self.data)
            with self.assertRaises(ValueError):
                await self.relative(2)
            self.assertEqual(self.data, before)
            retire.assert_not_awaited()
            self.hass.states[self.entity].attributes["target_temp_high"] = 21
            with self.assertRaises(ValueError):
                await self.relative(2, hvac_mode="heat")
            self.assertEqual(self.data, before)
            retire.assert_not_awaited()

    async def test_range_delivers_preserved_width_at_bound_and_persists_absolute_only(self):
        self.equipment(19, "heat_cool", supported_features=3,
                       target_temp_low=17, target_temp_high=21)
        self.hass.states[self.entity].attributes.update(min_temp=8, max_temp=24)
        self.capture_notices()
        await self.relative(5)
        self.assertEqual(self.target_calls()[-1], {
            "entity_id": self.entity, "target_temp_low": 20, "target_temp_high": 24})
        stored = self.persisted[-1]["zones"][self.entity]["override"]
        self.assertEqual((stored["target_temp_low"], stored["target_temp_high"]), (20, 24))
        self.assertNotIn("temperature_offset", stored)
        creates = [data for action, data in self.notices if action == "create"]
        self.assertEqual(len(creates), 1)
        for value in ["22–26", "20–24", "24"]:
            self.assertIn(value, creates[0]["message"])

    async def test_retry_uses_fixed_absolute_target_and_announces_only_after_acceptance(self):
        self.equipment()
        self.capture_notices()
        self.device.fail_service = "set_temperature"
        with patch("custom_components.velair.climate_delivery.RETRY_DELAYS", (.01, .01)):
            with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
                await self.relative(50)
            self.assertEqual(self.notices, [])
            self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 26)
            self.hass.states[self.entity].attributes["temperature"] = 12
            self.device.fail_service = None
            # A real recovery worker reuses the intent, not an expected-value helper.
            await asyncio.wait_for(self.notice_created.wait(), 1)
        self.assertGreaterEqual(len(self.target_calls()), 2)
        self.assertTrue(all(call["temperature"] == 26 for call in self.target_calls()))
        self.assertEqual(len([1 for action, _ in self.notices if action == "create"]), 1)

    async def test_limited_notice_is_unique_and_cancellation_preserves_room_assist_namespace(self):
        self.equipment()
        self.capture_notices()
        await self.relative(50)
        await self.report()
        await self.drain()
        creates = [data for action, data in self.notices if action == "create"]
        self.assertEqual(len(creates), 1)
        for value in ["69", "26"]:
            self.assertIn(value, creates[0]["message"])
        own_id = creates[0]["notification_id"]
        self.assertNotEqual(own_id, "velair_room_assist_sentinel")
        await self.scheduler.async_cancel_zone_boost(self.entity)
        await self.drain()
        self.assertNotIn(own_id, self.active_notices)
        self.assertEqual(self.active_notices["velair_room_assist_sentinel"], "Room Assist")
        self.assertEqual(self.target_calls()[-1]["temperature"], 20)

    async def test_step_rounding_without_physical_limit_is_silent(self):
        self.equipment(20)
        self.capture_notices()
        await self.relative(.8)
        self.assertEqual(self.target_calls()[-1]["temperature"], 21)
        self.assertEqual(self.notices, [])

    async def test_successful_absolute_replacement_clears_previous_limit(self):
        self.equipment()
        self.capture_notices()
        await self.relative(50)
        own_id = [data for action, data in self.notices if action == "create"][0]["notification_id"]
        await self.scheduler.async_set_zone_boost(
            self.entity, 20.5, (self.now + timedelta(minutes=20)).isoformat())
        self.assertNotIn(own_id, self.active_notices)
        self.assertEqual(self.target_calls()[-1]["temperature"], 20.5)

    async def test_notification_outage_does_not_fail_delivery_or_cancellation(self):
        self.equipment()
        self.capture_notices(fail=True)
        with self.assertLogs("custom_components.velair.boost_notifications", level="ERROR"):
            await self.relative(50)
            await self.scheduler.async_cancel_zone_boost(self.entity)
            await self.drain()
        self.assertEqual(self.target_calls()[0]["temperature"], 26)
        self.assertEqual(self.target_calls()[-1]["temperature"], 20)
        self.assertIsNone(self.data["zones"][self.entity]["override"])

    async def test_restart_clears_prior_notice_without_relative_recalculation_or_recreation(self):
        self.equipment()
        self.capture_notices()
        await self.relative(50)
        await self.report()
        own_id = [data for action, data in self.notices if action == "create"][0]["notification_id"]
        self.notices.clear()
        self.hass.states[self.entity].attributes["temperature"] = 12
        self.device.calls.clear()
        with patch("custom_components.velair.scheduler.resolve_relative_boost", side_effect=AssertionError("relative arithmetic on restart")):
            await self.restart(apply_current_schedule=True)
            await self.drain()
        self.assertNotIn(own_id, self.active_notices)
        self.assertFalse(any(action == "create" for action, _ in self.notices))
        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 26)
        self.assertTrue(all(call["temperature"] == 26 for call in self.target_calls()))

    async def test_expiry_uses_current_schedule_and_clears_own_notice(self):
        self.equipment()
        self.capture_notices()
        await self.relative(50)
        await self.report()
        own_id = [data for action, data in self.notices if action == "create"][0]["notification_id"]
        self.data["zones"][self.entity]["schedule"]["tuesday"][0]["temperature"] = 18.5
        self.now += timedelta(minutes=36)
        await self.scheduler._handle_timer(self.now)
        await self.drain()
        self.assertNotIn(own_id, self.active_notices)
        self.assertEqual(self.target_calls()[-1]["temperature"], 18.5)


class IndependentRelativeGroupTests(unittest.IsolatedAsyncioTestCase):
    setUp = group_infrastructure.RoomGroupRuntimeTest.setUp

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def relative(self, offset):
        await self.scheduler.async_set_zone_boost(
            "climate.b", None, (infrastructure.NOW + timedelta(minutes=35)).isoformat(),
            temperature_offset=offset)

    async def test_common_target_is_one_logical_boost_delivered_to_each_member(self):
        await self.relative(2)
        self.assertEqual(self.data["zones"]["group.room"]["override"]["temperature"], 22)
        targets = [data for domain, action, data, _ in self.hass.services.calls
                   if domain == "climate" and action == "set_temperature"]
        self.assertEqual(targets, [{"entity_id": "climate.a", "temperature": 22},
                                   {"entity_id": "climate.b", "temperature": 22}])

    async def test_conflicting_targets_and_member_grid_reject_before_mutation(self):
        self.hass.states["climate.b"].attributes["temperature"] = 22
        before = deepcopy(self.data)
        with self.assertRaises(ValueError):
            await self.relative(2)
        self.assertEqual(self.data, before)
        self.save.assert_not_awaited()
        self.assertEqual(self.hass.services.calls, [])
        self.hass.states["climate.b"].attributes.update(temperature=20, target_temp_step=1, min_temp=5.5)
        self.hass.states["climate.a"].attributes.update(target_temp_step=1)
        with self.assertRaises(ValueError):
            await self.relative(2)
        self.assertEqual(self.data, before)
        self.save.assert_not_awaited()

    async def test_partial_delivery_retains_absolute_retry_intent_without_limit_notice(self):
        calls = []
        async def fail_second(domain, action, data, **kwargs):
            calls.append((domain, action, dict(data)))
            if domain == "climate" and data["entity_id"] == "climate.b":
                raise RuntimeError("independent QA second member unavailable")
        self.hass.services.async_call = fail_second
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await self.relative(50)
        self.assertEqual(self.data["zones"]["group.room"]["override"]["temperature"], 35)
        self.assertFalse(any(domain == "persistent_notification" and action == "create"
                             for domain, action, _ in calls))


class IndependentRelativeNoticeOwnershipTests(unittest.IsolatedAsyncioTestCase):
    """Frozen race scenarios, with literal results independent of the resolver."""

    async def asyncSetUp(self):
        self.hass = FakeHass()
        self.a, self.b = "climate.study", "climate.bedroom"
        self.old = {"type": "boost", "temperature": 26}
        self.new = {"type": "boost", "temperature": 7}
        self.current = {self.a: self.old, self.b: self.new}
        self.visible = {"velair_room_assist_sentinel": "Room Assist"}
        self.operations = []
        self.high = RelativeBoostTarget({"temperature": 26}, {"temperature": 31}, "maximum", 26)
        self.low = RelativeBoostTarget({"temperature": 7}, {"temperature": -1}, "minimum", 7)
        self.notices = BoostLimitNotifications(self.hass, self.current.get)
        self.hass.services.async_call = self.service
        self.text = {"title": "QA", "message": "requested {requested}; applied {applied}; limit {limit}; {entity_id}"}
        self.translation = patch("custom_components.velair.boost_notifications.async_get_notification_text",
                                 return_value=self.text)
        self.translation.start()

    async def asyncTearDown(self):
        await self.notices.async_stop()
        self.translation.stop()

    async def service(self, domain, action, data, **kwargs):
        self.operations.append((action, dict(data)))
        if action == "create":
            self.visible[data["notification_id"]] = data["message"]
        elif action == "dismiss":
            self.visible.pop(data["notification_id"], None)

    async def update(self, entity, owner, result):
        await self.notices.async_update(entity, owner, result, "°C", lambda: True)

    async def test_old_translation_cannot_publish_after_newer_boost_takes_ownership(self):
        entered, release = asyncio.Event(), asyncio.Event()
        async def translate(*_):
            entered.set()
            await release.wait()
            return self.text
        with patch("custom_components.velair.boost_notifications.async_get_notification_text", side_effect=translate):
            old_task = asyncio.create_task(self.update(self.a, self.old, self.high))
            await asyncio.wait_for(entered.wait(), 1)
            self.current[self.a] = self.new
            release.set()
            await asyncio.wait_for(old_task, 1)
        self.assertEqual(self.operations, [])
        await self.update(self.a, self.new, self.low)
        self.assertEqual(len(self.visible), 2)
        self.assertIn("requested -1 °C; applied 7 °C; limit 7 °C", list(self.visible.values())[-1])

    async def test_old_create_completion_and_old_end_cannot_remove_newer_notice(self):
        entered, release = asyncio.Event(), asyncio.Event()
        first = True
        async def delayed_create(domain, action, data, **kwargs):
            nonlocal first
            if action == "create" and first:
                first = False
                entered.set()
                await release.wait()
            await self.service(domain, action, data, **kwargs)
        self.hass.services.async_call = delayed_create
        old_task = asyncio.create_task(self.update(self.a, self.old, self.high))
        await asyncio.wait_for(entered.wait(), 1)
        self.current[self.a] = self.new
        replacement = asyncio.create_task(self.update(self.a, self.new, self.low))
        release.set()
        await asyncio.wait_for(asyncio.gather(old_task, replacement), 1)
        self.notices.end(self.a, self.old)
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        self.assertEqual([action for action, _ in self.operations], ["create", "dismiss", "create"])
        own_values = [value for key, value in self.visible.items() if key != "velair_room_assist_sentinel"]
        self.assertEqual(len(own_values), 1)
        self.assertIn("requested -1 °C; applied 7 °C; limit 7 °C", own_values[0])

    async def test_two_zone_notices_remain_separate_and_only_ended_zone_is_cleared(self):
        await self.update(self.a, self.old, self.high)
        await self.update(self.b, self.new, self.low)
        self.assertEqual(len(self.visible), 3)
        self.current[self.a] = None
        self.notices.end(self.a, self.old)
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        self.assertEqual(len(self.visible), 2)
        self.assertTrue(any("climate.bedroom" in value for value in self.visible.values()))
        self.assertEqual(self.visible["velair_room_assist_sentinel"], "Room Assist")


