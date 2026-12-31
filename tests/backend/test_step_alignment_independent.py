"""Independent alignment scenarios, using literal targets and observed HA calls."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeHass, NOW, VelairScheduler, normalize_schedule_data
from custom_components.velair import api
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.scheduler import dt_util


ALIGNMENT = "target_temp_step_alignment"
ROOM = "climate.room"
OTHER = "climate.other"


class StepAlignmentTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.object(dt_util, "now", return_value=NOW))
        self.hass = FakeHass()
        self.hass.config.units = SimpleNamespace(temperature_unit="°F")
        for entity in (ROOM, OTHER):
            self.hass.states[entity] = SimpleNamespace(state="heat", attributes={
                "min_temp": 44.6, "max_temp": 95, "target_temp_step": .5,
                "supported_features": 1, "hvac_modes": ["off", "cool", "heat"],
                "current_temperature": 68, "temperature": 66,
            })
        self.room = self.hass.states[ROOM]
        self.data = normalize_schedule_data(None, [ROOM, OTHER])
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(self.hass, self.data, ClimateManager(self.hass), self.save)
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.calls = []

        async def service(domain, action, payload, **kwargs):
            if domain != "climate":
                return
            self.calls.append((action, dict(payload)))
            state = self.hass.states[payload["entity_id"]]
            if action == "set_hvac_mode":
                state.state = payload["hvac_mode"]
            if action == "set_temperature":
                state.attributes.update({k: v for k, v in payload.items() if k != "entity_id"})

        self.hass.services.async_call = service

    def targets(self):
        return [payload for action, payload in self.calls if action == "set_temperature"]

    def test_device_minimum_and_zero_are_independent_and_stable(self):
        normalize = self.scheduler.normalize_target_temperature
        self.assertEqual(normalize(ROOM, 68), 68.1)
        self.data["zones"][ROOM][ALIGNMENT] = "zero"
        self.room.attributes["max_temp"] = 94.8
        for value, expected in ((44.6, 45), (64.5, 64.5), (68, 68), (68.2, 68),
                                (68.25, 68.5), (68.3, 68.5), (94.8, 94.5)):
            with self.subTest(value=value):
                self.assertEqual(normalize(ROOM, value), expected)
                self.assertEqual(normalize(ROOM, expected), expected)
        self.assertEqual(normalize(OTHER, 64.5), 64.6)
        for value in (40, 100, float("nan")):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize(ROOM, value)

    def test_negative_temperature_and_fractional_ties_round_up(self):
        self.hass.config.units.temperature_unit = "°C"
        self.room.attributes.update(min_temp=-7.1, max_temp=10.1, target_temp_step=.2)
        self.data["zones"][ROOM][ALIGNMENT] = "zero"
        for value, expected in ((-7.1, -7), (-6.9, -6.8), (-.1, 0), (.1, .2), (10.1, 10)):
            with self.subTest(value=value):
                self.assertEqual(self.scheduler.normalize_target_temperature(ROOM, value), expected)

    async def test_manual_step_then_published_step_do_not_change_alignment_or_mode(self):
        self.room.attributes.pop("target_temp_step")
        self.room.state = "off"
        self.data["zones"][ROOM][ALIGNMENT] = "zero"
        await self.scheduler.async_update_zone_target_temp_step_override(ROOM, .5)
        await self.scheduler.async_set_temperature(ROOM, 64.5, ensure_on=True)
        self.assertEqual(self.room.state, "cool")
        self.room.attributes["target_temp_step"] = 1
        await self.scheduler.async_set_temperature(ROOM, 66.5, ensure_on=True)
        self.assertEqual(self.room.state, "cool")
        await self.scheduler.async_set_temperature(ROOM, 68, hvac_mode="heat")
        self.assertEqual(self.room.state, "heat")
        self.assertEqual([p["temperature"] for p in self.targets()], [64.5, 67, 68])

    async def test_schedule_and_relative_boost_deliver_ordered_range_with_original_width(self):
        self.room.attributes.update(supported_features=2, target_temp_low=60, target_temp_high=72)
        self.room.attributes.pop("temperature")
        zone = self.data["zones"][ROOM]
        zone[ALIGNMENT] = "zero"
        zone["schedule"]["tuesday"] = [{
            "start": "00:00", "action": "set_temperature", "hvac_mode": "cool",
            "target_temp_low": 64.5, "target_temp_high": 68,
        }]
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.targets(), [
            {"entity_id": ROOM, "target_temp_low": 64.5, "target_temp_high": 68},
        ])
        self.assertEqual(self.room.state, "cool")
        await self.scheduler.async_set_zone_boost(
            ROOM, None, (NOW + timedelta(minutes=30)).isoformat(), temperature_offset=-.5)
        self.assertEqual(self.targets()[-1], {
            "entity_id": ROOM, "target_temp_low": 64, "target_temp_high": 67.5,
        })

    async def test_relative_boost_can_move_inward_from_old_physical_minimum(self):
        self.data["zones"][ROOM][ALIGNMENT] = "zero"
        self.room.attributes["temperature"] = 44.6
        await self.scheduler.async_set_zone_boost(
            ROOM, None, (NOW + timedelta(minutes=30)).isoformat(), temperature_offset=1)
        self.assertEqual(self.targets(), [{"entity_id": ROOM, "temperature": 45.5}])

    async def test_room_assist_uses_aligned_targets_without_changing_schedule(self):
        self.hass.states["sensor.room"] = SimpleNamespace(
            state="66.5", attributes={"unit_of_measurement": "°F"})
        zone = self.data["zones"][ROOM]
        zone[ALIGNMENT] = "zero"
        zone["preconditioning"].update(
            enabled=False, room_temperature_entity_id="sensor.room",
            room_sensor_assist_enabled=True, room_sensor_assist_max_delta=2,
        )
        zone["schedule"]["tuesday"] = [{
            "start": "00:00", "action": "set_temperature", "hvac_mode": "heat",
            "temperature": 68,
        }]
        await self.scheduler.async_apply_current_schedule()
        self.assertEqual(self.targets(), [{"entity_id": ROOM, "temperature": 69.5}])
        self.assertEqual(zone["schedule"]["tuesday"][0]["temperature"], 68)

    async def test_websocket_save_resnaps_only_local_targets_and_survives_portability(self):
        for zone in self.data["zones"].values():
            zone["schedule"]["monday"] = [{
                "start": "06:00", "action": "set_temperature", "temperature": 68.1,
            }]
        templates = deepcopy(self.data["templates"])
        runtime = {"scheduler": self.scheduler, "storage": SimpleNamespace(
            temperature_migration_required=False), "operation_active": None, "operation_recovery": None}
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime), \
                patch.object(api, "_build_schedule_response", return_value={"updated": True}):
            await api.ws_update_zone_target_temp_step_alignment(self.hass, connection, {
                "id": 1, "type": "velair/update_zone_target_temp_step_alignment",
                "entity_id": ROOM, ALIGNMENT: "zero", "expected_revision": 0,
            })
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        self.save.assert_awaited()
        self.assertEqual(self.data["templates"], templates)
        self.assertEqual(self.data["configuration_revision"], 1)
        loaded = normalize_schedule_data(deepcopy(self.data), [ROOM, OTHER])["zones"]
        portable = api._export_zones(loaded)
        clean = normalize_schedule_data(None, [ROOM, OTHER])["zones"]
        api._validate_portable_zone_schedules(portable, clean, "°F")
        imported = api._normalize_import_zones(portable, clean)
        for zones in (loaded, imported):
            self.assertEqual(zones[ROOM][ALIGNMENT], "zero")
            self.assertEqual(zones[ROOM]["schedule"]["monday"][0]["temperature"], 68)
            self.assertEqual(zones[OTHER].get(ALIGNMENT, "minimum"), "minimum")
            self.assertEqual(zones[OTHER]["schedule"]["monday"][0]["temperature"], 68.1)
        portable[ROOM][ALIGNMENT] = "unsupported"
        with self.assertRaises(ValueError):
            api._validate_portable_zone_schedules(portable, clean, "°F")

    async def test_rejected_edits_and_storage_failure_leave_old_schedule_intact(self):
        self.data["zones"][ROOM]["schedule"]["monday"] = [{
            "start": "06:00", "action": "set_temperature", "temperature": 68.1,
        }]
        before = deepcopy(self.data)
        update = self.scheduler.async_update_zone_target_temp_step_alignment
        for args in ((ROOM, "zero", 17), ("climate.outside", "zero", 0), (ROOM, "unknown", 0)):
            with self.subTest(args=args), self.assertRaises(ValueError):
                await update(*args)
        self.save.assert_not_awaited()
        self.save.side_effect = OSError("storage offline")
        with self.assertRaises(OSError):
            await update(ROOM, "zero", 0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.calls, [])

    async def test_no_valid_multiple_is_rejected_even_without_scheduled_targets(self):
        self.room.attributes.update(min_temp=68.1, max_temp=68.4)
        with self.assertRaises(ValueError):
            await self.scheduler.async_update_zone_target_temp_step_alignment(ROOM, "zero", 0)
        self.save.assert_not_awaited()
        self.assertNotIn(ALIGNMENT, self.data["zones"][ROOM])

    async def test_shared_template_and_preset_resolve_per_destination_and_revert(self):
        self.data["templates"] = [{
            "key": "day", "name": "Day", "blocks": [
                {"start": "06:00", "slot_id": "morning", "preset_key": "morning"},
            ],
        }]
        self.data["block_presets"] = [{
            "key": "morning", "name": "Morning",
            "config": {"action": "set_temperature", "temperature": 68.1},
        }]
        before = deepcopy((self.data["templates"], self.data["block_presets"]))
        for zone in self.data["zones"].values():
            zone["template_links"] = {"tuesday": {"mode": "full", "template_key": "day"}}
        for revision, alignment, target in ((0, "zero", 68), (1, "minimum", 68.1)):
            with self.subTest(alignment=alignment):
                await self.scheduler.async_update_zone_target_temp_step_alignment(
                    ROOM, alignment, revision)
                self.assertEqual((self.data["templates"], self.data["block_presets"]), before)
                resources = self.scheduler.get_configuration_resources()["resolved_default_schedules"]
                self.assertEqual(resources[ROOM]["tuesday"][0]["temperature"], target)
                self.assertEqual(resources[OTHER]["tuesday"][0]["temperature"], 68.1)
                self.calls.clear()
                await self.scheduler.async_apply_current_schedule()
                self.assertEqual(self.room.attributes["temperature"], target)
                self.assertEqual(self.hass.states[OTHER].attributes["temperature"], 68.1)

    async def test_group_alignment_is_shared_and_invalid_revert_is_rejected(self):
        self.hass.states[OTHER].attributes["min_temp"] = 45
        group = {"id": "group.test", "name": "Room", "members": [ROOM, OTHER],
                 "temperature_entity_id": ROOM, "delivery_mode": "all"}
        with self.assertRaises(ValueError):
            self.scheduler.preview_room_group(group, 0, ROOM)
        self.data["zones"][ROOM][ALIGNMENT] = "zero"
        await self.scheduler.async_set_room_group(group, 0, ROOM)
        await self.scheduler.async_set_temperature("group.test", 64.5)
        self.assertCountEqual(self.targets(), [
            {"entity_id": ROOM, "temperature": 64.5}, {"entity_id": OTHER, "temperature": 64.5},
        ])
        revision = self.data["configuration_revision"]
        with self.assertRaises(ValueError):
            await self.scheduler.async_update_zone_target_temp_step_alignment(
                "group.test", "minimum", revision)
        self.assertEqual(self.data["zones"]["group.test"][ALIGNMENT], "zero")
