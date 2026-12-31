// @vitest-environment jsdom

import { render } from "lit";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { VelairOutdoorSensorsSettings } from "../../src/velair/components/outdoor-sensors-settings-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate } from "../../src/velair/i18n";
import type { ApplyOutdoorSensorsRequest, ScheduleResponse } from "../../src/velair/types";
import { renderComfortView } from "../../src/velair/views/comfort-view";
import { renderPreconditioningView } from "../../src/velair/views/preconditioning-view";

const zone = "climate.lounge";
const garden = "sensor.garden";
const patio = "sensor.patio";

function panel() {
  const global = { temperature_entity_id: garden, humidity_entity_id: "sensor.rain" as string | null };
  const comfort = {
    enabled: true, outdoor_comparison_enabled: true,
    outdoor_temperature_entity_id: garden, use_global_outdoor_temperature: false,
    outdoor_humidity_entity_id: null, use_global_outdoor_humidity: true,
  };
  const preconditioning = {
    enabled: false, use_outdoor_temperature: true,
    outdoor_temperature_entity_id: patio, use_global_outdoor_temperature: true,
  };
  const saveComfort = vi.fn();
  const savePreconditioning = vi.fn();
  const host = {
    _data: {
      configured_entities: [zone], settings: { outdoor_sensors: global },
      zones: { [zone]: { enabled: true, schedule: {}, comfort, preconditioning } },
      next_events: [], preconditioning_learning: {},
    },
    hass: {
      language: "es", config: { unit_system: { temperature: "°C" } },
      states: {
        [garden]: { state: "12", attributes: { device_class: "temperature", friendly_name: "Garden" } },
        [patio]: { state: "16", attributes: { device_class: "temperature", friendly_name: "Patio" } },
        "sensor.rain": { state: "60", attributes: { device_class: "humidity", friendly_name: "Rain" } },
      },
    },
    _expandedComfortZones: new Set([zone]),
    _expandedPreconditioningZones: new Set([zone]),
    _entityExists: () => true,
    _orderedZoneIds: (ids: string[]) => ids,
    _friendlyEntityName: () => "Lounge",
    _formatTemperature: (value: number) => value + " °C",
    _temperatureUnit: () => "°C",
    _settingsSaving: false,
    _saveZoneComfort: saveComfort,
    _saveZonePreconditioning: savePreconditioning,
    _t: translate.bind(null, "es"),
  } as unknown as VelairViewHost;
  const root = document.createElement("div");
  function draw() {
    render([renderComfortView(host, [zone]), renderPreconditioningView(host, [zone])], root);
    const [temperature, humidity] = root.querySelectorAll<HTMLSelectElement>(".comfort-outdoor-config-rows select");
    const preparation = root.querySelector<HTMLSelectElement>(".preconditioning-sensor-row select")!;
    return { temperature, humidity, preparation };
  }
  return { comfort, global, preconditioning, saveComfort, savePreconditioning, draw, root };
}

function select(picker: HTMLSelectElement, value: string) {
  picker.value = value;
  expect(picker.value).toBe(value);
  picker.dispatchEvent(new Event("change"));
}

function expectGlobalSource(picker: HTMLSelectElement, source: string) {
  expect(picker.selectedOptions[0].textContent?.trim()).toBe(translate("es", "useGlobalOutdoorSensor"));
  const hint = picker.closest("label")?.querySelector("small.comfort-selected-entity, small.preconditioning-global-source");
  expect(hint?.textContent?.trim()).toBe(source);
  expect(hint?.closest("[hidden], [aria-hidden=true]")).toBeNull();
}

