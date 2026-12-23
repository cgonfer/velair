"""Release checks for the exact archive HACS will install."""

import importlib.util
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile


ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("hacs_install", ROOT / ".github/scripts/hacs_install.py")
installer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(installer)


class HacsGateTest(unittest.TestCase):
    def setUp(self):
        release = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
        # Inspect the release workflow's job blocks without a YAML dependency.
        parts = re.split(r"(?m)^  ([\w-]+):\n", release.split("\njobs:\n", 1)[1])
        self.jobs = dict(zip(parts[1::2], parts[2::2], strict=True))

    def needs(self, job):
        self.assertIn(job, self.jobs)
        match = re.search(r"(?m)^    needs: (.+)$", self.jobs[job])
        self.assertIsNotNone(match, f"{job} has no prerequisites")
        return {name.strip() for name in match[1].strip("[]").split(",")}

    def test_publication_still_requires_both_quality_suites_and_original_validations(self):
        self.assertTrue({"identity", "package-release", "evidence"} <= self.needs("publish"))
        self.assertTrue({"quality-package", "quality-hacs", "validate-hacs", "validate-hassfest"}
                        <= self.needs("evidence"))
        for job in ("quality-package", "quality-hacs"):
            self.assertIn("      enforce: true\n", self.jobs[job])
        condition = re.search(r"(?m)^    if: (.+)$", self.jobs["publish"])
        self.assertIsNotNone(condition)
        self.assertCountEqual(condition[1].split(" && "), [
            "success()", "needs.identity.outputs.publish == 'true'", "needs.hacs-install.result == 'success'",
        ])
        self.assertNotRegex(self.jobs["evidence"], r"(?m)^    if:")
        self.assertEqual([name for name, body in self.jobs.items() if "contents: write" in body], ["publish"])

    def test_installer_is_mandatory_for_evidence_and_publication(self):
        self.assertTrue({"identity", "package-release"} <= self.needs("hacs-install"))
        for job in ("evidence", "publish"):
            self.assertIn("hacs-install", self.needs(job))
        job = self.jobs["hacs-install"]
        self.assertNotRegex(job, r"(?m)^\s+(?:- )?(?:if|continue-on-error):")
        self.assertIn("TESTED_COMMIT: ${{ needs.identity.outputs.commit }}", job)
        self.assertIn("sha256: ${{ steps.install.outputs.sha256 }}", job)
        self.assertIn("sha256sum --check", job)
        self.assertIn("--network none", job)
        self.assertIn("$inputs:/inputs:ro", job)
        self.assertLess(job.index("docker run"), job.index("sha256sum \"$inputs/assets/$ARCHIVE\""))
        self.assertIn("HACS_TESTED_SHA256: ${{ needs.hacs-install.outputs.sha256 }}", self.jobs["evidence"])
        for job in ("hacs-install", "evidence", "publish"):
            self.assertIn("name: velair-release-${{ needs.package-release.outputs.version }}", self.jobs[job])

    def test_install_or_restart_failure_stops_the_entire_check(self):
        phases = [(mode, phase) for mode in ("fresh", "default", "upgrade", "missing")
                  for phase in ("install", "restart")]
        with tempfile.TemporaryDirectory(prefix="velair-hacs-phases-") as directory:
            root = Path(directory)
            with zipfile.ZipFile(root / "hacs.zip", "w") as archive:
                archive.writestr("manifest.json", b'{"version":"2.0.5"}')
            for failed in phases:
                calls = []

                def run(command, *, cwd, check=False, **kwargs):
                    phase = tuple(command[-2:])
                    calls.append(phase)
                    self.assertTrue((Path(cwd) / "custom_components/hacs/manifest.json").is_file())
                    result = subprocess.CompletedProcess(command, 1 if phase == failed else 0)
                    if check:
                        result.check_returncode()
                    return result

                with self.subTest(failed=failed), patch.object(installer, "version", return_value="2026.1"), \
                        patch.object(subprocess, "run", side_effect=run), patch("builtins.print"):
                    with self.assertRaises(subprocess.CalledProcessError):
                        installer.run(root)
                    self.assertEqual(calls, phases[:phases.index(failed) + 1])

    def test_duplicate_zip_member_fails_even_when_last_copy_matches(self):
        # A name-to-bytes comparison alone can hide a second copy of the same file.
        with tempfile.TemporaryDirectory(prefix="velair-hacs-gate-") as directory:
            root = Path(directory)
            (root / "assets").mkdir()
            manifest = json.dumps({"domain": "velair", "version": "2.0.0"}).encode()
            with zipfile.ZipFile(root / "source.zip", "w") as source:
                source.writestr("repository/custom_components/velair/manifest.json", manifest)
            candidate = root / "assets/velair.zip"
            test = {"version": "2.0.0", "legacy": False}
            with zipfile.ZipFile(candidate, "w") as archive:
                archive.writestr("manifest.json", manifest)
            self.assertEqual(installer.candidate(root, test)[0], {"manifest.json": manifest})
            with zipfile.ZipFile(candidate, "w") as archive:
                archive.writestr("manifest.json", b"{}")
                with self.assertWarns(UserWarning):
                    archive.writestr("manifest.json", manifest)
            with self.assertRaisesRegex(RuntimeError, "Duplicate"):
                installer.candidate(root, test)
