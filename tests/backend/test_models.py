"""Storage model normalization tests."""

from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from .helpers import (
    ACTION_SET_HVAC_MODE,
    ACTION_SET_TEMPERATURE,
    ACTION_TURN_OFF,
    DEFAULT_SCHEDULE_TEMPLATES_VERSION,
    MODE_AUTO,
    MODE_PAUSED,
    empty_week_schedule,
    normalize_comfort_data,
    normalize_schedule_blocks,
    normalize_schedule_data,
)
from custom_components.velair.models import (
    DEFAULT_PRECONDITIONING_MAX_LEAD_MINUTES,
    MIN_PRECONDITIONING_COMPLETE_SAMPLES,
    normalize_preconditioning_data,
    normalize_climate_profiles,
    normalize_schedule_templates,
    preconditioning_prediction_time_input,
    predict_preconditioning_lead,
    validate_pause_id,
    zone_pause_override_from_reasons,
)


def _preconditioning_observation(
    index: int,
    *,
    quality: str = "partial",
    mode: str = "heat",
    delta_t: float = 2,
    startup_minutes: int | None = None,
    minutes_to_reach: int | None = None,
    target_temp: float = 21,
    initial_temp: float | None = None,
    created_day: int = 19,
    created_at: str | None = None,
) -> dict[str, object]:
    """Return a valid stored preconditioning observation for tests."""
    if startup_minutes is None:
        startup_minutes = index
    if minutes_to_reach is None and quality == "complete":
        minutes_to_reach = startup_minutes
    if initial_temp is None:
        initial_temp = target_temp - delta_t if mode == "heat" else target_temp + delta_t
    observation: dict[str, object] = {
        "entity_id": "climate.salon",
        "mode": mode,
        "created_at": created_at
        or f"2026-05-{created_day:02d}T19:{index % 60:02d}:00+00:00",
        "scheduled_time": f"2026-05-{created_day:02d}T20:{index % 60:02d}:00+00:00",
        "start_time": f"2026-05-{created_day:02d}T18:{index % 60:02d}:00+00:00",
        "target_temp": target_temp,
        "initial_temp": initial_temp,
        "outdoor_temp_start": None,
        "outdoor_temp_target": None,
        "delta_t": delta_t,
        "startup_minutes": startup_minutes,
        "reached": quality == "complete",
        "minutes_to_reach": minutes_to_reach,
        "quality": quality,
    }
    return observation


def _documented_preconditioning_observations() -> list[dict[str, object]]:
    """Return the worked adaptive preconditioning example observations."""
    return [
        _preconditioning_observation(
            55,
            quality="complete",
            delta_t=2.0,
            created_day=19,
        ),
        _preconditioning_observation(
            65,
            quality="complete",
            delta_t=2.3,
            created_day=18,
        ),
        _preconditioning_observation(
            70,
            quality="partial",
            delta_t=2.1,
            created_day=17,
        ),
        _preconditioning_observation(
            50,
            quality="complete",
            delta_t=2.2,
            target_temp=20,
            created_day=15,
        ),
        _preconditioning_observation(
            95,
            quality="complete",
            delta_t=3.5,
            created_day=12,
        ),
        _preconditioning_observation(
            75,
            quality="complete",
            delta_t=2.0,
            target_temp=22,
            created_day=8,
        ),
        _preconditioning_observation(
            80,
            quality="partial",
            delta_t=2.2,
            created_at="2026-04-01T19:00:00+00:00",
        ),
        _preconditioning_observation(
            2,
            quality="invalid",
            delta_t=2.2,
            minutes_to_reach=2,
            created_day=19,
        ),
        _preconditioning_observation(
            45,
            quality="complete",
            delta_t=1.8,
            created_at="2026-04-30T19:00:00+00:00",
        ),
        _preconditioning_observation(
            100,
            quality="partial",
            delta_t=2.8,
            created_day=14,
        ),
    ]


def _preconditioning_learning(
    observations: list[dict[str, object]],
) -> dict[str, dict[str, list[dict[str, object]]]]:
    """Return stored learning data split by preconditioning direction."""
    return {
        "heat": {
            "observations": [
                observation
                for observation in observations
                if observation.get("mode") == "heat"
            ]
        },
        "cool": {
            "observations": [
                observation
                for observation in observations
                if observation.get("mode") == "cool"
            ]
        },
    }


class PreconditioningPredictionTimeTest(unittest.TestCase):
    """Clock-only reuse preserves actual sample weighting and expiry changes."""

    now = datetime(2026, 5, 20, 12, tzinfo=timezone.utc)

    def config(self, **changes):
        return normalize_preconditioning_data({
            "enabled": True, "adaptive_percentile_enabled": False, **changes,
        })

    def history(self, samples, mode="heat"):
        return {mode: {"observations": samples}}

    def predict(self, samples, config, now, mode="heat"):
        return predict_preconditioning_lead(
            samples, mode, target_temp=21,
            current_temp=19 if mode == "heat" else 23,
            config=config, now=now,
        )

    def test_past_complete_predictions_and_time_inputs_are_stable(self):
        config = self.config()
        for mode in ("heat", "cool"):
            with self.subTest(mode=mode):
                samples = [_preconditioning_observation(
                    minutes, quality="complete", mode=mode,
                    created_at=(self.now - timedelta(days=index + 1)).isoformat(),
                ) for index, minutes in enumerate((20, 40, 60, 80, 100))]
                history = self.history(samples, mode)
                expected = self.predict(samples, config, self.now, mode)
                expected_input = preconditioning_prediction_time_input(history, config, self.now)
                for delta in (timedelta(microseconds=1), timedelta(seconds=30), timedelta(days=40)):
                    self.assertEqual(self.predict(samples, config, self.now + delta, mode), expected)
                    self.assertEqual(preconditioning_prediction_time_input(
                        history, config, self.now + delta), expected_input)

    def test_ancient_complete_history_keeps_its_relative_percentile(self):
        config = self.config(recency_decay_days=1)
        for mode in ("heat", "cool"):
            with self.subTest(mode=mode):
                samples = [_preconditioning_observation(
                    minutes, quality="complete", mode=mode,
                    created_at="2020-01-01T00:00:00+00:00",
                ) for minutes in (20, 40, 60, 80, 100)]
                prediction = self.predict(samples, config, self.now, mode)
                self.assertEqual(prediction["source"], "history")
                self.assertEqual(prediction["recommended_lead_minutes"], 80)
                self.assertEqual(self.predict(samples, config, self.now + timedelta(days=100), mode),
                                 prediction)

    def test_partial_input_and_prediction_change_only_after_exact_expiry(self):
        config = self.config(partial_expiry_days=1)
        for mode in ("heat", "cool"):
            with self.subTest(mode=mode):
                samples = [_preconditioning_observation(
                    200, quality="partial", mode=mode,
                    created_at=(self.now - timedelta(days=1)).isoformat(),
                )]
                history = self.history(samples, mode)
                before = self.now - timedelta(microseconds=1)
                after = self.now + timedelta(microseconds=1)
                active = self.predict(samples, config, self.now, mode)
                self.assertEqual(active["diagnostics"]["partial_floor_minutes"], 240)
                self.assertEqual(self.predict(samples, config, before, mode), active)
                expired = self.predict(samples, config, after, mode)
                self.assertEqual(expired["diagnostics"]["partial_floor_minutes"], 0)
                active_input = preconditioning_prediction_time_input(history, config, self.now)
                self.assertEqual(preconditioning_prediction_time_input(history, config, before), active_input)
                self.assertNotEqual(preconditioning_prediction_time_input(history, config, after), active_input)
                # A rollback across the same boundary restores the active sample.
                self.assertEqual(preconditioning_prediction_time_input(history, config, self.now), active_input)
                self.assertEqual(self.predict(samples, config, self.now, mode), active)

    def test_future_complete_samples_keep_clock_until_relative_weights_stabilize(self):
        config = self.config(recency_decay_days=1, comfort_percentile=50)
        for mode in ("heat", "cool"):
            with self.subTest(mode=mode):
                latest = self.now + timedelta(days=2)
                samples = [_preconditioning_observation(
                    minutes, quality="complete", mode=mode,
                    created_at=(latest if minutes == 100 else self.now).isoformat(),
                ) for minutes in (20, 40, 60, 80, 100)]
                history = self.history(samples, mode)
                initial = self.predict(samples, config, self.now, mode)
                next_day = self.predict(samples, config, self.now + timedelta(days=1), mode)
                self.assertEqual(initial["recommended_lead_minutes"], 60)
                self.assertEqual(next_day["recommended_lead_minutes"], 80)
                self.assertNotEqual(preconditioning_prediction_time_input(history, config, self.now),
                                    preconditioning_prediction_time_input(history, config, self.now + timedelta(days=1)))
                stable_input = preconditioning_prediction_time_input(history, config, latest)
                self.assertEqual(preconditioning_prediction_time_input(history, config, latest + timedelta(days=1)),
                                 stable_input)
                self.assertEqual(self.predict(samples, config, latest, mode),
                                 self.predict(samples, config, latest + timedelta(days=1), mode))
                self.assertNotEqual(preconditioning_prediction_time_input(history, config, self.now), stable_input)
                self.assertEqual(self.predict(samples, config, self.now, mode), initial)

    def test_disabled_invalid_and_malformed_observations_do_not_require_clock(self):
        config = self.config()
        samples = [
            _preconditioning_observation(50, quality="invalid", created_at=(self.now + timedelta(days=1)).isoformat()),
            _preconditioning_observation(50, quality="partial", created_at="invalid"),
            _preconditioning_observation(50, quality="complete", created_at="invalid"),
        ]
        history = self.history(samples)
        expected = preconditioning_prediction_time_input(history, config, self.now)
        self.assertEqual(expected, ((True,), None))
        self.assertEqual(preconditioning_prediction_time_input(history, config, self.now + timedelta(days=1)), expected)
        self.assertIsNone(preconditioning_prediction_time_input(history, self.config(enabled=False), self.now))


