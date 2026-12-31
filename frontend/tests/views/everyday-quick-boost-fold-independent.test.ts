// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const hall = "climate.hall";
const den = "climate.den";
const target = "button.setpoint";
const increase = 'button[aria-label^="Increase target"]';
const decrease = 'button[aria-label^="Decrease target"]';
const apply = '.quick-boost button[type="submit"]';
const discard = '.quick-boost-actions button[type="button"]';
const minutes = 'input[name="quick-boost-minutes"]';
const expandable = { presentation: "expandable", initial_minutes: 43 } as const;

function thermostat(state: string, name: string, temperature: number): HassState {
  return {
    state, attributes: {
      friendly_name: name, hvac_modes: ["off", "heat", "cool"], supported_features: 1,
      min_temp: 8, max_temp: 30, target_temp_step: 0.5, current_temperature: 20, temperature,
    },
  };
}

async function mount(
  settings: VelairCardConfig["everyday_quick_boost"] = expandable,
  first = thermostat("heat", "Hall", 21),
) {
  const zone = { enabled: true, schedule: {} };
  const runtime = { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true } as const;
  const schedule: ScheduleResponse = {
    configured_entities: [hall, den], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [hall, den] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [hall]: zone, [den]: zone }, zone_runtime: { [hall]: runtime, [den]: runtime },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const hass: HomeAssistant = {
    language: "en", callService, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: { [hall]: first, [den]: thermostat("cool", "Den", 25) },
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
    type: "custom:velair-card", view: "climate-everyday", selected_entity: hall, entities: [hall, den],
    everyday_thermostat_transition: "instant", everyday_temperature_buttons: "quick-boost",
    everyday_quick_boost: settings,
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
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return element;
  }
  return {
    root, get, wait, callService, hass,
    form: () => root.querySelector(".quick-boost"),
    async tap(selector: string) {
      get(selector).click();
      await wait();
    },
    async refresh(device: HassState) {
      card.hass = { ...hass, states: { ...hass.states, [hall]: device } };
      await wait();
    },
  };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("Everyday expandable Quick Boost inactivity", () => {
  it.each([undefined, 1, 5, 10, 15, 30, 73, 300] as const)("closes an untouched proposal at the configured deadline (%s)", async seconds => {
    const { tap, get, form, wait, refresh, callService } = await mount({ ...expandable, auto_close_seconds: seconds });
    await tap(target);
    expect(get(".setpoint").textContent).toContain("21");
    expect(get<HTMLInputElement>(minutes).value).toBe("43");
    for (const selector of [".thermostat-details", ".timeline", ".next"]) {
      expect(get(selector).closest("[inert]")).toBeNull();
    }
    const deadline = (seconds ?? 10) * 1000;
    await wait(deadline / 2);
    const update = thermostat("heat", "Hall", 21);
    update.attributes.current_temperature = 20.5;
    await refresh(update);
    await wait(deadline / 2 - 1);
    expect(form()).not.toBeNull();
    await wait(1);
    expect(form()).toBeNull();
    expect(callService).not.toHaveBeenCalled();
  });

  it("never closes when the card opts out", async () => {
    const { tap, wait, form, callService } = await mount({ ...expandable, auto_close_seconds: 0 });
    await tap(target);
    await wait(301_000);
    expect(form()).not.toBeNull();
    expect(callService).not.toHaveBeenCalled();
  });

  it("retires the first deadline on collapse and starts a fresh interval after editing", async () => {
    const { tap, get, wait, form, callService } = await mount({ ...expandable, auto_close_seconds: 5 });
    await tap(target);
    await wait(4500);
    await tap(target);
    expect(form()).toBeNull();
    await tap(target);
    await wait(4000);
    get(minutes).focus();
    await wait(11_000);
    get(minutes).blur();
    await wait(4999);
    expect(form()).not.toBeNull();
    await wait(1);
    expect(form()).toBeNull();
    expect(callService).not.toHaveBeenCalled();
  });

  it.each(["pointerup", "pointercancel"])("protects a held slider until %s even with no change in value", async end => {
    const { tap, get, wait, form } = await mount({ ...expandable, auto_close_seconds: 5 });
    await tap(target);
    const slider = get('.quick-boost input[type="range"]');
    slider.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    await wait(12_000);
    expect(form()).not.toBeNull();
    document.dispatchEvent(new Event(end));
    await wait(4999);
    expect(form()).not.toBeNull();
    await wait(1);
    expect(form()).toBeNull();
  });

  it("keeps a fixed zero duration open and cannot submit an indefinite Boost", async () => {
    const { tap, get, wait, callService } = await mount({ ...expandable, min_minutes: 0, max_minutes: 0 });
    await tap(target);
    await wait(31_000);
    expect(get<HTMLButtonElement>(apply).disabled).toBe(true);
    await tap(apply);
    expect(callService).not.toHaveBeenCalled();
  });

  it("does not mistake another finger lifting for the end of the slider drag", async () => {
    const { tap, get, wait, form } = await mount({ ...expandable, auto_close_seconds: 5 });
    await tap(target);
    const down = Object.assign(new Event("pointerdown", { bubbles: true, composed: true }), { pointerId: 7 });
    get('.quick-boost input[type="range"]').dispatchEvent(down);
    document.dispatchEvent(Object.assign(new Event("pointerup"), { pointerId: 8 }));
    await wait(6000);
    expect(form()).not.toBeNull();
    document.dispatchEvent(Object.assign(new Event("pointerup"), { pointerId: 7 }));
    await wait(5000);
    expect(form()).toBeNull();
  });

  it("keeps an unchanged draft open during a slow Apply and after its rejection", async () => {
    const { tap, get, wait, callService } = await mount();
    let reject!: (error: Error) => void;
    callService.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    await tap(target);
    await tap(apply);
    await wait(31_000);
    expect(get<HTMLButtonElement>(apply).disabled).toBe(true);
    reject(new Error("Service unavailable"));
    await wait(31_000);
    expect(get('.quick-boost [role="alert"]').textContent).toContain("Service unavailable");
    expect(get<HTMLButtonElement>(apply).disabled).toBe(false);
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, hvac_mode: "heat", temperature: 21, duration_minutes: 43,
    });
  });
});

