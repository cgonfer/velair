// @vitest-environment jsdom

import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import { preconditioningInputsChanged } from "../../src/velair/controllers/card-context";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { HomeAssistant } from "../../src/velair/types";
import { renderComfortView } from "../../src/velair/views/comfort-view";
import { renderPreconditioningView } from "../../src/velair/views/preconditioning-view";

const zone = "climate.lounge";
const globalTemp = "sensor.shared_temperature";
const globalRh = "sensor.shared_humidity";
const local = "sensor.terrace_temperature";

function setup() {
  const globals = { temperature_entity_id: globalTemp, humidity_entity_id: globalRh };
  const comfort = {
    outdoor_comparison_enabled: true,
    outdoor_temperature_entity_id: globalTemp,
    outdoor_humidity_entity_id: null,
    use_global_outdoor_temperature: false,
    use_global_outdoor_humidity: false,
  };
  const preconditioning = {
    enabled: false,
    use_outdoor_temperature: true,
    use_global_outdoor_temperature: false,
    outdoor_temperature_entity_id: local,
  };
  const host = {
    _data: {
      configured_entities: [zone],
      settings: { outdoor_sensors: globals },
      comfort_settings: { [zone]: comfort },
      zones: { [zone]: { enabled: true, schedule: {}, preconditioning } },
      next_events: [],
    },
    _config: {},
    hass: {
      states: {
        [globalTemp]: { state: "12", attributes: { device_class: "temperature", friendly_name: "Station" } },
        [local]: { state: "14", attributes: { device_class: "temperature", friendly_name: "Terrace" } },
        [globalRh]: { state: "54", attributes: { device_class: "humidity", friendly_name: "Garden RH" } },
      },
    },
    _expandedPreconditioningZones: new Set([zone]),
    _expandedComfortZones: new Set([zone]),
    _saveZonePreconditioning: vi.fn(),
    _saveZoneComfort: vi.fn(),
    _entityExists: () => true,
    _temperatureUnit: () => "°C",
    _friendlyEntityName: (id: string) => id,
    _settingsSaving: false,
    _t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  } as unknown as VelairViewHost;
  const container = document.createElement("div");
  function comfortPickers() {
    render(renderComfortView(host, [zone]), container);
    return Array.from(container.querySelectorAll<HTMLSelectElement>(".comfort-outdoor-config-section select"));
  }
  function preconditioningPicker() {
    render(renderPreconditioningView(host, [zone]), container);
    return container.querySelector<HTMLSelectElement>(".preconditioning-sensor-row select")!;
  }
  return { host, comfort, preconditioning, globals, comfortPickers, preconditioningPicker, container };
}

function choose(select: HTMLSelectElement, value: string) {
  select.value = value;
  expect(select.value).toBe(value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function globalOption(select: HTMLSelectElement) {
  return Array.from(select.options).find(option => option.textContent?.includes("useGlobalOutdoorSensor"))!;
}

describe("outdoor sensor selectors", () => {
  it("restores the saved source when a change is rejected", () => {
    const { comfortPickers, preconditioningPicker } = setup();
    const [temp] = comfortPickers();
    choose(temp, globalOption(temp).value);
    expect(comfortPickers()[0].value).toBe(globalTemp);
    const outdoor = preconditioningPicker();
    choose(outdoor, globalOption(outdoor).value);
    expect(preconditioningPicker().value).toBe(local);
  });

  it("keeps a matching local ID local until the user chooses global and allows reverting to that exact ID", () => {
    const { host, comfort, comfortPickers } = setup();
    const [temp, humidity] = comfortPickers();
    expect(temp.value).toBe(globalTemp);
    expect(humidity.value).toBe("");
    choose(temp, globalOption(temp).value);
    expect(host._saveZoneComfort).toHaveBeenCalledWith(zone, { use_global_outdoor_temperature: true });
    comfort.use_global_outdoor_temperature = true;
    expect(comfortPickers()[0].selectedOptions[0].textContent).toContain("useGlobalOutdoorSensor");
    expect(temp.closest("label")?.querySelector("small")?.textContent).toBe("Station");
    choose(temp, globalTemp);
    expect(host._saveZoneComfort).toHaveBeenLastCalledWith(zone, {
      use_global_outdoor_temperature: false, outdoor_temperature_entity_id: globalTemp,
    });
  });

  it("uses only active global humidity for thresholds and freshness and supports opting out", () => {
    const { host, comfort, comfortPickers, globals, container } = setup();
    const humidity = comfortPickers()[1];
    choose(humidity, globalOption(humidity).value);
    expect(host._saveZoneComfort).toHaveBeenCalledWith(zone, { use_global_outdoor_humidity: true });
    comfort.use_global_outdoor_humidity = true;
    comfortPickers();
    const thresholds = () => container.querySelectorAll(".comfort-ventilation-guidance-rows input");
    const freshness = () => container.querySelector(".comfort-freshness-sources")?.textContent;
    expect(thresholds()).toHaveLength(3);
    expect(freshness()).toContain(globalRh);
    globals.humidity_entity_id = "";
    comfortPickers();
    expect(thresholds()).toHaveLength(1);
    expect(freshness()).not.toContain(globalRh);
    expect(humidity.closest("label")?.querySelector("small")?.textContent).toBe("globalOutdoorNotConfigured");
    choose(humidity, "");
    expect(host._saveZoneComfort).toHaveBeenLastCalledWith(zone, {
      use_global_outdoor_humidity: false, outdoor_humidity_entity_id: null,
    });
  });

  it("refreshes the selected Preconditioning source and preserves disabled outdoor context", () => {
    const { host, preconditioning, globals, preconditioningPicker } = setup();
    const select = preconditioningPicker();
    choose(select, globalOption(select).value);
    expect(host._saveZonePreconditioning).toHaveBeenCalledWith(zone, { use_global_outdoor_temperature: true });
    preconditioning.use_global_outdoor_temperature = true;
    expect(preconditioningPicker().closest("label")?.textContent).toContain("Station");
    globals.temperature_entity_id = local;
    expect(preconditioningPicker().closest("label")?.textContent).toContain("Terrace");
    preconditioning.use_outdoor_temperature = false;
    expect(preconditioningPicker().disabled).toBe(true);
    expect(select.value).toBe("");
    preconditioning.use_outdoor_temperature = true;
    choose(preconditioningPicker(), globalTemp);
    expect(host._saveZonePreconditioning).toHaveBeenLastCalledWith(zone, {
      use_global_outdoor_temperature: false, outdoor_temperature_entity_id: globalTemp,
    });
  });

  it("listens to the effective Preconditioning sensor rather than the dormant local choice", () => {
    const { host, preconditioning, globals } = setup();
    preconditioning.enabled = true;
    preconditioning.use_global_outdoor_temperature = true;
    const previous = host.hass!;
    const changes = (id: string) => preconditioningInputsChanged(host, {
      ...previous, states: { ...previous.states, [id]: { ...previous.states[id], state: "30" } },
    } as HomeAssistant, previous);
    expect(changes(globalTemp)).toBe(true);
    expect(changes(local)).toBe(false);
    globals.temperature_entity_id = "";
    expect(changes(local)).toBe(false);
    preconditioning.use_global_outdoor_temperature = false;
    expect(changes(local)).toBe(true);
  });
});
