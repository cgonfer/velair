"""Read-only explanation of the saved return destination and its preparation."""
from copy import deepcopy
from dataclasses import asdict

from homeassistant.util import dt as dt_util

from .models import normalize_preconditioning_data, preconditioning_delta_for_mode, temperature_target_from_mapping
from .target_format_policy import selected_range_boundary
from .planned_return_targets import target_mode_id


_UNPREPARED = object()


def preparation_status(runtime, now, arrival, target, plans, *, prepared_profiles=_UNPREPARED, prepared_targets=None, prepared_predictions=None, prepared_configs=None, entities=None, prepared_rows=None):
    """Project every managed zone without changing episodes or thermal learning."""
    owner = runtime.scheduler
    if isinstance(target, str):
        target = {"kind": "default"} if target == "default" else {"kind": "mode", "id": target}
    mode_id = target_mode_id(target)
    if prepared_rows is not None:
        selected = owner._data["zones"] if entities is None else entities
        return {"context": "arrival" if arrival is not None else "configuration",
                "return_at": arrival.isoformat() if arrival else None, "target": deepcopy(target), "mode_id": mode_id,
                "zones": [deepcopy(prepared_rows[entity]) for entity in selected if entity in prepared_rows]}
    restore_previous = target["kind"] == "previous"
    if prepared_profiles is _UNPREPARED:
        try:
            profiles = runtime.profiles(target)
        except ValueError:
            profiles = None
    else:
        profiles = prepared_profiles
    context = "arrival" if arrival is not None else "configuration"
    result = {"context": context, "return_at": arrival.isoformat() if arrival else None,
              "target": deepcopy(target), "mode_id": mode_id, "zones": []}
    events = {event.entity_id: event for event in plans}
    selected = owner._data["zones"] if entities is None else entities
    for entity in selected:
        zone = owner._data["zones"].get(entity)
        if zone is None:
            continue
        profile_id, effect = owner._profile_effect_from_profiles(profiles or [], entity)
        source = "paused" if effect["behavior"] == "pause" else (
            "profile" if effect["behavior"] == "schedule" else "default")
        config = prepared_configs[entity] if prepared_configs is not None else normalize_preconditioning_data(zone.get("preconditioning"))
        row = {"entity_id": entity, "profile_id": profile_id, "schedule_source": source,
               "preparation": "adaptive" if config["enabled"] else "arrival_only",
               "state": "configured", "reason": None, "start_at": None}
        result["zones"].append(row)
        if profiles is None and restore_previous:
            row["schedule_source"] = "unavailable"
            _unavailable(row, "previous_selection_unavailable")
        elif not zone["enabled"]:
            _unavailable(row, "zone_disabled")
        elif owner._is_external_execution(entity):
            _unavailable(row, "external_execution")
        elif profiles is None:
            _unavailable(row, "missing_target")
        elif source == "paused":
            _unavailable(row, "profile_paused")
        elif arrival is not None:
            if prepared_targets is None:
                schedule = owner._effective_schedule_from_profiles(profiles, entity)
                target = owner._current_schedule_event_for_schedule(entity, schedule, dt_util.as_local(arrival))
            else:
                target = prepared_targets.get(entity)
            if target is not None:
                row["target_action"] = target.action
                row.update(owner._configuration_resources.preset_context(
                    entity, target.weekday, target.start,
                    profile_id=profile_id if source == "profile" else None))
                target_value = (temperature_target_from_mapping(
                    {key: value for key, value in asdict(target).items() if value is not None})
                    if target.action == "set_temperature" else {})
                if target.action == "set_hvac_mode" and target.hvac_mode:
                    target_value["hvac_mode"] = target.hvac_mode
                if target_value:
                    row["target"] = target_value
            if target is None or target.action != "set_temperature":
                _unavailable(row, "missing_target")
            else:
                block = {"start": target.start, "action": target.action, "temperature_only": target.temperature_only,
                         **temperature_target_from_mapping({key: value for key, value in asdict(target).items() if value is not None})}
                if target.hvac_mode:
                    block["hvac_mode"] = target.hvac_mode
                _arrival_preparation(owner, runtime, entity, zone, config, block,
                                     arrival, now, events.get(entity), runtime.is_preparing(entity), row,
                                     prediction=(prepared_predictions or {}).get(entity))
        if row["preparation"] == "arrival_only" and row["reason"] is None:
            row["reason"] = "preconditioning_disabled"
        if arrival is not None and row["preparation"] != "none":
            reason = _suspension(owner, entity, now)
            if reason:
                row.update(state="suspended", reason=reason)
    return result


