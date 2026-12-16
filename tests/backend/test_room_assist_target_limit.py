"""Final directional limits are strict and keep the offset delivery identity."""
from datetime import timedelta
from copy import deepcopy
import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from . import test_room_assist_single_delivery as transport
from . import test_preconditioning_offset_runtime as offsets
from . import test_fixed_range_reference as ranges
from . import test_room_group_runtime as groups
from .helpers import NOW
from custom_components.velair.room_assist_target_limit import TargetLimit, project_target_limit


class TargetLimitProjectionTest(unittest.TestCase):
    def test_minimum_anchored_grid_both_directions(self):
        for mode, nominal, value, expected in (("heat", 20.4, 19.2, 20.7), ("cool", 20.4, 21.7, 20.2)):
            projector = TargetLimit.prepare(mode, nominal, "temperature", 5.2, 35.2, .5)
            self.assertEqual(projector.project({"temperature": value}), {"temperature": expected})

    def test_range_width_and_selected_reference(self):
        for mode, nominal, reference, target, expected in (
            ("heat", 20, "target_temp_low", (18, 22), (20, 24)),
            ("heat", 24, "target_temp_high", (18, 22), (20, 24)),
            ("cool", 20, "target_temp_low", (22, 26), (20, 24)),
            ("cool", 24, "target_temp_high", (22, 26), (20, 24)),
        ):
            projector = TargetLimit.prepare(mode, nominal, reference, 5, 35, .5)
            result = projector.project(dict(zip(("target_temp_low", "target_temp_high"), target)))
            self.assertEqual(tuple(result.values()), expected)
        projector = TargetLimit.prepare("heat", 24, "target_temp_low", 5, 25, .5)
        with self.assertRaisesRegex(ValueError, "cannot fit"):
            projector.project({"target_temp_low": 20, "target_temp_high": 24})

    def test_physical_endpoint_off_grid_uses_valid_deliverable_point(self):
        projector = TargetLimit.prepare("heat", 20, "temperature", 5, 25.2, .5)
        self.assertEqual(projector.project({"temperature": 25.2}), {"temperature": 25})
        projector = TargetLimit.prepare("heat", 25.2, "temperature", 5, 25.2, .5)
        with self.assertRaisesRegex(ValueError, "cannot fit"):
            projector.project({"temperature": 25.2})

    def test_absorbed_extra_rebases_both_directions_and_keeps_physical_cause(self):
        for mode, base, extra, boundary in (("heat", 18, 2, 21), ("cool", 24, -2, 21)):
            projector = TargetLimit.prepare(mode, boundary, "temperature", 5, 35, .5)
            for physical in (None, "maximum"):
                final, offset, absorbed = project_target_limit(projector, {"temperature": base + extra},
                    {"base_target": {"temperature": base}, "applied": extra,
                     "requested": extra, "limited_by": physical})
                self.assertEqual(final, {"temperature": boundary})
                self.assertEqual(offset["applied"], 0)
                self.assertEqual(offset["base_target"]["temperature"] + offset["applied"], final["temperature"])
                self.assertEqual(absorbed, extra)
                self.assertEqual(offset["limited_by"], physical or "target_limit")


class TargetLimitRuntimeTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def test_final_limit_does_not_change_room_demand_or_thresholds(self):
        for mode, room, climate in (("heat", "21", 20), ("cool", "19", 20)):
            self.scheduler._room_sensor_assist_states.clear()
            self.configure(mode=mode, target=20, room=room, climate_temperature=climate)
            config = self.data["zones"][self.entity_id]["preconditioning"]
            config.update(room_sensor_assist_deadband=0, room_sensor_assist_withdrawal_margin=0,
                          room_sensor_assist_target_limit_enabled=True)
            self.scheduler._prepare_runtime_projection(NOW, configuration=True)
            await self.scheduler.async_apply_current_schedule()
            state = self.scheduler._room_sensor_assist_states[self.entity_id]
            self.assertEqual(state.applied_temperature, 20)
            self.assertTrue(state.target_limit["active"])
            self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])

    async def test_step_change_never_retains_cached_target_across_boundary(self):
        self.configure(target=20.5, room="20.5", climate_temperature=21)
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.scheduler._room_sensor_assist_states[self.entity_id].applied_temperature, 20.5)
        self.climate.steps[self.entity_id] = 1
        await self.scheduler.async_update_zone_preconditioning(self.entity_id, {"room_sensor_assist_target_limit_enabled": True})
        state = self.scheduler._room_sensor_assist_states[self.entity_id]
        self.assertEqual(state.applied_temperature, 21)
        self.assertEqual(self.climate.calls[-1][2], 21)

    async def test_capability_event_during_step_save_refreshes_after_commit(self):
        self.configure(target=20.5, room="20.5", climate_temperature=21)
        transport.RoomAssistTransportTest.use_real_adapter(self)
        config = self.data["zones"][self.entity_id]["preconditioning"]
        config.update(room_sensor_assist_target_limit_enabled=True,
                      room_sensor_assist_debounce_seconds=0)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id)
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.scheduler._room_sensor_assist_states[self.entity_id].applied_temperature, 20.5)
        self.hass.states[self.entity_id].attributes["target_temp_step"] = 1
        saving = asyncio.Event()
        finish = asyncio.Event()
        async def hold_save():
            saving.set()
            await finish.wait()
        with patch.object(self.scheduler, "_async_save_data", side_effect=hold_save):
            capture = asyncio.create_task(self.scheduler.async_capture_reported_target_temp_steps(self.entity_id))
            await saving.wait()
            self.scheduler._handle_room_sensor_assist_state_change(SimpleNamespace(data={"entity_id": self.entity_id}))
            worker = self.scheduler._room_sensor_assist_task
            if worker is not None:
                await worker
            finish.set()
            await capture
        worker = self.scheduler._room_sensor_assist_task
        if worker is not None:
            await worker
        state = self.scheduler._room_sensor_assist_states[self.entity_id]
        self.assertEqual(state.applied_temperature, 21)
        self.assertEqual(state.target_limit["boundary"], 21)
        calls = len(self.hass.services.calls)
        self.assertFalse(await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id))
        self.assertEqual(len(self.hass.services.calls), calls)
        self.hass.states[self.entity_id].attributes["target_temp_step"] = .5
        with patch.object(self.scheduler, "_async_save_data", side_effect=OSError("storage")):
            with patch.object(self.scheduler, "_queue_room_sensor_assist_entities") as refresh:
                with self.assertRaises(OSError):
                    await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id)
                refresh.assert_not_called()

    async def test_step_capture_does_not_start_unaccepted_assist(self):
        self.configure(target=20.5, room="20.5", climate_temperature=21)
        config = self.data["zones"][self.entity_id]["preconditioning"]
        config.update(room_sensor_assist_target_limit_enabled=True,
                      room_sensor_assist_debounce_seconds=0)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        with patch.object(self.scheduler, "_queue_room_sensor_assist_entities") as refresh:
            self.assertTrue(await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id))
            refresh.assert_not_called()

    async def test_captured_step_refresh_stays_scoped_to_changed_accepted_zone(self):
        self.configure(target=20.5, room="20.5", climate_temperature=21)
        config = self.data["zones"][self.entity_id]["preconditioning"]
        config.update(room_sensor_assist_target_limit_enabled=True,
                      room_sensor_assist_debounce_seconds=0)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id)
        await self.scheduler.async_apply_current_schedule(self.entity_id)
        other = "climate.other"
        self.data["zones"][other] = deepcopy(self.data["zones"][self.entity_id])
        self.hass.states[other] = deepcopy(self.hass.states[self.entity_id])
        self.climate.steps[other] = .5
        self.climate.limits[other] = (5, 35)
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        self.assertIn(other, self.scheduler._room_sensor_assist_candidate_climates())
        self.assertNotIn(other, self.scheduler._room_sensor_assist_states)
        self.climate.calls.clear()
        self.climate.steps[self.entity_id] = 1
        await self.scheduler.async_capture_reported_target_temp_steps(self.entity_id)
        worker = self.scheduler._room_sensor_assist_task
        if worker is not None:
            await worker
        self.assertEqual({call[1] for call in self.climate.calls}, {self.entity_id})
        self.assertNotIn(other, self.scheduler._room_sensor_assist_states)

    async def test_scoped_refresh_coalesces_with_existing_worker_without_losing_work(self):
        started = asyncio.Event()
        finish = asyncio.Event()
        batches = []
        async def hold_first(entities):
            batches.append(entities)
            if len(batches) == 1:
                started.set()
                await finish.wait()
        with patch.object(self.scheduler, "_async_refresh_room_sensor_assist_candidates", side_effect=hold_first):
            self.scheduler._queue_room_sensor_assist_entities(["climate.pending"])
            await started.wait()
            worker = self.scheduler._room_sensor_assist_task
            self.scheduler._queue_room_sensor_assist_entities([self.entity_id])
            self.scheduler._queue_room_sensor_assist_entities([self.entity_id])
            self.assertIs(self.scheduler._room_sensor_assist_task, worker)
            finish.set()
            await worker
        self.assertEqual(batches, [["climate.pending"], [self.entity_id]])

    def test_grid_normalization_alone_is_not_target_limit_intervention(self):
        self.configure(target=20, room="19", climate_temperature=20)
        self.climate.steps[self.entity_id] = 5 / 9
        config = {"room_sensor_assist_target_limit_enabled": True}
        target, offset, metadata = self.scheduler._limit_room_sensor_assist_target(
            self.entity_id, config, {"temperature": 21.111}, None, "heat", 20, "temperature")
        self.assertFalse(metadata["active"])
        self.assertEqual(metadata["requested_target"], target)
        self.assertIsNone(offset)

    async def test_limit_overrides_every_braking_level_for_keep_and_temperature_only(self):
        for mode in ("heat", "cool"):
            for level in ("default", "moderate", "high"):
                for temperature_only in (False, True):
                    with self.subTest(mode=mode, level=level, temperature_only=temperature_only):
                        self.scheduler._room_sensor_assist_states.clear()
                        block = self.configure(mode=mode, target=20,
                            room="21" if mode == "heat" else "19",
                            climate_temperature=18 if mode == "heat" else 22)
                        block.pop("hvac_mode")
                        if temperature_only:
                            block["temperature_only"] = True
                        self.climate.current_hvac_modes[self.entity_id] = mode
                        transport.RoomAssistTransportTest.use_real_adapter(self)
                        config = self.data["zones"][self.entity_id]["preconditioning"]
                        config.update(room_sensor_assist_target_limit_enabled=True,
                            room_sensor_assist_braking_level=level, room_sensor_assist_deadband=.5)
                        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
                        await self.scheduler.async_apply_current_schedule()
                        state = self.scheduler._room_sensor_assist_states[self.entity_id]
                        self.assertEqual(state.applied_temperature, 20)
                        self.assertTrue(state.target_limit["active"])
                        self.assertEqual(state.target_limit["direction"], mode)
                        self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity_id)["demand"])
                        await self.scheduler.async_stop()


