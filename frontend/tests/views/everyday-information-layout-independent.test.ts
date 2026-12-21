// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const zone = "climate.loft";
const sash = "binary_sensor.loft_window";
const westSash = "binary_sensor.loft_west_window";
const information = '[data-everyday-group="layout"]';
const modeDisplay = 'select[name="everyday_mode_display"]';
const automatic = [
  ["temperature", "humidity", "comfort", "windows_open", "windows_closed"],
  ["room_assist", "preconditioning", "diagnostics", "override"],
];

function config(options: Partial<VelairCardConfig> = {}): VelairCardConfig & { type: string } {
  return {
    type: "custom:velair-card", view: "climate-everyday", selected_entity: zone,
    everyday_window_entities: { [zone]: [sash] }, everyday_show_open_windows: true,
    everyday_show_closed_windows: true, everyday_logo_opens_panel: true, ...options,
  };
}

function fixture(mode: "heat" | "cool", runtime: Partial<ZoneRuntimeStatus> = {}, extra: Partial<ScheduleResponse> = {}) {
  const temperature = mode === "heat" ? 21 : 24;
  const schedule = {
    configured_entities: [zone], configuration_revision: 1, active_overrides: {},
    operational_status: "running", global: { mode: "auto" }, next_events: [], next_event: null,
    settings: { first_weekday: "monday", zone_order: [zone] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [zone]: { enabled: true, schedule: {} } },
    zone_runtime: { [zone]: {
      state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
      target_action: "set_temperature", target_temperature: temperature, ...runtime,
    } },
    comfort: { [zone]: { enabled: true, condition: "comfortable" } },
    ...extra,
  } as unknown as ScheduleResponse;
  const hass = {
    language: "en", locale: { language: "en", time_format: "24" },
    states: {
      [zone]: { state: mode, attributes: {
        friendly_name: "Loft", hvac_modes: ["off", mode], current_temperature: 22, current_humidity: 45,
        supported_features: 1, min_temp: 8, max_temp: 32, temperature,
      } },
      [sash]: { state: "on", attributes: { device_class: "window", friendly_name: "East sash" } },
      [westSash]: { state: "off", attributes: { device_class: "window", friendly_name: "West sash" } },
    },
    callService: vi.fn(async () => undefined),
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: async () => schedule,
      subscribeMessage: async (listener: (value: unknown) => void, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      },
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return hass;
}

function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, selector).not.toBeNull();
  return element!;
}

async function mount(hass: HomeAssistant, settings: VelairCardConfig) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(settings);
  card.hass = hass;
  document.body.append(card);
  const root = await vi.waitFor(() => {
    const view = card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot;
    expect(view?.querySelector(".thermostat-controls")).toBeTruthy();
    return view!;
  });
  return { card, root };
}

async function edit(hass: HomeAssistant, settings: VelairCardConfig) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved = settings;
  editor.setConfig(settings);
  editor.hass = hass;
  const changed = vi.fn();
  editor.addEventListener("config-changed", changed);
  editor.addEventListener("config-changed", event => {
    saved = structuredClone((event as CustomEvent<{ config: VelairCardConfig }>).detail.config);
    editor.setConfig(saved);
  });
  document.body.append(editor);
  const root = editor.shadowRoot!;
  await vi.waitFor(() => expect(root.textContent).toContain("Loft"));
  find(root, '[data-everyday-section="information"] summary').click();
  return {
    editor, root, changed, get saved() { return saved; },
    async click(selector: string) {
      find(root, selector).click();
      await editor.updateComplete;
    },
    async chooseMode(value: "indicator" | "controls" | "hidden") {
      const select = find<HTMLSelectElement>(root, modeDisplay);
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
    },
    examples: () => [...root.querySelectorAll(".information-row")].map(row =>
      [...row.querySelectorAll<HTMLElement>("[data-item]")].map(item => item.dataset.item)),
  };
}

