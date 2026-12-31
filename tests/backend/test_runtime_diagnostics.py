"""Runtime diagnostics tests."""
from __future__ import annotations
import importlib
import asyncio
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from . import helpers  # noqa: F401

sys.modules["homeassistant.core"].Event = object
diagnostics_module = importlib.import_module("custom_components.velair.runtime_diagnostics")
api_module = importlib.import_module("custom_components.velair.api")


class _PolicyStore:
    def __init__(self, loaded=None, *, load_error=False, save_error=False) -> None:
        self.loaded = loaded
        self.load_error = load_error
        self.save_error = save_error
        self.saved = None

    async def async_load(self):
        if self.load_error:
            raise RuntimeError("corrupt")
        return self.loaded

    async def async_save(self, value):
        if self.save_error:
            raise RuntimeError("write failed")
        self.saved = value


class RuntimeDiagnosticsTest(unittest.TestCase):
    def setUp(self) -> None:
        climate = SimpleNamespace(
            state="heat_cool",
            attributes={
                "hvac_modes": ["heat", "cool", "heat_cool", "off"],
                "min_temp": 7.0,
                "max_temp": 35.0,
                "target_temp_step": 0.5,
            },
        )
        room = SimpleNamespace(state="21.5", attributes={})
        self.hass = SimpleNamespace(
            states={"climate.living_room": climate, "sensor.private_room": room},
            loop=SimpleNamespace(call_soon=lambda callback: callback()),
            bus=SimpleNamespace(
                async_fire=Mock(),
                async_listen=lambda *_args: (lambda: None),
            ),
        )
        self.manager = diagnostics_module.RuntimeDiagnosticsManager(
            self.hass, ["climate.living_room"]
        )
        scheduler = SimpleNamespace(
            temperature_migration_blocked=False,
            mode="auto",
            get_operational_status=lambda: "scheduled",
            get_room_sensor_assist_statuses=lambda: {
                "climate.living_room": {"status": "ready"}
            },
            get_comfort_assessments=lambda: {
                "climate.living_room": {
                    "condition": "comfortable",
                    "derived_metrics": {
                        "humidex": {
                            "availability": "current",
                            "metric": "humidex",
                            "value": 25.4,
                            "temperature_range_position": "above",
                        },
                        "absolute_humidity": {
                            "availability": "current",
                            "metric": "absolute_humidity",
                            "value": 9.8,
                        },
                    },
                    "outdoor": {
                        "enabled": True,
                        "data_quality": "complete",
                        "data_issues": [],
                        "guidance_thresholds": {
                            "temperature_delta": 1.0,
                            "temperature_unit": "°C",
                            "humidity_delta_percentage_points": 5.0,
                            "absolute_humidity_delta_g_m3": 1.0,
                        },
                        "indoor_absolute_humidity": {
                            "availability": "current",
                            "metric": "indoor_absolute_humidity",
                            "value": 9.81,
                            "unit": "g/m³",
                        },
                        "comparison": {
                            "temperature": {
                                "availability": "current",
                                "effect": "cooler",
                                "potential": "cooling",
                                "blocked_by": [],
                            }
                        },
                    },
                }
            },
            get_zone_runtime_statuses=lambda: {
                "climate.living_room": {
                    "state": "scheduled",
                    "hvac_mode": "heat_cool",
                }
            },
            get_zone_effective_setup=lambda _entity_id: {
                "scheduler_mode": "auto",
                "mode_id": "home",
                "mode_name": "Home",
                "profile_ids": ["weekday"],
                "profile_owner_id": "weekday",
                "profile_owner_name": "Weekday",
                "profile_behavior": "schedule",
                "schedule_source": "profile",
            },
        )
        data = {
            "global_": {
                "mode": "auto",
                "active_mode_id": "home",
                "active_profile_ids": ["weekday"],
            },
            "profiles": [
                {
                    "key": "weekday",
                    "name": "Weekday",
                    "zones": {
                        "climate.living_room": {
                            "behavior": "schedule",
                            "schedule": {},
                        }
                    },
                }
            ],
            "modes": [
                {
                    "key": "home",
                    "name": "Home",
                    "profile_ids": ["weekday"],
                }
            ],
            "zones": {
                "climate.living_room": {
                    "enabled": True,
                    "schedule": {},
                    "preconditioning": {
                        "room_temperature_entity_id": "sensor.private_room"
                    },
                    "comfort": {},
                    "pauses": [
                        {
                            "pause_id": "private-pause",
                            "started_at": "2026-08-17T22:10:12.345678+00:00",
                        }
                    ],
                }
            },
        }
        self.runtime = {
            "scheduler": scheduler,
            "storage": SimpleNamespace(
                data=data,
                temperature_migration_required=False,
            ),
            "operation_recovery": None,
        }

    def test_confirmation_preserves_acceptance_and_retains_recovered_history(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "confirmation_pending", {
            "retry_count": 0, "reason": "target_not_confirmed",
            "expected": {entity: {"temperature": 21.5}},
            "observed": {entity: {"temperature": 22}},
        })
        pending = self.manager.snapshot(self.runtime)["units"][entity]["delivery"]
        self.assertEqual("success", pending["status"])
        self.assertEqual("pending", pending["confirmation"]["status"])
        self.manager.observe_delivery(entity, "recovered", {
            "retry_count": 1, "reason": "target_not_confirmed",
        })
        snapshot = self.manager.snapshot(self.runtime)
        delivery = snapshot["units"][entity]["delivery"]
        self.assertEqual("success", delivery["status"])
        self.assertEqual("recovered", delivery["confirmation"]["status"])
        self.assertEqual(1, delivery["confirmation"]["retry_count"])
        self.assertIn("updated_at", delivery["confirmation"])
        self.assertIn({"status": "recovered", "retry_count": 1,
                       "reason": "target_not_confirmed"},
                      [item["data"] for item in snapshot["history"]])

    def test_success_can_include_confirmation_without_normal_history(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success", {
            "retry_count": 0, "confirmation": {"status": "confirmed", "retry_count": 0},
        })
        snapshot = self.manager.snapshot(self.runtime)
        delivery = snapshot["units"][entity]["delivery"]
        self.assertEqual("success", delivery["status"])
        self.assertEqual("confirmed", delivery["confirmation"]["status"])
        self.assertEqual([], snapshot["history"])

    def test_unconfirmed_warns_until_a_reported_confirmation(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "unconfirmed", {
            "retry_count": 2, "reason": "target_not_confirmed",
        })
        unit = self.manager.snapshot(self.runtime)["units"][entity]
        self.assertEqual("warning", unit["status"])
        self.assertIn({"severity": "warning", "code": "delivery_unconfirmed"}, unit["issues"])
        self.assertNotIn({"severity": "error", "code": "delivery_unconfirmed"}, unit["issues"])
        self.manager.observe_delivery(entity, "confirmation_confirmed", {"retry_count": 2})
        unit = self.manager.snapshot(self.runtime)["units"][entity]
        self.assertNotIn("delivery_unconfirmed", [issue["code"] for issue in unit["issues"]])
        self.assertEqual("success", unit["delivery"]["status"])
        self.assertEqual("confirmed", unit["delivery"]["confirmation"]["status"])

    def test_confirmation_export_redacts_receipt_entity_keys_and_filters_extra_details(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "unconfirmed", {
            "retry_count": 2, "reason": "target_not_confirmed",
            "expected": {entity: {"temperature": 21.5}},
            "observed": {entity: {"temperature": 22}},
            "protocol_response": "private payload", "message": "private payload",
        })
        snapshot = self.manager.snapshot(self.runtime)
        self.assertNotIn("private payload", str(snapshot))
        self.assertEqual({entity: {"temperature": 21.5}},
                         snapshot["units"][entity]["delivery"]["confirmation"]["expected"])
        report = self.manager.export_snapshot(self.runtime)
        self.assertNotIn(entity, str(report))
        self.assertIn("21.5", str(report))
        self.assertIn("22", str(report))

    def test_compact_confirmation_does_not_change_public_delivery_status(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "recovered", {"retry_count": 1})
        compact = self.manager.zone_delivery_diagnostics(entity)
        self.assertEqual("success", compact["status"])
        self.assertEqual("recovered", compact["confirmation"]["status"])
        self.assertEqual(1, compact["confirmation"]["retry_count"])
        self.assertEqual({"status", "retry_count", "updated_at"}, set(compact["confirmation"]))

    def test_cancelled_delivery_retires_pending_confirmation(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "confirmation_pending", {"retry_count": 0})
        self.manager.observe_delivery(entity, "cancelled")
        delivery = self.manager.snapshot(self.runtime)["units"][entity]["delivery"]
        self.assertEqual("cancelled", delivery["status"])
        self.assertNotIn("confirmation", delivery)

    def test_confirmation_keeps_reported_mode_for_turn_on_fallback(self) -> None:
        entity = "climate.living_room"
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "confirmation_pending", {
            "expected": {entity: {"__not_off__": True}},
            "observed": {entity: {"__not_off__": "heat"}},
        })
        evidence = self.manager.snapshot(self.runtime)["units"][entity]["delivery"]["confirmation"]
        self.assertEqual({entity: {"__not_off__": True}}, evidence["expected"])
        self.assertEqual({entity: {"__not_off__": "heat"}}, evidence["observed"])

    def test_unconfirmed_warning_replaces_only_its_same_legacy_comparison(self) -> None:
        entity = "climate.living_room"
        mismatches = {"temperature": {"expected": 21.5, "observed": 22}}
        self.runtime["climate_manager"] = SimpleNamespace(
            command_settling_diagnostics=lambda _entity: {"mismatches": mismatches},
        )
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "unconfirmed", {
            "retry_count": 2, "expected": {entity: {"temperature": 21.5}},
        })
        unit = self.manager.snapshot(self.runtime)["units"][entity]
        self.assertIn("delivery_unconfirmed", [issue["code"] for issue in unit["issues"]])
        self.assertNotIn("command_settling_mismatch", [issue["code"] for issue in unit["issues"]])
        self.assertEqual(mismatches, unit["command_settling"]["mismatches"])

    def test_unconfirmed_warning_does_not_hide_an_unrelated_legacy_field(self) -> None:
        entity = "climate.living_room"
        self.runtime["climate_manager"] = SimpleNamespace(
            command_settling_diagnostics=lambda _entity: {"mismatches": {
                "temperature": {"expected": 21.5, "observed": 22},
                "hvac_mode": {"expected": "cool", "observed": "heat"},
            }},
        )
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "unconfirmed", {
            "retry_count": 2, "expected": {entity: {"temperature": 21.5}},
        })
        unit = self.manager.snapshot(self.runtime)["units"][entity]
        self.assertIn("delivery_unconfirmed", [issue["code"] for issue in unit["issues"]])
        self.assertIn("command_settling_mismatch", [issue["code"] for issue in unit["issues"]])

    def test_unconfirmed_warning_does_not_hide_a_different_legacy_target(self) -> None:
        entity = "climate.living_room"
        self.runtime["climate_manager"] = SimpleNamespace(
            command_settling_diagnostics=lambda _entity: {"mismatches": {
                "temperature": {"expected": 24, "observed": 22},
            }},
        )
        self.manager.observe_delivery(entity, "success")
        self.manager.observe_delivery(entity, "unconfirmed", {
            "retry_count": 2, "expected": {entity: {"temperature": 21.5}},
        })
        unit = self.manager.snapshot(self.runtime)["units"][entity]
        self.assertIn("command_settling_mismatch", [issue["code"] for issue in unit["issues"]])

    def test_snapshot_includes_heat_cool_runtime_evidence(self) -> None:
        unit = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertIn("heat_cool", unit["capabilities"]["hvac_modes"])
        self.assertEqual("heat_cool", unit["intent"]["hvac_mode"])
        self.assertEqual("sensor.private_room", unit["sensors"][0]["entity_id"])
        self.assertEqual("weekday", unit["effective_setup"]["profile_owner_id"])
        self.assertEqual("profile", unit["effective_setup"]["schedule_source"])

    def test_schedule_waiting_and_invalid_resolution_reach_overall_diagnostics(self) -> None:
        entity = "climate.living_room"
        resolution = {"status": "waiting_capabilities", "message": "HVAC modes not yet reported"}
        reader = Mock(side_effect=lambda _entity: resolution)
        self.runtime["scheduler"].get_schedule_resolution_status = reader
        for state, severity, code in (
            ("waiting_capabilities", "warning", "schedule_waiting_for_capabilities"),
            ("invalid", "error", "schedule_incompatible"),
        ):
            with self.subTest(state=state):
                resolution["status"] = state
                snapshot = self.manager.snapshot(self.runtime)
                unit = snapshot["units"][entity]
                self.assertEqual(snapshot["overall"]["status"], severity)
                self.assertEqual(unit["status"], severity)
                self.assertIn({"code": code, "severity": severity,
                               "message": resolution["message"]}, unit["issues"])
                self.assertEqual(unit["schedule_resolution"], resolution)
                unit["schedule_resolution"]["status"] = "changed_by_reader"
                self.assertEqual(resolution["status"], state)
        reader.assert_called_with(entity)

    def test_recovered_resolution_clears_schedule_issue_without_delivery(self) -> None:
        resolution = {"status": "waiting_capabilities", "message": "Capabilities unavailable"}
        self.runtime["scheduler"].get_schedule_resolution_status = lambda _: resolution
        self.assertEqual(self.manager.snapshot(self.runtime)["overall"]["status"], "warning")
        resolution.clear()
        resolution["status"] = "ready"
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual(snapshot["overall"]["status"], "ok")
        unit = snapshot["units"]["climate.living_room"]
        self.assertEqual(unit["delivery"]["status"], "idle")
        self.assertEqual(unit["issues"], [])

    def test_group_members_use_logical_schedule_resolution(self) -> None:
        reader = Mock(return_value={"status": "invalid", "message": "Group target is incompatible"})
        self.runtime["scheduler"].owner_for_entity = lambda _: "group.room"
        self.runtime["scheduler"].get_schedule_resolution_status = reader
        self.manager._runtime = self.runtime
        # Exercise the per-member reader with the physical state and logical zone.
        zone = self.runtime["storage"].data["zones"]["climate.living_room"]
        unit = self.manager._unit_snapshot("climate.living_room", zone,
            self.runtime["storage"].data, {}, {}, {}, self.runtime["scheduler"])
        reader.assert_called_once_with("group.room")
        self.assertEqual(unit["status"], "error")
        self.assertIn("schedule_incompatible", [issue["code"] for issue in unit["issues"]])

    def test_snapshot_surfaces_persistent_command_settling_mismatch(self) -> None:
        self.runtime["climate_manager"] = SimpleNamespace(
            command_settling_diagnostics=lambda _entity_id: {
                "active": False,
                "fields": [],
                "mismatches": {
                    "temperature": {"expected": 21.0, "observed": 19.0}
                },
                "window_seconds": 45.0,
            }
        )

        snapshot = self.manager.snapshot(self.runtime)
        unit = snapshot["units"]["climate.living_room"]

        self.assertEqual("warning", unit["status"])
        self.assertIn(
            {"severity": "warning", "code": "command_settling_mismatch"},
            unit["issues"],
        )
        self.assertEqual(
            19.0,
            unit["command_settling"]["mismatches"]["temperature"]["observed"],
        )

    def test_snapshot_keeps_room_assist_step_alignment_evidence(self) -> None:
        self.runtime["scheduler"].get_room_sensor_assist_statuses = lambda: {
            "climate.living_room": {
                "status": "assisting",
                "applied_temperature": 24.0,
                "pre_step_temperature": 23.9,
                "target_temp_step": 0.5,
            }
        }

        room_assist = self.manager.snapshot(self.runtime)["units"][
            "climate.living_room"
        ]["room_assist"]

        self.assertEqual(23.9, room_assist["pre_step_temperature"])
        self.assertEqual(0.5, room_assist["target_temp_step"])

    def test_snapshot_preserves_humidex_temperature_range_position(self) -> None:
        comfort = self.manager.snapshot(self.runtime)["units"][
            "climate.living_room"
        ]["comfort"]["derived_metrics"]

        self.assertEqual(
            "above",
            comfort["humidex"]["temperature_range_position"],
        )
        self.assertNotIn(
            "temperature_range_position",
            comfort["absolute_humidity"],
        )

    def test_outdoor_references_report_and_watch_only_effective_sensors(self) -> None:
        data = self.runtime["storage"].data
        data["settings"] = {"outdoor_sensors": {
            "temperature_entity_id": "sensor.roof", "humidity_entity_id": "sensor.roof_rh",
        }}
        zone = data["zones"]["climate.living_room"]
        zone["comfort"].update(
            enabled=True, outdoor_comparison_enabled=True,
            outdoor_temperature_entity_id="sensor.local", use_global_outdoor_humidity=True,
            outdoor_humidity_entity_id="sensor.dormant_rh",
        )
        zone["preconditioning"].update(
            enabled=True, use_outdoor_temperature=True, use_global_outdoor_temperature=True,
            outdoor_temperature_entity_id="sensor.dormant",
        )
        self.manager._runtime = self.runtime
        self.assertEqual(set(self.manager._active_associated_sensor_ids()), {
            "sensor.private_room", "sensor.local", "sensor.roof", "sensor.roof_rh",
        })
        data["settings"]["outdoor_sensors"]["temperature_entity_id"] = "sensor.new"
        unit = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertEqual({row["purpose"]: row["entity_id"] for row in unit["sensors"]}, {
            "room_temperature": "sensor.private_room", "outdoor_temperature": "sensor.new",
            "comfort_outdoor_temperature": "sensor.local", "comfort_outdoor_humidity": "sensor.roof_rh",
        })

    def test_snapshot_preserves_outdoor_comparison_contract(self) -> None:
        outdoor = self.manager.snapshot(self.runtime)["units"][
            "climate.living_room"
        ]["comfort"]["outdoor"]

        self.assertEqual(outdoor["data_quality"], "complete")
        self.assertEqual(outdoor["indoor_absolute_humidity"]["value"], 9.81)
        self.assertEqual(outdoor["guidance_thresholds"]["temperature_delta"], 1.0)
        self.assertEqual(
            outdoor["comparison"]["temperature"]["potential"], "cooling"
        )

    def test_active_issues_centralizes_global_and_unit_evidence(self) -> None:
        self.runtime["operation_recovery"] = {"operation": "import"}
        self.hass.states["climate.living_room"].state = "unavailable"

        issues = self.manager.active_issues(self.runtime)

        self.assertIn(
            {"severity": "error", "code": "operation_recovery_required"},
            issues,
        )
        self.assertIn(
            {
                "entity_id": "climate.living_room",
                "severity": "warning",
                "code": "entity_unavailable",
            },
            issues,
        )

    def test_automation_summary_is_compact_and_contains_no_raw_errors(self) -> None:
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()
        self.manager.observe_delivery(
            "climate.living_room",
            "exhausted",
            {"message": "secret device failure"},
        )

        summary = self.manager.automation_summary()

        self.assertEqual("error", summary["status"])
        self.assertEqual("auto", summary["scheduler_mode"])
        self.assertEqual("scheduled", summary["scheduler_status"])
        self.assertEqual(1, summary["unit_counts"]["error"])
        self.assertEqual(["delivery_exhausted"], summary["issue_codes"])
        self.assertNotIn("secret device failure", str(summary))

    def test_zone_delivery_diagnostics_is_idle_after_startup(self) -> None:
        self.assertEqual(
            {
                "status": "idle",
                "updated_at": None,
                "retry_count": 0,
                "last_error_at": None,
                "last_error_code": None,
            },
            self.manager.zone_delivery_diagnostics("climate.living_room"),
        )

    def test_zone_delivery_diagnostics_exposes_unavailable(self) -> None:
        self.manager.observe_delivery("climate.living_room", "unavailable")

        status = self.manager.zone_delivery_diagnostics("climate.living_room")

        self.assertEqual("unavailable", status["status"])
        self.assertIsNone(status["last_error_code"])
        self.assertIsNone(status["last_error_at"])

    def test_unknown_delivery_status_uses_a_stable_public_fallback(self) -> None:
        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager.observe_delivery("climate.living_room", "future_internal_state")

        status = self.manager.zone_delivery_diagnostics("climate.living_room")

        self.assertEqual("failed", status["status"])
        self.assertEqual("unknown_delivery_status", status["last_error_code"])
        self.assertEqual(status["updated_at"], status["last_error_at"])

    def test_turn_off_does_not_report_a_temperature_unit_or_target(self) -> None:
        self.manager.observe_target_applied(
            {
                "entity_id": "climate.living_room",
                "source": "scheduled_event",
                "action": "turn_off",
                "temperature": None,
            }
        )

        status = self.manager.zone_delivery_diagnostics("climate.living_room")

        self.assertEqual("turn_off", status["last_accepted_action"])
        self.assertIsNone(status["last_accepted_temperature"])
        self.assertIsNone(status["last_accepted_temperature_unit"])

    def test_zone_delivery_diagnostics_flattens_safe_runtime_evidence(self) -> None:
        self.manager.observe_delivery(
            "climate.living_room",
            "failed",
            {"message": "private device detail"},
        )
        self.manager.observe_target_applied(
            {
                "entity_id": "climate.living_room",
                "source": "scheduled_event",
                "action": "set_temperature",
                "hvac_mode": "heat_cool",
                "target_temp_low": 20,
                "target_temp_high": 24,
            }
        )
        self.manager.observe_delivery(
            "climate.living_room", "success", {"retry_count": 0}
        )

        status = self.manager.zone_delivery_diagnostics("climate.living_room")

        self.assertEqual("success", status["status"])
        self.assertEqual("failed", status["last_error_code"])
        self.assertEqual("automatic", status["last_accepted_source"])
        self.assertEqual("set_temperature", status["last_accepted_action"])
        self.assertEqual("heat_cool", status["last_accepted_hvac_mode"])
        self.assertEqual("°C", status["last_accepted_temperature_unit"])
        self.assertEqual(20, status["last_accepted_target_temp_low"])
        self.assertEqual(24, status["last_accepted_target_temp_high"])
        self.assertNotIn("private device detail", str(status))

    def test_public_event_cannot_replace_trusted_target_evidence(self) -> None:
        self.manager.observe_target_applied(
            {
                "entity_id": "climate.living_room",
                "source": "service_set_temperature",
                "action": "set_temperature",
                "temperature": 21,
            }
        )

        self.manager._handle_event(
            SimpleNamespace(
                data={
                    "domain": "velair",
                    "event": "climate_target_applied",
                    "entity_id": "climate.living_room",
                    "source": "forged",
                    "action": "set_temperature",
                    "temperature": 99,
                },
                time_fired=None,
            )
        )

        status = self.manager.zone_delivery_diagnostics("climate.living_room")
        self.assertEqual("manual", status["last_accepted_source"])
        self.assertEqual(21, status["last_accepted_temperature"])

    def test_mode_service_is_classified_as_manual_delivery(self) -> None:
        self.manager.observe_target_applied(
            {
                "entity_id": "climate.living_room",
                "action": "set_hvac_mode",
                "hvac_mode": "auto",
                "source": "service_set_hvac_mode",
            }
        )

        status = self.manager.zone_delivery_diagnostics("climate.living_room")
        self.assertEqual("manual", status["last_accepted_source"])
        self.assertEqual("set_hvac_mode", status["last_accepted_action"])
        self.assertEqual("auto", status["last_accepted_hvac_mode"])
        self.assertIsNone(status["last_accepted_temperature"])

    def test_terminal_delivery_keeps_retry_count(self) -> None:
        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager.observe_delivery(
            "climate.living_room", "retrying", {"retry_count": 1}
        )
        self.manager.observe_delivery(
            "climate.living_room", "success", {"retry_count": 1}
        )
        self.assertEqual(
            1,
            self.manager.zone_delivery_diagnostics("climate.living_room")[
                "retry_count"
            ],
        )

        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager.observe_delivery(
            "climate.living_room", "retrying", {"retry_count": 2}
        )
        self.manager.observe_delivery(
            "climate.living_room", "exhausted", {"retry_count": 2}
        )
        status = self.manager.zone_delivery_diagnostics("climate.living_room")
        self.assertEqual("exhausted", status["status"])
        self.assertEqual(2, status["retry_count"])

        self.manager.observe_delivery(
            "climate.living_room", "unavailable", {"retry_count": 0}
        )
        status = self.manager.zone_delivery_diagnostics("climate.living_room")
        self.assertEqual("unavailable", status["status"])
        self.assertEqual(0, status["retry_count"])

        self.manager.observe_delivery(
            "climate.living_room",
            "invalid_intent",
            {"retry_count": 2},
        )
        status = self.manager.zone_delivery_diagnostics("climate.living_room")
        self.assertEqual("invalid_intent", status["status"])
        self.assertEqual(2, status["retry_count"])

    def test_data_reset_clears_delivery_and_last_accepted_evidence(self) -> None:
        self.manager.observe_delivery(
            "climate.living_room",
            "failed",
            {"message": "private device detail"},
        )
        self.manager.observe_target_applied(
            {
                "entity_id": "climate.living_room",
                "source": "scheduled_event",
                "action": "set_temperature",
                "hvac_mode": "cool",
                "temperature": 24,
            }
        )

        self.manager.async_reset_runtime_evidence()

        self.assertEqual(
            {
                "status": "idle",
                "updated_at": None,
                "retry_count": 0,
                "last_error_at": None,
                "last_error_code": None,
            },
            self.manager.zone_delivery_diagnostics("climate.living_room"),
        )
        self.assertEqual([], self.manager.snapshot(self.runtime)["history"])

    def test_issue_events_use_startup_baseline_dedupe_and_resolution(self) -> None:
        self.hass.states["climate.living_room"].state = "unavailable"
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()
        self.hass.bus.async_fire.assert_not_called()

        self.hass.states["climate.living_room"].state = "heat_cool"
        self.manager._handle_climate_state_change(
            SimpleNamespace(
                data={
                    "entity_id": "climate.living_room",
                    "old_state": SimpleNamespace(state="unavailable"),
                    "new_state": SimpleNamespace(state="heat_cool"),
                }
            )
        )
        self.manager.observe_delivery(
            "climate.living_room", "exhausted", {"message": "private"}
        )
        self.manager.observe_delivery(
            "climate.living_room", "exhausted", {"message": "private again"}
        )
        self.manager.observe_delivery("climate.living_room", "success")

        payloads = [call.args[1] for call in self.hass.bus.async_fire.call_args_list]
        self.assertEqual(
            ["resolved", "detected", "resolved"],
            [payload["change"] for payload in payloads],
        )
        self.assertEqual("entity_unavailable", payloads[0]["code"])
        self.assertEqual("delivery_exhausted", payloads[1]["code"])
        self.assertEqual("error", payloads[1]["severity"])
        self.assertEqual("climate.living_room", payloads[1]["entity_id"])
        self.assertNotIn("message", payloads[1])
        self.assertNotIn("private", str(payloads))

    def test_second_issue_is_detected_while_overall_remains_error(self) -> None:
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()
        self.manager.observe_delivery("climate.living_room", "exhausted")
        self.assertEqual("error", self.manager.automation_summary()["status"])

        old_state = self.hass.states.pop("climate.living_room")
        self.manager._handle_climate_state_change(
            SimpleNamespace(
                data={
                    "entity_id": "climate.living_room",
                    "old_state": old_state,
                    "new_state": None,
                }
            )
        )

        payloads = [call.args[1] for call in self.hass.bus.async_fire.call_args_list]
        self.assertEqual("error", self.manager.automation_summary()["status"])
        self.assertEqual(
            ["delivery_exhausted", "entity_missing"],
            [payload["code"] for payload in payloads],
        )
        self.assertTrue(all(payload["change"] == "detected" for payload in payloads))

    def test_operation_recovery_reaches_diagnostic_issue_event(self) -> None:
        self.runtime["diagnostics"] = self.manager
        self.runtime["scheduler"].set_temperature_migration_blocked = Mock()
        self.runtime["operation_active"] = "data_reset"
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()

        api_module._mark_operation_recovery(
            self.runtime,
            "data_reset",
            RuntimeError("private recovery details"),
        )

        payload = self.hass.bus.async_fire.call_args.args[1]
        self.assertEqual("diagnostic_issue_changed", payload["event"])
        self.assertEqual("detected", payload["change"])
        self.assertEqual("error", payload["severity"])
        self.assertEqual("operation_recovery_required", payload["code"])
        self.assertNotIn("private recovery details", str(payload))

    def test_diagnostic_issue_event_does_not_echo_into_history(self) -> None:
        before = list(self.manager.snapshot(self.runtime)["history"])
        self.manager._handle_event(
            SimpleNamespace(
                data={
                    "domain": "velair",
                    "event": "diagnostic_issue_changed",
                    "change": "detected",
                    "severity": "warning",
                    "code": "entity_unavailable",
                    "entity_id": "climate.living_room",
                }
            )
        )
        self.assertEqual(before, self.manager.snapshot(self.runtime)["history"])

    def test_associated_sensor_issue_event_keeps_purpose_not_sensor_id(self) -> None:
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()
        preconditioning = self.runtime["storage"].data["zones"][
            "climate.living_room"
        ]["preconditioning"]
        preconditioning["enabled"] = True
        self.hass.states["sensor.private_room"].state = "unavailable"

        self.manager._handle_scheduler_update()

        payload = self.hass.bus.async_fire.call_args.args[1]
        self.assertEqual("diagnostic_issue_changed", payload["event"])
        self.assertEqual("associated_sensor_unavailable", payload["code"])
        self.assertEqual("room_temperature", payload["purpose"])
        self.assertEqual("climate.living_room", payload["entity_id"])
        self.assertNotIn("sensor.private_room", str(payload))

    def test_direct_active_sensor_changes_emit_detected_and_resolved(self) -> None:
        zone = self.runtime["storage"].data["zones"]["climate.living_room"]
        zone["preconditioning"].update(
            {
                "enabled": True,
                "use_outdoor_temperature": True,
                "outdoor_temperature_entity_id": "sensor.outdoor",
            }
        )
        zone["comfort"] = {
            "enabled": True,
            "temperature_entity_id": "sensor.comfort_temperature",
            "humidity_enabled": True,
            "humidity_entity_id": "sensor.comfort_humidity",
            "co2_entity_id": "sensor.comfort_co2",
        }
        expected = {
            "sensor.private_room": "room_temperature",
            "sensor.outdoor": "outdoor_temperature",
            "sensor.comfort_temperature": "comfort_temperature",
            "sensor.comfort_humidity": "comfort_humidity",
            "sensor.comfort_co2": "comfort_co2",
        }
        for entity_id in expected:
            self.hass.states[entity_id] = SimpleNamespace(state="20", attributes={})
        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()

        for entity_id, purpose in expected.items():
            with self.subTest(entity_id=entity_id):
                self.hass.states[entity_id].state = "unavailable"
                self.manager._handle_associated_sensor_state_change(
                    SimpleNamespace(data={"entity_id": entity_id})
                )
                detected = self.hass.bus.async_fire.call_args.args[1]
                self.assertEqual("detected", detected["change"])
                self.assertEqual("associated_sensor_unavailable", detected["code"])
                self.assertEqual(purpose, detected["purpose"])

                self.hass.states[entity_id].state = "20"
                self.manager._handle_associated_sensor_state_change(
                    SimpleNamespace(data={"entity_id": entity_id})
                )
                resolved = self.hass.bus.async_fire.call_args.args[1]
                self.assertEqual("resolved", resolved["change"])
                self.assertEqual(purpose, resolved["purpose"])

    def test_inactive_associated_sensors_are_not_watched_or_reported(self) -> None:
        zone = self.runtime["storage"].data["zones"]["climate.living_room"]
        zone["preconditioning"].update(
            {
                "enabled": False,
                "room_sensor_assist_enabled": False,
                "use_outdoor_temperature": True,
                "outdoor_temperature_entity_id": "sensor.inactive_outdoor",
            }
        )
        zone["comfort"] = {
            "enabled": False,
            "temperature_entity_id": "sensor.inactive_comfort",
        }
        self.hass.states["sensor.inactive_outdoor"] = SimpleNamespace(
            state="unavailable", attributes={}
        )
        self.hass.states["sensor.inactive_comfort"] = SimpleNamespace(
            state="unavailable", attributes={}
        )

        self.manager.async_start(self.runtime)
        self.manager.async_finish_startup()

        self.assertEqual((), self.manager._associated_sensor_ids)
        self.assertEqual([], self.manager.active_issues(self.runtime))
        self.manager._handle_associated_sensor_state_change(SimpleNamespace(data={}))
        self.hass.bus.async_fire.assert_not_called()

    def test_associated_sensor_listener_refreshes_and_unloads_safely(self) -> None:
        zone = self.runtime["storage"].data["zones"]["climate.living_room"]
        zone["preconditioning"].update(
            {
                "enabled": True,
                "use_outdoor_temperature": True,
                "outdoor_temperature_entity_id": "sensor.outdoor",
            }
        )
        climate_unsub = Mock()
        sensor_unsub = Mock()
        replacement_unsub = Mock()
        with patch.object(
            diagnostics_module,
            "async_track_state_change_event",
            side_effect=[climate_unsub, sensor_unsub, replacement_unsub],
        ) as track:
            self.manager.async_start(self.runtime)
            self.assertEqual(
                ("sensor.outdoor", "sensor.private_room"),
                self.manager._associated_sensor_ids,
            )
            self.assertEqual(2, track.call_count)

            zone["preconditioning"]["room_temperature_entity_id"] = None
            self.manager._handle_scheduler_update()
            sensor_unsub.assert_called_once_with()
            self.assertEqual(("sensor.outdoor",), self.manager._associated_sensor_ids)
            self.assertEqual(3, track.call_count)

            self.manager.async_stop()

        climate_unsub.assert_called_once_with()
        replacement_unsub.assert_called_once_with()
        self.assertEqual((), self.manager._associated_sensor_ids)

    def test_history_is_explicitly_bounded(self) -> None:
        for index in range(diagnostics_module.DIAGNOSTIC_HISTORY_LIMIT + 10):
            self.manager.observe_delivery(
                "climate.living_room",
                "failed",
                {"message": f"failure {index}"},
            )
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual(
            diagnostics_module.DIAGNOSTIC_HISTORY_LIMIT,
            len(snapshot["history"]),
        )
        self.assertNotIn("history", snapshot["units"]["climate.living_room"])

    def test_export_replaces_climate_and_sensor_ids(self) -> None:
        report = self.manager.export_snapshot(self.runtime)
        serialized = str(report)
        self.assertNotIn("climate.living_room", serialized)
        self.assertNotIn("sensor.private_room", serialized)
        self.assertIn("climate_unit_1", serialized)
        self.assertNotIn("private-pause", serialized)
        self.assertIn("2026-08-17T22:10:12.345678+00:00", serialized)
        self.assertNotIn("Weekday", serialized)
        self.assertNotIn("Home", serialized)
        self.assertTrue(report["privacy"]["entity_ids_redacted"])
        self.assertTrue(report["privacy"]["operational_identifiers_redacted"])
        self.assertTrue(report["privacy"]["review_before_sharing"])

    def test_export_can_keep_entity_ids_but_still_redacts_operational_ids(self) -> None:
        report = self.manager.export_snapshot(
            self.runtime,
            redact_entity_ids=False,
        )
        serialized = str(report)

        self.assertFalse(report["privacy"]["entity_ids_redacted"])
        self.assertTrue(report["privacy"]["operational_identifiers_redacted"])
        self.assertTrue(report["privacy"]["review_before_sharing"])
        self.assertIn("climate.living_room", serialized)
        self.assertIn("sensor.private_room", serialized)
        self.assertNotIn("private-pause", serialized)
        self.assertNotIn("Weekday", serialized)
        self.assertNotIn("Home", serialized)

    def test_home_assistant_standard_diagnostics_always_uses_safe_default(self) -> None:
        with patch.object(
            sys.modules["custom_components.velair"],
            "VelairConfigEntry",
            object,
            create=True,
        ):
            ha_diagnostics = importlib.import_module(
                "custom_components.velair.diagnostics"
            )
        manager = Mock()
        manager.export_snapshot.return_value = {
            "privacy": {"entity_ids_redacted": True},
        }
        runtime = {"diagnostics": manager}
        entry = SimpleNamespace(
            domain="velair",
            entry_id="entry",
            runtime_data=SimpleNamespace(diagnostics=manager),
            version=1,
        )
        hass = SimpleNamespace(data={"velair": {"entry": runtime}})

        result = asyncio.run(
            ha_diagnostics.async_get_config_entry_diagnostics(hass, entry)
        )

        manager.export_snapshot.assert_called_once_with(runtime)
        self.assertTrue(result["privacy"]["entity_ids_redacted"])

    def test_export_redacts_runtime_pause_and_profile_identifiers(self) -> None:
        self.runtime["scheduler"].get_zone_runtime_statuses = lambda: {
            "climate.living_room": {
                "state": "paused",
                "pause_ids": ["private-window", "private-manual"],
                "profile_id": "private-profile",
            }
        }
        serialized = str(self.manager.export_snapshot(self.runtime))
        self.assertNotIn("private-window", serialized)
        self.assertNotIn("private-manual", serialized)
        self.assertNotIn("private-profile", serialized)

    def test_export_redacts_entity_ids_embedded_in_free_text(self) -> None:
        self.manager.observe_delivery(
            "climate.living_room", "failed", {"message": "example.com"}
        )
        self.manager.observe_delivery(
            "climate.living_room", "failed", {"message": "homeassistant.core"}
        )
        self.manager.observe_delivery(
            "climate.living_room", "failed", {"message": "sensor.exact_only"}
        )
        self.manager.observe_delivery(
            "climate.living_room",
            "failed",
            {
                "message": (
                    "climate.living_room failed while reading sensor.embedded_only "
                    "and sensor.private_room; "
                    "retry climate.living_room; keep homeassistant.core and example.com"
                )
            },
        )

        serialized = str(self.manager.export_snapshot(self.runtime))

        self.assertNotIn("climate.living_room", serialized)
        self.assertNotIn("sensor.embedded_only", serialized)
        self.assertNotIn("sensor.exact_only", serialized)
        self.assertNotIn("sensor.private_room", serialized)
        self.assertIn("associated_entity_2", serialized)
        self.assertIn(
            "climate_unit_1 failed while reading associated_entity_1 "
            "and associated_entity_3; "
            "retry climate_unit_1; keep homeassistant.core and example.com",
            serialized,
        )
        self.assertIn("homeassistant.core", serialized)
        self.assertIn("example.com", serialized)

    def test_delivery_issue_clears_after_success(self) -> None:
        self.manager.observe_delivery("climate.living_room", "exhausted", {"message": "limit"})
        failed = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertEqual("error", failed["status"])
        self.assertIn("delivery_exhausted", {item["code"] for item in failed["issues"]})
        self.manager.observe_delivery("climate.living_room", "success")
        recovered = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertEqual("ok", recovered["status"])
        self.assertEqual("exhausted", recovered["delivery"]["last_error"]["code"])
        self.assertNotIn(
            "delivery_exhausted",
            {item["code"] for item in recovered["issues"]},
        )

    def test_delivery_error_is_not_downgraded_by_capability_warning(self) -> None:
        climate = self.hass.states["climate.living_room"]
        climate.attributes.pop("min_temp")
        climate.attributes.pop("max_temp")
        self.manager.observe_delivery("climate.living_room", "exhausted")
        unit = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertEqual("error", unit["status"])

    def test_associated_sensor_problem_is_visible(self) -> None:
        self.runtime["storage"].data["zones"]["climate.living_room"][
            "preconditioning"
        ]["enabled"] = True
        self.hass.states["sensor.private_room"].state = "unavailable"
        unit = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertEqual("warning", unit["status"])
        self.assertIn(
            "associated_sensor_unavailable",
            {item["code"] for item in unit["issues"]},
        )

    def test_inactive_configured_sensor_is_listed_without_issue(self) -> None:
        self.hass.states["sensor.private_room"].state = "unavailable"
        unit = self.manager.snapshot(self.runtime)["units"]["climate.living_room"]
        self.assertFalse(unit["sensors"][0]["active"])
        self.assertNotIn(
            "associated_sensor_unavailable",
            {item["code"] for item in unit["issues"]},
        )

    def test_notifications_are_deferred_and_coalesced(self) -> None:
        callbacks = []
        self.hass.loop.call_soon = callbacks.append
        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager.observe_delivery("climate.living_room", "retrying", {"retry_count": 1})
        self.assertEqual(1, len(callbacks))
        callbacks.pop()()
        self.manager.observe_delivery(
            "climate.living_room", "retrying", {"retry_count": 2}
        )
        self.assertEqual(1, len(callbacks))

    def test_disabled_history_category_is_filtered_before_insertion(self) -> None:
        asyncio.run(
            self.manager.async_update_history_categories(
                [
                    category
                    for category in diagnostics_module.DIAGNOSTIC_HISTORY_CATEGORIES
                    if category != "delivery"
                ]
            )
        )
        self.manager.observe_delivery(
            "climate.living_room", "failed", {"message": "temporary"}
        )
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual([], snapshot["history"])
        self.assertEqual("failed", snapshot["units"]["climate.living_room"]["delivery"]["status"])
        self.assertIn(
            "delivery_failed",
            {item["code"] for item in snapshot["units"]["climate.living_room"]["issues"]},
        )

    def test_disabling_category_removes_retained_entries(self) -> None:
        self.manager.observe_delivery("climate.living_room", "failed")
        self.assertEqual(1, len(self.manager.snapshot(self.runtime)["history"]))
        asyncio.run(
            self.manager.async_update_history_categories(
                [
                    category
                    for category in diagnostics_module.DIAGNOSTIC_HISTORY_CATEGORIES
                    if category != "delivery"
                ]
            )
        )
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual([], snapshot["history"])
        self.assertFalse(snapshot["history_policy"]["categories"]["delivery"])

    def test_unknown_events_default_to_control_history(self) -> None:
        event = SimpleNamespace(
            data={
                "domain": "velair",
                "event": "future_control_event",
                "entity_id": "climate.living_room",
            },
            time_fired=None,
        )
        self.manager._handle_event(event)
        item = self.manager.snapshot(self.runtime)["history"][0]
        self.assertEqual("control", item["category"])

    def test_manual_control_events_keep_only_safe_diagnostic_evidence(self) -> None:
        self.manager._handle_event(
            SimpleNamespace(
                data={
                    "domain": "velair",
                    "event": "external_climate_change_detected",
                    "entity_id": "climate.living_room",
                    "changed_fields": ["hvac_mode", "temperature", "entity_id", 42],
                    "control_mode": "manual",
                    "previous_control_mode": "automatic",
                    "policy": "for_duration",
                    "duration_minutes": 45,
                    "started_at": "2026-08-20T10:00:00+00:00",
                    "until": "2026-08-20T10:45:00+00:00",
                    "previous": {
                        "hvac_mode": "heat",
                        "temperature": 20.0,
                        "target_temp_low": float("nan"),
                        "context_id": "private-context",
                    },
                    "current": {
                        "hvac_mode": "cool",
                        "temperature": 22.0,
                        "target_temp_high": float("inf"),
                        "user_id": "private-user",
                    },
                    "context": {"id": "private-context"},
                },
                time_fired=None,
            )
        )
        item = self.manager.snapshot(self.runtime)["history"][0]
        self.assertEqual("control", item["category"])
        self.assertEqual(["hvac_mode", "temperature"], item["data"]["changed_fields"])
        self.assertEqual(
            {"hvac_mode": "heat", "temperature": 20.0},
            item["data"]["previous"],
        )
        self.assertEqual(
            {"hvac_mode": "cool", "temperature": 22.0},
            item["data"]["current"],
        )
        self.assertEqual("for_duration", item["data"]["policy"])
        self.assertEqual(45, item["data"]["duration_minutes"])
        self.assertEqual("manual", item["data"]["control_mode"])
        self.assertEqual("automatic", item["data"]["previous_control_mode"])
        self.assertEqual("2026-08-20T10:00:00+00:00", item["data"]["started_at"])
        self.assertEqual("2026-08-20T10:45:00+00:00", item["data"]["until"])
        self.assertNotIn("context", item["data"])
        self.assertNotIn("private", str(item["data"]))


    def test_external_change_history_includes_runtime_context(self) -> None:
        self.manager.observe_target_applied(
            {
                "domain": "velair",
                "event": "climate_target_applied",
                "entity_id": "climate.living_room",
                "source": "current_schedule",
                "action": "set_temperature",
                "hvac_mode": "heat",
                "temperature": 20.0,
            }
        )
        self.manager.observe_delivery("climate.living_room", "success")
        self.manager.async_start(self.runtime)
        self.runtime["climate_manager"] = SimpleNamespace(
            command_settling_diagnostics=lambda _entity_id: {
                "active": False,
                "fields": [],
                "mismatches": {},
                "window_seconds": 45.0,
            }
        )

        self.manager._handle_event(
            SimpleNamespace(
                data={
                    "domain": "velair",
                    "event": "external_climate_change_detected",
                    "entity_id": "climate.living_room",
                    "changed_fields": ["temperature"],
                    "previous": {"temperature": 20.0},
                    "current": {"temperature": 21.0},
                    "policy": "until_next_block",
                    "ha_context": {
                        "has_context_id": True,
                        "has_parent_id": False,
                        "has_user_id": True,
                    },
                },
                time_fired=None,
            )
        )

        item = self.manager.snapshot(self.runtime)["history"][0]
        self.assertEqual(
            {
                "has_context_id": True,
                "has_parent_id": False,
                "has_user_id": True,
            },
            item["data"]["ha_context"],
        )
        diagnostics_context = item["data"]["diagnostics_context"]
        self.assertEqual("success", diagnostics_context["delivery"]["status"])
        self.assertEqual("heat_cool", diagnostics_context["intent"]["hvac_mode"])
        self.assertEqual("ready", diagnostics_context["room_assist"]["status"])
        self.assertEqual({}, diagnostics_context["command_settling"]["mismatches"])
        self.assertEqual(
            "current_schedule",
            diagnostics_context["last_application"]["source"],
        )
        self.assertIsInstance(
            diagnostics_context["last_application_age_seconds"], int
        )
    def test_zone_control_changed_remains_in_control_category(self) -> None:
        self.manager._handle_event(
            SimpleNamespace(
                data={
                    "domain": "velair",
                    "event": "zone_control_changed",
                    "entity_id": "climate.living_room",
                    "control_mode": "automatic",
                    "previous_control_mode": "manual",
                    "reason": "resumed",
                },
                time_fired=None,
            )
        )
        item = self.manager.snapshot(self.runtime)["history"][0]
        self.assertEqual("control", item["category"])
        self.assertEqual("automatic", item["data"]["control_mode"])
        self.assertEqual("manual", item["data"]["previous_control_mode"])

    def test_planned_return_snapshot_error_policy_and_report_redaction(self) -> None:
        self.runtime['scheduler'].get_planned_return_status = lambda: {
            'state': 'error', 'error': 'Unknown return mode: private_holiday',
            'away_mode_id': 'private_holiday', 'destination_mode_id': 'private_home',
            'origin': 'manual', 'episode_active': True, 'can_start': True,
        }
        self.runtime['storage'].data['planned_return'] = {'enabled': False}
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual(snapshot['overall']['status'], 'error')
        self.assertIn({'severity': 'error', 'code': 'planned_return_error'}, snapshot['overall']['issues'])
        self.assertFalse(snapshot['planned_return']['weekly_enabled'])
        self.assertEqual(snapshot['planned_return']['away_mode_id'], 'private_holiday')
        for redact in (True, False):
            report = self.manager.export_snapshot(self.runtime, redact_entity_ids=redact)['diagnostics']
            self.assertEqual(report['planned_return']['away_mode_id'], 'REDACTED')
            self.assertEqual(report['planned_return']['destination_mode_id'], 'REDACTED')
            self.assertEqual(report['planned_return']['error'], 'REDACTED')
            self.assertNotIn('private_holiday', repr(report))

    def test_planned_return_history_safe_fields_bounded_and_disabled(self) -> None:
        self.manager._history_categories['planned_return'] = False
        event = SimpleNamespace(data={'domain': 'velair', 'event': 'planned_return_changed',
            'transition': 'error', 'reason': 'transition_failed', 'error': 'private detail',
            'unsafe': 'private', 'away_mode_id': 'holiday'}, time_fired=None)
        self.manager._handle_event(event)
        self.assertEqual(len(self.manager._history), 0)
        self.manager._history_categories['planned_return'] = True
        for _ in range(110):
            self.manager._handle_event(event)
        self.assertEqual(len(self.manager._history), 100)
        item = self.manager._history[-1]
        self.assertEqual(item['category'], 'planned_return')
        self.assertEqual(item['severity'], 'error')
        self.assertNotIn('error', item['data'])
        self.assertNotIn('unsafe', item['data'])
        self.assertEqual(diagnostics_module._replace_entity_ids(item, {})['data']['away_mode_id'], 'REDACTED')
        self.assertEqual(len(diagnostics_module.RuntimeDiagnosticsManager(self.hass, [])._history), 0)

    def test_return_target_identifiers_are_private_in_snapshots_and_history(self) -> None:
        self.runtime['scheduler'].get_planned_return_status = lambda: {
            'state': 'away', 'error': None, 'origin': 'manual',
            'away_target': {'kind': 'profile', 'id': 'private_absence'},
            'destination_target': {'kind': 'mode', 'id': 'private_arrival'},
            'preparation': {
                'target': {'kind': 'profile', 'id': 'private_preparation'},
                'zones': [{'target': {'temperature': 21, 'hvac_mode': 'heat'}}],
            },
        }
        self.manager._handle_event(SimpleNamespace(data={
            'domain': 'velair', 'event': 'planned_return_changed', 'transition': 'departed',
            'away_target': {'kind': 'profile', 'id': 'private_absence', 'unsafe': 'secret'},
            'destination_target': {'kind': 'default', 'unsafe': 'secret'},
        }, time_fired=None))
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual(snapshot['planned_return']['away_target']['id'], 'private_absence')
        history = snapshot['history'][-1]['data']
        self.assertEqual(history['away_target'], {'kind': 'profile', 'id': 'private_absence'})
        self.assertEqual(history['destination_target'], {'kind': 'default'})
        for redact in (True, False):
            report = self.manager.export_snapshot(self.runtime, redact_entity_ids=redact)['diagnostics']
            for key, kind in (('away_target', 'profile'), ('destination_target', 'mode')):
                self.assertEqual(report['planned_return'][key], {'kind': kind, 'id': 'REDACTED'})
            self.assertEqual(report['planned_return']['preparation']['target'],
                             {'kind': 'profile', 'id': 'REDACTED'})
            self.assertEqual(report['planned_return']['preparation']['zones'][0]['target'],
                             {'temperature': 21, 'hvac_mode': 'heat'})
            self.assertEqual(report['history'][-1]['data']['destination_target'], {'kind': 'default'})
            for identifier in ('private_absence', 'private_arrival', 'private_preparation'):
                self.assertNotIn(identifier, repr(report))
            self.assertNotIn('secret', repr(report))

    def test_all_history_categories_keep_useful_safe_evidence(self) -> None:
        events = (
            ("future_control_event", {"temperature": 20, "unsafe": "secret"}),
            ("planned_return_changed", {"transition": "departed", "origin": "manual", "away_mode_id": "holiday", "unsafe": "secret"}),
            (
                "room_sensor_assist_updated",
                {
                    "applied_temperature": 19.5,
                    "room_temperature": 21.0,
                    "climate_temperature": 20.0,
                    "direction": "heat",
                    "hysteresis_phase": "towards_upper",
                    "hysteresis_target": 21.3,
                    "deadband_low": 20.7,
                    "deadband_high": 21.3,
                },
            ),
            (
                "preconditioning_plan_updated",
                {"lead_minutes": 35, "direction": "cool", "model_source": "history"},
            ),
            (
                "comfort_assessment_changed",
                {
                    "condition": "comfortable",
                    "air_quality": "good",
                    "data_quality": "complete",
                    "range_summary": {
                        "status": "mixed",
                        "thermal_relation": "mixed",
                        "positions": {
                            "temperature": "within",
                            "humidity": "within",
                            "humidex": "above",
                        },
                    },
                    "previous_range_summary": {
                        "status": "within_range",
                        "thermal_relation": "aligned",
                        "positions": {
                            "temperature": "within",
                            "humidity": "within",
                            "humidex": "within",
                        },
                    },
                    "range_summary_changed": True,
                    "range_status_changed": True,
                },
            ),
        )
        for event_name, data in events:
            self.manager._handle_event(
                SimpleNamespace(
                    data={
                        "domain": "velair",
                        "event": event_name,
                        "entity_id": "climate.living_room",
                        **data,
                    },
                    time_fired=None,
                )
            )
        self.manager.observe_delivery(
            "climate.living_room", "failed", {"message": "temporary"}
        )
        self.manager._handle_climate_state_change(
            SimpleNamespace(
                data={
                    "entity_id": "climate.living_room",
                    "old_state": SimpleNamespace(state="heat"),
                    "new_state": SimpleNamespace(state="unavailable"),
                }
            )
        )
        snapshot = self.manager.snapshot(self.runtime)
        by_category = {item["category"]: item for item in snapshot["history"]}
        self.assertEqual(set(diagnostics_module.DIAGNOSTIC_HISTORY_CATEGORIES), set(by_category))
        self.assertEqual(19.5, by_category["room_assist"]["data"]["applied_temperature"])
        self.assertEqual(
            "towards_upper",
            by_category["room_assist"]["data"]["hysteresis_phase"],
        )
        self.assertEqual(21.3, by_category["room_assist"]["data"]["hysteresis_target"])
        self.assertEqual("good", by_category["comfort"]["data"]["air_quality"])
        self.assertEqual(
            "mixed", by_category["comfort"]["data"]["range_summary"]["status"]
        )
        self.assertEqual(
            "within_range",
            by_category["comfort"]["data"]["previous_range_summary"]["status"],
        )
        self.assertTrue(by_category["comfort"]["data"]["range_summary_changed"])
        self.assertTrue(by_category["comfort"]["data"]["range_status_changed"])
        self.assertEqual(35, by_category["preconditioning"]["data"]["lead_minutes"])
        self.assertNotIn("unsafe", by_category["control"]["data"])

    def test_clear_history_keeps_current_delivery_evidence(self) -> None:
        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager.async_clear_history()
        snapshot = self.manager.snapshot(self.runtime)
        self.assertEqual([], snapshot["history"])
        self.assertEqual("failed", snapshot["units"]["climate.living_room"]["delivery"]["status"])

    def test_policy_load_failure_keeps_defaults(self) -> None:
        self.manager._policy_store = _PolicyStore(load_error=True)
        with self.assertLogs(diagnostics_module._LOGGER, level="ERROR"):
            asyncio.run(self.manager.async_load_policy())
        self.assertTrue(
            all(self.manager.snapshot(self.runtime)["history_policy"]["categories"].values())
        )

    def test_policy_load_success_applies_stored_categories(self) -> None:
        self.manager._policy_store = _PolicyStore(
            loaded={"categories": {"delivery": False}}
        )
        asyncio.run(self.manager.async_load_policy())
        policy = self.manager.snapshot(self.runtime)["history_policy"]["categories"]
        self.assertFalse(policy["delivery"])
        self.assertTrue(policy["control"])

    def test_policy_store_key_is_isolated_per_entry(self) -> None:
        captured = []

        class CapturingStore:
            def __init__(self, _hass, version, key) -> None:
                captured.append((version, key))

        with patch.object(diagnostics_module, "Store", CapturingStore):
            diagnostics_module.RuntimeDiagnosticsManager(
                self.hass, ["climate.living_room"], "entry-a"
            )
            diagnostics_module.RuntimeDiagnosticsManager(
                self.hass, ["climate.living_room"], "entry-b"
            )
        self.assertEqual(
            [(1, "velair.entry-a.diagnostics"), (1, "velair.entry-b.diagnostics")],
            captured,
        )

    def test_cached_snapshot_is_shared_until_one_coalesced_revision(self) -> None:
        callbacks = []
        self.hass.loop.call_soon = callbacks.append
        with patch.object(
            self.manager,
            "snapshot",
            wraps=self.manager.snapshot,
        ) as snapshot:
            self.manager.observe_delivery("climate.living_room", "failed")
            self.manager.observe_delivery(
                "climate.living_room", "retrying", {"retry_count": 1}
            )
            first = self.manager.cached_snapshot(self.runtime)
            second = self.manager.cached_snapshot(self.runtime)
            self.assertIs(first, second)
            self.assertEqual(1, snapshot.call_count)
            self.assertEqual(1, len(callbacks))
            callbacks.pop()()
            self.manager.observe_delivery(
                "climate.living_room", "retrying", {"retry_count": 2}
            )
            third = self.manager.cached_snapshot(self.runtime)
            self.assertIsNot(first, third)
            self.assertEqual(2, snapshot.call_count)

    def test_scheduler_update_invalidates_cached_snapshot(self) -> None:
        first = self.manager.cached_snapshot(self.runtime)
        self.runtime["scheduler"].mode = "manual"

        self.manager._handle_scheduler_update()

        second = self.manager.cached_snapshot(self.runtime)
        self.assertIsNot(first, second)
        self.assertEqual("manual", second["overall"]["scheduler_mode"])

    def test_climate_state_change_invalidates_cached_snapshot(self) -> None:
        first = self.manager.cached_snapshot(self.runtime)
        old_state = self.hass.states["climate.living_room"]
        new_state = SimpleNamespace(
            state="heat_cool",
            attributes={**old_state.attributes, "min_temp": 8.0},
        )
        self.hass.states["climate.living_room"] = new_state

        self.manager._handle_climate_state_change(
            SimpleNamespace(
                data={
                    "entity_id": "climate.living_room",
                    "old_state": old_state,
                    "new_state": new_state,
                }
            )
        )

        second = self.manager.cached_snapshot(self.runtime)
        self.assertIsNot(first, second)
        self.assertEqual(
            8.0,
            second["units"]["climate.living_room"]["capabilities"][
                "min_temperature"
            ],
        )

    def test_policy_save_failure_does_not_change_runtime_or_purge_history(self) -> None:
        self.manager.observe_delivery("climate.living_room", "failed")
        self.manager._policy_store = _PolicyStore(save_error=True)
        with self.assertRaises(RuntimeError):
            asyncio.run(
                self.manager.async_update_history_categories(
                    [
                        category
                        for category in diagnostics_module.DIAGNOSTIC_HISTORY_CATEGORIES
                        if category != "delivery"
                    ]
                )
            )
        snapshot = self.manager.snapshot(self.runtime)
        self.assertTrue(snapshot["history_policy"]["categories"]["delivery"])
        self.assertEqual(1, len(snapshot["history"]))


if __name__ == "__main__":
    unittest.main()
