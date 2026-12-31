"""Determine which saved schedules an edit must validate against live devices."""

from __future__ import annotations

from dataclasses import dataclass

from .models import WEEKDAYS
from .schedule_resources import resource_usages

FULL_WEEK = frozenset(WEEKDAYS)


@dataclass(frozen=True)
class ScheduleEdit:
    """A preset edit affects its own slots, not other blocks on the same day."""

    days: frozenset[str]
    preset_key: str | None = None


# A missing Profile key denotes Default. An empty scope changes no device
# settings, while None at the validator boundary requires a full validation.
ScheduleScope = dict[tuple[str | None, str], ScheduleEdit]


def default_scope(entities, days) -> ScheduleScope:
    """Include every submitted day, even one identical to the stored day."""
    selected = ScheduleEdit(frozenset(days))
    return {(None, entity): selected for entity in entities}


def profile_scope(profile) -> ScheduleScope:
    """A Profile editor submits one complete Profile, including inactive zones."""
    return {
        (profile["key"], entity): ScheduleEdit(FULL_WEEK)
        for entity, zone in profile["zones"].items()
        if zone["behavior"] == "schedule"
    }


def shared_scope(data, library, key) -> ScheduleScope:
    """Include every day consuming the edited resource, directly or indirectly."""
    days: dict[tuple[str | None, str], set[str]] = {}
    for usage in resource_usages(data)[library].get(key, ()):
        if usage["source"] == "template":
            continue  # The graph validator also checks unused templates.
        destination = (usage.get("profile_key"), usage["entity_id"])
        days.setdefault(destination, set()).add(usage["weekday"])
    preset = key if library == "presets" else None
    return {dest: ScheduleEdit(frozenset(used), preset) for dest, used in days.items()}


def application_scope(data, request) -> ScheduleScope:
    """Derive scope only after the template application request was validated."""
    if request["source"] == "profile":
        profile = next(p for p in data["profiles"] if p["key"] == request["profile_key"])
        return profile_scope(profile)
    days: dict[tuple[str | None, str], set[str]] = {}
    for group in request["groups"]:
        key = (None, group["entity_id"])
        days.setdefault(key, set()).update(group["weekdays"])
    return {dest: ScheduleEdit(frozenset(used)) for dest, used in days.items()}
