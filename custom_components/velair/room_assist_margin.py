"""Pure, unit-independent minimum Room Assist correction policy."""
from __future__ import annotations

import math

MARGIN_KEY = "room_sensor_assist_minimum_margin"
WITHDRAWAL_KEY = "room_sensor_assist_withdrawal_margin"


def select_margin(config, correction=0.0, *, direction=None, phase=None, preparation=False, eligible=True):
    """Resolve one existing phase to its minimum correction policy."""
    request = config.get(MARGIN_KEY, 0.0)
    raw = config.get(WITHDRAWAL_KEY)
    withdrawal = request if raw is None else raw
    sign = (1 if phase == "towards_upper" else -1) if phase else (1 if correction > 0 else -1 if correction < 0 else 0)
    selected = "neutral"
    if eligible and (preparation or sign):
        selected = "request" if preparation or direction not in ("heat", "cool") or sign == (1 if direction == "heat" else -1) else "withdrawal"
    return {"selected": selected, "request": request, "withdrawal": withdrawal,
            "withdrawal_inherited": raw is None,
            "configured": withdrawal if selected == "withdrawal" else request}



def validate_minimum_margin(config: dict, maximum: float = 10.0) -> None:
    """Validate the final merged settings without changing either limit."""
    try:
        margin = float(config.get(MARGIN_KEY, 0))
        cap = float(config.get("room_sensor_assist_max_delta", 2))
    except (TypeError, ValueError) as err:
        raise ValueError("Room Assist minimum control margin is not valid") from err
    if not math.isfinite(margin) or not 0 <= margin <= maximum:
        raise ValueError(f"Room Assist minimum control margin must be between 0 and {maximum:g}")
    withdrawal = config.get(WITHDRAWAL_KEY)
    if withdrawal is not None:
        try:
            withdrawal = float(withdrawal)
        except (TypeError, ValueError) as err:
            raise ValueError("Room Assist withdrawal margin is not valid") from err
        if not math.isfinite(withdrawal) or not 0 <= withdrawal <= maximum:
            raise ValueError(f"Room Assist withdrawal margin must be between 0 and {maximum:g}")
    if not math.isfinite(cap) or max(margin, withdrawal or 0) > cap + 0.000001:
        raise ValueError("Increase Maximum assist delta first, or reduce this margin.")


def margin_correction(config, correction, *, phase=None, eligible=True, selection=None):
    """Strengthen a non-neutral correction, or a fixed-direction phase."""
    margin = (selection or {}).get("configured", config.get(MARGIN_KEY, 0.0))
    active = bool(margin > 0 and eligible and (phase is not None or correction != 0))
    if not active:
        return correction, False
    sign = (1 if phase == "towards_upper" else -1) if phase else (1 if correction > 0 else -1)
    return sign * min(config["room_sensor_assist_max_delta"], max(margin, abs(correction))), True


def margin_step_temperature(current, correction, maximum_delta, step, minimum, *,
                            ordinary_temperature=None, minimum_margin=0.0):
    """Keep an adequate ordinary grid result, otherwise project the minimum.

    If a minimum and maximum coincide between grid points, choose the nearest
    point inside the cap. A device grid with no point inside the cap necessarily
    takes precedence; callers report the unavailable minimum through metadata.
    """
    floor_missing = False
    if ordinary_temperature is not None:
        sign = 1 if correction > 0 else -1
        gap = (ordinary_temperature - current) * sign
        if minimum_margin - .000001 <= gap <= maximum_delta + .000001:
            return ordinary_temperature
        if gap < minimum_margin - .000001:
            # The continuous correction still describes the selected policy;
            # the physical request needs only the nearest point reaching M.
            correction = sign * minimum_margin
            floor_missing = True
        # If the ordinary grid result exceeds D, retain the established capped
        # projection below rather than treating an oversize gap as sufficient.
    if step is None or step <= 0:
        return current + correction
    requested = current + correction
    if correction > 0:
        units = (math.ceil((requested - minimum - .000001) / step) if floor_missing
                 else math.ceil((requested - minimum) / step - 0.000001))
        cap = math.floor((current + maximum_delta - minimum) / step + 0.000001)
        units = min(units, cap)
        if minimum + units * step < current - 0.000001:
            units = math.ceil((current - minimum) / step - 0.000001)
    else:
        units = (math.floor((requested - minimum + .000001) / step) if floor_missing
                 else math.floor((requested - minimum) / step + 0.000001))
        cap = math.ceil((current - maximum_delta - minimum) / step - 0.000001)
        units = max(units, cap)
        if minimum + units * step > current + 0.000001:
            units = math.floor((current - minimum) / step + 0.000001)
    result = minimum + units * step
    # Keep the new candidate on its exact grid until later directed rounding.
    # Rounding a repeating step here can otherwise move it one whole step back.
    return result if ordinary_temperature is not None else round(result, 6)


def margin_status(config, active=False, *, correction=0.0, current=0.0, applied=0.0, limited_by=None, selection=None):
    """Describe the requested policy without asserting physical device activity."""
    selection = selection or select_margin(config, correction, eligible=active)
    margin = selection["configured"]
    achieved = (applied - current) * (1 if correction > 0 else -1)
    return {**selection, "configured": margin, "active": active,
            "limited_by": (limited_by or "step") if active and (achieved < margin - 0.000001 or limited_by == "step") else None}
