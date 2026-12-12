// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const radiator = "climate.radiator";
const airConditioner = "climate.air_conditioner";
const unmanaged = "climate.unmanaged";
const up = 'button[aria-label="Increase target temperature"]';
const down = 'button[aria-label="Decrease target temperature"]';
const modal = '[role="dialog"]';

function thermostat(state: string, attributes: Partial<HassState["attributes"]> = {}): HassState {
  return {
    state,
    attributes: {
      current_temperature: 19.75, supported_features: 1, hvac_modes: ["off", "heat", "cool"],
      min_temp: 8, max_temp: 30, target_temp_step: 0.5,
      ...attributes,
    },
  } as HassState;
}

function automatic(temperature: number): ZoneRuntimeStatus {
  return {
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: temperature,
  } as ZoneRuntimeStatus;
}

function manual(): ZoneRuntimeStatus {
  return {
    state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
    manual_control: { active: true, policy: "until_resumed" },
  };
}

function fakeHomeAssistant(language = "en") {
  const states: Record<string, HassState> = {
    [radiator]: thermostat("heat", { friendly_name: "Radiator", temperature: 20.5, hvac_action: "heating" }),
    [airConditioner]: thermostat("cool", { friendly_name: "Air conditioner", temperature: 24.5, hvac_action: "cooling" }),
    [unmanaged]: thermostat("heat", { friendly_name: "Unmanaged radiator", temperature: 29 }),
  };
  const schedule = {
    configured_entities: [radiator, airConditioner], configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running", active_overrides: {},
    next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: [radiator, airConditioner] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: {
      [radiator]: { enabled: true, schedule: {}, external_change_policy: { action: "until_next_block" } },
      [airConditioner]: { enabled: true, schedule: {}, external_change_policy: { action: "for_duration", duration_minutes: 60 } },
    },
    zone_runtime: { [radiator]: automatic(22.5), [airConditioner]: automatic(27) },
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async (_domain: string, _service: string, _data?: Record<string, unknown>) => undefined);
  const send = vi.fn(async (message: { type: string; entity_id?: string }) => {
    if (message.type !== "velair/enter_manual_adjustment" || !message.entity_id) return schedule;
    const unit = schedule.member_to_unit?.[message.entity_id] ?? message.entity_id;
    return {
      ...schedule, configuration_revision: Number(schedule.configuration_revision) + 1,
      zone_runtime: { ...schedule.zone_runtime, [unit]: manual() },
    };
  });
  const hass = {
    states, callService, language, locale: { language, time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: send,
      subscribeMessage: vi.fn(async (listener: (value: unknown) => void, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      }),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { states, schedule, callService, send, hass };
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, `missing ${selector}`).not.toBeNull();
  return element!;
}

function read(node: Node) {
  return (node.textContent ?? "").replace(/\s+/g, " ").trim();
}

type EverydayElement = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

async function settle(card: VelairCard) {
  for (let turn = 0; turn < 4; turn++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<EverydayElement>("velair-everyday-climate")?.updateComplete;
    await Promise.resolve();
  }
  return card.shadowRoot!;
}

async function mount(mock: ReturnType<typeof fakeHomeAssistant>, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: radiator, ...config });
  card.hass = mock.hass;
  document.body.append(card);
  const root = await settle(card);
  return { card, root, view: root.querySelector<EverydayElement>("velair-everyday-climate")?.shadowRoot ?? root };
}

function click(root: ParentNode, selector: string) {
  required<HTMLButtonElement>(root, selector).click();
}

