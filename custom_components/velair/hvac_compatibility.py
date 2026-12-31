"""Observe selected HVAC modes on one outdoor unit, independently of control."""

from __future__ import annotations

import logging
import re
from collections import Counter
from collections.abc import Callable
from html import escape

from homeassistant.components import persistent_notification
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .notification_text import async_get_notification_text

_LOGGER = logging.getLogger(__name__)

_FIELDS = (
    "heating_entities", "cooling_entities", "trigger_entity", "previous_mode",
    "new_mode", "conflict_started_at", "conflict_updated_at",
)
UNRECORDED_ATTRIBUTES = frozenset(
    [*_FIELDS, *("last_" + field for field in _FIELDS), "last_conflict_resolved_at"]
)
_MISSING = {None, "unknown", "unavailable"}


def _plain_label(name: str) -> str:
    """Keep user-defined names on one line in Markdown notifications."""
    return re.sub(r"([\\`*_\[\]~])", r"\\\1", escape(" ".join(name.split()), quote=False))


class GroupMonitor:
    """Track only one group's current modes and its most recent conflict."""

    def __init__(self, hass: HomeAssistant, group: dict, publish: Callable[[], None]) -> None:
        self.hass = hass
        self.group = group
        self._publish = publish
        self._unsub: Callable[[], None] | None = None
        self._modes: dict[str, str | None] = {}
        self._known: dict[str, str] = {}
        self._unconfirmed: set[str] = set()
        self._active: dict | None = None
        self.state: bool | None = None
        self.attributes: dict = {}
        self._tasks = set()

    @callback
    def start(self) -> None:
        """Establish a silent baseline, including after reload or reconfiguration."""
        if not self.group["enabled"] or self._unsub is not None:
            return
        self._modes = {
            member: getattr(self.hass.states.get(member), "state", None)
            for member in sorted(self.group["members"])
        }
        self._known = {k: v for k, v in self._modes.items() if v not in _MISSING}
        self._evaluate()
        self._unsub = async_track_state_change_event(
            self.hass, list(self._modes), self._changed
        )

    @callback
    def stop(self) -> None:
        if self._unsub is not None:
            self._unsub()
            self._unsub = None
        for task in self._tasks:
            task.cancel()
        self._modes.clear()
        self._known.clear()
        self._unconfirmed.clear()
        self._active = None
        self.attributes = {}
        self.state = None

    @callback
    def update(self, group: dict) -> None:
        """Retain the observation across edits to names, ordering and preferences."""
        old, self.group = self.group, group
        if (old["enabled"] != group["enabled"]
                or set(old["members"]) != set(group["members"])):
            self.stop()
            self.start()
            self._publish()
        elif old["name"] != group["name"]:
            self._publish()

    @callback
    def _changed(self, event) -> None:
        entity = event.data["entity_id"]
        mode = getattr(event.data.get("new_state"), "state", None)
        if entity not in self._modes or mode == self._modes[entity]:
            return
        # Apply the event itself so a rapid sequence cannot erase a short conflict.
        self._modes[entity] = mode
        previous = self._known.get(entity)
        if mode not in _MISSING:
            self._known[entity] = mode
            if previous is not None and previous != mode:
                # Another member may be offline. Remember this real change until
                # we can distinguish a new conflict from a simple reconnection.
                if mode in ("heat", "cool"):
                    self._unconfirmed.add(entity)
                else:
                    self._unconfirmed.discard(entity)
        before = self.state, self.attributes
        self._evaluate(entity, previous, mode)
        if before != (self.state, self.attributes):
            self._publish()

    @callback
    def _evaluate(self, entity=None, previous=None, mode=None) -> None:
        heat = [k for k, v in self._modes.items() if v == "heat"]
        cool = [k for k, v in self._modes.items() if v == "cool"]
        if not (heat and cool):
            if any(v not in ("heat", "cool", "off") for v in self._modes.values()):
                # Incomplete evidence cannot resolve a previously observed conflict.
                self.state = None
                if self._active:
                    self.attributes = {}
                return
            self.state = False
            self._unconfirmed.clear()
            if self._active is not None:
                self.attributes = {"last_" + k: v for k, v in self._active.items()}
                self.attributes["last_conflict_resolved_at"] = dt_util.now().isoformat()
                self._active = None
            return

        self.state = True
        active = self._active
        changed = previous is not None and mode not in _MISSING and mode != previous
        joining = bool(self._unconfirmed.intersection(heat + cool))
        self._unconfirmed.difference_update(heat, cool)
        if (active and not joining and active["heating_entities"] == heat
                and active["cooling_entities"] == cool):
            self.attributes = active
            return

        now = dt_util.now().isoformat()
        snapshot = {
            "heating_entities": heat,
            "cooling_entities": cool,
            "conflict_started_at": active["conflict_started_at"] if active else now,
            "conflict_updated_at": now,
        }
        if changed:
            snapshot.update(trigger_entity=entity, previous_mode=previous, new_mode=mode)
        self.attributes = self._active = snapshot

        if joining and self.group["notifications"]:
            # Freeze names and membership before yielding to the translation lookup.
            names = {
                member: getattr(self.hass.states.get(member), "name", None) or member
                for member in heat + cool
            }
            counts = Counter(names.values())

            def label(member):
                name = names[member]
                if counts[name] > 1:
                    return f"{_plain_label(name)} (`{member}`)"
                return _plain_label(name)

            # Home Assistant displays the notification time in each viewer's locale.
            fields = {
                "group": _plain_label(self.group["name"]),
                "heating": ", ".join(map(label, heat)),
                "cooling": ", ".join(map(label, cool)),
            }
            if changed:
                fields.update(entity=label(entity), previous=previous, mode=mode)
            task = self.hass.async_create_task(self._notify(fields))
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)

    async def _notify(self, fields: dict) -> None:
        """One immutable snapshot per new incompatibility. Never dismiss older ones."""
        try:
            key = "hvac_conflict" if "entity" in fields else "hvac_conflict_observed"
            text = await async_get_notification_text(self.hass, key)
            # The native helper assigns a fresh ID without recording a service
            # event containing the notification text and the room names.
            persistent_notification.async_create(
                self.hass, text["message"].format(**fields), title=text["title"]
            )
        except Exception:
            _LOGGER.warning("Unable to send HVAC conflict notification", exc_info=True)
