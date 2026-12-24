import { WEEKDAYS } from "../constants";
import type { PlannedReturnConfig, PlannedReturnStatus, PlannedReturnTarget, ScheduleResponse } from "../types";
import type { TranslationKey } from "../translations";

export type PlannedReturnDraft = Omit<PlannedReturnConfig, "away_mode_id" | "destination_mode_id"> & {
  away_target: PlannedReturnTarget;
  destination_target: PlannedReturnTarget;
};

/** Typed references take precedence; old Mode IDs only support older backends. */
export function plannedReturnTarget(target?: PlannedReturnTarget | null, modeId?: string | null): PlannedReturnTarget | undefined {
  return target ?? (modeId ? modeId === "default" ? { kind: "default" } : { kind: "mode", id: modeId } : undefined);
}

/** Diagnostic event fields are untyped and may come from an older backend. */
export function plannedReturnTargetValue(value: unknown): PlannedReturnTarget | undefined {
  if (!value || typeof value !== "object" || !("kind" in value)) return undefined;
  if (value.kind === "default" || value.kind === "previous") return { kind: value.kind };
  if ((value.kind === "mode" || value.kind === "profile") && "id" in value && typeof value.id === "string" && value.id) {
    return { kind: value.kind, id: value.id };
  }
  return undefined;
}

export function plannedReturnTargetKey(target?: PlannedReturnTarget): string {
  if (!target) return "";
  return "id" in target ? `${target.kind}:${target.id}` : target.kind;
}

export function plannedReturnTargetFromKey(value: string): PlannedReturnTarget {
  if (value === "default" || value === "previous") return { kind: value };
  const separator = value.indexOf(":");
  const kind = value.slice(0, separator);
  if ((kind !== "mode" && kind !== "profile") || !value.slice(separator + 1)) throw new Error("Invalid return selection");
  return { kind, id: value.slice(separator + 1) };
}

export function plannedReturnTargetPresentation(
  target: PlannedReturnTarget | undefined,
  data: Pick<ScheduleResponse, "modes" | "profiles"> | undefined,
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
): { label: string; icon: string } {
  if (!target) return { label: "", icon: "mdi:calendar-clock-outline" };
  if (target.kind === "default") return { label: t("modeDefault"), icon: "mdi:calendar-clock-outline" };
  if (target.kind === "previous") return { label: t("plannedReturnPreviousSetup"), icon: "mdi:history" };
  const item = target.kind === "mode" ? data?.modes?.find(mode => mode.key === target.id)
    : data?.profiles?.find(profile => profile.key === target.id);
  return {
    label: `${t(target.kind === "mode" ? "plannedReturnModeKind" : "plannedReturnProfileKind")}: ${item?.name ?? target.id}`,
    icon: item && "icon" in item && typeof item.icon === "string" && item.icon
      ? item.icon : target.kind === "mode" ? "mdi:format-list-bulleted" : "mdi:account-outline",
  };
}

type LegacyPlannedReturnConfig = Omit<PlannedReturnConfig, "occupancy_entity_ids"> & { occupancy_entity_id: string | null };
export function plannedReturnDraft(config?: PlannedReturnConfig | LegacyPlannedReturnConfig): PlannedReturnDraft {
  return {
    enabled: config?.enabled ?? false,
    occupancy_entity_ids: config && "occupancy_entity_ids" in config
      ? [...config.occupancy_entity_ids]
      : config?.occupancy_entity_id ? [config.occupancy_entity_id] : [],
    away_target: { ...(plannedReturnTarget(config?.away_target, config?.away_mode_id) ?? { kind: "default" }) },
    destination_target: { ...(plannedReturnTarget(config?.destination_target, config?.destination_mode_id) ?? { kind: "default" }) },
    absence_delay_minutes: config?.absence_delay_minutes ?? 10,
    weekly: Object.fromEntries(WEEKDAYS.map((day) => [day, config?.weekly[day] ?? null])),
  };
}

/** HTML datetime-local values describe the HA wall clock, never the browser clock. */
export function returnWallTime(value: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function returnWallTimeToIso(wallTime: string, timeZone: string, after?: number): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wallTime)) return undefined;
  const nominal = Date.parse(`${wallTime}Z`);
  if (!Number.isFinite(nominal)) return undefined;
  // Read the offset near the requested date, then verify candidates across DST changes.
  const represented = Date.parse(`${returnWallTime(new Date(nominal).toISOString(), timeZone)}Z`);
  const candidate = nominal - (represented - nominal);
  for (let offset = -180; offset <= 180; offset += 15) {
    const iso = new Date(candidate + offset * 60_000).toISOString();
    if (returnWallTime(iso, timeZone) === wallTime && (after === undefined || Date.parse(iso) > after)) return iso;
  }
  return undefined;
}

/** Backend authority wins; fallback only supports older test/preview fixtures. */
export function plannedReturnEpisodeActive(status: PlannedReturnStatus): boolean {
  return status.episode_active ?? (!status.dismissed && ["armed", "confirming_absence", "away", "preparing"].includes(status.state));
}
