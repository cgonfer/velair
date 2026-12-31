"""Independent request/withdrawal reinforcement preserves existing phases."""
import unittest

from . import test_room_assist_single_delivery as transport
from .helpers import NOW
from custom_components.velair.models import normalize_preconditioning_data
from custom_components.velair.room_assist_margin import select_margin, validate_minimum_margin


class SplitMarginTest(unittest.IsolatedAsyncioTestCase):
    setUp = transport.RoomAssistSingleDeliveryTest.setUp
    _async_save = transport.RoomAssistSingleDeliveryTest._async_save
    configure = transport.RoomAssistSingleDeliveryTest.configure

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    def test_existing_phase_selects_directional_margin(self):
        self.configure()
        config = self.data["zones"][self.entity_id]["preconditioning"]
        config.update(room_sensor_assist_minimum_margin=2, room_sensor_assist_withdrawal_margin=0)
        config = normalize_preconditioning_data(config)
        for mode, phase, target, room, expected in (
            ("heat", "towards_upper", 20.5, 20, "request"),
            ("heat", "towards_lower", 19.5, 21, "withdrawal"),
            ("cool", "towards_lower", 19.5, 20, "request"),
            ("cool", "towards_upper", 20.5, 19, "withdrawal"),
        ):
            result = self.scheduler._room_sensor_assist_target(
                self.entity_id, config, mode, 20, room, 20,
                hysteresis_phase=phase, hysteresis_target=target)
            self.assertEqual(result.minimum_margin["selected"], expected)
            self.assertEqual(result.minimum_margin["active"], expected == "request")
            self.assertEqual(result.minimum_margin["configured"], 2 if expected == "request" else 0)

    def test_null_inherits_until_explicit_zero_and_neutral_stays_neutral(self):
        config = {"room_sensor_assist_minimum_margin": 2}
        for raw in (None, 0, 1):
            config["room_sensor_assist_withdrawal_margin"] = raw
            selected = select_margin(config, -1, direction="heat")
            self.assertEqual(selected["withdrawal"], 2 if raw is None else raw)
            self.assertEqual(selected["withdrawal_inherited"], raw is None)
        self.assertEqual(select_margin(config)["selected"], "neutral")
        self.assertEqual(select_margin(config, -1, direction="heat", preparation=True)["selected"], "request")

    def test_both_effective_margins_validate_against_maximum(self):
        for raw in (-1, 11, float("nan"), 3):
            with self.assertRaises(ValueError):
                validate_minimum_margin({"room_sensor_assist_withdrawal_margin": raw,
                                         "room_sensor_assist_max_delta": 2})
        validate_minimum_margin({"room_sensor_assist_withdrawal_margin": None})

    async def test_withdrawal_zero_does_not_remove_normal_correction(self):
        for mode, room, climate, expected in (("heat", "21", 20, 19), ("cool", "19", 20, 21)):
            self.scheduler._room_sensor_assist_states.clear()
            self.configure(mode=mode, target=20, room=room, climate_temperature=climate)
            config = self.data["zones"][self.entity_id]["preconditioning"]
            config.update(room_sensor_assist_deadband=0, room_sensor_assist_minimum_margin=2,
                          room_sensor_assist_withdrawal_margin=0)
            self.scheduler._prepare_runtime_projection(NOW, configuration=True)
            await self.scheduler.async_apply_current_schedule()
            state = self.scheduler._room_sensor_assist_states[self.entity_id]
            self.assertEqual(state.applied_temperature, expected)
            self.assertEqual(state.minimum_margin["selected"], "withdrawal")
            self.assertFalse(state.minimum_margin["active"])
