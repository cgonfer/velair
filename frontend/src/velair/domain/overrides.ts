import type { ScheduleResponse } from "../types";
import { MANUAL_ADJUSTMENT_PAUSE_ID } from "./climate-card-controls";
import { activeClimateProfileZoneEffect } from "./climate-profiles";
import { controlUnitZone } from "./control-units";
import { dateMs } from "./schedule-events";

export function isActiveBoostOverride(
  override: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): override is Record<string, unknown> {
  if (!override || override.type !== "boost") {
    return false;
  }

  const temperature = Number(override.temperature);
  const low = Number(override.target_temp_low);
  const high = Number(override.target_temp_high);
  const untilMs = dateMs(override.until);
  const hasTarget = Number.isFinite(temperature)
    || (Number.isFinite(low) && Number.isFinite(high) && low <= high);
  return hasTarget && Boolean(untilMs && untilMs > nowMs);
}

export function isActivePauseOverride(
  override: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): override is Record<string, unknown> {
  if (!override || override.type !== "pause") {
    return false;
  }

  const untilMs = dateMs(override.until);
  if (Object.prototype.hasOwnProperty.call(override, "until") && untilMs === undefined) {
    return false;
  }
  return untilMs === undefined || untilMs > nowMs;
}

/** The backend already combines simultaneous reasons into one effective action. */
export function pauseBehaviorKey(pause: { action?: unknown; pause_id?: unknown }) {
  if (pause.pause_id === MANUAL_ADJUSTMENT_PAUSE_ID) return undefined;
  switch (pause.action) {
    case "turn_off": return "zonePauseKeepOffStatus";
    case "turn_off_once": return "zonePauseExternalAllowed";
    case "none": return "zonePauseUnchanged";
    default: return undefined;
  }
}

export function activePauseBehaviorKey(data: ScheduleResponse | undefined, entityId: string) {
  const zone = controlUnitZone(data, entityId);
  if (!zone || zone.execution?.type === "external") return undefined;
  if (isActivePauseOverride(zone.override)) return pauseBehaviorKey(zone.override);
  if (data?.global?.mode !== "auto") return undefined;
  const profile = activeClimateProfileZoneEffect(data, entityId)?.zone;
  return profile?.behavior === "pause" ? pauseBehaviorKey(profile) : undefined;
}
