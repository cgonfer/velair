"""Verify the forecast exposed for timed climate overrides."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest

from .helpers import (
    ACTION_SET_TEMPERATURE,
    ACTION_TURN_OFF,
    MODE_PAUSED,
    NOW,
    FakeClimateManager,
    FakeHass,
    VelairScheduler,
    _scheduler_data_for_zones,
    scheduler_module,
)


class OverrideTransitionTests(unittest.TestCase):
    entity = "climate.room"

    def setUp(self):
        self.data = _scheduler_data_for_zones([self.entity])
        self.zone = self.data["zones"][self.entity]
        self.hass = FakeHass()
        self.hass.states[self.entity] = SimpleNamespace(
            state="heat",
            attributes={"temperature": 23, "current_temperature": 20},
        )
        self.manager = FakeClimateManager()
        self.manager.hvac_modes[self.entity] = ["off", "heat", "cool", "heat_cool"]
        self.manager.temperature_range_support[self.entity] = True
        self.zone["schedule"]["tuesday"] = [self.target("17:00", 18, "heat")]

    def scheduler(self):
        async def save():
            self.fail("Forecast must not save")

        return VelairScheduler(self.hass, self.data, self.manager, save)

    def runtime(self, scheduler=None):
        return (scheduler or self.scheduler()).get_zone_runtime_status(self.entity)

    @staticmethod
    def target(start, temperature, mode=None):
        return {
            "start": start,
            "action": ACTION_SET_TEMPERATURE,
            "temperature": temperature,
            **({"hvac_mode": mode} if mode else {}),
        }

    def boost(self, until, snapshot):
        self.zone["override"] = {
            "type": "boost",
            "started_at": NOW.isoformat(),
            "until": until.isoformat(),
            "temperature": 28,
            "hvac_mode": "heat",
            "previous_state": snapshot,
        }

    def pause(self, *reasons):
        self.zone["pauses"] = list(reasons)
        self.zone["override"] = scheduler_module.zone_pause_override_from_reasons(list(reasons))

    @staticmethod
    def reason(pause_id, until=None):
        return {
            "action": "none",
            "pause_id": pause_id,
            "started_at": NOW.isoformat(),
            **({"until": until.isoformat()} if until else {}),
        }

    def test_boost_forecasts_the_exact_next_day_range_without_mutating_runtime(self):
        until = NOW + timedelta(hours=13)
        self.zone["schedule"]["wednesday"] = [
            {"start": "06:00", "action": ACTION_TURN_OFF},
            {
                "start": "07:00",
                "action": ACTION_SET_TEMPERATURE,
                "target_temp_low": 19,
                "target_temp_high": 25,
                "hvac_mode": "heat_cool",
            },
        ]
        self.boost(until, {"temperature": 21, "hvac_mode": "heat"})
        scheduler = self.scheduler()
        before = deepcopy(self.data)
        generation = scheduler._schedule_projection.generation

        self.assertEqual(self.runtime(scheduler)["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "target_temp_low": 19,
            "target_temp_high": 25,
            "hvac_mode": "heat_cool",
        })
        self.assertEqual(self.data, before)
        self.assertEqual(scheduler._schedule_projection.generation, generation)
        self.assertEqual(self.manager.calls, [])
        self.assertEqual(self.hass.bus.events, [])

    def test_boost_keep_uses_the_future_target_and_the_saved_mode(self):
        until = NOW + timedelta(hours=2)
        self.zone["schedule"]["tuesday"].append(self.target("19:30", 24))
        self.boost(until, {"temperature": 20, "hvac_mode": "cool"})

        self.assertEqual(self.runtime()["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "temperature": 24,
            "hvac_mode": "cool",
        })

    def test_boost_without_a_schedule_restores_the_saved_off_mode(self):
        until = NOW + timedelta(hours=2)
        self.zone["schedule"]["tuesday"] = []
        self.boost(until, {"temperature": 21, "hvac_mode": "off"})

        self.assertEqual(self.runtime()["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_TURN_OFF,
            "hvac_mode": "off",
        })

    def test_boost_prefers_a_temperature_only_block_without_claiming_a_mode(self):
        until = NOW + timedelta(hours=2)
        self.zone["schedule"]["tuesday"].append({
            **self.target("19:30", 24),
            "temperature_only": True,
        })
        self.boost(until, {"temperature": 20, "hvac_mode": "cool"})

        self.assertEqual(self.runtime()["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "temperature": 24,
        })

    def test_unsupported_saved_keep_mode_leaves_the_deadline_and_omits_a_destination(self):
        until = NOW + timedelta(hours=2)
        self.zone["schedule"]["tuesday"].append(self.target("19:30", 24))
        self.boost(until, {"temperature": 20, "hvac_mode": "dry"})

        runtime = self.runtime()

        self.assertEqual(runtime["until"], until.isoformat())
        self.assertNotIn("override_transition", runtime)

    def test_pause_forecasts_the_last_finite_deadline_and_the_applicable_block(self):
        own_end = NOW + timedelta(hours=1)
        final_end = NOW + timedelta(days=2, hours=2)
        self.zone["schedule"]["thursday"] = [
            {"start": "19:30", "action": ACTION_TURN_OFF},
        ]
        self.pause(
            self.reason("velair.card.everyday", own_end),
            self.reason("external.reason", final_end),
        )

        runtime = self.runtime()

        self.assertEqual(runtime["until"], final_end.isoformat())
        self.assertEqual(runtime["override_transition"], {
            "when": final_end.isoformat(),
            "action": ACTION_TURN_OFF,
            "hvac_mode": "off",
        })

    def test_indefinite_reason_hides_a_finite_pause_destination(self):
        self.pause(
            self.reason("velair.card.everyday", NOW + timedelta(hours=1)),
            self.reason("external.reason"),
        )

        runtime = self.runtime()

        self.assertIsNone(runtime["until"])
        self.assertNotIn("override_transition", runtime)

    def test_pause_does_not_claim_resumption_before_a_global_pause_ends(self):
        until = NOW + timedelta(hours=1)
        global_until = until + timedelta(hours=1)
        self.pause(self.reason("velair.card.everyday", until))
        self.data["global_"].update(mode=MODE_PAUSED, paused_until=global_until.isoformat())
        self.zone["schedule"]["tuesday"].append(self.target("20:00", 24, "cool"))

        runtime = self.runtime()

        self.assertEqual(runtime["until"], until.isoformat())
        self.assertEqual(runtime["pause_ends_at"], global_until.isoformat())
        self.assertEqual(runtime["override_transition"], {
            "when": global_until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "temperature": 24,
            "hvac_mode": "cool",
        })

    def test_indefinite_global_pause_keeps_the_zone_pause_end_unknown(self):
        until = NOW + timedelta(hours=1)
        self.pause(self.reason("velair.card.everyday", until))
        self.data["global_"].update(mode=MODE_PAUSED, paused_until=None)

        runtime = self.runtime()

        self.assertEqual(runtime["until"], until.isoformat())
        self.assertIsNone(runtime["pause_ends_at"])
        self.assertNotIn("override_transition", runtime)

    def test_global_pause_forecasts_resumption_when_no_zone_pause_remains(self):
        until = NOW + timedelta(hours=1)
        self.data["global_"].update(mode=MODE_PAUSED, paused_until=until.isoformat())
        self.zone["schedule"]["tuesday"].append(self.target("19:00", 21, "cool"))

        self.assertEqual(self.runtime()["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "temperature": 21,
            "hvac_mode": "cool",
        })

    def test_global_pause_between_block_starts_forecasts_the_active_block(self):
        until = NOW + timedelta(hours=1, minutes=5)
        self.data["global_"].update(mode=MODE_PAUSED, paused_until=until.isoformat())
        self.zone["schedule"]["tuesday"].append(self.target("19:00", 21, "cool"))

        runtime = self.runtime()

        self.assertEqual(runtime["until"], until.isoformat())
        self.assertEqual(runtime["override_transition"], {
            "when": until.isoformat(),
            "action": ACTION_SET_TEMPERATURE,
            "temperature": 21,
            "hvac_mode": "cool",
        })
