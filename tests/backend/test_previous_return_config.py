"""Persistence and portability of the arrival-only previous setup."""

from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from custom_components.velair import api
from custom_components.velair.models import (
    normalize_schedule_data,
    serialize_schedule_data,
    validate_planned_return,
)


class PreviousReturnConfigTest(unittest.TestCase):
    def test_explicit_previous_is_distinct_from_ids_and_default(self):
        previous = validate_planned_return({"destination_target": {"kind": "previous"}}, [])
        self.assertIsNone(previous["destination_mode_id"])
        self.assertEqual(previous["away_target"], {"kind": "default"})
        self.assertEqual(validate_planned_return(previous, []), previous)
        legacy = validate_planned_return({"destination_mode_id": "previous"}, ["previous"])
        self.assertEqual(legacy["destination_target"], {"kind": "mode", "id": "previous"})
        profile = {"kind": "profile", "id": "previous"}
        self.assertEqual(
            validate_planned_return({"destination_target": profile}, [], ["previous"])["destination_target"],
            profile,
        )
        for invalid in (
            {"away_target": {"kind": "previous"}},
            {"destination_target": {"kind": "previous", "id": "previous"}},
            {"destination_target": {"kind": "previous"}, "destination_mode_id": "default"},
            {"destination_target": {"kind": "previous"}, "destination_mode_id": "previous"},
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                validate_planned_return(invalid, ["previous"])

    def test_storage_roundtrip_preserves_origin_and_zone_exceptions(self):
        destination = {"kind": "previous"}
        selection = {
            "base_mode_id": None,
            "base_profile_ids": ["winter"],
            "zone_profile_overrides": {"climate.room": None},
        }
        config = validate_planned_return({
            "enabled": True, "occupancy_entity_ids": ["zone.home"],
            "destination_target": destination,
        }, [])
        for origin in ("manual", "automatic"):
            episode = {
                "origin": origin, "state": "away", "started_at": helpers.NOW.isoformat(),
                "return_at": "2026-05-22T18:00:00+00:00", "away_target": {"kind": "default"},
                "destination_target": destination, "previous_selection": selection,
            }
            data = normalize_schedule_data({
                "profiles": [{"key": "winter", "name": "Winter", "zones": {}}],
                "planned_return": config, "planned_return_episode": episode,
            }, ["climate.room"])
            restored = normalize_schedule_data(serialize_schedule_data(data), ["climate.room"])
            self.assertEqual(restored["planned_return"], config)
            saved = restored["planned_return_episode"]
            self.assertEqual(saved["origin"], origin)
            self.assertEqual(saved["previous_selection"], selection)
            self.assertEqual(saved["destination_target"], destination)
            self.assertIsNone(saved["destination_mode_id"])

    def test_only_exporting_previous_destination_requires_model_36(self):
        config = {
            "enabled": True, "occupancy_entity_ids": ["zone.home"],
            "destination_target": {"kind": "previous"},
        }
        data = normalize_schedule_data({"planned_return": config}, ["climate.room"])
        runtime = {"storage": SimpleNamespace(data=data), "entry": SimpleNamespace(options={}, data={})}
        data["zones"]["climate.room"]["target_temp_step_alignment"] = "zero"
        self.assertEqual(api._build_export_payload(runtime, ["settings"])["model_version"], 33)
        self.assertEqual(api._build_export_payload(runtime, ["zones"])["model_version"], 35)
        self.assertEqual(api._build_export_payload(runtime, ["zones", "planned_return"])["model_version"], 36)
        payload = api._build_export_payload(runtime, ["planned_return"])
        self.assertEqual(payload["model_version"], 36)
        self.assertEqual(set(payload["sections"]), {"planned_return"})
        imported = api._build_import_data(runtime, payload, ["planned_return"])
        self.assertEqual(imported["planned_return"], data["planned_return"] | {"enabled": False})
        with self.assertRaisesRegex(ValueError, "model 36"):
            api._build_import_data(runtime, payload | {"model_version": 35}, ["planned_return"])


class PreviousReturnWebsocketTest(unittest.IsolatedAsyncioTestCase):
    async def test_previous_away_cannot_reach_the_scheduler(self):
        scheduler = SimpleNamespace(async_update_planned_return=AsyncMock())
        runtime = {"scheduler": scheduler, "storage": SimpleNamespace(data={}, temperature_migration_required=False)}
        connection = SimpleNamespace(user=SimpleNamespace(is_admin=True), send_error=Mock(), send_result=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_update_planned_return(None, connection, {
                "id": 1, "planned_return": {"away_target": {"kind": "previous"}},
            })
        scheduler.async_update_planned_return.assert_not_awaited()
        self.assertEqual(connection.send_error.call_args.args[1], "invalid_planned_return")
