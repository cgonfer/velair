"""Profile selection metadata across real scheduler and entity transitions."""

from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock

from .helpers import FakeClimateManager, VelairScheduler, normalize_schedule_data
from .test_modes import select_module
from .test_profiles import _available_hass, _profile
from .test_sensor_entities import sensor_module
from custom_components.velair.models import serialize_schedule_data
from custom_components.velair.room_groups import build_group_candidate


MEMBERS = ["climate.left", "climate.right"]
ROOM = "group.studio"
GUEST = "climate.guest"
DEVICES = [*MEMBERS, GUEST]


class ProfileMetadataTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        data, _ = build_group_candidate(
            normalize_schedule_data(None, DEVICES), DEVICES,
            {
                "id": ROOM, "name": "Studio", "members": MEMBERS,
                "temperature_entity_id": MEMBERS[0], "delivery_mode": "all",
            },
            MEMBERS[0],
        )
        self.load(data)
        for key, zones in (
            ("empty", {}),
            ("work", {ROOM: {"behavior": "normal"}}),
            ("sleep", {zone: {"behavior": "pause", "action": "none"} for zone in (ROOM, GUEST)}),
        ):
            await self.scheduler.async_set_profile(
                {**_profile(key=key), "name": key.title(), "zones": zones}
            )
        await self.scheduler.async_set_velair_mode(
            {"key": "weekday", "name": "Weekday", "profile_ids": ["work", "empty"]}
        )

    def load(self, data):
        self.data = data
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(
            _available_hass(*DEVICES), data, FakeClimateManager(), self.save
        )
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.entry = SimpleNamespace(
            entry_id="test", runtime_data=SimpleNamespace(scheduler=self.scheduler)
        )
        self.select = select_module.VelairModeSelect(self.entry)

    def control(self, entity):
        # A first read cannot rely on a previously cached state.
        return sensor_module.ZoneControlSensor(self.entry, entity).extra_state_attributes

    def assert_flags(self, *overridden):
        for entity in DEVICES:
            with self.subTest(entity=entity):
                attributes = self.control(entity)
                if entity in overridden:
                    self.assertIs(attributes.get("profile_override"), True)
                else:
                    self.assertNotIn("profile_override", attributes)

    async def test_group_default_survives_reload_then_clears_via_other_member(self):
        await self.select.async_select_option("Weekday")
        base = {
            "base_mode_id": "weekday", "base_mode_name": "Weekday",
            "base_profile_ids": ["work", "empty"],
        }
        inherited = {**base, "effective_profile_ids": ["work"]}
        self.assertEqual(self.select.extra_state_attributes, inherited)
        self.assert_flags()
        await self.scheduler.async_set_zone_profile(MEMBERS[0], None)
        overridden = {**base, "zone_profile_overrides": {ROOM: None}}
        self.assertEqual(self.select.extra_state_attributes, overridden)
        self.assert_flags(*MEMBERS)

        self.load(normalize_schedule_data(serialize_schedule_data(self.data), DEVICES))
        self.assertEqual(self.select.options, ["default", "manual", "Weekday"])
        self.assertEqual(self.select.current_option, "manual")
        self.assertEqual(self.select.extra_state_attributes, overridden)
        self.assert_flags(*MEMBERS)
        await self.scheduler.async_clear_profile_overrides(MEMBERS[1])
        self.assertEqual(self.select.current_option, "Weekday")
        self.assertEqual(self.select.extra_state_attributes, inherited)
        self.assert_flags()

    async def test_same_profile_exception_and_outside_base_survive_manual_detach(self):
        await self.select.async_select_option("Weekday")
        await self.scheduler.async_set_zone_profile(ROOM, "work")
        self.assert_flags(*MEMBERS)
        await self.scheduler.async_set_zone_profile(GUEST, "sleep")
        await self.select.async_select_option("manual")
        attrs = self.select.extra_state_attributes
        self.assertNotIn("base_mode_id", attrs)
        self.assertNotIn("base_mode_name", attrs)
        self.assertEqual(attrs["base_profile_ids"], ["work", "empty"])
        self.assertCountEqual(attrs["effective_profile_ids"], ["work", "sleep"])
        self.assertEqual(attrs["zone_profile_overrides"], {ROOM: "work", GUEST: "sleep"})
        self.assert_flags(*DEVICES)
        # State consumers must not be able to mutate either the projection or storage.
        attrs["base_profile_ids"].clear()
        attrs["effective_profile_ids"].clear()
        attrs["zone_profile_overrides"].clear()
        fresh = self.select.extra_state_attributes
        self.assertEqual(fresh["base_profile_ids"], ["work", "empty"])
        self.assertCountEqual(fresh["effective_profile_ids"], ["work", "sleep"])
        self.assertEqual(fresh["zone_profile_overrides"], {ROOM: "work", GUEST: "sleep"})

        await self.scheduler.async_activate_profile("sleep")
        self.assertEqual(self.select.current_option, "manual")
        self.assertEqual(self.select.extra_state_attributes, {
            "base_profile_ids": ["sleep"], "effective_profile_ids": ["sleep"],
        })
        self.assert_flags()
        await self.select.async_select_option("default")
        self.assertEqual(self.select.current_option, "default")
        self.assertFalse(self.select.extra_state_attributes)

    async def test_rejected_clear_does_not_expose_uncommitted_selection(self):
        await self.scheduler.async_set_zone_profile(GUEST, "sleep")
        expected = {
            "effective_profile_ids": ["sleep"],
            "zone_profile_overrides": {GUEST: "sleep"},
        }
        with self.assertRaises(ValueError):
            await self.scheduler.async_clear_profile_overrides([GUEST, "climate.unknown"])
        self.assertEqual(self.select.extra_state_attributes, expected)

        observed = []

        async def fail_save(*args, **kwargs):
            observed.append((
                self.select.current_option, self.select.extra_state_attributes, self.control(GUEST),
            ))
            raise OSError("storage unavailable")

        self.save.side_effect = fail_save
        with self.assertRaisesRegex(OSError, "storage unavailable"):
            await self.scheduler.async_clear_profile_overrides(GUEST)
        self.assertEqual(self.select.extra_state_attributes, expected)
        self.assert_flags(GUEST)
        [(option, attrs, guest)] = observed
        self.assertEqual(option, "manual")
        self.assertEqual(attrs, expected)
        self.assertIs(guest.get("profile_override"), True)
        self.assertEqual(guest.get("profile_id"), "sleep")
        self.assertEqual(guest.get("schedule_source"), "profile_pause")

    async def test_only_new_mode_attributes_are_excluded_from_history(self):
        self.assertEqual(self.select._unrecorded_attributes, {
            "base_profile_ids", "effective_profile_ids", "zone_profile_overrides",
        })
        excluded = getattr(sensor_module.ZoneControlSensor, "_unrecorded_attributes", ())
        self.assertNotIn("profile_override", excluded)

    async def test_group_dissolution_uses_committed_owner_until_save_finishes(self):
        await self.scheduler.async_set_zone_profile(ROOM, None)
        observations = []

        async def observe_save(*args, **kwargs):
            observations.append((
                self.select.extra_state_attributes,
                [self.control(member).get("profile_override") for member in MEMBERS],
            ))

        self.save.side_effect = observe_save
        await self.scheduler.async_remove_room_group(ROOM, self.data.get("configuration_revision", 0))
        self.assertEqual(observations, [({"zone_profile_overrides": {ROOM: None}}, [True, True])])
        self.assertEqual(self.select.extra_state_attributes, {
            "zone_profile_overrides": {member: None for member in MEMBERS},
        })
        self.assert_flags(*MEMBERS)
