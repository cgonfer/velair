"""Out-of-range findings belong to the saved resource projection."""
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeHass, VelairScheduler, normalize_schedule_data
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.models import empty_week_schedule
from custom_components.velair.room_groups import build_group_candidate


ENTITY = "climate.bedroom"


def device(low=16, high=31):
    return SimpleNamespace(state="heat", attributes={
        "min_temp": low, "max_temp": high, "unit_of_measurement": "°C",
        "hvac_modes": ["heat", "cool", "heat_cool", "off"],
        "supported_features": 3, "temperature": 20,
    })


def heat(value):
    return {"start": "01:00", "action": "set_temperature", "temperature": value, "hvac_mode": "heat"}


class PreparedScheduleIssuesTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.hass = FakeHass()
        self.hass.states[ENTITY] = device()
        self.data = normalize_schedule_data(None, [ENTITY])
        self.schedule = self.data["zones"][ENTITY]["schedule"]

    def scheduler(self):
        return VelairScheduler(self.hass, self.data, ClimateManager(self.hass), AsyncMock())

    def test_inactive_profile_all_days_and_both_range_endpoints(self):
        self.schedule["monday"] = [heat(16)]
        self.schedule["tuesday"] = [heat(31)]
        zone = {"behavior": "schedule", "schedule": empty_week_schedule()}
        for day in ("saturday", "sunday"):
            zone["schedule"][day] = [heat(14)]
        zone["schedule"]["friday"] = [{
            "start": "12:30", "action": "set_temperature", "hvac_mode": "heat_cool",
            "target_temp_low": 15, "target_temp_high": 33,
        }]
        self.data["profiles"] = [{"key": "winter", "name": "Winter", "zones": {ENTITY: zone}}]
        scheduler = self.scheduler()
        issues = scheduler.get_configuration_resources()["schedule_issues"]
        self.assertCountEqual([(i["weekday"], i["field"], i["value"]) for i in issues], [
            ("friday", "target_temp_low", 15), ("friday", "target_temp_high", 33),
            ("saturday", "temperature", 14), ("sunday", "temperature", 14),
        ])
        self.assertTrue(all(i["source"] == "profile" and i["profile_key"] == "winter" for i in issues))
        with patch.object(scheduler, "_resolved_resource_week", side_effect=AssertionError), patch(
            "custom_components.velair.prepared_configuration.reported_limits", side_effect=AssertionError
        ):
            issues.clear()
            self.assertEqual(len(scheduler.get_configuration_resources()["schedule_issues"]), 4)
        zone["schedule"]["friday"].clear()
        self.data["configuration_revision"] = 1
        scheduler._prepare_runtime_projection(configuration=True)
        self.assertEqual(len(scheduler.get_configuration_resources()["schedule_issues"]), 2)

    def test_only_confirmed_limits_and_capability_recovery(self):
        self.schedule["saturday"] = [heat(14)]
        scheduler = self.scheduler()
        def issues():
            scheduler._prepare_runtime_projection(configuration=True)
            return scheduler.get_configuration_resources()["schedule_issues"]
        self.assertEqual(issues(), [{
            "source": "default", "entity_id": ENTITY, "weekday": "saturday", "start": "01:00",
            "code": "temperature_out_of_range", "field": "temperature", "value": 14,
            "minimum": 16, "maximum": 31, "hvac_mode": "heat", "unit": "°C",
        }])
        for low, high in ((13, 31), (16, None), (21, 21), (17, "bad"), (61, 90)):
            self.hass.states[ENTITY] = device(low, high)
            self.assertEqual(issues(), [])
        self.hass.states[ENTITY] = device()
        self.hass.states[ENTITY].state = "unavailable"
        self.assertEqual(issues(), [])
        self.hass.states[ENTITY].state = "cool"
        self.assertEqual(len(issues()), 1)

    def test_links_keep_all_origins_after_failed_week_adaptation(self):
        self.data["block_presets"] = [{"key": "night", "name": "Night", "config": {
            "action": "set_temperature", "temperature": 14, "hvac_mode": "heat"}}]
        self.data["templates"] = [{"key": "day", "name": "Day", "blocks": [
            {"slot_id": "first", "start": "01:00", "preset_key": "night"}]}]
        self.data["zones"][ENTITY]["template_links"] = {
            "saturday": {"template_key": "day", "mode": "full"},
            "sunday": {"template_key": "day", "mode": "hours",
                       "bindings": {"first": {"action": "set_temperature", "temperature": 33, "hvac_mode": "cool"}}},
        }
        self.schedule["tuesday"] = [{"start": "08:00", "preset_key": "night"}]
        resources = self.scheduler().get_configuration_resources()
        self.assertEqual(resources["resource_diagnostics"], [])
        self.assertIsNone(resources["resolved_default_schedules"][ENTITY])
        self.assertCountEqual([(i["weekday"], i.get("template_key"), i.get("slot_id"),
                                i.get("template_link_mode"), i.get("preset_key"), i["value"])
                               for i in resources["schedule_issues"]], [
            ("tuesday", None, None, None, "night", 14),
            ("saturday", "day", "first", "full", "night", 14),
            ("sunday", "day", "first", "hours", None, 33),
        ])

    def test_group_availability_can_change_without_changing_limits(self):
        members = [ENTITY, "climate.second"]
        self.hass.states[members[1]] = device(12, 32)
        group = {"id": "group.room", "name": "Bedroom", "members": members,
                 "delivery_mode": "all", "temperature_entity_id": ENTITY}
        self.data = build_group_candidate(normalize_schedule_data(None, members), members, group, ENTITY)[0]
        self.data["zones"]["group.room"]["schedule"]["tuesday"] = [heat(14)]
        scheduler = self.scheduler()
        for state, expected in (("heat", ["group.room"]), ("unavailable", []), ("heat", ["group.room"])):
            self.hass.states[members[1]].state = state
            scheduler._prepare_runtime_projection(configuration=True)
            issues = scheduler.get_configuration_resources()["schedule_issues"]
            self.assertEqual([i["entity_id"] for i in issues], expected)

    def test_group_compares_in_logical_unit(self):
        members = [ENTITY, "climate.second"]
        second = device(68, 86)
        second.attributes["unit_of_measurement"] = "°F"
        self.hass.states[members[1]] = second
        group = {"id": "group.room", "name": "Bedroom", "members": members,
                 "delivery_mode": "all", "temperature_entity_id": ENTITY}
        self.data = build_group_candidate(normalize_schedule_data(None, members), members, group, ENTITY)[0]
        self.data["zones"]["group.room"]["schedule"]["tuesday"] = [heat(18)]
        issue, = self.scheduler().get_configuration_resources()["schedule_issues"]
        self.assertEqual((issue["minimum"], issue["maximum"], issue["unit"]), (20, 30, "°C"))

    async def test_capability_listener_ignores_readings_then_refreshes_on_limit_change(self):
        self.schedule["saturday"] = [heat(14)]
        scheduler = self.scheduler()
        scheduler._projection_started = True
        with patch("custom_components.velair.scheduler.async_track_state_change_event") as listen:
            scheduler._refresh_capability_listener()
            changed = listen.call_args.args[2]
            def emit(state):
                old = self.hass.states[ENTITY]
                self.hass.states[ENTITY] = state
                changed(SimpleNamespace(data={"entity_id": ENTITY, "old_state": old, "new_state": state}))

            generation = scheduler._configuration_resources.generation
            for temperature in range(100):
                updated = device()
                updated.attributes["current_temperature"] = temperature
                emit(updated)
            self.assertIsNone(scheduler._projection_capability_task)
            self.assertEqual(generation, scheduler._configuration_resources.generation)
            self.assertEqual(len(scheduler.get_configuration_resources()["schedule_issues"]), 1)
            emit(device(13, 31))
            await scheduler._projection_capability_task
            self.assertEqual(scheduler.get_configuration_resources()["schedule_issues"], [])
