"""Preparation retry budgets and incident logs survive unrelated telemetry."""
from copy import deepcopy
from datetime import timedelta
import logging
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from . import test_planned_return_preparation_recovery as preparation_tests
from custom_components.velair import climate_delivery as delivery_module
from custom_components.velair import planned_return as return_module
from custom_components.velair.climate_manager import ClimateManager


class PlannedReturnRetryBudgetTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.case = preparation_tests.PlannedReturnPreparationRecoveryTest()
        self.case.addCleanup = self.addCleanup
        self.case.addAsyncCleanup = self.addAsyncCleanup
        self.listeners = []
        self.enterContext(patch.object(
            delivery_module, "async_track_state_change_event", side_effect=self.track_listener))
        await self.case.asyncSetUp()

    async def configure(self, mode="heat"):
        await self.case.configure(mode)
        self.fixture = self.case.fixture
        self.runtime, self.hass = self.case.runtime, self.case.hass
        self.bad, self.healthy = self.case.bad, self.case.healthy

    def track_listener(self, _hass, entities, callback):
        listener = SimpleNamespace(entities=entities, callback=callback, active=True)
        self.listeners.append(listener)

        def cancel():
            listener.active = False

        return cancel

    async def report(self, *, attributes=None, state=None, entity=None):
        entity = entity or self.bad
        previous = self.hass.states[entity]
        current = SimpleNamespace(
            state=previous.state if state is None else state,
            attributes={**previous.attributes, **(attributes or {})})
        self.hass.states[entity] = current
        event = SimpleNamespace(data={"entity_id": entity, "old_state": previous, "new_state": current})
        self.runtime._state_changed(event)
        for listener in list(self.listeners):
            if listener.active and entity in listener.entities:
                listener.callback(event)
        await self.fixture.pump()
        await self.case.settle()

    async def advance_to(self, instant):
        """Fire each deadline at its real offset rather than jumping past it."""
        for _ in range(25):
            due = sorted((timer for timer in self.fixture.active_timers() if timer.when <= instant),
                         key=lambda timer: timer.when)
            if not due:
                self.fixture.now = instant
                await self.fixture.pump()
                return
            self.fixture.now = due[0].when
            await self.fixture.pump()
            await self.case.settle()
        self.fail("Unbounded preparation timers while advancing the controlled clock")

    async def telemetry_for_ten_minutes(self, cadence):
        start = self.fixture.now
        fields = ("current_humidity", "hvac_action", "battery_level", "friendly_name")
        for index, seconds in enumerate(range(cadence, 601, cadence)):
            await self.advance_to(start + timedelta(seconds=seconds))
            field = fields[index % len(fields)]
            values = {
                "current_humidity": 35 + index % 20,
                "hvac_action": "idle" if (index // len(fields)) % 2 else (
                    "cooling" if self.case.mode == "cool" else "heating"),
                "battery_level": 100 - index % 20,
                "friendly_name": f"Room label {index}",
            }
            await self.report(attributes={field: values[field]})

    def diagnostics(self):
        return [data for _, data in self.hass.bus.events
                if data.get("event") == "planned_return_changed"
                and data.get("transition") == "error"
                and data.get("entity_id") == self.bad
                and data.get("reason") == "preparation_failed"]

    def tracebacks(self, capture):
        return [record for record in capture.records if record.exc_info]

    async def settle_capabilities(self):
        # Publish the device capability change induced by the real adapter
        # fixture before measuring retries for the resulting stable intent.
        self.case.scheduler._prepare_runtime_projection(configuration=True)
        await self.case.prepare()

    async def test_real_capability_failure_telemetry_does_not_restart_budget_or_repeat_logs(self):
        for mode, cadence in (("heat", 60), ("cool", 60), ("heat", 10), ("cool", 10)):
            with self.subTest(hvac_mode=mode, report_seconds=cadence):
                await self.configure(mode)
                with self.assertLogs(return_module._LOGGER, level=logging.WARNING) as capture:
                    with self.case.capability_change():
                        await self.case.prepare()
                        await self.settle_capabilities()
                        initial_attempts = len(self.case.adapter_errors)
                        self.assertEqual(initial_attempts, 1)
                        await self.telemetry_for_ten_minutes(cadence)
                        self.assertEqual(len(self.case.adapter_errors), initial_attempts + 3)
                        self.assertEqual(self.case.assert_future_timer().when, self.case.arrival)
                        self.case.assert_return_retained()
                        self.assertEqual(self.case.prepared_entities(), set(self.healthy))
                self.assertEqual(len(self.diagnostics()), 1)
                self.assertEqual(len(self.tracebacks(capture)), 1)
                await self.case.finish(early=True)

    async def test_metadata_write_failure_telemetry_preserves_exact_backoff_budget(self):
        for cadence in (60, 10):
            with self.subTest(report_seconds=cadence):
                await self.configure()
                attempts = []
                persist = self.fixture.persist

                async def fail_marker():
                    episode = self.case.data["planned_return_episode"] or {}
                    if self.bad in episode.get("preparing_entities", []):
                        attempts.append(self.fixture.now)
                        raise OSError("room marker storage unavailable")
                    await persist()

                self.case.save.side_effect = fail_marker
                event = next(event for event in self.runtime.plans(self.fixture.now) if event.entity_id == self.bad)
                start = self.fixture.now
                with self.assertLogs(return_module._LOGGER, level=logging.WARNING) as capture:
                    self.runtime.preparation_accepted(event, self.case.scheduler._dependency_episode(), lambda: True)
                    await self.case.settle()
                    await self.case.prepare()
                    await self.telemetry_for_ten_minutes(cadence)
                self.assertEqual(attempts, [start + timedelta(seconds=seconds) for seconds in (0, 5, 35, 155)])
                self.assertEqual(len(self.diagnostics()), 1)
                self.assertEqual(len(self.tracebacks(capture)), 1)
                self.assertEqual(self.case.assert_future_timer().when, self.case.arrival)
                self.case.assert_return_retained()
                self.assertEqual(self.case.prepared_entities(), set(self.healthy))
                self.case.save.side_effect = persist
                await self.case.finish(early=True)

    async def test_meaningful_room_inputs_allow_recovery_after_budget_exhaustion(self):
        for changed in ("capabilities", "availability", "control_mode"):
            with self.subTest(changed_input=changed):
                await self.configure()
                with self.case.capability_change():
                    await self.case.prepare()
                    await self.advance_to(self.fixture.now + timedelta(seconds=600))
                    self.assertEqual(self.case.assert_future_timer().when, self.case.arrival)
                delivered = deepcopy(self.case.climate.calls)
                if changed == "capabilities":
                    await self.report(attributes={"hvac_modes": ["off", "heat", "cool"]})
                elif changed == "availability":
                    await self.report(state="unavailable")
                    await self.report(state="heat")
                else:
                    await self.report(state="off")
                self.case.assert_return_retained()
                self.assertEqual(self.case.prepared_entities(), {self.bad, *self.healthy})
                for entity in self.healthy:
                    self.assertEqual([call for call in self.case.climate.calls if call[1] == entity],
                                     [call for call in delivered if call[1] == entity])
                await self.case.finish(early=True)

    async def test_changed_error_is_logged_once_and_subsequent_telemetry_is_quiet(self):
        await self.configure()
        adapter = ClimateManager(self.hass)
        original = self.case.climate.async_set_temperature
        changed_errors = []

        async def target_feature_missing(entity, *args, **kwargs):
            if entity != self.bad:
                return await original(entity, *args, **kwargs)
            try:
                return await adapter.async_set_temperature(entity, *args, **kwargs)
            except ValueError as err:
                changed_errors.append(str(err))
                raise

        with self.assertLogs(return_module._LOGGER, level=logging.WARNING) as capture:
            with self.case.capability_change():
                await self.case.prepare()
                original_error = self.case.adapter_errors[0]
            with patch.object(self.case.climate, "async_set_temperature", side_effect=target_feature_missing):
                # A nonzero range-only feature mask cannot use the legacy
                # scalar-target fallback that zero/unknown masks permit.
                await self.report(attributes={"hvac_modes": ["off", "heat", "cool"], "supported_features": 2})
                await self.telemetry_for_ten_minutes(60)
        self.assertTrue(changed_errors)
        self.assertNotEqual(changed_errors[0], original_error)
        self.assertEqual(len(self.diagnostics()), 2)
        self.assertEqual(len(self.tracebacks(capture)), 2)
        self.case.assert_return_retained()
        await self.case.finish(early=True)

    async def test_successful_recovery_then_new_episode_failure_is_reported_once_again(self):
        await self.configure()
        with self.assertLogs(return_module._LOGGER, level=logging.WARNING) as capture:
            with self.case.capability_change():
                await self.case.prepare()
                await self.advance_to(self.fixture.now + timedelta(seconds=600))
            await self.report(attributes={"hvac_modes": ["off", "heat", "cool"]})
            self.assertEqual(self.case.prepared_entities(), {self.bad, *self.healthy})
            await self.case.finish(early=True)
            with self.case.capability_change():
                await self.fixture.presence("0")
                await self.fixture.advance(15 * 60)
                await self.case.settle()
                self.case.assert_return_retained()
                await self.telemetry_for_ten_minutes(60)
        self.assertEqual(len(self.diagnostics()), 2)
        self.assertEqual(len(self.tracebacks(capture)), 2)

    async def test_room_assist_sensor_format_and_metadata_do_not_reset_retry_budget(self):
        await self.configure()
        source = "sensor.room_assist"
        self.hass.states[source] = SimpleNamespace(state="16", attributes={"unit_of_measurement": "°C"})
        self.case.data["zones"][self.bad]["preconditioning"].update(
            room_sensor_assist_enabled=True, room_temperature_entity_id=source)
        self.case.scheduler._prepare_runtime_projection(configuration=True)
        self.assertEqual(self.case.scheduler._temperature_source_entity_id(self.bad), source)
        attempts = []
        persist = self.fixture.persist

        async def fail_marker():
            episode = self.case.data["planned_return_episode"] or {}
            if self.bad in episode.get("preparing_entities", []):
                attempts.append(self.fixture.now)
                raise OSError("room sensor marker unavailable")
            await persist()

        self.case.save.side_effect = fail_marker
        start = self.fixture.now
        with self.assertLogs(return_module._LOGGER, level=logging.WARNING) as capture:
            await self.case.prepare()
            for index in range(1, 11):
                await self.advance_to(start + timedelta(minutes=index))
                await self.report(entity=source, state="16.0" if index % 2 else "16",
                                  attributes={"battery_level": 100 - index, "friendly_name": f"Sensor {index}"})
            self.assertEqual(attempts, [start + timedelta(seconds=seconds) for seconds in (0, 5, 35, 155)])
            self.assertEqual(self.case.assert_future_timer().when, self.case.arrival)
            # A real effective-temperature change is a fresh opportunity;
            # the unchanged storage error still belongs to the same incident.
            await self.report(entity=source, state="17")
            self.assertEqual(len(attempts), 5)
        self.assertEqual(len(self.diagnostics()), 1)
        self.assertEqual(len(self.tracebacks(capture)), 1)
        self.case.assert_return_retained()
        self.case.save.side_effect = persist
        await self.report(entity=source, state="18")
        self.assertIn(self.bad, self.case.prepared_entities())
        await self.case.finish(early=True)

    async def test_changed_fan_capabilities_allow_affected_room_recovery(self):
        await self.configure()
        persist = self.fixture.persist

        async def fail_marker():
            episode = self.case.data["planned_return_episode"] or {}
            if self.bad in episode.get("preparing_entities", []):
                raise OSError("room marker storage unavailable")
            await persist()

        self.case.save.side_effect = fail_marker
        with self.assertLogs(return_module._LOGGER, level=logging.WARNING):
            await self.case.prepare()
            await self.advance_to(self.fixture.now + timedelta(seconds=600))
        self.assertEqual(self.case.assert_future_timer().when, self.case.arrival)
        delivered = list(self.case.climate.calls)
        self.case.save.side_effect = persist
        await self.report(attributes={"fan_modes": ["auto", "low"]})
        self.case.assert_return_retained()
        self.assertEqual(self.case.prepared_entities(), {self.bad, *self.healthy})
        for entity in self.healthy:
            self.assertEqual([call for call in self.case.climate.calls if call[1] == entity],
                             [call for call in delivered if call[1] == entity])
        await self.case.finish(early=True)
