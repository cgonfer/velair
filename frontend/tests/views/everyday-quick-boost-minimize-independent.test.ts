// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig } from "../../src/velair/types";

const office = "climate.office";
const bedroom = "climate.bedroom";
const increase = 'button[aria-label^="Increase target"]';
const decrease = 'button[aria-label^="Decrease target"]';
const setpoint = "button.setpoint";
const undo = ".quick-boost-undo";
const applyRing = ".quick-boost-apply .quick-boost-progress";
const active = 'button.override[data-kind="boost"]';
const start = "2026-03-05T13:00:02Z";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-05T13:00:00Z"));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

async function mount(
  settings: VelairCardConfig["everyday_quick_boost"] = {},
  mode: "heat" | "cool" = "heat",
) {
  const zone = { enabled: true, schedule: {} };
  const runtime = { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true } as const;
  const device = { state: mode, attributes: {
    hvac_modes: ["off", "heat", "cool"], min_temp: 8, max_temp: 30, target_temp_step: 0.5,
    current_temperature: 20, temperature: 22, supported_features: 1,
  } };
  let schedule: ScheduleResponse = {
    configured_entities: [office, bedroom], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [office, bedroom] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [office]: zone, [bedroom]: zone }, zone_runtime: { [office]: runtime, [bedroom]: runtime },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  // The backend accepts the Boost before the physical thermostat reports its new setpoint.
  function acknowledge(temperature: number) {
    const until = "2026-03-05T13:45:02Z";
    schedule = {
      ...schedule,
      active_overrides: { [office]: { type: "boost", started_at: start, until, hvac_mode: mode, temperature } },
      zone_runtime: { [bedroom]: runtime, [office]: {
        state: "boost", control_mode: "automatic", until, target_hvac_mode: mode,
        target_action: "set_temperature", target_temperature: temperature,
      } },
    };
  }
  const call = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const hass: HomeAssistant = {
    language: "en", config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: { [office]: device, [bedroom]: device }, callService: call,
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
  };
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({
    type: "custom:velair-card", view: "climate-everyday", selected_entity: office, entities: [office, bedroom],
    everyday_thermostat_transition: "instant", everyday_temperature_buttons: "quick-boost",
    everyday_quick_boost: {
      presentation: "expandable", apply_mode: "automatic", initial_minutes: 45, auto_close_seconds: 0, ...settings,
    },
  });
  card.hass = hass;
  document.body.append(card);
  async function wait(ms = 0) {
    await vi.advanceTimersByTimeAsync(ms);
    await card.updateComplete;
    await card.shadowRoot?.querySelector<HTMLElement & { updateComplete: Promise<boolean> }>(
      "velair-everyday-climate",
    )?.updateComplete;
  }
  await wait();
  const root = card.shadowRoot!.querySelector("velair-everyday-climate")!.shadowRoot!;
  function get(selector: string) {
    const result = root.querySelector<HTMLElement>(selector);
    if (!result) throw new Error(`Missing ${selector}`);
    return result;
  }
  return {
    card, root, call, acknowledge, wait, get,
    async tap(selector: string) { get(selector).click(); await wait(); },
    async outage() {
      card.hass = { ...hass, states: { ...hass.states, [office]: { ...device, state: "unavailable" } } };
      await wait();
      card.hass = hass;
      await wait();
    },
  };
}

describe("Everyday temperature toggle", () => {
  it.each([5, 0])("uses inactivity (%s seconds) for inspection without sending a command", async seconds => {
    const { tap, get, wait, root, call } = await mount({ auto_close_seconds: seconds });
    expect(get(setpoint).querySelector('ha-icon[icon^="mdi:chevron"]')).toBeNull();
    await tap(setpoint);
    await wait(4999);
    expect(get(setpoint).getAttribute("aria-expanded")).toBe("true");
    await wait(seconds ? 1 : 60_000);
    expect(get(setpoint).getAttribute("aria-expanded")).toBe(String(!seconds));
    expect(root.querySelector(undo)).toBeNull();
    expect(call).not.toHaveBeenCalled();
  });

  it("keeps a manual draft pending until confirmation and displays the actual target while collapsed", async () => {
    const { tap, get, wait, root, call } = await mount({ apply_mode: "manual" });
    await tap(increase);
    expect(get(setpoint).querySelector('ha-icon[icon^="mdi:chevron"]')).toBeNull();
    await tap(setpoint);
    await wait(5000);
    expect(get(".setpoint strong").textContent).not.toContain("22.5");
    expect(root.querySelector(undo)).toBeNull();
    await tap(".quick-boost-pending");
    expect(get(".setpoint strong").textContent).toContain("22.5");
    expect(call).not.toHaveBeenCalled();
    await tap('.quick-boost button[type="submit"]');
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 22.5, duration_minutes: 45,
    });
  });
});

