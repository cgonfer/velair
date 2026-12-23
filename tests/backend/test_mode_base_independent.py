"""Mode identity across real Profile selection and storage transitions."""

from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock

from .helpers import FakeClimateManager, VelairScheduler, normalize_schedule_data
from .test_modes import select_module
from .test_profiles import _available_hass, _profile
from custom_components.velair.models import serialize_schedule_data


class BaseModeIdentityTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.zone = "climate.salon"
        self.load(normalize_schedule_data(None, [self.zone]))
        await self.scheduler.async_set_profile(_profile())
        # Identical Profile sets should never be enough to infer a Mode.
        for key, name in (("trip", "Trip"), ("weekend", "Weekend")):
            await self.scheduler.async_set_velair_mode(
                {"key": key, "name": name, "profile_ids": ["away"]}
            )

    def load(self, data):
        self.data = data
        self.scheduler = VelairScheduler(
            _available_hass(self.zone), data, FakeClimateManager(), AsyncMock()
        )
        self.addAsyncCleanup(self.scheduler.async_stop)
        entry = SimpleNamespace(
            entry_id="test", runtime_data=SimpleNamespace(scheduler=self.scheduler)
        )
        self.select = select_module.VelairModeSelect(entry)

    def assert_selection(self, state, key=None, name=None):
        self.assertEqual(self.select.current_option, state)
        attributes = self.select.extra_state_attributes or {}
        self.assertEqual(
            {k: v for k, v in attributes.items() if k.startswith("base_mode_")},
            {"base_mode_id": key, "base_mode_name": name} if key else {},
        )

    async def test_base_survives_default_exception_reload_and_rename_until_deleted(self):
        await self.select.async_select_option("Weekend")
        self.assert_selection("Weekend", "weekend", "Weekend")
        await self.scheduler.async_set_zone_profile(self.zone, None)
        self.assert_selection("manual", "weekend", "Weekend")

        stored = serialize_schedule_data(self.data)
        self.load(normalize_schedule_data(stored, [self.zone]))
        self.assert_selection("manual", "weekend", "Weekend")
        await self.scheduler.async_set_velair_mode(
            {"key": "weekend", "name": "Fin de semana", "profile_ids": ["away"]}
        )
        self.assertEqual(self.select.options, ["default", "manual", "Trip", "Fin de semana"])
        self.assert_selection("manual", "weekend", "Fin de semana")
        await self.scheduler.async_delete_velair_mode("weekend")
        self.assert_selection("manual")
        await self.scheduler.async_clear_profile_overrides(self.zone)
        self.assert_selection("manual")

    async def test_manual_direct_profile_and_default_clear_identity(self):
        self.assert_selection("default")
        await self.select.async_select_option("Weekend")
        await self.scheduler.async_set_zone_profile(self.zone, None)
        await self.select.async_select_option("manual")
        self.assert_selection("manual")
        self.assertEqual(self.scheduler.profile_selection["zone_profile_overrides"], {self.zone: None})
        await self.select.async_select_option("Trip")
        self.assert_selection("Trip", "trip", "Trip")
        await self.scheduler.async_activate_profile("away")
        self.assert_selection("manual")
        await self.select.async_select_option("Trip")
        await self.select.async_select_option("default")
        self.assert_selection("default")
