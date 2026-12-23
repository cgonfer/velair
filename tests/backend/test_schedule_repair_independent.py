"""Repair saved schedules after a thermostat narrows its temperature range."""

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, VelairScheduler, normalize_schedule_data, scheduler_module
from .test_scheduler_startup_capabilities import _StartupHass
from custom_components.velair import api
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.execution import ExecutionAuthority


ROOM = "climate.room"
OTHER = "climate.other"


def target(value, mode="heat"):
    return {"start": "08:00", "temperature": value, "hvac_mode": mode}


def profile(key, schedule, entity=ROOM):
    return {
        "key": key, "name": key.title(),
        "zones": {entity: {"behavior": "schedule", "schedule": schedule}},
    }


class ScheduleRepairTest(unittest.IsolatedAsyncioTestCase):
    def setup_schedule(self, default, profiles=(), *, presets=(), active=None, unavailable=False,
                       real_manager=False, templates=(), links=None):
        self.data = normalize_schedule_data({
            "zones": {ROOM: {"schedule": default, "template_links": links or {}}, OTHER: {"schedule": {}}},
            "global": {"active_profile_ids": [active] if active else []},
            "profiles": list(profiles),
            "block_presets": list(presets),
            "templates": list(templates),
        }, [ROOM, OTHER])
        self.hass = _StartupHass()
        self.climate = FakeClimateManager()
        for entity, limits in ((ROOM, (16, 26)), (OTHER, (18, 24))):
            self.climate.limits[entity] = limits
            self.climate.temperature_range_support[entity] = True
            self.climate.hvac_modes[entity] = ["off", "heat", "cool", "heat_cool"]
            self.hass.states[entity] = SimpleNamespace(
                state="heat",
                attributes={
                    "min_temp": limits[0], "max_temp": limits[1],
                    "current_temperature": 20, "supported_features": 3,
                    "hvac_modes": self.climate.hvac_modes[entity],
                },
            )
        if unavailable:
            self.hass.states[ROOM] = SimpleNamespace(state="unavailable", attributes={})
        if real_manager:
            self.climate = ClimateManager(self.hass)
        self.writes = []

        async def save():
            self.writes.append(deepcopy(self.data))

        self.scheduler = VelairScheduler(self.hass, self.data, self.climate, save)
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.runtime = {
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(data=self.data, _climate_entities=[ROOM, OTHER]),
            "entry": SimpleNamespace(data={}, options={}),
            "climate_manager": self.climate,
        }

    def issues(self):
        return api._build_schedule_response(self.runtime)["schedule_issues"]

    async def test_repair_in_stages_while_tuesdays_current_target_is_still_invalid(self):
        self.setup_schedule(
            {"monday": [target(13)], "tuesday": [target(14)], "wednesday": [target(15)]},
            [profile("winter", {"tuesday": [target(12)]}),
             profile("summer", {"tuesday": [target(30, "cool")]})],
        )
        before = deepcopy(self.data)
        repaired = deepcopy(before["profiles"][0])
        repaired["zones"][ROOM]["schedule"]["tuesday"] = [target(16)]
        await self.scheduler.async_set_profile(repaired, expected_revision=0)
        self.assertEqual(self.writes[-1]["zones"], before["zones"])
        await self.scheduler.async_set_schedule_days(
            ROOM, ["monday", "wednesday"], [target(26, "cool")], expected_revision=1,
        )

        self.assertEqual(len(self.writes), 2)
        saved = normalize_schedule_data(self.writes[-1], [ROOM, OTHER])
        self.assertEqual(saved["configuration_revision"], 2)
        self.assertEqual(saved["settings"], before["settings"])
        self.assertEqual(saved["zones"][OTHER], before["zones"][OTHER])
        self.assertEqual(saved["profiles"][1], before["profiles"][1])
        self.assertEqual(saved["profiles"][0]["zones"][ROOM]["schedule"]["tuesday"][0]["temperature"], 16)
        week = saved["zones"][ROOM]["schedule"]
        for day in ("monday", "wednesday"):
            self.assertEqual(week[day][0]["temperature"], 26)
            self.assertEqual(week[day][0]["hvac_mode"], "cool")
        self.assertEqual(week["tuesday"], before["zones"][ROOM]["schedule"]["tuesday"])
        self.assertEqual(self.climate.calls, [])
        self.assertCountEqual(
            [(item.get("profile_key"), item["weekday"], item["value"]) for item in self.issues()],
            [(None, "tuesday", 14), ("summer", "tuesday", 30)],
        )

    async def test_preview_selected_day_is_independent_and_does_not_change_findings(self):
        self.setup_schedule({"monday": [target(12)], "tuesday": [target(13)]})
        preview = self.scheduler.preview_daily_schedule(ROOM, "monday", [target(20)])
        self.assertEqual(preview["blocks"][0]["temperature"], 20)
        with self.assertRaises(ValueError):
            self.scheduler.preview_daily_schedule(ROOM, "friday", [target(28, "cool")])
        self.assertCountEqual([issue["value"] for issue in self.issues()], [12, 13])
        self.assertEqual(self.writes, [])

    async def test_unchanged_invalid_day_is_still_part_of_the_requested_scope(self):
        self.setup_schedule({"monday": [target(14)]})
        before = deepcopy(self.data)
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_schedule_days(ROOM, ["monday"], [target(14)], expected_revision=0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.writes, [])

    async def test_entire_submitted_profile_must_be_valid(self):
        self.setup_schedule({}, [profile("winter", {"monday": [target(14)], "friday": [target(15)]})])
        before = deepcopy(self.data)
        edit = deepcopy(before["profiles"][0])
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_profile(edit, expected_revision=0)
        edit["zones"][ROOM]["schedule"]["friday"] = [target(21)]
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_profile(edit, expected_revision=0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.writes, [])

    async def test_invalid_activation_and_import_rejected(self):
        self.setup_schedule({}, [profile("summer", {"sunday": [target(28, "cool")]})])
        before = deepcopy(self.data)
        with self.assertRaisesRegex(ValueError, "between"):
            await self.scheduler.async_activate_profile("summer")
        export = {"format": api.EXPORT_FORMAT, "model_version": api.EXPORT_MODEL_VERSION,
                  "sections": {"profiles": before["profiles"]}}
        with self.assertRaisesRegex(ValueError, "between"):
            api._build_import_data(self.runtime, export, ["profiles"])
        self.assertEqual(self.data, before)
        self.assertEqual(self.writes, [])
        self.assertEqual(self.climate.calls, [])

    async def test_edited_day_must_not_reveal_an_invalid_previous_target(self):
        # The scheduler clock is Tuesday evening. Removing the current block
        # would make Monday's legacy setpoint the new target.
        self.setup_schedule({"monday": [target(13)], "tuesday": [target(20)]})
        before = deepcopy(self.data)
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_daily_schedule(ROOM, "tuesday", [], expected_revision=0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])
        self.assertEqual(self.writes, [])

    async def test_invalid_and_unmanaged_grouped_edits_are_atomic(self):
        self.setup_schedule({"monday": [target(14)], "tuesday": [target(20)]})
        before = deepcopy(self.data)
        for entity, value in ((ROOM, 14), ("climate.unknown", 21)):
            with self.subTest(entity=entity), self.assertRaises(ValueError):
                await self.scheduler.async_set_schedule_days(
                    entity, ["monday", "tuesday"], [target(value)], expected_revision=0,
                )
            self.assertEqual(self.data, before)
            self.assertEqual(self.writes, [])
            self.assertEqual(self.climate.calls, [])

    async def test_active_profile_edit_cannot_expose_an_invalid_default(self):
        self.setup_schedule({"tuesday": [target(13)]}, [profile("home", {"tuesday": [target(21)]})],
                            active="home")
        self.assertEqual(self.scheduler.active_profile_ids, ["home"])
        before = deepcopy(self.data)
        edit = deepcopy(before["profiles"][0])
        edit["zones"][ROOM] = {"behavior": "normal"}
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_profile(edit, expected_revision=0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.writes, [])
        self.assertEqual(self.climate.calls, [])

    async def test_shared_preset_must_fit_an_inactive_narrower_consumer(self):
        use = [{"start": "06:00", "preset_key": "common"}]
        self.setup_schedule(
            {"tuesday": use}, [profile("winter", {"friday": use}, OTHER)],
            presets=[{"key": "common", "name": "Common", "config": {
                "action": "set_temperature", "temperature": 22, "hvac_mode": "heat"}}],
        )
        before = deepcopy(self.data)
        config = {"action": "set_temperature", "temperature": 25, "hvac_mode": "cool"}
        with self.assertRaisesRegex(ValueError, OTHER):
            await self.scheduler.async_set_block_preset("Common", config, "common", expected_revision=0)
        self.assertEqual(self.data, before)
        self.assertEqual(self.climate.calls, [])
        config["temperature"] = 24
        await self.scheduler.async_set_block_preset("Common", config, "common", expected_revision=0)
        self.assertEqual(self.writes[-1]["block_presets"][0]["config"]["temperature"], 24)

    async def test_repair_two_invalid_shared_presets_on_distinct_days_in_stages(self):
        presets = [
            {"key": key, "name": key.title(), "config": {
                "action": "set_temperature", "temperature": value, "hvac_mode": mode}}
            for key, value, mode in (("night", 12, "heat"), ("summer", 29, "cool"))
        ]
        self.setup_schedule({
            "monday": [{"start": "06:00", "preset_key": "night"}],
            "tuesday": [{"start": "06:00", "preset_key": "summer"}],
        }, presets=presets)
        await self.scheduler.async_set_block_preset(
            "Night", {**presets[0]["config"], "temperature": 16}, "night", expected_revision=0,
        )
        self.assertEqual([(i["preset_key"], i["weekday"]) for i in self.issues()], [("summer", "tuesday")])
        self.assertEqual(self.climate.calls, [])
        await self.scheduler.async_set_block_preset(
            "Summer", {**presets[1]["config"], "temperature": 26}, "summer", expected_revision=1,
        )
        self.assertEqual(self.issues(), [])
        self.assertEqual(len(self.writes), 2)
        self.assertEqual(self.climate.calls, [("set_temperature", ROOM, 26, True, "cool")])

    async def test_repair_first_preset_link_without_losing_a_valid_current_block(self):
        preset = {"key": "day", "name": "Day", "config": {
            "action": "set_temperature", "temperature": 20, "hvac_mode": "heat"}}
        self.setup_schedule({
            "monday": [target(11)], "tuesday": [target(21)], "friday": [target(12)],
        }, presets=[preset])
        blocks = [{"start": "08:00", "preset_key": "day"}]
        await self.scheduler.async_set_daily_schedule(ROOM, "monday", blocks, expected_revision=0)
        self.assertEqual(self.writes[-1]["zones"][ROOM]["schedule"]["monday"], blocks)
        self.assertEqual([(i["weekday"], i["value"]) for i in self.issues()], [("friday", 12)])
        self.assertEqual(self.scheduler.get_active_target_event(ROOM).temperature, 21)
        self.assertEqual(self.climate.calls, [])

    async def test_repair_same_day_presets_through_hours_bindings_independently(self):
        presets = [
            {"key": key, "name": key.title(), "config": {
                "action": "set_temperature", "temperature": value, "hvac_mode": "heat"}}
            for key, value in (("morning", 12), ("evening", 13))
        ]
        template = {"key": "hours", "name": "Hours", "blocks": [
            {"slot_id": "first", "start": "06:00", "action": "turn_off"},
            {"slot_id": "last", "start": "19:00", "action": "turn_off"},
        ]}
        bindings = {"first": {"preset_key": "morning"}, "last": {"preset_key": "evening"}}
        links = {"friday": {"template_key": "hours", "mode": "hours", "bindings": bindings}}
        self.setup_schedule({"tuesday": [target(21)]}, presets=presets, templates=[template], links=links)
        self.assertCountEqual([i["slot_id"] for i in self.issues()], ["first", "last"])
        for revision, preset in enumerate(presets):
            await self.scheduler.async_set_block_preset(
                preset["name"], {**preset["config"], "temperature": 20}, preset["key"],
                expected_revision=revision,
            )
            self.assertEqual([i["slot_id"] for i in self.issues()], ["last"] if revision == 0 else [])
            self.assertEqual(self.writes[-1]["zones"][ROOM]["template_links"]["friday"]["bindings"], bindings)
        self.assertIn(self.climate.calls, ([], [("set_temperature", ROOM, 21, True, "heat")]))

    def external_provider(self):
        self.data["zones"][ROOM]["execution"] = {"type": "external", "provider": "test"}
        authority = ExecutionAuthority(self.data)
        provider = SimpleNamespace(authority=authority, ensure_schedule_supported=Mock(),
                                   async_schedule_saved=AsyncMock())
        self.scheduler._execution_authority = authority
        self.scheduler._external_execution = provider
        return provider

    async def test_do_not_publish_a_partly_invalid_external_week(self):
        self.setup_schedule({"tuesday": [target(20)], "friday": [target(14)]})
        provider = self.external_provider()
        with self.assertRaises(ValueError):
            await self.scheduler.async_set_daily_schedule(ROOM, "sunday", [target(21)], expected_revision=0)
        provider.async_schedule_saved.assert_not_called()
        self.assertEqual(self.writes, [])
        self.assertEqual(self.climate.calls, [])

    async def test_publication_observes_new_device_bounds_after_persistence(self):
        self.setup_schedule({"tuesday": [target(20)]})
        provider = self.external_provider()
        save = self.scheduler._async_save_data

        async def save_with_capability_change():
            await save()
            self.climate.limits[ROOM] = (16, 24)
            self.hass.states[ROOM].attributes.update(max_temp=24)

        self.scheduler._async_save_data = save_with_capability_change
        await self.scheduler.async_set_daily_schedule(
            ROOM, "wednesday", [target(25, "cool")], expected_revision=0,
        )
        self.assertEqual(len(self.writes), 1)
        self.assertEqual([(i["weekday"], i["value"], i["maximum"]) for i in self.issues()],
                         [("wednesday", 25, 24)])
        provider.async_schedule_saved.assert_not_called()
        self.assertEqual(self.climate.calls, [])

    async def test_saved_range_reports_each_field_once_and_never_duplicates_inherited_days(self):
        dual = {"start": "08:00", "hvac_mode": "heat_cool", "target_temp_low": 15, "target_temp_high": 27}
        normal = {"key": "inherit", "name": "Inherit", "zones": {ROOM: {"behavior": "normal"}}}
        self.setup_schedule(
            {"tuesday": [target(28, "cool")], "sunday": [target(16)], "saturday": [target(26, "cool")]},
            [profile("absent", {"tuesday": [dual]}), normal], active="inherit",
        )
        issues = self.issues()
        self.assertCountEqual(
            [(item["source"], item.get("profile_key"), item["field"], item["value"]) for item in issues],
            [("default", None, "temperature", 28), ("profile", "absent", "target_temp_low", 15),
             ("profile", "absent", "target_temp_high", 27)],
        )
        for issue in issues:
            self.assertEqual((issue["entity_id"], issue["weekday"], issue["start"]), (ROOM, "tuesday", "08:00"))
            self.assertEqual((issue["minimum"], issue["maximum"], issue["unit"]), (16, 26, "°C"))
            self.assertEqual(issue["code"], "temperature_out_of_range")

    async def test_unavailable_thermostat_does_not_generate_issues_from_fallback_limits(self):
        self.setup_schedule({"tuesday": [target(12)]}, unavailable=True)
        self.assertEqual(self.issues(), [])

    async def test_startup_with_invalid_current_target_allows_repair_before_first_dispatch(self):
        self.setup_schedule({"tuesday": [target(12)]}, real_manager=True)
        await self.scheduler.async_start(apply_current_schedule=True)
        self.assertEqual([call for call in self.hass.calls if call[0] == "climate"], [])
        self.assertEqual([item["value"] for item in self.issues()], [12])
        await self.scheduler.async_set_daily_schedule(ROOM, "tuesday", [target(21)], expected_revision=0)
        self.assertEqual(self.issues(), [])
        self.assertEqual([data["temperature"] for domain, service, data in self.hass.calls
                          if domain == "climate" and service == "set_temperature"], [21])

    async def test_only_capability_changes_refresh_saved_schedule_issues(self):
        self.setup_schedule({}, [profile("winter", {"friday": [target(15)]})])
        self.enterContext(patch.object(scheduler_module, "async_track_state_change_event", self.hass.track_state))
        await self.scheduler.async_start()
        self.assertEqual([item["value"] for item in self.issues()], [15])
        with patch.object(self.scheduler, "_request_projection_capability_refresh",
                          wraps=self.scheduler._request_projection_capability_refresh) as refresh:
            for value in (20.1, 20.2, 20.3):
                attrs = {**self.hass.states[ROOM].attributes, "current_temperature": value}
                self.hass.publish(ROOM, SimpleNamespace(state="heat", attributes=attrs))
                await self.hass.drain()
                self.assertEqual([item["value"] for item in self.issues()], [15])
            refresh.assert_not_called()
            self.climate.limits[ROOM] = (15, 26)
            self.hass.publish(ROOM, SimpleNamespace(state="heat", attributes={**attrs, "min_temp": 15}))
            await self.hass.drain()
            self.assertEqual(self.issues(), [])
        self.assertEqual(self.climate.calls, [])