describe("Everyday minimized automatic Quick Boost", () => {
  it("keeps a cooling proposal and its exact deadline through Escape, reopen and a second collapse", async () => {
    const { tap, get, root, wait, call, acknowledge } = await mount({}, "cool");
    call.mockImplementationOnce(async () => acknowledge(21.5));
    await tap(decrease);
    await wait(4850);
    get(decrease).focus();
    get(decrease).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await wait();
    expect(get(setpoint).getAttribute("aria-expanded")).toBe("false");
    expect(get(".setpoint strong").textContent).toContain("21.5");
    expect(get(undo).textContent).toContain("Undo");
    expect(get(undo).querySelector(".quick-boost-progress")).toBeNull();
    expect(get(applyRing).textContent).toBe("2");
    await wait(700);
    await tap(setpoint);
    expect(get(setpoint).getAttribute("aria-expanded")).toBe("true");
    expect(get(applyRing).textContent).toBe("1");
    expect(get(".quick-boost").textContent).toContain("Undo");
    await wait(300);
    await tap(setpoint);
    await wait(149);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(get(applyRing).textContent).toBe("1");
    const announcement = get('.quick-boost-actions [role="status"].sr-only').textContent;
    expect(announcement).toMatch(/pending/i);
    expect(announcement).not.toContain("2 seconds");
    expect(get(".setpoint strong").textContent).toContain("21.5");
    expect(call).not.toHaveBeenCalled();
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, hvac_mode: "cool", temperature: 21.5, expected_boost_start: "none", duration_minutes: 45,
    });
    expect(root.querySelector(".quick-boost, .quick-boost-undo, .quick-boost-result")).toBeNull();
    expect(get(active).textContent).toContain("Boost");
    expect(document.activeElement === outside).toBe(true);
    await wait(5000);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh deadline only for a new step and still accepts compact Undo in the last millisecond", async () => {
    const { tap, get, wait, root, call } = await mount();
    await tap(increase);
    await wait(1800);
    await tap(setpoint);
    await tap(increase);
    await tap(setpoint);
    await wait(5999);
    expect(get(".setpoint strong").textContent).toContain("23");
    expect(root.querySelector(".quick-boost")).toBeNull();
    await tap(undo);
    expect(get(".setpoint strong").textContent).toContain("22");
    expect(root.querySelector(".quick-boost, .quick-boost-undo")).toBeNull();
    await wait(6000);
    expect(call).not.toHaveBeenCalled();
  });

  it("preserves the original deadline on a round trip and sends to the hidden thermostat", async () => {
    const { tap, wait, get, call, acknowledge } = await mount();
    call.mockImplementationOnce(async () => acknowledge(22.5));
    await tap(increase);
    await tap(setpoint);
    await wait(1800);
    await tap(`[data-thermostat="${bedroom}"]`);
    await wait(2600);
    await tap(`[data-thermostat="${office}"]`);
    expect(get(".quick-boost-progress").textContent).toBe("2");
    await tap(`[data-thermostat="${bedroom}"]`);
    await wait(1599);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 22.5, expected_boost_start: "none", duration_minutes: 45,
    });
    expect(get(".setpoint strong").textContent).not.toContain("22.5");
    await tap(`[data-thermostat="${office}"]`);
    expect(get(active).textContent).toContain("Boost");
  });

  it.each(["boost", "pause", "manual"])("keeps the original deadline with the %s dialog open", async action => {
    const { tap, wait, get, call, acknowledge } = await mount();
    call.mockImplementationOnce(async () => acknowledge(22.5));
    await tap(increase);
    await tap(setpoint);
    await wait(2100);
    await tap('[data-picker="commands"] summary');
    await tap(`[data-picker="commands"] button[data-value="${action}"]`);
    const dialog = `dialog[open][data-page="${action}"]`;
    if (action !== "manual") {
      const field = get(dialog + " #duration-amount") as HTMLInputElement;
      field.value = "3";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await wait(3899);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 22.5, expected_boost_start: "none", duration_minutes: 45,
    });
    expect(get(dialog)).toBeTruthy();
    if (action !== "manual") expect((get(dialog + " #duration-amount") as HTMLInputElement).value).toBe("3");
    await tap(".dialog-close");
    await wait(6500);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("retains a manual edit across a dialog and a room switch until Apply", async () => {
    const { tap, wait, get, call } = await mount({ apply_mode: "manual" });
    await tap(increase);
    await tap(setpoint);
    await tap('[data-picker="commands"] summary');
    await tap('[data-picker="commands"] button[data-value="boost"]');
    await tap(".dialog-close");
    await tap(`[data-thermostat="${bedroom}"]`);
    await wait(15000);
    await tap(`[data-thermostat="${office}"]`);
    expect(get(".quick-boost-pending").textContent).toContain("22.5 °C · 45 min");
    expect(call).not.toHaveBeenCalled();
    await tap(".quick-boost-pending");
    await tap(".quick-boost-apply");
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 22.5, duration_minutes: 45,
    });
  });

  it("keeps a failed background change in its own room without retrying it", async () => {
    const { tap, wait, get, root, call } = await mount();
    call.mockRejectedValueOnce(new Error("Office failed"));
    await tap(increase);
    await tap(`[data-thermostat="${bedroom}"]`);
    await wait(1000);
    await tap(decrease);
    await wait(5100);
    expect(root.querySelector(".quick-boost-retry")).toBeNull();
    expect(get(".quick-boost-progress").textContent).toBe("1");
    await wait(900);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", expect.objectContaining({ entity_id: bedroom, temperature: 21.5 }));
    await tap(`[data-thermostat="${office}"]`);
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Office failed");
    await wait(12000);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("replaces a pending timer when a new explicit action succeeds in the same room", async () => {
    const { tap, wait, root, call } = await mount();
    await tap(increase);
    await tap(setpoint);
    await tap('[data-picker="commands"] summary');
    await tap('[data-picker="commands"] button[data-value="pause"]');
    await tap('dialog button[type="submit"]');
    await wait(12000);
    expect(root.querySelector(".quick-boost-summary")).toBeNull();
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "pause_zone", expect.objectContaining({ entity_id: office }));
  });

  it.each(["disconnect", "unavailability"])("drops hidden work across a temporary %s", async reason => {
    const { card, tap, wait, call, outage } = await mount();
    await tap(increase);
    await tap(setpoint);
    await wait(5950);
    if (reason === "disconnect") { card.remove(); document.body.append(card); }
    if (reason === "unavailability") await outage();
    await wait(5000);
    expect(call).not.toHaveBeenCalled();
  });

  it("reopens a failed hidden proposal for explicit retry or Undo, even past the idle interval", async () => {
    const { tap, get, wait, call, root, acknowledge } = await mount({ auto_close_seconds: 5 });
    call.mockRejectedValueOnce(new Error("Service unavailable")).mockImplementationOnce(async () => acknowledge(22.5));
    await tap(increase);
    await tap(setpoint);
    await wait(8000);
    expect(call).toHaveBeenCalledTimes(1);
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Service unavailable");
    expect(get(".setpoint strong").textContent).toContain("22.5");
    expect(get(undo).textContent).toContain("Undo");
    await tap(".quick-boost-retry");
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1]).toEqual(call.mock.calls[0]);
    await wait(600);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(get(active).textContent).toContain("Boost");
  });
});

