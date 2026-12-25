"""Velair integration."""

from __future__ import annotations

from dataclasses import dataclass
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_CORE_CONFIG_UPDATE, EVENT_HOMEASSISTANT_STOP
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.typing import ConfigType

from .api import async_setup_api
from .climate_delivery import ClimateDeliveryCoordinator
from .climate_manager import ClimateManager
from .climate_change_monitor import ClimateChangeMonitor
from .config_helpers import (
    get_configured_climate_entities,
    should_apply_active_schedule_on_startup,
)
from .const import DOMAIN, PLATFORMS
from .entity_registry import cleanup_entity_registry
from .execution import ExecutionAuthority
from .external_execution import ExternalExecutionManager
from .external_execution.registry import build_provider_registry
from .frontend import (
    async_setup_frontend,
    async_setup_frontend_resources,
    async_setup_frontend_route,
    async_unload_frontend,
)
from .panel_navigation import PanelNavigationStore, async_migrate_panel_navigation
from .runtime_diagnostics import RuntimeDiagnosticsManager
from .scheduler import VelairScheduler
from .services import async_setup_services, async_unload_services
from .storage import VelairStorage
from .shared_demand import SharedDemandController, SIGNAL_SHARED_DEMAND_LIVE_UPDATED
from .temperature_migration import (
    TemperatureMigrationNotifications,
)

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


@dataclass(slots=True)
class VelairData:
    """Runtime data for Velair."""

    climate_delivery: ClimateDeliveryCoordinator
    climate_manager: ClimateManager
    diagnostics: RuntimeDiagnosticsManager
    scheduler: VelairScheduler
    storage: VelairStorage
    climate_change_monitor: ClimateChangeMonitor
    external_execution: ExternalExecutionManager
    shared_demand: SharedDemandController
    temperature_notifications: TemperatureMigrationNotifications | None = None


type VelairConfigEntry = ConfigEntry[VelairData]


async def async_setup(hass: HomeAssistant, _config: ConfigType) -> bool:
    """Set up Velair before config entries are loaded."""
    await async_setup_frontend_route(hass)
    await async_setup_frontend_resources(hass)
    return True


