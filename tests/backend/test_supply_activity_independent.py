"""Independent acceptance tests for configurable supply demand sources."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import uuid4

from .helpers import FakeHass, NOW
from custom_components.velair import api, shared_demand, storage
from custom_components.velair.room_groups import build_group_candidate, delivery_members


ACTIVITY = "thermostat_activity"
HYSTERESIS = "hysteresis"
PRIMARY = "climate.primary"
PEER = "climate.peer"


def supply(direction="heat", zones=None, **options):
    return {
        "id": direction,
        "name": direction.title(),
        "enabled": True,
        "switch_entity_id": f"switch.supply_{direction}",
        "direction": direction,
        "hysteresis": 0.3,
        "zones": {PRIMARY: {}} if zones is None else zones,
        **options,
    }


class SupplyActivityAcceptanceTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = FakeHass()
        self.hass.config.units = SimpleNamespace(temperature_unit="°C")
        self.now = NOW
        self.watched = {}
        self.timers = {}
        self.commands = []
        self.room_assist = {}
        self.disk = None
        self.backend = SimpleNamespace(async_load=self.read_store, async_save=self.write_store)
        for module, attribute, replacement in (
            (storage, "Store", lambda *_: self.backend),
            (shared_demand.dt_util, "now", lambda: self.now),
            (shared_demand, "async_track_state_change_event", self.watch_states),
            (shared_demand, "async_track_point_in_time", self.watch_timer),
        ):
            self.enterContext(patch.object(module, attribute, replacement))
        self.enterContext(patch.object(
            shared_demand.core, "Context", lambda: SimpleNamespace(id=uuid4().hex), create=True,
        ))
        self.hass.services.async_call = self.set_switch
        for direction in ("heat", "cool"):
            self.report(f"switch.supply_{direction}", "off")
        self.store = await self.open_store()
        self.controller = self.make_controller(self.store)

    def report(self, entity_id, mode, *, context=None, **attributes):
        old = self.hass.states.get(entity_id)
        new = SimpleNamespace(
            state=mode, attributes=attributes, context=context,
            last_changed=old.last_changed if old and old.state == mode else self.now,
        )
        self.hass.states[entity_id] = new
        if entity_id in self.watched:
            self.watched[entity_id](SimpleNamespace(data={
                "entity_id": entity_id, "old_state": old, "new_state": new,
            }))

    def watch_states(self, _hass, entity_ids, callback):
        self.watched.update(dict.fromkeys(entity_ids, callback))

        def unsubscribe():
            for entity_id in entity_ids:
                self.watched.pop(entity_id, None)

        return unsubscribe

    def watch_timer(self, _hass, callback, deadline):
        self.timers[callback] = deadline
        return lambda: self.timers.pop(callback, None)

    async def set_switch(self, domain, service, parameters, *, blocking, context):
        self.assertEqual(domain, "switch")
        self.assertTrue(blocking)
        entity_id = parameters["entity_id"]
        self.commands.append((entity_id, service))
        self.report(entity_id, {"turn_on": "on", "turn_off": "off"}[service], context=context)

    async def read_store(self):
        return deepcopy(self.disk)

    async def write_store(self, data):
        self.disk = deepcopy(data)

    async def open_store(self):
        instance = storage.VelairStorage(self.hass, "qa-entry")
        await instance.async_load([PRIMARY, PEER])
        return instance

    def make_controller(self, store):
        scheduler = SimpleNamespace(
            _data=store.data,
            get_shared_demand_room_assist=lambda entity_id: self.room_assist.get(entity_id, {}),
            physical_members=lambda entity_id: delivery_members(store.data, entity_id),
        )
        controller = shared_demand.SharedDemandController(
            self.hass, store.data, store.async_save, scheduler,
        )
        self.addAsyncCleanup(controller.async_stop)
        return controller

    async def settle(self):
        for _ in range(10):
            worker = self.controller._task
            if worker is None:
                return
            await worker
        self.fail("Supply controller did not settle")

    async def configure(self, *groups):
        await self.controller.async_update_groups(list(groups))
        await self.controller.async_start()
        await self.settle()

    async def advance(self, seconds):
        self.now += timedelta(seconds=seconds)
        for callback, deadline in list(self.timers.items()):
            if callback in self.timers and deadline <= self.now:
                del self.timers[callback]
                callback(self.now)
        await self.settle()

    def status(self, direction="heat"):
        return self.controller.get_statuses()[direction]

    def zone(self, direction="heat", entity_id=PRIMARY):
        return self.status(direction)["zones"][entity_id]

    async def test_reported_direction_selects_supply_without_temperature_data(self):
        self.report(PRIMARY, "heat_cool", hvac_action="idle")
        await self.configure(supply(demand_source=ACTIVITY), supply("cool", demand_source=ACTIVITY))
        for action, heat, cool in (
            ("heating", True, False), ("cooling", False, True),
            ("idle", False, False), ("off", False, False),
            ("fan", False, False), ("drying", False, False),
            ("unknown", None, None), (None, None, None),
        ):
            with self.subTest(action=action):
                self.report(PRIMARY, "heat_cool", **({} if action is None else {"hvac_action": action}))
                await self.settle()
                for direction, demand in (("heat", heat), ("cool", cool)):
                    result = self.zone(direction)
                    self.assertIs(result["demand"], demand)
                    self.assertEqual(result["source"], ACTIVITY)
                    if demand is None:
                        self.assertEqual(result["reason"], "missing_hvac_action")
                    state = self.hass.states[f"switch.supply_{direction}"].state
                    self.assertEqual(state, "on" if demand is True else "off")
        self.report(PRIMARY, "off", hvac_action="heating")
        await self.settle()
        self.assertIs(self.zone()["demand"], False)
        self.report(PRIMARY, "cool", hvac_action="heating")
        await self.settle()
        self.assertIs(self.zone()["demand"], False)
        self.assertEqual(self.hass.states["switch.supply_heat"].state, "off")

    async def test_unknown_activity_yields_to_hysteresis_peer_and_inheritance_is_live(self):
        self.report(PRIMARY, "heat", current_temperature=15, temperature=21)
        self.report(PEER, "heat", current_temperature=20.5, temperature=21, hvac_action="heating")
        zones = {PRIMARY: {}, PEER: {"demand_source": HYSTERESIS, "hysteresis": 0.8}}
        await self.configure(supply(zones=zones, demand_source=ACTIVITY))
        self.assertIsNone(self.zone()["demand"])
        self.assertIs(self.zone(entity_id=PEER)["demand"], False)
        self.assertNotEqual(self.zone(entity_id=PEER)["source"], ACTIVITY)
        self.assertEqual(self.commands, [])

        self.report(PEER, "heat", current_temperature=20.1, temperature=21, hvac_action="idle")
        await self.settle()
        self.assertIs(self.zone(entity_id=PEER)["demand"], True)
        self.assertIsNone(self.zone()["demand"])
        self.assertEqual(self.commands, [("switch.supply_heat", "turn_on")])

        self.report(PEER, "heat", current_temperature=21, temperature=21, hvac_action="idle")
        await self.settle()
        self.assertEqual(self.commands[-1], ("switch.supply_heat", "turn_off"))
        await self.configure(supply(zones=zones, demand_source=HYSTERESIS))
        self.assertIs(self.zone()["demand"], True)
        self.assertEqual(self.commands[-1], ("switch.supply_heat", "turn_on"))

    async def test_attribute_only_interruptions_obey_existing_output_delays(self):
        def action(value):
            self.report(PRIMARY, "cool", hvac_action=value, current_temperature=28, temperature=22)

        action(None)
        switch = "switch.supply_cool"
        await self.configure(supply("cool", demand_source=ACTIVITY, minimum_off_seconds=20,
                                    on_delay_seconds=10, off_delay_seconds=5))
        self.assertEqual(self.commands, [])
        action("cooling")
        await self.settle()
        self.assertEqual(self.status("cool")["status"], "minimum_off")
        await self.advance(15)
        action("unknown")
        await self.settle()
        self.assertIsNone(self.zone("cool")["demand"])
        await self.advance(2)
        action("cooling")
        await self.settle()
        self.assertEqual(self.status("cool")["status"], "on_delay")
        await self.advance(9)
        self.assertEqual(self.commands, [])
        await self.advance(1)
        self.assertEqual(self.commands, [(switch, "turn_on")])
        action(None)
        await self.settle()
        self.assertEqual(self.status("cool")["status"], "off_delay")
        await self.advance(4)
        self.assertEqual(len(self.commands), 1)
        await self.advance(1)
        self.assertEqual(self.commands[-1], (switch, "turn_off"))

    async def test_committed_room_assist_keeps_authority_over_activity(self):
        self.room_assist[PRIMARY] = {"active": True, "valid": True, "direction": "heat", "demand": False}
        self.report(PRIMARY, "heat", hvac_action="heating")
        await self.configure(supply(demand_source=ACTIVITY))
        self.assertEqual(self.zone()["source"], "room_assist")
        self.assertIs(self.zone()["demand"], False)
        self.assertEqual(self.commands, [])

        self.room_assist[PRIMARY]["demand"] = True
        self.report(PRIMARY, "heat", hvac_action="idle")
        await self.settle()
        self.assertEqual(self.zone()["source"], "room_assist")
        self.assertIs(self.zone()["demand"], True)
        self.assertEqual(self.commands, [("switch.supply_heat", "turn_on")])

    async def test_saved_choices_survive_restart_and_portability(self):
        zones = {PRIMARY: {}, PEER: {"demand_source": HYSTERESIS, "hysteresis": 0.8}}
        cool_zone = {PEER: {"demand_source": ACTIVITY}}
        self.report(PRIMARY, "heat", current_temperature=20, temperature=21, hvac_action="idle")
        self.report(PEER, "heat_cool", current_temperature=20.5, target_temp_low=21,
                    target_temp_high=25, hvac_action="idle")
        await self.configure(supply(zones=zones, demand_source=ACTIVITY), supply("cool", zones=cool_zone))
        await self.controller.async_stop()
        restarted = await self.open_store()
        self.controller = self.make_controller(restarted)
        await self.controller.async_start()
        await self.settle()
        self.assertIs(self.zone()["demand"], False)
        self.assertIs(self.zone(entity_id=PEER)["demand"], False)
        self.assertEqual(self.zone("cool", PEER)["source"], ACTIVITY)

        entry = SimpleNamespace(options={}, data={})
        payload = api._build_export_payload({"storage": restarted, "entry": entry}, ["settings"])
        self.assertEqual(payload["model_version"], 34)
        self.disk = None
        fresh = await self.open_store()
        runtime = {"storage": fresh, "scheduler": SimpleNamespace(), "entry": entry}
        settings = api._build_import_data(runtime, payload, ["settings"])["settings"]
        heat, cool = settings["shared_demand_groups"]
        self.assertEqual(heat["demand_source"], ACTIVITY)
        self.assertEqual(heat["zones"], zones)
        self.assertEqual(cool.get("demand_source", HYSTERESIS), HYSTERESIS)
        self.assertEqual(cool["zones"], cool_zone)
        self.assertFalse(heat["enabled"])
        self.assertTrue(heat["suspended"])

        legacy = deepcopy(payload)
        legacy["model_version"] = 24
        legacy["sections"]["settings"]["shared_demand_groups"] = [supply()]
        restored, = api._build_import_data(runtime, legacy, ["settings"])["settings"]["shared_demand_groups"]
        self.assertEqual(restored["zones"], {PRIMARY: {}})
        await self.controller.async_stop()
        self.controller = self.make_controller(fresh)
        await self.configure({**restored, "enabled": True, "suspended": False})
        self.assertIs(self.zone()["demand"], True)
        self.assertEqual(self.commands, [("switch.supply_heat", "turn_on")])
        unchanged = api._build_export_payload(runtime, ["settings"])
        self.assertEqual(unchanged["model_version"], 33)

    async def test_room_group_uses_reports_only_from_its_physical_delivery_members(self):
        group_id = "group.thermostats"
        group = {
            "id": group_id, "name": "Thermostats", "members": [PRIMARY, PEER],
            "temperature_entity_id": PRIMARY, "delivery_mode": "selected", "delivery_entity_id": PRIMARY,
        }
        candidate, _ = build_group_candidate(self.store.data, [PRIMARY, PEER], group, PRIMARY)
        self.store.data.update(candidate)
        self.report(PRIMARY, "heat", hvac_action="idle")
        self.report(PEER, "heat", hvac_action="heating")
        await self.configure(supply(zones={group_id: {}}, demand_source=ACTIVITY))
        self.assertIs(self.zone(entity_id=group_id)["demand"], False)
        self.assertEqual(self.commands, [])

        self.store.data["room_groups"][group_id]["delivery_mode"] = "all"
        self.controller.reconfigure()
        await self.settle()
        self.assertIs(self.zone(entity_id=group_id)["demand"], True)
        self.report(PRIMARY, "heat", hvac_action="unknown")
        await self.settle()
        self.assertIs(self.zone(entity_id=group_id)["demand"], True)
        self.report(PEER, "heat", hvac_action="idle")
        await self.settle()
        self.assertIsNone(self.zone(entity_id=group_id)["demand"])
        self.assertEqual(self.zone(entity_id=group_id)["reason"], "missing_hvac_action")
        self.assertEqual(self.commands, [("switch.supply_heat", "turn_on"), ("switch.supply_heat", "turn_off")])
