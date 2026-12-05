"""Notification text in Home Assistant's general language, with English fallback."""

from __future__ import annotations

import logging
from string import Formatter

from homeassistant.core import HomeAssistant
from homeassistant.helpers.translation import async_get_translations

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

BLUEPRINT_NOTIFICATIONS = (
    "window_unavailable",
    "occupancy_unavailable",
    "seasonal_sensor",
    "seasonal_configuration",
)


def _fields(template: str) -> list[tuple[str, str, str]]:
    """Include formatting modifiers when checking translated placeholders."""
    return sorted(
        (field, spec, conversion or "")
        for _, field, spec, conversion in Formatter().parse(template)
        if field is not None
    )


async def async_get_notification_text(
    hass: HomeAssistant, notification: str
) -> dict[str, str]:
    """Return title/message templates; never use a user's frontend language."""
    language = getattr(getattr(hass, "config", None), "language", None) or "en"
    english = await async_get_translations(hass, "en", "common", {DOMAIN})
    translated = english
    if language != "en":
        try:
            translated = await async_get_translations(hass, language, "common", {DOMAIN})
        except Exception:
            _LOGGER.warning(
                "Unable to load Velair notification language %s; using English",
                language, exc_info=True,
            )
    result = {}
    for part in ("title", "message"):
        key = f"component.{DOMAIN}.common.notification_{notification}_{part}"
        fallback = english[key]
        candidate = translated.get(key, fallback)
        try:
            valid = isinstance(candidate, str) and bool(candidate.strip()) and (
                _fields(candidate) == _fields(fallback)
            )
        except ValueError:
            valid = False
        result[part] = candidate if valid else fallback
    return result
