import type { HassState, HomeAssistant, ScheduleResponse, ScheduleZone, TargetFormatPolicy, ZoneRuntimeStatus } from "../types";
import { controlUnitId, controlUnitState } from "./control-units";
import {
  climateRequiresRangeTarget,
  climateRangeModeCompatible,
  climateSupportedModes,
  climateSupportsSingleTarget,
  entityTemperatureGrid,
} from "./climate";

export type ClimateCardTargetField = "temperature" | "target_temp_low" | "target_temp_high";

type CardControlState = HassState & { physicalLimitsBeforeAlignment?: [number, number] };

/** Keep the displayed member's target, but constrain edits to shared capabilities. */
export function climateCardControlState(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, entityId: string): CardControlState | undefined {
  const member = hass?.states?.[entityId];
  const owner = controlUnitId(data, entityId);
  const zone = data?.zones?.[owner];
  const align = zone?.target_temp_step_alignment === "zero";
  if (!member || (owner === entityId && !align)) return member;
  const shared = controlUnitState(data, hass, owner);
  const attrs = shared?.attributes;
  const minimum = finiteNumber(attrs?.min_temp);
  const maximum = finiteNumber(attrs?.max_temp);
  if (align && minimum !== undefined && maximum !== undefined && minimum < maximum) {
    const unit = data?.temperature_unit ?? hass?.config?.unit_system?.temperature;
    const { limits: [min_temp, max_temp], step } = entityTemperatureGrid(shared, unit, zone);
    return { ...member, physicalLimitsBeforeAlignment: [minimum, maximum],
      attributes: { ...member.attributes, min_temp, max_temp, target_temp_step: step } };
  }
  return { ...member, attributes: { ...member.attributes,
    min_temp: attrs?.min_temp,
    max_temp: attrs?.max_temp,
    target_temp_step: attrs?.target_temp_step,
  } };
}

export const MANUAL_ADJUSTMENT_PAUSE_ID = "velair.manual_adjustment";

export function climateCardKeepsAutomatic(zone?: Pick<ScheduleZone, "external_change_policy">): boolean {
  return (zone?.external_change_policy?.action ?? "keep_automatic") === "keep_automatic";
}

/** An explicit zero feature mask does not permit a native setpoint change. */
export function climateCardNativeTargetState(state?: CardControlState): CardControlState | undefined {
  return state?.state === "off" || state?.attributes?.supported_features === 0 ? undefined : state;
}

type ClimateCardControlOwner = "automatic" | "manual" | "external";
type ClimateCardControlRuntime = Pick<ZoneRuntimeStatus, "state" | "pause_count" | "pause_ids">;

export type ClimateCardTarget =
  | { kind: "single"; temperature: number }
  | { kind: "range"; low: number; high: number };

export function climateCardTarget(state?: HassState, policy?: TargetFormatPolicy): ClimateCardTarget | undefined {
  const attributes = state?.attributes;
  if (!attributes) return undefined;
  const low = finiteNumber(attributes.target_temp_low);
  const high = finiteNumber(attributes.target_temp_high);
  if (climateRequiresRangeTarget(state, undefined, policy)) {
    if (!climateRangeModeCompatible(state, state?.state, policy)) return undefined;
    return low !== undefined && high !== undefined && low <= high
      ? { kind: "range", low, high }
      : undefined;
  }
  if (!climateSupportsSingleTarget(state)) return undefined;
  const temperature = finiteNumber(attributes.temperature);
  return temperature === undefined ? undefined : { kind: "single", temperature };
}

export function climateCardPublishedTemperatureGrid(
  state?: HassState,
  temperatureUnit?: string,
  fallbackStep?: number,
): { minimum: number; maximum: number; step: number } | undefined {
  const minimum = finiteNumber(state?.attributes?.min_temp);
  const maximum = finiteNumber(state?.attributes?.max_temp);
  const step = finiteNumber(fallbackStep)
    ?? finiteNumber(state?.attributes?.target_temp_step)
    ?? homeAssistantDefaultTargetStep(temperatureUnit);
  return minimum !== undefined && maximum !== undefined && step !== undefined
    && minimum < maximum && step > 0
    ? { minimum, maximum, step }
    : undefined;
}

export function climateCardTargetPayload(
  state: CardControlState | undefined,
  field: ClimateCardTargetField,
  direction: -1 | 1,
  temperatureUnit?: string,
  fallbackStep?: number,
  policy?: TargetFormatPolicy,
): Record<string, number> | undefined {
  const target = climateCardTarget(state, policy);
  const grid = climateCardPublishedTemperatureGrid(state, temperatureUnit, fallbackStep);
  if (!target || !grid) return undefined;
  if (target.kind === "single") {
    if (field !== "temperature") return undefined;
    const temperature = nextGridValue(target.temperature, direction, grid);
    return temperature === undefined ? undefined : { temperature };
  }
  if (field === "temperature") return undefined;
  // HA expects both endpoints. A reported pair may still use the previous
  // alignment immediately after the user switches to Zero.
  const physical = state?.physicalLimitsBeforeAlignment;
  const companion = (value: number) => physical && value >= physical[0] && value <= physical[1]
    ? roundTemperature(Math.min(grid.maximum, Math.max(grid.minimum,
        Math.floor(value / grid.step + 0.5 + 1e-9) * grid.step)))
    : value;
  if (field === "target_temp_low") {
    const low = nextGridValue(target.low, direction, grid);
    const high = companion(target.high);
    if (low === undefined || low > high || high > grid.maximum || high < grid.minimum) return undefined;
    return { target_temp_low: low, target_temp_high: high };
  }
  const high = nextGridValue(target.high, direction, grid);
  const low = companion(target.low);
  if (high === undefined || high < low || low < grid.minimum || low > grid.maximum) return undefined;
  return { target_temp_low: low, target_temp_high: high };
}

export function climateCardPublishedHvacModes(state?: HassState): string[] {
  return [...new Set(climateSupportedModes(state))];
}

export function climateCardRuntimeBlocksThermostat(
  owner: ClimateCardControlOwner,
  runtime?: ClimateCardControlRuntime,
): boolean {
  if (!runtime) return false;
  if (runtime.state === "boost" || runtime.state === "stopped") return true;
  if (runtime.state !== "paused") return false;
  return !(owner === "manual"
    && runtime.pause_count === 1
    && runtime.pause_ids?.length === 1
    && runtime.pause_ids[0] === MANUAL_ADJUSTMENT_PAUSE_ID);
}

function nextGridValue(
  value: number,
  direction: -1 | 1,
  grid: { minimum: number; maximum: number; step: number },
): number | undefined {
  const position = (value - grid.minimum) / grid.step;
  const epsilon = 1e-7;
  const index = direction > 0
    ? Math.floor(position + epsilon) + 1
    : Math.ceil(position - epsilon) - 1;
  const next = roundTemperature(grid.minimum + index * grid.step);
  if (next < grid.minimum - epsilon || next > grid.maximum + epsilon) return undefined;
  return Math.min(grid.maximum, Math.max(grid.minimum, next));
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function homeAssistantDefaultTargetStep(temperatureUnit?: string): number | undefined {
  if (!temperatureUnit) return undefined;
  return temperatureUnit.toUpperCase().includes("F") ? 1 : 0.5;
}

function roundTemperature(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
