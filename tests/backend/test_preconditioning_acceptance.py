"""Replay comfort-time predictions with only the evidence available each morning."""

from datetime import datetime, timedelta, timezone
import unittest

from .helpers import models_module, normalize_preconditioning_data
from custom_components.velair import api, storage


def _comfort_time(day):
    return datetime(2026, 12, day, 6, 45, tzinfo=timezone.utc)


def _room(mode, gap):
    return 18.5 - gap if mode == "heat" else 18.5 + gap


def _morning(mode, day, gap, reached_after, *, startup=180):
    scheduled = _comfort_time(day)
    started = scheduled - timedelta(minutes=startup)
    reached = reached_after is not None
    observed = started + timedelta(minutes=reached_after) if reached else scheduled
    return {
        "entity_id": "climate.bedroom",
        "mode": mode,
        "target_temp": 18.5,
        "initial_temp": _room(mode, gap),
        "delta_t": gap,
        "start_time": started.isoformat(),
        "scheduled_time": scheduled.isoformat(),
        "created_at": observed.isoformat(),
        "startup_minutes": startup,
        "quality": "complete" if reached else "partial",
        "reached": reached,
        "minutes_to_reach": reached_after,
        "outdoor_temp_start": None,
        "outdoor_temp_target": None,
    }


def _forecast(mode, history, gap, day=25, **settings):
    return models_module.predict_preconditioning_lead(
        history, mode, target_temp=18.5, current_temp=_room(mode, gap),
        config=normalize_preconditioning_data({
            "enabled": True,
            "minimum_delta_temperature": 0.1,
            "max_lead_minutes": 180,
            "fallback_minutes_per_degree": 65,
            **settings,
        }),
        now=_comfort_time(day) - timedelta(hours=3),
    )


