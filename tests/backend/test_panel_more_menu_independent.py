"""Independent acceptance tests for the account-scoped panel More menu."""

from __future__ import annotations

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .test_panel_navigation_independent import DurableStore, ROOM, saved_configuration
from custom_components.velair import api, panel_navigation


ENTRY_ID = "more-menu-installation"
STORE_KEY = f"velair.{ENTRY_ID}.panel_navigation"
ALICE = SimpleNamespace(id="alice", is_active=True, is_admin=False)
BOB = SimpleNamespace(id="bob", is_active=True, is_admin=True)
DEFAULT_MORE = (
    "schedules/profiles", "modes", "templates/templates", "templates/presets",
    "planned-return", "sensors", "comfort", "preconditioning", "room-groups",
    "supply-control", "diagnostics", "settings",
)


class PanelMoreMenuIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        self.enterContext(patch.object(panel_navigation, "Store", self.disk))

    def home(self, configuration=None):
        if configuration is None:
            configuration = saved_configuration()
        hass = SimpleNamespace(data={})
        hass.data["velair"] = {ENTRY_ID: {
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, ENTRY_ID),
            "scheduler": SimpleNamespace(get_published_configuration=lambda: deepcopy(configuration)),
            "storage": SimpleNamespace(data=configuration),
        }}
        return hass

    async def request(self, hass, user, **update):
        connection = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        command = "velair/update_panel_navigation" if update else "velair/get_panel_navigation"
        handler = api.ws_update_panel_navigation if update else api.ws_get_panel_navigation
        await handler(hass, connection, {"id": 71, "type": command, **update})
        return connection

    async def preference(self, hass, user=ALICE, **update):
        connection = await self.request(hass, user, **update)
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        message_id, preference = connection.send_result.call_args.args
        self.assertEqual(message_id, 71)
        return preference

    async def set_more(self, hass, shortcut, shown, user=ALICE):
        return await self.preference(
            hass, user, operation="set_more_shortcut", shortcut=shortcut, shown=shown,
        )

    async def test_upgrade_preserves_bar_and_adds_only_unrepresented_destinations(self):
        old = {
            "pinned_views": ["room-groups", "comfort"],
            "tab_order": ["comfort", "templates", "room-groups", "schedules"],
            "tab_display": {"comfort": "icon", "schedules": "both", "overview": "icon"},
            "groups": {
                "schedules": {"mode": "second", "default_subsection": "profiles"},
                "templates": {"mode": "first", "default_subsection": "presets"},
            },
            "introduction": "completed",
            "pin_hint_seen": True,
        }
        self.disk.payloads[STORE_KEY] = {"preferences": {ALICE.id: deepcopy(old)}}
        hass = self.home()

        upgraded = await self.preference(hass)
        self.assertEqual({key: upgraded[key] for key in old}, old)
        self.assertCountEqual(upgraded["more_shortcuts"], [
            "schedules/default", "modes", "templates/presets", "planned-return", "sensors",
            "preconditioning", "supply-control", "diagnostics", "settings",
        ])
        self.assertEqual(await self.preference(self.home()), upgraded)

        await self.preference(hass, operation="set_group", group="schedules", mode="both")
        both_groups = await self.preference(hass, operation="set_group", group="templates", mode="both")
        self.assertEqual(both_groups["tab_order"], old["tab_order"])
        self.assertEqual(both_groups["groups"]["schedules"]["default_subsection"], "profiles")
        self.assertEqual(both_groups["groups"]["templates"]["default_subsection"], "presets")
        self.assertCountEqual(both_groups["more_shortcuts"], [
            "modes", "planned-return", "sensors", "preconditioning", "supply-control", "diagnostics", "settings",
        ])

    async def test_seeded_tabs_are_applied_before_more_defaults(self):
        self.disk.payloads[STORE_KEY] = {"eligible_users": [ALICE.id], "preferences": {}}
        config = saved_configuration(
            profiles=[{"key": "away", "name": "Away", "zones": {ROOM: {"behavior": "pause", "action": "keep"}}}],
            block_presets=[{"key": "off", "name": "Off", "config": {"action": "turn_off"}}],
        )
        hass = self.home(config)

        seeded = await self.preference(hass)
        self.assertEqual(seeded["tab_order"], ["schedules", "templates"])
        self.assertCountEqual(seeded["more_shortcuts"], [
            "modes", "templates/templates", "planned-return", "sensors", "comfort", "preconditioning",
            "room-groups", "supply-control", "diagnostics", "settings",
        ])
        fresh = await self.preference(hass, BOB)
        self.assertEqual(fresh["tab_order"], ["schedules"])
        self.assertCountEqual(fresh["more_shortcuts"], DEFAULT_MORE)

    async def test_explicit_empty_and_different_account_selection_survive_a_restart(self):
        hass = self.home()
        for shortcut in DEFAULT_MORE:
            await self.set_more(hass, shortcut, False)
        await self.set_more(hass, "settings", False, BOB)

        restarted = self.home()
        self.assertEqual((await self.preference(restarted))["more_shortcuts"], [])
        self.assertCountEqual((await self.preference(restarted, BOB))["more_shortcuts"], [
            shortcut for shortcut in DEFAULT_MORE if shortcut != "settings"
        ])
        await self.set_more(restarted, "templates/templates", True)
        self.assertEqual((await self.preference(self.home()))["more_shortcuts"], ["templates/templates"])

    async def test_bar_updates_and_reset_preserve_explicit_more_choices(self):
        hass = self.home()
        await self.preference(hass, operation="pin", view="modes", pinned=True)
        await self.set_more(hass, "comfort", False)
        expected = [shortcut for shortcut in DEFAULT_MORE if shortcut not in {"modes", "comfort"}]

        await self.preference(hass, operation="pin", view="settings", pinned=True)
        await self.preference(hass, operation="pin", view="modes", pinned=False)
        changed = await self.preference(hass, operation="set_group", group="schedules", mode="both")
        self.assertCountEqual(changed["more_shortcuts"], expected)
        reset = await self.preference(hass, operation="reset")
        self.assertEqual(reset["tab_order"], ["schedules"])
        self.assertCountEqual(reset["more_shortcuts"], expected)
        self.assertEqual(await self.preference(self.home()), reset)

    async def test_invalid_more_requests_leave_committed_selection_intact(self):
        hass = self.home()
        committed = await self.set_more(hass, "settings", False)

        for invalid in (
            {"shortcut": "overview", "shown": True},
            {"shortcut": "schedules", "shown": True},
            {"shortcut": "templates/default", "shown": True},
            {"shortcut": "climate.study", "shown": True},
            {"shortcut": "comfort", "shown": "false"},
        ):
            with self.subTest(invalid=invalid):
                connection = await self.request(hass, ALICE, operation="set_more_shortcut", **invalid)
                connection.send_result.assert_not_called()
                connection.send_error.assert_called_once()
                self.assertEqual(connection.send_error.call_args.args[:2], (71, "invalid_panel_navigation"))

        self.assertEqual(await self.preference(self.home()), committed)

    async def test_failed_more_save_keeps_selection_until_a_successful_retry(self):
        hass = self.home()
        committed = await self.set_more(hass, "settings", False)
        self.disk.drop_write = True
        try:
            connection = await self.request(
                hass, ALICE, operation="set_more_shortcut", shortcut="comfort", shown=False,
            )
        finally:
            self.disk.drop_write = False

        connection.send_result.assert_not_called()
        connection.send_error.assert_called_once()
        self.assertEqual(connection.send_error.call_args.args[:2], (71, "panel_navigation_save_failed"))
        self.assertEqual(await self.preference(hass), committed)

        retried = await self.set_more(hass, "comfort", False)
        self.assertCountEqual(retried["more_shortcuts"], [
            shortcut for shortcut in DEFAULT_MORE if shortcut not in {"comfort", "settings"}
        ])
        self.assertEqual(await self.preference(self.home()), retried)
