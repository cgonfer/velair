import { controlUnitId, controlUnitZone, controlUnitState, controlUnitIds } from "../domain/control-units";
import { modeClassName } from "../domain/climate";
import { effectiveClimateSchedule } from "../domain/climate-profiles";
import { isActiveBoostOverride, isActivePauseOverride, pauseBehaviorKey } from "../domain/overrides";
import { dateMs, nextEventForZone, weekdayForDate } from "../domain/schedule-events";
import type { EffectiveNextEvent, HomeAssistant, ScheduleEvent, ScheduleResponse, ScheduleZone } from "../types";

type OverviewDataHost = {
  readonly hass?: HomeAssistant;
  _data?: ScheduleResponse;
  _formatDateTime(value: string): string;
  _formatRemaining(valueMs: number): string;
  _formatTemperature(value: number, entityId?: string): string;
  _hvacActionLabel(action: string): string;
  _modeLabel(mode: string): string;
  _orderedZoneIds(entityIds: string[]): string[];
  _t(key: string): string;
};

export type ClimateHvacAction =
  | "heating"
  | "cooling"
  | "drying"
  | "fan"
  | "idle"
  | "off"
  | "preheating"
  | "defrosting";

const CLIMATE_HVAC_ACTIONS = new Set<ClimateHvacAction>([
  "heating",
  "cooling",
  "drying",
  "fan",
  "idle",
  "off",
  "preheating",
  "defrosting",
]);

export function asOverviewDataHost(host: unknown): OverviewDataHost {
  return host as OverviewDataHost;
}

export function activeOverrideForEntity(
  host: OverviewDataHost,
  entityId: string,
  zone?: ScheduleZone,
): Record<string, unknown> | undefined {
  const override = zone?.override ?? host._data?.active_overrides?.[controlUnitId(host._data, entityId)];
  return isActiveBoostOverride(override) ? override : undefined;
}

export function activeOverrideEntityIds(host: OverviewDataHost): string[] {
  if (!host._data) {
    return [];
  }

  return host._orderedZoneIds(controlUnitIds(host._data)).filter((entityId: string) => {
    const zone = controlUnitZone(host._data, entityId);
    return Boolean(activeOverrideForEntity(host, entityId, zone));
  });
}

export function activePauseOverrideForEntity(
  _host: OverviewDataHost,
  _entityId: string,
  zone?: ScheduleZone,
): Record<string, unknown> | undefined {
  zone ??= controlUnitZone(_host._data, _entityId);
  if (!isActivePauseOverride(zone?.override)) return undefined;
  return { ...(zone?.override ?? {}), pause_count: zone?.pauses?.length ?? 1 };
}

export function boostDetailText(
  host: OverviewDataHost,
  entityId: string,
  override: Record<string, unknown>,
  formatTemperature: (value: number, entityId?: string) => string = (value, id) => host._formatTemperature(value, id),
): string {
  const temperature = Number(override.temperature);
  const low = Number(override.target_temp_low);
  const high = Number(override.target_temp_high);
  const untilMs = dateMs(override.until);
  const hvacMode = typeof override.hvac_mode === "string" ? override.hvac_mode : "";
  const parts: string[] = [];

  if (Number.isFinite(temperature)) {
    parts.push(formatTemperature(temperature, entityId));
  } else if (Number.isFinite(low) && Number.isFinite(high)) {
    const formattedLow = formatTemperature(low, entityId).replace(/\s+[^\s]+$/, "");
    parts.push(`${formattedLow}–${formatTemperature(high, entityId)}`);
  }
  if (hvacMode) {
    parts.push(host._modeLabel(hvacMode));
  }
  if (untilMs) {
    parts.push(`${host._t("boostUntil")}: ${host._formatRemaining(Math.max(0, untilMs - Date.now()))}`);
  }

  return parts.join(" - ") || host._t("boostActive");
}

