// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const hall = "climate.hall";
const den = "climate.den";
const up = 'button[aria-label^="Increase target"]';
const down = 'button[aria-label^="Decrease target"]';
const minutes = 'input[name="quick-boost-minutes"]';
const started = "2026-02-04T11:53:24+00:00";
const until = "2026-02-04T12:23:24+00:00";
const fresh = { entity_id: hall, expected_boost_start: "none", duration_minutes: 37 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-02-04T12:00:00Z"));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

async function mount(
  settings: VelairCardConfig["everyday_quick_boost"] = {},
  mode: "heat" | "cool" | "heat_cool" = "heat",
  active = false,
) {
  const zone = { enabled: true, schedule: {} };
  const runtime: ZoneRuntimeStatus = { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true };
  let schedule: ScheduleResponse = {
    configured_entities: [hall, den], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [hall, den] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [hall]: zone, [den]: zone }, zone_runtime: { [hall]: runtime, [den]: runtime },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  function backendBoost(temperature: number, start: string, end: string) {
    const boost = { type: "boost", started_at: start, until: end, temperature, hvac_mode: mode };
    schedule = {
      ...schedule, active_overrides: { [hall]: boost },
      zone_runtime: { [den]: runtime, [hall]: {
        state: "boost", control_mode: "automatic", target_hvac_mode: mode, until: end,
        target_action: "set_temperature", target_temperature: temperature,
      } },
    };
  }
  if (active) backendBoost(22, started, until);
  const call = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const device = { state: mode, attributes: {
    hvac_modes: mode === "heat_cool" ? ["off", mode] : ["off", "heat", "cool"],
    min_temp: 8, max_temp: 30, target_temp_step: 0.5, current_temperature: 20,
    ...(mode === "heat_cool" ? { target_temp_low: 19, target_temp_high: 23, supported_features: 2 }
      : { temperature: 22, supported_features: 1 }),
  } };
  let push: () => void;
  const hass: HomeAssistant = {
    language: "en", callService: call, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: { [hall]: device, [den]: device },
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") {
          push = () => listener({ loaded: true, schedule } as T);
          push();
        }
        return () => {};
      },
    },
  };
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({
    view: "climate-everyday", selected_entity: hall, entities: [hall, den],
    everyday_thermostat_transition: "instant", everyday_temperature_buttons: "quick-boost",
    everyday_quick_boost: {
      presentation: "expandable", auto_close_seconds: 5, initial_minutes: 37, apply_mode: "automatic", ...settings,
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
  function get<T extends HTMLElement = HTMLElement>(selector: string) {
    const result = root.querySelector<T>(selector);
    if (!result) throw new Error(`Missing ${selector}`);
    return result;
  }
  return {
    card, call, wait, get, root, backendBoost, publish: () => push(),
    async groupRooms(members: string[]) {
      const unit = "group.downstairs";
      schedule = {
        ...schedule, configuration_revision: (schedule.configuration_revision ?? 0) + 1,
        configured_entities: members, control_units: [unit],
        member_to_unit: Object.fromEntries(members.map(id => [id, unit])),
        room_groups: { [unit]: { id: unit, name: "Downstairs", members, temperature_entity_id: hall, delivery_mode: "all" } },
        control_unit_states: { [unit]: device }, zones: { [unit]: zone }, zone_runtime: { [unit]: runtime },
      };
      for (const id of members) hass.states![id] = device;
      push();
      await wait();
    },
    async tap(selector: string) { get(selector).click(); await wait(); },
    async refresh(state: string) {
      card.hass = { ...hass, states: { ...hass.states, [hall]: { ...device, state } } };
      await wait();
    },
  };
}

function input(field: HTMLInputElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

it("does not extend a pending adjustment to a newly formed Room group", async () => {
  const { tap, wait, groupRooms, call } = await mount();
  await tap(up);
  await wait(3000);
  await groupRooms([hall, den]);
  await wait(3000);
  expect(call).not.toHaveBeenCalled();
});

it("discards the draft when the same Room group gains another thermostat", async () => {
  const { tap, wait, groupRooms, call } = await mount();
  await groupRooms([hall, den]);
  await tap(up);
  await wait(3000);
  await groupRooms([hall, den, "climate.kitchen"]);
  await wait(3000);
  expect(call).not.toHaveBeenCalled();
});

it("keeps the original deadline when only the Room group order changes", async () => {
  const { tap, wait, groupRooms, call } = await mount();
  await groupRooms([hall, den]);
  await tap(up);
  await wait(3000);
  await groupRooms([den, hall]);
  await wait(3000);
  expect(call).toHaveBeenCalledTimes(1);
});

describe.each(["expandable", "overlay"] as const)("Everyday %s Quick Boost", presentation => {
  it.each([false, true])("applies the latest edit once before expiry, even on a double tap (folded %s)", async folded => {
    const { get, root, wait, tap, call } = await mount({ presentation });
    let finish!: () => void;
    call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await tap(up);
    await tap(up);
    input(get<HTMLInputElement>(minutes), "43");
    await wait();
    if (folded) await tap("button.setpoint");
    await wait(5999);
    const apply = get<HTMLButtonElement>(".quick-boost-apply");
    expect(apply.type).toBe("button");
    expect(apply.textContent).toContain("Apply");
    expect(apply.querySelector(".quick-boost-progress")?.textContent).toBe("1");
    expect(get(".quick-boost-undo").textContent?.trim()).toBe("Undo");
    expect(call).not.toHaveBeenCalled();
    apply.click();
    apply.click();
    await wait();
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      ...fresh, hvac_mode: "heat", temperature: 23, duration_minutes: 43,
    });
    expect(root.querySelector(".quick-boost-progress, .quick-boost-apply, .quick-boost-undo")).toBeNull();
    expect(get(".quick-boost-result").textContent).toContain("Applying");
    await wait(7000);
    finish();
    await wait(7000);
    expect(call).toHaveBeenCalledTimes(1);
    expect(root.querySelector(".quick-boost, .quick-boost-summary")).toBeNull();
  });

  it("requires explicit Apply when no apply mode is configured", async () => {
    const { tap, wait, call } = await mount({ presentation, apply_mode: undefined });
    await tap(up);
    await wait(8000);
    expect(call).not.toHaveBeenCalled();
    await tap('.quick-boost button[type="submit"]');
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, hvac_mode: "heat", temperature: 22.5, duration_minutes: 37,
    });
  });

  it("groups steps and briefly confirms success before minimizing", async () => {
    const { get, root, wait, tap, call, backendBoost } = await mount({ presentation }, "cool");
    call.mockImplementationOnce(async () => backendBoost(21, "2026-02-04T12:00:04Z", "2026-02-04T12:37:04Z"));
    await tap(down);
    expect(root.querySelector(".quick-boost-progress")).not.toBeNull();
    expect(get(".quick-boost-undo").textContent).toContain("Undo");
    await wait(1900);
    await tap(down);
    await wait(5999);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", { ...fresh, hvac_mode: "cool", temperature: 21 });
    expect(get(".quick-boost").textContent).toContain("Applied");
    await wait(599);
    expect(root.querySelector(".quick-boost")).not.toBeNull();
    await wait(1);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("cancels the timer on reverting, then permits Undo right up to the deadline", async () => {
    const { tap, wait, call, root } = await mount({ presentation });
    await tap(up);
    await wait(1700);
    await tap(down);
    await wait(2200);
    expect(call).not.toHaveBeenCalled();
    await tap(up);
    await wait(5999);
    await tap(".quick-boost-undo");
    expect(root.querySelector(".quick-boost")).toBeNull();
    await wait(10_000);
    expect(call).not.toHaveBeenCalled();
  });

  it("keeps a slider drag suspended until the correct pointer releases", async () => {
    const { get, tap, wait, call } = await mount({ presentation, max_minutes: 81 });
    await tap(up);
    await wait(1600);
    const slider = get<HTMLInputElement>('.quick-boost input[type="range"]');
    const pointer = (kind: string, pointerId: number) =>
      Object.assign(new Event(kind, { bubbles: true, composed: true }), { pointerId });
    slider.dispatchEvent(pointer("pointerdown", 3));
    input(slider, slider.max);
    document.dispatchEvent(pointer("pointerup", 7));
    await wait(6000);
    document.dispatchEvent(pointer("pointerup", 3));
    await wait(5999);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      ...fresh, hvac_mode: "heat", temperature: 22.5, duration_minutes: 81,
    });
  });
});

