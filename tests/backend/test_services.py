"""Home Assistant service boundary tests."""

from __future__ import annotations

from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock

from . import helpers as _helpers  # noqa: F401  # Install focused HA/voluptuous stubs.

import voluptuous as vol

from custom_components.velair.const import (
    DOMAIN,
    SERVICE_ACTIVATE_PROFILE,
    SERVICE_BOOST,
    SERVICE_DEACTIVATE_PROFILE,
    SERVICE_PAUSE_ZONE,
    SERVICE_RESUME_ZONE,
    SERVICE_SET_HVAC_MODE,
    SERVICE_SET_TEMPERATURE,
    SERVICE_SET_EXTERNAL_CHANGE_POLICY,
    SERVICE_ENTER_MANUAL_ADJUSTMENT,
    SERVICE_RESUME_AUTOMATIC_CONTROL,
)
from custom_components.velair.services import (
    HomeAssistantError,
    BOOST_SCHEMA,
    _validate_pause_id,
    RESUME_ZONE_SCHEMA,
    SET_HVAC_MODE_SCHEMA,
    SET_TEMPERATURE_SCHEMA,
    async_setup_services,
    async_unload_services,
)


class _ServiceRegistry:
    def __init__(self) -> None:
        self.handlers: dict[tuple[str, str], tuple[object, object]] = {}
        self.removed: list[tuple[str, str]] = []
        self.response_modes = {}

    def has_service(self, domain: str, service: str) -> bool:
        return (domain, service) in self.handlers

    def async_register(self, domain, service, handler, *, schema=None, supports_response=None) -> None:
        self.handlers[(domain, service)] = (handler, schema)
        self.response_modes[(domain, service)] = supports_response

    def async_remove(self, domain: str, service: str) -> None:
        self.removed.append((domain, service))


