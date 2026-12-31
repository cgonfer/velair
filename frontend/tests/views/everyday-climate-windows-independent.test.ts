// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const office = "climate.office";
const loft = "climate.loft";
const officeEast = "binary_sensor.office_east";
const officeWest = "binary_sensor.office_west";
const loftDoor = "binary_sensor.loft_door";
const porchDoor = "binary_sensor.porch_door";
const unknown = "binary_sensor.unknown_window";
const offline = "binary_sensor.offline_window";
const missing = "binary_sensor.replaced_contact";
const otherClass = "binary_sensor.office_motion";
const invalidDomain = "sensor.window_status";
const invalidId = "binary_sensor.invalid.id";
const enabled = { everyday_show_open_windows: true, everyday_show_closed_windows: true };
const pickerName = 'select[name="everyday_window_entities"]';

function fixture() {
  function thermostat(name: string, mode: "heat" | "cool", temperature: number): HassState {
    return {
      state: mode,
      attributes: {
        friendly_name: name, hvac_modes: ["off", mode], hvac_action: mode === "heat" ? "heating" : "cooling",
        current_temperature: temperature, temperature, min_temp: 8, max_temp: 32, supported_features: 1,
      },
    };
  }
  function contact(name: string, state: string, device_class: string): HassState {
    return { state, attributes: { friendly_name: name, device_class } };
  }
  const states: Record<string, HassState> = {
    [office]: thermostat("Office radiator", "heat", 21),
    [loft]: thermostat("Loft heat pump", "cool", 24),
    [officeEast]: contact("East sash", "on", "window"),
    [officeWest]: contact("West sash", "off", "window"),
    [loftDoor]: contact("Loft balcony", "open", "door"),
    [porchDoor]: contact("Porch side", "closed", "opening"),
    [unknown]: contact("Unknown reading", "unknown", "window"),
    [offline]: contact("Offline reading", "unavailable", "window"),
    [otherClass]: contact("Office motion", "on", "motion"),
    [invalidDomain]: contact("Misconfigured reading", "on", "window"),
    [invalidId]: contact("Invalid ID reading", "on", "window"),
  };
  const thermostats = [office, loft];
  const runtime: ZoneRuntimeStatus = {
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: 21,
  };
  const schedule = {
    configured_entities: thermostats, configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running",
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    active_overrides: {}, next_events: [], next_event: null,
    settings: { first_weekday: "monday", zone_order: thermostats },
    zones: Object.fromEntries(thermostats.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(thermostats.map(id => [id, runtime])),
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async () => undefined);
  const callApi = vi.fn(async () => undefined);
  const sendMessagePromise = vi.fn(async () => schedule);
  const subscribeMessage = vi.fn(async (
    listener: (event: { loaded: boolean; schedule: ScheduleResponse }) => void,
    message: { type: string },
  ) => {
    if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
    return () => {};
  });
  const hass = {
    states, callService, callApi, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    entities: {
      [office]: { device_id: "office_thermostat" },
      [loft]: { area_id: "loft", device_id: "office_thermostat" },
      [officeEast]: { device_id: "office_contact" },
      [officeWest]: { area_id: "office" },
      [loftDoor]: { area_id: "loft" },
      [porchDoor]: { area_id: "porch" },
    },
    devices: { office_thermostat: { area_id: "office" }, office_contact: { area_id: "office" } },
    areas: { office: { name: "Home office" }, loft: { name: "Upper loft" }, porch: { name: "Side porch" } },
    connection: { sendMessagePromise, subscribeMessage, addEventListener: vi.fn(), removeEventListener: vi.fn() },
  } as unknown as HomeAssistant;
  return { hass, callService, callApi, sendMessagePromise, subscribeMessage };
}

function config(overrides: Partial<VelairCardConfig> = {}): VelairCardConfig {
  return { type: "custom:velair-card", view: "climate-everyday", entities: [office, loft], ...overrides };
}

function mountCard(hass: HomeAssistant, settings: VelairCardConfig): VelairCard {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(settings);
  card.hass = hass;
  document.body.append(card);
  return card;
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, selector).not.toBeNull();
  return element!;
}

async function everydayRoot(card: VelairCard): Promise<ShadowRoot> {
  return vi.waitFor(() => {
    const root = card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot;
    expect(root?.querySelector(".everyday")).not.toBeNull();
    expect(root).toBeTruthy();
    return root!;
  });
}

function words(element: Node): string {
  return (element.textContent ?? "").trim().replace(/\s+/g, " ");
}