class AbsorbedPreparationTest(unittest.IsolatedAsyncioTestCase):
    setUp = offsets.PreconditioningOffsetRuntimeTest.setUp
    preparation = offsets.PreconditioningOffsetRuntimeTest.preparation
    configure = transport.RoomAssistSingleDeliveryTest.configure
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def test_zero_effective_extra_keeps_preparation_then_retires_without_duplicate(self):
        await self.check_absorbed_preparation("heat")

    async def test_cooling_zero_extra_retires_and_learns_once(self):
        await self.check_absorbed_preparation("cool")

    async def check_absorbed_preparation(self, mode):
        self.preparation(mode)
        config = self.data["zones"][self.entity_id]["preconditioning"]
        config["room_sensor_assist_target_limit_enabled"] = True
        self.hass.states[self.entity_id].attributes["current_temperature"] = 16 if mode == "heat" else 26
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        event = self.scheduler.calculate_next_event(NOW)
        await self.scheduler._async_apply_event(event, source="test")
        state = self.scheduler._room_sensor_assist_states[self.entity_id]
        self.assertEqual(state.applied_temperature, 21)
        self.assertEqual(state.preconditioning_offset["applied"], 0)
        self.assertEqual(state.effective_control_intent["source"], "preconditioning")
        before = len(self.climate.calls)
        arrival = 20.9 if mode == "heat" else 21.1
        self.hass.states["sensor.room"].state = str(arrival)
        await self.scheduler._async_observe_preconditioning_temperature(self.entity_id, NOW + timedelta(minutes=5), arrival)
        self.assertEqual(len(self.climate.calls), before)
        self.assertIsNone(self.scheduler._accepted_preconditioning_offset(self.entity_id))
        self.assertTrue(next(iter(self.scheduler._applied_preconditioning_targets.values())).retired)
        observations = self.data["preconditioning_learning"][self.entity_id][mode]["observations"]
        self.assertEqual(len(observations), 1)
        await self.scheduler._async_observe_preconditioning_temperature(self.entity_id, NOW + timedelta(minutes=6), arrival)
        self.assertEqual(len(observations), 1)
        self.assertEqual(len(self.climate.calls), before)


