"""Independent, requirements-first Boost priority and interaction acceptance tests.

P01-P16 were frozen with the parent before implementation inspection. Numeric
targets here are hand-calculated; ambiguous lifecycle transitions use an
equivalent absolute Boost as the explicit parity oracle. Fixture reuse supplies
HA transport and delayed observations only, never expected target values.
"""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_boost_return as fixture
from .test_climate_restore_delivery import _DelayedClimate
from .test_services import _ServiceRegistry
from .helpers import NOW, normalize_schedule_data
from custom_components.velair.models import default_planned_return
from custom_components.velair.services import async_setup_services


class _Rig:
    """Real ClimateManager, scheduler and transport; reports remain explicit."""

    track = fixture.BoostReturnTests.track
    save = fixture.BoostReturnTests.save
    make_scheduler = fixture.BoostReturnTests.make_scheduler
    drain = fixture.BoostReturnTests.drain
    close = fixture.BoostReturnTests.asyncTearDown

    async def open(self):
        await fixture.BoostReturnTests.asyncSetUp(self)
        await self.scheduler.async_stop()
        self.other = "climate.office"
        self.devices = {self.entity: self.device, self.other: _DelayedClimate("heat")}
        self.notices = []
        for entity, device in self.devices.items():
            device.reported.state = "heat"
            device.reported.attributes.update(temperature=20, min_temp=16, max_temp=30)
            device.device = deepcopy(device.reported)
            device.hass = self.hass
            self.hass.states[entity] = device.reported
        self.data = normalize_schedule_data(deepcopy(self.data), list(self.devices))
        for zone in self.data["zones"].values():
            zone["schedule"]["tuesday"] = [self.block(19)]
        self.make_scheduler()
        self.persisted.clear()

    @staticmethod
    def block(target, start="00:00", **options):
        return {"start": start, "action": "set_temperature", "temperature": target,
                "hvac_mode": "heat", **options}

    async def route_service(self, domain, service, data, **kwargs):
        if domain == "climate":
            await self.devices[data["entity_id"]].async_call(domain, service, data, **kwargs)
        elif domain == "persistent_notification":
            self.notices.append((service, deepcopy(data)))

    async def report(self, entity=None):
        for key in ([entity] if entity else list(self.devices)):
            device = self.devices[key]
            for observation in device.pending:
                previous = device.reported
                device.reported = observation
                self.hass.states[key] = observation
                self.manager.owned_state_change_fields(key, observation, previous)
                event = SimpleNamespace(data={"entity_id": key, "old_state": previous,
                                              "new_state": observation})
                for callback in list(self.callbacks):
                    callback(event)
            device.pending.clear()
        await self.drain()

    def state(self, *, entity=None, mode="heat", **attributes):
        entity = entity or self.entity
        device = self.devices[entity]
        device.reported.state = mode
        device.reported.attributes.update(attributes)
        device.device = deepcopy(device.reported)
        self.hass.states[entity] = device.reported

    def calls(self, entity=None):
        return [(service, data) for service, data, _ in
                self.devices[entity or self.entity].calls]

    def targets(self, entity=None):
        return [data for service, data in self.calls(entity) if service == "set_temperature"]

    def clear_calls(self):
        for device in self.devices.values():
            device.calls.clear()

    def override(self, entity=None):
        return self.data["zones"][entity or self.entity].get("override")

    async def boost(self, *, relative=True, target=22, offset=2, minutes=60,
                    entity=None, **options):
        await self.scheduler.async_set_zone_boost(
            entity or self.entity, None if relative else target,
            (self.now + timedelta(minutes=minutes)).isoformat(),
            **({"temperature_offset": offset} if relative else {}), **options,
        )

    async def human(self, target, *, policy="until_resumed"):
        await self.scheduler.async_update_external_change_policy(
            self.entity, {"action": policy})
        self.state(temperature=target)
        await self.scheduler.async_handle_external_climate_change(
            self.entity, changed_fields=["temperature"],
            previous={"temperature": 22}, current={"temperature": target},
            observed_snapshot={"hvac_mode": self.device.reported.state, "temperature": target})

    async def profiles(self):
        for key, a, b in (("base", 19, 19), ("changed", 17, 19), ("same", 19, 19)):
            await self.scheduler.async_set_profile({
                "key": key, "name": key, "zones": {
                    entity: {"behavior": "schedule", "schedule": {
                        **zone["schedule"], "tuesday": [self.block(target)]}}
                    for entity, target, zone in (
                        (self.entity, a, self.data["zones"][self.entity]),
                        (self.other, b, self.data["zones"][self.other]))}})
        await self.scheduler.async_activate_profile("base")
        await self.report()
        self.state(temperature=20)
        self.state(entity=self.other, temperature=20)
        self.clear_calls()


