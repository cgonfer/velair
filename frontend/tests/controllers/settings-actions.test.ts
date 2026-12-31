// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  handleSettingsZoneDrop,
  resetZonePreconditioningLearning,
  resetZonePreconditioningSettings,
  saveSettings,
  saveZonePreconditioning,
  saveZoneComfort,
} from "../../src/velair/controllers/settings-actions";
import type { ScheduleResponse } from "../../src/velair/types";

const scheduleResponse = (): ScheduleResponse => ({
  active_overrides: {},
  configured_entities: ["climate.office"],
  global: { mode: "auto" },
  next_event: null,
  next_events: [],
  operational_status: "running",
  settings: { first_weekday: "monday", zone_order: [] },
  templates: [],
  zones: {
    "climate.office": { enabled: true, schedule: {} as any },
  },
});

function host(externalConfig = false) {
  const api = {
    resetZonePreconditioningLearning: vi.fn(async () => scheduleResponse()),
    resetZonePreconditioningSettings: vi.fn(async () => scheduleResponse()),
    updateSettings: vi.fn(async () => scheduleResponse()),
    updateZonePreconditioning: vi.fn(async () => scheduleResponse()),
    updateZoneComfort: vi.fn(async () => scheduleResponse()),
  };
  const state = {
    _api: () => api,
    _applyScheduleData: vi.fn(),
    _config: {},
    _copyTargets: new Set<string>(),
    _error: undefined,
    _hasExternalConfig: externalConfig,
    _resetDraftBlocks: vi.fn(),
    _saveMessage: undefined,
    _saveSettings: vi.fn(),
    _selectedWeekday: "monday",
    _settingsSaving: false,
    _showSuccess: vi.fn(),
    _t: (key: string) => key,
    _updateSettingsZoneOrder: vi.fn(),
    _zoneTargets: new Set<string>(),
  } as any;
  return { api, state };
}

describe("settings actions", () => {
  it.each([
    ["a", "b", ["b", "a", "c"]],
    ["a", "c", ["b", "c", "a"]],
    ["c", "a", ["c", "a", "b"]],
  ] as const)("moves %s to the original slot of %s without modifying the saved order", (from, to, result) => {
    const { state } = host();
    const order = ["a", "b", "c"];
    state._data = { control_units: order };
    state._orderedZoneIds = (ids: string[]) => ids;
    state._draggedSettingsEntity = from;
    handleSettingsZoneDrop(state, to, new Event("drop") as DragEvent);
    expect(state._updateSettingsZoneOrder).toHaveBeenCalledExactlyOnceWith(result);
    expect(order).toEqual(["a", "b", "c"]);
    expect(state._draggedSettingsEntity).toBeUndefined();
  });

  it("keeps the confirmed order when the panel cannot save a move", async () => {
    const { api, state } = host();
    state._config = { zone_order: ["climate.office", "climate.hall"] };
    api.updateSettings.mockRejectedValueOnce(new Error("Order rejected"));
    await saveSettings(state, { zone_order: ["climate.hall", "climate.office"] });
    expect(state._config.zone_order).toEqual(["climate.office", "climate.hall"]);
    expect(state._error).toBe("Order rejected");
    expect(state._settingsSaving).toBe(false);
  });

  it("retains committed braking configuration and exposes a failed save", async () => {
    const { api, state } = host();
    state._data = scheduleResponse();
    state._data.zones["climate.office"].preconditioning = { room_sensor_assist_braking_level: "moderate" };
    api.updateZonePreconditioning.mockRejectedValueOnce(new Error("Unable to save braking"));
    await saveZonePreconditioning(state, "climate.office", { room_sensor_assist_braking_level: "high" });
    expect(api.updateZonePreconditioning).toHaveBeenCalledWith("climate.office", { room_sensor_assist_braking_level: "high" });
    expect(state._data.zones["climate.office"].preconditioning.room_sensor_assist_braking_level).toBe("moderate");
    expect(state._applyScheduleData).not.toHaveBeenCalled();
    expect(state._error).toBe("Unable to save braking");
    expect(state._settingsSaving).toBe(false);
  });
  it("persists Comfort for the physical member rather than its shared control owner", async () => {
    const { api, state } = host();
    state._data = { ...scheduleResponse(), member_to_unit: { "climate.office": "group.room" } };
    await saveZoneComfort(state, "climate.office", { temperature_min: 19, humidity_entity_id: "sensor.office_humidity" });
    expect(api.updateZoneComfort).toHaveBeenCalledWith("climate.office", { temperature_min: 19, humidity_entity_id: "sensor.office_humidity" });
    expect(state._applyScheduleData).toHaveBeenCalledWith(await api.updateZoneComfort.mock.results[0].value);
  });
  beforeEach(() => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("does not persist global settings from externally configured Lovelace cards", async () => {
    const { api, state } = host(true);

    await saveSettings(state, { first_weekday: "sunday" });

    expect(api.updateSettings).not.toHaveBeenCalled();
  });

  it("persists zone preconditioning from externally configured Lovelace cards", async () => {
    const { api, state } = host(true);

    await saveZonePreconditioning(state, "climate.office", {
      room_temperature_entity_id: "sensor.office_temperature",
    });

    expect(api.updateZonePreconditioning).toHaveBeenCalledWith("climate.office", {
      room_temperature_entity_id: "sensor.office_temperature",
    });
    expect(state._applyScheduleData).toHaveBeenCalledWith(expect.objectContaining({
      configured_entities: ["climate.office"],
    }));
  });

  it("lets the user cancel restoring defaults before any learning can be cleared", async () => {
    const { api, state } = host();
    vi.mocked(window.confirm).mockReturnValueOnce(false);

    await resetZonePreconditioningSettings(state, "climate.office");

    expect(window.confirm).toHaveBeenCalledWith("confirmResetPreconditioningSettings");
    expect(api.resetZonePreconditioningSettings).not.toHaveBeenCalled();
    expect(api.resetZonePreconditioningLearning).not.toHaveBeenCalled();
    expect(state._applyScheduleData).not.toHaveBeenCalled();
  });

  it("persists preconditioning resets from externally configured Lovelace cards", async () => {
    const { api, state } = host(true);

    await resetZonePreconditioningLearning(state, "climate.office", "heat", "Heat");
    await resetZonePreconditioningSettings(state, "climate.office");

    expect(api.resetZonePreconditioningLearning).toHaveBeenCalledWith("climate.office", "heat");
    expect(api.resetZonePreconditioningSettings).toHaveBeenCalledWith("climate.office");
  });
});
