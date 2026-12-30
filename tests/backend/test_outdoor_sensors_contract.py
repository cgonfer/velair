"""Outdoor sensor references in storage, portable files and WebSocket requests."""

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from custom_components.velair import api
from custom_components.velair.models import normalize_schedule_data, serialize_schedule_data


CLIMATES = ["climate.office", "climate.bedroom"]
GLOBAL = {"temperature_entity_id": "sensor.garden", "humidity_entity_id": "sensor.rh"}


def runtime_with(raw):
    return {
        "storage": SimpleNamespace(
            data=normalize_schedule_data(raw, CLIMATES),
            _climate_entities=CLIMATES,
            temperature_migration_required=False,
        ),
        "entry": SimpleNamespace(options={}, data={"climate_entities": CLIMATES}),
    }


class OutdoorPortableTest(unittest.TestCase):
    def test_existing_settings_stay_local_through_restart_and_export(self):
        runtime = runtime_with({"zones": {CLIMATES[0]: {
            "comfort": {"outdoor_temperature_entity_id": GLOBAL["temperature_entity_id"]},
            "preconditioning": {"use_global_outdoor_temperature": False},
        }}})
        export = api._build_export_payload(runtime, ["settings", "zones"])
        self.assertLess(export["model_version"], 39)
        self.assertNotIn("outdoor_sensors", export["sections"]["settings"])
        runtime["storage"].data["settings"]["outdoor_sensors"] = GLOBAL
        data = normalize_schedule_data(serialize_schedule_data(runtime["storage"].data), CLIMATES)
        zone = data["zones"][CLIMATES[0]]
        for key in ("comfort", "preconditioning"):
            self.assertNotIn("use_global_outdoor_temperature", zone[key])
        self.assertEqual(zone["comfort"]["outdoor_temperature_entity_id"], "sensor.garden")
        self.assertEqual(api._build_export_payload(runtime, ["settings"])["model_version"], 39)
        self.assertLess(api._build_export_payload(runtime, ["zones"])["model_version"], 39)

    def test_partial_and_full_exports_keep_references_and_dormant_ids(self):
        runtime = runtime_with({
            "settings": {"outdoor_sensors": GLOBAL},
            "zones": {CLIMATES[0]: {
                "comfort": {"use_global_outdoor_humidity": True,
                            "outdoor_humidity_entity_id": "sensor.previous_rh"},
                "preconditioning": {"use_global_outdoor_temperature": True,
                                    "outdoor_temperature_entity_id": "sensor.previous"},
            }},
        })
        for sections in (["settings"], ["zones"], ["zones", "settings"]):
            with self.subTest(sections=sections):
                payload = api._build_export_payload(runtime, sections)
                self.assertEqual(payload["model_version"], 39)
                imported = api._build_import_data(runtime_with(None), payload, sections)
                if "settings" in sections:
                    self.assertEqual(imported["settings"]["outdoor_sensors"], GLOBAL)
                else:
                    self.assertNotIn("settings", imported)
                if "zones" in sections:
                    zone = imported["zones"][CLIMATES[0]]
                    self.assertTrue(zone["comfort"]["use_global_outdoor_humidity"])
                    self.assertEqual(zone["comfort"]["outdoor_humidity_entity_id"], "sensor.previous_rh")
                    self.assertTrue(zone["preconditioning"]["use_global_outdoor_temperature"])
                    self.assertEqual(zone["preconditioning"]["outdoor_temperature_entity_id"], "sensor.previous")
                with self.assertRaisesRegex(ValueError, "model 39"):
                    api._build_import_data(runtime, {**payload, "model_version": 38}, sections)

    def test_member_only_reference_requires_model_39_and_is_independent(self):
        runtime = runtime_with({
            "room_groups": {"group.room": {
                "name": "Room", "members": CLIMATES, "temperature_entity_id": CLIMATES[0],
            }},
            "member_comfort": {CLIMATES[0]: {"use_global_outdoor_temperature": True}},
        })
        payload = api._build_export_payload(runtime, ["zones"])
        self.assertEqual(payload["model_version"], 39)
        imported = api._build_import_data(runtime_with(None), payload, ["zones"])
        members = imported["member_comfort"]
        self.assertTrue(members[CLIMATES[0]]["use_global_outdoor_temperature"])
        self.assertNotIn("use_global_outdoor_temperature", members[CLIMATES[1]])
        with self.assertRaisesRegex(ValueError, "model 39"):
            api._build_import_data(runtime, {**payload, "model_version": 38}, ["zones"])
        payload["sections"]["member_comfort"][CLIMATES[0]]["use_global_outdoor_humidity"] = 1
        with self.assertRaisesRegex(ValueError, "boolean"):
            api._build_import_data(runtime, payload, ["zones"])

    def test_malformed_imports_do_not_change_settings(self):
        runtime = runtime_with({"settings": {"outdoor_sensors": GLOBAL}})
        before = deepcopy(runtime["storage"].data)
        for sections in (
            {"settings": {"outdoor_sensors": {"temperature_entity_id": "climate.wrong"}}},
            {"settings": {"outdoor_sensors": {"humidity_entity_id": 1}}},
            {"settings": {"outdoor_sensors": {"unknown": "sensor.unknown"}}},
            {"zones": {CLIMATES[0]: {"comfort": {"use_global_outdoor_temperature": "false"}}}},
            {"zones": {CLIMATES[0]: {"preconditioning": {"use_global_outdoor_temperature": 1}}}},
            {"zones": {CLIMATES[0]: {"preconditioning": {"use_global_outdoor_humidity": True}}}},
        ):
            payload = {"format": api.EXPORT_FORMAT, "model_version": 39, "sections": sections}
            with self.subTest(sections=sections), self.assertRaises(ValueError):
                api._build_import_data(runtime, payload, list(sections))
        self.assertEqual(runtime["storage"].data, before)