def _unavailable(row, reason):
    row.update(preparation="none", state="unavailable", reason=reason)


def _suspension(owner, entity, now):
    if owner._stopped:
        return "scheduler_stopped"
    if owner.mode != "auto" or owner.temperature_migration_blocked:
        return "scheduler_not_auto"
    if owner._is_zone_override_active(entity, now):
        if owner._manual_control_status(entity, now):
            return "manual_adjustment"
        override = owner._data["zones"][entity].get("override") or {}
        return "boost" if override.get("type") == "boost" else "paused"
    return None


def _arrival_preparation(owner, runtime, entity, zone, config, block, arrival,
                         now, event, latched, row, *, prediction=None):
    row["state"] = "pending"
    dependency = getattr(event, "preconditioning_dependency", None)
    if dependency is not None:
        row["preconditioning_dependency"] = deepcopy(dependency)
        if event.target_when is None:
            row.update(preparation="arrival_only", reason=dependency.get("reason"))
            return
    if not config["enabled"]:
        row["reason"] = "preconditioning_disabled"
        return
    if block.get("temperature_only") and owner._current_hvac_mode(entity) == "off":
        row.update(preparation="arrival_only", reason="unsupported_mode")
        return
    temperature = owner._current_temperature(entity)
    mode_getter = getattr(owner._climate_manager, "effective_hvac_mode", None)
    is_range = "target_temp_low" in block
    mode = (mode_getter(entity, block.get("hvac_mode"), ensure_on=not block.get("temperature_only", False), range_target=is_range)
            if callable(mode_getter) else block.get("hvac_mode") or owner._current_hvac_mode(entity))
    reference = selected_range_boundary(zone, mode) if is_range else None
    supported = (mode == "heat_cool" or reference is not None) if is_range else mode in ("heat", "cool", "auto", "heat_cool")
    if is_range and not supported:
        row.update(preparation="arrival_only", reason="range_reference_not_configured" if mode in ("heat", "cool") else "unsupported_range_mode")
        return
    reached = False
    if temperature is not None and supported:
        delta = config["minimum_delta_temperature"]
        if is_range and reference is not None:
            target = block[f"target_temp_{reference}"]
            reached = preconditioning_delta_for_mode(mode, target, temperature) <= delta
        elif is_range:
            reached = (preconditioning_delta_for_mode("heat", block["target_temp_low"], temperature) <= delta
                       and preconditioning_delta_for_mode("cool", block["target_temp_high"], temperature) <= delta)
        elif mode in ("heat", "cool"):
            reached = preconditioning_delta_for_mode(mode, block["temperature"], temperature) <= delta
        else:
            reached = round(abs(temperature - block["temperature"]), 9) <= delta
    # Read the predictor's planned time, never the departure fallback of a latched event.
    if event is not None and (event.preconditioning_diagnostics is not None or dependency is not None):
        start = event.when
    elif prediction is not None:
        start, _diagnostics = prediction
    else:
        start, _diagnostics = owner._preconditioned_event_details(entity, zone, block, arrival)
    if start < arrival:
        row["start_at"] = start.isoformat()
    if reached:
        row["state"] = "reached"
    elif latched or (event is not None and event.when <= now and (runtime.episode or {}).get("state") == "away"
                    and owner._dependency_delivery_allowed(event)):
        row["state"] = "preparing"
    elif start >= arrival:
        row.update(preparation="arrival_only", reason=("missing_temperature" if temperature is None
                   else "unsupported_mode" if not supported else "no_estimate"))

