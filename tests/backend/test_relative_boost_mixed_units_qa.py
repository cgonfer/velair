"""Independent mixed-unit Boost QA; scenarios frozen before source inspection.

Oracles use hand-derived equivalents, never production conversion helpers.
Phase-2 clarifications: HA config owns logical units; existing effective-step
normalization rounds nearest/minimum-anchored, ties upward; a result off any
selected native grid rejects instead of searching a farther common lattice.
Contract correction after inspection/official HA verification: public HA absolute
states/services use configured units; mixed native goldens are tested at virtual
device methods in ha_integration/test_relative_boost_mixed_native_units.py.
"""

from copy import deepcopy
from datetime import timedelta
import asyncio
import unittest
from unittest.mock import patch

from . import test_room_group_runtime as infrastructure
from .helpers import NOW, normalize_schedule_data, VelairScheduler
from custom_components.velair.climate_manager import ClimateManager


class MixedUnitRelativeBoostQA(unittest.IsolatedAsyncioTestCase):
    setUp = infrastructure.RoomGroupRuntimeTest.setUp

    async def asyncSetUp(self):
        self.retry_patch = patch("custom_components.velair.climate_delivery.RETRY_DELAYS", (60, 60))
        self.retry_patch.start()
        self.configure()

    async def asyncTearDown(self):
        await self.scheduler.async_stop()
        self.retry_patch.stop()

    def configure(self, *, logical="°C", mode="heat", c=20, f=68,
                  c_limits=(10, 30), f_limits=(50, 86), steps=(.5, .9)):
        self.hass.config.units.temperature_unit = logical
        for member, unit, value, limits, step in (
            ("climate.a", "°C", c, c_limits, steps[0]),
            ("climate.b", "°F", f, f_limits, steps[1]),
        ):
            state = self.hass.states[member]
            state.state = mode
            # Fixture input is a native device value; HA reports it canonically.
            def reported(native):
                if unit == logical:
                    return native
                return round((native - 32) * 5 / 9 if logical == "°C" else native * 9 / 5 + 32, 6)
            state.attributes.update(temperature_unit=logical, unit_of_measurement=unit, temperature=reported(value),
                min_temp=reported(limits[0]), max_temp=reported(limits[1]), target_temp_step=step,
                hvac_modes=["off", "heat", "cool", "heat_cool"],
                supported_features=3, current_temperature=19 if unit == "°C" else 66.2)
            state.attributes.pop("target_temp_low", None)
            state.attributes.pop("target_temp_high", None)

    def ranges(self, c=(18, 23), f=(64.4, 73.4)):
        canonical = c if self.hass.config.units.temperature_unit == "°C" else f
        for member in ("climate.a", "climate.b"):
            state = self.hass.states[member]
            state.state = "heat_cool"
            state.attributes.pop("temperature", None)
            state.attributes.update(target_temp_low=canonical[0], target_temp_high=canonical[1])

    async def relative(self, offset, **options):
        await self.scheduler.async_set_zone_boost("climate.b", None,
            (NOW + timedelta(minutes=35)).isoformat(), temperature_offset=offset, **options)

    def targets(self):
        return [payload for domain, action, payload, _ in self.hass.services.calls
                if domain == "climate" and action == "set_temperature"]

    def notices(self):
        return [payload for domain, action, payload, _ in self.hass.services.calls
                if domain == "persistent_notification" and action == "create"]

    def stored(self):
        return self.data["zones"]["group.room"]["override"]

    def assert_scalar(self, logical):
        self.assertEqual(self.stored()["temperature"], logical)
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.a", "temperature": logical},
            {"entity_id": "climate.b", "temperature": logical}])
        self.assertNotIn("temperature_offset", self.stored())

    def assert_range(self, logical):
        self.assertEqual((self.stored()["target_temp_low"], self.stored()["target_temp_high"]), logical)
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.a", "target_temp_low": logical[0], "target_temp_high": logical[1]},
            {"entity_id": "climate.b", "target_temp_low": logical[0], "target_temp_high": logical[1]}])
        self.assertNotIn("temperature", self.stored())
        self.assertNotIn("temperature_offset", self.stored())

    async def assert_atomic_rejection(self, offset=1.5, **options):
        before = deepcopy(self.data)
        calls = deepcopy(self.hass.services.calls)
        saves = self.save.await_count
        with patch.object(self.scheduler, "_async_clear_room_sensor_assist") as clear:
            with self.assertRaises(ValueError):
                await self.relative(offset, **options)
            clear.assert_not_awaited()
        self.assertEqual(self.data, before)
        self.assertEqual(self.hass.services.calls, calls)
        self.assertEqual(self.save.await_count, saves)

    async def test_celsius_positive_offset_converts_absolute_delivery_only(self):
        await self.relative(1.5)
        self.assert_scalar(21.5)
        self.assertEqual(self.notices(), [])
        self.assertEqual(self.stored()["until"], (NOW + timedelta(minutes=35)).isoformat())

    async def test_celsius_negative_cooling_offset(self):
        self.configure(mode="cool")
        await self.relative(-2.5)
        self.assert_scalar(17.5)

    async def test_fahrenheit_positive_delta_is_not_absolute_conversion(self):
        self.configure(logical="°F")
        await self.relative(2.7)
        self.assert_scalar(70.7)

    async def test_fahrenheit_negative_cooling_delta(self):
        self.configure(logical="°F", mode="cool")
        await self.relative(-4.5)
        self.assert_scalar(63.5)

    async def test_zero_offset_uses_reported_target(self):
        await self.relative(0)
        self.assert_scalar(20)

    async def test_negative_physical_target_and_positive_difference(self):
        self.configure(c=-10, f=14, c_limits=(-20, 30), f_limits=(-4, 86))
        await self.relative(1)
        self.assert_scalar(-9)

    async def test_group_unit_comes_from_ha_even_with_fahrenheit_first(self):
        self.data["room_groups"]["group.room"]["members"].reverse()
        await self.relative(1.5)
        self.assertEqual(self.stored()["temperature"], 21.5)
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.b", "temperature": 21.5},
            {"entity_id": "climate.a", "temperature": 21.5}])

    async def test_equivalent_decimal_scalar_reference_has_consensus(self):
        self.configure(c=21.5, f=70.7)
        await self.relative(1.5)
        self.assert_scalar(23)

    async def test_celsius_range_preserves_physical_width(self):
        self.ranges()
        await self.relative(1.5)
        self.assert_range((19.5, 24.5))

    async def test_fahrenheit_range_negative_delta_preserves_physical_width(self):
        self.configure(logical="°F")
        self.ranges()
        await self.relative(-2.7)
        self.assert_range((61.7, 70.7))

    async def test_upper_physical_bound_uses_intersection_and_zone_notice(self):
        self.configure(c=24, f=75.2, f_limits=(59, 77))
        await self.relative(3)
        self.assert_scalar(25)
        self.assertEqual(len(self.notices()), 1)
        notice = self.notices()[0]
        self.assertEqual(notice["notification_id"], "velair_boost_limit_group_room")
        for text in ("27 °C", "25 °C", "group.room"):
            self.assertIn(text, notice["message"])

    async def test_lower_physical_bound_uses_intersection(self):
        self.configure(c=16, f=60.8, f_limits=(59, 77))
        await self.relative(-3)
        self.assert_scalar(15)
        self.assertEqual(len(self.notices()), 1)

    async def test_fahrenheit_bound_uses_fahrenheit_delta(self):
        self.configure(logical="°F", c=24, f=75.2, f_limits=(59, 77))
        await self.relative(5.4)
        self.assert_scalar(77)
        self.assertIn("80.6 °F", self.notices()[0]["message"])
        self.assertIn("77 °F", self.notices()[0]["message"])

    async def test_range_upper_bound_shifts_whole_range(self):
        self.configure(f_limits=(59, 77))
        self.ranges()
        await self.relative(4)
        self.assert_range((20, 25))
        self.assertEqual(len(self.notices()), 1)

    async def test_range_lower_bound_shifts_whole_range(self):
        self.configure(f_limits=(59, 77))
        self.ranges(c=(17, 22), f=(62.6, 71.6))
        await self.relative(-4)
        self.assert_range((15, 20))
        self.assertEqual(len(self.notices()), 1)

    async def test_rounding_to_common_native_grid_has_no_limit_notice(self):
        await self.relative(.3)
        self.assert_scalar(20.5)
        self.assertEqual(self.notices(), [])

    async def test_rounding_tie_goes_up_from_effective_minimum(self):
        await self.relative(.25)
        self.assert_scalar(20.5)
        self.assertEqual(self.notices(), [])

    async def test_common_lattice_value_is_deliverable(self):
        self.configure(steps=(.5, 1))
        await self.relative(5)
        self.assert_scalar(25)

    async def test_no_farther_common_lattice_search_when_normal_result_is_off_grid(self):
        self.configure(steps=(.5, 1))
        await self.assert_atomic_rejection(offset=1)

    async def test_off_grid_bound_inward_normal_result_accepted(self):
        self.configure(c=24, f=75.2, c_limits=(10, 25.2))
        await self.relative(3)
        self.assert_scalar(25)
        self.assertEqual(len(self.notices()), 1)

    async def test_off_grid_bound_rejects_when_inward_normal_result_fails_member_grid(self):
        self.configure(c_limits=(10, 24.9), steps=(.5, 1))
        await self.assert_atomic_rejection(offset=10)

    async def test_malformed_offsets_reject_before_retiring_group_controls(self):
        for offset in (True, False, float("nan"), float("inf"), -float("inf"), "not-a-number"):
            with self.subTest(offset=offset):
                await self.assert_atomic_rejection(offset=offset)

    async def test_explicit_cooling_and_options_keep_absolute_boost_semantics(self):
        for member in ("climate.a", "climate.b"):
            self.hass.states[member].attributes.update(fan_modes=["auto", "quiet"], fan_mode="auto")
        await self.relative(-2.5, hvac_mode="cool", fan_mode="quiet")
        self.assertEqual(self.stored()["temperature"], 17.5)
        self.assertEqual(self.stored()["hvac_mode"], "cool")
        self.assertEqual(self.stored()["fan_mode"], "quiet")
        modes = [payload for domain, action, payload, _ in self.hass.services.calls
                 if domain == "climate" and action == "set_hvac_mode"]
        fans = [payload for domain, action, payload, _ in self.hass.services.calls
                if domain == "climate" and action == "set_fan_mode"]
        self.assertEqual(modes, [{"entity_id": "climate.a", "hvac_mode": "cool"},
                                 {"entity_id": "climate.b", "hvac_mode": "cool"}])
        self.assertEqual(fans, [{"entity_id": "climate.a", "fan_mode": "quiet"},
                                {"entity_id": "climate.b", "fan_mode": "quiet"}])

    async def test_selected_celsius_controller_ignores_unavailable_peer(self):
        self.data["room_groups"]["group.room"].update(delivery_mode="selected", delivery_entity_id="climate.a")
        peer = self.hass.states["climate.b"]
        peer.state = "unavailable"
        peer.attributes.update(temperature=73.4, min_temp=73, max_temp=74, target_temp_step=1)
        await self.relative(1.5)
        self.assertEqual(self.stored()["temperature"], 21.5)
        self.assertEqual(self.targets(), [{"entity_id": "climate.a", "temperature": 21.5}])

    async def test_selected_fahrenheit_controller_with_fahrenheit_logical_unit(self):
        self.configure(logical="°F", c=23)
        self.data["room_groups"]["group.room"].update(delivery_mode="selected", delivery_entity_id="climate.b")
        await self.relative(2.7)
        self.assertEqual(self.stored()["temperature"], 70.7)
        self.assertEqual(self.targets(), [{"entity_id": "climate.b", "temperature": 70.7}])

    async def test_inconsistent_scalar_rejects_without_averaging_or_relative_per_member(self):
        self.configure(f=69)
        await self.assert_atomic_rejection()

    async def test_inconsistent_range_width_rejects(self):
        self.ranges()
        self.hass.states["climate.b"].attributes["target_temp_high"] = 23.5
        await self.assert_atomic_rejection()

    async def test_incompatible_explicit_mode_rejects(self):
        self.ranges()
        await self.assert_atomic_rejection(hvac_mode="heat")

    async def test_unavailable_selected_member_rejects_stale_matching_target(self):
        self.hass.states["climate.b"].state = "unavailable"
        self.data["zones"]["group.room"]["schedule"]["tuesday"] = [
            {"start": "17:00", "temperature": 20, "action": "set_temperature"}]
        await self.assert_atomic_rejection()

    async def test_unknown_selected_member_rejects_stale_matching_target(self):
        self.hass.states["climate.a"].state = "unknown"
        await self.assert_atomic_rejection()

    async def test_absent_selected_member_rejects(self):
        self.hass.states.pop("climate.b")
        await self.assert_atomic_rejection()

    async def test_invalid_reference_never_falls_back_to_room_temperature(self):
        for value in (None, float("nan"), float("inf"), "unusable"):
            with self.subTest(value=value):
                self.hass.states["climate.b"].attributes["temperature"] = value
                await self.assert_atomic_rejection()

    async def test_failed_relative_replacement_keeps_existing_absolute_boost(self):
        await self.relative(1.5)
        self.hass.states["climate.b"].attributes["temperature"] = 69
        await self.assert_atomic_rejection()

    async def test_reference_captured_before_assist_retirement(self):
        async def change_report(*args, **kwargs):
            self.hass.states["climate.a"].attributes["temperature"] = 15
            self.hass.states["climate.b"].attributes["temperature"] = 15
        with patch.object(self.scheduler, "_async_clear_room_sensor_assist", side_effect=change_report):
            await self.relative(1.5)
        self.assert_scalar(21.5)

    async def test_restart_reuses_absolute_result_with_different_live_reference(self):
        await self.relative(1.5)
        stored = deepcopy(self.data)
        await self.scheduler.async_stop()
        self.configure(c=15, f=59)
        self.data = normalize_schedule_data(stored, ["climate.a", "climate.b"])
        self.physical = ClimateManager(self.hass)
        self.scheduler = VelairScheduler(self.hass, self.data, self.physical, self.save)
        self.hass.services.calls.clear()
        with patch("custom_components.velair.scheduler.resolve_relative_boost",
                   side_effect=AssertionError("restart must not resolve an offset")):
            await self.scheduler.async_start(apply_current_schedule=True)
            for _ in range(20):
                await asyncio.sleep(0)
        self.assertEqual(self.stored()["temperature"], 21.5)
        self.assertNotIn("temperature_offset", self.stored())
        self.assertEqual(self.targets(), [], "Startup preserves active Boost without an eager reapply")

    async def test_retry_uses_captured_absolute_target_after_live_change(self):
        original_call = self.hass.services.async_call
        attempts = []
        fail = True

        async def route(domain, action, payload, **kwargs):
            nonlocal fail
            if domain == "climate" and action == "set_temperature":
                attempts.append(dict(payload))
                if payload["entity_id"] == "climate.b" and fail:
                    raise RuntimeError("QA one member fails once")
            await original_call(domain, action, payload, **kwargs)

        self.hass.services.async_call = route
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await self.relative(1.5)
        self.configure(c=15, f=59)
        fail = False
        self.hass.services.calls.clear()
        resolver = self.scheduler._climate_delivery._eligible["group.room"]
        with patch("custom_components.velair.scheduler.resolve_relative_boost",
                   side_effect=AssertionError("retry must not resolve an offset")):
            await self.scheduler._climate_delivery.async_deliver("group.room", resolver)
        self.assert_scalar(21.5)
        for attempt in attempts:
            self.assertEqual(attempt["temperature"], 21.5)

    async def test_cancel_returns_current_logical_schedule_in_native_units(self):
        self.data["zones"]["group.room"]["schedule"]["tuesday"] = [
            {"start": "17:00", "temperature": 18.5, "action": "set_temperature"}]
        await self.relative(1.5)
        self.hass.services.calls.clear()
        await self.scheduler.async_cancel_zone_boost("group.room")
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.a", "temperature": 18.5},
            {"entity_id": "climate.b", "temperature": 18.5}])