describe("Everyday Quick Boost proposals", () => {
  it("never offers a silent no-op at the pending maximum or hides the step back from a live maximum", async () => {
    const { tap, get, form, callService } = await mount(expandable, thermostat("heat", "Hall", 30));
    await tap(decrease);
    await tap(target);
    expect(get<HTMLButtonElement>(increase).disabled).toBe(false);
    await tap(increase);
    expect(form()).not.toBeNull();
    expect(get(target).textContent).toContain("30");
    expect(callService).not.toHaveBeenCalled();
  });

  it("honours the proposed maximum when stepping a collapsed draft", async () => {
    const { tap, get, form, callService } = await mount(expandable, thermostat("heat", "Hall", 29.5));
    await tap(increase);
    await tap(target);
    if (!get<HTMLButtonElement>(increase).disabled) {
      await tap(increase);
      expect(form()).not.toBeNull();
      expect(get(target).textContent).toContain("30");
    }
    expect(callService).not.toHaveBeenCalled();
  });

  it("preserves exact duration-only changes, including invalid input, until discarded", async () => {
    const { tap, get, form, wait, callService } = await mount();
    await tap(target);
    for (const value of ["59", "60"]) {
      const input = get<HTMLInputElement>(minutes);
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.blur();
      await wait(31_000);
      expect(get<HTMLButtonElement>(apply).disabled).toBe(value === "60");
      await tap(target);
      expect(form()).toBeNull();
      await wait(31_000);
      expect(get(".quick-boost-pending strong").textContent).toBe(
        value === "60" ? "Pending changes" : "Pending · 21 °C · 59 min",
      );
      await tap(".quick-boost-pending");
      expect(get<HTMLInputElement>(minutes).value).toBe(value);
    }
    await tap(discard);
    expect(form()).toBeNull();
    await tap(target);
    expect(get<HTMLInputElement>(minutes).value).toBe("43");
    expect(callService).not.toHaveBeenCalled();
  });

  it("isolates pending heat edits from a cooling proposal and sends exactly one finite Boost", async () => {
    const { tap, get, form, wait, callService } = await mount();
    await tap(increase);
    await wait(31_000);
    expect(form()).not.toBeNull();
    expect(get(".setpoint").textContent).toContain("21.5");
    await tap(target);
    await tap(`[data-thermostat="${den}"]`);
    expect(form()).toBeNull();
    expect(get(".setpoint").textContent).toContain("25");
    await tap(decrease);
    await tap(target);
    await wait(31_000);
    await tap(target);
    expect(get(".setpoint").textContent).toContain("24.5");
    expect(callService).not.toHaveBeenCalled();
    await tap(apply);
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: den, hvac_mode: "cool", temperature: 24.5, duration_minutes: 43,
    });
    await tap(`[data-thermostat="${hall}"]`);
    expect(get(".quick-boost-pending").textContent).toContain("21.5 °C · 43 min");
    await tap(target);
    expect(get(".setpoint").textContent).toContain("21.5");
    await tap(discard);
    expect(callService).toHaveBeenCalledTimes(1);
  });

  it("loses eligibility when the climate turns off and starts a fresh draft on a different mode", async () => {
    const { tap, get, root, form, refresh, callService } = await mount();
    await tap(increase);
    await tap(target);
    await refresh(thermostat("off", "Hall", 21));
    get(".setpoint").click();
    expect(root.querySelector(".quick-boost-pending")).toBeNull();
    expect(form()).toBeNull();
    await refresh(thermostat("cool", "Hall", 24));
    await tap(target);
    expect(get(".setpoint").textContent).toContain("24");
    expect(callService).not.toHaveBeenCalled();
  });

  it("retains both bounds when a second range edit reopens the collapsed proposal", async () => {
    const range = thermostat("heat_cool", "Hall", 21);
    Object.assign(range.attributes, {
      hvac_modes: ["off", "heat_cool"], supported_features: 2,
      temperature: undefined, target_temp_low: 19, target_temp_high: 23,
    });
    const { tap, wait, form, callService } = await mount(expandable, range);
    await tap(`[aria-label="Upper target"] ${decrease}`);
    await wait(31_000);
    expect(form()).not.toBeNull();
    await tap(`[aria-label="Lower target"] ${target}`);
    expect(form()).toBeNull();
    await tap(`[aria-label="Lower target"] ${increase}`);
    expect(callService).not.toHaveBeenCalled();
    await tap(apply);
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, hvac_mode: "heat_cool", target_temp_low: 19.5, target_temp_high: 22.5, duration_minutes: 43,
    });
  });

  it.each([undefined, "overlay"] as const)("keeps the existing overlay for presentation %s", async presentation => {
    const { tap, get, wait, form, callService } = await mount({ presentation, auto_close_seconds: 5 });
    await tap(".setpoint");
    expect(form()).toBeNull();
    await tap(increase);
    await tap(decrease);
    await wait(11_000);
    expect(form()).not.toBeNull();
    expect(get(".timeline").closest("[inert]")).not.toBeNull();
    expect(callService).not.toHaveBeenCalled();
  });

  it("remembers Never and exact duration after hiding both editor options and reloading", async () => {
    const { hass } = await mount();
    const limits = { min_minutes: 5, max_minutes: 85, step_minutes: 10, initial_minutes: 43 };
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    editor.hass = { ...hass, language: "fr" };
    editor.setConfig({
      type: "custom:velair-card", view: "climate-everyday", selected_entity: hall,
      everyday_temperature_buttons: "quick-boost", everyday_quick_boost: limits,
    });
    document.body.append(editor);
    await editor.updateComplete;
    const root = editor.shadowRoot!;
    root.querySelector<HTMLElement>('[data-everyday-section="controls"] summary')!.click();
    await editor.updateComplete;
    const saved: VelairCardConfig[] = [];
    editor.addEventListener("config-changed", event => saved.push((event as CustomEvent).detail.config));
    const select = (name: string) => root.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
    async function change(name: string, value: string) {
      const field = select(name)!;
      field.value = value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
    }
    expect(select("presentation")!.value).toBe("overlay");
    const delay = () => root.querySelector<HTMLInputElement>('input[name="auto_close_seconds"]');
    const never = () => root.querySelector<HTMLInputElement>('input[name="auto_close_never"]');
    expect(delay()).toBeNull();
    expect(never()).toBeNull();
    await change("presentation", "expandable");
    expect(delay()!.value).toBe("10");
    expect(delay()!.labels![0].textContent).toContain("1–300 secondes");
    expect(never()!.labels![0].textContent).toContain("Jamais");
    never()!.click();
    await editor.updateComplete;
    await change("presentation", "overlay");
    expect(delay()).toBeNull();
    expect(never()).toBeNull();
    await change("everyday_temperature_buttons", "policy");
    expect(select("presentation")).toBeNull();
    editor.setConfig(saved.at(-1)!);
    await editor.updateComplete;
    await change("everyday_temperature_buttons", "quick-boost");
    await change("presentation", "expandable");
    expect(never()!.checked).toBe(true);
    expect(delay()!.disabled).toBe(true);
    expect(saved.at(-1)?.everyday_quick_boost).toEqual({ ...limits, presentation: "expandable", auto_close_seconds: 0 });
  });
});
