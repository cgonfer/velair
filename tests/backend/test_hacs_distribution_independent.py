"""Exercise the release packager as a consumer installing its archives."""

import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from unittest.mock import patch
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]


def integration(version):
    return {
        "manifest.json": json.dumps({"domain": "velair", "version": version}).encode(),
        "__init__.py": f"VERSION = {version!r}\n".encode(),
        "translations/en.json": b'{"title": "Velair"}',
        "translations/es.json": '{"title": "Climatización"}'.encode(),
        "frontend/velair-card.js": f"export const version = {version!r};".encode(),
        "frontend/velair-card.js.map": b'{"version":3}',
    }


def write_files(root, files):
    for name, data in files.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def read_files(root):
    return {
        path.relative_to(root).as_posix(): path.read_bytes()
        for path in root.rglob("*") if path.is_file()
    }


class HacsDistributionTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="velair-hacs-install-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.project = self.root / "project"
        script = Path(".github/scripts/package_release.py")
        (self.project / script.parent).mkdir(parents=True)
        shutil.copyfile(ROOT / script, self.project / script)
        shutil.copyfile(ROOT / "hacs.json", self.project / "hacs.json")
        self.hacs = json.loads((self.project / "hacs.json").read_text(encoding="utf-8"))

    def package(self, version):
        component = self.project / "custom_components/velair"
        write_files(component, integration(version))
        write_files(component, {"__pycache__/stale.pyc": b"stale", "frontend/Thumbs.db": b"noise"})
        subprocess.run(
            [sys.executable, "-B", ".github/scripts/package_release.py"],
            cwd=self.project, check=True, stdout=subprocess.DEVNULL,
        )
        return self.project / ".release/artifacts"

    def test_only_one_install_zip_for_hacs_and_manual_plus_separate_card(self):
        self.assertIs(self.hacs.get("zip_release"), True)
        self.assertEqual(self.hacs.get("filename"), "velair.zip")
        self.assertFalse(self.hacs.get("content_in_root", False))
        # Only releases have a downloadable ZIP. The default branch has none.
        self.assertIs(self.hacs.get("hide_default_branch"), True)
        for version in ("2.0.0-beta.3", "2.0.0"):
            with self.subTest(version=version):
                assets = self.package(version)
                card_name = f"velair-lovelace-resource-{version}.zip"
                self.assertCountEqual([path.name for path in assets.glob("*.zip")], ["velair.zip", card_name])
                expected = integration(version)
                target = self.root / version / "custom_components/velair"
                with ZipFile(assets / self.hacs["filename"]) as archive:
                    self.assertCountEqual(archive.namelist(), expected.keys())
                    archive.extractall(target)
                self.assertEqual(read_files(target), expected)
                with ZipFile(assets / card_name) as archive:
                    self.assertCountEqual(archive.namelist(), ["velair-card.js", "velair-card.js.map"])
                    for name in archive.namelist():
                        self.assertEqual(archive.read(name), (target / "frontend" / name).read_bytes())

    def test_quality_and_disposable_ha_install_the_same_tree_as_manual_extraction(self):
        with patch.object(sys, "path", sys.path.copy()):
            from scripts.quality import ha, run

        archive = self.package("2.0.0") / "velair.zip"
        component = run.extract_component(archive, self.root / "quality")
        installed = self.root / "ha/custom_components/velair"
        ha.copy_component(archive, installed)
        self.assertEqual(read_files(component), integration("2.0.0"))
        self.assertEqual(read_files(installed), integration("2.0.0"))

    def run_quality_workflow(self, temp, download=None):
        workflow = (ROOT / ".github/workflows/quality-run.yml").read_text(encoding="utf-8")
        script = textwrap.dedent(workflow.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0])
        env = {"RUNNER_TEMP": str(temp), "QUALITY_ARCHIVE": "true", "QUALITY_COMPARE_RELEASE": str(bool(download)).lower(),
               "QUALITY_SUITE": "release", "QUALITY_SIZE": "small", "QUALITY_IMAGE": "",
               "QUALITY_VISUAL": "policy", "GITHUB_REPOSITORY": "example/velair", "GH_TOKEN": "test",
               "GITHUB_SHA": "a" * 40, "QUALITY_TESTED_SHA": "a" * 40, "QUALITY_COMPARISON_UNAVAILABLE": ""}
        with patch.object(os, "environ", {**os.environ, **env}), patch.object(sys, "path", sys.path.copy()), \
                patch("urllib.request.urlopen", side_effect=download or AssertionError("Unexpected download")), \
                patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, stdout="b" * 40)), \
                patch("subprocess.call", return_value=0) as call, self.assertRaises(SystemExit) as exit:
            exec(compile(script, "quality-run.yml", "exec"), {})
        return exit.exception.code, [item.args[0] for item in call.call_args_list if "scripts/quality/run.py" in item.args[0]]

    def test_current_quality_workflow_cannot_substitute_a_legacy_archive(self):
        source = self.root / "quality-input"
        source.mkdir()
        with ZipFile(source / "velair-custom-component-2.0.0.zip", "w") as archive:
            for name, data in integration("2.0.0").items():
                archive.writestr("velair/" + name, data)
        code, calls = self.run_quality_workflow(self.root)
        self.assertNotIn(code, (0, None))
        self.assertEqual(calls, [])

    def test_release_comparison_downloads_both_generations_of_previous_package(self):
        current = json.loads((ROOT / "custom_components/velair/manifest.json").read_text())["version"]
        assets = self.package(current)
        previous = integration("0.8.0")
        for name, prefix in (("velair-custom-component-0.8.0.zip", "velair/"), ("velair.zip", "")):
            with self.subTest(previous=name):
                temp = self.root / ("old" if prefix else "new")
                source = temp / "quality-input"
                shutil.copytree(assets, source)
                payload = io.BytesIO()
                with ZipFile(payload, "w") as archive:
                    for path, data in previous.items():
                        archive.writestr(prefix + path, data)
                url = f"https://github.com/example/velair/releases/download/v0.8.0/{name}"
                release = {"draft": False, "prerelease": False, "tag_name": "v0.8.0",
                           "published_at": "2025-01-01T00:00:00Z",
                           "assets": [{"name": name, "size": len(payload.getvalue()), "browser_download_url": url}]}

                def download(request, **kwargs):
                    if isinstance(request, str):
                        self.assertEqual(request, url)
                        return io.BytesIO(payload.getvalue())
                    return io.BytesIO(json.dumps([release]).encode())

                code, calls = self.run_quality_workflow(temp, download)
                self.assertEqual(code, 0)
                args, = calls
                self.assertEqual(Path(args[args.index("--archive") + 1]), source / "velair.zip")
                baseline = Path(args[args.index("--baseline-component") + 1])
                self.assertEqual(read_files(baseline), previous)
                self.assertEqual((source / "velair.zip").read_bytes(), (assets / "velair.zip").read_bytes())

    def test_source_install_upgrades_to_beta_then_stable_and_reinstalls(self):
        config = self.root / "config"
        target = config / "custom_components/velair"
        preserved = {".storage/velair": b"saved schedules", "custom_components/other/__init__.py": b""}
        write_files(config, preserved)
        write_files(target, integration("1.9.2"))
        for version in ("2.0.0-beta.3", "2.0.0"):
            assets = self.package(version)
            expected = {f"custom_components/velair/{name}": data for name, data in integration(version).items()}
            with ZipFile(assets / self.hacs["filename"]) as archive:
                for _ in range(2):
                    archive.extractall(target)
                    self.assertEqual(read_files(config), preserved | expected)
