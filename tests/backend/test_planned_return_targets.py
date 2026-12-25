"""Typed Planned Return configuration, migrations and portable contracts."""

from copy import deepcopy
from itertools import product
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from custom_components.velair import api
from custom_components.velair.models import (
    default_planned_return,
    normalize_schedule_data,
    serialize_schedule_data,
    validate_planned_return,
)
from custom_components.velair.planned_return_targets import target_from_mapping, target_key


class PlannedReturnTargetModelTest(unittest.TestCase):
    def setUp(self):
        # Equal keys are legal across the two independent catalogues.
        self.profile = {"key": "same", "name": "Home", "zones": {}}
        self.mode = {"key": "same", "name": "Home", "profile_ids": ["same"]}

    def test_all_endpoint_combinations_preserve_type_and_legacy_projection(self):
        targets = ({"kind": "default"}, {"kind": "mode", "id": "same"}, {"kind": "profile", "id": "same"})
        aliases = ("default", "same", None)
        for away, destination in product(range(3), repeat=2):
            with self.subTest(away=away, destination=destination):
                config = validate_planned_return(
                    {"away_target": targets[away], "destination_target": targets[destination]},
                    [self.mode], [self.profile],
                )
                self.assertEqual(config["away_target"], targets[away])
                self.assertEqual(config["destination_target"], targets[destination])
                self.assertEqual(config["away_mode_id"], aliases[away])
                self.assertEqual(config["destination_mode_id"], aliases[destination])
        self.assertNotEqual(target_key(targets[1]), target_key(targets[2]))

    def test_profile_only_configuration_roundtrips_without_modes(self):
        config = {"away_target": {"kind": "profile", "id": "same"}, "destination_target": {"kind": "default"}}
        data = normalize_schedule_data({"profiles": [self.profile], "planned_return": config}, [])
        restored = normalize_schedule_data(serialize_schedule_data(data), [])
        self.assertEqual(restored["planned_return"]["away_target"], config["away_target"])
        self.assertIsNone(restored["planned_return"]["away_mode_id"])
        self.assertEqual(restored["modes"], [])

    def test_coherent_legacy_aliases_are_accepted_but_conflicts_are_rejected(self):
        for target, alias in (({"kind": "default"}, "default"), ({"kind": "mode", "id": "same"}, "same"), ({"kind": "profile", "id": "same"}, None)):
            config = validate_planned_return({"away_target": target, "away_mode_id": alias}, [self.mode], [self.profile])
            self.assertEqual(config["away_target"], target)
        for target, alias in (({"kind": "profile", "id": "same"}, "same"), ({"kind": "profile", "id": "same"}, "default"), ({"kind": "mode", "id": "same"}, None)):
            with self.subTest(target=target, alias=alias), self.assertRaisesRegex(ValueError, "conflicts"):
                validate_planned_return({"away_target": target, "away_mode_id": alias}, [self.mode], [self.profile])

    def test_malformed_and_missing_references_never_become_default(self):
        for target in (None, "same", {}, {"kind": "manual"}, {"kind": "default", "id": "same"},
                       {"kind": "profile"}, {"kind": "profile", "id": ""},
                       {"kind": "profile", "id": " same"}, {"kind": "profile", "id": "missing"},
                       {"kind": "mode", "id": "missing"}, {"kind": "mode", "id": 1}):
            with self.subTest(target=target), self.assertRaises(ValueError):
                validate_planned_return({"destination_target": target}, [self.mode], [self.profile])
        with self.assertRaises(ValueError):
            target_from_mapping({"away_mode_id": None}, "away")

    def test_old_configuration_and_all_episode_states_migrate_together(self):
        legacy_config = {"enabled": True, "occupancy_entity_ids": ["zone.home"],
                         "away_mode_id": "same", "destination_mode_id": "default"}
        previous = {"base_mode_id": None, "base_profile_ids": ["same"], "zone_profile_overrides": {}}
        for state in ("armed", "away", "fulfilled", "cancelled", "skipped"):
            with self.subTest(state=state):
                episode = {"state": state, "origin": "manual", "started_at": helpers.NOW.isoformat(),
                           "return_at": "2026-05-22T18:00:00+00:00", "away_mode_id": "same",
                           "destination_mode_id": "default", "preparing_entities": [], "previous_selection": previous}
                if state in ("away", "skipped"):
                    episode["awaiting_departure_confirmation"] = True
                    episode["departure_at"] = helpers.NOW.isoformat()
                if state in ("fulfilled", "cancelled", "skipped"):
                    episode["dismissed"] = True
                data = normalize_schedule_data({"profiles": [self.profile], "modes": [self.mode],
                                                "planned_return": legacy_config, "planned_return_episode": episode}, [])
                migrated = data["planned_return_episode"]
                self.assertIsNotNone(migrated)
                self.assertEqual(migrated["away_target"], {"kind": "mode", "id": "same"})
                self.assertEqual(migrated["destination_target"], {"kind": "default"})
                for key, value in episode.items():
                    self.assertEqual(migrated[key], value)
                self.assertEqual(normalize_schedule_data(serialize_schedule_data(data), [])["planned_return_episode"], migrated)

    def test_episode_with_equal_id_but_wrong_type_is_not_retained(self):
        config = {"away_target": {"kind": "profile", "id": "same"}, "destination_target": {"kind": "default"}}
        episode = {"state": "away", "origin": "manual", "started_at": helpers.NOW.isoformat(),
                   "return_at": None, "away_mode_id": "same", "destination_mode_id": "default"}
        data = normalize_schedule_data({"profiles": [self.profile], "modes": [self.mode],
                                        "planned_return": config, "planned_return_episode": episode}, [])
        self.assertIsNone(data["planned_return_episode"])

    def test_episode_missing_endpoint_does_not_invent_default_authority(self):
        episode = {"state": "away", "origin": "manual", "started_at": helpers.NOW.isoformat(),
                   "return_at": None, "destination_mode_id": "default"}
        data = normalize_schedule_data({"planned_return_episode": episode}, [])
        self.assertIsNone(data["planned_return_episode"])

    def runtime(self, config=None):
        data = normalize_schedule_data({"profiles": [self.profile], "modes": [self.mode],
                                        "planned_return": config or {}}, [])
        return {"storage": SimpleNamespace(data=data, effective_temperature_unit="°C"),
                "entry": SimpleNamespace(options={}, data={})}

    def test_portable_profile_reference_resolves_final_imported_catalogue(self):
        runtime = self.runtime()
        imported_profile = {"key": "imported", "name": "Imported", "zones": {}}
        config = {"enabled": True, "occupancy_entity_ids": ["zone.home"],
                  "away_target": {"kind": "default"}, "destination_target": {"kind": "profile", "id": "imported"}}
        payload = {"format": api.EXPORT_FORMAT, "model_version": 31,
                   "sections": {"profiles": [imported_profile], "planned_return": config}}
        imported = api._build_import_data(runtime, payload, ["profiles", "planned_return"])
        self.assertEqual(imported["planned_return"]["destination_target"], config["destination_target"])
        self.assertFalse(imported["planned_return"]["enabled"])
        self.assertNotIn("planned_return_episode", imported)
        with self.assertRaisesRegex(ValueError, "unknown profile"):
            api._build_import_data(runtime, payload | {"sections": {"planned_return": config}}, ["planned_return"])

    def test_partial_profile_import_cannot_orphan_retained_direct_target(self):
        runtime = self.runtime({"destination_target": {"kind": "profile", "id": "same"}})
        previous = deepcopy(runtime["storage"].data)
        payload = {"format": api.EXPORT_FORMAT, "model_version": 31, "sections": {"profiles": []}}
        with self.assertRaisesRegex(ValueError, "unknown profile"):
            api._build_import_data(runtime, payload, ["profiles"])
        self.assertEqual(runtime["storage"].data, previous)

    def test_partial_profile_import_cannot_orphan_retained_mode_target(self):
        runtime = self.runtime({"destination_target": {"kind": "mode", "id": "same"}})
        previous = deepcopy(runtime["storage"].data)
        payload = {"format": api.EXPORT_FORMAT, "model_version": 31, "sections": {"profiles": []}}
        with self.assertRaisesRegex(ValueError, "unknown mode"):
            api._build_import_data(runtime, payload, ["profiles"])
        self.assertEqual(runtime["storage"].data, previous)

    def test_effective_event_serialization_preserves_an_independent_target(self):
        row = {"source": "planned_return", "target": {"kind": "profile", "id": "same"},
               "mode_id": None, "when": helpers.NOW, "return_at": helpers.NOW}
        serialized = api._serialize_effective_event(row)
        self.assertEqual(serialized["target"], {"kind": "profile", "id": "same"})
        self.assertIsNone(serialized["mode_id"])
        self.assertEqual(serialized["when"], helpers.NOW.isoformat())
        serialized["target"]["id"] = "changed"
        self.assertEqual(row["target"]["id"], "same")

    def test_new_export_and_old_portable_input_keep_endpoint_meaning(self):
        runtime = self.runtime({"destination_target": {"kind": "profile", "id": "same"}})
        payload = api._build_export_payload(runtime, ["profiles", "planned_return"])
        self.assertEqual(payload["model_version"], 33)
        self.assertEqual(payload["sections"]["planned_return"]["destination_target"], {"kind": "profile", "id": "same"})
        self.assertIsNone(payload["sections"]["planned_return"]["destination_mode_id"])
        legacy = {"format": api.EXPORT_FORMAT, "model_version": 30,
                  "sections": {"planned_return": {"destination_mode_id": "same"}}}
        imported = api._build_import_data(runtime, legacy, ["planned_return"])
        self.assertEqual(imported["planned_return"]["destination_target"], {"kind": "mode", "id": "same"})

    def test_routine_only_export_includes_target_libraries_but_no_unrelated_sections(self):
        for target, expected in (({"kind": "default"}, {"planned_return"}),
                                 ({"kind": "profile", "id": "same"}, {"planned_return", "profiles"}),
                                 ({"kind": "mode", "id": "same"}, {"planned_return", "modes", "profiles"})):
            with self.subTest(target=target):
                runtime = self.runtime({"destination_target": target})
                payload = api._build_export_payload(runtime, ["planned_return"])
                self.assertEqual(set(payload["sections"]), expected)
                self.assertEqual(payload["sections"]["planned_return"]["destination_target"], target)

    def test_profile_target_export_closes_group_dependencies(self):
        from .test_room_groups import RoomGroupsTest
        fixture = RoomGroupsTest()
        fixture.setUp()
        data = fixture.candidate()
        data["profiles"] = [{"key": "group_profile", "name": "Room", "zones": {"group.room": {"behavior": "normal"}}}]
        data["planned_return"] = validate_planned_return({"destination_target": {"kind": "profile", "id": "group_profile"}}, [], data["profiles"])
        runtime = {"storage": SimpleNamespace(data=data), "entry": SimpleNamespace(options={}, data={})}
        payload = api._build_export_payload(runtime, ["planned_return"])
        self.assertEqual(set(payload["sections"]), {"planned_return", "profiles", "room_groups", "zones", "member_comfort"})
        self.assertEqual(payload["sections"]["room_groups"], data["room_groups"])
        self.assertNotIn("modes", payload["sections"])
        destination = {"storage": SimpleNamespace(data=fixture.data, _climate_entities=fixture.physical),
                       "entry": SimpleNamespace(options={}, data={})}
        imported = api._build_import_data(destination, payload, ["planned_return"])
        self.assertEqual(imported["room_groups"], data["room_groups"])
        self.assertEqual(imported["planned_return"]["destination_target"], {"kind": "profile", "id": "group_profile"})
        self.assertFalse(imported["planned_return"]["enabled"])


