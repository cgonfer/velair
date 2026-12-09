"""Bounded illustrative Room Assist sequences; no Home Assistant runtime effects."""
from __future__ import annotations

from dataclasses import asdict
import math

from .room_assist_braking import braking_policy
from .room_assist_control import compose_range, fixed_phase, scalar_target
from .room_assist_target_limit import TargetLimit, project_target_limit
from .temperature import snap_temperature_to_step

PREVIEW_FIELDS = frozenset({
    "room_sensor_assist_deadband", "room_sensor_assist_braking_level",
    "room_sensor_assist_minimum_margin", "room_sensor_assist_withdrawal_margin",
    "room_sensor_assist_max_delta", "room_sensor_assist_target_limit_enabled",
    "room_sensor_assist_debounce_seconds",
    "room_sensor_assist_shutdown_enabled", "room_sensor_assist_minimum_on_seconds",
    "room_sensor_assist_minimum_off_seconds",
})


def normalize_cursor(cursor):
    """Accept only a sensor reading and cycle leg, never a caller-owned phase."""
    if cursor is None:
        return None
    if not isinstance(cursor, dict) or set(cursor) != {"room_temperature", "leg"}:
        raise ValueError("An example cursor requires only room_temperature and leg")
    room = cursor["room_temperature"]
    try:
        finite = type(room) in (int, float) and math.isfinite(room)
    except (OverflowError, TypeError, ValueError):
        finite = False
    if not finite:
        raise ValueError("The example cursor room reading must be a finite number")
    if cursor["leg"] not in ("outbound", "return"):
        raise ValueError("The example cursor leg must be outbound or return")
    return {"room_temperature": float(room), "leg": cursor["leg"]}


def effective_delay(values):
    """The existing scheduler batches at the smallest configured candidate delay."""
    return min(values) if values else 0


def delay_example(configured, other_delays):
    effective = effective_delay([configured, *other_delays])
    events = []
    due = None
    latest = None
    for time, reading in ((0.0, 0), (.25, 1), (.5, 2)):
        if due is not None and due <= time:
            events.append({"time": due, "type": "recalculation", "reading": latest})
            due = None
        latest = reading
        events.append({"time": time, "type": "reading", "reading": reading})
        if effective == 0:
            events.append({"time": time, "type": "recalculation", "reading": latest})
        elif due is None:
            due = time + effective
    if due is not None:
        events.append({"time": due, "type": "recalculation", "reading": latest})
    return {"configured": configured, "effective": effective,
            "other_zone_limited": effective < configured, "events": events}


def equipment_shutdown_timing_example(config, mode, *, supports_off=True):
    """Explain two mode protections on a deterministic, explicitly separate clock.

    Temperature-path frames have no elapsed duration. These samples therefore
    describe a different illustrative cycle, never delivery or live deadlines.
    """
    minimum_on = config.get("room_sensor_assist_minimum_on_seconds", 0)
    minimum_off = config.get("room_sensor_assist_minimum_off_seconds", 0)
    result = {"minimum_on_seconds": minimum_on, "minimum_off_seconds": minimum_off,
              "events": []}
    if not config.get("room_sensor_assist_shutdown_enabled") or mode not in ("heat", "cool") or not supports_off:
        return result

    def event(time, status, demand, requested, pending=0):
        return {"time": time, "status": status, "thermal_demand": demand,
                "requested_hvac_mode": requested, "pending_seconds": pending}

    withdrawal = min(1.0, minimum_on / 2) if minimum_on else 1.0
    off = max(withdrawal, minimum_on)
    renewed = off + (min(1.0, minimum_off / 2) if minimum_off else 1.0)
    restart = max(renewed, off + minimum_off)
    events = [event(0, "requesting", True, mode)]
    if off > withdrawal:
        events.append(event(withdrawal, "minimum_on", False, mode, off - withdrawal))
    events.append(event(off, "off", False, "off"))
    if restart > renewed:
        events.append(event(renewed, "minimum_off", True, "off", restart - renewed))
    events.append(event(restart, "requesting", True, mode))
    result["events"] = events
    return result


def example_path(context, current, trial, cursor=None):
    target = context["temperature"] if context["reference"] is None else context[
        "target_temp_low" if context["reference"] == "low" else "target_temp_high"]
    points = {target}
    for config in (current, trial):
        band = config["room_sensor_assist_deadband"]
        policy = braking_policy(config, context["hvac_mode"], target, context["step"])
        points.update((target - band, target + band))
        points.update(value for value in (policy["stop_temperature"], policy["resume_temperature"]) if value is not None)
    expanded = {round(point + delta, 6) for point in points for delta in (-.05, 0, .05)}
    ordered = [round(min(points) - 1, 6), *sorted(expanded), round(max(points) + 1, 6)]
    if cursor is not None:
        # A paused sensor reading can fall outside the newly narrowed band's
        # path. Include it unchanged rather than selecting a nearby new index.
        ordered = sorted(set(ordered) | {cursor["room_temperature"]})
    if context["hvac_mode"] == "cool":
        ordered.reverse()
    return_tip = cursor is not None and cursor["leg"] == "return" and cursor["room_temperature"] == ordered[-1]
    returning = ordered if return_tip else ordered[:-1]
    readings = ordered + list(reversed(returning))
    # The two configurations contribute at most five threshold temperatures;
    # one anchor adds at most two frames. Never truncate away a requested leg.
    if len(readings) > 64:
        raise ValueError("The example path exceeds its 64-frame limit")
    return readings