function indicator(root: ParentNode, group: "open" | "closed"): HTMLButtonElement | undefined {
  return root.querySelector<HTMLButtonElement>(`button[id$="windows-${group}-trigger"]`) ?? undefined;
}

async function expectCounts(root: ParentNode, open: number, closed: number) {
  await vi.waitFor(() => {
    for (const [group, count] of [["open", open], ["closed", closed]] as const) {
      const button = indicator(root, group);
      if (count === 0) {
        expect(button, `${group} indicator`).toBeUndefined();
      } else {
        expect(button, `${group} indicator`).toBeTruthy();
        expect(words(button!)).toBe(String(count));
        expect(button!.querySelector("ha-icon, svg")).not.toBeNull();
      }
    }
  });
}

function tooltip(root: ShadowRoot, button: HTMLButtonElement): HTMLElement {
  const control = button.getAttribute("aria-controls");
  expect(control).toBeTruthy();
  expect(button.getAttribute("aria-describedby")).toBe(control);
  const popup = root.getElementById(control!);
  expect(popup?.getAttribute("role")).toBe("tooltip");
  return popup!;
}

function expectNames(popup: HTMLElement, names: string[]) {
  const blocks = [...popup.querySelectorAll('[role="paragraph"]')].map(words);
  expect(blocks.toSorted()).toEqual(names.toSorted());
  expect(words(popup)).toBe(blocks.join(""));
  expect(popup.getAttribute("aria-labelledby")).toBeNull();
}

async function mountEditor(hass: HomeAssistant, settings: VelairCardConfig) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved = settings;
  const changes = vi.fn((event: Event) => {
    saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
  });
  editor.setConfig(settings);
  editor.hass = hass;
  editor.addEventListener("config-changed", changes);
  document.body.append(editor);
  await vi.waitFor(() => expect(words(editor.shadowRoot!)).toContain("Office radiator"));
  return { editor, root: editor.shadowRoot!, changes, get saved() { return saved; } };
}

afterEach(() => document.body.replaceChildren());

