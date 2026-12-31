"""Event volume, immutable reports and the recorder contract for outdoor units."""

import asyncio
from datetime import datetime
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from .helpers import FakeHass
from custom_components.velair import hvac_compatibility as compatibility


class MonitorTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.hass = FakeHass()
        self.listeners = {}

        def listen(hass, members, listener):
            for member in members:
                self.assertNotIn(member, self.listeners)
                self.listeners[member] = listener

            def remove():
                for member in members:
                    self.listeners.pop(member)
            return remove

        self.enterContext(patch.object(compatibility, "async_track_state_change_event", listen))

    def monitor(self, index=0, **options):
        members = [f"climate.{letter}{index}" for letter in "abc"]
        group = dict(id=str(index), name=f"Outdoor {index}", members=members,
                     enabled=True, notifications=True)
        for member in members:
            self.hass.states[member] = SimpleNamespace(state="off")
        monitor = compatibility.GroupMonitor(self.hass, {**group, **options}, Mock())
        self.addCleanup(monitor.stop)
        monitor.start()
        return monitor

    def change(self, entity, mode, *, name=None, **attributes):
        old = self.hass.states[entity]
        state = SimpleNamespace(state=mode, name=name, attributes=attributes)
        self.hass.states[entity] = state
        self.listeners[entity](SimpleNamespace(data={
            "entity_id": entity, "old_state": old, "new_state": state,
        }))

    async def test_event_volume_and_subscription_lifetime(self):
        groups = [self.monitor(index) for index in range(100)]
        first = groups[0]
        self.assertEqual(len(self.listeners), 300)
        with patch.object(compatibility.GroupMonitor, "_evaluate", autospec=True) as evaluate:
            for n in range(10000):
                self.change("climate.a0", "off", current_temperature=n, hvac_action=n % 2)
            evaluate.assert_not_called()
            self.change("climate.a0", "cool")
            self.assertEqual(evaluate.call_count, 1)
            self.assertIs(evaluate.call_args.args[0], first)
        self.assertTrue(all(not group._publish.called for group in groups))
        for _ in range(100):
            first.update({**first.group, "enabled": False})
            self.assertEqual(len(self.listeners), 297)
            first.update({**first.group, "enabled": True})
            self.assertEqual(len(self.listeners), 300)
        for group in groups:
            group.stop()
        self.assertEqual(self.listeners, {})

    async def test_rapid_events_use_original_snapshot_and_exclude_all_details(self):
        monitor = self.monitor()
        self.change("climate.a0", "heat")
        self.change("climate.b0", "cool")
        original = monitor.attributes
        self.change("climate.c0", "heat")
        self.change("climate.a0", "off")
        self.change("climate.c0", "off")
        await asyncio.sleep(0)
        self.assertEqual(self.hass.services.calls, [])
        first, second = self.hass.notifications
        self.assertNotEqual(first["notification_id"], second["notification_id"])
        self.assertTrue(first["message"].startswith("climate.b0 changed from off to cool in Outdoor 0."))
        detected = original["conflict_updated_at"]
        self.assertEqual(datetime.fromisoformat(detected).isoformat(), detected)
        self.assertNotIn(detected, first["message"])
        self.assertNotIn("climate.c0", first["message"])
        self.assertIn("climate.c0", second["message"])
        self.assertEqual(original["heating_entities"], ["climate.a0"])
        self.assertEqual(monitor.attributes["last_heating_entities"], ["climate.c0"])
        self.assertEqual(set(original) | set(monitor.attributes), compatibility.UNRECORDED_ATTRIBUTES)

    async def test_no_spurious_composition_change_or_false_resolution(self):
        monitor = self.monitor()
        self.change("climate.a0", "cool")
        self.change("climate.b0", "heat")
        for mode in ("fan_only", "dry", "auto", "off"):
            self.change("climate.c0", mode)
        self.assertEqual(monitor._publish.call_count, 1)
        self.change("climate.b0", "unavailable")
        self.assertIsNone(monitor.state)
        self.assertNotIn("last_conflict_resolved_at", monitor.attributes)
        self.change("climate.b0", "heat")
        self.assertTrue(monitor.state)
        self.change("climate.b0", "unavailable")
        self.change("climate.b0", "off")
        self.assertFalse(monitor.state)
        self.assertIn("last_conflict_resolved_at", monitor.attributes)
        await asyncio.sleep(0)
        self.assertEqual(len(self.hass.notifications), 1)

    async def test_new_opposing_mode_while_peer_offline_is_reported_once(self):
        monitor = self.monitor()
        self.change("climate.a0", "heat")
        self.change("climate.b0", "heat")
        self.change("climate.a0", "unavailable")
        self.change("climate.b0", "cool")
        self.assertIsNone(monitor.state)
        self.assertFalse(self.hass.notifications)
        for _ in range(3):
            self.change("climate.a0", "heat")
            self.assertTrue(monitor.state)
            self.assertNotIn("trigger_entity", monitor.attributes)
            self.change("climate.a0", "unavailable")
        await asyncio.sleep(0)
        self.assertEqual(len(self.hass.notifications), 1)
        message = self.hass.notifications[0]["message"]
        self.assertTrue(message.startswith("Home Assistant reported opposing modes in Outdoor 0."))
        self.assertIn("climate.b0", message)

    async def test_notification_failure_does_not_stop_observation(self):
        monitor = self.monitor()
        self.enterContext(patch.object(
            compatibility.persistent_notification, "async_create", side_effect=RuntimeError("test")
        ))
        with self.assertLogs(compatibility.__name__, "WARNING"):
            self.change("climate.a0", "cool")
            self.change("climate.b0", "heat")
            await asyncio.sleep(0)
        self.assertTrue(monitor.state)
        self.change("climate.a0", "off")
        self.assertFalse(monitor.state)

    async def test_duplicate_names_and_literal_markdown_in_notifications(self):
        self.monitor(name="Roof [East](test)")
        self.change("climate.a0", "heat", name="AC")
        self.change("climate.b0", "cool", name="AC")
        await asyncio.sleep(0)
        message = self.hass.notifications[0]["message"]
        self.assertIn("AC (`climate.a0`)", message)
        self.assertIn("AC (`climate.b0`)", message)
        self.assertIn(r"Roof \[East\](test)", message)