class PreconditioningAcceptanceTest(unittest.TestCase):
    def test_december_mornings_replay_and_mirrored_cooling(self):
        # Reconstructed earlier successes. Later observations use the reported
        # starts, including 180 minutes of preparation even on easier mornings.
        earlier = [(0.8, 55), (1.05, 77), (1.2, 86), (1.35, 97), (1.5, 110), (1.65, 119)]
        for mode in ("heat", "cool"):
            history = [_morning(mode, d, gap, minutes)
                       for d, (gap, minutes) in enumerate(earlier, 1)]
            history.append(_morning(mode, 10, 2.5, None, startup=150))
            for day, gap, minutes, expected in (
                (17, 1.90, 132, 145),
                (18, 0.85, 70, 80),
                (22, 1.85, 136, 140),
            ):
                with self.subTest(mode=mode, day=day):
                    forecast = _forecast(mode, history, gap, day)
                    self.assertEqual(forecast["source"], "history")
                    self.assertEqual(forecast["recommended_lead_minutes"], expected)
                    self.assertEqual(forecast["diagnostics"]["final_lead_minutes"], expected)
                history.append(_morning(mode, day, gap, minutes))
            # Easier successes do not prove the coldest/hottest start safe.
            with self.subTest(mode=mode, gap=2.5):
                self.assertGreater(_forecast(mode, history, 2.5)["recommended_lead_minutes"], 150)

    def test_saturated_exact_history_changes_only_after_sustained_new_evidence(self):
        for mode in ("heat", "cool"):
            for old, recent in ((50, 135), (150, 45)):
                with self.subTest(mode=mode, old=old):
                    history = [_morning(mode, day, 2.0, old) for day in range(1, 11)]
                    newer = [_morning(mode, day, 2.0, recent) for day in range(17, 24)]
                    for count in (0, 1, 4, 5, 7):
                        forecast = _forecast(mode, history + newer[:count], 2.0,
                                             similar_sample_count=5)
                        lead = forecast["recommended_lead_minutes"]
                        self.assertEqual(forecast["source"], "history")
                        self.assertEqual(forecast["similar_sample_count"], 5)
                        if count < 5:
                            self.assertEqual(lead, old)
                        elif old < recent:
                            self.assertGreater(lead, old)
                        else:
                            self.assertLess(lead, old)

    def test_sustained_change_in_other_conditions_cannot_displace_exact_matches(self):
        for mode, other in (("heat", "cool"), ("cool", "heat")):
            history = [_morning(mode, day, 2.0, 50) for day in range(1, 11)]
            for other_mode, gap in ((mode, 1.8), (other, 2.0)):
                with self.subTest(mode=mode, other_mode=other_mode, gap=gap):
                    newer = [_morning(other_mode, day, gap, 135) for day in range(17, 24)]
                    forecast = _forecast(mode, history + newer, 2.0, similar_sample_count=5)
                    self.assertEqual(forecast["recommended_lead_minutes"], 50)

    def test_high_inertia_shorter_gap_needs_corroborating_successes(self):
        for mode in ("heat", "cool"):
            history = [_morning(mode, day, 2.5, 165) for day in range(1, 7)]
            history.append(_morning(mode, 10, 2.5, None, startup=150))
            for count, expected in enumerate((165, 165, 105, 105)):
                with self.subTest(mode=mode, later_successes=count):
                    forecast = _forecast(mode, history, 0.85, day=11 + count)
                    self.assertEqual(forecast["recommended_lead_minutes"], expected)
                history.append(_morning(mode, 11 + count, 0.85, 105))

    def test_decimal_deadband_and_five_minute_rounding_for_cold_start_and_history(self):
        for mode in ("heat", "cool"):
            history = [_morning(mode, day, 0.6, 45) for day in range(1, 7)]
            for evidence in ([], history):
                for gap, expected in ((0.1, None), (0.101, 35 if not evidence else 10),
                                      (0.6, 45), (0.601, 50)):
                    with self.subTest(mode=mode, count=len(evidence), gap=gap):
                        forecast = _forecast(mode, evidence, gap, fallback_minutes_per_degree=25)
                        self.assertEqual(forecast["recommended_lead_minutes"], expected)

    def test_persisted_comfort_evidence_does_not_change_learning_or_affect_legacy_rows(self):
        entity = "climate.bedroom"
        baseline = [_morning("heat", day, 2, 60) for day in range(1, 7)]
        baseline.append(_morning("heat", 7, 2, None, startup=65))
        evidence = {
            "comfort_status": "shortfall", "comfort_temp": 18.0,
            "comfort_freshness": "reported", "crossing_minutes": 8,
        }
        rows = [*baseline[:-1], {**baseline[-1], **evidence}]
        learning = models_module.normalize_preconditioning_learning_data(
            {entity: {"heat": {"observations": rows}}}, [entity],
        )
        stored = learning[entity]["heat"]["observations"]
        self.assertNotIn("comfort_status", stored[0])
        self.assertEqual(_forecast("heat", stored, 2), _forecast("heat", baseline, 2))
        storage._convert_scheduler_temperatures({"preconditioning_learning": learning}, "°C", "°F")
        status = api._build_preconditioning_direction_summary(
            stored, normalize_preconditioning_data(None), direction="heat", supported=True,
        )
        self.assertEqual(status["last_evaluation"], {
            **evidence, "comfort_temp": 64.4, "scheduled_time": _comfort_time(7).isoformat(),
        })
        self.assertEqual(status["complete_sample_count"], 6)
        self.assertEqual(status["partial_sample_count"], 1)


