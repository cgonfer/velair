// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type {
  ExternalChangePolicy, HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus,
} from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const office = "climate.office";
const studio = "climate.studio";
const cardType = "custom:velair-card";
const quicker = { everyday_temperature_buttons: "quick-boost" } as const;
const increase = 'button[aria-label^="Increase target temperature"]';
const decrease = 'button[aria-label^="Decrease target temperature"]';

function automatic(temperature: number): ZoneRuntimeStatus {
  return {
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: temperature,
  };
}

const manual: ZoneRuntimeStatus = {
  state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
  manual_control: { active: true, source: "explicit", policy: "until_resumed" },
};

function fixture(policy: ExternalChangePolicy["action"] = "until_next_block") {
  function thermostat(state: string, name: string, temperature: number): HassState {
    return {
      state,
      attributes: {
        friendly_name: name, hvac_modes: ["off", "heat", "cool"], hvac_action: "idle",
        supported_features: 1, target_temp_step: 0.5, current_temperature: 20,
        min_temp: 8, max_temp: 32, temperature,
      },
    };
  }
  const states = {
    [office]: thermostat("heat", "Office", 22),
    [studio]: thermostat("cool", "Studio", 25),
  };
  const zone = { enabled: true, schedule: {}, external_change_policy: { action: policy, duration_minutes: 45 } };
  let schedule: ScheduleResponse = {
    configured_entities: [office, studio], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [office, studio] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [office]: zone, [studio]: zone },
    zone_runtime: { [office]: automatic(22), [studio]: automatic(25) },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const sendMessage = vi.fn((message: Record<string, unknown>) => {
    if (message.type !== "velair/enter_manual_adjustment") return schedule;
    return {
      ...schedule, configuration_revision: 2,
      zone_runtime: { ...schedule.zone_runtime, [String(message.entity_id)]: manual },
    };
  });
  type RuntimeUpdate = { loaded: boolean; schedule: ScheduleResponse };
  const listeners = new Set<(update: RuntimeUpdate) => void>();
  const hass: HomeAssistant = {
    language: "en", states, callService, locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>) { return sendMessage(message) as T; },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type !== "velair/subscribe_updates") return () => {};
        const publish = (update: RuntimeUpdate) => listener(update as T);
        listeners.add(publish);
        publish({ loaded: true, schedule });
        return () => { listeners.delete(publish); };
      },
    },
  };
  return {
    callService, hass, schedule, sendMessage, states,
    pushOfficeRuntime(runtime: ZoneRuntimeStatus) {
      schedule = { ...schedule, zone_runtime: { ...schedule.zone_runtime, [office]: runtime } };
      for (const listener of listeners) listener({ loaded: true, schedule });
    },
  };
}

type EverydayView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

function words(element: Element): string {
  return element.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const match = [...root.querySelectorAll<HTMLButtonElement>("button")].find(candidate =>
    candidate.getAttribute("aria-label") === label || words(candidate) === label
  );
  if (!match) throw new Error(`Missing button ${label}`);
  return match;
}

async function settle(card: VelairCard): Promise<ShadowRoot> {
  for (let turn = 0; turn < 4; turn++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<EverydayView>("velair-everyday-climate")?.updateComplete;
  }
  return required<EverydayView>(card.shadowRoot!, "velair-everyday-climate").shadowRoot;
}

function config(options: Partial<VelairCardConfig> = {}): VelairCardConfig {
  return { type: cardType, view: "climate-everyday", selected_entity: office, ...options };
}

async function mount(mock: ReturnType<typeof fixture>, options: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config(options));
  card.hass = mock.hass;
  document.body.append(card);
  return { card, view: await settle(card) };
}

function write(control: HTMLInputElement | HTMLSelectElement, value: string, eventType = "input") {
  control.value = value;
  control.dispatchEvent(new Event(eventType, { bubbles: true }));
}

function click(root: ParentNode, selector: string) {
  required<HTMLButtonElement>(root, selector).click();
}

function setpoint(root: ParentNode): string {
  return words(required(root, ".setpoint"));
}

function optionalDurationField(root: ParentNode): HTMLInputElement | null {
  return root.querySelector('input[name="quick-boost-minutes"]');
}

function durationField(root: ParentNode, unit: "hours" | "minutes" = "minutes"): HTMLInputElement {
  return required(root, `input[name="quick-boost-${unit}"]`);
}

