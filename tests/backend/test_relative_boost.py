"""One-shot relative Boost resolution and its existing lifecycle."""

from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import patch

from . import test_boost_return as fixtures
from . import test_room_group_runtime as group_fixtures
from custom_components.velair.relative_boost import resolve_relative_boost


class RelativeBoostTargetTests(unittest.TestCase):
    def scalar(self, current, offset, minimum=15, maximum=30, step=.5):
        return resolve_relative_boost({"temperature": current}, offset, minimum, maximum, step)

    def test_signed_scalar_and_zero(self):
        for offset, expected in ((-3, 18), (3, 24), (0, 21)):
            with self.subTest(offset=offset):
                result = self.scalar(21, offset)
                self.assertEqual(result.target, {"temperature": expected})
                self.assertIsNone(result.limited_by)

    def test_both_physical_limits(self):
        for current, offset, expected, boundary in ((28, 5, 30, "maximum"), (17, -5, 15, "minimum")):
            with self.subTest(boundary=boundary):
                result = self.scalar(current, offset)
                self.assertEqual(result.target["temperature"], expected)
                self.assertEqual(result.requested["temperature"], current + offset)
                self.assertEqual(result.limited_by, boundary)

    def test_rounding_alone_has_no_limit_advisory(self):
        result = self.scalar(21, .3)
        self.assertEqual(result.target["temperature"], 21.5)
        self.assertIsNone(result.limited_by)

    def test_boundary_not_on_grid_uses_last_valid_target(self):
        self.assertEqual(self.scalar(28, 5, maximum=30.2).target["temperature"], 30)

    def test_offset_can_be_fully_limited(self):
        result = self.scalar(15, -3)
        self.assertEqual(result.target["temperature"], 15)
        self.assertEqual(result.limited_by, "minimum")

    def test_range_width_preserved_at_both_limits(self):
        for offset, low, high, limited_by in ((3, 21, 25, "maximum"), (-9, 15, 19, "minimum")):
            result = resolve_relative_boost({"target_temp_low": 20, "target_temp_high": 24}, offset, 15, 25, .5)
            self.assertEqual(result.target, {"target_temp_low": low, "target_temp_high": high})
            self.assertEqual(result.limited_by, limited_by)

    def test_range_rounds_as_whole_and_preserves_non_integer_width(self):
        result = resolve_relative_boost({"target_temp_low": 20, "target_temp_high": 23.5}, .3, 15, 30, .5)
        self.assertEqual(result.target, {"target_temp_low": 20.5, "target_temp_high": 24})
        self.assertIsNone(result.limited_by)

    def test_range_impossible_grid_rejected(self):
        with self.assertRaises(ValueError):
            resolve_relative_boost({"target_temp_low": 20, "target_temp_high": 23.3}, 1, 15, 30, .5)

    def test_fahrenheit_offset_is_literal_difference(self):
        self.assertEqual(self.scalar(70, 3, 50, 90, 1).target["temperature"], 73)

    def test_nonfinite_and_boolean_offsets_rejected(self):
        for value in (float("nan"), float("inf"), -float("inf"), True, False, None, "no", 10 ** 400):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.scalar(21, value)

    def test_invalid_reference_rejected(self):
        for reference in ({}, {"temperature": float("nan")}, {"temperature": True},
                          {"target_temp_low": 20}, {"target_temp_low": 24, "target_temp_high": 20}):
            with self.subTest(reference=reference), self.assertRaises(ValueError):
                resolve_relative_boost(reference, 1, 15, 30, .5)