class HACanonicalMixedStepQA(unittest.IsolatedAsyncioTestCase):
    """Additional inspection-aware layer: HA exposes absolute targets in HA units.

    Mixed unit metadata here describes the published device step, not the unit
    of the target number. This preserves the existing ClimateManager boundary.
    """

    setUp = infrastructure.RoomGroupRuntimeTest.setUp
    asyncTearDown = infrastructure.RoomGroupRuntimeTest.asyncTearDown
    relative = MixedUnitRelativeBoostQA.relative
    targets = MixedUnitRelativeBoostQA.targets
    stored = MixedUnitRelativeBoostQA.stored
    notices = MixedUnitRelativeBoostQA.notices
    assert_atomic_rejection = MixedUnitRelativeBoostQA.assert_atomic_rejection

    async def test_celsius_absolute_reports_with_fahrenheit_step_metadata(self):
        self.hass.states["climate.a"].attributes.update(unit_of_measurement="°C", target_temp_step=.5)
        self.hass.states["climate.b"].attributes.update(unit_of_measurement="°F", target_temp_step=.9)
        await self.relative(1.5)
        self.assertEqual(self.stored()["temperature"], 21.5)
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.a", "temperature": 21.5},
            {"entity_id": "climate.b", "temperature": 21.5}])
        self.assertEqual(self.notices(), [])

    async def test_fahrenheit_absolute_reports_with_celsius_step_metadata(self):
        self.hass.config.units.temperature_unit = "°F"
        for member in ("climate.a", "climate.b"):
            self.hass.states[member].attributes.update(temperature=68, min_temp=50, max_temp=86)
        self.hass.states["climate.a"].attributes.update(unit_of_measurement="°C", target_temp_step=.5)
        self.hass.states["climate.b"].attributes.update(unit_of_measurement="°F", target_temp_step=.9)
        await self.relative(2.7)
        self.assertEqual(self.stored()["temperature"], 70.7)
        self.assertEqual(self.targets(), [
            {"entity_id": "climate.a", "temperature": 70.7},
            {"entity_id": "climate.b", "temperature": 70.7}])

    async def test_canonical_mixed_step_disagreement_still_rejects(self):
        self.hass.states["climate.b"].attributes.update(
            temperature=20.5, unit_of_measurement="°F", target_temp_step=.9)
        await self.assert_atomic_rejection()

    async def test_canonical_mixed_step_unavailable_selected_report_rejects(self):
        self.hass.states["climate.b"].attributes.update(unit_of_measurement="°F", target_temp_step=.9)
        self.hass.states["climate.b"].state = "unavailable"
        await self.assert_atomic_rejection()

