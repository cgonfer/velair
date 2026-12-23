// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const entity = "climate.loft";
const start = "2026-03-16T08:13:31+00:00";
const end = "2026-03-16T08:43:31+00:00";
const manualStart = "2026-03-16T08:18:06+00:00";
const setpoint = "button.setpoint";
const up = 'button[aria-label^="Increase target"]';
const down = 'button[aria-label^="Decrease target"]';
const infinity = ".quick-boost-infinity";
const slider = '.quick-boost input[type="range"]';
const minutes = 'input[name="quick-boost-minutes"]';
const hours = 'input[name="quick-boost-hours"]';
const apply = '.quick-boost button[type="submit"]';
const limits = { min_minutes: 5, max_minutes: 77, initial_minutes: 38, step_minutes: 10 };
const base: VelairCardConfig = {
  type: "custom:velair-card", view: "climate-everyday", selected_entity: entity,
  everyday_temperature_buttons: "quick-boost", everyday_quick_boost: limits,
};
const scheduled: ZoneRuntimeStatus = {
  state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
};
const coolingBoost: ZoneRuntimeStatus = {
  ...scheduled, state: "boost", target_action: "set_temperature", target_hvac_mode: "cool", target_temperature: 22, until: end,
};
const manual: ZoneRuntimeStatus = {
  state: "paused", control_mode: "manual", manual_adjustment_allowed: false,
  pause_count: 1, pause_ids: ["velair.manual_adjustment"],
  manual_control: { active: true, source: "explicit", policy: "until_resumed", started_at: manualStart },
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-16T08:20:00Z"));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

async function mount(
  settings: VelairCardConfig["everyday_quick_boost"] = {},
  runtime: ZoneRuntimeStatus = scheduled,
  mode: "heat" | "cool" | "heat_cool" = "heat",
) {
  let schedule: ScheduleResponse = {
    configured_entities: [entity], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [entity] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [entity]: { enabled: true, schedule: {}, external_change_policy: { action: "for_duration", duration_minutes: 45 } } },
    zone_runtime: { [entity]: runtime }, operational_status: "running",
    active_overrides: runtime.state === "boost" ? { [entity]: {
      type: "boost", started_at: start, until: end, temperature: 22, hvac_mode: mode,
    } } : {},
    next_event: null, next_events: [],
  };
  const service = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const send = vi.fn((_message: Record<string, unknown>) => schedule);
  let push: () => void;
  const hass: HomeAssistant = {
    language: "en", callService: service, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: { [entity]: { state: mode, attributes: {
      hvac_modes: ["off", mode], min_temp: 8, max_temp: 32, target_temp_step: 0.5, current_temperature: 20,
      ...(mode === "heat_cool" ? { target_temp_low: 18, target_temp_high: 24, supported_features: 2 }
        : { temperature: 22, supported_features: 1 }),
    } } },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>) { return send(message) as T; },
      async subscribeMessage<T>(listener: (value: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") {
          push = () => listener({ loaded: true, schedule } as T);
          push();
        }
        return () => {};
      },
    },
  };
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ ...base, everyday_quick_boost: {
    ...limits, presentation: "expandable", duration_mode: "timed-or-indefinite", ...settings,
  } });
  card.hass = hass;
  document.body.append(card);
  const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  await wait();
  const root = card.shadowRoot!.querySelector("velair-everyday-climate")!.shadowRoot!;
  function get<T extends HTMLElement = HTMLElement>(selector: string) {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return element;
  }
  function update(runtime: ZoneRuntimeStatus) {
    schedule = { ...schedule, zone_runtime: { [entity]: runtime }, active_overrides: {} };
  }
  return {
    service, send, root, get, wait, update,
    async tap(selector: string) { get(selector).click(); await wait(); },
    async publish(runtime: ZoneRuntimeStatus) { update(runtime); push(); await wait(); },
  };
}

