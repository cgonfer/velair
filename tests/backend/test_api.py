"""WebSocket API serialization tests."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
import importlib
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
import voluptuous as vol

from custom_components.velair.external_execution.models import ExternalScheduleRequiredError


api_module = importlib.import_module("custom_components.velair.api")


class ZonePauseApiTest(unittest.IsolatedAsyncioTestCase):
    async def test_targeted_release_forwards_the_snapshot_and_reports_conflict(self):
        scheduler = SimpleNamespace(async_resume_zone=AsyncMock())
        runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        pause = {"started_at": "2026-10-10T11:00:00Z", "action": "turn_off_once"}
        message = {"id": 4, "entity_id": "group.office", "expected_pause": pause}
        with patch.object(api_module, "_get_runtime", return_value=runtime), \
                patch.object(api_module, "_build_schedule_response", return_value={"zones": {}}) as build:
            await api_module.ws_resume_zone_pause(helpers.FakeHass(), connection, message)
            scheduler.async_resume_zone.assert_awaited_once_with("group.office", expected_pause=pause)
            connection.send_result.assert_called_once_with(4, {"zones": {}})
            scheduler.async_resume_zone.side_effect = ValueError("pause changed")
            await api_module.ws_resume_zone_pause(helpers.FakeHass(), connection, message)
            connection.send_error.assert_called_once_with(4, "invalid_pause", "pause changed")
            build.assert_called_once_with(runtime)
            runtime["operation_active"] = True
            await api_module.ws_resume_zone_pause(helpers.FakeHass(), connection, message)
            self.assertEqual(2, scheduler.async_resume_zone.await_count)
            self.assertEqual("operation_in_progress", connection.send_error.call_args.args[1])


class ManualAdjustmentApiSchemaTest(unittest.TestCase):
    def test_enter_manual_adjustment_ws_rejects_legacy_session_fields(self) -> None:
        schema = vol.Schema(
            api_module.ENTER_MANUAL_ADJUSTMENT_WS_SCHEMA,
            extra=vol.PREVENT_EXTRA,
        )
        self.assertEqual(
            {
                "type": "velair/enter_manual_adjustment",
                "entity_id": "climate.salon",
            },
            schema({
                "type": "velair/enter_manual_adjustment",
                "entity_id": "climate.salon",
            }),
        )
        for legacy_field, value in (("policy", "for_duration"), ("duration_minutes", 45)):
            with self.subTest(field=legacy_field):
                with self.assertRaises(vol.Invalid):
                    schema({
                        "type": "velair/enter_manual_adjustment",
                        "entity_id": "climate.salon",
                        legacy_field: value,
                    })


class TargetTemperatureStepApiTest(unittest.IsolatedAsyncioTestCase):
    async def test_update_persists_zone_fallback_and_returns_schedule(self) -> None:
        scheduler = SimpleNamespace(
            async_update_zone_target_temp_step_override=AsyncMock(return_value=0.5)
        )
        runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None,
            "operation_recovery": None,
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        original_get_runtime = api_module._get_runtime
        original_build_response = api_module._build_schedule_response
        api_module._get_runtime = lambda _hass: runtime
        api_module._build_schedule_response = lambda _runtime: {"updated": True}
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        self.addCleanup(
            setattr, api_module, "_build_schedule_response", original_build_response
        )

        await api_module.ws_update_zone_target_temp_step(
            SimpleNamespace(),
            connection,
            {
                "id": 1,
                "type": "velair/update_zone_target_temp_step",
                "entity_id": "climate.salon",
                "target_temp_step": 0.5,
            },
        )

        scheduler.async_update_zone_target_temp_step_override.assert_awaited_once_with(
            "climate.salon", 0.5
        )
        connection.send_result.assert_called_once_with(1, {"updated": True})
        connection.send_error.assert_not_called()

    async def test_update_reports_validation_error(self) -> None:
        scheduler = SimpleNamespace(
            async_update_zone_target_temp_step_override=AsyncMock(
                side_effect=ValueError("invalid step")
            )
        )
        runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None,
            "operation_recovery": None,
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)

        await api_module.ws_update_zone_target_temp_step(
            SimpleNamespace(),
            connection,
            {
                "id": 2,
                "type": "velair/update_zone_target_temp_step",
                "entity_id": "climate.salon",
                "target_temp_step": 40,
            },
        )

        connection.send_error.assert_called_once_with(
            2, "invalid_target_temp_step", "invalid step"
        )
        connection.send_result.assert_not_called()


class ExternalExecutionApiTest(unittest.IsolatedAsyncioTestCase):
    async def test_schedule_required_uses_specific_websocket_error_code(self) -> None:
        scheduler = SimpleNamespace(
            async_set_zone_execution=AsyncMock(
                side_effect=ExternalScheduleRequiredError(
                    "External schedules require at least one temperature block"
                )
            )
        )
        runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None,
            "operation_recovery": None,
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)

        await api_module.ws_set_zone_execution(
            SimpleNamespace(),
            connection,
            {
                "id": 1,
                "type": "velair/set_zone_execution",
                "entity_id": "climate.salon",
                "provider": "ramses_cc",
            },
        )

        connection.send_error.assert_called_once_with(
            1,
            "external_schedule_required",
            "External schedules require at least one temperature block",
        )
        connection.send_result.assert_not_called()

    async def test_other_validation_errors_keep_generic_websocket_code(self) -> None:
        scheduler = SimpleNamespace(
            async_set_zone_execution=AsyncMock(side_effect=ValueError("invalid schedule"))
        )
        runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None,
            "operation_recovery": None,
        }
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)

        await api_module.ws_set_zone_execution(
            SimpleNamespace(),
            connection,
            {
                "id": 2,
                "type": "velair/set_zone_execution",
                "entity_id": "climate.salon",
                "provider": "ramses_cc",
            },
        )

        connection.send_error.assert_called_once_with(
            2, "invalid_external_execution", "invalid schedule"
        )


class ClimateProfileApiTest(unittest.IsolatedAsyncioTestCase):
    """Verify the WebSocket boundary for profile lifecycle operations."""

    def setUp(self) -> None:
        self.scheduler = SimpleNamespace(
            async_set_profile=AsyncMock(return_value="away"),
            async_delete_profile=AsyncMock(),
            async_activate_profile=AsyncMock(),
            async_set_velair_mode=AsyncMock(return_value="away-mode"),
            async_delete_velair_mode=AsyncMock(),
            async_select_velair_mode=AsyncMock(),
            async_clear_velair_mode=AsyncMock(),
            async_deactivate_profile=AsyncMock(),
        )
        self.runtime = {
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None,
            "operation_recovery": None,
        }
        self.connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        original_get_runtime = api_module._get_runtime
        original_build_response = api_module._build_schedule_response
        api_module._get_runtime = lambda _hass: self.runtime
        api_module._build_schedule_response = lambda _runtime: {"profiles": []}
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        self.addCleanup(
            setattr,
            api_module,
            "_build_schedule_response",
            original_build_response,
        )

    async def test_profile_handlers_forward_payloads_and_return_schedule_state(self) -> None:
        await api_module.ws_set_profile(
            SimpleNamespace(),
            self.connection,
            {"id": 1, "type": "velair/set_profile", "profile": {"name": "Away"}},
        )
        self.scheduler.async_set_profile.assert_awaited_once_with({"name": "Away"})
        self.connection.send_result.assert_called_with(
            1,
            {"profiles": [], "profile_id": "away"},
        )

        await api_module.ws_activate_profile(
            SimpleNamespace(),
            self.connection,
            {"id": 2, "type": "velair/activate_profile"},
        )
        self.scheduler.async_activate_profile.assert_awaited_once_with(
            None, source="panel"
        )
        self.connection.send_result.assert_called_with(2, {"profiles": []})

        await api_module.ws_delete_profile(
            SimpleNamespace(),
            self.connection,
            {"id": 3, "type": "velair/delete_profile", "key": "away"},
        )
        self.scheduler.async_delete_profile.assert_awaited_once_with("away")
        self.connection.send_result.assert_called_with(3, {"profiles": []})
        self.connection.send_error.assert_not_called()

    async def test_mode_handlers_forward_and_validate(self) -> None:
        mode = {"name": "Away", "profile_ids": ["away"]}
        await api_module.ws_set_mode(
            SimpleNamespace(),
            self.connection,
            {
                "id": 8,
                "type": "velair/set_mode",
                "mode": mode,
            },
        )
        self.scheduler.async_set_velair_mode.assert_awaited_once_with(mode)
        self.connection.send_result.assert_called_with(
            8, {"profiles": [], "mode_id": "away-mode"}
        )

        await api_module.ws_delete_mode(
            SimpleNamespace(),
            self.connection,
            {
                "id": 9,
                "type": "velair/delete_mode",
                "key": "away-mode",
            },
        )
        self.scheduler.async_delete_velair_mode.assert_awaited_once_with("away-mode")

        self.scheduler.async_delete_velair_mode.side_effect = ValueError("bad mode")
        await api_module.ws_delete_mode(
            SimpleNamespace(),
            self.connection,
            {"id": 10, "type": "velair/delete_mode", "key": "bad"},
        )
        self.connection.send_error.assert_called_with(
            10, "invalid_mode", "bad mode"
        )

    async def test_panel_mode_selection_uses_structured_stable_values(self) -> None:
        selections = (
            ({"kind": "custom", "key": " away-mode "}, 11),
            ({"kind": "manual"}, 12),
            ({"kind": "default"}, 13),
        )
        for selection, message_id in selections:
            await api_module.ws_select_mode(
                SimpleNamespace(),
                self.connection,
                {
                    "id": message_id,
                    "type": "velair/select_mode",
                    "selection": selection,
                },
            )

        self.scheduler.async_select_velair_mode.assert_awaited_once_with(
            "away-mode", source="panel"
        )
        self.scheduler.async_clear_velair_mode.assert_awaited_once_with()
        self.scheduler.async_deactivate_profile.assert_awaited_once_with(
            source="panel"
        )
        self.connection.send_result.assert_called_with(13, {"profiles": []})

    async def test_panel_mode_selection_rejects_invalid_shapes(self) -> None:
        for message_id, selection in (
            (14, {"kind": "custom"}),
            (15, {"kind": "manual", "key": "unexpected"}),
        ):
            await api_module.ws_select_mode(
                SimpleNamespace(),
                self.connection,
                {
                    "id": message_id,
                    "type": "velair/select_mode",
                    "selection": selection,
                },
            )
            self.assertEqual(
                self.connection.send_error.call_args.args[:2],
                (message_id, "invalid_mode"),
            )

    async def test_profile_handlers_map_validation_and_migration_errors(self) -> None:
        self.scheduler.async_activate_profile.side_effect = ValueError("unknown")
        await api_module.ws_activate_profile(
            SimpleNamespace(),
            self.connection,
            {
                "id": 4,
                "type": "velair/activate_profile",
                "profile_id": "missing",
            },
        )
        self.connection.send_error.assert_called_once_with(
            4,
            "invalid_profile",
            "unknown",
        )

        self.connection.send_error.reset_mock()
        self.runtime["storage"].temperature_migration_required = True
        await api_module.ws_set_profile(
            SimpleNamespace(),
            self.connection,
            {"id": 5, "type": "velair/set_profile", "profile": {"name": "Away"}},
        )
        self.connection.send_error.assert_called_once_with(
            5,
            "temperature_migration_required",
            "The Velair scheduler is stopped until the existing temperature unit is confirmed",
        )
        self.scheduler.async_set_profile.assert_not_awaited()

        self.connection.send_error.reset_mock()
        self.runtime["storage"].temperature_migration_required = False
        self.scheduler.async_set_profile.side_effect = ValueError("invalid profile data")
        await api_module.ws_set_profile(
            SimpleNamespace(),
            self.connection,
            {"id": 6, "type": "velair/set_profile", "profile": {"name": "Away"}},
        )
        self.connection.send_error.assert_called_once_with(
            6,
            "invalid_profile",
            "invalid profile data",
        )

    async def test_subscription_immediately_sends_current_operation_snapshot(self) -> None:
        operation = {
            "id": "operation-1",
            "kind": "mode_change",
            "state": "running",
            "target_id": "away-mode",
            "completed": 1,
            "total": 2,
            "current_entity_id": "climate.salon",
            "failed_entity_ids": [],
            "deferred_entity_ids": [],
            "started_at": "2026-05-19T18:00:00+00:00",
            "finished_at": None,
            "error_code": None,
            "error_message": None,
        }
        connection = SimpleNamespace(
            subscriptions={},
            send_result=Mock(),
            send_message=Mock(),
        )
        original_connect = api_module.async_dispatcher_connect
        original_build_response = api_module._build_schedule_response
        api_module.async_dispatcher_connect = (
            lambda _hass, _signal, _callback: (lambda: None)
        )
        api_module._build_schedule_response = (
            lambda _runtime: {"operation_status": operation}
        )
        self.addCleanup(
            setattr,
            api_module,
            "async_dispatcher_connect",
            original_connect,
        )
        self.addCleanup(
            setattr,
            api_module,
            "_build_schedule_response",
            original_build_response,
        )

        await api_module.ws_subscribe_updates(
            SimpleNamespace(),
            connection,
            {"id": 7, "type": "velair/subscribe_updates"},
        )

        connection.send_result.assert_called_once_with(7)
        connection.send_message.assert_called_once_with(
            {
                "id": 7,
                "event": {
                    "loaded": True,
                    "schedule": {"operation_status": operation},
                },
            }
        )


class SharedDemandLiveApiTest(unittest.TestCase):
    def test_stream_uses_committed_snapshots_and_survives_unload_reload(self):
        snapshots = {"boiler": {"zones": {"climate.room": {"temperature": 20}}}}
        controller = SimpleNamespace(get_live_statuses=Mock(return_value=snapshots))
        runtime = {"shared_demand": controller}
        callbacks = []
        unsubscribe = Mock()
        connection = SimpleNamespace(subscriptions={}, send_result=Mock(), send_message=Mock())
        order = []
        connection.send_result.side_effect = lambda *_: order.append("result")
        connection.send_message.side_effect = lambda *_: order.append("event")
        with patch.object(api_module, "_get_runtime", side_effect=lambda _: runtime), patch.object(
            api_module, "async_dispatcher_connect", side_effect=lambda _h, _s, cb: callbacks.append(cb) or unsubscribe
        ):
            api_module.ws_subscribe_shared_demand(SimpleNamespace(), connection, {"id": 1})
            self.assertEqual(order, ["result", "event"])
            self.assertEqual(connection.send_message.call_args.args[0]["event"],
                             {"loaded": True, "shared_demand": snapshots})
            runtime = None
            callbacks[0]()
            self.assertEqual(connection.send_message.call_args.args[0]["event"], {"loaded": False})
            runtime = {"shared_demand": controller}
            snapshots["boiler"]["zones"]["climate.room"]["temperature"] = 20.2
            callbacks[0]()
            self.assertEqual(connection.send_message.call_args.args[0]["event"]["shared_demand"], snapshots)
            connection.subscriptions[1]()
            unsubscribe.assert_called_once()
        self.assertEqual(controller.get_live_statuses.call_count, 2)

    def test_subscription_accepts_missing_runtime_and_reports_unloaded(self):
        connection = SimpleNamespace(subscriptions={}, send_result=Mock(), send_message=Mock())
        with patch.object(api_module, "_get_runtime", return_value=None), patch.object(
            api_module, "async_dispatcher_connect", return_value=lambda: None
        ):
            api_module.ws_subscribe_shared_demand(SimpleNamespace(), connection, {"id": 1})
        connection.send_result.assert_called_once_with(1)
        self.assertEqual(connection.send_message.call_args.args[0]["event"], {"loaded": False})


class DiagnosticsApiTest(unittest.IsolatedAsyncioTestCase):
    """Verify diagnostics read, policy and subscription WebSocket boundaries."""

    def setUp(self) -> None:
        self.snapshot = {"overall": {"status": "ok"}, "history": []}
        self.manager = SimpleNamespace(
            snapshot=Mock(return_value=self.snapshot),
            cached_snapshot=Mock(return_value=self.snapshot),
            export_snapshot=Mock(return_value={"diagnostics": self.snapshot}),
            async_update_history_categories=AsyncMock(),
            async_clear_history=Mock(),
        )
        self.runtime = {"diagnostics": self.manager}
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: self.runtime
        self.addCleanup(
            setattr, api_module, "_get_runtime", original_get_runtime
        )

    async def test_get_export_update_and_clear(self) -> None:
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        api_module.ws_get_diagnostics(
            SimpleNamespace(), connection, {"id": 1, "type": "velair/get_diagnostics"}
        )
        api_module.ws_export_diagnostics(
            SimpleNamespace(), connection, {"id": 2, "type": "velair/export_diagnostics"}
        )
        await api_module.ws_update_diagnostics_history(
            SimpleNamespace(),
            connection,
            {
                "id": 3,
                "type": "velair/update_diagnostics_history",
                "enabled_categories": ["control", "delivery"],
            },
        )
        api_module.ws_clear_diagnostics_history(
            SimpleNamespace(),
            connection,
            {"id": 4, "type": "velair/clear_diagnostics_history"},
        )

        self.manager.async_update_history_categories.assert_awaited_once_with(
            ["control", "delivery"]
        )
        self.manager.async_clear_history.assert_called_once_with()
        self.manager.export_snapshot.assert_called_once_with(
            self.runtime,
            redact_entity_ids=True,
        )
        self.assertEqual(4, connection.send_result.call_count)
        self.assertEqual(
            set(api_module.DIAGNOSTIC_HISTORY_CATEGORIES),
            {
                "control",
                "room_assist",
                "preconditioning",
                "planned_return",
                "comfort",
                "delivery",
                "availability",
            },
        )

    def test_export_can_keep_entity_ids_by_explicit_request(self) -> None:
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        api_module.ws_export_diagnostics(
            SimpleNamespace(),
            connection,
            {
                "id": 5,
                "type": "velair/export_diagnostics",
                "redact_entity_ids": False,
            },
        )

        self.manager.export_snapshot.assert_called_once_with(
            self.runtime,
            redact_entity_ids=False,
        )
        connection.send_result.assert_called_once_with(
            5,
            {"diagnostics": self.snapshot},
        )

    def test_multiple_subscribers_receive_cached_current_snapshot(self) -> None:
        callbacks = []
        original_connect = api_module.async_dispatcher_connect
        api_module.async_dispatcher_connect = (
            lambda _hass, _signal, callback: callbacks.append(callback)
            or (lambda: None)
        )
        self.addCleanup(
            setattr,
            api_module,
            "async_dispatcher_connect",
            original_connect,
        )
        connections = [
            SimpleNamespace(
                subscriptions={}, send_result=Mock(), send_message=Mock()
            )
            for _ in range(2)
        ]
        for index, connection in enumerate(connections, start=1):
            api_module.ws_subscribe_diagnostics(
                SimpleNamespace(),
                connection,
                {"id": index, "type": "velair/subscribe_diagnostics"},
            )

        self.assertEqual(2, len(callbacks))
        self.assertEqual(2, self.manager.snapshot.call_count)
        self.manager.cached_snapshot.assert_not_called()
        for connection in connections:
            connection.send_message.assert_called_once()

        for callback in callbacks:
            callback()
        self.assertEqual(2, self.manager.cached_snapshot.call_count)

    def test_get_and_initial_subscription_each_read_a_fresh_snapshot(self) -> None:
        self.manager.snapshot.side_effect = [
            {"revision": "get"},
            {"revision": "subscribe"},
        ]
        callbacks = []
        original_connect = api_module.async_dispatcher_connect
        api_module.async_dispatcher_connect = (
            lambda _hass, _signal, callback: callbacks.append(callback)
            or (lambda: None)
        )
        self.addCleanup(
            setattr,
            api_module,
            "async_dispatcher_connect",
            original_connect,
        )
        get_connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        subscribe_connection = SimpleNamespace(
            subscriptions={}, send_result=Mock(), send_message=Mock()
        )

        api_module.ws_get_diagnostics(
            SimpleNamespace(),
            get_connection,
            {"id": 1, "type": "velair/get_diagnostics"},
        )
        api_module.ws_subscribe_diagnostics(
            SimpleNamespace(),
            subscribe_connection,
            {"id": 2, "type": "velair/subscribe_diagnostics"},
        )

        get_connection.send_result.assert_called_once_with(1, {"revision": "get"})
        message = subscribe_connection.send_message.call_args.args[0]
        self.assertEqual("subscribe", message["event"]["diagnostics"]["revision"])
        self.assertEqual(2, self.manager.snapshot.call_count)
        self.manager.cached_snapshot.assert_not_called()


class ClimateProfileImportValidationTest(unittest.TestCase):
    """Reject malformed profiles before portable temperature conversion."""

    def test_only_profiles_with_initial_shutdown_need_model_40(self):
        data = helpers.normalize_schedule_data(None, ["climate.salon"])
        runtime = {
            "storage": SimpleNamespace(data=data, effective_temperature_unit=api_module.CELSIUS),
            "entry": SimpleNamespace(options={}, data={"climate_entities": ["climate.salon"]}),
        }
        zone = {"behavior": "pause", "action": "turn_off"}
        data["profiles"] = [{"key": "away", "name": "Away", "zones": {"climate.salon": zone}}]
        self.assertLess(api_module._build_export_payload(runtime, ["profiles"])["model_version"], 40)
        zone["action"] = "turn_off_once"
        self.assertLess(api_module._build_export_payload(runtime, ["zones"])["model_version"], 40)
        payload = api_module._build_export_payload(runtime, ["profiles"])
        self.assertEqual(payload["model_version"], 40)
        restored = api_module._build_import_data(runtime, payload, ["profiles"])
        self.assertEqual(restored["profiles"][0]["zones"]["climate.salon"], zone)
        payload["model_version"] = 39
        with self.assertRaisesRegex(ValueError, "model 40"):
            api_module._build_import_data(runtime, payload, ["profiles"])

    def test_import_rejects_duplicate_keys_and_null_temperatures(self) -> None:
        data = helpers.normalize_schedule_data(None, ["climate.salon"])
        runtime = {
            "storage": SimpleNamespace(
                data=data,
                effective_temperature_unit=api_module.CELSIUS,
            )
        }
        schedule = {weekday: [] for weekday in api_module.WEEKDAYS}
        schedule["tuesday"] = [
            {
                "start": "17:00",
                "action": "set_temperature",
                "temperature": 18,
                "hvac_mode": "heat",
            }
        ]
        profile = {
            "key": "away",
            "name": "Away",
            "zones": {
                "climate.salon": {
                    "behavior": "schedule",
                    "schedule": schedule,
                }
            },
        }

        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": api_module.EXPORT_MODEL_VERSION,
            "temperature_unit": api_module.CELSIUS,
            "sections": {"profiles": [profile, deepcopy(profile)]},
        }
        with self.assertRaisesRegex(ValueError, "Duplicate climate profile key"):
            api_module._build_import_data(runtime, payload, ["profiles"])

        payload["sections"]["profiles"] = [profile]
        profile["zones"]["climate.salon"]["schedule"]["tuesday"][0][
            "temperature"
        ] = None
        with self.assertRaisesRegex(ValueError, "finite number"):
            api_module._build_import_data(runtime, payload, ["profiles"])


class ResetDataOrderingTest(unittest.IsolatedAsyncioTestCase):
    """Verify reset publishes no side effects before durable storage."""

    async def test_successful_reset_clears_runtime_diagnostics_evidence(self) -> None:
        storage = SimpleNamespace(
            temperature_migration_required=False,
            effective_temperature_unit=api_module.CELSIUS,
            async_reset_to_defaults=AsyncMock(),
        )
        scheduler = SimpleNamespace(
            async_prepare_data_reset=AsyncMock(),
            async_restore_room_sensor_assist_after_temperature_operation=AsyncMock(),
            handle_temperature_unit_change=Mock(),
            async_start=AsyncMock(),
            set_temperature_migration_blocked=Mock(),
        )
        diagnostics = SimpleNamespace(async_reset_runtime_evidence=Mock())
        entry = SimpleNamespace(
            entry_id="entry",
            options={"apply_active_schedule_on_startup": True},
        )
        runtime = {
            "diagnostics": diagnostics,
            "entry": entry,
            "scheduler": scheduler,
            "storage": storage,
            "operation_active": None,
            "operation_recovery": None,
        }
        original_get_runtime = api_module._get_runtime
        original_build_response = api_module._build_schedule_response
        original_dismiss = api_module.async_dismiss_temperature_migration_notification
        api_module._get_runtime = lambda _hass: runtime
        api_module._build_schedule_response = lambda _runtime: {"ok": True}
        api_module.async_dismiss_temperature_migration_notification = AsyncMock()
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        self.addCleanup(
            setattr, api_module, "_build_schedule_response", original_build_response
        )
        self.addCleanup(
            setattr,
            api_module,
            "async_dismiss_temperature_migration_notification",
            original_dismiss,
        )
        hass = SimpleNamespace(
            config_entries=SimpleNamespace(async_update_entry=Mock())
        )
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        await api_module.ws_reset_data(
            hass,
            connection,
            {"id": 1, "type": "velair/reset_data", "confirmation": "reset"},
        )

        diagnostics.async_reset_runtime_evidence.assert_called_once_with()
        scheduler.async_start.assert_awaited_once_with(apply_current_schedule=False)
        connection.send_result.assert_called_once_with(1, {"ok": True})
        connection.send_error.assert_not_called()

    async def test_failed_store_does_not_change_options_or_clear_runtime(self) -> None:
        storage = SimpleNamespace(
            temperature_migration_required=False,
            async_reset_to_defaults=AsyncMock(side_effect=OSError("storage unavailable")),
        )
        scheduler = SimpleNamespace(async_prepare_data_reset=AsyncMock())
        entry = SimpleNamespace(options={"apply_active_schedule_on_startup": True})
        runtime = {"entry": entry, "scheduler": scheduler, "storage": storage}
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        update_entry = Mock()
        hass = SimpleNamespace(config_entries=SimpleNamespace(async_update_entry=update_entry))

        with self.assertRaisesRegex(OSError, "storage unavailable"):
            await api_module.ws_reset_data(
                hass,
                SimpleNamespace(),
                {"id": 1, "type": "velair/reset_data", "confirmation": "reset"},
            )

        storage.async_reset_to_defaults.assert_awaited_once_with()
        update_entry.assert_not_called()
        scheduler.async_prepare_data_reset.assert_not_awaited()

    async def test_post_persist_reset_failure_stays_blocked_and_visible(self) -> None:
        storage = SimpleNamespace(
            temperature_migration_required=False,
            effective_temperature_unit=api_module.CELSIUS,
            async_reset_to_defaults=AsyncMock(),
        )
        scheduler = SimpleNamespace(
            async_prepare_data_reset=AsyncMock(),
            set_temperature_migration_blocked=Mock(),
        )
        entry = SimpleNamespace(options={})
        diagnostics = SimpleNamespace(async_runtime_changed=Mock())
        runtime = {
            "diagnostics": diagnostics,
            "entry": entry,
            "scheduler": scheduler,
            "storage": storage,
            "operation_active": None,
            "operation_recovery": None,
        }
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        update_entry = Mock(side_effect=RuntimeError("options unavailable"))
        hass = SimpleNamespace(config_entries=SimpleNamespace(async_update_entry=update_entry))
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        await api_module.ws_reset_data(
            hass,
            connection,
            {"id": 2, "type": "velair/reset_data", "confirmation": "reset"},
        )

        storage.async_reset_to_defaults.assert_awaited_once_with()
        scheduler.async_prepare_data_reset.assert_not_awaited()
        self.assertIsNone(runtime["operation_active"])
        self.assertEqual(runtime["operation_recovery"]["operation"], "data_reset")
        scheduler.set_temperature_migration_blocked.assert_called_with(True)
        diagnostics.async_runtime_changed.assert_called_once_with()
        connection.send_result.assert_not_called()
        self.assertEqual(
            connection.send_error.call_args.args[1], "operation_recovery_required"
        )


class PortableImportRecoveryTest(unittest.IsolatedAsyncioTestCase):
    """A committed import failure must not look like an atomic rejection."""

    async def test_failure_after_commit_keeps_recovery_block_while_rejection_releases_it(self):
        for committed in (False, True):
            with self.subTest(committed=committed):
                error = RuntimeError("profile completion unavailable")
                if committed:
                    error.velair_import_persisted = True
                scheduler = SimpleNamespace(
                    async_replace_portable_data=AsyncMock(side_effect=error),
                    set_temperature_migration_blocked=Mock(),
                    async_start=AsyncMock(),
                )
                runtime = {
                    "scheduler": scheduler,
                    "storage": SimpleNamespace(temperature_migration_required=False),
                    "operation_active": None,
                    "operation_recovery": None,
                }
                connection = SimpleNamespace(send_error=Mock(), send_result=Mock())
                with patch.object(api_module, "_get_runtime", return_value=runtime), \
                     patch.object(api_module, "_build_import_data", return_value={"profiles": []}):
                    await api_module.ws_import_data(
                        SimpleNamespace(), connection,
                        {"id": 1, "payload": {}, "sections": ["profiles"]})
                self.assertEqual(connection.send_error.call_args.args[1],
                                 "operation_recovery_required" if committed else "invalid_import")
                scheduler.set_temperature_migration_blocked.assert_called_with(committed)
                scheduler.async_start.assert_not_awaited()
                connection.send_result.assert_not_called()
                self.assertIsNone(runtime["operation_active"])
                if committed:
                    self.assertTrue(runtime["operation_recovery"]["persisted"])
                else:
                    self.assertIsNone(runtime["operation_recovery"])


class TemperatureMigrationFailureTest(unittest.IsolatedAsyncioTestCase):
    """Verify failed persistence always releases the exclusive operation guard."""

    async def test_store_error_releases_operation_and_keeps_scheduler_blocked(self) -> None:
        storage = SimpleNamespace(
            temperature_migration_required=True,
            home_assistant_temperature_unit=api_module.FAHRENHEIT,
            async_resolve_temperature_migration=AsyncMock(
                side_effect=OSError("storage unavailable")
            ),
        )
        scheduler = SimpleNamespace(set_temperature_migration_blocked=Mock())
        runtime = {
            "entry": SimpleNamespace(entry_id="entry"),
            "scheduler": scheduler,
            "storage": storage,
            "operation_active": None,
            "operation_recovery": None,
        }
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        await api_module.ws_resolve_temperature_migration(
            SimpleNamespace(),
            connection,
            {
                "id": 3,
                "type": "velair/resolve_temperature_migration",
                "source_unit": api_module.CELSIUS,
                "migration_id": "migration",
                "expected_revision": 1,
            },
        )

        self.assertIsNone(runtime["operation_active"])
        scheduler.set_temperature_migration_blocked.assert_called_with(True)
        connection.send_result.assert_not_called()
        connection.send_error.assert_called_once_with(
            3, "temperature_migration_failed", "storage unavailable"
        )


class PortableTemperatureContractTest(unittest.TestCase):
    """Verify portable files remain recoverable across unit systems."""

    def _runtime(self, unit: str, *, step: float | None = 1):
        data = helpers.normalize_schedule_data(None, ["climate.salon"])
        attributes = {
            "min_temp": 41,
            "max_temp": 86,
        }
        if step is not None:
            attributes["target_temp_step"] = step
        hass = SimpleNamespace(
            states={
                "climate.salon": SimpleNamespace(
                    attributes=attributes
                )
            }
        )
        return {
            "storage": SimpleNamespace(
                data=data,
                effective_temperature_unit=unit,
                _hass=hass,
            ),
        }

    def test_legacy_payload_without_unit_defaults_to_celsius_and_converts(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 1,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {
                            "monday": [{"start": "08:00", "temperature": 20}]
                        }
                    }
                }
            },
        }

        imported = api_module._build_import_data(
            self._runtime(api_module.FAHRENHEIT), payload, ["zones"]
        )

        self.assertEqual(
            imported["zones"]["climate.salon"]["schedule"]["monday"][0][
                "temperature"
            ],
            68,
        )
        self.assertEqual(
            imported["zones"]["climate.salon"]["comfort"]["temperature_min"],
            68,
        )

    def test_legacy_import_copies_minimum_delta_into_room_assist_deadband(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 7,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "preconditioning": {"minimum_delta_temperature": 0.5},
                    }
                }
            },
        }

        imported = api_module._build_import_data(
            self._runtime(api_module.FAHRENHEIT), payload, ["zones"]
        )

        self.assertEqual(
            imported["zones"]["climate.salon"]["preconditioning"][
                "room_sensor_assist_deadband"
            ],
            0.9,
        )

    def test_v8_deadband_round_trip_converts_explicit_fahrenheit_to_celsius(
        self,
    ) -> None:
        export_runtime = self._runtime(api_module.FAHRENHEIT)
        export_runtime["entry"] = SimpleNamespace(options={})
        export_runtime["storage"].data["zones"]["climate.salon"][
            "preconditioning"
        ]["room_sensor_assist_deadband"] = 1.8

        payload = api_module._build_export_payload(export_runtime, ["zones"])

        self.assertEqual(payload["model_version"], api_module.DEFAULT_EXPORT_MODEL_VERSION)
        self.assertEqual(
            payload["sections"]["zones"]["climate.salon"]["preconditioning"][
                "room_sensor_assist_deadband"
            ],
            1.8,
        )
        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )
        self.assertEqual(
            imported["zones"]["climate.salon"]["preconditioning"][
                "room_sensor_assist_deadband"
            ],
            1.0,
        )

    def test_v8_deadband_round_trip_preserves_legacy_precision(self) -> None:
        export_runtime = self._runtime(api_module.CELSIUS)
        export_runtime["entry"] = SimpleNamespace(options={})
        export_runtime["storage"].data["zones"]["climate.salon"][
            "preconditioning"
        ]["room_sensor_assist_deadband"] = 0.35

        payload = api_module._build_export_payload(export_runtime, ["zones"])
        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )

        self.assertEqual(payload["model_version"], api_module.DEFAULT_EXPORT_MODEL_VERSION)
        self.assertEqual(
            payload["sections"]["zones"]["climate.salon"]["preconditioning"][
                "room_sensor_assist_deadband"
            ],
            0.35,
        )
        self.assertEqual(
            imported["zones"]["climate.salon"]["preconditioning"][
                "room_sensor_assist_deadband"
            ],
            0.35,
        )

    def test_import_rejects_explicit_invalid_room_assist_deadband(self) -> None:
        for value in (
            None,
            "letters",
            -0.1,
            5.1,
            float("nan"),
            float("inf"),
        ):
            with self.subTest(value=value):
                payload = {
                    "format": api_module.EXPORT_FORMAT,
                    "model_version": api_module.EXPORT_MODEL_VERSION,
                    "temperature_unit": api_module.CELSIUS,
                    "sections": {
                        "zones": {
                            "climate.salon": {
                                "schedule": {},
                                "preconditioning": {
                                    "room_sensor_assist_deadband": value
                                },
                            }
                        }
                    },
                }
                with self.assertRaisesRegex(ValueError, "deadband"):
                    api_module._build_import_data(
                        self._runtime(api_module.CELSIUS), payload, ["zones"]
                    )

    def test_import_rejects_enabled_external_metric_with_invalid_sensor_entity(self) -> None:
        for entity_id in ("climate.salon", "sensor.", "sensor.bad name"):
            with self.subTest(entity_id=entity_id):
                payload = {
                    "format": api_module.EXPORT_FORMAT,
                    "model_version": api_module.EXPORT_MODEL_VERSION,
                    "temperature_unit": api_module.CELSIUS,
                    "sections": {
                        "zones": {
                            "climate.salon": {
                                "schedule": {},
                                "comfort": {
                                    "derived_metrics": {
                                        "dew_point": {
                                            "enabled": True,
                                            "source": "entity",
                                            "entity_id": entity_id,
                                        }
                                    }
                                }
                            }
                        }
                    },
                }

                with self.assertRaisesRegex(ValueError, "must use a sensor entity"):
                    api_module._build_import_data(
                        self._runtime(api_module.CELSIUS), payload, ["zones"]
                    )

    def test_incomplete_external_metric_round_trips_portable_data(self) -> None:
        export_runtime = self._runtime(api_module.CELSIUS)
        export_runtime["entry"] = SimpleNamespace(options={})
        export_runtime["storage"].data["zones"]["climate.salon"]["comfort"] = (
            helpers.models_module.normalize_comfort_data(
                {
                    "enabled": True,
                    "derived_metrics": {
                        "dew_point": {
                            "enabled": True,
                            "source": "entity",
                            "entity_id": None,
                        }
                    },
                }
            )
        )

        payload = api_module._build_export_payload(export_runtime, ["zones"])
        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )

        self.assertEqual(
            imported["zones"]["climate.salon"]["comfort"]["derived_metrics"][
                "dew_point"
            ],
            {"enabled": True, "source": "entity", "entity_id": None},
        )

    def test_options_only_schedule_round_trips_in_portable_model_v12(self) -> None:
        export_runtime = self._runtime(api_module.CELSIUS)
        export_runtime["entry"] = SimpleNamespace(options={})
        block = {
            "start": "08:00",
            "action": "set_climate_options",
            "preset_mode": "sleep",
            "humidity": 45,
        }
        export_runtime["storage"].data["zones"]["climate.salon"]["schedule"][
            "monday"
        ] = [block]
        payload = api_module._build_export_payload(export_runtime, ["zones"])
        self.assertEqual(payload["model_version"], api_module.DEFAULT_EXPORT_MODEL_VERSION)
        imported = api_module._build_import_data(
            self._runtime(api_module.FAHRENHEIT), payload, ["zones"]
        )
        self.assertEqual(
            imported["zones"]["climate.salon"]["schedule"]["monday"],
            [{**block, "humidity": 45.0}],
        )

    def test_comfort_settings_round_trip_in_portable_model_v11(self) -> None:
        export_runtime = self._runtime(api_module.CELSIUS)
        export_runtime["entry"] = SimpleNamespace(options={})
        export_runtime["storage"].data["zones"]["climate.salon"]["comfort"] = (
            helpers.models_module.normalize_comfort_data(
                {
                    "enabled": True,
                    "outdoor_comparison_enabled": True,
                    "outdoor_temperature_entity_id": "sensor.outdoor_temperature",
                    "outdoor_humidity_entity_id": "sensor.outdoor_humidity",
                    "ventilation_temperature_threshold": 1.5,
                    "ventilation_humidity_threshold": 7.5,
                    "ventilation_absolute_humidity_threshold": 1.8,
                    "comfort_model": "temperature_aware",
                    "temperature_aware": {
                        "at_temperature_min": {
                            "minimum": 42,
                            "maximum": 64,
                        },
                        "at_temperature_max": {
                            "minimum": 34,
                            "maximum": 52,
                        },
                    },
                }
            )
        )

        payload = api_module._build_export_payload(export_runtime, ["zones"])
        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )
        comfort = imported["zones"]["climate.salon"]["comfort"]

        self.assertEqual(payload["model_version"], api_module.DEFAULT_EXPORT_MODEL_VERSION)
        self.assertTrue(comfort["outdoor_comparison_enabled"])
        self.assertEqual(
            comfort["outdoor_temperature_entity_id"],
            "sensor.outdoor_temperature",
        )
        self.assertEqual(
            comfort["outdoor_humidity_entity_id"],
            "sensor.outdoor_humidity",
        )
        self.assertEqual(comfort["ventilation_temperature_threshold"], 1.5)
        self.assertEqual(comfort["ventilation_humidity_threshold"], 7.5)
        self.assertEqual(
            comfort["ventilation_absolute_humidity_threshold"], 1.8
        )
        self.assertEqual(comfort["comfort_model"], "temperature_aware")
        self.assertEqual(
            comfort["temperature_aware"]["at_temperature_max"],
            {"minimum": 34.0, "maximum": 52.0},
        )

    def test_guided_comfort_model_round_trips_in_portable_model_v11(self) -> None:
        export_runtime = self._runtime(api_module.CELSIUS)
        export_runtime["entry"] = SimpleNamespace(options={})
        export_runtime["storage"].data["zones"]["climate.salon"]["comfort"] = (
            helpers.models_module.normalize_comfort_data(
                {
                    "enabled": True,
                    "humidity_enabled": True,
                    "comfort_model": "guided",
                    "humidity_min": 42,
                    "humidity_max": 58,
                }
            )
        )

        payload = api_module._build_export_payload(export_runtime, ["zones"])
        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )

        comfort = imported["zones"]["climate.salon"]["comfort"]
        self.assertEqual(comfort["comfort_model"], "guided")
        self.assertEqual(comfort["humidity_min"], 42.0)
        self.assertEqual(comfort["humidity_max"], 58.0)

    def test_import_rejects_guided_model_with_humidity_disabled(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 11,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "comfort": {
                            "comfort_model": "guided",
                            "humidity_enabled": False,
                        },
                    }
                }
            },
        }

        with self.assertRaisesRegex(ValueError, "requires humidity monitoring"):
            api_module._build_import_data(
                self._runtime(api_module.CELSIUS), payload, ["zones"]
            )

    def test_import_rejects_invalid_temperature_aware_range(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 11,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "comfort": {
                            "comfort_model": "temperature_aware",
                            "temperature_aware": {
                                "at_temperature_max": {
                                    "minimum": 65,
                                    "maximum": 50,
                                }
                            },
                        },
                    }
                }
            },
        }

        with self.assertRaisesRegex(ValueError, "valid 0-100 range"):
            api_module._build_import_data(
                self._runtime(api_module.CELSIUS), payload, ["zones"]
            )

    def test_import_rejects_incomplete_temperature_aware_range(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 11,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "comfort": {
                            "comfort_model": "temperature_aware",
                            "temperature_aware": {
                                "at_temperature_max": {"minimum": 35}
                            },
                        },
                    }
                }
            },
        }

        with self.assertRaisesRegex(ValueError, "must include minimum and maximum"):
            api_module._build_import_data(
                self._runtime(api_module.CELSIUS), payload, ["zones"]
            )

    def test_portable_v10_comfort_import_defaults_to_simple_model(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 10,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "comfort": {"humidity_min": 42, "humidity_max": 58},
                    }
                }
            },
        }

        imported = api_module._build_import_data(
            self._runtime(api_module.CELSIUS), payload, ["zones"]
        )

        comfort = imported["zones"]["climate.salon"]["comfort"]
        self.assertEqual(comfort["comfort_model"], "simple")
        self.assertEqual(
            comfort["temperature_aware"],
            {
                "at_temperature_min": {"minimum": 42.0, "maximum": 58.0},
                "at_temperature_max": {"minimum": 42.0, "maximum": 58.0},
            },
        )

    def test_import_rejects_non_sensor_outdoor_sources(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 10,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {},
                        "comfort": {
                            "outdoor_comparison_enabled": True,
                            "outdoor_temperature_entity_id": "weather.home",
                        },
                    }
                }
            },
        }

        with self.assertRaisesRegex(ValueError, "must use a sensor entity"):
            api_module._build_import_data(
                self._runtime(api_module.CELSIUS), payload, ["zones"]
            )

    def test_import_validates_guidance_thresholds_in_declared_unit(self) -> None:
        invalid_cases = (
            (api_module.CELSIUS, "ventilation_temperature_threshold", 10.1),
            (api_module.FAHRENHEIT, "ventilation_temperature_threshold", 0.1),
            (api_module.CELSIUS, "ventilation_humidity_threshold", 50.1),
            (api_module.CELSIUS, "ventilation_humidity_threshold", True),
            (
                api_module.CELSIUS,
                "ventilation_absolute_humidity_threshold",
                float("inf"),
            ),
            (
                api_module.CELSIUS,
                "ventilation_absolute_humidity_threshold",
                "invalid",
            ),
        )
        for unit, field, value in invalid_cases:
            with self.subTest(unit=unit, field=field, value=value):
                payload = {
                    "format": api_module.EXPORT_FORMAT,
                    "model_version": 10,
                    "temperature_unit": unit,
                    "sections": {
                        "zones": {
                            "climate.salon": {
                                "schedule": {},
                                "comfort": {field: value},
                            }
                        }
                    },
                }
                with self.assertRaisesRegex(ValueError, "Comfort threshold"):
                    api_module._build_import_data(
                        self._runtime(api_module.CELSIUS), payload, ["zones"]
                    )

    def test_import_accepts_guidance_threshold_boundaries_and_converts_delta(self) -> None:
        for source_unit, target_unit, minimum, maximum, expected_minimum in (
            (api_module.CELSIUS, api_module.FAHRENHEIT, 0.1, 10, 0.2),
            (api_module.FAHRENHEIT, api_module.CELSIUS, 0.2, 18, 0.1),
        ):
            with self.subTest(source_unit=source_unit, target_unit=target_unit):
                payload = {
                    "format": api_module.EXPORT_FORMAT,
                    "model_version": 10,
                    "temperature_unit": source_unit,
                    "sections": {
                        "zones": {
                            "climate.salon": {
                                "schedule": {},
                                "comfort": {
                                    "ventilation_temperature_threshold": minimum,
                                    "ventilation_humidity_threshold": 0.5,
                                    "ventilation_absolute_humidity_threshold": 10,
                                },
                            }
                        }
                    },
                }
                imported = api_module._build_import_data(
                    self._runtime(target_unit), payload, ["zones"]
                )
                comfort = imported["zones"]["climate.salon"]["comfort"]
                self.assertEqual(
                    comfort["ventilation_temperature_threshold"], expected_minimum
                )
                self.assertEqual(comfort["ventilation_humidity_threshold"], 0.5)
                self.assertEqual(
                    comfort["ventilation_absolute_humidity_threshold"], 10
                )

                payload["sections"]["zones"]["climate.salon"]["comfort"][
                    "ventilation_temperature_threshold"
                ] = maximum
                imported = api_module._build_import_data(
                    self._runtime(source_unit), payload, ["zones"]
                )
                self.assertEqual(
                    imported["zones"]["climate.salon"]["comfort"][
                        "ventilation_temperature_threshold"
                    ],
                    maximum,
                )

    def test_comfort_websocket_source_validator_rejects_non_sensor_entity(self) -> None:
        for entity_id in ("climate.salon", "sensor.", "sensor.bad name"):
            with self.subTest(entity_id=entity_id):
                with self.assertRaises(api_module.vol.Invalid):
                    api_module._sensor_entity_id(entity_id)

    def test_import_rejects_incomplete_or_mixed_range_without_dropping_day(self) -> None:
        for invalid_block in (
            {"start": "09:00", "target_temp_low": 20},
            {
                "start": "09:00",
                "temperature": 22,
                "target_temp_low": 20,
                "target_temp_high": 24,
            },
        ):
            with self.subTest(invalid_block=invalid_block):
                payload = {
                    "format": api_module.EXPORT_FORMAT,
                    "model_version": 6,
                    "temperature_unit": api_module.CELSIUS,
                    "sections": {
                        "zones": {
                            "climate.salon": {
                                "schedule": {
                                    "monday": [
                                        {"start": "08:00", "temperature": 21},
                                        invalid_block,
                                    ]
                                }
                            }
                        }
                    },
                }

                with self.assertRaisesRegex(ValueError, "climate.salon monday"):
                    api_module._build_import_data(
                        self._runtime(api_module.CELSIUS), payload, ["zones"]
                    )

    def test_import_rejects_template_with_incomplete_range(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 6,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "templates": [
                    {
                        "key": "workday",
                        "name": "Workday",
                        "blocks": [{"start": "08:00", "target_temp_high": 24}],
                    }
                ]
            },
        }

        with self.assertRaisesRegex(ValueError, "template workday"):
            api_module._build_import_data(
                self._runtime(api_module.CELSIUS), payload, ["templates"]
            )

    def test_v6_import_preserves_and_converts_ranges_across_sections(self) -> None:
        zone_schedule = helpers.empty_week_schedule()
        zone_schedule["monday"] = [{
            "start": "08:00",
            "action": "set_temperature",
            "target_temp_low": 20,
            "target_temp_high": 24,
            "hvac_mode": "heat_cool",
        }]
        profile_schedule = deepcopy(zone_schedule)
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 6,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {"schedule": zone_schedule},
                },
                "templates": [{
                    "key": "comfort",
                    "name": "Comfort",
                    "blocks": deepcopy(zone_schedule["monday"]),
                }],
                "profiles": [{
                    "key": "comfort",
                    "name": "Comfort",
                    "color": "#336699",
                    "zones": {
                        "climate.salon": {
                            "behavior": "schedule",
                            "schedule": profile_schedule,
                        }
                    },
                }],
            },
        }

        imported = api_module._build_import_data(
            self._runtime(api_module.FAHRENHEIT),
            payload,
            ["zones", "templates", "profiles"],
        )

        blocks = (
            imported["zones"]["climate.salon"]["schedule"]["monday"],
            imported["templates"][0]["blocks"],
            imported["profiles"][0]["zones"]["climate.salon"]["schedule"]["monday"],
        )
        for section_blocks in blocks:
            self.assertNotIn("temperature", section_blocks[0])
            self.assertEqual(section_blocks[0]["target_temp_low"], 68)
            self.assertIn(section_blocks[0]["target_temp_high"], (75, 75.2))

    def test_cross_unit_import_does_not_convert_unselected_local_zones(self) -> None:
        runtime = self._runtime(api_module.FAHRENHEIT)
        runtime["storage"].data = helpers.normalize_schedule_data(
            None, ["climate.salon", "climate.bedroom"]
        )
        runtime["storage"].data["zones"]["climate.bedroom"]["schedule"]["monday"] = [
            {"start": "08:00", "temperature": 72, "action": "set_temperature"}
        ]
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 3,
            "temperature_unit": api_module.CELSIUS,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {
                            "monday": [{"start": "08:00", "temperature": 20}]
                        }
                    }
                }
            },
        }

        imported = api_module._build_import_data(runtime, payload, ["zones"])

        self.assertEqual(
            imported["zones"]["climate.bedroom"]["schedule"]["monday"][0][
                "temperature"
            ],
            72,
        )

    def test_legacy_unitless_import_rounds_to_tenth_without_climate_step(self) -> None:
        payload = {
            "format": api_module.EXPORT_FORMAT,
            "model_version": 1,
            "sections": {
                "zones": {
                    "climate.salon": {
                        "schedule": {
                            "monday": [{"start": "08:00", "temperature": 20.3}]
                        }
                    }
                }
            },
        }

        imported = api_module._build_import_data(
            self._runtime(api_module.FAHRENHEIT, step=None), payload, ["zones"]
        )

        self.assertEqual(
            imported["zones"]["climate.salon"]["schedule"]["monday"][0][
                "temperature"
            ],
            68.5,
        )

    def test_export_remains_available_while_temperature_migration_is_blocked(self) -> None:
        data = helpers.normalize_schedule_data(None, ["climate.salon"])
        runtime = {
            "entry": SimpleNamespace(data={}, options={}),
            "storage": SimpleNamespace(
                data=data,
                effective_temperature_unit=api_module.CELSIUS,
                temperature_migration_required=True,
                raw_data=lambda: helpers.models_module.serialize_schedule_data(data),
            ),
        }
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        api_module.ws_export_data(
            SimpleNamespace(),
            connection,
            {"id": 9, "type": "velair/export_data", "sections": ["zones"]},
        )

        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()

    def test_export_is_rejected_only_while_an_operation_is_writing(self) -> None:
        runtime = {"operation_active": "data_reset"}
        original_get_runtime = api_module._get_runtime
        api_module._get_runtime = lambda _hass: runtime
        self.addCleanup(setattr, api_module, "_get_runtime", original_get_runtime)
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())

        api_module.ws_export_data(
            SimpleNamespace(),
            connection,
            {"id": 10, "type": "velair/export_data", "sections": ["zones"]},
        )

        connection.send_result.assert_not_called()
        connection.send_error.assert_called_once_with(
            10,
            "operation_in_progress",
            "Another Velair data operation is in progress",
        )


class FakeClimateCapabilities:
    """Return configurable HVAC modes for API tests."""

    def __init__(self, modes: list[str]) -> None:
        self._modes = modes

    def supported_hvac_modes(self, entity_id: str) -> list[str]:
        return list(self._modes)


def _sample(
    mode: str,
    quality: str,
    *,
    reached: bool | None = None,
    minutes: int | None = None,
) -> dict[str, object]:
    """Return one stored preconditioning sample."""
    reached_value = reached if reached is not None else quality == "complete"
    return {
        "entity_id": "climate.salon",
        "mode": mode,
        "created_at": "2026-05-19T19:00:00+00:00",
        "scheduled_time": "2026-05-19T20:00:00+00:00",
        "start_time": "2026-05-19T18:00:00+00:00",
        "target_temp": 21.0,
        "initial_temp": 19.0,
        "delta_t": 2.0,
        "startup_minutes": minutes or 60,
        "reached": reached_value,
        "minutes_to_reach": minutes if reached_value else None,
        "quality": quality,
    }


def _learning(
    samples: list[dict[str, object]],
) -> dict[str, dict[str, list[dict[str, object]]]]:
    """Return stored learning data split by preconditioning direction."""
    return {
        "heat": {
            "observations": [
                sample for sample in samples if sample.get("mode") == "heat"
            ]
        },
        "cool": {
            "observations": [
                sample for sample in samples if sample.get("mode") == "cool"
            ]
        },
    }


class PreconditioningLearningResponseTest(unittest.TestCase):
    """Verify local adaptive preconditioning learning summaries."""

    def test_preconditioning_schema_accepts_short_room_sensor_assist_debounce(
        self,
    ) -> None:
        data = api_module.PRECONDITIONING_SCHEMA(
            {
                "room_sensor_assist_debounce_seconds": 10,
            }
        )

        self.assertEqual(data["room_sensor_assist_debounce_seconds"], 10)

    def test_preconditioning_schema_validates_room_assist_deadband(self) -> None:
        self.assertEqual(
            api_module.PRECONDITIONING_SCHEMA(
                {"room_sensor_assist_deadband": 0}
            )["room_sensor_assist_deadband"],
            0,
        )
        for value in (None, "letters", 0.05, float("nan"), float("inf")):
            with self.subTest(value=value):
                with self.assertRaises(vol.Invalid):
                    api_module._room_sensor_assist_deadband(value)
        self.assertAlmostEqual(
            api_module._room_sensor_assist_deadband(0.30000000000000004),
            0.3,
        )

    def test_learning_response_reports_history_model_when_ready(self) -> None:
        response = api_module._build_preconditioning_learning_response(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "enabled": True,
                            "max_lead_minutes": 180,
                            "minimum_delta_temperature": 0.3,
                        },
                    }
                },
                "preconditioning_learning": {
                    "climate.salon": _learning(
                        [
                            *[
                                _sample("heat", "complete", minutes=minute)
                                for minute in (40, 50, 60, 70, 80)
                            ],
                            _sample("heat", "partial", reached=False, minutes=90),
                            _sample("cool", "partial", reached=False),
                        ]
                    )
                },
            },
            FakeClimateCapabilities(["off", "heat", "cool"]),
        )

        heat = response["climate.salon"]["heat"]

        self.assertEqual(response["climate.salon"]["status"], "ready")
        self.assertEqual(heat["status"], "ready")
        self.assertEqual(heat["sample_count"], 5)
        self.assertEqual(heat["complete_sample_count"], 5)
        self.assertEqual(heat["partial_sample_count"], 1)
        self.assertEqual(heat["invalid_sample_count"], 0)
        self.assertEqual(heat["required_samples"], 5)
        self.assertEqual(heat["model_source"], "history")
        self.assertEqual(heat["effective_lead_source"], "history")
        self.assertIsNone(heat["effective_lead_minutes"])
        self.assertEqual(heat["last_quality"], "partial")
        self.assertEqual(response["climate.salon"]["cool"]["status"], "learning")

    def test_schedule_response_uses_entry_runtime_climate_manager(self) -> None:
        entity_id = "climate.salon"
        data = helpers.normalize_schedule_data(None, [entity_id])
        data["profiles"] = [
            {
                "key": "away",
                "name": "Away",
                "icon": "mdi:home-export-outline",
                "color": "#546e7a",
                "description": "",
                "zones": {},
            }
        ]
        data["modes"] = [
            {"key": "away-mode", "name": "Away", "profile_ids": ["away"]}
        ]
        data["global_"]["active_profile_ids"] = ["away"]
        data["global_"]["base_profile_ids"] = ["away"]
        data["global_"]["active_mode_id"] = "away-mode"
        data["global_"]["base_mode_id"] = "away-mode"
        runtime = {
            "entry": SimpleNamespace(
                data={},
                options={},
                runtime_data=SimpleNamespace(
                    climate_manager=FakeClimateCapabilities(["off", "heat"])
                ),
            ),
            "scheduler": SimpleNamespace(
                next_event=None,
                next_events=[],
                get_active_overrides=lambda: {},
                get_operational_status=lambda: "idle",
                get_comfort_assessments=lambda: {
                    entity_id: {
                        "enabled": True,
                        "condition": "comfortable",
                        "air_quality": "not_monitored",
                        "data_quality": "complete",
                        "data_issues": [],
                        "derived_metrics": {
                            "humidex": {
                                "availability": "current",
                                "metric": "humidex",
                                "value": 25.4,
                                "temperature_range_position": "above",
                            },
                            "dew_point": {
                                "availability": "current",
                                "metric": "dew_point",
                                "value": 12.3,
                            },
                        },
                    }
                },
                get_room_sensor_assist_statuses=lambda: {
                    entity_id: {"status": "not_configured"}
                },
                get_zone_runtime_statuses=lambda: {
                    entity_id: {
                        "state": "scheduled",
                        "room_temperature": 20.5,
                        "target_temperature": 21.0,
                        "applied_temperature": 21.5,
                        "hvac_mode": "heat",
                    }
                },
            ),
            "storage": SimpleNamespace(data=data),
        }

        response = api_module._build_schedule_response(runtime)

        self.assertEqual(
            response["preconditioning_learning"][entity_id]["cool"]["status"],
            "unsupported",
        )
        self.assertEqual(
            response["room_sensor_assist"][entity_id]["status"],
            "not_configured",
        )
        self.assertEqual(
            response["comfort"][entity_id]["condition"],
            "comfortable",
        )
        self.assertEqual(
            response["comfort"][entity_id]["derived_metrics"]["humidex"][
                "temperature_range_position"
            ],
            "above",
        )
        self.assertNotIn(
            "temperature_range_position",
            response["comfort"][entity_id]["derived_metrics"]["dew_point"],
        )
        self.assertEqual(response["zone_runtime"][entity_id]["state"], "scheduled")
        self.assertEqual(response["zone_runtime"][entity_id]["applied_temperature"], 21.5)
        self.assertEqual(response["active_profile_ids"], ["away"])
        self.assertEqual(response["profiles"][0]["key"], "away")
        self.assertEqual(
            response["modes"],
            [{"key": "away-mode", "name": "Away", "profile_ids": ["away"]}],
        )
        self.assertEqual(response["active_mode_id"], "away-mode")
        self.assertIsNone(response["operation_status"])

    def test_schedule_response_serializes_next_events_by_zone_for_ui(self) -> None:
        data = helpers.normalize_schedule_data(None, ["climate.salon", "climate.bedroom"])
        runtime = {
            "entry": SimpleNamespace(data={}, options={}),
            "climate_manager": FakeClimateCapabilities(["off", "heat"]),
            "scheduler": SimpleNamespace(
                next_event=None,
                next_events=[
                    _event("climate.salon", datetime(2026, 5, 19, 18, 30, tzinfo=timezone.utc))
                ],
                calculate_next_events_by_zone=lambda now: [
                    _event(
                        "climate.salon",
                        datetime(2026, 5, 19, 18, 30, tzinfo=timezone.utc),
                        target_when=datetime(2026, 5, 19, 19, 0, tzinfo=timezone.utc),
                        preconditioning_diagnostics={
                            "complete_sample_count": 5,
                            "partial_sample_count": 1,
                            "invalid_sample_count": 0,
                            "similar_sample_count": 6,
                            "comfort_percentile": 80,
                            "complete_estimate_minutes": 30,
                            "partial_floor_minutes": 35,
                            "combined_estimate_minutes": 35,
                            "rounded_estimate_minutes": 35,
                            "final_lead_minutes": 30,
                        },
                    ),
                    _event("climate.bedroom", datetime(2026, 5, 19, 19, 0, tzinfo=timezone.utc)),
                ],
                get_active_overrides=lambda: {},
                get_operational_status=lambda: "scheduled",
                get_comfort_assessments=lambda: {},
                get_room_sensor_assist_statuses=lambda: {},
            ),
            "storage": SimpleNamespace(data=data),
        }

        response = api_module._build_schedule_response(runtime)

        self.assertEqual(
            [event["entity_id"] for event in response["next_events"]],
            ["climate.salon", "climate.bedroom"],
        )
        self.assertEqual(
            response["next_events"][0]["target_when"],
            "2026-05-19T19:00:00+00:00",
        )
        self.assertEqual(
            response["next_events"][0]["preconditioning_diagnostics"][
                "partial_floor_minutes"
            ],
            35,
        )

    def test_serialize_event_preserves_native_temperature_range(self) -> None:
        event = helpers.models_module.ClimateEvent(
            entity_id="climate.salon",
            when=datetime(2026, 5, 19, 18, 30, tzinfo=timezone.utc),
            temperature=None,
            target_temp_low=20.0,
            target_temp_high=24.0,
            hvac_mode="heat_cool",
            weekday="tuesday",
            start="18:30",
        )

        payload = api_module._serialize_event(event)

        self.assertIsNone(payload["temperature"])
        self.assertEqual(payload["target_temp_low"], 20.0)
        self.assertEqual(payload["target_temp_high"], 24.0)

    def test_learning_response_reports_disabled_without_enabled_preconditioning(
        self,
    ) -> None:
        response = api_module._build_preconditioning_learning_response(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "enabled": False,
                        },
                    }
                },
                "preconditioning_learning": {},
            },
            FakeClimateCapabilities(["off", "heat"]),
        )

        self.assertEqual(response["climate.salon"]["status"], "disabled")
        self.assertEqual(response["climate.salon"]["total_samples"], 0)

    def test_learning_response_marks_unsupported_directions(self) -> None:
        response = api_module._build_preconditioning_learning_response(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "enabled": True,
                        },
                    }
                },
                "preconditioning_learning": {
                    "climate.salon": _learning(
                        [_sample("cool", "complete", minutes=30)]
                    )
                },
            },
            FakeClimateCapabilities(["off", "heat"]),
        )

        self.assertEqual(response["climate.salon"]["status"], "learning")
        self.assertEqual(response["climate.salon"]["heat"]["status"], "learning")
        self.assertEqual(response["climate.salon"]["cool"]["status"], "unsupported")
        self.assertEqual(
            response["climate.salon"]["cool"]["effective_lead_source"],
            "unsupported",
        )

    def test_learning_response_counts_invalid_samples_without_readiness(self) -> None:
        response = api_module._build_preconditioning_learning_response(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "enabled": True,
                        },
                    }
                },
                "preconditioning_learning": {
                    "climate.salon": _learning(
                        [
                            _sample("heat", "invalid", reached=False),
                            _sample("heat", "partial", reached=False),
                        ]
                    )
                },
            },
            FakeClimateCapabilities(["off", "heat"]),
        )

        heat = response["climate.salon"]["heat"]

        self.assertEqual(heat["status"], "learning")
        self.assertEqual(heat["sample_count"], 0)
        self.assertEqual(heat["invalid_sample_count"], 1)
        self.assertEqual(heat["partial_sample_count"], 1)
        self.assertEqual(heat["model_source"], "initial_model")

    def test_learning_response_reports_active_dynamic_comfort_percentile(self) -> None:
        response = api_module._build_preconditioning_learning_response(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "enabled": True,
                            "comfort_percentile": 80,
                            "adaptive_percentile_enabled": True,
                        },
                    }
                },
                "preconditioning_learning": {
                    "climate.salon": _learning(
                        [
                            *[
                                _sample("heat", "complete", minutes=minute)
                                for minute in (40, 50, 60, 70, 80)
                            ],
                            _sample("heat", "partial", reached=False, minutes=90),
                            _sample("heat", "partial", reached=False, minutes=95),
                        ]
                    )
                },
            },
            FakeClimateCapabilities(["off", "heat"]),
        )

        self.assertEqual(
            response["climate.salon"]["heat"]["comfort_percentile"],
            90,
        )


class PreconditioningLearningPortabilityTest(unittest.TestCase):
    """Verify safe portable learning export and import behavior."""

    def test_export_includes_only_managed_climates_with_samples(self) -> None:
        stored_data = helpers.normalize_schedule_data(
            None,
            ["climate.salon", "climate.bedroom"],
        )
        stored_data["preconditioning_learning"] = {
            "climate.salon": _learning([_sample("heat", "complete", minutes=45)]),
            "climate.bedroom": _learning([]),
            "climate.removed": _learning([_sample("cool", "complete", minutes=35)]),
        }

        exported = api_module._export_preconditioning_learning(stored_data)

        self.assertEqual(list(exported), ["climate.salon"])
        self.assertEqual(
            len(exported["climate.salon"]["heat"]["observations"]),
            1,
        )

    def test_import_uses_matching_entity_id_and_ignores_missing_climates(self) -> None:
        current = helpers.normalize_schedule_data(
            None,
            ["climate.salon", "climate.bedroom"],
        )["zones"]
        salon_sample = _sample("heat", "complete", minutes=45)
        salon_sample["entity_id"] = "climate.wrong"
        imported = api_module._normalize_import_preconditioning_learning(
            {
                "climate.salon": _learning([salon_sample]),
                "climate.removed": _learning(
                    [_sample("cool", "complete", minutes=35)]
                ),
            },
            current,
        )

        self.assertEqual(list(imported), ["climate.salon"])
        observation = imported["climate.salon"]["heat"]["observations"][0]
        self.assertEqual(observation["entity_id"], "climate.salon")

    def test_import_rejects_invalid_learning_section(self) -> None:
        current = helpers.normalize_schedule_data(None, ["climate.salon"])["zones"]

        with self.assertRaisesRegex(
            ValueError,
            "Preconditioning learning section is not valid",
        ):
            api_module._normalize_import_preconditioning_learning([], current)

    def test_import_ignores_empty_learning_instead_of_clearing_local_data(self) -> None:
        current = helpers.normalize_schedule_data(None, ["climate.salon"])["zones"]

        imported = api_module._normalize_import_preconditioning_learning(
            {"climate.salon": _learning([])},
            current,
        )

        self.assertEqual(imported, {})

    def test_portable_payload_round_trip_exposes_learning_section(self) -> None:
        stored_data = helpers.normalize_schedule_data(None, ["climate.salon"])
        stored_data["preconditioning_learning"] = {
            "climate.salon": _learning(
                [_sample("heat", "complete", minutes=45)]
            ),
        }
        runtime = {
            "entry": SimpleNamespace(data={}, options={}),
            "storage": SimpleNamespace(data=stored_data),
        }

        payload = api_module._build_export_payload(
            runtime,
            ["preconditioning_learning"],
        )
        imported = api_module._build_import_data(
            runtime,
            payload,
            ["preconditioning_learning"],
        )

        self.assertEqual(
            list(payload["sections"]["preconditioning_learning"]),
            ["climate.salon"],
        )
        self.assertEqual(
            len(
                imported["preconditioning_learning"]["climate.salon"]["heat"][
                    "observations"
                ]
            ),
            1,
        )

    def test_export_zones_preserves_canonical_rate_above_runtime_limit(self) -> None:
        zones = {
            "climate.salon": {
                "enabled": True,
                "schedule": {},
                "preconditioning": {
                    "fallback_minutes_per_degree": 216.0,
                    "minimum_delta_temperature": 5.0,
                },
                "comfort": {
                    "temperature_min": 20.0,
                    "temperature_max": 24.0,
                },
                "target_temp_step_override": 0.5,
                "last_reported_target_temp_step": 0.25,
            }
        }

        exported = api_module._export_zones(zones)

        self.assertEqual(
            exported["climate.salon"]["preconditioning"]["fallback_minutes_per_degree"],
            216.0,
        )
        self.assertEqual(
            exported["climate.salon"]["preconditioning"]["minimum_delta_temperature"],
            5.0,
        )
        self.assertEqual(
            exported["climate.salon"]["target_temp_step_override"],
            0.5,
        )
        self.assertNotIn(
            "last_reported_target_temp_step", exported["climate.salon"]
        )


def _event(
    entity_id: str,
    when: datetime,
    *,
    target_when: datetime | None = None,
    preconditioning_diagnostics: dict | None = None,
):
    return SimpleNamespace(
        entity_id=entity_id,
        when=when,
        temperature=21.0,
        hvac_mode="heat",
        weekday="tuesday",
        start="19:00",
        action=helpers.ACTION_SET_TEMPERATURE,
        target_when=target_when,
        preconditioning_diagnostics=preconditioning_diagnostics,
    )


if __name__ == "__main__":
    unittest.main()