// Inspect the original readings and interactive controls, including their order within each row.
function rows(root: ShadowRoot) {
  return [...root.querySelectorAll(".measurements, .indicators, .information-row")].map(row =>
    [...row.querySelectorAll<HTMLElement>(".measurement, .indicator-button, .override")]
      .map(item => item.dataset.kind ?? item.getAttribute("aria-controls")));
}

afterEach(() => document.body.replaceChildren());

describe("Everyday information layout across card and editor", () => {
  it("explains the icon examples on demand without editing the layout", async () => {
    const ui = await edit(fixture("heat"), config());
    const panel = find(ui.root, information);
    expect(panel.querySelector("[data-move], [data-remove-row]")).toBeNull();
    expect(panel.querySelector('ha-icon[icon*="trash"]')).toBeNull();
    const examples = panel.querySelectorAll("button[data-item]");
    expect(examples).toHaveLength(9);
    for (const example of examples) {
      expect(example.getAttribute("aria-label")?.trim()).toBeTruthy();
      expect(example.querySelector("ha-icon, svg")).not.toBeNull();
    }
    for (const row of panel.querySelectorAll(".information-row")) {
      expect(row.getAttribute("aria-label")).toMatch(/^Row \d+$/);
      expect(row.textContent).not.toMatch(/Row \d+/);
    }
    const help = find(panel, "button[aria-expanded]");
    expect(help.getAttribute("aria-expanded")).toBe("false");
    help.click();
    await ui.editor.updateComplete;
    expect(help.getAttribute("aria-expanded")).toBe("true");
    const details = ui.root.getElementById(help.getAttribute("aria-controls")!);
    expect(details?.textContent).toMatch(/example/i);
    expect(details?.textContent).not.toMatch(/dashed/i);
    help.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await ui.editor.updateComplete;
    expect(help.getAttribute("aria-expanded")).toBe("false");
    expect(ui.changed).not.toHaveBeenCalled();
  });

  it("shows one set of controls after the rows, switches its target and dismisses without saving", async () => {
    const hass = fixture("cool");
    const ui = await edit(hass, config());
    const panel = find(ui.root, information);
    await ui.click('[data-item="temperature"]');
    const lastRow = panel.querySelectorAll(".information-row")[1];
    const controls = find(panel, ".information-move");
    expect(lastRow.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(controls.closest(".information-row")).toBeNull();
    expect(controls.textContent).toContain("Current temperature");
    await ui.click('[data-item="diagnostics"]');
    expect(panel.querySelectorAll("[data-move]")).toHaveLength(4);
    expect(panel.querySelectorAll('[data-item][aria-pressed="true"]')).toHaveLength(1);
    expect(find(panel, '[data-item="diagnostics"]').getAttribute("aria-pressed")).toBe("true");
    expect(find(panel, ".information-move").textContent).toContain("Diagnostics");
    await ui.click('.information-move button[aria-label="Close"]');
    expect(panel.querySelector('[data-move], [data-remove-row], [data-item][aria-pressed="true"]')).toBeNull();
    expect(ui.root.activeElement).toBe(find(panel, '[data-item="diagnostics"]'));
    await ui.click('[data-item="temperature"]');
    expect(find(panel, ".information-move").textContent).toContain("Current temperature");
    const arrow = find(panel, '[data-move="right"]');
    arrow.focus();
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    arrow.dispatchEvent(escape);
    await ui.editor.updateComplete;
    expect(escape.defaultPrevented).toBe(true);
    expect(panel.querySelector("[data-move]")).toBeNull();
    expect(ui.root.activeElement).toBe(find(panel, '[data-item="temperature"]'));
    expect(ui.changed).not.toHaveBeenCalled();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("uses the translated item name and falls back to English for unsupported locales", async () => {
    const hass = fixture("heat");
    const ui = await edit({ ...hass, language: "es", locale: { ...hass.locale, language: "es" } }, config());
    await ui.click('[data-item="humidity"]');
    expect(find(ui.root, ".information-move").textContent).toContain("Humedad");
    ui.editor.hass = { ...hass, language: "zz", locale: { language: "zz" } };
    await ui.editor.updateComplete;
    expect(find(ui.root, ".information-move").textContent).toContain("Humidity");
    expect(ui.changed).not.toHaveBeenCalled();
  });

  it("keeps arrow actions on the selected item as it changes rows and ignores unreachable moves", async () => {
    const ui = await edit(fixture("cool"), config());
    await ui.click('[data-item="temperature"]');
    const arrow = (direction: string) => find<HTMLButtonElement>(ui.root, `[data-move="${direction}"]`);
    for (const direction of ["up", "left"]) {
      expect(arrow(direction).disabled).toBe(true);
      arrow(direction).click();
    }
    expect(ui.changed).not.toHaveBeenCalled();
    await ui.click('[data-move="down"]');
    expect(ui.changed).toHaveBeenCalledTimes(1);
    expect(ui.examples()).toEqual([automatic[0].slice(1), [...automatic[1], "temperature"]]);
    expect(arrow("down").disabled).toBe(true);
    expect(arrow("right").disabled).toBe(true);
    await ui.click('[data-move="left"]');
    expect(ui.changed).toHaveBeenCalledTimes(2);
    expect(ui.saved.everyday_information_rows).toEqual([
      automatic[0].slice(1), ["room_assist", "preconditioning", "diagnostics", "temperature", "override"],
    ]);
    expect(find(ui.root, '[data-item][aria-pressed="true"]').dataset.item).toBe("temperature");
  });

  it("removes a newly added empty row without selecting a reading or changing the other rows", async () => {
    const ui = await edit(fixture("heat"), config());
    await ui.click("[data-add-row]");
    expect(ui.examples()).toEqual([...automatic, []]);
    expect(ui.root.querySelector("[data-move]")).toBeNull();
    expect(ui.root.querySelectorAll("[data-remove-row]")).toHaveLength(1);
    expect(find(ui.root, "[data-remove-row]").getAttribute("aria-label")).toBe("Remove row 3");
    await ui.click("[data-remove-row]");
    expect(ui.changed).toHaveBeenCalledTimes(2);
    expect(ui.saved.everyday_information_rows).toEqual(automatic);
    expect(ui.root.querySelector("[data-remove-row]")).toBeNull();
  });

  it("merges an apparently empty row without deleting its hidden reading", async () => {
    const ui = await edit(fixture("heat"), config({
      everyday_information_layout: "custom", everyday_show_humidity: false,
      everyday_information_rows: [
        ["temperature", "comfort", "windows_open", "windows_closed"], ["humidity"],
        ["room_assist", "preconditioning", "diagnostics", "override"],
      ],
    }));
    expect(ui.examples()[1]).toEqual([]);
    await ui.click('[data-item="diagnostics"]');
    await ui.click(".information-row [data-remove-row]");
    const merged = [["temperature", "comfort", "windows_open", "windows_closed", "humidity"], automatic[1]];
    expect(ui.saved.everyday_information_rows).toEqual(merged);
    expect(ui.changed).toHaveBeenCalledTimes(1);
    await ui.click('input[name="everyday_show_humidity"]');
    expect(ui.examples()).toEqual(merged);
  });

  it.each([
    ["heat", undefined], ["cool", "auto"], ["heat", "classic"], ["cool", "compact"],
  ] as const)("edits the default rows for %s with saved layout %s without reviving inactive rows", async (mode, layout) => {
    const hass = fixture(mode, { state: "preconditioning" });
    const settings = config({
      ...(layout && { everyday_information_layout: layout }),
      everyday_information_rows: [["windows_closed", "mode"], ["humidity", "temperature"]],
      everyday_window_entities: { [zone]: [sash, westSash] }, everyday_mode_display: "indicator",
    });
    const ui = await edit(hass, settings);
    expect(ui.root.querySelector(`${information} select`)).toBeNull();
    const defaults = [
      ["temperature", "humidity", "comfort", "mode", "windows_open", "windows_closed"], automatic[1],
    ];
    expect(ui.examples()).toEqual(defaults);
    expect(ui.root.querySelectorAll("button[data-item][draggable=true]")).toHaveLength(10);
    const { root, card } = await mount(hass, settings);
    expect(rows(root)).toEqual([
      ["temperature", "humidity", "comfort", "operation", "windows-open", "windows-closed"], ["preparing"],
    ]);
    await ui.click('input[name="everyday_logo_opens_panel"]');
    expect(ui.examples()).toEqual(defaults);
    const first = find(ui.root, 'button[data-item="temperature"]');
    first.focus();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    await ui.editor.updateComplete;
    expect(ui.examples()).toEqual(defaults);
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await ui.editor.updateComplete;
    ui.editor.remove();
    const reopened = await edit(hass, ui.saved);
    expect(reopened.examples()).toEqual([
      ["humidity", "temperature", "comfort", "mode", "windows_open", "windows_closed"], automatic[1],
    ]);
    card.setConfig(reopened.saved);
    await vi.waitFor(() => expect(rows(root)).toEqual([
      ["humidity", "temperature", "comfort", "operation", "windows-open", "windows-closed"], ["preparing"],
    ]));
    expect(find<HTMLInputElement>(reopened.root, 'input[name="everyday_logo_opens_panel"]').checked).toBe(false);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("defaults to mode beside the controls and lets the user move the indicator immediately", async () => {
    const hass = fixture("cool", { state: "preconditioning" });
    const ui = await edit(hass, config());
    expect(find<HTMLSelectElement>(ui.root, modeDisplay).selectedOptions[0].text).toBe("Next to controls");
    expect(ui.examples()).toEqual(automatic);
    const { card, root } = await mount(hass, ui.saved);
    expect(find(root, ".thermostat-controls").textContent).toContain("Cool");
    expect(rows(root)).toEqual([["temperature", "humidity", "comfort", "windows-open"], ["preparing"]]);
    await ui.chooseMode("indicator");
    expect(ui.examples()[0]).toEqual(["temperature", "humidity", "comfort", "mode", "windows_open", "windows_closed"]);
    await ui.click('button[data-item="mode"]');
    await ui.click('[data-move="down"]');
    const moved = [automatic[0], [...automatic[1], "mode"]];
    expect(ui.examples()).toEqual(moved);
    card.setConfig(ui.saved);
    await vi.waitFor(() => expect(rows(root)).toEqual([
      ["temperature", "humidity", "comfort", "windows-open"], ["preparing", "operation"],
    ]));
    expect(root.querySelector(".controls-divider")).toBeNull();
    for (const display of ["controls", "hidden"] as const) {
      await ui.chooseMode(display);
      expect(ui.examples()).toEqual(automatic);
      card.setConfig(ui.saved);
      await vi.waitFor(() => {
        expect(rows(root)).toEqual([["temperature", "humidity", "comfort", "windows-open"], ["preparing"]]);
        expect(Boolean(root.querySelector(".controls-divider"))).toBe(display === "controls");
      });
    }
    await ui.chooseMode("indicator");
    expect(ui.examples()).toEqual(moved);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("keeps a single count on the first row and removes either or both empty rows", async () => {
    const hass = fixture("cool", { state: "preconditioning" });
    const countsOnly = config({
      everyday_show_temperature: false, everyday_show_humidity: false, everyday_show_comfort: false,
      everyday_mode_display: "hidden", everyday_show_preconditioning: false,
    });
    const { card, root } = await mount(hass, countsOnly);
    expect(rows(root)).toEqual([["windows-open"]]);
    expect(root.querySelector(".indicators")).toBeNull();
    const none = { ...countsOnly, everyday_show_open_windows: false };
    card.setConfig({ ...none, everyday_show_preconditioning: true });
    await vi.waitFor(() => expect(rows(root)).toEqual([["preparing"]]));
    expect(root.querySelector(".measurements")).toBeNull();
    card.setConfig(none);
    await vi.waitFor(() => expect(rows(root)).toEqual([]));
    expect(root.querySelector(".thermostat-controls")).not.toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("keeps assist, diagnostics and Boost together when the last window becomes unavailable", async () => {
    const hass = fixture("heat", { state: "boost" }, {
      room_sensor_assist: { [zone]: { enabled: true, configured: true, status: "assisting" } },
      diagnostics: { units: { [zone]: { status: "error", issues: [] } } },
    } as unknown as Partial<ScheduleResponse>);
    const { card, root } = await mount(hass, config({
      everyday_show_temperature: false, everyday_show_humidity: false, everyday_show_comfort: false,
    }));
    const statuses = ["assist", "error", "boost"];
    expect(rows(root)).toEqual([["windows-open"], statuses]);
    card.hass = { ...hass, states: { ...hass.states, [sash]: { ...hass.states![sash], state: "unavailable" } } };
    await vi.waitFor(() => expect(rows(root)).toEqual([statuses]));
    card.hass = hass;
    await vi.waitFor(() => expect(rows(root)).toEqual([["windows-open"], statuses]));
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("collapses inactive rows, restores contacts in their saved slots and keeps help attached", async () => {
    const hass = fixture("cool");
    const settings = config({
      everyday_information_layout: "custom",
      everyday_information_rows: [
        ["windows_closed"], ["comfort", "windows_open", "humidity"], [],
        ["room_assist", "preconditioning", "diagnostics", "override"], ["temperature"],
      ],
    });
    const { card, root } = await mount(hass, settings);
    const opened = [["comfort", "windows-open", "humidity"], ["temperature"]];
    expect(rows(root)).toEqual(opened);
    const windowState = (state: string) => {
      card.hass = { ...hass, states: { ...hass.states, [sash]: { ...hass.states![sash], state } } };
    };
    windowState("off");
    await vi.waitFor(() => expect(rows(root)).toEqual([["windows-closed"], ["comfort", "humidity"], ["temperature"]]));
    const closed = find(root, "#windows-closed-trigger");
    closed.focus();
    expect(closed.getAttribute("aria-expanded")).toBe("true");
    expect(root.getElementById(closed.getAttribute("aria-controls")!)?.textContent).toContain("East sash");
    windowState("unavailable");
    await vi.waitFor(() => expect(rows(root)).toEqual([["comfort", "humidity"], ["temperature"]]));
    expect(root.querySelector("#windows-closed")).toBeNull();
    windowState("on");
    await vi.waitFor(() => expect(rows(root)).toEqual(opened));
    find(root, ".comfort-help").click();
    expect(find(root, ".comfort-help").getAttribute("aria-expanded")).toBe("true");
    card.setConfig({ ...settings, everyday_show_temperature: false, everyday_show_humidity: false,
      everyday_show_open_windows: false, everyday_show_comfort: false });
    await vi.waitFor(() => expect(rows(root)).toEqual([]));
    expect(root.querySelector(".thermostat-controls")).not.toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("recovers from a hand-edited layout without losing readings or duplicating help targets", async () => {
    const hass = fixture("heat");
    const malformed = {
      everyday_information_layout: "custom",
      everyday_information_rows: [["windows_open", "obsolete", "humidity"], null, ["windows_open", "humidity"]],
    } as unknown as Partial<VelairCardConfig>;
    const { card, root } = await mount(hass, config(malformed));
    expect(rows(root)).toEqual([["windows-open", "humidity", "temperature", "comfort"]]);
    expect(root.querySelectorAll("#windows-open")).toHaveLength(1);
    card.setConfig(config({ ...malformed, everyday_information_layout: "unknown" } as unknown as VelairCardConfig));
    await vi.waitFor(() => expect(rows(root)).toEqual([["temperature", "humidity", "comfort", "windows-open"]]));
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("keeps a disabled reading in its saved slot through a fresh editor session", async () => {
    const hass = fixture("heat", { state: "preconditioning" });
    const initial = config({
      everyday_information_layout: "custom",
      everyday_window_entities: { [zone]: [sash, westSash] },
      everyday_information_rows: [
        ["windows_closed", "humidity", "preconditioning"], ["diagnostics", "windows_open", "temperature", "comfort"],
        ["override", "room_assist"],
      ],
    });
    const first = await edit(hass, initial);
    expect(first.examples()).toEqual(initial.everyday_information_rows);
    const toggle = 'input[name="everyday_show_humidity"]';
    await first.click(toggle);
    expect(first.examples()[0]).toEqual(["windows_closed", "preconditioning"]);
    expect(first.saved.everyday_information_rows).toEqual(initial.everyday_information_rows);
    expect(first.saved.everyday_show_humidity).toBe(false);
    first.editor.remove();

    const second = await edit(hass, first.saved);
    expect(second.root.querySelector(`${information} select`)).toBeNull();
    const { root, card } = await mount(hass, second.saved);
    expect(rows(root)).toEqual([["windows-closed", "preparing"], ["windows-open", "temperature", "comfort"]]);
    await second.click(toggle);
    expect(second.examples()).toEqual(initial.everyday_information_rows);
    card.setConfig(second.saved);
    await vi.waitFor(() => expect(rows(root)).toEqual([
      ["windows-closed", "humidity", "preparing"], ["windows-open", "temperature", "comfort"],
    ]));
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("restores the original order across reload without changing mode, visibility, or window contacts", async () => {
    const hass = fixture("heat", { state: "preconditioning" });
    const initial = config({
      everyday_information_layout: "custom", everyday_mode_display: "indicator",
      everyday_mode_control: "show", everyday_show_humidity: false,
      everyday_window_entities: { [zone]: [sash, westSash] },
      everyday_information_rows: [
        ["mode", "preconditioning", "humidity"], ["comfort", "windows_open", "temperature"],
        ["room_assist", "windows_closed", "override", "diagnostics"],
      ],
    });
    const ui = await edit(hass, initial);
    expect(ui.examples()[0]).toEqual(["mode", "preconditioning"]);
    await ui.click("[data-reset-rows]");
    ui.editor.remove();
    const reopened = await edit(hass, ui.saved);
    expect(reopened.examples()).toEqual([
      ["temperature", "comfort", "mode", "windows_open", "windows_closed"], automatic[1],
    ]);
    expect(reopened.saved).toMatchObject({
      everyday_mode_display: "indicator", everyday_mode_control: "show", everyday_show_humidity: false,
      everyday_logo_opens_panel: true, everyday_window_entities: initial.everyday_window_entities,
    });
    const { card, root } = await mount(hass, reopened.saved);
    expect(rows(root)).toEqual([
      ["temperature", "comfort", "operation", "windows-open", "windows-closed"], ["preparing"],
    ]);
    await reopened.click('input[name="everyday_show_humidity"]');
    card.setConfig(reopened.saved);
    await vi.waitFor(() => expect(rows(root)).toEqual([
      ["temperature", "humidity", "comfort", "operation", "windows-open", "windows-closed"], ["preparing"],
    ]));
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("shows guidance until an item is enabled, then restores its saved row for editing", async () => {
    const hass = fixture("heat");
    const ui = await edit(hass, config({
      everyday_information_layout: "custom", everyday_information_rows: [["comfort"], ["temperature"]],
      everyday_show_temperature: false, everyday_show_humidity: false, everyday_show_comfort: false,
      everyday_show_open_windows: false, everyday_show_closed_windows: false,
      everyday_show_room_assist: false, everyday_show_preconditioning: false,
      everyday_show_diagnostics: false, everyday_show_override: false,
    }));
    expect(ui.examples()).toEqual([]);
    expect(find(ui.root, information).textContent).toContain("Enable a reading");
    expect(ui.root.querySelector("[data-reset-rows]")).toBeNull();
    await ui.click('input[name="everyday_show_temperature"]');
    expect(ui.examples()).toEqual([[], ["temperature"]]);
    await ui.click("[data-reset-rows]");
    expect(ui.examples()).toEqual([["temperature"], []]);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("allows moving inactive items with buttons, then merging the first and last rows without losing order", async () => {
    const hass = fixture("cool");
    const ui = await edit(hass, config());
    expect(ui.examples()).toEqual(automatic);
    await ui.click("[data-add-row]");
    await ui.click('[data-item="diagnostics"]');
    await ui.click('[data-move="down"]');
    const moved = [
      automatic[0], ["room_assist", "preconditioning", "override"], ["diagnostics"],
    ];
    expect(ui.saved.everyday_information_rows).toEqual(moved);
    await ui.click('[data-item="windows_open"]');
    await ui.click('[data-move="down"]');
    await ui.click('[data-move="left"]');
    const first = ["temperature", "humidity", "comfort", "windows_closed"];
    const second = ["room_assist", "preconditioning", "windows_open", "override"];
    expect(ui.examples()).toEqual([first, second, ["diagnostics"]]);
    const mergeLabel = () => find(ui.root, ".information-move [data-remove-row]").getAttribute("aria-label");
    expect(mergeLabel()).toBe("Merge row 2 with row 1");
    await ui.click('[data-item="temperature"]');
    expect(ui.root.querySelectorAll("[data-remove-row]")).toHaveLength(1);
    expect(mergeLabel()).toBe("Merge row 1 with row 2");
    await ui.click("[data-remove-row]");
    expect(ui.saved.everyday_information_rows).toEqual([[...first, ...second], ["diagnostics"]]);
    await ui.click('[data-item="diagnostics"]');
    expect(mergeLabel()).toBe("Merge row 2 with row 1");
    await ui.click("[data-remove-row]");
    expect(ui.saved.everyday_information_rows).toEqual([[...first, ...second, "diagnostics"]]);
    await ui.click('[data-item="comfort"]');
    expect(ui.root.querySelector("[data-move]")).not.toBeNull();
    expect(ui.root.querySelector("[data-remove-row]")).toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("accepts a drop on an empty row and a sibling, ignoring cancelled and foreign drags", async () => {
    const hass = fixture("heat");
    const ui = await edit(hass, config());
    const initial = structuredClone(ui.saved);
    const item = (name: string) => find(ui.root, `button[data-item="${name}"]`);
    const data = new Map<string, string>();
    const transfer = {
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type) ?? "",
      get types() { return [...data.keys()]; },
    };
    const drag = (target: Element, event: string) => {
      const e = new MouseEvent(event, { bubbles: true, cancelable: true, clientX: -1 });
      Object.defineProperty(e, "dataTransfer", { value: transfer });
      target.dispatchEvent(e);
      if (event === "dragover") expect(e.defaultPrevented).toBe(true);
    };
    const source = item("humidity");
    expect(source.draggable).toBe(true);
    drag(source, "dragstart");
    drag(source, "dragend");
    data.clear();
    data.set("text/plain", "humidity");
    drag(item("temperature"), "drop");
    await ui.editor.updateComplete;
    expect(ui.saved).toEqual(initial);
    expect(ui.changed).not.toHaveBeenCalled();
    const drop = async (from: HTMLElement, to: Element) => {
      data.clear();
      drag(from, "dragstart");
      drag(to, "dragover");
      drag(to, "drop");
      drag(from, "dragend");
      await ui.editor.updateComplete;
    };
    await drop(item("humidity"), item("temperature"));
    expect(ui.examples()).toEqual([
      ["humidity", "temperature", "comfort", "windows_open", "windows_closed"], automatic[1],
    ]);
    await ui.click("[data-add-row]");
    await drop(item("humidity"), ui.root.querySelectorAll(".information-row")[2]);
    expect(ui.saved.everyday_information_rows).toEqual([
      ["temperature", "comfort", "windows_open", "windows_closed"], automatic[1], ["humidity"],
    ]);
    await drop(item("comfort"), item("temperature"));
    expect(ui.saved.everyday_information_rows).toEqual([
      ["comfort", "temperature", "windows_open", "windows_closed"], automatic[1], ["humidity"],
    ]);
    await drop(item("windows_open"), item("humidity"));
    const { root } = await mount(hass, ui.saved);
    expect(rows(root)).toEqual([["comfort", "temperature"], ["windows-open", "humidity"]]);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("keeps keyboard focus on the moved item and skips disabled neighbours", async () => {
    const hass = fixture("cool");
    const ui = await edit(hass, config({
      everyday_information_layout: "custom", everyday_show_humidity: false,
      everyday_information_rows: [
        ["temperature", "humidity", "comfort"], ["windows_open"],
        ["room_assist", "preconditioning", "diagnostics", "override", "windows_closed"],
      ],
    }));
    const tile = () => find(ui.root, 'button[data-item="temperature"]');
    const press = async (key: string) => {
      tile().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      await ui.editor.updateComplete;
      expect(ui.root.activeElement).toBe(tile());
    };
    tile().focus();
    await press("ArrowRight");
    expect(ui.examples()[0]).toEqual(["comfort", "temperature"]);
    await press("ArrowDown");
    expect(ui.examples()[1]).toEqual(["windows_open", "temperature"]);
    await press("ArrowLeft");
    expect(ui.examples()[1]).toEqual(["temperature", "windows_open"]);
    await press("ArrowUp");
    expect(ui.examples()[0]).toEqual(["comfort", "temperature"]);
    expect(ui.saved.everyday_information_rows!.flat().sort()).toEqual(automatic.flat().sort());
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it.each([
    { mode: "cool", page: "boost", runtime: { state: "boost" } },
    { mode: "heat", page: "pause", runtime: { state: "paused", pause_ids: ["velair.card.everyday", "window"], pause_count: 2 } },
    { mode: "cool", page: "manual", runtime: { state: "paused", control_mode: "manual",
      pause_ids: ["velair.manual_adjustment"], pause_count: 1, manual_control: { active: true, policy: "until_resumed" } } },
  ] as const)("opens $page in a mixed row on $mode", async ({ mode, page, runtime }) => {
    const hass = fixture(mode, runtime as Partial<ZoneRuntimeStatus>);
    const { root } = await mount(hass, config({
      everyday_information_layout: "custom", everyday_information_rows: [["humidity", "override", "temperature"]],
    }));
    expect(rows(root)).toEqual([["humidity", page, "temperature", "comfort", "windows-open"]]);
    find(root, "button.override").click();
    await vi.waitFor(() => expect(root.querySelector(`dialog[data-page="${page}"]`)).not.toBeNull());
    expect(hass.callService).not.toHaveBeenCalled();
    find(root, ".dialog-close").click();
    await vi.waitFor(() => expect(root.querySelector("dialog")).toBeNull());
    if (page === "manual") {
      const send = vi.spyOn(hass.connection!, "sendMessagePromise");
      find(root, "button.override-action").click();
      await vi.waitFor(() => expect(send).toHaveBeenCalledWith({ type: "velair/resume_automatic_control", entity_id: zone }));
      expect(hass.callService).not.toHaveBeenCalled();
      return;
    }
    find(root, "button.override-action").click();
    await vi.waitFor(() => expect(hass.callService).toHaveBeenCalledOnce());
    if (page === "boost") {
      expect(hass.callService).toHaveBeenCalledWith("velair", "cancel_boost", { entity_id: zone });
    } else {
      expect(hass.callService).toHaveBeenCalledWith("velair", "resume_zone", {
        entity_id: zone, pause_id: "velair.card.everyday", apply_current_schedule: true,
      });
    }
  });
});