class RelativeBoostRuntimeTests(unittest.IsolatedAsyncioTestCase):
    # Reuse the delayed real ClimateManager fixture without rerunning its suite.
    asyncSetUp = fixtures.BoostReturnTests.asyncSetUp
    asyncTearDown = fixtures.BoostReturnTests.asyncTearDown
    track = fixtures.BoostReturnTests.track
    save = fixtures.BoostReturnTests.save
    make_scheduler = fixtures.BoostReturnTests.make_scheduler
    route_service = fixtures.BoostReturnTests.route_service
    report = fixtures.BoostReturnTests.report
    drain = fixtures.BoostReturnTests.drain
    target_calls = fixtures.BoostReturnTests.target_calls
    restart = fixtures.BoostReturnTests.restart
    block = fixtures.BoostReturnTests.block

    async def relative(self, offset, **kwargs):
        await self.scheduler.async_set_zone_boost(
            self.entity, None, (self.now + timedelta(hours=1)).isoformat(),
            temperature_offset=offset, **kwargs,
        )

    async def test_captures_equipment_target_before_assist_clears(self):
        async def clear(*args, **kwargs):
            self.hass.states[self.entity].attributes["temperature"] = 20
        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", side_effect=clear):
            await self.relative(-3)
        self.assertEqual(self.target_calls()[-1]["temperature"], 21)
        stored = self.data["zones"][self.entity]["override"]
        self.assertEqual(stored["temperature"], 21)
        self.assertNotIn("temperature_offset", stored)
        self.assertEqual(stored["previous_state"]["temperature"], 20)

    async def test_separate_calls_use_new_live_target_preserving_restore_state(self):
        await self.relative(-3)
        await self.report()
        await self.relative(-3)
        self.assertEqual(self.target_calls()[-1]["temperature"], 18)
        self.assertEqual(self.data["zones"][self.entity]["override"]["previous_state"]["temperature"], 24)

    async def test_failed_validation_preserves_existing_boost(self):
        await self.relative(-3)
        previous = deepcopy(self.data["zones"][self.entity]["override"])
        with self.assertRaises(ValueError):
            await self.relative(float("nan"))
        self.assertEqual(self.data["zones"][self.entity]["override"], previous)

    async def test_absolute_and_relative_inputs_rejected_before_mutation(self):
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_zone_boost(
                self.entity, 21, (self.now + timedelta(hours=1)).isoformat(), temperature_offset=1,
            )
        self.assertIsNone(self.data["zones"][self.entity].get("override"))

    async def test_unavailable_or_missing_reference_rejected(self):
        self.hass.states[self.entity].state = "unavailable"
        with self.assertRaises(ValueError):
            await self.relative(-3)
        self.hass.states[self.entity].state = "heat"
        self.hass.states[self.entity].attributes.pop("temperature")
        with self.assertRaises(ValueError):
            await self.relative(-3)
        self.assertIsNone(self.data["zones"][self.entity].get("override"))

    async def test_restart_reuses_absolute_result_and_cancel_uses_normal_return(self):
        await self.relative(-3)
        await self.report()
        await self.restart(apply_current_schedule=True)
        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 21)
        await self.scheduler.async_cancel_zone_boost(self.entity)
        self.assertEqual(self.target_calls()[-1]["temperature"], 20)

    async def test_full_limit_still_stores_a_normal_boost(self):
        self.hass.states[self.entity].attributes.update(temperature=15, min_temp=15, max_temp=30)
        await self.relative(-3)
        self.assertEqual(self.data["zones"][self.entity]["override"]["temperature"], 15)

    async def test_explicit_mode_must_accept_captured_target_kind(self):
        self.hass.states[self.entity].attributes.update(
            hvac_modes=["off", "heat", "cool", "heat_cool"], supported_features=3,
        )
        with self.assertRaises(ValueError):
            await self.relative(1, hvac_mode="heat_cool")

    async def test_off_with_valid_target_keeps_normal_boost_activation(self):
        self.hass.states[self.entity].state = "off"
        self.device.device.state = "off"
        await self.relative(-3)
        self.assertNotEqual(self.device.device.state, "off")
        self.assertEqual(self.target_calls()[-1]["temperature"], 21)

    async def test_boolean_equipment_reference_rejected_even_with_low_device_minimum(self):
        self.hass.states[self.entity].attributes.update(temperature=True, min_temp=0)
        with self.assertRaises(ValueError):
            await self.relative(1)
        self.assertIsNone(self.data["zones"][self.entity].get("override"))

    async def test_range_capture_preserves_width_at_upper_boundary(self):
        self.hass.states[self.entity].state = "heat_cool"
        self.hass.states[self.entity].attributes.update(
            supported_features=3, target_temp_low=20, target_temp_high=24, max_temp=25,
        )
        self.device.device = deepcopy(self.hass.states[self.entity])
        await self.relative(3)
        payload = self.target_calls()[-1]
        self.assertNotIn("temperature", payload)
        self.assertEqual((payload["target_temp_low"], payload["target_temp_high"]), (21, 25))

    async def test_range_to_scalar_mode_is_rejected_without_mutation(self):
        self.hass.states[self.entity].state = "heat_cool"
        self.hass.states[self.entity].attributes.update(
            supported_features=3, target_temp_low=20, target_temp_high=24,
        )
        with self.assertRaises(ValueError):
            await self.relative(1, hvac_mode="heat")
        self.assertIsNone(self.data["zones"][self.entity].get("override"))

    async def test_incomplete_canonical_range_does_not_fall_back_to_stale_scalar(self):
        self.hass.states[self.entity].state = "heat_cool"
        self.hass.states[self.entity].attributes.update(supported_features=3, target_temp_low=20)
        with self.assertRaises(ValueError):
            await self.relative(1)
        self.assertIsNone(self.data["zones"][self.entity].get("override"))


class RelativeBoostGroupTests(unittest.IsolatedAsyncioTestCase):
    setUp = group_fixtures.RoomGroupRuntimeTest.setUp

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def relative(self, offset):
        await self.scheduler.async_set_zone_boost(
            "climate.b", None, (fixtures.NOW + timedelta(hours=1)).isoformat(),
            temperature_offset=offset,
        )

    async def test_member_routes_relative_target_to_logical_owner(self):
        await self.relative(-3)
        self.assertEqual(self.data["zones"]["group.room"]["override"]["temperature"], 17)

    async def test_disagreeing_members_are_rejected_without_averaging(self):
        self.hass.states["climate.b"].attributes["temperature"] = 22
        with self.assertRaises(ValueError):
            await self.relative(-3)
        self.assertIsNone(self.data["zones"]["group.room"].get("override"))

    async def test_group_target_validated_against_every_member_grid_before_storage(self):
        self.hass.states["climate.a"].attributes["target_temp_step"] = 1
        self.hass.states["climate.b"].attributes.update(min_temp=5.5, target_temp_step=1)
        with self.assertRaisesRegex(ValueError, "grid"):
            await self.relative(1)
        self.assertIsNone(self.data["zones"]["group.room"].get("override"))

    async def test_selected_delivery_uses_existing_controller_projection(self):
        self.data["room_groups"]["group.room"].update(delivery_mode="selected", delivery_entity_id="climate.a")
        self.hass.states["climate.b"].attributes["temperature"] = 22
        await self.relative(-3)
        self.assertEqual(self.data["zones"]["group.room"]["override"]["temperature"], 17)
