import { describe, expect, it } from "vitest";
import { equipmentShutdownSecondsValid, equipmentShutdownSetpointRetained, equipmentShutdownStatusKey } from "../../src/velair/domain/equipment-shutdown";
import { preconditioningSettings } from "../../src/velair/domain/preconditioning";
import { roomAssistPreviewHasEffect, roomAssistPreviewPatch, ROOM_ASSIST_PREVIEW_FIELDS } from "../../src/velair/domain/room-assist-preview";
import type { EquipmentShutdownStatus, RoomAssistPreviewField, RoomAssistPreviewFrame } from "../../src/velair/types";

// Original acceptance design recorded before implementation inspection: defaults,
// strict seconds, no persistence during preview, and equipment waits separated
// from unchanged thermal thresholds and retained numerical setpoints.
function shutdown(values: Partial<EquipmentShutdownStatus> = {}): EquipmentShutdownStatus {
  return { enabled: true, applicable: true, reason: null, status: "off", thermal_demand: false,
    requested_hvac_mode: "off", observed_hvac_mode: "off", pending_until: null, ...values };
}
function frame(values: Partial<RoomAssistPreviewFrame> = {}): RoomAssistPreviewFrame {
  return { index: 0, stage: "withdrawal", direction: "heat", demand: false, phase: "towards_lower",
    room_temperature: 21.5, climate_temperature: 21, target_temperature: 21, applied_temperature: 21,
    thresholds: { target: 21, start_temperature: 20.5, stop_temperature: 21.5 }, ...values };
}

describe("independent Equipment shutdown contracts", () => {
  it("keeps existing users disabled with zero timing", () => {
    expect(preconditioningSettings()).toMatchObject({ room_sensor_assist_shutdown_enabled: false,
      room_sensor_assist_minimum_on_seconds: 0, room_sensor_assist_minimum_off_seconds: 0 });
  });
  it("accepts whole-second boundaries and rejects coercion", () => {
    for (const value of [0, 1, 86400]) expect(equipmentShutdownSecondsValid(value)).toBe(true);
    for (const value of [true, false, "30", null, undefined, -1, .1, 86401, NaN, Infinity]) {
      expect(equipmentShutdownSecondsValid(value)).toBe(false);
    }
  });
  it("builds a timing-only preview patch without mutating saved or draft configuration", () => {
    const saved = preconditioningSettings();
    const draft = { ...saved, room_sensor_assist_shutdown_enabled: true, room_sensor_assist_minimum_off_seconds: 60 };
    const before = JSON.stringify([saved, draft]);
    const fields = ["room_sensor_assist_shutdown_enabled", "room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds"] as const;
    for (const field of fields) expect(ROOM_ASSIST_PREVIEW_FIELDS).toContain(field);
    expect(roomAssistPreviewPatch(saved, draft, fields as readonly RoomAssistPreviewField[])).toEqual({
      room_sensor_assist_shutdown_enabled: true, room_sensor_assist_minimum_off_seconds: 60,
    });
    expect(JSON.stringify([saved, draft])).toBe(before);
  });
  it("recognizes changed equipment action even with identical setpoint and thresholds", () => {
    const current = frame();
    const trial = frame({ equipment_shutdown: shutdown() });
    expect(roomAssistPreviewHasEffect(current, trial)).toBe(true);
    expect(roomAssistPreviewHasEffect(trial, { ...trial, equipment_shutdown: { ...trial.equipment_shutdown! } })).toBe(false);
    expect(roomAssistPreviewHasEffect(trial, frame({ equipment_shutdown: shutdown({ status: "minimum_on", requested_hvac_mode: "heat", observed_hvac_mode: "heat", pending_seconds: 30 }) }))).toBe(true);
  });
  it("explains retained numbers for Off without treating them as running setpoints", () => {
    expect(equipmentShutdownSetpointRetained(shutdown())).toBe(true);
    expect(equipmentShutdownSetpointRetained(shutdown({ status: "minimum_off", thermal_demand: true }))).toBe(true);
    expect(equipmentShutdownSetpointRetained(shutdown({ status: "requesting", requested_hvac_mode: "heat", observed_hvac_mode: "heat" }))).toBe(false);
    expect(equipmentShutdownSetpointRetained(shutdown({ enabled: false }))).toBe(false);
    expect(equipmentShutdownSetpointRetained(shutdown({ applicable: false }))).toBe(false);
    expect(equipmentShutdownStatusKey(shutdown({ status: "minimum_on" }))).not.toBe(equipmentShutdownStatusKey(shutdown({ status: "minimum_off" })));
  });
});
