"""One thermal decision coordinates climate and shared-source deadlines."""
from datetime import timedelta
import unittest

from . import test_shared_demand as fixtures


class EquipmentShutdownSupplyTests(unittest.IsolatedAsyncioTestCase):
    setUp = fixtures.SharedDemandRuntimeTests.setUp
    asyncTearDown = fixtures.SharedDemandRuntimeTests.asyncTearDown
    start = fixtures.SharedDemandRuntimeTests.start
    flush = fixtures.SharedDemandRuntimeTests.flush
    demand = fixtures.SharedDemandRuntimeTests.demand

    def now(self, seconds):
        fixtures.module.dt_util.now.return_value = fixtures.NOW + timedelta(seconds=seconds)

    def at(self, seconds):
        return (fixtures.NOW + timedelta(seconds=seconds)).isoformat()

    def shutdown(self, *, demand=True, ready=False, ready_at=None, hold_until=None, direction="heat"):
        self.assist = dict(active=True, valid=True, direction=direction, demand=demand,
                           shutdown_controlled=True, thermal_demand=demand, ready=ready,
                           ready_at=self.at(ready_at) if ready_at is not None else None,
                           hold_until=self.at(hold_until) if hold_until is not None else None,
                           equipment_state="heat" if ready or hold_until is not None else "off")

    async def refresh(self, seconds):
        self.now(seconds)
        self.controller.request_refresh()
        await self.flush()

    def settings(self, **changes):
        self.data["settings"]["shared_demand_groups"][0].update(**changes)

    async def test_owned_off_starts_supply_confirmation_before_terminal_is_ready(self):
        self.hass.states["climate.room"] = fixtures.state("off")
        self.shutdown(ready_at=60)
        self.settings(on_delay_seconds=20)
        await self.start()
        self.assertEqual(self.controller._demand_since["boiler"], fixtures.NOW)
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(60))
        self.assertEqual(self.controller.get_statuses()["boiler"]["status"], "waiting_for_room")
        await self.refresh(20)
        self.assertFalse(self.calls)
        self.shutdown(ready=True)
        self.hass.states["climate.room"] = fixtures.state("heat")
        await self.refresh(60)
        self.assertEqual([call[1] for call in self.calls], ["turn_on"])

    async def test_source_own_minimum_off_runs_in_parallel(self):
        self.hass.states["switch.boiler"].last_changed = fixtures.NOW
        self.shutdown(ready_at=60)
        self.settings(on_delay_seconds=20, minimum_off_seconds=80)
        await self.start()
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(80))
        self.shutdown(ready=True)
        await self.refresh(60)
        self.assertFalse(self.calls)
        await self.refresh(80)
        self.assertEqual(self.calls[-1][1], "turn_on")

    async def test_timer_expiry_cannot_claim_terminal_delivery(self):
        self.shutdown(ready_at=60)
        await self.start()
        await self.refresh(60)
        self.assertFalse(self.calls)
        self.assertEqual(self.controller.get_statuses()["boiler"]["status"], "waiting_for_room")
        self.assertNotIn("boiler", self.controller._timers)

    async def test_minimum_on_and_supply_off_delay_overlap(self):
        self.hass.states["switch.boiler"] = fixtures.state("on")
        self.shutdown(demand=False, hold_until=60)
        self.settings(off_delay_seconds=20)
        await self.start()
        self.assertEqual(self.controller._no_demand_since["boiler"], fixtures.NOW)
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(60))
        await self.refresh(20)
        self.assertFalse(self.calls)
        self.shutdown(demand=False)
        await self.refresh(60)
        self.assertEqual([call[1] for call in self.calls], ["turn_off"])

    async def test_longer_off_delay_is_not_restarted_after_climate_hold(self):
        self.hass.states["switch.boiler"] = fixtures.state("on")
        self.shutdown(demand=False, hold_until=20)
        self.settings(off_delay_seconds=60)
        await self.start()
        self.shutdown(demand=False)
        await self.refresh(20)
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(60))
        await self.refresh(60)
        self.assertEqual(self.calls[-1][1], "turn_off")

    async def test_minimum_on_hold_cannot_start_previously_off_source(self):
        self.shutdown(demand=False, hold_until=60)
        self.settings(off_delay_seconds=20)
        await self.start()
        self.assertFalse(self.calls)
        self.assertFalse(self.controller._timers)

    async def test_returning_demand_cancels_pending_source_stop(self):
        self.hass.states["switch.boiler"] = fixtures.state("on")
        self.shutdown(demand=False, hold_until=60)
        self.settings(off_delay_seconds=20)
        await self.start()
        self.shutdown(ready=True)
        await self.refresh(30)
        self.assertFalse(self.calls)
        self.assertFalse(self.controller._timers)
        self.assertNotIn("boiler", self.controller._no_demand_since)

    async def test_unusable_terminal_does_not_hold_source_on_forever(self):
        self.hass.states["switch.boiler"] = fixtures.state("on")
        self.shutdown(ready_at=60)
        self.settings(on_delay_seconds=20, off_delay_seconds=10)
        await self.start()
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(10))
        await self.refresh(10)
        self.assertEqual(self.calls[-1][1], "turn_off")
        self.assertEqual(self.controller._demand_since["boiler"], fixtures.NOW)
        self.hass.states["switch.boiler"] = fixtures.state("off")
        self.shutdown(ready=True)
        await self.refresh(60)
        self.assertEqual([call[1] for call in self.calls], ["turn_off", "turn_on"])

    async def test_unusable_stop_clock_survives_unknown_and_renewed_raw_requests(self):
        self.hass.states["switch.boiler"] = fixtures.state("on")
        self.shutdown(ready_at=60)
        self.settings(off_delay_seconds=20)
        await self.start()
        self.assist["valid"] = False
        await self.refresh(5)
        self.shutdown(ready_at=60)
        await self.refresh(10)
        self.assertEqual(self.controller._timers["boiler"][0].isoformat(), self.at(20))
        await self.refresh(20)
        self.assertEqual(self.calls[-1][1], "turn_off")

    async def test_other_room_keeps_source_active_and_handoff_preserves_clock(self):
        self.data["zones"]["climate.other"] = {"enabled": True}
        self.settings(zones={"climate.room": {}, "climate.other": {}}, on_delay_seconds=20)
        self.hass.states["climate.other"] = fixtures.state(temperature=22)
        self.shutdown(ready_at=60)
        self.scheduler.get_shared_demand_room_assist = lambda entity: self.assist if entity == "climate.room" else {"active": False}
        await self.start()
        self.hass.states["climate.other"] = fixtures.state(temperature=20)
        self.shutdown(demand=False, hold_until=60)
        await self.refresh(10)
        self.assertEqual(self.controller._demand_since["boiler"], fixtures.NOW)
        await self.refresh(20)
        self.assertEqual(self.calls[-1][1], "turn_on")

    async def test_legacy_off_and_invalid_owned_projection_do_not_request_source(self):
        self.hass.states["climate.room"] = fixtures.state("off")
        self.assist = dict(active=True, valid=True, direction="heat", demand=True)
        self.assertFalse(self.demand()["demand"])
        self.shutdown(ready=True)
        self.assist["valid"] = False
        self.assertIsNot(self.demand()["demand"], True)
        self.hass.states["climate.room"] = fixtures.state("unavailable")
        self.assertIsNone(self.demand()["demand"])

    async def test_opposite_direction_never_retains_or_starts_source(self):
        self.shutdown(demand=False, hold_until=60, direction="cool")
        self.hass.states["switch.boiler"] = fixtures.state("on")
        await self.start()
        self.assertEqual(self.calls[-1][1], "turn_off")

    async def test_cooling_has_same_parallel_start_contract(self):
        self.settings(direction="cool", on_delay_seconds=20)
        self.hass.states["climate.room"] = fixtures.state("off")
        self.shutdown(direction="cool", ready_at=60)
        await self.start()
        self.shutdown(direction="cool", ready=True)
        await self.refresh(60)
        self.assertEqual(self.calls[-1][1], "turn_on")