class RelativeBoostPriorityQA(unittest.IsolatedAsyncioTestCase):
    async def rig(self):
        rig = _Rig()
        await rig.open()
        self.addAsyncCleanup(rig.close)
        return rig

    async def asyncSetUp(self):
        self.r = await self.rig()

    def assert_target(self, target, *, rig=None, entity=None):
        r = rig or self.r
        self.assertTrue(r.targets(entity), r.calls(entity))
        self.assertEqual(r.targets(entity)[-1]["temperature"], target)
        self.assertEqual(r.devices[entity or r.entity].device.attributes["temperature"], target)

    def mutation_snapshot(self):
        r = self.r
        delivery = r.scheduler._climate_delivery
        return (deepcopy(r.data), deepcopy(r.persisted), deepcopy(r.calls()),
                deepcopy(r.notices), deepcopy(r.hass.bus.events),
                dict(delivery._generations), dict(delivery._eligible),
                dict(r.scheduler._boost_limit_notifications._owners))

    async def test_p01_each_named_pause_and_manual_reason_blocks_without_mutation(self):
        r = self.r
        for reason in ("window", "occupancy", "manual"):
            with self.subTest(reason=reason):
                if reason == "manual":
                    await r.scheduler.async_enter_manual_adjustment(r.entity)
                else:
                    await r.scheduler.async_pause_zone(r.entity, pause_id=reason)
                before = self.mutation_snapshot()
                with self.assertRaises(ValueError):
                    await r.boost()
                self.assertEqual(self.mutation_snapshot(), before)
                if reason == "manual":
                    await r.scheduler.async_resume_automatic_control(r.entity)
                else:
                    await r.scheduler.async_resume_zone(r.entity, pause_id=reason)

    async def test_p01_turn_off_pause_stays_off_when_boost_is_rejected(self):
        r = self.r
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        await r.report()
        r.clear_calls()
        before = self.mutation_snapshot()
        with self.assertRaises(ValueError):
            await r.boost()
        self.assertEqual(self.mutation_snapshot(), before)
        self.assertEqual(r.device.device.state, "off")

    async def test_p01_multiple_reasons_block_boost_without_any_partial_release(self):
        r = self.r
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        await r.scheduler.async_pause_zone(r.entity, pause_id="occupancy")
        await r.report()
        before = self.mutation_snapshot()
        with self.assertRaises(ValueError):
            await r.boost()
        self.assertEqual(self.mutation_snapshot(), before)
        self.assertEqual(len(r.data["zones"][r.entity]["pauses"]), 2)

    async def test_p02_turn_off_cancels_boost_and_old_expiry_cannot_restore(self):
        r = self.r
        await r.boost()
        await r.report()
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        await r.report()
        self.assertEqual(r.override()["type"], "pause")
        self.assertEqual(r.device.device.state, "off")
        r.clear_calls()
        r.now += timedelta(hours=2)
        await r.scheduler._handle_timer(r.now)
        await r.scheduler.async_apply_current_schedule()
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.state, "off")

    async def test_p02_manual_transition_cancels_boost_and_holds_live_target(self):
        r = self.r
        await r.boost()
        await r.report()
        await r.scheduler.async_enter_manual_adjustment(r.entity)
        self.assertEqual(r.override()["type"], "pause")
        self.assertEqual(r.scheduler.get_zone_runtime_statuses()[r.entity]["control_mode"], "manual")
        r.clear_calls()
        r.now += timedelta(hours=2)
        await r.scheduler._handle_timer(r.now)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.attributes["temperature"], 22)

    async def test_p03_independent_reasons_release_only_last_and_preserve_other_zone(self):
        r = self.r
        await r.boost(entity=r.other, offset=4)
        await r.report()
        other_boost = deepcopy(r.override(r.other))
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        await r.scheduler.async_pause_zone(r.entity, pause_id="occupancy")
        await r.report()
        r.clear_calls()
        await r.scheduler.async_resume_zone(r.entity, pause_id="missing")
        await r.scheduler.async_resume_zone(r.entity, pause_id="window")
        self.assertEqual([p["pause_id"] for p in r.data["zones"][r.entity]["pauses"]], ["occupancy"])
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.state, "off")
        await r.scheduler.async_resume_zone(r.entity, pause_id="occupancy")
        self.assert_target(19)
        self.assertEqual(r.override(r.other), other_boost)
        self.assertEqual(r.calls(r.other), [])

    async def test_p03_releasing_external_reason_cannot_release_manual_reason(self):
        r = self.r
        await r.boost()
        await r.report()
        await r.scheduler.async_enter_manual_adjustment(r.entity)
        await r.scheduler.async_pause_zone(r.entity, pause_id="window")
        r.clear_calls()
        await r.scheduler.async_resume_zone(r.entity, pause_id="window")
        self.assertEqual([p["pause_id"] for p in r.data["zones"][r.entity]["pauses"]],
                         ["velair.manual_adjustment"])
        self.assertEqual(r.calls(), [])
        await r.scheduler.async_resume_automatic_control(r.entity)
        self.assert_target(19)

    async def _affected_transition(self, via_mode):
        r = self.r
        await r.profiles()
        if via_mode:
            await r.scheduler.async_set_velair_mode(
                {"key": "changed-mode", "name": "Changed", "profile_ids": ["changed"]})
        await r.boost()
        await r.boost(entity=r.other, offset=4)
        await r.report()
        other_boost = deepcopy(r.override(r.other))
        r.clear_calls()
        if via_mode:
            await r.scheduler.async_select_velair_mode("changed-mode")
        else:
            await r.scheduler.async_activate_profile("changed")
        self.assertIsNone(r.override())
        self.assert_target(17)
        self.assertEqual(r.override(r.other), other_boost)
        self.assertEqual(r.calls(r.other), [])
        r.clear_calls()
        await r.scheduler._async_refresh_room_sensor_assist_from_current_event(r.entity)
        self.assertFalse(any(c.get("temperature") == 22 for c in r.targets()))

    async def test_p04_profile_cancels_only_affected_zone(self):
        await self._affected_transition(False)

    async def test_p04_mode_cancels_only_affected_zone(self):
        await self._affected_transition(True)

    async def test_p06_yielding_manual_target_owns_after_boost_and_expiry(self):
        r = self.r
        await r.boost()
        await r.boost(entity=r.other, offset=4, minutes=180)
        await r.report()
        other = deepcopy(r.override(r.other))
        r.clear_calls()
        await r.human(24)
        self.assertEqual(r.override()["type"], "pause")
        self.assertEqual(r.scheduler.get_zone_runtime_statuses()[r.entity]["control_mode"], "manual")
        self.assertEqual(r.device.device.attributes["temperature"], 24)
        self.assertFalse(any(c.get("temperature") in (19, 22) for c in r.targets()))
        r.clear_calls()
        r.now += timedelta(hours=2)
        await r.scheduler._handle_timer(r.now)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.override(r.other), other)
        self.assertEqual(r.calls(r.other), [])

    async def test_p07_keep_automatic_reasserts_stored_heat_target_without_recomputation(self):
        r = self.r
        await r.boost()
        await r.report()
        before = deepcopy(r.override())
        r.clear_calls()
        await r.human(24, policy="keep_automatic")
        self.assert_target(22)
        self.assertEqual(r.override(), before)
        self.assertEqual(r.scheduler.get_zone_runtime_statuses()[r.entity]["control_mode"], "automatic")

    async def test_p07_keep_automatic_cooling_reasserts_24_from_26_minus_2(self):
        r = self.r
        r.state(mode="cool", temperature=26)
        await r.boost(offset=-2, hvac_mode="cool")
        await r.report()
        before = deepcopy(r.override())
        r.clear_calls()
        await r.human(27, policy="keep_automatic")
        self.assert_target(24)
        self.assertEqual(r.device.device.state, "cool")
        self.assertEqual(r.override(), before)

    async def test_p08_schedule_boundaries_cannot_move_fixed_target_and_end_uses_current(self):
        r = self.r
        r.data["zones"][r.entity]["schedule"]["tuesday"] = [
            r.block(19), r.block(17, "18:10"), r.block(23, "18:20")]
        await r.boost(minutes=30)
        await r.report()
        original = deepcopy(r.override())
        r.clear_calls()
        for minute in (10, 20):
            r.now = NOW + timedelta(minutes=minute)
            await r.scheduler._handle_timer(r.now)
            await r.scheduler.async_apply_current_schedule(r.entity)
            self.assertEqual(r.override(), original)
            self.assertEqual(r.device.device.attributes["temperature"], 22)
            self.assertTrue(all(call["temperature"] == 22 for call in r.targets()))
        r.now = NOW + timedelta(minutes=31)
        await r.scheduler._handle_timer(r.now)
        self.assertIsNone(r.override())
        self.assert_target(23)

    async def test_p09_active_room_assist_snapshot_precedes_retirement_and_cannot_fight(self):
        r = self.r
        r.hass.states["sensor.room"] = SimpleNamespace(
            state="18", attributes={"unit_of_measurement": "°C"})
        r.state(current_temperature=19)
        r.data["zones"][r.entity]["preconditioning"].update(
            enabled=False, room_temperature_entity_id="sensor.room",
            room_sensor_assist_enabled=True, room_sensor_assist_max_delta=2)
        await r.scheduler.async_apply_current_schedule(r.entity)
        self.assert_target(20)
        await r.report()
        r.clear_calls()
        await r.boost()
        self.assertEqual(r.override()["temperature"], 22)
        self.assert_target(22)
        self.assertNotIn(r.entity, r.scheduler._room_sensor_assist_states)
        await r.report()
        r.clear_calls()
        r.hass.states["sensor.room"].state = "14"
        await r.scheduler._async_refresh_room_sensor_assist_from_current_event(r.entity)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.attributes["temperature"], 22)
        await r.scheduler.async_cancel_zone_boost(r.entity)
        self.assertNotEqual(r.device.device.attributes["temperature"], 22)
        self.assertIn(r.entity, r.scheduler._room_sensor_assist_states)

    async def test_p10_real_preconditioning_target_snapshot_and_boost_owner(self):
        r = self.r
        r.data["zones"][r.entity]["schedule"]["tuesday"] = [r.block(19), r.block(23, "19:00")]
        r.state(current_temperature=20)
        r.data["zones"][r.entity]["preconditioning"].update(
            enabled=True, fallback_minutes_per_degree=30, heating_setpoint_offset=0)
        r.scheduler._prepare_runtime_projection(configuration=True)
        event = r.scheduler.calculate_next_event(r.now)
        self.assertEqual(event.entity_id, r.entity)
        self.assertIsNotNone(event.target_when)
        self.assertLessEqual(event.when, r.now)
        await r.scheduler._async_apply_event(event, source="scheduled_event")
        self.assert_target(23)
        await r.report()
        self.assertIn(r.entity, r.scheduler._preconditioning_sessions)
        r.clear_calls()
        await r.boost(offset=-2)
        self.assertEqual(r.override()["temperature"], 21)
        self.assert_target(21)
        self.assertNotIn(r.entity, r.scheduler._preconditioning_sessions)
        await r.report()
        r.clear_calls()
        r.now += timedelta(minutes=10)
        await r.scheduler._handle_timer(r.now)
        await r.scheduler.async_apply_current_schedule(r.entity)
        self.assertTrue(all(call.get("temperature") == 21 for call in r.targets()))
        self.assertEqual(r.device.device.attributes["temperature"], 21)

    async def test_p11_replacement_has_one_slot_and_old_expiry_cannot_end_new_target(self):
        r = self.r
        await r.boost(minutes=10)
        await r.report()
        previous_state = deepcopy(r.override()["previous_state"])
        r.now += timedelta(minutes=1)
        await r.boost(minutes=30)
        await r.report()
        self.assertEqual(r.override()["temperature"], 24)
        self.assertNotIn("temperature_offset", r.override())
        self.assertEqual(r.override()["previous_state"], previous_state)
        self.assertEqual(r.override()["until"], (NOW + timedelta(minutes=31)).isoformat())
        r.clear_calls()
        r.now = NOW + timedelta(minutes=11)
        await r.scheduler._handle_timer(r.now)
        self.assertEqual(r.override()["temperature"], 24)
        self.assertEqual(r.device.device.attributes["temperature"], 24)
        self.assertFalse(any(call.get("temperature") != 24 for call in r.targets()))

    async def _limited(self):
        r = self.r
        r.state(temperature=29)
        await r.boost(offset=3)
        self.assert_target(30)
        self.assertEqual([action for action, _ in r.notices], ["create"])
        await r.report()

    async def test_p12_limit_notice_removed_on_end(self):
        await self._limited()
        r = self.r
        await r.scheduler.async_cancel_zone_boost(r.entity)
        await r.drain()
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p12_limit_notice_removed_on_pause(self):
        await self._limited()
        r = self.r
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        await r.drain()
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p12_limit_notice_removed_on_explicit_manual_transition(self):
        await self._limited()
        r = self.r
        await r.scheduler.async_enter_manual_adjustment(r.entity)
        await r.drain()
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p12_limit_notice_removed_on_yield(self):
        await self._limited()
        r = self.r
        await r.human(24)
        await r.drain()
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p12_limit_notice_removed_on_profile_change(self):
        r = self.r
        await r.profiles()
        await self._limited()
        await r.scheduler.async_activate_profile("changed")
        await r.drain()
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p11_p12_unclamped_relative_replacement_dismisses_old_notice(self):
        await self._limited()
        r = self.r
        r.state(temperature=20)
        await r.boost()
        self.assert_target(22)
        self.assertEqual([action for action, _ in r.notices], ["create", "dismiss"])

    async def test_p12_pause_during_delayed_notice_cannot_publish_obsolete_notice(self):
        r = self.r
        r.state(temperature=29)
        entered, release = asyncio.Event(), asyncio.Event()
        async def translate(*_):
            entered.set()
            await release.wait()
            return {"title": "Limited", "message": "{requested} {applied} {limit} {entity_id}"}
        with patch("custom_components.velair.boost_notifications.async_get_notification_text",
                   side_effect=translate):
            task = asyncio.create_task(r.boost(offset=3))
            await asyncio.wait_for(entered.wait(), 2)
            pause = asyncio.create_task(r.scheduler.async_pause_zone(
                r.entity, pause_id="window", action="turn_off"))
            await r.drain()
            release.set()
            await asyncio.wait_for(asyncio.gather(task, pause), 2)
        await r.drain()
        self.assertEqual(r.notices, [])
        self.assertEqual(r.override()["type"], "pause")
        self.assertEqual(r.device.device.state, "off")

    async def test_p13_failed_transport_retry_is_retired_by_pause(self):
        r = self.r
        r.device.fail_service = "set_temperature"
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await r.boost()
        self.assertEqual(r.override()["temperature"], 22)
        self.assertTrue(r.scheduler._climate_delivery.is_deferred(r.entity))
        old_generation = r.scheduler._climate_delivery._generations[r.entity]
        old_resolver = r.scheduler._climate_delivery._eligible[r.entity]
        await r.scheduler.async_pause_zone(r.entity, pause_id="window", action="turn_off")
        r.device.fail_service = None
        r.clear_calls()
        await r.scheduler._climate_delivery._async_recover(
            r.entity, old_generation, old_resolver, "failed", first_wait_elapsed=True)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.state, "off")
        self.assertEqual(r.notices, [])

    async def test_p13_failed_transport_retry_is_retired_by_human_target(self):
        r = self.r
        r.device.fail_service = "set_temperature"
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await r.boost()
        old_generation = r.scheduler._climate_delivery._generations[r.entity]
        old_resolver = r.scheduler._climate_delivery._eligible[r.entity]
        r.device.fail_service = None
        await r.human(24)
        r.clear_calls()
        await r.scheduler._climate_delivery._async_recover(
            r.entity, old_generation, old_resolver, "failed", first_wait_elapsed=True)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.device.device.attributes["temperature"], 24)

    async def test_p14_invalid_replacement_preserves_prior_slot_retry_notice_and_commands(self):
        await self._limited()
        r = self.r
        for args in ({"offset": float("nan")}, {"offset": True},
                     {"entity": "climate.unmanaged"},
                     {"target_temp_low": 18, "target_temp_high": 24}):
            with self.subTest(args=args):
                before = self.mutation_snapshot()
                # The scheduler's existing unmanaged path raises KeyError;
                # public service target validation rejects it before dispatch.
                with self.assertRaises((ValueError, KeyError)):
                    await r.boost(**args)
                self.assertEqual(self.mutation_snapshot(), before)

    async def test_p14_invalid_new_request_is_mutation_free(self):
        r = self.r
        before = self.mutation_snapshot()
        with self.assertRaises(ValueError):
            await r.boost(offset=float("nan"))
        self.assertEqual(self.mutation_snapshot(), before)
        self.assertIsNone(r.override())

    async def test_p14_p16_public_service_missing_duration_and_unmanaged_target_are_inert(self):
        r = self.r
        registry = _ServiceRegistry()
        service_hass = SimpleNamespace(services=registry, data={"velair": {"entry": {
            "scheduler": r.scheduler,
            "storage": SimpleNamespace(temperature_migration_required=False),
            "operation_active": None, "operation_recovery": None}}})
        await async_setup_services(service_hass)
        handler, schema = registry.handlers[("velair", "boost")]
        for request in ({"entity_id": r.entity, "temperature_offset": 2},
                        {"entity_id": "climate.unmanaged", "temperature_offset": 2,
                         "duration_minutes": 30}):
            with self.subTest(request=request):
                before = self.mutation_snapshot()
                # The focused HA schema stub does not enforce Required. In a
                # standalone stub run, the handler's required-duration read is
                # therefore the fallback rejection boundary; HA rejects earlier.
                with self.assertRaises((ValueError, KeyError, RuntimeError)):
                    await handler(SimpleNamespace(data=schema(request)))
                self.assertEqual(self.mutation_snapshot(), before)

    async def test_p11_p12_old_failed_limited_retry_cannot_overwrite_replacement(self):
        r = self.r
        r.state(temperature=29)
        r.device.fail_service = "set_temperature"
        with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
            await r.boost(offset=3)
        old_generation = r.scheduler._climate_delivery._generations[r.entity]
        old_resolver = r.scheduler._climate_delivery._eligible[r.entity]
        self.assertEqual(r.override()["temperature"], 30)
        self.assertEqual(r.notices, [])
        r.device.fail_service = None
        r.state(temperature=20)
        await r.boost()
        await r.report()
        replacement = deepcopy(r.override())
        r.clear_calls()
        await r.scheduler._climate_delivery._async_recover(
            r.entity, old_generation, old_resolver, "failed", first_wait_elapsed=True)
        self.assertEqual(r.calls(), [])
        self.assertEqual(r.notices, [])
        self.assertEqual(r.override(), replacement)
        self.assertEqual(r.device.device.attributes["temperature"], 22)

    async def test_p15_range_keep_automatic_reasserts_original_pair(self):
        r = self.r
        r.state(mode="heat_cool", supported_features=18, target_temp_low=19, target_temp_high=23)
        await r.boost(hvac_mode="heat_cool")
        await r.report()
        self.assertEqual((r.override()["target_temp_low"], r.override()["target_temp_high"]), (21, 25))
        before = deepcopy(r.override())
        r.state(mode="heat_cool", target_temp_low=18, target_temp_high=27)
        r.clear_calls()
        await r.scheduler.async_handle_external_climate_change(
            r.entity, changed_fields=["target_temp_low", "target_temp_high"],
            previous={"target_temp_low": 21, "target_temp_high": 25},
            current={"target_temp_low": 18, "target_temp_high": 27})
        self.assertEqual(r.targets()[-1], {"entity_id": r.entity, "target_temp_low": 21,
                                          "target_temp_high": 25})
        self.assertEqual(r.override(), before)

    async def test_p15_clamped_target_reassertion_is_fixed_30(self):
        await self._limited()
        r = self.r
        await r.human(27, policy="keep_automatic")
        self.assert_target(30)
        self.assertEqual(r.override()["temperature"], 30)

    async def test_p15_on_preserves_mode_and_off_uses_first_non_off(self):
        r = self.r
        await r.boost()
        self.assertEqual(r.device.device.state, "heat")
        await r.scheduler.async_cancel_zone_boost(r.entity)
        await r.report()
        r.state(mode="off", temperature=20, hvac_modes=["off", "cool", "heat"])
        await r.boost()
        self.assert_target(22)
        self.assertEqual(r.device.device.state, "cool")

    async def _parity(self, transition):
        outcomes = []
        for relative in (True, False):
            r = await self.rig()
            if transition in ("metadata_profile", "metadata_mode"):
                await r.profiles()
            if transition == "metadata_mode":
                await r.scheduler.async_set_velair_mode(
                    {"key": "same-mode", "name": "Same", "profile_ids": ["same"]})
            if transition.startswith("planned"):
                await r.scheduler.async_set_profile({"key": "away", "name": "Away", "zones": {
                    r.entity: {"behavior": "pause", "action": "turn_off"}}})
                await r.scheduler.async_set_velair_mode(
                    {"key": "away-mode", "name": "Away", "profile_ids": ["away"]})
                config = default_planned_return()
                config.update(away_target={"kind": "mode", "id": "away-mode"},
                              away_mode_id="away-mode",
                              destination_target={"kind": "default"})
                await r.scheduler.async_update_planned_return(config)
            await r.boost(relative=relative)
            await r.report()
            self.assertEqual(r.override()["temperature"], 22)
            r.clear_calls()
            if transition == "global_pause":
                await r.scheduler.async_set_mode(
                    "paused", paused_until=(r.now + timedelta(minutes=15)).isoformat())
                await r.scheduler.async_apply_current_schedule()
            elif transition == "global_stop":
                # The public scheduler switch's Stop uses indefinite paused.
                await r.scheduler.async_set_mode("paused")
                await r.scheduler.async_apply_current_schedule()
            elif transition == "runtime_stop":
                await r.scheduler.async_stop()
            elif transition == "disabled_zone":
                # Enabled is a stored integration contract; no dedicated public
                # scheduler endpoint exists. Publish the changed configuration.
                r.data["zones"][r.entity]["enabled"] = False
                r.scheduler._prepare_runtime_projection(configuration=True)
                await r.scheduler.async_apply_current_schedule()
            elif transition == "metadata_profile":
                await r.scheduler.async_activate_profile("same")
            elif transition == "metadata_mode":
                await r.scheduler.async_select_velair_mode("same-mode")
            elif transition.startswith("planned"):
                await r.scheduler.async_start_planned_return(
                    (r.now + timedelta(hours=2)).isoformat(), apply_away_now=True)
                if transition == "planned_cancel":
                    await r.scheduler.async_cancel_planned_return()
                elif transition == "planned_arrive":
                    await r.scheduler.async_arrive_planned_return()
            elif transition == "end":
                await r.scheduler.async_cancel_zone_boost(r.entity)
            await r.drain()
            pending_return = deepcopy(r.data["zones"][r.entity].get("pending_boost_return"))
            if pending_return:
                # Existing return transactions deliberately have unique IDs.
                self.assertTrue(pending_return["id"])
                pending_return["id"] = "<existing-return-transaction-id>"
            outcomes.append((deepcopy(r.override()), deepcopy(r.calls()), r.device.device.state,
                             deepcopy(r.device.device.attributes),
                             r.scheduler.get_zone_runtime_statuses()[r.entity]["control_mode"],
                             pending_return,
                             deepcopy(r.notices), r.scheduler._climate_delivery.is_deferred(r.entity)))
            await r.close()
        self.assertEqual(outcomes[0], outcomes[1])

    async def test_p05_identical_profile_transition_has_absolute_parity(self):
        await self._parity("metadata_profile")

    async def test_p05_identical_mode_transition_has_absolute_parity(self):
        await self._parity("metadata_mode")

    async def test_ambiguous_global_pause_has_absolute_parity(self):
        await self._parity("global_pause")

    async def test_ambiguous_global_stop_has_absolute_parity(self):
        await self._parity("global_stop")

    async def test_ambiguous_disabled_zone_has_absolute_parity(self):
        await self._parity("disabled_zone")

    async def test_runtime_unload_stop_has_absolute_parity(self):
        await self._parity("runtime_stop")

    async def test_ambiguous_planned_return_start_has_absolute_parity(self):
        await self._parity("planned_start")

    async def test_ambiguous_planned_return_cancel_has_absolute_parity(self):
        await self._parity("planned_cancel")

    async def test_ambiguous_planned_return_arrival_has_absolute_parity(self):
        await self._parity("planned_arrive")

    async def test_p08_normal_end_has_absolute_recovery_parity(self):
        await self._parity("end")

    async def test_p13_transport_failure_has_absolute_persisted_intent_parity(self):
        outcomes = []
        for relative in (True, False):
            r = await self.rig()
            r.device.fail_service = "set_temperature"
            with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
                await r.boost(relative=relative)
            outcomes.append((deepcopy(r.override()), deepcopy(r.calls()),
                             r.scheduler._climate_delivery.is_deferred(r.entity),
                             bool(r.scheduler._climate_delivery._tasks.get(r.entity))))
            await r.close()
        self.assertEqual(outcomes[0], outcomes[1])
        self.assertEqual(outcomes[0][0]["temperature"], 22)
        self.assertTrue(outcomes[0][2])

    async def test_p13_actual_retry_recovers_same_fixed_target_as_absolute(self):
        outcomes = []
        for relative in (True, False):
            r = await self.rig()
            r.device.fail_service = "set_temperature"
            recovered = asyncio.Event()
            original = r.hass.services.async_call

            async def transport(domain, service, data, **kwargs):
                await original(domain, service, data, **kwargs)
                if domain == "climate" and service == "set_temperature":
                    recovered.set()

            r.hass.services.async_call = transport
            with patch("custom_components.velair.climate_delivery.RETRY_DELAYS", (.01,)):
                with self.assertLogs("custom_components.velair.climate_delivery", level="WARNING"):
                    await r.boost(relative=relative)
                self.assertEqual(r.override()["temperature"], 22)
                r.device.fail_service = None
                # A changed reported target must never become a new +2 baseline.
                r.state(temperature=25)
                await asyncio.wait_for(recovered.wait(), 2)
                await r.drain()
                await r.report()
            self.assertEqual([call["temperature"] for call in r.targets()], [22, 22])
            self.assertEqual(r.device.device.attributes["temperature"], 22)
            outcomes.append((deepcopy(r.override()), deepcopy(r.calls()), deepcopy(r.notices)))
            await r.close()
        self.assertEqual(outcomes[0], outcomes[1])

    async def _assisted_return_parity(self, preconditioning):
        outcomes = []
        for relative in (True, False):
            r = await self.rig()
            if preconditioning:
                r.data["zones"][r.entity]["schedule"]["tuesday"] = [
                    r.block(19), r.block(23, "19:00")]
                r.state(current_temperature=20)
                r.data["zones"][r.entity]["preconditioning"].update(
                    enabled=True, fallback_minutes_per_degree=30, heating_setpoint_offset=0)
                r.scheduler._prepare_runtime_projection(configuration=True)
                event = r.scheduler.calculate_next_event(r.now)
                await r.scheduler._async_apply_event(event, source="scheduled_event")
                self.assertEqual(r.targets()[-1]["temperature"], 23)
                target, offset = 21, -2
            else:
                r.hass.states["sensor.room"] = SimpleNamespace(
                    state="18", attributes={"unit_of_measurement": "°C"})
                r.state(current_temperature=19)
                r.data["zones"][r.entity]["preconditioning"].update(
                    enabled=False, room_temperature_entity_id="sensor.room",
                    room_sensor_assist_enabled=True, room_sensor_assist_max_delta=2)
                await r.scheduler.async_apply_current_schedule(r.entity)
                self.assertEqual(r.targets()[-1]["temperature"], 20)
                target, offset = 22, 2
            await r.report()
            await r.boost(relative=relative, target=target, offset=offset)
            await r.report()
            self.assertEqual(r.override()["temperature"], target)
            r.clear_calls()
            await r.scheduler.async_cancel_zone_boost(r.entity)
            await r.report()
            outcomes.append((deepcopy(r.override()), deepcopy(r.calls()), r.device.device.state,
                             deepcopy(r.device.device.attributes),
                             deepcopy(r.scheduler.get_current_event(r.entity)),
                             bool(r.scheduler._room_sensor_assist_states),
                             bool(r.scheduler._preconditioning_sessions)))
            await r.close()
        self.assertEqual(outcomes[0], outcomes[1])

    async def test_p09_room_assist_return_has_absolute_parity(self):
        await self._assisted_return_parity(False)

    async def test_p10_preconditioning_return_has_absolute_parity(self):
        await self._assisted_return_parity(True)

