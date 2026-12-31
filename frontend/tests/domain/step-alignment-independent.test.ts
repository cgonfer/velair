import { describe, expect, it } from "vitest";
import { entityTemperatureGrid } from "../../src/velair/domain/climate";
import {
  climateCardControlState,
  climateCardTargetPayload,
} from "../../src/velair/domain/climate-card-controls";
import type { HassState, HomeAssistant, ScheduleResponse, ScheduleZone } from "../../src/velair/types";

const id = "climate.room";
const zero = { target_temp_step_alignment: "zero" } as ScheduleZone;

function card(attributes: Record<string, unknown>, range = false) {
  const climate = {
    state: range ? "heat_cool" : "cool",
    attributes: {
      supported_features: range ? 2 : 1,
      hvac_modes: ["off", "heat_cool", "cool"],
      min_temp: 44.6, max_temp: 94.8, target_temp_step: 0.5,
      ...attributes,
    },
  };
  const hass = { states: { [id]: climate } } as unknown as HomeAssistant;
  const data = { temperature_unit: "°F", zones: { [id]: zero } } as unknown as ScheduleResponse;
  return climateCardControlState(data, hass, id);
}

describe("changing alignment while equipment still reports its previous target", () => {
  it.each([
    [68.1, 68, 68.5],
    [44.6, undefined, 45],
    [94.8, 94.5, undefined],
  ])("moves from %s in the requested direction without crossing physical limits", (value, down, up) => {
    const state = card({ temperature: value });
    expect(climateCardTargetPayload(state, "temperature", -1)).toEqual(
      down === undefined ? undefined : { temperature: down },
    );
    expect(climateCardTargetPayload(state, "temperature", 1)).toEqual(
      up === undefined ? undefined : { temperature: up },
    );
  });

  it("sends two usable targets for a range even when the previous pair is off grid", () => {
    const state = card({ target_temp_low: 64.6, target_temp_high: 68.1 }, true);
    expect(climateCardTargetPayload(state, "target_temp_low", 1)).toEqual({
      target_temp_low: 65, target_temp_high: 68,
    });
    expect(climateCardTargetPayload(state, "target_temp_high", -1)).toEqual({
      target_temp_low: 64.5, target_temp_high: 68,
    });
  });

  it("allows an inward edit when both endpoints were at the physical limits", () => {
    const state = card({ target_temp_low: 44.6, target_temp_high: 94.8 }, true);
    expect(climateCardTargetPayload(state, "target_temp_high", -1)).toEqual({
      target_temp_low: 45, target_temp_high: 94.5,
    });
  });

  it("uses the last known usable step before the manual fallback, then a converted live step", () => {
    const zone = { ...zero, last_reported_target_temp_step: 0.5, target_temp_step_override: 1 };
    const limits = { min_temp: 44.6, max_temp: 94.8 };
    const state = { state: "heat", attributes: limits } as HassState;
    expect(entityTemperatureGrid(state, "°F", zone)).toEqual({ limits: [45, 94.5], step: 0.5 });
    const published = { ...state, attributes: {
      ...limits, unit_of_measurement: "°C", target_temp_step: 0.5,
    } };
    expect(entityTemperatureGrid(published, "°F", zone)).toEqual({ limits: [45, 94.5], step: 0.9 });
  });

  it("ignores a stale step larger than the equipment span after limits change", () => {
    const zone = { ...zero, last_reported_target_temp_step: 5, target_temp_step_override: 0.5 };
    const state = { state: "heat", attributes: { min_temp: 66.6, max_temp: 68.7 } } as HassState;
    expect(entityTemperatureGrid(state, "°F", zone)).toEqual({ limits: [67, 68.5], step: 0.5 });
  });
});
