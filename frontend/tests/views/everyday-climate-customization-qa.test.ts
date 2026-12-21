// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const radiator = "climate.landing";
const heatPump = "climate.loft";
const unmanaged = "climate.workshop";
const script = "script.dry_laundry";
const expiry = "2026-12-07T18:00:00Z";
const commands = 'details[data-picker="commands"]';
const type = "custom:velair-card";

function fixture() {
  const states: Record<string, HassState> = {
    [radiator]: {
      state: "heat",
      attributes: {
        friendly_name: "Landing radiator", hvac_action: "heating", hvac_modes: ["off", "heat"],
        current_temperature: 19.5, current_humidity: 45, temperature: 21,
        min_temp: 8, max_temp: 30, target_temp_step: 0.5, supported_features: 1,
      },
    },
    [heatPump]: {
      state: "cool",
      attributes: {
        friendly_name: "Loft heat pump", hvac_action: "cooling", hvac_modes: ["off", "cool"],
        current_temperature: 26.5, current_humidity: 58, temperature: 24,
        min_temp: 16, max_temp: 32, target_temp_step: 0.5, supported_features: 1,
      },
    },
    [unmanaged]: { state: "heat", attributes: { friendly_name: "Workshop thermostat" } },
    [script]: { state: "off", attributes: { friendly_name: "Dry laundry" } },
  };
  const runtime = (temperature: number): ZoneRuntimeStatus => ({
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: temperature,
  });
  let schedule = {
    configured_entities: [radiator, heatPump],
    configuration_revision: 1,
    global: { mode: "auto" },
    operational_status: "running",
    active_overrides: {},
    next_event: null,
    next_events: [],
    settings: { first_weekday: "monday", zone_order: [radiator, heatPump] },
    temperature_unit: "°C",
    home_assistant_temperature_unit: "°C",
    temperature_migration: { required: false },
    zones: {
      [radiator]: { enabled: true, schedule: { monday: [
        { id: "evening", start: "17:00", end: "22:00", action: "set_temperature", temperature: 21, hvac_mode: "heat" },
      ] } },
      [heatPump]: { enabled: true, schedule: {} },
    },
    zone_runtime: { [radiator]: runtime(21), [heatPump]: runtime(24) },
  } as unknown as ScheduleResponse;
  type Listener = (message: { loaded: boolean; schedule: ScheduleResponse }) => void;
  const listeners = new Set<Listener>();
  const callService = vi.fn(async (_domain: string, _service: string, _data?: Record<string, unknown>) => undefined);
  const hass = {
    states, callService, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: vi.fn(async () => schedule),
      subscribeMessage: vi.fn(async (listener: Listener, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") {
          listeners.add(listener);
          listener({ loaded: true, schedule });
        }
        return () => listeners.delete(listener);
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return {
    hass, callService, runtime,
    update(patch: Partial<ScheduleResponse>) {
      schedule = { ...schedule, ...patch, configuration_revision: (schedule.configuration_revision ?? 0) + 1 };
      for (const listener of listeners) listener({ loaded: true, schedule });
    },
  };
}

type Backend = ReturnType<typeof fixture>;
type CardView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, selector).not.toBeNull();
  return element!;
}

function words(element: Node): string {
  return (element.textContent ?? "").replace(/\s+/g, " ").trim();
}

function labels(root: ParentNode, selector: string): string[] {
  return [...root.querySelectorAll(selector)].map(words);
}

function mountCard(mock: Backend, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type, view: "climate-everyday", ...config });
  card.hass = mock.hass;
  document.body.append(card);
  return card;
}

async function everyday(card: VelairCard): Promise<ShadowRoot> {
  await vi.waitFor(() => {
    expect(card.shadowRoot?.querySelector("velair-everyday-climate")).not.toBeNull();
  });
  const view = find<CardView>(card.shadowRoot!, "velair-everyday-climate");
  await card.updateComplete;
  await view.updateComplete;
  return view.shadowRoot;
}

async function mountEditor(mock: Backend, config: Partial<VelairCardConfig> = {}) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved: VelairCardConfig = { type, view: "climate-everyday", ...config };
  editor.setConfig(saved);
  editor.hass = mock.hass;
  editor.addEventListener("config-changed", (event) => {
    saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
  });
  document.body.append(editor);
  await vi.waitFor(() => expect(words(editor.shadowRoot!)).toContain("Landing radiator"));
  return { editor, root: editor.shadowRoot!, get saved() { return saved; } };
}

function openCommand(root: ParentNode, label: string) {
  const menu = find<HTMLDetailsElement>(root, commands);
  find(menu, "summary").click();
  expect(menu.open).toBe(true);
  const button = [...menu.querySelectorAll<HTMLButtonElement>("button")].find((item) => words(item) === label);
  expect(button, label).toBeDefined();
  button!.click();
}

