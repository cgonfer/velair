"""Independent acceptance tests for each account's panel tab appearance."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .test_panel_navigation_independent import DurableStore, saved_configuration
from custom_components.velair import api, panel_navigation


ENTRY_ID = "tab-appearance-installation"
ALICE = SimpleNamespace(id="alice", is_admin=False, is_active=True)
BOB = SimpleNamespace(id="bob", is_admin=True, is_active=True)


class PanelTabAppearanceIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        self.enterContext(patch.object(panel_navigation, "Store", self.disk))
        self.configuration = saved_configuration()

    def home(self, entry_id=ENTRY_ID):
        hass = SimpleNamespace(data={}, services=Mock())
        hass.data["velair"] = {entry_id: {
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, entry_id),
            "scheduler": Mock(),
            "storage": SimpleNamespace(data=self.configuration),
        }}
        return hass

    def seed_legacy_preferences(self, **fields):
        self.disk.payloads[f"velair.{ENTRY_ID}.panel_navigation"] = {
            "preferences": {
                ALICE.id: {
                    "pinned_views": ["sensors", "settings"],
                    "tab_order": ["settings", "templates", "sensors", "schedules"],
                    "groups": {
                        "schedules": {"mode": "both", "default_subsection": "profiles"},
                        "templates": {"mode": "second", "default_subsection": "presets"},
                    },
                    "introduction": "completed",
                    **fields,
                },
            },
        }

    async def request(self, hass, user, **update):
        connection = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        if update:
            handler = api.ws_update_panel_navigation
            command = "velair/update_panel_navigation"
        else:
            handler = api.ws_get_panel_navigation
            command = "velair/get_panel_navigation"
        await handler(hass, connection, {"id": 71, "type": command, **update})
        return connection

    async def success(self, hass, user=ALICE, **update):
        connection = await self.request(hass, user, **update)
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        request_id, result = connection.send_result.call_args.args
        self.assertEqual(request_id, 71)
        return result

    async def appearance(self, hass, tab, display, user=ALICE):
        return await self.success(hass, user, operation="set_tab_display", tab=tab, display=display)

    async def test_defaults_and_each_visible_tab_can_change_independently(self):
        self.seed_legacy_preferences()
        hass = self.home()
        original_configuration = deepcopy(self.configuration)
        original = await self.success(hass)

        self.assertEqual(original["tab_display"], {})
        self.assertEqual((await self.success(hass, BOB))["tab_display"], {})

        overview = await self.appearance(hass, "overview", "icon")
        self.assertEqual(overview, {**original, "tab_display": {"overview": "icon"}})
        settings = await self.appearance(hass, "settings", "both")
        self.assertEqual(settings, {
            **original, "tab_display": {"overview": "icon", "settings": "both"},
        })
        schedules = await self.appearance(hass, "schedules", "icon")
        self.assertEqual(schedules, {
            **original,
            "tab_display": {"overview": "icon", "settings": "both", "schedules": "icon"},
        })
        restored = await self.appearance(hass, "overview", "text")
        self.assertEqual(restored, {
            **original, "tab_display": {"settings": "both", "schedules": "icon"},
        })
        self.assertEqual(await self.success(hass), restored)
        self.assertEqual(self.configuration, original_configuration)
        self.assertEqual(hass.services.mock_calls, [])
        self.assertEqual(hass.data["velair"][ENTRY_ID]["scheduler"].mock_calls, [])

    async def test_appearance_is_restored_for_each_account_and_installation(self):
        hass = self.home()
        await self.appearance(hass, "overview", "icon")
        await self.appearance(hass, "overview", "both", BOB)
        restarted = self.home()
        other_installation = self.home("second-tab-appearance-installation")

        self.assertEqual((await self.success(restarted))["tab_display"], {"overview": "icon"})
        self.assertEqual(
            (await self.success(restarted, BOB))["tab_display"], {"overview": "both"}
        )
        self.assertEqual((await self.success(other_installation))["tab_display"], {})
        self.assertEqual((await self.success(other_installation, BOB))["tab_display"], {})

    async def test_hidden_shortcuts_retain_appearance_and_ignore_updates(self):
        self.seed_legacy_preferences()
        hass = self.home()
        await self.appearance(hass, "sensors", "both")
        await self.appearance(hass, "templates", "icon")
        await self.success(hass, operation="pin", view="sensors", pinned=False)
        await self.success(hass, operation="set_group", group="templates", mode="none")

        hidden = await self.success(hass)
        self.assertNotIn("sensors", hidden["tab_order"])
        self.assertNotIn("templates", hidden["tab_order"])
        saved_hidden = deepcopy(self.disk.payloads)
        self.assertEqual(await self.appearance(hass, "sensors", "text"), hidden)
        self.assertEqual(await self.appearance(hass, "templates", "both"), hidden)
        self.assertEqual(self.disk.payloads, saved_hidden)

        restarted = self.home()
        await self.success(restarted, operation="pin", view="sensors", pinned=True)
        restored = await self.success(
            restarted, operation="set_group", group="templates", mode="both"
        )
        self.assertEqual(restored["tab_display"], {"sensors": "both", "templates": "icon"})

    async def test_stale_entries_are_repaired_and_known_hidden_override_is_kept(self):
        self.seed_legacy_preferences(tab_display={
            "overview": "icon",
            "sensors": "both",
            "comfort": "icon",
            "settings": "text",
            "schedules": ["both"],
            "templates": None,
            "removed-tab": "both",
            "more": "icon",
        })
        repaired = await self.success(self.home())

        self.assertEqual(repaired["tab_display"], {
            "overview": "icon", "sensors": "both", "comfort": "icon",
        })
        self.assertEqual(repaired["tab_order"], ["settings", "templates", "sensors", "schedules"])
        stored = self.disk.payloads[f"velair.{ENTRY_ID}.panel_navigation"]
        self.assertEqual(stored["preferences"][ALICE.id]["tab_display"], repaired["tab_display"])

    async def test_malformed_display_map_recovers_to_text_defaults(self):
        for value in (None, "icon", [{"overview": "icon"}]):
            with self.subTest(value=value):
                self.seed_legacy_preferences(tab_display=value)
                self.assertEqual((await self.success(self.home()))["tab_display"], {})

    async def test_invalid_operation_arguments_leave_confirmed_preference_in_place(self):
        hass = self.home()
        original = await self.appearance(hass, "overview", "both")
        for fields in (
            {"tab": "more", "display": "icon"},
            {"tab": "removed-tab", "display": "both"},
            {"tab": "Overview", "display": "icon"},
            {"tab": ["overview"], "display": "text"},
            {"tab": "overview", "display": "Both"},
            {"tab": "overview", "display": ["text"]},
            {"tab": "overview", "display": True},
            {"tab": "overview"},
            {"display": "text"},
            {"tab": "overview", "display": "text", "direction": "up"},
        ):
            with self.subTest(fields=fields):
                rejected = await self.request(hass, ALICE, operation="set_tab_display", **fields)
                rejected.send_result.assert_not_called()
                rejected.send_error.assert_called_once()
                self.assertEqual(await self.success(hass), original)

    async def test_unpersisted_change_never_replaces_confirmed_appearance(self):
        hass = self.home()
        old = await self.appearance(hass, "overview", "both")
        self.disk.drop_write = True

        with self.assertLogs(api.__name__, level="ERROR"):
            failed = await self.request(
                hass, ALICE, operation="set_tab_display", tab="overview", display="text"
            )
        failed.send_result.assert_not_called()
        failed.send_error.assert_called_once()
        self.assertEqual(await self.success(hass), old)
        self.assertEqual(await self.success(self.home()), old)

        self.disk.drop_write = False
        self.assertEqual(await self.appearance(hass, "overview", "text"), {**old, "tab_display": {}})

    async def test_concurrent_updates_to_separate_tabs_both_persist(self):
        hass = self.home()
        await self.success(hass)
        started = asyncio.Event()
        release = asyncio.Event()
        self.disk.write_barrier = (started, release)
        updating = asyncio.gather(
            self.appearance(hass, "overview", "icon"),
            self.appearance(hass, "schedules", "both"),
        )
        asyncio.get_running_loop().call_soon(release.set)
        completed = await updating

        self.assertTrue(started.is_set())
        self.assertEqual(
            (await self.success(self.home()))["tab_display"],
            {"overview": "icon", "schedules": "both"},
        )
        self.assertEqual(completed[0]["tab_display"]["overview"], "icon")
        self.assertEqual(completed[1]["tab_display"]["schedules"], "both")
