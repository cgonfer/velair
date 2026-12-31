"""Illustrative decisions share live mathematics without touching execution."""
import asyncio
from copy import deepcopy
from dataclasses import asdict
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import test_room_assist_single_delivery as transport
from . import test_fixed_range_reference as ranges
from . import test_api as api_tests
from . import test_room_assist_target_limit as target_limits
from .helpers import NOW
from custom_components.velair.room_assist_preview import delay_example
from custom_components.velair.temperature import snap_temperature_to_step


class PreviewTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def configure(self, mode="heat", target=20):
        transport.RoomAssistSingleDeliveryTest.configure(self, mode=mode,
            target=target, room="21", climate_temperature=target)
        self.hass.states[self.entity_id].attributes["hvac_modes"] = ["off", "heat", "cool"]
        self.hass.states[self.entity_id].attributes["supported_features"] = 1
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)

    def preview(self, **kwargs):
        return self.scheduler.preview_room_sensor_assist(self.entity_id, **kwargs)

    def test_preview_is_readonly_and_does_not_call_live_controller(self):
        self.configure()
        before = deepcopy(self.data)
        runtime = deepcopy(self.scheduler._room_sensor_assist_states)
        event_count = len(self.hass.bus.events)
        with patch.object(self.scheduler, "_room_sensor_assist_target", side_effect=AssertionError("live controller")), \
             patch.object(self.scheduler, "_offset_preparation", side_effect=AssertionError("live preparation")), \
             patch.object(self.scheduler, "_async_save_data", new=AsyncMock(side_effect=AssertionError("write"))):
            result = self.preview(preconditioning={"room_sensor_assist_minimum_margin": 1})
        self.assertEqual(self.data, before)
        self.assertEqual(self.scheduler._room_sensor_assist_states, runtime)
        self.assertEqual(len(self.hass.bus.events), event_count)
        self.assertEqual(self.climate.calls, [])
        self.assertLessEqual(len(result["frames"]["trial"]), 64)
        self.assertIsNone(self.scheduler._unsub_room_sensor_assist_timer)

    def test_shared_cycle_preserves_independent_phases_and_all_stages(self):
        for mode in ("heat", "cool"):
            self.configure(mode)
            result = self.preview(preconditioning={"room_sensor_assist_deadband": .5})
            current, trial = result["frames"]["current"], result["frames"]["trial"]
            self.assertEqual([frame["room_temperature"] for frame in current], [frame["room_temperature"] for frame in trial])
            self.assertEqual({frame["stage"] for frame in trial}, {"request", "continuity", "withdrawal", "resume"})
            self.assertTrue(any(a["demand"] != b["demand"] for a, b in zip(current, trial)))
            self.assertTrue(all("control_intent" not in frame and "status" not in frame for frame in trial))

    def test_absent_cursor_keeps_the_existing_cycle_path(self):
        self.configure()
        result = self.preview()
        outbound = [18.7, 19.65, 19.7, 19.75, 19.95, 20.0, 20.05, 20.25, 20.3, 20.35, 21.3]
        expected = outbound + list(reversed(outbound[:-1]))
        self.assertEqual([frame["room_temperature"] for frame in result["frames"]["trial"]], expected)
        self.assertNotIn("cursor", result)
        self.assertEqual([frame["leg"] for frame in result["frames"]["trial"]],
                         ["outbound"] * len(outbound) + ["return"] * (len(outbound) - 1))

    def test_band_change_preserves_exact_anchor_and_independent_leg_history(self):
        for mode, leg, room, current_demand, trial_demand in (
            ("heat", "outbound", 20.4, False, True),
            ("heat", "return", 19.5, True, False),
            ("cool", "outbound", 19.6, False, True),
            ("cool", "return", 20.5, True, False),
        ):
            with self.subTest(mode=mode, leg=leg):
                self.configure(mode)
                cursor = {"room_temperature": room, "leg": leg}
                result = self.preview(preconditioning={"room_sensor_assist_deadband": 1}, cursor=cursor)
                selected = result["cursor"]["index"]
                current, trial = result["frames"]["current"][selected], result["frames"]["trial"][selected]
                self.assertEqual(result["cursor"], {**cursor, "index": selected})
                self.assertEqual(current["room_temperature"], room)
                self.assertEqual(trial["room_temperature"], room)
                self.assertEqual(current["leg"], leg)
                self.assertEqual(trial["leg"], leg)
                self.assertEqual(current["demand"], current_demand)
                self.assertEqual(trial["demand"], trial_demand)
                self.assertEqual((trial["deadband_low"], trial["deadband_high"]), (19, 21))
                self.assertNotEqual(current["phase"], trial["phase"])

    def test_all_tuning_fields_keep_the_same_paused_reading_on_both_legs(self):
        patches = (
            {"room_sensor_assist_deadband": .8},
            {"room_sensor_assist_braking_level": "high"},
            {"room_sensor_assist_minimum_margin": 1},
            {"room_sensor_assist_withdrawal_margin": 0},
            {"room_sensor_assist_max_delta": 3},
            {"room_sensor_assist_target_limit_enabled": True},
            {"room_sensor_assist_debounce_seconds": 30},
        )
        for mode in ("heat", "cool"):
            self.configure(mode)
            for leg in ("outbound", "return"):
                for patch in patches:
                    with self.subTest(mode=mode, leg=leg, patch=patch):
                        room = 20.123456789
                        result = self.preview(preconditioning=patch, cursor={"room_temperature": room, "leg": leg})
                        index = result["cursor"]["index"]
                        for frames in result["frames"].values():
                            self.assertLessEqual(len(frames), 64)
                            self.assertEqual(frames[index]["room_temperature"], room)
                            self.assertEqual(frames[index]["leg"], leg)
                        self.assertEqual([frame["room_temperature"] for frame in result["frames"]["current"]],
                                         [frame["room_temperature"] for frame in result["frames"]["trial"]])

    def test_return_cursor_at_turnaround_has_a_distinct_return_sample(self):
        for mode in ("heat", "cool"):
            self.configure(mode)
            ordinary = self.preview()["frames"]["current"]
            room = (max if mode == "heat" else min)(frame["room_temperature"] for frame in ordinary)
            result = self.preview(cursor={"room_temperature": room, "leg": "return"})
            selected = result["cursor"]["index"]
            for frames in result["frames"].values():
                occurrences = [frame for frame in frames if frame["room_temperature"] == room]
                self.assertEqual([frame["leg"] for frame in occurrences], ["outbound", "return"])
                self.assertEqual(frames[selected]["leg"], "return")
                self.assertEqual(frames[selected - 1]["room_temperature"], room)

    def test_sensor_anchor_outside_equipment_limits_extends_the_bounded_path(self):
        for mode in ("heat", "cool"):
            self.configure(mode)
            for leg in ("outbound", "return"):
                for room in (-40.0, 0, 80.125):
                    with self.subTest(mode=mode, leg=leg, room=room):
                        result = self.preview(preconditioning={"room_sensor_assist_deadband": 0},
                                              cursor={"room_temperature": room, "leg": leg})
                        index = result["cursor"]["index"]
                        for frames in result["frames"].values():
                            self.assertLessEqual(len(frames), 64)
                            self.assertEqual(frames[index]["room_temperature"], room)
                            self.assertEqual(frames[index]["leg"], leg)

    def test_cursor_validation_accepts_only_finite_reading_and_leg(self):
        self.configure()
        before = deepcopy(self.data)
        for cursor in (True, [], {}, {"room_temperature": 20}, {"leg": "outbound"},
                       {"room_temperature": 20, "leg": "return", "phase": "towards_upper"},
                       *({"room_temperature": value, "leg": "outbound"}
                         for value in (True, False, "20", None, float("nan"), float("inf"), -float("inf"), 10 ** 400)),
                       {"room_temperature": 20, "leg": "middle"}):
            with self.subTest(cursor=cursor), self.assertRaises(ValueError):
                self.preview(cursor=cursor)
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])

    async def test_cursor_never_borrows_or_changes_live_hysteresis(self):
        self.configure()
        await self.scheduler.async_apply_current_schedule()
        live = self.scheduler._room_sensor_assist_states[self.entity_id]
        before = deepcopy(self.data)
        calls, events = len(self.climate.calls), len(self.hass.bus.events)
        result = self.preview(preconditioning={"room_sensor_assist_deadband": 1},
                              cursor={"room_temperature": 19.5, "leg": "outbound"})
        trial = result["frames"]["trial"][result["cursor"]["index"]]
        self.assertEqual(trial["phase"], "towards_upper")
        self.assertEqual(live.hysteresis_phase, "towards_lower")
        self.assertIs(self.scheduler._room_sensor_assist_states[self.entity_id], live)
        self.assertEqual(self.data, before)
        self.assertEqual((len(self.climate.calls), len(self.hass.bus.events)), (calls, events))

    def test_cursor_reading_uses_context_unit_without_conversion(self):
        self.configure(target=68)
        self.climate.temperature_unit = lambda entity: "°F"
        self.climate.steps[self.entity_id] = .9
        self.climate.limits[self.entity_id] = (41, 95)
        for leg in ("outbound", "return"):
            result = self.preview(preconditioning={"room_sensor_assist_deadband": .8},
                                  cursor={"room_temperature": 67.654321, "leg": leg})
            self.assertEqual(result["context"]["temperature_unit"], "°F")
            self.assertEqual(result["frames"]["trial"][result["cursor"]["index"]]["room_temperature"], 67.654321)

    def test_zero_withdrawal_and_optional_directional_limit_examples(self):
        for mode, target, room, plain, final in (("heat", 20, 21, 19, 20), ("cool", 24, 23, 25, 24)):
            self.configure(mode, target)
            self.data["zones"][self.entity_id]["preconditioning"].update(
                room_sensor_assist_deadband=0, room_sensor_assist_withdrawal_margin=0)
            result = self.preview(preconditioning={"room_sensor_assist_target_limit_enabled": True},
                example={"temperature": target, "climate_temperature": target})
            index = next(i for i, frame in enumerate(result["frames"]["current"]) if frame["room_temperature"] == room)
            self.assertEqual(result["frames"]["current"][index]["applied_temperature"], plain)
            self.assertEqual(result["frames"]["trial"][index]["applied_temperature"], final)

    def test_null_inheritance_and_explicit_zero_remain_distinct(self):
        self.configure()
        self.data["zones"][self.entity_id]["preconditioning"]["room_sensor_assist_minimum_margin"] = 1
        for raw in (None, 0):
            result = self.preview(preconditioning={"room_sensor_assist_withdrawal_margin": raw})
            self.assertEqual(result["settings"]["trial"]["room_sensor_assist_withdrawal_margin"], raw)
            withdrawal = next(frame for frame in result["frames"]["trial"] if not frame["demand"])
            self.assertEqual(withdrawal["minimum_margin"]["withdrawal_inherited"], raw is None)

    def test_each_preview_scalar_decision_matches_production_wrapper(self):
        for mode in ("heat", "cool"):
            self.configure(mode)
            result = self.preview(preconditioning={"room_sensor_assist_braking_level": "high"})
            config = result["settings"]["trial"]
            for frame in result["frames"]["trial"]:
                live = self.scheduler._room_sensor_assist_target(self.entity_id, config,
                    mode, frame["target_temperature"], frame["room_temperature"], frame["climate_temperature"],
                    hysteresis_phase=frame["phase"], hysteresis_target=frame["hysteresis_target"],
                    deadband_low=frame["deadband_low"], deadband_high=frame["deadband_high"])
                self.assertEqual(live.applied_temperature, frame["applied_temperature"])
                self.assertEqual(live.minimum_margin, frame["minimum_margin"])

    def test_invalid_inputs_and_unsupported_modes_never_persist(self):
        self.configure()
        before = deepcopy(self.data)
        for request in ({"hvac_mode": "auto"}, {"preconditioning": {"enabled": True}},
                        {"preconditioning": {"room_sensor_assist_minimum_margin": 3}},
                        {"example": {"temperature": float("nan")}},
                        {"example": {"climate_temperature": float("inf")}},
                        {"example": {"temperature": 36}}, {"example": {"samples": []}}):
            with self.assertRaises(ValueError):
                self.preview(**request)
        with self.assertRaises(ValueError):
            self.scheduler.preview_room_sensor_assist("climate.unmanaged")
        self.assertEqual(self.data, before)

    def test_missing_readings_get_explicit_illustrative_defaults(self):
        self.configure()
        self.data["zones"][self.entity_id]["schedule"]["tuesday"] = []
        self.hass.states[self.entity_id].attributes.pop("temperature")
        self.hass.states[self.entity_id].attributes.pop("current_temperature")
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        context = self.preview()["context"]
        self.assertTrue(context["illustrative_temperature"])
        self.assertTrue(context["illustrative_climate"])
        self.assertEqual(context["temperature"], 20)
        self.assertEqual(context["climate_temperature"], 20)

    def test_capability_change_is_read_on_next_preview(self):
        self.configure(target=20.2)
        self.climate.steps[self.entity_id] = .1
        first = self.preview(preconditioning={"room_sensor_assist_target_limit_enabled": True})
        self.climate.steps[self.entity_id] = .5
        second = self.preview(preconditioning={"room_sensor_assist_target_limit_enabled": True})
        self.assertEqual(first["context"]["step"], .1)
        self.assertEqual(second["context"]["step"], .5)
        self.assertTrue(all(frame["applied_temperature"] >= 20.5 for frame in second["frames"]["trial"]))

    def test_numeric_attribute_strings_are_valid_context_readings(self):
        self.configure()
        self.data["zones"][self.entity_id]["schedule"]["tuesday"] = []
        self.hass.states[self.entity_id].attributes.update(temperature="22.5", current_temperature="21.5")
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        context = self.preview()["context"]
        self.assertEqual(context["temperature"], 22.5)
        self.assertEqual(context["climate_temperature"], 21.5)
        self.assertFalse(context["illustrative_temperature"])
        self.assertFalse(context["illustrative_climate"])

    def test_would_request_uses_deliverable_repeating_grid_not_display_precision(self):
        self.configure()
        self.climate.steps[self.entity_id] = 5 / 9
        result = self.preview()
        for frame in result["frames"]["trial"]:
            value = frame["applied_temperature"]
            self.assertEqual(value, snap_temperature_to_step(value, 5, 35, 5 / 9))
        self.assertTrue(any(frame["applied_temperature"] != round(frame["applied_temperature"], 3)
                            for frame in result["frames"]["trial"]))

    def test_other_candidate_can_determine_global_delay(self):
        self.configure()
        other = "climate.other"
        self.data["zones"][other] = deepcopy(self.data["zones"][self.entity_id])
        self.scheduler._schedule_projection.preconditioning[other] = deepcopy(self.scheduler._schedule_projection.preconditioning[self.entity_id])
        self.scheduler._schedule_projection.candidates.add(other)
        self.scheduler._schedule_projection.preconditioning[other]["room_sensor_assist_debounce_seconds"] = 2
        result = self.preview(preconditioning={"room_sensor_assist_debounce_seconds": 30})
        self.assertEqual(result["delay"]["trial"]["configured"], 30)
        self.assertEqual(result["delay"]["trial"]["effective"], 2)
        self.assertTrue(result["delay"]["trial"]["other_zone_limited"])

    def test_fahrenheit_deltas_and_equipment_grid_are_used_directly(self):
        self.configure(target=68)
        self.climate.temperature_unit = lambda entity: "°F"
        self.climate.steps[self.entity_id] = .9
        self.climate.limits[self.entity_id] = (41, 95)
        result = self.preview(preconditioning={"room_sensor_assist_minimum_margin": 18,
            "room_sensor_assist_max_delta": 18, "room_sensor_assist_withdrawal_margin": 0,
            "room_sensor_assist_target_limit_enabled": True})
        self.assertEqual(result["context"]["temperature_unit"], "°F")
        self.assertEqual(result["settings"]["trial"]["room_sensor_assist_minimum_margin"], 18)
        self.assertTrue(all(frame["applied_temperature"] >= 68 for frame in result["frames"]["trial"]))

    async def test_parallel_clients_cannot_apply_same_revision_twice(self):
        self.configure()
        revision = self.preview()["configuration_revision"]
        results = await asyncio.gather(*[
            self.scheduler.async_update_zone_preconditioning(self.entity_id,
                {"room_sensor_assist_minimum_margin": margin}, expected_revision=revision)
            for margin in (.5, 1)], return_exceptions=True)
        self.assertEqual(sum(isinstance(result, ValueError) for result in results), 1)
        self.assertEqual(self.data["configuration_revision"], revision + 1)

    async def test_preview_never_observes_an_uncommitted_save(self):
        self.configure()
        entered, release = asyncio.Event(), asyncio.Event()
        async def saving():
            entered.set()
            await release.wait()
            raise OSError("disk")
        with patch.object(self.scheduler, "_async_save_data", side_effect=saving):
            task = asyncio.create_task(self.scheduler.async_update_zone_preconditioning(
                self.entity_id, {"room_sensor_assist_minimum_margin": 1}))
            await entered.wait()
            with self.assertRaisesRegex(ValueError, "being saved"):
                self.preview()
            release.set()
            with self.assertRaises(OSError):
                await task
        self.assertEqual(self.preview()["settings"]["current"]["room_sensor_assist_minimum_margin"], 0)

    async def test_old_client_saves_advance_revision_and_reject_stale_apply_before_delivery(self):
        self.configure()
        revision = self.preview()["configuration_revision"]
        await self.scheduler.async_update_zone_preconditioning(self.entity_id, {"room_sensor_assist_minimum_margin": 1})
        self.assertEqual(self.data["configuration_revision"], revision + 1)
        before = deepcopy(self.data)
        with patch.object(self.scheduler, "_invalidate_climate_delivery", side_effect=AssertionError("invalidation before guard")):
            with self.assertRaisesRegex(ValueError, "Configuration changed"):
                await self.scheduler.async_update_zone_preconditioning(self.entity_id,
                    {"room_sensor_assist_withdrawal_margin": 0}, expected_revision=revision)
        self.assertEqual(self.data, before)

    async def test_guarded_apply_and_failed_save_revision_rollback(self):
        self.configure()
        revision = self.data.get("configuration_revision", 0)
        with patch.object(self.scheduler, "_async_save_data", new=AsyncMock(side_effect=OSError("disk"))):
            with self.assertRaises(OSError):
                await self.scheduler.async_update_zone_preconditioning(self.entity_id,
                    {"room_sensor_assist_withdrawal_margin": 0}, expected_revision=revision)
        self.assertEqual(self.data.get("configuration_revision", 0), revision)
        self.assertIsNone(self.data["zones"][self.entity_id]["preconditioning"].get("room_sensor_assist_withdrawal_margin"))
        await self.scheduler.async_update_zone_preconditioning(self.entity_id,
            {"room_sensor_assist_withdrawal_margin": 0}, expected_revision=revision)
        self.assertEqual(self.data["configuration_revision"], revision + 1)

    async def test_reset_also_advances_revision_and_rolls_back_failure(self):
        self.configure()
        revision = self.data.get("configuration_revision", 0)
        await self.scheduler.async_reset_zone_preconditioning_settings(self.entity_id)
        self.assertEqual(self.data["configuration_revision"], revision + 1)
        with patch.object(self.scheduler, "_async_save_data", new=AsyncMock(side_effect=OSError("disk"))):
            with self.assertRaises(OSError):
                await self.scheduler.async_reset_zone_preconditioning_settings(self.entity_id)
        self.assertEqual(self.data["configuration_revision"], revision + 1)


