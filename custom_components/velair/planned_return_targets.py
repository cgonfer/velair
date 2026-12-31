"""Typed references shared by Planned Return configuration and execution."""

from collections.abc import Mapping
from typing import Any


def _catalog_keys(catalog: Any) -> set[str]:
    if isinstance(catalog, Mapping):
        return set(catalog)
    return {
        item.get("key") if isinstance(item, Mapping) else item
        for item in catalog
        if isinstance(item, str) or isinstance(item, Mapping) and isinstance(item.get("key"), str)
    }


def validate_return_target(raw: Any, modes: Any = None, profiles: Any = None) -> dict[str, str]:
    """Validate syntax and, when supplied, referenced resource catalogues."""
    if not isinstance(raw, dict):
        raise ValueError("Planned return target is not valid")
    kind = raw.get("kind")
    if kind in ("default", "previous") and set(raw) == {"kind"}:
        return {"kind": kind}
    if kind not in ("mode", "profile") or set(raw) != {"kind", "id"}:
        raise ValueError("Planned return target is not valid")
    key = raw["id"]
    if not isinstance(key, str) or not key or key != key.strip():
        raise ValueError("Planned return target ID is not valid")
    catalog = modes if kind == "mode" else profiles
    if catalog is not None and key not in _catalog_keys(catalog):
        raise ValueError(f"Planned return references an unknown {kind}")
    return {"kind": kind, "id": key}


def target_mode_id(target: dict[str, str]) -> str | None:
    """Project a typed reference for clients that only understand Modes."""
    if target["kind"] == "default":
        return "default"
    return target["id"] if target["kind"] == "mode" else None


def target_from_mapping(mapping: Mapping[str, Any], endpoint: str) -> dict[str, str]:
    """Read one endpoint, accepting coherent legacy aliases during migration."""
    field = f"{endpoint}_target"
    legacy = f"{endpoint}_mode_id"
    if field in mapping:
        target = validate_return_target(mapping[field])
        if target["kind"] == "previous" and endpoint != "destination":
            raise ValueError("The previous setup is only available as a return destination")
        if legacy in mapping and mapping[legacy] != target_mode_id(target):
            raise ValueError("Planned return target conflicts with its legacy mode")
        return target
    key = mapping.get(legacy, "default")
    if not isinstance(key, str) or not key or key != key.strip():
        raise ValueError("Planned return mode is not valid")
    return {"kind": "default"} if key == "default" else {"kind": "mode", "id": key}


def target_key(target: dict[str, str]) -> tuple[str, str | None]:
    """Keep Mode and Profile identities distinct, even with equal stable keys."""
    return target["kind"], target.get("id")