describe.each(["expandable", "overlay"] as const)("Everyday %s acknowledgement", presentation => {
  it("allows a duration edit to outlast the success message, then applies it from the compact view", async () => {
    const { tap, wait, get, root, call, acknowledge } = await mount({ presentation });
    call.mockImplementationOnce(async () => acknowledge(22.5));
    await tap(increase);
    await wait(6550);
    const minutes = get('input[name="quick-boost-minutes"]') as HTMLInputElement;
    minutes.focus();
    await wait(2500);
    expect(root.activeElement === minutes).toBe(true);
    minutes.value = "30";
    minutes.dispatchEvent(new Event("input", { bubbles: true }));
    minutes.blur();
    await wait(1200);
    await tap(setpoint);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(get(undo).textContent).toContain("Undo");
    await wait(4799);
    expect(call).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 22.5, expected_boost_start: start, duration_minutes: 30,
    });
  });

  it("shows Applied for 600 ms from a delayed acknowledgement even with idle closure disabled", async () => {
    const { tap, wait, root, get, call, acknowledge } = await mount({ presentation });
    let accept!: () => void;
    call.mockImplementationOnce(() => new Promise<void>(resolve => {
      accept = () => { acknowledge(22.5); resolve(); };
    }));
    await tap(increase);
    await wait(9000);
    expect(call).toHaveBeenCalledTimes(1);
    expect(get(".quick-boost").textContent).not.toContain("Applied");
    accept();
    await wait();
    expect(get(".quick-boost-actions").textContent?.trim()).toBe("Applied");
    await wait(599);
    expect(get(".quick-boost-actions").textContent?.trim()).toBe("Applied");
    expect(root.querySelector(active)).toBeNull();
    await wait(1);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(get(active).closest("[inert]")).toBeNull();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("protects the next temperature change made 1 ms before automatic closure", async () => {
    const { tap, wait, get, call, acknowledge } = await mount({ presentation });
    call.mockImplementationOnce(async () => acknowledge(22.5));
    await tap(increase);
    await wait(6599);
    await tap(increase);
    await wait(5999);
    expect(call).toHaveBeenCalledTimes(1);
    expect(get(".quick-boost").textContent).toContain("Undo");
    expect(get(".setpoint strong").textContent).toContain("23");
    await wait(1);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", {
      entity_id: office, hvac_mode: "heat", temperature: 23, expected_boost_start: start,
    });
  });
});
