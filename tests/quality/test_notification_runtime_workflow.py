"""Exercise the CI gate with real notification job outcomes."""

from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import tempfile
import textwrap
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]


class NotificationRuntimeWorkflowTest(unittest.TestCase):
    def setUp(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        gate = workflow.split("  quality-gate:\n", 1)[1]
        self.script = textwrap.dedent(
            gate.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0]
        )

    def run_gate(self, notification_result):
        jobs = {
            name: {"result": "success"}
            for name in (
                "impact", "backend-tests", "blueprint-runtime-tests",
                "notification-runtime-tests", "frontend-build",
            )
        }
        jobs["impact"]["outputs"] = {"runtime": "false"}
        jobs["notification-runtime-tests"]["result"] = notification_result
        jobs["quality"] = {"result": "skipped"}
        with tempfile.TemporaryDirectory() as temporary:
            env = {
                "JOBS": json.dumps(jobs),
                "GITHUB_STEP_SUMMARY": str(Path(temporary) / "summary.md"),
            }
            with patch.dict(os.environ, env), redirect_stdout(io.StringIO()):
                exec(compile(self.script, ".github/workflows/ci.yml:quality-gate", "exec"), {})

    def test_gate_accepts_successful_notification_checks(self):
        self.run_gate("success")

    def test_gate_rejects_failed_or_unexecuted_notification_checks(self):
        for result in ("failure", "cancelled", "skipped"):
            with self.subTest(result=result), self.assertRaisesRegex(
                SystemExit, "Required check did not succeed: notification-runtime-tests"
            ):
                self.run_gate(result)
