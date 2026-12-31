"""Regression tests for the validation boundary of each schedule editor."""
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeClimateManager, VelairScheduler, normalize_schedule_data
from .test_profiles import _available_hass, _profile
from custom_components.velair.models import WEEKDAYS


ROOM = "climate.salon"
OTHER = "climate.office"


def preset(key, target):
    return {"key": key, "name": key.title(), "config": {
        "action": "set_temperature", "temperature": target, "hvac_mode": "heat",
    }}


class ScheduleValidationScopeTest(unittest.IsolatedAsyncioTestCase):
    def setup_scheduler(self, **config):
        self.data = normalize_schedule_data(config, [ROOM, OTHER])
        self.climate = FakeClimateManager()
        self.climate.limits = {ROOM: (16, 31), OTHER: (18, 26)}
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(
            _available_hass(ROOM, OTHER), self.data, self.climate, self.save,
        )
        self.addAsyncCleanup(self.scheduler.async_stop)

    async def test_inactive_profile_checks_its_own_targets_once_and_preserves_siblings(self):
        profiles = []
        for n in range(20):
            profile = _profile(key=f"p{n}")
            profile["name"] = f"Profile {n}"
            for day in WEEKDAYS:
                profile["zones"][ROOM]["schedule"][day] = [
                    {"start": f"{hr:02d}:00", "temperature": 18, "hvac_mode": "heat"}
                    for hr in range(1, 24, 4)
                ]
            profiles.append(profile)
        profiles[1]["zones"][ROOM]["schedule"]["monday"][0]["temperature"] = 20.25
        for profile in profiles[:2]:
            for day in ("saturday", "sunday"):
                profile["zones"][ROOM]["schedule"][day][0]["temperature"] = 14
        self.setup_scheduler(profiles=profiles)
        untouched = deepcopy(self.data["profiles"][1:])
        repaired = deepcopy(self.data["profiles"][0])
        for day in ("saturday", "sunday"):
            repaired["zones"][ROOM]["schedule"][day][0]["temperature"] = 16
        check = self.scheduler.ensure_temperature_in_limits
        with patch.object(self.scheduler, "ensure_temperature_in_limits", wraps=check) as limits:
            await self.scheduler.async_set_profile(repaired, expected_revision=0)
        self.assertEqual(limits.call_count, 42)
        self.assertEqual(self.data["profiles"][1:], untouched)
        self.save.assert_awaited_once()
        self.assertEqual(self.climate.calls, [])

    async def test_one_preset_at_a_time_even_on_the_same_day(self):
        self.setup_scheduler(
            zones={ROOM: {"schedule": {"monday": [
                {"start": "08:00", "preset_key": "morning"},
                {"start": "11:00", "preset_key": "noon"},
            ]}}},
            block_presets=[preset("morning", 14), preset("noon", 32)],
        )
        for revision, key in enumerate(("morning", "noon")):
            await self.scheduler.async_set_block_preset(
                key.title(), preset(key, 21)["config"], key, expected_revision=revision,
            )
        self.assertEqual(self.save.await_count, 2)
        self.assertEqual([p["config"]["temperature"] for p in self.data["block_presets"]], [21, 21])

    async def test_template_preview_catches_unselected_zone_in_same_profile(self):
        profile = _profile()
        profile["zones"][OTHER] = _profile(temperature=17)["zones"][ROOM]
        self.setup_scheduler(profiles=[profile], templates=[{
            "key": "workday", "name": "Workday", "blocks": [
                {"slot_id": "start", "start": "07:00", "action": "turn_off"},
            ],
        }])
        request = dict(
            template_key="workday", source="profile", profile_key="away", mode="copy",
            day_layout_key="weekdays_weekend", expected_revision=0,
            groups=[{"entity_id": ROOM, "weekdays": list(WEEKDAYS[:5])}],
        )
        preview = self.scheduler.preview_template_application(**request)
        self.assertFalse(preview["can_apply"])
        self.assertEqual(preview["errors"][0]["entity_id"], OTHER)
        with self.assertRaises(ValueError):
            await self.scheduler.async_apply_template_application(**request)
        self.save.assert_not_awaited()

    async def test_unrelated_linked_mode_does_not_block_active_profile_repair(self):
        self.setup_scheduler(
            profiles=[_profile(temperature=14)], **{"global": {"active_profile_ids": ["away"]}},
            zones={OTHER: {"schedule": {"monday": [{"start": "08:00", "preset_key": "warm"}]}}},
            block_presets=[preset("warm", 20)],
        )
        self.climate.hvac_modes[OTHER] = ["off", "cool"]
        await self.scheduler.async_set_profile(_profile(temperature=19), expected_revision=0)
        self.save.assert_awaited_once()
        self.assertFalse(any(call[1] == OTHER for call in self.climate.calls))
