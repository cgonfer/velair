"""Outdoor sensor references must remain separate from per-zone choices."""

from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from .helpers import FakeClimateManager, FakeHass, NOW, VelairScheduler, scheduler_module
from custom_components.velair import api, storage
from custom_components.velair.const import SIGNAL_COMFORT_UPDATED
from custom_components.velair.models import normalize_schedule_data, serialize_schedule_data
from custom_components.velair.room_groups import build_group_candidate


HEAT, COOL, EXTERNAL = CLIMATES = ["climate.office", "climate.lounge", "climate.guest"]
TEMP = "use_global_outdoor_temperature"
HUM = "use_global_outdoor_humidity"
LOCAL_T = "outdoor_temperature_entity_id"
LOCAL_H = "outdoor_humidity_entity_id"
FIELDS = ["comfort_temperature", "comfort_humidity", "preconditioning_temperature"]


def sources(temperature="sensor.garden", humidity="sensor.rain"):
    return {"outdoor_sensors": {
        "temperature_entity_id": temperature, "humidity_entity_id": humidity,
    }}


class OutdoorReferenceTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        clock = patch.object(scheduler_module.dt_util, "now", return_value=NOW)
        clock.start()
        self.addCleanup(clock.stop)
        self.hass = FakeHass()
        self.manager = FakeClimateManager()
        self.manager.temperature_unit = lambda _: "°C"
        for entity, mode in zip(CLIMATES, ["heat", "cool", "off"]):
            self.hass.states[entity] = SimpleNamespace(
                state=mode, last_reported=NOW, attributes={
                    "current_temperature": 21, "current_humidity": 45,
                    "temperature": 22, "hvac_modes": ["off", "heat", "cool"],
                })
        for entity, value, unit in [
            ("sensor.garden", "59", "°F"), ("sensor.roof", "10", "°C"),
            ("sensor.patio", "20", "°C"), ("sensor.rain", "67", "%"),
            ("sensor.dry", "32", "%"),
        ]:
            self.hass.states[entity] = SimpleNamespace(
                state=value, attributes={"unit_of_measurement": unit}, last_reported=NOW)
        self.store = SimpleNamespace(async_load=AsyncMock(return_value=None), async_save=AsyncMock())
        with patch.object(storage, "Store", return_value=self.store):
            self.storage = storage.VelairStorage(self.hass, "outdoor-test")
        await self.storage.async_load(CLIMATES)
        self.data = self.storage.data
        for entity in [HEAT, COOL]:
            self.data["zones"][entity]["comfort"].update(
                enabled=True, outdoor_comparison_enabled=True,
                outdoor_temperature_entity_id="sensor.garden",
                outdoor_humidity_entity_id="sensor.dry")
            self.data["zones"][entity]["preconditioning"].update(
                use_outdoor_temperature=True, outdoor_temperature_entity_id="sensor.patio")
        self.scheduler = VelairScheduler(self.hass, self.data, self.manager, self.storage.async_save)
        self.addAsyncCleanup(self.scheduler.async_stop)

    def readings(self, entity):
        outdoor = self.scheduler.get_comfort_assessment(entity)["outdoor"]
        preconditioning = self.scheduler._prepared_preconditioning(entity)
        return (
            outdoor["temperature"]["value"], outdoor["humidity"]["value"],
            self.scheduler._outdoor_temperature(entity, preconditioning),
        )

    async def apply_request(self, **payload):
        runtime = {
            "storage": self.storage, "scheduler": self.scheduler,
            "entry": SimpleNamespace(options={}, data={"climate_entities": CLIMATES}),
        }
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_apply_outdoor_sensors(self.hass, conn, {
                "id": 8, "type": "velair/apply_outdoor_sensors",
                "expected_revision": self.data["configuration_revision"], **payload,
            })
        return conn

    async def test_exact_pairs_are_saved_together_and_follow_only_their_own_source(self):
        await self.scheduler.async_update_settings(sources())
        revision = self.data["configuration_revision"]
        expected = deepcopy(self.data["zones"])
        expected[HEAT]["comfort"][HUM] = True
        expected[COOL]["comfort"][TEMP] = True
        expected[HEAT]["preconditioning"][TEMP] = True
        expected[EXTERNAL]["preconditioning"][TEMP] = True  # Off, locally managed.
        self.store.async_save.reset_mock()
        assignments = [
            {"zone_id": HEAT, "field": "comfort_humidity", "replace_custom": True},
            {"zone_id": COOL, "field": "comfort_temperature"},
            {"zone_id": HEAT, "field": "preconditioning_temperature", "replace_custom": True},
            {"zone_id": EXTERNAL, "field": "preconditioning_temperature"},
            {"zone_id": COOL, "field": "comfort_humidity"},  # Different local source, no consent.
        ]
        conn = await self.apply_request(assignments=assignments)
        conn.send_error.assert_not_called()
        conn.send_result.assert_called_once()
        self.assertEqual(conn.send_result.call_args.args[1]["configuration_revision"], revision + 1)
        self.store.async_save.assert_awaited_once()
        self.assertEqual(self.data["zones"], expected)
        loaded = normalize_schedule_data(self.store.async_save.await_args.args[0], CLIMATES)
        self.assertEqual(loaded["zones"], expected)
        self.assertEqual(self.readings(HEAT), (15, 67, 15))
        self.assertEqual(self.readings(COOL), (15, 32, 20))

        repeated = await self.apply_request(assignments=assignments)
        repeated.send_error.assert_not_called()
        self.store.async_save.assert_awaited_once()
        stale = await self.apply_request(assignments=assignments, expected_revision=revision)
        self.assertEqual(stale.send_error.call_args.args[1], "revision_conflict")
        self.store.async_save.assert_awaited_once()
        await self.scheduler.async_update_settings(sources("sensor.roof"))
        self.assertEqual(self.readings(HEAT), (15, 67, 10))
        self.assertEqual(self.readings(COOL), (10, 32, 20))
        self.assertFalse(self.manager.calls)

    async def test_mixed_group_replacement_does_not_spread_to_other_fields_or_members(self):
        room = "group.room"
        self.data["zones"][HEAT]["comfort"][LOCAL_T] = "sensor.roof"
        self.data["zones"][COOL]["comfort"][LOCAL_H] = None
        group = {"id": room, "name": "Room", "members": [HEAT, COOL],
                 "temperature_entity_id": HEAT, "delivery_mode": "all"}
        grouped, _ = build_group_candidate(self.data, CLIMATES, group, HEAT)
        grouped["zones"][EXTERNAL]["execution"] = {"type": "external", "provider": "qa"}
        save = AsyncMock()
        scheduler = VelairScheduler(self.hass, grouped, self.manager, save)
        self.addAsyncCleanup(scheduler.async_stop)
        await scheduler.async_update_settings(sources())
        save.reset_mock()
        revision = grouped["configuration_revision"]
        before = deepcopy(grouped)
        assignments = [
            {"zone_id": room, "field": "comfort_temperature", "replace_custom": True},
            {"zone_id": room, "field": "comfort_humidity"},
            {"zone_id": EXTERNAL, "field": "preconditioning_temperature"},
        ]
        # A stale physical member ID cannot silently widen consent to its room.
        with self.assertRaises(ValueError):
            await scheduler.async_apply_outdoor_sensors(expected_revision=revision, assignments=[
                *assignments, {"zone_id": HEAT, "field": "preconditioning_temperature"},
            ])
        save.assert_not_awaited()
        self.assertEqual(grouped, before)
        await scheduler.async_apply_outdoor_sensors(expected_revision=revision, assignments=assignments)
        save.assert_awaited_once()
        expected = before["member_comfort"]
        expected[HEAT][TEMP] = True
        expected[COOL].update({TEMP: True, HUM: True})
        self.assertEqual(grouped["member_comfort"], expected)
        self.assertEqual(grouped["zones"], before["zones"])
        self.assertFalse(self.manager.calls)

    async def test_failed_write_rolls_back_both_comfort_fields_and_other_zone_preparation(self):
        await self.scheduler.async_update_settings(sources())
        before = deepcopy(self.data)
        self.store.async_save.reset_mock()
        self.store.async_save.side_effect = OSError("disk full")
        assignments = [
            {"zone_id": HEAT, "field": "comfort_humidity", "replace_custom": True},
            {"zone_id": COOL, "field": "preconditioning_temperature", "replace_custom": True},
            {"zone_id": HEAT, "field": "comfort_temperature"},
        ]
        with self.assertRaises(OSError):
            await self.apply_request(assignments=assignments)
        self.store.async_save.assert_awaited_once()
        self.assertEqual(self.data, before)
        self.assertEqual(self.readings(HEAT), (15, 32, 20))
        self.assertEqual(self.readings(COOL), (15, 32, 20))
        self.store.async_save.side_effect = None
        retry = await self.apply_request(assignments=assignments)
        retry.send_error.assert_not_called()
        self.assertTrue(self.data["zones"][HEAT]["comfort"][TEMP])
        self.assertTrue(self.data["zones"][HEAT]["comfort"][HUM])
        self.assertEqual(self.readings(COOL), (15, 32, 15))
        self.assertFalse(self.manager.calls)

    async def test_mixed_references_rebind_after_restart_without_falling_back(self):
        await self.scheduler.async_update_settings(sources())
        await self.scheduler.async_update_settings(sources("sensor.roof"))
        for entity in [HEAT, COOL]:
            self.assertEqual(self.readings(entity), (15, 32, 20))
        await self.scheduler.async_update_zone_comfort(HEAT, {HUM: True})
        await self.scheduler.async_update_zone_preconditioning(HEAT, {TEMP: True})
        await self.scheduler.async_update_zone_comfort(COOL, {TEMP: True})
        self.assertEqual(self.readings(HEAT), (15, 67, 10))
        self.assertEqual(self.readings(COOL), (10, 32, 20))

        saved = deepcopy(self.store.async_save.await_args.args[0])
        self.store.async_load.return_value = saved
        await self.scheduler.async_stop()
        await self.storage.async_load(CLIMATES + ["climate.new"])
        self.scheduler = VelairScheduler(
            self.hass, self.storage.data, self.manager, self.storage.async_save)
        self.addAsyncCleanup(self.scheduler.async_stop)
        self.assertEqual(self.readings(HEAT), (15, 67, 10))
        self.assertEqual(self.readings(COOL), (10, 32, 20))
        self.assertFalse(self.storage.data["zones"]["climate.new"]["comfort"].get(TEMP))
        await self.scheduler.async_update_settings(sources(None, None))
        self.assertEqual(self.readings(HEAT), (15, None, None))
        self.assertEqual(self.readings(COOL), (None, 32, 20))
        await self.scheduler.async_update_settings(sources("sensor.patio"))
        self.assertEqual(self.readings(COOL), (20, 32, 20))
        await self.scheduler.async_update_zone_comfort(COOL, {TEMP: False})
        await self.scheduler.async_update_zone_preconditioning(HEAT, {TEMP: False})
        await self.scheduler.async_update_settings(sources("sensor.roof"))
        self.assertEqual(self.readings(COOL), (15, 32, 20))
        self.assertEqual(self.readings(HEAT), (15, 67, 20))
        self.assertFalse(self.manager.calls)

    async def test_bulk_websocket_keeps_dormant_ids_and_protects_later_local_edits(self):
        runtime = {
            "storage": self.storage, "scheduler": self.scheduler,
            "entry": SimpleNamespace(options={}, data={"climate_entities": CLIMATES}),
        }
        conn = SimpleNamespace(send_result=Mock(), send_error=Mock())
        with patch.object(api, "_get_runtime", return_value=runtime):
            await api.ws_update_settings(self.hass, conn, {
                "id": 1, "type": "velair/update_settings", **sources(),
                "expected_revision": self.data["configuration_revision"],
            })
            conn.send_error.assert_not_called()
            response = conn.send_result.call_args.args[1]
            self.assertEqual(response["settings"]["outdoor_sensors"], sources()["outdoor_sensors"])
            apply = {
                "id": 2, "type": "velair/apply_outdoor_sensors",
                "zone_ids": [COOL], "fields": FIELDS, "replace_custom": False,
                "expected_revision": response["configuration_revision"],
            }
            conn.send_result.reset_mock()
            await api.ws_apply_outdoor_sensors(self.hass, conn, apply)
            conn.send_error.assert_not_called()
            response = conn.send_result.call_args.args[1]
            comfort = response["comfort_settings"][COOL]
            self.assertTrue(comfort[TEMP])
            self.assertFalse(comfort.get(HUM))
            self.assertEqual(comfort[LOCAL_T], "sensor.garden")
            self.assertFalse(response["zones"][COOL]["preconditioning"].get(TEMP))
            self.assertFalse(response["comfort_settings"][HEAT].get(TEMP))
            await self.scheduler.async_update_zone_comfort(COOL, {TEMP: False, LOCAL_T: "sensor.roof"})
            conn.send_result.reset_mock()
            await api.ws_apply_outdoor_sensors(self.hass, conn, {**apply, "replace_custom": True})
            conn.send_result.assert_not_called()
            self.assertEqual(conn.send_error.call_args.args[1], "revision_conflict")
        self.assertEqual(self.readings(COOL), (10, 32, 20))

    async def test_room_scope_preserves_independent_members_and_external_owner(self):
        group = {"id": "group.room", "name": "Room", "members": [HEAT, COOL],
                 "temperature_entity_id": HEAT, "delivery_mode": "all"}
        self.data["zones"][COOL]["comfort"][LOCAL_H] = None
        self.data["zones"][HEAT]["preconditioning"]["use_outdoor_temperature"] = False
        grouped, _ = build_group_candidate(self.data, CLIMATES, group, HEAT)
        grouped["zones"][EXTERNAL]["execution"] = {"type": "external", "provider": "qa"}
        s = VelairScheduler(self.hass, grouped, self.manager, AsyncMock())
        self.addAsyncCleanup(s.async_stop)
        await s.async_update_settings(sources())

        async def apply(zones, fields, replace=False):
            await s.async_apply_outdoor_sensors(
                zones, fields, replace_custom=replace,
                expected_revision=grouped["configuration_revision"])

        await apply(["group.room", EXTERNAL], FIELDS)
        await apply(["group.room", EXTERNAL], FIELDS)
        self.assertFalse(s.get_comfort_settings()[HEAT].get(HUM))
        self.assertTrue(s.get_comfort_settings()[COOL][HUM])
        self.assertTrue(s.get_comfort_settings()[EXTERNAL][TEMP])
        self.assertFalse(s.get_comfort_settings()[EXTERNAL]["enabled"])
        self.assertFalse(s.get_comfort_settings()[EXTERNAL]["outdoor_comparison_enabled"])
        self.assertFalse(grouped["zones"][EXTERNAL]["preconditioning"].get(TEMP))
        self.assertFalse(grouped["zones"]["group.room"]["preconditioning"].get(TEMP))
        await apply(["group.room"], ["preconditioning_temperature"], True)
        loaded = normalize_schedule_data(serialize_schedule_data(grouped), CLIMATES)
        config = loaded["zones"]["group.room"]["preconditioning"]
        self.assertTrue(config[TEMP])
        self.assertEqual(config[LOCAL_T], "sensor.patio")
        self.assertFalse(config["use_outdoor_temperature"])
        self.assertFalse(config["enabled"])
        self.assertFalse(loaded["member_comfort"][HEAT].get(HUM))
        self.assertEqual(loaded["member_comfort"][HEAT][LOCAL_H], "sensor.dry")
        self.assertTrue(loaded["member_comfort"][COOL][HUM])
        self.assertFalse(self.manager.calls)

    async def test_invalid_or_failed_bulk_never_partially_commits(self):
        await self.scheduler.async_update_settings(sources(humidity=None))
        before = deepcopy(self.data)
        self.store.async_save.reset_mock()
        for zones, fields in [
            ([HEAT, "climate.unmanaged"], [FIELDS[0]]),
            ([HEAT], [FIELDS[0], "unknown"]),
            ([HEAT], FIELDS),
        ]:
            with self.subTest(zones=zones, fields=fields), self.assertRaises(ValueError):
                await self.scheduler.async_apply_outdoor_sensors(
                    zones, fields, expected_revision=before["configuration_revision"])
            self.assertEqual(self.data, before)
        with self.assertRaises(ValueError):
            await self.scheduler.async_update_settings(sources("climate.outside"))
        self.store.async_save.assert_not_awaited()
        self.store.async_save.side_effect = OSError("disk full")
        with self.assertRaises(OSError):
            await self.scheduler.async_apply_outdoor_sensors(
                [HEAT, COOL], [FIELDS[0], FIELDS[2]], replace_custom=True,
                expected_revision=before["configuration_revision"])
        self.assertEqual(self.data, before)
        self.assertEqual(self.readings(COOL), (15, 32, 20))
        self.assertFalse(self.manager.calls)

    async def test_live_sensor_updates_move_only_linked_subscribers(self):
        await self.scheduler.async_update_settings(sources())
        await self.scheduler.async_update_zone_preconditioning(
            HEAT, {"enabled": True, TEMP: True})
        await self.scheduler.async_update_zone_comfort(HEAT, {TEMP: True, HUM: True})
        await self.scheduler.async_update_settings({
            "outdoor_sensors": {"temperature_entity_id": "sensor.roof"},
        })
        self.assertEqual(self.readings(HEAT), (10, 67, 10))
        self.hass.states["sensor.roof"].state = "unavailable"
        with patch.object(scheduler_module, "async_dispatcher_send") as send:
            self.scheduler._handle_comfort_state_change(
                SimpleNamespace(data={"entity_id": "sensor.roof"}))
            send.assert_called_once_with(self.hass, SIGNAL_COMFORT_UPDATED, frozenset({HEAT}))
            self.assertEqual(self.readings(HEAT), (None, 67, None))
            send.reset_mock()
            self.hass.states["sensor.garden"].state = "77"
            self.scheduler._handle_comfort_state_change(
                SimpleNamespace(data={"entity_id": "sensor.garden"}))
            send.assert_called_once_with(self.hass, SIGNAL_COMFORT_UPDATED, frozenset({COOL}))
            self.assertEqual(self.readings(COOL), (25, 32, 20))
            self.assertEqual(self.readings(HEAT), (None, 67, None))
        self.assertFalse(self.manager.calls)
