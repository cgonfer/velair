import { controlUnitIds } from "./control-units";
import { entityName } from "./entity-name";
import type { HomeAssistant, PreconditioningSettings, ScheduleResponse } from "../types";
import {
  defaultMinimumDelta,
  defaultMinutesPerDegree,
  defaultRoomAssistDeadband,
  defaultRoomAssistDelta,
} from "./temperature-units";

export type OutdoorTemperatureSensorOption = {
  entityId: string;
  label: string;
};

export function temperatureSensorOptions(
  hass: HomeAssistant | undefined,
  selectedEntityId: string,
): OutdoorTemperatureSensorOption[] {
  const temperatureUnit = hass?.config?.unit_system?.temperature;
  const states = hass?.states ?? {};
  const options = Object.entries(states)
    .filter(([entityId, state]) => {
      if (!entityId.startsWith("sensor.")) {
        return false;
      }
      const attributes = state.attributes ?? {};
      return (
        attributes.device_class === "temperature"
        || (temperatureUnit !== undefined && attributes.unit_of_measurement === temperatureUnit)
        || entityId === selectedEntityId
      );
    })
    .map(([entityId, state]) => {
      const name = entityName(hass, entityId);
      const unit = state.attributes?.unit_of_measurement ?? "";
      const reading = numericStateLabel(state.state, unit);
      return {
        entityId,
        label: reading ? `${name} (${reading})` : `${name} (${entityId})`,
      };
    })
    .sort((left, right) => left.label.localeCompare(right.label));

  if (
    selectedEntityId
    && !options.some((option) => option.entityId === selectedEntityId)
  ) {
    options.push({
      entityId: selectedEntityId,
      label: selectedEntityId,
    });
  }

  return options;
}

export function preconditioningSettings(
  value?: Partial<PreconditioningSettings>,
  temperatureUnit?: string,
): PreconditioningSettings {
  const settings: PreconditioningSettings = {
    master_entity_id: value?.master_entity_id ?? null,
    enabled: Boolean(value?.enabled),
    heating_setpoint_offset: Number(value?.heating_setpoint_offset ?? 0),
    cooling_setpoint_offset: Number(value?.cooling_setpoint_offset ?? 0),
    max_lead_minutes: Number(value?.max_lead_minutes ?? 1440),
    minimum_delta_temperature: Number(value?.minimum_delta_temperature ?? defaultMinimumDelta(temperatureUnit)),
    learning_history_size: Number(value?.learning_history_size ?? 120),
    similar_sample_count: Number(value?.similar_sample_count ?? 25),
    comfort_percentile: Number(value?.comfort_percentile ?? 80),
    adaptive_percentile_enabled: value?.adaptive_percentile_enabled ?? true,
    partial_expiry_days: Number(value?.partial_expiry_days ?? 30),
    recency_decay_days: Number(value?.recency_decay_days ?? 30),
    min_start_minutes: Number(value?.min_start_minutes ?? 10),
    fallback_minutes_per_degree: Number(value?.fallback_minutes_per_degree ?? defaultMinutesPerDegree(temperatureUnit)),
    use_outdoor_temperature: value?.use_outdoor_temperature ?? true,
    use_global_outdoor_temperature: value?.use_global_outdoor_temperature ?? false,
    outdoor_temperature_entity_id: value?.outdoor_temperature_entity_id ?? null,
    room_temperature_entity_id: value?.room_temperature_entity_id ?? null,
    room_sensor_assist_enabled: value?.room_sensor_assist_enabled ?? false,
    room_sensor_assist_braking_level: value?.room_sensor_assist_braking_level ?? "default",
    room_sensor_assist_high_braking_steps: value?.room_sensor_assist_high_braking_steps ?? 2,
    room_sensor_assist_deadband: Number(
      value?.room_sensor_assist_deadband
      ?? value?.minimum_delta_temperature
      ?? defaultRoomAssistDeadband(temperatureUnit),
    ),
    room_sensor_assist_max_delta: Number(value?.room_sensor_assist_max_delta ?? defaultRoomAssistDelta(temperatureUnit)),
    room_sensor_assist_minimum_margin: Number(value?.room_sensor_assist_minimum_margin ?? 0),
    room_sensor_assist_withdrawal_margin: value?.room_sensor_assist_withdrawal_margin == null
      ? null : Number(value.room_sensor_assist_withdrawal_margin),
    room_sensor_assist_target_limit_enabled: Boolean(value?.room_sensor_assist_target_limit_enabled ?? false),
    room_sensor_assist_shutdown_enabled: Boolean(value?.room_sensor_assist_shutdown_enabled ?? false),
    room_sensor_assist_minimum_on_seconds: Number(value?.room_sensor_assist_minimum_on_seconds ?? 0),
    room_sensor_assist_minimum_off_seconds: Number(value?.room_sensor_assist_minimum_off_seconds ?? 0),
    room_sensor_assist_debounce_seconds: Number(
      value?.room_sensor_assist_debounce_seconds ?? 20,
    ),
  };
  if (value?.room_sensor_schedule) settings.room_sensor_schedule = value.room_sensor_schedule;
  return settings;
}

/** Offer only local, managed roots; the backend validates the complete graph. */
export function preconditioningMasterCandidates(data: ScheduleResponse | undefined, entityId: string): string[] {
  if (!data || Object.values(data.zones).some(zone => zone.preconditioning?.master_entity_id === entityId)) return [];
  return controlUnitIds(data).filter(candidate => candidate !== entityId
    && data.zones[candidate] && !data.zones[candidate].execution
    && !data.zones[candidate].preconditioning?.master_entity_id);
}

function numericStateLabel(value: string | undefined, unit: string) {
  if (
    value === undefined
    || value === "unknown"
    || value === "unavailable"
    || Number.isNaN(Number(value))
  ) {
    return "";
  }
  return `${value}${unit ? ` ${unit}` : ""}`;
}

/** Offsets use a zero-anchored delta grid, independently of the absolute target minimum. */
export function preconditioningOffsetBounds(step: number, maximum: number): { step: number; maximum: number } {
  const effectiveStep = Number.isFinite(step) && step > 0 ? step : 1;
  return { step: effectiveStep, maximum: Number((Math.floor((maximum + 1e-9) / effectiveStep) * effectiveStep).toFixed(8)) };
}
