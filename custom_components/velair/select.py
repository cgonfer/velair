"""Select entities for Velair."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import VelairConfigEntry
from .const import MODE_DEFAULT_OPTION, MODE_MANUAL_OPTION
from .entity import VelairEntity

DEFAULT_OPTION = MODE_DEFAULT_OPTION
MANUAL_OPTION = MODE_MANUAL_OPTION


async def async_setup_entry(
    hass: HomeAssistant,
    entry: VelairConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the Velair mode select."""
    async_add_entities([VelairModeSelect(entry)])


class VelairModeSelect(VelairEntity, SelectEntity):
    """Native selector with stable built-in values and user-defined mode names."""

    _attr_translation_key = "mode"
    _unrecorded_attributes = frozenset({
        "base_profile_ids", "effective_profile_ids", "zone_profile_overrides",
    })

    def __init__(self, entry: VelairConfigEntry) -> None:
        """Initialize the select."""
        super().__init__(entry, "mode")

    @property
    def available(self) -> bool:
        """Return whether Mode selection is safe to use."""
        return not self.scheduler.temperature_migration_blocked

    @property
    def options(self) -> list[str]:
        """Return built-in options followed by custom mode names."""
        return [
            DEFAULT_OPTION,
            MANUAL_OPTION,
            *(mode["name"] for mode in self.scheduler.get_modes()),
        ]

    @property
    def current_option(self) -> str:
        """Derive the selector state from the active profile and mode marker."""
        selection = self.scheduler.published_profile_selection
        active_profile_ids = selection["base_profile_ids"]
        if selection.get("zone_profile_overrides"):
            return MANUAL_OPTION
        if not active_profile_ids:
            return DEFAULT_OPTION
        name = self._matching_mode_name(selection["base_mode_id"], active_profile_ids)
        return name or MANUAL_OPTION

    def _matching_mode_name(
        self, mode_id: str | None, profile_ids: list[str]
    ) -> str | None:
        """Only identify a saved Mode that still describes the base Profiles."""
        if not mode_id or not profile_ids:
            return None
        for mode in self.scheduler.get_modes():
            if mode["key"] == mode_id and mode["profile_ids"] == profile_ids:
                return mode["name"]
        return None

    @property
    def extra_state_attributes(self) -> dict[str, object] | None:
        """Expose the household selection, including direct Profiles and Default exceptions."""
        selection = self.scheduler.published_profile_selection
        attributes = {
            key: selection[key]
            for key in ("base_profile_ids", "effective_profile_ids", "zone_profile_overrides")
            if selection[key]
        }
        mode_id = selection["base_mode_id"]
        name = self._matching_mode_name(mode_id, selection["base_profile_ids"])
        if name:
            attributes.update(base_mode_id=mode_id, base_mode_name=name)
        return attributes or None

    async def async_select_option(self, option: str) -> None:
        """Apply a built-in or custom mode."""
        if option == DEFAULT_OPTION:
            await self.scheduler.async_deactivate_profile(source="select")
            return
        if option == MANUAL_OPTION:
            await self.scheduler.async_clear_velair_mode()
            return
        mode = next(
            (
                mode
                for mode in self.scheduler.get_modes()
                if mode["name"] == option
            ),
            None,
        )
        if mode is None:
            raise ValueError(f"Unknown mode option: {option}")
        await self.scheduler.async_select_velair_mode(mode["key"])
