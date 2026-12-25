"""Profile chooser visibility persists independently from climate execution."""
from __future__ import annotations

import asyncio
from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import AsyncMock, Mock

from .helpers import NOW, normalize_schedule_data
from .test_library_order import PHYSICAL, make_scheduler, runtime_for, sample_data
from custom_components.velair import api
from custom_components.velair.models import (
    normalize_climate_profiles, serialize_schedule_data, validate_climate_profiles,
)
from custom_components.velair.scheduler import _PreconditioningSession, _RoomSensorAssistState


FIELD = "show_in_active_setup"


class ProfileVisibilityModelTest(unittest.TestCase):
    def test_legacy_and_invalid_stored_values_default_visible(self):
        legacy = {"key": "legacy", "name": "Legacy", "zones": {}}
        self.assertTrue(normalize_climate_profiles([legacy], [])[0][FIELD])
        for value in (None, 0, 1, "false", "true", [], {}):
            with self.subTest(value=value):
                self.assertTrue(normalize_climate_profiles([{**legacy, FIELD: value}], [])[0][FIELD])
        self.assertFalse(normalize_climate_profiles([{**legacy, FIELD: False}], [])[0][FIELD])

    def test_strict_input_accepts_only_boolean_visibility(self):
        profile = {"key": "p", "name": "Profile", "zones": {}}
        self.assertTrue(validate_climate_profiles([profile], [])[0][FIELD])
        for visible in (False, True):
            self.assertIs(validate_climate_profiles([{**profile, FIELD: visible}], [])[0][FIELD], visible)
        for invalid in (None, 0, 1, "false", [], {}):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "must be a boolean"):
                validate_climate_profiles([{**profile, FIELD: invalid}], [])

    def test_storage_and_portable_roundtrip_keep_hidden_profiles_in_inventory(self):
        data = sample_data()
        data["profiles"][0][FIELD] = False
        stored = serialize_schedule_data(data)
        restored = normalize_schedule_data(stored, PHYSICAL)
        self.assertFalse(restored["profiles"][0][FIELD])
        self.assertEqual(len(data["profiles"]), len(restored["profiles"]))
        scheduler, _data, _manager, _save = make_scheduler(data)
        runtime = runtime_for(scheduler, data)
        payload = api._build_export_payload(runtime, ["profiles"])
        self.assertFalse(payload["sections"]["profiles"][0][FIELD])
        imported = api._build_import_data(runtime, payload, ["profiles"])
        self.assertFalse(imported["profiles"][0][FIELD])
        self.assertEqual([p["key"] for p in data["profiles"]], [p["key"] for p in imported["profiles"]])
        for profile in payload["sections"]["profiles"]:
            profile.pop(FIELD, None)
        legacy = api._build_import_data(runtime, payload, ["profiles"])
        self.assertTrue(all(profile[FIELD] for profile in legacy["profiles"]))


