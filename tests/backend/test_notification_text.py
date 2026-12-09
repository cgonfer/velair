"""General-language notification delivery and English fallback regressions."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from . import helpers
from .test_services import _ServiceRegistry
from custom_components.velair import notification_text as text
from custom_components.velair.room_assist_notifications import async_notify_room_assist_limit
from custom_components.velair.temperature_migration import async_notify_temperature_migration
from custom_components.velair.shared_supply_notifications import SharedSupplyNotifications
from custom_components.velair.services import (
    GET_NOTIFICATION_TEXT_SCHEMA, async_setup_services, async_unload_services,
)


class NotificationTextTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.hass = helpers.FakeHass(language="es")
        self.hass.services.async_call = AsyncMock()

    async def room(self, boundary="maximum"):
        self.assertTrue(await async_notify_room_assist_limit(
            self.hass, "climate.room", boundary, requested="34 °C", applied="30 °C", limit="30 °C",
        ))
        return self.hass.services.async_call.call_args.args[2]

    async def test_spanish_general_language_translates_entire_limit_notice(self):
        payload = await self.room()
        self.assertEqual(payload["title"], "Velair: consigna de Room Assist limitada")
        for expected in ("máxima", "Solicitó 34 °C", "aplicó 30 °C", "[Abrir Velair](/velair)"):
            self.assertIn(expected, payload["message"])
        self.assertEqual(payload["notification_id"], "velair_room_assist_limit_climate_room")

    async def test_minimum_and_maximum_are_localized_independently(self):
        self.assertIn("mínima", (await self.room("minimum"))["message"])
        self.assertIn("máxima", (await self.room("maximum"))["message"])

    async def test_language_is_read_for_each_new_notice(self):
        await self.room()
        self.hass.config.language = "en"
        payload = await self.room()
        self.assertEqual(payload["title"], "Velair Room Assist target limited")
        self.assertIn("requested 34 °C", payload["message"])

    async def test_missing_language_and_unknown_locale_fall_back_to_english(self):
        for language in (None, "zz"):
            self.hass.config.language = language
            self.assertIn("requested 34 °C", (await self.room())["message"])

    async def test_missing_or_invalid_translation_falls_back_per_key(self):
        english = await text.async_get_notification_text(helpers.FakeHass(), "room_assist_maximum")
        prefix = "component.velair.common.notification_room_assist_maximum_"
        for invalid in (None, "", "  ", "Incorrect {unknown}", "Missing temperature", "Malformed {", "{entity_id!r}", "{entity_id} {entity_id!r}"):
            with self.subTest(invalid=invalid):
                translated = {prefix + "title": "Título traducido"}
                if invalid is not None:
                    translated[prefix + "message"] = invalid
                loader = AsyncMock(side_effect=[
                    {prefix + key: value for key, value in english.items()}, translated,
                ])
                with patch.object(text, "async_get_translations", loader):
                    result = await text.async_get_notification_text(self.hass, "room_assist_maximum")
                self.assertEqual(result, {"title": "Título traducido", "message": english["message"]})

    async def test_locale_loading_failure_uses_english(self):
        original = text.async_get_translations
        async def loader(hass, language, *args):
            if language == "es":
                raise ValueError("bad catalogue")
            return await original(hass, language, *args)
        with patch.object(text, "async_get_translations", loader), self.assertLogs(text.__name__, level="WARNING"):
            self.assertIn("requested 34 °C", (await self.room())["message"])

    async def test_migration_notices_use_spanish_without_changing_ids(self):
        for reason, title in (
            (None, "Velair: ha cambiado la unidad de temperatura"),
            ("legacy_celsius_upgrade_reset_required", "Velair necesita un restablecimiento"),
        ):
            self.assertTrue(await async_notify_temperature_migration(self.hass, "entry", reason))
            payload = self.hass.services.async_call.call_args.args[2]
            self.assertEqual(payload["title"], title)
            self.assertEqual(payload["notification_id"], "velair_temperature_migration_entry")
            self.assertIn("El planificador se ha detenido", payload["message"])

    async def test_supply_heat_cool_and_pause_use_general_language(self):
        self.hass.services.has_service = lambda *args: True
        for direction, kind, fragment in (
            ("heat", "correction", "calefacción"),
            ("cool", "correction", "refrigeración"),
            ("heat", "suspension", "hasta que lo reanudes"),
        ):
            controller = SharedSupplyNotifications(self.hass)
            controller.queue(
                {"id": "supply", "switch_entity_id": "switch.supply", "direction": direction, "name": "Supply"},
                SimpleNamespace(attributes={"friendly_name": "Plant"}), helpers.NOW, kind=kind,
            )
            await controller._task
            calls = self.hass.services.async_call.call_args_list
            payload = next(call.args[2] for call in reversed(calls) if call.args[0] == "persistent_notification")
            self.assertIn(fragment, payload["message"])
            self.assertIn("[Abrir Control de suministro]", payload["message"])
            self.assertIn("Plant (switch.supply)", payload["message"])
            expected_id = "velair_supply_control_supply" + ("_paused" if kind == "suspension" else "")
            self.assertEqual(payload["notification_id"], expected_id)
            await controller.async_stop()

    async def test_response_service_is_read_only_and_unloads(self):
        self.hass.services = registry = _ServiceRegistry()
        # No scheduler, storage or loaded-entry data is needed to return text.
        await async_setup_services(self.hass)
        service = ("velair", "get_notification_text")
        handler, schema = registry.handlers[service]
        self.assertEqual(registry.response_modes[service], "only")
        for notification in text.BLUEPRINT_NOTIFICATIONS:
            result = await handler(SimpleNamespace(data=schema({"notification": notification})))
            self.assertEqual(set(result), {"title", "message"})
            self.assertNotEqual(result["title"], (await text.async_get_notification_text(helpers.FakeHass(), notification))["title"])
        await async_unload_services(self.hass)
        self.assertIn(service, registry.removed)

    def test_service_rejects_language_override(self):
        # Required fields and enum validation use real voluptuous in HA tests.
        with self.assertRaises(ValueError):
            GET_NOTIFICATION_TEXT_SCHEMA({"notification": "window_unavailable", "language": "es"})


class NotificationCatalogueTests(unittest.TestCase):
    def test_supply_correction_notices_are_available_in_every_locale(self):
        root = Path(helpers.ROOT) / "custom_components/velair/translations"
        notices = ("supply_correction_heat", "supply_correction_cool", "supply_repeated_correction")
        for path in root.glob("*.json"):
            common = json.loads(path.read_text(encoding="utf-8"))["common"]
            for notice in notices:
                for part in ("title", "message"):
                    with self.subTest(language=path.stem, notice=notice, part=part):
                        self.assertTrue(common[f"notification_{notice}_{part}"].strip())

    def test_all_present_notification_translations_preserve_placeholders_and_links(self):
        root = Path(helpers.ROOT) / "custom_components/velair/translations"
        english = json.loads((root / "en.json").read_text(encoding="utf-8"))["common"]
        for path in root.glob("*.json"):
            common = json.loads(path.read_text(encoding="utf-8")).get("common", {})
            for key, value in common.items():
                if not key.startswith("notification_"):
                    continue
                with self.subTest(language=path.stem, key=key):
                    self.assertTrue(value.strip())
                    self.assertEqual(text._fields(value), text._fields(english[key]))
                    if "](/velair" in english[key]:
                        target = english[key].split("](", 1)[1].split(")", 1)[0]
                        self.assertIn(f"]({target})", value)
