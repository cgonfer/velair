"""Boundary regressions for typed return references and private diagnostics."""

from copy import deepcopy
from types import SimpleNamespace
import unittest

from . import helpers
from . import test_runtime_diagnostics as diagnostics_fixture
from custom_components.velair.models import normalize_schedule_data, validate_planned_return


class ReturnTargetBoundaryTest(unittest.TestCase):
    def test_mapping_catalogues_preserve_legacy_and_typed_reference_identity(self):
        profiles = {"shared": {"key": "shared", "name": "Home", "zones": {}}}
        modes = {"shared": {"key": "shared", "name": "Home", "profile_ids": ["shared"]}}
        previous = deepcopy((profiles, modes))
        config = validate_planned_return({
            "away_mode_id": "shared", "destination_target": {"kind": "profile", "id": "shared"},
        }, modes, profiles)
        self.assertEqual(config["away_target"], {"kind": "mode", "id": "shared"})
        self.assertEqual(config["destination_target"], {"kind": "profile", "id": "shared"})
        self.assertIsNone(config["destination_mode_id"])
        self.assertEqual((profiles, modes), previous)

    def test_corrupt_episode_reference_never_replaces_valid_saved_configuration(self):
        profile = {"key": "home", "name": "Home", "zones": {}}
        config = {"away_target": {"kind": "profile", "id": "home"},
                  "destination_target": {"kind": "default"}}
        expected = validate_planned_return(config, [], [profile])
        base_episode = {"state": "away", "origin": "manual", "started_at": helpers.NOW.isoformat(),
                        "return_at": None, "away_target": {"kind": "profile", "id": "home"},
                        "destination_target": {"kind": "default"}}
        for changes in ({"away_mode_id": "home"}, {"away_target": {"kind": "profile"}},
                        {"destination_target": {"kind": "invalid"}}):
            with self.subTest(changes=changes):
                data = normalize_schedule_data({"profiles": [profile], "planned_return": config,
                                                "planned_return_episode": base_episode | changes}, [])
                self.assertEqual(data["planned_return"], expected)
                self.assertIsNone(data["planned_return_episode"])


class ReturnTargetPrivacyBoundaryTest(unittest.TestCase):
    setUp = diagnostics_fixture.RuntimeDiagnosticsTest.setUp

    def test_malformed_historical_target_payloads_cannot_export_private_values(self):
        for target in ("private_target", {"kind": "unknown", "id": "private_target"},
                       {"kind": "profile", "id": {"unsafe": "private_target"}}):
            with self.subTest(target=target):
                self.manager._history.clear()
                self.manager._handle_event(SimpleNamespace(data={
                    "domain": "velair", "event": "planned_return_changed", "transition": "departed",
                    "away_target": target,
                    "destination_target": {"kind": "default", "unsafe": "private_target"},
                }, time_fired=None))
                for redact in (True, False):
                    data = self.manager.export_snapshot(self.runtime, redact_entity_ids=redact)["diagnostics"]["history"][-1]["data"]
                    self.assertIsNone(data["away_target"])
                    self.assertEqual(data["destination_target"], {"kind": "default"})
                    self.assertNotIn("private_target", repr(data))
