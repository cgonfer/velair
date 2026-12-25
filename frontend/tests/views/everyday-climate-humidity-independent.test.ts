// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { ComfortAssessment, ComfortMetricAssessment, HassState, HomeAssistant, ScheduleResponse, ScheduleUpdateMessage, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const office = "climate.office";
const attic = "climate.attic";
const basement = "climate.basement";
const officeSensor = "sensor.office_humidity";
const atticSensor = "sensor.attic_relative_humidity";
const absentSensor = "sensor.removed_hygrometer";
const batterySensor = "sensor.office_battery";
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

function comfortHumidity(overrides: Partial<ComfortMetricAssessment> = {}): ComfortAssessment {
  return {
    enabled: true, condition: "humidity_comfortable", air_quality: "not_monitored", data_quality: "complete", data_issues: [],
    humidity: { metric: "humidity", condition: "comfortable", source: "sensor", entity_id: officeSensor,
      availability: "current", value: 61, ...overrides },
  };
}

function fixture(comfort?: ScheduleResponse["comfort"]) {
  const states: Record<string, HassState> = {
    [office]: thermostat("Office radiator", "heat", 42),
    [attic]: thermostat("Attic heat pump", "cool", 67),
    [basement]: thermostat("Basement radiator", "heat", 55),
    [officeSensor]: { state: "51", attributes: { friendly_name: "Office hygrometer", device_class: "humidity" } },
    [atticSensor]: { state: "73", attributes: { friendly_name: "Attic hygrometer", unit_of_measurement: " % " } },
    [batterySensor]: { state: "95", attributes: { friendly_name: "Office battery", device_class: "battery", unit_of_measurement: "%" } },
    "sensor.signal_quality": { state: "83", attributes: { device_class: "power_factor", unit_of_measurement: "%" } },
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
    comfort,
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async () => undefined);
  const sendMessagePromise = vi.fn(async (_message: { type: string }) => schedule);
  const listeners = new Set<(message: ScheduleUpdateMessage) => void>();
  const hass = {
    states, callService, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise,
      subscribeMessage: vi.fn(async (
        listener: (message: ScheduleUpdateMessage) => void,
        message: { type: string },
      ) => {
        if (message.type === "velair/subscribe_updates") {
          listeners.add(listener);
          listener({ loaded: true, schedule });
        }
        return () => { listeners.delete(listener); };
      }),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, callService, sendMessagePromise, pushComfort(comfort: ScheduleResponse["comfort"]) {
    for (const listener of listeners) listener({ loaded: true, comfort });
  } };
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
  return [...root.querySelectorAll<HTMLSelectElement>('select[name="everyday_humidity_entities"], select[name="climate_humidity_entity"]')];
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
  it("follows live Comfort readings and respects the backup and disabled monitoring", async () => {
    const mock = fixture({ [office]: comfortHumidity() });
    const card = mountCard(mock.hass, config({ everyday_show_comfort: false }));
    const manual = mountCard(mock.hass, config({ everyday_humidity_entities: { [office]: officeSensor } }));
    await expectHumidity(card, "61 %");
    await expectHumidity(manual, "51 %");

    mock.pushComfort({ [office]: comfortHumidity({ value: 65, entity_id: atticSensor }) });
    await expectHumidity(card, "65 %");
    await expectHumidity(manual, "51 %");

    for (const availability of ["stale", "missing", "invalid"] as const) {
      mock.pushComfort({ [office]: comfortHumidity({ availability }) });
      await expectHumidity(card, "—");
    }

    mock.pushComfort({ [office]: comfortHumidity({ value: 43, source: "climate", entity_id: office, using_fallback: true }) });
    await expectHumidity(card, "43 %");
    mock.pushComfort({ [office]: comfortHumidity({ availability: "not_monitored" }) });
    await expectHumidity(card, "42 %");
    mock.pushComfort({ [office]: { ...comfortHumidity(), enabled: false } });
    await expectHumidity(card, "42 %");

    await selectThermostat(card, attic);
    await expectHumidity(card, "67 %");
    expectReadOnly(mock);
  });

  it("explains Automatic for each thermostat and updates its source without saving card settings", async () => {
    const mock = fixture({ [office]: comfortHumidity() });
    const ui = await mountEditor(mock.hass, config({ everyday_humidity_entities: { [office]: officeSensor } }));
    const [officeSelect, atticSelect] = sourceSelectors(ui.root);
    expect(officeSelect.value).toBe(officeSensor);
    expect(officeSelect.getAttribute("aria-describedby")).toBe("everyday-humidity-automatic-help");
    expect(atticSelect.getAttribute("aria-describedby")).toBe("everyday-humidity-automatic-help");
    const automatic = (select: HTMLSelectElement) => label(select.options[0]);
    const displayedId = (select: HTMLSelectElement) => label(required(select.previousElementSibling!, ".humidity-source-selection code"));
    expect(automatic(officeSelect)).toBe(`Automatic · Office hygrometer · ${officeSensor}`);
    expect(automatic(atticSelect)).toBe(`Automatic · Thermostat · ${attic}`);
    expect(displayedId(officeSelect)).toBe(officeSensor);
    expect(displayedId(atticSelect)).toBe(attic);
    const group = required(ui.root, ".climate-card-humidity-source");
    expect(group.querySelectorAll("strong")).toHaveLength(1);
    expect(label(required(group, "strong"))).toBe("Humidity source");
    expect(label(required(officeSelect.previousElementSibling!, "span[id]"))).toBe("Office radiator");
    expect(label(required(atticSelect.previousElementSibling!, "span[id]"))).toBe("Attic heat pump");
    expect(label(required(officeSelect.previousElementSibling!, ".humidity-source-selection"))).toBe(`Source ${officeSensor}`);
    expect(group.textContent).not.toContain("Current source:");
    const info = required<HTMLButtonElement>(group, "button.inline-help");
    info.click();
    expect(info.getAttribute("aria-expanded")).toBe("true");
    expect(label(required(group, '[role="tooltip"]'))).toContain("Automatic follows Comfort");
    info.click();
    expect(info.getAttribute("aria-expanded")).toBe("false");

    mock.pushComfort({ [office]: comfortHumidity({ entity_id: atticSensor }) });
    await vi.waitFor(() => expect(automatic(officeSelect)).toBe(`Automatic · Attic hygrometer · ${atticSensor}`));
    expect(officeSelect.value).toBe(officeSensor);
    expect(displayedId(officeSelect)).toBe(officeSensor);

    await chooseSource(ui.editor, officeSelect, "");
    expect(ui.saved.everyday_humidity_entities).toBeUndefined();
    expect(displayedId(officeSelect)).toBe(atticSensor);
    mock.pushComfort({ [office]: comfortHumidity({ source: "climate", entity_id: office, using_fallback: true }) });
    await vi.waitFor(() => expect(automatic(officeSelect)).toBe(`Automatic · Thermostat · ${office} (Backup in use)`));
    expect(displayedId(officeSelect)).toBe(office);
    mock.pushComfort({ [office]: comfortHumidity({ entity_id: atticSensor }) });
    await vi.waitFor(() => expect(displayedId(officeSelect)).toBe(atticSensor));

    const card = mountCard(mock.hass, ui.saved);
    await expectHumidity(card, "61 %");
    ui.editor.setConfig({ ...ui.saved, view: "supply-live" });
    await ui.editor.updateComplete;
    mock.pushComfort({ [office]: comfortHumidity({ value: 62 }) });
    await expectHumidity(card, "62 %");
    ui.editor.setConfig(ui.saved);
    await vi.waitFor(() => expect(automatic(sourceSelectors(ui.root)[0])).toBe(`Automatic · Office hygrometer · ${officeSensor}`));
    expect(ui.changes).toHaveBeenCalledTimes(1);
    expectReadOnly(mock);
  });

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

  it("updates from sensor-only changes and restores the latest humidity once the thermostat reconnects", async () => {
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
    await vi.waitFor(() => expect(everydayRoot(card)?.querySelector(".everyday-status")).toBeTruthy());
    expect(everydayRoot(card)?.querySelector(humidityChip)).toBeNull();
    publish("0", offline);
    await card.updateComplete;
    expect(everydayRoot(card)?.querySelector(humidityChip)).toBeNull();
    publish("0");
    await expectHumidity(card, "0 %");
    publish(undefined);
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

  it("identifies duplicate humidity sensors by area and ID and puts each thermostat's area first", async () => {
    const mock = fixture({ [office]: comfortHumidity() });
    const unassignedSensor = "sensor.moveable_hygrometer";
    const hass: HomeAssistant = {
      ...mock.hass,
      states: {
        ...mock.hass.states,
        [officeSensor]: { state: "51", attributes: { friendly_name: "Humidity", device_class: "humidity" } },
        [atticSensor]: { state: "73", attributes: { friendly_name: "Humidity", unit_of_measurement: "%" } },
        [unassignedSensor]: { state: "65", attributes: { friendly_name: "Humidity", device_class: "humidity" } },
      },
      entities: {
        [office]: { device_id: "office_radiator" },
        [attic]: { area_id: "attic", device_id: "office_radiator" },
        [officeSensor]: { device_id: "office_sensor" },
        [atticSensor]: { area_id: "attic", device_id: "office_sensor" },
      },
      devices: {
        office_radiator: { area_id: "office" },
        office_sensor: { parent_device_id: "office_radiator" },
      },
      areas: { office: { name: "Office" }, attic: { name: "Attic" } },
    };
    const everyday = await mountEditor(hass);
    const technical = await mountEditor(hass, config({ view: "climate", selected_entity: office }));
    const [officeSelect, atticSelect] = sourceSelectors(everyday.root);
    const [technicalSelect] = sourceSelectors(technical.root);

    expect(options(officeSelect)).toEqual(["", officeSensor, atticSensor, unassignedSensor]);
    expect(options(atticSelect)).toEqual(["", atticSensor, officeSensor, unassignedSensor]);
    expect(options(technicalSelect)).toEqual(options(officeSelect));
    expect([...officeSelect.options].map(option => label(option))).toEqual([
      `Automatic · Humidity · ${officeSensor}`,
      `Humidity · Office · ${officeSensor}`,
      `Humidity · Attic · ${atticSensor}`,
      `Humidity · ${unassignedSensor}`,
    ]);
    expect(everyday.changes).not.toHaveBeenCalled();
    expect(label(required(everyday.root, ".humidity-source-selection code"))).toBe(officeSensor);

    await chooseSource(everyday.editor, officeSelect, officeSensor);
    expect(label(required(everyday.root, ".humidity-source-selection code"))).toBe(officeSensor);
    expectReadOnly(mock);
  });

  it("preserves a previously selected battery until the user chooses another source", async () => {
    const mock = fixture();
    const ui = await mountEditor(mock.hass, config({ everyday_humidity_entities: { [office]: batterySensor } }));
    const [officeSelect, atticSelect] = sourceSelectors(ui.root);

    expect(officeSelect.value).toBe(batterySensor);
    expect(officeSelect.selectedOptions[0].disabled).toBe(true);
    expect(options(atticSelect)).not.toContain(batterySensor);
    expect(ui.changes).not.toHaveBeenCalled();

    await chooseSource(ui.editor, officeSelect, "");
    expect(ui.saved.everyday_humidity_entities).toBeUndefined();
    expect(options(officeSelect)).not.toContain(batterySensor);
    expectReadOnly(mock);
  });

  it("uses the existing localized humidity source labels in the Everyday editor", async () => {
    const mock = fixture();
    const hass = { ...mock.hass, language: "es", locale: { language: "es", time_format: "24" } };
    const technical = await mountEditor(hass, config({ view: "climate", selected_entity: office }));
    const everyday = await mountEditor(hass, config({ entities: [office] }));
    const technicalSelect = required<HTMLSelectElement>(technical.root, 'select[name="climate_humidity_entity"]');
    const everydaySelect = required<HTMLSelectElement>(everyday.root, 'select[name="everyday_humidity_entities"]');
    expect(label(everydaySelect.options[0])).toBe(`Automático · Termostato · ${office}`);
    expect(label(required(everydaySelect.previousElementSibling!, ".humidity-source-selection"))).toBe(`Origen ${office}`);
    expect(label(technicalSelect.options[0])).toBe("Humedad proporcionada por el termostato");
    expect(everydaySelect.getAttribute("aria-labelledby")).toBe("everyday-humidity-source");
    expect(label(required(everyday.root, "#everyday-humidity-source"))).toBe("Origen de la humedad");
    expect(label(required(everyday.root, "#everyday-humidity-automatic-help"))).toContain("Automático usa la fuente de humedad de Confort");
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
