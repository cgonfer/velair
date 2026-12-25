import type { EquipmentShutdownStatus, RoomAssistPreviewField } from "../types";
import type { TranslationKey } from "../translations";

export const EQUIPMENT_SHUTDOWN_TIME_FIELDS = ["room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds"] as const;
export function isEquipmentShutdownTime(field: RoomAssistPreviewField): boolean {
  return EQUIPMENT_SHUTDOWN_TIME_FIELDS.some(value => value === field);
}
export function equipmentShutdownSecondsValid(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 86400;
}
export function equipmentShutdownStatusKey(status: EquipmentShutdownStatus): TranslationKey {
  if (status.status === "fallback") return "equipmentShutdownFallback";
  if (status.status === "delivery_failed") return "equipmentShutdownDeliveryFailed";
  if (!status.applicable) return "equipmentShutdownInactive";
  const keys: Record<string, TranslationKey> = {
    requesting: "equipmentShutdownRequesting", minimum_on: "equipmentShutdownMinimumOnWait",
    off: "equipmentShutdownOff", minimum_off: "equipmentShutdownMinimumOffWait",
    fallback: "equipmentShutdownFallback", delivery_failed: "equipmentShutdownDeliveryFailed",
  };
  return keys[status.status] ?? "equipmentShutdownInactive";
}
export function equipmentShutdownReasonKey(reason: string | null): TranslationKey {
  if (reason === "assist_disabled" || reason === "disabled") return "roomSensorStatusDisabled";
  if (reason === "zero_deadband") return "equipmentShutdownRequiresBand";
  if (reason === "unsupported_off" || reason === "off_not_supported") return "equipmentShutdownUnsupportedOff";
  if (reason === "room_sensor_unavailable" || reason === "sensor_unavailable") return "equipmentShutdownFallback";
  return "equipmentShutdownUnsupportedMode";
}
export function equipmentShutdownSetpointRetained(status?: EquipmentShutdownStatus): boolean {
  return Boolean(status?.enabled && status.applicable
    && (status.status === "off" || status.status === "minimum_off" || status.observed_hvac_mode === "off"));
}
