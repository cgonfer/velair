"""Runtime-only, serialized advisories for limited relative Boost requests."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import logging

from .notification_text import async_get_notification_text
from .relative_boost import RelativeBoostTarget

_LOGGER = logging.getLogger(__name__)


def notification_id(entity_id: str) -> str:
    """Keep Boost advisories separate from Room Assist notifications."""
    return f"velair_boost_limit_{entity_id.replace('.', '_')}"


class BoostLimitNotifications:
    """Serialize advisory changes and discard superseded asynchronous work."""

    def __init__(self, hass, current_override: Callable[[str], object]) -> None:
        self._hass = hass
        self._current_override = current_override
        self._locks: dict[str, asyncio.Lock] = {}
        self._owners: dict[str, object] = {}
        self._startup_cleaned: set[str] = set()
        self._tasks: set[asyncio.Task] = set()

    async def _dismiss(self, entity_id: str) -> bool:
        try:
            await self._hass.services.async_call(
                "persistent_notification", "dismiss",
                {"notification_id": notification_id(entity_id)}, blocking=True,
            )
        except Exception:
            _LOGGER.exception("Unable to dismiss the Boost limit notification for %s", entity_id)
            return False
        return True

    async def async_startup_cleanup(self, entity_id: str) -> None:
        """Clear a previous session's advisory without resolving its offset."""
        async with self._locks.setdefault(entity_id, asyncio.Lock()):
            if entity_id not in self._startup_cleaned and await self._dismiss(entity_id):
                self._startup_cleaned.add(entity_id)

    async def async_update(
        self, entity_id: str, owner: object, result: RelativeBoostTarget | None,
        unit: str, is_current: Callable[[], bool],
    ) -> None:
        """Publish only after delivery, checking authority after translation I/O."""
        async with self._locks.setdefault(entity_id, asyncio.Lock()):
            def current() -> bool:
                return is_current() and self._current_override(entity_id) is owner

            if not current():
                return
            if result is None or result.limited_by is None:
                if entity_id in self._owners and current() and await self._dismiss(entity_id):
                    self._owners.pop(entity_id, None)
                return
            try:
                text = await async_get_notification_text(self._hass, f"boost_{result.limited_by}")
                if not current():
                    return
                def formatted(target):
                    values = ([target["temperature"]] if "temperature" in target else
                              [target["target_temp_low"], target["target_temp_high"]])
                    return "–".join(f"{value:g}" for value in values) + f" {unit}"

                # HA may create the notice before its service await completes.
                # Retain ownership even if that await is cancelled, so the next
                # successful Boost/end can still dismiss a partially sent notice.
                self._owners[entity_id] = owner
                await self._hass.services.async_call(
                    "persistent_notification", "create", {
                        "notification_id": notification_id(entity_id),
                        "title": text["title"],
                        "message": text["message"].format(
                            entity_id=entity_id, requested=formatted(result.requested),
                            applied=formatted(result.target), limit=f"{result.limit:g} {unit}",
                        ),
                    }, blocking=True,
                )
                if not current():
                    # Supersession can happen while HA handles create. The
                    # shared lock orders this cleanup before any newer notice.
                    if await self._dismiss(entity_id):
                        self._owners.pop(entity_id, None)
            except Exception:
                _LOGGER.exception("Unable to create the Boost limit notification for %s", entity_id)

    def end(self, entity_id: str, owner: object) -> None:
        """Retire the ended Boost's notice without touching a replacement."""
        async def cleanup():
            async with self._locks.setdefault(entity_id, asyncio.Lock()):
                if (self._owners.get(entity_id) is owner
                        and self._current_override(entity_id) is not owner
                        and await self._dismiss(entity_id)):
                    self._owners.pop(entity_id, None)
        task = self._hass.async_create_task(cleanup())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def reconcile(self) -> None:
        """Retire notices for Boosts removed by any existing authority path."""
        for entity_id, owner in list(self._owners.items()):
            current = self._current_override(entity_id)
            if not isinstance(current, dict) or current.get("type") != "boost":
                self.end(entity_id, owner)

    async def async_stop(self) -> None:
        """Cancel runtime advisory work on unload."""
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._tasks.clear()
