// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const zone = "climate.loft";
const script = "script.air_loft";
const picker = 'details[data-picker="mode"]';
const display = 'select[name="everyday_mode_display"]';
const step = 'button[aria-label^="Increase target temperature"]';
const config = (options: Partial<VelairCardConfig> = {}): VelairCardConfig & { type: string } => ({
  type: "custom:velair-card", view: "climate-everyday", selected_entity: zone, ...options,
});

function fixture(mode: string, external = false): HomeAssistant {
  const schedule: ScheduleResponse = {
    configured_entities: [zone], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [zone] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [zone]: { enabled: true, schedule: {},
      execution: external ? { type: "external", provider: "demo" } : undefined,
      external_change_policy: { action: "until_next_block" } } },
    zone_runtime: { [zone]: {
      state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
      target_action: "set_temperature", target_temperature: 22,
    } },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  return {
    language: "en", config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    states: {
      [zone]: { state: mode, attributes: {
        friendly_name: "Loft", current_temperature: 20, current_humidity: 45, temperature: 22,
        min_temp: 8, max_temp: 32, target_temp_step: 0.5, supported_features: 1,
        hvac_modes: ["off", "heat", "cool"], hvac_action: "idle",
      } },
      [script]: { state: "off", attributes: { friendly_name: "Air loft" } },
    },
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (value: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
    callService: vi.fn(async () => undefined),
  };
}

function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

async function mount(hass: HomeAssistant, options: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config(options));
  card.hass = hass;
  document.body.append(card);
  const view = await vi.waitFor(() => {
    const root = card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot;
    expect(root?.querySelector("h2")?.textContent).toContain("Loft");
    return root!;
  });
  return { card, view };
}

async function edit(hass: HomeAssistant, initial: VelairCardConfig) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved = initial;
  editor.setConfig(saved);
  editor.hass = hass;
  editor.addEventListener("config-changed", event => {
    saved = structuredClone((event as CustomEvent).detail.config);
    editor.setConfig(saved);
  });
  document.body.append(editor);
  const root = editor.shadowRoot!;
  await vi.waitFor(() => expect(root.textContent).toContain("Loft"));
  return {
    editor, root, get saved() { return saved; },
    async choose(value: string) {
      const field = find<HTMLSelectElement>(root, display);
      field.value = value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
    },
  };
}

afterEach(() => document.body.replaceChildren());

