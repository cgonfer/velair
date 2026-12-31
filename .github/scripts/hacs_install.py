"""Exercise the official HACS installer and restart HA in a networkless container."""

import asyncio
import base64
from importlib.metadata import version
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace as Record
from unittest.mock import AsyncMock
from zipfile import ZipFile

REPOSITORY = "cgonfer/velair"
COMPONENT = "custom_components/velair"
SOURCE_PREFIX = f"repository/{COMPONENT}/"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def files(archive, prefix=""):
    with ZipFile(archive) as source:
        entries = [item for item in source.infolist() if not item.is_dir() and item.filename.startswith(prefix)]
        data = {item.filename.removeprefix(prefix): source.read(item) for item in entries}
    require(len(data) == len(entries), f"Duplicate files in {archive.name}")
    return data


def candidate(inputs, test):
    source = files(inputs / "source.zip", SOURCE_PREFIX)
    release = test["version"]
    if test["legacy"]:
        archive = inputs / "source.zip"
        expected = source
        url = f"https://github.com/{REPOSITORY}/archive/refs/tags/v{release}.zip"
    else:
        archive = inputs / "assets/velair.zip"
        expected = files(archive)
        require(expected.keys() == source.keys(), "velair.zip inventory differs from the tagged integration")
        # Release builds regenerate these two files. The evidence job compares them to the card ZIP.
        for name in source.keys() - {"frontend/velair-card.js", "frontend/velair-card.js.map"}:
            require(expected[name] == source[name], f"velair.zip differs from the tag at {name}")
        url = f"https://github.com/{REPOSITORY}/releases/download/v{release}/velair.zip"
    manifest = json.loads(expected["manifest.json"])
    require(manifest["domain"] == "velair" and manifest["version"] == release, "Wrong release manifest")
    return expected, url, archive.read_bytes()


def github(hacs, inputs, test, mode, expected_url, payload):
    """Serve GitHub metadata and bytes locally. HACS selects the ref and download URL."""
    tag = "v" + test["version"]
    with ZipFile(inputs / "source.zip") as source:
        metadata = {name: source.read("repository/" + name) for name in ("hacs.json", f"{COMPONENT}/manifest.json")}
    from custom_components.hacs.utils.validate import HACS_MANIFEST_JSON_SCHEMA
    HACS_MANIFEST_JSON_SCHEMA(json.loads(metadata["hacs.json"]))

    raw = f"https://raw.githubusercontent.com/{REPOSITORY}/{tag}"
    tree = [Record(filename=Path(name).name, full_path=name, is_directory=name not in metadata,
                   download_url=f"{raw}/{name}")
            for name in ("hacs.json", "custom_components", COMPONENT, f"{COMPONENT}/manifest.json")]
    repo = Record(full_name=REPOSITORY, attributes={"default_branch": "main", "full_name": REPOSITORY, "archived": False},
                  get_tree=AsyncMock(return_value=tree), set_last_commit=AsyncMock(), last_commit=test["commit"])
    hacs.github = Record(get_repo=AsyncMock(return_value=repo), client=Record(last_response=Record(etag="test")))

    async def contents(**kwargs):
        require(kwargs["params"]["ref"] == tag, "HACS read metadata from the wrong ref")
        return Record(data=Record(content=base64.b64encode(metadata[str(kwargs["path"])]).decode()))

    async def releases(**kwargs):
        names = ["quality-report.json", "quality-report.md", *(p.name for p in (inputs / "assets").glob("*.zip"))]
        assets = [Record(name=name, download_count=0) for name in sorted(names)]
        return Record(data=[
            # HACS defaults to the latest stable. Also rehearse that path for beta builds.
            Record(draft=False, prerelease=mode != "default" and "-" in tag, tag_name=tag, assets=assets),
            Record(draft=False, prerelease="-" in test["previous"], tag_name="v" + test["previous"], assets=[]),
        ])

    async def api(method, **kwargs):
        return await method(**kwargs)

    seen = []

    async def fetch(url, **kwargs):
        if url == f"{raw}/hacs.json":
            return Record(status=200, read=AsyncMock(return_value=metadata["hacs.json"]))
        seen.append(url)
        if mode == "missing":
            return Record(status=404, read=AsyncMock(return_value=b""))
        require(url == expected_url, f"Unexpected download: {url}")
        return Record(status=200, read=AsyncMock(return_value=payload))

    hacs.githubapi = Record(repos=Record(contents=Record(get=contents), releases=Record(list=releases)))
    hacs.async_github_api_method = api
    hacs.session = Record(get=fetch)
    return seen


