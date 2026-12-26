"""Regression scenarios for local adaptive preconditioning."""

from datetime import datetime, timedelta, timezone
import unittest

from .test_models import _preconditioning_observation
from custom_components.velair.models import (
    normalize_preconditioning_data,
    preconditioning_prediction_time_input,
    predict_preconditioning_lead,
    trim_preconditioning_observations,
)


class AdaptivePreconditioningPredictorTest(unittest.TestCase):
    now = datetime(2026, 12, 24, 6, 45, tzinfo=timezone.utc)

    def row(self, days_ago, minutes, gap=2, *, partial=False, mode="heat", target=21):
        return _preconditioning_observation(
            minutes,
            quality="partial" if partial else "complete",
            mode=mode,
            delta_t=gap,
            target_temp=target,
            created_at=(self.now - timedelta(days=days_ago)).isoformat(),
        )

    def predict(self, rows, gap=2, *, mode="heat", target=21, now=None,
                outdoor=None, scale=1, **settings):
        return predict_preconditioning_lead(
            rows, mode, target_temp=target,
            current_temp=target - gap if mode == "heat" else target + gap,
            config=normalize_preconditioning_data(settings),
            now=now or self.now, outdoor_temp_target=outdoor,
            temperature_delta_scale=scale,
        )

    def test_exact_decimal_edges_in_both_directions(self):
        for mode in ("heat", "cool"):
            with self.subTest(mode=mode):
                self.assertIsNone(self.predict([], 0.3, mode=mode)["recommended_lead_minutes"])
                self.assertEqual(self.predict([], 0.301, mode=mode)["recommended_lead_minutes"], 40)
                self.assertEqual(self.predict([], 0.8, mode=mode)["recommended_lead_minutes"], 50)
                rows = [self.row(day, 30, 2.1, mode=mode) for day in range(5)]
                self.assertEqual(self.predict(rows, 2.1, mode=mode)["recommended_lead_minutes"], 30)
                self.assertEqual(self.predict(rows, 2.101, mode=mode)["recommended_lead_minutes"], 35)

    def test_saturated_history_relearns_in_both_directions_of_change(self):
        for minutes, expected in ((15, 71), (60, 83)):
            with self.subTest(minutes=minutes):
                rows = [self.row(day, 30) for day in range(160, 90, -1)]
                accurate = 0
                for day in range(90, 0, -1):
                    now = self.now - timedelta(days=day)
                    lead = self.predict(rows, now=now)["recommended_lead_minutes"]
                    accurate += abs(lead - minutes) <= 5
                    observed = self.row(day, min(lead, minutes), partial=lead < minutes)
                    rows = trim_preconditioning_observations([*rows, observed])
                self.assertEqual(accurate, expected)
                self.assertEqual(self.predict(rows)["recommended_lead_minutes"], minutes)

    def test_exact_ties_need_corroboration_and_respect_outdoor_context(self):
        baseline = [self.row(day, 40) for day in range(50, 25, -1)]
        change = [self.row(day, 60) for day in range(6, 1, -1)]
        for count in range(5):
            self.assertEqual(self.predict(baseline + change[:count])["recommended_lead_minutes"], 40)
        # The five recent changes need not be adjacent or stored in time order.
        rows = baseline + change[::-1] + [self.row(1, 40), self.row(0, 40)]
        self.assertEqual(self.predict(rows)["recommended_lead_minutes"], 60)
        self.assertEqual(self.predict(rows, 2.01)["recommended_lead_minutes"], 45)
        with_weather = [dict(row, outdoor_temp_target=8) for row in baseline] + change
        self.assertEqual(self.predict(with_weather, outdoor=8)["recommended_lead_minutes"], 40)
        self.assertEqual(self.predict(with_weather)["recommended_lead_minutes"], 60)

    def test_stale_partials_cannot_permanently_force_bootstrap(self):
        blocked = [self.row(day, 90, partial=True) for day in range(70, 45, -1)]
        complete = [self.row(day, 40) for day in range(5)]
        self.assertEqual(self.predict(blocked + complete[:4])["source"], "initial_model")
        trained = self.predict(blocked + complete)
        self.assertEqual(trained["source"], "history")
        self.assertEqual(trained["recommended_lead_minutes"], 40)
        self.assertEqual(trained["similar_sample_count"], 5)

    def test_partial_in_a_small_refreshed_window_preserves_the_trained_rate(self):
        settings = dict(similar_sample_count=5, fallback_minutes_per_degree=20, max_lead_minutes=180)
        for mode in ("heat", "cool"):
            rows = [self.row(day, 145, mode=mode) for day in range(20, 10, -1)]
            rows.extend(self.row(day, 180, mode=mode) for day in range(7, 2, -1))
            self.assertEqual(self.predict(rows, mode=mode, **settings)["recommended_lead_minutes"], 180)
            for count, day in enumerate((2, 1), start=1):
                rows.append(self.row(day, 100, partial=True, mode=mode))
                result = self.predict(rows, mode=mode, **settings)
                self.assertEqual(result["source"], "history")
                self.assertEqual(result["recommended_lead_minutes"], 180)
                self.assertEqual(result["similar_sample_count"], 5)
                self.assertEqual(result["complete_sample_count"], 5 - count)
                self.assertEqual(result["partial_sample_count"], count)
                self.assertEqual(result["diagnostics"]["partial_floor_minutes"], 120)

    def test_fully_partial_window_keeps_the_new_floor_and_last_trained_rate(self):
        rows = [self.row(day, 60) for day in range(10, 5, -1)]
        rows.extend(self.row(day, 75, partial=True) for day in range(5, 0, -1))
        result = self.predict(rows, similar_sample_count=5)
        self.assertEqual(result["source"], "history")
        self.assertEqual(result["diagnostics"]["complete_estimate_minutes"], 60)
        self.assertEqual(result["recommended_lead_minutes"], 90)
        self.assertEqual(result["complete_sample_count"], 0)
        self.assertEqual(result["partial_sample_count"], 5)
        self.assertEqual(result["similar_sample_count"], 5)
        # A nearby but distinct set of conditions cannot fill the training gap.
        rows[0]["delta_t"] = 2.01
        self.assertEqual(self.predict(rows, similar_sample_count=5)["source"], "initial_model")

    def test_historical_failures_remain_evidence_but_do_not_revive_a_floor(self):
        baseline = [self.row(day, 40) for day in range(120, 95, -1)]
        misses = [self.row(day, 60, partial=True) for day in (47, 46)]
        recent = [self.row(day, 60) for day in (45, 44, 43)]
        prediction = self.predict(baseline + misses + recent)
        self.assertEqual(prediction["recommended_lead_minutes"], 60)
        self.assertEqual(prediction["diagnostics"]["partial_floor_minutes"], 0)

    def test_partial_timestamp_eligibility_invalidates_projection(self):
        rows = [self.row(day, 40) for day in range(50, 25, -1)]
        rows.extend(self.row(day, 60, partial=True) for day in range(3, -2, -1))
        history = {"heat": {"observations": rows}}
        config = normalize_preconditioning_data({"enabled": True})
        tomorrow = self.now + timedelta(days=1)
        self.assertEqual(self.predict(rows)["recommended_lead_minutes"], 40)
        self.assertEqual(self.predict(rows, now=tomorrow)["recommended_lead_minutes"], 75)
        self.assertNotEqual(
            preconditioning_prediction_time_input(history, config, self.now),
            preconditioning_prediction_time_input(history, config, tomorrow),
        )

    def test_issue_63_replay_with_six_reconstructed_earlier_recoveries(self):
        earlier = [(0.8, 55), (1.05, 77), (1.2, 86), (1.35, 97), (1.5, 110), (1.65, 119)]
        rows = [self.row(24 - day, minutes, gap, target=18.5)
                for day, (gap, minutes) in enumerate(earlier, 1)]
        rows.append(self.row(14, 150, 2.5, target=18.5, partial=True))
        for day, gap, duration, floor, expected in (
            (17, 1.90, 132, 142, 145), (18, 0.85, 70, 77, 80), (22, 1.85, 136, 139, 140),
        ):
            prediction = self.predict(
                rows, gap, target=18.5, minimum_delta_temperature=0.1,
                fallback_minutes_per_degree=65, max_lead_minutes=180,
                now=self.now - timedelta(days=24 - day),
            )
            self.assertEqual(prediction["diagnostics"]["partial_floor_minutes"], floor)
            self.assertEqual(prediction["recommended_lead_minutes"], expected)
            rows.append(self.row(24 - day, duration, gap, target=18.5))

    def test_margin_rejects_unrelated_or_unreliable_corroboration(self):
        slow = self.row(10, 64)
        others = [self.row(9, 55, partial=True)] + [self.row(d, 60) for d in range(8, 0, -1)]
        for change in ({"created_at": "bad date"}, {"created_at": self.row(-1, 64)["created_at"]},
                       {"created_at": self.row(31, 64)["created_at"]}, {"target_temp": 23}):
            with self.subTest(change=change):
                result = self.predict([{**slow, **change}, *others])
                self.assertEqual(result["recommended_lead_minutes"], 60)
        rows = [dict(row, outdoor_temp_target=4) for row in [slow, *others]]
        self.assertEqual(self.predict(rows, outdoor=4)["recommended_lead_minutes"], 65)
        for i in (0, 1):
            with self.subTest(missing_outdoor=i):
                changed = rows.copy()
                changed[i] = dict(rows[i], outdoor_temp_target=None)
                self.assertEqual(self.predict(changed, outdoor=4)["recommended_lead_minutes"], 60)

    def test_corroboration_expiry_invalidates_forecast_but_keeps_trained_rate(self):
        rows = [self.row(30, 64), self.row(9, 55, partial=True)]
        rows.extend(self.row(day, 60) for day in range(8, 0, -1))
        history = {"heat": {"observations": rows}}
        config = normalize_preconditioning_data({"enabled": True})
        after = self.now + timedelta(seconds=1)
        self.assertNotEqual(
            preconditioning_prediction_time_input(history, config, self.now),
            preconditioning_prediction_time_input(history, config, after),
        )
        for instant, lead in ((self.now, 65), (after, 60)):
            result = self.predict(rows, now=instant)
            self.assertEqual(result["recommended_lead_minutes"], lead)
            self.assertEqual(result["diagnostics"]["complete_estimate_minutes"], 60)

    def test_high_inertia_resists_one_fast_outlier(self):
        rows = [self.row(day, 165, 2.5) for day in range(10, 5, -1)]
        rows.append(self.row(5, 150, 2.5, partial=True))
        outlier = self.row(4, 55, 0.65)
        self.assertEqual(self.predict(rows + [outlier], 0.85)["recommended_lead_minutes"], 165)
        for day, expected in zip((4, 3, 2, 1), (165, 165, 105, 105), strict=True):
            self.assertEqual(self.predict(rows, 0.85)["recommended_lead_minutes"], expected)
            rows.append(self.row(day, 105, 0.85))

    def test_partial_duration_and_gap_both_weight_the_remaining_margin(self):
        for attempted, floor, lead in ((60, 0, 35), (75, 44, 45), (90, 59, 60)):
            rows = [self.row(day, 20, 1) for day in (9, 8)]
            rows.append(self.row(7, attempted, 2.5, partial=True))
            rows.extend(self.row(day, 20, 1) for day in (6, 5, 4))
            # At 1.75 degrees exactly half the original unproven gap remains.
            diagnostics = self.predict(rows, 1.75)["diagnostics"]
            self.assertEqual(diagnostics["complete_estimate_minutes"], 35)
            self.assertEqual(diagnostics["partial_floor_minutes"], floor)
            self.assertEqual(diagnostics["final_lead_minutes"], lead)

    def test_easy_successes_only_retire_the_proven_range_across_units(self):
        for factor, target in ((1, 21), (1.8, 69.8)):
            rows = [self.row(day, 42, 0.85 * factor, target=target) for day in (10, 9)]
            rows.append(self.row(8, 150, 2.5 * factor, target=target, partial=True))
            rows.extend(self.row(day, 42, 0.85 * factor, target=target) for day in (7, 6, 5))
            for gap, expected in ((0.85, 45), (2.5, 180)):
                prediction = self.predict(rows, gap * factor, target=target, scale=1 / factor)
                self.assertEqual(prediction["recommended_lead_minutes"], expected)
            expired = self.predict(rows, 2.5 * factor, target=target, scale=1 / factor,
                                   now=self.now + timedelta(days=23))
            self.assertEqual(expired["recommended_lead_minutes"], 125)
