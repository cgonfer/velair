"""Stored membership of independent, observation-only outdoor units."""

from __future__ import annotations

from collections.abc import Iterable
import re

_FIELDS = {"id", "name", "members", "enabled", "notifications"}


def normalize_hvac_compatibility_groups(
    value: object, physical_entities: Iterable[str], *, loading: bool = False
) -> list[dict]:
    """Reject invalid replacements, but prune stale members on storage load."""
    if not isinstance(value, list):
        if loading:
            return []
        raise ValueError("HVAC compatibility groups must be a list")
    managed = {entity for entity in physical_entities if entity.startswith("climate.")}
    ids: set[str] = set()
    names: set[str] = set()
    assigned: set[str] = set()
    groups = []
    for raw in value:
        try:
            if not isinstance(raw, dict) or raw.keys() - _FIELDS:
                raise ValueError("Invalid HVAC compatibility group fields")
            key, name, members = raw.get("id"), raw.get("name"), raw.get("members")
            if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", key) or key in ids:
                raise ValueError("Each HVAC compatibility group needs a unique valid ID")
            if not isinstance(name, str) or not name.strip() or len(name.strip()) > 100:
                raise ValueError("HVAC compatibility group names must contain 1 to 100 characters")
            name = name.strip()
            if name.casefold() in names:
                raise ValueError("HVAC compatibility group names must be unique")
            for flag in ("enabled", "notifications"):
                if not isinstance(raw.get(flag, True), bool):
                    raise ValueError(f"{flag} must be a boolean")
            if not isinstance(members, list) or not all(isinstance(item, str) for item in members):
                raise ValueError("HVAC compatibility members must be a list of climate entity IDs")
            if loading:
                members = [item for item in members if item in managed]
            if len(members) < 2 or not managed.issuperset(members):
                raise ValueError("Select at least two managed physical climates for each outdoor unit")
            if len(set(members)) != len(members) or not assigned.isdisjoint(members):
                raise ValueError("Each climate can belong to only one HVAC compatibility group")
        except ValueError:
            if loading:
                continue
            raise
        ids.add(key)
        names.add(name.casefold())
        assigned.update(members)
        groups.append({
            "id": key, "name": name, "members": list(members),
            "enabled": raw.get("enabled", True), "notifications": raw.get("notifications", True),
        })
    return groups