describe("Everyday window indicators", () => {
  it("keeps defaults and flags independent, counts each valid state once and hides empty groups", async () => {
    const mock = fixture();
    const settings = config({
      everyday_window_entities: { [office]: [
        officeEast, officeEast, officeWest, loftDoor, porchDoor, unknown, offline, missing, invalidDomain, invalidId,
      ] },
    });
    const card = mountCard(mock.hass, settings);
    const root = await everydayRoot(card);
    await expectCounts(root, 0, 0);

    card.setConfig({ ...settings, everyday_show_open_windows: true, everyday_show_closed_windows: false });
    await expectCounts(root, 2, 0);
    card.setConfig({ ...settings, everyday_show_open_windows: false, everyday_show_closed_windows: true });
    await expectCounts(root, 0, 2);
    card.setConfig({ ...settings, ...enabled });
    await expectCounts(root, 2, 2);
    const icon = (group: "open" | "closed") => required(indicator(root, group)!, "ha-icon, svg").outerHTML;
    expect(icon("open")).not.toBe(icon("closed"));

    card.setConfig({ ...settings, ...enabled, everyday_window_entities: { [office]: [officeWest, missing] } });
    await expectCounts(root, 0, 1);
    card.setConfig({ ...settings, ...enabled, everyday_window_entities: { [office]: [unknown, offline, missing] } });
    await expectCounts(root, 0, 0);
    card.setConfig({ ...settings, ...enabled, everyday_window_entities: {} });
    await expectCounts(root, 0, 0);
  });

  it("isolates card and physical thermostat mappings and stays read-only across sensor-only changes", async () => {
    const mock = fixture();
    const card = mountCard(mock.hass, config({
      ...enabled, everyday_window_entities: { [office]: [officeEast], [loft]: [loftDoor, porchDoor] },
    }));
    const otherCard = mountCard(mock.hass, config({
      ...enabled, everyday_window_entities: { [office]: [officeWest] },
    }));
    const root = await everydayRoot(card);
    const otherRoot = await everydayRoot(otherCard);
    await expectCounts(root, 1, 0);
    await expectCounts(otherRoot, 0, 1);

    required<HTMLButtonElement>(root, `button[data-thermostat="${loft}"]`).click();
    await expectCounts(root, 1, 1);
    await expectCounts(otherRoot, 0, 1);
    required<HTMLButtonElement>(root, `button[data-thermostat="${office}"]`).click();
    await expectCounts(root, 1, 0);

    const readsBefore = mock.sendMessagePromise.mock.calls.length;
    const subscriptionsBefore = mock.subscribeMessage.mock.calls.length;
    const initial = mock.hass.states[officeEast];
    card.hass = { ...mock.hass, states: { ...mock.hass.states, [officeEast]: { ...initial, state: "off" } } };
    await expectCounts(root, 0, 1);
    card.hass = { ...mock.hass, states: { ...mock.hass.states, [officeEast]: { ...initial, state: "unavailable" } } };
    await expectCounts(root, 0, 0);
    card.hass = mock.hass;
    await expectCounts(root, 1, 0);
    expect(mock.sendMessagePromise).toHaveBeenCalledTimes(readsBefore);
    expect(mock.subscribeMessage).toHaveBeenCalledTimes(subscriptionsBefore);
    expect(mock.callApi).not.toHaveBeenCalled();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("uses accessible name-only tooltips and refreshes an open tooltip on a rename alone", async () => {
    const mock = fixture();
    const card = mountCard(mock.hass, config({
      ...enabled, everyday_window_entities: { [office]: [officeEast, loftDoor, officeWest, porchDoor, unknown] },
    }));
    const root = await everydayRoot(card);
    await expectCounts(root, 2, 2);
    const open = indicator(root, "open")!;
    const closed = indicator(root, "closed")!;
    expect(open.getAttribute("aria-label")).toMatch(/\b2\s+open\b/i);
    expect(closed.getAttribute("aria-label")).toMatch(/\b2\s+closed\b/i);
    expect(open.tabIndex).toBe(0);
    expect(closed.tabIndex).toBe(0);
    const openPopup = tooltip(root, open);
    const closedPopup = tooltip(root, closed);

    open.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    await vi.waitFor(() => expect(open.getAttribute("aria-expanded")).toBe("true"), { timeout: 1_500 });
    expectNames(openPopup, ["East sash", "Loft balcony"]);
    expect(closed.getAttribute("aria-expanded")).toBe("false");
    open.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    expect(open.getAttribute("aria-expanded")).toBe("false");

    closed.focus();
    expect(root.activeElement).toBe(closed);
    expect(closed.getAttribute("aria-expanded")).toBe("true");
    expectNames(closedPopup, ["West sash", "Porch side"]);
    closed.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(closed.getAttribute("aria-expanded")).toBe("false");
    expect(root.activeElement).toBe(closed);

    const readsBefore = mock.sendMessagePromise.mock.calls.length;
    open.click();
    expect(open.getAttribute("aria-expanded")).toBe("true");
    const initial = mock.hass.states[officeEast];
    card.hass = {
      ...mock.hass,
      states: { ...mock.hass.states, [officeEast]: { ...initial, attributes: { ...initial.attributes, friendly_name: "Garden sash" } } },
    };
    await vi.waitFor(() => expectNames(openPopup, ["Garden sash", "Loft balcony"]));
    expect(open.getAttribute("aria-expanded")).toBe("true");
    open.click();
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(mock.sendMessagePromise).toHaveBeenCalledTimes(readsBefore);
    expect(mock.callApi).not.toHaveBeenCalled();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("offers suited contacts in area order and preserves them across all four display settings", async () => {
    const mock = fixture();
    const settings = config({ everyday_window_entities: { [office]: [missing, otherClass], [loft]: [porchDoor] } });
    const { [invalidId]: _malformed, ...validStates } = mock.hass.states;
    const ui = await mountEditor({ ...mock.hass, states: validStates }, settings);
    const display = required<HTMLSelectElement>(ui.root, 'select[name="everyday_window_display"]');
    const section = display.closest("details")!;
    expect(words(required(section, '[data-everyday-group="windows"] .section-label'))).toBe("Windows and doors");
    required<HTMLElement>(section, "summary").click();
    expect(display.value).toBe("none");
    expect([...display.options].map(option => [option.value, words(option)])).toEqual([
      ["none", "None"], ["open", "Open windows"], ["closed", "Closed windows"], ["both", "Open and closed windows"],
    ]);
    expect(ui.changes).not.toHaveBeenCalled();

    const chooseDisplay = async (value: string) => {
      display.value = value;
      display.dispatchEvent(new Event("change", { bubbles: true }));
      await ui.editor.updateComplete;
    };
    const picker = (id: string) => required<HTMLSelectElement>(section, `${pickerName}[data-entity="${id}"]`);
    expect(section.querySelector(pickerName)).toBeNull();
    await chooseDisplay("open");
    const officePicker = picker(office);
    required<HTMLElement>(officePicker.closest("details")!, "summary").click();
    expect(ui.saved.everyday_show_open_windows).toBe(true);
    expect(ui.saved.everyday_show_closed_windows).not.toBe(true);
    expect(picker(office)).toBe(officePicker);
    const loftPicker = picker(loft);
    const choices = (select: HTMLSelectElement) => [...select.options].filter(option => option.value);
    expect(ui.root.querySelectorAll(pickerName)).toHaveLength(2);
    expect(choices(officePicker).slice(0, 2).map(option => option.value).toSorted()).toEqual([officeEast, officeWest]);
    expect(choices(officePicker).map(option => option.value).toSorted()).toEqual(
      [officeEast, officeWest, loftDoor, porchDoor, unknown, offline].toSorted(),
    );
    expect(choices(loftPicker)[0].value).toBe(loftDoor);
    expect(words(choices(officePicker).find(option => option.value === officeEast)!)).toMatch(/East sash.*Home office.*binary_sensor\.office_east/);
    expect(words(choices(loftPicker)[0])).toMatch(/Loft balcony.*Upper loft.*binary_sensor\.loft_door/);

    const removeButton = (id: string, contact: string) => [...picker(id).parentElement!.querySelectorAll<HTMLButtonElement>("button")]
      .find(button => button.getAttribute("aria-label")?.includes(contact));
    expect(removeButton(office, missing)?.matches(".icon-button.danger")).toBe(true);
    expect(removeButton(office, missing)?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:trash-can");
    expect(removeButton(office, otherClass)?.getAttribute("aria-label")).toContain("Office motion");
    expect(removeButton(loft, otherClass)).toBeUndefined();
    officePicker.value = officeEast;
    officePicker.dispatchEvent(new Event("change", { bubbles: true }));
    await ui.editor.updateComplete;
    const mapping = { [office]: [missing, otherClass, officeEast], [loft]: [porchDoor] };
    expect(ui.saved.everyday_window_entities).toEqual(mapping);
    expect(choices(picker(office)).map(option => option.value)).not.toContain(officeEast);

    await chooseDisplay("both");
    expect(ui.saved.everyday_show_closed_windows).toBe(true);
    expect(ui.saved.everyday_show_open_windows).toBe(true);
    await chooseDisplay("closed");
    expect(ui.saved.everyday_show_open_windows).not.toBe(true);
    expect(ui.saved.everyday_show_closed_windows).toBe(true);
    expect(picker(office)).toBeTruthy();
    await chooseDisplay("none");
    expect(ui.saved.everyday_show_open_windows).toBeUndefined();
    expect(ui.saved.everyday_show_closed_windows).toBeUndefined();
    expect(section.querySelector(pickerName)).toBeNull();
    expect(ui.saved.everyday_window_entities).toEqual(mapping);
    ui.editor.setConfig(ui.saved);
    await ui.editor.updateComplete;
    await chooseDisplay("open");
    expect(ui.saved.everyday_window_entities).toEqual(mapping);
    expect(removeButton(office, missing)).toBeTruthy();
    removeButton(office, missing)!.click();
    await ui.editor.updateComplete;
    expect(removeButton(office, missing)).toBeUndefined();
    removeButton(office, otherClass)!.click();
    await ui.editor.updateComplete;
    expect(removeButton(office, otherClass)).toBeUndefined();
    expect(ui.saved.everyday_window_entities).toEqual({ [office]: [officeEast], [loft]: [porchDoor] });
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("keeps Everyday selections separate from Technical window status", async () => {
    const mock = fixture();
    const settings = config({
      view: "climate", selected_entity: office, climate_window_entities: [officeWest],
      ...enabled, everyday_window_entities: { [office]: [officeEast, loftDoor] },
    });
    const card = mountCard(mock.hass, settings);
    await vi.waitFor(() => expect(words(required(card.shadowRoot!, ".climate-card-context-item.windows"))).toContain("1 closed"));
    const windows = required(card.shadowRoot!, ".climate-card-context-item.windows");
    expect(words(windows)).not.toContain("2 open");
    expect(indicator(card.shadowRoot!, "open")).toBeUndefined();
    expect(indicator(card.shadowRoot!, "closed")).toBeUndefined();
    expect(mock.callService).not.toHaveBeenCalled();
  });
});
