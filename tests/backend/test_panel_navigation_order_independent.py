"""Independent acceptance tests for Home Assistant panel tab ordering."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .test_panel_navigation_independent import DurableStore, saved_configuration
from custom_components.velair import api, panel_navigation


ENTRY_ID = "panel-order-installation"
ALICE = SimpleNamespace(id="alice", is_admin=False, is_active=True)
BOB = SimpleNamespace(id="bob", is_admin=True, is_active=True)


class PanelTabOrderIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        store_patch = patch.object(panel_navigation, "Store", self.disk)
        store_patch.start()
        self.addCleanup(store_patch.stop)
        self.configuration = saved_configuration()

    def home(self, entry_id=ENTRY_ID):
        hass = SimpleNamespace(data={}, services=Mock())
        hass.data["velair"] = {entry_id: {
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, entry_id),
            "scheduler": Mock(get_published_configuration=lambda: deepcopy(self.configuration)),
            "storage": SimpleNamespace(data=self.configuration),
        }}
        return hass

    def seed_saved_preferences(self, **preferences):
        self.disk.payloads[f"velair.{ENTRY_ID}.panel_navigation"] = {
            "preferences": {
                ALICE.id: {
                    "pinned_views": ["settings", "modes", "planned-return", "room-groups"],
                    "groups": {
                        "schedules": {"mode": "both", "default_subsection": "profiles"},
                        "templates": {"mode": "both", "default_subsection": "presets"},
                    },
                    "introduction": "completed",
                    **preferences,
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
        message_id, result = connection.send_result.call_args.args
        self.assertEqual(message_id, 71)
        return result

    async def move(self, hass, tab, direction, *, user=ALICE):
        return await self.success(hass, user, operation="move_tab", tab=tab, direction=direction)

    async def set_pin(self, hass, tab, pinned):
        return await self.success(hass, operation="pin", view=tab, pinned=pinned)

    async def set_group(self, hass, group, mode):
        return await self.success(hass, operation="set_group", group=group, mode=mode)

    def assert_rejection(self, connection, error):
        connection.send_result.assert_not_called()
        connection.send_error.assert_called_once()
        message_id, code, _ = connection.send_error.call_args.args
        self.assertEqual(message_id, 71)
        self.assertEqual(code, error)

    async def test_legacy_preferences_follow_the_established_strip_order(self):
        self.seed_saved_preferences()

        result = await self.success(self.home())

        self.assertEqual(result["tab_order"], [
            "schedules", "modes", "templates", "room-groups", "planned-return", "settings",
        ])
        self.assertEqual(result["groups"]["schedules"]["default_subsection"], "profiles")
        self.assertEqual(result["groups"]["templates"]["default_subsection"], "presets")
        self.assertEqual(result["introduction"], "completed")

    async def test_authenticated_moves_persist_for_each_account_and_installation(self):
        self.seed_saved_preferences(pinned_views=["modes", "settings"])
        hass = self.home()
        before_configuration = deepcopy(self.configuration)
        await self.success(hass, BOB, operation="pin", view="settings", pinned=True)
        await self.success(hass, BOB, operation="pin", view="modes", pinned=True)
        moved_up = await self.move(hass, "settings", "up")
        self.assertEqual(moved_up["tab_order"], ["schedules", "modes", "settings", "templates"])
        alice = await self.move(hass, "schedules", "down")
        self.assertEqual(alice["tab_order"], ["modes", "schedules", "settings", "templates"])
        bob = await self.move(hass, "settings", "up", user=BOB)
        self.assertEqual(bob["tab_order"], ["settings", "schedules", "modes"])

        restarted = self.home()
        self.assertEqual(await self.success(restarted, ALICE), alice)
        self.assertEqual(await self.success(restarted, BOB), bob)
        self.assertEqual((await self.success(self.home("another-installation")))["tab_order"], ["schedules"])
        self.assertEqual(alice["groups"]["schedules"]["default_subsection"], "profiles")
        self.assertEqual(alice["groups"]["templates"]["default_subsection"], "presets")
        self.assertEqual(self.configuration, before_configuration)
        self.assertEqual(hass.data["velair"][ENTRY_ID]["scheduler"].mock_calls, [])
        self.assertEqual(hass.services.mock_calls, [])

    async def test_pin_and_unpin_retain_relative_order_and_append_new_shortcuts(self):
        self.seed_saved_preferences(
            pinned_views=["modes", "settings"], tab_order=["modes", "schedules", "templates", "settings"],
        )
        hass = self.home()

        added = await self.set_pin(hass, "room-groups", True)
        self.assertEqual(added["tab_order"], ["modes", "schedules", "templates", "settings", "room-groups"])
        removed = await self.set_pin(hass, "modes", False)
        self.assertEqual(removed["tab_order"], ["schedules", "templates", "settings", "room-groups"])
        restored = await self.set_pin(hass, "modes", True)
        self.assertEqual(restored["tab_order"], ["schedules", "templates", "settings", "room-groups", "modes"])
        self.assertEqual((await self.set_pin(hass, "modes", True))["tab_order"], restored["tab_order"])

    async def test_schedule_and_template_modes_share_one_slot_per_family(self):
        self.seed_saved_preferences(
            pinned_views=["modes", "settings"], tab_order=["templates", "settings", "schedules", "modes"],
        )
        hass = self.home()
        for group, subsection, original, remaining in (
            ("schedules", "profiles", ["templates", "settings", "schedules", "modes"],
             ["templates", "settings", "modes"]),
            ("templates", "presets", ["templates", "settings", "modes", "schedules"],
             ["settings", "modes", "schedules"]),
        ):
            for mode in ("first", "second", "both"):
                with self.subTest(group=group, mode=mode):
                    result = await self.set_group(hass, group, mode)
                    self.assertEqual(result["tab_order"], original)
                    self.assertEqual(result["groups"][group], {"mode": mode, "default_subsection": subsection})
            hidden = await self.set_group(hass, group, "none")
            self.assertEqual(hidden["tab_order"], remaining)
            self.assertEqual((await self.move(hass, group, "up"))["tab_order"], remaining)
            restored = await self.set_group(hass, group, "second")
            self.assertEqual(restored["tab_order"], [*remaining, group])
        self.assertEqual(await self.success(self.home()), restored)

    async def test_load_recovers_missing_duplicate_and_unavailable_stored_ids(self):
        self.seed_saved_preferences(tab_order=[
            "retired-view", "settings", "settings", "overview", "comfort", "templates", "schedules-profiles",
        ])

        initial = await self.success(self.home())
        self.assertEqual(initial["tab_order"], [
            "settings", "templates", "schedules", "modes", "room-groups", "planned-return",
        ])
        self.assertEqual(await self.success(self.home()), initial)

    async def test_load_recovers_a_malformed_pinned_list_without_resetting_groups(self):
        self.seed_saved_preferences(pinned_views=None, tab_order=["settings", "templates", "schedules"])

        recovered = await self.success(self.home())
        self.assertEqual(recovered["pinned_views"], [])
        self.assertEqual(recovered["tab_order"], ["templates", "schedules"])
        self.assertEqual(await self.success(self.home()), recovered)

    async def test_queued_move_cannot_restore_shortcut_removed_by_pending_unpin(self):
        self.seed_saved_preferences(
            pinned_views=["modes", "settings"], tab_order=["modes", "settings", "schedules", "templates"],
        )
        hass = self.home()
        await self.success(hass)
        started = asyncio.Event()
        release = asyncio.Event()
        self.disk.write_barrier = (started, release)
        requests = [asyncio.create_task(self.set_pin(hass, "settings", False))]
        try:
            await asyncio.wait_for(started.wait(), 5)
            requests.append(asyncio.create_task(self.move(hass, "settings", "down")))
            await asyncio.sleep(0)
        finally:
            release.set()
            self.disk.write_barrier = None
            results = await asyncio.wait_for(asyncio.gather(*requests), 5)
        for result in results:
            self.assertEqual(result["tab_order"], ["modes", "schedules", "templates"])
            self.assertNotIn("settings", result["pinned_views"])
        re_pinned = await self.set_pin(self.home(), "settings", True)
        self.assertEqual(re_pinned["tab_order"], ["modes", "schedules", "templates", "settings"])

    async def test_invalid_moves_bounds_and_save_failure_preserve_confirmed_orders(self):
        self.seed_saved_preferences(
            pinned_views=["settings"], tab_order=["settings", "templates", "schedules"],
        )
        hass = self.home()
        alice = await self.success(hass)
        bob = await self.success(hass, BOB)
        for tab, direction in (("settings", "up"), ("schedules", "down"), ("modes", "up")):
            with self.subTest(tab=tab, direction=direction):
                self.assertEqual(await self.move(hass, tab, direction), alice)
        for fields in (
            {"tab": "more", "direction": "up"},
            {"tab": "overview", "direction": "up"},
            {"tab": "templates-presets", "direction": "up"},
            {"tab": "templates", "direction": "left"},
            {"tab": "templates"},
            {"tab": "templates", "direction": "up", "user_id": BOB.id},
        ):
            with self.subTest(fields=fields):
                rejected = await self.request(hass, ALICE, operation="move_tab", **fields)
                self.assert_rejection(rejected, "invalid_panel_navigation")
        rejected = await self.request(hass, None, operation="move_tab", tab="templates", direction="up")
        self.assert_rejection(rejected, "unauthorized")

        self.disk.drop_write = True
        try:
            with self.assertLogs(api.__name__, level="ERROR"):
                failed = await self.request(hass, ALICE, operation="move_tab", tab="templates", direction="up")
            self.assert_rejection(failed, "panel_navigation_save_failed")
            self.assertEqual(await self.success(hass), alice)
            self.assertEqual(await self.success(self.home(), BOB), bob)
        finally:
            self.disk.drop_write = False
        recovered = await self.move(hass, "templates", "up")
        self.assertEqual(recovered["tab_order"], ["templates", "settings", "schedules"])
        self.assertEqual(await self.success(self.home()), recovered)
