"""Display order persistence and API contracts never change climate execution."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, FakeHass, VelairScheduler, normalize_schedule_data
from custom_components.velair import api
from custom_components.velair.library_order import (
    LIBRARIES, library_settings, normalize_library_order, ordered_library_items,
    ordered_unit_ids, project_library_order,
)
from custom_components.velair.models import serialize_schedule_data, WEEKDAYS
from .test_modes import select_module
import voluptuous as vol


PHYSICAL = ["climate.alpha", "climate.beta", "climate.gamma"]


def sample_data():
    profiles = [{"key": key, "name": key.upper(), "zones": {entity: {
        "behavior": "schedule", "schedule": {day: [] for day in WEEKDAYS},
    }}} for key, entity in zip(("a", "b", "c"), PHYSICAL)]
    supplies = [{"id": key, "name": key.upper(), "switch_entity_id": f"switch.{key}",
                 "direction": "heat" if key != "s2" else "cool", "enabled": False,
                 "zones": {PHYSICAL[index]: {}}} for index, key in enumerate(("s1", "s2", "s3"))]
    return normalize_schedule_data({
        "templates_seeded": True, "templates_seeded_version": 999,
        "templates": [{"key": key, "name": key, "blocks": []} for key in ("t1", "t2", "t3")],
        "profiles": profiles,
        "modes": [{"key": "m1", "name": "Composite", "profile_ids": ["b", "a"]},
                  {"key": "m2", "name": "Third", "profile_ids": ["c"]},
                  {"key": "m3", "name": "First", "profile_ids": ["a"]}],
        "block_presets": [{"key": key, "name": key, "config": {"action": "turn_off"}}
                          for key in ("p1", "p2", "p3")],
        "settings": {"shared_demand_groups": supplies},
        "global": {"mode": "auto", "active_profile_ids": ["b", "a"], "active_mode_id": "m1"},
    }, PHYSICAL)


def make_scheduler(data=None, save=None):
    data = sample_data() if data is None else data
    hass = FakeHass()
    for entity in PHYSICAL:
        hass.states[entity] = SimpleNamespace(state="heat", attributes={
            "current_temperature": 20, "supported_features": 1, "hvac_modes": ["off", "heat", "cool"],
        })
    manager = FakeClimateManager()
    save = AsyncMock() if save is None else save
    scheduler = VelairScheduler(hass, data, manager, save)
    return scheduler, data, manager, save


def runtime_for(scheduler, data):
    return {"scheduler": scheduler, "storage": SimpleNamespace(data=data, _climate_entities=PHYSICAL,
                                                               temperature_migration_required=False),
            "entry": SimpleNamespace(options={}, data={})}


class LibraryOrderModelTest(unittest.TestCase):
    def test_missing_and_malformed_metadata_preserve_legacy_inventory_order(self):
        data = sample_data()
        self.assertNotIn("library_order", data["settings"])
        for malformed in (None, [], "a", {"profiles": "b", "unknown": ["a"]}):
            self.assertEqual({}, normalize_library_order(malformed, data))
        self.assertEqual(["a", "b", "c"], [item["key"] for item in ordered_library_items(data, "profiles")])

    def test_load_and_serialization_prune_orphans_deduplicate_and_preserve_supply_ids(self):
        data = sample_data()
        data["settings"]["library_order"] = {"profiles": ["c", "missing", "a", "c", 3],
                                              "shared_demand_groups": ["s3", "missing", "s1"]}
        before = deepcopy(data)
        stored = serialize_schedule_data(data)
        self.assertEqual(data, before, "serialization must not prune authoritative data from a read")
        self.assertEqual({"profiles": ["c", "a"], "shared_demand_groups": ["s3", "s1"]}, stored["settings"]["library_order"])
        loaded = normalize_schedule_data(stored, PHYSICAL)
        self.assertEqual(stored["settings"]["library_order"], loaded["settings"]["library_order"])
        self.assertEqual(["c", "a", "b"], [item["key"] for item in ordered_library_items(loaded, "profiles")])

    def test_new_renamed_and_deleted_resources_keep_stable_identity_order(self):
        data = sample_data()
        data["settings"]["library_order"] = {"profiles": ["c", "b", "a"]}
        data["profiles"][0]["name"] = "Renamed"
        data["profiles"].append({**deepcopy(data["profiles"][0]), "key": "d"})
        data["profiles"] = [item for item in data["profiles"] if item["key"] != "b"]
        self.assertEqual(["c", "a", "d"], [item["key"] for item in ordered_library_items(data, "profiles")])
        self.assertEqual(["c", "a"], library_settings(data["settings"], data)["library_order"]["profiles"])

    def test_damaged_resources_remain_available_for_diagnosis_in_api_projection(self):
        data = sample_data()
        damaged = [{"broken": True}, None, {"key": ["invalid"]}]
        data["block_presets"].extend(damaged)
        data["settings"]["library_order"] = {"block_presets": ["p3", "p1"]}
        projected = deepcopy(data)
        project_library_order(projected)
        self.assertEqual(["p3", "p1", "p2"], [item["key"] for item in projected["block_presets"][:3]])
        self.assertEqual(damaged, projected["block_presets"][3:])

    def test_api_projection_orders_every_resource_but_not_memberships(self):
        data = sample_data()
        for library in LIBRARIES[:-1]:
            key = "id" if library == "shared_demand_groups" else "key"
            items = data["settings"][library] if library == "shared_demand_groups" else data[library]
            data["settings"].setdefault("library_order", {})[library] = [item[key] for item in reversed(items)]
        original = deepcopy(data)
        projection = deepcopy(data)
        project_library_order(projection)
        for library in LIBRARIES[:-1]:
            items = projection["settings"][library] if library == "shared_demand_groups" else projection[library]
            key = "id" if library == "shared_demand_groups" else "key"
            self.assertEqual(data["settings"]["library_order"][library], [item[key] for item in items])
        self.assertEqual(data, original)
        self.assertEqual(["b", "a"], next(item for item in projection["modes"] if item["key"] == "m1")["profile_ids"])


class LibraryOrderSchedulerTest(unittest.IsolatedAsyncioTestCase):
    async def test_each_library_persists_without_execution_and_survives_reload(self):
        for library in LIBRARIES[:-1]:
            with self.subTest(library=library):
                scheduler, data, manager, save = make_scheduler()
                before = deepcopy(data)
                key = "id" if library == "shared_demand_groups" else "key"
                ids = [item[key] for item in reversed(ordered_library_items(data, library))]
                with patch.object(scheduler, "_async_apply_profile_transition", new_callable=AsyncMock) as activate, \
                     patch.object(scheduler, "_async_publish_effective_external_schedule", new_callable=AsyncMock) as publish:
                    await scheduler.async_reorder_library(library, ids, expected_revision=0)
                save.assert_awaited_once()
                activate.assert_not_awaited()
                publish.assert_not_awaited()
                self.assertEqual([], manager.calls)
                self.assertEqual(before["global_"], data["global_"])
                self.assertEqual(before["planned_return"], data["planned_return"])
                self.assertEqual(before["planned_return_episode"], data["planned_return_episode"])
                for field in ("profiles", "modes", "templates", "block_presets", "zones"):
                    self.assertEqual(before[field], data[field])
                self.assertEqual(1, data["configuration_revision"])
                restored = normalize_schedule_data(serialize_schedule_data(data), PHYSICAL)
                self.assertEqual(ids, [item[key] for item in ordered_library_items(restored, library)])

    async def test_invalid_inventory_revision_and_same_order_do_not_save(self):
        scheduler, data, _manager, save = make_scheduler()
        for library, ids, revision in (("unknown", [], 0), ("profiles", ["a", "a", "b"], 0),
                ("profiles", ["a", "b"], 0), ("profiles", ["a", "b", "missing"], 0),
                ("profiles", ["c", "b", "a"], 9), ("profiles", ["c", "b", "a"], True),
                ("profiles", ["c", "b", {}], 0)):
            with self.subTest(ids=ids, revision=revision):
                with self.assertRaises(ValueError):
                    await scheduler.async_reorder_library(library, ids, expected_revision=revision)
        await scheduler.async_reorder_library("profiles", ["a", "b", "c"], expected_revision=0)
        save.assert_not_awaited()
        self.assertEqual(0, data["configuration_revision"])

    async def test_failed_and_cancelled_save_restore_only_display_metadata(self):
        for cancelled in (False, True):
            with self.subTest(cancelled=cancelled):
                started, release = asyncio.Event(), asyncio.Event()
                async def fail_save():
                    started.set()
                    await release.wait()
                    raise RuntimeError("storage unavailable")
                scheduler, data, manager, _save = make_scheduler(save=fail_save)
                original_settings = deepcopy(data["settings"])
                task = asyncio.create_task(scheduler.async_reorder_library("profiles", ["c", "b", "a"], expected_revision=0))
                await started.wait()
                # An unrelated runtime update while storage awaits must survive rollback.
                data["zones"][PHYSICAL[0]]["enabled"] = False
                self.assertEqual(["a", "b", "c"], [item["key"] for item in scheduler.get_profiles()])
                self.assertEqual(0, scheduler.get_published_configuration()["configuration_revision"])
                if cancelled:
                    task.cancel()
                else:
                    release.set()
                with self.assertRaises(asyncio.CancelledError if cancelled else RuntimeError):
                    await task
                self.assertEqual(original_settings, data["settings"])
                self.assertEqual(0, data["configuration_revision"])
                self.assertFalse(data["zones"][PHYSICAL[0]]["enabled"])
                self.assertEqual([], manager.calls)

    async def test_two_sessions_cannot_overwrite_an_accepted_reorder(self):
        scheduler, data, _manager, save = make_scheduler()
        results = await asyncio.gather(
            scheduler.async_reorder_library("profiles", ["c", "b", "a"], expected_revision=0),
            scheduler.async_reorder_library("profiles", ["b", "a", "c"], expected_revision=0),
            return_exceptions=True)
        self.assertIsNone(results[0])
        self.assertEqual("revision_conflict", results[1].code)
        self.assertEqual(["c", "b", "a"], data["settings"]["library_order"]["profiles"])
        save.assert_awaited_once()

    async def test_cancellation_after_storage_commit_preserves_accepted_order(self):
        parent_task = None
        async def save():
            asyncio.get_running_loop().call_soon(parent_task.cancel)
        scheduler, data, manager, _save = make_scheduler(save=save)
        parent_task = asyncio.create_task(scheduler.async_reorder_library(
            "profiles", ["c", "b", "a"], expected_revision=0))
        with self.assertRaises(asyncio.CancelledError):
            await parent_task
        self.assertEqual(["c", "b", "a"], data["settings"]["library_order"]["profiles"])
        self.assertEqual(1, scheduler.get_published_configuration()["configuration_revision"])
        self.assertEqual([], manager.calls)

    async def test_settings_failed_save_restores_revision_and_previous_order(self):
        scheduler, data, _manager, _save = make_scheduler(save=AsyncMock(side_effect=OSError("offline")))
        before = deepcopy(data["settings"])
        with self.assertRaises(OSError):
            await scheduler.async_update_settings({"zone_order": list(reversed(PHYSICAL))})
        self.assertEqual(before, data["settings"])
        self.assertEqual(0, data["configuration_revision"])

    async def test_delete_and_recreate_id_starts_at_end_instead_of_resurrecting_old_position(self):
        scheduler, data, _manager, _save = make_scheduler()
        await scheduler.async_reorder_library("block_presets", ["p3", "p1", "p2"], expected_revision=0)
        await scheduler.async_delete_block_preset("p3", expected_revision=1)
        self.assertEqual(["p1", "p2"], data["settings"]["library_order"]["block_presets"])
        await scheduler.async_set_block_preset("Recreated", {"action": "turn_off"}, key="p3", expected_revision=2)
        self.assertEqual(["p1", "p2", "p3"], [item["key"] for item in ordered_library_items(data, "block_presets")])

    async def test_native_mode_options_change_without_changing_current_option(self):
        scheduler, data, _manager, _save = make_scheduler()
        entry = SimpleNamespace(entry_id="test", runtime_data=SimpleNamespace(scheduler=scheduler))
        entity = select_module.VelairModeSelect(entry)
        selected = entity.current_option
        await scheduler.async_reorder_library("modes", ["m3", "m2", "m1"], expected_revision=0)
        self.assertEqual(["default", "manual", "First", "Third", "Composite"], entity.options)
        self.assertEqual(selected, entity.current_option)
        self.assertEqual(["b", "a"], data["global_"]["base_profile_ids"])
        self.assertEqual(["b", "a"], data["modes"][0]["profile_ids"])

    async def test_room_group_reorder_preserves_interleaved_physical_positions(self):
        data = normalize_schedule_data(None, PHYSICAL)
        # The pure order contract only needs valid inventory identities; group execution
        # is covered by the maintained Room groups suite.
        data["room_groups"] = {"group.one": {"id": "group.one"}, "group.two": {"id": "group.two"}}
        data["zones"] = {"group.one": deepcopy(data["zones"][PHYSICAL[0]]),
                         PHYSICAL[1]: data["zones"][PHYSICAL[1]],
                         "group.two": deepcopy(data["zones"][PHYSICAL[2]])}
        data["settings"]["unit_order"] = ["group.one", PHYSICAL[1], "group.two"]
        # Valid group state signatures use real membership/configuration.
        data["room_groups"]["group.one"].update(name="One", members=[PHYSICAL[0]], temperature_entity_id=PHYSICAL[0], delivery_mode="all")
        data["room_groups"]["group.two"].update(name="Two", members=[PHYSICAL[2]], temperature_entity_id=PHYSICAL[2], delivery_mode="all")
        scheduler, data, manager, _save = make_scheduler(data)
        await scheduler.async_reorder_library("room_groups", ["group.two", "group.one"], expected_revision=0)
        self.assertEqual(["group.two", PHYSICAL[1], "group.one"], ordered_unit_ids(data))
        self.assertEqual(["group.two", "group.one"], [item["id"] for item in ordered_library_items(data, "room_groups")])
        self.assertNotIn("room_groups", data["settings"].get("library_order", {}))
        self.assertEqual([], manager.calls)
        await scheduler.async_update_settings({"unit_order": ["group.one", PHYSICAL[1], "group.two"]})
        with self.assertRaisesRegex(ValueError, "Configuration changed"):
            await scheduler.async_reorder_library("room_groups", ["group.two", "group.one"], expected_revision=1)

    async def test_settings_order_changes_increment_revision_but_other_settings_do_not(self):
        scheduler, data, _manager, _save = make_scheduler()
        await scheduler.async_update_settings({"zone_order": list(reversed(PHYSICAL))})
        self.assertEqual(1, data["configuration_revision"])
        await scheduler.async_update_settings({"zone_order": list(reversed(PHYSICAL))})
        await scheduler.async_update_settings({"first_weekday": "sunday"})
        self.assertEqual(1, data["configuration_revision"])
        with self.assertRaisesRegex(ValueError, "reorder operation"):
            await scheduler.async_update_settings({"library_order": {"profiles": ["c", "b", "a"]}})


class LibraryOrderApiTest(unittest.IsolatedAsyncioTestCase):
    async def test_api_schema_and_handler_return_projected_order(self):
        scheduler, data, _manager, _save = make_scheduler()
        runtime = runtime_for(scheduler, data)
        schema = vol.Schema(api.REORDER_LIBRARY_WS_SCHEMA)
        message = schema({"type": "velair/reorder_library", "library": "profiles",
                          "ordered_ids": ["c", "b", "a"], "expected_revision": 0})
        message["id"] = 1
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_reorder_library(SimpleNamespace(), connection, message)
        connection.send_error.assert_not_called()
        response = connection.send_result.call_args.args[1]
        self.assertEqual(["c", "b", "a"], [item["key"] for item in response["profiles"]])
        self.assertEqual(1, response["configuration_revision"])
        self.assertEqual(["b", "a"], response["profile_selection"]["base_profile_ids"])
        for library in ("modes", "templates", "block_presets", "shared_demand_groups"):
            key = "id" if library == "shared_demand_groups" else "key"
            ids = [item[key] for item in reversed(ordered_library_items(data, library))]
            await scheduler.async_reorder_library(library, ids, expected_revision=data["configuration_revision"])
            response = api._build_schedule_response(runtime)
            items = response["settings"][library] if library == "shared_demand_groups" else response[library]
            self.assertEqual(ids, [item[key] for item in items])

    async def test_stale_handler_returns_typed_error(self):
        scheduler, data, _manager, _save = make_scheduler()
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime_for(scheduler, data)):
            await api.ws_reorder_library(SimpleNamespace(), connection,
                {"id": 2, "library": "profiles", "ordered_ids": ["c", "b", "a"], "expected_revision": 9})
        connection.send_result.assert_not_called()
        self.assertEqual("revision_conflict", connection.send_error.call_args.args[1])

    async def test_settings_portable_import_normalizes_against_final_selected_inventory(self):
        scheduler, data, _manager, _save = make_scheduler()
        runtime = runtime_for(scheduler, data)
        payload = api._build_export_payload(runtime, ["settings", "profiles"])
        payload["sections"]["settings"]["library_order"] = {
            "profiles": ["replacement", "c", "missing"], "shared_demand_groups": ["s3", "s1"]}
        replacement = deepcopy(payload["sections"]["profiles"][0])
        replacement["key"] = "replacement"
        payload["sections"]["profiles"] = [replacement]
        # The retained routine defaults to Default and does not reference replaced Modes.
        imported = api._build_import_data(runtime, payload, ["settings", "profiles"])
        self.assertEqual(["replacement"], imported["settings"]["library_order"]["profiles"])
        self.assertEqual(["s3", "s1"], imported["settings"]["library_order"]["shared_demand_groups"])
        await scheduler.async_replace_portable_data(settings=imported["settings"], profiles=imported["profiles"])
        self.assertEqual(["replacement"], data["settings"]["library_order"]["profiles"])

    async def test_resource_only_import_preserves_compatible_local_preferences(self):
        scheduler, data, _manager, _save = make_scheduler()
        await scheduler.async_reorder_library("profiles", ["c", "b", "a"], expected_revision=0)
        retained = deepcopy(data["profiles"][0])
        await scheduler.async_replace_portable_data(profiles=[retained])
        self.assertEqual(["a"], data["settings"]["library_order"]["profiles"])

