import { ACTION_SET_TEMPERATURE } from "../constants";
import type {
  EverydayTimelineLabels, EverydayTimelineTemperatureColors, EverydayTimelineTemperatureRange,
  EverydayTimelineTemperatureUnit, ScheduleBlock,
} from "../types";
import { validClimateCardActionColor } from "./climate-card-menu";
import { convertAbsoluteTemperature, isFahrenheit } from "./temperature-units";
import type { ReadonlyTimelineBlock } from "./timeline";

type Span = Pick<ReadonlyTimelineBlock, "startMinute" | "endMinute" | "left" | "width">;

/** Leave labels and tap targets only on the visible parts of today's schedule. */
export function everydayScheduleSpans(block: Span, active?: Span): Span[] {
  if (!active || active.endMinute <= block.startMinute || active.startMinute >= block.endMinute) return [block];
  const spans: Span[] = [];
  const add = (startMinute: number, endMinute: number) => {
    if (endMinute > startMinute) spans.push({
      startMinute, endMinute, left: startMinute / 1440 * 100, width: (endMinute - startMinute) / 1440 * 100,
    });
  };
  add(block.startMinute, active.startMinute);
  add(active.endMinute, block.endMinute);
  return spans;
}

export const MAX_EVERYDAY_TIMELINE_RANGES = 12;
export const DEFAULT_EVERYDAY_TIMELINE_COLOR = "#2d7dd2";

export function everydayTimelineLabels(value: unknown): EverydayTimelineLabels {
  return value === "temperature" || value === "mode" ? value : "both";
}

export function everydayTimelineTemperatureUnit(unit?: string): EverydayTimelineTemperatureUnit {
  return isFahrenheit(unit) ? "°F" : "°C";
}

export function everydayTimelineTemperatureColors(
  config: EverydayTimelineTemperatureColors | undefined,
): EverydayTimelineTemperatureColors | undefined {
  if (!config || typeof config.enabled !== "boolean" || (config.unit !== "°C" && config.unit !== "°F")
    || !Array.isArray(config.ranges) || !config.ranges.length || config.ranges.length > MAX_EVERYDAY_TIMELINE_RANGES) return;

  const ranges: EverydayTimelineTemperatureRange[] = [];
  let lower = -Infinity;
  for (const [index, range] of config.ranges.entries()) {
    const color = validClimateCardActionColor(range?.color);
    if (!range || !color) return;
    const { max } = range;
    if (index === config.ranges.length - 1) {
      if (max !== null) return;
    } else {
      if (typeof max !== "number" || !Number.isFinite(max) || max <= lower) return;
      lower = max;
    }
    ranges.push({ max, color });
  }
  return { enabled: config.enabled, unit: config.unit, ranges };
}

export function everydayTimelineSetpoint(block: ScheduleBlock): [number, number?] | undefined {
  if ((block.action && block.action !== ACTION_SET_TEMPERATURE) || block.hvac_mode === "off") return;
  if (typeof block.temperature === "number" && Number.isFinite(block.temperature)) return [block.temperature];
  if (typeof block.target_temp_low === "number" && Number.isFinite(block.target_temp_low)
    && typeof block.target_temp_high === "number" && Number.isFinite(block.target_temp_high)
    && block.target_temp_low <= block.target_temp_high) return [block.target_temp_low, block.target_temp_high];
}

export function everydayTimelineRangeIndex(ranges: readonly EverydayTimelineTemperatureRange[], value: number): number {
  return ranges.findIndex(({ max }) => max === null || value <= max);
}

export function everydayTimelineSetpointColor(
  setpoint: [number, number?] | undefined,
  scheduleUnit: string,
  colors: EverydayTimelineTemperatureColors | undefined,
): string | undefined {
  if (!colors?.enabled || !setpoint) return;
  const targetInBandUnit = (value: number) => scheduleUnit === colors.unit
    ? value : Number(convertAbsoluteTemperature(value, scheduleUnit, colors.unit).toPrecision(14));
  const first = everydayTimelineRangeIndex(colors.ranges, targetInBandUnit(setpoint[0]));
  const last = setpoint[1] === undefined ? first : everydayTimelineRangeIndex(colors.ranges, targetInBandUnit(setpoint[1]));
  return first === last ? colors.ranges[first]?.color : undefined;
}

export function everydayTimelineMergedRange(
  ranges: readonly EverydayTimelineTemperatureRange[],
  index: number,
): { first: number; range: EverydayTimelineTemperatureRange } {
  const first = Math.max(0, index - 1);
  return {
    first,
    range: { max: ranges[first + 1].max, color: ranges[index === 0 ? 1 : first].color },
  };
}
