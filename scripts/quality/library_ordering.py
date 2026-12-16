"""Capture library ordering in an owned real Home Assistant Docker instance.

The paired gallery contains fictional resources configured through public APIs.
No HA responses or browser clocks are intercepted. Authentication and HA storage
remain in the harness-owned private temporary directory, outside the gallery.
"""
from __future__ import annotations

import argparse
from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/quality"))
import ha
import browser as quality_browser
from run import private_runtime

SIZES = [("narrow-mobile", 320, 844), ("mobile", 390, 844),
         ("mobile-landscape", 844, 390), ("tablet", 768, 1024),
         ("tablet-landscape", 1024, 768), ("desktop", 1440, 900)]
LIBRARIES = ("profiles", "modes", "templates", "presets", "room-groups", "supply-control")
CONSUMERS = ("selector-active-setup", "selector-mode-profiles", "selector-schedule-templates",
             "selector-schedule-presets", "selector-profile-templates", "selector-profile-presets",
             "selector-planned-return", "selector-supply-card-editor")
SURFACE_LABELS = {
    "profiles": "Profiles", "modes": "Modes", "templates": "Templates",
    "presets": "Climate presets", "room-groups": "Room groups", "supply-control": "Supply control",
    "selector-active-setup": "Active setup menu", "selector-mode-profiles": "Profiles in the Mode editor",
    "selector-schedule-templates": "Templates in Default schedules", "selector-schedule-presets": "Presets in Default schedules",
    "selector-profile-templates": "Templates in Profiles", "selector-profile-presets": "Presets in Profiles",
    "selector-planned-return": "Planned Return targets", "selector-supply-card-editor": "Supply selector in the card editor",
    "container-active-setup": "Active setup in a narrow dashboard card", "reordered-state": "Reordered results",
}
SECTIONS = ["zones", "templates", "profiles", "modes", "block_presets"]


def mutate(state, message):
    return ha.websocket(state, [{"type": "velair/get_schedule"}, {**message, "_revision": True}])[-1]