class RecentMissAcceptanceTest(unittest.TestCase):
    """A close failed attempt and an independently slower recovery are both needed."""

    @staticmethod
    def evidence(mode="heat", *, gap=2.29, startup=55, usual=60, slower=122):
        # Eight ordinary completions retire the old floor. The last completion
        # covers twice today's gap, so 122 minutes projects to exactly 61.
        return [
            _morning(mode, 13, gap, None, startup=startup),
            *[_morning(mode, day, 1.8, usual) for day in range(14, 22)],
            _morning(mode, 22, 3.6, slower),
        ]

    def test_strict_distance_cutoff_across_units_and_directions(self):
        for mode in ("heat", "cool"):
            for gap, expected in ((2.29, 65), (2.30, 60), (2.31, 60)):
                with self.subTest(mode=mode, gap=gap):
                    rows = self.evidence(mode, gap=gap)
                    forecast = _forecast(mode, rows, 1.8)
                    self.assertEqual(forecast["recommended_lead_minutes"], expected)
                    # Mirrored 1.8 °C and 3.24 °F gaps. The exact 0.5 °C
                    # distance is particularly sensitive to binary subtraction.
                    learning = {"climate.bedroom": {mode: {"observations": rows}}}
                    storage._convert_scheduler_temperatures(
                        {"preconditioning_learning": learning}, "°C", "°F",
                    )
                    fahrenheit = models_module.predict_preconditioning_lead(
                        rows, mode, target_temp=65.3, current_temp=62.06 if mode == "heat" else 68.54,
                        temperature_delta_scale=1 / 1.8, now=_comfort_time(25),
                        config=normalize_preconditioning_data({"enabled": True}),
                    )
                    self.assertEqual(fahrenheit["recommended_lead_minutes"], expected)

    def test_only_the_last_ten_valid_attempts_in_this_direction_count(self):
        rows = self.evidence()
        noise = [dict(rows[1], quality="invalid"), _morning("cool", 23, 1.8, 120)]
        older_completion = _morning("heat", 12, 3.6, 122)
        ordinary = _morning("heat", 23, 1.8, 60)
        for label, history, expected in (
            ("both outside nearest five", rows, 65),
            ("noise cannot evict evidence", rows + noise, 65),
            ("only nine valid", rows[:1] + rows[2:] + noise, 60),
            ("partial too old in sequence", rows + [ordinary], 60),
            ("slow run too old in sequence", [older_completion, *rows[:-1], ordinary], 60),
            ("miss one minute too short", self.evidence(startup=54), 60),
            ("only half a minute slower", self.evidence(slower=121), 60),
        ):
            with self.subTest(case=label):
                result = _forecast("heat", history, 1.8, similar_sample_count=5)
                self.assertEqual(result["recommended_lead_minutes"], expected)

    def test_expiry_rounding_and_configuration_limits(self):
        rows = self.evidence()
        expiry = _comfort_time(25) - timedelta(hours=3, days=12)
        for age, expected in ((0, 65), (1, 60)):
            with self.subTest(seconds_past_expiry=age):
                first = dict(rows[0], created_at=(expiry - timedelta(seconds=age)).isoformat())
                result = _forecast("heat", [first, *rows[1:]], 1.8, partial_expiry_days=12)
                self.assertEqual(result["recommended_lead_minutes"], expected)
        for settings, expected in (
            ({"adaptive_percentile_enabled": False}, 60),
            ({"min_start_minutes": 65}, None),
        ):
            with self.subTest(settings=settings):
                result = _forecast("heat", rows, 1.8, **settings)
                self.assertEqual(result["recommended_lead_minutes"], expected)
        # A shorter recovery at half the gap still projects to 62 minutes
        # and stays eligible even with max_lead_minutes set to 60.
        eligible = [*rows[:-1], _morning("heat", 22, 0.9, 31)]
        capped = _forecast("heat", eligible, 1.8, max_lead_minutes=60)
        self.assertTrue(capped["diagnostics"]["limited_by_max_lead"])
        self.assertEqual(capped["recommended_lead_minutes"], 60)
        self.assertEqual(_forecast("heat", self.evidence(usual=59), 1.8)["recommended_lead_minutes"], 60)
        dominant = [*rows[1:], _morning("heat", 23, 1.8, None, startup=75)]
        self.assertEqual(_forecast("heat", dominant, 1.8)["recommended_lead_minutes"], 90)

    def test_ten_observations_without_five_completions_keep_the_initial_prediction(self):
        attempts = [_morning("heat", day, 2.29, None, startup=55) for day in range(8, 14)]
        rows = [*attempts, *self.evidence()[-4:]]
        result = _forecast("heat", rows, 1.8, fallback_minutes_per_degree=16.5)
        self.assertEqual(result["source"], "initial_model")
        self.assertEqual(result["recommended_lead_minutes"], 60)

    def test_existing_floor_equal_to_estimate_does_not_trigger_a_rounding_step(self):
        for gap in (1.8, 1.9):
            with self.subTest(gap=gap):
                rows = [
                    _morning("heat", 13, gap, None, startup=55),
                    *[_morning("heat", day, gap, 60) for day in range(14, 21)],
                    _morning("heat", 21, gap * 2, 122),
                    # The latest 50-minute miss establishes a 60-minute floor.
                    _morning("heat", 22, gap, None, startup=50),
                ]
                result = _forecast("heat", rows, gap)
                self.assertEqual(result["recommended_lead_minutes"], 60)
                self.assertEqual(result["diagnostics"]["partial_floor_minutes"], 60)
