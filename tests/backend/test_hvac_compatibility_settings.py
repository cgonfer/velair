"""Persistence and portability of HVAC monitoring groups."""

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from custom_components.velair import api, storage
from custom_components.velair.models import normalize_schedule_data


KEY = "hvac_compatibility_groups"
CLIMATES = ["climate.a", "climate.b", "climate.c", "climate.d"]


def outdoor(**changes):
    return {"id": "north_1", "name": "North", "members": CLIMATES[:2], **changes}


class HvacCompatibilitySettingsTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = helpers.FakeHass()
        self.store = SimpleNamespace(async_load=AsyncMock(return_value=None), async_save=AsyncMock())
        self.storage = await self._load(CLIMATES)
        self.manager = helpers.FakeClimateManager()
        self.scheduler = helpers.VelairScheduler(
            self.hass, self.storage.data, self.manager, self.storage.async_save
        )
        self.changed = Mock()
        self.scheduler.hvac_compatibility_changed = self.changed
        self.runtime = {
            "storage": self.storage, "scheduler": self.scheduler,
            "entry": SimpleNamespace(options={}, data={"climate_entities": CLIMATES}),
        }

    async def asyncTearDown(self):
        await self.scheduler.async_stop()

    async def _load(self, climates):
        with patch.object(storage, "Store", return_value=self.store):
            instance = storage.VelairStorage(self.hass, "hvac-compatibility")
        await instance.async_load(climates)
        return instance

    async def test_default_flags_stale_member_cleanup_and_reset(self):
        self.assertNotIn(KEY, self.storage.data["settings"])
        await self.scheduler.async_update_settings({KEY: [outdoor(name=" North ", members=CLIMATES[:3])]})
        self.changed.assert_called_once_with([outdoor(enabled=True, notifications=True, members=CLIMATES[:3])])
        await self.scheduler.async_update_settings({"first_weekday": "sunday"})
        self.changed.assert_called_once()
        self.store.async_load.return_value = deepcopy(self.store.async_save.await_args.args[0])
        restarted = await self._load(CLIMATES[:2])
        self.assertEqual(restarted.data["settings"][KEY], [outdoor(enabled=True, notifications=True)])
        self.assertEqual(restarted.data["settings"]["first_weekday"], "sunday")
        restarted = await self._load(CLIMATES[:1])
        self.assertNotIn(KEY, restarted.data["settings"])
        await self.storage.async_reset_to_defaults()
        await self.scheduler.async_prepare_data_reset()
        self.changed.assert_called_with([])
        self.assertNotIn(KEY, self.storage.data["settings"])
        self.assertFalse(self.manager.calls)

    async def test_malformed_replacements_are_atomic(self):
        invalid = [
            None, {}, [None], [outdoor(id="")], [outdoor(name=" ")], [outdoor(notifications=1)],
            [outdoor(enabled="yes")], [outdoor(runtime={"conflict": True})],
            [outdoor(members=["climate.a"])], [outdoor(members=["climate.a", "climate.a"])],
            [outdoor(members=["climate.a", "climate.other"])],
            [outdoor(members=["climate.a", "group.room"])],
            [outdoor(), outdoor(id="two", name=" north ", members=CLIMATES[2:])],
            [outdoor(), outdoor(name="South", members=CLIMATES[2:])],
            [outdoor(), outdoor(id="two", name="South", members=CLIMATES[1:])],
        ]
        before = deepcopy(self.storage.data["settings"])
        self.store.async_save.reset_mock()
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(ValueError):
                await self.scheduler.async_update_settings({KEY: value, "first_weekday": "saturday"})
        self.assertEqual(before, self.storage.data["settings"])
        self.store.async_save.assert_not_awaited()
        self.changed.assert_not_called()

    async def test_websocket_stale_save_and_failed_commit_are_not_published(self):
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        message = {"id": 9, "type": "velair/update_settings", "expected_revision": 0, KEY: [outdoor()]}
        with patch.object(api, "_get_runtime", return_value=self.runtime):
            await api.ws_update_settings(self.hass, conn, message)
            conn.send_error.assert_not_called()
            response = conn.send_result.call_args.args[1]
            self.assertEqual(response["configuration_revision"], 1)
            self.assertEqual(response["settings"][KEY], [outdoor(enabled=True, notifications=True)])
            await api.ws_update_settings(self.hass, conn, {**message, KEY: []})
            self.assertEqual(conn.send_error.call_args.args[1], "revision_conflict")
        self.changed.reset_mock()
        self.store.async_save.side_effect = OSError("disk full")
        with self.assertRaises(OSError):
            await self.scheduler.async_update_settings({KEY: []}, expected_revision=1)
        self.assertEqual(self.storage.data["configuration_revision"], 1)
        self.assertEqual(self.scheduler.get_hvac_compatibility_groups(), [outdoor(enabled=True, notifications=True)])
        self.changed.assert_not_called()

    async def test_room_group_members_stay_individually_selectable(self):
        data = normalize_schedule_data({"room_groups": {
            "group.room": {"name": "Room", "members": CLIMATES[:2], "temperature_entity_id": CLIMATES[0]},
        }}, CLIMATES)
        self.storage.data = data
        scheduler = helpers.VelairScheduler(self.hass, data, self.manager, self.storage.async_save)
        self.runtime["scheduler"] = scheduler
        self.addAsyncCleanup(scheduler.async_stop)
        groups = [outdoor(members=CLIMATES[::2]), outdoor(id="south", name="South", members=CLIMATES[1::2])]
        await scheduler.async_update_settings({KEY: groups, "zone_order": CLIMATES})
        payload = api._build_export_payload(self.runtime, ["settings"])
        imported = api._build_import_data(self.runtime, payload, ["settings"])
        self.assertEqual(imported["settings"][KEY], data["settings"][KEY])
        self.assertEqual(imported["settings"]["zone_order"], CLIMATES)
        self.assertEqual(data["room_groups"]["group.room"]["members"], CLIMATES[:2])

    async def test_model_38_required_only_for_exports_with_groups(self):
        await self.scheduler.async_update_settings({KEY: [outdoor(notifications=False)]})
        self.assertLess(api._build_export_payload(self.runtime, ["zones"])["model_version"], 38)
        for sections in (["settings"], ["settings", "modes"], ["settings", "profiles"], list(api.EXPORT_SECTIONS)):
            with self.subTest(sections=sections):
                export = api._build_export_payload(self.runtime, sections)
                self.assertEqual(export["model_version"], 38)
                await self.scheduler.async_update_settings({KEY: []})
                self.changed.reset_mock()
                imported = api._build_import_data(self.runtime, export, sections)
                imported.pop("apply_active_schedule_on_startup", None)
                await self.scheduler.async_replace_portable_data(**imported)
                self.changed.assert_called_once_with([outdoor(enabled=True, notifications=False)])
        with self.assertRaisesRegex(ValueError, "model 38"):
            api._build_import_data(self.runtime, {**export, "model_version": 37}, ["settings"])
        export["sections"]["settings"][KEY][0]["members"].append("climate.unknown")
        with self.assertRaisesRegex(ValueError, "managed"):
            api._build_import_data(self.runtime, export, ["settings"])
        await self.scheduler.async_update_settings({KEY: []})
        self.assertLess(api._build_export_payload(self.runtime, ["settings"])["model_version"], 38)