function fill(root: ParentNode, selector: string, value: string) {
  const field = required<HTMLInputElement>(root, selector);
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function choose(root: ParentNode, id: string, value: string) {
  const picker = required(root, `[data-picker="${id}"]`);
  click(picker, "summary");
  click(picker, `button[data-value="${value}"]`);
}

function press(element: Element, key: string) {
  return element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function listedModes(picker: Element) {
  return Array.from(picker.querySelectorAll<HTMLButtonElement>("button[data-value]"), button => [
    button.dataset.value, read(button), Boolean(button.querySelector('ha-icon[icon][aria-hidden="true"]')),
  ]);
}

const offset = '#boost-offset';
const apply = 'button[type="submit"]';

async function openBoost(card: VelairCard, view: ShadowRoot) {
  const trigger = required<HTMLElement>(view, '[data-picker="commands"] summary');
  expect(trigger.getAttribute("aria-label")).toBeTruthy();
  expect(trigger.querySelector('ha-icon[icon="mdi:format-list-bulleted"]')).not.toBeNull();
  trigger.click();
  await settle(card);
  click(view, '[data-picker="commands"] button[data-value="boost"]');
  await settle(card);
  return required(view, modal);
}

afterEach(() => document.body.replaceChildren());

describe("Everyday climate refinement acceptance", () => {
  it("confirms Manual before adjusting each selected physical heating or cooling target", async () => {
    const mock = fakeHomeAssistant();
    const { card, view } = await mount(mock, { entities: [radiator, unmanaged, airConditioner] });
    const tabs = Array.from(view.querySelectorAll<HTMLButtonElement>("nav [data-thermostat]"));
    expect(tabs.map(read)).toEqual(["Radiator", "Air conditioner"]);
    expect(tabs.map(tab => tab.getAttribute("aria-pressed"))).toEqual(["true", "false"]);

    click(view, up);
    await settle(card);
    expect(view.querySelector(modal)).toBeNull();
    tabs[1].click();
    await settle(card);
    expect(tabs.map(tab => tab.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    click(view, down);
    await settle(card);

    expect(view.querySelector(modal)).toBeNull();
    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: radiator, temperature: 21 }],
      ["climate", "set_temperature", { entity_id: airConditioner, temperature: 24 }],
    ]);
    const entries = mock.send.mock.calls.flatMap(([message], index) => message.type === "velair/enter_manual_adjustment"
      ? [{ entityId: message.entity_id, callOrder: mock.send.mock.invocationCallOrder[index] }] : []);
    expect(entries.map(entry => entry.entityId)).toEqual([radiator, airConditioner]);
    expect(entries[0].callOrder).toBeLessThan(mock.callService.mock.invocationCallOrder[0]);
    expect(entries[1].callOrder).toBeLessThan(mock.callService.mock.invocationCallOrder[1]);
  });

  it("writes both reported range bounds and disables a step that would cross the other bound", async () => {
    const mock = fakeHomeAssistant();
    mock.states[radiator] = thermostat("heat_cool", {
      supported_features: 2, hvac_modes: ["off", "heat_cool"], target_temp_low: 20, target_temp_high: 20.5,
    });
    mock.schedule.zone_runtime![radiator] = {
      ...automatic(22.5), target_temperature: undefined, target_temp_low: 19, target_temp_high: 24,
    };
    const { card, view } = await mount(mock);
    expect(view.querySelector("nav")).toBeNull();
    const low = required(view, '[role="group"][aria-label="Lower target"]');
    expect(required<HTMLButtonElement>(low, 'button[aria-label^="Increase"]').disabled).toBe(false);
    click(low, 'button[aria-label^="Decrease"]');
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: radiator, target_temp_low: 19.5, target_temp_high: 20.5 }],
    ]);
    expect(view.querySelector(modal)).toBeNull();

    card.hass = { ...mock.hass, states: { ...mock.states, [radiator]: thermostat("heat_cool", {
      supported_features: 2, hvac_modes: ["off", "heat_cool"], target_temp_low: 20.5, target_temp_high: 20.5,
    }) } };
    await settle(card);
    expect(required<HTMLButtonElement>(low, 'button[aria-label^="Increase"]').disabled).toBe(true);
    click(low, 'button[aria-label^="Increase"]');
    await settle(card);
    expect(mock.callService).toHaveBeenCalledTimes(1);
  });

  it.each(["automatic", "manual"] as const)(
    "uses the group's Manual target grid when starting in %s", async (owner) => {
      const mock = fakeHomeAssistant();
      const group = "group.shared_room";
      mock.schedule.member_to_unit = { [radiator]: group, [airConditioner]: group };
      mock.schedule.control_units = [group];
      mock.schedule.room_groups = { [group]: { name: "Shared room", members: [radiator, airConditioner] } } as ScheduleResponse["room_groups"];
      mock.schedule.control_unit_states = { [group]: thermostat("heat", { temperature: 24, target_temp_step: 2 }) };
      mock.schedule.zones[group] = mock.schedule.zones[radiator];
      mock.schedule.zone_runtime![group] = owner === "automatic" ? automatic(24) : manual();
      const { card, view } = await mount(mock, { entities: [radiator, airConditioner] });
      click(view, up);
      await settle(card);
      expect(mock.callService.mock.calls).toEqual([
        ["velair", "set_temperature", { entity_id: radiator, temperature: 22 }],
      ]);
      expect(mock.send.mock.calls.filter(([message]) => message.type === "velair/enter_manual_adjustment"))
        .toHaveLength(owner === "automatic" ? 1 : 0);
      expect(view.querySelector(modal)).toBeNull();
    },
  );

  it.each(["unavailable", "paused", "unsupported", "externally owned", "missing observation"])(
    "blocks a native setpoint change for %s equipment even with a nominal scheduled target", async (condition) => {
      const mock = fakeHomeAssistant();
      if (condition === "unavailable") mock.states[radiator] = thermostat("unavailable", { temperature: 20.5 });
      if (condition === "paused") mock.schedule.zone_runtime![radiator] = {
        ...automatic(22.5), state: "paused", pause_ids: ["window-contact"], pause_count: 1,
      };
      if (condition === "unsupported") mock.states[radiator] = thermostat("heat", { temperature: 20.5, supported_features: 0 });
      if (condition === "externally owned") mock.schedule.zones[radiator].execution = { type: "external", provider: "ramses_cc" };
      if (condition === "missing observation") mock.states[radiator] = thermostat("heat");
      const { card, view } = await mount(mock);
      for (const selector of [up, down]) {
        const button = view.querySelector<HTMLButtonElement>(selector);
        if (button) {
          expect(button.disabled).toBe(true);
          button.click();
        }
      }
      await settle(card);
      expect(mock.callService).not.toHaveBeenCalled();
      expect(view.querySelector(modal)).toBeNull();
    },
  );

  it.each([["en", /\d+\.5/], ["es", /\d+,5/]] as const)(
    "localizes the primary fractional setpoint in %s", async (language, fraction) => {
      const { view } = await mount(fakeHomeAssistant(language));
      expect(read(required(view, '[aria-live="polite"].setpoint'))).toMatch(fraction);
    },
  );

  it("keeps Fixed setpoint and Relative adjustment in one form with a shared duration and preserved drafts", async () => {
    const mock = fakeHomeAssistant();
    const { card, view } = await mount(mock);
    const dialog = await openBoost(card, view);
    const form = required(dialog, "form");
    const type = required(form, '[data-picker="boost-type"]');
    expect(Array.from(type.querySelectorAll("[data-value]"), read)).toEqual(["Fixed setpoint", "Relative adjustment"]);
    expect(required(type, '[aria-current="true"]').getAttribute("data-value")).toBe("fixed");
    const target = 'input[aria-label="Target temperature"]';
    fill(form, target, "23.5");
    fill(form, '#duration-amount', "1.5");
    choose(form, "boost-type", "relative");
    await settle(card);
    expect(form.querySelector(target)).toBeNull();
    fill(form, offset, "-1.25");
    choose(form, "boost-type", "fixed");
    await settle(card);
    expect(required<HTMLInputElement>(form, target).value).toBe("23.5");
    expect(required<HTMLInputElement>(form, "#duration-amount").value).toBe("1.5");
    choose(form, "boost-type", "relative");
    await settle(card);
    expect(required<HTMLInputElement>(form, offset).value).toBe("-1.25");

    mock.callService.mockRejectedValueOnce(new Error("Current equipment target is unavailable"));
    click(form, apply);
    await settle(card);
    expect(read(required(form, '[role="alert"]'))).toContain("Current equipment target is unavailable");
    expect(required<HTMLInputElement>(form, offset).value).toBe("-1.25");
    expect(required<HTMLButtonElement>(form, apply).disabled).toBe(false);
    click(form, apply);
    await settle(card);
    expect(view.querySelector(modal)).toBeNull();
    const serviceCall = ["velair", "boost", {
      entity_id: radiator, temperature_offset: -1.25, duration_minutes: 90, hvac_mode: "heat",
    }];
    expect(mock.callService.mock.calls).toEqual([serviceCall, serviceCall]);
  });

  it.each([["+2.5", 2.5, "en"], ["0", 0, "en"], ["−1,25", -1.25, "es"]] as const)(
    "submits %s for observed cooling equipment with a range and leaves absolute fields out", async (input, value, language) => {
      const mock = fakeHomeAssistant(language);
      mock.states[airConditioner] = thermostat("heat_cool", {
        supported_features: 2, hvac_modes: ["off", "heat_cool"], target_temp_low: 20, target_temp_high: 24,
      });
      const { card, view } = await mount(mock, { selected_entity: airConditioner });
      const dialog = await openBoost(card, view);
      choose(dialog, "boost-type", "relative");
      await settle(card);
      fill(dialog, offset, "NaN");
      await settle(card);
      expect(required<HTMLButtonElement>(dialog, apply).disabled).toBe(true);
      fill(dialog, offset, input);
      fill(dialog, '#duration-amount', language === "es" ? "1,5" : "1.5");
      await settle(card);
      click(dialog, apply);
      await settle(card);
      expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
        entity_id: airConditioner, temperature_offset: value, duration_minutes: 90, hvac_mode: "heat_cool",
      }]]);
    },
  );

  it("disables a relative Boost when the schedule supplies a target and the device supplies only a room reading", async () => {
    const mock = fakeHomeAssistant();
    mock.states[radiator] = thermostat("heat", { current_temperature: 19.75 });
    const { card, view } = await mount(mock);
    const dialog = await openBoost(card, view);
    choose(dialog, "boost-type", "relative");
    await settle(card);
    fill(dialog, offset, "-1.5");
    fill(dialog, '#duration-amount', "1.5");
    await settle(card);
    expect(required<HTMLButtonElement>(dialog, apply).disabled).toBe(true);
    click(dialog, apply);
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("does not offer an incomplete reported range as a relative Boost merely because a stale scalar exists", async () => {
    const mock = fakeHomeAssistant();
    mock.states[radiator] = thermostat("heat_cool", {
      supported_features: 3, hvac_modes: ["off", "heat", "cool", "heat_cool"], temperature: 24, target_temp_low: 20,
    });
    const { card, view } = await mount(mock);
    const dialog = await openBoost(card, view);
    choose(dialog, "boost-type", "relative");
    await settle(card);
    fill(dialog, offset, "1");
    fill(dialog, '#duration-amount', "1");
    await settle(card);
    expect(required<HTMLButtonElement>(dialog, apply).disabled).toBe(true);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("provides icon and label choices, supports keyboard navigation, and treats a chosen cooling mode as a fixed Boost draft", async () => {
    const mock = fakeHomeAssistant();
    const { card, view } = await mount(mock);
    const picker = required<HTMLDetailsElement>(view, '[data-picker="mode"]');
    const trigger = required<HTMLElement>(picker, "summary");
    expect(listedModes(picker)).toEqual([
      ["heat", "Heat", true], ["off", "Off", true], ["cool", "Cool", true],
    ]);
    trigger.focus();
    expect(press(trigger, "ArrowDown")).toBe(false);
    expect(picker.open).toBe(true);
    expect(view.activeElement).toBe(required(picker, 'button[data-value="heat"]'));
    press(view.activeElement!, "End");
    const cool = required<HTMLButtonElement>(picker, 'button[data-value="cool"]');
    expect(view.activeElement).toBe(cool);
    expect(press(cool, "Escape")).toBe(false);
    expect(picker.open).toBe(false);
    expect(view.activeElement).toBe(trigger);

    press(trigger, "End");
    cool.click();
    await settle(card);
    const dialog = required(view, modal);
    const boostPicker = required(dialog, '[data-picker="mode"]');
    expect(listedModes(boostPicker)).toEqual([
      ["", "Keep current mode", true], ["heat", "Heat", true], ["cool", "Cool", true],
    ]);
    expect(required(boostPicker, '[aria-current="true"]').getAttribute("data-value")).toBe("cool");
    expect(mock.callService).not.toHaveBeenCalled();
    fill(dialog, "#duration-amount", "2");
    fill(dialog, 'input[aria-label="Target temperature"]', "23.5");
    await settle(card);
    click(dialog, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: radiator, temperature: 23.5, duration_minutes: 120, hvac_mode: "cool",
    }]]);
  });

  it("keeps Automatic Off behind confirmation and establishes Manual control before the native HVAC command", async () => {
    const mock = fakeHomeAssistant();
    const manual = {
      state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
      manual_control: { active: true, policy: "until_resumed" },
    } as ZoneRuntimeStatus;
    mock.send.mockImplementation(async message => message.type === "velair/enter_manual_adjustment" ? {
      ...mock.schedule, configuration_revision: 2,
      zone_runtime: { ...mock.schedule.zone_runtime, [radiator]: manual },
    } : mock.schedule);
    const { card, view } = await mount(mock);
    const picker = required(view, '[data-picker="mode"]');
    required<HTMLElement>(picker, "summary").click();
    click(picker, 'button[data-value="off"]');
    await settle(card);
    const dialog = required(view, modal);
    expect(read(required(dialog, "h3"))).toMatch(/manual/i);
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.send).not.toHaveBeenCalledWith(expect.objectContaining({ type: "velair/enter_manual_adjustment" }));
    click(dialog, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_hvac_mode", { entity_id: radiator, hvac_mode: "off" }],
    ]);
    const manualCall = mock.send.mock.calls.findIndex(([message]) => message.type === "velair/enter_manual_adjustment");
    expect(manualCall).toBeGreaterThanOrEqual(0);
    expect(mock.send.mock.invocationCallOrder[manualCall]).toBeLessThan(mock.callService.mock.invocationCallOrder[0]);
  });
});
