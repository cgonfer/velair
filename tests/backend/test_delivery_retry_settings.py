"""Persistence, WebSocket and portable contracts for delivery retries."""

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, FakeHass, VelairScheduler, normalize_schedule_data
from custom_components.velair import api
from custom_components.velair.execution import ExecutionAuthority
from custom_components.velair.models import serialize_schedule_data
from custom_components.velair.room_groups import build_group_candidate, remove_group_candidate


ROOM = "climate.room"
OTHER = "climate.other"
FIELD = "automatic_delivery_retries"


class DeliveryRetrySettingsTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.data = normalize_schedule_data({}, [ROOM, OTHER])
        self.hass = FakeHass()
        self.manager = FakeClimateManager()
        self.save = AsyncMock()
        self.scheduler = VelairScheduler(self.hass, self.data, self.manager, self.save)
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.update = self.scheduler.async_update_zone_delivery_retries
        self.runtime = {
            "entry": SimpleNamespace(data={}, options={}),
            "scheduler": self.scheduler,
            "storage": SimpleNamespace(
                data=self.data, _hass=self.hass, _climate_entities=[ROOM, OTHER],
                temperature_migration_required=False,
            ),
        }

    async def test_switch_publishes_only_after_save_and_does_not_apply(self):
        async def saving():
            self.assertTrue(self.scheduler.get_published_configuration()["zones"][ROOM].get(FIELD, True))
            self.assertIs(self.data["zones"][ROOM][FIELD], False)

        self.save.side_effect = saving
        await self.update(ROOM, False, 0)
        loaded = normalize_schedule_data(serialize_schedule_data(self.data), [ROOM, OTHER])
        self.assertIs(loaded["zones"][ROOM][FIELD], False)
        self.assertNotIn(FIELD, loaded["zones"][OTHER])
        self.assertIs(self.scheduler.get_published_configuration()["zones"][ROOM][FIELD], False)
        await self.update(ROOM, False, 1)
        self.save.assert_awaited_once()
        self.save.side_effect = None
        await self.update(ROOM, True, 1)
        self.assertNotIn(FIELD, self.data["zones"][ROOM])
        self.assertEqual(self.data["configuration_revision"], 2)
        self.assertEqual(self.manager.calls, [])

    async def test_invalid_or_stale_edits_do_not_write(self):
        for value in (0, 1, None, "false", {}):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "boolean"):
                await self.update(ROOM, value, 0)
        with self.assertRaisesRegex(ValueError, "not managed"):
            await self.update("climate.unknown", False, 0)
        with self.assertRaisesRegex(ValueError, "reload"):
            await self.update(ROOM, True, 1)
        self.scheduler._execution_authority = ExecutionAuthority(self.data)
        self.data["zones"][ROOM]["execution"] = {"type": "external"}
        with self.assertRaisesRegex(ValueError, "external"):
            await self.update(ROOM, False, 0)
        self.save.assert_not_awaited()

    async def test_inflight_unrelated_zone_save_does_not_hide_committed_policy(self):
        with self.scheduler._projection_save_scope(entities=[OTHER]):
            self.data["zones"][OTHER]["enabled"] = False
            await self.update(ROOM, False, 0)
            published = self.scheduler.get_published_configuration()
            self.assertIs(published["zones"][ROOM].get(FIELD, True), False)
            self.assertTrue(published["zones"][OTHER]["enabled"])
            self.assertEqual(self.scheduler.get_configuration_resources()["configuration_revision"], 1)
        await asyncio.sleep(0)

    async def test_failed_or_cancelled_save_restores_policy_and_revision(self):
        for error in (OSError, asyncio.CancelledError):
            self.save.side_effect = error
            with self.subTest(error=error), self.assertRaises(error):
                await self.update(ROOM, False, 0)
            self.assertNotIn(FIELD, self.data["zones"][ROOM])
            self.assertEqual(self.data["configuration_revision"], 0)
        self.save.side_effect = None
        await self.update(ROOM, False, 0)
        self.save.side_effect = OSError
        with self.assertRaises(OSError):
            await self.update(ROOM, True, 1)
        self.assertIs(self.data["zones"][ROOM][FIELD], False)
        self.assertEqual(self.data["configuration_revision"], 1)

    async def test_websocket_returns_saved_schedule_and_rejects_conflict_and_migration(self):
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 8, "type": "velair/update_zone_delivery_retries", "entity_id": ROOM,
               FIELD: False, "expected_revision": 0}
        with patch.object(api, "_get_runtime", return_value=self.runtime):
            await api.ws_update_zone_delivery_retries(self.hass, connection, msg)
            response = connection.send_result.call_args.args[1]
            self.assertIs(response["zones"][ROOM][FIELD], False)
            self.assertEqual(response["configuration_revision"], 1)
            await api.ws_update_zone_delivery_retries(self.hass, connection, msg)
            self.assertEqual(connection.send_error.call_args.args[1], "revision_conflict")
            self.runtime["storage"].temperature_migration_required = True
            await api.ws_update_zone_delivery_retries(
                self.hass, connection, {**msg, FIELD: True, "expected_revision": 1}
            )
            self.assertEqual(connection.send_error.call_count, 2)
            self.save.assert_awaited_once()

    def test_only_exports_with_disabled_retries_require_portable_model_37(self):
        legacy = api._build_export_payload(self.runtime, ["zones"])
        self.assertEqual(legacy["model_version"], 33)
        self.data["zones"][ROOM][FIELD] = False
        payload = api._build_export_payload(self.runtime, ["zones"])
        self.assertEqual(payload["model_version"], 37)
        self.assertEqual(api._build_export_payload(self.runtime, ["settings"])["model_version"], 33)
        self.assertNotIn(FIELD, api._build_import_data(self.runtime, legacy, ["zones"])["zones"][ROOM])
        self.data["zones"][ROOM].pop(FIELD)
        self.assertIs(api._build_import_data(self.runtime, payload, ["zones"])["zones"][ROOM][FIELD], False)
        with self.assertRaisesRegex(ValueError, "model 37"):
            api._build_import_data(self.runtime, {**payload, "model_version": 36}, ["zones"])
        for value in ("false", None, 0):
            malformed = deepcopy(payload)
            malformed["sections"]["zones"][ROOM][FIELD] = value
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "boolean"):
                api._build_import_data(self.runtime, malformed, ["zones"])

    def test_group_adopts_and_reports_the_source_policy(self):
        self.data["zones"][ROOM][FIELD] = False
        group = {"id": "group.room", "name": "Room", "members": [ROOM, OTHER],
                 "temperature_entity_id": ROOM}
        grouped, preview = build_group_candidate(self.data, [ROOM, OTHER], group, ROOM)
        self.assertEqual(preview["conflicts"], [{"entity_id": OTHER, "fields": [FIELD]}])
        self.assertIs(grouped["zones"]["group.room"][FIELD], False)
        independent = remove_group_candidate(grouped, "group.room")
        for entity in (ROOM, OTHER):
            self.assertIs(independent["zones"][entity][FIELD], False)