class PlannedReturnTargetApiTest(unittest.IsolatedAsyncioTestCase):
    async def test_direct_profile_update_and_start_use_profile_catalogue(self):
        config = validate_planned_return({"away_target": {"kind": "profile", "id": "home"}}, [], ["home"])
        for operation in ("update", "start"):
            with self.subTest(operation=operation):
                scheduler = SimpleNamespace(async_update_planned_return=AsyncMock(), async_start_planned_return=AsyncMock())
                runtime = {"scheduler": scheduler, "storage": SimpleNamespace(temperature_migration_required=False,
                           data={"planned_return": config, "modes": [], "profiles": [{"key": "home"}]})}
                connection = SimpleNamespace(user=SimpleNamespace(is_admin=True), send_error=Mock(), send_result=Mock())
                with patch.object(api, "_get_runtime", return_value=runtime), patch.object(api, "_build_schedule_response", return_value={}):
                    if operation == "update":
                        await api.ws_update_planned_return(None, connection, {"id": 1, "planned_return": config})
                        scheduler.async_update_planned_return.assert_awaited_once_with(config)
                    else:
                        await api.ws_start_planned_return(None, connection, {"id": 1, "return_at": "2026-05-22T18:00:00+00:00"})
                        scheduler.async_start_planned_return.assert_awaited_once()
                connection.send_error.assert_not_called()

    async def test_missing_profile_is_rejected_before_scheduler_mutation(self):
        scheduler = SimpleNamespace(async_update_planned_return=AsyncMock())
        runtime = {"scheduler": scheduler, "storage": SimpleNamespace(temperature_migration_required=False,
                   data={"modes": [], "profiles": []})}
        connection = SimpleNamespace(user=SimpleNamespace(is_admin=True), send_error=Mock(), send_result=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_update_planned_return(None, connection, {"id": 1, "planned_return": {"away_target": {"kind": "profile", "id": "missing"}}})
        scheduler.async_update_planned_return.assert_not_awaited()
        self.assertEqual(connection.send_error.call_args.args[1], "invalid_planned_return")
        connection.send_result.assert_not_called()