describe("outdoor sensor references on the two zone screens", () => {
  it("distinguishes a matching local ID from an explicit reference and sends only the selected change", () => {
    const view = panel();
    const { temperature, humidity, preparation } = view.draw();
    const label = translate("es", "useGlobalOutdoorSensor");
    expect(label).not.toBe("useGlobalOutdoorSensor");
    expect(temperature.value).toBe(garden);
    expect(temperature.closest("label")?.querySelector("small.comfort-selected-entity")).toBeNull();
    expectGlobalSource(humidity, "Rain");
    expectGlobalSource(preparation, "Garden");
    const choice = Array.from(temperature.options).find(option => option.textContent?.includes(label))!;
    expect(choice.disabled).toBe(false);
    select(temperature, choice.value);
    expect(view.saveComfort.mock.calls).toEqual([[zone, { use_global_outdoor_temperature: true }]]);
    expect(view.savePreconditioning).not.toHaveBeenCalled();
    view.comfort.use_global_outdoor_temperature = true;
    view.global.temperature_entity_id = patio;
    const updated = view.draw();
    expectGlobalSource(updated.temperature, "Patio");
    expectGlobalSource(updated.preparation, "Patio");
    select(updated.preparation, garden);
    expect(view.savePreconditioning.mock.calls).toEqual([[zone, {
      use_global_outdoor_temperature: false, outdoor_temperature_entity_id: garden,
    }]]);
    expect(view.saveComfort).toHaveBeenCalledTimes(1);
  });

  it("updates humidity guidance when the global is cleared and allows opting out", () => {
    const view = panel();
    view.draw();
    const guidanceInputs = () => view.root.querySelectorAll(".comfort-ventilation-guidance-rows input");
    expect(guidanceInputs()).toHaveLength(3);
    view.global.humidity_entity_id = null;
    const { humidity, temperature } = view.draw();
    expect(guidanceInputs()).toHaveLength(1);
    expectGlobalSource(humidity, translate("es", "globalOutdoorNotConfigured"));
    expect(humidity.selectedOptions[0].disabled).toBe(true);
    expect(humidity.disabled).toBe(false);
    expect(temperature.value).toBe(garden);
    expect(view.saveComfort).not.toHaveBeenCalled();
    select(humidity, "sensor.rain");
    expect(view.saveComfort.mock.calls).toEqual([[zone, {
      use_global_outdoor_humidity: false, outdoor_humidity_entity_id: "sensor.rain",
    }]]);
    expect(view.savePreconditioning).not.toHaveBeenCalled();
  });
});

const room = "group.day", other = "climate.study", external = "climate.guest", bedroom = "climate.bedroom";
const open = "[data-action=apply-to-zones]";
const submit = "dialog button.primary";
const comfortView = "[data-feature=comfort]";
const preparationView = "[data-feature=preconditioning]";
const allComfort = "input[data-all=comfort]";
const allPreparation = "input[data-all=preconditioning]";
const field = (id: string, key: string) => `input[data-zone="${id}"][data-field="${key}"]`;
const mixedReplacement = 'input[data-zone="group.day"][data-replace=comfort_temperature]';

async function outdoorEditor(humidity: string | null = "sensor.rain") {
  const proto = HTMLDialogElement.prototype;
  const descriptors = Object.getOwnPropertyDescriptors(proto);
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  const element = new VelairOutdoorSensorsSettings();
  onTestFinished(() => {
    element.remove();
    for (const key of ["showModal", "close"] as const) {
      if (descriptors[key]) Object.defineProperty(proto, key, descriptors[key]);
      else Reflect.deleteProperty(proto, key);
    }
  });
  const data = {
    configured_entities: [zone, other, external, bedroom], control_units: [room, external, bedroom],
    room_groups: { [room]: { name: "Day", members: [zone, other] } },
    zones: {
      [room]: {}, [external]: { execution: { type: "external" } },
      [bedroom]: { preconditioning: { outdoor_temperature_entity_id: patio } },
    },
    comfort_settings: {
      [zone]: { outdoor_temperature_entity_id: patio },
      [other]: { outdoor_temperature_entity_id: garden },
      [bedroom]: { use_global_outdoor_temperature: true },
    },
    settings: { outdoor_sensors: { temperature_entity_id: garden, humidity_entity_id: humidity } },
    configuration_revision: 15,
  } as unknown as ScheduleResponse;
  const send = vi.fn(async (_request: ApplyOutdoorSensorsRequest) => ({ ...data, configuration_revision: 16 }));
  const apply = vi.fn();
  element.host = {
    _t: translate.bind(null, "es"),
    hass: { states: {}, connection: { sendMessagePromise: send } },
    _applyScheduleData: apply,
  } as unknown as VelairViewHost;
  element.data = data;
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  root.querySelector("details")!.open = true;
  const click = async (selector: string) => {
    root.querySelector<HTMLElement>(selector)!.click();
    await element.updateComplete;
  };
  const checked = (selector: string) => root.querySelector<HTMLInputElement>(selector)!.checked;
  await click(open);
  return { root, click, checked, send, apply, element };
}

