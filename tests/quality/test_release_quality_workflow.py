"""Run the reusable workflow's actual Python with bounded Git/API responses."""
import ast
from contextlib import chdir, redirect_stdout
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import textwrap
import unittest
from unittest.mock import patch
import zipfile

from tests.quality.test_reports import example, reports

ROOT = Path(__file__).resolve().parents[2]
PRODUCT, WORKFLOW, BASE = "a" * 40, "b" * 40, "c" * 40


class ReleaseQualityWorkflowTest(unittest.TestCase):
    def setUp(self):
        self.workflow = (ROOT / ".github/workflows/quality-run.yml").read_text(encoding="utf-8")
        self.script = textwrap.dedent(self.workflow.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0])

    def test_comparison_checkout_really_fetches_full_history(self):
        expression = re.search(r"fetch-depth: \$\{\{ inputs.compare-release && (.*?) \|\| (.*?) \}\}", self.workflow)
        self.assertIsNotNone(expression)
        full, shallow = (ast.literal_eval(part) for part in expression.groups())
        # GitHub &&/|| uses operand truthiness: numeric zero used to select 1.
        self.assertEqual(str((True and full) or shallow), "0")
        self.assertEqual(str((False and full) or shallow), "1")

    def test_release_evidence_binds_the_actual_install_zip_and_matching_lovelace_files(self):
        release = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
        script = textwrap.dedent(release.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0])
        for legacy in (False, True):
            with self.subTest(legacy=legacy), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                assets = root / "release-assets"
                assets.mkdir()
                component = assets / ("velair-custom-component-1.9.0.zip" if legacy else "velair.zip")
                card = assets / "velair-lovelace-resource-1.9.0.zip"
                prefix = "velair/" if legacy else ""
                with zipfile.ZipFile(component, "w") as integration, zipfile.ZipFile(card, "w") as resource:
                    integration.writestr(prefix + "manifest.json", '{"domain":"velair","version":"1.9.0"}')
                    for name in ("velair-card.js", "velair-card.js.map"):
                        integration.writestr(prefix + "frontend/" + name, name)
                        resource.writestr(name, name)
                evidence = root / "release-evidence"
                result = example()
                result["artifacts"] = [{"name": component.name, "sha256": reports.digest(component)}]
                reports.write(result, evidence)
                env = {"RUNNER_TEMP": temporary, "RELEASE_VERSION": "1.9.0", "RECOVERY": str(legacy).lower(),
                       "GITHUB_OUTPUT": str(root / "outputs")}
                (root / "hacs.json").write_bytes(b'{"name":"Velair"}' if legacy else (ROOT / "hacs.json").read_bytes())
                with chdir(root), patch.dict(os.environ, env), patch.object(sys, "path", sys.path.copy()):
                    sys.path.insert(0, str(ROOT / "scripts/quality"))
                    for invalid in ("", "b" * 64):
                        os.environ["HACS_TESTED_SHA256"] = invalid
                        with self.assertRaisesRegex(SystemExit, "HACS installation evidence"):
                            exec(compile(script, "release.yml:test", "exec"), {})
                    os.environ["HACS_TESTED_SHA256"] = reports.digest(component)
                    exec(compile(script, "release.yml:test", "exec"), {})
                    component.write_bytes(b"modified")
                    with self.assertRaisesRegex(SystemExit, "changed after testing"):
                        exec(compile(script, "release.yml:test", "exec"), {})
                self.assertEqual((root / "outputs").exists(), legacy)
                published = reports.read_json(evidence / "quality-report.json")
                self.assertEqual(published["artifacts"], result["artifacts"] + [
                    {"name": card.name, "sha256": reports.digest(card)}])

    def run_workflow(self, *, revision_available, compare=True):
        calls = []
        release = {"tag_name": "v0.9.0", "draft": False, "prerelease": False,
                   "published_at": "2026-01-01T00:00:00Z", "assets": []}

        def run(args, **kwargs):
            self.assertEqual(args[:4], ["git", "rev-parse", "--verify", "--end-of-options"])
            return subprocess.CompletedProcess(args, 0 if revision_available else 128,
                                               stdout=BASE if revision_available else "", stderr="missing tag")

        def call(args):
            calls.append(args)
            return 0

        def urlopen(request, **kwargs):
            self.assertTrue(compare, "No comparison must not request GitHub releases")
            return io.BytesIO(json.dumps([release]).encode())

        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / "quality-input"
            source.mkdir()
            archive = source / "velair.zip"
            archive.write_bytes(b"fixture; runner execution is independently covered")
            env = {"RUNNER_TEMP": temporary, "QUALITY_SUITE": "release", "QUALITY_SIZE": "small",
                   "QUALITY_VISUAL": "policy", "QUALITY_ARCHIVE": "true", "QUALITY_IMAGE": "",
                   "QUALITY_COMPARE_RELEASE": str(compare).lower(), "GITHUB_REPOSITORY": "example/velair",
                   "GH_TOKEN": "test", "GITHUB_SHA": WORKFLOW, "QUALITY_TESTED_SHA": PRODUCT,
                   "QUALITY_BASE_SHA": "", "QUALITY_COMPARISON_UNAVAILABLE": ""}
            with patch.dict(os.environ, env), patch("subprocess.run", side_effect=run), \
                    patch("subprocess.call", side_effect=call), patch("urllib.request.urlopen", side_effect=urlopen):
                with self.assertRaises(SystemExit) as exit:
                    exec(compile(self.script, ".github/workflows/quality-run.yml:test", "exec"), {})
                self.assertEqual(exit.exception.code, 0)
                limitation = os.environ.get("QUALITY_COMPARISON_UNAVAILABLE", "")
                baseline = os.environ.get("QUALITY_BASE_SHA", "")
            functional = [args for args in calls if "scripts/quality/run.py" in args]
            self.assertEqual(len(functional), 1, "Optional baseline failure must not prevent product checks")
            self.assertIn("--archive", functional[0])
            self.assertEqual(functional[0][functional[0].index("--archive") + 1], str(archive))
            self.assertNotIn("--baseline-component", functional[0])
            return calls, limitation, baseline

    def test_missing_previous_tag_still_runs_all_product_checks_with_explicit_limit(self):
        calls, limitation, baseline = self.run_workflow(revision_available=False)
        self.assertIn("No compatible previous published package", limitation)
        self.assertEqual(baseline, "")
        self.assertFalse(any(args[0] == "git" for args in calls))

    def test_baseline_ancestry_uses_product_sha_instead_of_workflow_sha(self):
        calls, limitation, baseline = self.run_workflow(revision_available=True)
        self.assertIn(["git", "merge-base", "--is-ancestor", BASE, PRODUCT], calls)
        self.assertEqual(baseline, BASE)
        self.assertIn("No compatible previous published package", limitation)

    def test_no_comparison_keeps_normal_journeys_without_external_lookup(self):
        calls, limitation, baseline = self.run_workflow(revision_available=False, compare=False)
        self.assertEqual(limitation, "")
        self.assertEqual(baseline, "")
        self.assertFalse(any(args[0] == "git" for args in calls))

    def test_only_background_jobs_select_the_load_driver_and_each_pair_has_its_own_artifacts(self):
        release = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
        mandatory, background = release.split("\n  performance-package:\n")
        package, source = background.split("\n  performance-hacs:\n")
        self.assertNotIn("load-only:", mandatory)
        self.assertEqual(mandatory.count("skip-load: true"), 2)
        self.assertIn("load-only: true", source)
        self.assertNotIn("pair:", source)
        for line in ("fail-fast: false", "pair: [1, 2, 3]", "pair: ${{ matrix.pair }}",
                     "label: performance-package-${{ matrix.pair }}", "load-only: true", "compare-release: true"):
            self.assertIn(line, package)
        self.assertIn("QUALITY_PAIR: ${{ inputs.pair }}", self.workflow)
        self.assertIn("QUALITY_LOAD_ONLY: ${{ inputs.load-only }}", self.workflow)

    def test_matrix_uses_recovered_product_metadata_and_measures_once_if_history_is_unavailable(self):
        payload = io.BytesIO()
        with zipfile.ZipFile(payload, "w") as archive:
            archive.writestr("manifest.json", "{}")
            archive.writestr("frontend/velair-card.js", "baseline")
        url = "https://github.com/example/velair/releases/download/v1.0.0/velair.zip"
        previous = {"tag_name": "v1.0.0", "draft": False, "prerelease": False,
                    "published_at": "2026-01-01T00:00:00Z",
                    "assets": [{"name": "velair.zip", "size": len(payload.getvalue()), "browser_download_url": url}]}

        def metadata(command):
            self.assertEqual(command[:2], ["git", "show"])
            return {PRODUCT + ":hacs.json": b'{"name":"Velair"}',
                    PRODUCT + ":custom_components/velair/manifest.json": b'{"version":"1.0.1"}'}[command[2]]

        for pair in (1, 2, 3):
            for history in ("available", "empty", "offline", "corrupt"):
                with self.subTest(pair=pair, history=history), tempfile.TemporaryDirectory() as temp:
                    source = Path(temp) / "quality-input"
                    source.mkdir()
                    candidate = source / "velair-custom-component-1.0.1.zip"
                    candidate.touch()
                    output = Path(temp) / "outputs"
                    env = {"RUNNER_TEMP": temp, "QUALITY_SUITE": "release", "QUALITY_SIZE": "small",
                           "QUALITY_VISUAL": "policy", "QUALITY_ARCHIVE": "true", "QUALITY_IMAGE": "",
                           "QUALITY_COMPARE_RELEASE": "true", "QUALITY_LOAD_ONLY": "true", "QUALITY_PAIR": str(pair),
                           "GITHUB_REPOSITORY": "example/velair", "GH_TOKEN": "fixture", "GITHUB_OUTPUT": str(output),
                           "GITHUB_SHA": WORKFLOW, "QUALITY_TESTED_SHA": PRODUCT}
                    responses = [io.BytesIO(json.dumps([previous]).encode()), io.BytesIO(payload.getvalue())]
                    if history == "empty":
                        responses = [io.BytesIO(b"[]")]
                    elif history == "offline":
                        responses[1] = TimeoutError()
                    elif history == "corrupt":
                        responses[1] = io.BytesIO(b"truncated")
                    with redirect_stdout(io.StringIO()) as log, patch.object(os, "environ", env), \
                            patch.object(sys, "path", sys.path.copy()), \
                            patch("subprocess.check_output", side_effect=metadata), \
                            patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, stdout=BASE)), \
                            patch("subprocess.call", return_value=0) as call, \
                            patch("urllib.request.urlopen", side_effect=responses), self.assertRaises(SystemExit) as result:
                        exec(compile(self.script, "quality-run.yml", "exec"), {})
                    self.assertEqual(result.exception.code, 0)
                    self.assertEqual("::warning::" in log.getvalue(), history in ("offline", "corrupt"))
                    commands = [c.args[0] for c in call.call_args_list if "scripts/quality/run.py" in c.args[0]]
                    if history != "available" and pair != 1:
                        self.assertEqual(commands, [])
                        self.assertEqual(output.read_text().strip(), "skipped=true")
                        continue
                    command, = commands
                    self.assertIn("--load-only", command)
                    self.assertEqual(command[command.index("--archive") + 1], str(candidate))
                    if history == "available":
                        self.assertEqual(command[command.index("--pair") + 1], str(pair))
                        self.assertIn("--baseline-component", command)
                    else:
                        self.assertNotIn("--pair", command)
                        self.assertNotIn("--baseline-component", command)
                        self.assertIn("No compatible", env["QUALITY_COMPARISON_UNAVAILABLE"])
