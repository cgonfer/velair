"""HACS upgrades start at a published ancestor of the tested product."""
import importlib.util
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("prepare", ROOT / ".github/scripts/prepare_hacs_install.py")
prepare = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(prepare)


def release(tag, date, draft=False):
    return {"tag_name": tag, "prerelease": "-" in tag, "published_at": date, "draft": draft}


class HacsUpgradeBaselineTest(unittest.TestCase):
    def setUp(self):
        self.releases = [
            release("v1.9.0-beta.2", "2026-01-05"),
            release("v1.9.0-beta.1", "2026-01-01"),
            release("v1.8.0", "2026-01-02"),
            release("v1.9.0-beta.3", "2026-01-06", draft=True),
            release("v2.0.0-beta.1", "2026-01-07"),
            release("v1.9.1", "2026-01-08"),
        ]

    def select(self, version):
        def revision(command, **kwargs):
            return command[-1].removeprefix("refs/tags/").removesuffix("^{commit}")

        def ancestor(command):
            self.assertEqual(command[:3], ["git", "merge-base", "--is-ancestor"])
            self.assertEqual(command[-1], "candidate")
            return subprocess.CompletedProcess(command, int(command[-2] == "v1.9.1"))

        with patch.object(subprocess, "check_output", side_effect=revision), patch.object(subprocess, "run", side_effect=ancestor):
            return prepare.previous_release(self.releases, version, "candidate")[0]

    def test_beta_prefers_its_own_previous_public_beta(self):
        self.assertEqual(self.select("1.9.0-beta.2"), "v1.9.0-beta.1")

    def test_stable_and_first_beta_use_the_last_stable_ancestor(self):
        self.assertEqual(self.select("1.9.0"), "v1.8.0")
        self.assertEqual(self.select("1.10.0-beta.1"), "v1.8.0")

    def test_missing_baseline_blocks_publication(self):
        self.releases = [release("v1.9.1", "2026-01-08")]
        with self.assertRaisesRegex(ValueError, "No previous published ancestor"):
            self.select("1.9.0")
