import { describe, expect, it, vi } from "vitest";

import { ACTION_SET_TEMPERATURE } from "../../src/velair/constants";
import { activePauseBehaviorKey } from "../../src/velair/domain/overrides";
import {
  activeOverrideEntityIds,
  activeOverrideForEntity,
  activePauseOverrideForEntity,
  boostDetailText,
  climateHvacAction,
  climateMode,
  currentTemperature,
  overviewNextEvents,
  pauseDetailText,
  todayWeekday,
} from "../../src/velair/controllers/overview-data";
import type { ScheduleResponse } from "../../src/velair/types";

function host(data?: ScheduleResponse) {
  return {
    hass: {
      states: {
        "climate.office": {
          attributes: { current_temperature: 20.5, hvac_action: "heating", temperature: 21 },
          state: "heat",
        },
      },
    },
    _data: data,
    _formatDateTime: (value: string) => `date:${value}`,
    _formatRemaining: (valueMs: number) => `${Math.ceil(valueMs / 60_000)} min`,
    _formatTemperature: (value: number) => `${value} °C`,
    _hvacActionLabel: (action: string) => action,
    _modeLabel: (mode: string) => mode,
    _orderedZoneIds: (entityIds: string[]) => entityIds,
    _t: (key: string) => key,
  };
}

const baseData = (until: string): ScheduleResponse => ({
  active_overrides: {},
  configured_entities: ["climate.office", "climate.bedroom"],
  global: { mode: "auto" },
  next_event: null,
  next_events: [],
  operational_status: "running",
  settings: { first_weekday: "monday", zone_order: [] },
  zones: {
    "climate.office": {
      enabled: true,
      override: { hvac_mode: "heat", temperature: 23, type: "boost", until },
      schedule: {
        monday: [{ action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "08:00", temperature: 21 }],
        tuesday: [{ action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "09:00", temperature: 19 }],
      } as any,
    },
    "climate.bedroom": {
      enabled: true,
      override: { type: "pause" },
      schedule: { monday: [], tuesday: [] } as any,
    },
  },
});

