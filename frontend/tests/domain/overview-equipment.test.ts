import { describe, expect, it } from "vitest";
import { overviewEquipmentIndicator } from "../../src/velair/domain/overview-equipment";
import type { RoomSensorAssistStatus, ZoneRuntimeStatus } from "../../src/velair/types";

const runtime: ZoneRuntimeStatus = { state: "scheduled", control_mode: "automatic" };
const now = Date.parse("2026-12-14T12:00:00Z");
function assist(): RoomSensorAssistStatus {
  return {
    enabled: true, configured: true, status: "holding",
    equipment_shutdown: { enabled: true, applicable: true, reason: null, status: "off",
      thermal_demand: false, requested_hvac_mode: "off", observed_hvac_mode: "off", pending_until: null },
    control_intent: { active: true, valid: true, demand: false, direction: "cool",
      thresholds: { cool: { target: 24, start_temperature: 24.5, stop_temperature: 24 } } },
  };
}
const off = { state: "off", attributes: {} };

describe("Overview equipment presentation boundaries", () => {
  it("reuses the backend cooling restart threshold without Celsius assumptions", () => {
    const readings = assist();
    readings.control_intent!.thresholds!.cool!.start_temperature = 76.1;
    expect(overviewEquipmentIndicator(runtime, off, readings, true, now)?.resumeTemperature).toBe(76.1);
    expect(readings.control_intent!.thresholds!.cool!.target).toBe(24);
  });

  it.each([NaN, Infinity, undefined])("omits missing/nonfinite restart temperatures: %s", value => {
    const readings = assist();
    readings.control_intent!.thresholds!.cool!.start_temperature = value as number;
    expect(overviewEquipmentIndicator(runtime, off, readings, true, now)?.resumeTemperature).toBeUndefined();
  });

  it("does not borrow a threshold from the opposite direction", () => {
    const readings = assist();
    readings.control_intent!.direction = "heat";
    expect(overviewEquipmentIndicator(runtime, off, readings, true, now)?.resumeTemperature).toBeUndefined();
  });

  it("requires a live deadline rather than illustrative preview seconds", () => {
    const readings = assist();
    Object.assign(readings.equipment_shutdown!, { status: "minimum_off", pending_seconds: 900 });
    expect(overviewEquipmentIndicator(runtime, off, readings, true, now)?.pendingUntil).toBeUndefined();
  });
});