describe("Everyday automatic Quick Boost", () => {
  it("applies a cooling target early without restarting the current Boost", async () => {
    const { tap, wait, call } = await mount({}, "cool", true);
    await tap(down);
    await tap(".quick-boost-apply");
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, expected_boost_start: started, temperature: 21.5, hvac_mode: "cool",
    });
    await wait(6000);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("only offers early Apply for valid edits and leaves a rejected edit for explicit retry", async () => {
    const { tap, get, root, call, wait } = await mount();
    await tap("button.setpoint");
    expect(root.querySelector(".quick-boost-apply")).toBeNull();
    input(get<HTMLInputElement>(minutes), "60");
    await wait();
    expect(root.querySelector(".quick-boost-apply")).toBeNull();
    input(get<HTMLInputElement>(minutes), "14");
    await wait();
    await tap("button.setpoint");
    call.mockRejectedValueOnce(new Error("Service unavailable"));
    await tap(".quick-boost-apply");
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Service unavailable");
    expect(root.querySelector(".quick-boost-progress, .quick-boost-apply")).toBeNull();
    await wait(8000);
    expect(call).toHaveBeenCalledTimes(1);
    await tap(".quick-boost-retry");
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", { ...fresh, hvac_mode: "heat", temperature: 22, duration_minutes: 14 });
  });

  it("does not offer an impossible duration or start an indefinite Boost when both limits are zero", async () => {
    const { tap, get, wait, call } = await mount({ min_minutes: 0, max_minutes: 0 });
    await tap(up);
    await wait(6000);
    expect(call).not.toHaveBeenCalled();
    expect(get(".quick-boost").textContent).toContain("Set a maximum duration of at least 1 minute");
  });

  it("waits for the user to finish a valid duration-only edit", async () => {
    const { get, tap, wait, call } = await mount();
    await tap("button.setpoint");
    await wait(3000);
    const field = get<HTMLInputElement>(minutes);
    for (const value of ["", "0", "60", "37"]) {
      field.focus();
      input(field, value);
      field.blur();
      await wait(2100);
      expect(call).not.toHaveBeenCalled();
    }
    field.focus();
    input(field, "19");
    await wait(8100);
    field.blur();
    await wait(5999);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      ...fresh, hvac_mode: "heat", temperature: 22, duration_minutes: 19,
    });
  });

  it("combines range changes and blocks crossing the other limit", async () => {
    const { get, tap, wait, call } = await mount({}, "heat_cool");
    await tap(`[aria-label="Upper target"] ${down}`);
    await wait(1600);
    const lowerUp = `[aria-label="Lower target"] ${up}`;
    for (let i = 0; i < 7; i++) await tap(lowerUp);
    await wait(1500);
    expect(get<HTMLButtonElement>(lowerUp).disabled).toBe(true);
    await tap(lowerUp);
    await wait(4499);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      ...fresh, hvac_mode: "heat_cool", target_temp_low: 22.5, target_temp_high: 22.5,
    });
  });

  it.each(["disconnect", "unavailable"])("aborts pending work on %s", async reason => {
    const { card, tap, wait, call, refresh } = await mount();
    await tap(up);
    await wait(1900);
    if (reason === "disconnect") { card.remove(); document.body.append(card); }
    if (reason === "unavailable") { await refresh("unavailable"); await refresh("heat"); }
    await wait(5500);
    expect(call).not.toHaveBeenCalled();
  });

  it("queues a second deadline during a slow request and sends each room's own target once", async () => {
    const { call, tap, wait } = await mount();
    let finish!: () => void;
    call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await tap(up);
    await wait(1000);
    await tap(`[data-thermostat="${den}"]`);
    await tap(down);
    await wait(4999);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", { ...fresh, hvac_mode: "heat", temperature: 22.5 });
    await wait(1200);
    expect(call).toHaveBeenCalledTimes(1);
    finish();
    await wait(1);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", { ...fresh, entity_id: den, hvac_mode: "heat", temperature: 21.5 });
    await wait(8000);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("invalidates hidden work if the original thermostat becomes unavailable", async () => {
    const { tap, wait, call, refresh } = await mount();
    await tap(up);
    await tap(`[data-thermostat="${den}"]`);
    await refresh("unavailable");
    await refresh("heat");
    await wait(7000);
    expect(call).not.toHaveBeenCalled();
  });

  it("does not repeat a slow or rejected request until the user retries", async () => {
    const { get, tap, wait, call } = await mount();
    let reject!: (error: Error) => void;
    call.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    await tap(up);
    await wait(12_000);
    expect(call).toHaveBeenCalledTimes(1);
    reject(new Error("Service unavailable"));
    await wait(15_000);
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Service unavailable");
    expect(call).toHaveBeenCalledTimes(1);
    await tap(".quick-boost-retry");
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", { ...fresh, hvac_mode: "heat", temperature: 22.5 });
  });

  it("keeps the original deadline through unrelated HA refreshes", async () => {
    const { tap, wait, call, refresh } = await mount();
    await tap(up);
    await wait(1900);
    await refresh("heat");
    await wait(4099);
    expect(call).not.toHaveBeenCalled();
    await wait(1);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", { ...fresh, hvac_mode: "heat", temperature: 22.5 });
  });

  it("abandons a draft if another Boost replaces its scheduled target", async () => {
    const { tap, wait, call, backendBoost, publish, root } = await mount({}, "heat", true);
    await tap(up);
    await wait(1800);
    backendBoost(24, "2026-02-04T12:00:01Z", "2026-02-04T12:20:01Z");
    publish();
    await wait(5000);
    expect(root.querySelector(".quick-boost")).toBeNull();
    expect(call).not.toHaveBeenCalled();
  });

  it("never changes a cooling Boost to heating when HA still reports heat", async () => {
    const { tap, wait, call, refresh, get } = await mount({}, "cool", true);
    await refresh("heat");
    await tap(down);
    await wait(2500);
    expect(call).not.toHaveBeenCalled();
    expect(get<HTMLButtonElement>(down).disabled).toBe(true);
    await refresh("cool");
    await tap(down);
    await wait(6000);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, expected_boost_start: started, temperature: 21.5, hvac_mode: "cool",
    });
  });

  it("steps the acknowledged target when equipment still reports the previous value", async () => {
    const { tap, wait, call, backendBoost } = await mount({ auto_close_seconds: 0 });
    const start = "2026-02-04T12:00:02Z";
    call.mockImplementationOnce(async () => backendBoost(22.5, start, "2026-02-04T12:37:02Z"));
    await tap(up);
    await wait(6000);
    expect(call).toHaveBeenCalledTimes(1);
    await tap(up);
    await wait(6000);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("velair", "boost", {
      entity_id: hall, expected_boost_start: start, temperature: 23, hvac_mode: "heat",
    });
  });

  it.each([false, true])("guards the active Boost identity (duration changed = %s)", async changeDuration => {
    const { get, tap, wait, call } = await mount({}, "cool", true);
    await tap(down);
    if (changeDuration) {
      const field = get<HTMLInputElement>(minutes);
      field.focus();
      input(field, "42");
      field.blur();
    }
    await wait(6000);
    expect(call).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, expected_boost_start: started, hvac_mode: "cool", temperature: 21.5,
      ...(changeDuration ? { duration_minutes: 42 } : {}),
    });
  });
});