describe("Everyday HVAC mode display", () => {
  it.each([
    ["classic", "heat", "mdi:fire", "Heat"],
    ["compact", "cool", "mdi:snowflake", "Cool"],
  ] as const)("shows %s mode help while another card keeps the original selector", async (layout, mode, icon, name) => {
    const hass = fixture(mode);
    const legacy = await mount(hass);
    const { card, view } = await mount(hass, {
      everyday_information_layout: layout, everyday_mode_display: "indicator", everyday_mode_control: "show",
    });
    expect(view.querySelector(`${picker}, .controls-divider`)).toBeNull();
    const icons = view.querySelectorAll(`ha-icon[icon="${icon}"]`);
    expect(icons).toHaveLength(1);
    const trigger = icons[0].closest("button")!;
    expect(trigger.closest(".measurements")).not.toBeNull();
    trigger.click();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const help = view.getElementById(trigger.getAttribute("aria-controls")!);
    expect(help?.textContent).toContain(name);
    expect(help?.textContent).toContain("Idle");
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    trigger.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    await vi.waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("true"), { timeout: 2500 });
    expect(view.querySelector("dialog, details[open]")).toBeNull();
    card.setConfig(config({ everyday_mode_display: "hidden" }));
    await vi.waitFor(() => expect(view.querySelector(`${picker}, ha-icon[icon="${icon}"], .controls-divider`)).toBeNull());
    expect(find(legacy.view, `${picker} summary`).textContent).toContain(name);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it("falls back to the original read-only mode for an unknown display, even with repeated mode slots", async () => {
    const hass = fixture("heat");
    const options = config({
      everyday_information_layout: "custom", everyday_information_rows: [["mode", "temperature"], ["mode"]],
      everyday_mode_control: "show",
    });
    const { card, view } = await mount(hass, { ...options, everyday_mode_display: "obsolete" } as unknown as VelairCardConfig);
    expect(find(view, ".thermostat-controls").textContent).toContain("Heat");
    expect(view.querySelector(picker)).toBeNull();
    card.setConfig({ ...options, everyday_mode_display: "indicator" });
    await vi.waitFor(() => expect(view.querySelector(".controls-divider")).toBeNull());
    expect(view.querySelectorAll('ha-icon[icon="mdi:fire"]')).toHaveLength(1);
    find(view, 'details[data-picker="commands"] summary').click();
    expect(find<HTMLButtonElement>(view, 'button[data-value="boost"]').disabled).toBe(true);
    find(view, 'button[data-value="pause"]').click();
    const pause = await vi.waitFor(() => find(view, 'dialog[data-page="pause"]'));
    expect(pause.querySelector('button[data-value="turn_off"]')).toBeNull();
    expect(pause.querySelector('button[data-value="turn_off_once"]')).toBeNull();
    find(pause, 'button[type="submit"]').click();
    await vi.waitFor(() => expect(hass.callService).toHaveBeenCalledExactlyOnceWith("velair", "pause_zone", {
      entity_id: zone, duration_minutes: 60, action: "none", pause_id: "velair.card.everyday", expected_unpaused: true,
    }));
  });

  it("still applies an allowed Quick Boost in cooling mode when the selector is hidden", async () => {
    const hass = fixture("cool");
    const { view } = await mount(hass, {
      everyday_mode_display: "hidden", everyday_temperature_buttons: "quick-boost", everyday_actions: [],
    });
    expect(view.querySelector(".thermostat-controls")).toBeNull();
    find(view, step).click();
    await vi.waitFor(() => find(view, 'input[name="quick-boost-minutes"]'));
    expect(hass.callService).not.toHaveBeenCalled();
    const apply = [...view.querySelectorAll("button")].find(button => button.textContent.trim() === "Apply");
    expect(apply).toBeDefined();
    apply!.click();
    await vi.waitFor(() => expect(hass.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: zone, temperature: 22.5, hvac_mode: "cool", duration_minutes: 60,
    }));
  });

  it("preserves a moved mode and per-zone exclusions through Hidden and a new editing session", async () => {
    const hass = fixture("cool");
    const exclusions = { [zone]: ["cool"] };
    const first = await edit(hass, config({
      everyday_information_layout: "custom", everyday_excluded_hvac_modes: exclusions,
      everyday_information_rows: [["temperature", "mode", "humidity"], ["comfort", "room_assist",
        "preconditioning", "diagnostics", "override", "windows_open", "windows_closed"]],
    }));
    expect(find<HTMLSelectElement>(first.root, display).value).toBe("controls");
    await first.choose("indicator");
    find(first.root, 'button[data-item="mode"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    await first.editor.updateComplete;
    expect(first.saved.everyday_information_rows?.[0]).toEqual(["mode", "temperature", "humidity"]);
    await first.choose("hidden");
    expect(first.root.querySelector('[data-item="mode"]')).toBeNull();
    first.editor.remove();
    const second = await edit(hass, first.saved);
    expect(find<HTMLSelectElement>(second.root, display).value).toBe("hidden");
    await second.choose("indicator");
    expect(second.saved.everyday_excluded_hvac_modes).toEqual(exclusions);
    const { view } = await mount(hass, second.saved);
    const mode = find(view, 'ha-icon[icon="mdi:snowflake"]');
    expect(mode.compareDocumentPosition(find(view, '[data-kind="temperature"]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(view.querySelector(picker)).toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it.each(["hidden", "indicator"] as const)("keeps %s distinct from permissions when cooling is excluded", async placement => {
    const hass = fixture("cool");
    const { view } = await mount(hass, {
      everyday_mode_display: placement, everyday_excluded_hvac_modes: { [zone]: ["cool"] },
      everyday_temperature_buttons: "quick-boost", everyday_actions: [{ type: "boost" }, { type: "script", name: "Air loft", script }],
    });
    expect(find<HTMLButtonElement>(view, step).disabled).toBe(true);
    expect(view.textContent).not.toContain("Air loft");
    expect(view.querySelector(`${picker}, .controls-divider`)).toBeNull();
    find(view, 'button[aria-haspopup="dialog"]').click();
    const dialog = await vi.waitFor(() => find(view, 'dialog[data-page="boost"]'));
    const submit = find<HTMLButtonElement>(dialog, 'button[type="submit"]');
    expect(submit.disabled).toBe(true);
    find(dialog, `${picker} summary`).click();
    expect(dialog.querySelector('button[data-value="cool"]')).toBeNull();
    find(dialog, 'button[data-value="heat"]').click();
    await vi.waitFor(() => expect(submit.disabled).toBe(false));
    submit.click();
    await vi.waitFor(() => expect(hass.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: zone, hvac_mode: "heat", duration_minutes: 60, temperature: 22,
    }));
  });

  it("retains the Off warning and removes stale help when the thermostat goes unavailable", async () => {
    const hass = fixture("off");
    const options = { everyday_actions: [] };
    const { view, card } = await mount(hass, { ...options, everyday_mode_display: "indicator" });
    const power = find(view, 'ha-icon[icon="mdi:power"]').closest("button")!;
    power.click();
    expect(view.getElementById(power.getAttribute("aria-controls")!)?.textContent).toContain("Off");
    expect(view.querySelector(".thermostat-controls")).toBeNull();
    card.setConfig(config({ ...options, everyday_mode_display: "hidden" }));
    await vi.waitFor(() => expect(view.querySelector('ha-icon[icon="mdi:power"]')).toBeNull());
    expect(view.textContent).toContain("Off");
    card.hass = { ...hass, states: { ...hass.states, [zone]: { ...hass.states[zone], state: "unavailable" } } };
    await vi.waitFor(() => expect(view.textContent).toContain("Thermostat unavailable"));
    card.setConfig(config({ ...options, everyday_mode_display: "indicator" }));
    await card.updateComplete;
    expect(view.textContent).toContain("Thermostat unavailable");
    expect(view.querySelector('.thermostat-controls, button[aria-expanded="true"], ha-icon[icon="mdi:power"]')).toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it.each(["indicator", "hidden"] as const)("retains external ownership with %s and no built-in actions", async placement => {
    const hass = fixture("cool", true);
    const { view } = await mount(hass, { everyday_mode_display: placement });
    expect(view.textContent).toContain("External control");
    expect(view.querySelector(".thermostat-controls")).toBeNull();
    expect(view.querySelectorAll('ha-icon[icon="mdi:snowflake"]')).toHaveLength(placement === "indicator" ? 1 : 0);
    expect(hass.callService).not.toHaveBeenCalled();
  });
});
