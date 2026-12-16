"""Keep present service translations compatible with Home Assistant's schema.

Hassfest requires a name on every translated service object. A locale may omit
an entire service (or the services section) and use Home Assistant's fallback.
See script/hassfest/translations.py in home-assistant/core for the full schema;
this local guard deliberately covers required names rather than reimplementing it.
"""

from __future__ import annotations

import json
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[2]
TRANSLATIONS = ROOT / "custom_components" / "velair" / "translations"


class ServiceTranslationContractTest(unittest.TestCase):
    """Validate actual catalogues and preserve legitimate partial translations."""

    def assert_service_names(self, catalogue: dict, locale: str) -> None:
        services = catalogue.get("services", {})
        self.assertIsInstance(services, dict, f"{locale}: services must be an object")
        for service_id, service in services.items():
            location = f"{locale}: services.{service_id}.name"
            self.assertIsInstance(service, dict, location)
            name = service.get("name")
            self.assertIsInstance(name, str, f"{location} must be a string")
            self.assertTrue(name.strip(), f"{location} must not be blank")

    def test_present_services_have_names_in_every_integration_catalogue(self) -> None:
        catalogues = sorted(TRANSLATIONS.glob("*.json"))
        self.assertIn(TRANSLATIONS / "en.json", catalogues)
        for path in catalogues:
            with self.subTest(locale=path.stem):
                self.assert_service_names(
                    json.loads(path.read_text(encoding="utf-8")), path.stem
                )

    def test_new_service_entry_cannot_hide_a_missing_or_invalid_name(self) -> None:
        entry = {
            "description": "Temporarily change a managed zone.",
            "fields": {"entity_id": {"name": "Managed climate"}},
        }
        variants = [entry]
        variants.extend(
            {**entry, "name": name}
            for name in (None, "", " \t\n", 42, False, [], {})
        )
        for service in variants:
            with self.subTest(service=service):
                with self.assertRaisesRegex(
                    AssertionError, r"xx: services\.future_service\.name"
                ):
                    self.assert_service_names(
                        {"services": {"future_service": service}}, "xx"
                    )

    def test_partial_catalogues_can_omit_services_for_fallback(self) -> None:
        for catalogue in (
            {},
            {"services": {}},
            {"services": {"one_translated_service": {"name": "Boost"}}},
            {"services": {"one_translated_service": {"name": "Усиление зоны"}}},
        ):
            with self.subTest(catalogue=catalogue):
                self.assert_service_names(catalogue, "partial")


if __name__ == "__main__":
    unittest.main()
