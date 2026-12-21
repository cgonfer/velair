import type { HomeAssistant, PreconditioningSettings, RoomAssistPreviewField, RoomAssistPreviewFrame, RoomAssistPreviewPatch, RoomAssistPreviewResponse, ScheduleResponse } from "../types";
import type { TranslationKey } from "../translations";
import { controlUnitId, controlUnitState } from "./control-units";
import { roomAssistGraphDomain } from "./room-assist-graph";
import { isEquipmentShutdownTime } from "./equipment-shutdown";
import { convertTemperatureDelta } from "./temperature-units";

export const ROOM_ASSIST_PREVIEW_FIELDS: readonly RoomAssistPreviewField[] = [
  "room_sensor_assist_deadband", "room_sensor_assist_braking_level", "room_sensor_assist_minimum_margin",
  "room_sensor_assist_withdrawal_margin", "room_sensor_assist_max_delta", "room_sensor_assist_target_limit_enabled",
  "room_sensor_assist_debounce_seconds",
  "room_sensor_assist_shutdown_enabled", "room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds",
];
export const ROOM_ASSIST_PREVIEW_LABELS: Record<RoomAssistPreviewField, TranslationKey> = {
  room_sensor_assist_deadband: "roomSensorAssistDeadband", room_sensor_assist_braking_level: "roomSensorAssistBraking",
  room_sensor_assist_minimum_margin: "roomSensorAssistRequestMargin", room_sensor_assist_withdrawal_margin: "roomSensorAssistWithdrawalMargin",
  room_sensor_assist_max_delta: "roomSensorAssistMaxDelta", room_sensor_assist_target_limit_enabled: "roomSensorAssistTargetLimit",
  room_sensor_assist_debounce_seconds: "roomSensorAssistDebounce",
  room_sensor_assist_shutdown_enabled: "equipmentShutdownEnable",
  room_sensor_assist_minimum_on_seconds: "equipmentShutdownMinimumOn",
  room_sensor_assist_minimum_off_seconds: "equipmentShutdownMinimumOff",
};
export function roomAssistPreviewPatch(saved: PreconditioningSettings, draft: PreconditioningSettings, fields: readonly RoomAssistPreviewField[]): RoomAssistPreviewPatch {
  return Object.fromEntries(fields.filter(field => !Object.is(saved[field], draft[field])).map(field => [field, draft[field]]));
}
/** Seconds and booleans are invariant when refreshing an example in a new unit. */
export function roomAssistPreviewConvertPatch(patch: RoomAssistPreviewPatch, from: string, to: string): RoomAssistPreviewPatch {
  return Object.fromEntries(Object.entries(patch).map(([field, value]) => [field,
    typeof value === "number" && field !== "room_sensor_assist_debounce_seconds" && !isEquipmentShutdownTime(field as RoomAssistPreviewField)
      ? Math.round(convertTemperatureDelta(value, from, to) * 1e6) / 1e6 : value,
  ]));
}
/** Temperature reports are deliberately excluded: an example is a frozen snapshot. */
export function roomAssistPreviewSignature(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, entityId: string): string {
  const owner = controlUnitId(data, entityId);
  const zone = data?.zones[owner];
  const group = data?.room_groups?.[owner];
  const entities = group?.members ?? [owner];
  const capabilities = entities.map(entity => {
    const state = controlUnitState(data, hass, entity);
    const a = state?.attributes ?? {};
    return [entity, a.min_temp, a.max_temp, a.target_temp_step, a.supported_features, a.hvac_modes, a.unit_of_measurement];
  });
  return JSON.stringify([owner, data?.configuration_revision, data?.temperature_unit, hass?.config?.unit_system?.temperature,
    zone?.execution, zone?.target_range_modes, zone?.target_range_reference, zone?.target_format_policy,
    zone?.last_reported_target_temp_step, zone?.target_temp_step_override, zone?.target_temp_step_alignment, group, capabilities]);
}
export function roomAssistPreviewStageKey(stage: RoomAssistPreviewFrame["stage"]): TranslationKey {
  return stage === "request" ? "roomAssistPreviewStageRequest" : stage === "continuity" ? "roomAssistPreviewStageContinuity"
    : stage === "withdrawal" ? "roomAssistPreviewStageWithdrawal" : "roomAssistPreviewStageResume";
}

export function roomAssistPreviewSameOutput(current?: RoomAssistPreviewFrame, trial?: RoomAssistPreviewFrame): boolean {
  const output=(frame?:RoomAssistPreviewFrame)=>typeof frame?.applied_temperature === "number" ? [frame.applied_temperature]
    : typeof frame?.applied_target_temp_low === "number" && typeof frame?.applied_target_temp_high === "number" ? [frame.applied_target_temp_low,frame.applied_target_temp_high] : [];
  const left=output(current),right=output(trial);
  const action = (frame?:RoomAssistPreviewFrame) => {
    const shutdown = frame?.equipment_shutdown;
    return shutdown?.enabled && shutdown.applicable ? [shutdown.requested_hvac_mode,
      shutdown.status === "minimum_on" || shutdown.status === "minimum_off" ? shutdown.status : null,
      shutdown.pending_seconds ?? shutdown.pending_until ?? null] : [frame?.direction, null, null];
  };
  const leftAction = action(current), rightAction = action(trial);
  return left.length === right.length && left.every((value,index)=>Math.abs(value-right[index])<=.000001)
    && leftAction.every((value,index)=>value === rightAction[index]);
}

/** Compare cached decisions, not inferred thermal behaviour or formatted labels. */
export function roomAssistPreviewHasEffect(current:RoomAssistPreviewFrame,trial:RoomAssistPreviewFrame):boolean {
  return !roomAssistPreviewSameOutput(current,trial) || current.demand !== trial.demand
    || Math.abs(current.thresholds.start_temperature-trial.thresholds.start_temperature)>.000001
    || Math.abs(current.thresholds.stop_temperature-trial.thresholds.stop_temperature)>.000001;
}

/** Prepare one axis for the whole comparison, never rescale during playback. */
export function roomAssistPreviewDomain(response: RoomAssistPreviewResponse): ReturnType<typeof roomAssistGraphDomain> {
  const temperatures:number[]=[];
  for (const frame of [...response.frames.current,...response.frames.trial]) {
    for (const value of [frame.room_temperature,frame.climate_temperature,frame.target_temperature,frame.target_temp_low,frame.target_temp_high,
      frame.applied_temperature,frame.applied_target_temp_low,frame.applied_target_temp_high,frame.deadband_low,frame.deadband_high,
      frame.thresholds.target,frame.thresholds.start_temperature,frame.thresholds.stop_temperature,frame.limit_temperature,frame.target_limit?.boundary]) {
      if (typeof value === "number" && Number.isFinite(value)) temperatures.push(value);
    }
  }
  return roomAssistGraphDomain(temperatures);
}