describe("overview data controller", () => {
  it("uses the zone action before the profile and keeps manual and global pauses distinct", () => {
    const data = baseData("");
    const id = "climate.bedroom";
    const zone = data.zones[id];
    data.profiles = [{ key: "night", name: "Night", zones: {
      [id]: { behavior: "pause", action: "turn_off_once" },
    } }];
    data.effective_zone_profiles = { [id]: "night" };
    zone.override = { type: "pause", action: "turn_off" };
    expect(activePauseBehaviorKey(data, id)).toBe("zonePauseKeepOffStatus");
    zone.override = { type: "pause", action: "none", pause_id: "velair.manual_adjustment" };
    expect(activePauseBehaviorKey(data, id)).toBeUndefined();
    zone.override = null;
    expect(activePauseBehaviorKey(data, id)).toBe("zonePauseExternalAllowed");
    data.global.mode = "paused";
    expect(activePauseBehaviorKey(data, id)).toBeUndefined();
  });

  it("resolves today's weekday in the Home Assistant timezone with a safe fallback", () => {
    const instant = new Date("2026-08-10T00:30:00Z");
    expect(todayWeekday({ config: { time_zone: "America/Los_Angeles" } } as never, instant))
      .toBe("sunday");
    expect(todayWeekday({ config: { time_zone: "Not/A_Timezone" } } as never, instant))
      .toBe(todayWeekday(undefined, instant));
  });

  it("finds active boost and pause entities separately", () => {
    const state = host(baseData(new Date(Date.now() + 3_600_000).toISOString()));

    expect(activeOverrideForEntity(state, "climate.office", state._data?.zones["climate.office"])).toMatchObject({ type: "boost" });
    expect(activePauseOverrideForEntity(state, "climate.bedroom", state._data?.zones["climate.bedroom"])).toMatchObject({ type: "pause" });
    expect(activeOverrideEntityIds(state)).toEqual(["climate.office"]);
  });

  it("describes boost and pause details with formatted values", () => {
    vi.setSystemTime(new Date(2026, 5, 8, 10, 0));
    const until = new Date(2026, 5, 8, 11, 30).toISOString();
    const state = host();

    expect(boostDetailText(state, "climate.office", { hvac_mode: "heat", temperature: 23, type: "boost", until })).toBe(
      "23 °C - heat - boostUntil: 90 min",
    );
    expect(boostDetailText(state, "climate.office", {
      hvac_mode: "heat_cool",
      target_temp_low: 19,
      target_temp_high: 24,
      type: "boost",
      until,
    })).toBe("19–24 °C - heat_cool - boostUntil: 90 min");
    expect(pauseDetailText(state, {
      started_at: new Date(2026, 5, 8, 9, 0).toISOString(),
      pause_count: 2,
      type: "pause",
      until,
    })).toContain("pauseReasons: 2");
    expect(pauseDetailText(state, { type: "pause" })).toBe("pauseIndefinite");
    vi.useRealTimers();
  });

  it("calculates next events after boost resume and formats current climate state", () => {
    vi.setSystemTime(new Date(2026, 5, 8, 10, 0));
    const until = new Date(2026, 5, 8, 14, 0).toISOString();
    const state = host(baseData(until));

    expect(overviewNextEvents(state)[0]).toMatchObject({
      entity_id: "climate.office",
      start: "08:00",
      temperature: 21,
    });
    expect(currentTemperature(state, "climate.office")).toBe("20.5 °C");
    expect(climateMode(state, "climate.office")).toBe("heat - heating");
    vi.useRealTimers();
  });

  it("accepts only supported live HVAC actions", () => {
    const state = host();
    const climateState = state.hass.states["climate.office"];

    for (const action of [
      "heating",
      "cooling",
      "drying",
      "fan",
      "idle",
      "off",
      "preheating",
      "defrosting",
    ]) {
      climateState.attributes.hvac_action = action;
      expect(climateHvacAction(state, "climate.office")).toBe(action);
    }

    for (const action of ["unknown", "unavailable", ""]) {
      climateState.attributes.hvac_action = action;
      expect(climateHvacAction(state, "climate.office")).toBeUndefined();
    }
    climateState.attributes.hvac_action = undefined as unknown as string;
    expect(climateHvacAction(state, "climate.office")).toBeUndefined();
    expect(climateHvacAction(state, "climate.missing")).toBeUndefined();
  });

  it("uses backend next events when the schedule response provides them", () => {
    const data = baseData(new Date(Date.now() + 3_600_000).toISOString());
    data.next_events = [
      {
        action: ACTION_SET_TEMPERATURE,
        entity_id: "climate.bedroom",
        hvac_mode: "heat",
        start: "22:00",
        temperature: 19,
        weekday: "monday",
        when: "2026-06-15T22:00:00+00:00",
      },
    ];
    const state = host(data);

    expect(overviewNextEvents(state)).toEqual(data.next_events);
  });

  it("uses the effective profile schedule for the frontend fallback", () => {
    vi.setSystemTime(new Date(2026, 5, 8, 10, 0));
    const data = baseData(new Date(2026, 5, 8, 14, 0).toISOString());
    data.zones["climate.office"].override = undefined;
    data.global.active_profile_ids = ["away"];
    data.profiles = [{
      key: "away",
      name: "Away",
      zones: {
        "climate.office": {
          behavior: "schedule",
          schedule: {
            monday: [{ action: ACTION_SET_TEMPERATURE, hvac_mode: "cool", start: "11:00", temperature: 24 }],
          } as any,
        },
      },
    }];

    expect(overviewNextEvents(host(data))[0]).toMatchObject({
      entity_id: "climate.office",
      hvac_mode: "cool",
      start: "11:00",
      temperature: 24,
    });

    data.profiles[0].zones["climate.office"] = { behavior: "pause", action: "none" };
    expect(overviewNextEvents(host(data))).toEqual([]);
    vi.useRealTimers();
  });
});
