"""Independent acceptance tests for the account-scoped More customization API."""

from __future__ import annotations

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .test_panel_navigation_independent import DurableStore, saved_configuration
from custom_components.velair import api, panel_navigation


ENTRY_ID = "more-customization-installation"
STORE_KEY = f"velair.{ENTRY_ID}.panel_navigation"
ALICE = SimpleNamespace(id="alice", is_active=True, is_admin=False)
BOB = SimpleNamespace(id="bob", is_active=True, is_admin=True)


class PanelMoreCustomizationIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        self.enterContext(patch.object(panel_navigation, "Store", self.disk))
        self.configuration = saved_configuration()

    def home(self):
        hass = SimpleNamespace(data={}, services=Mock())
        hass.data["velair"] = {ENTRY_ID: {
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, ENTRY_ID),
            "scheduler": Mock(),
            "storage": SimpleNamespace(data=self.configuration),
        }}
        return hass

    def seed(self, user=ALICE, **preferences):
        account = {
            "pinned_views": [],
            "tab_order": ["schedules"],
            "tab_display": {},
            "groups": {
                "schedules": {"mode": "first", "default_subsection": "default"},
                "templates": {"mode": "none", "default_subsection": "templates"},
            },
            "introduction": "completed",
            **preferences,
        }
        self.disk.payloads.setdefault(STORE_KEY, {"preferences": {}})["preferences"][user.id] = deepcopy(account)
        return account

    async def request(self, hass, user=ALICE, **update):
        connection = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        if update:
            command, handler = "velair/update_panel_navigation", api.ws_update_panel_navigation
        else:
            command, handler = "velair/get_panel_navigation", api.ws_get_panel_navigation
        await handler(hass, connection, {"id": 71, "type": command, **update})
        return connection

    async def preference(self, hass, user=ALICE, **update):
        connection = await self.request(hass, user, **update)
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        message_id, preference = connection.send_result.call_args.args
        self.assertEqual(message_id, 71)
        return preference

    def assert_rejection(self, connection, code):
        connection.send_result.assert_not_called()
        connection.send_error.assert_called_once()
        self.assertEqual(connection.send_error.call_args.args[:2], (71, code))

    async def move(self, hass, shortcut, direction, user=ALICE):
        return await self.preference(
            hass, user, operation="move_more_shortcut", shortcut=shortcut, direction=direction,
        )

    def assert_order(self, preference, expected, *, hidden=()):
        selected = set(preference["more_shortcuts"]) - set(hidden)
        self.assertEqual([shortcut for shortcut in preference["more_order"] if shortcut in selected], expected)

    async def test_old_memberships_and_tabs_survive_format_and_order_updates(self):
        old = self.seed(
            pinned_views=["comfort"], tab_order=["comfort", "schedules"],
            tab_display={"comfort": "icon", "overview": "both"},
            more_shortcuts=["settings", "comfort", "templates/presets"],
        )
        self.seed(BOB, more_shortcuts=[])
        hass = self.home()

        initial = await self.preference(hass)
        self.assertEqual(initial["more_order_mode"], "automatic")
        self.assertEqual(initial["more_display"], "both")
        self.assert_order(initial, ["templates/presets", "settings"], hidden=["comfort"])

        await self.preference(hass, operation="set_more_display", display="icon")
        await self.preference(hass, operation="set_more_order_mode", mode="custom")
        await self.preference(hass, BOB, operation="set_more_display", display="icon")
        bob = await self.preference(hass, BOB, operation="set_more_order_mode", mode="custom")
        self.assertEqual(bob["more_shortcuts"], [])
        self.assert_order(bob, [])

        restarted = self.home()
        alice = await self.preference(restarted)
        self.assertCountEqual(alice["more_shortcuts"], old["more_shortcuts"])
        self.assertEqual({key: alice[key] for key in old if key != "more_shortcuts"},
                         {key: value for key, value in old.items() if key != "more_shortcuts"})
        self.assertEqual(alice["more_display"], "icon")
        self.assertEqual(alice["more_order_mode"], "custom")
        self.assertEqual(await self.preference(restarted, BOB), bob)
        unpinned = await self.preference(restarted, operation="pin", view="comfort", pinned=False)
        self.assert_order(unpinned, ["templates/presets", "comfort", "settings"])

        grouped = await self.preference(restarted, operation="set_group", group="templates", mode="both")
        self.assertIn("templates/presets", grouped["more_shortcuts"])
        self.assertEqual(await self.move(restarted, "templates/presets", "down"), grouped)
        separate = await self.preference(self.home(), operation="set_group", group="templates", mode="none")
        self.assert_order(separate, ["templates/presets", "comfort", "settings"])

    async def test_custom_ranking_survives_switching_modes_and_pins_and_appends_new_items(self):
        self.seed(more_shortcuts=["settings", "diagnostics", "comfort", "modes"])
        hass = self.home()
        await self.preference(hass, operation="set_more_order_mode", mode="custom")
        await self.move(hass, "settings", "up")
        arranged = await self.move(hass, "settings", "up")
        self.assert_order(arranged, ["modes", "settings", "comfort", "diagnostics"])

        automatic = await self.preference(hass, operation="set_more_order_mode", mode="automatic")
        self.assertEqual(automatic["more_order_mode"], "automatic")
        self.assertEqual(await self.move(hass, "settings", "down"), automatic)
        hass = self.home()
        self.assertEqual(await self.preference(hass), automatic)
        restored = await self.preference(hass, operation="set_more_order_mode", mode="custom")
        self.assert_order(restored, ["modes", "settings", "comfort", "diagnostics"])

        pinned = await self.preference(hass, operation="pin", view="settings", pinned=True)
        self.assertIn("settings", pinned["more_shortcuts"])
        self.assertEqual(await self.move(hass, "settings", "up"), pinned)
        moved = await self.move(hass, "diagnostics", "up")
        self.assert_order(moved, ["modes", "diagnostics", "comfort"], hidden=["settings"])
        hass = self.home()
        unpinned = await self.preference(hass, operation="pin", view="settings", pinned=False)
        self.assert_order(unpinned, ["modes", "settings", "diagnostics", "comfort"])

        added = await self.preference(hass, operation="set_more_shortcut", shortcut="sensors", shown=True)
        self.assert_order(added, ["modes", "settings", "diagnostics", "comfort", "sensors"])
        self.assertEqual(await self.preference(self.home()), added)

        await self.preference(hass, operation="set_more_order_mode", mode="automatic")
        await self.preference(hass, operation="set_more_shortcut", shortcut="planned-return", shown=True)
        restored = await self.preference(self.home(), operation="set_more_order_mode", mode="custom")
        self.assert_order(restored, ["modes", "settings", "diagnostics", "comfort", "sensors", "planned-return"])

    async def test_saved_ranking_with_invalid_and_duplicate_ids_resolves_unique_shortcuts(self):
        self.seed(
            more_shortcuts=["modes", "settings", "templates/presets"],
            more_order_mode="custom",
            more_display="obsolete-format",
            more_order=["settings", "retired-view", "settings", None],
        )
        hass = self.home()

        recovered = await self.preference(hass)
        self.assertEqual(recovered["more_order_mode"], "custom")
        self.assertEqual(recovered["more_display"], "both")
        self.assert_order(recovered, ["settings", "modes", "templates/presets"])
        self.assertNotIn("retired-view", recovered["more_order"])
        self.assertNotIn(None, recovered["more_order"])
        self.assertEqual(len(recovered["more_order"]), len(set(recovered["more_order"])))

        await self.preference(hass, operation="set_more_shortcut", shortcut="modes", shown=False)
        remaining = await self.preference(hass, operation="set_more_shortcut", shortcut="settings", shown=False)
        self.assert_order(remaining, ["templates/presets"])
        self.assertEqual(await self.move(hass, "templates/presets", "up"), remaining)
        self.assertEqual(await self.move(hass, "templates/presets", "down"), remaining)
        self.assertEqual(await self.preference(self.home()), remaining)

    async def test_account_updates_and_existing_tab_operations_do_not_share_preferences(self):
        self.seed(more_shortcuts=["settings", "modes"], pinned_views=["sensors"],
                  tab_order=["schedules", "sensors"])
        self.seed(BOB, more_shortcuts=["comfort", "sensors"])
        hass = self.home()
        before_climate_configuration = deepcopy(self.configuration)

        await self.preference(hass, operation="set_more_order_mode", mode="custom")
        await self.preference(hass, BOB, operation="set_more_display", display="both")
        await self.move(hass, "settings", "up")
        await self.preference(hass, operation="set_more_display", display="icon")
        alice = await self.preference(hass, operation="move_tab", tab="sensors", direction="up")
        bob = await self.preference(hass, BOB, operation="set_more_shortcut", shortcut="diagnostics", shown=True)

        restarted = self.home()
        self.assertEqual(await self.preference(restarted), alice)
        self.assertEqual(await self.preference(restarted, BOB), bob)
        self.assertEqual(alice["tab_order"], ["sensors", "schedules"])
        self.assertEqual(alice["more_display"], "icon")
        self.assertEqual(alice["more_order_mode"], "custom")
        self.assert_order(alice, ["settings", "modes"])
        self.assertEqual(bob["tab_order"], ["schedules"])
        self.assertEqual(bob["more_display"], "both")
        self.assertEqual(bob["more_order_mode"], "automatic")
        self.assertCountEqual(bob["more_shortcuts"], ["sensors", "comfort", "diagnostics"])
        self.assertEqual(self.configuration, before_climate_configuration)
        self.assertEqual(hass.data["velair"][ENTRY_ID]["scheduler"].mock_calls, [])
        self.assertEqual(hass.services.mock_calls, [])

    async def test_invalid_moves_and_failed_save_keep_the_confirmed_order_and_format(self):
        self.seed(more_shortcuts=["modes", "settings"])
        hass = self.home()
        await self.preference(hass, operation="set_more_order_mode", mode="custom")
        committed = await self.move(hass, "settings", "up")
        self.assertEqual(await self.move(hass, "settings", "up"), committed)
        self.assertEqual(await self.move(hass, "modes", "down"), committed)
        self.assertEqual(await self.move(hass, "comfort", "up"), committed)

        for invalid in (
            {"operation": "set_more_order_mode", "mode": "flat"},
            {"operation": "set_more_display", "display": "text"},
            {"operation": "set_more_display", "display": "icon", "user_id": BOB.id},
            {"operation": "move_more_shortcut", "shortcut": "overview", "direction": "up"},
            {"operation": "move_more_shortcut", "shortcut": "modes", "direction": "left"},
        ):
            with self.subTest(invalid=invalid):
                self.assert_rejection(await self.request(hass, **invalid), "invalid_panel_navigation")

        self.disk.drop_write = True
        try:
            with self.assertLogs(api.__name__, level="ERROR"):
                failed = await self.request(hass, operation="set_more_display", display="icon")
        finally:
            self.disk.drop_write = False
        self.assert_rejection(failed, "panel_navigation_save_failed")
        self.assertEqual(await self.preference(hass), committed)
        self.assertEqual(await self.preference(self.home()), committed)

        retried = await self.preference(hass, operation="set_more_display", display="icon")
        self.assertEqual(retried["more_display"], "icon")
        self.assert_order(retried, ["settings", "modes"])
        self.assertEqual(await self.preference(self.home()), retried)
