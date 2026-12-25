"""Verify climate-preset appearance across persistence, runtime and backup paths."""

import asyncio
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, FakeHass, VelairScheduler
from custom_components.velair import api, storage
from custom_components.velair.models import normalize_schedule_data, serialize_schedule_data


ENTITY = "climate.room"
CONFIG = {"action": "set_temperature", "temperature": 21, "hvac_mode": "heat"}
COLOR = "#A078E2"


def _data():
    data = normalize_schedule_data(None, [ENTITY])
    data["configuration_revision"] = 0
    data["block_presets"] = [{"key": "comfort", "name": "Comfort", "config": deepcopy(CONFIG)}]
    data["zones"][ENTITY]["schedule"]["tuesday"] = [{"start": "17:00", "preset_key": "comfort"}]
    return data


class BlockPresetColorTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.data = _data()
        self.climate = FakeClimateManager()
        self.save_data = AsyncMock()
        hass = FakeHass()
        hass.states[ENTITY] = SimpleNamespace(state="heat", attributes={"current_temperature": 20})
        self.scheduler = VelairScheduler(hass, self.data, self.climate, self.save_data)

    async def set_color(self, color):
        return await self.scheduler.async_set_block_preset(
            "Comfort", CONFIG, "comfort", expected_revision=self.data["configuration_revision"], color=color,
        )

    async def test_color_edit_publishes_without_rebuilding_execution_or_rescheduling(self):
        projection = self.scheduler._schedule_projection
        prepared = projection.schedules[ENTITY]
        authority = projection.authority_context(ENTITY)
        completion = projection.completion_contexts[ENTITY]
        generation = projection.configuration_revision
        before = self.scheduler.get_configuration_resources()
        with (
            patch.object(self.scheduler, "async_schedule_next_event") as reschedule,
            patch.object(self.scheduler, "_async_finalize_schedule_mutation", new_callable=AsyncMock) as reconcile,
            patch.object(self.scheduler, "_validate_configuration_resources", wraps=self.scheduler._validate_configuration_resources) as validate,
            patch.object(self.scheduler._configuration_resources, "rebuild", wraps=self.scheduler._configuration_resources.rebuild) as rebuild,
            patch.object(self.scheduler, "_resolved_resource_week", wraps=self.scheduler._resolved_resource_week) as resolve,
        ):
            await self.set_color(COLOR)
            published = self.scheduler.get_configuration_resources()
            self.assertEqual(published["block_presets"][0]["color"], COLOR)
            self.assertEqual(published["configuration_revision"], 1)
            self.assertEqual(published["resolved_block_metadata"], before["resolved_block_metadata"])
            self.assertEqual(published["effective_schedules"], before["effective_schedules"])
            await self.set_color(None)
            reschedule.assert_not_called()
            reconcile.assert_not_awaited()
            validate.assert_not_called()
            self.scheduler._prepare_runtime_projection(configuration=True)
            rebuild.assert_not_called()
            resolve.assert_not_called()
        self.assertEqual(self.climate.calls, [])
        self.assertEqual(projection.configuration_revision, generation)
        self.assertIs(projection.schedules[ENTITY], prepared)
        self.assertEqual(projection.authority_context(ENTITY), authority)
        self.assertEqual(projection.completion_contexts[ENTITY], completion)
        self.assertEqual(self.scheduler.get_configuration_resources()["block_presets"], before["block_presets"])

    async def test_restart_and_climate_only_service_preserve_color(self):
        await self.set_color(COLOR)
        await self.scheduler.async_update_block_preset("comfort", {"temperature": 22})
        restored = normalize_schedule_data(serialize_schedule_data(self.data), [ENTITY])
        self.assertEqual(restored["block_presets"][0]["config"]["temperature"], 22)
        self.assertEqual(restored["block_presets"][0]["color"], COLOR)

    async def test_older_client_edit_keeps_color_and_explicit_null_removes_it(self):
        runtime = {"scheduler": self.scheduler, "storage": SimpleNamespace(temperature_migration_required=False)}
        connection = SimpleNamespace(send_result=Mock(), send_error=Mock())
        msg = {"id": 1, "key": "comfort", "name": "Comfort", "config": CONFIG}
        with (
            patch.object(api, "_get_runtime", return_value=runtime),
            patch.object(api, "_build_schedule_response", side_effect=lambda runtime: self.scheduler.get_configuration_resources()),
        ):
            await api.ws_set_block_preset(None, connection, {**msg, "expected_revision": 0, "color": COLOR})
            await api.ws_set_block_preset(None, connection, {**msg, "expected_revision": 1, "name": "Daytime"})
            self.assertEqual(self.data["block_presets"][0]["name"], "Daytime")
            self.assertEqual(self.data["block_presets"][0]["color"], COLOR)
            await api.ws_set_block_preset(None, connection, {**msg, "expected_revision": 2, "color": None})
            self.assertNotIn("color", self.data["block_presets"][0])
        connection.send_error.assert_not_called()
        self.assertEqual(connection.send_result.call_count, 3)

    async def test_create_without_color_and_reject_invalid_values(self):
        await self.scheduler.async_set_block_preset("Night", {"action": "turn_off"}, expected_revision=0)
        self.assertNotIn("color", self.data["block_presets"][1])
        for invalid in ("#abc", "#12345678", "orange", "", False, 123, "#123456\n"):
            with self.subTest(color=invalid), self.assertRaisesRegex(ValueError, "#RRGGBB"):
                await self.set_color(invalid)
        self.assertNotIn("color", self.data["block_presets"][0])
        self.assertEqual(self.save_data.await_count, 1)

    async def test_failed_storage_does_not_publish_proposed_color(self):
        await self.set_color(COLOR)
        self.save_data.side_effect = RuntimeError("Storage unavailable")
        with self.assertRaisesRegex(RuntimeError, "Storage unavailable"):
            await self.set_color(None)
        self.assertEqual(self.data["block_presets"][0]["color"], COLOR)
        self.assertEqual(self.data["configuration_revision"], 1)
        self.assertEqual(self.scheduler.get_configuration_resources()["block_presets"][0]["color"], COLOR)

    async def test_pending_storage_exposes_only_the_committed_library_and_revision(self):
        writing = asyncio.Event()
        finish = asyncio.Event()

        async def hold_write():
            writing.set()
            await finish.wait()

        self.save_data.side_effect = hold_write
        pending = asyncio.create_task(self.set_color(COLOR))
        try:
            await asyncio.wait_for(writing.wait(), timeout=1)
            self.assertEqual(self.data["block_presets"][0]["color"], COLOR)
            for published in (self.scheduler.get_configuration_resources(), self.scheduler.get_published_configuration()):
                self.assertEqual(published["configuration_revision"], 0)
                self.assertNotIn("color", published["block_presets"][0])
        finally:
            finish.set()
            await pending
        for published in (self.scheduler.get_configuration_resources(), self.scheduler.get_published_configuration()):
            self.assertEqual(published["configuration_revision"], 1)
            self.assertEqual(published["block_presets"][0]["color"], COLOR)


class PortableBlockPresetColorTest(unittest.TestCase):
    def test_roundtrip_and_replacement_by_older_copy(self):
        data = _data()
        runtime = {
            "storage": SimpleNamespace(data=data, effective_temperature_unit=storage.CELSIUS),
            "entry": SimpleNamespace(options={}),
        }
        legacy = api._build_export_payload(runtime, ["block_presets"])
        data["block_presets"][0]["color"] = COLOR
        payload = api._build_export_payload(runtime, ["block_presets"])
        self.assertEqual(payload["model_version"], legacy["model_version"])
        self.assertEqual(payload["sections"]["block_presets"][0]["color"], COLOR)
        restored = api._build_import_data(runtime, payload, ["block_presets"])
        self.assertEqual(restored["block_presets"][0]["color"], COLOR)
        restored = api._build_import_data(runtime, legacy, ["block_presets"])
        self.assertNotIn("color", restored["block_presets"][0])
        payload["sections"]["block_presets"][0]["color"] = "#11223344"
        with self.assertRaisesRegex(ValueError, "#RRGGBB"):
            api._build_import_data(runtime, payload, ["block_presets"])
