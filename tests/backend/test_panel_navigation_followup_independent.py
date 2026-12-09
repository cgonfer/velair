"""Independent WebSocket acceptance tests for resetting and explaining navigation."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .test_panel_navigation_independent import DurableStore, saved_configuration
from custom_components.velair import api, panel_navigation


ENTRY_ID = "navigation-followup-installation"
STORE_KEY = f"velair.{ENTRY_ID}.panel_navigation"
GET_NAVIGATION = "velair/get_panel_navigation"
UPDATE_NAVIGATION = "velair/update_panel_navigation"
ALICE = SimpleNamespace(id="alice", is_admin=False, is_active=True)
BOB = SimpleNamespace(id="bob", is_admin=False, is_active=True)
UPGRADING_USER = SimpleNamespace(id="upgrading-user", is_admin=False, is_active=True)


class PanelNavigationFollowupIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        self.enterContext(patch.object(panel_navigation, "Store", self.disk))
        self.configuration = saved_configuration()
        self.disk.payloads[STORE_KEY] = {
            "eligible_users": [ALICE.id, BOB.id, UPGRADING_USER.id],
            "preferences": {
                ALICE.id: {
                    "pinned_views": ["sensors", "settings"],
                    "tab_order": ["settings", "templates", "sensors", "schedules"],
                    "tab_display": {"overview": "icon", "sensors": "both", "schedules": "icon"},
                    "groups": {
                        "schedules": {"mode": "both", "default_subsection": "profiles"},
                        "templates": {"mode": "second", "default_subsection": "presets"},
                    },
                    "introduction": "completed",
                },
                BOB.id: {
                    "pinned_views": ["comfort"],
                    "tab_order": ["comfort", "schedules"],
                    "tab_display": {"comfort": "icon"},
                    "groups": {
                        "schedules": {"mode": "first", "default_subsection": "default"},
                        "templates": {"mode": "none", "default_subsection": "templates"},
                    },
                    "introduction": "pending",
                },
            },
        }

    def home(self):
        hass = SimpleNamespace(data={}, services=Mock())
        scheduler = Mock()
        scheduler.get_published_configuration.side_effect = lambda: deepcopy(self.configuration)
        hass.data["velair"] = {ENTRY_ID: {
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, ENTRY_ID),
            "scheduler": scheduler,
            "storage": SimpleNamespace(data=self.configuration),
        }}
        return hass

    def connection(self, user):
        return SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())

    async def request(self, hass, user, command, *, connection=None, **fields):
        if connection is None:
            connection = self.connection(user)
        handler = {
            GET_NAVIGATION: api.ws_get_panel_navigation,
            UPDATE_NAVIGATION: api.ws_update_panel_navigation,
        }[command]
        await handler(hass, connection, {"id": 71, "type": command, **fields})
        return connection

    async def success(self, hass, user=ALICE, command=GET_NAVIGATION, **fields):
        connection = await self.request(hass, user, command, **fields)
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        request_id, result = connection.send_result.call_args.args
        self.assertEqual(request_id, 71)
        return result

    async def update(self, hass, operation, *, user=ALICE, **fields):
        return await self.success(hass, user, UPDATE_NAVIGATION, operation=operation, **fields)

    def assert_default_tabs(self, state):
        self.assertEqual(state["pinned_views"], [])
        self.assertEqual(state["tab_order"], ["schedules"])
        self.assertEqual(state["tab_display"], {})
        self.assertEqual(state["groups"], {
            "schedules": {"mode": "first", "default_subsection": "default"},
            "templates": {"mode": "none", "default_subsection": "templates"},
        })

    async def test_reset_restores_only_the_authenticated_accounts_customization(self):
        hass = self.home()
        configuration = deepcopy(self.configuration)
        before_alice = await self.success(hass)
        before_bob = await self.success(hass, BOB)
        self.assertEqual(before_alice["tab_order"], ["settings", "templates", "sensors", "schedules"])
        self.assertIs((await self.update(hass, "offer_pin_hint"))["show_pin_hint"], True)

        reset = await self.update(hass, "reset")

        self.assert_default_tabs(reset)
        self.assertEqual(reset["introduction"], "completed")
        self.assertFalse(reset.get("show_intro"))
        self.assertEqual(self.configuration, configuration)
        self.assertEqual(hass.services.mock_calls, [])
        self.assertEqual(hass.data["velair"][ENTRY_ID]["scheduler"].mock_calls, [])

        restarted = self.home()
        restored = await self.success(restarted)
        self.assert_default_tabs(restored)
        self.assertEqual(restored["introduction"], "completed")
        self.assertEqual(await self.success(restarted, BOB), before_bob)
        self.assertEqual((await self.success(restarted, UPGRADING_USER))["introduction"], "pending")
        self.assertFalse((await self.update(restarted, "offer_pin_hint")).get("show_pin_hint"))
        self.assertIs(self.disk.payloads[STORE_KEY]["preferences"][ALICE.id]["pin_hint_seen"], True)

    async def test_legacy_accounts_claim_pin_hint_once_independently_across_restart(self):
        hass = self.home()
        self.assertNotIn("show_pin_hint", await self.success(hass))
        self.assertIs((await self.update(hass, "offer_pin_hint"))["show_pin_hint"], True)
        self.assertNotIn("show_pin_hint", await self.update(hass, "offer_pin_hint"))

        restarted = self.home()
        self.assertNotIn("show_pin_hint", await self.success(restarted))
        self.assertNotIn("show_pin_hint", await self.update(restarted, "offer_pin_hint"))
        await self.update(restarted, "pin", view="comfort", pinned=True)
        self.assertFalse((await self.update(restarted, "offer_pin_hint")).get("show_pin_hint"))

        reset_bob = await self.update(restarted, "reset", user=BOB)
        self.assertEqual(reset_bob["introduction"], "pending")
        self.assertFalse(reset_bob.get("show_intro"))
        self.assertIs((await self.update(restarted, "offer_pin_hint", user=BOB))["show_pin_hint"], True)
        self.assertFalse((await self.update(self.home(), "offer_pin_hint", user=BOB)).get("show_pin_hint"))

    async def overlap_updates(self, hass, first, second):
        started = asyncio.Event()
        release = asyncio.Event()
        self.disk.write_barrier = (started, release)
        connection = self.connection(ALICE)
        operations = [asyncio.create_task(
            self.update(hass, first, connection=connection)
        )]
        try:
            await asyncio.wait_for(started.wait(), timeout=2)
            connection.send_result.assert_not_called()
            operations.append(asyncio.create_task(self.update(hass, second)))
            await asyncio.sleep(0)
        finally:
            self.disk.write_barrier = None
            release.set()
            outcomes = await asyncio.gather(*operations)
        return outcomes

    async def test_concurrent_first_offers_allow_one_successful_display(self):
        results = await self.overlap_updates(self.home(), "offer_pin_hint", "offer_pin_hint")

        self.assertCountEqual([state.get("show_pin_hint", False) for state in results], [True, False])
        self.assertFalse((await self.update(self.home(), "offer_pin_hint")).get("show_pin_hint"))

    async def test_overlapping_reset_and_first_offer_keep_both_changes(self):
        reset, offered = await self.overlap_updates(self.home(), "reset", "offer_pin_hint")

        self.assert_default_tabs(reset)
        self.assertIs(offered["show_pin_hint"], True)
        restarted = self.home()
        self.assert_default_tabs(await self.success(restarted))
        self.assertFalse((await self.update(restarted, "offer_pin_hint")).get("show_pin_hint"))

    async def test_uncommitted_reset_and_hint_fail_and_can_be_retried(self):
        hass = self.home()
        original = await self.success(hass)
        saved = deepcopy(self.disk.payloads)
        for operation in ("reset", "offer_pin_hint"):
            with self.subTest(operation=operation):
                self.disk.drop_write = True
                with self.assertLogs(api.__name__, level="ERROR"):
                    failed = await self.request(hass, ALICE, UPDATE_NAVIGATION, operation=operation)
                failed.send_result.assert_not_called()
                failed.send_error.assert_called_once()
                self.disk.drop_write = False
                self.assertEqual(self.disk.payloads, saved)
                self.assertEqual(await self.success(hass), original)

        self.assert_default_tabs(await self.update(hass, "reset"))
        self.assertIs((await self.update(hass, "offer_pin_hint"))["show_pin_hint"], True)
        restarted = self.home()
        self.assert_default_tabs(await self.success(restarted))
        self.assertFalse((await self.update(restarted, "offer_pin_hint")).get("show_pin_hint"))

    async def test_invalid_or_unauthenticated_updates_leave_storage_untouched(self):
        hass = self.home()
        alice = await self.success(hass)
        bob = await self.success(hass, BOB)
        saved = deepcopy(self.disk.payloads)
        for user, fields in (
            (ALICE, {}),
            (ALICE, {"operation": "reset_everything"}),
            (ALICE, {"operation": ["offer_pin_hint"]}),
            (ALICE, {"operation": "reset", "user_id": BOB.id}),
            (ALICE, {"operation": "offer_pin_hint", "user_id": BOB.id}),
            (ALICE, {"operation": "reset", "action": "complete"}),
            (ALICE, {"operation": "offer_pin_hint", "pinned": False}),
            (ALICE, {"operation": "offer_pin_hint", "pin_hint_seen": False}),
            (None, {"operation": "reset"}),
            (None, {"operation": "offer_pin_hint"}),
        ):
            with self.subTest(user=user, fields=fields):
                response = await self.request(hass, user, UPDATE_NAVIGATION, **fields)
                response.send_result.assert_not_called()
                response.send_error.assert_called_once()
                self.assertEqual(self.disk.payloads, saved)

        self.assertEqual(await self.success(hass), alice)
        self.assertEqual(await self.success(hass, BOB), bob)
