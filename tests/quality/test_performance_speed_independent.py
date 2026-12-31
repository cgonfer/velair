"""Exercise the release CLI and real reports without starting Docker or a browser."""

from contextlib import nullcontext, redirect_stdout
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile

from scripts.quality import run as runner


def release_metrics(latency):
    rows = []
    for name, seconds, rate in (
        ("idle", 60, 0), ("unrelated_activity", 60, 5),
        ("combined_activity", 60, 6), ("burst_recovery", 30, 20),
    ):
        requests = seconds * rate
        rows.append({
            "id": name, "status": "passed",
            "phases": {"id": name, "warmup_seconds": 20, "recovery_seconds": 20,
                       "measurement_seconds": seconds, "rate": rate},
            "load": {"planned": requests, "requested": requests, "completed": requests,
                     "failed": 0, "observed": requests, "expected_observed": requests},
            "samples": {"service_roundtrip_ms": [latency] * requests, "browser_task_ms": [2]},
        })
    rows[2]["editingEvidence"] = "draft-preserved-during-updates"
    rows[2]["samples"].update(interaction_ms=[15], save_persist_ms=[45])
    return {"schema_version": 1, "suite": "release", "status": "passed",
            "duration_scale": 1, "scenarios": rows, "limitations": []}


class PerformanceSpeedTest(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory(prefix="velair-performance-")))
        self.output = root / "reports"
        self.archive = root / "velair.zip"
        with zipfile.ZipFile(self.archive, "w") as archive:
            archive.writestr("manifest.json", "{}")
            archive.writestr("frontend/velair-card.js", "candidate")
        self.previous = root / "previous"
        (self.previous / "frontend").mkdir(parents=True)
        (self.previous / "frontend/velair-card.js").write_text("baseline", encoding="utf-8")
        self.metrics = {"baseline": release_metrics(10), "candidate": release_metrics(15)}
        self.exit_codes = {}
        self.loads = []
        self.active = None
        self.enterContext(patch.object(os, "environ", {
            **os.environ,
            "QUALITY_TESTED_SHA": "c" * 40, "QUALITY_BASE_SHA": "b" * 40,
            "QUALITY_COMPARISON_UNAVAILABLE": "",
        }))
        self.enterContext(patch.object(runner, "workspace_dirty", return_value=False))
        self.enterContext(patch.object(runner, "checked", side_effect=self.command))
        browser = {"endpoint": "ws://localhost:3000", "imageId": "browser-image"}
        self.browser = self.enterContext(patch.object(runner.quality_browser, "server", return_value=nullcontext(browser)))
        resources = SimpleNamespace(samples={"container_cpu_percent": [2]}, errors=0)
        self.enterContext(patch.object(runner, "Resources", return_value=nullcontext(resources)))

    def command(self, command, *, env=None, **kwargs):
        def option(flag):
            return command[command.index(flag) + 1]

        if "start" in command:
            self.assertIsNone(self.active, "Only one installation may run at a time")
            self.active = (Path(option("--component")) / "frontend/velair-card.js").read_text()
            state = {"container": "fixture", "component_sha256": self.active[0] * 64, "image_id": "ha-image"}
            Path(option("--state-file")).write_text(json.dumps(state), encoding="utf-8")
        elif "stop" in command:
            Path(option("--state-file")).unlink()
            self.active = None
        else:
            self.assertEqual(Path(command[1]).name, "load.mjs", "Do not repeat the browser journeys")
            self.assertEqual(option("--suite"), "release")
            self.assertNotIn("--duration-scale", command)
            self.assertEqual(env["VELAIR_QUALITY_BASELINE"], str(self.active == "baseline").lower())
            self.loads.append(self.active)
            metrics = self.metrics[self.active]
            if metrics is not None:
                (Path(option("--output")) / "metrics.json").write_text(json.dumps(metrics), encoding="utf-8")
            return self.exit_codes.get(self.active, 0)
        return 0

    def invoke(self, *args):
        self.loads.clear()
        argv = ["run.py", "--suite", "release", "--load-only", "--output", str(self.output), *map(str, args)]
        with patch.object(sys, "argv", argv), redirect_stdout(io.StringIO()):
            code = runner.main()
        self.assertIsNone(self.active)
        return code, json.loads((self.output / "quality-report.json").read_text(encoding="utf-8"))

    def pair(self, number):
        return self.invoke("--archive", self.archive, "--baseline-component", self.previous, "--pair", number)

    def test_each_package_job_measures_one_fresh_pair_and_reports_its_own_delta(self):
        for number, order in enumerate((["baseline", "candidate"], ["candidate", "baseline"],
                                        ["baseline", "candidate"]), 1):
            with self.subTest(pair=number):
                code, report = self.pair(number)
                self.assertEqual(code, 0)
                self.assertEqual(self.loads, order)
                self.assertEqual(report["artifactRole"], "release-package")
                self.assertEqual(report["artifacts"][0]["name"], "velair.zip")
                self.assertEqual(report["visualStatus"], "off")
                self.assertFalse(any(row["id"].startswith("browser/") for row in report["scenarios"]))
                self.assertEqual([row["load"]["completed"] for row in report["scenarios"] if "load" in row],
                                 [0, 300, 360, 600])
                comparison = report["comparison"]
                self.assertEqual(comparison["baselineCommit"], "b" * 40)
                self.assertEqual(comparison["candidateCommit"], "c" * 40)
                metric, = [item for item in comparison["metrics"] if item["scenario"] == "load/burst_recovery"
                           and item["metric"] == "service_roundtrip_ms"]
                self.assertEqual(metric["baseline"]["count"], 600)
                self.assertEqual(metric["candidate"]["count"], 600)
                self.assertEqual(metric["changePercent"], 50)

    def test_no_history_still_measures_the_candidate_once(self):
        os.environ["QUALITY_COMPARISON_UNAVAILABLE"] = "No compatible previous published package."
        code, report = self.invoke("--archive", self.archive)
        self.assertEqual(code, 0)
        self.assertEqual(self.loads, ["candidate"])
        self.assertIn(os.environ["QUALITY_COMPARISON_UNAVAILABLE"], report["limitations"])
        self.assertNotEqual(report.get("comparison", {}).get("status"), "comparable")

    def test_partial_history_prevents_comparison_and_preserves_a_complete_candidate(self):
        self.metrics["baseline"]["scenarios"].pop()
        _, report = self.pair(1)
        self.assertEqual(self.loads, ["baseline", "candidate"])
        self.assertEqual(report["outcome"], "pass")
        self.assertEqual(report["comparison"]["status"], "not-comparable")

    def test_driver_failure_overrides_apparently_complete_measurements(self):
        for side in ("candidate", "baseline"):
            with self.subTest(side=side):
                self.exit_codes = {side: 1}
                code, report = self.pair(2)
                self.assertEqual(self.loads, ["candidate", "baseline"])
                self.assertEqual(report["outcome"], "fail" if side == "candidate" else "pass")
                self.assertEqual(report["comparison"]["status"], "not-comparable")
                if side == "candidate":
                    self.assertNotEqual(code, 0)

    def test_committed_install_does_not_reuse_previous_load_or_browser_results(self):
        component = self.previous.parent / "committed"
        (component / "frontend").mkdir(parents=True)
        (component / "frontend/velair-card.js").write_text("candidate", encoding="utf-8")
        self.output.mkdir()
        (self.output / "playwright.json").write_text("obsolete", encoding="utf-8")
        (self.output / "visual-results.json").write_text('{"compared": 18}', encoding="utf-8")
        code, report = self.invoke("--component", component)
        self.assertEqual(code, 0)
        self.assertEqual(report["artifactRole"], "committed-integration")
        self.assertEqual(report["visualEvidence"]["compared"], 0)
        self.assertEqual(self.loads, ["candidate"])
        self.metrics["candidate"] = None
        code, report = self.invoke("--component", component)
        self.assertNotEqual(code, 0)
        self.assertNotEqual(report["outcome"], "pass")

    def test_shortened_candidate_cannot_be_used_as_a_standard_measurement(self):
        self.metrics["candidate"]["duration_scale"] = 0.5
        code, report = self.pair(2)
        self.assertNotEqual(code, 0)
        self.assertNotEqual(report["outcome"], "pass")
        self.assertEqual(report["comparison"]["status"], "not-comparable")

    def test_different_renderer_images_prevent_comparison_even_on_one_runner(self):
        self.browser.side_effect = [nullcontext({"endpoint": "ws://localhost:3000", "imageId": image})
                                    for image in ("first", "second")]
        _, report = self.pair(3)
        self.assertEqual(self.loads, ["baseline", "candidate"])
        self.assertEqual(report["comparison"]["status"], "not-comparable")

    def test_corrupt_or_underloaded_history_does_not_prevent_a_fresh_candidate_run(self):
        for defect in ("missing id", "zero requests", "no recovery", "missing timings"):
            with self.subTest(defect=defect):
                self.metrics["baseline"] = release_metrics(10)
                burst = self.metrics["baseline"]["scenarios"][-1]
                if defect == "missing id":
                    del burst["id"]
                elif defect == "zero requests":
                    burst["load"].update(requested=0, completed=0, observed=0, expected_observed=0)
                    burst["samples"]["service_roundtrip_ms"] = []
                elif defect == "no recovery":
                    burst["phases"]["recovery_seconds"] = 0
                else:
                    burst["samples"]["service_roundtrip_ms"] = []
                _, report = self.pair(1)
                self.assertEqual(self.loads, ["baseline", "candidate"])
                self.assertEqual(report["outcome"], "pass")
                self.assertEqual(report["comparison"]["status"], "not-comparable")