class ProfileVisibilitySchedulerTest(unittest.IsolatedAsyncioTestCase):
    async def test_ui_visibility_only_save_preserves_base_exception_runtime_and_timers(self):
        for target in ("a", "c"):
            for direction in ("heat", "cool"):
                with self.subTest(target=target, direction=direction):
                    scheduler, data, manager, save = make_scheduler()
                    await scheduler.async_apply_profiles(["c"])
                    manager.calls.clear()
                    save.reset_mock()
                    entity = PHYSICAL[0]
                    data["zones"][entity]["override"] = {
                        "type": "boost", "temperature": 23, "previous_state": {},
                        "until": (NOW + timedelta(hours=1)).isoformat(),
                    }
                    before_selection = deepcopy(scheduler.profile_selection)
                    before_zones = deepcopy(data["zones"])
                    # The existing metadata path materializes implicit layout defaults.
                    for zone in before_zones.values():
                        zone.setdefault("day_layout_key", "individual")
                    session = _PreconditioningSession(
                        entity_id=entity, direction=direction, started_at=NOW,
                        target_when=NOW + timedelta(minutes=30), weekday="tuesday", start="17:00",
                        target_temperature=21, target_kind="scalar", target_boundary="temperature",
                        start_temperature=18, hvac_mode=direction, startup_minutes=0, outdoor_temp_start=None,
                    )
                    assist = _RoomSensorAssistState(
                        entity_id=entity, target_temperature=21, applied_temperature=22,
                        applied_offset=1, direction=direction, hvac_mode=direction,
                        room_temperature_entity_id="sensor.room", weekday="tuesday", start="17:00",
                    )
                    scheduler._preconditioning_sessions[entity] = session
                    scheduler._room_sensor_assist_states[entity] = assist
                    timer = scheduler._unsub_timer = Mock()
                    scheduler.async_schedule_next_event = Mock()
                    scheduler._async_apply_profile_transition = AsyncMock()
                    scheduler._planned_return.cancel = AsyncMock()
                    scheduler._async_finalize_schedule_mutation = AsyncMock()
                    scheduler._async_write_state = Mock()
                    revision = data["configuration_revision"]
                    profile = deepcopy(next(p for p in data["profiles"] if p["key"] == target))
                    profile[FIELD] = False
                    for zone in profile["zones"].values():
                        if zone["behavior"] == "schedule":
                            self.assertNotIn("template_links", zone)
                            # climateProfileInput sends this even for old unlinked zones.
                            zone["template_links"] = {}
                    await scheduler.async_set_profile(profile, expected_revision=revision)
                    self.assertFalse(next(p for p in scheduler.get_profiles() if p["key"] == target)[FIELD])
                    self.assertEqual(revision + 1, data["configuration_revision"])
                    self.assertEqual(before_selection, scheduler.profile_selection)
                    self.assertEqual(before_zones, data["zones"])
                    self.assertIs(scheduler._preconditioning_sessions[entity], session)
                    self.assertIs(scheduler._room_sensor_assist_states[entity], assist)
                    timer.assert_not_called()
                    scheduler.async_schedule_next_event.assert_not_called()
                    scheduler._async_apply_profile_transition.assert_not_awaited()
                    scheduler._async_finalize_schedule_mutation.assert_not_awaited()
                    scheduler._planned_return.cancel.assert_not_awaited()
                    scheduler._async_write_state.assert_called_once()
                    save.assert_awaited_once()
                    self.assertEqual([], manager.calls)
                    stored = next(p for p in data["profiles"] if p["key"] == target)
                    self.assertTrue(all("template_links" not in zone for zone in stored["zones"].values()))

    async def test_visibility_and_day_layout_metadata_save_together_without_execution(self):
        scheduler, data, manager, save = make_scheduler()
        profile = deepcopy(data["profiles"][0])
        profile[FIELD] = False
        profile["zones"][PHYSICAL[0]]["day_layout_key"] = "all"
        scheduler.async_schedule_next_event = Mock()
        scheduler._async_apply_profile_transition = AsyncMock()
        await scheduler.async_set_profile(profile, expected_revision=0)
        self.assertFalse(data["profiles"][0][FIELD])
        self.assertEqual("all", data["profiles"][0]["zones"][PHYSICAL[0]]["day_layout_key"])
        scheduler._async_apply_profile_transition.assert_not_awaited()
        scheduler.async_schedule_next_event.assert_not_called()
        self.assertEqual([], manager.calls)
        save.assert_awaited_once()

    async def test_old_client_omission_preserves_hidden_value_and_explicit_true_restores_it(self):
        scheduler, data, manager, save = make_scheduler()
        profile = deepcopy(data["profiles"][0])
        profile[FIELD] = False
        await scheduler.async_set_profile(profile, expected_revision=0)
        legacy = deepcopy(data["profiles"][0])
        legacy.pop(FIELD)
        for zone in legacy["zones"].values():
            if zone["behavior"] == "schedule":
                zone["template_links"] = {}
        save.reset_mock()
        manager.calls.clear()
        scheduler._async_apply_profile_transition = AsyncMock()
        await scheduler.async_set_profile(legacy, expected_revision=1)
        self.assertFalse(data["profiles"][0][FIELD])
        self.assertEqual(1, data["configuration_revision"])
        save.assert_not_awaited()
        self.assertEqual([], manager.calls)
        scheduler._async_apply_profile_transition.assert_not_awaited()
        self.assertNotIn("template_links", data["profiles"][0]["zones"][PHYSICAL[0]])
        profile = deepcopy(data["profiles"][0])
        profile[FIELD] = True
        await scheduler.async_set_profile(profile, expected_revision=1)
        self.assertTrue(data["profiles"][0][FIELD])
        self.assertEqual(2, data["configuration_revision"])
        self.assertEqual([], manager.calls)

    async def test_resource_commit_treats_empty_and_absent_template_links_equally(self):
        scheduler, data, manager, save = make_scheduler()
        candidate = deepcopy(data)
        candidate["profiles"][0][FIELD] = False
        candidate["profiles"][0]["zones"][PHYSICAL[0]]["template_links"] = {}
        candidate["zones"][PHYSICAL[0]]["template_links"] = {}
        scheduler.async_schedule_next_event = Mock()
        scheduler._async_finalize_schedule_mutation = AsyncMock()
        await scheduler._async_commit_configuration(candidate, expected_revision=0)
        self.assertFalse(data["profiles"][0][FIELD])
        self.assertEqual(1, data["configuration_revision"])
        scheduler.async_schedule_next_event.assert_not_called()
        scheduler._async_finalize_schedule_mutation.assert_not_awaited()
        save.assert_awaited_once()
        self.assertEqual([], manager.calls)

    async def test_nonempty_template_links_are_saved_as_execution_changes(self):
        links = {"monday": {"template_key": "t1", "mode": "full"}}
        for removing in (False, True):
            with self.subTest(removing=removing):
                initial = sample_data()
                if removing:
                    initial["profiles"][0]["zones"][PHYSICAL[0]]["template_links"] = deepcopy(links)
                scheduler, data, _manager, save = make_scheduler(initial)
                profile = deepcopy(data["profiles"][0])
                next_links = {} if removing else links
                profile["zones"][PHYSICAL[0]]["template_links"] = deepcopy(next_links)
                scheduler._async_apply_profile_transition = AsyncMock(wraps=scheduler._async_apply_profile_transition)
                await scheduler.async_set_profile(profile, expected_revision=0)
                self.assertEqual(next_links, data["profiles"][0]["zones"][PHYSICAL[0]]["template_links"])
                self.assertEqual(1, data["configuration_revision"])
                scheduler._async_apply_profile_transition.assert_awaited_once()
                save.assert_awaited_once()

    async def test_invalid_visibility_and_stale_revision_cannot_write(self):
        scheduler, data, manager, save = make_scheduler()
        original = deepcopy(data)
        for value in (None, 0, 1, "false", [], {}):
            profile = deepcopy(data["profiles"][0])
            profile[FIELD] = value
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "must be a boolean"):
                await scheduler.async_set_profile(profile, expected_revision=0)
        profile = deepcopy(data["profiles"][0])
        profile[FIELD] = False
        with self.assertRaisesRegex(ValueError, "Configuration changed"):
            await scheduler.async_set_profile(profile, expected_revision=99)
        self.assertEqual(original, data)
        save.assert_not_awaited()
        self.assertEqual([], manager.calls)

    async def test_visibility_save_failure_rolls_back_configuration_but_keeps_runtime_changes(self):
        started, release = asyncio.Event(), asyncio.Event()

        async def fail_save():
            started.set()
            await release.wait()
            raise RuntimeError("storage unavailable")

        scheduler, data, manager, _save = make_scheduler(save=fail_save)
        scheduler._async_write_state = Mock()
        profile = deepcopy(data["profiles"][0])
        profile[FIELD] = False
        task = asyncio.create_task(scheduler.async_set_profile(profile, expected_revision=0))
        await started.wait()
        self.assertTrue(scheduler.get_published_configuration()["profiles"][0][FIELD])
        self.assertEqual(0, scheduler.get_published_configuration()["configuration_revision"])
        data["zones"][PHYSICAL[0]]["enabled"] = False
        release.set()
        with self.assertRaisesRegex(RuntimeError, "storage unavailable"):
            await task
        self.assertTrue(data["profiles"][0][FIELD])
        self.assertEqual(0, data["configuration_revision"])
        self.assertFalse(data["zones"][PHYSICAL[0]]["enabled"])
        self.assertEqual([], manager.calls)
        scheduler._async_write_state.assert_not_called()

    async def test_hidden_profiles_remain_selectable_by_automation_and_mode(self):
        scheduler, data, _manager, _save = make_scheduler()
        profile = deepcopy(data["profiles"][2])
        profile[FIELD] = False
        await scheduler.async_set_profile(profile, expected_revision=0)
        await scheduler.async_apply_profiles(["c"])
        self.assertEqual("c", scheduler.effective_zone_profiles[PHYSICAL[2]])
        await scheduler.async_set_velair_mode({"key": "hidden-mode", "name": "Hidden mode", "profile_ids": ["c"]})
        await scheduler.async_select_velair_mode("hidden-mode")
        self.assertEqual(["c"], scheduler.active_profile_ids)
        self.assertFalse(next(p for p in scheduler.get_profiles() if p["key"] == "c")[FIELD])