class OutdoorWebsocketTest(unittest.IsolatedAsyncioTestCase):
    async def test_legacy_repeated_zones_and_fields_still_apply_once(self):
        data = normalize_schedule_data({"settings": {"outdoor_sensors": GLOBAL}}, CLIMATES)
        save = AsyncMock()
        scheduler = helpers.VelairScheduler(helpers.FakeHass(), data, helpers.FakeClimateManager(), save)
        self.addAsyncCleanup(scheduler.async_stop)
        await scheduler.async_apply_outdoor_sensors(
            [CLIMATES[0]] * 2, ["comfort_temperature"] * 2, expected_revision=0,
        )
        save.assert_awaited_once()
        self.assertTrue(data["zones"][CLIMATES[0]]["comfort"]["use_global_outdoor_temperature"])

    async def test_exact_assignments_replace_only_selected_pairs_and_commit_once(self):
        office, bedroom = CLIMATES
        runtime = runtime_with({
            "settings": {"outdoor_sensors": GLOBAL},
            "zones": {office: {"comfort": {
                "outdoor_temperature_entity_id": "sensor.patio",
                "outdoor_humidity_entity_id": "sensor.patio_rh",
            }}},
        })
        data = runtime["storage"].data
        hass, save = helpers.FakeHass(), AsyncMock()
        scheduler = runtime["scheduler"] = helpers.VelairScheduler(
            hass, data, helpers.FakeClimateManager(), save,
        )
        self.addAsyncCleanup(scheduler.async_stop)
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 4, "expected_revision": 0, "assignments": [
            {"zone_id": office, "field": "comfort_temperature", "replace_custom": True},
            {"zone_id": office, "field": "comfort_humidity"},
            {"zone_id": bedroom, "field": "preconditioning_temperature"},
            {"zone_id": bedroom, "field": "comfort_humidity"},
        ]}
        before = deepcopy(data)
        with patch.object(api, "_get_runtime", return_value=runtime):
            save.side_effect = OSError("disk full")
            with self.assertRaises(OSError):
                await api.ws_apply_outdoor_sensors(hass, conn, msg)
            self.assertEqual(data, before)
            save.reset_mock(side_effect=True)
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            conn.send_error.assert_not_called()
            expected = before["zones"]
            expected[office]["comfort"]["use_global_outdoor_temperature"] = True
            expected[bedroom]["comfort"]["use_global_outdoor_humidity"] = True
            expected[bedroom]["preconditioning"]["use_global_outdoor_temperature"] = True
            self.assertEqual(data["zones"], expected)
            self.assertEqual(conn.send_result.call_args.args[1]["configuration_revision"], 1)
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            self.assertEqual(conn.send_error.call_args.args[1], "revision_conflict")
            save.assert_awaited_once()

    async def test_bad_assignments_reject_entire_request(self):
        runtime = runtime_with({"settings": {"outdoor_sensors": {"temperature_entity_id": "sensor.a"}}})
        data = runtime["storage"].data
        hass, save = helpers.FakeHass(), AsyncMock()
        scheduler = runtime["scheduler"] = helpers.VelairScheduler(
            hass, data, helpers.FakeClimateManager(), save,
        )
        self.addAsyncCleanup(scheduler.async_stop)
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        pair = {"zone_id": CLIMATES[0], "field": "comfort_temperature"}
        invalid = [
            pair, {**pair, "replace_custom": True}, {**pair, "zone_id": "climate.unknown"},
            {**pair, "field": "comfort_humidity"}, {**pair, "field": "bogus"},
            {**pair, "zone_id": CLIMATES[1], "replace_custom": 1}, {}, None,
        ]
        bad_requests = [{"assignments": [pair, item]} for item in invalid] + [
            {"assignments": []}, {"assignments": None}, {"assignments": pair},
            {"assignments": [pair], "zone_ids": CLIMATES},
            {"assignments": [pair], "fields": ["comfort_temperature"]},
            {"assignments": [pair], "replace_custom": False},
        ]
        before = deepcopy(data)
        with patch.object(api, "_get_runtime", return_value=runtime):
            for options in bad_requests:
                with self.subTest(options=options):
                    conn.send_error.reset_mock()
                    await api.ws_apply_outdoor_sensors(
                        hass, conn, {"id": 1, "expected_revision": 0, **options},
                    )
                    self.assertEqual(conn.send_error.call_args.args[1], "invalid_settings")
                    self.assertEqual(data, before)
        conn.send_result.assert_not_called()
        save.assert_not_awaited()

    async def test_bulk_keeps_existing_fahrenheit_tuning(self):
        data = normalize_schedule_data({"settings": {"outdoor_sensors": GLOBAL}}, CLIMATES)
        manager = helpers.FakeClimateManager()
        manager.temperature_unit = lambda _: "°F"
        scheduler = helpers.VelairScheduler(helpers.FakeHass(), data, manager, AsyncMock())
        self.addAsyncCleanup(scheduler.async_stop)
        zone = data["zones"][CLIMATES[0]]
        zone["preconditioning"]["fallback_minutes_per_degree"] = 0.6
        original = deepcopy(zone["preconditioning"])
        await scheduler.async_apply_outdoor_sensors(
            CLIMATES[:1], ["preconditioning_temperature"], expected_revision=0,
        )
        self.assertEqual(zone["preconditioning"], {**original, "use_global_outdoor_temperature": True})

    async def test_bulk_preconditioning_keeps_accepted_start_context_across_reload(self):
        data = normalize_schedule_data({"settings": {"outdoor_sensors": GLOBAL}}, CLIMATES)
        entity = CLIMATES[0]
        data["zones"][entity]["preconditioning"]["enabled"] = True
        hass, manager = helpers.FakeHass(), helpers.FakeClimateManager()
        scheduler = helpers.VelairScheduler(hass, data, manager, AsyncMock())
        self.addAsyncCleanup(scheduler.async_stop)
        await scheduler.async_apply_outdoor_sensors(
            [entity], ["preconditioning_temperature"], expected_revision=0,
        )
        saved = normalize_schedule_data(serialize_schedule_data(data), CLIMATES)
        restored = helpers.VelairScheduler(hass, saved, manager, AsyncMock())
        self.addAsyncCleanup(restored.async_stop)
        self.assertEqual(scheduler._compute_dependency_context(entity), restored._compute_dependency_context(entity))
        self.assertEqual(scheduler._compute_completion_context(entity), restored._compute_completion_context(entity))

    async def test_real_bulk_response_keeps_local_ids_and_global_flags(self):
        runtime = runtime_with({
            "settings": {"outdoor_sensors": GLOBAL},
            "zones": {CLIMATES[0]: {
                "comfort": {"outdoor_temperature_entity_id": "sensor.patio"},
                "preconditioning": {"outdoor_temperature_entity_id": "sensor.patio"},
            }},
        })
        hass, save = helpers.FakeHass(), AsyncMock()
        scheduler = runtime["scheduler"] = helpers.VelairScheduler(
            hass, runtime["storage"].data, helpers.FakeClimateManager(), save,
        )
        self.addAsyncCleanup(scheduler.async_stop)
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 8, "zone_ids": CLIMATES[:1], "replace_custom": True,
               "fields": ["comfort_temperature", "preconditioning_temperature"],
               "expected_revision": 0}
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            conn.send_error.assert_not_called()
            response = conn.send_result.call_args.args[1]
            self.assertEqual(response["configuration_revision"], 1)
            self.assertEqual(response["settings"]["outdoor_sensors"], GLOBAL)
            for config in (response["comfort_settings"][CLIMATES[0]],
                           response["zones"][CLIMATES[0]]["preconditioning"]):
                self.assertTrue(config["use_global_outdoor_temperature"])
                self.assertEqual(config["outdoor_temperature_entity_id"], "sensor.patio")
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            self.assertEqual(conn.send_error.call_args.args[1], "revision_conflict")
            save.assert_awaited_once()

    async def test_dispatch_and_mutation_guards(self):
        runtime = runtime_with(None)
        scheduler = runtime["scheduler"] = SimpleNamespace(
            async_update_settings=AsyncMock(), async_apply_outdoor_sensors=AsyncMock(),
        )
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        hass = helpers.FakeHass()
        msg = {"id": 3, "zone_ids": CLIMATES, "fields": ["comfort_temperature"],
               "expected_revision": 8}
        with patch.object(api, "_get_runtime", return_value=runtime), patch.object(
            api, "_build_schedule_response", return_value={"configuration_revision": 9}
        ):
            await api.ws_update_settings(hass, conn, {"id": 1, "outdoor_sensors": GLOBAL})
            scheduler.async_update_settings.assert_awaited_once_with({"outdoor_sensors": GLOBAL})
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            scheduler.async_apply_outdoor_sensors.assert_awaited_once_with(
                zone_ids=CLIMATES, fields=["comfort_temperature"], expected_revision=8,
                replace_custom=False,
            )
            conn.send_result.assert_called_with(3, {"configuration_revision": 9})
            scheduler.async_apply_outdoor_sensors.side_effect = ValueError("Invalid selection")
            await api.ws_apply_outdoor_sensors(hass, conn, {**msg, "replace_custom": True})
            conn.send_error.assert_called_with(3, "invalid_settings", "Invalid selection")
            self.assertTrue(scheduler.async_apply_outdoor_sensors.await_args.kwargs["replace_custom"])
            runtime["storage"].temperature_migration_required = True
            await api.ws_apply_outdoor_sensors(hass, conn, msg)
            self.assertEqual(conn.send_error.call_args.args[1], "temperature_migration_required")
            self.assertEqual(scheduler.async_apply_outdoor_sensors.await_count, 2)
