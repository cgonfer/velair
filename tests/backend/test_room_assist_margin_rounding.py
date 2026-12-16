"""Minimum margins are floors on the ordinary device-grid correction."""
from copy import deepcopy
import unittest

from . import test_room_assist_single_delivery as transport
from . import test_fixed_range_reference as fixed_ranges
from . import test_preconditioning_offset_runtime as offsets
from . import test_room_assist_preview as previews
from .helpers import NOW
from custom_components.velair.models import normalize_preconditioning_data
from custom_components.velair.room_assist_control import scalar_target
from custom_components.velair.room_assist_margin import margin_step_temperature
from custom_components.velair.temperature import snap_temperature_to_step


def settings(margin=.5, maximum=2, **updates):
    return normalize_preconditioning_data({
        "room_sensor_assist_deadband": 0,
        "room_sensor_assist_minimum_margin": margin,
        "room_sensor_assist_max_delta": maximum,
        **updates,
    })


def calculate(config, mode, target, room, internal, *, minimum=5, maximum=35, step=.5, **context):
    return scalar_target(config, mode, target, room, internal,
        min_temperature=minimum, max_temperature=maximum, temperature_step=step, **context)


class RoundedMinimumPolicyTest(unittest.TestCase):
    def test_sufficient_ordinary_gap_is_kept_in_all_four_senses(self):
        for mode, target, room, internal, expected, selection in (
            ("heat", 24, 22.4, 22, 23.5, "request"),
            ("cool", 20, 21.6, 22, 20.5, "request"),
            ("heat", 25, 25.6, 22, 21, "withdrawal"),
            ("cool", 20, 19.4, 22, 23, "withdrawal"),
        ):
            with self.subTest(mode=mode, selection=selection):
                ordinary = calculate(settings(0), mode, target, room, internal)
                result = calculate(settings(), mode, target, room, internal)
                self.assertEqual(ordinary.applied_temperature, expected)
                self.assertEqual(result.applied_temperature, expected)
                self.assertEqual(result.minimum_margin["selected"], selection)
                self.assertTrue(result.minimum_margin["active"])
                self.assertIsNone(result.minimum_margin["limited_by"])

    def test_missing_floor_is_measured_from_the_unrounded_internal_reading(self):
        for mode, target, room, internal, usual, expected in (
            ("heat", 24, 23.6, 22.2, 22.5, 23),
            ("cool", 20, 20.4, 22.3, 22, 21.5),
            ("heat", 25, 25.2, 22.3, 22, 21.5),
            ("cool", 20, 19.9, 22.2, 22.5, 23),
        ):
            with self.subTest(mode=mode, room=room):
                self.assertEqual(calculate(settings(0), mode, target, room, internal).applied_temperature, usual)
                result = calculate(settings(), mode, target, room, internal)
                self.assertEqual(result.applied_temperature, expected)
                self.assertAlmostEqual(result.assist_delta, .5)
                self.assertAlmostEqual(abs(result.applied_offset), .8)

    def test_positive_margin_keeps_the_existing_cap_exception(self):
        ordinary = calculate(settings(0, .6), "heat", 25, 25.6, 21.4)
        result = calculate(settings(.1, .6), "heat", 25, 25.6, 21.4)
        self.assertEqual(ordinary.applied_temperature, 20.5)
        self.assertEqual(result.applied_temperature, 21)
        self.assertAlmostEqual(result.assist_delta, .6)
        self.assertAlmostEqual(result.applied_offset, -.4)
        self.assertEqual(result.minimum_margin["selected"], "withdrawal")
        self.assertTrue(result.minimum_margin["active"])

    def test_selected_phase_and_inherited_or_zero_withdrawal_are_unchanged(self):
        for mode, phase, target, phase_target, room, internal, expected, selection in (
            ("heat", "towards_upper", 25, 25.3, 25.2, 22.2, 23, "request"),
            ("heat", "towards_lower", 25, 24.7, 24.8, 22.3, 21.5, "withdrawal"),
            ("cool", "towards_lower", 20, 19.7, 19.8, 22.3, 21.5, "request"),
            ("cool", "towards_upper", 20, 20.3, 20.2, 22.2, 23, "withdrawal"),
        ):
            with self.subTest(mode=mode, phase=phase):
                context = {"hysteresis_phase": phase, "hysteresis_target": phase_target}
                inherited = calculate(settings(), mode, target, room, internal, **context)
                explicit = calculate(settings(room_sensor_assist_withdrawal_margin=.5),
                    mode, target, room, internal, **context)
                self.assertEqual(inherited.applied_temperature, expected)
                self.assertEqual(explicit.applied_temperature, expected)
                self.assertEqual(inherited.minimum_margin["selected"], selection)
                self.assertTrue(inherited.minimum_margin["withdrawal_inherited"])
                self.assertFalse(explicit.minimum_margin["withdrawal_inherited"])
                if selection == "withdrawal":
                    zero = calculate(settings(room_sensor_assist_withdrawal_margin=0),
                        mode, target, room, internal, **context)
                    ordinary = calculate(settings(0), mode, target, room, internal, **context)
                    self.assertEqual(zero.applied_temperature, ordinary.applied_temperature)
                    self.assertFalse(zero.minimum_margin["active"])

    def test_zero_margin_and_neutral_holding_preserve_the_ordinary_path(self):
        for mode in ("heat", "cool"):
            target = 25 if mode == "heat" else 20
            for room in (target - 1, target, target + 1):
                for fixed in (True, False):
                    config = settings(0)
                    legacy = dict(config)
                    legacy.pop("room_sensor_assist_minimum_margin")
                    self.assertEqual(calculate(config, mode, target, room, 22.2, fixed_direction=fixed),
                                     calculate(legacy, mode, target, room, 22.2, fixed_direction=fixed))
            neutral = calculate(settings(), mode, target, target, 22.2, fixed_direction=False)
            self.assertEqual(neutral.applied_temperature, 22)
            self.assertFalse(neutral.minimum_margin["active"])
            self.assertEqual(neutral.minimum_margin["selected"], "neutral")

    def test_fractional_minimum_anchor_and_epsilon_do_not_add_an_extra_step(self):
        result = calculate(settings(), "heat", 24, 23.6, 22.4, minimum=5.2, maximum=35.2)
        self.assertEqual(result.applied_temperature, 23.2)
        # This ordinary grid point already achieves exactly the minimum gap.
        boundary = calculate(settings(), "heat", 24, 23.5, 22.2, minimum=5.2, maximum=35.2)
        self.assertEqual(boundary.applied_temperature, 22.7)
        self.assertIsNone(boundary.minimum_margin["limited_by"])

    def test_repeating_grid_projection_never_steps_back_toward_the_wrong_direction(self):
        for mode, room, internal, phase, phase_target, expected in (
            ("heat", 24.29, 23.3, "towards_upper", 24.3, 23.333333),
            ("cool", 23.71, 23.7, "towards_lower", 23.7, 23.666667),
        ):
            with self.subTest(mode=mode):
                result = calculate(settings(.02, 1, room_sensor_assist_deadband=.3),
                    mode, 24, room, internal, step=1 / 18,
                    hysteresis_phase=phase, hysteresis_target=phase_target)
                self.assertAlmostEqual(result.calculated_temperature, expected, places=6)
                self.assertAlmostEqual(result.requested_temperature, expected, places=6)
                delivered = snap_temperature_to_step(result.applied_temperature, 5, 35, 1 / 18)
                gap = (delivered - internal) * (1 if mode == "heat" else -1)
                self.assertGreaterEqual(gap, .02 - .000001)
                self.assertLessEqual(gap, 1 + .000001)
                self.assertIsNone(result.minimum_margin["limited_by"])

    def test_floor_projection_uses_the_same_absolute_tolerance_as_ordinary_acceptance(self):
        for mode, room, internal, expected in (
            ("heat", 23.99, 23.1333333333333, 23.333333),
            ("cool", 24.01, 23.8666666666667, 23.666667),
        ):
            with self.subTest(mode=mode):
                margin = .2000004
                result = calculate(settings(margin, 1), mode, 24, room, internal, step=1 / 18)
                delivered = snap_temperature_to_step(result.applied_temperature, 5, 35, 1 / 18)
                self.assertAlmostEqual(delivered, expected, places=6)
                self.assertGreaterEqual((delivered - internal) * (1 if mode == "heat" else -1), margin - .000001)
                self.assertIsNone(result.minimum_margin["limited_by"])

    def test_minimum_evidence_uses_the_actual_deliverable_grid_point(self):
        internal = 23.1333333333333
        result = calculate(settings(.2, 1), "heat", 24, 23.99, internal, step=5 / 9)
        delivered = snap_temperature_to_step(result.applied_temperature, 5, 35, 5 / 9)
        self.assertEqual(delivered, 23.333333)
        self.assertGreaterEqual(delivered - internal, .2 - .000001)
        self.assertIsNone(result.minimum_margin["limited_by"])
        # A non-grid physical maximum must not conceal a real shortfall.
        limited = calculate(settings(.1, 1), "cool", 20, 19.9, 35.1, maximum=35.2)
        self.assertEqual(snap_temperature_to_step(limited.applied_temperature, 5, 35.2, .5), 35)
        self.assertEqual(limited.minimum_margin["limited_by"], "maximum")

    def test_missing_or_nonpositive_step_keeps_the_existing_no_grid_fallback(self):
        for step in (None, 0, -.5):
            for mode, room, expected in (("heat", 23.9, 22.7), ("cool", 24.1, 21.7)):
                with self.subTest(step=step, mode=mode):
                    result = calculate(settings(.5), mode, 24, room, 22.2, step=step)
                    self.assertEqual(result.applied_temperature, expected)
                    self.assertAlmostEqual(result.assist_delta, .5)
                    self.assertTrue(result.minimum_margin["active"])
                    self.assertIsNone(result.minimum_margin["limited_by"])

    def test_fahrenheit_uses_the_same_delta_and_minimum_anchored_grid_policy(self):
        for mode, target, room, internal, expected in (
            ("heat", 75.2, 72.32, 71.6, 74.3),
            ("heat", 75.2, 74.48, 71.96, 73.4),
            ("cool", 68, 68.72, 72.14, 70.7),
        ):
            with self.subTest(mode=mode, room=room):
                result = calculate(settings(.9, 3.6), mode, target, room, internal,
                    minimum=41, maximum=95, step=.9)
                self.assertAlmostEqual(result.applied_temperature, expected)
                self.assertTrue(result.minimum_margin["active"])

    def test_unavailable_floor_keeps_cap_and_physical_limitation_evidence(self):
        capped = calculate(settings(.5, .5), "heat", 24, 23.9, 22.2)
        self.assertEqual(capped.applied_temperature, 22.5)
        self.assertEqual(capped.minimum_margin["limited_by"], "step")
        physical = calculate(settings(.7), "heat", 24, 23.7, 22, maximum=22.8)
        self.assertEqual(physical.applied_temperature, 22.5)
        self.assertEqual(physical.limited_by, "maximum")
        self.assertEqual(physical.minimum_margin["limited_by"], "maximum")
        # Existing no-grid-point-inside-cap fallback remains visible as a limit.
        narrow = calculate(settings(.1, .1), "heat", 24, 23.9, 22.2)
        self.assertEqual(narrow.applied_temperature, 22.5)
        self.assertEqual(narrow.minimum_margin["limited_by"], "step")

    def test_braking_guard_remains_after_the_minimum_and_can_exceed_the_cap(self):
        result = calculate(settings(room_sensor_assist_deadband=.3,
            room_sensor_assist_braking_level="high"), "heat", 20, 20.1, 22,
            hysteresis_phase="towards_lower", hysteresis_target=19.7)
        self.assertEqual(result.calculated_temperature, 21.5)
        self.assertEqual(result.applied_temperature, 19)
        self.assertEqual(result.requested_temperature, 19)
        self.assertEqual(result.scheduled_target_guard, "heating_ceiling")
        self.assertAlmostEqual(result.assist_delta, .5)
        self.assertAlmostEqual(result.applied_offset, -3)

    def test_shared_projection_retains_adequate_candidates_and_projects_only_the_floor(self):
        self.assertEqual(margin_step_temperature(22, 1.6, 2, .5, 5,
            ordinary_temperature=23.5, minimum_margin=.5), 23.5)
        self.assertEqual(margin_step_temperature(22.2, .5, 2, .5, 5,
            ordinary_temperature=22.5, minimum_margin=.5), 23)
        self.assertEqual(margin_step_temperature(21.4, -.6, .6, .5, 5,
            ordinary_temperature=20.5, minimum_margin=.1), 21)
        self.assertEqual(margin_step_temperature(22.2, .5, 2, None, 5,
            ordinary_temperature=22.3, minimum_margin=.5), 22.7)


class NativeRangeMinimumTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def test_native_ranges_use_the_original_proportional_grid_anchor(self):
        self.configure()
        for room, internal, expected in ((18.3, 21.2, (21.5, 26.5)), (24.7, 25.3, (20, 25))):
            with self.subTest(room=room):
                config = settings(.2)
                result = self.scheduler._room_sensor_assist_range_target(
                    self.entity_id, config, 19, 24, room, internal, hvac_mode="heat_cool")
                self.assertEqual((result.applied_low, result.applied_high), expected)
                self.assertEqual(result.applied_high - result.applied_low, 5)
                self.assertTrue(result.minimum_margin["active"])
                self.assertAlmostEqual(result.assist_delta, .7)

    def test_range_width_limit_is_not_followed_by_another_minimum_projection(self):
        self.configure()
        result = self.scheduler._room_sensor_assist_range_target(
            self.entity_id, settings(1), 19, 24, 18.7, 34.8, hvac_mode="heat_cool")
        self.assertEqual((result.applied_low, result.applied_high), (30, 35))
        self.assertEqual(result.minimum_margin["limited_by"], "range_width")
        self.assertTrue(result.minimum_margin["active"])


class FixedRangeMinimumTest(unittest.IsolatedAsyncioTestCase):
    setUp = fixed_ranges.FixedRangeReferenceTest.setUp
    save = fixed_ranges.FixedRangeReferenceTest.save
    asyncTearDown = fixed_ranges.FixedRangeReferenceTest.asyncTearDown
    configure = fixed_ranges.FixedRangeReferenceTest.configure
    block = fixed_ranges.FixedRangeReferenceTest.block

    def test_fixed_references_keep_an_already_sufficient_ordinary_anchor(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                nominal = 21 if reference == "low" else 25
                room = nominal - 1.6 if mode == "heat" else nominal + 1.6
                zone = self.configure(mode, reference, room)
                config = settings(.5)
                config["room_temperature_entity_id"] = zone["preconditioning"]["room_temperature_entity_id"]
                result = self.scheduler._room_sensor_assist_range_target(
                    self.entity, config, 21, 25, room, 22, hvac_mode=mode)
                anchor = result.applied_low if reference == "low" else result.applied_high
                self.assertEqual(anchor, 23.5 if mode == "heat" else 20.5)
                self.assertEqual(result.applied_high - result.applied_low, 4)

    def test_fixed_range_does_not_inherit_a_false_display_precision_limitation(self):
        zone = self.configure("heat", "high", 24.99)
        self.state.attributes.update(target_temp_step=5 / 9, min_temp=5, max_temp=35)
        config = settings(.2, 1)
        config["room_temperature_entity_id"] = zone["preconditioning"]["room_temperature_entity_id"]
        result = self.scheduler._room_sensor_assist_range_target(self.entity, config,
            20, 25, 24.99, 23.1333333333333, hvac_mode="heat")
        self.assertIsNone(result.scalar_result.minimum_margin["limited_by"])
        self.assertIsNone(result.minimum_margin["limited_by"])


class RepeatingGridDeliveryTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure
    use_real_adapter = transport.RoomAssistTransportTest.use_real_adapter

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def test_real_adapter_delivers_the_selected_positive_minimum_point(self):
        for mode, first_room, next_room, internal, expected in (
            ("heat", "23.6", "24.29", 23.3, 23.333333),
            ("cool", "24.4", "23.71", 23.7, 23.666667),
        ):
            with self.subTest(mode=mode):
                self.configure(mode=mode, target=24, room=first_room, climate_temperature=internal)
                self.use_real_adapter()
                self.hass.states[self.entity_id].attributes["target_temp_step"] = 1 / 18
                self.data["zones"][self.entity_id]["preconditioning"].update(
                    room_sensor_assist_deadband=.3, room_sensor_assist_minimum_margin=.02,
                    room_sensor_assist_max_delta=1)
                self.scheduler._prepare_runtime_projection(NOW, configuration=True)
                await self.scheduler.async_apply_current_schedule()
                self.hass.states["sensor.room"].state = next_room
                await self.scheduler._async_refresh_room_sensor_assist_from_current_event(self.entity_id)
                calls = [payload for domain, service, payload, _blocking in self.hass.services.calls
                         if domain == "climate" and service == "set_temperature"]
                self.assertAlmostEqual(calls[-1]["temperature"], expected, places=6)
                state = self.scheduler._room_sensor_assist_states[self.entity_id]
                self.assertIsNone(state.minimum_margin["limited_by"])
                self.assertTrue(state.minimum_margin["active"])
                await self.scheduler.async_stop()


class PreviewMinimumTest(unittest.IsolatedAsyncioTestCase):
    setUp = previews.PreviewTest.setUp
    _async_save = previews.PreviewTest._async_save
    configure = previews.PreviewTest.configure
    asyncTearDown = previews.PreviewTest.asyncTearDown
    preview = previews.PreviewTest.preview

    def test_preview_and_real_calculation_share_the_rounded_minimum_policy(self):
        for mode, nominal, room, internal, expected in (
            ("heat", 24, 22.4, 22, 23.5),
            ("heat", 24, 23.6, 22.2, 23),
            ("cool", 20, 20.4, 22.3, 21.5),
        ):
            self.configure(mode, nominal)
            self.data["zones"][self.entity_id]["preconditioning"].update(room_sensor_assist_deadband=0)
            before = deepcopy(self.data)
            result = self.preview(preconditioning={"room_sensor_assist_minimum_margin": .5},
                example={"temperature": nominal, "climate_temperature": internal},
                cursor={"room_temperature": room, "leg": "outbound"})
            frame = result["frames"]["trial"][result["cursor"]["index"]]
            self.assertEqual(frame["applied_temperature"], expected)
            live = self.scheduler._room_sensor_assist_target(self.entity_id,
                result["settings"]["trial"], mode, nominal, room, internal)
            self.assertEqual(live.applied_temperature, frame["applied_temperature"])
            self.assertEqual(self.data, before)
            self.assertEqual(self.climate.calls, [])

    def test_final_target_limit_can_absorb_the_selected_minimum(self):
        self.configure("heat", 20)
        self.data["zones"][self.entity_id]["preconditioning"].update(room_sensor_assist_deadband=0)
        result = self.preview(preconditioning={"room_sensor_assist_minimum_margin": 1,
            "room_sensor_assist_target_limit_enabled": True},
            example={"temperature": 20, "climate_temperature": 20},
            cursor={"room_temperature": 21, "leg": "return"})
        frame = result["frames"]["trial"][result["cursor"]["index"]]
        self.assertEqual(frame["target_limit"]["requested_target"], {"temperature": 19})
        self.assertEqual(frame["applied_temperature"], 20)
        self.assertTrue(frame["target_limit"]["active"])
        self.assertTrue(frame["minimum_margin"]["active"])


class OffsetMinimumTest(unittest.IsolatedAsyncioTestCase):
    setUp = offsets.PreconditioningOffsetRuntimeTest.setUp
    preparation = offsets.PreconditioningOffsetRuntimeTest.preparation
    configure = offsets.PreconditioningOffsetRuntimeTest.configure
    _async_save = offsets.PreconditioningOffsetRuntimeTest._async_save
    asyncTearDown = offsets.PreconditioningOffsetRuntimeTest.asyncTearDown

    async def test_preparation_extra_is_added_after_the_retained_ordinary_base(self):
        event = self.preparation()
        self.data["zones"][self.entity_id]["preconditioning"].update(room_sensor_assist_minimum_margin=.5)
        self.hass.states["sensor.room"].state = "19.4"
        self.hass.states[self.entity_id].attributes["current_temperature"] = 22
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        await self.scheduler._async_apply_event(event, source="test")
        state = self.scheduler._room_sensor_assist_states[self.entity_id]
        self.assertEqual(state.preconditioning_offset["base_target"], {"temperature": 23.5})
        self.assertEqual(state.preconditioning_offset["applied"], 2)
        self.assertEqual(state.applied_temperature, 25.5)
        self.assertEqual(state.target_temperature, 21)
