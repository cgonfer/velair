"""Independent acceptance tests for persistent panel navigation preferences."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from . import helpers
from .test_temperature import make_storage
from .test_unload import _load_integration_init
from custom_components.velair import api, panel_navigation


ENTRY_ID = "navigation-installation"
ROOM = "climate.study"
HUMAN_A = SimpleNamespace(id="account-a", system_generated=False, is_active=True)
HUMAN_B = SimpleNamespace(id="account-b", system_generated=False, is_active=True)
NEW_HUMAN = SimpleNamespace(id="account-new", system_generated=False, is_active=True)
SYSTEM = SimpleNamespace(id="system-account", system_generated=True, is_active=True)
GET_NAVIGATION = "velair/get_panel_navigation"
UPDATE_NAVIGATION = "velair/update_panel_navigation"


def saved_configuration(*, climates=(ROOM,), **changes):
    raw = {
        "zones": {ROOM: {"schedule": {"monday": [
            {"start": "07:00", "action": "set_temperature", "temperature": 24, "hvac_mode": "cool"},
        ]}}},
        "settings": {"first_weekday": "sunday"},
        "templates": [],
        "templates_seeded": True,
        "templates_seeded_version": helpers.DEFAULT_SCHEDULE_TEMPLATES_VERSION,
        **changes,
    }
    return helpers.normalize_schedule_data(raw, list(climates))


def navigation_state(introduction, *, pins=(), schedules="first", templates="none",
                     schedule_default="default", template_default="templates", show_intro=False):
    visible = set(pins)
    if schedules != "none":
        visible.add("schedules")
    if templates != "none":
        visible.add("templates")
    default_order = (
        "schedules", "modes", "templates", "room-groups", "supply-control", "sensors",
        "comfort", "preconditioning", "planned-return", "diagnostics", "settings",
    )
    more_shortcuts = [tab for tab in default_order if tab not in (*pins, "schedules", "templates")]
    more_shortcuts.extend({
        "none": ["schedules/default", "schedules/profiles"], "first": ["schedules/profiles"],
        "second": ["schedules/default"], "both": [],
    }[schedules])
    more_shortcuts.extend({
        "none": ["templates/templates", "templates/presets"], "first": ["templates/presets"],
        "second": ["templates/templates"], "both": [],
    }[templates])
    return {
        "pinned_views": list(pins),
        "tab_order": [tab for tab in default_order if tab in visible],
        "tab_display": {},
        "more_shortcuts": more_shortcuts,
        "more_order_mode": "automatic",
        "more_display": "both",
        "more_order": [
            "schedules/default", "schedules/profiles", "modes", "templates/templates",
            "templates/presets", "planned-return", "sensors", "comfort", "preconditioning",
            "room-groups", "supply-control", "diagnostics", "settings",
        ],
        "groups": {
            "schedules": {"mode": schedules, "default_subsection": schedule_default},
            "templates": {"mode": templates, "default_subsection": template_default},
        },
        "introduction": introduction,
        "show_intro": show_intro,
    }


class DurableStore:
    """Simulate a Home Assistant Store factory shared across process restarts."""

    def __init__(self):
        self.payloads = {}
        self.write_barrier = None
        self.drop_write = False

    def __call__(self, _hass, _version, key, **_options):
        async def load():
            return deepcopy(self.payloads.get(key))

        async def save(payload):
            if self.write_barrier is not None:
                started, release = self.write_barrier
                started.set()
                await release.wait()
            if not self.drop_write:
                self.payloads[key] = deepcopy(payload)

        return SimpleNamespace(async_load=load, async_save=save)


class PanelNavigationIndependentQA(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.disk = DurableStore()
        store_patch = patch.object(panel_navigation, "Store", self.disk)
        store_patch.start()
        self.addCleanup(store_patch.stop)
        self.integration = _load_integration_init()

    def home(self, *, config=None, entry_id=ENTRY_ID, users=(HUMAN_A, HUMAN_B, SYSTEM), unit="°C"):
        def update_entry(entry, **fields):
            vars(entry).update(fields)

        configuration = config if config is not None else saved_configuration()

        def summarize_configuration():
            summary = deepcopy(configuration)
            for zone in summary["zones"].values():
                calendar = zone["preconditioning"].get("room_sensor_schedule")
                if calendar is not None:
                    calendar["period_count"] = len(calendar.pop("periods", ()))
            return summary

        hass = SimpleNamespace(
            data={},
            auth=SimpleNamespace(async_get_users=AsyncMock(return_value=list(users))),
            config_entries=SimpleNamespace(async_update_entry=Mock(side_effect=update_entry)),
            config=SimpleNamespace(units=SimpleNamespace(temperature_unit=unit)),
        )
        hass.data["velair"] = {entry_id: {
            "scheduler": SimpleNamespace(
                get_published_configuration=lambda: deepcopy(configuration),
                get_published_configuration_summary=summarize_configuration,
            ),
            "storage": SimpleNamespace(data=configuration, temperature_migration_required=False,
                                       effective_temperature_unit=unit),
            "panel_navigation": panel_navigation.PanelNavigationStore.for_entry(hass, entry_id),
        }}
        return hass

    async def migrate(self, hass, *, entry_id=ENTRY_ID, minor=1):
        entry = SimpleNamespace(entry_id=entry_id, version=1, minor_version=minor)
        self.assertTrue(await self.integration.async_migrate_entry(hass, entry))
        self.assertEqual((entry.version, entry.minor_version), (1, 2))

    async def request(self, hass, user, command, **fields):
        connection = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        handler = {
            GET_NAVIGATION: api.ws_get_panel_navigation,
            UPDATE_NAVIGATION: api.ws_update_panel_navigation,
        }[command]
        await handler(hass, connection, {"id": 71, "type": command, **fields})
        return connection

    async def success(self, hass, user, command=GET_NAVIGATION, **fields):
        connection = await self.request(hass, user, command, **fields)
        connection.send_error.assert_not_called()
        connection.send_result.assert_called_once()
        returned_id, result = connection.send_result.call_args.args
        self.assertEqual(returned_id, 71)
        return result

    async def intro(self, hass, user, action):
        return await self.success(hass, user, UPDATE_NAVIGATION,
                                  operation="introduction", action=action)

    def test_both_commands_are_registered(self):
        hass = self.home()
        with patch.object(api.websocket_api, "async_register_command") as register:
            api.async_setup_api(hass)
        register.assert_any_call(hass, api.ws_get_panel_navigation)
        register.assert_any_call(hass, api.ws_update_panel_navigation)

    async def test_missing_authenticated_owner_cannot_read_or_write_preferences(self):
        hass = self.home()
        for user in (None, SimpleNamespace(id="")):
            for command, fields in ((GET_NAVIGATION, {}), (UPDATE_NAVIGATION, {
                "operation": "pin", "view": "settings", "pinned": True,
            })):
                with self.subTest(user=user, command=command):
                    result = await self.request(hass, user, command, **fields)
                    result.send_result.assert_not_called()
                    result.send_error.assert_called_once()
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("ineligible"))

    async def test_invalid_operation_shapes_leave_both_accounts_unchanged(self):
        hass = self.home()
        invalid_updates = (
            {"operation": "pin", "view": "settings"},
            {"operation": "pin", "view": "overview", "pinned": True},
            {"operation": "pin", "view": "settings", "pinned": 1},
            {"operation": "pin", "view": "settings", "pinned": True, "user_id": HUMAN_B.id},
            {"operation": "set_group", "group": "templates", "mode": "all"},
            {"operation": "set_group", "group": "modes", "mode": "both"},
            {"operation": "set_default", "group": "schedules", "subsection": "presets"},
            {"operation": "introduction", "action": "reset"},
            {"operation": "introduction", "action": "offer", "pinned": True},
            {"view": "settings", "pinned": True},
        )
        for update in invalid_updates:
            with self.subTest(update=update):
                rejected = await self.request(hass, HUMAN_A, UPDATE_NAVIGATION, **update)
                rejected.send_error.assert_called_once()
                rejected.send_result.assert_not_called()
        rejected = await self.request(hass, HUMAN_A, GET_NAVIGATION, user_id=HUMAN_B.id)
        rejected.send_error.assert_called_once()
        rejected.send_result.assert_not_called()
        for user in (HUMAN_A, HUMAN_B):
            self.assertEqual(await self.success(hass, user), navigation_state("ineligible"))

    async def test_migration_snapshots_eligibility_before_any_panel_access(self):
        hass = self.home(config=saved_configuration(zones={}))
        await self.migrate(hass)
        restarted = self.home(users=(HUMAN_A, HUMAN_B, SYSTEM, NEW_HUMAN))
        await self.migrate(restarted, minor=2)

        for user, introduction in ((HUMAN_A, "pending"), (HUMAN_B, "pending"),
                                   (SYSTEM, "ineligible"), (NEW_HUMAN, "ineligible")):
            with self.subTest(user=user.id):
                self.assertEqual(await self.success(restarted, user), navigation_state(introduction))
        restarted.auth.async_get_users.assert_not_awaited()

    async def test_migration_seeds_from_configuration_when_that_account_first_uses_navigation(self):
        configuration = saved_configuration(
            profiles=[{"key": "away", "name": "Away", "zones": {ROOM: {"behavior": "pause", "action": "keep"}}}],
            modes=[{"key": "travel", "name": "Travel", "profile_ids": ["away"]}],
            templates=[{"key": "regular", "name": "Regular", "blocks": [
                {"slot_id": "slot-a", "start": "06:00", "action": "turn_off"},
            ]}],
        )
        hass = self.home(config=configuration)
        await self.migrate(hass)
        configuration["zones"][ROOM]["preconditioning"].update(
            enabled=True, room_sensor_assist_enabled=True,
            room_temperature_entity_id="sensor.study_temperature",
        )
        configuration["block_presets"] = [
            {"key": "cool", "name": "Cool", "config": {"action": "set_temperature", "temperature": 24}},
        ]
        unpublished = deepcopy(configuration)
        unpublished["planned_return"].update(enabled=True, occupancy_entity_ids=["zone.home"])
        hass.data["velair"][ENTRY_ID]["storage"].data = unpublished

        before_navigation = deepcopy(configuration)
        first = await self.success(hass, HUMAN_A, UPDATE_NAVIGATION,
                                   operation="pin", view="settings", pinned=True)
        self.assertEqual(set(first["pinned_views"]), {"modes", "preconditioning", "sensors", "settings"})
        self.assertEqual(first["groups"], navigation_state("pending", schedules="both", templates="both")["groups"])
        self.assertEqual(first["introduction"], "pending")
        second = await self.success(hass, HUMAN_B)
        self.assertEqual(set(second["pinned_views"]), {"modes", "preconditioning", "sensors"})
        self.assertEqual(configuration, before_navigation)

        configuration["planned_return"] = unpublished["planned_return"]
        self.assertEqual(await self.success(hass, HUMAN_A), first)
        for view in first["pinned_views"]:
            await self.success(hass, HUMAN_A, UPDATE_NAVIGATION, operation="pin", view=view, pinned=False)
        await self.success(hass, HUMAN_A, UPDATE_NAVIGATION,
                           operation="set_group", group="schedules", mode="none")
        await self.success(hass, HUMAN_A, UPDATE_NAVIGATION,
                           operation="set_group", group="templates", mode="none")
        restarted = self.home(config=configuration)
        self.assertEqual(await self.success(restarted, HUMAN_A), navigation_state("pending", schedules="none"))
        self.assertEqual(await self.success(restarted, HUMAN_B), second)

    async def test_fresh_installation_uses_base_shortcuts_and_isolates_accounts_and_installations(self):
        configuration = saved_configuration(
            block_presets=[{"key": "off", "name": "Off", "config": {"action": "turn_off"}}],
        )
        first_installation = self.home(config=configuration)
        await self.migrate(first_installation, minor=2)
        self.assertEqual(await self.success(first_installation, HUMAN_A), navigation_state("ineligible"))
        for _ in range(2):
            self.assertEqual(await self.success(first_installation, HUMAN_A, UPDATE_NAVIGATION,
                                                operation="pin", view="comfort", pinned=True),
                             navigation_state("ineligible", pins=("comfort",)))
        returned_client = SimpleNamespace(**vars(HUMAN_A))
        self.assertEqual(await self.success(self.home(), returned_client),
                         navigation_state("ineligible", pins=("comfort",)))
        self.assertEqual(await self.success(first_installation, HUMAN_B), navigation_state("ineligible"))
        self.assertEqual(await self.success(self.home(entry_id="another-installation"), HUMAN_A),
                         navigation_state("ineligible"))
        self.assertEqual(await self.intro(first_installation, HUMAN_A, "offer"),
                         navigation_state("ineligible", pins=("comfort",)))

    async def test_one_library_seeds_only_its_shortcut_and_sensor_needs_assist_and_reference(self):
        template = {"key": "regular", "name": "Regular", "blocks": [
            {"slot_id": "slot-a", "start": "06:00", "action": "turn_off"},
        ]}
        preset = {"key": "off", "name": "Off", "config": {"action": "turn_off"}}
        for expected_mode, configuration_fields, preconditioning in (
            ("first", {"templates": [template]}, {"room_sensor_assist_enabled": True}),
            ("second", {"block_presets": [preset]}, {"room_temperature_entity_id": "sensor.study"}),
        ):
            with self.subTest(template_group=expected_mode):
                entry_id = f"legacy-{expected_mode}"
                configuration = saved_configuration(
                    zones={ROOM: {"preconditioning": preconditioning}}, **configuration_fields,
                )
                hass = self.home(entry_id=entry_id, config=configuration)
                await self.migrate(hass, entry_id=entry_id)
                self.assertEqual(await self.success(hass, HUMAN_A),
                                 navigation_state("pending", templates=expected_mode))

    async def test_room_assist_calendars_seed_sensors_only_with_an_enabled_external_reference(self):
        native_period = {"weekdays": ["monday"], "start": "07:30", "end": "10:00", "source": None}
        sensor_period = {**native_period, "source": "sensor.study_temperature"}
        for name, enabled, default_source, period, expected_pins in (
            ("native", True, None, native_period, ()),
            ("default", True, "sensor.study_temperature", native_period, ("sensors",)),
            ("period", True, None, sensor_period, ("sensors",)),
            ("disabled", False, None, sensor_period, ()),
        ):
            with self.subTest(calendar=name):
                entry_id = f"legacy-sensor-{name}"
                configuration = saved_configuration(zones={ROOM: {"preconditioning": {
                    "room_sensor_assist_enabled": True,
                    "room_sensor_schedule": {"enabled": enabled, "default_source": default_source,
                                             "periods": [period]},
                }}})
                hass = self.home(entry_id=entry_id, config=configuration)
                await self.migrate(hass, entry_id=entry_id)
                self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending", pins=expected_pins))

    async def test_sample_templates_seed_a_shortcut_only_after_edit_or_use(self):
        for use, expected_mode in (("unchanged", "none"), ("edited", "first"), ("linked", "first")):
            with self.subTest(sample=use):
                entry_id = f"legacy-samples-{use}"
                configuration = helpers.normalize_schedule_data(None, [ROOM])
                sample = configuration["templates"][0]
                if use == "edited":
                    sample["name"] = "My renamed day"
                elif use == "linked":
                    configuration["zones"][ROOM]["template_links"] = {
                        "monday": {"template_key": sample["key"], "bindings": {}, "mode": "hours"},
                    }
                hass = self.home(entry_id=entry_id, config=configuration)
                await self.migrate(hass, entry_id=entry_id)
                self.assertEqual(await self.success(hass, HUMAN_A),
                                 navigation_state("pending", templates=expected_mode))

    async def test_fahrenheit_samples_seed_a_shortcut_only_after_edit(self):
        initial_storage = make_storage("°F")
        configuration = await initial_storage.async_load([ROOM])
        hass = self.home(config=configuration, unit="°F")
        await self.migrate(hass)
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending"))
        configuration["templates"][0]["name"] = "My renamed day"
        self.assertEqual(await self.success(hass, HUMAN_B), navigation_state("pending", templates="first"))
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending"))

    async def test_saved_room_groups_supply_and_enabled_return_seed_separate_shortcuts(self):
        group_id = "group.study"
        configuration = saved_configuration(
            climates=[ROOM, "climate.study_backup"],
            room_groups={group_id: {
                "id": group_id, "name": "Study", "members": [ROOM, "climate.study_backup"],
                "temperature_entity_id": ROOM, "delivery_mode": "all",
            }},
            settings={"shared_demand_groups": [{
                "id": "chiller", "name": "Chiller", "enabled": False,
                "switch_entity_id": "switch.chiller", "direction": "cool", "zones": {group_id: {}},
            }]},
            planned_return={"enabled": True, "occupancy_entity_ids": ["zone.home"],
                            "weekly": {"monday": "17:15"}},
        )
        hass = self.home(config=configuration)
        await self.migrate(hass)
        result = await self.success(hass, HUMAN_A)
        self.assertEqual(set(result["pinned_views"]), {"room-groups", "supply-control", "planned-return"})
        self.assertEqual(result["groups"], navigation_state("pending")["groups"])

    async def test_group_modes_and_defaults_are_independent_and_survive_restart(self):
        hass = self.home()
        for group, default in (("schedules", "profiles"), ("templates", "presets")):
            for mode in ("both", "first", "second", "none", "both"):
                with self.subTest(group=group, mode=mode):
                    before = await self.success(hass, HUMAN_A)
                    after = await self.success(hass, HUMAN_A, UPDATE_NAVIGATION,
                                               operation="set_group", group=group, mode=mode)
                    before["groups"][group]["mode"] = mode
                    if mode == "none":
                        before["tab_order"].remove(group)
                    elif group not in before["tab_order"]:
                        before["tab_order"].append(group)
                    before["more_shortcuts"] = navigation_state(
                        "ineligible",
                        pins=before["pinned_views"],
                        schedules=before["groups"]["schedules"]["mode"],
                        templates=before["groups"]["templates"]["mode"],
                    )["more_shortcuts"]
                    self.assertEqual(after, before)
            result = await self.success(hass, HUMAN_A, UPDATE_NAVIGATION,
                                        operation="set_default", group=group, subsection=default)
            self.assertEqual(result["groups"][group], {"mode": "both", "default_subsection": default})
        self.assertEqual(await self.success(self.home(), HUMAN_A), navigation_state(
            "ineligible", schedules="both", templates="both", schedule_default="profiles", template_default="presets",
        ))

    async def test_one_offer_wins_while_storage_write_is_in_flight(self):
        hass = self.home()
        await self.migrate(hass)
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending"))
        started = asyncio.Event()
        release = asyncio.Event()
        self.disk.write_barrier = (started, release)
        offers = [asyncio.create_task(self.intro(hass, HUMAN_A, "offer"))]
        try:
            await asyncio.wait_for(started.wait(), 5)
            offers.append(asyncio.create_task(self.intro(hass, HUMAN_A, "offer")))
            await asyncio.sleep(0)
        finally:
            release.set()
            self.disk.write_barrier = None
            outcomes = await asyncio.gather(*offers)
        self.assertCountEqual([state["show_intro"] for state in outcomes], [True, False])
        self.assertEqual([state["introduction"] for state in outcomes], ["deferred", "deferred"])
        restarted = self.home()
        self.assertEqual(await self.success(restarted, HUMAN_A), navigation_state("deferred"))
        self.assertEqual(await self.intro(restarted, HUMAN_A, "offer"), navigation_state("deferred"))
        self.assertEqual(await self.success(restarted, HUMAN_B), navigation_state("pending"))

    async def test_unpersisted_offer_is_reported_as_an_error_and_can_be_retried(self):
        hass = self.home()
        await self.migrate(hass)
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending"))

        self.disk.drop_write = True
        with self.assertLogs(api.__name__, level="ERROR"):
            failed = await self.request(hass, HUMAN_A, UPDATE_NAVIGATION,
                                        operation="introduction", action="offer")
        failed.send_error.assert_called_once()
        failed.send_result.assert_not_called()
        self.assertEqual(await self.success(hass, HUMAN_A), navigation_state("pending"))
        self.disk.drop_write = False

        self.assertEqual(await self.intro(hass, HUMAN_A, "offer"),
                         navigation_state("deferred", show_intro=True))
        self.assertEqual(await self.success(self.home(), HUMAN_A), navigation_state("deferred"))

    async def test_terminal_introduction_resists_replay_and_opposite_action(self):
        hass = self.home()
        await self.migrate(hass)
        for user, action, opposite, terminal in (
            (HUMAN_A, "complete", "suppress", "completed"),
            (HUMAN_B, "suppress", "complete", "suppressed"),
        ):
            with self.subTest(action=action):
                self.assertEqual(await self.intro(hass, user, action), navigation_state("pending"))
                self.assertEqual(await self.intro(hass, user, "offer"),
                                 navigation_state("deferred", show_intro=True))
                self.assertEqual(await self.intro(hass, user, action), navigation_state(terminal))
                hass = self.home()
                for replay in (action, opposite, "offer"):
                    self.assertEqual(await self.intro(hass, user, replay), navigation_state(terminal))
