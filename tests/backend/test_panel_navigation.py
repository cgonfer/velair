"""Regression tests for the panel navigation store."""

from __future__ import annotations

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import helpers
from custom_components.velair.panel_navigation import PanelNavigationStore


class PanelNavigationStoreTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.hass = helpers.FakeHass()
        self.hass.data = {}
        self.disk = {}
        self.write_enabled = True
        self.read_enabled = True
        self.writes = 0

        def fake_store(_hass, _version, key, **_options):
            async def async_load():
                if not self.read_enabled:
                    raise OSError("read-back temporarily unavailable")
                return deepcopy(self.disk.get(key))

            async def async_save(payload):
                self.writes += 1
                if self.write_enabled:
                    self.disk[key] = deepcopy(payload)

            async def async_remove():
                self.disk.pop(key, None)

            return SimpleNamespace(
                async_load=async_load, async_save=async_save, async_remove=async_remove
            )

        self.enterContext(patch("custom_components.velair.panel_navigation.Store", fake_store))
        self.store = PanelNavigationStore.for_entry(self.hass, "entry")

    async def test_unconfirmed_write_does_not_change_runtime_preferences(self) -> None:
        original = await self.store.async_request("account", dict)
        change = {"operation": "pin", "view": "comfort", "pinned": True}
        self.write_enabled = False

        with self.assertRaises(OSError):
            await self.store.async_request("account", dict, change)

        self.assertEqual(await self.store.async_request("account", dict), original)
        self.write_enabled = True
        result = await self.store.async_request("account", dict, change)
        self.assertEqual(result["pinned_views"], ["comfort"])
        self.assertEqual(
            await PanelNavigationStore(self.hass, "entry").async_request("account", dict),
            result,
        )

    async def test_unavailable_read_back_recovers_committed_preferences(self) -> None:
        await self.store.async_request("account", dict)
        self.read_enabled = False

        with self.assertRaises(OSError):
            await self.store.async_request(
                "account", dict, {"operation": "pin", "view": "comfort", "pinned": True}
            )

        self.read_enabled = True
        result = await self.store.async_request(
            "account", dict, {"operation": "pin", "view": "diagnostics", "pinned": True}
        )
        self.assertEqual(result["pinned_views"], ["comfort", "diagnostics"])

    async def test_reload_shares_store_and_removal_clears_only_its_entry(self) -> None:
        await self.store.async_prepare_upgrade(["account"])
        self.assertIs(PanelNavigationStore.for_entry(self.hass, "entry"), self.store)
        other = PanelNavigationStore.for_entry(self.hass, "other")
        await other.async_prepare_upgrade(["account"])

        await self.store.async_remove()

        replacement = PanelNavigationStore.for_entry(self.hass, "entry")
        self.assertIsNot(replacement, self.store)
        self.assertEqual(
            (await replacement.async_request("account", dict))["introduction"], "ineligible"
        )
        self.assertEqual((await other.async_request("account", dict))["introduction"], "pending")

    async def test_idempotent_request_keeps_stored_state_detached(self) -> None:
        change = {"operation": "set_group", "group": "schedules", "mode": "none"}
        response = await self.store.async_request("account", dict, change)
        response["groups"]["schedules"]["mode"] = "both"
        response["pinned_views"].append("diagnostics")

        persisted = await self.store.async_request("account", dict, change)
        self.assertEqual(persisted["groups"]["schedules"]["mode"], "none")
        self.assertEqual(persisted["pinned_views"], [])
        self.assertEqual(self.writes, 1)