function changeValue(control: HTMLInputElement | HTMLSelectElement, value: string) {
  control.value = value;
  control.dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Everyday climate customization acceptance", () => {
  it("hides only the single thermostat heading and preserves the alias and room selector", async () => {
    const mock = fixture();
    const ui = await mountEditor(mock, {
      selected_entity: radiator, everyday_thermostat_names: { [radiator]: "Hall" }, climate_show_name: false,
    });
    const selector = 'input[name="everyday_show_name"]';
    const toggle = find<HTMLInputElement>(ui.root, selector);
    expect(toggle.checked).toBe(true);
    toggle.click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_show_name).toBe(false);
    const hidden = await everyday(mountCard(mock, ui.saved));
    expect(find(hidden, ".identity").hidden).toBe(true);
    expect(find(hidden, ".everyday").getAttribute("aria-label")).toBe("Hall");

    const multiple = { ...ui.saved, entities: [radiator, heatPump] };
    ui.editor.setConfig(multiple);
    await ui.editor.updateComplete;
    expect(ui.root.querySelector(selector)).toBeNull();
    const rooms = await everyday(mountCard(mock, multiple));
    expect(find(rooms, ".identity").hidden).toBe(false);
    expect(labels(rooms, "[data-thermostat]")).toEqual(["Hall", "Loft heat pump"]);

    ui.editor.setConfig(ui.saved);
    await ui.editor.updateComplete;
    find<HTMLInputElement>(ui.root, selector).click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_show_name).toBeUndefined();
    expect(ui.saved.climate_show_name).toBe(false);
    const visible = await everyday(mountCard(mock, ui.saved));
    expect(find(visible, ".identity").hidden).toBe(false);
    expect(words(find(visible, "h2"))).toBe("Hall");
  });

  it("opens a card with only a saved thermostat order at the summary list", async () => {
    const ui = await mountEditor(fixture(), { zone_order: [heatPump, radiator] });
    expect(ui.root.querySelectorAll("[data-everyday-section]")).toHaveLength(5);
    expect(ui.root.querySelector("[data-everyday-section][open]")).toBeNull();
    find(ui.root, '[data-everyday-section="thermostats"] summary').click();
    expect(ui.saved.zone_order).toEqual([heatPump, radiator]);
  });

  it("uses the footer logo as a panel shortcut only when enabled in the card editor", async () => {
    const mock = fixture();
    const ui = await mountEditor(mock, { selected_entity: radiator, everyday_actions: [] });
    const toggle = find<HTMLInputElement>(ui.root, 'input[name="everyday_logo_opens_panel"]');
    expect(toggle.checked).toBe(false);
    const card = mountCard(mock, ui.saved);
    const view = await everyday(card);
    expect(view.querySelector(".velair-panel-shortcut")).toBeNull();
    expect(view.querySelector(".next + .velair-watermark")).not.toBeNull();

    const appearance = find(ui.root, '[data-everyday-section="appearance"]');
    expect(toggle.closest("details")).toBe(appearance);
    find(appearance, "summary").click();
    toggle.click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_logo_opens_panel).toBe(true);
    card.setConfig(ui.saved);
    await everyday(card);
    const shortcut = find<HTMLButtonElement>(view, ".next + button.velair-panel-shortcut");
    expect(shortcut.getAttribute("aria-label")).toBe("Open Velair");
    expect(shortcut.querySelector(".velair-watermark")).not.toBeNull();
    expect(view.querySelector(commands)).toBeNull();
    const navigate = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
    const locationChanged = vi.fn();
    window.addEventListener("location-changed", locationChanged, { once: true });
    shortcut.click();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(null, "", "/velair");
    expect(locationChanged).toHaveBeenCalledOnce();

    toggle.click();
    await ui.editor.updateComplete;
    expect(ui.saved).not.toHaveProperty("everyday_logo_opens_panel");
    card.setConfig(ui.saved);
    await everyday(card);
    expect(view.querySelector(".velair-panel-shortcut")).toBeNull();
    expect(view.querySelector(".next + .velair-watermark")).not.toBeNull();
  });

  it("round-trips the editor's managed selection, layout, display name and visibility independently of Technical settings", async () => {
    const mock = fixture();
    const technicalAction = { type: "pause", enabled: true, placement: "more" } as const;
    const ui = await mountEditor(mock, {
      selected_entity: radiator, climate_name: "Old heading",
      climate_actions: [technicalAction], climate_show_timeline: false,
    });
    const layout = 'select[name="everyday_thermostat_layout"]';
    const aliasField = (id: string) => find<HTMLInputElement>(
      ui.root, `input[name="everyday_thermostat_names"][data-entity="${id}"]`,
    );
    const thermostat = (name: string) => {
      const row = [...ui.root.querySelectorAll(".zone-row")].find((item) => words(item).includes(name));
      expect(row, name).toBeDefined();
      return find<HTMLInputElement>(row!, 'input[type="checkbox"]');
    };
    const groups = [...ui.root.querySelectorAll<HTMLDetailsElement>(".climate-card-options > details")];
    expect(groups.map(group => words(find(group, "summary .section-label")))).toEqual([
      "Thermostats in this card", "Controls and behavior", "Information and indicators", "Schedule", "Appearance",
    ]);
    expect(groups.filter(group => group.open)).toHaveLength(0);
    find(groups[0], "summary").click();
    expect(groups[0].querySelector(".zone-list")).not.toBeNull();
    expect(groups[1].querySelector('select[name="everyday_mode_control"]')).not.toBeNull();
    expect(groups[1].querySelector('select[name="everyday_temperature_buttons"]')).not.toBeNull();
    expect(groups[1].querySelector('[data-action="boost"]')).not.toBeNull();
    expect(groups[2].querySelector('select[name="everyday_humidity_entities"]')).not.toBeNull();
    expect(groups[2].querySelector('input[name="everyday_show_diagnostics"]')).not.toBeNull();
    expect(groups[2].querySelector('select[name="everyday_window_display"]')).not.toBeNull();
    expect(groups[2].querySelector('button[data-item="temperature"]')).not.toBeNull();
    expect(groups[2].querySelector('[data-item="mode"]')).toBeNull();
    expect(groups[3].querySelector('select[name="everyday_timeline_color_mode"]')).not.toBeNull();
    expect(groups[4].querySelector('input[name="everyday_animate_background"]')).not.toBeNull();
    expect(ui.root.querySelector(layout)).toBeNull();
    expect(words(ui.root)).not.toContain("Workshop thermostat");
    const single = mountCard(mock, ui.saved);
    const singleView = await everyday(single);
    expect(words(find(singleView, "h2"))).toBe("Old heading");
    expect(singleView.querySelector("nav")).toBeNull();
    const oldAlias = aliasField(radiator);
    expect(oldAlias.value).toBe("Old heading");
    find(oldAlias.closest("details")!, "summary").click();
    find(oldAlias.closest("label")!, 'button[type="button"]').click();
    await ui.editor.updateComplete;
    expect(aliasField(radiator).value).toBe("");
    expect(ui.saved.climate_name).toBe("Old heading");
    single.setConfig(ui.saved);
    await everyday(single);
    expect(words(find(singleView, "h2"))).toBe("Landing radiator");

    const loft = thermostat("Loft heat pump");
    expect(loft.checked).toBe(false);
    loft.click();
    await ui.editor.updateComplete;
    const mode = find<HTMLSelectElement>(ui.root, layout);
    expect(mode.value).toBe("scroll");
    expect(ui.saved.everyday_thermostat_layout).toBeUndefined();
    changeValue(mode, "wrap");
    await ui.editor.updateComplete;
    expect(ui.saved.entities).toEqual([radiator, heatPump]);
    expect(ui.saved.everyday_thermostat_layout).toBe("wrap");

    const alias = aliasField(heatPump);
    changeValue(alias, "  Loft  ");
    await ui.editor.updateComplete;
    const visibility = ["information", "timeline"]
      .map(section => find(ui.root, `[data-everyday-section="${section}"]`))
      .flatMap(group => [...group.querySelectorAll<HTMLInputElement>('input[name^="everyday_show_"]')]);
    expect(visibility).toHaveLength(10);
    expect(visibility.every(control => control.checked)).toBe(true);
    const readings = groups[2];
    find(readings, "summary").click();
    find<HTMLInputElement>(readings, 'input[name="everyday_show_humidity"]').click();
    await ui.editor.updateComplete;
    expect(readings.open).toBe(true);

    expect(ui.saved.everyday_thermostat_names?.[heatPump]).toBe("Loft");
    expect(ui.saved.everyday_show_humidity).toBe(false);
    expect(ui.saved.everyday_show_temperature).not.toBe(false);
    expect(ui.saved.climate_name).toBe("Old heading");
    expect(ui.saved.climate_actions).toEqual([technicalAction]);
    expect(ui.saved.climate_show_timeline).toBe(false);
    const card = mountCard(mock, ui.saved);
    const view = await everyday(card);
    expect(find(view, "nav").getAttribute("data-layout")).toBe("wrap");
    expect(labels(view, "nav [data-thermostat]")).toEqual(["Landing radiator", "Loft"]);
    find(view, ".thermostat-tabs button:last-child").click();
    await everyday(card);
    expect(find(view, ".everyday").getAttribute("aria-label")).toBe("Loft");
    expect(view.querySelector(".identity h2, .thermostat-scroll-arrow")).toBeNull();
    expect(view.querySelector(".measurement[data-kind=humidity]")).toBeNull();
    expect(words(find(view, ".measurement[data-kind=temperature]"))).toContain("26.5");
    expect(view.querySelector(".timeline")).not.toBeNull();
    changeValue(mode, "scroll");
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_thermostat_layout).toBeUndefined();
    card.setConfig(ui.saved);
    await everyday(card);
    expect(find(view, "nav").getAttribute("data-layout")).toBe("scroll");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("uses the action editor to reorder native commands and a script and hides the picker when all are removed", async () => {
    const mock = fixture();
    const legacy = { name: "Technical fan", script, placement: "more" } as const;
    const ui = await mountEditor(mock, { selected_entity: radiator, climate_custom_actions: [legacy] });
    const group = find<HTMLDetailsElement>(ui.root, ".climate-card-actions-editor");
    expect(group.open).toBe(false);
    find(group, "summary").click();
    const row = (action: string) => find(group, `.climate-card-action-editor[data-action="${action}"]`);
    const expand = async (action: string) => {
      const disclosure = find(row(action), ".climate-card-action-disclosure");
      if (disclosure.getAttribute("aria-expanded") !== "true") {
        disclosure.click();
        await ui.editor.updateComplete;
      }
      return row(action);
    };
    const enable = async (action: string, value: boolean) => {
      const current = row(action);
      const toggle = find(current, ".climate-card-action-heading .climate-card-action-toggle");
      const control = find<HTMLInputElement>(toggle, 'input[type="checkbox"]');
      expect(current.querySelector(".climate-card-action-disclosure, .climate-card-custom-action-body")).toBeNull();
      expect(control.getAttribute("aria-label")).toBeTruthy();
      expect(control.checked).toBe(!value);
      toggle.click();
      await ui.editor.updateComplete;
      expect(find<HTMLInputElement>(row(action), '.climate-card-action-toggle input').checked).toBe(value);
    };
    const visibleActions = () => ui.saved.everyday_actions!
      .filter(action => action.type === "script" || action.enabled !== false)
      .map(action => action.type);

    expect(labels(group, ".climate-card-action-heading strong")).toEqual(["Manual", "Boost", "Pause"]);
    find(group, "button.add-window").click();
    await ui.editor.updateComplete;
    const custom = await expand("script");
    expect(find<HTMLSelectElement>(custom, "select").value).toBe(script);
    find<HTMLInputElement>(custom, 'input[type="checkbox"]').click();
    await ui.editor.updateComplete;
    find(row("script"), 'button[title="Move up"]').click();
    await ui.editor.updateComplete;
    find(row("script"), 'button[title="Move up"]').click();
    await ui.editor.updateComplete;
    find(row("pause"), 'button[title="Move up"]').click();
    await ui.editor.updateComplete;
    find(row("pause"), 'button[title="Move up"]').click();
    await ui.editor.updateComplete;
    expect(visibleActions()).toEqual(["manual", "pause", "script", "boost"]);
    await enable("manual", false);

    const card = mountCard(mock, ui.saved);
    const view = await everyday(card);
    expect(labels(view, `${commands} button`)).toEqual(["Pause", "Dry laundry", "Boost"]);
    expect(ui.saved.everyday_actions?.find(action => action.type === "script")).toEqual(
      expect.objectContaining({ script, confirmation: true }),
    );
    expect(ui.saved.climate_custom_actions).toEqual([legacy]);
    expect(ui.saved.climate_actions).toBeUndefined();

    await enable("pause", false);
    await enable("boost", false);
    const removeScript = find(row("script"), ".climate-card-action-remove.icon-button.danger");
    expect(find(removeScript, "ha-icon").getAttribute("icon")).toBe("mdi:trash-can");
    removeScript.click();
    await ui.editor.updateComplete;
    expect(visibleActions()).toEqual([]);
    card.setConfig(ui.saved);
    await everyday(card);
    expect(view.querySelector(commands)).toBeNull();
    expect(view.querySelector(".controls-divider")).toBeNull();
    expect(find(view, ".velair-watermark").getAttribute("aria-hidden")).toBe("true");

    await enable("boost", true);
    card.setConfig(ui.saved);
    await everyday(card);
    expect(view.querySelector(commands)).toBeNull();
    expect(words(find(view, ".direct-command"))).toBe("Boost");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("saves mode exclusions per thermostat and keeps them when switching to View only", async () => {
    const mock = fixture();
    const ui = await mountEditor(mock);
    const controls = 'select[name="everyday_mode_control"]';
    const option = (unit: string, value: string) => `input[name="everyday_hvac_mode"][data-unit="${unit}"][value="${value}"]`;
    expect(find<HTMLSelectElement>(ui.root, controls).value).toBe("change");
    expect(find<HTMLInputElement>(ui.root, option(radiator, "heat")).checked).toBe(true);
    expect(ui.root.querySelector(option(radiator, "cool"))).toBeNull();
    find<HTMLInputElement>(ui.root, option(heatPump, "cool")).click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_excluded_hvac_modes).toEqual({ [heatPump]: ["cool"] });
    expect(find<HTMLInputElement>(ui.root, option(radiator, "heat")).checked).toBe(true);

    changeValue(find<HTMLSelectElement>(ui.root, controls), "view");
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_mode_control).toBe("view");
    expect(ui.saved.everyday_excluded_hvac_modes).toEqual({ [heatPump]: ["cool"] });
    expect(ui.root.querySelector('input[name="everyday_hvac_mode"]')).toBeNull();

    changeValue(find<HTMLSelectElement>(ui.root, controls), "change");
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_mode_control).toBeUndefined();
    expect(find<HTMLInputElement>(ui.root, option(heatPump, "cool")).checked).toBe(false);
    find<HTMLInputElement>(ui.root, option(heatPump, "cool")).click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_excluded_hvac_modes).toBeUndefined();
  });

  it("hides custom scripts across the card when another displayed thermostat has mode restrictions", async () => {
    const mock = fixture();
    const config: Partial<VelairCardConfig> = {
      selected_entity: radiator, entities: [radiator, heatPump],
      everyday_actions: [{ type: "boost" }, { type: "script", script, name: "Dry laundry" }],
    };
    const card = mountCard(mock, config);
    const view = await everyday(card);
    expect(view.querySelector('button[data-value="script-1"]')).not.toBeNull();
    card.setConfig({ type, view: "climate-everyday", ...config, everyday_excluded_hvac_modes: { [heatPump]: ["cool"] } });
    await everyday(card);
    expect(view.querySelector('button[data-value="script-1"]')).toBeNull();
    expect(words(find(view, "button.direct-command"))).toBe("Boost");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("selects how temperature buttons behave and keeps the existing Boost shortcut setting", async () => {
    const ui = await mountEditor(fixture(), { selected_entity: radiator, everyday_boost_from_temperature_buttons: true });
    const actions = find(ui.root, ".climate-card-actions-editor");
    find(actions, "summary").click();
    const boost = find(actions, '.climate-card-action-editor[data-action="boost"]');
    expect(boost.querySelector(".climate-card-action-disclosure")).toBeNull();
    const selector = 'select[name="everyday_temperature_buttons"]';
    const buttons = find(ui.root, '[data-everyday-group="temperature-buttons"]');
    const shortcut = find<HTMLSelectElement>(buttons, selector);
    expect(actions.querySelector(selector)).toBeNull();
    expect(shortcut.value).toBe("boost");
    expect([...shortcut.options].map(option => words(option))).toEqual(["Follow thermostat policy", "Open Boost", "Open Quick Boost in the card"]);
    const help = ui.root.getElementById(shortcut.getAttribute("aria-describedby")!);
    expect(help?.textContent).toContain("In Manual");
    expect(help?.textContent).toContain("select Apply");
    shortcut.value = "boost";
    shortcut.dispatchEvent(new Event("change", { bubbles: true }));
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_temperature_buttons).toBe("boost");
    expect(ui.saved).not.toHaveProperty("everyday_boost_from_temperature_buttons");

    const enabled = find<HTMLInputElement>(boost, 'input[aria-label="Show Boost action"]');
    enabled.click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_actions?.find(action => action.type === "boost")?.enabled).toBe(false);
    expect(shortcut.value).toBe("boost");
    changeValue(shortcut, "policy");
    await ui.editor.updateComplete;
    expect(ui.saved).not.toHaveProperty("everyday_temperature_buttons");
  });

  it("uses card-local aliases in the selector and shows a heading when one managed climate remains", async () => {
    const mock = fixture();
    const card = mountCard(mock, {
      entities: [heatPump, unmanaged, radiator],
      everyday_thermostat_layout: "scroll",
      everyday_thermostat_names: { [heatPump]: "  Upstairs  ", [radiator]: "   ", [unmanaged]: "Unmanaged alias" },
    });
    const view = await everyday(card);
    expect(labels(view, "nav [data-thermostat]")).toEqual(["Upstairs", "Landing radiator"]);
    expect(find(view, ".everyday").getAttribute("aria-label")).toBe("Upstairs");
    expect(view.querySelector(".identity h2")).toBeNull();
    expect(find(view, ".mode summary").getAttribute("aria-description")).toBe("Cooling");

    find(view, ".thermostat-tabs button:last-child").click();
    await everyday(card);
    expect(find(view, ".everyday").getAttribute("aria-label")).toBe("Landing radiator");
    expect(find(view, ".mode summary").getAttribute("aria-description")).toBe("Heating");
    expect(find(view, ".thermostat-tabs button:last-child").getAttribute("aria-pressed")).toBe("true");

    const regular = await everyday(mountCard(mock, { selected_entity: heatPump }));
    expect(words(find(regular, "h2"))).toBe("Loft heat pump");
    expect(regular.querySelector("nav")).toBeNull();
    mock.update({ configured_entities: [heatPump] });
    await vi.waitFor(() => expect(view.querySelector("nav")).toBeNull());
    expect(words(find(view, "h2"))).toBe("Upstairs");
    const empty = await everyday(mountCard(mock, { entities: [], selected_entity: heatPump }));
    expect(words(empty)).toMatch(/no managed/i);
    expect(empty.querySelector("h2, nav")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("makes each available data element independently hideable while preserving the original default", async () => {
    vi.setSystemTime(new Date("2026-12-07T16:30:00Z"));
    const mock = fixture();
    const switches = {
      everyday_show_temperature: ".measurement[data-kind=temperature]",
      everyday_show_humidity: ".measurement[data-kind=humidity]",
      everyday_show_comfort: 'button.comfort-help[aria-controls="comfort"]',
      everyday_show_room_assist: "#assist-trigger",
      everyday_show_preconditioning: "#preparing-trigger",
      everyday_show_diagnostics: "#error-trigger",
      everyday_show_override: ".override[data-kind=boost]",
      everyday_show_timeline: 'section[aria-label="Today\'s timeline"]',
      everyday_show_next_event: ".next",
    };
    const common = {
      comfort: { [radiator]: { enabled: true, condition: "comfortable" } },
      room_sensor_assist: { [radiator]: { enabled: true, configured: true, status: "assisting" } },
      diagnostics: { units: { [radiator]: { status: "error", issues: [] } } },
    } as unknown as Partial<ScheduleResponse>;
    const withRuntime = (state: "boost" | "preconditioning") => ({
      ...common,
      zone_runtime: { [radiator]: {
        ...mock.runtime(21), state, until: expiry, target_when: expiry,
        override_transition: { when: expiry, action: "set_temperature" as const, temperature: 20, hvac_mode: "heat" },
      } },
    });
    mock.update(withRuntime("boost"));
    const card = mountCard(mock, { selected_entity: radiator });
    const view = await everyday(card);
    const present = (selector: string) => view.querySelector(selector) !== null;

    for (const [field, selector] of Object.entries(switches)) {
      const preparing = field === "everyday_show_preconditioning";
      mock.update(withRuntime(preparing ? "preconditioning" : "boost"));
      card.setConfig({ type, view: "climate-everyday", selected_entity: radiator });
      await vi.waitFor(() => expect(present(selector), `default ${field}`).toBe(true));

      card.setConfig({ type, view: "climate-everyday", selected_entity: radiator, [field]: false });
      await everyday(card);
      expect(present(selector), `disabled ${field}`).toBe(false);
      for (const [otherField, otherSelector] of Object.entries(switches)) {
        if (otherField === field || otherField === (preparing ? "everyday_show_override" : "everyday_show_preconditioning")) continue;
        expect(present(otherSelector), `${field} should leave ${otherField} visible`).toBe(true);
      }
      if (!preparing && field !== "everyday_show_next_event") {
        expect(find<HTMLTimeElement>(view, ".next time").dateTime).toBe(expiry);
        expect(words(find(view, ".next-target"))).toContain("20");
      }
    }

    mock.update({
      zone_runtime: { [radiator]: mock.runtime(21) },
      comfort: { [radiator]: { enabled: false, condition: "comfortable" } } as ScheduleResponse["comfort"],
      room_sensor_assist: { [radiator]: { enabled: false, configured: false, status: "disabled" } } as ScheduleResponse["room_sensor_assist"],
      diagnostics: { units: { [radiator]: { status: "ok", issues: [] } } } as ScheduleResponse["diagnostics"],
    });
    card.setConfig({ type, view: "climate-everyday", selected_entity: radiator });
    await vi.waitFor(() => expect(view.querySelector(".indicators")).toBeNull());
    expect(view.querySelector(".comfort-help, #comfort")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("lets the editor hide the current-time marker and restore all hour ticks without hiding the timeline", async () => {
    vi.setSystemTime(new Date("2026-12-07T17:45:00Z"));
    const mock = fixture();
    const ui = await mountEditor(mock, { selected_entity: radiator });
    const timelineInput = 'input[name="everyday_show_timeline"]';
    const markerInput = 'input[name="everyday_show_current_time"]';
    const timelineToggle = find<HTMLInputElement>(ui.root, timelineInput);
    const markerToggle = find<HTMLInputElement>(ui.root, markerInput);
    expect(timelineToggle.closest("label")?.nextElementSibling).toBe(markerToggle.closest("label"));
    expect(markerToggle.checked).toBe(true);

    const card = mountCard(mock, ui.saved);
    const view = await everyday(card);
    const axis = ".overview-timeline-axis";
    const line = ".overview-timeline-now-line";
    const label = ".overview-timeline-now-label";
    expect(words(find(view, label))).toBe("17:45");
    expect(find(view, line)).toBeTruthy();
    expect(labels(view, `${axis} > span[data-collision="always"]`)).toEqual(["18"]);

    find(timelineToggle.closest("details")!, "summary").click();
    markerToggle.click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_show_current_time).toBe(false);
    card.setConfig(ui.saved);
    await everyday(card);
    expect(view.querySelector(`${line}, ${label}, ${axis} > span[data-collision]`)).toBeNull();
    expect(labels(view, `${axis} > span`)).toEqual(["00", "06", "12", "18", "24"]);
    expect(find(view, ".timeline .overview-timeline-block")).toBeTruthy();
    expect(find(view, ".next")).toBeTruthy();

    timelineToggle.click();
    await ui.editor.updateComplete;
    expect(ui.root.querySelector(markerInput)).toBeNull();
    expect(ui.saved.everyday_show_current_time).toBe(false);
    card.setConfig(ui.saved);
    await everyday(card);
    expect(view.querySelector(".timeline")).toBeNull();
    expect(view.querySelector(".next")).not.toBeNull();

    timelineToggle.click();
    await ui.editor.updateComplete;
    const restoredToggle = find<HTMLInputElement>(ui.root, markerInput);
    expect(restoredToggle.checked).toBe(false);
    restoredToggle.click();
    await ui.editor.updateComplete;
    expect(ui.saved).not.toHaveProperty("everyday_show_current_time");
    card.setConfig(ui.saved);
    await everyday(card);
    expect(words(find(view, label))).toBe("17:45");
    expect(find(view, line)).toBeTruthy();
  });

  it("shows the Comfort icon beside the readings or by itself and reveals its state on demand", async () => {
    const mock = fixture();
    mock.update({
      comfort: { [radiator]: { enabled: true, condition: "comfortable" } } as ScheduleResponse["comfort"],
    });
    const config = { type, view: "climate-everyday", selected_entity: radiator } as const;
    const card = mountCard(mock, config);
    const view = await everyday(card);
    const readings = find(view, ".measurements");
    const comfort = find<HTMLButtonElement>(readings, ".comfort-help");
    const tooltip = find(view, "#comfort");
    expect(view.querySelector(".indicators")).toBeNull();
    expect(readings.querySelectorAll(".measurement[data-kind]")).toHaveLength(2);
    expect(comfort.getAttribute("aria-label")).toBe("Comfort");
    expect(comfort.dataset.tone).toBe("good");
    expect(comfort.querySelector('ha-icon[icon="mdi:sofa"]')).not.toBeNull();
    expect(words(comfort)).toBe("");
    expect(tooltip.classList.contains("visible")).toBe(false);

    comfort.click();
    expect(words(tooltip)).toBe("Comfortable");
    expect(tooltip.classList.contains("visible")).toBe(true);
    comfort.click();
    expect(tooltip.classList.contains("visible")).toBe(false);
    comfort.focus();
    expect(tooltip.classList.contains("visible")).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(tooltip.classList.contains("visible")).toBe(false);

    card.setConfig({ ...config, everyday_show_temperature: false });
    await everyday(card);
    expect(readings.querySelectorAll(".measurement[data-kind]")).toHaveLength(1);
    card.setConfig({ ...config, everyday_show_temperature: false, everyday_show_humidity: false });
    await everyday(card);
    expect(readings.querySelectorAll(".measurement[data-kind]")).toHaveLength(0);
    comfort.click();
    expect(tooltip.classList.contains("visible")).toBe(true);
    card.setConfig({ ...config, everyday_show_temperature: false, everyday_show_humidity: false, everyday_show_comfort: false });
    await everyday(card);
    expect(view.querySelector(".measurements, #comfort")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("shows labeled Controls beside the mode, routes mixed commands, and keeps the watermark when actions are removed", async () => {
    const mock = fixture();
    const card = mountCard(mock, { entities: [radiator, heatPump] });
    const view = await everyday(card);
    expect(labels(view, `${commands} button`)).toEqual(["Manual", "Boost", "Pause"]);
    const trigger = find(view, `.thermostat-controls > ${commands} summary`);
    expect(trigger.getAttribute("aria-label")).toBe("Controls");
    expect(words(trigger)).toBe("Controls");
    expect(trigger.querySelector('ha-icon[icon="mdi:format-list-bulleted"]')).not.toBeNull();
    expect(trigger.querySelector('ha-icon.chevron[icon="mdi:chevron-down"]')).not.toBeNull();
    expect(view.querySelector(`.identity ${commands}`)).toBeNull();
    expect(find(view, ".next + .velair-watermark").getAttribute("aria-hidden")).toBe("true");
    const action = { type: "script", script, name: "Run laundry fan", confirmation: true } as const;
    card.setConfig({
      type, view: "climate-everyday", entities: [radiator, heatPump],
      everyday_actions: [{ type: "pause" }, action, { type: "boost" }],
    });
    await everyday(card);
    expect(labels(view, `${commands} button`)).toEqual(["Pause", "Run laundry fan", "Boost"]);
    find(view, ".thermostat-tabs button:last-child").click();
    await everyday(card);

    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    openCommand(view, "Run laundry fan");
    await everyday(card);
    expect(mock.callService).not.toHaveBeenCalled();
    openCommand(view, "Run laundry fan");
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("Run laundry fan"));
    await vi.waitFor(() => expect(mock.callService).toHaveBeenCalledExactlyOnceWith("script", "turn_on", { entity_id: script }));

    openCommand(view, "Boost");
    await everyday(card);
    const dialog = find(view, '[role="dialog"]');
    expect(words(dialog)).toContain("Loft heat pump");
    expect(find<HTMLInputElement>(dialog, 'input[aria-label="Target temperature"]').value).toBe("24");
    find(dialog, 'button[type="submit"]').click();
    await vi.waitFor(() => expect(mock.callService).toHaveBeenLastCalledWith("velair", "boost", {
      entity_id: heatPump, duration_minutes: 60, temperature: 24, hvac_mode: "cool",
    }));

    card.setConfig({
      type, view: "climate-everyday", entities: [radiator, heatPump],
      everyday_actions: [],
    });
    await everyday(card);
    const logo = find(view, ".next + .velair-watermark");
    expect(logo.closest("button, a, summary, [tabindex], [role=button]")).toBeNull();
    expect(view.querySelector(commands)).toBeNull();
    expect(view.querySelector(".direct-command")).toBeNull();
    card.setConfig({ type, view: "climate-everyday", selected_entity: heatPump, everyday_show_next_event: false });
    await everyday(card);
    expect(view.querySelector(".next")).toBeNull();
    expect(find(view, ".content > .velair-watermark:last-child").getAttribute("aria-hidden")).toBe("true");
  });

  it.each([
    { action: "manual", label: "Manual" },
    { action: "boost", label: "Boost" },
    { action: "pause", label: "Pause" },
  ] as const)("shows $label directly when it is the only enabled command", async ({ action, label }) => {
    const mock = fixture();
    const types = ["manual", "boost", "pause"] as const;
    const card = mountCard(mock, {
      selected_entity: radiator, everyday_actions: types.map(type => ({ type, enabled: type === action })),
    });
    const view = await everyday(card);
    expect(view.querySelector(commands)).toBeNull();
    const button = find<HTMLButtonElement>(view, ".thermostat-controls > .direct-command");
    expect(words(button)).toBe(label);
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");

    button.click();
    await everyday(card);
    const dialog = find(view, `[role="dialog"][data-page="${action}"]`);
    expect(mock.callService).not.toHaveBeenCalled();
    find<HTMLButtonElement>(dialog, action === "boost" ? ".dialog-close" : ".form-actions button").click();
    await vi.waitFor(() => {
      expect(view.querySelector('[role="dialog"]')).toBeNull();
      expect(view.activeElement).toBe(button);
    });
  });

  it("keeps availability and confirmation for a single direct script action", async () => {
    const mock = fixture();
    mock.hass.language = "es";
    mock.hass.locale = { language: "es", time_format: "24" };
    mock.hass.states[script].state = "unavailable";
    const card = mountCard(mock, {
      selected_entity: radiator, everyday_actions: [{ type: "script", name: "Run laundry fan", script, confirmation: true }],
    });
    const view = await everyday(card);
    expect(view.querySelector(commands)).toBeNull();
    const action = find<HTMLButtonElement>(view, ".direct-command");
    expect(words(action)).toBe("Run laundry fan");
    expect(action.title).toBe("Script no disponible");
    expect(action.disabled).toBe(true);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    action.click();
    expect(confirm).not.toHaveBeenCalled();
    expect(mock.callService).not.toHaveBeenCalled();

    const states = { ...mock.hass.states, [script]: { ...mock.hass.states[script], state: "off" } };
    card.hass = { ...mock.hass, states };
    await vi.waitFor(() => expect(action.disabled).toBe(false));
    action.click();
    expect(mock.callService).not.toHaveBeenCalled();
    action.click();
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("Run laundry fan"));
    await vi.waitFor(() => expect(mock.callService).toHaveBeenCalledExactlyOnceWith("script", "turn_on", { entity_id: script }));
  });
});
