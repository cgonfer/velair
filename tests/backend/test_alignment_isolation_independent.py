"""Verify alignment edits at the storage and Home Assistant service boundaries."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from .helpers import FakeHass, NOW, VelairScheduler, normalize_schedule_data
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.models import serialize_schedule_data
from custom_components.velair.scheduler import dt_util


ROOM = "climate.room"
OTHER = "climate.other"
RECIPIENT = "climate.recipient"
ALIGNMENT = "target_temp_step_alignment"


def schedule(target, mode):
    return {"tuesday": [{
        "start": "00:00", "action": "set_temperature", "temperature": target,
        "hvac_mode": mode,
    }]}


class AlignmentIsolationTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.object(dt_util, "now", return_value=NOW))
        self.hass = FakeHass()
        self.hass.config.units = SimpleNamespace(temperature_unit="°F")
        for entity in (ROOM, OTHER, RECIPIENT):
            self.hass.states[entity] = SimpleNamespace(state="heat", attributes={
                "min_temp": 44.6, "max_temp": 95, "target_temp_step": .5,
                "hvac_modes": ["off", "cool", "heat"], "supported_features": 1,
                "current_temperature": 67, "temperature": 66.1,
            })
        self.saved = []

    def setup_scheduler(self, raw):
        self.data = normalize_schedule_data(raw, [ROOM, OTHER, RECIPIENT])

        async def save():
            self.saved.append(deepcopy(serialize_schedule_data(self.data)))

        self.scheduler = VelairScheduler(self.hass, self.data, ClimateManager(self.hass), save)
        self.addAsyncCleanup(self.scheduler.async_stop)

    def climate_calls(self):
        return [(service, payload) for domain, service, payload, _ in self.hass.services.calls
                if domain == "climate"]

    async def test_round_trip_preserves_other_zone_and_its_inactive_profile_after_step_change(self):
        self.setup_scheduler({
            "zones": {
                ROOM: {"schedule": schedule(68.1, "cool")},
                OTHER: {ALIGNMENT: "zero", "schedule": schedule(70.5, "heat")},
            },
            "profiles": [{
                "key": "away", "name": "Away", "zones": {
                    ROOM: {"behavior": "schedule", "schedule": schedule(65.6, "heat")},
                    OTHER: {"behavior": "schedule", "schedule": schedule(63.5, "heat")},
                },
            }],
        })
        other = deepcopy(self.data["zones"][OTHER])
        other_profile = deepcopy(self.data["profiles"][0]["zones"][OTHER])
        self.hass.states[OTHER].attributes["target_temp_step"] = 1
        update = self.scheduler.async_update_zone_target_temp_step_alignment
        for revision, alignment, target, away in ((0, "zero", 68, 65.5), (1, "minimum", 68.1, 65.6)):
            with self.subTest(alignment=alignment):
                self.hass.services.calls.clear()
                await update(ROOM, alignment, revision)
                calls = self.climate_calls()
                self.assertEqual({payload["entity_id"] for _, payload in calls}, {ROOM})
                self.assertIn(("set_temperature", {"entity_id": ROOM, "temperature": target}), calls)
                self.assertIn(("set_hvac_mode", {"entity_id": ROOM, "hvac_mode": "cool"}), calls)
                self.assertEqual(self.data["zones"][OTHER], other)
                loaded = normalize_schedule_data(self.saved[-1], [ROOM, OTHER, RECIPIENT])
                profile = loaded["profiles"][0]["zones"]
                self.assertEqual(loaded["zones"][OTHER], other)
                self.assertEqual(profile[OTHER], other_profile)
                self.assertEqual(loaded["zones"][ROOM].get(ALIGNMENT, "minimum"), alignment)
                self.assertEqual(loaded["zones"][ROOM]["schedule"]["tuesday"][0]["temperature"], target)
                self.assertEqual(profile[ROOM]["schedule"]["tuesday"][0]["temperature"], away)
                self.hass.services.calls.clear()
                await update(ROOM, alignment, revision + 1)
                self.assertEqual(self.climate_calls(), [])

    async def test_group_alignment_ignores_out_of_range_neighbor_and_uses_selected_recipient(self):
        group = "group.room"
        self.setup_scheduler({
            "room_groups": {group: {
                "id": group, "name": "Room", "members": [ROOM, RECIPIENT],
                "temperature_entity_id": ROOM, "delivery_mode": "selected",
                "delivery_entity_id": RECIPIENT,
            }},
            "zones": {
                group: {"schedule": schedule(68.1, "heat")},
                OTHER: {"schedule": schedule(78.1, "cool")},
            },
        })
        other = deepcopy(self.data["zones"][OTHER])
        self.hass.states[OTHER].attributes["max_temp"] = 75
        await self.scheduler.async_update_zone_target_temp_step_alignment(group, "zero", 0)
        self.assertEqual(self.saved[-1]["zones"][OTHER], other)
        self.assertEqual(self.saved[-1]["zones"][group][ALIGNMENT], "zero")
        calls = self.climate_calls()
        self.assertEqual({payload["entity_id"] for _, payload in calls}, {RECIPIENT})
        self.assertIn(("set_temperature", {"entity_id": RECIPIENT, "temperature": 68}), calls)

    async def test_neighbor_boost_survives_but_its_own_edit_and_unmanaged_edit_are_rejected(self):
        self.setup_scheduler({"zones": {
            ROOM: {"schedule": schedule(68.1, "heat")},
            OTHER: {"schedule": schedule(75.1, "cool")},
        }})
        await self.scheduler.async_set_zone_boost(
            OTHER, 73.1, (NOW + timedelta(minutes=45)).isoformat(), "cool",
        )
        self.hass.services.calls.clear()
        other = deepcopy(self.data["zones"][OTHER])
        update = self.scheduler.async_update_zone_target_temp_step_alignment
        await update(ROOM, "zero", self.data["configuration_revision"])
        self.assertEqual(self.saved[-1]["zones"][OTHER], other)
        calls = self.climate_calls()
        self.assertEqual({payload["entity_id"] for _, payload in calls}, {ROOM})
        self.assertIn(("set_temperature", {"entity_id": ROOM, "temperature": 68}), calls)
        self.hass.services.calls.clear()
        self.saved.clear()
        for entity in (OTHER, "climate.unmanaged"):
            with self.subTest(entity=entity), self.assertRaises(ValueError):
                await update(entity, "zero", self.data["configuration_revision"])
        self.assertEqual(self.data["zones"][OTHER], other)
        self.assertEqual(self.saved, [])
        self.assertEqual(self.climate_calls(), [])
