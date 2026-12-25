import { describe, expect, it } from "vitest";

import {
  fanModeOptions,
  entityTemperatureLimitsForHost,
  entityTemperatureStepForHost,
  humidityLimits,
  hvacModeOptions,
  presetModeOptions,
  swingHorizontalModeOptions,
  swingModeOptions,
  temperatureUnitForHost,
  temperatureStep,
} from "../../src/velair/controllers/climate-display";

function host() {
  return {
    _data: {
      configured_entities: ["climate.living_room", "climate.bedroom"],
    },
    _selectedEntity: "climate.living_room",
    hass: {
      states: {
        "climate.living_room": {
          attributes: {
            fan_modes: ["quiet", "auto"],
            humidity: 45,
            max_humidity: 70,
            min_humidity: 30,
            preset_modes: ["eco"],
            swing_horizontal_modes: ["left"],
            swing_modes: ["vertical"],
          },
        },
        "climate.bedroom": {
          attributes: {
            fan_modes: ["auto", "high"],
            preset_modes: ["sleep"],
            swing_modes: ["off"],
          },
        },
      },
    },
  };
}

describe("climate display controller", () => {
  it("uses the stored unit for persisted values while migration is pending", () => {
    const viewHost = {
      _data: {
        temperature_unit: "°C",
        home_assistant_temperature_unit: "°F",
      },
      hass: { config: { unit_system: { temperature: "°F" } } },
    } as any;

    expect(temperatureUnitForHost(viewHost)).toBe("°C");
    expect(temperatureUnitForHost(viewHost, "climate.living_room")).toBe("°C");
  });

  it("prefers the published target step and retains a configured fallback", () => {
    const viewHost = host() as any;
    viewHost._temperatureUnit = () => "°F";
    viewHost.hass.states["climate.living_room"].attributes.target_temp_step = 0.2;

    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.2);

    delete viewHost.hass.states["climate.living_room"].attributes.target_temp_step;
    viewHost._data.zones = {
      "climate.living_room": {
        last_reported_target_temp_step: 0.25,
        target_temp_step_override: 0.5,
      },
    };
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.25);

    delete viewHost._data.zones["climate.living_room"].last_reported_target_temp_step;
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.5);

    delete viewHost._data.zones["climate.living_room"].target_temp_step_override;
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(1);
  });

  it("resolves group fallbacks for members while retaining published and last-known priority", () => {
    const viewHost = host() as any;
    viewHost._temperatureUnit = () => "°C";
    viewHost._data.member_to_unit = { "climate.living_room": "group.family" };
    viewHost._data.room_groups = { "group.family": { members: ["climate.living_room"] } };
    viewHost._data.control_unit_states = { "group.family": { attributes: {} } };
    viewHost._data.zones = {
      "group.family": { target_temp_step_override: 0.5 },
      "climate.living_room": { target_temp_step_override: 1 },
    };
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.5);
    expect(entityTemperatureStepForHost(viewHost, "group.family")).toBe(0.5);

    viewHost._data.zones["group.family"].last_reported_target_temp_step = 0.25;
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.25);
    viewHost._data.control_unit_states["group.family"].attributes.target_temp_step = 0.2;
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(0.2);

    delete viewHost._data.control_unit_states["group.family"].attributes.target_temp_step;
    delete viewHost._data.zones["group.family"].last_reported_target_temp_step;
    delete viewHost._data.zones["group.family"].target_temp_step_override;
    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBe(1);
  });

  it("uses the effective Home Assistant unit for a stale published step", () => {
    const viewHost = host() as any;
    viewHost._temperatureUnit = () => "°F";
    viewHost.hass.states["climate.living_room"].attributes = {
      min_temp: 5,
      max_temp: 35,
      target_temp_step: 0.5,
      unit_of_measurement: "°C",
    };

    expect(entityTemperatureStepForHost(viewHost, "climate.living_room")).toBeCloseTo(0.9);
  });

  it("shares only compatible steps across differently aligned thermostats", () => {
    const viewHost = host() as any;
    const living = "climate.living_room";
    const bedroom = "climate.bedroom";
    viewHost._temperatureUnit = () => "°F";
    viewHost._data.zones = {
      [living]: { target_temp_step_alignment: "zero", target_temp_step_override: 0.5 },
      [bedroom]: {},
    };
    viewHost.hass.states[living].attributes = { min_temp: 44.6, max_temp: 95.1 };
    viewHost.hass.states[bedroom].attributes = { min_temp: 44.6, max_temp: 95.1, target_temp_step: 0.5 };
    viewHost._entityTemperatureLimits = (id: string) => entityTemperatureLimitsForHost(viewHost, id);
    viewHost._entityTemperatureStep = (id: string) => entityTemperatureStepForHost(viewHost, id);
    expect(viewHost._entityTemperatureLimits(living)).toEqual([45, 95]);
    expect(viewHost._entityTemperatureLimits(bedroom)).toEqual([44.6, 95.1]);
    expect(temperatureStep(viewHost, "template")).toBeUndefined();
    viewHost._data.zones[bedroom].target_temp_step_alignment = "zero";
    expect(temperatureStep(viewHost, "template")).toBe(0.5);
  });

  it("uses no template step when managed climates publish different steps", () => {
    const viewHost = host() as any;
    viewHost._entityTemperatureStep = (entityId: string) =>
      entityId === "climate.living_room" ? 0.2 : 0.5;
    viewHost._entityTemperatureLimits = () => [41, 95];

    expect(temperatureStep(viewHost, "template")).toBeUndefined();
  });

  it("uses no template step when equal steps have incompatible minimum anchors", () => {
    const viewHost = host() as any;
    viewHost._entityTemperatureStep = () => 0.9;
    viewHost._entityTemperatureLimits = (entityId: string) =>
      entityId === "climate.living_room" ? [41, 95] : [41.5, 95];

    expect(temperatureStep(viewHost, "template")).toBeUndefined();
  });

  it("uses selected climate options for schedules and all managed options for templates", () => {
    const viewHost = host();

    expect(fanModeOptions(viewHost, "schedule")).toEqual(["auto", "quiet"]);
    expect(presetModeOptions(viewHost, "schedule")).toEqual(["eco"]);
    expect(swingModeOptions(viewHost, "schedule")).toEqual(["vertical"]);
    expect(swingHorizontalModeOptions(viewHost, "schedule")).toEqual(["left"]);
    expect(humidityLimits(viewHost, "schedule")).toEqual([30, 70]);

    expect(fanModeOptions(viewHost, "template")).toEqual(["auto", "high", "quiet"]);
    expect(presetModeOptions(viewHost, "template")).toEqual(["eco", "sleep"]);
    expect(swingModeOptions(viewHost, "template")).toEqual(["off", "vertical"]);
    expect(swingHorizontalModeOptions(viewHost, "template")).toEqual(["left"]);
    expect(humidityLimits(viewHost, "template")).toEqual([30, 70]);
  });

  it("keeps range modes available for a selected range-only climate", () => {
    const viewHost = host() as any;
    viewHost._climateSupportedModes = () => ["heat", "cool", "heat_cool", "auto", "off"];
    viewHost._uniqueModes = (modes: string[]) => [...new Set(modes)];
    viewHost.hass.states["climate.living_room"].attributes.supported_features = 2;

    expect(hvacModeOptions(viewHost, "schedule")).toEqual(["heat", "cool", "heat_cool", "auto", "off"]);
    expect(hvacModeOptions(viewHost, "template")).toEqual(["heat", "cool", "heat_cool", "auto", "off"]);
  });

  it("keeps range modes when the climate also supports a single target", () => {
    const viewHost = host() as any;
    viewHost._climateSupportedModes = () => ["heat", "cool", "heat_cool", "auto", "off"];
    viewHost._uniqueModes = (modes: string[]) => [...new Set(modes)];
    viewHost.hass.states["climate.living_room"].attributes.supported_features = 3;

    expect(hvacModeOptions(viewHost, "schedule")).toEqual(["heat", "cool", "heat_cool", "auto", "off"]);
  });
});
