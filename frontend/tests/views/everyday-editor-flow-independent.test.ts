// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { HomeAssistant, VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const heater = "climate.study";
const cooler = "climate.loft";
const sensor = "sensor.study_humidity";
const windowId = "binary_sensor.loft_window";
const entities = [heater, cooler];
const sections = ["thermostats", "controls", "information", "timeline", "appearance"];

function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

async function edit(options: VelairCardConfig = {}, language = "en") {
  const schedule = {
    configured_entities: entities, configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: entities }, temperature_unit: "°C",
    zones: Object.fromEntries(entities.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: {}, active_overrides: {}, next_events: [], next_event: null,
  };
  const hass: HomeAssistant = {
    language, callService: vi.fn(async () => undefined),
    states: {
      [heater]: { state: "heat", attributes: { friendly_name: "Study", hvac_modes: ["off", "heat"] } },
      [cooler]: { state: "off", attributes: { friendly_name: "Loft", hvac_modes: ["off", "cool"] } },
      [sensor]: { state: "48", attributes: { device_class: "humidity", unit_of_measurement: "%" } },
      [windowId]: { state: "on", attributes: { device_class: "window", friendly_name: "Skylight" } },
    },
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (value: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
  };
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  const initial = { type: "custom:velair-card", view: "climate-everyday" as const, ...options };
  const changes: VelairCardConfig[] = [];
  editor.setConfig(structuredClone(initial));
  editor.hass = hass;
  editor.addEventListener("config-changed", event => {
    const saved = structuredClone((event as CustomEvent).detail.config);
    changes.push(saved);
    editor.setConfig(structuredClone(saved));
  });
  document.body.append(editor);
  const root = editor.shadowRoot!;
  await vi.waitFor(() => expect(root.querySelectorAll(".zone-visibility input")).toHaveLength(2));
  const main = () => [...root.querySelectorAll<HTMLDetailsElement>(".climate-card-options > details")];
  const section = (name: string) => find<HTMLDetailsElement>(root, `[data-everyday-section="${name}"]`);
  const heading = (name: string) => find(section(name), "summary");
  const opened = () => main().filter(group => group.open).map(group => group.dataset.everydaySection);
  const field = (name: string) => find<HTMLInputElement | HTMLSelectElement>(root, `[name="${name}"]`);
  async function press(element: HTMLElement) {
    element.click();
    await editor.updateComplete;
  }
  return {
    root, initial, changes, hass, field, section, main, opened, press,
    get saved() { return changes.at(-1); },
    summary: (name: string) => find(heading(name), "small").textContent.trim(),
    async expand(name: string) {
      await press(heading(name));
      await vi.waitFor(() => expect(opened()).toEqual([name]));
    },
    async expandAdvanced(name: string) {
      const current = opened();
      const group = field(name).closest("details")!;
      expect(group.open).toBe(false);
      await press(find(group, "summary"));
      expect(group.open).toBe(true);
      expect(opened()).toEqual(current);
    },
    async choose(name: string, value: string) {
      const input = field(name);
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
    },
  };
}

afterEach(() => document.body.replaceChildren());

describe("Everyday editor workflow", () => {
  it("starts creation at thermostats and keeps navigation separate from card settings", async () => {
    const ui = await edit();
    expect(ui.main().map(group => group.dataset.everydaySection)).toEqual(sections);
    expect(ui.opened()).toEqual(["thermostats"]);
    await ui.expandAdvanced("everyday_thermostat_names");
    for (const name of sections.slice(1)) await ui.expand(name);
    await ui.press(find(ui.section("appearance"), "summary"));
    expect(ui.opened()).toEqual([]);
    expect(ui.changes).toEqual([]);

    await ui.expand("thermostats");
    const before = ui.summary("thermostats");
    await ui.choose("everyday_thermostat_layout", "wrap");
    expect(ui.summary("thermostats")).not.toBe(before);
    const wrapped = ui.summary("thermostats");
    expect(wrapped).toContain("2 thermostats");
    const loft = () => find(ui.section("thermostats"), 'input[aria-label="Loft"]');
    await ui.press(loft());
    expect(ui.summary("thermostats")).toMatch(/\b1 thermostat\b/);
    expect(ui.root.querySelector('[name="everyday_thermostat_layout"]')).toBeNull();
    await ui.press(loft());
    expect(ui.summary("thermostats")).toBe(wrapped);
    expect(ui.field("everyday_thermostat_layout").value).toBe("wrap");
    expect(ui.opened()).toEqual(["thermostats"]);
    expect(ui.saved).toEqual({ ...ui.initial, entities, everyday_thermostat_layout: "wrap" });
  });

  it("keeps per-device permissions independent of mode placement and Quick Boost", async () => {
    const ui = await edit({
      entities, everyday_excluded_hvac_modes: { [cooler]: ["cool"] },
      everyday_temperature_buttons: "quick-boost",
      everyday_quick_boost: { min_minutes: 20, max_minutes: 120, step_minutes: 10, initial_minutes: 45 },
    });
    expect(ui.opened()).toEqual([]);
    await ui.expand("controls");
    const controls = ui.section("controls");
    await ui.expandAdvanced("everyday_hvac_mode");
    const permitted = (unit: string, mode: string) =>
      find<HTMLInputElement>(controls, `input[data-unit="${unit}"][value="${mode}"]`).checked;
    expect(permitted(heater, "heat")).toBe(true);
    expect(permitted(cooler, "cool")).toBe(false);
    await ui.choose("everyday_mode_control", "temperature");
    expect(controls.querySelector('input[name="everyday_hvac_mode"]')).toBeNull();
    expect(ui.field("everyday_mode_display").value).toBe("controls");
    await ui.choose("everyday_mode_display", "indicator");
    expect(ui.field("everyday_mode_control").value).toBe("temperature");
    expect(ui.summary("controls")).toBe("Temperature only · Quick Boost");
    await ui.choose("everyday_mode_control", "view");
    expect(ui.summary("controls")).toBe("View only");
    expect(controls.querySelector('[name="everyday_temperature_buttons"], .climate-card-actions-editor')).toBeNull();
    await ui.choose("everyday_mode_control", "change");
    await ui.expandAdvanced("everyday_hvac_mode");
    expect(permitted(cooler, "cool")).toBe(false);
    const quick = ui.summary("controls");
    expect(quick).toMatch(/Quick Boost.*3 actions/);
    await ui.choose("everyday_temperature_buttons", "policy");
    expect(ui.summary("controls")).not.toBe(quick);
    expect(controls.querySelector('[name="initial_minutes"]')).toBeNull();
    await ui.choose("everyday_temperature_buttons", "quick-boost");
    expect(ui.field("initial_minutes").value).toBe("45");
    expect(ui.saved).toEqual({ ...ui.initial, everyday_mode_display: "indicator" });
    await ui.press(find(controls, '[data-action="pause"] input[type="checkbox"]'));
    expect(ui.summary("controls")).toMatch(/Quick Boost.*2 actions/);
    expect(ui.hass.callService).not.toHaveBeenCalled();
  });

  it("uses readable fallback summaries for a legacy shortcut and a single action without rewriting YAML", async () => {
    const ui = await edit({
      selected_entity: cooler, everyday_boost_from_temperature_buttons: true,
      everyday_actions: [{ type: "pause" }, { type: "boost", enabled: false }],
      climate_show_timeline: false,
    }, "zz");
    expect(ui.summary("controls")).toMatch(/Boost.*1 action\b/);
    expect(ui.summary("thermostats")).toMatch(/\b1 thermostat\b/);
    await ui.expand("controls");
    expect(ui.field("everyday_temperature_buttons").value).toBe("boost");
    await ui.expand("appearance");
    await ui.press(ui.field("everyday_logo_opens_panel"));
    expect(ui.saved).toEqual({ ...ui.initial, everyday_logo_opens_panel: true });
  });

  it("counts only visible rows and restores saved contact, sensor and mode positions together", async () => {
    const ui = await edit({
      entities, everyday_information_layout: "custom", everyday_show_open_windows: true,
      everyday_window_entities: { [cooler]: [windowId] }, everyday_humidity_entities: { [heater]: sensor },
      everyday_information_rows: [
        ["temperature", "comfort"], ["windows_open", "mode", "humidity", "windows_closed"],
        ["room_assist", "preconditioning", "diagnostics", "override"],
      ],
    });
    await ui.expand("information");
    const info = ui.section("information");
    await ui.expandAdvanced("everyday_humidity_entities");
    await ui.expandAdvanced("everyday_window_entities");
    const row = () => [...find(info, '[aria-label="Row 2"]').querySelectorAll<HTMLElement>("[data-item]")]
      .map(tile => tile.dataset.item);
    const groups = [...info.querySelectorAll("[data-everyday-group]")];
    expect(ui.section("controls").contains(ui.field("everyday_mode_display"))).toBe(true);
    expect(groups.at(-1)?.querySelector(".information-matrix")).toBeTruthy();
    await ui.choose("everyday_mode_display", "indicator");
    const all = ui.summary("information");
    expect(all).toMatch(/9 items.*3 rows/);
    expect(row()).toEqual(["windows_open", "mode", "humidity"]);
    await ui.choose("everyday_mode_display", "hidden");
    await ui.choose("everyday_window_display", "none");
    await ui.press(ui.field("everyday_show_humidity"));
    expect(row()).toEqual([]);
    expect(ui.summary("information")).toMatch(/6 items.*2 rows/);
    expect(info.querySelector('[name="everyday_window_entities"], [name="everyday_humidity_entities"]')).toBeNull();
    await ui.choose("everyday_window_display", "open");
    await ui.press(ui.field("everyday_show_humidity"));
    await ui.choose("everyday_mode_display", "indicator");
    expect(row()).toEqual(["windows_open", "mode", "humidity"]);
    expect(ui.summary("information")).toBe(all);
    expect(ui.field("everyday_humidity_entities").value).toBe(sensor);
    expect(info.textContent).toContain("Skylight");
    expect(ui.saved).toEqual({ ...ui.initial, everyday_mode_display: "indicator" });
  });

  it("preserves timeline customizations through next-event-only and appearance changes", async () => {
    const ui = await edit({
      everyday_show_current_time: false, everyday_timeline_labels: "mode",
      everyday_timeline_temperature_colors: {
        enabled: true, unit: "°C", ranges: [{ max: 19, color: "#882244" }, { max: null, color: "#112233" }],
      },
    });
    expect(ui.opened()).toEqual([]);
    await ui.expand("timeline");
    const schedule = ui.summary("timeline");
    await ui.expandAdvanced("everyday_timeline_range_limit");
    await ui.press(ui.field("everyday_show_timeline"));
    expect(ui.root.querySelector('[name="everyday_timeline_labels"], [name="everyday_timeline_range_limit"]')).toBeNull();
    const nextOnly = ui.summary("timeline");
    expect(nextOnly).not.toBe(schedule);
    await ui.press(ui.field("everyday_show_next_event"));
    expect(ui.summary("timeline")).not.toBe(nextOnly);
    await ui.expand("appearance");
    const original = ui.summary("appearance");
    await ui.press(ui.field("everyday_animate_background"));
    const animated = ui.summary("appearance");
    expect(animated).not.toBe(original);
    await ui.press(ui.field("everyday_logo_opens_panel"));
    expect(ui.summary("appearance")).not.toBe(animated);
    await ui.expand("timeline");
    await ui.press(ui.field("everyday_show_timeline"));
    expect(ui.field("everyday_timeline_labels").value).toBe("mode");
    expect(ui.field("everyday_timeline_range_limit").value).toBe("19");
    expect(ui.saved).toEqual({
      ...ui.initial, everyday_show_next_event: false, everyday_animate_background: true, everyday_logo_opens_panel: true,
    });
  });
});