def seed(state):
    """Configure a repeatable fictional household using the installed APIs."""
    # Bootstrap creates two QA profiles. Replace those through supported APIs.
    for profile in ha.websocket(state, [{"type": "velair/get_schedule"}])[0]["profiles"]:
        ha.websocket(state, [{"type": "velair/delete_profile", "key": profile["key"]}])
    entities = state["climate_entities"][:9]
    entries = ha.request(state, "GET", "/api/config/config_entries/entry")
    entry = next(item for item in entries if item["domain"] == "velair")
    flow = ha.request(state, "POST", "/api/config/config_entries/options/flow", {"handler": entry["entry_id"]})
    result = ha.request(state, "POST", f"/api/config/config_entries/options/flow/{flow['flow_id']}", {
        "climate_entities": entities, "apply_active_schedule_on_startup": False,
    })
    if result.get("type") != "create_entry":
        raise ha.HarnessError("Ordering household climate selection failed")
    ha.wait_for(lambda: ha.websocket(state, [{"type": "velair/get_schedule"}])[0].get("configured_entities") == entities,
                "ordering household inventory", 90)
    groups = []
    for index, (key, name, left, right) in enumerate((
        ("group.living", "Living spaces and winter evenings", entities[0], entities[3]),
        ("group.office", "Home office and summer afternoons", entities[1], entities[4]),
        ("group.bedrooms", "Bedrooms with shared comfort routines", entities[2], entities[5]),
    )):
        mutate(state, {"type": "velair/set_room_group", "source_entity_id": left, "group": {
            "id": key, "name": name, "members": [left, right],
            "temperature_entity_id": left, "delivery_mode": "all",
        }})
        groups.append(key)
    export = ha.websocket(state, [{"type": "velair/export_data", "sections": SECTIONS}])[0]
    payload = deepcopy(export)
    sections = payload["sections"]
    zone_ids = list(sections["zones"])
    for entity, zone in sections["zones"].items():
        mode_entity = entity if not entity.startswith("group.") else entities[groups.index(entity)]
        zone["schedule"] = {day: ha.schedule_blocks(mode_entity) for day in ha.WEEKDAYS}
        zone["template_links"] = {}
        zone["preconditioning"] = {**zone.get("preconditioning", {}), "enabled": False}
    sections["profiles"] = [{
        "key": key, "name": name, "description": description, "icon": icon, "color": color,
        "zones": {entity: {"behavior": "schedule", "schedule": deepcopy(sections["zones"][entity]["schedule"])} for entity in zone_ids},
    } for key, name, description, icon, color in (
        ("weekday", "Everyday comfort for the whole household", "A regular routine for heating and cooling.", "mdi:home-heart", "#548CCB"),
        ("weekend", "Weekend mornings and relaxed evenings", "An occasional routine kept ready for the weekend.", "mdi:coffee-outline", "#A978B8"),
        ("away", "Away with guests returning later", "An alternative routine for less frequent days.", "mdi:bag-suitcase", "#B28445"),
    )]
    sections["modes"] = [{"key": key, "name": name, "profile_ids": [profile]} for key, name, profile in (
        ("home", "At home during the working week", "weekday"),
        ("relaxed", "Relaxed weekend with family and friends", "weekend"),
        ("travel", "Travelling with an occasional return", "away"),
    )]
    sections["templates"] = [{"key": key, "name": name, "blocks": ha.schedule_blocks(entities[0], offset)}
        for key, name, offset in (("workday", "Working day with an evening at home", 0),
                                  ("weekend", "Weekend breakfast and family afternoon", .5),
                                  ("holiday", "Occasional holiday with late mornings", 1))]
    sections["block_presets"] = [{"key": key, "name": name, "config": config} for key, name, config in (
        ("heat", "Comfortable warmth for shared living spaces", {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}),
        ("cool", "Summer cooling for long afternoons", {"action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}),
        ("range", "Bedroom comfort with a temperature range", {"action": "set_temperature", "target_temp_low": 19, "target_temp_high": 25, "hvac_mode": "heat_cool"}),
    )]
    ha.websocket(state, [{"type": "velair/import_data", "sections": SECTIONS, "payload": payload}])
    mutate(state, {"type": "velair/update_shared_demand", "groups": [{
        "id": key, "name": name, "enabled": True, "switch_entity_id": f"switch.quality_switch_{index + 1:02}",
        "direction": "cool" if index == 1 else "heat", "hysteresis": .3,
        "minimum_off_seconds": 60, "on_delay_seconds": 0, "off_delay_seconds": 30,
        "zones": {groups[index]: {}}, "suspended": False,
    } for index, (key, name) in enumerate((
        ("living", "Living spaces heating supply"),
        ("office", "Office and summer cooling supply"),
        ("bedrooms", "Bedrooms shared comfort supply"),
    ))]})
    ha.websocket(state, [{"type": "velair/select_mode", "selection": {"kind": "custom", "key": "home"}}])
    ha.websocket(state, [{"type": "velair/update_planned_return", "planned_return": {
        "enabled": False, "away_target": {"kind": "mode", "id": "travel"},
        "destination_target": {"kind": "profile", "id": "weekday"},
        "weekly": {day: None for day in ha.WEEKDAYS}, "occupancy_entity_ids": [],
    }}])
    return {"groups": groups, "entities": entities, "profiles": [p["key"] for p in sections["profiles"]],
            "modes": [m["key"] for m in sections["modes"]], "templates": [t["key"] for t in sections["templates"]],
            "presets": [p["key"] for p in sections["block_presets"]]}


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def validate_captures(directory):
    """Require one genuine native-viewport PNG for every promised surface."""
    directory = Path(directory)
    rows = []
    for name in ("manifest.json", "selectors-manifest.json"):
        rows.extend(json.loads((directory / name).read_text(encoding="utf8"))["captures"])
    expected = {(surface, size, theme) for surface in (*LIBRARIES, *CONSUMERS)
                for size, _, _ in SIZES for theme in ("light", "dark")}
    actual = [(row["library"], row["size"], row["theme"]) for row in rows]
    if len(actual) != len(set(actual)) or set(actual) != expected:
        raise ValueError("Capture matrix is incomplete or contains duplicate surfaces")
    containers_path = directory / "containers-manifest.json"
    if not containers_path.is_file():
        raise ValueError("Narrow dashboard-card capture pair is missing")
    containers = json.loads(containers_path.read_text(encoding="utf8"))["captures"]
    if {(row["library"], row["size"], row["theme"]) for row in containers} != {
        ("container-active-setup", "desktop", "light"), ("container-active-setup", "desktop", "dark")
    } or len(containers) != 2:
        raise ValueError("Narrow dashboard-card capture pair is incomplete")
    rows.extend(containers)
    viewports = {size: (width, height) for size, width, height in SIZES}
    for row in rows:
        name = row["file"]
        if Path(name).name != name:
            raise ValueError("Screenshot filenames must remain within the capture directory")
        data = (directory / name).read_bytes()
        if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
            raise ValueError("Screenshot is not a PNG")
        dimensions = (int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big"))
        if dimensions != viewports[row["size"]] or dimensions != (row["width"], row["height"]):
            raise ValueError("Primary screenshot must match its promised native viewport")
        if sha256(data).hexdigest() != row["sha256"]:
            raise ValueError("Screenshot hash does not match its recorded provenance")
        if row["size"] == "mobile-landscape":
            frame = row.get("framing", {})
            if (frame.get("targetTop", -1) < frame.get("stickyHeaderClearance", 116) - 1
                    or frame.get("targetTop", 390) >= 320):
                raise ValueError("Landscape heading is obscured by a sticky header or outside the native viewport")
            detail_viewport = row.get("detailViewport", {})
            if detail_viewport.get("width") != 844 or detail_viewport.get("height", 0) <= 390:
                raise ValueError("Landscape detail must record its same-width expanded-height viewport")
    return rows


def capture(args):
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    phase_output = output / args.phase
    phase_output.mkdir(exist_ok=True)
    lock = json.loads((ROOT / "scripts/quality/environment.json").read_text(encoding="utf8"))
    with private_runtime() as private:
        state_file = Path(private) / "ha-state.json"
        settings = SimpleNamespace(output=phase_output / "environment", state_file=state_file,
                                   component=args.component.resolve(), size="large",
                                   image=lock["homeAssistant"]["image"], port=free_port())
        try:
            ha.start(settings)
            state = ha.read_state(state_file)
            installed_bundle_hash = sha256((Path(state["config_dir"]) / "custom_components/velair/frontend/velair-card.js").read_bytes()).hexdigest()
            scenario = seed(state)
            scenario_file = Path(private) / "scenario.json"
            ha.write_private(scenario_file, scenario)
            with quality_browser.server(lock, private) as renderer:
                environment = dict(os.environ, VELAIR_HA_STATE=str(state_file), VELAIR_QUALITY_OUTPUT=str(phase_output),
                                   VELAIR_BROWSER_WS=renderer["endpoint"], VELAIR_ORDERING_PHASE=args.phase,
                                   VELAIR_ORDERING_SCENARIO=str(scenario_file))
                if args.surfaces == "containers":
                    environment["VELAIR_ORDERING_CONTAINERS_ONLY"] = "1"
                if args.resume_framing:
                    environment["VELAIR_ORDERING_REFRAME_RESUME"] = "1"
                if args.surfaces in ("all", "core"):
                    subprocess.run(["node", str(ROOT / "frontend/e2e/library-ordering-capture.mjs")], cwd=ROOT,
                                   env=environment, timeout=1200, check=True)
                if args.surfaces in ("all", "selectors", "containers"):
                    subprocess.run(["node", str(ROOT / "frontend/e2e/library-ordering-selectors.mjs")], cwd=ROOT,
                                   env=environment, timeout=1200, check=True)
                if args.surfaces in ("all", "landscape"):
                    subprocess.run(["node", str(ROOT / "frontend/e2e/library-ordering-landscape.mjs")], cwd=ROOT,
                                   env=environment, timeout=1200, check=True)
                if args.phase == "after" and args.surfaces == "all":
                    subprocess.run(["node", str(ROOT / "frontend/e2e/library-ordering-journey.mjs")], cwd=ROOT,
                                   env=environment, timeout=600, check=True)
                    verify_restart(state, phase_output)
                manifest_path = phase_output / "manifest.json"
                manifest = json.loads(manifest_path.read_text(encoding="utf8"))
                manifest.update({"componentSha256": state["component_sha256"],
                    "bundleSha256": installed_bundle_hash,
                    "homeAssistantImage": state["image"], "browserImage": renderer["image"],
                    "responseOverrides": False, "browserClockOverrides": False,
                    "data": "Fictional named resources persisted through real Home Assistant and Velair APIs"})
                manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")
        finally:
            if state_file.exists():
                ha.stop(ha.read_state(state_file))
                state_file.unlink()
    gallery(output)
    rows = validate_captures(phase_output)
    complete = json.loads((phase_output / "manifest.json").read_text(encoding="utf8"))
    complete["captures"] = rows
    complete["primaryCaptureCount"] = len(rows)
    (phase_output / "capture-manifest.json").write_text(json.dumps(complete, indent=2) + "\n", encoding="utf8")
    print(f"{args.phase} capture complete: {phase_output}")


def gallery(output):
    rows = []
    options = ''.join(f'<option value="{surface}">{SURFACE_LABELS[surface]}</option>' for surface in (*LIBRARIES, *CONSUMERS, "container-active-setup", "reordered-state"))
    for library in (*LIBRARIES, *CONSUMERS):
        for size, width, height in SIZES:
            for theme in ("light", "dark"):
                name = f"{library}-{size}-{theme}.png"
                before = output / 'before' / name
                after = output / 'after' / name
                before_detail = next((item for item in (output / 'before').glob(f'{library}-{size}-{theme}-*.png') if item.is_file()), None)
                after_detail = next((item for item in (output / 'after').glob(f'{library}-{size}-{theme}-*.png') if item.is_file()), None)
                def figure(phase, label, exists, detail):
                    detail_label = "Complete detail (expanded-height viewport)" if size == "mobile-landscape" else "Complete detail"
                    extra = f'<p><a href="{phase}/{detail.name}">{detail_label}</a></p>' if detail else ''
                    content = f'<a href="{phase}/{name}"><img loading="lazy" src="{phase}/{name}" alt="{label}: {library}, {size}, {theme}"></a>' if exists else '<p>Capture pending</p>'
                    return f'<figure><figcaption>{label}</figcaption>{content}{extra}</figure>'
                rows.append(f'<section data-view="{library}" data-size="{size}" data-theme="{theme}"><h2>{SURFACE_LABELS[library]} · {width} × {height} · {theme}</h2><div class="pair">'
                            + figure('before', 'Before', before.is_file(), before_detail)
                            + figure('after', 'After', after.is_file(), after_detail) + '</div></section>')
    library, size = "container-active-setup", "desktop"
    for theme in ("light", "dark"):
        name = f"{library}-{size}-{theme}.png"
        before = output / 'before' / name
        after = output / 'after' / name
        before_detail = output / 'before' / f"{library}-{size}-{theme}-detail.png"
        after_detail = output / 'after' / f"{library}-{size}-{theme}-detail.png"
        rows.append(f'<section data-view="{library}" data-size="desktop" data-theme="{theme}"><h2>Active setup · narrow card on desktop 1440 × 900 · {theme}</h2><div class="pair">'
                    + figure('before', 'Before', before.is_file(), before_detail if before_detail.is_file() else None)
                    + figure('after', 'After', after.is_file(), after_detail if after_detail.is_file() else None) + '</div></section>')
    for library in ("profiles", "modes", "templates", "block_presets", "room_groups", "shared_demand_groups"):
        name = f"reordered-{library}.png"
        if (output / 'after' / name).is_file():
            rows.append(f'<section data-view="reordered-state" data-size="" data-theme=""><h2>Reordered result: {library}</h2>'
                        f'<a href="after/{name}"><img loading="lazy" src="after/{name}" alt="Reordered result {library}"></a></section>')
    (output / "index.html").write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>Velair · library ordering #82</title>'
        '<style>body{font:16px system-ui;background:#16191e;color:#eef1f6;margin:24px}h1{font-size:24px}h2{font-size:18px}'
        'section{padding:18px 0;border-top:1px solid #555}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}'
        'figure{margin:0}figcaption{margin-bottom:8px}img{display:block;max-width:100%;height:auto;border:1px solid #555}'
        'a{color:inherit}@media(max-width:700px){.pair{grid-template-columns:1fr}}</style>'
        '<h1>Velair · library ordering</h1><p>Real Home Assistant in Docker · fictional resources · before and after interface. Each primary image retains the indicated native viewport. Landscape detail links use the same width and an expanded browser height to keep the focused element clear of sticky headers; their viewport is recorded in the manifest.</p>'
        f'<label>View <select id="view"><option value="">All</option>{options}</select></label> '
        '<label>Size <select id="size"><option value="">All</option>'
        + ''.join(f'<option value="{key}">{width} × {height}</option>' for key, width, height in SIZES)
        + '</select></label> <label>Theme <select id="theme"><option value="">Both</option><option>light</option><option>dark</option></select></label>'
        + '\n'.join(rows)
        + '<script>for(const control of document.querySelectorAll("select"))control.addEventListener("change",()=>{for(const section of document.querySelectorAll("section"))section.hidden=["view","size","theme"].some(key=>document.getElementById(key).value&&section.dataset[key]!==document.getElementById(key).value)});</script></html>', encoding="utf8")


def verify_restart(state, output):
    """Restart the actual HA process and compare its persisted presentation state."""
    report_path = output / "journey.json"
    report = json.loads(report_path.read_text(encoding="utf8"))
    ha.docker("restart", "--time", "60", state["container"], timeout=120)
    ha.wait_for(lambda: ha.request(state, "GET", "/api/") is not None, "HA ordering restart", 180)
    ha.wait_for(lambda: ha.websocket(state, [{"type": "velair/get_schedule"}]), "Velair ordering restart", 120)
    current = ha.websocket(state, [{"type": "velair/get_schedule"}])[0]
    for library, expected in report["expected_orders"].items():
        if library == "room_groups":
            actual = list(current["room_groups"])
        else:
            items = current["settings"][library] if library == "shared_demand_groups" else current[library]
            actual = [item.get("key", item.get("id")) for item in items]
        if actual != expected:
            raise ValueError(f"{library} order did not survive real Home Assistant restart")
    original = report["selection"]
    for key in ("profile_selection", "active_profile_ids", "active_mode_id", "planned_return"):
        if key in original and current.get(key) != original[key]:
            raise ValueError(f"{key} changed across ordering/restart")
    if {item["key"]: item["profile_ids"] for item in current["modes"]} != original["memberships"]:
        raise ValueError("Mode composition changed across ordering/restart")
    report["checks"].append("all six library orders, active selection, Mode memberships and Planned Return survive a real Home Assistant restart")
    report["restart"] = "PASS"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--component", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--phase", required=True, choices=("before", "after"))
    parser.add_argument("--surfaces", choices=("all", "core", "selectors", "containers", "landscape"), default="all")
    parser.add_argument("--resume-framing", action="store_true", help="Repair only landscape rows missing framing metadata")
    args = parser.parse_args()
    capture(args)


if __name__ == "__main__":
    main()