function durationValues(root: ParentNode): string[] {
  return [durationField(root, "hours").value, durationField(root).value];
}

function press(input: HTMLInputElement, key: string): void {
  input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

afterEach(() => document.body.replaceChildren());

describe("Everyday Quick Boost from the Lovelace card", () => {
  it.each(["Apply", "Discard"] as const)("keeps only the thermostat and draft controls interactive until %s", async action => {
    const mock = fixture();
    const { card, view } = await mount(mock, { ...quicker, everyday_logo_opens_panel: true });
    const covered = [".thermostat-details", ".timeline", ".next", ".velair-panel-shortcut"].map(selector => required(view, selector));
    const layout = required<HTMLElement>(view, ".content");
    expect(covered.every(element => !element.hasAttribute("inert"))).toBe(true);

    click(view, increase);
    await settle(card);
    expect(covered.every(element => element.hasAttribute("inert"))).toBe(true);
    expect(required(view, increase).closest("[inert]")).toBeNull();
    expect(button(view, action).closest("[inert]")).toBeNull();

    button(view, action).click();
    await vi.waitFor(() => expect(view.querySelector(".quick-boost")).toBeNull());
    expect(covered.every(element => !element.hasAttribute("inert"))).toBe(true);
    expect(layout.hasAttribute("data-quick-boost")).toBe(false);
    expect(layout.style.getPropertyValue("--quick-boost-height")).toBe("");
  });

  it("takes repeated heating target edits and applies exact typed minutes only when confirmed", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, { ...quicker, everyday_boost_from_temperature_buttons: true });
    click(view, increase);
    await settle(card);
    click(view, increase);
    await settle(card);
    click(view, decrease);
    await settle(card);

    expect(view.querySelector('dialog, [aria-modal="true"]')).toBeNull();
    expect(view.querySelector(".target-surface + .quick-boost")).not.toBeNull();
    expect(setpoint(view)).toContain("22.5");
    write(durationField(view), "25");
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.sendMessage.mock.calls.some(([message]) => message.type === "velair/enter_manual_adjustment")).toBe(false);

    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 22.5, hvac_mode: "heat", duration_minutes: 85,
    });
  });

  it("selects either field on click and moves from hours to minutes on Enter without applying", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    const hours = durationField(view, "hours");
    const minutes = durationField(view);
    const group = required(view, '[role="group"][aria-label="Duration"]');
    expect(group.querySelectorAll("input")).toHaveLength(2);
    expect(hours.getAttribute("enterkeyhint")).toBe("next");
    expect(minutes.getAttribute("enterkeyhint")).toBe("done");
    expect(hours.inputMode).toBe("numeric");
    expect(minutes.inputMode).toBe("numeric");

    hours.focus();
    for (const field of [hours, minutes]) {
      expect(view.activeElement).toBe(field);
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
      field.setSelectionRange(1, 1);
      field.click();
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
      press(field, "Enter");
    }
    expect(view.activeElement).not.toBe(minutes);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("shows the Quick Boost controls and duration in Spanish", async () => {
    const mock = fixture();
    mock.hass.language = "es";
    mock.hass.locale = { language: "es", time_format: "24" };
    const { card, view } = await mount(mock, quicker);
    click(view, 'button[aria-label^="Aumentar la consigna"]');
    await settle(card);
    const draft = required(view, ".quick-boost");
    expect(words(required(draft, "strong"))).toBe("Refuerzo rápido");
    expect(draft.querySelector('[role="group"][aria-label="Duración"]')).not.toBeNull();
    expect(button(draft, "Descartar").disabled).toBe(false);
    expect(button(draft, "Aplicar").disabled).toBe(false);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("restores the draft on return until Discard, then applies only the cooling target", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, { ...quicker, entities: [office, studio] });
    click(view, increase);
    await settle(card);
    write(durationField(view), "27");
    await settle(card);
    button(required(view, ".thermostat-tabs"), "Studio").click();
    await settle(card);
    expect(setpoint(view)).toContain("25");
    expect(optionalDurationField(view)).toBeNull();
    button(required(view, ".thermostat-tabs"), "Office").click();
    await settle(card);
    expect(setpoint(view)).toContain("22.5");
    expect(durationValues(view)).toEqual(["1", "27"]);
    button(view, "Discard").click();
    await settle(card);
    expect(setpoint(view)).toContain("22");
    expect(setpoint(view)).not.toContain("22.5");
    expect(optionalDurationField(view)).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();

    button(required(view, ".thermostat-tabs"), "Studio").click();
    await settle(card);
    click(view, decrease);
    await settle(card);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: studio, temperature: 24.5, hvac_mode: "cool", duration_minutes: 60,
    });
  });

  it("drafts both bounds of the running range and submits them without a scalar temperature", async () => {
    const mock = fixture();
    mock.states[office] = {
      state: "heat_cool",
      attributes: {
        ...mock.states[office].attributes, supported_features: 2, hvac_modes: ["off", "heat_cool"],
        target_temp_low: 19, target_temp_high: 23, temperature: undefined,
      },
    };
    mock.schedule.zone_runtime![office] = {
      ...automatic(22), target_temperature: undefined, target_temp_low: 19, target_temp_high: 23,
    };
    const { card, view } = await mount(mock, quicker);
    click(view, '[role="group"][aria-label="Lower target"] button[aria-label^="Increase"]');
    await settle(card);
    click(view, '[role="group"][aria-label="Upper target"] button[aria-label^="Decrease"]');
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();

    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, target_temp_low: 19.5, target_temp_high: 22.5, hvac_mode: "heat_cool",
      duration_minutes: 60,
    });
  });

  it("uses a direct climate adjustment when the card is already in Manual", async () => {
    const mock = fixture();
    mock.schedule.zone_runtime![office] = manual;
    const { card, view } = await mount(mock, quicker);
    click(view, decrease);
    await settle(card);
    expect(optionalDurationField(view)).toBeNull();
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("climate", "set_temperature", {
      entity_id: office, temperature: 21.5,
    });
  });

  it("abandons its proposed target and duration when the card changes button workflow", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    write(durationField(view), "23");
    await settle(card);

    card.setConfig(config({ everyday_temperature_buttons: "boost" }));
    await settle(card);
    expect(optionalDurationField(view)).toBeNull();
    expect(setpoint(view)).not.toContain("22.5");
    expect(mock.callService).not.toHaveBeenCalled();

    card.setConfig(config(quicker));
    await settle(card);
    click(view, decrease);
    await settle(card);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 21.5, hvac_mode: "heat", duration_minutes: 60,
    });
  });

  it("discards the pending draft when a different client starts an active Boost", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    write(durationField(view), "23");
    await settle(card);

    mock.pushOfficeRuntime({
      ...automatic(26), state: "boost", target_hvac_mode: "heat", until: "2099-01-01T12:00:00Z",
    });
    await settle(card);
    expect(optionalDurationField(view)).toBeNull();
    expect(setpoint(view)).toContain("26");
    click(view, increase);
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();

    mock.pushOfficeRuntime(automatic(22));
    await settle(card);
    expect(optionalDurationField(view)).toBeNull();
    click(view, decrease);
    await settle(card);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 21.5, hvac_mode: "heat", duration_minutes: 60,
    });
  });

  it("initializes the advanced form from the pending timer and replaces it on submit", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    write(durationField(view), "23");
    await settle(card);

    const commands = required(view, '[data-picker="commands"]');
    required<HTMLElement>(commands, "summary").click();
    click(commands, 'button[data-value="boost"]');
    await settle(card);
    const modal = required(view, 'dialog[open][data-page="boost"]');
    expect(required<HTMLInputElement>(modal, 'input[aria-label="Target temperature"]').value).toBe("22.5");
    expect(required<HTMLInputElement>(modal, "#duration-amount").value).toBe("83");
    expect(mock.callService).not.toHaveBeenCalled();
    click(modal, 'button[type="submit"]');
    await vi.waitFor(() => expect(optionalDurationField(view)).toBeNull());
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 22.5, hvac_mode: "heat", duration_minutes: 83,
    });
  });

  it.each(["boost", "quick-boost"] as const)("opens %s from + with the Boost menu action hidden", async behavior => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      everyday_temperature_buttons: behavior,
      everyday_actions: [{ type: "boost", enabled: false }, { type: "pause" }],
    });
    expect(words(required(view, ".direct-command"))).toBe("Pause");
    click(view, increase);
    await settle(card);
    if (behavior === "boost") {
      const modal = required(view, 'dialog[open][data-page="boost"]');
      expect(required<HTMLInputElement>(modal, 'input[aria-label="Target temperature"]').value).toBe("22.5");
    } else {
      expect(durationValues(view)).toEqual(["1", "00"]);
    }
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it.each([
    ["legacy true", {}, true, true],
    ["legacy false", {}, false, false],
    ["explicit modal over legacy false", { everyday_temperature_buttons: "boost" }, false, true],
    ["explicit policy over legacy true", { everyday_temperature_buttons: "policy" }, true, false],
  ] as const)("preserves %s", async (_description, options, legacy, opensModal) => {
    const mock = fixture();
    const { card, view } = await mount(mock, { ...options, everyday_boost_from_temperature_buttons: legacy });
    click(view, increase);
    await settle(card);
    if (opensModal) {
      expect(view.querySelector('dialog[open][data-page="boost"]')).not.toBeNull();
      expect(mock.callService).not.toHaveBeenCalled();
    } else {
      expect(view.querySelector("dialog")).toBeNull();
      expect(optionalDurationField(view)).toBeNull();
      expect(mock.callService).toHaveBeenCalledExactlyOnceWith("climate", "set_temperature", {
        entity_id: office, temperature: 22.5,
      });
    }
  });

  it.each(["off", "unpublished mode", "boost"] as const)("does not open Quick Boost when %s", async (condition) => {
    const mock = fixture("keep_automatic");
    if (condition === "boost") {
      mock.schedule.zone_runtime![office] = {
        ...automatic(22), state: "boost", target_hvac_mode: "heat", until: "2099-01-01T12:00:00Z",
      };
    } else {
      mock.states[office].state = condition === "off" ? "off" : "cool";
      mock.states[office].attributes.hvac_modes = ["off", "heat"];
    }
    const { card, view } = await mount(mock, quicker);
    view.querySelector<HTMLButtonElement>(increase)?.click();
    await settle(card);
    expect(view.querySelector("dialog")).toBeNull();
    expect(optionalDurationField(view)).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("uses the current mode filter, allowing a different thermostat with a permitted running mode", async () => {
    const mock = fixture("keep_automatic");
    const { card, view } = await mount(mock, {
      ...quicker, entities: [office, studio],
      everyday_excluded_hvac_modes: { [office]: ["heat"], [studio]: ["heat"] },
    });
    click(view, increase);
    await settle(card);
    expect(optionalDurationField(view)).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();

    button(required(view, ".thermostat-tabs"), "Studio").click();
    await settle(card);
    click(view, decrease);
    await settle(card);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: studio, temperature: 24.5, hvac_mode: "cool", duration_minutes: 60,
    });
  });
});

