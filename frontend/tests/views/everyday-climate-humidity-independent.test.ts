// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const office = "climate.office";
const attic = "climate.attic";
const basement = "climate.basement";
const officeSensor = "sensor.office_humidity";
const atticSensor = "sensor.attic_relative_humidity";
const absentSensor = "sensor.removed_hygrometer";
const humidityChip = '.measurement[data-kind="humidity"]';
const temperatureChip = '.measurement[data-kind="temperature"]';
const humidityToggle = 'input[name="everyday_show_humidity"]';

function thermostat(name: string, mode: "heat" | "cool", humidity: number): HassState {
  return {
    state: mode,
    attributes: {
      friendly_name: name, hvac_modes: ["off", mode], hvac_action: mode === "heat" ? "heating" : "cooling",
      current_humidity: humidity, current_temperature: 22, temperature: 21,
      min_temp: 8, max_temp: 30, target_temp_step: 0.5, supported_features: 1,
    },
  };
}

function fixture() {
  const states: Record<string, HassState> = {
    [office]: thermostat("Office radiator", "heat", 42),
    [attic]: thermostat("Attic heat pump", "cool", 67),
    [basement]: thermostat("Basement radiator", "heat", 55),
    [officeSensor]: { state: "51", attributes: { friendly_name: "Office hygrometer", device_class: "humidity" } },
    [atticSensor]: { state: "73", attributes: { friendly_name: "Attic hygrometer", unit_of_measurement: " % " } },
    "sensor.outside_temperature": { state: "12", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "input_number.humidity_target": { state: "50", attributes: { unit_of_measurement: "%" } },
  };
  const entities = [office, attic, basement];
  const status: ZoneRuntimeStatus = {
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: 21,
  };
  const schedule = {
    configured_entities: entities, configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running",
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    active_overrides: {}, next_events: [], next_event: null,
    settings: { first_weekday: "monday", zone_order: entities },
    zones: Object.fromEntries(entities.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(entities.map(id => [id, status])),
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async () => undefined);
  const sendMessagePromise = vi.fn(async (_message: { type: string }) => schedule);
  const hass = {
    states, callService, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise,
      subscribeMessage: vi.fn(async (
        listener: (message: { loaded: boolean; schedule: ScheduleResponse }) => void,
        message: { type: string },
      ) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      }),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, callService, sendMessagePromise };
}

function config(overrides: Partial<VelairCardConfig> = {}): VelairCardConfig {
  return {
    type: "custom:velair-card", view: "climate-everyday", entities: [office, attic],
    everyday_thermostat_transition: "instant", ...overrides,
  };
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, selector).not.toBeNull();
  return element!;
}

function label(element: Element): string {
  return (element.textContent ?? "").trim().replace(/\s+/g, " ");
}

function mountCard(hass: HomeAssistant, settings = config()) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(settings);
  card.hass = hass;
  document.body.append(card);
  return card;
}

function everydayRoot(card: VelairCard) {
  return card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot;
}

async function expectHumidity(card: VelairCard, value: string) {
  await vi.waitFor(() => {
    const humidity = everydayRoot(card)?.querySelector(humidityChip);
    expect(humidity?.getAttribute("title")).toBe("Humidity");
    expect(label(humidity!)).toBe(`Humidity ${value}`);
  });
}

async function selectThermostat(card: VelairCard, entity: string) {
  required<HTMLButtonElement>(everydayRoot(card)!, `button[data-thermostat="${entity}"]`).click();
  await card.updateComplete;
}

async function mountEditor(hass: HomeAssistant, settings = config()) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved = settings;
  const changes = vi.fn((event: Event) => {
    saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
  });
  editor.setConfig(settings);
  editor.hass = hass;
  editor.addEventListener("config-changed", changes);
  document.body.append(editor);
  await vi.waitFor(() => {
    const options = editor.shadowRoot?.querySelector(".climate-card-options");
    expect(options?.textContent).toContain("Office radiator");
  });
  return { editor, root: editor.shadowRoot!, changes, get saved() { return saved; } };
}

