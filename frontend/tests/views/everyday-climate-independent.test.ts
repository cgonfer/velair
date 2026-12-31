// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const bedroom = "climate.bedroom";
const studio = "climate.studio";
const other = "climate.unmanaged";
const group = "group.shared_room";
const now = "2026-12-07T14:00:00Z";
const expires = "2026-12-07T16:00:00Z";

function thermostat(state: string, attributes: Partial<HassState["attributes"]> = {}): HassState {
  return {
    state,
    attributes: {
      current_temperature: 20.25, current_humidity: 46, supported_features: 1,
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
    state: "paused", control_mode: "manual", manual_adjustment_allowed: false,
    pause_count: 1, pause_ids: ["velair.manual_adjustment"],
    manual_control: { active: true, policy: "until_resumed" },
  } as ZoneRuntimeStatus;
}

function backend() {
  const states: Record<string, HassState> = {
    [bedroom]: thermostat("heat", { friendly_name: "Bedroom", temperature: 22, hvac_action: "heating", hvac_modes: ["off", "heat"] }),
    [studio]: thermostat("cool", { friendly_name: "Studio", temperature: 26, current_temperature: 28.5, current_humidity: 61, hvac_action: "cooling", hvac_modes: ["off", "cool"] }),
    [other]: thermostat("heat", { friendly_name: "Unmanaged radiator", temperature: 29, hvac_modes: ["off", "heat"] }),
  };
  const schedule = {
    configured_entities: [bedroom, studio], configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running", active_overrides: {},
    next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: [bedroom, studio] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: {
      [bedroom]: { enabled: true, external_change_policy: { action: "until_next_block" }, schedule: { monday: [{ id: "morning", start: "00:00", end: "15:00", action: "set_temperature", temperature: 22, hvac_mode: "heat" },
        { id: "afternoon", start: "15:00", end: "24:00", action: "set_temperature", temperature: 24, hvac_mode: "cool" }] } },
      [studio]: { enabled: true, schedule: {} },
    },
    zone_runtime: { [bedroom]: automatic(22), [studio]: automatic(26) },
  } as unknown as ScheduleResponse;
  const current = { schedule };
  const listeners: ((message: { loaded: boolean; schedule: ScheduleResponse }) => void)[] = [];
  const callService = vi.fn(async (_domain: string, _service: string, _payload?: Record<string, unknown>) => undefined);
  const connection = {
    sendMessagePromise: vi.fn(async (_message: { type: string; entity_id?: string }) => current.schedule),
    subscribeMessage: vi.fn(async (listener: typeof listeners[number], message: { type: string }) => {
      if (message.type === "velair/subscribe_updates") {
        listeners.push(listener);
        listener({ loaded: true, schedule: current.schedule });
      }
      return () => {};
    }),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  };
  const hass = {
    states, callService, connection, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
  } as unknown as HomeAssistant;
  return { schedule, states, hass, callService, connection,
    push(update: Partial<ScheduleResponse>) {
      current.schedule = { ...current.schedule, ...update };
      listeners.forEach(listener => listener({ loaded: true, schedule: current.schedule }));
    },
  };
}

type Backend = ReturnType<typeof backend>;
type CardView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function query<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, `missing ${selector}`).not.toBeNull();
  return element!;
}

function text(element: Node): string {
  return (element.textContent ?? "").replace(/\s+/g, " ").trim();
}

async function settle(card: VelairCard): Promise<ShadowRoot> {
  for (let i = 0; i < 4; i++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<CardView>("velair-everyday-climate")?.updateComplete;
    await Promise.resolve();
  }
  return query<CardView>(card.shadowRoot!, "velair-everyday-climate").shadowRoot;
}

async function mount(mock: Backend, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", ...config });
  card.hass = mock.hass;
  document.body.append(card);
  return { card, view: await settle(card) };
}

function click(root: ParentNode, selector: string) {
  query<HTMLButtonElement>(root, selector).click();
}

function change(root: ParentNode, selector: string, value: string) {
  const control = query<HTMLInputElement | HTMLSelectElement>(root, selector);
  control.value = value;
  control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  return control;
}

const apply = '[role="dialog"] button[type="submit"]';
const amount = '#duration-amount';

function choose(root: ParentNode, id: string, value: string) {
  const picker = query(root, `[data-picker="${id}"]`);
  click(picker, "summary");
  click(picker, `button[data-value="${value}"]`);
}

