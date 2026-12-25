"""Stage the tested Git trees and choose a published upgrade baseline."""

import json
import os
from pathlib import Path
import re
import subprocess


def previous_release(releases, version, commit):
    """Prefer the previous beta in this series, then a stable ancestor."""
    series = "v" + version.split("-")[0] + "-"
    candidates = []
    for release in releases:
        tag = release["tag_name"]
        if release["draft"] or tag == "v" + version or not re.fullmatch(r"v\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?", tag):
            continue
        if release["prerelease"] and not ("-" in version and tag.startswith(series)):
            continue
        candidates.append((release["prerelease"], release["published_at"], tag))
    for _, _, tag in sorted(candidates, reverse=True):
        revision = subprocess.check_output(["git", "rev-parse", "--verify", f"refs/tags/{tag}^{{commit}}"], text=True).strip()
        if revision != commit and subprocess.run(["git", "merge-base", "--is-ancestor", revision, commit]).returncode == 0:
            return tag, revision
    raise ValueError("No previous published ancestor available for the HACS upgrade test")


def prepare(root, commit, version, recovery, releases):
    tag, previous = previous_release(releases, version, commit)
    print(f"Testing HACS upgrade from {tag} ({previous}) to v{version} ({commit})")
    for revision, filename in ((previous, "previous.zip"), (commit, "source.zip")):
        subprocess.run(["git", "archive", "--format=zip", "--prefix=repository/",
                        f"--output={root / filename}", revision, "hacs.json", "custom_components/velair"], check=True)
    hacs = json.loads(subprocess.check_output(["git", "show", f"{commit}:hacs.json"]))
    legacy = recovery and hacs == {"name": "Velair"}
    archive = f"velair-custom-component-{version}.zip" if legacy else "velair.zip"
    if not legacy and (hacs.get("zip_release") is not True or hacs.get("filename") != archive):
        raise ValueError("HACS must select velair.zip")
    if not (root / "assets" / archive).is_file():
        raise FileNotFoundError(archive)
    (root / "test.json").write_text(json.dumps({
        "version": version, "previous": tag[1:], "commit": commit, "legacy": legacy,
    }), encoding="utf-8")
    return archive


if __name__ == "__main__":
    root = Path(os.environ["RUNNER_TEMP"]) / "hacs-install"
    pages = json.loads(subprocess.check_output([
        "gh", "api", "--paginate", "--slurp", "repos/{owner}/{repo}/releases?per_page=100",
    ]))
    archive = prepare(root, os.environ["TESTED_COMMIT"], os.environ["RELEASE_VERSION"],
                      os.environ["RECOVERY"] == "true", (item for page in pages for item in page))
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print(f"archive={archive}", file=output)