function input(field: HTMLInputElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Folded Quick Boost summaries", () => {
  const pending = ".quick-boost-slot .quick-boost-pending";

  it.each(["automatic", "manual"] as const)("distinguishes a proposed expiry from the live Boost in %s", async apply_mode => {
    const { tap, get, wait, service } = await mount({ apply_mode }, coolingBoost, "cool");
    await tap(down);
    await tap(setpoint);
    expect(get(pending).textContent).toContain(apply_mode === "automatic" ? "Until 8:43 AM" : "Pending · 21.5 °C · 24 min");
    expect(get(".next-caption").textContent).toContain("Current Boost ends");
    expect(get(".next time").getAttribute("datetime")).toBe(end);
    await tap(pending);
    input(get<HTMLInputElement>(minutes), "47");
    await wait();
    await tap(setpoint);
    expect(get(pending).textContent).toContain(apply_mode === "automatic" ? "Until 9:07 AM" : "Pending · 21.5 °C · 47 min");
    expect(get(".next time").getAttribute("datetime")).toBe(end);
    await tap(pending);
    await tap(infinity);
    await tap(setpoint);
    expect(get(pending).textContent).toContain(apply_mode === "automatic" ? "Manual ∞" : "Pending · 21.5 °C · ∞");
    expect(get(pending).querySelector('ha-icon[icon="mdi:hand-back-right-outline"]')).not.toBeNull();
    expect(service).not.toHaveBeenCalled();
  });

  it("counts the automatic delay once across the minute boundary", async () => {
    vi.setSystemTime(new Date("2026-03-16T08:20:56Z"));
    const { tap, get, wait } = await mount({ apply_mode: "automatic" });
    await tap(up);
    expect(get(".quick-boost-end").textContent).toContain("8:59 AM");
    await wait(4500);
    await tap(setpoint);
    expect(get(pending).textContent).toContain("8:59 AM");
  });

  it("shows a proposed range and exact duration without committing the manual draft", async () => {
    const { tap, get, wait, service } = await mount({ initial_minutes: 73 }, scheduled, "heat_cool");
    await tap(up);
    await tap(setpoint);
    await wait(7000);
    expect(get(pending).textContent).toContain("Pending · 18.5–24 °C · 1 h 13 min");
    expect(service).not.toHaveBeenCalled();
  });
});

