"""Regression for a thermostat updating its capabilities during a schedule block."""

import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import FakeHass, VelairScheduler, normalize_schedule_data
from custom_components.velair.climate_manager import ClimateManager
from custom_components.velair.room_groups import build_group_candidate


class CapabilityTransitionTest(unittest.IsolatedAsyncioTestCase):
    async def test_prepared_mode_echo_keeps_the_scheduled_target(self):
        await self.check_mode_echo(publish_before_service_returns=True)

    async def test_pending_mode_echo_keeps_the_scheduled_target(self):
        await self.check_mode_echo()

    async def test_capability_continuation_keeps_an_explicit_mode_override(self):
        await self.check_mode_echo(mode_override="cool")

    async def test_capability_continuations_cover_all_group_members(self):
        await self.check_mode_echo(group=True)

    async def test_keep_mode_confirms_the_mode_accepted_while_waking(self):
        await self.check_mode_echo(scheduled_mode=None)

    async def check_mode_echo(self, *, publish_before_service_returns=False,
                              scheduled_mode="heat", mode_override=None, group=False):
        members = ["climate.first", "climate.second", "climate.third"] if group else ["climate.salon"]
        hass = FakeHass()
        hass.config.units = SimpleNamespace(temperature_unit="°C")
        for member in members:
            hass.states[member] = SimpleNamespace(
                state="off", entity_id=member, attributes={
                    "temperature": None, "current_temperature": 17.8,
                    "min_temp": 7, "max_temp": 35, "supported_features": 1,
                    "target_temp_step": 0.1, "hvac_modes": ["off", "heat", "cool"],
                },
            )
        entity = members[0]
        data = normalize_schedule_data(None, members)
        if group:
            data, _ = build_group_candidate(data, members, {
                "id": "group.room", "name": "Room", "members": members,
                "temperature_entity_id": entity, "delivery_mode": "all",
            }, entity)
            entity = "group.room"
        data["zones"][entity]["schedule"]["tuesday"] = [
            {"start": "00:00", "action": "turn_off"},
            {"start": "18:00", "temperature": 21.5, "hvac_mode": scheduled_mode},
        ]
        scheduler = VelairScheduler(hass, data, ClimateManager(hass), AsyncMock())
        calls = []
        capability_listeners = []

        def track(_hass, _entities, listener):
            capability_listeners.append(listener)
            return lambda: capability_listeners.remove(listener)

        async def service(domain, name, request, *, blocking=False, context=None):
            if domain != "climate":
                return
            member = request["entity_id"]
            calls.append((member, name, request.get("hvac_mode", request.get("temperature"))))
            old = hass.states[member]
            attributes = dict(old.attributes)
            if name == "set_hvac_mode":
                attributes.update(temperature=18, min_temp=5, max_temp=25)
            else:
                attributes["temperature"] = request["temperature"]
            new = SimpleNamespace(
                state=request.get("hvac_mode", old.state), entity_id=member,
                attributes=attributes, context=context,
            )
            hass.states[member] = new
            for listener in capability_listeners:
                listener(SimpleNamespace(data={"entity_id": member, "old_state": old, "new_state": new}))
            task = scheduler._projection_capability_task
            if name == "set_hvac_mode" and publish_before_service_returns and task is not None:
                await task

        hass.services.async_call = service
        self.addAsyncCleanup(scheduler.async_stop)
        with (
            patch("custom_components.velair.scheduler.async_track_state_change_event", track),
            patch("custom_components.velair.climate_delivery.RETRY_DELAYS", ()),
        ):
            await scheduler.async_start()
            self.assertTrue(await asyncio.wait_for(
                scheduler.async_apply_current_schedule(entity, hvac_mode=mode_override), timeout=1,
            ))

        expected_mode = mode_override or "heat"
        self.assertEqual([(member, "set_hvac_mode", expected_mode) for member in members],
                         [call for call in calls if call[1] == "set_hvac_mode"])
        if not group:
            self.assertEqual(
                [(entity, "set_hvac_mode", expected_mode), (entity, "set_temperature", 21.5)], calls,
            )
        evidence = scheduler._climate_delivery._receipt_evidence[entity]
        for member in members:
            self.assertEqual(expected_mode, hass.states[member].state)
            self.assertEqual(21.5, hass.states[member].attributes["temperature"])
            self.assertEqual({"hvac_mode": expected_mode, "temperature": 21.5}, evidence["expected"][member])