class ScheduleBlockNormalizationTest(unittest.TestCase):
    """Verify storage-facing schedule block normalization."""

    def test_pause_id_validation_trims_and_rejects_unsafe_values(self) -> None:
        self.assertEqual(
            validate_pause_id("  window_guard:living-room  "),
            "window_guard:living-room",
        )
        for value in ("", "_leading", "contains space", "x" * 129):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    validate_pause_id(value)

    def test_normalize_schedule_preserves_only_valid_pause_id(self) -> None:
        for stored, expected in (
            (" window_guard ", "window_guard"),
            ("contains space", None),
        ):
            with self.subTest(stored=stored):
                data = normalize_schedule_data(
                    {
                        "zones": {
                            "climate.salon": {
                                "enabled": True,
                                "schedule": empty_week_schedule(),
                                "override": {
                                    "type": "pause",
                                    "action": "none",
                                    "pause_id": stored,
                                },
                            }
                        }
                    },
                    ["climate.salon"],
                )

                override = data["zones"]["climate.salon"]["override"]
                self.assertIsNotNone(override)
                self.assertEqual(override.get("pause_id"), expected)

    def test_explicit_empty_pauses_wins_over_legacy_pause_mirror(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "pauses": [],
                        "override": {
                            "type": "pause",
                            "action": "turn_off",
                            "pause_id": "stale_owner",
                        },
                    }
                }
            },
            ["climate.salon"],
        )

        self.assertEqual(data["zones"]["climate.salon"]["pauses"], [])
        self.assertIsNone(data["zones"]["climate.salon"]["override"])

    def test_pause_projection_compares_mixed_offsets_by_absolute_time(self) -> None:
        override = zone_pause_override_from_reasons(
            [
                {
                    "started_at": "2026-08-12T10:00:00+02:00",
                    "until": "2026-08-12T12:00:00+02:00",
                    "action": "none",
                    "pause_id": "first",
                },
                {
                    "started_at": "2026-08-12T07:30:00+00:00",
                    "until": "2026-08-12T10:30:00+00:00",
                    "action": "none",
                    "pause_id": "second",
                },
            ]
        )

        self.assertEqual(override["started_at"], "2026-08-12T07:30:00+00:00")
        self.assertEqual(override["until"], "2026-08-12T10:30:00+00:00")

    def test_normalize_blocks_sorts_times_and_preserves_mode(self) -> None:
        blocks = normalize_schedule_blocks(
            [
                {
                    "start": "18:30",
                    "temperature": "19.5",
                    "hvac_mode": "heat",
                },
                {
                    "start": "6:05",
                    "temperature": 21,
                },
            ]
        )

        self.assertEqual(
            blocks,
            [
                {
                    "start": "06:05",
                    "action": ACTION_SET_TEMPERATURE,
                    "temperature": 21.0,
                },
                {
                    "start": "18:30",
                    "action": ACTION_SET_TEMPERATURE,
                    "temperature": 19.5,
                    "hvac_mode": "heat",
                },
            ],
        )

    def test_normalize_blocks_preserves_optional_climate_settings(self) -> None:
        blocks = normalize_schedule_blocks(
            [
                {
                    "start": "22:00",
                    "temperature": 24,
                    "hvac_mode": "cool",
                    "fan_mode": "low",
                    "preset_mode": "sleep",
                    "swing_mode": "vertical",
                    "swing_horizontal_mode": "auto",
                    "humidity": "52",
                }
            ]
        )

        self.assertEqual(
            blocks,
            [
                {
                    "start": "22:00",
                    "action": ACTION_SET_TEMPERATURE,
                    "temperature": 24.0,
                    "hvac_mode": "cool",
                    "fan_mode": "low",
                    "preset_mode": "sleep",
                    "swing_mode": "vertical",
                    "swing_horizontal_mode": "auto",
                    "humidity": 52.0,
                }
            ],
        )

    def test_normalize_blocks_rejects_duplicate_start_times(self) -> None:
        with self.assertRaisesRegex(ValueError, "Duplicate schedule start time"):
            normalize_schedule_blocks(
                [
                    {
                        "start": "08:00",
                        "temperature": 20,
                    },
                    {
                        "start": "8:00",
                        "temperature": 21,
                    },
                ]
            )

    def test_normalize_turn_off_block_does_not_require_temperature(self) -> None:
        self.assertEqual(
            normalize_schedule_blocks(
                [
                    {
                        "start": "23:00",
                        "action": ACTION_TURN_OFF,
                    }
                ]
            ),
            [
                {
                    "start": "23:00",
                    "action": ACTION_TURN_OFF,
                }
            ],
        )

    def test_normalize_schedule_data_adds_missing_zones_and_drops_unmanaged(self) -> None:
        data = normalize_schedule_data(
            {
                "global": {
                    "mode": "boost",
                    "paused_until": "2026-05-19T19:00:00+00:00",
                    "paused_started_at": "2026-05-19T18:00:00+00:00",
                },
                "zones": {
                    "climate.unmanaged": {
                        "enabled": True,
                        "schedule": {},
                    },
                    "climate.salon": {
                        "enabled": False,
                        "schedule": {
                            "tuesday": [
                                {
                                    "start": "18:00",
                                    "temperature": 20,
                                }
                            ],
                        },
                    },
                },
            },
            ["climate.salon", "climate.bedroom"],
        )

        self.assertEqual(set(data["zones"]), {"climate.salon", "climate.bedroom"})
        self.assertEqual(
            data["settings"],
            {
                "first_weekday": "monday",
                "zone_order": [],
                "min_temperature": 5.0,
                "max_temperature": 35.0,
            },
        )
        self.assertEqual(data["global_"]["mode"], MODE_AUTO)
        self.assertEqual(
            data["global_"]["paused_started_at"],
            "2026-05-19T18:00:00+00:00",
        )
        self.assertFalse(data["zones"]["climate.salon"]["enabled"])
        self.assertTrue(data["zones"]["climate.bedroom"]["enabled"])
        self.assertEqual(
            data["zones"]["climate.bedroom"]["preconditioning"]["max_lead_minutes"],
            DEFAULT_PRECONDITIONING_MAX_LEAD_MINUTES,
        )
        self.assertEqual(
            data["zones"]["climate.salon"]["schedule"]["tuesday"],
            [
                {
                    "start": "18:00",
                    "action": ACTION_SET_TEMPERATURE,
                    "temperature": 20.0,
                }
            ],
        )

    def test_legacy_non_automatic_modes_normalize_to_paused(self) -> None:
        for legacy_mode in ("manual", "vacation", "unexpected"):
            with self.subTest(legacy_mode=legacy_mode):
                data = normalize_schedule_data(
                    {"global": {"mode": legacy_mode}},
                    ["climate.salon"],
                )

                self.assertEqual(data["global_"]["mode"], MODE_PAUSED)
                self.assertNotIn("vacation", data["global_"])

    def test_normalize_schedule_data_preserves_only_valid_target_step_overrides(self) -> None:
        for raw_value, expected in ((0.5, 0.5), ("0.25", 0.25), (0, None), (-1, None), ("bad", None)):
            with self.subTest(raw_value=raw_value):
                data = normalize_schedule_data(
                    {
                        "zones": {
                            "climate.salon": {
                                "enabled": True,
                                "schedule": empty_week_schedule(),
                                "target_temp_step_override": raw_value,
                            }
                        }
                    },
                    ["climate.salon"],
                )
                zone = data["zones"]["climate.salon"]
                if expected is None:
                    self.assertNotIn("target_temp_step_override", zone)
                else:
                    self.assertEqual(zone["target_temp_step_override"], expected)

    def test_normalize_schedule_data_preserves_valid_last_reported_step(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "last_reported_target_temp_step": 0.5,
                    }
                }
            },
            ["climate.salon"],
        )

        self.assertEqual(
            data["zones"]["climate.salon"]["last_reported_target_temp_step"],
            0.5,
        )

    def test_options_only_block_requires_valid_control_without_target(self) -> None:
        block = {
            "start": "22:00",
            "action": "set_climate_options",
            "preset_mode": "sleep",
            "humidity": 48,
        }
        self.assertEqual(normalize_schedule_blocks([block]), [block])
        for invalid in (
            {"start": "22:00", "action": "set_climate_options"},
            {**block, "temperature": 20},
            {**block, "hvac_mode": "heat"},
            {**block, "preset_mode": ""},
            {**block, "humidity": float("nan")},
        ):
            with self.subTest(block=invalid), self.assertRaises(ValueError):
                normalize_schedule_blocks([invalid])

        schedule = empty_week_schedule()
        schedule["tuesday"] = [block]
        data = normalize_schedule_data(
            {"zones": {"climate.salon": {"schedule": schedule}}},
            ["climate.salon"],
        )
        self.assertEqual(data["zones"]["climate.salon"]["schedule"]["tuesday"], [block])

    def test_options_only_survives_template_and_profile_storage(self) -> None:
        block = {
            "start": "22:00",
            "action": "set_climate_options",
            "preset_mode": "sleep",
        }
        templates = normalize_schedule_templates(
            [{"key": "night", "name": "Night", "blocks": [block]}]
        )
        self.assertEqual([{key: value for key, value in item.items() if key != "slot_id"} for item in templates[0]["blocks"]], [block])
        self.assertTrue(templates[0]["blocks"][0]["slot_id"])
        schedule = empty_week_schedule()
        schedule["tuesday"] = [block]
        profiles = normalize_climate_profiles(
            [{"key": "night", "name": "Night", "zones": {
                "climate.salon": {"behavior": "schedule", "schedule": schedule}
            }}],
            ["climate.salon"],
        )
        self.assertEqual(
            profiles[0]["zones"]["climate.salon"]["schedule"]["tuesday"],
            [block],
        )

    def test_normalize_mode_only_block_requires_only_non_off_mode(self) -> None:
        self.assertEqual(
            normalize_schedule_blocks(
                [{"start": "22:00", "action": ACTION_SET_HVAC_MODE, "hvac_mode": "auto"}]
            ),
            [{"start": "22:00", "action": ACTION_SET_HVAC_MODE, "hvac_mode": "auto"}],
        )
        for block in (
            {"start": "22:00", "action": ACTION_SET_HVAC_MODE},
            {"start": "22:00", "action": ACTION_SET_HVAC_MODE, "hvac_mode": "off"},
            {
                "start": "22:00",
                "action": ACTION_SET_HVAC_MODE,
                "hvac_mode": "auto",
                "temperature": 15,
            },
        ):
            with self.subTest(block=block):
                with self.assertRaises(ValueError):
                    normalize_schedule_blocks([block])

    def test_normalize_schedule_data_preserves_panel_settings(self) -> None:
        data = normalize_schedule_data(
            {
                "settings": {
                    "first_weekday": "sunday",
                    "zone_order": ["climate.bedroom", "climate.unmanaged", "climate.salon"],
                    "min_temperature": 12,
                    "max_temperature": 28.5,
                },
            },
            ["climate.salon", "climate.bedroom"],
        )

        self.assertEqual(
            data["settings"],
            {
                "first_weekday": "sunday",
                "zone_order": ["climate.bedroom", "climate.salon"],
                "min_temperature": 12.0,
                "max_temperature": 28.5,
            },
        )

    def test_normalize_schedule_data_preserves_preconditioning_settings(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "preconditioning": {
                            "enabled": True,
                            "max_lead_minutes": 240,
                            "minimum_delta_temperature": 0.5,
                        },
                    }
                }
            },
            ["climate.salon", "climate.bedroom"],
        )

        self.assertEqual(
            data["zones"]["climate.salon"]["preconditioning"],
            {
                "enabled": True,
                "master_entity_id": None,
                "max_lead_minutes": 240,
                "minimum_delta_temperature": 0.5,
                "heating_setpoint_offset": 0.0,
                "cooling_setpoint_offset": 0.0,
                "learning_history_size": 120,
                "similar_sample_count": 25,
                "comfort_percentile": 80,
                "adaptive_percentile_enabled": True,
                "partial_expiry_days": 30,
                "recency_decay_days": 30,
                "min_start_minutes": 10,
                "fallback_minutes_per_degree": 25,
                "use_outdoor_temperature": True,
                "outdoor_temperature_entity_id": None,
                "room_temperature_entity_id": None,
                "room_sensor_assist_enabled": False,
                "room_sensor_assist_braking_level": "default",
                "room_sensor_assist_high_braking_steps": 2,
                "room_sensor_assist_shutdown_enabled": False,
                "room_sensor_assist_minimum_on_seconds": 0,
                "room_sensor_assist_minimum_off_seconds": 0,
                "room_sensor_assist_deadband": 0.3,
                "room_sensor_assist_minimum_margin": 0.0,
                "room_sensor_assist_withdrawal_margin": None,
                "room_sensor_assist_target_limit_enabled": False,
                "room_sensor_assist_max_delta": 2.0,
                "room_sensor_assist_debounce_seconds": 20,
            },
        )
        self.assertFalse(data["zones"]["climate.bedroom"]["preconditioning"]["enabled"])
        self.assertEqual(
            data["zones"]["climate.bedroom"]["preconditioning"]["max_lead_minutes"],
            DEFAULT_PRECONDITIONING_MAX_LEAD_MINUTES,
        )

    def test_normalize_schedule_data_preserves_comfort_settings(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "comfort": {
                            "enabled": True,
                            "temperature_entity_id": " sensor.salon_temperature ",
                            "humidity_enabled": False,
                            "humidity_entity_id": "sensor.salon_humidity",
                            "co2_entity_id": "sensor.salon_co2",
                            "temperature_min": 19,
                            "temperature_max": 25,
                            "humidity_min": 35,
                            "humidity_max": 65,
                            "co2_attention": 900,
                            "co2_poor": 1400,
                            "stale_after_minutes": 45,
                        },
                    }
                }
            },
            ["climate.salon", "climate.bedroom"],
        )

        self.assertEqual(
            data["zones"]["climate.salon"]["comfort"],
            {
                "enabled": True,
                "temperature_entity_id": "sensor.salon_temperature",
                "temperature_fallback_enabled": False,
                "humidity_enabled": False,
                "humidity_entity_id": "sensor.salon_humidity",
                "humidity_fallback_enabled": False,
                "co2_entity_id": "sensor.salon_co2",
                "temperature_min": 19.0,
                "temperature_max": 25.0,
                "humidity_min": 35.0,
                "humidity_max": 65.0,
                "comfort_model": "simple",
                "temperature_aware": {
                    "at_temperature_min": {
                        "minimum": 35.0,
                        "maximum": 65.0,
                    },
                    "at_temperature_max": {
                        "minimum": 35.0,
                        "maximum": 65.0,
                    },
                },
                "co2_attention": 900,
                "co2_poor": 1400,
                "stale_after_minutes": 45,
                "outdoor_comparison_enabled": False,
                "outdoor_temperature_entity_id": None,
                "outdoor_humidity_entity_id": None,
                "ventilation_temperature_threshold": 1.0,
                "ventilation_humidity_threshold": 5.0,
                "ventilation_absolute_humidity_threshold": 1.0,
                "derived_metrics": {
                    "dew_point": {
                        "enabled": False,
                        "source": "velair",
                        "entity_id": None,
                    },
                    "absolute_humidity": {
                        "enabled": False,
                        "source": "velair",
                        "entity_id": None,
                    },
                    "humidex": {
                        "enabled": False,
                        "source": "velair",
                        "entity_id": None,
                    },
                },
            },
        )
        self.assertFalse(data["zones"]["climate.bedroom"]["comfort"]["enabled"])
        self.assertTrue(
            data["zones"]["climate.bedroom"]["comfort"]["humidity_enabled"]
        )

    def test_normalize_comfort_data_resets_invalid_ranges(self) -> None:
        data = normalize_comfort_data(
            {
                "enabled": True,
                "temperature_min": 27,
                "temperature_max": 20,
                "humidity_min": 80,
                "humidity_max": 20,
                "co2_attention": 2000,
                "co2_poor": 1000,
                "stale_after_minutes": 5000,
            }
        )

        self.assertEqual(data["temperature_min"], 20.0)
        self.assertEqual(data["temperature_max"], 24.0)
        self.assertEqual(data["humidity_min"], 40.0)
        self.assertEqual(data["humidity_max"], 60.0)
        self.assertEqual(data["comfort_model"], "simple")
        self.assertEqual(
            data["temperature_aware"],
            {
                "at_temperature_min": {"minimum": 40.0, "maximum": 60.0},
                "at_temperature_max": {"minimum": 40.0, "maximum": 60.0},
            },
        )
        self.assertEqual(data["co2_attention"], 1000)
        self.assertEqual(data["co2_poor"], 1500)
        self.assertEqual(data["stale_after_minutes"], 1440)
        self.assertFalse(data["outdoor_comparison_enabled"])
        self.assertIsNone(data["outdoor_temperature_entity_id"])
        self.assertIsNone(data["outdoor_humidity_entity_id"])
        self.assertEqual(data["ventilation_temperature_threshold"], 1.0)
        self.assertEqual(data["ventilation_humidity_threshold"], 5.0)
        self.assertEqual(data["ventilation_absolute_humidity_threshold"], 1.0)
        self.assertEqual(
            data["derived_metrics"]["humidex"],
            {"enabled": False, "source": "velair", "entity_id": None},
        )

    def test_normalize_comfort_data_preserves_temperature_aware_ranges(self) -> None:
        data = normalize_comfort_data(
            {
                "comfort_model": "temperature_aware",
                "humidity_min": 40,
                "humidity_max": 60,
                "temperature_aware": {
                    "at_temperature_min": {"minimum": 42, "maximum": 64},
                    "at_temperature_max": {"minimum": 34, "maximum": 52},
                },
            }
        )

        self.assertEqual(data["comfort_model"], "temperature_aware")
        self.assertEqual(
            data["temperature_aware"],
            {
                "at_temperature_min": {"minimum": 42.0, "maximum": 64.0},
                "at_temperature_max": {"minimum": 34.0, "maximum": 52.0},
            },
        )

    def test_normalize_comfort_data_preserves_guided_model(self) -> None:
        data = normalize_comfort_data(
            {
                "comfort_model": "guided",
                "humidity_min": 42,
                "humidity_max": 58,
            }
        )

        self.assertEqual(data["comfort_model"], "guided")
        self.assertEqual(data["humidity_min"], 42.0)
        self.assertEqual(data["humidity_max"], 58.0)

    def test_normalize_comfort_data_preserves_derived_metric_sources(self) -> None:
        data = normalize_comfort_data(
            {
                "derived_metrics": {
                    "humidex": {
                        "enabled": True,
                        "source": "entity",
                        "entity_id": " sensor.living_room_humidex ",
                    },
                    "dew_point": {
                        "enabled": True,
                        "source": "unknown",
                        "entity_id": "not-an-entity",
                    },
                }
            }
        )

        self.assertEqual(
            data["derived_metrics"]["humidex"],
            {
                "enabled": True,
                "source": "entity",
                "entity_id": "sensor.living_room_humidex",
            },
        )
        self.assertEqual(
            data["derived_metrics"]["dew_point"],
            {"enabled": True, "source": "velair", "entity_id": None},
        )

    def test_normalize_comfort_data_preserves_only_outdoor_sensor_entities(self) -> None:
        data = normalize_comfort_data(
            {
                "outdoor_comparison_enabled": True,
                "outdoor_temperature_entity_id": " sensor.outdoor_temperature ",
                "outdoor_humidity_entity_id": "climate.outdoor",
            }
        )

        self.assertTrue(data["outdoor_comparison_enabled"])
        self.assertEqual(
            data["outdoor_temperature_entity_id"],
            "sensor.outdoor_temperature",
        )
        self.assertIsNone(data["outdoor_humidity_entity_id"])

    def test_normalize_comfort_data_discards_invalid_sensor_derived_source(self) -> None:
        for entity_id in ("climate.living_room", "sensor.", "sensor.bad name"):
            with self.subTest(entity_id=entity_id):
                data = normalize_comfort_data(
                    {
                        "derived_metrics": {
                            "dew_point": {
                                "enabled": True,
                                "source": "entity",
                                "entity_id": entity_id,
                            }
                        }
                    }
                )

                self.assertEqual(
                    data["derived_metrics"]["dew_point"],
                    {"enabled": True, "source": "entity", "entity_id": None},
                )

    def test_normalize_preconditioning_data_preserves_outdoor_temperature_entity(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "use_outdoor_temperature": False,
                "outdoor_temperature_entity_id": " sensor.outdoor_temperature ",
            }
        )

        self.assertFalse(data["use_outdoor_temperature"])
        self.assertEqual(data["outdoor_temperature_entity_id"], "sensor.outdoor_temperature")

    def test_normalize_preconditioning_data_ignores_invalid_outdoor_temperature_entity(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "outdoor_temperature_entity_id": "outdoor_temperature",
            }
        )

        self.assertIsNone(data["outdoor_temperature_entity_id"])

    def test_normalize_preconditioning_data_preserves_room_sensor_assist_settings(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "room_temperature_entity_id": " sensor.bedroom_temperature ",
                "room_sensor_assist_enabled": True,
                "room_sensor_assist_deadband": 0,
                "room_sensor_assist_max_delta": 7,
                "room_sensor_assist_debounce_seconds": 120,
            }
        )

        self.assertEqual(
            data["room_temperature_entity_id"],
            "sensor.bedroom_temperature",
        )
        self.assertTrue(data["room_sensor_assist_enabled"])
        self.assertEqual(data["room_sensor_assist_deadband"], 0.0)
        self.assertEqual(data["room_sensor_assist_max_delta"], 7.0)
        self.assertEqual(data["room_sensor_assist_debounce_seconds"], 120)

    def test_normalize_preconditioning_repairs_corrupt_room_assist_deadband(
        self,
    ) -> None:
        for value in (
            None,
            "invalid",
            -0.1,
            9.1,
            float("nan"),
            float("inf"),
        ):
            with self.subTest(value=value):
                data = normalize_preconditioning_data(
                    {"room_sensor_assist_deadband": value}
                )
                self.assertEqual(data["room_sensor_assist_deadband"], 0.3)

        self.assertEqual(
            normalize_preconditioning_data(
                {"room_sensor_assist_deadband": 0.35}
            )["room_sensor_assist_deadband"],
            0.35,
        )

    def test_normalize_preconditioning_data_caps_room_sensor_assist_max_delta(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "room_sensor_assist_max_delta": 20,
            }
        )

        self.assertEqual(data["room_sensor_assist_max_delta"], 18.0)

    def test_normalize_preconditioning_data_caps_room_sensor_assist_debounce(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "room_sensor_assist_debounce_seconds": 500,
            }
        )

        self.assertEqual(data["room_sensor_assist_debounce_seconds"], 300)

    def test_normalize_preconditioning_data_allows_short_room_sensor_assist_debounce(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "room_sensor_assist_debounce_seconds": 10,
            }
        )

        self.assertEqual(data["room_sensor_assist_debounce_seconds"], 10)

    def test_normalize_preconditioning_data_allows_zero_room_sensor_assist_debounce(
        self,
    ) -> None:
        data = normalize_preconditioning_data(
            {
                "room_sensor_assist_debounce_seconds": 0,
            }
        )

        self.assertEqual(data["room_sensor_assist_debounce_seconds"], 0)

    def test_normalize_preconditioning_data_ignores_development_aliases(self) -> None:
        data = normalize_preconditioning_data(
            {
                "max_start_minutes": 480,
                "min_temp_delta": 1.5,
            }
        )

        self.assertEqual(data["max_lead_minutes"], 1440)
        self.assertEqual(data["minimum_delta_temperature"], 0.3)

    def test_normalize_schedule_data_preserves_local_preconditioning_learning(
        self,
    ) -> None:
        data = normalize_schedule_data(
            {
                "preconditioning_learning": {
                    "climate.salon": {
                        "heat": {
                            "observations": [
                                {
                                    "entity_id": "climate.salon",
                                    "mode": "heat",
                                    "created_at": "2026-05-19T19:20:00+00:00",
                                    "scheduled_time": "2026-05-19T20:00:00+00:00",
                                    "start_time": "2026-05-19T18:30:00+00:00",
                                    "target_temp": "21",
                                    "initial_temp": "18",
                                    "observed_temp": "20.8",
                                    "delta_t": "3",
                                    "startup_minutes": "90",
                                    "reached": True,
                                    "minutes_to_reach": "50",
                                    "quality": "complete",
                                },
                                {
                                    "quality": "noise",
                                    "mode": "heat",
                                },
                            ]
                        },
                        "cool": {
                            "observations": [
                                {
                                    "entity_id": "climate.salon",
                                    "mode": "cool",
                                    "created_at": "2026-05-19T19:20:00+00:00",
                                    "scheduled_time": "2026-05-19T20:00:00+00:00",
                                    "start_time": "2026-05-19T18:30:00+00:00",
                                    "target_temp": "23",
                                    "initial_temp": "25",
                                    "observed_temp": "23.2",
                                    "delta_t": "2",
                                    "startup_minutes": "45",
                                    "reached": True,
                                    "minutes_to_reach": "35",
                                    "quality": "complete",
                                },
                            ]
                        },
                    },
                    "climate.unmanaged": {
                        "heat": {
                            "observations": [
                                {
                                    "quality": "complete",
                                    "mode": "heat",
                                }
                            ]
                        }
                    },
                }
            },
            ["climate.salon", "climate.bedroom"],
        )

        self.assertEqual(
            data["preconditioning_learning"],
            {
                "climate.salon": {
                    "heat": {
                        "observations": [
                            {
                                "entity_id": "climate.salon",
                                "mode": "heat",
                                "created_at": "2026-05-19T19:20:00+00:00",
                                "scheduled_time": "2026-05-19T20:00:00+00:00",
                                "start_time": "2026-05-19T18:30:00+00:00",
                                "target_temp": 21.0,
                                "initial_temp": 18.0,
                                "outdoor_temp_start": None,
                                "outdoor_temp_target": None,
                                "delta_t": 3.0,
                                "startup_minutes": 90,
                                "reached": True,
                                "minutes_to_reach": 50,
                                "quality": "complete",
                                "observed_temp": 20.8,
                            },
                        ]
                    },
                    "cool": {
                        "observations": [
                            {
                                "entity_id": "climate.salon",
                                "mode": "cool",
                                "created_at": "2026-05-19T19:20:00+00:00",
                                "scheduled_time": "2026-05-19T20:00:00+00:00",
                                "start_time": "2026-05-19T18:30:00+00:00",
                                "target_temp": 23.0,
                                "initial_temp": 25.0,
                                "outdoor_temp_start": None,
                                "outdoor_temp_target": None,
                                "delta_t": 2.0,
                                "startup_minutes": 45,
                                "reached": True,
                                "minutes_to_reach": 35,
                                "quality": "complete",
                                "observed_temp": 23.2,
                            },
                        ]
                    },
                },
                "climate.bedroom": {
                    "heat": {"observations": []},
                    "cool": {"observations": []},
                },
            },
        )

    def test_normalize_schedule_data_ignores_old_flat_preconditioning_learning(
        self,
    ) -> None:
        data = normalize_schedule_data(
            {
                "preconditioning_learning": {
                    "climate.salon": {
                        "observations": [
                            _preconditioning_observation(
                                60,
                                quality="complete",
                                mode="heat",
                            )
                        ]
                    }
                }
            },
            ["climate.salon"],
        )

        self.assertEqual(
            data["preconditioning_learning"]["climate.salon"],
            {
                "heat": {"observations": []},
                "cool": {"observations": []},
            },
        )

    def test_preconditioning_learning_keeps_heat_and_cool_history_separate(
        self,
    ) -> None:
        observations = [
            *[
                _preconditioning_observation(index, mode="heat")
                for index in range(130)
            ],
            *[
                _preconditioning_observation(index + 100, mode="cool")
                for index in range(130)
            ],
        ]

        data = normalize_schedule_data(
            {
                "preconditioning_learning": {
                    "climate.salon": _preconditioning_learning(observations)
                }
            },
            ["climate.salon"],
        )

        heat = data["preconditioning_learning"]["climate.salon"]["heat"]["observations"]
        cool = data["preconditioning_learning"]["climate.salon"]["cool"]["observations"]

        self.assertEqual(len(heat), 120)
        self.assertEqual(len(cool), 120)
        self.assertEqual(heat[0]["startup_minutes"], 10)
        self.assertEqual(heat[-1]["startup_minutes"], 129)
        self.assertEqual(cool[0]["startup_minutes"], 110)
        self.assertEqual(cool[-1]["startup_minutes"], 229)

    def test_preconditioning_learning_trims_oldest_samples_by_history_size(
        self,
    ) -> None:
        observations = [
            *[
                _preconditioning_observation(index, quality="complete", mode="heat")
                for index in range(130)
            ],
        ]

        data = normalize_schedule_data(
            {
                "preconditioning_learning": {
                    "climate.salon": _preconditioning_learning(observations)
                }
            },
            ["climate.salon"],
        )

        kept = data["preconditioning_learning"]["climate.salon"]["heat"][
            "observations"
        ]
        self.assertEqual(len(kept), 120)
        self.assertEqual(kept[0]["startup_minutes"], 10)
        self.assertEqual(kept[-1]["startup_minutes"], 129)

    def test_preconditioning_learning_uses_configured_history_size_on_load(
        self,
    ) -> None:
        observations = [
            _preconditioning_observation(index, quality="complete", mode="heat")
            for index in range(30)
        ]

        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "preconditioning": {
                            "learning_history_size": 20,
                        }
                    }
                },
                "preconditioning_learning": {
                    "climate.salon": _preconditioning_learning(observations)
                },
            },
            ["climate.salon"],
        )

        kept = data["preconditioning_learning"]["climate.salon"]["heat"][
            "observations"
        ]
        self.assertEqual(len(kept), 20)
        self.assertEqual(kept[0]["startup_minutes"], 10)
        self.assertEqual(kept[-1]["startup_minutes"], 29)

    def test_invalid_samples_do_not_evict_preconditioning_learning(
        self,
    ) -> None:
        observations = [
            *[
                _preconditioning_observation(
                    index,
                    quality="complete",
                    mode="heat",
                )
                for index in range(130)
            ],
            *[
                _preconditioning_observation(
                    index,
                    quality="invalid",
                    mode="heat",
                )
                for index in range(200, 225)
            ],
        ]

        data = normalize_schedule_data(
            {
                "preconditioning_learning": {
                    "climate.salon": _preconditioning_learning(observations)
                }
            },
            ["climate.salon"],
        )

        kept = data["preconditioning_learning"]["climate.salon"]["heat"][
            "observations"
        ]
        useful = [sample for sample in kept if sample["quality"] != "invalid"]
        invalid = [sample for sample in kept if sample["quality"] == "invalid"]

        self.assertEqual(len(kept), 130)
        self.assertEqual(len(useful), 120)
        self.assertEqual(useful[0]["startup_minutes"], 10)
        self.assertEqual(useful[-1]["startup_minutes"], 129)
        self.assertEqual(len(invalid), 10)
        self.assertEqual(invalid[0]["startup_minutes"], 215)
        self.assertEqual(invalid[-1]["startup_minutes"], 224)

    def test_adaptive_prediction_uses_initial_model_without_complete_samples(self) -> None:
        config = normalize_preconditioning_data({})

        prediction = predict_preconditioning_lead(
            [],
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "initial_model")
        self.assertEqual(prediction["recommended_lead_minutes"], 80)
        self.assertEqual(prediction["complete_sample_count"], 0)
        self.assertIsNotNone(prediction["diagnostics"])
        assert prediction["diagnostics"] is not None
        self.assertEqual(prediction["diagnostics"]["direction"], "heat")
        self.assertEqual(prediction["diagnostics"]["delta_temperature"], 2)
        self.assertEqual(prediction["diagnostics"]["complete_estimate_minutes"], 80)
        self.assertEqual(prediction["diagnostics"]["partial_floor_minutes"], 0)
        self.assertEqual(prediction["diagnostics"]["combined_estimate_minutes"], 80)
        self.assertEqual(prediction["diagnostics"]["rounded_estimate_minutes"], 80)
        self.assertEqual(prediction["diagnostics"]["final_lead_minutes"], 80)

    def test_adaptive_prediction_initial_model_honors_max_lead_limit(self) -> None:
        config = normalize_preconditioning_data({})

        prediction = predict_preconditioning_lead(
            [],
            "heat",
            target_temp=21,
            current_temp=10,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "initial_model")
        self.assertEqual(prediction["recommended_lead_minutes"], 305)
        self.assertEqual(prediction["initial_model_lead_minutes"], 305)

        capped = predict_preconditioning_lead(
            [],
            "heat",
            target_temp=21,
            current_temp=10,
            config=normalize_preconditioning_data({"max_lead_minutes": 120}),
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(capped["recommended_lead_minutes"], 120)

    def test_adaptive_prediction_initial_model_ignores_outdoor_temperature(self) -> None:
        config = normalize_preconditioning_data({})

        cold_prediction = predict_preconditioning_lead(
            [],
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
            outdoor_temp_target=-5,
        )
        warm_prediction = predict_preconditioning_lead(
            [],
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
            outdoor_temp_target=25,
        )

        self.assertEqual(cold_prediction["source"], "initial_model")
        self.assertEqual(cold_prediction["recommended_lead_minutes"], 80)
        self.assertEqual(cold_prediction["initial_model_lead_minutes"], 80)
        self.assertEqual(warm_prediction["recommended_lead_minutes"], 80)
        self.assertFalse(cold_prediction["used_outdoor_temperature"])

    def test_adaptive_prediction_uses_weighted_percentile_after_five_complete_samples(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            _preconditioning_observation(minutes, quality="complete", delta_t=2)
            for minutes in (40, 50, 60, 70, 80)
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["complete_sample_count"], MIN_PRECONDITIONING_COMPLETE_SAMPLES)
        self.assertEqual(prediction["recommended_lead_minutes"], 70)
        self.assertIsNotNone(prediction["diagnostics"])
        assert prediction["diagnostics"] is not None
        self.assertEqual(prediction["diagnostics"]["complete_sample_count"], 5)
        self.assertEqual(prediction["diagnostics"]["partial_sample_count"], 0)
        self.assertEqual(prediction["diagnostics"]["complete_estimate_minutes"], 70)
        self.assertEqual(prediction["diagnostics"]["partial_floor_minutes"], 0)
        self.assertEqual(prediction["diagnostics"]["combined_estimate_minutes"], 70)
        self.assertEqual(prediction["diagnostics"]["final_lead_minutes"], 70)

    def test_adaptive_prediction_scales_history_from_small_to_large_delta(self) -> None:
        config = normalize_preconditioning_data({"max_lead_minutes": 300})
        observations = [
            _preconditioning_observation(
                minutes,
                quality="complete",
                delta_t=1,
                created_at="2026-05-19T19:00:00+00:00",
            )
            for minutes in (20, 25, 30, 35, 40)
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=16,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["recommended_lead_minutes"], 175)

    def test_adaptive_prediction_scales_history_from_large_to_small_delta(self) -> None:
        config = normalize_preconditioning_data({"max_lead_minutes": 300})
        observations = [
            _preconditioning_observation(
                minutes,
                quality="complete",
                delta_t=5,
                created_at="2026-05-19T19:00:00+00:00",
            )
            for minutes in (100, 125, 150, 175, 200)
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=20,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["recommended_lead_minutes"], 35)

    def test_adaptive_prediction_weights_closer_samples_more_than_far_recent_samples(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {
                "adaptive_percentile_enabled": False,
                "max_lead_minutes": 300,
            }
        )
        observations = [
            *[
                _preconditioning_observation(
                    40,
                    quality="complete",
                    delta_t=2,
                    target_temp=21,
                    created_at="2026-04-30T19:00:00+00:00",
                )
                for _ in range(4)
            ],
            _preconditioning_observation(
                200,
                quality="complete",
                delta_t=2,
                target_temp=31,
                created_at="2026-05-19T19:00:00+00:00",
            ),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["recommended_lead_minutes"], 40)

    def test_adaptive_prediction_uses_partial_as_lower_bound(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 50, 60, 70, 80)
            ],
            _preconditioning_observation(90, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["partial_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 110)

    def test_adaptive_prediction_uses_largest_active_partial_lower_bound(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            _preconditioning_observation(40, quality="partial", delta_t=2),
            _preconditioning_observation(120, quality="partial", delta_t=2),
            _preconditioning_observation(90, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "initial_model")
        self.assertEqual(prediction["partial_sample_count"], 3)
        self.assertEqual(prediction["complete_sample_count"], 0)
        self.assertEqual(prediction["recommended_lead_minutes"], 145)

    def test_adaptive_prediction_rounds_partial_floor_up_to_next_five_minutes(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {"adaptive_percentile_enabled": False}
        )
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 50, 60, 70, 80)
            ],
            _preconditioning_observation(80, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["partial_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 100)
        self.assertIsNotNone(prediction["diagnostics"])
        assert prediction["diagnostics"] is not None
        self.assertEqual(prediction["diagnostics"]["complete_estimate_minutes"], 70)
        self.assertEqual(prediction["diagnostics"]["partial_floor_minutes"], 96)
        self.assertEqual(prediction["diagnostics"]["combined_estimate_minutes"], 96)
        self.assertEqual(prediction["diagnostics"]["rounded_estimate_minutes"], 100)

    def test_adaptive_prediction_partial_floor_uses_percentage_without_fixed_minimum(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {"adaptive_percentile_enabled": False}
        )
        observations = [
            *[
                _preconditioning_observation(10, quality="complete", delta_t=2)
                for _ in range(5)
            ],
            _preconditioning_observation(20, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["partial_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 25)

    def test_adaptive_prediction_partial_floor_uses_percentage_without_fixed_maximum(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {"adaptive_percentile_enabled": False}
        )
        observations = [
            *[
                _preconditioning_observation(10, quality="complete", delta_t=2)
                for _ in range(5)
            ],
            _preconditioning_observation(
                300,
                quality="partial",
                delta_t=2,
                created_at="2026-05-19T19:59:00+00:00",
            ),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["partial_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 360)

    def test_adaptive_prediction_partial_floor_is_temperature_unit_agnostic(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {"adaptive_percentile_enabled": False}
        )
        celsius_observations = [
            *[
                _preconditioning_observation(10, quality="complete", delta_t=2)
                for _ in range(5)
            ],
            _preconditioning_observation(90, quality="partial", delta_t=2),
        ]
        fahrenheit_observations = [
            *[
                _preconditioning_observation(
                    10,
                    quality="complete",
                    delta_t=3.6,
                    target_temp=69.8,
                )
                for _ in range(5)
            ],
            _preconditioning_observation(
                90,
                quality="partial",
                delta_t=3.6,
                target_temp=69.8,
            ),
        ]

        celsius_prediction = predict_preconditioning_lead(
            celsius_observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )
        fahrenheit_prediction = predict_preconditioning_lead(
            fahrenheit_observations,
            "heat",
            target_temp=69.8,
            current_temp=66.2,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(celsius_prediction["recommended_lead_minutes"], 110)
        self.assertEqual(fahrenheit_prediction["recommended_lead_minutes"], 110)

    def test_adaptive_prediction_expires_old_partial_samples(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            _preconditioning_observation(90, quality="partial", delta_t=2, created_day=1),
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 50, 60, 70, 80)
            ],
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 6, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["recommended_lead_minutes"], 70)

    def test_adaptive_prediction_ignores_partial_refuted_by_later_similar_complete_samples(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            _preconditioning_observation(90, quality="partial", delta_t=2, created_day=18),
            *[
                _preconditioning_observation(
                    minutes,
                    quality="complete",
                    delta_t=2,
                    created_day=19,
                )
                for minutes in (40, 50, 60, 70, 80)
            ],
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["recommended_lead_minutes"], 70)

    def test_adaptive_prediction_keeps_heat_and_cool_separate(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", mode="heat", delta_t=2)
                for minutes in (70, 75, 80, 85, 90)
            ],
            *[
                _preconditioning_observation(minutes, quality="complete", mode="cool", delta_t=2)
                for minutes in (20, 25, 30, 35, 40)
            ],
        ]

        heat_prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )
        cool_prediction = predict_preconditioning_lead(
            observations,
            "cool",
            target_temp=23,
            current_temp=25,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(heat_prediction["recommended_lead_minutes"], 90)
        self.assertEqual(cool_prediction["recommended_lead_minutes"], 40)

    def test_adaptive_prediction_skips_small_temperature_delta(self) -> None:
        config = normalize_preconditioning_data({})

        prediction = predict_preconditioning_lead(
            [_preconditioning_observation(40, quality="complete", delta_t=2)],
            "heat",
            target_temp=21,
            current_temp=20.8,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertIsNone(prediction["recommended_lead_minutes"])

    def test_adaptive_prediction_raises_percentile_after_recent_partials(self) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 50, 60, 70, 80, 90)
            ],
            _preconditioning_observation(60, quality="partial", delta_t=2),
            _preconditioning_observation(65, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["comfort_percentile"], 90)
        self.assertEqual(prediction["recommended_lead_minutes"], 90)

    def test_adaptive_prediction_keeps_percentile_at_exactly_twenty_percent_partials(
        self,
    ) -> None:
        config = normalize_preconditioning_data({})
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 45, 50, 55, 60, 65, 70, 75)
            ],
            _preconditioning_observation(80, quality="partial", delta_t=2),
            _preconditioning_observation(85, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["comfort_percentile"], 80)

    def test_adaptive_prediction_keeps_percentile_at_exactly_ten_percent_partials(
        self,
    ) -> None:
        config = normalize_preconditioning_data({"comfort_percentile": 85})
        observations = [
            *[
                _preconditioning_observation(minutes, quality="complete", delta_t=2)
                for minutes in (40, 45, 50, 55, 60, 65, 70, 75, 80)
            ],
            _preconditioning_observation(85, quality="partial", delta_t=2),
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["comfort_percentile"], 85)

    def test_adaptive_prediction_lowers_high_percentile_without_recent_partials(
        self,
    ) -> None:
        config = normalize_preconditioning_data({"comfort_percentile": 90})
        observations = [
            _preconditioning_observation(minutes, quality="complete", delta_t=2)
            for minutes in range(40, 90, 5)
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["comfort_percentile"], 80)

    def test_adaptive_prediction_dynamic_percentile_uses_last_ten_same_mode_samples(
        self,
    ) -> None:
        config = normalize_preconditioning_data({"comfort_percentile": 85})
        observations = [
            *[
                _preconditioning_observation(
                    90 + index,
                    quality="partial",
                    mode="heat",
                    delta_t=2,
                )
                for index in range(3)
            ],
            _preconditioning_observation(
                90,
                quality="partial",
                mode="cool",
                delta_t=2,
            ),
            _preconditioning_observation(
                90,
                quality="invalid",
                mode="heat",
                delta_t=2,
            ),
            *[
                _preconditioning_observation(
                    40 + index,
                    quality="complete",
                    mode="heat",
                    delta_t=2,
                )
                for index in range(10)
            ],
        ]

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["comfort_percentile"], 80)

    def test_adaptive_prediction_matches_documented_initial_model_example(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {
                "similar_sample_count": 5,
                "max_lead_minutes": 120,
                "adaptive_percentile_enabled": False,
            }
        )

        prediction = predict_preconditioning_lead(
            _documented_preconditioning_observations(),
            "heat",
            target_temp=21,
            current_temp=18.8,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "initial_model")
        self.assertEqual(prediction["similar_sample_count"], 5)
        self.assertEqual(prediction["complete_sample_count"], 3)
        self.assertEqual(prediction["partial_sample_count"], 2)
        self.assertEqual(prediction["invalid_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 85)

    def test_adaptive_prediction_matches_documented_history_example(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {
                "similar_sample_count": 9,
                "max_lead_minutes": 120,
                "adaptive_percentile_enabled": False,
            }
        )

        prediction = predict_preconditioning_lead(
            _documented_preconditioning_observations(),
            "heat",
            target_temp=21,
            current_temp=18.8,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["comfort_percentile"], 80)
        self.assertEqual(prediction["similar_sample_count"], 9)
        self.assertEqual(prediction["complete_sample_count"], 6)
        self.assertEqual(prediction["partial_sample_count"], 3)
        self.assertEqual(prediction["invalid_sample_count"], 1)
        self.assertEqual(prediction["recommended_lead_minutes"], 85)

    def test_adaptive_prediction_weights_recent_complete_samples_more_heavily(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {
                "adaptive_percentile_enabled": False,
                "recency_decay_days": 30,
            }
        )
        observations = [
            _preconditioning_observation(
                minutes,
                quality="complete",
                delta_t=2,
                created_at="2026-04-01T19:00:00+00:00",
            )
            for minutes in (20, 30, 40, 50)
        ]
        observations.append(
            _preconditioning_observation(
                90,
                quality="complete",
                delta_t=2,
                created_day=19,
            )
        )

        prediction = predict_preconditioning_lead(
            observations,
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
        )

        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["complete_sample_count"], 5)
        self.assertEqual(prediction["recommended_lead_minutes"], 90)

    def test_adaptive_prediction_uses_outdoor_temperature_for_similarity(
        self,
    ) -> None:
        config = normalize_preconditioning_data(
            {
                "adaptive_percentile_enabled": False,
                "similar_sample_count": 5,
                "max_lead_minutes": 300,
            }
        )
        cold_samples = [
            {
                **_preconditioning_observation(
                    minutes,
                    quality="complete",
                    delta_t=2,
                ),
                "outdoor_temp_target": 4.0,
            }
            for minutes in (40, 45, 50, 55, 60)
        ]
        warm_samples = [
            {
                **_preconditioning_observation(
                    minutes,
                    quality="complete",
                    delta_t=2,
                ),
                "outdoor_temp_target": 18.0,
            }
            for minutes in (100, 105, 110, 115, 120)
        ]

        prediction = predict_preconditioning_lead(
            [*warm_samples, *cold_samples],
            "heat",
            target_temp=21,
            current_temp=19,
            config=config,
            now=datetime(2026, 5, 20, 12, 0).astimezone(),
            outdoor_temp_target=5.0,
        )

        self.assertTrue(prediction["used_outdoor_temperature"])
        self.assertEqual(prediction["source"], "history")
        self.assertEqual(prediction["complete_sample_count"], 5)
        self.assertEqual(prediction["recommended_lead_minutes"], 55)

    def test_normalize_schedule_data_preserves_valid_custom_templates(self) -> None:
        data = normalize_schedule_data(
            {
                "templates": [
                    {
                        "key": "evening",
                        "name": "Evening",
                        "blocks": [
                            {
                                "start": "22:00",
                                "temperature": 18,
                            },
                            {
                                "start": "18:00",
                                "temperature": 21,
                                "hvac_mode": "heat",
                            },
                        ],
                    },
                    {
                        "key": "broken",
                        "name": "",
                        "blocks": [],
                    },
                ],
            },
            ["climate.salon"],
        )

        self.assertEqual(
            [{**template, "blocks": [{key: value for key, value in block.items() if key != "slot_id"} for block in template["blocks"]]} for template in data["templates"]],
            [
                {
                    "key": "home_day",
                    "name": "Home day",
                    "blocks": [
                        {
                            "start": "07:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                        },
                        {
                            "start": "23:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 17.0,
                        },
                    ],
                },
                {
                    "key": "away_workday",
                    "name": "Away workday",
                    "blocks": [
                        {
                            "start": "06:30",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                        },
                        {
                            "start": "08:30",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 18.0,
                        },
                        {
                            "start": "17:30",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                        },
                        {
                            "start": "23:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 17.0,
                        },
                    ],
                },
                {
                    "key": "all_day_comfort",
                    "name": "All-day comfort",
                    "blocks": [
                        {
                            "start": "00:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                        }
                    ],
                },
                {
                    "key": "night_setback",
                    "name": "Night setback",
                    "blocks": [
                        {
                            "start": "00:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 17.0,
                        },
                        {
                            "start": "06:30",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                        },
                        {
                            "start": "23:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 17.0,
                        },
                    ],
                },
                {
                    "key": "off_day",
                    "name": "Off all day",
                    "blocks": [
                        {
                            "start": "00:00",
                            "action": ACTION_TURN_OFF,
                        }
                    ],
                },
                {
                    "key": "clear_day",
                    "name": "Clear day",
                    "blocks": [],
                },
                {
                    "key": "evening",
                    "name": "Evening",
                    "blocks": [
                        {
                            "start": "18:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 21.0,
                            "hvac_mode": "heat",
                        },
                        {
                            "start": "22:00",
                            "action": ACTION_SET_TEMPERATURE,
                            "temperature": 18.0,
                        },
                    ],
                }
            ],
        )

        reloaded = normalize_schedule_data(data, ["climate.salon"])
        self.assertEqual(reloaded["templates"], data["templates"])

    def test_normalize_schedule_data_does_not_reseed_deleted_templates(self) -> None:
        data = normalize_schedule_data(
            {
                "templates": [],
                "templates_seeded": True,
                "templates_seeded_version": DEFAULT_SCHEDULE_TEMPLATES_VERSION,
            },
            ["climate.salon"],
        )

        self.assertEqual(data["templates"], [])
        self.assertTrue(data["templates_seeded"])
        self.assertEqual(
            data["templates_seeded_version"],
            DEFAULT_SCHEDULE_TEMPLATES_VERSION,
        )

    def test_normalize_schedule_data_adds_new_default_templates_once(self) -> None:
        data = normalize_schedule_data(
            {
                "templates": [],
                "templates_seeded": True,
            },
            ["climate.salon"],
        )

        self.assertEqual(
            data["templates"],
            [
                {
                    "key": "clear_day",
                    "name": "Clear day",
                    "blocks": [],
                }
            ],
        )
        self.assertTrue(data["templates_seeded"])
        self.assertEqual(
            data["templates_seeded_version"],
            DEFAULT_SCHEDULE_TEMPLATES_VERSION,
        )

    def test_normalize_schedule_data_preserves_boost_previous_state(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "override": {
                            "type": "boost",
                            "started_at": "2026-05-19T17:00:00+00:00",
                            "until": "2026-05-19T17:30:00+00:00",
                            "temperature": 23,
                            "hvac_mode": "heat",
                            "previous_state": {
                                "hvac_mode": "cool",
                                "temperature": "19",
                            },
                        },
                    }
                }
            },
            ["climate.salon"],
        )

        override = data["zones"]["climate.salon"]["override"]

        self.assertIsNotNone(override)
        self.assertEqual(
            override["previous_state"],
            {
                "hvac_mode": "cool",
                "temperature": 19.0,
            },
        )

    def test_normalize_schedule_data_preserves_zone_pause_override(self) -> None:
        data = normalize_schedule_data(
            {
                "zones": {
                    "climate.salon": {
                        "enabled": True,
                        "schedule": empty_week_schedule(),
                        "override": {
                            "type": "pause",
                            "started_at": "2026-05-19T17:00:00+00:00",
                            "until": "2026-05-19T18:00:00+00:00",
                            "action": ACTION_TURN_OFF,
                        },
                    }
                }
            },
            ["climate.salon"],
        )

        self.assertEqual(
            data["zones"]["climate.salon"]["override"],
            {
                "type": "pause",
                "started_at": "2026-05-19T17:00:00+00:00",
                "until": "2026-05-19T18:00:00+00:00",
                "action": ACTION_TURN_OFF,
            },
        )

