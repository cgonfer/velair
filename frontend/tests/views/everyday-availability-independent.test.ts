// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, ScheduleUpdateMessage } from "../../src/velair/types";

const hall = "climate.hall";
const office = "climate.office";
const attic = "climate.attic";
const thermostat = (state: string, temperature = 29): HassState => ({
  state, attributes: {
    temperature, current_temperature: 28, supported_features: 1, hvac_modes: ["off", "heat", "cool"],
    min_temp: 8, max_temp: 30, target_temp_step: 0.5,
  },
});

function snapshot() {
  const rooms = [hall, office, attic];
  return {
    configured_entities: rooms, configuration_revision: 1, global: { mode: "auto" },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: rooms },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: Object.fromEntries(rooms.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(rooms.map(id => [id, {
      state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    }])),
  } as unknown as ScheduleResponse;
}

function dashboard() {
  const request = vi.fn(async () => snapshot());
  const events = new EventTarget();
  const callService = vi.fn();
  let push!: (message: ScheduleUpdateMessage) => void;
  const hass: HomeAssistant = {
    callService, language: "en", config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: { [attic]: thermostat("heat"), [hall]: thermostat("heat", 21), [office]: thermostat("off") },
    connection: {
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      async sendMessagePromise<T>(message: Record<string, unknown>) {
        return (message.type === "velair/get_schedule" ? await request() : {}) as T;
      },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") push = value => listener(value as T);
        return () => {};
      },
    },
  };
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({
    type: "custom:velair-card", view: "climate-everyday", entities: [hall, office],
    everyday_thermostat_transition: "instant",
  });
  const settle = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    await card.updateComplete;
    await card.shadowRoot?.querySelector<HTMLElement & { updateComplete: Promise<boolean> }>(
      "velair-everyday-climate",
    )?.updateComplete;
  };
  return {
    request, events, callService, settle,
    async mount(states = hass.states) {
      card.hass = { ...hass, states };
      document.body.append(card);
      await settle();
    },
    async mountTechnical() {
      const technical = document.createElement("velair-card") as VelairCard;
      technical.setConfig({ type: "custom:velair-card", view: "climate", selected_entity: hall });
      technical.hass = hass;
      document.body.append(technical);
      await technical.updateComplete;
      return technical.shadowRoot!;
    },
    async update(states: Record<string, HassState>) {
      card.hass = { ...hass, states };
      await settle();
    },
    publish: () => push({ loaded: true, schedule: snapshot() }),
    unload: () => push({ loaded: false }),
    root: () => card.shadowRoot!,
    room: () => card.shadowRoot!.querySelector("velair-everyday-climate")!.shadowRoot!,
  };
}

function requireFailure(root: ShadowRoot) {
  expect(root.querySelectorAll("velair-everyday-climate, nav")).toHaveLength(0);
  const notice = root.querySelector('[role="alert"], [role="status"]');
  expect(notice?.textContent).toMatch(/Velair unavailable/i);
  expect(notice?.querySelector("img")).toBeTruthy();
  expect(root.textContent).not.toContain("backend_details");
  const retry = root.querySelector<HTMLButtonElement>("button:not(:disabled)");
  expect(retry?.textContent).toMatch(/retry|try again/i);
  return retry!;
}