class ClimateProfileServiceTest(unittest.IsolatedAsyncioTestCase):
    """Verify registration, schema, forwarding, and error mapping."""

    def setUp(self) -> None:
        self.scheduler = SimpleNamespace(
            async_activate_profile=AsyncMock(),
            async_deactivate_profile=AsyncMock(),
            async_pause_zone=AsyncMock(),
            async_resume_zone=AsyncMock(),
            async_update_external_change_policy=AsyncMock(),
            async_enter_manual_adjustment=AsyncMock(),
            async_resume_automatic_control=AsyncMock(),
            async_set_hvac_mode=AsyncMock(),
            async_set_temperature=AsyncMock(),
            async_set_zone_boost=AsyncMock(),
            ensure_managed_entity=Mock(),
            set_temperature_migration_blocked=Mock(),
            temperature_migration_blocked=False,
        )
        self.services = _ServiceRegistry()
        self.hass = SimpleNamespace(
            services=self.services,
            data={
                DOMAIN: {
                    "entry": {
                        "scheduler": self.scheduler,
                        "storage": SimpleNamespace(
                            temperature_migration_required=False
                        ),
                        "operation_active": None,
                        "operation_recovery": None,
                    }
                }
            },
        )

    async def test_activate_profile_service_accepts_id_or_normal_and_unloads(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_ACTIVATE_PROFILE)]

        await handler(SimpleNamespace(data=schema({"profile_id": "away"})))
        await handler(SimpleNamespace(data=schema({})))

        deactivate_handler, _schema = self.services.handlers[
            (DOMAIN, SERVICE_DEACTIVATE_PROFILE)
        ]
        await deactivate_handler(SimpleNamespace(data={}))

        self.assertEqual(
            self.scheduler.async_activate_profile.await_args_list[0].args,
            ("away",),
        )
        self.assertEqual(
            self.scheduler.async_activate_profile.await_args_list[0].kwargs,
            {"source": "service"},
        )
        self.assertEqual(
            self.scheduler.async_activate_profile.await_args_list[1].args,
            (None,),
        )
        self.assertEqual(
            self.scheduler.async_activate_profile.await_args_list[1].kwargs,
            {"source": "service"},
        )
        self.scheduler.async_deactivate_profile.assert_awaited_once_with(
            source="service"
        )
        await async_unload_services(self.hass)
        self.assertIn((DOMAIN, SERVICE_ACTIVATE_PROFILE), self.services.removed)
        self.assertIn((DOMAIN, SERVICE_DEACTIVATE_PROFILE), self.services.removed)

    async def test_activate_profile_service_maps_scheduler_validation_errors(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_ACTIVATE_PROFILE)]
        self.scheduler.async_activate_profile.side_effect = ValueError("unknown profile")

        with self.assertRaisesRegex(HomeAssistantError, "unknown profile"):
            await handler(SimpleNamespace(data=schema({"profile_id": "missing"})))

    async def test_set_hvac_mode_schema_and_forwarding(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_SET_HVAC_MODE)]

        data = schema({"entity_id": "climate.salon", "hvac_mode": "cool"})
        self.assertEqual(data, SET_HVAC_MODE_SCHEMA(data))
        await handler(SimpleNamespace(data=data))

        self.scheduler.ensure_managed_entity.assert_called_with("climate.salon")
        self.scheduler.async_set_hvac_mode.assert_awaited_once_with(
            "climate.salon",
            "cool",
            event_source="service_set_hvac_mode",
        )
        with self.assertRaises(vol.Invalid):
            schema(
                {
                    "entity_id": "climate.salon",
                    "hvac_mode": "heat",
                    "temperature": 21,
                }
            )

        self.scheduler.async_set_hvac_mode.side_effect = ValueError("unsupported mode")
        with self.assertRaisesRegex(HomeAssistantError, "unsupported mode"):
            await handler(
                SimpleNamespace(
                    data=schema(
                        {"entity_id": "climate.salon", "hvac_mode": "unknown"}
                    )
                )
            )

        await async_unload_services(self.hass)
        self.assertIn((DOMAIN, SERVICE_SET_HVAC_MODE), self.services.removed)

    def test_set_temperature_contract_remains_separate(self) -> None:
        scalar = SET_TEMPERATURE_SCHEMA(
            {
                "entity_id": "climate.salon",
                "temperature": 21,
                "hvac_mode": "heat",
            }
        )
        self.assertEqual(21.0, scalar["temperature"])
        with self.assertRaises(vol.Invalid):
            SET_TEMPERATURE_SCHEMA(
                {"entity_id": "climate.salon", "hvac_mode": "heat"}
            )
        self.assertNotEqual(SERVICE_SET_TEMPERATURE, SERVICE_SET_HVAC_MODE)

    def test_boost_accepts_exactly_one_target_source(self) -> None:
        base = {"entity_id": "climate.salon", "duration_minutes": 30}
        for value in (-3, 2.5, 0, "-1.5"):
            with self.subTest(offset=value):
                result = BOOST_SCHEMA({**base, "temperature_offset": value})
                self.assertEqual(result["temperature_offset"], float(value))
        for target in ({"temperature": 22}, {"target_temp_low": 20, "target_temp_high": 24}):
            self.assertEqual(BOOST_SCHEMA({**base, **target}), {**base, **target})
            with self.assertRaisesRegex(vol.Invalid, "cannot be combined"):
                BOOST_SCHEMA({**base, **target, "temperature_offset": -3})
        for target in ({}, {"target_temp_low": 20}, {"target_temp_high": 24}):
            with self.subTest(target=target), self.assertRaises(vol.Invalid):
                BOOST_SCHEMA({**base, **target})

    def test_boost_rejects_invalid_offsets_and_partial_absolute_mixtures(self) -> None:
        base = {"entity_id": "climate.salon", "duration_minutes": 30}
        for value in (True, False, None, "", "bad", float("nan"), float("inf"), -float("inf")):
            with self.subTest(offset=value), self.assertRaisesRegex(vol.Invalid, "finite number"):
                BOOST_SCHEMA({**base, "temperature_offset": value})
        for key in ("temperature", "target_temp_low", "target_temp_high"):
            with self.subTest(field=key), self.assertRaisesRegex(vol.Invalid, "cannot be combined"):
                BOOST_SCHEMA({**base, "temperature_offset": -3, key: 20})
        with self.assertRaises(vol.Invalid):
            SET_TEMPERATURE_SCHEMA({"entity_id": "climate.salon", "temperature_offset": -3})

    async def test_relative_boost_service_forwards_offset_and_normal_options(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_BOOST)]
        data = schema({"entity_id": "climate.salon", "duration_minutes": 30,
                       "temperature_offset": -3, "hvac_mode": "heat", "fan_mode": "quiet"})
        await handler(SimpleNamespace(data=data))
        self.scheduler.ensure_managed_entity.assert_called_with("climate.salon")
        args, kwargs = self.scheduler.async_set_zone_boost.await_args
        self.assertEqual(args[:2], ("climate.salon", None))
        self.assertEqual(args[3], "heat")
        self.assertEqual(kwargs["temperature_offset"], -3)
        self.assertEqual(kwargs["fan_mode"], "quiet")
        self.assertIsNone(kwargs["target_temp_low"])
        self.assertIsNone(kwargs["target_temp_high"])

    async def test_absolute_boost_forwarding_does_not_inject_offset(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_BOOST)]
        await handler(SimpleNamespace(data=schema({"entity_id": "climate.salon",
                     "duration_minutes": 30, "temperature": 22})))
        self.assertEqual(self.scheduler.async_set_zone_boost.await_args.args[1], 22)
        self.assertNotIn("temperature_offset", self.scheduler.async_set_zone_boost.await_args.kwargs)

    async def test_relative_boost_errors_are_mapped_and_unmanaged_targets_rejected(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_BOOST)]
        call = SimpleNamespace(data=schema({"entity_id": "climate.salon",
                     "duration_minutes": 30, "temperature_offset": -3}))
        self.scheduler.async_set_zone_boost.side_effect = ValueError("No valid reported target")
        with self.assertRaisesRegex(HomeAssistantError, "No valid reported target"):
            await handler(call)
        self.scheduler.async_set_zone_boost.reset_mock()
        self.scheduler.ensure_managed_entity.side_effect = ValueError("unmanaged entity")
        with self.assertRaisesRegex(HomeAssistantError, "unmanaged entity"):
            await handler(call)
        self.scheduler.async_set_zone_boost.assert_not_awaited()

    async def test_pause_and_resume_zone_forward_optional_pause_id(self) -> None:
        await async_setup_services(self.hass)
        pause_handler, pause_schema = self.services.handlers[
            (DOMAIN, SERVICE_PAUSE_ZONE)
        ]
        resume_handler, resume_schema = self.services.handlers[
            (DOMAIN, SERVICE_RESUME_ZONE)
        ]

        await pause_handler(
            SimpleNamespace(
                data=pause_schema(
                    {
                        "entity_id": "climate.salon",
                        "action": "none",
                        "pause_id": "window_guard",
                    }
                )
            )
        )
        await resume_handler(
            SimpleNamespace(
                data=resume_schema(
                    {
                        "entity_id": "climate.salon",
                        "apply_current_schedule": True,
                        "pause_id": "window_guard",
                    }
                )
            )
        )

        self.scheduler.async_pause_zone.assert_awaited_once_with(
            "climate.salon",
            until=None,
            action="none",
            pause_id="window_guard",
        )
        self.scheduler.async_resume_zone.assert_awaited_once_with(
            "climate.salon",
            apply_current_schedule=True,
            pause_id="window_guard",
            reason="service",
        )

    async def test_pause_zone_forwards_turn_off_once(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_PAUSE_ZONE)]
        await handler(SimpleNamespace(data=schema({
            "entity_id": "climate.salon", "action": "turn_off_once", "pause_id": "away",
            "expected_unpaused": True,
        })))
        self.scheduler.async_pause_zone.assert_awaited_once_with(
            "climate.salon", until=None, action="turn_off_once", pause_id="away", expected_unpaused=True,
        )

    def test_pause_id_service_validation(self) -> None:
        self.assertEqual(_validate_pause_id(" owner:zone-1 "), "owner:zone-1")
        for value in ("", "_owner", "owner with spaces", "x" * 129):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    _validate_pause_id(value)

    async def test_pause_until_next_block_schema_and_forwarding(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_PAUSE_ZONE)]
        data = {"entity_id": "climate.salon", "pause_id": "external_control",
                "action": "none", "until_next_block": True}
        await handler(SimpleNamespace(data=schema(data)))
        self.scheduler.ensure_managed_entity.assert_called_with("climate.salon")
        self.scheduler.async_pause_zone.assert_awaited_once_with(
            "climate.salon", until=None, action="none", pause_id="external_control",
            until_next_block=True,
        )
        with self.assertRaisesRegex(vol.Invalid, "cannot be used together"):
            schema({**data, "duration_minutes": 30})
        self.assertFalse(schema({**data, "until_next_block": False,
                                 "duration_minutes": 30})["until_next_block"])

    async def test_pause_until_next_block_maps_missing_schedule_error(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_PAUSE_ZONE)]
        self.scheduler.async_pause_zone.side_effect = ValueError("No future schedule block")
        with self.assertRaisesRegex(HomeAssistantError, "No future schedule block"):
            await handler(SimpleNamespace(data=schema({
                "entity_id": "climate.salon", "action": "none", "until_next_block": True,
            })))

    async def test_pause_until_next_block_rejects_unmanaged_target(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_PAUSE_ZONE)]
        self.scheduler.ensure_managed_entity.side_effect = ValueError("unmanaged entity")
        with self.assertRaisesRegex(HomeAssistantError, "unmanaged entity"):
            await handler(SimpleNamespace(data=schema({
                "entity_id": "climate.other", "action": "none", "until_next_block": True,
            })))
        self.scheduler.async_pause_zone.assert_not_awaited()

    async def test_external_policy_service_does_not_inject_default_duration(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[
            (DOMAIN, SERVICE_SET_EXTERNAL_CHANGE_POLICY)
        ]

        await handler(
            SimpleNamespace(
                data=schema(
                    {
                        "entity_id": "climate.salon",
                        "policy": "keep_automatic",
                    }
                )
            )
        )

        self.scheduler.async_update_external_change_policy.assert_awaited_once_with(
            "climate.salon",
            {"action": "keep_automatic"},
        )

    async def test_guarded_manual_and_boost_service_contract(self) -> None:
        await async_setup_services(self.hass)
        enter, schema = self.services.handlers[(DOMAIN, SERVICE_ENTER_MANUAL_ADJUSTMENT)]
        boost, boost_schema = self.services.handlers[(DOMAIN, SERVICE_BOOST)]
        target = {"entity_id": "climate.salon", "temperature": 21, "hvac_mode": "heat"}
        start = "2026-01-02T03:04:05+00:00"
        manual = {**target, "expected_manual_start": start}
        for invalid in (target, {**manual, "expected_boost_start": "none"},
                        {**manual, "expected_manual_start": "none"},
                        {**manual, "hvac_mode": "off"}, {**manual, "target_temp_low": 18}):
            with self.subTest(invalid=invalid), self.assertRaises(vol.Invalid):
                schema(invalid)
        await enter(SimpleNamespace(data=schema({**target, "expected_boost_start": "none"})))
        self.scheduler.async_enter_manual_adjustment.assert_awaited_once_with(
            "climate.salon", temperature=21, hvac_mode="heat", expected_boost_start="none",
        )
        with self.assertRaises(vol.Invalid):
            boost_schema(manual)
        await boost(SimpleNamespace(data=boost_schema({**manual, "duration_minutes": 60})))
        self.assertEqual(self.scheduler.async_set_zone_boost.await_args.kwargs["expected_manual_start"], start)

    async def test_enter_manual_adjustment_defaults_to_saved_policy(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_ENTER_MANUAL_ADJUSTMENT)]

        await handler(SimpleNamespace(data=schema({"entity_id": "climate.salon"})))
        self.scheduler.async_enter_manual_adjustment.assert_awaited_once_with("climate.salon")
        for legacy_field, value in (("policy", "for_duration"), ("duration_minutes", 45)):
            with self.subTest(field=legacy_field):
                with self.assertRaises(vol.Invalid):
                    schema({"entity_id": "climate.salon", legacy_field: value})

    async def test_enter_manual_adjustment_service_is_blocked_during_temperature_migration(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_ENTER_MANUAL_ADJUSTMENT)]
        self.hass.data[DOMAIN]["entry"]["storage"].temperature_migration_required = True
        self.scheduler.temperature_migration_blocked = True

        with self.assertRaisesRegex(HomeAssistantError, "temperature-data migration"):
            await handler(SimpleNamespace(data=schema({"entity_id": "climate.salon"})))

        self.scheduler.async_enter_manual_adjustment.assert_not_awaited()

    async def test_resume_automatic_service_is_blocked_during_temperature_migration(self) -> None:
        await async_setup_services(self.hass)
        handler, schema = self.services.handlers[(DOMAIN, SERVICE_RESUME_AUTOMATIC_CONTROL)]
        self.hass.data[DOMAIN]["entry"]["storage"].temperature_migration_required = True
        self.scheduler.temperature_migration_blocked = True

        with self.assertRaisesRegex(HomeAssistantError, "temperature-data migration"):
            await handler(SimpleNamespace(data=schema({"entity_id": "climate.salon"})))

        self.scheduler.async_resume_automatic_control.assert_not_awaited()

    def test_resume_zone_rejects_ambiguous_resume_all_values(self) -> None:
        with self.assertRaises(vol.Invalid):
            RESUME_ZONE_SCHEMA(
                {
                    "entity_id": "climate.salon",
                    "pause_id": "window",
                    "resume_all": True,
                }
            )
        with self.assertRaises(vol.Invalid):
            RESUME_ZONE_SCHEMA(
                {"entity_id": "climate.salon", "resume_all": False}
            )
