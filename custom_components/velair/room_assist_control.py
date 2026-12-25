"""Pure Room Assist decisions, shared by execution and isolated examples."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal
import math

from .room_assist_braking import braking_policy
from .room_assist_margin import margin_correction, margin_step_temperature, margin_status, select_margin
from .temperature import snap_temperature_to_step


def fixed_phase(config, target, room, mode, step, retained_phase=None):
    """Resolve hysteresis using only the supplied previous example/live phase."""
    band = config["room_sensor_assist_deadband"]
    if band <= 0 or mode not in ("heat", "cool"):
        return None, None, None, None, None
    low, high = round(target - band, 6), round(target + band, 6)
    stop = braking_policy(config, mode, target, step)["stop_temperature"]
    if retained_phase == "towards_lower":
        phase = "towards_upper" if room <= (stop if mode == "cool" else low) + .000001 else "towards_lower"
    elif retained_phase == "towards_upper":
        phase = "towards_lower" if room >= (stop if mode == "heat" else high) - .000001 else "towards_upper"
    elif room <= low + .000001:
        phase = "towards_upper"
    elif room >= high - .000001:
        phase = "towards_lower"
    else:
        phase = "towards_lower" if mode == "heat" else "towards_upper"
    return phase, low if phase == "towards_lower" else high, low, high, mode


@dataclass(frozen=True, slots=True)
class _RoomSensorAssistTargetResult:
    """Calculated scalar target before and after physical climate limits."""

    applied_temperature: float
    assist_delta: float
    applied_offset: float
    requested_temperature: float
    calculated_temperature: float
    scheduled_target_guard: Literal["heating_ceiling", "cooling_floor"] | None
    limited_by: Literal["minimum", "maximum"] | None
    limit_temperature: float | None
    braking: dict | None = None
    minimum_margin: dict | None = None
    hysteresis_phase: Literal["towards_lower", "towards_upper"] | None = None
    hysteresis_target: float | None = None
    deadband_low: float | None = None
    deadband_high: float | None = None
    pre_step_temperature: float | None = None
    target_temp_step: float | None = None


@dataclass(frozen=True, slots=True)
class _RoomSensorAssistRangeResult:
    """Calculated range target before and after physical climate limits."""

    applied_low: float
    applied_high: float
    assist_delta: float
    range_shift: float
    requested_low: float
    requested_high: float
    limited_by: Literal["minimum", "maximum"] | None
    limit_temperature: float | None
    scalar_result: _RoomSensorAssistTargetResult | None = None
    minimum_margin: dict | None = None


def _room_sensor_assist_step_temperature(
    temperature: float,
    step: float | None,
    direction: str,
    minimum: float = 0.0,
) -> float:
    """Align an assisted target to the climate temperature step."""
    if not isinstance(step, int | float) or not math.isfinite(step) or step <= 0:
        return temperature

    units = (temperature - minimum) / step
    if direction == "heat":
        return minimum + math.floor(units + 0.000001) * step
    return minimum + math.ceil(units - 0.000001) * step


def _room_sensor_assist_nearest_step_temperature(
    temperature: float,
    step: float | None,
    minimum: float = 0.0,
) -> float:
    """Align an auto-mode holding target to the nearest supported step."""
    if not isinstance(step, int | float) or not math.isfinite(step) or step <= 0:
        return temperature

    return minimum + math.floor(
        ((temperature - minimum) / step) + 0.5 + 0.000000001
    ) * step


def scalar_target(config: dict, direction: str, target_temperature: float,
                  room_temperature: float, climate_temperature: float, *,
                  min_temperature: float, max_temperature: float,
                  temperature_step: float | None, preparation_direction: str | None = None,
                  fixed_direction: bool = True, hysteresis_phase=None,
                  hysteresis_target=None, deadband_low=None, deadband_high=None):
    """Evaluate one scalar decision without reading or changing runtime state."""
    minimum_delta = config["room_sensor_assist_deadband"]
    if preparation_direction is not None:
        direction = preparation_direction
    active_target = (
        hysteresis_target
        if hysteresis_phase is not None and hysteresis_target is not None
        else target_temperature
    )
    if preparation_direction is not None:
        active_target = target_temperature
    error = active_target - room_temperature
    correction = 0.0
    if preparation_direction is not None or hysteresis_phase is not None or abs(error) > minimum_delta:
        max_delta = config["room_sensor_assist_max_delta"]
        correction = max(-max_delta, min(max_delta, error))
    margin_selection = select_margin(
        config, correction, direction=direction if fixed_direction else None,
        phase=hysteresis_phase if fixed_direction and preparation_direction is None else None,
        preparation=preparation_direction is not None,
        eligible=preparation_direction is not None or fixed_direction or abs(error) > minimum_delta)
    neutral_auto_target = not fixed_direction and correction == 0
    ordinary_temperature = (
        _room_sensor_assist_nearest_step_temperature(
            climate_temperature + correction, temperature_step, min_temperature)
        if neutral_auto_target else _room_sensor_assist_step_temperature(
            climate_temperature + correction, temperature_step, direction, min_temperature)
    )
    correction, margin_active = margin_correction(
        config, correction, selection=margin_selection,
        phase=hysteresis_phase if fixed_direction and preparation_direction is None else None,
        eligible=preparation_direction is not None or fixed_direction or abs(error) > minimum_delta,
    )
    desired_temperature = climate_temperature + correction
    if margin_active:
        desired_temperature = margin_step_temperature(
            climate_temperature, correction, config["room_sensor_assist_max_delta"],
            temperature_step, min_temperature,
            ordinary_temperature=ordinary_temperature,
            minimum_margin=margin_selection["configured"],
        )
    calculated_temperature = desired_temperature if margin_active else ordinary_temperature
    policy = braking_policy(config, direction if fixed_direction else None, target_temperature, temperature_step, hysteresis_phase)
    if preparation_direction is not None:
        policy = {**policy, "active": False}
    guard_target = policy["setpoint_bound"] if policy["active"] else target_temperature
    scheduled_target_guard: Literal[
        "heating_ceiling", "cooling_floor"
    ] | None = None

    # Once the external room no longer requests this HVAC direction, do
    # not let a drifting climate sensor move the non-driving target across
    # the user's scheduled target. The signed correction is intentionally
    # kept: it can still move farther into the safe side after an overshoot.
    non_driving_cooling = (
        hysteresis_phase == "towards_upper"
        if hysteresis_phase is not None
        else error >= -minimum_delta
    )
    non_driving_heating = (
        hysteresis_phase == "towards_lower"
        if hysteresis_phase is not None
        else error <= minimum_delta
    )
    if (
        fixed_direction and preparation_direction is None
        and direction == "cool"
        and non_driving_cooling
        and calculated_temperature < guard_target - 0.000001
    ):
        scheduled_target_guard = "cooling_floor"
        desired_temperature = max(desired_temperature, guard_target)
    elif (
        fixed_direction and preparation_direction is None
        and direction == "heat"
        and non_driving_heating
        and calculated_temperature > guard_target + 0.000001
    ):
        scheduled_target_guard = "heating_ceiling"
        desired_temperature = min(desired_temperature, guard_target)

    requested = (
        _room_sensor_assist_nearest_step_temperature(
            desired_temperature,
            temperature_step,
            min_temperature,
        )
        if neutral_auto_target
        else _room_sensor_assist_step_temperature(
            desired_temperature,
            temperature_step,
            direction,
            min_temperature,
        )
    )
    if requested > max_temperature + 0.000001:
        limited_by: Literal["minimum", "maximum"] | None = "maximum"
        limit_temperature: float | None = max_temperature
    elif requested < min_temperature - 0.000001:
        limited_by = "minimum"
        limit_temperature = min_temperature
    else:
        limited_by = None
        limit_temperature = None
    bounded = max(min_temperature, min(max_temperature, desired_temperature))
    stepped = (
        _room_sensor_assist_nearest_step_temperature(
            bounded,
            temperature_step,
            min_temperature,
        )
        if neutral_auto_target
        else _room_sensor_assist_step_temperature(
            bounded,
            temperature_step,
            direction,
            min_temperature,
        )
    )
    bounded_stepped = max(min_temperature, min(max_temperature, stepped))
    applied_temperature = round(bounded_stepped, 3)
    margin_applied = (
        snap_temperature_to_step(applied_temperature, min_temperature, max_temperature, temperature_step)
        if (margin_active and isinstance(temperature_step, int | float)
            and math.isfinite(temperature_step) and temperature_step > 0) else applied_temperature
    )
    rounded_pre_step = round(bounded, 6)
    pre_step_temperature: float | None = None
    applied_target_step: float | None = None
    if (
        temperature_step is not None
        and limited_by is None
        and abs(applied_temperature - rounded_pre_step) > 0.000001
        and abs(applied_temperature - round(stepped, 3)) <= 0.000001
    ):
        pre_step_temperature = rounded_pre_step
        applied_target_step = temperature_step
    return _RoomSensorAssistTargetResult(
        applied_temperature=applied_temperature,
        assist_delta=round(abs(correction), 3),
        applied_offset=round(applied_temperature - climate_temperature, 3),
        requested_temperature=round(requested, 6),
        calculated_temperature=round(calculated_temperature, 6),
        scheduled_target_guard=scheduled_target_guard,
        braking=policy,
        minimum_margin=margin_status(config, margin_active, selection=margin_selection, correction=correction,
                                     current=climate_temperature, applied=margin_applied,
                                     limited_by=limited_by or ("step" if abs(calculated_temperature - climate_temperature) > config["room_sensor_assist_max_delta"] + 0.000001 else None)),
        limited_by=limited_by,
        limit_temperature=limit_temperature,
        hysteresis_phase=hysteresis_phase,
        hysteresis_target=hysteresis_target,
        deadband_low=deadband_low,
        deadband_high=deadband_high,
        pre_step_temperature=pre_step_temperature,
        target_temp_step=applied_target_step,
    )


def compose_range(config, target_temp_low, target_temp_high, climate_temperature,
                  desired_shift, *, assist_delta, minimum, maximum, step, lower_shift, upper_shift,
                  scalar_result=None, direction=None, reference=None,
                  preparation_direction=None, margin_active=False, correction=0.0, anchor=0.0):
    """Compose and describe one common range shift without any scheduler access."""
    width = target_temp_high - target_temp_low
    def normalize_target(value):
        tolerance = step / 2 if step is not None else 0.0
        if not math.isfinite(value) or value < minimum - tolerance or value > maximum + tolerance:
            raise ValueError(f"Temperature must be between {minimum:g} and {maximum:g}")
        return (snap_temperature_to_step(value, minimum, maximum, step) if step is not None
                else round(max(minimum, min(maximum, value)), 6))
    requested_low = round(target_temp_low + desired_shift, 6)
    requested_high = round(target_temp_high + desired_shift, 6)
    if desired_shift > upper_shift + 0.000001:
        limited_by: Literal["minimum", "maximum"] | None = "maximum"
        limit_temperature: float | None = maximum
    elif desired_shift < lower_shift - 0.000001:
        limited_by = "minimum"
        limit_temperature = minimum
    else:
        limited_by = None
        limit_temperature = None
    shift = max(lower_shift, min(upper_shift, desired_shift))
    applied_low = normalize_target(target_temp_low + shift)
    applied_high = normalize_target(applied_low + width)
    if scalar_result is not None:
        margin_active = bool(scalar_result.minimum_margin and scalar_result.minimum_margin["active"])
        correction = ((1 if preparation_direction == "heat" else -1) if preparation_direction is not None else
                      (1 if scalar_result.hysteresis_phase == "towards_upper" else -1)
                      if scalar_result.hysteresis_phase else
                      (1 if scalar_result.requested_temperature > climate_temperature else -1))
    applied_anchor = applied_low if reference == "low" or (reference is None and direction == "heat") else applied_high
    margin_limit = "range_width" if limited_by is not None else (
        scalar_result.minimum_margin.get("limited_by")
        if scalar_result is not None and scalar_result.minimum_margin is not None else
        "step" if margin_active and abs(anchor - climate_temperature) > config["room_sensor_assist_max_delta"] + 0.000001 else None
    )
    margin = margin_status(config, margin_active,
                           selection=scalar_result.minimum_margin if scalar_result else select_margin(config, correction),
                           correction=correction,
                           current=climate_temperature, applied=applied_anchor,
                           limited_by=margin_limit)
    return _RoomSensorAssistRangeResult(
        applied_low=applied_low,
        applied_high=applied_high,
        assist_delta=round(abs(assist_delta), 3),
        range_shift=round(applied_low - target_temp_low, 6),
        requested_low=requested_low,
        requested_high=requested_high,
        limited_by=limited_by,
        limit_temperature=limit_temperature,
        scalar_result=scalar_result,
        minimum_margin=margin,
    )

