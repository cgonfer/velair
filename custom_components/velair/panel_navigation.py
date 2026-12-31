"""Persist panel navigation for each Home Assistant account."""

from __future__ import annotations

from asyncio import Lock
from collections.abc import Callable, Iterable, Mapping
from copy import deepcopy
from functools import cache, cached_property
from typing import Any, Literal

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

PANEL_NAVIGATION_MINOR_VERSION = 2
_STORES_KEY = f"{DOMAIN}_panel_navigation_stores"
PANEL_TAB_KEYS = (
    "schedules",
    "modes",
    "templates",
    "room-groups",
    "supply-control",
    "sensors",
    "comfort",
    "preconditioning",
    "planned-return",
    "diagnostics",
    "settings",
)
GROUP_SUBSECTIONS = {
    "schedules": ("default", "profiles"),
    "templates": ("templates", "presets"),
}
PINNABLE_VIEWS = tuple(view for view in PANEL_TAB_KEYS if view not in GROUP_SUBSECTIONS)
MORE_SHORTCUTS = (
    *PINNABLE_VIEWS,
    *(f"{group}/{section}" for group, sections in GROUP_SUBSECTIONS.items() for section in sections),
)
# Match the catalog's automatic order, independently of selection serialization.
MORE_CATALOG_ORDER = (
    "schedules/default", "schedules/profiles", "modes", "templates/templates",
    "templates/presets", "planned-return", "sensors", "comfort", "preconditioning",
    "room-groups", "supply-control", "diagnostics", "settings",
)
DISPLAY_TAB_KEYS = ("overview", *PANEL_TAB_KEYS)
TAB_DISPLAY_OVERRIDES = ("icon", "both")
GROUP_MODES = ("none", "first", "second", "both")
INTRODUCTION_ACTIONS = ("offer", "complete", "suppress")
_OPERATION_FIELDS = {
    "pin": {"view", "pinned"},
    "set_more_shortcut": {"shortcut", "shown"},
    "set_more_order_mode": {"mode"},
    "move_more_shortcut": {"shortcut", "direction"},
    "set_more_display": {"display"},
    "set_group": {"group", "mode"},
    "set_default": {"group", "subsection"},
    "move_tab": {"tab", "direction"},
    "set_tab_display": {"tab", "display"},
    "introduction": {"action"},
    "reset": set(),
    "offer_pin_hint": set(),
}


def valid_navigation_update(message: dict[str, Any]) -> bool:
    """Validate the fields belonging to the selected operation."""
    operation = message.get("operation")
    if not isinstance(operation, str):
        return False
    fields = _OPERATION_FIELDS.get(operation)
    if fields is None or set(message) - {"id", "type", "operation"} != fields:
        return False
    if not fields:
        return True
    if operation == "pin":
        return message["view"] in PINNABLE_VIEWS and isinstance(message["pinned"], bool)
    if operation == "set_more_shortcut":
        return message["shortcut"] in MORE_SHORTCUTS and isinstance(message["shown"], bool)
    if operation == "set_more_order_mode":
        return message["mode"] in ("automatic", "custom")
    if operation == "move_more_shortcut":
        return message["shortcut"] in MORE_SHORTCUTS and message["direction"] in ("up", "down")
    if operation == "set_more_display":
        return message["display"] in ("both", "icon")
    if operation == "introduction":
        return message["action"] in INTRODUCTION_ACTIONS
    if operation == "move_tab":
        return message["tab"] in PANEL_TAB_KEYS and message["direction"] in ("up", "down")
    if operation == "set_tab_display":
        return message["tab"] in DISPLAY_TAB_KEYS and message["display"] in ("text", *TAB_DISPLAY_OVERRIDES)
    group = message["group"]
    if not isinstance(group, str) or group not in GROUP_SUBSECTIONS:
        return False
    if operation == "set_group":
        return message["mode"] in GROUP_MODES
    return message["subsection"] in GROUP_SUBSECTIONS[group]