async def async_migrate_entry(hass: HomeAssistant, entry: VelairConfigEntry) -> bool:
    """Apply config-entry migrations before setting up Velair."""
    return await async_migrate_panel_navigation(hass, entry)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: VelairConfigEntry,
) -> bool:
    """Set up Velair from a config entry."""
    climate_entities = get_configured_climate_entities(entry)
    storage = VelairStorage(hass, entry.entry_id)
    data = await storage.async_load(climate_entities)
    execution_authority = ExecutionAuthority(data)
    climate_manager = ClimateManager(hass, execution_authority)
    external_execution = ExternalExecutionManager(
        data,
        build_provider_registry(hass),
        storage.async_save,
        climate_manager.temperature_unit,
        authority=execution_authority,
    )
    diagnostics = RuntimeDiagnosticsManager(hass, climate_entities, entry.entry_id)
    await diagnostics.async_load_policy()
    climate_delivery = ClimateDeliveryCoordinator(hass, diagnostics.observe_delivery)

    @callback
    def _stop_delivery(_event: Event) -> None:
        # HA shutdown does not unload entries. Retire deadlines before they
        # can start recovery work during the final writes.
        climate_delivery.async_begin_shutdown()

    entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _stop_delivery))
    if hass.is_stopping:
        climate_delivery.async_begin_shutdown()

    scheduler = VelairScheduler(
        hass,
        data,
        climate_manager,
        storage.async_save,
        climate_delivery,
        external_execution=external_execution,
        target_applied_observer=diagnostics.observe_target_applied,
    )
    scheduler.set_temperature_migration_blocked(
        storage.temperature_migration_required
    )
    climate_change_monitor = ClimateChangeMonitor(
        hass, climate_entities, climate_manager, scheduler, execution_authority
    )
    shared_demand = SharedDemandController(hass, data, storage.async_save, scheduler)
    scheduler.shared_demand_changed = shared_demand.request_refresh
    scheduler.shared_demand_statuses = shared_demand.get_statuses
    temperature_notifications = TemperatureMigrationNotifications(hass, entry.entry_id)

    entry.runtime_data = VelairData(
        climate_delivery=climate_delivery,
        climate_manager=climate_manager,
        diagnostics=diagnostics,
        scheduler=scheduler,
        storage=storage,
        climate_change_monitor=climate_change_monitor,
        external_execution=external_execution,
        shared_demand=shared_demand,
        temperature_notifications=temperature_notifications,
    )

    hass.data.setdefault(DOMAIN, {})
    runtime = {
        "climate_delivery": climate_delivery,
        "climate_manager": climate_manager,
        "entry": entry,
        "diagnostics": diagnostics,
        "operation_active": None,
        "operation_recovery": None,
        "panel_navigation": PanelNavigationStore.for_entry(hass, entry.entry_id),
        "scheduler": scheduler,
        "storage": storage,
        "climate_change_monitor": climate_change_monitor,
        "external_execution": external_execution,
        "shared_demand": shared_demand,
    }
    hass.data[DOMAIN][entry.entry_id] = runtime

    async_setup_api(hass)
    await async_setup_frontend(hass)
    await async_setup_services(hass)
    diagnostics.async_start(runtime)
    entry.async_on_unload(diagnostics.async_stop)
    entry.async_on_unload(temperature_notifications.stop)

    @callback
    def _handle_temperature_unit_update(event: Event) -> None:
        if temperature_notifications.stopped:
            return
        if getattr(event, "event_type", None) == EVENT_CORE_CONFIG_UPDATE:
            scheduler.handle_schedule_timezone_change()
        entity_id = event.data.get("entity_id")
        if isinstance(entity_id, str):
            hass.async_create_task(
                scheduler.async_capture_reported_target_temp_steps(entity_id)
            )
        blocked = bool(
            storage.temperature_migration_required
            or runtime.get("operation_active")
            or runtime.get("operation_recovery")
        )
        was_blocked = scheduler.temperature_migration_blocked
        scheduler.set_temperature_migration_blocked(blocked)
        temperature_notifications.request(
            blocked, storage.temperature_migration_status().get("reason") if blocked else None,
        )
        if blocked:
            return
        elif was_blocked:

            async def _async_resume_after_unit_revert() -> None:
                await temperature_notifications.async_wait()
                if temperature_notifications.stopped or scheduler.temperature_migration_blocked:
                    return
                await scheduler.async_start(
                    apply_current_schedule=(
                        should_apply_active_schedule_on_startup(entry)
                    )
                )

            hass.async_create_task(_async_resume_after_unit_revert())

    entry.async_on_unload(
        hass.bus.async_listen(EVENT_CORE_CONFIG_UPDATE, _handle_temperature_unit_update)
    )
    entry.async_on_unload(
        async_track_state_change_event(
            hass,
            climate_entities,
            _handle_temperature_unit_update,
        )
    )

    await scheduler.async_capture_reported_target_temp_steps()

    if storage.temperature_migration_required:
        temperature_notifications.request(True, storage.temperature_migration_status().get("reason"))
        await temperature_notifications.async_wait()
    else:
        await scheduler.async_start(
            apply_current_schedule=should_apply_active_schedule_on_startup(entry)
        )

    climate_change_monitor.async_start()
    entry.async_on_unload(climate_change_monitor.async_stop)
    await shared_demand.async_start()

    diagnostics.async_finish_startup()
    cleanup_entity_registry(hass, entry, climate_entities)

    if PLATFORMS:
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    return True


async def async_remove_entry(hass: HomeAssistant, entry: VelairConfigEntry) -> None:
    """Remove account navigation preferences for the deleted entry."""
    await PanelNavigationStore.for_entry(hass, entry.entry_id).async_remove()


async def async_unload_entry(
    hass: HomeAssistant,
    entry: VelairConfigEntry,
) -> bool:
    """Unload a Velair config entry."""
    if PLATFORMS and not await hass.config_entries.async_unload_platforms(
        entry, PLATFORMS
    ):
        return False

    try:
        try:
            temperature_notifications = getattr(entry.runtime_data, "temperature_notifications", None)
            if temperature_notifications is not None:
                await temperature_notifications.async_stop()
        except Exception:
            _LOGGER.exception("Failed to stop temperature migration notifications cleanly")
        try:
            shared_demand = getattr(entry.runtime_data, "shared_demand", None)
            if shared_demand is not None:
                await shared_demand.async_stop()
        except Exception:
            _LOGGER.exception("Failed to stop shared climate supply cleanly")
        try:
            await entry.runtime_data.scheduler.async_stop()
        except Exception:  # Keep unload recoverable after best-effort RA restore.
            _LOGGER.exception("Failed to stop the Velair scheduler cleanly")
    finally:
        try:
            await entry.runtime_data.climate_delivery.async_stop()
        except Exception:
            _LOGGER.exception("Failed to stop Velair climate delivery cleanly")
        try:
            entry.runtime_data.diagnostics.async_stop()
        except Exception:
            _LOGGER.exception("Failed to stop Velair diagnostics cleanly")

    await async_unload_frontend(hass)
    hass.data[DOMAIN].pop(entry.entry_id, None)
    async_dispatcher_send(hass, SIGNAL_SHARED_DEMAND_LIVE_UPDATED)
    if not hass.data[DOMAIN]:
        await async_unload_services(hass)

    return True
