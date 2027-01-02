"""Exercise options-only schedules against HA state events and service echoes."""
import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from .helpers import NOW, normalize_schedule_data, scheduler_module
from .test_scheduler_startup_capabilities import _StartupHass, ENTITY
from custom_components.velair import climate_delivery
from custom_components.velair.climate_manager import ClimateManager


MODES = ['none', 'frost', 'eco', 'comfort', 'boost']


class PresetRecoveryTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.hass = _StartupHass()
        self.now = NOW
        for module in (scheduler_module, climate_delivery):
            self.enterContext(patch.object(module, 'async_track_state_change_event', self.hass.track_state))
        self.enterContext(patch.object(scheduler_module, 'async_track_point_in_time', self.hass.track_timer))
        self.enterContext(patch.object(scheduler_module.dt_util, 'now', lambda: self.now))

    def publish(self, modes=MODES, entity=ENTITY, *, preset='comfort', state='heat'):
        attrs = {'hvac_modes': ['off', 'heat'], 'supported_features': 17,
                 'temperature': 20, 'preset_mode': preset}
        if modes is not None:
            attrs['preset_modes'] = modes
        self.hass.publish(entity, SimpleNamespace(entity_id=entity, state=state, attributes=attrs))

    async def start(self, kind='full', *, apply=True, entities=(ENTITY,), tomorrow=False):
        eco, frost = ({'action': 'set_climate_options', 'preset_mode': value} for value in ('eco', 'frost'))
        blocks = [{'start': '17:00', **eco}, {'start': '19:00', **frost}]
        template = {'key': 'day', 'name': 'Day', 'blocks': [dict(block, slot_id=slot)
                    for block, slot in zip(blocks, ('first', 'last'))]}
        link = {'template_key': 'day', 'mode': 'full'}
        zone = {'enabled': True, 'template_links': {'tuesday': link}}
        if kind == 'hours':
            link.update(mode='hours', bindings={'first': frost, 'last': eco})
        if kind == 'direct':
            zone = {'enabled': True, 'schedule': {'tuesday': blocks}}
            if tomorrow:
                zone['schedule']['wednesday'] = [blocks.pop()]
        data = {'templates_seeded': True, 'templates': [template],
                'zones': {entity: deepcopy(zone) for entity in entities}}
        if kind == 'profile':
            data.update(profiles=[{'key': 'work', 'name': 'Work', 'zones': {
                ENTITY: {'behavior': 'schedule', 'template_links': {'tuesday': link}}}}],
                **{'global': {'active_profile_ids': ['work']}})
            data['zones'][ENTITY] = {'enabled': True, 'schedule': {'tuesday': [{'start': '17:00', **frost}]}}
        self.data = normalize_schedule_data(data, list(entities))
        self.before = deepcopy(self.data)
        self.s = scheduler_module.VelairScheduler(self.hass, self.data, ClimateManager(self.hass), AsyncMock())
        self.addAsyncCleanup(self.s.async_stop)
        await self.s.async_start(apply_current_schedule=apply)

    def check_calls(self, *values):
        self.assertEqual([call for call in self.hass.calls if call[0] == "climate"], [('climate', 'set_preset_mode', {'entity_id': ENTITY, 'preset_mode': v})
                                           for v in values])

    async def fire(self, when):
        self.assertEqual(self.s.get_operational_status(), 'scheduled')
        self.assertEqual(self.s.next_event.when, when)
        timer, = [item for item in self.hass.timers if item[2] and item[0] == when]
        self.now = when
        timer[2] = False
        await timer[1](when)
        await self.hass.drain()

    async def test_full_attribute_only(self):
        self.publish(None)
        await self.start()
        self.check_calls()
        self.publish()
        await self.hass.drain()
        await self.fire(NOW + timedelta(hours=1))
        self.check_calls('eco', 'frost')
        for key in ('templates', 'zones', 'profiles'):
            self.assertEqual(self.data[key], self.before[key])

    async def test_direct_empty(self):
        self.publish([])
        await self.start('direct')
        self.publish()
        await self.hass.drain()
        self.check_calls('eco')

    async def test_hours_missing(self):
        await self.start('hours')
        self.publish()
        await self.hass.drain()
        self.check_calls('frost')

    async def test_already_set(self):
        self.publish([])
        await self.start()
        self.publish(preset='eco')
        await self.hass.drain()
        self.check_calls()
        self.assertEqual(self.s.get_operational_status(), 'scheduled')

    async def test_unavailable_then_empty_then_partial_then_ready(self):
        self.publish(None, state='unavailable')
        await self.start('profile')
        for modes, status in (([], 'waiting_capabilities'), (['none', 'eco'], 'invalid'), (MODES, 'ready')):
            self.publish(modes)
            await self.hass.drain()
            self.assertEqual(self.s.get_schedule_resolution_status(ENTITY)['status'], status)
            if status != 'ready':
                self.check_calls()
        self.check_calls('eco')
        self.assertEqual(self.s.next_event.when, NOW + timedelta(hours=1))

    async def test_incompatible_is_not_missing(self):
        self.publish(['comfort'])
        with self.assertLogs(scheduler_module.__name__, 'ERROR') as logs:
            await self.start()
            self.s.async_schedule_next_event()
        self.assertEqual(len(logs.records), 1)
        self.assertEqual(self.s.get_schedule_resolution_status(ENTITY)['status'], 'invalid')
        self.check_calls()

    async def test_no_startup_command_but_next_day_runs(self):
        await self.start('direct', apply=False, tomorrow=True)
        self.publish()
        await self.hass.drain()
        self.check_calls()
        await self.fire(NOW + timedelta(hours=25))
        self.check_calls('frost')

    async def test_seven_zones_staggered_and_batched(self):
        entities = [f'climate.room{i}' for i in range(7)]
        await self.start(entities=entities)
        for index, entity in enumerate(entities[:3]):
            self.publish(entity=entity)
            await self.hass.drain()
            self.assertEqual(self.s.get_operational_status(), 'scheduled')
            self.assertEqual(len([c for c in self.hass.calls if c[0] == 'climate']), index + 1)
        for entity in entities[3:6]:
            self.publish(entity=entity)
        await self.hass.drain()
        await self.fire(NOW + timedelta(hours=1))
        self.assertCountEqual([(d['entity_id'], s, d.get('preset_mode')) for dom, s, d in self.hass.calls if dom == 'climate'],
                              [(e, 'set_preset_mode', v) for e in entities[:-1] for v in ('eco', 'frost')])
        self.publish(entity=entities[-1])
        await self.hass.drain()
        self.assertEqual([d['preset_mode'] for dom, _, d in self.hass.calls if dom == 'climate'
                          and d['entity_id'] == entities[-1]], ['frost'])

    async def test_temporary_loss_and_normal_echo(self):
        self.publish()
        await self.start()
        self.publish([], preset='eco')
        await self.hass.drain()
        self.assertIsNone(self.s.next_event)
        self.publish(preset='eco')
        await self.hass.drain()
        with patch.object(self.s, 'async_schedule_next_event', wraps=self.s.async_schedule_next_event) as rebuild:
            self.publish(preset='eco')
            await self.hass.drain()
            rebuild.assert_not_called()
        await self.fire(NOW + timedelta(hours=1))
        self.check_calls('eco', 'frost')

    async def test_profile_switch_uses_new_intent(self):
        self.publish(None)
        await self.start('profile')
        await self.s.async_activate_profiles([])
        self.publish()
        await self.hass.drain()
        self.check_calls('frost')

    async def test_global_pause(self):
        await self.start()
        await self.s.async_set_mode('paused')
        self.publish()
        await self.hass.drain()
        self.check_calls()
        self.assertEqual(self.s.mode, 'paused')

    async def test_manual_adjustment(self):
        self.publish(None)
        await self.start()
        await self.s.async_enter_manual_adjustment(ENTITY)
        # Entering a manual hold explicitly restores the observed snapshot.
        baseline = deepcopy(self.hass.calls)
        self.publish()
        await self.hass.drain()
        self.assertEqual(self.hass.calls, baseline)
        self.assertEqual(self.s.get_zone_override_status(ENTITY)['state'], 'paused')
        self.assertIn('velair.manual_adjustment', [pause['pause_id'] for pause in self.data['zones'][ENTITY]['pauses']])

    async def test_stop_during_refresh(self):
        await self.start()
        async with self.s._profile_mutation_lock:
            self.publish()
            await asyncio.sleep(0)
            task = self.s._projection_capability_task
            self.assertIsNotNone(task)
            await self.s.async_stop()
            self.assertTrue(task.done())
        self.publish([])
        await self.hass.drain()
        self.assertFalse(any(item[2] for item in self.hass.listeners + self.hass.timers))
        self.check_calls()

    async def test_failed_rebuild_is_visible(self):
        await self.start()
        with patch.object(self.s, 'async_schedule_next_event', side_effect=RuntimeError('test failure')):
            with self.assertLogs(scheduler_module.__name__, 'ERROR'):
                self.publish()
                await self.hass.drain()
        self.assertEqual(self.s.get_schedule_resolution_status(ENTITY)['status'], 'rebuild_failed')
        self.publish(MODES + ['away'])
        await self.hass.drain()
        self.assertEqual(self.s.get_schedule_resolution_status(ENTITY)['status'], 'ready')
        self.check_calls('eco')
