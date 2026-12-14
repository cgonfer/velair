import type { EverydayThermostatTransition, VelairCardConfig } from "../types";

export type EverydayDurationUnit = "hours" | "minutes";

const MAX_DURATION_MINUTES = 10080;

export function everydayThermostatLayout(config: Pick<VelairCardConfig, "everyday_thermostat_layout">): "scroll" | "wrap" {
  return config.everyday_thermostat_layout === "wrap" ? "wrap" : "scroll";
}

export function everydayThermostatTransition(value: unknown): EverydayThermostatTransition {
  return value === "instant" || value === "cross-slide" || value === "scale" ? value : "continuous";
}

export function everydayThermostatName(config: VelairCardConfig, entityId: string, single: boolean): string | undefined {
  const name = config.everyday_thermostat_names?.[entityId];
  if (typeof name === "string") return name.trim() || undefined;
  return single && config.climate_name ? config.climate_name : undefined;
}

export function everydayHumidityEntity(config: VelairCardConfig, entityId: string): string | undefined {
  const sensor = config.everyday_humidity_entities?.[entityId];
  return typeof sensor === "string" && sensor.startsWith("sensor.") ? sensor : undefined;
}

/** Preserve whole minutes when displaying or switching the editable duration. */
export function everydayDurationMinutes(value: string, unit: EverydayDurationUnit): number | undefined {
  const text = value.trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return undefined;
  const amount = Number(text);
  const minutes = unit === "hours" ? amount * 60 : amount;
  if (minutes < 1 || minutes > MAX_DURATION_MINUTES || unit === "minutes" && !Number.isInteger(minutes)) return undefined;
  return Math.round(minutes);
}

export function everydayDurationValue(minutes: number, unit: EverydayDurationUnit, language?: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 4, useGrouping: false })
    .format(unit === "minutes" ? minutes : minutes / 60);
}
