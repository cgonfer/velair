"""Exercise notification services/entities on real HA, separate from legacy blueprints."""

from __future__ import annotations

import json
from pathlib import Path
import sys

import pytest
import pytest_asyncio

# Initialize core before loader to avoid a circular import during cold starts.
from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant import loader
from homeassistant.exceptions import HomeAssistantError
import voluptuous as vol

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from custom_components.velair.notification_text import async_get_notification_text
from custom_components.velair.services import async_setup_services, async_unload_services
from custom_components.velair.sensor import CurrentScheduleStateSensor
from custom_components.velair.switch import AutomaticSchedulingSwitch
from types import SimpleNamespace


@pytest_asyncio.fixture
async def notification_hass(tmp_path):
    # Discovery reads the shipped catalogues; no household configuration is used.
    components = tmp_path / "custom_components"
    components.mkdir()
    (components / "velair").symlink_to(ROOT / "custom_components/velair", target_is_directory=True)
    hass = HomeAssistant(str(tmp_path))
    loader.async_setup(hass)
    await loader.async_get_custom_components(hass)
    yield hass
    await hass.async_stop()


@pytest.mark.parametrize("language", ("en", "es", "de", "fr", "it", "nl", "pl", "pt", "pt-BR", "ru"))
async def test_real_ha_catalogue_uses_general_language(notification_hass, language):
    hass = notification_hass
    hass.config.language = language
    expected = json.loads((ROOT / f"custom_components/velair/translations/{language}.json").read_text())["common"]
    result = await async_get_notification_text(hass, "room_assist_maximum")
    assert result["message"] == expected["notification_room_assist_maximum_message"]
    assert result["title"] == expected["notification_room_assist_maximum_title"]


async def test_real_ha_missing_locale_falls_back_to_english(notification_hass):
    hass = notification_hass
    hass.config.language = "zz"
    result = await async_get_notification_text(hass, "room_assist_minimum")
    assert "minimum" in result["message"]
    assert result["title"] == "Velair Room Assist target limited"


async def test_real_response_service_has_no_scheduler_dependency(notification_hass):
    hass = notification_hass
    hass.config.language = "es"
    await async_setup_services(hass)
    service = hass.services.async_services()["velair"]["get_notification_text"]
    assert service.supports_response is SupportsResponse.ONLY
    response = await hass.services.async_call(
        "velair", "get_notification_text", {"notification": "occupancy_unavailable"},
        blocking=True, return_response=True,
    )
    assert response["title"] == "Velair: estado de presencia no disponible"
    assert "{entity_name}" in response["message"]
    for data in ({}, {"notification": "unknown"}, {"notification": "window_unavailable", "language": "en"}):
        with pytest.raises((HomeAssistantError, vol.Invalid)):
            await hass.services.async_call("velair", "get_notification_text", data, blocking=True, return_response=True)
    await async_unload_services(hass)
    assert not hass.services.has_service("velair", "get_notification_text")


def test_notification_capability_preserves_native_entity_capabilities():
    entry = SimpleNamespace(entry_id="test")
    sensor = CurrentScheduleStateSensor(entry)
    attributes = sensor.capability_attributes
    assert attributes["velair_notification_text"] == 1
    assert attributes["options"] == [
        "paused", "override_active", "scheduled", "idle", "temperature_migration_required",
    ]
    # Do not mutate the native options list or depend on diagnostic state.
    assert sensor.capability_attributes == attributes
    assert AutomaticSchedulingSwitch(entry).capability_attributes == {"velair_notification_text": 1}