describe("Everyday Quick Boost duration boundaries", () => {
  it("pads minutes after editing without interrupting typing or changing the applied duration", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    const minutes = durationField(view);
    expect(required(view, ".quick-boost-duration > span[aria-hidden=true]").textContent).toBe(":");
    expect(durationValues(view)).toEqual(["1", "00"]);
    minutes.focus();
    write(minutes, "2");
    await settle(card);
    expect(minutes.value).toBe("2");
    write(minutes, "25");
    minutes.blur();
    await settle(card);
    expect(minutes.value).toBe("25");
    minutes.focus();
    write(minutes, "");
    minutes.blur();
    await settle(card);
    expect(minutes.value).toBe("00");
    minutes.focus();
    write(minutes, "5");
    press(minutes, "Enter");
    await settle(card);
    expect(durationValues(view)).toEqual(["1", "05"]);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", expect.objectContaining({ duration_minutes: 65 }));
  });

  it("uses only positive slider stops with a legacy zero minimum and keeps the final partial step", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: 0, max_minutes: 45, step_minutes: 10, initial_minutes: 7 },
    });
    click(view, increase);
    await settle(card);
    const slider = required<HTMLInputElement>(view, 'input[type="range"]');
    expect(durationValues(view)).toEqual(["0", "07"]);
    expect(slider.max).toBe("4");
    for (const [index, expected] of [10, 20, 30, 40, 45].entries()) {
      write(slider, String(index));
      await settle(card);
      expect(durationValues(view)).toEqual(["0", String(expected)]);
      expect(button(view, "Apply").disabled).toBe(false);
    }
  });

  it("only reports a temporary zero after leaving the fields and allows exact one-minute timers", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, quicker);
    click(view, increase);
    await settle(card);
    const hours = durationField(view, "hours");
    const minutes = durationField(view);
    hours.focus();
    write(hours, "0");
    minutes.focus();
    await settle(card);
    expect(button(view, "Apply").disabled).toBe(true);
    expect(view.querySelector("#quick-boost-duration-error")).toBeNull();
    minutes.blur();
    await settle(card);
    expect(required(view, "#quick-boost-duration-error").textContent).toContain("at least 1 min");
    write(minutes, "1");
    await settle(card);
    minutes.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    await settle(card);
    expect(durationValues(view)).toEqual(["0", "01"]);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", expect.objectContaining({ duration_minutes: 1 }));
  });

  it("blocks malformed text, zero and values beyond either configured bound", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: 7, max_minutes: 94, step_minutes: 10 },
    });
    click(view, increase);
    await settle(card);
    for (const [hours, minutes] of [["1", ""], ["abc", "30"], ["1", "60"], ["0", "0"], ["0", "6"], ["1", "35"]]) {
      write(durationField(view, "hours"), hours);
      write(durationField(view), minutes);
      await settle(card);
      expect(button(view, "Apply").disabled, `${hours} h ${minutes} min`).toBe(true);
      button(view, "Apply").click();
      expect(mock.callService).not.toHaveBeenCalled();
    }
  });

  it("steps hours or minutes from the exact duration and stops at the configured bounds", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: 7, max_minutes: 94, step_minutes: 10 },
    });
    click(view, increase);
    await settle(card);
    const hours = durationField(view, "hours");
    const minutes = durationField(view);
    for (const [field, key, expected] of [
      [minutes, "ArrowDown", ["0", "59"]],
      [minutes, "ArrowUp", ["1", "00"]],
      [hours, "ArrowUp", ["1", "34"]],
      [minutes, "ArrowUp", ["1", "34"]],
      [minutes, "ArrowDown", ["1", "33"]],
      [hours, "ArrowDown", ["0", "33"]],
      [hours, "ArrowDown", ["0", "07"]],
      [minutes, "ArrowDown", ["0", "07"]],
    ] as const) {
      press(field, key);
      await settle(card);
      expect(durationValues(view)).toEqual(expected);
    }
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it.each([
    ["below minimum", 75, 120, 75],
    ["above maximum", 0, 47, 47],
    ["fixed positive", 37, 37, 37],
    ["maximum supported duration", 10080, 10080, 10080],
  ] as const)("uses the clamped initial duration for %s", async (_description, min, max, expected) => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: min, max_minutes: max, step_minutes: 10 },
    });
    click(view, increase);
    await settle(card);
    expect(durationValues(view)).toEqual([String(Math.floor(expected / 60)), String(expected % 60).padStart(2, "0")]);
    if (min === max) expect(view.querySelector('input[type="range"]')).toBeNull();
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 22.5, hvac_mode: "heat", duration_minutes: expected,
    });
  });

  it("never applies a fixed zero duration", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: 0, max_minutes: 0, step_minutes: 10 },
    });
    click(view, increase);
    await settle(card);
    expect(view.querySelector('input[type="range"]')).toBeNull();
    const apply = button(view, "Apply");
    expect(apply.disabled).toBe(true);
    apply.click();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("snaps from the configured minimum and reaches a maximum outside the step grid", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, {
      ...quicker, everyday_quick_boost: { min_minutes: 7, max_minutes: 94, step_minutes: 10 },
    });
    click(view, increase);
    await settle(card);
    const slider = required<HTMLInputElement>(view, 'input[type="range"]');
    expect([...view.querySelectorAll(".quick-boost-limits > span")].map(words)).toEqual(["7 min", "1 h 34 min"]);
    write(slider, slider.min);
    await settle(card);
    expect(durationValues(view)).toEqual(["0", "07"]);
    expect(slider.getAttribute("aria-valuetext")).toBe("7 min");
    write(slider, String(Number(slider.max) - Number(slider.step)));
    await settle(card);
    expect(durationValues(view)).toEqual(["1", "27"]);
    write(slider, slider.max);
    await settle(card);
    expect(durationValues(view)).toEqual(["1", "34"]);
    button(view, "Apply").click();
    await settle(card);
    expect(mock.callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, temperature: 22.5, hvac_mode: "heat", duration_minutes: 94,
    });
  });
});