class RangeTargetLimitTest(unittest.IsolatedAsyncioTestCase):
    setUp = ranges.FixedRangeReferenceTest.setUp
    save = ranges.FixedRangeReferenceTest.save
    asyncTearDown = ranges.FixedRangeReferenceTest.asyncTearDown
    configure = ranges.FixedRangeReferenceTest.configure
    block = ranges.FixedRangeReferenceTest.block

    async def test_fixed_references_project_pair_preserving_width_and_room_demand(self):
        for mode in ("heat", "cool"):
            for reference in ("low", "high"):
                self.scheduler._room_sensor_assist_states.clear()
                nominal = 21 if reference == "low" else 25
                zone = self.configure(mode, reference, nominal + (1 if mode == "heat" else -1))
                zone["preconditioning"].update(room_sensor_assist_withdrawal_margin=0,
                    room_sensor_assist_target_limit_enabled=True)
                self.scheduler._prepare_runtime_projection(NOW, configuration=True)
                await self.scheduler.async_apply_current_schedule()
                state = self.scheduler._room_sensor_assist_states[self.entity]
                anchor = state.applied_target_temp_low if reference == "low" else state.applied_target_temp_high
                self.assertGreaterEqual(anchor, nominal) if mode == "heat" else self.assertLessEqual(anchor, nominal)
                self.assertEqual(state.applied_target_temp_high - state.applied_target_temp_low, 4)
                self.assertEqual(state.minimum_margin["selected"], "withdrawal")
                self.assertFalse(self.scheduler.get_shared_demand_room_assist(self.entity)["demand"])

    async def test_native_heat_cool_remains_inactive(self):
        zone = self.configure("heat", "low", 22)
        self.block()["hvac_mode"] = "heat_cool"
        self.state.state = "heat_cool"
        self.state.attributes["hvac_modes"].append("heat_cool")
        zone["preconditioning"]["room_sensor_assist_target_limit_enabled"] = True
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)
        await self.scheduler.async_apply_current_schedule()
        state = self.scheduler._room_sensor_assist_states[self.entity]
        self.assertFalse(state.target_limit["applicable"])
        self.assertEqual(state.target_limit["reason"], "unsupported_mode")
        status = self.scheduler.get_room_sensor_assist_status(self.entity)
        self.assertEqual(status["target_limit"]["reason"], "unsupported_mode")
        self.assertFalse(status["target_limit"]["applicable"])
        self.assertEqual(status["target_limit"]["applied_target"],
                         {"target_temp_low": state.applied_target_temp_low,
                          "target_temp_high": state.applied_target_temp_high})


class GroupTargetLimitTest(unittest.IsolatedAsyncioTestCase):
    setUp = groups.RoomGroupRuntimeTest.setUp
    asyncTearDown = groups.RoomGroupRuntimeTest.asyncTearDown

    def configure(self):
        zone = self.data["zones"]["group.room"]
        zone.update(enabled=True)
        zone["schedule"]["tuesday"] = [{"start": "00:00", "action": "set_temperature",
                                         "temperature": 20, "hvac_mode": "heat"}]
        zone["preconditioning"].update(room_sensor_assist_enabled=True,
            room_temperature_entity_id="sensor.room", room_sensor_assist_target_limit_enabled=True)
        self.hass.states["sensor.room"].state = "21"
        self.scheduler._prepare_runtime_projection(NOW, configuration=True)

    async def test_limit_applies_to_every_member(self):
        self.configure()
        await self.scheduler.async_apply_current_schedule()
        targets = [call[2] for call in self.hass.services.calls if call[1] == "set_temperature"]
        self.assertEqual({call["entity_id"] for call in targets}, set(groups.GROUP["members"]))
        self.assertTrue(all(call["temperature"] == 20 for call in targets))

    async def test_partial_delivery_never_commits_room_assist_state(self):
        self.configure()
        async def fail_one(domain, service, data, **kwargs):
            if data["entity_id"] == "climate.b":
                raise RuntimeError("rejected target")
        from unittest.mock import patch
        with patch.object(self.hass.services, "async_call", side_effect=fail_one):
            with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
                await self.scheduler.async_apply_current_schedule()
        self.assertNotIn("group.room", self.scheduler._room_sensor_assist_states)
        status = self.scheduler.group_delivery_status("group.room")
        self.assertEqual(status["climate.a"]["status"], "success")
        self.assertEqual(status["climate.b"]["status"], "failed")

    async def test_group_grid_change_rejects_before_any_member_delivery(self):
        self.configure()
        self.hass.states["climate.b"].attributes["min_temp"] = 5.25
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.hass.services.calls, [])
        self.assertNotIn("group.room", self.scheduler._room_sensor_assist_states)
        self.hass.states["climate.b"].attributes["min_temp"] = 5