describe("Everyday indefinite Quick Boost", () => {
  it("uses the only positive stop below a full step and restores an exact shorter timer from infinity", async () => {
    const { tap, get, wait, service } = await mount({ min_minutes: 0, max_minutes: 5, initial_minutes: 2 });
    await tap(setpoint);
    const range = get<HTMLInputElement>(slider);
    expect(range.max).toBe("1");
    expect(get(".quick-boost-limits").textContent?.trim()).toBe("5 min");
    await tap(infinity);
    await tap(infinity);
    expect(get<HTMLInputElement>(minutes).value).toBe("02");
    input(range, "0");
    await wait();
    expect(get<HTMLInputElement>(minutes).value).toBe("05");
    await tap(apply);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", expect.objectContaining({ duration_minutes: 5 }));
  });

  it("keeps an explicit hold available without a zero slider on legacy cards with no timed range", async () => {
    const { tap, get, root, service } = await mount({ min_minutes: 0, max_minutes: 0 });
    await tap(setpoint);
    expect(root.querySelector(slider)).toBeNull();
    expect(get<HTMLButtonElement>(apply).disabled).toBe(true);
    await tap('.quick-boost button[aria-pressed="false"]');
    expect(get<HTMLButtonElement>(apply).disabled).toBe(false);
    expect(service).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, true], ["timed", true], ["timed-or-indefinite", false], ["indefinite", false],
  ] as const)("keeps %s finite when manual adjustment allowed is %s", async (duration_mode, allowed) => {
    const { tap, root, get, wait } = await mount({ duration_mode }, { ...scheduled, manual_adjustment_allowed: allowed });
    await tap(setpoint);
    expect(root.querySelector(infinity)).toBeNull();
    expect(get<HTMLInputElement>(minutes).value).toBe("38");
    input(get(slider), get<HTMLInputElement>(slider).max);
    await wait();
    expect(get<HTMLInputElement>(hours).value).toBe("1");
    expect(get<HTMLInputElement>(minutes).value).toBe("17");
  });

  it("places infinity one stop past a non-aligned finite maximum and restores that exact maximum", async () => {
    const { tap, wait, get, root, service } = await mount();
    await tap(setpoint);
    const range = get<HTMLInputElement>(slider);
    expect(root.querySelectorAll(slider)).toHaveLength(1);
    input(range, String(Number(range.max) - 1));
    await wait();
    expect(get<HTMLInputElement>(hours).value).toBe("1");
    expect(get<HTMLInputElement>(minutes).value).toBe("17");
    input(range, range.max);
    await wait();
    expect(root.querySelector(`${hours}, ${minutes}`)).toBeNull();
    expect(get(".quick-boost-footer").textContent).not.toMatch(/\d+:\d+/);
    expect(get(".quick-boost-header").textContent).toMatch(/indefinite|until resumed/i);
    expect(range.getAttribute("aria-valuetext")).toMatch(/indefinite|until resumed/i);
    await tap(infinity);
    await wait(10_000);
    expect(service).not.toHaveBeenCalled();
    await tap(apply);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", expect.objectContaining({ duration_minutes: 77 }));
  });

  it("restores a typed off-step duration after two taps and pauses until editing ends", async () => {
    const { tap, get, wait, service } = await mount({ apply_mode: "automatic", apply_delay_seconds: 3 });
    await tap(up);
    await wait(2800);
    const field = get<HTMLInputElement>(minutes);
    field.focus();
    input(field, "43");
    await wait(5000);
    expect(service).not.toHaveBeenCalled();
    field.blur();
    await tap(infinity);
    await wait(2900);
    await tap(infinity);
    expect(get<HTMLInputElement>(minutes).value).toBe("43");
    await wait(2999);
    expect(service).not.toHaveBeenCalled();
    await wait(1);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: entity, hvac_mode: "heat", temperature: 22.5, expected_boost_start: "none", duration_minutes: 43,
    });
  });

  it("waits for slider release, then applies both range limits once without a duration", async () => {
    const { tap, get, wait, service } = await mount({ apply_mode: "automatic", apply_delay_seconds: 7 }, scheduled, "heat_cool");
    await tap(`[aria-label="Upper target"] ${down}`);
    await wait(6400);
    const range = get<HTMLInputElement>(slider);
    const pointer = (kind: string) => Object.assign(new Event(kind, { bubbles: true, composed: true }), { pointerId: 4 });
    range.dispatchEvent(pointer("pointerdown"));
    input(range, range.max);
    await wait(8000);
    document.dispatchEvent(pointer("pointerup"));
    await wait(6999);
    expect(service).not.toHaveBeenCalled();
    await wait(1);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
      entity_id: entity, hvac_mode: "heat_cool", target_temp_low: 18, target_temp_high: 23.5, expected_boost_start: "none",
    });
  });

  it("remembers the starting duration across a drag through several finite stops into infinity", async () => {
    const { tap, wait, get } = await mount();
    await tap(setpoint);
    const range = get<HTMLInputElement>(slider);
    const line = get(".quick-boost-line");
    line.getBoundingClientRect = () => new DOMRect(30, 0, 248, 5);
    range.setPointerCapture = vi.fn();
    const point = (type: string, clientX: number) => range.dispatchEvent(new PointerEvent(type, {
      bubbles: true, composed: true, pointerId: 7, isPrimary: true, button: 0, clientX,
    }));
    point("pointerdown", 105);
    point("pointermove", 180);
    await wait();
    point("pointermove", 230);
    await wait();
    expect(get<HTMLInputElement>(minutes).value).toBe("17");
    point("pointermove", 278);
    point("pointerup", 278);
    point("lostpointercapture", 278);
    await wait();
    expect(get(infinity).getAttribute("aria-pressed")).toBe("true");
    await tap(infinity);
    expect(get<HTMLInputElement>(hours).value).toBe("0");
    expect(get<HTMLInputElement>(minutes).value).toBe("38");
  });

  it("does not postpone an indefinite proposal when the slider reports the same endpoint again", async () => {
    const { tap, get, wait, service } = await mount({ apply_mode: "automatic" });
    await tap(setpoint);
    await tap(infinity);
    await wait(5500);
    const range = get<HTMLInputElement>(slider);
    input(range, range.max);
    await wait(500);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
      entity_id: entity, expected_boost_start: "none", hvac_mode: "heat", temperature: 22,
    });
  });

  it("keeps the original six-second deadline through folds, shows Applied for 600 ms and lets Stop resume", async () => {
    const { tap, get, wait, root, update, service, send } = await mount({ apply_mode: "automatic", duration_mode: "indefinite" });
    service.mockImplementationOnce(async () => update(manual));
    await tap(up);
    expect(root.querySelector(minutes)).toBeNull();
    await wait(3200);
    await tap(setpoint);
    expect(get(".quick-boost-undo").textContent).toContain("Undo");
    expect(get(".quick-boost-progress").textContent).toBe("3");
    await wait(2200);
    await tap(setpoint);
    expect(get(".quick-boost-progress").textContent).toBe("1");
    await wait(599);
    expect(service).not.toHaveBeenCalled();
    await wait(1);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
      entity_id: entity, expected_boost_start: "none", hvac_mode: "heat", temperature: 22.5,
    });
    await wait(599);
    expect(get(".quick-boost").textContent).toContain("Applied");
    await wait(1);
    expect(root.querySelector(".quick-boost")).toBeNull();
    update(scheduled);
    await tap(".override-action");
    expect(send).toHaveBeenCalledWith({ type: "velair/resume_automatic_control", entity_id: entity });
    expect(root.querySelector(".override-action")).toBeNull();
  });

  it("keeps Undo available for at least three seconds even with an invalid short delay", async () => {
    const { tap, wait, service } = await mount({ apply_mode: "automatic", apply_delay_seconds: 1 });
    await tap(setpoint);
    await tap(infinity);
    await tap(setpoint);
    await wait(2999);
    await tap(".quick-boost-undo");
    await wait(8000);
    expect(service).not.toHaveBeenCalled();
  });

  it.each(["manual", "automatic"] as const)("changes an active cooling Boost to indefinite then back with %s application", async apply_mode => {
    const { tap, wait, update, service } = await mount({ apply_mode }, coolingBoost, "cool");
    const commit = async () => {
      if (apply_mode === "manual") {
        const calls = service.mock.calls.length;
        await wait(8000);
        expect(service).toHaveBeenCalledTimes(calls);
        await tap(apply);
      } else await wait(6000);
    };
    service.mockImplementationOnce(async () => update(manual));
    await tap(setpoint);
    await tap(infinity);
    await commit();
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
      entity_id: entity, hvac_mode: "cool", temperature: 22, expected_boost_start: start,
    });
    await wait(600);
    await tap(setpoint);
    await tap(infinity);
    await commit();
    expect(service).toHaveBeenCalledTimes(2);
    expect(service).toHaveBeenLastCalledWith("velair", "boost", {
      entity_id: entity, hvac_mode: "cool", temperature: 22, expected_manual_start: manualStart, duration_minutes: 38,
    });
  });

  it("preserves the original Boost expiry when the user toggles infinity back before applying a temperature change", async () => {
    const { tap, service } = await mount({ duration_mode: "indefinite" }, coolingBoost, "cool");
    await tap(down);
    await tap(infinity);
    await tap(infinity);
    await tap(apply);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: entity, hvac_mode: "cool", temperature: 21.5, expected_boost_start: start,
    });
  });

  it("preserves indefinite cooling for temperature-only edits without silently retrying an error", async () => {
    const { tap, wait, service, get } = await mount({ apply_mode: "automatic" }, manual, "cool");
    service.mockRejectedValueOnce(new Error("Cannot apply"));
    await tap(down);
    await wait(15_000);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
      entity_id: entity, hvac_mode: "cool", temperature: 21.5, expected_manual_start: manualStart,
    });
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Cannot apply");
    expect(get(".quick-boost").textContent).not.toContain("Applied");
  });

  it("cancels a pending indefinite proposal when manual adjustment permission disappears", async () => {
    const { tap, wait, service, publish } = await mount({ apply_mode: "automatic" });
    await tap(up);
    await tap(infinity);
    await wait(5900);
    await publish({ ...scheduled, manual_adjustment_allowed: false });
    await wait(8000);
    expect(service).not.toHaveBeenCalled();
  });

  it("drops a timer replacing indefinite control if a different manual session takes over", async () => {
    const { tap, wait, service, publish } = await mount({ apply_mode: "automatic" }, manual);
    await tap(setpoint);
    await tap(infinity);
    await tap(setpoint);
    await wait(5800);
    await publish({ ...manual, manual_control: { ...manual.manual_control!, started_at: "2026-03-16T08:20:05Z" } });
    await wait(7000);
    expect(service).not.toHaveBeenCalled();
  });
});

