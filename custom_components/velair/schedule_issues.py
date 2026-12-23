"""Compatibility findings for saved schedules, independent of delivery history."""
from __future__ import annotations

import math

from .temperature import CELSIUS


class TemperatureLimitError(ValueError):
    """A requested target lies outside the climate's physical limits."""


def reported_limits(owner, entity: str) -> tuple[float, float, str] | None:
    """Only trust genuine device bounds, including each delivering group member."""
    if owner.temperature_migration_blocked:
        return None
    members = owner.physical_members(entity)
    if not members:
        return None
    for member in members:
        state = owner._hass.states.get(member)
        if state is None or state.state in ("unknown", "unavailable"):
            return None
        attrs = state.attributes
        raw = (attrs.get("min_temp"), attrs.get("max_temp"))
        if any(value is None or isinstance(value, bool) for value in raw):
            return None
        try:
            low, high = map(float, raw)
        except (ValueError, TypeError, OverflowError):
            return None
        if not (math.isfinite(low) and math.isfinite(high) and low < high):
            return None
        # ClimateManager substitutes defaults for stale unit scales. Those
        # defaults are useful to an editor but are not an observed constraint.
        if owner._physical_climate_manager.temperature_limits(member) != (low, high):
            return None
    manager = owner._climate_manager
    if members != [entity]:
        state = owner.climate_state(entity)
        low, high = manager.temperature_limits(entity)
        if state is None or (low, high) != (state.attributes.get("min_temp"), state.attributes.get("max_temp")):
            return None
    unit = getattr(manager, "temperature_unit", None)
    return low, high, unit(entity) if unit else CELSIUS


def target_issues(destination, requested, details, limits):
    """Compare pre-adaptation targets, retaining their true editing origins."""
    low, high, unit = limits
    for day, blocks in requested.items():
        for block, origin in zip(blocks, details[day]):
            for field in ("temperature", "target_temp_low", "target_temp_high"):
                value = block.get(field)
                if value is None or low <= value <= high:
                    continue
                yield {
                    **destination,
                    **{k: v for k, v in origin.items() if k != "adaptations"},
                    **({"hvac_mode": block["hvac_mode"]} if block.get("hvac_mode") else {}),
                    "weekday": day,
                    "code": "temperature_out_of_range",
                    "field": field,
                    "value": value,
                    "minimum": low,
                    "maximum": high,
                    "unit": unit,
                }
