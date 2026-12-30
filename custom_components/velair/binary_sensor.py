"""On-demand HVAC compatibility sensors for physical climate groups."""

from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import VelairConfigEntry
from .const import DOMAIN
from .entity import VelairEntity
from .hvac_compatibility import GroupMonitor, UNRECORDED_ATTRIBUTES

_KEY = "hvac_conflict_"


async def async_setup_entry(
    hass: HomeAssistant,
    entry: VelairConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Follow committed settings, including import and reset, without scheduler ticks."""
    scheduler = entry.runtime_data.scheduler
    registry = er.async_get(hass)
    sensors: dict[str, CompatibilitySensor] = {}
    prefix = f"{entry.entry_id}_{_KEY}"

    @callback
    def sync(groups: list[dict]) -> None:
        configured = {group["id"] for group in groups}
        for key in sensors.keys() - configured:
            sensors.pop(key).monitor.stop()
        # Also retire orphaned entries after offline changes to managed climates.
        registered = set()
        for item in er.async_entries_for_config_entry(registry, entry.entry_id):
            if (item.platform != DOMAIN or not item.entity_id.startswith("binary_sensor.")
                    or not item.unique_id.startswith(prefix)):
                continue
            key = item.unique_id[len(prefix):]
            if key not in configured:
                registry.async_remove(item.entity_id)
            else:
                registered.add(key)

        added = []
        for group in groups:
            key = group["id"]
            if key in sensors:
                sensors[key].update_group(group)
            elif group["enabled"] or key in registered:
                sensors[key] = sensor = CompatibilitySensor(hass, entry, group)
                sensor.monitor.start()
                added.append(sensor)
        if added:
            async_add_entities(added)

    @callback
    def stop() -> None:
        scheduler.hvac_compatibility_changed = None
        for sensor in sensors.values():
            sensor.monitor.stop()

    entry.async_on_unload(stop)
    scheduler.hvac_compatibility_changed = sync
    sync(scheduler.get_hvac_compatibility_groups())


class CompatibilitySensor(VelairEntity, BinarySensorEntity):
    """Report confirmed opposing modes and keep only the latest incident in memory."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_translation_key = "hvac_conflict"
    _unrecorded_attributes = UNRECORDED_ATTRIBUTES | {"velair_hvac_group_id"}

    def __init__(self, hass, entry, group: dict) -> None:
        super().__init__(entry, _KEY + group["id"])
        self._added = False
        self._attr_translation_placeholders = {"group": group["name"]}
        self.monitor = GroupMonitor(hass, group, self._publish)

    @callback
    def update_group(self, group: dict) -> None:
        if group["name"] != self.monitor.group["name"]:
            self._attr_translation_placeholders = {"group": group["name"]}
            # Home Assistant caches translated entity names on first use.
            self.__dict__.pop("name", None)
        self.monitor.update(group)

    @property
    def available(self) -> bool:
        return self.monitor.group["enabled"]

    @property
    def is_on(self) -> bool | None:
        return self.monitor.state

    @property
    def extra_state_attributes(self) -> dict:
        # Settings must still find this sensor after an entity or group rename.
        return {"velair_hvac_group_id": self.monitor.group["id"], **self.monitor.attributes}

    async def async_added_to_hass(self) -> None:
        # Only the group monitor publishes changes. Do not subscribe to the scheduler.
        self._added = True

    async def async_will_remove_from_hass(self) -> None:
        self._added = False

    @callback
    def _publish(self) -> None:
        if self._added:
            self.async_write_ha_state()
