"""Read-only schedule publication, independent of the equipment timer."""
from __future__ import annotations

from collections.abc import Callable
from datetime import datetime
import logging

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_track_point_in_time
from homeassistant.util import dt as dt_util

from .const import ACTION_TURN_OFF
from .schedule_projection import ZoneSchedule


_LOGGER = logging.getLogger(__name__)
_TARGET_FIELDS = ("hvac_mode", "temperature", "target_temp_low", "target_temp_high")
_BLOCK_FIELDS = ("weekday", "start", "fan_mode", "swing_mode", "swing_horizontal_mode",
                 "preset_mode", "humidity")

# Keep only the current thermal instruction in Recorder. In particular, absolute
# dates for upcoming changes would make an otherwise reusable payload unique.
UNRECORDED_SCHEDULE_ATTRIBUTES = frozenset(
    ["scheduled_" + field for field in (*_BLOCK_FIELDS, "temperature_only")]
    + ["scheduled_next_" + field for field in (*_TARGET_FIELDS, "temperature_only", "change", "action")]
)


def schedule_attributes(view: ZoneSchedule) -> dict[str, object]:
    """Serialize only populated fields of each block, with no inherited device state."""
    attributes = {}
    for prefix, event in (("scheduled_", view.current), ("scheduled_next_", view.next_change)):
        if event is None:
            continue
        fields = _TARGET_FIELDS
        if event is view.current:
            fields += _BLOCK_FIELDS
        else:
            attributes["scheduled_next_change"] = event.when.isoformat()
            attributes["scheduled_next_action"] = event.action
        for field in fields:
            value = getattr(event, field)
            if value is not None and value != "":
                attributes[prefix + field] = value
        if event.temperature_only:
            attributes[prefix + "temperature_only"] = True
        if event.action == ACTION_TURN_OFF:
            attributes[prefix + "hvac_mode"] = "off"
    if view.current is None and view.action == ACTION_TURN_OFF:
        # A Profile can request Off without a weekly block.
        attributes["scheduled_hvac_mode"] = "off"
    return attributes


class ZoneScheduleClock:
    """One alarm per entry for block boundaries, including paused zones."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._deadlines: dict[Callable, datetime] = {}
        self._cancel: Callable | None = None
        self._armed: datetime | None = None
        self._firing = False

    @callback
    def track(self, listener: Callable, boundary: datetime | None) -> None:
        """Track the next raw block, even if it only changes equipment options."""
        deadline = dt_util.as_utc(boundary) if boundary is not None else None
        if self._deadlines.get(listener) == deadline:
            return
        if deadline is None:
            self._deadlines.pop(listener, None)
        else:
            self._deadlines[listener] = deadline
        if not self._firing:
            self._arm()

    @callback
    def _arm(self) -> None:
        earliest = min(self._deadlines.values(), default=None)
        if self._armed == earliest:
            return
        if self._cancel is not None:
            self._cancel()
            self._cancel = None
        self._armed = earliest
        if earliest is not None:
            self._cancel = async_track_point_in_time(self._hass, self._fire, earliest)

    @callback
    def _fire(self, scheduled: datetime) -> None:
        if self._armed != dt_util.as_utc(scheduled):
            return
        self._cancel = self._armed = None
        now = max(dt_util.as_utc(dt_util.now()), dt_util.as_utc(scheduled))
        due = [listener for listener, when in self._deadlines.items() if when <= now]
        local_now = dt_util.as_local(now)
        self._firing = True
        try:
            for listener in due:
                del self._deadlines[listener]
                try:
                    listener(local_now)
                except Exception:
                    _LOGGER.exception("Could not publish a scheduled zone transition")
        finally:
            self._firing = False
            self._arm()
