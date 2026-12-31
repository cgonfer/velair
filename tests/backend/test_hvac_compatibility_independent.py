"""Independent acceptance tests for monitoring shared outdoor equipment."""

import asyncio
from copy import deepcopy
from datetime import timedelta
import runpy
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from .test_entity_name_settings import MemoryStore
from custom_components.velair import api, storage
from custom_components.velair.room_groups import build_group_candidate


KEY = "hvac_compatibility_groups"
A, B, C, D, E = PHYSICAL = [f"climate.{name}" for name in "abcde"]
NORTH = {"id": "north", "name": "North", "members": [A, C, E],
         "enabled": True, "notifications": False}
SOUTH = {"id": "south", "name": "South", "members": [B, D],
         "enabled": False, "notifications": True}


class PhysicalMembershipTest(unittest.IsolatedAsyncioTestCase):
    async def load(self, entities=PHYSICAL):
        with patch.object(storage, "Store", return_value=self.store):
            db = storage.VelairStorage(self.hass, "equipment")
        await db.async_load(entities)
        return db

    async def asyncSetUp(self):
        self.store = MemoryStore()
        self.hass = helpers.FakeHass()
        self.climate = helpers.FakeClimateManager()
        self.db = await self.load()
        # The two members of a single room belong to different outdoor units.
        room = {"id": "group.room", "name": "Room", "members": [A, B],
                "temperature_entity_id": A, "delivery_mode": "selected",
                "delivery_entity_id": A}
        self.db.data, _ = build_group_candidate(self.db.data, PHYSICAL, room, A)
        self.scheduler = helpers.VelairScheduler(
            self.hass, self.db.data, self.climate, self.db.async_save
        )
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.runtime = {
            "entry": SimpleNamespace(options={}, data={"climate_entities": PHYSICAL}),
            "storage": self.db, "scheduler": self.scheduler,
        }

    async def test_independent_membership_survives_settings_import_and_room_dissolution(self):
        before = deepcopy(self.db.data["zones"])
        await self.scheduler.async_update_settings({KEY: [NORTH, SOUTH]})
        await self.scheduler.async_update_settings({"first_weekday": "sunday"})
        self.assertEqual(self.db.data["zones"], before)
        self.assertEqual(self.climate.calls, [])
        self.assertEqual((await self.load()).data["settings"][KEY], [NORTH, SOUTH])

        payload = api._build_export_payload(self.runtime, ["settings"])
        self.assertEqual(payload["model_version"], 38)
        self.assertEqual(payload["sections"]["settings"][KEY], [NORTH, SOUTH])
        await self.scheduler.async_update_settings({KEY: []})
        imported = api._build_import_data(self.runtime, payload, ["settings"])
        imported.pop("apply_active_schedule_on_startup", None)
        await self.scheduler.async_replace_portable_data(**imported)
        self.assertEqual((await self.load()).data["settings"][KEY], [NORTH, SOUTH])

        await self.scheduler.async_remove_room_group(
            "group.room", self.db.data.get("configuration_revision", 0)
        )
        reloaded = await self.load()
        self.assertEqual(set(reloaded.data["zones"]), set(PHYSICAL))
        self.assertEqual(reloaded.data["settings"][KEY], [NORTH, SOUTH])
        await reloaded.async_reset_to_defaults()
        self.assertFalse((await self.load()).data["settings"].get(KEY))

    async def test_prune_missing_members_and_drop_only_groups_that_become_too_small(self):
        await self.scheduler.async_update_settings({KEY: [NORTH, SOUTH]})
        # The existing room is still valid. E and D have been unconfigured.
        await self.load([A, B, C])
        # Adding them back later must not resurrect stale ownership.
        reloaded = await self.load()
        self.assertEqual(reloaded.data["settings"][KEY], [{**NORTH, "members": [A, C]}])

    async def test_legacy_settings_replace_membership_only_if_settings_are_selected(self):
        legacy = api._build_export_payload(self.runtime, ["settings", "templates"])
        self.assertLess(legacy["model_version"], 38)
        await self.scheduler.async_update_settings({KEY: [NORTH]})
        changed = Mock()
        self.scheduler.hvac_compatibility_changed = changed
        imported = api._build_import_data(self.runtime, legacy, ["templates"])
        await self.scheduler.async_replace_portable_data(**imported)
        self.assertEqual((await self.load()).data["settings"][KEY], [NORTH])
        changed.assert_not_called()
        imported = api._build_import_data(self.runtime, legacy, ["settings"])
        imported.pop("apply_active_schedule_on_startup", None)
        await self.scheduler.async_replace_portable_data(**imported)
        changed.assert_called_once_with([])
        self.assertFalse((await self.load()).data["settings"].get(KEY))

    async def test_invalid_replacements_leave_persisted_groups_and_other_settings_intact(self):
        await self.scheduler.async_update_settings({KEY: [NORTH, SOUTH]})
        before = deepcopy(self.db.data["settings"])
        for invalid in (
            {"members": [A]}, {"members": [A, A]}, {"members": [A, B]},
            {"members": [A, "group.room"]}, {"members": [A, "climate.outside"]},
            {"name": "  "}, {"name": "  SOUTH "}, {"id": "south"},
            {"name": "a" * 101}, {"notifications": 0}, {"enabled": "false"},
        ):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    await self.scheduler.async_update_settings({
                        KEY: [{**NORTH, **invalid}, SOUTH], "first_weekday": "sunday",
                    })
                self.assertEqual(self.db.data["settings"], before)
                self.assertEqual(self.store.data["settings"], before)
        self.assertEqual(self.climate.calls, [])

    async def test_failed_storage_does_not_publish_a_new_configuration(self):
        await self.scheduler.async_update_settings({KEY: [NORTH]})
        changed = Mock()
        self.scheduler.hvac_compatibility_changed = changed
        self.store.async_save = AsyncMock(side_effect=OSError("disk unavailable"))
        with self.assertRaises(OSError):
            await self.scheduler.async_update_settings({KEY: [SOUTH]})
        self.assertEqual(self.db.data["settings"][KEY], [NORTH])
        self.assertEqual(self.store.data["settings"][KEY], [NORTH])
        changed.assert_not_called()

    async def test_sensor_identity_survives_rename_and_disabled_reload_until_reset(self):
        from .test_sensor_entities import sensor_module

        registered = [SimpleNamespace(
            entity_id="binary_sensor.other", unique_id="entry_other", platform="velair",
        )]
        registry = SimpleNamespace(async_remove=Mock())
        er = SimpleNamespace(async_get=lambda hass: registry,
                             async_entries_for_config_entry=lambda reg, entry_id: registered)
        # Isolate HA platform imports so the registry and base entity doubles do
        # not leak into unrelated integration tests.
        platform_stubs = {
            "homeassistant.components.binary_sensor": SimpleNamespace(
                BinarySensorDeviceClass=SimpleNamespace(PROBLEM="problem"), BinarySensorEntity=object,
            ),
            "homeassistant.helpers.entity_platform": SimpleNamespace(AddConfigEntryEntitiesCallback=object),
            "custom_components.velair.entity": SimpleNamespace(VelairEntity=sensor_module.VelairEntity),
        }
        with (
            patch.dict(sys.modules, platform_stubs),
            patch.object(sys.modules["homeassistant.helpers"], "entity_registry", er, create=True),
            patch.object(sys.modules["custom_components.velair"], "VelairConfigEntry", object, create=True),
        ):
            setup = runpy.run_module("custom_components.velair.binary_sensor")["async_setup_entry"]

        entry = SimpleNamespace(entry_id="entry", runtime_data=SimpleNamespace(scheduler=self.scheduler),
                                async_on_unload=Mock())
        sensors = []
        await self.scheduler.async_update_settings({KEY: [SOUTH]})
        await setup(self.hass, entry, sensors.extend)
        self.assertEqual(sensors, [])
        self.hass.states[B] = SimpleNamespace(state="heat", attributes={})
        self.hass.states[D] = SimpleNamespace(state="cool", attributes={})
        await self.scheduler.async_update_settings({KEY: [{**SOUTH, "enabled": True}]})
        sensor, = sensors
        sensor.async_write_ha_state = Mock()
        await sensor.async_added_to_hass()
        self.assertEqual(sensor._attr_device_class, "problem")
        self.assertIn("velair_hvac_group_id", sensor._unrecorded_attributes)
        self.assertEqual(sensor.extra_state_attributes["velair_hvac_group_id"], SOUTH["id"])
        self.assertTrue(sensor.is_on)
        unique_id = sensor._attr_unique_id
        registered.append(SimpleNamespace(
            entity_id="binary_sensor.my_custom_name", unique_id=unique_id, platform="velair",
        ))
        renamed = {**SOUTH, "name": "Garage", "members": [D, B]}
        await self.scheduler.async_update_settings({KEY: [{**renamed, "enabled": True}]})
        self.assertTrue(sensor.is_on)
        self.assertEqual(sensor._attr_unique_id, unique_id)
        await asyncio.sleep(0)
        self.assertEqual(self.hass.notifications, [])
        await self.scheduler.async_update_settings({KEY: [renamed]})
        self.assertFalse(sensor.available)
        self.assertEqual(sensors, [sensor])
        entry.async_on_unload.call_args.args[0]()

        sensors.clear()
        await setup(self.hass, entry, sensors.extend)
        restored, = sensors
        self.assertEqual(restored._attr_unique_id, unique_id)
        self.assertEqual(restored.extra_state_attributes["velair_hvac_group_id"], SOUTH["id"])
        self.assertFalse(restored.available)
        await self.scheduler.async_update_settings({KEY: [{**renamed, "enabled": True}]})
        self.assertTrue(restored.available)
        self.assertTrue(restored.is_on)
        self.assertEqual(sensors, [restored])
        await asyncio.sleep(0)
        registry.async_remove.assert_not_called()
        await self.db.async_reset_to_defaults()
        await self.scheduler.async_prepare_data_reset()
        registry.async_remove.assert_called_once_with("binary_sensor.my_custom_name")
        entry.async_on_unload.call_args.args[0]()
        self.assertIsNone(self.scheduler.hvac_compatibility_changed)
        self.assertEqual(self.hass.notifications, [])