def evaluate_sequence(context, config, readings):
    mode, step = context["hvac_mode"], context["step"]
    minimum, maximum = context["minimum"], context["maximum"]
    reference = context["reference"]
    nominal = context["temperature"] if reference is None else context[
        "target_temp_low" if reference == "low" else "target_temp_high"]
    climate = context["climate_temperature"]
    key = "temperature" if reference is None else "target_temp_low" if reference == "low" else "target_temp_high"
    projector = (TargetLimit.prepare(mode, nominal, key, minimum, maximum, step)
                 if config["room_sensor_assist_target_limit_enabled"] else None)
    retained = None
    previous_demand = None
    frames = []
    tip = readings.index(max(readings) if mode == "heat" else min(readings)) if readings else -1
    policy = braking_policy(config, mode, nominal, step)
    for index, room in enumerate(readings):
        phase, phase_target, low, high, _ = fixed_phase(config, nominal, room, mode, step, retained)
        scalar = scalar_target(config, mode, nominal, room, climate,
            min_temperature=minimum, max_temperature=maximum, temperature_step=step,
            hysteresis_phase=phase, hysteresis_target=phase_target,
            deadband_low=low, deadband_high=high)
        retained = phase
        demand = ((phase == ("towards_upper" if mode == "heat" else "towards_lower"))
                  if phase is not None else (room < nominal if mode == "heat" else room > nominal))
        stage = ("request" if previous_demand is None and demand else
                 "resume" if previous_demand is False and demand else
                 "withdrawal" if previous_demand is True and not demand else "continuity")
        previous_demand = demand
        frame = {**asdict(scalar), "index": index, "stage": stage,
                 "leg": "outbound" if index <= tip else "return",
                 "room_temperature": room, "climate_temperature": climate,
                 "direction": mode, "demand": demand, "phase": phase,
                 "thresholds": {"target": nominal,
                     "start_temperature": policy["resume_temperature"] if policy["resume_temperature"] is not None else nominal,
                     "stop_temperature": policy["stop_temperature"] if policy["stop_temperature"] is not None else nominal}}
        if config.get("room_sensor_assist_shutdown_enabled"):
            applicable = (mode in ("heat", "cool") and config["room_sensor_assist_deadband"] > 0
                          and context.get("shutdown_supported", True))
            frame["equipment_shutdown"] = {
                "enabled": True, "applicable": applicable,
                "reason": (None if applicable else "zero_deadband" if config["room_sensor_assist_deadband"] <= 0
                           else "unsupported_off" if not context.get("shutdown_supported", True) else "unsupported_mode"),
                "status": ("requesting" if demand else "off") if applicable else "inactive",
                "thermal_demand": demand if applicable else None,
                "requested_hvac_mode": (mode if demand else "off") if applicable else None,
                "observed_hvac_mode": None, "pending_until": None, "illustrative": True,
            }
        if reference is None:
            frame["target_temperature"] = nominal
            target = {"temperature": scalar.applied_temperature}
        else:
            pair_low, pair_high = context["target_temp_low"], context["target_temp_high"]
            lower_shift = math.ceil((minimum - pair_low) / step - .000001) * step
            upper_shift = math.floor((maximum - pair_high) / step + .000001) * step
            result = compose_range(config, pair_low, pair_high, climate,
                scalar.requested_temperature - nominal, assist_delta=scalar.assist_delta,
                minimum=minimum, maximum=maximum, step=step,
                lower_shift=lower_shift, upper_shift=upper_shift, scalar_result=scalar,
                direction=mode, reference=reference)
            frame.update(asdict(result))
            frame.pop("scalar_result", None)
            frame.pop("applied_temperature", None)
            frame.update(target_temp_low=pair_low, target_temp_high=pair_high,
                requested_target_temp_low=result.requested_low, requested_target_temp_high=result.requested_high,
                applied_target_temp_low=result.applied_low, applied_target_temp_high=result.applied_high,
                reference_setpoint={"boundary": reference, "calculated_temperature": scalar.calculated_temperature,
                    "requested_temperature": scalar.requested_temperature,
                    "applied_temperature": result.applied_low if reference == "low" else result.applied_high,
                    "scheduled_target_guard": scalar.scheduled_target_guard})
            target = {"target_temp_low": result.applied_low, "target_temp_high": result.applied_high}
        # Execution's climate adapter normalizes the scalar controller's display
        # precision before group preflight/services. Expose that deliverable
        # target, retaining the raw calculated/requested stages above.
        target = {key: snap_temperature_to_step(value, minimum, maximum, step)
                  if step else round(max(minimum, min(maximum, value)), 6)
                  for key, value in target.items()}
        before = target
        if projector is not None:
            before = projector.project(target, enforce_boundary=False)
            target, _, _ = project_target_limit(projector, before, None)
        active = target != before
        frame["target_limit"] = {"enabled": projector is not None, "applicable": True,
            "active": active, "reason": "target_limit" if active else "within_limit" if projector else "disabled",
            "direction": mode, "boundary": projector.boundary if projector else None,
            "requested_target": before, "applied_target": target, "absorbed_extra": 0.0}
        if reference is None:
            frame["applied_temperature"] = target["temperature"]
            frame["applied_offset"] = round(target["temperature"] - climate, 3)
        else:
            frame.update(applied_target_temp_low=target["target_temp_low"],
                applied_target_temp_high=target["target_temp_high"],
                range_shift=round(target["target_temp_low"] - context["target_temp_low"], 6))
            frame["reference_setpoint"]["applied_temperature"] = target[key]
        frames.append(frame)
    return frames
