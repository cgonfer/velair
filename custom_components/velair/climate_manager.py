"""Climate service adapter."""

from __future__ import annotations

import asyncio
from copy import copy, deepcopy
import logging
import math
from types import SimpleNamespace
from time import monotonic
from typing import Any
from uuid import uuid4

from homeassistant.const import ATTR_ENTITY_ID
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

try:
    from homeassistant.core import Context
except ImportError:  # Test stubs do not expose Home Assistant's Context.
    Context = None  # type: ignore[assignment,misc]
from homeassistant.const import UnitOfTemperature

from .const import (
    ATTR_FAN_MODE,
    ATTR_HVAC_MODE,
    ATTR_HUMIDITY,
    ATTR_PRESET_MODE,
    ATTR_SWING_HORIZONTAL_MODE,
    ATTR_SWING_MODE,
    ATTR_TARGET_TEMP_HIGH,
    ATTR_TARGET_TEMP_LOW,
    ATTR_TEMPERATURE,
    HVAC_MODE_OFF,
)
from .temperature import (
    absolute_temperature, aligned_temperature_limits, snap_temperature_to_step, temperature_delta,
)
from .execution import ExecutionAuthority
from .delivery_guard import check_delivery, delivery_guard_active, record_delivery_receipt, resumed_hvac_mode

CLIMATE_DOMAIN = "climate"
CLIMATE_SERVICE_SET_HVAC_MODE = "set_hvac_mode"
CLIMATE_SERVICE_SET_FAN_MODE = "set_fan_mode"
CLIMATE_SERVICE_SET_HUMIDITY = "set_humidity"
CLIMATE_SERVICE_SET_PRESET_MODE = "set_preset_mode"
CLIMATE_SERVICE_SET_SWING_HORIZONTAL_MODE = "set_swing_horizontal_mode"
CLIMATE_SERVICE_SET_SWING_MODE = "set_swing_mode"
CLIMATE_SERVICE_SET_TEMPERATURE = "set_temperature"
CLIMATE_SERVICE_TURN_OFF = "turn_off"
CLIMATE_SERVICE_TURN_ON = "turn_on"
CLIMATE_MODE_ATTRIBUTES = {
    ATTR_FAN_MODE: "fan_modes",
    ATTR_PRESET_MODE: "preset_modes",
    ATTR_SWING_MODE: "swing_modes",
    ATTR_SWING_HORIZONTAL_MODE: "swing_horizontal_modes",
}
CLIMATE_OPTION_SERVICES = {
    ATTR_FAN_MODE: CLIMATE_SERVICE_SET_FAN_MODE,
    ATTR_PRESET_MODE: CLIMATE_SERVICE_SET_PRESET_MODE,
    ATTR_SWING_MODE: CLIMATE_SERVICE_SET_SWING_MODE,
    ATTR_SWING_HORIZONTAL_MODE: CLIMATE_SERVICE_SET_SWING_HORIZONTAL_MODE,
    ATTR_HUMIDITY: CLIMATE_SERVICE_SET_HUMIDITY,
}

_LOGGER = logging.getLogger(__name__)

DEFAULT_MIN_TEMPERATURE = 5.0
DEFAULT_MAX_TEMPERATURE = 35.0
STATE_UNAVAILABLE = "unavailable"
STATE_UNKNOWN = "unknown"
RANGE_HVAC_MODES = {"heat_cool"}
RANGE_ONLY_HVAC_MODES = {"heat", "cool", "auto", "heat_cool"}
FEATURE_TARGET_TEMPERATURE = 1
FEATURE_TARGET_TEMPERATURE_RANGE = 2
MAX_EXPECTED_ACTIONS_PER_ENTITY = 32
MAX_OWNED_CONTEXTS = 256
EXPECTED_ACTION_TIMEOUT = 120.0
SETTLING_TIMEOUT = 45.0


