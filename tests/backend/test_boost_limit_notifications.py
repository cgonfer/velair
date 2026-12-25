"""Limited Boost advisories are serialized, current and non-blocking."""

import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from .helpers import FakeHass
from custom_components.velair.boost_notifications import BoostLimitNotifications
from custom_components.velair.relative_boost import resolve_relative_boost


class BoostLimitNotificationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.entity = "climate.room"
        self.owner = {"type": "boost", "temperature": 30}
        self.current = self.owner
        self.calls = []
        self.hass = FakeHass()
        self.hass.services = SimpleNamespace(async_call=self.service)
        self.notices = BoostLimitNotifications(self.hass, lambda _: self.current)
        self.result = resolve_relative_boost({"temperature": 28}, 5, 15, 30, .5)
        self.translation_patch = patch(
            "custom_components.velair.boost_notifications.async_get_notification_text",
            return_value={"title": "Limited", "message": "{entity_id}: {requested} -> {applied}; limit {limit}"},
        )
        self.translation_patch.start()

    async def asyncTearDown(self):
        await self.notices.async_stop()
        self.translation_patch.stop()

    async def service(self, domain, service, data, **kwargs):
        self.calls.append((service, data))

    async def update(self, result=None, owner=None):
        await self.notices.async_update(
            self.entity, self.owner if owner is None else owner,
            result, "°C", lambda: True,
        )

    async def test_notice_contains_requested_applied_and_boundary(self):
        await self.update(self.result)
        service, data = self.calls[-1]
        self.assertEqual(service, "create")
        self.assertEqual(data["notification_id"], "velair_boost_limit_climate_room")
        self.assertIn("33 °C -> 30 °C; limit 30 °C", data["message"])

    async def test_rounding_alone_does_not_notify(self):
        await self.update(resolve_relative_boost({"temperature": 21}, .3, 15, 30, .5))
        self.assertEqual(self.calls, [])

    async def test_end_and_projection_cleanup_dismiss_once(self):
        await self.update(self.result)
        self.current = None
        self.notices.reconcile()
        self.notices.reconcile()
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        self.assertEqual([item[0] for item in self.calls], ["create", "dismiss"])

    async def test_successful_absolute_replacement_dismisses_old_notice(self):
        await self.update(self.result)
        self.current = {"type": "boost", "temperature": 21}
        await self.update(owner=self.current)
        self.assertEqual([item[0] for item in self.calls], ["create", "dismiss"])

    async def test_old_end_cannot_dismiss_replacement_notice(self):
        await self.update(self.result)
        old = self.owner
        self.current = {"type": "boost", "temperature": 30}
        await self.update(self.result, owner=self.current)
        self.notices.end(self.entity, old)
        await asyncio.sleep(0)
        self.assertEqual([item[0] for item in self.calls], ["create", "create"])

    async def test_superseded_during_translation_does_not_create(self):
        entered, release = asyncio.Event(), asyncio.Event()
        async def translate(*_):
            entered.set()
            await release.wait()
            return {"title": "Limited", "message": "{requested} {applied} {limit} {entity_id}"}
        with patch("custom_components.velair.boost_notifications.async_get_notification_text", side_effect=translate):
            task = asyncio.create_task(self.update(self.result))
            await entered.wait()
            self.current = {"type": "boost", "temperature": 21}
            release.set()
            await task
        self.assertEqual(self.calls, [])

    async def test_superseded_during_create_is_cleaned_before_new_notice(self):
        entered, release = asyncio.Event(), asyncio.Event()
        async def service(domain, action, data, **kwargs):
            self.calls.append((action, data))
            if action == "create" and not entered.is_set():
                entered.set()
                await release.wait()
        self.hass.services.async_call = service
        task = asyncio.create_task(self.update(self.result))
        await entered.wait()
        self.current = {"type": "boost", "temperature": 15}
        replacement = asyncio.create_task(self.update(
            resolve_relative_boost({"temperature": 17}, -5, 15, 30, .5), owner=self.current))
        release.set()
        await asyncio.gather(task, replacement)
        self.assertEqual([item[0] for item in self.calls], ["create", "dismiss", "create"])
        self.assertIn("12 °C -> 15 °C", self.calls[-1][1]["message"])

    async def test_startup_cleans_once_without_creating(self):
        await self.notices.async_startup_cleanup(self.entity)
        await self.notices.async_startup_cleanup(self.entity)
        self.assertEqual([item[0] for item in self.calls], ["dismiss"])

    async def test_cancelled_create_still_allows_absolute_replacement_cleanup(self):
        entered = asyncio.Event()
        async def service(domain, action, data, **kwargs):
            self.calls.append((action, data))
            if action == "create":
                entered.set()
                await asyncio.Event().wait()
        self.hass.services.async_call = service
        task = asyncio.create_task(self.update(self.result))
        await entered.wait()
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.current = {"type": "boost", "temperature": 21}
        await self.update(owner=self.current)
        self.assertEqual([item[0] for item in self.calls], ["create", "dismiss"])

    async def test_notification_failure_does_not_fail_control(self):
        async def fail(*args, **kwargs):
            raise RuntimeError("notification unavailable")
        self.hass.services.async_call = fail
        with self.assertLogs("custom_components.velair.boost_notifications", level="ERROR"):
            await self.update(self.result)

    async def test_range_format_and_fahrenheit_unit(self):
        result = resolve_relative_boost({"target_temp_low": 68, "target_temp_high": 75}, 20, 50, 90, 1)
        await self.notices.async_update(self.entity, self.owner, result, "°F", lambda: True)
        self.assertIn("88–95 °F -> 83–90 °F", self.calls[-1][1]["message"])