class RangePreviewTest(unittest.IsolatedAsyncioTestCase):
    setUp = ranges.FixedRangeReferenceTest.setUp
    save = ranges.FixedRangeReferenceTest.save
    asyncTearDown = ranges.FixedRangeReferenceTest.asyncTearDown
    configure = ranges.FixedRangeReferenceTest.configure
    block = ranges.FixedRangeReferenceTest.block

    async def test_unrepresentable_example_width_rejects_without_side_effects(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                self.configure(mode, reference, 22)
                for low, high in ((21.1, 21.2), (21, 25.2)):
                    with self.subTest(mode=mode, reference=reference, low=low, high=high):
                        before = deepcopy(self.data)
                        phases = deepcopy(self.scheduler._room_sensor_assist_states)
                        events = len(self.hass.bus.events)
                        with self.assertRaisesRegex(ValueError, "range width cannot be preserved"):
                            self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode=mode,
                                example={"target_temp_low": low, "target_temp_high": high})
                        self.assertEqual(self.data, before)
                        self.assertEqual(self.scheduler._room_sensor_assist_states, phases)
                        self.assertEqual(len(self.hass.bus.events), events)
                        self.assertEqual(self.calls, [])

    async def test_off_grid_nominal_pair_keeps_its_deliverable_width(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                for step, width in ((.5, 4), (5 / 9, 40 / 9), (1 / 18, 4)):
                    with self.subTest(mode=mode, reference=reference, step=step):
                        self.configure(mode, reference, 22)
                        self.state.attributes["target_temp_step"] = step
                        low, high = 21.1, 21.1 + width
                        result = self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode=mode,
                            example={"target_temp_low": low, "target_temp_high": high})
                        self.assertEqual(result["context"]["target_temp_low"], low)
                        self.assertEqual(result["context"]["target_temp_high"], high)
                        for frames in result["frames"].values():
                            for frame in frames:
                                self.assertAlmostEqual(frame["applied_target_temp_high"] -
                                    frame["applied_target_temp_low"], width, delta=.000001)

    async def test_width_validation_uses_current_capabilities_and_fahrenheit_grid(self):
        self.configure("cool", "high", 22)
        self.state.attributes.update(unit_of_measurement="°F", min_temp=60, max_temp=86,
                                     target_temp_step=1, current_temperature=72)
        pair = {"target_temp_low": 69.2, "target_temp_high": 77.2}
        result = self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode="cool", example=pair)
        self.assertEqual(result["context"]["temperature_unit"], "°F")
        for frame in result["frames"]["trial"]:
            self.assertEqual(frame["applied_target_temp_high"] - frame["applied_target_temp_low"], 8)
        self.state.attributes["target_temp_step"] = 3
        with self.assertRaisesRegex(ValueError, "range width cannot be preserved"):
            self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode="cool", example=pair)
        self.state.attributes.update(target_temp_step=1, max_temp=76)
        with self.assertRaisesRegex(ValueError, "within the equipment limits"):
            self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode="cool", example=pair)

    async def test_fixed_ranges_both_references_preserve_width_and_scalar_bound(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                self.configure(mode, reference, 22)
                result = self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode=mode,
                    preconditioning={"room_sensor_assist_target_limit_enabled": True})
                self.assertEqual(result["context"]["reference"], reference)
                for frame in result["frames"]["trial"]:
                    self.assertEqual(frame["applied_target_temp_high"] - frame["applied_target_temp_low"], 4)
                    bound = "applied_target_temp_low" if reference == "low" else "applied_target_temp_high"
                    nominal = 21 if reference == "low" else 25
                    self.assertGreaterEqual(frame[bound], nominal) if mode == "heat" else self.assertLessEqual(frame[bound], nominal)

    async def test_missing_range_pair_is_actionable_without_fabricated_width(self):
        self.configure("heat", "low", 22)
        self.data["zones"][self.entity]["schedule"]["tuesday"] = []
        self.state.attributes.pop("target_temp_low", None)
        self.state.attributes.pop("target_temp_high", None)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        with self.assertRaisesRegex(ValueError, "both example range"):
            self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode="heat")
        result = self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode="heat",
            example={"target_temp_low": 21, "target_temp_high": 25})
        self.assertTrue(result["frames"]["trial"])

    async def test_range_cursor_keeps_the_reference_reading_and_leg_when_band_changes(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                self.configure(mode, reference, 22)
                nominal = 21 if reference == "low" else 25
                for leg in ("outbound", "return"):
                    room = nominal + .123456
                    result = self.scheduler.preview_room_sensor_assist(self.entity, hvac_mode=mode,
                        preconditioning={"room_sensor_assist_deadband": 1},
                        cursor={"room_temperature": room, "leg": leg})
                    for frames in result["frames"].values():
                        frame = frames[result["cursor"]["index"]]
                        self.assertEqual((frame["room_temperature"], frame["leg"]), (room, leg))
                        self.assertEqual(frame["applied_target_temp_high"] - frame["applied_target_temp_low"], 4)


class DelayPreviewTest(unittest.TestCase):
    def test_first_event_keeps_deadline_and_latest_reading(self):
        result = delay_example(20, [])
        recalculations = [event for event in result["events"] if event["type"] == "recalculation"]
        self.assertEqual(recalculations, [{"time": 20, "type": "recalculation", "reading": 2}])

    def test_zero_is_immediate_and_global_min_can_override(self):
        result = delay_example(20, [0])
        self.assertEqual(result["effective"], 0)
        self.assertEqual([event["time"] for event in result["events"] if event["type"] == "recalculation"], [0, .25, .5])


class GroupPreviewTest(unittest.IsolatedAsyncioTestCase):
    setUp = target_limits.GroupTargetLimitTest.setUp
    asyncTearDown = target_limits.GroupTargetLimitTest.asyncTearDown
    configure = target_limits.GroupTargetLimitTest.configure

    async def test_range_width_and_changed_member_grid_reject_without_delivery(self):
        self.configure()
        zone = self.data["zones"]["group.room"]
        zone["target_range_reference"] = {"heat": "low", "cool": "high"}
        zone["preconditioning"]["room_sensor_assist_target_limit_enabled"] = False
        for member in ("climate.a", "climate.b"):
            self.hass.states[member].attributes.update(supported_features=2,
                hvac_modes=["off", "heat", "cool"], target_temp_low=21, target_temp_high=25)
        for mode in ("heat", "cool"):
            zone["schedule"]["tuesday"][0] = {"start": "00:00", "action": "set_temperature",
                "hvac_mode": mode, "target_temp_low": 21, "target_temp_high": 25}
            self.scheduler._prepare_runtime_projection(NOW, configuration=True)
            before = deepcopy(self.data)
            for pair in ((21.1, 21.2), (21, 25.2)):
                with self.assertRaisesRegex(ValueError, "range width cannot be preserved"):
                    self.scheduler.preview_room_sensor_assist("group.room", hvac_mode=mode,
                        example={"target_temp_low": pair[0], "target_temp_high": pair[1]})
            result = self.scheduler.preview_room_sensor_assist("group.room", hvac_mode=mode,
                example={"target_temp_low": 21.1, "target_temp_high": 25.1})
            for frame in result["frames"]["trial"]:
                self.assertEqual(frame["applied_target_temp_high"] - frame["applied_target_temp_low"], 4)
            self.hass.states["climate.b"].attributes["min_temp"] = 5.25
            with self.assertRaisesRegex(ValueError, "every delivery member"):
                self.scheduler.preview_room_sensor_assist("group.room", hvac_mode=mode,
                    example={"target_temp_low": 21.1, "target_temp_high": 25.1})
            self.hass.states["climate.b"].attributes["min_temp"] = 5
            self.assertEqual(self.data, before)
        self.assertEqual(self.hass.services.calls, [])
        self.assertEqual(self.scheduler._room_sensor_assist_states, {})

    async def test_group_example_is_readonly_and_uses_effective_delivery_constraints(self):
        self.configure()
        before = deepcopy(self.data)
        result = self.scheduler.preview_room_sensor_assist("group.room")
        self.assertTrue(result["frames"]["trial"])
        self.assertEqual(self.data, before)
        self.assertEqual(self.hass.services.calls, [])
        self.assertEqual(self.scheduler._room_sensor_assist_states, {})

    async def test_incompatible_member_grid_rejects_without_any_delivery(self):
        self.configure()
        self.hass.states["climate.b"].attributes["min_temp"] = 5.25
        with self.assertRaisesRegex(ValueError, "every delivery member"):
            self.scheduler.preview_room_sensor_assist("group.room")
        self.assertEqual(self.hass.services.calls, [])

    async def test_repeating_group_grid_matches_actual_adapter_delivery(self):
        self.configure()
        self.data["zones"]["group.room"]["preconditioning"]["room_sensor_assist_target_limit_enabled"] = False
        for member in ("climate.a", "climate.b"):
            self.hass.states[member].attributes["target_temp_step"] = 5 / 9
        result = self.scheduler.preview_room_sensor_assist("group.room")
        for frame in result["frames"]["trial"]:
            value = frame["applied_temperature"]
            self.assertEqual(value, snap_temperature_to_step(value, 5, 35, 5 / 9))
        self.assertEqual(self.hass.services.calls, [])


class PreviewApiTest(unittest.IsolatedAsyncioTestCase):
    def test_callback_returns_only_evaluated_example_and_maps_validation_error(self):
        api = api_tests.api_module
        scheduler = SimpleNamespace(preview_room_sensor_assist=Mock(return_value={"frames": "bounded"}))
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 1, "entity_id": "climate.salon", "hvac_mode": "heat",
               "preconditioning": {"room_sensor_assist_withdrawal_margin": 0}, "expected_revision": 3,
               "cursor": {"room_temperature": 20.1234, "leg": "return"}}
        with patch.object(api, "_get_runtime", return_value={"scheduler": scheduler}):
            api.ws_preview_room_sensor_assist(None, connection, msg)
            scheduler.preview_room_sensor_assist.assert_called_once_with("climate.salon",
                hvac_mode="heat", preconditioning={"room_sensor_assist_withdrawal_margin": 0}, expected_revision=3,
                cursor={"room_temperature": 20.1234, "leg": "return"})
            connection.send_result.assert_called_once_with(1, {"frames": "bounded"})
            scheduler.preview_room_sensor_assist.side_effect = ValueError("unsupported")
            api.ws_preview_room_sensor_assist(None, connection, msg)
            connection.send_error.assert_called_once_with(1, "invalid_room_assist_example", "unsupported")

    async def test_optional_revision_is_forwarded_by_existing_update_api(self):
        api = api_tests.api_module
        scheduler = SimpleNamespace(async_update_zone_preconditioning=AsyncMock())
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 2, "entity_id": "climate.salon", "preconditioning": {"room_sensor_assist_withdrawal_margin": 0},
               "expected_revision": 5}
        with patch.object(api, "_get_runtime", return_value={"scheduler": scheduler}), \
             patch.object(api, "_reject_temperature_migration_mutation", return_value=False), \
             patch.object(api, "_build_schedule_response", return_value={}):
            await api.ws_update_zone_preconditioning(None, connection, msg)
        scheduler.async_update_zone_preconditioning.assert_awaited_once_with("climate.salon",
            {"room_sensor_assist_withdrawal_margin": 0}, expected_revision=5)
