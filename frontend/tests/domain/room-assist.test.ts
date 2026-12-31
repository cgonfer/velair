import { describe, expect, it } from "vitest";

import {
  appliedAssistOffset,
  appliedAssistRange,
  hasRoomAssistScheduledTarget,
  roomAssistDeadbandZone,
  roomAssistRangeShift,
  scheduledAssistRange,
  roomAssistScheduledProtection,
} from "../../src/velair/domain/room-assist";
import type { RoomSensorAssistStatus } from "../../src/velair/types";

function status(values: Partial<RoomSensorAssistStatus>): RoomSensorAssistStatus {
  return {
    status: "assisting",
    enabled: true,
    configured: true,
    ...values,
  };
}

describe("reported scheduled-target protection",()=>{
  const guarded=(direction:"heat"|"cool",kind:"default"|"braking"="default",reference?:"low"|"high")=>{
    const nominal=direction === "heat" ? 20 : 24,boundary=kind === "braking" ? nominal+(direction === "heat"?-1:1) : nominal;
    const evidence={calculated_temperature:direction === "heat"?23:21,requested_temperature:boundary,applied_temperature:boundary,
      scheduled_target_guard:direction === "heat"?"heating_ceiling" as const:"cooling_floor" as const};
    return status({status:"holding",hvac_mode:direction,target_temperature:reference?null:nominal,...(reference?{target_boundary:reference,target_temp_low:reference === "low"?nominal:nominal-4,target_temp_high:reference === "high"?nominal:nominal+4,
      applied_target_temp_low:reference === "low"?boundary:boundary-4,applied_target_temp_high:reference === "high"?boundary:boundary+4,
      reference_setpoint:{boundary:reference,...evidence,pre_step_temperature:null,target_temp_step:.5}}:evidence),
      control_intent:{active:true,valid:true,demand:false,direction,source:"normal"},
      braking:{configured_level:kind === "default"?"default":"high",effective_level:kind === "default"?"default":"high",active:kind === "braking",reason:null,setpoint_bound:kind === "braking"?boundary:null,stop_temperature:nominal,resume_temperature:nominal}});
  };
  it.each((["heat","cool"] as const).flatMap(direction=>(["default","braking"] as const).flatMap(kind=>([undefined,"low","high"] as const).map(reference=>({direction,kind,reference})))))
    ("describes $direction $kind reference=$reference from actual stages",({direction,kind,reference})=>{
      const state=guarded(direction,kind,reference),model=roomAssistScheduledProtection(state)!;
      expect(model.kind).toBe(kind);expect(model.final).toBe(model.boundary);expect(model.laterCause).toBeUndefined();
      expect(model.calculated).toBe(direction === "heat"?23:21);
    });
  it.each(["heat","cool"] as const)("requires actual changed evidence for %s and distinguishes computed examples from receipts",direction=>{
    const state=guarded(direction);
    expect(roomAssistScheduledProtection({...state,control_intent:{...state.control_intent!,valid:false}})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,status:"ready"})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,control_intent:undefined,status:undefined},{computed:true,demand:false})).toBeDefined();
    expect(roomAssistScheduledProtection({...state,calculated_temperature:state.applied_temperature})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,requested_temperature:state.calculated_temperature,applied_temperature:state.calculated_temperature})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,scheduled_target_guard:null})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,hvac_mode:"auto"})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,hvac_mode:"heat_cool"})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,control_intent:{...state.control_intent!,demand:true}})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,control_intent:{...state.control_intent!,direction:null}})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,hvac_mode:"keep",effective_hvac_mode:direction})).toBeDefined();
    expect(roomAssistScheduledProtection(state,{preparation:true})).toBeUndefined();
    expect(roomAssistScheduledProtection({...state,calculated_temperature:undefined})).toBeUndefined();
  });
  it("keeps earlier protection separate from physical, step, range and optional final adjustments",()=>{
    const scalar=guarded("heat");
    expect(roomAssistScheduledProtection({...scalar,limited_by:"minimum",applied_temperature:20.5})!.laterCause).toBe("physical");
    expect(roomAssistScheduledProtection({...scalar,target_temperature:20.1,pre_step_temperature:20.1,applied_temperature:20})!.laterCause).toBe("step");
    expect(roomAssistScheduledProtection({...scalar,target_limit:{enabled:true,applicable:true,active:true,reason:null,direction:"heat",boundary:20,requested_target:null,applied_target:null,absorbed_extra:null}})!.laterCause).toBe("target_limit");
    const range=guarded("heat","default","low");
    const model=roomAssistScheduledProtection({...range,applied_target_temp_low:20.5,applied_target_temp_high:24.5})!;
    expect(model.final).toBe(20.5);expect(model.finalRange).toEqual({low:20.5,high:24.5});expect(model.laterCause).toBe("range");
    expect(roomAssistScheduledProtection({...range,applied_target_temp_low:undefined})!.finalRange).toBeUndefined();
  });
});

