"""Outdoor sensor references shared by Comfort and Preconditioning."""
from __future__ import annotations

from .models import normalize_preconditioning_data

OUTDOOR_FIELDS = ("comfort_temperature", "comfort_humidity", "preconditioning_temperature")


def outdoor_source(data: dict, config: dict, metric: str) -> str | None:
    """Resolve a live reference. A missing global never selects a dormant local ID."""
    if config.get(f"use_global_outdoor_{metric}"):
        return data.get("settings", {}).get("outdoor_sensors", {}).get(f"{metric}_entity_id")
    return config.get(f"outdoor_{metric}_entity_id")


def _assignment_rows(zone_ids, fields, replace_custom, assignments):
    """Translate the original rectangular selection into per-zone selections."""
    if assignments is not None:
        if zone_ids is not None or fields is not None or not isinstance(assignments, list) or not assignments:
            raise ValueError("Specify a non-empty assignments list without zone_ids or fields")
        yield from assignments
        return
    if not isinstance(zone_ids, list) or not zone_ids or not isinstance(fields, list) or not fields:
        raise ValueError("Select configured zones and outdoor sensor fields")
    for zone_id in zone_ids:
        for field in fields:
            yield {"zone_id": zone_id, "field": field, "replace_custom": replace_custom}


def assignment_changes(data: dict, zone_ids, fields, replace_custom, assignments=None):
    """Plan a single edit per selected config, without mutating persisted data."""
    zones = data["zones"]
    sensors = data["settings"].get("outdoor_sensors", {})
    by_zone: dict[str, dict[tuple[str, str], bool]] = {}
    for row in _assignment_rows(zone_ids, fields, replace_custom, assignments):
        if not isinstance(row, dict) or row.keys() - {"zone_id", "field", "replace_custom"}:
            raise ValueError("Invalid outdoor sensor assignment")
        entity, field, replace = row.get("zone_id"), row.get("field"), row.get("replace_custom", False)
        if not isinstance(entity, str) or entity not in zones:
            raise ValueError("Select configured zones")
        if field not in OUTDOOR_FIELDS or type(replace) is not bool:
            raise ValueError("Invalid outdoor sensor assignment")
        feature, metric = field.split("_", 1)
        if not sensors.get(f"{metric}_entity_id"):
            raise ValueError("Configure the selected global outdoor sensors first")
        selections = by_zone.setdefault(entity, {})
        if assignments is not None and (feature, metric) in selections:
            raise ValueError("Duplicate outdoor sensor assignment")
        selections[feature, metric] = replace

    def changes_for(container, key, feature, fallback, selections):
        current = container.get(key, fallback)
        patch = {}
        for (selected, metric), replace in selections.items():
            flag = f"use_global_outdoor_{metric}"
            if selected != feature or current.get(flag):
                continue
            local = current.get(f"outdoor_{metric}_entity_id")
            if not replace and local and local != sensors[f"{metric}_entity_id"]:
                continue
            patch[flag] = True
        if patch:
            updated = {**current, **patch}
            if feature == "preconditioning":
                # Restart checks depend on storage's key order and numeric types.
                # Keep runtime tuning where canonical bounds differ (e.g. 0.6 min/°F).
                updated = normalize_preconditioning_data(updated)
                for name, value in current.items():
                    if name not in patch and updated.get(name) != value:
                        updated[name] = value
            yield container, key, updated

    for entity, selections in by_zone.items():
        zone = zones[entity]
        group = data.get("room_groups", {}).get(entity)
        if group:
            for member in group["members"]:
                yield from changes_for(data["member_comfort"], member, "comfort", zone.get("comfort", {}), selections)
        else:
            yield from changes_for(zone, "comfort", "comfort", {}, selections)
        if zone.get("execution", {}).get("type") != "external":
            yield from changes_for(zone, "preconditioning", "preconditioning", {}, selections)