it("round-trips an indefinite default and automatic delay through the Everyday editor", async () => {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  editor.setConfig(base);
  document.body.append(editor);
  await editor.updateComplete;
  const root = editor.shadowRoot!;
  root.querySelector<HTMLElement>('[data-everyday-section="controls"] summary')!.click();
  await editor.updateComplete;
  let saved = base;
  editor.addEventListener("config-changed", event => { saved = (event as CustomEvent).detail.config; });
  const field = (name: string) => root.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
  async function change(name: string, value: string) {
    const control = field(name);
    control.value = value;
    control.dispatchEvent(new Event("change", { bubbles: true }));
    await editor.updateComplete;
  }
  expect(field("duration_mode").value).toBe("timed");
  await change("apply_mode", "automatic");
  expect(field("apply_delay_seconds").value).toBe("6");
  expect(field("apply_delay_seconds").getAttribute("min")).toBe("3");
  await change("apply_delay_seconds", "13");
  await change("duration_mode", "indefinite");
  await change("apply_mode", "manual");
  editor.setConfig(saved);
  await editor.updateComplete;
  await change("apply_mode", "automatic");
  expect(field("duration_mode").value).toBe("indefinite");
  expect(field("apply_delay_seconds").value).toBe("13");
  expect(saved.everyday_quick_boost).toMatchObject({
    ...limits, duration_mode: "indefinite", apply_delay_seconds: 13, apply_mode: "automatic",
  });
  const { tap, wait, get, service } = await mount(saved.everyday_quick_boost);
  await tap(up);
  const sweep = () => parseFloat(get(".quick-boost-progress").style.getPropertyValue("--sweep"));
  await wait(10_000);
  const before = sweep();
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThan(30);
  await tap(up);
  expect(sweep()).toBeCloseTo(before, 0);
  await wait(100);
  expect(sweep()).toBeGreaterThan(before);
  expect(sweep()).toBeLessThan(100);
  await wait(12_899);
  expect(service).not.toHaveBeenCalled();
  await wait(1);
  expect(service).toHaveBeenCalledExactlyOnceWith("velair", "enter_manual_adjustment", {
    entity_id: entity, hvac_mode: "heat", temperature: 23, expected_boost_start: "none",
  });
});
