"""Backend-owned display order, independent of resource execution and membership."""

from __future__ import annotations

from copy import deepcopy
from typing import Any


ORDERED_LIBRARIES = (
    "profiles", "modes", "templates", "block_presets", "shared_demand_groups",
)
LIBRARIES = (*ORDERED_LIBRARIES, "room_groups")


def library_items(data: dict, library: str) -> list[dict]:
    """Read one stored inventory without changing its order."""
    if library == "room_groups":
        return list(data.get("room_groups", {}).values())
    if library == "shared_demand_groups":
        items = data.get("settings", {}).get(library, [])
    else:
        items = data.get(library, [])
    return items if isinstance(items, list) else []


def library_item_id(library: str, item: dict) -> str | None:
    value = item.get("id" if library in ("room_groups", "shared_demand_groups") else "key") if isinstance(item, dict) else None
    return value if isinstance(value, str) else None


def normalize_library_order(raw: Any, data: dict | None = None) -> dict[str, list[str]]:
    """Normalize shape, optionally pruning against the final resource inventories."""
    if not isinstance(raw, dict):
        return {}
    result = {}
    for library in ORDERED_LIBRARIES:
        values = raw.get(library)
        if not isinstance(values, list):
            continue
        known = ({library_item_id(library, item) for item in library_items(data, library)}
                 if data is not None else None)
        result[library] = list(dict.fromkeys(value for value in values
            if isinstance(value, str) and value and (known is None or value in known)))
    return result


def library_settings(settings: dict, data: dict) -> dict:
    """Discard orphan order IDs without mutating the supplied settings."""
    if "library_order" not in settings:
        return settings
    order = normalize_library_order(settings["library_order"], data)
    return settings if settings["library_order"] == order else {**settings, "library_order": order}


def ordered_unit_ids(data: dict) -> list[str]:
    known = list(data.get("zones", {}))
    settings = data.get("settings", {})
    preferred = settings.get("unit_order", settings.get("zone_order", []))
    preferred = preferred if isinstance(preferred, list) else []
    return list(dict.fromkeys([value for value in preferred if isinstance(value, str) and value in known] + known))


def ordered_library_items(data: dict, library: str) -> list[dict]:
    """Return display order while preserving all records and membership lists."""
    items = library_items(data, library)
    preferred = (ordered_unit_ids(data) if library == "room_groups" else
                 normalize_library_order(data.get("settings", {}).get("library_order", {})).get(library, []))
    positions = {key: index for index, key in enumerate(preferred)}
    return sorted(items, key=lambda item: positions.get(library_item_id(library, item), len(positions)))


def reordered_settings(data: dict, library: str, ordered_ids: Any) -> dict:
    """Validate a complete inventory, then produce only the next display settings."""
    if library not in LIBRARIES:
        raise ValueError("Unknown resource library")
    known = [library_item_id(library, item) for item in library_items(data, library)]
    if any(key is None for key in known):
        raise ValueError("Resolve invalid resources before reordering this library")
    if (not isinstance(ordered_ids, list)
            or any(not isinstance(key, str) for key in ordered_ids)
            or len(ordered_ids) != len(set(ordered_ids))
            or set(ordered_ids) != set(known)):
        raise ValueError("Provide every current library ID exactly once")
    settings = deepcopy(library_settings(data.get("settings", {}), data))
    if library == "room_groups":
        replacements = iter(ordered_ids)
        group_ids = set(known)
        settings["unit_order"] = [next(replacements) if key in group_ids else key
                                  for key in ordered_unit_ids(data)]
    else:
        settings.setdefault("library_order", {})[library] = list(ordered_ids)
    return settings


def project_library_order(data: dict) -> None:
    """Order an already detached API projection, never the authoritative records."""
    if "settings" in data:
        data["settings"] = dict(data["settings"])
    for library in ORDERED_LIBRARIES:
        if library == "shared_demand_groups":
            if library in data.get("settings", {}):
                data["settings"][library] = ordered_library_items(data, library)
        elif library in data:
            data[library] = ordered_library_items(data, library)
    if "room_groups" in data:
        data["room_groups"] = {item["id"]: item for item in ordered_library_items(data, "room_groups")}