describe("Room Assist applied offset", () => {
  it.each([
    ["positive", 1.5],
    ["zero", 0],
    ["negative", -2],
  ])("preserves a %s backend offset", (_label, appliedOffset) => {
    expect(appliedAssistOffset(status({
      applied_offset: appliedOffset,
      assist_delta: 9,
      direction: "heat",
    }))).toBe(appliedOffset);
  });

  it("falls back to the legacy delta and direction", () => {
    expect(appliedAssistOffset(status({
      assist_delta: 2,
      direction: "cool",
    }))).toBe(-2);
  });
});

describe("Room Assist range contract", () => {
  it("accepts only complete scheduled and applied ranges", () => {
    const complete = status({
      target_temp_low: 20,
      target_temp_high: 24,
      applied_target_temp_low: 21,
      applied_target_temp_high: 25,
    });
    expect(scheduledAssistRange(complete)).toEqual({ low: 20, high: 24 });
    expect(appliedAssistRange(complete)).toEqual({ low: 21, high: 25 });
    expect(hasRoomAssistScheduledTarget(complete)).toBe(true);

    const incomplete = status({ target_temp_low: 20 });
    expect(scheduledAssistRange(incomplete)).toBeUndefined();
    expect(hasRoomAssistScheduledTarget(incomplete)).toBe(false);
  });

  it("uses the reported climate range when the applied pair is incomplete", () => {
    expect(appliedAssistRange(status({
      applied_target_temp_low: 21,
      climate_target_temp_low: 20.5,
      climate_target_temp_high: 24.5,
    }))).toEqual({ low: 20.5, high: 24.5 });
  });

  it("keeps signed range shift separate from scalar applied_offset", () => {
    const rangeStatus = status({ applied_offset: 4, range_shift: -1.5 });
    expect(roomAssistRangeShift(rangeStatus)).toBe(-1.5);
    expect(appliedAssistOffset(rangeStatus)).toBe(4);
  });
});

describe("Room Assist deadband zone", () => {
  it("prefers the backend runtime bounds for an active hysteresis cycle", () => {
    expect(roomAssistDeadbandZone(status({
      target_temperature: 21,
      deadband_low: 20.6,
      deadband_high: 21.4,
    }), 0.3)).toEqual({ low: 20.6, high: 21.4 });
  });

  it("expands equally around a scalar scheduled target", () => {
    expect(roomAssistDeadbandZone(status({ target_temperature: 21 }), 0.3))
      .toEqual({ low: 20.7, high: 21.3 });
  });

  it("expands beyond both boundaries of a native range", () => {
    expect(roomAssistDeadbandZone(status({
      target_temp_low: 20,
      target_temp_high: 24,
    }), 0.5)).toEqual({ low: 19.5, high: 24.5 });
  });

  it("preserves a zero-width zone and rejects unusable values", () => {
    const scalar = status({ target_temperature: 21 });
    expect(roomAssistDeadbandZone(scalar, 0)).toEqual({ low: 21, high: 21 });
    expect(roomAssistDeadbandZone(scalar, -0.1)).toBeUndefined();
    expect(roomAssistDeadbandZone(scalar, Number.NaN)).toBeUndefined();
    expect(roomAssistDeadbandZone(status({}), 0.3)).toBeUndefined();
  });
});


it.each([
  { boundary: "low" as const, expected: { low: 19.5, high: 20.5 } },
  { boundary: "high" as const, expected: { low: 23.5, high: 24.5 } },
])("centres fixed-mode range hysteresis on the selected $boundary setpoint", ({ boundary, expected }) => {
  expect(roomAssistDeadbandZone(status({ target_temp_low: 20, target_temp_high: 24, target_boundary: boundary }), 0.5)).toEqual(expected);
});
