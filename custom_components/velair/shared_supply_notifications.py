"""Best-effort, bounded reporting of confirmed shared supply corrections and pauses."""
from __future__ import annotations

import asyncio
from collections import deque
from datetime import datetime, timedelta
import logging

from homeassistant.core import callback

from .notification_text import async_get_notification_text

_LOGGER = logging.getLogger(__name__)
_COOLDOWN = timedelta(minutes=15)
_REPEAT_COUNT = 3
_REPEAT_WINDOW_MINUTES = 10
_REPEAT_WINDOW = timedelta(minutes=_REPEAT_WINDOW_MINUTES)


class SharedSupplyNotifications:
    """Keep reporting I/O out of the supply control worker and its locks."""

    def __init__(self, hass) -> None:
        self._hass = hass
        self._pending: dict[tuple[str, str], tuple[str, str, str, str]] = {}
        self._last: dict[tuple[str, str], tuple[str, datetime]] = {}
        self._recent_corrections: dict[str, tuple[str, deque[datetime]]] = {}
        self._task: asyncio.Task | None = None

    @callback
    def retain(self, groups: dict) -> None:
        """Discard reporting state when a supply is removed or reassigned."""
        self._pending = {key: value for key, value in self._pending.items()
                         if key[0] in groups and groups[key[0]]["switch_entity_id"] == value[0]}
        self._last = {key: value for key, value in self._last.items() if key[0] in groups}
        self._recent_corrections = {
            group_id: recent for group_id, recent in self._recent_corrections.items()
            if group_id in groups and groups[group_id]["switch_entity_id"] == recent[0]
            and groups[group_id]["enabled"] and not groups[group_id]["suspended"]
        }

    @callback
    def queue(self, group: dict, state, now: datetime, *, kind: str = "correction") -> None:
        self._enqueue(group, state, now, kind)
        if kind == "suspension":
            self._recent_corrections.pop(group["id"], None)
            return

        # Count confirmed corrections even when the ordinary notice is throttled.
        group_id, output = group["id"], group["switch_entity_id"]
        recent = self._recent_corrections.get(group_id)
        if recent is None or recent[0] != output:
            recent = (output, deque(maxlen=_REPEAT_COUNT))
            self._recent_corrections[group_id] = recent
        times = recent[1]
        times.append(now)
        if len(times) == _REPEAT_COUNT and now - times[0] <= _REPEAT_WINDOW:
            self._enqueue(group, state, now, "repeated")

    def _enqueue(self, group: dict, state, now: datetime, kind: str) -> None:
        group_id, output = group["id"], group["switch_entity_id"]
        key = (group_id, kind)
        last = self._last.get(key)
        if last is not None and last[0] == output and now - last[1] < _COOLDOWN:
            return
        # Reserve both channels before I/O, including failures and event bursts.
        self._last[key] = (output, now)
        name = state.attributes.get("friendly_name") or output
        self._pending[key] = (output, str(name), group["direction"], group["name"])
        if self._task is None or self._task.done():
            self._task = self._hass.async_create_task(self._run())

    async def _run(self) -> None:
        try:
            while self._pending:
                key = next(iter(self._pending))
                group_id, kind = key
                output, name, direction, supply_name = self._pending.pop(key)
                notification_id = f"velair_supply_control_{group_id}"
                if kind == "suspension":
                    notification_id += "_paused"
                    notification = "supply_paused"
                elif kind == "repeated":
                    notification_id += "_repeated"
                    notification = "supply_repeated_correction"
                else:
                    notification = f"supply_correction_{'heat' if direction == 'heat' else 'cool'}"
                try:
                    text = await async_get_notification_text(self._hass, notification)
                    title = text["title"]
                    message = text["message"].format(
                        name=name, output=output, supply_name=supply_name,
                        count=_REPEAT_COUNT, minutes=_REPEAT_WINDOW_MINUTES,
                    )
                except Exception:
                    _LOGGER.warning("Could not prepare shared supply notification", exc_info=True)
                    continue
                channels = []
                if self._hass.services.has_service("persistent_notification", "create"):
                    channels.append(("persistent_notification", "create", {
                        "notification_id": notification_id,
                        "title": title,
                        "message": message,
                    }))
                if self._hass.services.has_service("logbook", "log"):
                    channels.append(("logbook", "log", {
                        "name": "Velair Supply control", "message": message,
                        "entity_id": output, "domain": "velair",
                    }))
                for domain, service, payload in channels:
                    try:
                        await self._hass.services.async_call(
                            domain, service, payload, blocking=domain != "logbook")
                    except Exception:
                        _LOGGER.warning("Could not report shared supply event through %s", domain, exc_info=True)
        finally:
            self._task = None

    async def async_stop(self) -> None:
        self._pending.clear()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._last.clear()
        self._recent_corrections.clear()
