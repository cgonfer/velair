import type { TranslationKey } from "../translations";
import type { HassState, RoomSensorAssistStatus, ZoneRuntimeStatus } from "../types";

export type OverviewEquipmentIndicator = {
  key: TranslationKey;
  icon: string;
  tone: "rest" | "wait" | "manual" | "neutral";
  detailKey?: TranslationKey;
  pendingUntil?: string;
  resumeTemperature?: number;
  mode?: string;
};

/** Explain reported equipment state without turning scheduler intent into telemetry. */
export function overviewEquipmentIndicator(
  runtime: ZoneRuntimeStatus,
  climate: HassState | undefined,
  assist: RoomSensorAssistStatus | undefined,
  automatic: boolean,
  now: number,
): OverviewEquipmentIndicator | undefined {
  if (!climate?.state || ["unknown", "unavailable"].includes(climate.state)) return undefined;
  const off = climate.state === "off";
  const manual = runtime.control_mode === "manual" || runtime.manual_control?.active === true;
  if (off && manual) return { key: "overviewEquipmentOffManual", icon: "mdi:hand-back-right-outline", tone: "manual", detailKey: "manualAdjustment" };
  const scheduledOff = runtime.state === "scheduled"
    && (runtime.target_action === "turn_off" || runtime.target_hvac_mode === "off");
  if (off && !manual && scheduledOff) return { key: "overviewEquipmentOffSchedule", icon: "mdi:calendar-clock", tone: "neutral" };

  const shutdown = assist?.equipment_shutdown;
  const owned = automatic && !manual && ["scheduled", "preconditioning"].includes(runtime.state)
    && assist?.enabled && assist.configured && ["assisting", "holding"].includes(assist.status)
    && shutdown?.enabled && shutdown.applicable && !scheduledOff;
  if (owned && shutdown) {
    const deadline = shutdown.pending_until ? Date.parse(shutdown.pending_until) : NaN;
    if (Number.isFinite(deadline) && deadline > now
      && ((shutdown.status === "minimum_off" && off) || (shutdown.status === "minimum_on" && !off))) {
      const starting = shutdown.status === "minimum_off";
      return {
        key: starting ? "overviewEquipmentWaitingStart" : "overviewEquipmentWaitingStop",
        icon: starting ? "mdi:timer-sand" : "mdi:clock-outline", tone: "wait",
        detailKey: starting ? "equipmentShutdownMinimumOff" : "equipmentShutdownMinimumOn",
        pendingUntil: shutdown.pending_until!,
      };
    }
    if (off && shutdown.status === "off" && shutdown.thermal_demand === false
      && shutdown.requested_hvac_mode === "off") {
      const intent = assist.control_intent;
      const resume = intent?.active && intent.valid && intent.direction
        ? intent.thresholds?.[intent.direction]?.start_temperature : undefined;
      return {
        key: "overviewEquipmentOffRoomAssist", icon: "mdi:power", tone: "rest",
        detailKey: "overviewEquipmentTargetReached",
        resumeTemperature: typeof resume === "number" && Number.isFinite(resume) ? resume : undefined,
      };
    }
  }
  if (off) return { key: "overviewEquipmentOff", icon: "mdi:power", tone: "neutral", detailKey: "overviewEquipmentUnknownReason" };
  // An on mode without a valid activity report is a request, never proof of operation.
  const action = climate.attributes?.hvac_action;
  if (["heat", "cool"].includes(climate.state)
    && !["heating", "cooling", "drying", "fan", "idle", "off", "preheating", "defrosting"].includes(String(action))) {
    return { key: "overviewEquipmentRequested", mode: climate.state, icon: "mdi:thermometer", tone: "neutral", detailKey: "overviewEquipmentActivityUnknown" };
  }
  return undefined;
}