it("discards cancelled replacement consent and keeps a scoped group selection across a failed save", async () => {
  const { root, click, checked, send, apply, element } = await outdoorEditor(null);
  expect(root.querySelector("input[data-field=comfort_humidity]")).toBeNull();
  expect(root.querySelector(submit)).toHaveProperty("disabled", true);
  await click(field(room, "comfort_temperature"));
  expect(root.querySelector(mixedReplacement)?.closest("label")?.textContent).toContain(patio);
  expect(root.querySelector("dialog [role=status]")?.textContent)
    .toContain(translate("es", "outdoorSensorsPreview", { count: 1 }));
  await click(mixedReplacement);
  expect(checked(mixedReplacement)).toBe(true);
  expect(root.querySelector("dialog [role=status]")?.textContent)
    .toContain(translate("es", "outdoorSensorsPreview", { count: 2 }));
  await click("dialog button.secondary");
  expect(send).not.toHaveBeenCalled();
  await click(open);
  expect(root.querySelector("dialog input:enabled:checked")).toBeNull();
  await click(field(room, "comfort_temperature"));
  expect(checked(mixedReplacement)).toBe(false);
  send.mockRejectedValueOnce({ message: "Disk unavailable" });
  await click(submit);
  await element.updateComplete;
  expect(root.querySelector("dialog [role=alert]")?.textContent).toContain("Disk unavailable");
  expect(apply).not.toHaveBeenCalled();
  await click(submit);
  const expected = {
    type: "velair/apply_outdoor_sensors", expected_revision: 15,
    assignments: [{ zone_id: room, field: "comfort_temperature", replace_custom: false }],
  };
  expect(send.mock.calls).toEqual([[expected], [expected]]);
  expect(apply).toHaveBeenCalledTimes(1);
});

it("returns keyboard focus to Apply to zones on Escape and after an asynchronous save", async () => {
  const { root, click, send, element } = await outdoorEditor();
  const launcher = root.querySelector<HTMLButtonElement>(open)!;
  root.querySelector<HTMLInputElement>(allComfort)!.focus();
  root.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true }));
  await element.updateComplete;
  expect(root.activeElement).toBe(launcher);
  expect(send).not.toHaveBeenCalled();
  await click(open);
  await click(preparationView);
  await click(field(bedroom, "preconditioning_temperature"));
  root.querySelector<HTMLButtonElement>(submit)!.focus();
  await click(submit);
  await element.updateComplete;
  expect(root.querySelector("dialog")).toBeNull();
  expect(root.activeElement).toBe(launcher);
});

it("selects and clears each feature independently including local overrides and excluding linked or externally controlled preparation", async () => {
  const { root, checked, click, send } = await outdoorEditor();
  expect(root.querySelector("dialog input:enabled:checked")).toBeNull();
  expect(root.querySelector(field(external, "preconditioning_temperature"))).toBeNull();
  const linked = root.querySelector(field(bedroom, "comfort_temperature"));
  expect(linked).toHaveProperty("disabled", true);
  expect(linked?.closest("label")?.textContent).toContain(translate("es", "outdoorSensorsLinked"));
  expect(root.querySelector("input[data-field=preconditioning_humidity]")).toBeNull();
  await click(preparationView);
  expect(root.querySelector(field(external, "preconditioning_temperature"))).toBeNull();
  await click(allPreparation);
  expect(checked(field(room, "preconditioning_temperature"))).toBe(true);
  expect(checked(field(bedroom, "preconditioning_temperature"))).toBe(true);
  await click(comfortView);
  expect(checked(allComfort)).toBe(false);
  await click(allComfort);
  expect(checked(field(room, "comfort_temperature"))).toBe(true);
  expect(checked(mixedReplacement)).toBe(true);
  expect(checked(field(external, "comfort_temperature"))).toBe(true);
  expect(checked(field(bedroom, "comfort_humidity"))).toBe(true);
  await click(preparationView);
  expect(checked(field(room, "preconditioning_temperature"))).toBe(true);
  await click(allPreparation);
  expect(checked(field(room, "preconditioning_temperature"))).toBe(false);
  expect(checked(field(bedroom, "preconditioning_temperature"))).toBe(false);
  await click(comfortView);
  expect(checked(allComfort)).toBe(true);
  await click(allComfort);
  expect(root.querySelector("dialog input:enabled:checked")).toBeNull();
  expect(root.querySelector(submit)).toHaveProperty("disabled", true);
  expect(send).not.toHaveBeenCalled();
});

it("sends a single exact request for overlapping zones, mixed-group and individual replacement consent", async () => {
  const { click, send, apply, element } = await outdoorEditor();
  await click(field(external, "comfort_humidity"));
  await click(field(room, "comfort_temperature"));
  await click(mixedReplacement);
  await click(preparationView);
  await click(field(room, "preconditioning_temperature"));
  await click(field(bedroom, "preconditioning_temperature"));
  await click(submit);
  await element.updateComplete;
  expect(send).toHaveBeenCalledExactlyOnceWith({
    type: "velair/apply_outdoor_sensors", expected_revision: 15,
    assignments: expect.arrayContaining([
      { zone_id: external, field: "comfort_humidity", replace_custom: false },
      { zone_id: room, field: "comfort_temperature", replace_custom: true },
      { zone_id: room, field: "preconditioning_temperature", replace_custom: false },
      { zone_id: bedroom, field: "preconditioning_temperature", replace_custom: true },
    ]),
  });
  expect(send.mock.calls[0][0].assignments).toHaveLength(4);
  expect(apply).toHaveBeenCalledTimes(1);
});
