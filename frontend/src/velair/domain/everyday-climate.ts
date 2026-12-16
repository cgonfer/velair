import { climateCardAvailabilitySignature, numericEntityState } from "./climate-card";
import type {
  EverydayQuickBoostSettings, EverydayTemperatureButtons, EverydayThermostatTransition, HomeAssistant, ScheduleResponse, VelairCardConfig,
} from "../types";

export type EverydayDurationUnit = "hours" | "minutes";
export type EverydayQuickBoostDuration = Record<EverydayDurationUnit, string>;

export const MAX_DURATION_MINUTES = 10080;

export function everydayTemperatureButtons(config: VelairCardConfig): EverydayTemperatureButtons {
  const behavior = config.everyday_temperature_buttons;
  if (behavior === "policy" || behavior === "boost" || behavior === "quick-boost") return behavior;
  return config.everyday_boost_from_temperature_buttons === true ? "boost" : "policy";
}

export function everydayQuickBoostSettings(config: VelairCardConfig): EverydayQuickBoostSettings {
  const settings = config.everyday_quick_boost;
  const read = (value: number | undefined, minimum: number, fallback: number) =>
    value !== undefined && Number.isInteger(value) && value >= minimum && value <= MAX_DURATION_MINUTES ? value : fallback;
  const max = read(settings?.max_minutes, 0, 240);
  return {
    min_minutes: Math.min(read(settings?.min_minutes, 0, 0), max),
    max_minutes: max,
    step_minutes: read(settings?.step_minutes, 1, 10),
  };
}

export function everydayQuickBoostMinutes({ hours, minutes }: EverydayQuickBoostDuration): number | undefined {
  if (!/^\d{1,3}$/.test(hours) || !/^\d{1,2}$/.test(minutes) || Number(minutes) > 59) return undefined;
  return Number(hours) * 60 + Number(minutes);
}

export function everydayQuickBoostDuration(minutes: number): EverydayQuickBoostDuration {
  return { hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60) };
}

export function everydayModeChangesEnabled(config: VelairCardConfig): boolean {
  return config.everyday_mode_control !== "show";
}

export function everydayExcludedHvacModes(config: VelairCardConfig, controlUnit: string): readonly string[] {
  const excluded = config.everyday_excluded_hvac_modes?.[controlUnit];
  return Array.isArray(excluded) ? excluded : [];
}

export function everydayHasModeRestrictions(config: VelairCardConfig, controlUnits: readonly string[]): boolean {
  return !everydayModeChangesEnabled(config) || controlUnits.some(unit => everydayExcludedHvacModes(config, unit).length > 0);
}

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

export function everydayWindowIndicatorsEnabled(config: VelairCardConfig): boolean {
  return config.everyday_show_open_windows === true || config.everyday_show_closed_windows === true;
}

export function everydayWindowEntities(config: VelairCardConfig, thermostatId: string): string[] {
  const configured = config.everyday_window_entities?.[thermostatId];
  return Array.isArray(configured)
    ? [...new Set(configured.filter(id => typeof id === "string" && /^binary_sensor\.[a-z0-9_]+$/.test(id)))]
    : [];
}

export function everydayComfortHumidity(data: ScheduleResponse | undefined, entityId: string) {
  const assessment = data?.comfort?.[entityId];
  const humidity = assessment?.humidity;
  return assessment?.enabled && humidity?.availability !== "not_monitored" ? humidity : undefined;
}

export function everydayHumidityReading(
  config: VelairCardConfig, data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, entityId: string,
): number | null | undefined {
  const manual = everydayHumidityEntity(config, entityId);
  if (manual) return numericEntityState(hass, manual);

  const comfort = everydayComfortHumidity(data, entityId);
  if (comfort) return comfort.availability === "current" ? comfort.value : undefined;

  const state = hass?.states?.[entityId];
  return climateCardAvailabilitySignature(state) === "available" ? state?.attributes?.current_humidity : undefined;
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
