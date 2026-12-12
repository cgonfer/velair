"""Real Home Assistant preset-context capture runner (fictional API fixtures)."""
from __future__ import annotations

import argparse
from copy import deepcopy
from datetime import datetime, timedelta, timezone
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

SECTIONS = ["zones", "templates", "profiles", "modes", "block_presets"]


def seed(state):
    entities = state["climate_entities"][:6]
    entry = next(item for item in ha.request(state, "GET", "/api/config/config_entries/entry") if item["domain"] == "velair")
    flow = ha.request(state, "POST", "/api/config/config_entries/options/flow", {"handler": entry["entry_id"]})
    ha.request(state, "POST", f"/api/config/config_entries/options/flow/{flow['flow_id']}", {
        "climate_entities": entities, "apply_active_schedule_on_startup": False})
    ha.wait_for(lambda: ha.websocket(state, [{"type": "velair/get_schedule"}])[0].get("configured_entities") == entities, "preset household inventory", 90)
    names = ["Salón", "Dormitorio", "Estudio", "Despacho", "Invitados", "Biblioteca"]
    for entity, name in zip(entities, names):
        ha.websocket(state, [{"type": "config/entity_registry/update", "entity_id": entity, "name": name}])
    payload = deepcopy(ha.websocket(state, [{"type": "velair/export_data", "sections": SECTIONS}])[0])
    sections = payload["sections"]
    presets = [
        ("comfort", "Confort", {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}),
        ("long", "Confort de verano para las tardes tranquilas en casa", {"action": "set_temperature", "temperature": 24, "hvac_mode": "cool"}),
        ("range", "Confort adaptable", {"action": "set_temperature", "target_temp_low": 20, "target_temp_high": 24, "hvac_mode": "heat_cool"}),
        ("assist", "Trabajo en casa", {"action": "set_temperature", "temperature": 21.5, "hvac_mode": "heat"}),
        ("off", "Descanso", {"action": "turn_off"}),
        ("options", "Ventilación suave", {"action": "set_climate_options", "fan_mode": "low"}),
        ("eco", "Eco", {"action": "set_temperature", "temperature": 18, "hvac_mode": "heat"}),
        ("cool_eco", "Eco de verano", {"action": "set_temperature", "temperature": 26, "hvac_mode": "cool"}),
        ("range_eco", "Rango de descanso", {"action": "set_temperature", "target_temp_low": 18, "target_temp_high": 26, "hvac_mode": "heat_cool"}),
    ]
    sections["block_presets"] = [{"key": key, "name": name, "config": config} for key, name, config in presets]
    sections["templates"] = []
    for index, entity in enumerate(entities):
        zone = sections["zones"][entity]
        blocks = [{"start": "00:00", "preset_key": presets[index][0]},
                  {"start": "23:59", "preset_key": ("eco", "cool_eco", "range_eco")[index % 3]}]
        zone["schedule"] = {day: deepcopy(blocks) for day in ha.WEEKDAYS}
        zone["enabled"] = True
        zone["template_links"] = {}
        zone["preconditioning"] = {**zone.get("preconditioning", {}), "enabled": False,
            "max_lead_minutes": 120, "fallback_minutes_per_degree": 30}
    sections["zones"][entities[3]]["preconditioning"].update({
        "room_temperature_entity_id": "sensor.quality_temperature_02", "room_sensor_assist_enabled": True,
        "room_sensor_assist_deadband": 0.3, "room_sensor_assist_max_delta": 2.0, "room_sensor_assist_debounce_seconds": 0})
    sections["profiles"] = [
        {"key": "home", "name": "En casa", "zones": {entity: {"behavior": "schedule", "schedule": deepcopy(sections["zones"][entity]["schedule"])} for entity in entities}},
        {"key": "away", "name": "Fuera de casa", "zones": {entity: {"behavior": "pause"} for entity in entities}},
    ]
    sections["modes"] = [{"key": "home", "name": "En casa", "profile_ids": ["home"]},
                         {"key": "away", "name": "Fuera de casa", "profile_ids": ["away"]}]
    ha.websocket(state, [{"type": "velair/import_data", "sections": SECTIONS, "payload": payload},
                         {"type": "velair/select_mode", "selection": {"kind": "custom", "key": "home"}}])
    for index, entity in enumerate(entities):
        ha.request(state, "POST", "/api/services/velair_test/control", {"entity_id": entity, "current_temperature": 18 if index % 3 == 0 else 27})
    return {"entities": entities, "names": names, "variants": ["scalar", "long-name", "range", "room-assist", "off", "options"],
            "fictionalConfiguration": payload, "seededAt": datetime.now(timezone.utc).isoformat()}


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def capture(args):
    output = args.output.resolve() / args.phase
    output.mkdir(parents=True, exist_ok=True)
    lock = json.loads((ROOT / "scripts/quality/environment.json").read_text(encoding="utf8"))
    with private_runtime() as private:
        state_file = Path(private) / "ha-state.json"
        settings = SimpleNamespace(output=output / "environment", state_file=state_file, component=args.component.resolve(), size="large",
                                   image=lock["homeAssistant"]["image"], port=free_port())
        try:
            ha.start(settings)
            state = ha.read_state(state_file)
            bundle_hash = sha256((Path(state["config_dir"]) / "custom_components/velair/frontend/velair-card.js").read_bytes()).hexdigest()
            scenario = seed(state)
            scenario_file = Path(private) / "scenario.json"
            ha.write_private(scenario_file, scenario)
            with quality_browser.server(lock, private) as renderer:
                environment = dict(os.environ, VELAIR_HA_STATE=str(state_file), VELAIR_QUALITY_OUTPUT=str(output),
                    VELAIR_BROWSER_WS=renderer["endpoint"], VELAIR_PRESET_PHASE=args.phase, VELAIR_PRESET_SCENARIO=str(scenario_file),
                    VELAIR_PRESET_SURFACES=args.surfaces, VELAIR_PRESET_ALIGNMENT="1" if args.alignment else "0")
                subprocess.run(["node", str(ROOT / "frontend/e2e/preset-context-capture.mjs")], cwd=ROOT, env=environment, timeout=2400, check=True)
                manifest_file = output / "manifest.json"
                manifest = json.loads(manifest_file.read_text(encoding="utf8"))
                runtime = ha.websocket(state, [{"type": "velair/get_schedule"}])[0].get("zone_runtime", {})
                manifest.update({"componentSha256": state["component_sha256"], "bundleSha256": bundle_hash,
                    "requestedSurfaces": args.surfaces,
                    "alignmentAssertionsRequested": args.alignment,
                    "homeAssistantImage": state["image"], "browserImage": renderer["image"],
                    "responseOverrides": False, "DOMOverrides": False, "clockOverrides": False,
                    "dataProvenance": "Fictional virtual devices; configuration persisted using actual Home Assistant and Velair APIs",
                    "scenario": scenario, "observedRuntime": {entity: runtime.get(entity) for entity in scenario["entities"]},
                    "liveTimeVariation": "Real wall clock; capture timestamps differ between phases"})
                tooltip_evidence = output / "tooltip-validation.json"
                if tooltip_evidence.exists():
                    manifest["tooltipInteractions"] = json.loads(tooltip_evidence.read_text(encoding="utf8"))
                supplemental_file = args.output.resolve() / "supplemental-validation.json"
                if supplemental_file.exists():
                    supplemental = json.loads(supplemental_file.read_text(encoding="utf8"))
                    supplemental.update(bundleSha256=bundle_hash, componentSha256=state["component_sha256"],
                                        homeAssistantImage=state["image"], browserImage=renderer["image"])
                    supplemental_file.write_text(json.dumps(supplemental, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
                manifest_file.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
        finally:
            if state_file.exists():
                ha.stop(ha.read_state(state_file))
                state_file.unlink()
    print(f"{args.phase} completed and owned runtime removed: {output}")


def gallery(output):
    """Standalone local comparison; retain native pixels and separate clipped details."""
    import html
    import struct
    import zipfile
    manifests = {phase: json.loads((output / phase / "manifest.json").read_text(encoding="utf8"))
                 for phase in ("before", "after") if (output / phase / "manifest.json").exists()}
    rows = {}
    verified = []
    for phase, manifest in manifests.items():
        for item in manifest["captures"]:
            original = output / phase / item["file"]
            data = original.read_bytes()
            dimensions = struct.unpack(">II", data[16:24])
            if dimensions != (item["width"], item["height"]) or sha256(data).hexdigest() != item["sha256"]:
                raise ValueError(f"Native capture dimensions/hash mismatch: {original.name}")
            for frame in item.get("continuations", []):
                content = (output / phase / frame["file"]).read_bytes()
                if struct.unpack(">II", content[16:24]) != dimensions or sha256(content).hexdigest() != frame["sha256"]:
                    raise ValueError(f"Continuation capture mismatch: {frame['file']}")
            if item.get("focus"):
                focused = (output / phase / item["focus"]["file"]).read_bytes()
                if struct.unpack(">II", focused[16:24]) != dimensions or sha256(focused).hexdigest() != item["focus"]["sha256"]:
                    raise ValueError(f"Objective focus mismatch: {item['focus']['file']}")
            verified.append({"phase": phase, "file": item["file"], "dimensions": dimensions, "sha256": item["sha256"]})
            key = tuple(item[field] for field in ("surface", "scenario", "size", "theme"))
            rows.setdefault(key, {})[phase] = item
    sections = []
    for key, phases in rows.items():
        surface, scenario, size, theme = key
        figures = []
        for phase in ("before", "after"):
            item = phases.get(phase)
            preview = item.get("focus", {}).get("file", item["file"]) if item else None
            detail = item.get("focus", {}).get("detail", item["detail"]) if item else None
            content = (f'<a href="{phase}/{preview}"><img loading="lazy" src="{phase}/{preview}" alt="{phase} {surface}"></a>'
                       f'<p><a href="{phase}/{detail}">Recorte nativo de detalle</a> · <a href="{phase}/{item["file"]}">Encuadre original</a></p>') if item else '<p>Pendiente</p>'
            if item:
                content += ''.join(f'<p><a href="{phase}/{frame["file"]}">Desplazamiento real {index + 1}</a></p>' for index, frame in enumerate(item.get("continuations", [])))
            figures.append(f'<figure><figcaption>{"Antes" if phase == "before" else "Después"}</figcaption>{content}</figure>')
        sections.append(f'<section data-surface="{surface}" data-scenario="{scenario}" data-size="{size}" data-theme="{theme}"><h2>{html.escape(" · ".join(key))}</h2><div class="pair">{"".join(figures)}</div></section>')
    filters = []
    for index, field in enumerate(("surface", "scenario", "size", "theme")):
        options = ''.join(f'<option>{html.escape(value)}</option>' for value in sorted({key[index] for key in rows}))
        filters.append(f'<label>{field}<select data-filter="{field}"><option value="">Todos</option>{options}</select></label>')
    interaction_evidence = []
    for phase, manifest in manifests.items():
        for item in manifest.get("tooltipInteractions", {}).get("cases", []):
            data = (output / phase / item["file"]).read_bytes()
            detail_data = (output / phase / item["detail"]).read_bytes()
            if struct.unpack(">II", data[16:24]) != (item["width"], item["height"]) or sha256(data).hexdigest() != item["sha256"] or sha256(detail_data).hexdigest() != item["detailSha256"]:
                raise ValueError(f"Tooltip interaction capture mismatch: {item['file']}")
            interaction_evidence.append(f'<figure><figcaption>{html.escape(item["kind"])} · {item["width"]} × {item["height"]} · {html.escape(item.get("language", "en"))}</figcaption><a href="{phase}/{item["file"]}"><img loading="lazy" src="{phase}/{item["file"]}" alt="Full preset name: {html.escape(item["kind"])}"></a><p><a href="{phase}/{item["detail"]}">Detalle del nombre completo</a></p></figure>')
    page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Presets Velair — comparativa real</title><style>body{font:16px system-ui;margin:24px;background:#eee;color:#222}header{position:sticky;top:0;background:#eee;padding:10px;z-index:1}nav{display:flex;flex-wrap:wrap;gap:12px}label{display:grid}section{background:white;padding:16px;margin:20px 0}.pair{display:flex;gap:20px;align-items:flex-start}figure{margin:0;min-width:0;flex:1}img{max-width:100%;height:auto}figcaption{font-weight:bold;margin:8px 0}[hidden]{display:none}h2{font-size:18px}</style><header><h1>Presets de Velair</h1><p>Home Assistant auténtico en Docker · dispositivos ficticios · español · capturas a tamaño nativo. Cada imagen abre el PNG original; los recortes no se han estirado ni recompuesto.</p><nav>' + ''.join(filters) + '</nav><p><a href="manifest.json">Manifiesto y procedencia</a></p></header>' + ''.join(sections) + '<script>document.querySelectorAll("select").forEach(s=>s.onchange=()=>document.querySelectorAll("section").forEach(r=>r.hidden=[...document.querySelectorAll("select")].some(f=>f.value&&r.dataset[f.dataset.filter]!==f.value)))</script>'
    if interaction_evidence:
        page += '<aside><h2>Nombre completo: interacciones reales</h2><p>Hover, teclado y toque en Home Assistant auténtico. Estas capturas adicionales muestran la ayuda abierta.</p><div class="pair" style="flex-wrap:wrap">' + ''.join(interaction_evidence) + '</div></aside>'
    supplemental_file = output / "supplemental-validation.json"
    supplemental = json.loads(supplemental_file.read_text(encoding="utf8")) if supplemental_file.exists() else {}
    supplemental_figures = []
    for item in supplemental.get("cases", []):
        original = (output / "after" / item["file"]).read_bytes()
        detail = (output / "after" / item["detail"]).read_bytes()
        if struct.unpack(">II", original[16:24]) != (item["width"], item["height"]) or sha256(original).hexdigest() != item["sha256"] or sha256(detail).hexdigest() != item["detailSha256"]:
            raise ValueError(f"Supplemental action capture mismatch: {item['file']}")
        supplemental_figures.append(f'<figure><figcaption>{html.escape(item["scenario"])} · {item["width"]} × {item["height"]} · {html.escape(item["language"])}</figcaption><a href="after/{item["file"]}"><img loading="lazy" src="after/{item["file"]}" alt="Supplemental overview action {html.escape(item["scenario"])}"></a><p><a href="after/{item["detail"]}">Detalle nativo</a></p></figure>')
    if supplemental_figures:
        page += '<aside><h2>Variantes adicionales: solo después</h2><p>Acciones de apagado y opciones de clima con icono. No son pares comparativos de referencia. <a href="supplemental-validation.json">Procedencia y medidas</a>.</p><div class="pair">' + ''.join(supplemental_figures) + '</div></aside>'
    context_file = output / "comparison-context.json"
    comparison_context = json.loads(context_file.read_text(encoding="utf8")) if context_file.exists() else {}
    if comparison_context.get("notes"):
        page = page.replace('</header>', ''.join(f'<p>{html.escape(note)}</p>' for note in comparison_context["notes"]) + '</header>', 1)
    (output / "index.html").write_text(page, encoding="utf8")
    (output / "manifest.json").write_text(json.dumps({"phases": manifests, "pairs": len(rows), "comparisonContext": comparison_context, "supplementalAfter": supplemental}, indent=2, ensure_ascii=False), encoding="utf8")
    (output / "capture-validation.json").write_text(json.dumps({"nativeCapturesVerified": len(verified), "captures": verified}, indent=2), encoding="utf8")
    if "after" in manifests:
        with zipfile.ZipFile(output.parent / f"{output.name}.zip", "w", zipfile.ZIP_DEFLATED) as archive:
            for path in output.rglob("*"):
                if path.is_file() and "_work" not in path.relative_to(output).parts:
                    archive.write(path, path.relative_to(output))


def review_sheets(output):
    """Temporary QA index rendered separately from the Home Assistant application."""
    from functools import partial
    import html
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    import threading

    manifests = {phase: json.loads((output / phase / "manifest.json").read_text(encoding="utf8")) for phase in ("before", "after")}
    indexed = {phase: {item["file"]: item for item in manifest["captures"]} for phase, manifest in manifests.items()}
    work = output / "_work/review"
    work.mkdir(parents=True, exist_ok=True)
    common = set(indexed["before"]) & set(indexed["after"])
    previous = json.loads((work / "sheets.json").read_text(encoding="utf8")) if (work / "sheets.json").exists() else []
    ids = [name for sheet in previous for name in sheet["captureIds"] if name in common]
    ids += sorted(common - set(ids), key=lambda name: tuple(indexed["before"][name][field] for field in ("size", "theme", "surface", "scenario")))
    sheets = []
    for offset in range(0, len(ids), 4):
        subset = ids[offset:offset + 4]
        entries = []
        for name in subset:
            pair = []
            for phase in ("before", "after"):
                row = indexed[phase][name]
                detail = row.get("focus", {}).get("detail", row["detail"])
                pair.append(f'<figure><figcaption>{phase}</figcaption><a href="/{phase}/{row["file"]}"><img src="/{phase}/{detail}"></a></figure>')
            entries.append(f'<article><h2>{html.escape(name)}</h2><div class="pair">{"".join(pair)}</div></article>')
        filename = f"sheet-{len(sheets) + 1:02}.html"
        document = '<!doctype html><meta charset="utf-8"><title>Temporary preset QA contact sheet</title><style>body{font:14px system-ui;margin:16px;background:#eee}h1{font-size:20px}h2{font-size:15px;margin:6px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}article{background:white;border:1px solid #ccc;padding:8px;margin:10px 0;break-inside:avoid}figure{margin:0}figcaption{font-weight:bold;margin:4px}img{max-width:100%;height:auto;display:block}footer{font-size:12px}</style><h1>QA only — original pixel crops, no product recomposition</h1>' + ''.join(entries) + '<footer>Temporary review navigation. Original native viewport PNGs and real scroll frames remain unchanged.</footer>'
        (work / filename).write_text(document, encoding="utf8")
        sheets.append({"file": filename, "captureIds": subset})
    index = work / "sheets.json"
    index.write_text(json.dumps(sheets, indent=2), encoding="utf8")
    lock = json.loads((ROOT / "scripts/quality/environment.json").read_text(encoding="utf8"))
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(output)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        with private_runtime() as private:
            with quality_browser.server(lock, private) as renderer:
                environment = dict(os.environ, VELAIR_BROWSER_WS=renderer["endpoint"], VELAIR_PRESET_REVIEW_URL=f"http://127.0.0.1:{server.server_port}",
                    VELAIR_PRESET_REVIEW_INDEX=str(index), VELAIR_PRESET_REVIEW_OUTPUT=str(work))
                subprocess.run(["node", str(ROOT / "frontend/e2e/preset-context-capture.mjs")], cwd=ROOT, env=environment, timeout=600, check=True)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
    print(f"Temporary exhaustive QA sheets ready: {len(sheets)} sheets, {len(ids)} pairs: {work}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase", default="after", choices=("before", "after"))
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--component", type=Path)
    parser.add_argument("--review-only", action="store_true")
    parser.add_argument("--surfaces", choices=("all", "climate-card"), default="all")
    parser.add_argument("--alignment", action="store_true", help="Assert measured native icon/text and goal/preset alignment")
    arguments = parser.parse_args()
    if arguments.review_only:
        review_sheets(arguments.output.resolve())
    else:
        if arguments.component is None:
            parser.error("--component is required for capture")
        capture(arguments)
        gallery(arguments.output.resolve())
