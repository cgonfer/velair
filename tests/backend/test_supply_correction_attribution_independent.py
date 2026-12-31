"""Exercise supply notices with independent reported and physical switch states."""
from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace
import unittest
from uuid import uuid4

from . import test_shared_demand as fixtures


SWITCH = "switch.boiler"
ORDINARY_NOTICE = "velair_supply_control_boiler"
REPEATED_NOTICE = f"{ORDINARY_NOTICE}_repeated"


class SupplyCorrectionAttributionTests(unittest.IsolatedAsyncioTestCase):
    setUp = fixtures.SharedDemandRuntimeTests.setUp
    asyncTearDown = fixtures.SharedDemandRuntimeTests.asyncTearDown

    async def start_supply(self, *, direction="heat", optimistic_off=False):
        temperature = 22 if direction == "heat" else 20
        self.data["settings"]["shared_demand_groups"][0]["direction"] = direction
        self.hass.states["climate.room"] = fixtures.state(direction, temperature, 21)
        self.hass.config.language = "en"
        self.hass.services.has_service = lambda domain, service: (domain, service) in {
            ("persistent_notification", "create"), ("logbook", "log"),
        }
        self.optimistic_off = optimistic_off
        self.physical_on = optimistic_off
        self.automation_context = SimpleNamespace(id="hall-automation", parent_id=None)
        fixtures.module.async_track_state_change_event.side_effect = self.track_state_changes
        self.hass.services.async_call = self.call_service
        await self.controller.async_start()
        await self.flush()
        self.assertEqual(self.calls, [])

    def track_state_changes(self, _hass, entity_ids, handler):
        self.assertIn(SWITCH, entity_ids)
        self.change_listener = handler
        return lambda: None

    async def call_service(self, domain, action, data, **kwargs):
        self.calls.append((domain, action, data, kwargs))
        if domain == "switch":
            self.assertEqual(data["entity_id"], SWITCH)
            if action == "turn_on":
                self.physical_on = True
                self.report_switch("on", context=kwargs["context"])

    def report_switch(self, value, *, context=None):
        old = self.hass.states[SWITCH]
        new = fixtures.state(value, friendly_name="Supply relay")
        new.context = context or SimpleNamespace(id=uuid4().hex, parent_id=None)
        new.last_changed = fixtures.module.dt_util.now()
        self.hass.states[SWITCH] = new
        self.change_listener(SimpleNamespace(data={
            "entity_id": SWITCH, "old_state": old, "new_state": new,
        }))

    async def flush(self):
        await fixtures.SharedDemandRuntimeTests.flush(self)
        task = self.controller._supply_notifications._task
        if task is not None:
            await task

    def switch_commands(self):
        return [(action, kwargs["context"]) for domain, action, _, kwargs in self.calls
                if domain == "switch"]

    def assert_notice_ids(self, *expected):
        notices = [data for domain, _, data, _ in self.calls if domain == "persistent_notification"]
        activity = [data for domain, _, data, _ in self.calls if domain == "logbook"]
        self.assertEqual([notice["notification_id"] for notice in notices], list(expected))
        self.assertEqual([entry["message"] for entry in activity],
                         [notice["message"] for notice in notices])
        self.assertEqual([entry["entity_id"] for entry in activity], [SWITCH] * len(expected))
        return notices

    def assert_observation_and_request(self, notice, *, demand):
        title_and_message = f"{notice['title']} {notice['message']}".lower()
        message = notice["message"].lower()
        self.assertIn(SWITCH, message)
        self.assertRegex(message, r"\breported (?:[^\n]+? )?on\b")
        self.assertRegex(message, r"(?:without|no) (?:a )?(?:matching|corresponding) velair \w+")
        self.assertIn(f"no estimated {demand}", message)
        self.assertRegex(message, r"velair (?:requested|asked for).*\boff\b")
        self.assertNotRegex(title_and_message, r"external (?:supply )?turn-ons?|turned on outside velair")
        self.assertNotRegex(title_and_message, r"velair (?:turned|switched)\b|(?:supply|relay) turned off")
        self.assertNotIn("hall-automation", title_and_message)

    async def refresh_from_relay(self, seconds):
        fixtures.module.dt_util.now.return_value = fixtures.NOW + timedelta(seconds=seconds)
        self.report_switch("on" if self.physical_on else "off")
        await self.flush()

    async def report_commanded_off(self):
        action, context = self.switch_commands()[-1]
        self.assertEqual(action, "turn_off")
        if not self.optimistic_off:
            self.physical_on = False
        self.report_switch("off", context=context)
        await self.flush()

    async def test_real_automation_on_is_reported_as_an_observation_and_off_request(self):
        await self.start_supply()
        await self.hass.services.async_call("switch", "turn_on", {"entity_id": SWITCH},
                                            context=self.automation_context)
        await self.flush()
        self.assertTrue(self.physical_on)
        self.assertEqual([action for action, _ in self.switch_commands()], ["turn_on", "turn_off"])
        self.assert_notice_ids()

        await self.report_commanded_off()
        self.assertFalse(self.physical_on)
        notice, = self.assert_notice_ids(ORDINARY_NOTICE)
        self.assert_observation_and_request(notice, demand="heating demand")

    async def test_optimistic_cooling_ack_and_refresh_without_on_call_keep_same_meaning(self):
        await self.start_supply(direction="cool", optimistic_off=True)
        for seconds, expected in [(0, ()), (16 * 60, (ORDINARY_NOTICE,))]:
            await self.refresh_from_relay(seconds)
            self.assert_notice_ids(*expected)
            await self.report_commanded_off()
            self.assertTrue(self.physical_on)
            self.assertEqual(self.hass.states[SWITCH].state, "off")
            for notice in self.assert_notice_ids(*expected, ORDINARY_NOTICE):
                self.assert_observation_and_request(notice, demand="cooling demand")
        self.assertEqual([action for action, _ in self.switch_commands()], ["turn_off"] * 2)

    async def test_repeated_refresh_counts_only_matches_in_window_and_has_separate_limit(self):
        await self.start_supply(optimistic_off=True)
        # The third correction is already outside the first correction's ten-minute window.
        for seconds in (0, 250, 630):
            await self.refresh_from_relay(seconds)
            await self.report_commanded_off()
        self.assert_notice_ids(ORDINARY_NOTICE)

        await self.refresh_from_relay(750)
        self.assert_notice_ids(ORDINARY_NOTICE)
        await self.report_commanded_off()
        self.assert_notice_ids(ORDINARY_NOTICE, REPEATED_NOTICE)

        # The ordinary limit expires before the repeated limit, then the order reverses.
        await self.refresh_from_relay(950)
        await self.report_commanded_off()
        expected_notices = (ORDINARY_NOTICE, REPEATED_NOTICE, ORDINARY_NOTICE)
        self.assert_notice_ids(*expected_notices)

        for seconds in (1200, 1450):
            await self.refresh_from_relay(seconds)
            await self.report_commanded_off()
            self.assert_notice_ids(*expected_notices)

        await self.refresh_from_relay(1660)
        await self.report_commanded_off()
        notices = self.assert_notice_ids(*expected_notices, REPEATED_NOTICE)
        for notice in (notices[1], notices[3]):
            self.assert_observation_and_request(notice, demand="demand")
            self.assertRegex(notice["message"], r"\b3\b.*\b10 minutes\b")
        self.assertEqual([action for action, _ in self.switch_commands()], ["turn_off"] * 8)
        self.assertTrue(self.physical_on)

    async def test_velair_on_and_an_unmatched_on_with_demand_do_not_trigger_correction(self):
        await self.start_supply()
        self.hass.states["climate.room"] = fixtures.state(temperature=20)
        self.controller.request_refresh()
        await self.flush()
        self.assert_notice_ids()
        self.assertEqual([action for action, _ in self.switch_commands()], ["turn_on"])

        self.hass.states["climate.room"] = fixtures.state(temperature=22)
        self.controller.request_refresh()
        await self.flush()
        await self.report_commanded_off()
        self.assert_notice_ids()

        self.hass.states["climate.room"] = fixtures.state(temperature=20)
        await self.hass.services.async_call("switch", "turn_on", {"entity_id": SWITCH},
                                            context=self.automation_context)
        await self.flush()
        self.assert_notice_ids()
        self.assertEqual([action for action, _ in self.switch_commands()],
                         ["turn_on", "turn_off", "turn_on"])