function expectUnavailable(room: ShadowRoot) {
  const status = room.querySelector('.thermostat [role="status"]');
  expect(status?.textContent).toMatch(/unavailable/i);
  expect(status?.querySelector('ha-icon[aria-hidden="true"]')).toBeTruthy();
  expect(room.querySelector(".setpoint, .step, .timeline, .next, [data-picker]")).toBeNull();
  expect(room.querySelector(".thermostat")?.textContent).not.toMatch(/29\s*°/);
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("Everyday climate availability across the Home Assistant lifecycle", () => {
  it("counts only visible thermostats at startup and keeps the selected room through timeout and recovery", async () => {
    const ui = dashboard();
    const loading = Promise.withResolvers<ScheduleResponse>();
    ui.request.mockReturnValueOnce(loading.promise);
    await ui.mount({ [attic]: thermostat("heat"), [office]: thermostat("unknown") });
    await ui.settle(7000);
    loading.resolve(snapshot());
    await ui.settle(3000);
    const room = ui.room();
    expect(room.querySelector('.thermostat [role="status"]')?.textContent).toMatch(/waiting/i);
    expect(room.querySelectorAll("[data-thermostat]")).toHaveLength(2);
    room.querySelector<HTMLButtonElement>(`[data-thermostat="${office}"]`)!.click();
    await ui.settle();
    expect(room.querySelector('[aria-pressed="true"]')?.getAttribute("data-thermostat")).toBe(office);
    for (let second = 0; second < 6; second++) {
      await ui.settle(1000);
      await ui.update({ [attic]: thermostat("heat"), [office]: thermostat("unavailable") });
    }
    expectUnavailable(room);
    await ui.update({ [office]: thermostat("cool", 24) });
    expect(room.querySelector(".setpoint")?.textContent).toContain("24");
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("accepts Off immediately, lets the user change rooms, and does not restart the wait after losing the last live room", async () => {
    const ui = dashboard();
    await ui.mount({ [hall]: thermostat("unavailable"), [office]: thermostat("off") });
    const room = ui.room();
    expectUnavailable(room);
    room.querySelector<HTMLButtonElement>(`[data-thermostat="${office}"]`)!.click();
    await ui.settle();
    expect(room.querySelector(".mode")?.textContent).toMatch(/off/i);
    await ui.update({ [office]: thermostat("unknown") });
    expectUnavailable(room);
    await ui.update({ [office]: thermostat("heat", 19) });
    expect(room.querySelector(".setpoint")?.textContent).toContain("19");
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("does not keep calling a confirmed event upcoming after its scheduled time passes while offline", async () => {
    vi.setSystemTime(new Date("2026-03-02T09:00:00Z"));
    const ui = dashboard();
    const data = snapshot();
    const when = "2026-03-02T09:01:00Z";
    data.next_events = [{
      entity_id: hall, when, weekday: "monday", start: "09:01",
      action: "set_temperature", hvac_mode: "heat", temperature: 20,
    }];
    ui.request.mockResolvedValueOnce(data);
    await ui.mount({ [hall]: thermostat("unavailable"), [office]: thermostat("off") });
    expect(ui.room().querySelector(".next time")?.getAttribute("datetime")).toBe(when);
    await ui.settle(120_000);
    expectUnavailable(ui.room());
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("makes Retry work even when the timed-out request never settled and ignores its later error", async () => {
    const ui = dashboard();
    const first = Promise.withResolvers<ScheduleResponse>();
    ui.request.mockReturnValueOnce(first.promise);
    await ui.mount();
    expect(ui.root().querySelector("img, nav, button")).toBeNull();
    await ui.settle(1000);
    expect(ui.root().querySelector('[role="status"]')?.textContent).toMatch(/connecting to Velair/i);
    expect(ui.root().querySelector('[role="status"] img')).not.toBeNull();
    await ui.settle(30_000);
    requireFailure(ui.root()).click();
    await ui.settle();
    expect(ui.request).toHaveBeenCalledTimes(2);
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    first.reject(new Error("backend_details"));
    await ui.settle();
    expect(ui.root().textContent).not.toContain("backend_details");
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it.each(["ready", "push"])("recovers from a rejected initial snapshot on %s without a manual retry", async recovery => {
    const ui = dashboard();
    ui.request.mockRejectedValueOnce(new Error("backend_details"));
    await ui.mount();
    await ui.settle(1000);
    requireFailure(ui.root());
    if (recovery === "ready") {
      ui.events.dispatchEvent(new Event("disconnected"));
      ui.events.dispatchEvent(new Event("ready"));
    } else {
      ui.publish();
    }
    await ui.settle(30_000);
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    expect(ui.root().textContent).not.toContain("backend_details");
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("hides stale Everyday controls after a failed reconnect and leaves the shared Technical view intact", async () => {
    const ui = dashboard();
    await ui.mount();
    const technical = await ui.mountTechnical();
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    expect(technical.querySelector(".climate-card-title")).not.toBeNull();
    ui.request.mockRejectedValueOnce(new Error("backend_details"));
    ui.events.dispatchEvent(new Event("disconnected"));
    ui.events.dispatchEvent(new Event("ready"));
    await ui.settle(1000);
    requireFailure(ui.root());
    expect(technical.querySelector(".climate-card-title")).not.toBeNull();
    ui.publish();
    await ui.settle();
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("allows recovery after the update stream announces an unload while the initial snapshot is stalled", async () => {
    const ui = dashboard();
    ui.request.mockReturnValueOnce(new Promise<ScheduleResponse>(() => {}));
    await ui.mount();
    ui.publish();
    await ui.settle();
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    ui.request.mockRejectedValueOnce(new Error("backend_details"));
    ui.unload();
    await ui.settle(12_000);
    requireFailure(ui.root()).click();
    await ui.settle();
    expect(ui.request).toHaveBeenCalledTimes(3);
    expect(ui.room().querySelector(".setpoint")?.textContent).toContain("21");
    expect(ui.callService).not.toHaveBeenCalled();
  });
});