function sourceSelectors(root: ParentNode): HTMLSelectElement[] {
  return [...root.querySelectorAll<HTMLSelectElement>("select")].filter(
    select => label(select.options[0] ?? select) === "Climate-provided humidity",
  );
}

function options(select: HTMLSelectElement): string[] {
  return [...select.options].map(option => option.value);
}

async function chooseSource(editor: VelairCardEditor, select: HTMLSelectElement, value: string) {
  expect(options(select)).toContain(value);
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await editor.updateComplete;
}

function expectReadOnly(mock: ReturnType<typeof fixture>) {
  expect(mock.callService).not.toHaveBeenCalled();
  expect(mock.sendMessagePromise.mock.calls.map(([message]) => message.type).every(
    type => type === "velair/get_schedule",
  )).toBe(true);
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("Everyday climate humidity sources", () => {
  it("uses built-in humidity by default and isolates external sources between cards and thermostats", async () => {
    const mock = fixture();
    const legacy = mountCard(mock.hass);
    const external = mountCard(mock.hass, config({
      everyday_humidity_entities: { [office]: officeSensor, [attic]: atticSensor },
    }));
    await expectHumidity(legacy, "42 %");
    await expectHumidity(external, "51 %");
    expect(label(required(everydayRoot(external)!, temperatureChip))).toBe(
      label(required(everydayRoot(legacy)!, temperatureChip)),
    );
    expect(required(everydayRoot(external)!, humidityChip).previousElementSibling).toBe(
      required(everydayRoot(external)!, temperatureChip),
    );
    await selectThermostat(legacy, attic);
    await selectThermostat(external, attic);
    await expectHumidity(legacy, "67 %");
    await expectHumidity(external, "73 %");
    expectReadOnly(mock);
  });

  it("updates from sensor-only changes and distinguishes no reading from zero even with an unavailable thermostat", async () => {
    const mock = fixture();
    const card = mountCard(mock.hass, config({
      entities: [office], everyday_humidity_entities: { [office]: officeSensor },
    }));
    const publish = (next: string | undefined, climate = mock.hass.states[office]) => {
      const { [officeSensor]: reading, ...otherStates } = mock.hass.states;
      const states = next === undefined ? otherStates : { ...otherStates, [officeSensor]: { ...reading, state: next } };
      card.hass = { ...mock.hass, states: { ...states, [office]: climate } };
    };

    await expectHumidity(card, "51 %");
    publish("64");
    await expectHumidity(card, "64 %");
    for (const invalid of ["unavailable", "unknown", "broken", "Infinity", "", "  ", undefined]) {
      publish(invalid);
      await expectHumidity(card, "—");
      publish("64");
      await expectHumidity(card, "64 %");
    }

    const offline = { ...mock.hass.states[office], state: "unavailable" };
    publish("64", offline);
    await expectHumidity(card, "64 %");
    publish("0", offline);
    await expectHumidity(card, "0 %");
    publish(undefined, offline);
    await expectHumidity(card, "—");
    expectReadOnly(mock);
  });

  it("offers the same humidity sources as Technical, including a missing selection for just its thermostat", async () => {
    const mock = fixture();
    const technical = await mountEditor(mock.hass, config({
      view: "climate", selected_entity: office, climate_humidity_entity: absentSensor,
    }));
    const everyday = await mountEditor(mock.hass, config({ everyday_humidity_entities: { [office]: absentSensor } }));
    const technicalSources = sourceSelectors(technical.root);
    const everydaySources = sourceSelectors(everyday.root);
    expect(technicalSources).toHaveLength(1);
    expect(everydaySources).toHaveLength(2);
    expect(options(everydaySources[0])).toEqual(["", absentSensor, atticSensor, officeSensor]);
    expect(options(everydaySources[0])).toEqual(options(technicalSources[0]));
    expect(everydaySources[0].value).toBe(absentSensor);
    expect(options(everydaySources[1])).toEqual(["", atticSensor, officeSensor]);
    expect(everydaySources[1].value).toBe("");
    expect(everyday.changes).not.toHaveBeenCalled();

    await chooseSource(everyday.editor, everydaySources[0], officeSensor);
    const states = { ...mock.hass.states };
    delete states[officeSensor];
    everyday.editor.hass = { ...mock.hass, states };
    await everyday.editor.updateComplete;
    expect(options(everydaySources[0])).toEqual(["", officeSensor, atticSensor]);
    expect(everydaySources[0].value).toBe(officeSensor);
    expect(options(everydaySources[1])).toEqual(["", atticSensor]);
    expectReadOnly(mock);
  });

  it("uses the existing localized humidity source labels in the Everyday editor", async () => {
    const mock = fixture();
    const hass = { ...mock.hass, language: "es", locale: { language: "es", time_format: "24" } };
    const technical = await mountEditor(hass, config({ view: "climate", selected_entity: office }));
    const everyday = await mountEditor(hass, config({ entities: [office] }));
    const technicalSelect = required<HTMLSelectElement>(technical.root, 'select[name="climate_humidity_entity"]');
    const everydaySelect = required<HTMLSelectElement>(everyday.root, 'select[name="everyday_humidity_entities"]');
    expect(label(everydaySelect.options[0])).toBe("Humedad proporcionada por el termostato");
    expect(label(everydaySelect.options[0])).toBe(label(technicalSelect.options[0]));
    expect(label(required(everydaySelect.closest("label")!, "span"))).toBe("Origen de la humedad");
  });

  it("round-trips separate sources through card configuration and preserves them while humidity is hidden", async () => {
    const mock = fixture();
    const ui = await mountEditor(mock.hass, config({ climate_humidity_entity: absentSensor }));
    const visibility = required<HTMLInputElement>(ui.root, humidityToggle);
    required<HTMLElement>(visibility.closest("details")!, "summary").click();
    const sources = sourceSelectors(ui.root);
    expect(sources).toHaveLength(2);
    await chooseSource(ui.editor, sources[0], officeSensor);
    await chooseSource(ui.editor, sources[1], atticSensor);
    expect(ui.saved.everyday_humidity_entities).toEqual({ [office]: officeSensor, [attic]: atticSensor });

    visibility.click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_show_humidity).toBe(false);
    expect(sourceSelectors(ui.root)).toHaveLength(0);
    expect(ui.saved.everyday_humidity_entities).toEqual({ [office]: officeSensor, [attic]: atticSensor });
    const serialized: VelairCardConfig = JSON.parse(JSON.stringify(ui.saved));
    const hidden = mountCard(mock.hass, serialized);
    await vi.waitFor(() => {
      expect(everydayRoot(hidden)?.querySelector(temperatureChip)).toBeTruthy();
      expect(everydayRoot(hidden)?.querySelector(humidityChip)).toBeNull();
    });
    ui.editor.remove();
    const reopened = await mountEditor(mock.hass, serialized);
    expect(sourceSelectors(reopened.root)).toHaveLength(0);
    expect(reopened.changes).not.toHaveBeenCalled();
    const showHumidity = required<HTMLInputElement>(reopened.root, humidityToggle);
    required<HTMLElement>(showHumidity.closest("details")!, "summary").click();
    showHumidity.click();
    await reopened.editor.updateComplete;
    const restored = sourceSelectors(reopened.root);
    expect(restored.map(select => select.value)).toEqual([officeSensor, atticSensor]);

    await chooseSource(reopened.editor, restored[0], "");
    expect(reopened.saved.everyday_humidity_entities).toEqual({ [attic]: atticSensor });
    const card = mountCard(mock.hass, reopened.saved);
    await expectHumidity(card, "42 %");
    await selectThermostat(card, attic);
    await expectHumidity(card, "73 %");
    await chooseSource(reopened.editor, restored[1], "");
    expect(reopened.saved.everyday_humidity_entities).toBeUndefined();
    expect(reopened.saved.climate_humidity_entity).toBe(absentSensor);
    expectReadOnly(mock);
  });
});