async function openAction(card: VelairCard, view: ShadowRoot, action: "boost" | "pause" | "manual") {
  choose(view, "commands", action);
  await settle(card);
  return query(view, '[role="dialog"]');
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("Everyday climate dashboard acceptance", () => {
  it.each([
    ["turn_off", "Keep off"],
    ["turn_off_once", "External adjustments allowed"],
    ["none", "Climate unchanged"],
  ])("identifies %s on a passive pause and its timeline without granting control", async (action, label) => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    const reason = { pause_id: "window", action, started_at: "2026-12-07T12:00:00Z", until: expires };
    mock.schedule.zones[bedroom].override = { type: "pause", ...reason };
    mock.schedule.zones[bedroom].pauses = [reason];
    mock.schedule.zone_runtime![bedroom] = {
      state: "paused", pause_ids: [reason.pause_id], pause_count: 1, pause_ends_at: expires,
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const indicator = query(view, 'span.override[data-kind="pause"]');
    expect(text(indicator)).toContain(label);
    expect(text(indicator)).toContain("16:00");
    expect(view.querySelector(".override-action")).toBeNull();
    click(view, ".overview-timeline-pause");
    await settle(card);
    expect(text(query(view, ".overview-timeline-tap-detail"))).toContain(label);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("uses localized targets and opens the complete time interval for scheduled and carry-over blocks", async () => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    mock.hass.language = "es";
    mock.hass.locale = { language: "es", time_format: "24" };
    mock.schedule.zones[bedroom].schedule = {
      sunday: [{ start: "22:00", action: "set_temperature", temperature: 18.5, hvac_mode: "heat" }],
      monday: [
        { start: "09:30", action: "set_temperature", temperature: 21.5, hvac_mode: "heat" },
        { start: "19:30", action: "set_temperature", target_temp_low: 19.5, target_temp_high: 23.5, hvac_mode: "heat_cool" },
      ],
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const blocks = [...view.querySelectorAll<HTMLButtonElement>(".overview-timeline-block")];
    expect(blocks).toHaveLength(3);
    expect(text(query(blocks[0], ".overview-timeline-block-main > span"))).toBe("18,5 °C");
    expect(text(query(blocks[1], ".overview-timeline-block-main > span"))).toBe("21,5 °C");
    expect(text(query(blocks[2], ".overview-timeline-block-main > span"))).toBe("19,5–23,5 °C");

    blocks[0].click();
    await settle(card);
    expect(text(query(view, ".overview-timeline-tap-detail"))).toMatch(/0?0:00–0?9:30.*18,5 °C/);
    blocks[1].click();
    await settle(card);
    expect(text(query(view, ".overview-timeline-tap-detail"))).toMatch(/0?9:30–19:30.*Calor.*21,5 °C/);
    blocks[2].click();
    await settle(card);
    expect(text(query(view, ".overview-timeline-tap-detail"))).toContain("19:30–24:00");
    blocks[2].click();
    await settle(card);
    expect(view.querySelector(".overview-timeline-tap-detail")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("keeps the existing editor option value and switches to the Everyday view without losing the configured climate", async () => {
    const mock = backend();
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    editor.setConfig({ type: "custom:velair-card", view: "climate", selected_entity: studio });
    editor.hass = mock.hass;
    document.body.append(editor);
    await editor.updateComplete;
    const viewField = query<HTMLSelectElement>(editor.shadowRoot!, 'select:has(option[value="climate-everyday"])');
    expect(viewField.value).toBe("climate");
    expect(text(query(viewField, 'option[value="climate"]'))).toBe("Climate: Technical view");
    expect(text(query(viewField, 'option[value="climate-everyday"]'))).toBe("Climate: Everyday use");
    const changeEvent = vi.fn();
    editor.addEventListener("config-changed", changeEvent);
    change(editor.shadowRoot!, 'select:has(option[value="climate-everyday"])', "climate-everyday");
    const { config } = changeEvent.mock.calls[0][0].detail;
    expect(config.view).toBe("climate-everyday");
    expect(config.entities ?? [config.selected_entity]).toEqual([studio]);
    const { view } = await mount(mock, config);
    expect(text(query(view, "h2"))).toBe("Studio");
    expect(view.querySelector("nav")).toBeNull();
  });

  it("filters unmanaged climates and follows the requested physical thermostat order with isolated observations", async () => {
    const mock = backend();
    const { card, view } = await mount(mock, { entities: [studio, other, bedroom, studio] });
    expect(Array.from(view.querySelectorAll("nav [data-thermostat]"), text)).toEqual(["Studio", "Bedroom"]);
    expect(query(view, ".everyday").getAttribute("aria-label")).toBe("Studio");
    expect(view.querySelector(".identity h2")).toBeNull();
    expect(text(query(view, ".setpoint"))).toContain("26");
    expect(text(query(view, '[data-kind="temperature"]'))).toContain("28.5");
    expect(text(query(view, '[data-kind="humidity"]'))).toContain("61");
    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    expect(query(view, ".everyday").getAttribute("aria-label")).toBe("Bedroom");
    expect(text(query(view, ".setpoint"))).toContain("22");
    expect(text(query(view, '[data-kind="humidity"]'))).toContain("46");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("shows an empty card for an unmanaged selection and blocks actions on a managed device that is unavailable", async () => {
    const mock = backend();
    mock.states[bedroom] = thermostat("unavailable", { friendly_name: "Bedroom", hvac_modes: ["off", "heat"] });
    const { card, view } = await mount(mock, { selected_entity: other });
    expect(text(view)).toContain("No managed");
    expect(view.querySelector('button[aria-haspopup="dialog"]')).toBeNull();
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: bedroom });
    await settle(card);
    expect(text(query(view, "h2"))).toBe("Bedroom");
    expect(view.querySelector("nav")).toBeNull();
    expect(view.querySelector('button[aria-haspopup="dialog"]')).toBeNull();
    expect(text(query(view, ".everyday-status"))).toContain("Waiting for the thermostat");
    expect(view.querySelector(".step, .next, .timeline")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("keeps real schedule blocks while offline, respects visibility settings and restores controls", async () => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    mock.schedule.next_events = [{
      entity_id: bedroom, when: expires, weekday: "monday", start: "16:00",
      action: "set_temperature", hvac_mode: "cool", temperature: 24,
    }];
    const { card, view } = await mount(mock);
    const connected = mock.states[bedroom];
    card.hass = { ...mock.hass, states: { ...mock.states, [bedroom]: { ...connected, state: "unknown" } } };
    await settle(card);
    expect(view.querySelector(".step")).toBeNull();
    expect(query<HTMLTimeElement>(view, ".next time").dateTime).toBe(expires);
    expect(view.querySelectorAll(".timeline .overview-timeline-block")).toHaveLength(2);
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", everyday_show_timeline: false, everyday_show_next_event: false });
    await settle(card);
    expect(view.querySelector(".timeline, .next")).toBeNull();
    card.hass = mock.hass;
    await settle(card);
    expect(view.querySelector(".step")).not.toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("shows current HVAC activity in the mode selector without changing the selected mode", async () => {
    const mock = backend();
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const mode = () => query<HTMLElement>(view, '[data-picker="mode"] [aria-current="true"]').dataset.value;
    const trigger = query<HTMLElement>(view, '.mode details[data-picker="mode"] summary');
    const activity = () => text(query(view, ".mode .choice-status"));
    expect(mode()).toBe("heat");
    expect(trigger.getAttribute("aria-description")).toBe("Heating");
    expect(query<HTMLElement>(view, ".everyday").dataset.halo).toBe("heat");
    trigger.click();
    expect(trigger.closest("details")?.open).toBe(true);
    expect(activity()).toBe("Heating");
    card.hass = { ...mock.hass, states: { ...mock.states,
      [bedroom]: thermostat("heat", { friendly_name: "Bedroom", temperature: 22, hvac_action: "idle", hvac_modes: ["off", "heat"] }),
    } };
    await settle(card);
    expect(mode()).toBe("heat");
    expect(trigger.getAttribute("aria-description")).toBe("Idle");
    expect(activity()).toBe("Idle");
    expect(query<HTMLElement>(view, ".mode").dataset.tone).toBe("muted");
    expect(query<HTMLElement>(view, ".everyday").dataset.halo).toBe("idle");
  });

  it("opens Boost as a native modal and restores the trigger on browser cancel", async () => {
    const prototype = HTMLDialogElement.prototype;
    const originalShowModal = Object.getOwnPropertyDescriptor(prototype, "showModal");
    const originalClose = Object.getOwnPropertyDescriptor(prototype, "close");
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
    const close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
    Object.defineProperty(prototype, "showModal", { configurable: true, value: showModal });
    Object.defineProperty(prototype, "close", { configurable: true, value: close });
    try {
      const mock = backend();
      const { card, view } = await mount(mock, { selected_entity: bedroom, everyday_actions: [{ type: "boost" }] });
      const trigger = query<HTMLButtonElement>(view, ".direct-command");
      trigger.click();
      await settle(card);
      const dialog = query<HTMLDialogElement>(view, "dialog.dialog");
      expect(showModal).toHaveBeenCalledOnce();
      expect(dialog.open).toBe(true);
      expect(view.activeElement).toBe(query(dialog, "h3"));
      expect(query(dialog, ".dialog-fields").nextElementSibling).toBe(query(dialog, ".form-actions"));
      const cancel = new Event("cancel", { cancelable: true });
      dialog.dispatchEvent(cancel);
      await settle(card);
      expect(cancel.defaultPrevented).toBe(true);
      expect(close).toHaveBeenCalledOnce();
      expect(view.querySelector("dialog")).toBeNull();
      expect(view.activeElement).toBe(trigger);
      expect(mock.callService).not.toHaveBeenCalled();
    } finally {
      if (originalShowModal) Object.defineProperty(prototype, "showModal", originalShowModal);
      else Reflect.deleteProperty(prototype, "showModal");
      if (originalClose) Object.defineProperty(prototype, "close", originalClose);
      else Reflect.deleteProperty(prototype, "close");
    }
  });

  it("uses the backend expiry target instead of the current override and gives indefinite pauses no date", async () => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    mock.schedule.zone_runtime![bedroom] = {
      ...automatic(27), state: "boost", until: expires, target_hvac_mode: "heat",
      override_transition: { when: expires, action: "set_temperature", temperature: 24, hvac_mode: "cool" },
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    expect(view.querySelector('[aria-label="Today\'s timeline"]')).not.toBeNull();
    expect(text(query(view, ".setpoint"))).toContain("27");
    expect(query<HTMLTimeElement>(view, ".next time").dateTime).toBe(expires);
    const returnTarget = query<HTMLElement>(view, ".next-target");
    expect(text(returnTarget)).toContain("24");
    expect(returnTarget.dataset.mode).toBe("cool");
    mock.push({ zone_runtime: {
      [bedroom]: { state: "paused", control_mode: "automatic", pause_ids: ["velair.card.everyday"], until: expires, pause_ends_at: null },
    } as ScheduleResponse["zone_runtime"] });
    await settle(card);
    const footer = query(view, ".next");
    expect(text(footer)).toContain("Until resumed");
    expect(footer.querySelector("time")).toBeNull();
    expect(footer.querySelector(".next-target")).toBeNull();
  });

  it("adjusts the thermostat directly and keeps cancel and duration conversion in the Boost dialog", async () => {
    const mock = backend();
    mock.connection.sendMessagePromise.mockImplementation(async message => message.type === "velair/enter_manual_adjustment" ? {
      ...mock.schedule, configuration_revision: 2,
      zone_runtime: { ...mock.schedule.zone_runtime, [bedroom]: manual() },
    } : mock.schedule);
    const { card, view } = await mount(mock, { entities: [bedroom, studio] });
    const increase = 'button[aria-label="Increase target temperature"]';
    click(view, increase);
    await settle(card);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(mock.callService.mock.calls).toEqual([["climate", "set_temperature", {
      entity_id: bedroom, temperature: 22.5,
    }]]);
    mock.callService.mockClear();
    // Boost remains available on the other thermostat, which is still Automatic.
    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    const dialog = await openAction(card, view, "boost");
    expect(text(query(dialog, "h3"))).toBe("Boost");
    expect(query<HTMLInputElement>(dialog, 'input[aria-label="Target temperature"]').value).toBe("26");
    expect(text(query(view, ".setpoint"))).toContain("26");
    expect(mock.callService).not.toHaveBeenCalled();
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await settle(card);
    const commands = query<HTMLDetailsElement>(view, 'details[data-picker="commands"]');
    expect(commands.open).toBe(true);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    view.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await settle(card);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(commands.open).toBe(false);
    expect(view.activeElement).toBe(query(commands, "summary"));
    expect(mock.callService).not.toHaveBeenCalled();

    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    await openAction(card, view, "boost");
    change(view, '.boost-temperature input', "26.5");
    choose(view, "duration-unit", "minutes");
    await settle(card);
    change(view, amount, "0");
    await settle(card);
    expect(query<HTMLButtonElement>(view, apply).disabled).toBe(true);
    change(view, amount, "90");
    await settle(card);
    choose(view, "duration-unit", "hours");
    await settle(card);
    expect(query<HTMLInputElement>(view, amount).value).toBe("1.5");
    choose(view, "duration-unit", "minutes");
    await settle(card);
    expect(query<HTMLInputElement>(view, amount).value).toBe("90");
    click(view, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: studio, duration_minutes: 90, temperature: 26.5, hvac_mode: "cool",
    }]]);
  });

  it("keeps a failed Boost draft available to retry and suppresses duplicate confirmations", async () => {
    const mock = backend();
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    await openAction(card, view, "boost");
    let reject!: (error: Error) => void;
    mock.callService.mockImplementationOnce(() => new Promise<undefined>((_resolve, fail) => { reject = fail; }));
    click(view, apply);
    click(view, apply);
    await settle(card);
    expect(mock.callService).toHaveBeenCalledTimes(1);
    expect(query<HTMLButtonElement>(view, apply).disabled).toBe(true);
    reject(new Error("The climate did not accept the request"));
    await settle(card);
    expect(text(query(view, '[role="dialog"] [role="alert"]'))).toContain("did not accept");
    expect(query<HTMLButtonElement>(view, apply).disabled).toBe(false);
    expect(text(query(view, ".setpoint"))).toContain("22");
    click(view, apply);
    await settle(card);
    expect(mock.callService).toHaveBeenCalledTimes(2);
    expect(mock.callService.mock.calls[0]).toEqual(mock.callService.mock.calls[1]);
  });

  it("confirms a dual setpoint Boost with only two valid independently stepped bounds", async () => {
    const mock = backend();
    mock.states[bedroom] = thermostat("heat_cool", {
      friendly_name: "Bedroom", supported_features: 2, target_temp_low: 19, target_temp_high: 23,
      hvac_modes: ["off", "heat_cool"],
    });
    mock.schedule.zone_runtime![bedroom] = {
      state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
      target_action: "set_temperature", target_temp_low: 19, target_temp_high: 23,
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const targets = view.querySelectorAll(".target-range .setpoint");
    expect(Array.from(targets, text)).toEqual([expect.stringContaining("19"), expect.stringContaining("23")]);
    await openAction(card, view, "boost");
    const inputs = view.querySelectorAll<HTMLInputElement>(".boost-range input");
    expect(Array.from(inputs, input => input.value)).toEqual(["19", "23"]);
    change(view, ".boost-range .boost-temperature:first-child input", "23.5");
    await settle(card);
    expect(query<HTMLButtonElement>(view, apply).disabled).toBe(true);
    change(view, ".boost-range .boost-temperature:first-child input", "19.5");
    change(view, amount, "1");
    await settle(card);
    click(view, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: bedroom, duration_minutes: 60, target_temp_low: 19.5, target_temp_high: 23, hvac_mode: "heat_cool",
    }]]);
  });

  it.each([[false, "none", 120], [true, "turn_off", undefined], [false, "turn_off_once", 120], [true, "turn_off_once", undefined]] as const)(
    "applies Pause with the requested duration or indefinitely and the chosen action (%s, %s)", async (indefinite, action, minutes) => {
      const mock = backend();
      const { card, view } = await mount(mock, { selected_entity: studio });
      const dialog = await openAction(card, view, "pause");
      choose(dialog, "pause-action", action);
      if (indefinite) click(dialog, 'input[type="checkbox"]');
      else change(dialog, amount, "2");
      await settle(card);
      expect(mock.callService).not.toHaveBeenCalled();
      click(view, apply);
      await settle(card);
      expect(mock.callService.mock.calls).toEqual([["velair", "pause_zone", {
        entity_id: studio, action, pause_id: "velair.card.everyday", expected_unpaused: true,
        ...(minutes === undefined ? {} : { duration_minutes: minutes }),
      }]]);
    },
  );

  it("issues a grouped Manual change through backend room ownership and never writes to the other selected room", async () => {
    const mock = backend();
    const peer = "climate.peer";
    mock.schedule.configured_entities.push(peer);
    mock.schedule.member_to_unit = { [bedroom]: group, [peer]: group };
    mock.schedule.control_units = [group, studio];
    mock.schedule.room_groups = { [group]: { name: "Shared room", members: [bedroom, peer] } } as ScheduleResponse["room_groups"];
    mock.schedule.control_unit_states = { [group]: mock.states[bedroom] };
    mock.schedule.zones[group] = mock.schedule.zones[bedroom];
    mock.schedule.zone_runtime![group] = manual();
    mock.states[peer] = thermostat("heat", { friendly_name: "Peer valve", temperature: 18, hvac_modes: ["off", "heat"] });
    const { card, view } = await mount(mock, { entities: [bedroom, studio] });
    click(view, 'button[aria-label="Increase target temperature"]');
    await settle(card);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(mock.callService.mock.calls).toEqual([["velair", "set_temperature", { entity_id: bedroom, temperature: 22.5 }]]);
    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    expect(text(query(view, ".setpoint"))).toContain("26");
    expect(view.querySelector('.override[data-kind="manual"]')).toBeNull();
  });

  it("keeps the same mode restrictions when switching between thermostats in a Room group", async () => {
    const mock = backend();
    mock.schedule.member_to_unit = { [bedroom]: group, [studio]: group };
    mock.schedule.control_units = [group];
    mock.schedule.room_groups = { [group]: { name: "Shared room", members: [bedroom, studio] } } as ScheduleResponse["room_groups"];
    mock.schedule.control_unit_states = { [group]: thermostat("heat", { hvac_modes: ["off", "heat", "cool"] }) };
    mock.schedule.zones[group] = mock.schedule.zones[bedroom];
    mock.schedule.zone_runtime![group] = manual();
    const { card, view } = await mount(mock, { entities: [bedroom, studio], everyday_excluded_hvac_modes: { [group]: ["cool"] } });
    const mode = '.mode details[data-picker="mode"]';
    expect(view.querySelector(`${mode} button[data-value="cool"]`)).toBeNull();
    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    expect(text(query(view, `${mode} summary`))).toBe("Cool");
    expect(view.querySelector(`${mode} button[data-value="cool"]`)).toBeNull();
    choose(view, "mode", "heat");
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "set_hvac_mode", { entity_id: studio, hvac_mode: "heat" }]]);
  });

  it("confirms automatic Off by entering Manual before sending the thermostat its mode", async () => {
    const mock = backend();
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const returnedSchedule = {
      ...mock.schedule, configuration_revision: 2,
      zone_runtime: { ...mock.schedule.zone_runtime, [bedroom]: manual() },
    };
    mock.connection.sendMessagePromise.mockImplementation(async message =>
      message.type === "velair/enter_manual_adjustment" ? returnedSchedule : mock.schedule);
    choose(view, "mode", "off");
    await settle(card);
    expect(text(query(view, '[role="dialog"] h3'))).toMatch(/manual/i);
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.connection.sendMessagePromise).not.toHaveBeenCalledWith(expect.objectContaining({ type: "velair/enter_manual_adjustment" }));
    click(view, apply);
    await settle(card);
    expect(mock.connection.sendMessagePromise).toHaveBeenCalledWith({ type: "velair/enter_manual_adjustment", entity_id: bedroom });
    expect(mock.callService.mock.calls).toEqual([["climate", "set_hvac_mode", { entity_id: bedroom, hvac_mode: "off" }]]);
    const enterIndex = mock.connection.sendMessagePromise.mock.calls.findIndex(([message]) => message.type === "velair/enter_manual_adjustment");
    expect(mock.connection.sendMessagePromise.mock.invocationCallOrder[enterIndex]).toBeLessThan(mock.callService.mock.invocationCallOrder[0]);
  });

  it("offers the first published running mode when Off and respects an explicit supported mode when it is chosen", async () => {
    const mock = backend();
    mock.states[bedroom] = thermostat("off", { friendly_name: "Bedroom", temperature: 22, hvac_modes: ["off", "cool", "heat"] });
    mock.schedule.zone_runtime![bedroom] = { state: "idle", control_mode: "automatic", manual_adjustment_allowed: true };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const dialog = await openAction(card, view, "boost");
    expect(query<HTMLElement>(dialog, '[data-picker="mode"] [aria-current="true"]').dataset.value).toBe("cool");
    click(view, '[role="dialog"] button[aria-label="Close"]');
    await settle(card);
    choose(view, "mode", "heat");
    await settle(card);
    expect(query<HTMLElement>(view, '[role="dialog"] [data-picker="mode"] [aria-current="true"]').dataset.value).toBe("heat");
    expect(mock.callService).not.toHaveBeenCalled();
    change(view, amount, "1");
    await settle(card);
    click(view, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: bedroom, duration_minutes: 60, temperature: 22, hvac_mode: "heat",
    }]]);
  });

  it("leaves a missing thermostat target unset even when the current room measurement is available", async () => {
    const mock = backend();
    mock.states[bedroom] = thermostat("heat", { friendly_name: "Bedroom", current_temperature: 20.5, hvac_modes: ["off", "heat"] });
    mock.schedule.zone_runtime![bedroom] = { state: "idle", control_mode: "automatic", manual_adjustment_allowed: true };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    expect(text(query(view, ".setpoint"))).toBe("—");
    expect(text(query(view, '[data-kind="temperature"]'))).toContain("20.5");
    const dialog = await openAction(card, view, "boost");
    expect(query<HTMLInputElement>(dialog, 'input[aria-label="Target temperature"]').value).toBe("");
    expect(query<HTMLButtonElement>(view, apply).disabled).toBe(true);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("only flags a current diagnostic error on the affected room and clears the indicator after recovery", async () => {
    const mock = backend();
    const diagnostics = {
      overall: { status: "error", unit_counts: { ok: 1, warning: 0, error: 1 }, issues: [] },
      units: {
        [bedroom]: { status: "error", issues: [{ severity: "error", code: "schedule_target_unavailable" }] },
        [studio]: { status: "ok", issues: [] },
      },
      history: [],
    } as unknown as NonNullable<ScheduleResponse["diagnostics"]>;
    mock.schedule.diagnostics = diagnostics;
    const { card, view } = await mount(mock, { entities: [studio, bedroom] });
    expect(view.querySelector('.indicators .indicator-button[data-tone="bad"]')).toBeNull();
    click(view, ".thermostat-tabs button:last-child");
    await settle(card);
    const errorButton = query<HTMLButtonElement>(view, '.indicators .indicator-button[data-tone="bad"]');
    expect(errorButton.ariaLabel).toMatch(/error/i);
    errorButton.click();
    expect(errorButton.getAttribute("aria-expanded")).toBe("true");
    mock.push({ diagnostics: {
      ...diagnostics, overall: { ...diagnostics.overall, status: "ok", unit_counts: { ok: 2, warning: 0, error: 0 } },
      units: { ...diagnostics.units, [bedroom]: { ...diagnostics.units[bedroom], status: "ok", issues: [] } },
    } });
    await settle(card);
    expect(view.querySelector('.indicators .indicator-button[data-tone="bad"]')).toBeNull();
  });

  it.each(["window", "velair.card.everyday"])("closes a pending pause when %s takes ownership", async pause_id => {
    const mock = backend();
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const dialog = await openAction(card, view, "pause");
    choose(dialog, "pause-action", "turn_off_once");
    await settle(card);
    mock.push({ zone_runtime: {
      [bedroom]: { state: "paused", control_mode: "automatic", pause_count: 1, pause_ids: [pause_id] },
    } });
    await settle(card);
    expect(view.querySelector("dialog[open]")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.connection.sendMessagePromise).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "velair/resume_zone_pause" }),
    );
  });

  it.each(["chip", "dialog"])("guards the Everyday pause by its exact snapshot from the %s", async source => {
    const mock = backend();
    const reason = { pause_id: "velair.card.everyday", started_at: now, until: expires, action: "turn_off_once" };
    mock.schedule.zones[bedroom].pauses = [{ pause_id: "window", action: "turn_off", started_at: now }, reason];
    mock.schedule.zones[bedroom].override = { type: "pause", action: "turn_off", started_at: now };
    mock.schedule.zone_runtime![bedroom] = {
      state: "paused", control_mode: "automatic", pause_count: 2, pause_ids: ["window", reason.pause_id],
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    expect(text(query(view, '.override-chip[data-kind="pause"]'))).toContain("Keep off");
    expect(text(view)).not.toContain("External adjustments allowed");
    if (source === "chip") click(view, '.override-chip[data-kind="pause"] .override-action');
    else {
      const dialog = await openAction(card, view, "pause");
      expect(text(dialog)).toContain("Other pauses will still apply");
      click(view, apply);
    }
    await settle(card);
    expect(mock.connection.sendMessagePromise).toHaveBeenCalledWith({
      type: "velair/resume_zone_pause", entity_id: bedroom, expected_pause: reason,
    });
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("resumes only the Everyday card's pause reason while an independent pause remains", async () => {
    const mock = backend();
    mock.schedule.zone_runtime![bedroom] = {
      state: "paused", control_mode: "automatic", pause_count: 2,
      pause_ids: ["velair.card.everyday", "window-contact"],
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    await openAction(card, view, "pause");
    expect(text(query(view, apply))).toBe("Resume");
    click(view, apply);
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "resume_zone", {
      entity_id: bedroom, apply_current_schedule: true, pause_id: "velair.card.everyday",
    }]]);
    mock.push({ zone_runtime: {
      [bedroom]: { state: "paused", control_mode: "automatic", pause_count: 1, pause_ids: ["window-contact"] },
    } });
    await settle(card);
    expect(view.querySelector('.override[data-kind="pause"]')).not.toBeNull();
    expect(view.querySelector('button.override[data-kind="pause"]')).toBeNull();
  });

  it.each([
    { reason: "the only pause", otherPause: false },
    { reason: "one of several pauses", otherPause: true },
  ])("resumes Everyday directly from the chip when it owns $reason", async ({ otherPause }) => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    mock.schedule.zone_runtime![bedroom] = {
      state: "paused", control_mode: "automatic", pause_count: otherPause ? 2 : 1,
      pause_ids: otherPause ? ["velair.card.everyday", "window-contact"] : ["velair.card.everyday"],
      pause_ends_at: expires,
    };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const chip = query(view, '.override-chip[data-kind="pause"]');
    expect(text(query(chip, "button.override > span"))).toBe("16:00");
    click(chip, "button.override > span");
    await settle(card);
    expect(text(query(view, apply))).toBe("Resume");
    click(view, ".dialog-close");
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();

    mock.callService.mockImplementationOnce(async () => {
      mock.push({ configuration_revision: 2, zone_runtime: {
        [bedroom]: otherPause
          ? { state: "paused", control_mode: "automatic", pause_count: 1, pause_ids: ["window-contact"] }
          : automatic(22),
      } });
    });
    click(chip, 'button.override-action[aria-label="Resume"]');
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "resume_zone", {
      entity_id: bedroom, apply_current_schedule: true, pause_id: "velair.card.everyday",
    }]]);
    expect(view.querySelector('dialog[open]')).toBeNull();
    expect(view.querySelector(".override-action")).toBeNull();
    const indicator = '.override[data-kind="pause"]';
    if (otherPause) {
      expect(text(query(view, `span${indicator}`))).toBe("Pause ∞");
      expect(view.querySelector(".override-action")).toBeNull();
      expect(text(card.shadowRoot!)).not.toContain("Climate resumed");
    } else {
      expect(view.querySelector(indicator)).toBeNull();
      expect(text(card.shadowRoot!)).toContain("Climate resumed");
    }
  });

  it.each([
    ["manual", true], ["manual", false], ["pause", true], ["pause", false], ["mixed", false],
  ] as const)("keeps %s in sync across the indicator, timeline, detail and footer (timed %s)", async (kind, timed) => {
    vi.setSystemTime(new Date(now));
    const mock = backend();
    const started_at = "2026-12-07T12:00:00Z";
    const expiry = timed ? { until: expires } : {};
    mock.schedule.zones[bedroom].override = { type: "pause", started_at, ...expiry };
    const extra = kind === "mixed" ? ["window"] : [];
    mock.schedule.zone_runtime![bedroom] = kind === "pause"
      ? { state: "paused", control_mode: "automatic", pause_count: 1, pause_ids: ["velair.card.everyday"], ...expiry }
      : { ...manual(), pause_count: 1 + extra.length, pause_ids: ["velair.manual_adjustment", ...extra],
          manual_control: { active: true, policy: timed ? "for_duration" : "until_resumed", started_at, ...expiry } };
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    const isManual = kind === "manual";
    const block = query<HTMLElement>(view, ".overview-timeline-pause");
    expect(block.dataset.kind).toBe(isManual ? "manual" : "pause");
    expect(text(block)).toBe(isManual ? timed ? "Manual" : "Manual ∞" : "Paused");
    expect(query(block, "ha-icon").getAttribute("icon")).toBe(isManual ? "mdi:hand-back-right-outline" : "mdi:pause");
    expect(block.parentElement?.classList.contains("paused-indefinite")).toBe(false);
    expect(view.querySelectorAll(".overview-timeline-block")).toHaveLength(timed ? 2 : 1);
    expect(text(query(view, ".override"))).toContain(timed ? "16:00" : "∞");
    if (!timed) expect(text(query(view, ".next"))).toBe("Schedule Until resumed");
    else expect(query<HTMLTimeElement>(view, ".next time").dateTime).toBe(expires);
    if (kind === "mixed") expect(view.querySelector(".override-action")).toBeNull();
    block.click();
    await settle(card);
    const description = text(query(view, ".overview-timeline-tap-detail"));
    expect(description).toContain(isManual ? "Manual adjustment" : "Paused");
    expect(description).not.toContain(isManual ? "Paused" : "Manual adjustment");
    expect(description).toContain(timed ? "12:00–16:00" : "From 12:00 · Until resumed");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("only shows a Manual expiry when the backend provides one", async () => {
    const mock = backend();
    mock.schedule.zone_runtime![bedroom] = manual();
    const { card, view } = await mount(mock, { selected_entity: bedroom });
    expect(text(query(view, ".next"))).toContain("Until resumed");
    expect(view.querySelector(".next time")).toBeNull();
    mock.push({ zone_runtime: {
      [bedroom]: { ...manual(), manual_control: { active: true, policy: "for_duration", until: expires } },
    } });
    await settle(card);
    expect(query<HTMLTimeElement>(view, ".next time").dateTime).toBe(expires);
  });

  it("preserves a whole-minute duration through repeating-decimal hours", async () => {
    const mock = backend();
    const { card, view } = await mount(mock, { selected_entity: studio });
    await openAction(card, view, "boost");
    choose(view, "duration-unit", "minutes");
    await settle(card);
    change(view, amount, "20");
    await settle(card);
    choose(view, "duration-unit", "hours");
    await settle(card);
    click(view, apply);
    await settle(card);
    expect(mock.callService).toHaveBeenCalledWith("velair", "boost", expect.objectContaining({ duration_minutes: 20 }));
  });
});
