"""Check which release work can finish while another job remains outstanding."""

from graphlib import TopologicalSorter
from itertools import product
import os
from pathlib import Path
import re
import tempfile
import textwrap
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]


class ReleaseTimingTest(unittest.TestCase):
    def setUp(self):
        release = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
        # Release uses single-line needs lists. Fail on unfamiliar or dangling edges.
        parts = re.split(r"(?m)^  ([\w-]+):\n", release.split("\njobs:\n", 1)[1])
        self.jobs = dict(zip(parts[1::2], parts[2::2], strict=True))
        self.graph = {}
        for job, body in self.jobs.items():
            needs = re.findall(r"(?m)^    needs:(.*)$", body)
            dependencies = {item.strip() for line in needs for item in line.strip().strip("[]").split(",")}
            self.assertTrue(dependencies <= self.jobs.keys(), f"Unknown dependency of {job}: {dependencies}")
            self.graph[job] = dependencies

    def can_publish_without(self, blocked):
        """Complete every available job except those still busy or unsuccessful."""
        queue = TopologicalSorter(self.graph)
        queue.prepare()
        while ready := queue.get_ready():
            for job in ready:
                if job in blocked:
                    continue
                if job == "publish":
                    return True
                queue.done(job)
        return False

    def test_unit_checks_and_packaging_can_start_together_for_the_same_commit(self):
        for job in ("release-tests", "package-release"):
            self.assertEqual(self.graph[job], {"identity"})
            self.assertIn("ref: ${{ needs.identity.outputs.commit }}", self.jobs[job])
        package = self.jobs["package-release"]
        self.assertLess(package.index("name: velair-committed-component"), package.index("npm run build:release"))

    def test_a_missing_required_result_still_prevents_publication(self):
        self.assertTrue(self.can_publish_without(set()))
        for check in ("python -m unittest discover", "npm run test\n", "npx tsc --noEmit",
                      "node --test .github/scripts/", "test:e2e:calibration", "documentation-translations.mjs check",
                      "hacs/action@", "home-assistant/actions/hassfest@", "hacs_install.py",
                      "quality-summary-hacs", "quality-summary-package"):
            with self.subTest(check=check):
                jobs = {job for job, body in self.jobs.items() if check in body}
                self.assertTrue(jobs, f"Missing required check: {check}")
                self.assertFalse(self.can_publish_without(jobs))
                for job in jobs:
                    self.assertNotIn("continue-on-error: true", self.jobs[job])

    def test_both_installations_are_checked_before_publication_and_measured_separately(self):
        labels = set()
        gates, measurements = {}, {}
        for job, body in self.jobs.items():
            if "uses: ./.github/workflows/quality-run.yml" not in body:
                continue
            inputs = dict(re.findall(r"(?m)^      ([\w-]+): (.*)$", body))
            self.assertNotIn(inputs["label"], labels, "Distinct evidence must not overwrite earlier checks")
            labels.add(inputs["label"])
            self.assertEqual(inputs["tested-commit"], "${{ needs.identity.outputs.commit }}")
            self.assertEqual(inputs["suite"], "release")
            archive = inputs.get("archive") == "true"
            self.assertEqual(archive, inputs["artifact"] != "velair-committed-component")
            if self.can_publish_without({job}):
                self.assertNotEqual(inputs.get("skip-load"), "true")
                self.assertTrue({"publish", "evidence", "identity"} <= self.graph[job])
                if archive:
                    self.assertEqual(inputs.get("compare-release"), "true")
                measurements[job] = inputs["artifact"]
            else:
                self.assertEqual(inputs.get("enforce"), "true")
                self.assertNotEqual(inputs.get("compare-release"), "true")
                self.assertEqual(inputs.get("skip-load"), "true")
                self.assertEqual(inputs.get("visual"), "compare")
                gates[job] = inputs["artifact"]
        self.assertCountEqual(gates.values(), [
            "velair-release-${{ needs.package-release.outputs.version }}", "velair-committed-component",
        ])
        self.assertCountEqual(measurements.values(), gates.values())
        self.assertTrue(self.can_publish_without(measurements),
                        "A slow or unavailable historical version must not hold up the HACS ZIP")

    def test_runner_propagates_browser_failures_and_only_omits_load_when_requested(self):
        workflow = (ROOT / ".github/workflows/quality-run.yml").read_text(encoding="utf-8")
        self.assertIn("QUALITY_SKIP_LOAD: ${{ inputs.skip-load }}", workflow)
        script = textwrap.dedent(workflow.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0])
        with tempfile.TemporaryDirectory(prefix="velair-release-speed-") as directory:
            source = Path(directory) / "quality-input"
            source.mkdir()
            (source / "velair.zip").touch()
            for archive, skip_load in product((False, True), repeat=2):
                env = {"RUNNER_TEMP": directory, "QUALITY_SUITE": "release", "QUALITY_SIZE": "small",
                       "QUALITY_ARCHIVE": str(archive).lower(), "QUALITY_VISUAL": "compare", "QUALITY_IMAGE": "",
                       "QUALITY_SKIP_LOAD": str(skip_load).lower(), "QUALITY_COMPARE_RELEASE": "false"}
                with self.subTest(archive=archive, skip_load=skip_load), patch.object(os, "environ", env), \
                        patch("urllib.request.urlopen", side_effect=AssertionError("Unexpected history lookup")), \
                        patch("subprocess.call", return_value=1) as call:
                    with self.assertRaises(SystemExit) as result:
                        exec(compile(script, "quality-run.yml:test", "exec"), {})
                    self.assertEqual(result.exception.code, 1)
                    call.assert_called_once()
                    command = call.call_args.args[0]
                    self.assertIn("scripts/quality/run.py", command)
                    self.assertEqual("--skip-load" in command, skip_load)
                    self.assertNotIn("--baseline-component", command)
                    self.assertEqual(command[command.index("--suite") + 1], "release")
                    self.assertEqual(command[command.index("--visual") + 1], "compare")
                    flag = "--archive" if archive else "--component"
                    self.assertEqual(command[command.index(flag) + 1], str(source / "velair.zip" if archive else source))