class ClimateManager:
    """Apply target temperatures through Home Assistant climate services."""

    def __init__(
        self, hass: HomeAssistant, execution_authority: ExecutionAuthority | None = None
    ) -> None:
        """Initialize the climate manager."""
        self._target_policy_provider = lambda _entity: {}
        self._hass = hass
        self._execution_authority = execution_authority
        self._mode_transition_observer = None
        self._contexts: dict[str, float] = {}
        self._expected: dict[str, list[dict[str, Any]]] = {}
        self._settling: dict[str, dict[str, dict[str, Any]]] = {}
        self._settling_mismatches: dict[str, dict[str, dict[str, Any]]] = {}
        self._field_generations: dict[str, dict[str, int]] = {}

    def _check_current_delivery(self, entity_id: Any) -> None:
        """Validate task authority and the physical entity before each call."""
        check_delivery()
        if delivery_guard_active() and isinstance(entity_id, str):
            state = self._hass.states.get(entity_id)
            if state is None or state.state in (STATE_UNKNOWN, STATE_UNAVAILABLE):
                raise HomeAssistantError("Climate is unavailable")

    async def _async_call(
        self,
        service: str,
        data: dict[str, Any],
        *,
        blocking: bool = True,
        context: Any | None = None,
        register_expected: bool = True,
    ) -> None:
        """Call climate while marking the resulting state as Velair-owned."""
        entity_id = data.get(ATTR_ENTITY_ID)
        self._check_current_delivery(entity_id)
        if isinstance(entity_id, str) and self._execution_authority is not None:
            self._execution_authority.ensure_local(entity_id)
        context = context or self._new_owned_context()
        self._prune_owned_actions()
        if register_expected and isinstance(entity_id, str):
            expected = self._expected_for_service(service, data)
            structural_transition_fields: set[str] = set()
            structural_transition_values: dict[str, float] = {}
            structural_transition_direction = "appear"
            structural_transition_mode: str | None = None
            structural_transition_source_mode: str | None = None
            requested_mode = expected.get(ATTR_HVAC_MODE)
            if service in {
                CLIMATE_SERVICE_SET_HVAC_MODE,
                CLIMATE_SERVICE_TURN_OFF,
            } and isinstance(
                requested_mode, str
            ):
                state = self._hass.states.get(entity_id)
                if state is not None and requested_mode != state.state:
                    for field in (
                        ATTR_TEMPERATURE,
                        ATTR_TARGET_TEMP_LOW,
                        ATTR_TARGET_TEMP_HIGH,
                    ):
                        value = state.attributes.get(field)
                        if (
                            requested_mode == HVAC_MODE_OFF
                            and not self._is_finite_observed_target(value)
                        ):
                            continue
                        structural_transition_fields.add(field)
                        if self._is_finite_observed_target(value):
                            structural_transition_values[field] = float(value)
                    structural_transition_direction = (
                        "disappear"
                        if requested_mode == HVAC_MODE_OFF
                        else "reshape"
                    )
                    structural_transition_mode = requested_mode
                    structural_transition_source_mode = state.state
            self._register_expected_action(
                entity_id,
                context,
                expected,
                structural_transition_fields=structural_transition_fields,
                structural_transition_direction=structural_transition_direction,
                structural_transition_values=structural_transition_values,
                structural_transition_mode=structural_transition_mode,
                structural_transition_source_mode=structural_transition_source_mode,
            )
        try:
            try:
                await self._hass.services.async_call(
                    CLIMATE_DOMAIN, service, data, blocking=blocking, context=context
                )
            except TypeError as err:
                if "context" not in str(err):
                    raise
                self._check_current_delivery(entity_id)
                await self._hass.services.async_call(
                    CLIMATE_DOMAIN, service, data, blocking=blocking
                )
        except (asyncio.CancelledError, Exception):
            if register_expected and isinstance(entity_id, str):
                self._discard_expected_action(entity_id, context.id)
            raise
        if register_expected and isinstance(entity_id, str):
            self._mark_expected_action_delivered(entity_id, context.id)
        if isinstance(entity_id, str):
            record_delivery_receipt(entity_id, self._expected_for_service(service, data))
            mode = self._expected_for_service(service, data).get(ATTR_HVAC_MODE)
            if isinstance(mode, str) and self._mode_transition_observer is not None:
                self._mode_transition_observer(entity_id, mode)

    def compare_receipt(self, receipt: dict[str, dict[str, Any]]) -> dict[str, Any]:
        """Compare accepted physical targets using the ownership echo criterion."""
        observed = {}
        matches = True
        for entity_id, expected in receipt.items():
            state = self._hass.states.get(entity_id)
            available = state is not None and state.state not in (STATE_UNKNOWN, STATE_UNAVAILABLE)
            observed[entity_id] = {
                key: (getattr(state, "state", None) if key in (ATTR_HVAC_MODE, "__not_off__")
                      else state.attributes.get(key) if state is not None else None)
                for key in expected
            }
            matches = bool(available and self._expected_matches(entity_id, state, expected)) and matches
        return {"matches": matches, "expected": deepcopy(receipt), "observed": observed}

    def clear_confirmed_mismatches(self, receipt: dict[str, dict[str, Any]]) -> None:
        """Retire fields just confirmed by a synchronous receipt comparison.

        The coordinator calls this with no intervening await after matching the
        entire receipt. Reuse that proof instead of reading and matching again.
        """
        for entity_id, expected in receipt.items():
            mismatches = self._settling_mismatches.get(entity_id)
            if not mismatches:
                continue
            for field in expected:
                mismatches.pop(ATTR_HVAC_MODE if field == "__not_off__" else field, None)
            if not mismatches:
                self._settling_mismatches.pop(entity_id, None)

    @staticmethod
    def _new_owned_context() -> Any:
        """Create one context for a complete logical climate action."""
        return Context() if Context is not None else SimpleNamespace(id=uuid4().hex)

    @staticmethod
    def _expected_for_service(
        service: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        """Build the observable final-state expectation for one service call."""
        expected = {
            key: value
            for key, value in data.items()
            if key in {
                ATTR_HVAC_MODE,
                ATTR_TEMPERATURE,
                ATTR_TARGET_TEMP_LOW,
                ATTR_TARGET_TEMP_HIGH,
            }
        }
        if service == CLIMATE_SERVICE_TURN_OFF:
            expected[ATTR_HVAC_MODE] = HVAC_MODE_OFF
        elif service == CLIMATE_SERVICE_TURN_ON:
            expected["__not_off__"] = True
        return expected

    def _register_expected_action(
        self,
        entity_id: str,
        context: Any,
        expected: dict[str, Any],
        *,
        structural_transition_fields: set[str] | None = None,
        structural_transition_direction: str = "appear",
        structural_transition_values: dict[str, float] | None = None,
        structural_transition_mode: str | None = None,
        structural_transition_source_mode: str | None = None,
    ) -> None:
        """Register one bounded expectation for a logical climate action."""
        if not expected:
            return
        registered_at = monotonic()
        expiry = registered_at + EXPECTED_ACTION_TIMEOUT
        settles_until = registered_at + SETTLING_TIMEOUT
        self._contexts[context.id] = expiry
        while len(self._contexts) > MAX_OWNED_CONTEXTS:
            self._discard_owned_context(next(iter(self._contexts)))
        candidates = self._expected.setdefault(entity_id, [])
        observable_fields = {
            ATTR_HVAC_MODE if key == "__not_off__" else key
            for key in expected
        }
        previous_settling: dict[str, dict[str, Any]] = {}
        for field in observable_fields:
            settled = self._settling.get(entity_id, {}).get(field)
            if settled is not None and settled["expires"] > registered_at:
                previous_settling[field] = settled
                continue
            for older in reversed(candidates):
                fallback = older.get("previous_settling", {}).get(field)
                if fallback is not None and fallback["expires"] > registered_at:
                    previous_settling[field] = fallback
                    break
        superseded_structural_candidates: list[dict[str, Any]] = []
        target_fields = {
            ATTR_TEMPERATURE,
            ATTR_TARGET_TEMP_LOW,
            ATTR_TARGET_TEMP_HIGH,
        }
        if observable_fields & target_fields:
            # A newer target owns its values even if an earlier Off is settling.
            for older in candidates:
                older.pop("off_minimum", None)
            for settled in self._settling.get(entity_id, {}).values():
                settled.pop("off_minimum", None)
        if (
            ATTR_HVAC_MODE in observable_fields
            or observable_fields & target_fields
        ):
            for older in candidates:
                transition = older.get("structural_transition")
                if (
                    transition is not None
                    and transition.get("direction") == "reshape"
                ):
                    if ATTR_HVAC_MODE in observable_fields:
                        previous = deepcopy(older)
                        previous.pop(
                            "superseded_structural_candidates", None
                        )
                        superseded_structural_candidates.append(previous)
                    older.pop("structural_transition", None)
        self._supersede_expected_fields(entity_id, observable_fields)
        candidates = self._expected.setdefault(entity_id, [])
        generations = self._field_generations.setdefault(entity_id, {})
        candidate_generations: dict[str, int] = {}
        for field in observable_fields:
            self._settling_mismatches.get(entity_id, {}).pop(field, None)
            generation = generations.get(field, 0) + 1
            generations[field] = generation
            candidate_generations[field] = generation
            self._settling.get(entity_id, {}).pop(field, None)
        if not self._settling_mismatches.get(entity_id):
            self._settling_mismatches.pop(entity_id, None)
        if not self._settling.get(entity_id):
            self._settling.pop(entity_id, None)
        candidate = {
            "expires": expiry,
            "settles_until": settles_until,
            "delivery_pending": True,
            "context_id": context.id,
            "expected": expected,
            "generations": candidate_generations,
        }
        if expected.get(ATTR_HVAC_MODE) == HVAC_MODE_OFF:
            state = self._hass.states.get(entity_id)
            if state is not None and state.state not in (STATE_UNKNOWN, STATE_UNAVAILABLE):
                minimum = state.attributes.get("min_temp")
                maximum = state.attributes.get("max_temp")
                if (
                    all(isinstance(value, int | float) and not isinstance(value, bool)
                        and math.isfinite(value) for value in (minimum, maximum))
                    and minimum < maximum
                ):
                    # Optional device behavior, never a required delivery target.
                    candidate["off_minimum"] = {
                        "minimum": minimum, "maximum": maximum, "source_mode": state.state,
                    }
        if previous_settling:
            candidate["previous_settling"] = previous_settling
        if superseded_structural_candidates:
            candidate["superseded_structural_candidates"] = (
                superseded_structural_candidates
            )
        if structural_transition_fields:
            candidate["structural_transition"] = {
                "fields": set(structural_transition_fields),
                "mode_confirmed": False,
                "direction": structural_transition_direction,
                "values": dict(structural_transition_values or {}),
            }
            if structural_transition_mode is not None:
                candidate["structural_transition"]["mode"] = (
                    structural_transition_mode
                )
            if structural_transition_source_mode is not None:
                candidate["structural_transition"]["source_mode"] = (
                    structural_transition_source_mode
                )
        candidates.append(candidate)
        if len(candidates) > MAX_EXPECTED_ACTIONS_PER_ENTITY:
            evicted = candidates[:-MAX_EXPECTED_ACTIONS_PER_ENTITY]
            del candidates[:-MAX_EXPECTED_ACTIONS_PER_ENTITY]
            for item in evicted:
                self._contexts.pop(item["context_id"], None)
                removed = self._discard_settling_context(
                    entity_id, item["context_id"]
                )
                self._restore_discarded_settling(entity_id, removed)
                self._restore_previous_settling(entity_id, item)
            self._cleanup_field_generations(entity_id)

    def _mark_expected_action_delivered(
        self, entity_id: str, context_id: str
    ) -> None:
        """Start the final settling budget after the service delivery completes."""
        delivered_at = monotonic()
        settles_until = delivered_at + SETTLING_TIMEOUT
        expected_until = delivered_at + EXPECTED_ACTION_TIMEOUT
        matched = False
        for candidate in self._expected.get(entity_id, []):
            if candidate["context_id"] != context_id:
                continue
            candidate["settles_until"] = max(
                candidate.get("settles_until", 0.0), settles_until
            )
            candidate["expires"] = max(candidate["expires"], expected_until)
            candidate["delivery_pending"] = False
            matched = True
        for item in self._settling.get(entity_id, {}).values():
            if context_id not in item["context_ids"]:
                continue
            item["expires"] = max(item["expires"], settles_until)
            item["recovery_until"] = max(
                item.get("recovery_until", 0.0), expected_until
            )
            item["delivery_pending"] = False
            matched = True
        if matched:
            self._contexts[context_id] = max(
                self._contexts.get(context_id, 0.0), expected_until
            )

    def _discard_expected_action(self, entity_id: str, context_id: str) -> None:
        """Discard a failed logical action without leaving stale ownership."""
        self._contexts.pop(context_id, None)
        removed_settling = self._discard_settling_context(entity_id, context_id)
        discarded = [
            item
            for item in self._expected.get(entity_id, [])
            if item["context_id"] == context_id
        ]
        remaining = [
            item for item in self._expected.get(entity_id, [])
            if item["context_id"] != context_id
        ]
        if remaining:
            self._expected[entity_id] = remaining
        else:
            self._expected.pop(entity_id, None)
        for item in discarded:
            self._restore_previous_settling(entity_id, item)
        self._restore_discarded_settling(entity_id, removed_settling)
        self._restore_superseded_structural_candidates(entity_id, discarded)
        self._cleanup_field_generations(entity_id)

    def _restore_superseded_structural_candidates(
        self,
        entity_id: str,
        discarded: list[dict[str, Any]],
    ) -> None:
        """Restore bounded structural ownership after a newer service fails."""
        now = monotonic()
        current_generation = self._field_generations.get(entity_id, {}).get(
            ATTR_HVAC_MODE
        )
        for failed in discarded:
            failed_generation = failed.get("generations", {}).get(
                ATTR_HVAC_MODE
            )
            if (
                failed_generation is None
                or failed_generation != current_generation
            ):
                continue
            for previous in failed.get(
                "superseded_structural_candidates", []
            ):
                transition = previous.get("structural_transition")
                if (
                    transition is None
                    or previous.get("expires", 0.0) <= now
                    or (
                        not previous.get("delivery_pending", False)
                        and previous.get("settles_until", 0.0) <= now
                    )
                ):
                    continue
                live = self._expected.get(entity_id, [])
                if any(
                    self._candidate_controls_field(item, ATTR_HVAC_MODE)
                    for item in live
                ):
                    continue
                self._expected.setdefault(entity_id, []).insert(0, previous)
                self._contexts[previous["context_id"]] = previous["expires"]
                previous_generation = previous.get("generations", {}).get(
                    ATTR_HVAC_MODE
                )
                if previous_generation is not None:
                    self._field_generations.setdefault(entity_id, {})[
                        ATTR_HVAC_MODE
                    ] = previous_generation
                return

    def _discard_owned_context(self, context_id: str) -> None:
        """Discard one context and every expectation associated with it."""
        self._contexts.pop(context_id, None)
        for entity_id in list(self._expected):
            removed_settling = self._discard_settling_context(
                entity_id, context_id
            )
            remaining = [
                item for item in self._expected[entity_id]
                if item["context_id"] != context_id
            ]
            if remaining:
                self._expected[entity_id] = remaining
            else:
                self._expected.pop(entity_id, None)
            self._restore_discarded_settling(entity_id, removed_settling)
            self._cleanup_field_generations(entity_id)

    def _retain_expected_action_fields(
        self, entity_id: str, context_id: str, fields: set[str]
    ) -> None:
        """Keep only fields belonging to an already accepted action stage."""
        candidates = self._expected.get(entity_id, [])
        retained_fields = {
            ATTR_HVAC_MODE if field == "__not_off__" else field
            for field in fields
        }
        retained = False
        candidate: dict[str, Any] | None = None
        for item in candidates:
            if item["context_id"] != context_id:
                continue
            candidate = item
            item["expected"] = {
                key: value for key, value in item["expected"].items()
                if key in fields
            }
            item.pop("structural_transition", None)
            retained = bool(item["expected"])
            break
        retained_settling = any(
            field in retained_fields
            and context_id in item["context_ids"]
            for field, item in self._settling.get(entity_id, {}).items()
        )
        if not retained and not retained_settling:
            self._discard_expected_action(entity_id, context_id)
        else:
            removed_settling = self._discard_settling_context(
                entity_id, context_id, retain_fields=retained_fields
            )
            if candidate is not None:
                self._restore_previous_settling(
                    entity_id, candidate, excluded_fields=retained_fields
                )
                if not retained:
                    remaining = [item for item in candidates if item is not candidate]
                    if remaining:
                        self._expected[entity_id] = remaining
                    else:
                        self._expected.pop(entity_id, None)
            self._restore_discarded_settling(
                entity_id, removed_settling
            )
            self._cleanup_field_generations(entity_id)

    def preview_owned_state_change_fields(self, entity_id, new_state, old_state=None):
        """Classify live changes without consuming ownership evidence."""
        preview = copy(self)
        preview._contexts = dict(self._contexts)
        for name in ("_expected", "_settling", "_settling_mismatches", "_field_generations"):
            values = getattr(self, name)
            setattr(preview, name, {entity_id: deepcopy(values[entity_id])}
                    if entity_id in values else {})
        return preview.owned_state_change_fields(entity_id, new_state, old_state)

    def is_recent_off_minimum_report(
        self, entity_id: str, old_state: Any, new_state: Any
    ) -> bool:
        """Read optional scalar reset evidence without consuming or extending it."""
        if old_state is None or (
            old_state.state != new_state.state and new_state.state != HVAC_MODE_OFF
        ):
            return False
        now = monotonic()
        evidence = [
            item for item in self._expected.get(entity_id, [])
            if item["expected"].get(ATTR_HVAC_MODE) == HVAC_MODE_OFF
            and (
                item.get("delivery_pending", False) and item["expires"] > now
                or item.get("settles_until", 0.0) > now
            )
        ]
        settled = self._settling.get(entity_id, {}).get(ATTR_HVAC_MODE)
        if settled is not None and settled["expected"] == HVAC_MODE_OFF and (
            settled["expires"] > now
            or (settled.get("delivery_pending", False)
                and settled.get("recovery_until", 0.0) > now)
        ):
            evidence.append(settled)
        attributes = new_state.attributes
        minimum, maximum = attributes.get("min_temp"), attributes.get("max_temp")
        value = attributes.get(ATTR_TEMPERATURE)
        if not all(isinstance(item, int | float) and not isinstance(item, bool)
                   and math.isfinite(item) for item in (minimum, maximum, value)):
            return False
        return any(
            new_state.state in (reset["source_mode"], HVAC_MODE_OFF)
            and minimum == reset["minimum"] and maximum == reset["maximum"]
            and abs(value - minimum) <= 1e-6
            for item in evidence if (reset := item.get("off_minimum")) is not None
        )

    def owned_state_change_fields(
        self, entity_id: str, new_state: Any, old_state: Any | None = None
    ) -> set[str]:
        """Return changed control fields attributable to Velair.

        Exact field-and-value matches consume one-shot expectations. During the
        bounded settling period, anonymous divergent values on fields controlled
        by the active command remain ambiguous and are treated as owned, while
        explicit user contexts and unrelated fields remain external.
        """
        self._prune_owned_actions()
        context_id = getattr(getattr(new_state, "context", None), "id", None)
        candidates = self._expected.get(entity_id, [])
        context_matches_candidate = context_id is not None and any(
            item["context_id"] == context_id for item in candidates
        )
        changed_fields = self._observed_changed_fields(old_state, new_state)
        ordered_fields = [
            field
            for field in (
                ATTR_HVAC_MODE,
                ATTR_TEMPERATURE,
                ATTR_TARGET_TEMP_LOW,
                ATTR_TARGET_TEMP_HIGH,
            )
            if field in changed_fields
        ]
        if context_id is None:
            ordered = sorted(
                candidates,
                key=lambda item: not (
                    item.get("structural_transition", {}).get("direction")
                    == "disappear"
                    and self._disappearance_candidate_matches_state(
                        entity_id, item, old_state
                    )
                ),
            )
        else:
            ordered = sorted(
                candidates,
                key=lambda item: item["context_id"] != context_id,
            )
        owned: set[str] = set()
        consumed: dict[int, set[str]] = {}
        structural_uses: dict[int, set[str]] = {}
        structural_invalidations: dict[int, set[str]] = {}
        for field in ordered_fields:
            expected_key = field
            matched = False
            for item in ordered:
                expected = item["expected"]
                if field == ATTR_HVAC_MODE and "__not_off__" in expected:
                    expected_key = "__not_off__"
                else:
                    expected_key = field
                if expected_key not in expected:
                    continue
                if not self._change_can_belong_to_owned_contexts(
                    new_state, {item["context_id"]}
                ):
                    continue
                transition = item.get("structural_transition")
                if (
                    field == ATTR_HVAC_MODE
                    and transition is not None
                    and transition.get("direction") == "disappear"
                ):
                    if context_id is not None:
                        if item["context_id"] != context_id:
                            continue
                    elif not self._disappearance_candidate_matches_state(
                        entity_id, item, old_state
                    ):
                        continue
                if not self._expected_matches(
                    entity_id, new_state, {expected_key: expected[expected_key]}
                ):
                    continue
                owned.add(field)
                consumed.setdefault(id(item), set()).add(expected_key)
                mismatches = self._settling_mismatches.get(entity_id)
                if mismatches is not None:
                    mismatches.pop(field, None)
                    if not mismatches:
                        self._settling_mismatches.pop(entity_id, None)
                self._remember_settling_field(
                    entity_id, item, field, expected[expected_key]
                )
                if (
                    field == ATTR_HVAC_MODE
                    and transition is not None
                ):
                    if item["context_id"] == context_id or context_id is None:
                        transition["mode_confirmed"] = True
                    if (
                        context_id is None
                        and transition.get("direction") == "disappear"
                    ):
                        for candidate in candidates:
                            candidate_transition = candidate.get(
                                "structural_transition"
                            )
                            if (
                                candidate_transition is not None
                                and candidate_transition.get("direction")
                                == "disappear"
                                and self._disappearance_candidate_matches_state(
                                    entity_id, candidate, old_state
                                )
                            ):
                                candidate_transition["mode_confirmed"] = True
                    if (
                        transition.get("direction") == "reshape"
                        and transition["mode_confirmed"]
                    ):
                        provisional_fields = transition.pop(
                            "provisional_fields", set()
                        )
                        transition["fields"].difference_update(provisional_fields)
                        for provisional_field in provisional_fields:
                            transition.get("values", {}).pop(
                                provisional_field, None
                            )
                        if not transition["fields"]:
                            item.pop("structural_transition", None)
                if field == ATTR_HVAC_MODE and context_id is None:
                    for candidate in candidates:
                        if candidate["expected"].get(ATTR_HVAC_MODE) == HVAC_MODE_OFF:
                            consumed.setdefault(id(candidate), set()).add(
                                ATTR_HVAC_MODE
                            )
                matched = True
                break
            if matched:
                continue
            mismatch = self._settling_mismatches.get(entity_id, {}).get(field)
            if (
                mismatch is not None
                and mismatch.get("recovery_until", 0.0) > monotonic()
                and self._change_can_belong_to_owned_contexts(
                    new_state, mismatch.get("context_ids", set())
                )
                and self._field_matches_expected(
                    entity_id, new_state, field, mismatch.get("expected")
                )
            ):
                owned.add(field)
                self._settling_mismatches[entity_id].pop(field, None)
                if not self._settling_mismatches[entity_id]:
                    self._settling_mismatches.pop(entity_id, None)
                continue
            active_candidate = next(
                (
                    item
                    for item in ordered
                    if self._candidate_controls_field(item, field)
                    and (
                        item.get("delivery_pending", False)
                        or item.get("settles_until", 0.0) > monotonic()
                    )
                    and self._change_can_belong_to_owned_contexts(
                        new_state, {item["context_id"]}
                    )
                ),
                None,
            )
            if active_candidate is not None:
                owned.add(field)
                continue
            settling = self._settling.get(entity_id, {}).get(field)
            if settling is not None and self._change_can_belong_to_owned_contexts(
                new_state, settling["context_ids"]
            ):
                owned.add(field)
                continue
            if field == ATTR_HVAC_MODE:
                continue
            for item in ordered:
                transition = item.get("structural_transition")
                if (
                    transition is None
                    or field not in transition["fields"]
                    or old_state is None
                ):
                    continue
                direction = transition.get("direction", "appear")
                if direction == "reshape":
                    if not self._change_can_belong_to_owned_contexts(
                        new_state, {item["context_id"]}
                    ):
                        structural_invalidations.setdefault(id(item), set()).update(
                            transition["fields"]
                        )
                        continue
                    if not (
                        item.get("delivery_pending", False)
                        or item.get("settles_until", 0.0) > monotonic()
                    ):
                        structural_invalidations.setdefault(id(item), set()).update(
                            transition["fields"]
                        )
                        continue
                    provisional = not transition["mode_confirmed"]
                    if provisional:
                        generation = item.get("generations", {}).get(
                            ATTR_HVAC_MODE
                        )
                        latest_generation = self._field_generations.get(
                            entity_id, {}
                        ).get(ATTR_HVAC_MODE)
                        if (
                            not self._candidate_controls_field(
                                item, ATTR_HVAC_MODE
                            )
                            or generation != latest_generation
                            or new_state.state != transition.get("source_mode")
                        ):
                            structural_invalidations.setdefault(
                                id(item), set()
                            ).update(transition["fields"])
                            continue
                    elif new_state.state != transition.get("mode"):
                        structural_invalidations.setdefault(id(item), set()).update(
                            transition["fields"]
                        )
                        continue
                    old_value = old_state.attributes.get(field)
                    new_value = new_state.attributes.get(field)
                    old_is_finite = self._is_finite_observed_target(old_value)
                    new_is_finite = self._is_finite_observed_target(new_value)
                    captured = transition.get("values", {}).get(field)
                    started_finite = captured is not None
                    valid_shape_change = (
                        started_finite
                        and old_is_finite
                        and not new_is_finite
                        and self._target_values_match(
                            entity_id, old_value, captured
                        )
                    ) or (
                        not started_finite
                        and not old_is_finite
                        and new_is_finite
                    )
                    if not valid_shape_change:
                        structural_invalidations.setdefault(id(item), set()).update(
                            transition["fields"]
                        )
                        continue
                    owned.add(field)
                    if provisional:
                        transition.setdefault("provisional_fields", set()).add(
                            field
                        )
                    else:
                        structural_uses.setdefault(id(item), set()).add(field)
                    break
                if direction == "disappear":
                    if (
                        context_id is not None
                        and item["context_id"] != context_id
                    ):
                        if not context_matches_candidate:
                            structural_invalidations.setdefault(
                                id(item), set()
                            ).add(field)
                        continue
                    if (
                        not transition["mode_confirmed"]
                        or new_state.state != HVAC_MODE_OFF
                    ):
                        structural_invalidations.setdefault(id(item), set()).add(
                            field
                        )
                        continue
                    captured = transition.get("values", {}).get(field)
                    old_value = old_state.attributes.get(field)
                    new_value = new_state.attributes.get(field)
                    if (
                        captured is None
                        or not self._target_values_match(
                            entity_id, old_value, captured
                        )
                        or self._is_finite_observed_target(new_value)
                    ):
                        structural_invalidations.setdefault(id(item), set()).add(
                            field
                        )
                        continue
                    owned.add(field)
                    structural_uses.setdefault(id(item), set()).add(field)
                    if context_id is None:
                        for candidate in candidates:
                            if candidate is item:
                                continue
                            candidate_transition = candidate.get(
                                "structural_transition"
                            )
                            if (
                                candidate_transition is None
                                or candidate_transition.get("direction")
                                != "disappear"
                                or not candidate_transition["mode_confirmed"]
                                or field not in candidate_transition["fields"]
                            ):
                                continue
                            candidate_value = candidate_transition.get(
                                "values", {}
                            ).get(field)
                            if self._target_values_match(
                                entity_id, candidate_value, captured
                            ):
                                structural_invalidations.setdefault(
                                    id(candidate), set()
                                ).add(field)
                    break
                if (
                    not transition["mode_confirmed"]
                    or field not in item["expected"]
                    or item["context_id"] != context_id
                    or self._is_finite_observed_target(
                        old_state.attributes.get(field)
                    )
                ):
                    continue
                try:
                    actual = float(new_state.attributes.get(field))
                except (TypeError, ValueError):
                    continue
                if not math.isfinite(actual):
                    continue
                owned.add(field)
                structural_uses.setdefault(id(item), set()).add(field)
                break

        for item in candidates:
            resolved_fields = (
                structural_uses.get(id(item), set())
                | structural_invalidations.get(id(item), set())
            )
            if not resolved_fields:
                continue
            transition = item["structural_transition"]
            transition["fields"].difference_update(resolved_fields)
            values = transition.get("values")
            if values is not None:
                for field in resolved_fields:
                    values.pop(field, None)
            if not transition["fields"]:
                item.pop("structural_transition", None)

        remaining: list[dict[str, Any]] = []
        for item in candidates:
            consumed_fields = consumed.get(id(item), set())
            for key in consumed_fields:
                item["expected"].pop(key, None)
            transition = item.get("structural_transition")
            if transition is not None:
                transition["fields"].difference_update(consumed_fields)
                if not transition["fields"]:
                    item.pop("structural_transition", None)
            if item["expected"] or "structural_transition" in item:
                remaining.append(item)
        if remaining:
            self._expected[entity_id] = remaining
        else:
            self._expected.pop(entity_id, None)

        live_contexts = {item["context_id"] for item in remaining}
        for item in candidates:
            candidate_context = item["context_id"]
            if candidate_context not in live_contexts:
                self._contexts.pop(candidate_context, None)
        self._cleanup_field_generations(entity_id)
        mismatches = self._settling_mismatches.get(entity_id)
        if mismatches is not None:
            for field in changed_fields - owned:
                mismatches.pop(field, None)
            if not mismatches:
                self._settling_mismatches.pop(entity_id, None)
        return owned

    def owns_state_change(
        self, entity_id: str, new_state: Any, old_state: Any | None = None
    ) -> bool:
        """Compatibility helper for callers interested in whole-event ownership."""
        changed = self._observed_changed_fields(old_state, new_state)
        return changed == self.owned_state_change_fields(entity_id, new_state, old_state)

    @staticmethod
    def _candidate_controls_field(candidate: dict[str, Any], field: str) -> bool:
        """Return whether an expectation is still waiting for one field."""
        expected = candidate["expected"]
        if field == ATTR_HVAC_MODE:
            return ATTR_HVAC_MODE in expected or "__not_off__" in expected
        return field in expected

    def _remember_settling_field(
        self,
        entity_id: str,
        candidate: dict[str, Any],
        field: str,
        expected: Any,
    ) -> None:
        """Retain bounded ownership after the first expected device echo."""
        settles_until = candidate.get("settles_until", 0.0)
        if settles_until <= monotonic() and not candidate.get(
            "delivery_pending", False
        ):
            return
        generation = candidate.get("generations", {}).get(field)
        current_generation = self._field_generations.get(entity_id, {}).get(field)
        if generation is None or generation != current_generation:
            return
        self._settling.setdefault(entity_id, {})[field] = {
            "expires": settles_until,
            "recovery_until": candidate.get("expires", settles_until),
            "delivery_pending": candidate.get("delivery_pending", False),
            "expected": expected,
            "generation": generation,
            "context_ids": {candidate["context_id"]},
            "previous_settling": candidate.get("previous_settling", {}).get(
                field
            ),
        }
        if field == ATTR_HVAC_MODE and "off_minimum" in candidate:
            self._settling[entity_id][field]["off_minimum"] = candidate["off_minimum"]

    def _field_matches_expected(
        self, entity_id: str, state: Any, field: str, expected: Any
    ) -> bool:
        """Return whether one observed control field reached its expected value."""
        actual = state.state if field == ATTR_HVAC_MODE else state.attributes.get(field)
        if field == ATTR_HVAC_MODE:
            return actual != HVAC_MODE_OFF if expected is True else actual == expected
        if expected is None:
            return actual is None
        return self._target_values_match(entity_id, actual, expected)

    @staticmethod
    def _change_can_belong_to_owned_contexts(
        new_state: Any, owned_contexts: set[str]
    ) -> bool:
        """Return whether an update lacks evidence of an external command."""
        context = getattr(new_state, "context", None)
        if context is None:
            return True
        context_id = getattr(context, "id", None)
        parent_id = getattr(context, "parent_id", None)
        if context_id in owned_contexts or parent_id in owned_contexts:
            return True
        # Integrations frequently replace or drop contexts for device echoes.
        # A user id or an unrelated parent context is positive evidence of a
        # user, script, or automation-originated Home Assistant command.
        if getattr(context, "user_id", None) is not None:
            return False
        return parent_id is None

    def _cleanup_field_generations(self, entity_id: str) -> None:
        """Drop generation bookkeeping no longer backed by live ownership."""
        generations = self._field_generations.get(entity_id)
        if not generations:
            return
        settling = self._settling.get(entity_id, {})
        retained: dict[str, int] = {}
        for field, generation in generations.items():
            settling_item = settling.get(field)
            if (
                settling_item is not None
                and settling_item.get("generation") == generation
            ):
                retained[field] = generation
                continue
            if any(
                item.get("generations", {}).get(field) == generation
                and self._candidate_controls_field(item, field)
                for item in self._expected.get(entity_id, [])
            ):
                retained[field] = generation
        if retained:
            self._field_generations[entity_id] = retained
        else:
            self._field_generations.pop(entity_id, None)

    def _discard_settling_context(
        self,
        entity_id: str,
        context_id: str,
        *,
        retain_fields: set[str] | None = None,
    ) -> dict[str, dict[str, Any]]:
        """Remove settling ownership for a failed or discarded action stage."""
        settling = self._settling.get(entity_id)
        if not settling:
            return {}
        removed = {
            field: item
            for field, item in settling.items()
            if context_id in item["context_ids"]
            and not (retain_fields is not None and field in retain_fields)
        }
        retained = {
            field: item
            for field, item in settling.items()
            if context_id not in item["context_ids"]
            or (retain_fields is not None and field in retain_fields)
        }
        if retained:
            self._settling[entity_id] = retained
        else:
            self._settling.pop(entity_id, None)
        return removed

    def _restore_discarded_settling(
        self,
        entity_id: str,
        discarded: dict[str, dict[str, Any]],
    ) -> None:
        """Restore fallback ownership retained by an already consumed stage."""
        now = monotonic()
        for field, item in discarded.items():
            previous = item.get("previous_settling")
            if previous is None or previous["expires"] <= now:
                continue
            self._settling.setdefault(entity_id, {})[field] = previous
            self._field_generations.setdefault(entity_id, {})[field] = previous[
                "generation"
            ]

    def _supersede_expected_fields(
        self, entity_id: str, fields: set[str]
    ) -> None:
        """Remove older expectations replaced by a newer field generation."""
        candidates = self._expected.get(entity_id, [])
        remaining: list[dict[str, Any]] = []
        for candidate in candidates:
            expected = candidate["expected"]
            for field in fields:
                expected.pop(field, None)
                if field == ATTR_HVAC_MODE:
                    expected.pop("__not_off__", None)
            transition = candidate.get("structural_transition")
            if transition is not None:
                transition["fields"].difference_update(fields)
                values = transition.get("values")
                if values is not None:
                    for field in fields:
                        values.pop(field, None)
                if not transition["fields"]:
                    candidate.pop("structural_transition", None)
            if candidate["expected"] or "structural_transition" in candidate:
                remaining.append(candidate)
            else:
                self._contexts.pop(candidate["context_id"], None)
        if remaining:
            self._expected[entity_id] = remaining
        else:
            self._expected.pop(entity_id, None)

    def _restore_previous_settling(
        self,
        entity_id: str,
        candidate: dict[str, Any],
        *,
        excluded_fields: set[str] | None = None,
    ) -> None:
        """Restore superseded ownership when a newer command stage fails."""
        now = monotonic()
        restored = self._settling.setdefault(entity_id, {})
        generations = self._field_generations.setdefault(entity_id, {})
        for field, item in candidate.get("previous_settling", {}).items():
            if excluded_fields is not None and field in excluded_fields:
                continue
            if item["expires"] <= now:
                continue
            restored[field] = item
            generations[field] = item["generation"]
        if not restored:
            self._settling.pop(entity_id, None)

    def _observed_changed_fields(self, old_state: Any | None, new_state: Any) -> set[str]:
        if old_state is None:
            return {
                ATTR_HVAC_MODE,
                ATTR_TEMPERATURE,
                ATTR_TARGET_TEMP_LOW,
                ATTR_TARGET_TEMP_HIGH,
            }
        changed = {
            key for key in (ATTR_TEMPERATURE, ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH)
            if old_state.attributes.get(key) != new_state.attributes.get(key)
        }
        if old_state.state != new_state.state:
            changed.add(ATTR_HVAC_MODE)
        return changed

    def _expected_matches(
        self, entity_id: str, new_state: Any, expected: dict[str, Any]
    ) -> bool:
        for key, value in expected.items():
            if key == "__not_off__":
                if new_state.state == HVAC_MODE_OFF:
                    return False
                continue
            actual = (
                new_state.state
                if key == ATTR_HVAC_MODE
                else new_state.attributes.get(key)
            )
            if key in (ATTR_TEMPERATURE, ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH):
                if value is None:
                    if actual is not None:
                        return False
                    continue
                try:
                    if not self._target_values_match(entity_id, actual, value):
                        return False
                except (TypeError, ValueError):
                    return False
            elif actual != value:
                return False
        return True

    @staticmethod
    def _is_finite_observed_target(value: Any) -> bool:
        """Return whether an observed target is a finite numeric value."""
        try:
            return math.isfinite(float(value))
        except (TypeError, ValueError):
            return False

    def _target_values_match(
        self, entity_id: str, observed: Any, expected: Any
    ) -> bool:
        """Return whether two finite targets match at the entity's native step."""
        if not self._is_finite_observed_target(observed) or not self._is_finite_observed_target(expected):
            return False
        step = max(0.001, self.temperature_step(entity_id) or 0.1)
        return abs(float(observed) - float(expected)) <= (step / 2 + 1e-6)

    def _disappearance_candidate_matches_state(
        self, entity_id: str, candidate: dict[str, Any], state: Any | None
    ) -> bool:
        """Correlate a contextless off echo with its captured target values."""
        if state is None:
            return False
        transition = candidate.get("structural_transition")
        values = transition.get("values", {}) if transition is not None else {}
        if not values:
            return True
        compared = False
        for field, captured in values.items():
            observed = state.attributes.get(field)
            if not self._is_finite_observed_target(observed):
                continue
            compared = True
            if not self._target_values_match(entity_id, observed, captured):
                return False
        return compared

    def _prune_owned_actions(self) -> None:
        now = monotonic()
        self._contexts = {key: expiry for key, expiry in self._contexts.items() if expiry > now}
        for entity_id, candidates in list(self._expected.items()):
            for item in candidates:
                if (
                    item.get("delivery_pending", False)
                    and item["expires"] > now
                ) or (
                    not item.get("delivery_pending", False)
                    and item.get("settles_until", 0.0) > now
                ):
                    continue
                for expected_field, expected_value in item["expected"].items():
                    field = (
                        ATTR_HVAC_MODE
                        if expected_field == "__not_off__"
                        else expected_field
                    )
                    generation = item.get("generations", {}).get(field)
                    if generation != self._field_generations.get(entity_id, {}).get(
                        field
                    ):
                        continue
                    self._record_settling_mismatch(
                        entity_id,
                        field,
                        {
                            "expected": expected_value,
                            "recovery_until": item["expires"],
                            "context_ids": {item["context_id"]},
                        },
                    )
            remaining = [item for item in candidates if item["expires"] > now]
            if remaining:
                self._expected[entity_id] = remaining
            else:
                self._expected.pop(entity_id, None)
        for entity_id, fields in list(self._settling.items()):
            for field, item in fields.items():
                pending = item.get("delivery_pending", False)
                pending_until = item.get("recovery_until", item["expires"])
                if item["expires"] <= now and not (
                    pending and pending_until > now
                ):
                    self._record_settling_mismatch(entity_id, field, item)
            remaining_fields = {
                field: item
                for field, item in fields.items()
                if item["expires"] > now
                or (
                    item.get("delivery_pending", False)
                    and item.get("recovery_until", item["expires"]) > now
                )
            }
            if remaining_fields:
                self._settling[entity_id] = remaining_fields
            else:
                self._settling.pop(entity_id, None)
        for entity_id in list(self._field_generations):
            self._cleanup_field_generations(entity_id)

    def _record_settling_mismatch(
        self, entity_id: str, field: str, settling: dict[str, Any]
    ) -> None:
        """Remember a command that did not converge before settling expired."""
        state = self._hass.states.get(entity_id)
        if state is None:
            return
        actual = (
            state.state
            if field == ATTR_HVAC_MODE
            else state.attributes.get(field)
        )
        expected = settling.get("expected")
        if field == ATTR_HVAC_MODE:
            matches = (
                actual != HVAC_MODE_OFF
                if expected is True
                else actual == expected
            )
        elif expected is None:
            # Null alternate-format fields are synthetic transport cleanup.
            return
        else:
            matches = self._target_values_match(entity_id, actual, expected)
        if matches:
            mismatch = self._settling_mismatches.get(entity_id)
            if mismatch is not None:
                mismatch.pop(field, None)
                if not mismatch:
                    self._settling_mismatches.pop(entity_id, None)
            return
        self._settling_mismatches.setdefault(entity_id, {})[field] = {
            "expected": expected,
            "observed": actual,
            "recovery_until": settling.get("recovery_until", 0.0),
            "context_ids": set(settling.get("context_ids", set())),
        }

    def command_settling_diagnostics(self, entity_id: str) -> dict[str, Any]:
        """Return privacy-safe runtime evidence for recent command settling."""
        self._prune_owned_actions()
        now = monotonic()
        active_fields = {
            field
            for item in self._expected.get(entity_id, [])
            if item.get("delivery_pending", False)
            or item.get("settles_until", 0.0) > now
            for field in item.get("generations", {})
            if self._candidate_controls_field(item, field)
        }
        active_fields.update(self._settling.get(entity_id, {}))
        mismatches = self._settling_mismatches.get(entity_id, {})
        return {
            "active": bool(active_fields),
            "fields": sorted(active_fields),
            "mismatches": {
                field: {
                    "expected": item.get("expected"),
                    "observed": item.get("observed"),
                }
                for field, item in sorted(mismatches.items())
            },
            "window_seconds": SETTLING_TIMEOUT,
        }

    async def async_set_temperature(
        self,
        entity_id: str,
        temperature: float,
        *,
        blocking: bool = True,
        ensure_on: bool = False,
        temperature_only: bool = False,
        fan_mode: str | None = None,
        hvac_mode: str | None = None,
        humidity: float | None = None,
        preset_mode: str | None = None,
        swing_mode: str | None = None,
        swing_horizontal_mode: str | None = None,
    ) -> None:
        """Set the target temperature for a climate entity."""
        if temperature_only:
            if any(value is not None for value in (fan_mode, humidity, preset_mode, swing_mode, swing_horizontal_mode)):
                raise ValueError("Temperature-only targets cannot apply climate options")
            ensure_on, hvac_mode = False, None
        temperature = self.normalize_target_temperature(entity_id, temperature)
        self.validate_temperature_target(
            entity_id,
            range_target=False,
            hvac_mode=hvac_mode,
            ensure_on=ensure_on,
            temperature_only=temperature_only,
        )
        target: dict[str, Any] = {ATTR_TEMPERATURE: temperature}
        state = self._hass.states.get(entity_id)
        if state is not None:
            for key in (ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH):
                if key in state.attributes:
                    target[key] = None
        await self._async_set_temperature_target(
            entity_id,
            target,
            blocking=blocking,
            ensure_on=ensure_on,
            hvac_mode=hvac_mode,
            range_target=False,
            climate_options=dict(
                fan_mode=fan_mode, preset_mode=preset_mode,
                swing_mode=swing_mode, swing_horizontal_mode=swing_horizontal_mode,
                humidity=humidity,
            ),
        )

    async def async_set_temperature_range(
        self,
        entity_id: str,
        target_temp_low: float,
        target_temp_high: float,
        *,
        blocking: bool = True,
        ensure_on: bool = False,
        temperature_only: bool = False,
        fan_mode: str | None = None,
        hvac_mode: str | None = None,
        humidity: float | None = None,
        preset_mode: str | None = None,
        swing_mode: str | None = None,
        swing_horizontal_mode: str | None = None,
    ) -> None:
        """Set a native lower and upper target temperature range."""
        if temperature_only:
            if any(value is not None for value in (fan_mode, humidity, preset_mode, swing_mode, swing_horizontal_mode)):
                raise ValueError("Temperature-only targets cannot apply climate options")
            ensure_on, hvac_mode = False, None
        low = self.normalize_target_temperature(entity_id, target_temp_low)
        high = self.normalize_target_temperature(entity_id, target_temp_high)
        if low > high:
            raise ValueError("target_temp_low must not be greater than target_temp_high")
        self.validate_temperature_target(
            entity_id,
            range_target=True,
            hvac_mode=hvac_mode,
            ensure_on=ensure_on,
            temperature_only=temperature_only,
        )
        target = {
            ATTR_TARGET_TEMP_LOW: low,
            ATTR_TARGET_TEMP_HIGH: high,
        }
        state = self._hass.states.get(entity_id)
        if state is not None and ATTR_TEMPERATURE in state.attributes:
            target[ATTR_TEMPERATURE] = None
        await self._async_set_temperature_target(
            entity_id,
            target,
            blocking=blocking,
            ensure_on=ensure_on,
            hvac_mode=hvac_mode,
            range_target=True,
            climate_options=dict(
                fan_mode=fan_mode, preset_mode=preset_mode,
                swing_mode=swing_mode, swing_horizontal_mode=swing_horizontal_mode,
                humidity=humidity,
            ),
        )

    async def _async_set_temperature_target(
        self,
        entity_id: str,
        target: dict[str, Any],
        *,
        blocking: bool,
        ensure_on: bool,
        hvac_mode: str | None,
        range_target: bool,
        climate_options: dict[str, Any],
        preserve_matching_mode: bool = False,
    ) -> None:
        """Deliver one logical mode-and-target intent with shared ownership."""
        mode_service: str | None = None
        mode_to_confirm: str | None = None
        mode_data: dict[str, Any] = {ATTR_ENTITY_ID: entity_id}
        expected = dict(target)
        current_mode = self._current_hvac_mode(entity_id)
        accepted_mode = resumed_hvac_mode(entity_id)
        if hvac_mode is not None:
            if preserve_matching_mode or accepted_mode == hvac_mode:
                mode_to_confirm = hvac_mode
            if mode_to_confirm is None or current_mode != hvac_mode:
                mode_service = CLIMATE_SERVICE_SET_HVAC_MODE
            mode_data[ATTR_HVAC_MODE] = hvac_mode
            expected[ATTR_HVAC_MODE] = hvac_mode
        elif ensure_on and current_mode == HVAC_MODE_OFF:
            target_mode = self._resolve_first_non_off_hvac_mode(
                entity_id, range_target=range_target
            )
            if target_mode is None:
                mode_service = CLIMATE_SERVICE_TURN_ON
                expected["__not_off__"] = True
            else:
                mode_service = CLIMATE_SERVICE_SET_HVAC_MODE
                mode_data[ATTR_HVAC_MODE] = target_mode
                expected[ATTR_HVAC_MODE] = target_mode
        elif ensure_on and accepted_mode is not None and current_mode == accepted_mode:
            mode_to_confirm = accepted_mode

        context = self._new_owned_context()
        self._prune_owned_actions()
        state = self._hass.states.get(entity_id)
        structural_transition_fields: set[str] = set()
        if (
            state is not None
            and state.state == HVAC_MODE_OFF
            and (
                expected.get(ATTR_HVAC_MODE) not in (None, HVAC_MODE_OFF)
                or "__not_off__" in expected
            )
        ):
            structural_transition_fields = {
                field for field, value in target.items()
                if value is not None
                and not self._is_finite_observed_target(
                    state.attributes.get(field)
                )
            }
        self._register_expected_action(
            entity_id,
            context,
            expected,
            structural_transition_fields=structural_transition_fields,
        )
        if mode_service is not None:
            try:
                await self._async_call(
                    mode_service,
                    mode_data,
                    blocking=True,
                    context=context,
                    register_expected=False,
                )
            except (asyncio.CancelledError, Exception):
                self._discard_expected_action(entity_id, context.id)
                raise
        try:
            # Presets can also write a target using the integration's cached
            # temperature. Deliver the explicit target last, even when state
            # feedback from preceding services has not arrived yet.
            await self._async_apply_climate_options(
                entity_id, climate_options, context=context
            )
            temperature_data = {
                ATTR_ENTITY_ID: entity_id,
                **{key: value for key, value in target.items() if value is not None},
            }
            requested_mode = mode_data.get(ATTR_HVAC_MODE)
            if (
                requested_mode is not None
                and ATTR_TEMPERATURE in temperature_data
                and self._current_hvac_mode(entity_id) != requested_mode
            ):
                # The mode command returned before Home Assistant saw the new
                # mode. Name it, because some integrations (ESPHome dual
                # setpoint) reject a target they cannot match to a mode.
                temperature_data[ATTR_HVAC_MODE] = requested_mode
            await self._async_call(
                CLIMATE_SERVICE_SET_TEMPERATURE,
                temperature_data,
                blocking=blocking,
                context=context,
                register_expected=False,
            )
            if mode_to_confirm is not None:
                # Confirm the mode even when no mode command was needed.
                record_delivery_receipt(entity_id, {ATTR_HVAC_MODE: mode_to_confirm})
            self._mark_expected_action_delivered(entity_id, context.id)
        except (asyncio.CancelledError, Exception):
            if mode_service is None:
                self._discard_expected_action(entity_id, context.id)
            else:
                mode_fields = (
                    {ATTR_HVAC_MODE}
                    if ATTR_HVAC_MODE in expected
                    else {"__not_off__"}
                )
                self._retain_expected_action_fields(
                    entity_id, context.id, mode_fields
                )
                self._mark_expected_action_delivered(entity_id, context.id)
            raise

    async def async_apply_climate_options(
        self,
        entity_id: str,
        *,
        fan_mode: str | None = None,
        humidity: float | None = None,
        preset_mode: str | None = None,
        swing_mode: str | None = None,
        swing_horizontal_mode: str | None = None,
    ) -> None:
        """Apply optional climate settings through Home Assistant services."""
        options: dict[str, Any] = {
            ATTR_FAN_MODE: fan_mode,
            ATTR_PRESET_MODE: preset_mode,
            ATTR_SWING_MODE: swing_mode,
            ATTR_SWING_HORIZONTAL_MODE: swing_horizontal_mode,
            ATTR_HUMIDITY: humidity,
        }
        await self._async_apply_climate_options(entity_id, options)

    async def _async_apply_climate_options(
        self, entity_id: str, options: dict[str, Any], *, context: Any | None = None
    ) -> None:
        """Apply options, optionally as stages of one logical target action."""
        for attr, value in options.items():
            if value is None or value == "":
                continue
            await self._async_call(
                CLIMATE_OPTION_SERVICES[attr],
                {
                    ATTR_ENTITY_ID: entity_id,
                    attr: value,
                },
                blocking=True,
                context=context,
                register_expected=context is None,
            )

    def climate_state_snapshot(self, entity_id: str) -> dict[str, Any]:
        """Return the restorable climate state for an entity."""
        state = self._hass.states.get(entity_id)
        return self.climate_state_snapshot_from_state(entity_id, state)

    def climate_state_snapshot_from_state(
        self, entity_id: str, state: Any | None
    ) -> dict[str, Any]:
        """Build a restorable snapshot from one immutable state observation."""
        if state is None:
            return {}

        if state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return {}

        snapshot: dict[str, Any] = {}
        snapshot[ATTR_HVAC_MODE] = state.state

        minimum, maximum = self._temperature_limits_from_attributes(
            entity_id, state.attributes
        )
        low = _coerce_optional_float(state.attributes.get(ATTR_TARGET_TEMP_LOW))
        high = _coerce_optional_float(state.attributes.get(ATTR_TARGET_TEMP_HIGH))
        valid_range = (
            low is not None
            and high is not None
            and minimum <= low <= high <= maximum
        )
        try:
            features = int(state.attributes.get("supported_features", 0) or 0)
        except (TypeError, ValueError):
            features = 0
        supports_range = (
            bool(features & FEATURE_TARGET_TEMPERATURE_RANGE)
            if features
            else (
                ATTR_TARGET_TEMP_LOW in state.attributes
                and ATTR_TARGET_TEMP_HIGH in state.attributes
            )
        )
        supports_single = (
            bool(features & FEATURE_TARGET_TEMPERATURE)
            if features else ATTR_TEMPERATURE in state.attributes or not supports_range
        )
        range_only = supports_range and not supports_single
        from .target_format_policy import resolve_target_format_policy
        observed_policy = resolve_target_format_policy(entity_id, state.attributes,
            self._target_policy_provider(entity_id))
        pair_mode = (observed_policy["formats_by_mode"].get(state.state) == "range"
            or supports_range and state.state == "heat_cool"
            and "target_range_modes" not in self._target_policy_provider(entity_id))
        if valid_range and supports_range and (
            pair_mode
            or range_only and state.state in RANGE_ONLY_HVAC_MODES | {HVAC_MODE_OFF}
        ):
            snapshot[ATTR_TARGET_TEMP_LOW] = low
            snapshot[ATTR_TARGET_TEMP_HIGH] = high
        elif not range_only and not pair_mode:
            try:
                temperature = float(state.attributes[ATTR_TEMPERATURE])
            except (KeyError, TypeError, ValueError):
                temperature = None
            if (
                temperature is not None
                and math.isfinite(temperature)
                and minimum <= temperature <= maximum
            ):
                snapshot[ATTR_TEMPERATURE] = temperature
            elif valid_range and supports_range and observed_policy["formats_by_mode"].get(state.state, "unknown") == "unknown":
                snapshot[ATTR_TARGET_TEMP_LOW] = low
                snapshot[ATTR_TARGET_TEMP_HIGH] = high
        for attr in CLIMATE_MODE_ATTRIBUTES:
            value = state.attributes.get(attr)
            if isinstance(value, str) and value:
                snapshot[attr] = value
        try:
            humidity = float(state.attributes[ATTR_HUMIDITY])
        except (KeyError, TypeError, ValueError):
            humidity = None
        if humidity is not None and math.isfinite(humidity):
            snapshot[ATTR_HUMIDITY] = humidity

        return snapshot

    async def async_restore_state(
        self,
        entity_id: str,
        snapshot: dict[str, Any],
    ) -> None:
        """Restore a climate entity from a stored state snapshot."""
        temperature_only = snapshot.get("temperature_only", False) is True
        hvac_mode = None if temperature_only else snapshot.get(ATTR_HVAC_MODE)
        temperature = snapshot.get(ATTR_TEMPERATURE)
        target_temp_low = snapshot.get(ATTR_TARGET_TEMP_LOW)
        target_temp_high = snapshot.get(ATTR_TARGET_TEMP_HIGH)
        climate_options = {} if temperature_only else self._climate_options_from_snapshot(snapshot)

        state = self._hass.states.get(entity_id)
        if hvac_mode == HVAC_MODE_OFF:
            if state is None or state.state != HVAC_MODE_OFF:
                await self.async_turn_off(entity_id)
            return

        if state is not None and state.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            mode_changes = hvac_mode is not None and hvac_mode != state.state
            if not mode_changes:
                # Reasserting an unchanged HVAC mode or preset may reset a
                # device's native override. Keep explicit schedule commands
                # intact; only deduplicate restoration of observed state.
                hvac_mode = None
                climate_options = {
                    key: value for key, value in climate_options.items()
                    if state.attributes.get(key) != value
                }

        if temperature is not None:
            await self.async_set_temperature(
                entity_id,
                float(temperature),
                ensure_on=hvac_mode is not None,
                **({"temperature_only": True} if temperature_only else {}),
                hvac_mode=hvac_mode,
                **climate_options,
            )
            return

        if target_temp_low is not None and target_temp_high is not None:
            await self.async_set_temperature_range(
                entity_id,
                float(target_temp_low),
                float(target_temp_high),
                ensure_on=hvac_mode is not None,
                **({"temperature_only": True} if temperature_only else {}),
                hvac_mode=hvac_mode,
                **climate_options,
            )
            return

        if hvac_mode is not None:
            await self.async_set_hvac_mode(entity_id, str(hvac_mode))
        await self.async_apply_climate_options(entity_id, **climate_options)

    async def async_ensure_on(
        self,
        entity_id: str,
        *,
        hvac_mode: str | None = None,
        range_target: bool = False,
    ) -> None:
        """Ensure a climate entity is not off before setting temperature."""
        state = self._hass.states.get(entity_id)
        if state is None or state.state != HVAC_MODE_OFF:
            return

        target_mode = hvac_mode or self._resolve_first_non_off_hvac_mode(
            entity_id, range_target=range_target
        )
        if target_mode is None:
            await self._async_call(
                CLIMATE_SERVICE_TURN_ON,
                {ATTR_ENTITY_ID: entity_id},
                blocking=True,
            )
            return

        await self.async_set_hvac_mode(entity_id, target_mode)

    async def async_set_hvac_mode(self, entity_id: str, hvac_mode: str) -> None:
        """Set a climate entity HVAC mode."""
        _LOGGER.debug("Setting %s HVAC mode to %s", entity_id, hvac_mode)
        await self._async_call(
            CLIMATE_SERVICE_SET_HVAC_MODE,
            {
                ATTR_ENTITY_ID: entity_id,
                ATTR_HVAC_MODE: hvac_mode,
            },
            blocking=True,
        )

    async def async_turn_off(self, entity_id: str) -> None:
        """Turn off a climate entity."""
        state = self._hass.states.get(entity_id)
        supported_modes = state.attributes.get("hvac_modes") if state is not None else None
        if isinstance(supported_modes, list) and HVAC_MODE_OFF in supported_modes:
            await self.async_set_hvac_mode(entity_id, HVAC_MODE_OFF)
            return

        _LOGGER.debug("Turning off %s", entity_id)
        await self._async_call(
            CLIMATE_SERVICE_TURN_OFF,
            {ATTR_ENTITY_ID: entity_id},
            blocking=True,
        )

    def _resolve_first_non_off_hvac_mode(
        self, entity_id: str, *, range_target: bool = False
    ) -> str | None:
        """Resolve the first supported HVAC mode that is not off."""
        state = self._hass.states.get(entity_id)
        if state is None:
            return None

        supported_modes = state.attributes.get("hvac_modes")
        if not isinstance(supported_modes, list):
            return None

        non_off_modes = [
            mode
            for mode in supported_modes
            if isinstance(mode, str) and mode != HVAC_MODE_OFF
        ]
        if range_target and not self.requires_range_target(entity_id) and self.supports_range_in_mode(entity_id, "heat_cool") and "heat_cool" in non_off_modes:
            return "heat_cool"
        for mode in non_off_modes:
            if range_target:
                if self.supports_range_in_mode(entity_id, mode):
                    return mode
                continue
            if (
                not self._requires_temperature_range(entity_id, mode)
                and (
                    mode not in RANGE_HVAC_MODES
                    or self._supports_target_feature(entity_id, range_target=False)
                )
            ):
                return mode
        return None if range_target else (non_off_modes[0] if non_off_modes else None)

    def boost_return_hvac_mode(
        self, entity_id: str, snapshot: dict[str, Any], *, range_target: bool
    ) -> str:
        """Resolve the pre-Boost mode without consulting the temporary mode."""
        mode = snapshot.get(ATTR_HVAC_MODE)
        if not isinstance(mode, str) or not mode:
            raise ValueError(f"Missing saved HVAC mode for {entity_id} Boost return")
        if mode == HVAC_MODE_OFF:
            mode = self._resolve_first_non_off_hvac_mode(entity_id, range_target=range_target)
        if mode is None or mode not in self.supported_hvac_modes(entity_id):
            raise ValueError(f"Unsupported saved HVAC mode for {entity_id} Boost return")
        return mode

    def boost_return_options(
        self, entity_id: str, snapshot: dict[str, Any], block_options: dict[str, Any], *, hvac_mode: str
    ) -> dict[str, Any]:
        """Restore changed defaults, keeping explicit block options authoritative."""
        options = self._climate_options_from_snapshot(snapshot)
        state = self._hass.states.get(entity_id)
        if state is not None and state.state == hvac_mode:
            options = {key: value for key, value in options.items()
                       if state.attributes.get(key) != value}
        options.update(block_options)
        return options

    def effective_hvac_mode(
        self,
        entity_id: str,
        requested_hvac_mode: str | None,
        *,
        ensure_on: bool,
        range_target: bool = False,
    ) -> str | None:
        """Return the mode that a temperature operation would effectively use."""
        if requested_hvac_mode is not None:
            return requested_hvac_mode
        state = self._hass.states.get(entity_id)
        if state is None:
            return None
        if ensure_on and state.state == HVAC_MODE_OFF:
            return self._resolve_first_non_off_hvac_mode(
                entity_id, range_target=range_target
            )
        return state.state

    def supports_single_temperature_target(
        self,
        entity_id: str,
        requested_hvac_mode: str | None,
        *,
        ensure_on: bool = False,
    ) -> bool:
        """Return whether one temperature can represent the effective mode."""
        if not self._supports_target_feature(entity_id, range_target=False):
            return False
        effective_hvac_mode = self.effective_hvac_mode(
            entity_id,
            requested_hvac_mode,
            ensure_on=ensure_on,
        )
        return not self._requires_temperature_range(entity_id, effective_hvac_mode)

    def target_format_policy(self, entity_id: str, zone_config=None) -> dict:
        """Resolve authoritative format policy, optionally against candidate settings."""
        from .target_format_policy import resolve_target_format_policy
        state = self._hass.states.get(entity_id)
        return resolve_target_format_policy(
            entity_id, state.attributes if state is not None else {},
            self._target_policy_provider(entity_id) if zone_config is None else zone_config,
            available=state is not None and state.state not in ("unknown", "unavailable"))

    def _requires_temperature_range(self, entity_id: str, effective_hvac_mode: str | None, zone_config=None) -> bool:
        """Return whether configured policy requires a pair in the effective mode."""
        return self.target_format_policy(entity_id, zone_config)["formats_by_mode"].get(effective_hvac_mode) == "range"

    def supports_temperature_range_target(self, entity_id: str) -> bool:
        """Return whether the entity supports a native target range."""
        return self._supports_target_feature(entity_id, range_target=True)

    def requires_range_target(self, entity_id: str) -> bool:
        """Return whether the entity accepts ranges but no scalar target."""
        return (
            self._supports_target_feature(entity_id, range_target=True)
            and not self._supports_target_feature(entity_id, range_target=False)
        )

    def supports_range_in_mode(self, entity_id: str, mode: str | None, zone_config=None) -> bool:
        """Separate transport support from heat_cool thermal-band semantics."""
        return self.target_format_policy(entity_id, zone_config)["formats_by_mode"].get(mode) == "range"

    def validate_temperature_target(
        self,
        entity_id: str,
        *,
        range_target: bool,
        hvac_mode: str | None,
        ensure_on: bool,
        temperature_only: bool = False,
    ) -> None:
        """Validate one target kind and effective mode without changing state."""
        if temperature_only and (ensure_on or hvac_mode is not None):
            raise ValueError("Temperature-only targets cannot change HVAC mode")
        if temperature_only:
            state = self._hass.states.get(entity_id)
            attributes = state.attributes if state is not None else {}
            required = FEATURE_TARGET_TEMPERATURE_RANGE if range_target else FEATURE_TARGET_TEMPERATURE
            advertised = (bool(self._target_features(entity_id) & required)
                          if "supported_features" in attributes else
                          all(key in attributes for key in
                              ((ATTR_TARGET_TEMP_LOW, ATTR_TARGET_TEMP_HIGH) if range_target else (ATTR_TEMPERATURE,))))
            if not advertised:
                raise ValueError(f"{entity_id} does not advertise a temperature-only target capability")
        if hvac_mode is not None and hvac_mode not in self.supported_hvac_modes(entity_id):
            raise ValueError(f"{entity_id} does not support HVAC mode {hvac_mode}")
        effective_mode = self.effective_hvac_mode(
            entity_id,
            hvac_mode,
            ensure_on=ensure_on,
            range_target=range_target,
        )
        feature_may_be_hidden_while_off = (
            not range_target
            and ensure_on
            and self._current_hvac_mode(entity_id) == HVAC_MODE_OFF
            and effective_mode not in RANGE_HVAC_MODES
            and not self.requires_range_target(entity_id)
        )
        if (
            ensure_on
            and effective_mode in (None, HVAC_MODE_OFF)
            and self.supported_hvac_modes(entity_id)
        ):
            target_kind = "range" if range_target else "single temperature"
            raise ValueError(
                f"{entity_id} has no compatible non-off mode for a "
                f"{target_kind} target"
            )
        if range_target:
            self._validate_target_feature(entity_id, range_target=True)
            off_range = (temperature_only and effective_mode == HVAC_MODE_OFF
                         and any(self.supports_range_in_mode(entity_id, mode) for mode in self.supported_hvac_modes(entity_id)))
            if not self.supports_range_in_mode(entity_id, effective_mode) and not off_range:
                raise ValueError(
                    f"{entity_id} cannot apply a temperature range while in "
                    f"{effective_mode or 'unknown'} mode"
                )
            return
        if not feature_may_be_hidden_while_off:
            try:
                self._validate_target_feature(entity_id, range_target=False)
            except ValueError as err:
                raise ValueError(f"{err} in {effective_mode} mode") from err
        if self._requires_temperature_range(entity_id, effective_mode):
            raise ValueError(
                f"{entity_id} requires separate target_temp_low and "
                f"target_temp_high values in {effective_mode} mode"
            )

    def validate_configured_temperature_target(
        self,
        entity_id: str,
        *,
        range_target: bool,
        hvac_mode: str | None,
        zone_config=None,
    ) -> None:
        """Validate a stored target without depending on transient climate state.

        An explicit mode must itself accept the target shape. Keep is valid when
        the entity advertises at least one compatible non-off mode; runtime
        delivery validates the actual effective mode again before applying it.
        """
        from .target_format_policy import resolve_target_format_policy
        state = self._hass.states.get(entity_id)
        # Advertised capabilities remain useful while the device is offline.
        # Runtime policy and delivery still treat that observation as unavailable.
        policy = resolve_target_format_policy(
            entity_id, state.attributes if state is not None else {},
            self._target_policy_provider(entity_id) if zone_config is None else zone_config,
        )
        supported_modes = self.supported_hvac_modes(entity_id)
        if hvac_mode is not None:
            if hvac_mode not in supported_modes:
                raise ValueError(
                    f"HVAC mode {hvac_mode} is not supported by {entity_id}"
                )
            candidate_modes = [hvac_mode]
        else:
            candidate_modes = [
                mode for mode in supported_modes if mode != HVAC_MODE_OFF
            ]

        if range_target:
            if not any(policy["formats_by_mode"].get(mode) == "range" for mode in candidate_modes):
                raise ValueError(
                    f"{entity_id} has no compatible non-off mode for a range target"
                )
            self._validate_target_feature(entity_id, range_target=True)
            return

        if not any(
            mode != HVAC_MODE_OFF
            and (policy["formats_by_mode"].get(mode) == "single"
                 or self._current_hvac_mode(entity_id) == HVAC_MODE_OFF
                 and policy["kind"] == "unknown" and mode not in RANGE_HVAC_MODES)
            for mode in candidate_modes
        ):
            raise ValueError(
                f"{entity_id} has no compatible non-off mode for a single "
                "temperature target"
            )
        scalar_feature_may_be_hidden_while_off = (
            self._current_hvac_mode(entity_id) == HVAC_MODE_OFF
            and not self.requires_range_target(entity_id)
            and any(
                mode != HVAC_MODE_OFF and mode not in RANGE_HVAC_MODES
                for mode in candidate_modes
            )
        )
        if not scalar_feature_may_be_hidden_while_off:
            self._validate_target_feature(entity_id, range_target=False)

    def _current_hvac_mode(self, entity_id: str) -> str | None:
        """Return the current Home Assistant state for one climate entity."""
        state = self._hass.states.get(entity_id)
        return state.state if state is not None else None

    def _target_features(self, entity_id: str) -> int:
        """Return Home Assistant climate target feature flags."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        try:
            return int(attributes.get("supported_features", 0))
        except (TypeError, ValueError):
            return 0

    def _validate_target_feature(self, entity_id: str, *, range_target: bool) -> None:
        """Reject target kinds the entity does not advertise or expose."""
        if self._supports_target_feature(entity_id, range_target=range_target):
            return
        kind = "temperature range" if range_target else "single temperature"
        raise ValueError(f"{entity_id} does not support a {kind} target")

    def _supports_target_feature(self, entity_id: str, *, range_target: bool) -> bool:
        """Return target support, using attributes only when no feature mask exists."""
        features = self._target_features(entity_id)
        required = (
            FEATURE_TARGET_TEMPERATURE_RANGE
            if range_target
            else FEATURE_TARGET_TEMPERATURE
        )
        if features:
            return bool(features & required)
        state = self._hass.states.get(entity_id)
        attrs = state.attributes if state is not None else {}
        return (
            ATTR_TARGET_TEMP_LOW in attrs and ATTR_TARGET_TEMP_HIGH in attrs
            if range_target
            else (
                ATTR_TEMPERATURE in attrs
                or not (
                    features & FEATURE_TARGET_TEMPERATURE_RANGE
                    or (
                        ATTR_TARGET_TEMP_LOW in attrs
                        and ATTR_TARGET_TEMP_HIGH in attrs
                    )
                )
            )
        )

    def temperature_limits(self, entity_id: str) -> tuple[float, float]:
        """Return a climate entity target temperature range."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        return self._temperature_limits_from_attributes(entity_id, attributes)

    def _temperature_limits_from_attributes(
        self, entity_id: str, attributes: dict[str, Any]
    ) -> tuple[float, float]:
        """Resolve target limits using attributes from one state observation."""
        unit = self._temperature_unit_from_attributes(attributes)
        default_minimum = absolute_temperature(
            DEFAULT_MIN_TEMPERATURE,
            UnitOfTemperature.CELSIUS,
            unit,
        )
        default_maximum = absolute_temperature(
            DEFAULT_MAX_TEMPERATURE,
            UnitOfTemperature.CELSIUS,
            unit,
        )
        min_temperature = _coerce_temperature(
            attributes.get("min_temp"),
            default_minimum,
        )
        max_temperature = _coerce_temperature(
            attributes.get("max_temp"),
            default_maximum,
        )

        if (
            min_temperature >= max_temperature
            or _temperature_grid_is_stale(min_temperature, max_temperature, unit)
        ):
            return default_minimum, default_maximum

        return min_temperature, max_temperature

    def normalize_target_temperature(
        self, entity_id: str, temperature: float
    ) -> float:
        """Validate physical bounds before aligning a target for delivery."""
        value = float(temperature)
        if not math.isfinite(value):
            raise ValueError("Temperature must be a finite number")
        minimum, maximum = self.temperature_limits(entity_id)
        step = self.temperature_step(entity_id)
        tolerance = step / 2 if step is not None else 0.0
        if value < minimum - tolerance or value > maximum + tolerance:
            raise ValueError(
                f"Temperature must be between {minimum:g} and {maximum:g}"
            )
        if step is None:
            return round(max(minimum, min(maximum, value)), 6)
        minimum, maximum = aligned_temperature_limits(
            minimum, maximum, step,
            self._target_policy_provider(entity_id).get("target_temp_step_alignment", "minimum"),
        )
        return snap_temperature_to_step(value, minimum, maximum, step)

    def temperature_step(self, entity_id: str) -> float | None:
        """Return the exact target step published by Home Assistant, if valid."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        step = _coerce_temperature(attributes.get("target_temp_step"), math.nan)
        if not math.isfinite(step) or step <= 0:
            return None
        reported_unit = attributes.get("unit_of_measurement")
        target_unit = self.temperature_unit(entity_id)
        if (
            reported_unit in (UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT)
            and reported_unit != target_unit
        ):
            return temperature_delta(step, reported_unit, target_unit)
        return step

    def temperature_unit(self, entity_id: str) -> str:
        """Return the effective temperature unit for one climate entity."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        return self._temperature_unit_from_attributes(attributes)

    def _temperature_unit_from_attributes(self, attributes: dict[str, Any]) -> str:
        """Resolve units without reading a newer climate observation."""
        configured = getattr(
            getattr(getattr(self._hass, "config", None), "units", None),
            "temperature_unit",
            None,
        )
        if configured in (UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT):
            return configured
        unit = attributes.get("unit_of_measurement")
        if unit in (UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT):
            return unit
        return UnitOfTemperature.CELSIUS

    def supported_hvac_modes(self, entity_id: str) -> list[str]:
        """Return supported HVAC modes for one climate entity."""
        state = self._hass.states.get(entity_id)
        supported_modes = state.attributes.get("hvac_modes") if state is not None else None
        if not isinstance(supported_modes, list):
            return []

        return [mode for mode in supported_modes if isinstance(mode, str)]

    def supported_climate_options(self, entity_id: str) -> dict[str, list[str]]:
        """Return supported optional climate settings for one climate entity."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        options: dict[str, list[str]] = {}
        for attr, supported_attr in CLIMATE_MODE_ATTRIBUTES.items():
            supported_values = attributes.get(supported_attr)
            if isinstance(supported_values, list):
                options[attr] = [
                    value for value in supported_values if isinstance(value, str)
                ]
        min_humidity, max_humidity = self.humidity_limits(entity_id)
        if min_humidity is not None and max_humidity is not None:
            options[ATTR_HUMIDITY] = [f"{min_humidity:g}", f"{max_humidity:g}"]
        return options

    def humidity_limits(self, entity_id: str) -> tuple[float | None, float | None]:
        """Return target humidity limits when the climate exposes them."""
        state = self._hass.states.get(entity_id)
        attributes = state.attributes if state is not None else {}
        min_humidity = _coerce_optional_float(attributes.get("min_humidity"))
        max_humidity = _coerce_optional_float(attributes.get("max_humidity"))
        if min_humidity is None and max_humidity is None and ATTR_HUMIDITY not in attributes:
            return None, None
        min_humidity = 0.0 if min_humidity is None else min_humidity
        max_humidity = 100.0 if max_humidity is None else max_humidity
        if min_humidity >= max_humidity:
            return None, None
        return min_humidity, max_humidity

    def _climate_options_from_snapshot(self, snapshot: dict[str, Any]) -> dict[str, Any]:
        """Return restorable optional climate settings from a snapshot."""
        options: dict[str, Any] = {}
        for attr in CLIMATE_MODE_ATTRIBUTES:
            value = snapshot.get(attr)
            if isinstance(value, str) and value:
                options[attr] = value
        if ATTR_HUMIDITY in snapshot:
            try:
                options[ATTR_HUMIDITY] = float(snapshot[ATTR_HUMIDITY])
            except (TypeError, ValueError):
                pass
        return options


def _coerce_temperature(value: object, fallback: float) -> float:
    """Return a valid numeric temperature."""
    try:
        temperature = float(value)
    except (TypeError, ValueError):
        return fallback

    return temperature if math.isfinite(temperature) else fallback


def _temperature_grid_is_stale(
    minimum: float,
    maximum: float,
    unit: str,
) -> bool:
    """Return whether entity limits still use the previous HA unit scale."""
    if unit == UnitOfTemperature.FAHRENHEIT:
        return maximum <= 60.0 and minimum < 40.0
    return maximum > 60.0 or minimum > 40.0


def _coerce_optional_float(value: object) -> float | None:
    """Return a numeric value or None."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None