async def install(hass, config, inputs, test, mode):
    from awesomeversion import AwesomeVersion
    from custom_components.hacs.base import HacsBase
    from custom_components.hacs.exceptions import HacsException
    from custom_components.hacs.repositories.integration import HacsIntegrationRepository
    from homeassistant import loader

    target = config / COMPONENT
    upgrade = mode in ("upgrade", "missing")
    if upgrade:
        previous = files(inputs / "previous.zip", SOURCE_PREFIX)
        require(json.loads(previous["manifest.json"])["version"] == test["previous"], "Wrong previous tag")
        for name, data in previous.items():
            path = target / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    await loader.async_get_custom_components(hass)
    hacs = HacsBase()
    hacs.hass = hass
    hacs.core.config_path = str(config)
    hacs.core.ha_version = AwesomeVersion(version("homeassistant"))
    hacs.version = AwesomeVersion(json.loads((config / "custom_components/hacs/manifest.json").read_bytes())["version"])
    expected, url, payload = candidate(inputs, test)
    seen = github(hacs, inputs, test, mode, url, payload)
    repo = HacsIntegrationRepository(hacs, REPOSITORY)
    repo.data.releases = True
    repo.data.installed = upgrade
    repo.data.first_install = not upgrade
    repo.data.last_version = "v" + test["previous"]
    repo.data.installed_version = repo.data.last_version if upgrade else None
    repo.data.default_branch = "main"
    repo.data.domain = "velair"
    repo.data.show_beta = mode != "default" and "-" in test["version"]
    tag = "v" + test["version"]
    try:
        await repo.async_download_repository(ref=None if mode == "default" else tag)
    except HacsException:
        if mode != "missing":
            raise
        expected, tag = previous, "v" + test["previous"]
    else:
        require(mode != "missing", "HACS accepted a failed download")
    # Legacy HACS may retry via the branch archive and individual raw files.
    require(seen and seen[0] == url, f"Expected {url}, got {seen}")
    if not (test["legacy"] and mode == "missing"):
        require(seen == [url], f"Unexpected downloads: {seen}")
    require(repo.data.installed and repo.data.installed_version == tag, "Incorrect HACS installation state")
    installed = {p.relative_to(target).as_posix(): p.read_bytes() for p in target.rglob("*") if p.is_file()}
    require(installed == expected, f"Installed files differ after {mode}")


async def start(config, inputs, mode, phase):
    from homeassistant import bootstrap, loader, setup
    from homeassistant.core import HomeAssistant

    test = json.loads((inputs / "test.json").read_bytes())
    hass = HomeAssistant(str(config))
    loader.async_setup(hass)
    hass.config.skip_pip = True
    try:
        await bootstrap.async_from_config_dict({"http": {}, "lovelace": {}}, hass)
        if phase == "install":
            await install(hass, config, inputs, test, mode)
        else:
            expected = test["previous"] if mode == "missing" else test["version"]
            integration = await loader.async_get_integration(hass, "velair")
            require(str(integration.version) == expected, f"Expected Velair {expected} after restart")
            loaded = await setup.async_setup_component(hass, "velair", {})
            require(loaded and "velair" in hass.config.components, "Velair setup failed after restart")
    finally:
        await hass.async_stop()


def run(inputs: Path):
    # Separate interpreters prevent HA module caches from masking a broken installation.
    with tempfile.TemporaryDirectory() as work, ZipFile(inputs / "hacs.zip") as hacs:
        print("HACS", json.loads(hacs.read("manifest.json"))["version"], "HA", version("homeassistant"), flush=True)
        for mode in ("fresh", "default", "upgrade", "missing"):
            config = Path(work) / mode
            hacs.extractall(config / "custom_components/hacs")
            for phase in ("install", "restart"):
                subprocess.run([sys.executable, "-B", __file__, str(inputs), mode, phase],
                               cwd=config, timeout=100, check=True)
            print(f"PASS HACS {mode} and Home Assistant restart", flush=True)


if __name__ == "__main__":
    inputs = Path(sys.argv[1]).resolve()
    if len(sys.argv) == 2:
        run(inputs)
    else:
        sys.path.insert(0, str(Path.cwd()))
        asyncio.run(start(Path.cwd(), inputs, *sys.argv[2:]))