export function pauseDetailText(host: OverviewDataHost, override: Record<string, unknown>): string {
  const startedMs = dateMs(override.started_at);
  const untilMs = dateMs(override.until);
  const parts: string[] = [];
  const behavior = pauseBehaviorKey(override);
  if (behavior) parts.push(host._t(behavior));
  const count = Number(override.pause_count);
  if (Number.isFinite(count) && count > 1) {
    parts.push(`${host._t("pauseReasons")}: ${count}`);
  }

  if (startedMs) {
    parts.push(`${host._t("pauseFrom")}: ${host._formatDateTime(new Date(startedMs).toISOString())}`);
  }

  if (untilMs) {
    parts.push(`${host._t("pauseTo")}: ${host._formatDateTime(new Date(untilMs).toISOString())}`);
    parts.push(`${host._t("pauseRemaining")}: ${host._formatRemaining(Math.max(0, untilMs - Date.now()))}`);
    return parts.join(" - ");
  }

  parts.push(host._t("pauseIndefinite"));
  return parts.join(" - ");
}

export function overviewNextEvents(host: OverviewDataHost): ScheduleEvent[] {
  if (!host._data) {
    return [];
  }

  if (host._data.next_events.length) {
    return host._data.next_events;
  }

  const calculatedEvents = host._orderedZoneIds(controlUnitIds(host._data))
    .map((entityId: string) => nextEventForEntity(host, entityId, controlUnitZone(host._data, entityId)))
    .filter((event: ScheduleEvent | undefined): event is ScheduleEvent => Boolean(event))
    .sort((first: ScheduleEvent, second: ScheduleEvent) =>
      new Date(first.when).getTime() - new Date(second.when).getTime());

  return calculatedEvents.length ? calculatedEvents : host._data.next_events;
}

/** A present backend projection, including an empty list, is authoritative. */
export function overviewEffectiveNextEvents(host: OverviewDataHost): EffectiveNextEvent[] {
  if (host._data?.next_effective_events !== undefined) return host._data.next_effective_events;
  return overviewNextEvents(host).map(event => ({ entity_id: event.entity_id, source: "weekly_schedule", phase: "scheduled", when: event.when, event, weekly_event: event }));
}

export function nextEventForEntity(
  host: OverviewDataHost,
  entityId: string,
  zone?: ScheduleZone,
): ScheduleEvent | undefined {
  const schedule = effectiveClimateSchedule(host._data, entityId);
  if (!zone || !schedule) {
    return undefined;
  }
  return nextEventForZone(
    entityId,
    { ...zone, schedule },
    activeOverrideForEntity(host, entityId, zone),
  );
}

export function todayWeekday(hass?: HomeAssistant, value = new Date()): string {
  const timeZone = hass?.config?.time_zone;
  if (timeZone) {
    try {
      const weekday = new Intl.DateTimeFormat("en-US", {
        timeZone,
        weekday: "long",
      }).format(value).toLowerCase();
      if (["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].includes(weekday)) {
        return weekday;
      }
    } catch {
      // Fall back to the browser calendar when Home Assistant reports an invalid zone.
    }
  }
  return weekdayForDate(value);
}

export function currentTemperature(host: OverviewDataHost, entityId: string): string | undefined {
  const attributes = controlUnitState(host._data, host.hass, entityId)?.attributes;
  const currentTemperatureValue = attributes?.current_temperature ?? attributes?.temperature;
  if (typeof currentTemperatureValue !== "number") {
    return undefined;
  }

  return host._formatTemperature(currentTemperatureValue, entityId);
}

export function climateHvacAction(
  host: OverviewDataHost,
  entityId: string,
): ClimateHvacAction | undefined {
  const action = controlUnitState(host._data, host.hass, entityId)?.attributes?.hvac_action;
  return typeof action === "string" && CLIMATE_HVAC_ACTIONS.has(action as ClimateHvacAction)
    ? action as ClimateHvacAction
    : undefined;
}

export function climateMode(host: OverviewDataHost, entityId: string): string | undefined {
  const state = controlUnitState(host._data, host.hass, entityId);
  const mode = state?.state;
  if (!mode || mode === "unknown" || mode === "unavailable") {
    return undefined;
  }

  const action = state.attributes?.hvac_action;
  if (action && action !== mode && action !== "idle") {
    return `${host._modeLabel(mode)} - ${host._hvacActionLabel(action)}`;
  }

  return host._modeLabel(mode);
}

export function climateModeClass(host: OverviewDataHost, entityId: string): string {
  const mode = controlUnitState(host._data, host.hass, entityId)?.state;
  return mode ? `mode-${modeClassName(mode)}` : "";
}