class PanelNavigationStore:
    """Serialize and persist account changes independently of climate settings."""

    @classmethod
    def for_entry(cls, hass: HomeAssistant, entry_id: str) -> PanelNavigationStore:
        """Share preferences and their write lock across config-entry reloads."""
        stores = hass.data.setdefault(_STORES_KEY, {})
        if entry_id not in stores:
            stores[entry_id] = cls(hass, entry_id)
        return stores[entry_id]

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        self._hass = hass
        self._entry_id = entry_id
        self._lock = Lock()
        self._data: dict[str, Any] | None = None

    def _create_store(self) -> Store[dict[str, Any]]:
        key = f"{DOMAIN}.{self._entry_id}.panel_navigation"
        return Store(self._hass, 1, key, private=True, atomic_writes=True)

    @cached_property
    def _store(self) -> Store[dict[str, Any]]:
        return self._create_store()

    @cached_property
    def _readback(self) -> Store[dict[str, Any]]:
        return self._create_store()

    async def async_prepare_upgrade(self, account_ids: Iterable[str]) -> None:
        """Record the upgrade cohort once, including an empty cohort."""
        async with self._lock:
            data = await self._async_load()
            if "eligible_users" not in data:
                await self._async_save({**data, "eligible_users": sorted(set(account_ids))})

    async def async_request(
        self,
        account_id: str,
        configuration: Callable[[], Mapping[str, Any]],
        update: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Initialize or update one account and return its committed preferences."""
        async with self._lock:
            data = await self._async_load()
            accounts = data["preferences"]
            original = accounts.get(account_id)
            if original is not None:
                preferences = deepcopy(original)
            elif account_id in data.get("eligible_users", ()):
                preferences = _initial_preferences(configuration())
            else:
                preferences = _initial_preferences()

            _reconcile_tab_order(preferences)
            display = preferences.get("tab_display")
            preferences["tab_display"] = {
                tab: value for tab, value in display.items()
                if tab in DISPLAY_TAB_KEYS and value in TAB_DISPLAY_OVERRIDES
            } if isinstance(display, dict) else {}
            offer = _apply_update(preferences, update) if update is not None else None
            if preferences != original:
                await self._async_save(
                    {**data, "preferences": {**accounts, account_id: preferences}}
                )
            result = {
                **deepcopy(preferences),
                "more_shortcuts": _more_shortcuts(preferences),
                "more_order_mode": _more_order_mode(preferences),
                "more_order": _more_order(preferences),
                "more_display": "icon" if preferences.get("more_display") == "icon" else "both",
                "show_intro": offer == "show_intro",
            }
            if offer == "show_pin_hint":
                result["show_pin_hint"] = True
            return result

    async def async_remove(self) -> None:
        """Remove the navigation data when its integration entry is deleted."""
        async with self._lock:
            await self._store.async_remove()
            self._data = None
            self._hass.data.get(_STORES_KEY, {}).pop(self._entry_id, None)

    async def _async_load(self) -> dict[str, Any]:
        if self._data is None:
            data = await self._readback.async_load()
            self._data = {"preferences": {}, **(data or {})}
        return self._data

    async def _async_save(self, data: dict[str, Any]) -> None:
        # If verification fails or is interrupted, reload from disk before the
        # next request so it cannot overwrite a potentially committed update.
        self._data = None
        await self._store.async_save(data)
        # HA Store can log a write failure without raising it. Read through a
        # separate Store so queued writes on the writer are invisible.
        if await self._readback.async_load() != data:
            raise OSError("Velair panel navigation storage did not persist the change")
        self._data = data


async def async_migrate_panel_navigation(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Opt existing human accounts into the introduction on their first upgrade."""
    if entry.version != 1:
        return False
    if entry.minor_version < PANEL_NAVIGATION_MINOR_VERSION:
        users = await hass.auth.async_get_users()
        await PanelNavigationStore.for_entry(hass, entry.entry_id).async_prepare_upgrade(
            user.id for user in users if not user.system_generated
        )
        hass.config_entries.async_update_entry(entry, minor_version=PANEL_NAVIGATION_MINOR_VERSION)
    return True


def _initial_preferences(configuration: Mapping[str, Any] | None = None) -> dict[str, Any]:
    preferences = {
        "pinned_views": [],
        "groups": {
            "schedules": {"mode": "first", "default_subsection": "default"},
            "templates": {"mode": "none", "default_subsection": "templates"},
        },
        "introduction": "ineligible",
    }
    if configuration is None:
        return preferences

    preferences["introduction"] = "pending"
    profiles = configuration.get("profiles") or []
    zones = configuration.get("zones") or {}
    preconditioning = [zone.get("preconditioning", {}) for zone in zones.values()]
    pinned = {
        "modes": configuration.get("modes"),
        "room-groups": configuration.get("room_groups"),
        "supply-control": configuration.get("settings", {}).get("shared_demand_groups"),
        "sensors": any(_has_room_assist_reference(zone) for zone in preconditioning),
        "preconditioning": any(zone.get("enabled") for zone in preconditioning),
        "planned-return": configuration.get("planned_return", {}).get("enabled"),
    }
    preferences["pinned_views"] = [view for view in PINNABLE_VIEWS if pinned.get(view)]

    if profiles:
        preferences["groups"]["schedules"]["mode"] = "both"

    has_templates = _has_configured_templates(configuration.get("templates") or [], zones, profiles)
    has_presets = bool(configuration.get("block_presets"))
    if has_templates:
        preferences["groups"]["templates"]["mode"] = "both" if has_presets else "first"
    elif has_presets:
        preferences["groups"]["templates"]["mode"] = "second"
    return preferences


def _has_room_assist_reference(preconditioning: Mapping[str, Any]) -> bool:
    if not preconditioning.get("room_sensor_assist_enabled"):
        return False
    schedule = preconditioning.get("room_sensor_schedule", {})
    if schedule.get("enabled"):
        return bool(
            schedule.get("default_source")
            or any(period.get("source") for period in schedule.get("periods", ()))
        )
    return bool(preconditioning.get("room_temperature_entity_id"))


def _template_content(template: Mapping[str, Any]) -> tuple[Any, Any]:
    blocks = template.get("blocks")
    if isinstance(blocks, list):
        blocks = [
            {key: value for key, value in block.items() if key != "slot_id"}
            if isinstance(block, dict) else block
            for block in blocks
        ]
    return template.get("name"), blocks


@cache
def _sample_template_content() -> dict[str, list[tuple[Any, Any]]]:
    from .storage import sample_template_variants

    samples: dict[str, list[tuple[Any, Any]]] = {}
    for template in sample_template_variants():
        samples.setdefault(template["key"], []).append(_template_content(template))
    return samples


def _has_configured_templates(
    templates: list, zones: Mapping[str, Any], profiles: list
) -> bool:
    if not templates:
        return False
    destinations = list(zones.values())
    for profile in profiles:
        destinations.extend(profile.get("zones", {}).values())
    referenced_keys = set()
    for zone in destinations:
        links = zone.get("template_links")
        if isinstance(links, dict):
            referenced_keys.update(
                link["template_key"]
                for link in links.values()
                if isinstance(link, dict) and isinstance(link.get("template_key"), str)
            )
    samples = _sample_template_content()
    return any(
        template["key"] in referenced_keys
        or _template_content(template) not in samples.get(template["key"], ())
        for template in templates
    )


def _reconcile_tab_order(preferences: dict[str, Any]) -> None:
    """Keep the order of supported, pinned tabs and append any missing tabs."""
    saved_pins = preferences.get("pinned_views")
    pinned = [view for view in PINNABLE_VIEWS if view in saved_pins] if isinstance(saved_pins, list) else []
    preferences["pinned_views"] = pinned
    visible = dict.fromkeys(
        tab for tab in PANEL_TAB_KEYS
        if tab in pinned or preferences["groups"].get(tab, {}).get("mode", "none") != "none"
    )
    saved = preferences.get("tab_order")
    ordered = []
    for tab in saved if isinstance(saved, list) else ():
        if isinstance(tab, str) and tab in visible:
            ordered.append(tab)
            del visible[tab]
    preferences["tab_order"] = [*ordered, *visible]


def _tab_destinations(preferences: dict[str, Any]) -> set[str]:
    covered = set(preferences["pinned_views"])
    for group, sections in GROUP_SUBSECTIONS.items():
        mode = preferences["groups"][group]["mode"]
        for side, section in zip(("first", "second"), sections, strict=True):
            if mode in (side, "both"):
                covered.add(f"{group}/{section}")
    return covered


def _more_shortcuts(preferences: dict[str, Any]) -> list[str]:
    """Use the sections outside the bar until More is explicitly configured."""
    saved = preferences.get("more_shortcuts")
    if isinstance(saved, list):
        return [shortcut for shortcut in MORE_SHORTCUTS if shortcut in saved]
    covered = _tab_destinations(preferences)
    return [shortcut for shortcut in MORE_SHORTCUTS if shortcut not in covered]


def _more_order_mode(preferences: dict[str, Any]) -> Literal["automatic", "custom"]:
    return "custom" if preferences.get("more_order_mode") == "custom" else "automatic"


def _more_order(preferences: dict[str, Any]) -> list[str]:
    """Keep saved ranks and place newly supported destinations last."""
    saved = preferences.get("more_order")
    ranked = [shortcut for shortcut in saved if shortcut in MORE_SHORTCUTS] if isinstance(saved, list) else []
    return list(dict.fromkeys((*ranked, *MORE_CATALOG_ORDER)))


def _move_more_shortcut(preferences: dict[str, Any], shortcut: str, direction: str) -> None:
    if _more_order_mode(preferences) != "custom":
        return
    order = _more_order(preferences)
    visible = set(_more_shortcuts(preferences)) - _tab_destinations(preferences)
    if shortcut not in visible:
        return
    indices = [index for index, key in enumerate(order) if key in visible]
    slot = indices.index(order.index(shortcut))
    neighbor = slot + (-1 if direction == "up" else 1)
    if 0 <= neighbor < len(indices):
        left, right = indices[slot], indices[neighbor]
        order[left], order[right] = order[right], order[left]
        preferences["more_order"] = order


def _apply_update(
    preferences: dict[str, Any], update: dict[str, Any]
) -> Literal["show_intro", "show_pin_hint"] | None:
    """Apply a validated action and identify any one-time offer."""
    operation = update["operation"]
    if operation == "pin":
        pinned = set(preferences["pinned_views"])
        if update["pinned"]:
            pinned.add(update["view"])
        else:
            pinned.discard(update["view"])
        preferences["pinned_views"] = [view for view in PINNABLE_VIEWS if view in pinned]
        _reconcile_tab_order(preferences)
    elif operation == "set_more_shortcut":
        shown = set(_more_shortcuts(preferences))
        shortcut = update["shortcut"]
        if update["shown"]:
            if shortcut not in shown and (_more_order_mode(preferences) == "custom" or "more_order" in preferences):
                order = _more_order(preferences)
                order.remove(shortcut)
                preferences["more_order"] = [*order, shortcut]
            shown.add(shortcut)
        else:
            shown.discard(shortcut)
        preferences["more_shortcuts"] = [shortcut for shortcut in MORE_SHORTCUTS if shortcut in shown]
    elif operation == "set_more_order_mode":
        preferences["more_order_mode"] = update["mode"]
        if update["mode"] == "custom":
            preferences["more_order"] = _more_order(preferences)
    elif operation == "move_more_shortcut":
        _move_more_shortcut(preferences, update["shortcut"], update["direction"])
    elif operation == "set_more_display":
        preferences["more_display"] = update["display"]
    elif operation == "set_group":
        preferences["groups"][update["group"]]["mode"] = update["mode"]
        _reconcile_tab_order(preferences)
    elif operation == "set_default":
        preferences["groups"][update["group"]]["default_subsection"] = update["subsection"]
    elif operation == "move_tab":
        order = preferences["tab_order"]
        if update["tab"] in order:
            index = order.index(update["tab"])
            adjacent = index + (-1 if update["direction"] == "up" else 1)
            if 0 <= adjacent < len(order):
                order[index], order[adjacent] = order[adjacent], order[index]
    elif operation == "set_tab_display":
        tab = update["tab"]
        if tab == "overview" or tab in preferences["tab_order"]:
            if update["display"] == "text":
                preferences["tab_display"].pop(tab, None)
            else:
                preferences["tab_display"][tab] = update["display"]
    elif operation == "reset":
        defaults = _initial_preferences()
        preferences.update(
            pinned_views=defaults["pinned_views"], groups=defaults["groups"],
            tab_order=[], tab_display={},
        )
        _reconcile_tab_order(preferences)
    elif operation == "offer_pin_hint":
        if not preferences.get("pin_hint_seen"):
            preferences["pin_hint_seen"] = True
            return "show_pin_hint"
    elif operation == "introduction":
        status = preferences["introduction"]
        action = update["action"]
        if status == "pending" and action == "offer":
            preferences["introduction"] = "deferred"
            return "show_intro"
        if status == "deferred" and action != "offer":
            preferences["introduction"] = "completed" if action == "complete" else "suppressed"
    return None