describe("Everyday Quick Boost editor", () => {
  async function editorFor(mock: ReturnType<typeof fixture>, savedConfig: VelairCardConfig) {
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    editor.setConfig(savedConfig);
    editor.hass = mock.hass;
    document.body.append(editor);
    await editor.updateComplete;
    const view = editor.shadowRoot!;
    const buttons = required(view, '[data-everyday-section="controls"]');
    required<HTMLElement>(buttons, "summary").click();
    await editor.updateComplete;
    return { editor, view };
  }

  it("persists its three settings through config-changed and shows defaults on a separate card", async () => {
    const mock = fixture();
    const { editor, view } = await editorFor(mock, config({
      everyday_boost_from_temperature_buttons: true, everyday_show_humidity: false,
    }));
    const onChanged = vi.fn<(event: Event) => void>();
    editor.addEventListener("config-changed", onChanged);
    const picker = required<HTMLSelectElement>(view, 'select[name="everyday_temperature_buttons"]');
    expect(picker.value).toBe("boost");
    expect([...picker.options].map(option => [option.value, words(option)])).toEqual([
      ["policy", "Follow thermostat policy"], ["boost", "Open Boost"], ["quick-boost", "Open Quick Boost in the card"],
    ]);
    write(picker, "quick-boost", "change");
    await editor.updateComplete;

    const minuteField = (root: ShadowRoot, name: string) => required<HTMLInputElement>(root, `input[name="${name}"]`);
    const names = ["min_minutes", "max_minutes", "step_minutes"];
    expect(names.map(name => minuteField(view, name).value)).toEqual(["", "240", "10"]);
    expect(minuteField(view, "min_minutes").placeholder).toBe("Automatic");
    expect(minuteField(view, "min_minutes").min).toBe("1");
    for (const [name, value] of [["min_minutes", "7"], ["max_minutes", "94"], ["step_minutes", "13"]]) {
      write(minuteField(view, name), value, "change");
      await editor.updateComplete;
    }
    const change = onChanged.mock.lastCall?.[0] as CustomEvent<{ config: VelairCardConfig }>;
    const saved = change.detail.config;
    expect(saved).toMatchObject({
      view: "climate-everyday", selected_entity: office, everyday_show_humidity: false,
      everyday_temperature_buttons: "quick-boost",
      everyday_quick_boost: { min_minutes: 7, max_minutes: 94, step_minutes: 13 },
    });
    onChanged.mockClear();
    write(minuteField(view, "step_minutes"), "1.5", "change");
    await editor.updateComplete;
    expect(onChanged).not.toHaveBeenCalled();

    const reloaded = await editorFor(mock, saved);
    const separate = await editorFor(mock, config(quicker));
    expect(names.map(name => minuteField(reloaded.view, name).value)).toEqual(["7", "94", "13"]);
    expect(names.map(name => minuteField(separate.view, name).value)).toEqual(["", "240", "10"]);
    const zeroChange = vi.fn<(event: Event) => void>();
    separate.editor.addEventListener("config-changed", zeroChange);
    write(minuteField(separate.view, "max_minutes"), "0", "change");
    await separate.editor.updateComplete;
    expect(zeroChange).not.toHaveBeenCalled();
    expect(minuteField(separate.view, "max_minutes").value).toBe("240");
    const minimum = minuteField(view, "min_minutes");
    write(minimum, "0", "input");
    expect(minimum.value).toBe("7");
    write(minimum, "0", "change");
    expect(minimum.value).toBe("7");
    expect(onChanged).not.toHaveBeenCalled();
    write(minimum, "", "change");
    await editor.updateComplete;
    expect((onChanged.mock.lastCall?.[0] as CustomEvent<{ config: VelairCardConfig }>).detail.config
      .everyday_quick_boost).toEqual({ min_minutes: 0, max_minutes: 94, step_minutes: 13 });
    expect(required(view, "#quick-boost-bounds-help").textContent).toContain("13 min");
    expect(mock.callService).not.toHaveBeenCalled();
  });
});