class SharedEquipmentEventTest(unittest.IsolatedAsyncioTestCase):
    """Deliver HA state-change events through the monitor's real subscription."""

    def setUp(self):
        from custom_components.velair import hvac_compatibility

        self.hass = helpers.FakeHass(language="es", logbook_enabled=True)
        self.clock = self.enterContext(
            patch("homeassistant.util.dt.now", return_value=helpers.NOW)
        )
        self.subscriptions = []

        def listen(hass, entities, callback):
            subscription = (set(entities), callback)
            self.subscriptions.append(subscription)
            return lambda: self.subscriptions.remove(subscription)

        self.enterContext(patch.object(hvac_compatibility, "async_track_state_change_event", listen))
        self.publish = Mock()
        self.group = {**NORTH, "notifications": True}
        self.monitor = hvac_compatibility.GroupMonitor(self.hass, self.group, self.publish)
        self.addCleanup(self.monitor.stop)

    def change(self, entity, mode, action="idle", temperature=20):
        self.clock.return_value += timedelta(seconds=1)
        old = self.hass.states.get(entity)
        new = SimpleNamespace(
            entity_id=entity, state=mode, last_changed=self.clock.return_value,
            attributes={"hvac_action": action, "current_temperature": temperature},
        )
        self.hass.states[entity] = new
        event = SimpleNamespace(data={"entity_id": entity, "old_state": old, "new_state": new},
                                time_fired=self.clock.return_value)
        for entities, callback in list(self.subscriptions):
            if entity in entities:
                callback(event)

    async def notices(self, count):
        await asyncio.sleep(0)
        self.assertEqual(self.hass.services.calls, [])
        self.assertEqual(len(self.hass.notifications), count)
        ids = [notice["notification_id"] for notice in self.hass.notifications]
        self.assertEqual(len(ids), len(set(ids)))

    async def test_opposing_selection_beats_missing_and_contradictory_activity(self):
        self.change(A, "heat", "cooling")
        self.change(C, "off", "heating")
        self.monitor.start()
        self.assertIsNone(self.monitor.state)  # E is missing.
        self.change(E, "off")
        self.assertIs(self.monitor.state, False)
        for mode in ("unknown", "unavailable", "auto", "heat_cool", "dry", "fan_only"):
            with self.subTest(mode=mode):
                self.change(E, mode)
                self.assertIsNone(self.monitor.state)
        self.change(C, "cool")
        self.assertIs(self.monitor.state, True)
        attrs = self.monitor.attributes
        self.assertEqual(attrs["heating_entities"], [A])
        self.assertEqual(attrs["cooling_entities"], [C])
        self.assertEqual((attrs["trigger_entity"], attrs["previous_mode"], attrs["new_mode"]),
                         (C, "off", "cool"))
        self.publish.reset_mock()
        self.change(A, "heat", "idle", 25)
        self.change(C, "cool", "cooling", 18)
        self.change(B, "cool")
        self.publish.assert_not_called()
        self.assertEqual(self.monitor.attributes, attrs)
        await self.notices(1)

    async def test_partial_removal_updates_last_composition_and_new_episode_notifies(self):
        self.change(A, "off")
        self.change(C, "cool")
        self.change(E, "off")
        self.monitor.start()
        self.change(A, "heat")
        await self.notices(1)
        first = deepcopy(self.hass.notifications[0])
        self.assertIn("North", first["message"])
        self.assertIn(A, first["message"])
        self.assertIn(C, first["message"])
        started = self.monitor.attributes["conflict_started_at"]
        self.assertIsNotNone(started)
        self.change(E, "heat")
        await self.notices(2)
        self.assertEqual(self.monitor.attributes["conflict_started_at"], started)
        self.assertGreater(self.monitor.attributes["conflict_updated_at"], started)
        self.assertCountEqual(self.monitor.attributes["heating_entities"], [A, E])
        self.change(A, "off")
        self.assertIs(self.monitor.state, True)
        self.assertEqual(self.monitor.attributes["heating_entities"], [E])
        last_active = self.monitor.attributes["conflict_updated_at"]
        self.change(C, "off")
        self.assertIs(self.monitor.state, False)
        attrs = self.monitor.attributes
        self.assertEqual(attrs["last_heating_entities"], [E])
        self.assertEqual(attrs["last_cooling_entities"], [C])
        self.assertEqual(attrs["last_conflict_started_at"], started)
        self.assertEqual(attrs["last_conflict_updated_at"], last_active)
        self.assertGreater(attrs["last_conflict_resolved_at"], last_active)
        await self.notices(2)
        self.change(C, "cool")
        await self.notices(3)
        self.assertGreater(self.monitor.attributes["conflict_started_at"],
                           attrs["last_conflict_resolved_at"])
        self.assertEqual(self.hass.notifications[0], first)

    async def test_silent_initial_conflict_and_reconnect_then_live_mode_change(self):
        self.change(A, "heat")
        self.change(C, "cool")
        self.change(E, "cool")
        self.monitor.start()
        self.assertIs(self.monitor.state, True)
        await self.notices(0)
        self.change(C, "unavailable")
        self.change(A, "unknown")
        self.assertIsNone(self.monitor.state)
        self.change(A, "heat")
        self.change(C, "cool")
        self.assertIs(self.monitor.state, True)
        await self.notices(0)
        self.change(C, "heat")
        await self.notices(1)
        self.assertEqual(self.monitor.attributes["trigger_entity"], C)
        self.monitor.update({**self.group, "name": "Roof", "notifications": False})
        self.change(C, "cool")
        self.assertEqual(self.monitor.attributes["heating_entities"], [A])
        self.assertCountEqual(self.monitor.attributes["cooling_entities"], [C, E])
        await self.notices(1)

    async def test_explicit_reentry_is_not_a_reconnect_when_another_member_is_ambiguous(self):
        self.change(A, "heat")
        self.change(C, "cool")
        self.change(E, "auto")
        self.monitor.start()
        self.assertIs(self.monitor.state, True)
        self.change(C, "off")
        self.assertIsNone(self.monitor.state)
        self.change(C, "cool")
        self.assertIs(self.monitor.state, True)
        await self.notices(1)
        attrs = self.monitor.attributes
        self.assertEqual((attrs["trigger_entity"], attrs["previous_mode"], attrs["new_mode"]),
                         (C, "off", "cool"))
