import type { RoomSensorAssistStatus } from "../types";

/** A delta in the effective equipment unit: never apply an absolute conversion. */
export function brakingStepEquivalent(steps: number, step: number | undefined, unit: string, language = "en"): string | undefined {
  if (step === undefined || !Number.isFinite(step) || step <= 0) return undefined;
  const value = (steps * step).toLocaleString(language, { maximumFractionDigits: 6, useGrouping: false });
  return `${value} ${unit}`;
}

export type RoomAssistTemperatureRange = {
  low: number;
  high: number;
};

export type RoomAssistScheduledProtection = {
  kind:"default"|"braking";
  guard:"heating_ceiling"|"cooling_floor";
  boundary:number;
  calculated:number;
  requested?:number;
  final:number;
  reference?:"low"|"high";
  finalRange?:RoomAssistTemperatureRange;
  laterCause?:"physical"|"step"|"range"|"target_limit"|"other";
};

/** Interpret reported controller stages only; never recompute a request. */
export function roomAssistScheduledProtection(status:Partial<RoomSensorAssistStatus>, context:{computed?:boolean;direction?:string|null;demand?:boolean|null;target?:number;preparation?:boolean}={}):RoomAssistScheduledProtection|undefined {
  const intent=status.control_intent;
  if (context.preparation || intent?.source === "preconditioning" || status.preconditioning_offset) return undefined;
  if (!context.computed && (intent?.valid !== true || typeof intent.demand !== "boolean"
    || (status.status !== "assisting" && status.status !== "holding"))) return undefined;
  if ((context.demand ?? intent?.demand) !== false) return undefined;
  const direction=status.effective_hvac_mode ?? status.hvac_mode ?? context.direction;
  if (direction !== "heat" && direction !== "cool") return undefined;
  if (!context.computed && intent?.direction !== direction) return undefined;
  const evidence=status.reference_setpoint ?? status,guard=evidence.scheduled_target_guard;
  if (guard !== (direction === "heat" ? "heating_ceiling" : "cooling_floor")) return undefined;
  const braking=status.braking;
  const kind=braking?.active && !braking.reason && braking.effective_level !== "default" ? "braking" : "default";
  const reference=status.reference_setpoint?.boundary ?? status.target_boundary;
  const target=context.target ?? (reference === "low" ? status.target_temp_low : reference === "high" ? status.target_temp_high : status.target_temperature);
  const boundary=finiteNumber(kind === "braking" ? braking?.setpoint_bound : target);
  const calculated=finiteNumber(evidence.calculated_temperature);
  const final=finiteNumber(reference === "low" ? status.applied_target_temp_low : reference === "high" ? status.applied_target_temp_high : undefined)
    ?? finiteNumber(evidence.applied_temperature);
  if (boundary === undefined || calculated === undefined || final === undefined
    || (direction === "heat" ? calculated-boundary : boundary-calculated)<=.000001) return undefined;
  const requested=finiteNumber(evidence.requested_temperature);
  if (Math.abs(final-calculated)<=.000001 && (requested === undefined || Math.abs(requested-calculated)<=.000001)) return undefined;
  const stepBefore=finiteNumber(evidence.pre_step_temperature);
  const laterCause=status.target_limit?.active ? "target_limit" : status.limited_by ? "physical"
    : status.reference_setpoint && requested !== undefined && Math.abs(requested-final)>.000001 ? "range"
      : stepBefore !== undefined && Math.abs(stepBefore-final)>.000001 ? "step"
        : Math.abs(final-boundary)>.000001 ? "other" : undefined;
  const finalRange=reference ? completeRange(status.applied_target_temp_low,status.applied_target_temp_high) : undefined;
  return {kind,guard,boundary,calculated,requested,final,laterCause,...(reference ? {reference} : {}),
    ...(finalRange && finalRange.low<finalRange.high ? {finalRange} : {})};
}

export function roomAssistDeadbandZone(
  status: Partial<RoomSensorAssistStatus>,
  deadband: number,
): RoomAssistTemperatureRange | undefined {
  const runtimeBounds = completeRange(status.deadband_low, status.deadband_high);
  if (runtimeBounds && runtimeBounds.low <= runtimeBounds.high) {
    return runtimeBounds;
  }

  if (!Number.isFinite(deadband) || deadband < 0) {
    return undefined;
  }

  const scheduledRange = scheduledAssistRange(status);
  if (scheduledRange && status.target_boundary) {
    const target = scheduledRange[status.target_boundary];
    return { low: target - deadband, high: target + deadband };
  }
  if (scheduledRange) {
    return {
      low: scheduledRange.low - deadband,
      high: scheduledRange.high + deadband,
    };
  }

  const target = finiteNumber(status.target_temperature);
  return target === undefined
    ? undefined
    : { low: target - deadband, high: target + deadband };
}

export function signedAssistDelta(delta: number, direction?: RoomSensorAssistStatus["direction"]): number {
  return direction === "cool" ? -Math.abs(delta) : Math.abs(delta);
}

export function appliedAssistOffset(status: RoomSensorAssistStatus): number | undefined {
  if (typeof status.applied_offset === "number" && Number.isFinite(status.applied_offset)) {
    return status.applied_offset;
  }
  if (typeof status.assist_delta === "number" && Number.isFinite(status.assist_delta)) {
    return signedAssistDelta(status.assist_delta, status.direction);
  }
  return undefined;
}

export function scheduledAssistRange(status: Partial<RoomSensorAssistStatus>): RoomAssistTemperatureRange | undefined {
  return completeRange(status.target_temp_low, status.target_temp_high);
}

export function appliedAssistRange(status: Partial<RoomSensorAssistStatus>): RoomAssistTemperatureRange | undefined {
  const applied = completeRange(status.applied_target_temp_low, status.applied_target_temp_high);
  const reported = completeRange(status.climate_target_temp_low, status.climate_target_temp_high);
  return status.status === "assisting" || status.status === "holding"
    ? applied ?? reported
    : reported ?? applied;
}

export function roomAssistRangeShift(status: RoomSensorAssistStatus): number | undefined {
  return finiteNumber(status.range_shift);
}

export function hasRoomAssistScheduledTarget(status: RoomSensorAssistStatus): boolean {
  return finiteNumber(status.target_temperature) !== undefined
    || scheduledAssistRange(status) !== undefined;
}

function completeRange(low: unknown, high: unknown): RoomAssistTemperatureRange | undefined {
  const numericLow = finiteNumber(low);
  const numericHigh = finiteNumber(high);
  return numericLow !== undefined && numericHigh !== undefined
    ? { low: numericLow, high: numericHigh }
    : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
