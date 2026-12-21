// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const zone = "climate.study";
const second = "climate.study_aux";
const script = "script.air_study";
const modePicker = 'details[data-picker="mode"]';
const up = 'button[aria-label^="Increase target"]';
const down = 'button[aria-label^="Decrease target"]';
const quick: VelairCardConfig = {
  everyday_temperature_buttons: "quick-boost",
  everyday_quick_boost: { duration_mode: "timed-or-indefinite", presentation: "expandable" },
};
const automatic: ZoneRuntimeStatus = {
  state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
};
const manual: ZoneRuntimeStatus = {
  state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
  manual_control: { active: true, source: "explicit", policy: "until_resumed", started_at: "2026-03-16T08:13:00Z" },
};
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const config = (settings: VelairCardConfig) => ({
  type: "custom:velair-card", view: "climate-everyday" as const, selected_entity: zone, ...settings,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-16T08:20:00Z"));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

function fixture(mode: string, runtime = automatic) {
  const schedule: ScheduleResponse = {
    configured_entities: [zone], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [zone] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [zone]: { enabled: true, schedule: {}, external_change_policy: { action: "until_next_block" } } },
    zone_runtime: { [zone]: runtime }, operational_status: "running",
    active_overrides: {}, next_event: null, next_events: [],
  };
  const enterManual = vi.fn(async () => ({ ...schedule, zone_runtime: { [zone]: manual } }));
  const service = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const hass: HomeAssistant = {
    language: "en", callService: service, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: {
      [zone]: { state: mode, attributes: {
        friendly_name: "Study", hvac_modes: ["off", "heat", "cool", "heat_cool"], hvac_action: "idle",
        current_temperature: 19, min_temp: 8, max_temp: 32, target_temp_step: 0.5,
        ...(mode === "heat_cool" ? { target_temp_low: 18, target_temp_high: 24, supported_features: 2 }
          : { temperature: 22, supported_features: 1 }),
      } },
      [script]: { state: "off", attributes: { friendly_name: "Air Study" } },
    },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>) {
        return (message.type === "velair/enter_manual_adjustment" ? await enterManual() : schedule) as T;
      },
      async subscribeMessage<T>(listener: (value: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
  };
  return { hass, service, enterManual, schedule };
}

function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

async function mount(mode: string, settings: VelairCardConfig, runtime = automatic, grouped = false) {
  const mock = fixture(mode, runtime);
  if (grouped) {
    const unit = "group.study";
    const { schedule, hass } = mock;
    const members = [zone, second];
    schedule.configured_entities = members;
    schedule.member_to_unit = { [zone]: unit, [second]: unit };
    schedule.control_units = [unit];
    schedule.room_groups = { [unit]: {
      id: unit, name: "Study pair", members, temperature_entity_id: zone, delivery_mode: "all",
    } };
    schedule.control_unit_states = { [unit]: hass.states![zone] };
    schedule.zones = { [unit]: schedule.zones[zone] };
    schedule.zone_runtime = { [unit]: runtime };
    hass.states![second] = { ...hass.states![zone] };
  }
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config(settings));
  card.hass = mock.hass;
  document.body.append(card);
  await tick();
  const root = find(card.shadowRoot!, "velair-everyday-climate").shadowRoot!;
  expect(find(root, "h2").textContent).toContain("Study");
  return {
    ...mock, card, root,
    async tap(selector: string) { find(root, selector).click(); await tick(); },
    async report(state: string, id = zone) {
      card.hass = { ...mock.hass, states: { ...mock.hass.states, [id]: { ...mock.hass.states![id], state } } };
      await tick();
    },
  };
}

describe("Everyday permissions and placement", () => {
  it.each([undefined, "change", "show"] as const)("retains %s and excluded modes across unrelated editor changes", async level => {
    const { hass } = fixture("cool");
    if (level === "show") hass.language = "es";
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    const exclusions = { [zone]: ["off", "cool"] };
    let saved = config({ ...(level ? { everyday_mode_control: level } : {}), everyday_excluded_hvac_modes: exclusions });
    editor.hass = hass;
    editor.setConfig(saved);
    editor.addEventListener("config-changed", event => {
      saved = structuredClone((event as CustomEvent).detail.config);
      editor.setConfig(saved);
    });
    document.body.append(editor);
    await tick();
    const root = editor.shadowRoot!;
    const controls = find(root, '[data-everyday-section="controls"]');
    const field = (name: string) => find<HTMLSelectElement>(controls, `select[name="everyday_${name}"]`);
    const choose = async (name: string, value: string) => {
      const input = field(name);
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await tick();
    };
    const permission = field("mode_control");
    expect(permission.value).toBe(level ?? "change");
    const options = [...permission.options].filter(item => item.value !== "show");
    expect(options.map(item => item.value).sort()).toEqual(["change", "temperature", "view"]);
    if (hass.language === "en") {
      expect(options.map(item => item.textContent).sort()).toEqual(["Full control", "Temperature only", "View only"]);
    } else {
      for (const item of options) expect(item.textContent).toMatch(/^(?!everyday)\S/);
    }
    expect(!!permission.querySelector('[value="show"]')).toBe(level === "show");
    for (const select of [permission, field("mode_display")]) {
      expect(select.compareDocumentPosition(field("temperature_buttons")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    find(root, 'input[name="everyday_show_humidity"]').click();
    await tick();
    expect(saved.everyday_show_humidity).toBe(false);
    expect(saved.everyday_mode_control).toBe(level);
    await choose("mode_display", "hidden");
    expect(saved.everyday_mode_control).toBe(level);
    await choose("mode_control", "temperature");
    expect(saved.everyday_mode_control).toBe("temperature");
    expect(field("mode_display").value).toBe("hidden");
    await choose("mode_control", "change");
    expect(field("mode_control").value).toBe("change");
    expect(saved.everyday_excluded_hvac_modes).toEqual(exclusions);
    expect(find<HTMLInputElement>(root, 'input[name="everyday_hvac_mode"][value="cool"]').checked).toBe(false);
  });

  it("preserves policy steps on a legacy Show only card with the current mode excluded", async () => {
    const { tap, root, service, enterManual } = await mount("cool", {
      everyday_mode_control: "show", everyday_excluded_hvac_modes: { [zone]: ["cool"] },
    });
    expect(root.querySelector(modePicker)).toBeNull();
    await tap(down);
    expect(enterManual).toHaveBeenCalledOnce();
    expect(service).toHaveBeenCalledExactlyOnceWith("climate", "set_temperature", { entity_id: zone, temperature: 21.5 });
  });

  it.each(["controls", "indicator", "hidden"] as const)("keeps %s independent of temperature and mode changes", async display => {
    for (const permission of ["view", "temperature", "change"] as const) {
      const { root, service } = await mount("cool", {
        ...quick, everyday_mode_display: display, everyday_mode_control: permission,
        everyday_actions: [{ type: "pause" }, { type: "script", name: "Air Study", script }],
      });
      expect(find(root, ".setpoint").textContent).toContain("22");
      expect(!!root.querySelector(".thermostat-controls .mode")).toBe(display === "controls");
      expect(!!root.querySelector('.measurements ha-icon[icon="mdi:snowflake"]')).toBe(display === "indicator");
      expect(!!root.querySelector(modePicker)).toBe(display === "controls" && permission === "change");
      expect(!!root.querySelector('button.setpoint:enabled')).toBe(permission !== "view");
      if (permission !== "change") {
        expect(root.querySelector('.direct-command:enabled, [data-picker="commands"]')).toBeNull();
        expect(root.textContent).not.toContain("Air Study");
      }
      expect(service).not.toHaveBeenCalled();
    }
  });

  it.each([automatic, manual, {
    state: "paused", control_mode: "automatic", pause_count: 1, pause_ids: ["velair.card.everyday"],
  }, { state: "boost", control_mode: "automatic", until: "2026-03-16T09:00:00Z" }] satisfies ZoneRuntimeStatus[])(
    "keeps $state readings without actionable shortcuts in View only", async runtime => {
      const { root, service, enterManual } = await mount("heat", { ...quick, everyday_mode_control: "view" }, runtime);
      if (runtime.state !== "scheduled") expect(root.querySelector(".override")).not.toBeNull();
      expect(root.querySelector("button.override:enabled, .override-action:enabled, .direct-command:enabled, [data-picker=commands]")).toBeNull();
      for (const button of root.querySelectorAll<HTMLButtonElement>(".target-stepper button")) button.click();
      await tick(7000);
      expect(root.querySelector("dialog, .quick-boost")).toBeNull();
      expect(enterManual).not.toHaveBeenCalled();
      expect(service).not.toHaveBeenCalled();
    },
  );
});

describe("Temperature only", () => {
  it.each(["policy", "boost", "quick-boost"] as const)("explains both locked %s buttons while off", async behavior => {
    const { root, service, enterManual } = await mount("off", {
      ...quick, everyday_temperature_buttons: behavior, everyday_mode_control: "temperature", everyday_mode_display: "hidden",
    });
    for (const selector of [up, down]) {
      const step = find(root, selector);
      expect(step.getAttribute("aria-disabled")).toBe("true");
      step.click();
      expect(step.getAttribute("aria-expanded")).toBe("true");
      expect(root.getElementById(step.getAttribute("aria-controls")!)?.textContent).toMatch(/\boff\b/i);
    }
    await tick(7000);
    expect(root.querySelector("dialog, .quick-boost, button.setpoint:enabled")).toBeNull();
    expect(enterManual).not.toHaveBeenCalled();
    expect(service).not.toHaveBeenCalled();
  });

  it.each(["off", "cool"])("blocks Quick Boost when an unlisted room member changes to %s", async state => {
    const { tap, report, root, service } = await mount("heat", {
      ...quick, everyday_mode_control: "temperature", everyday_quick_boost: { apply_mode: "automatic" },
    }, automatic, true);
    await tap(up);
    expect(root.querySelector(".quick-boost")).not.toBeNull();
    await tick(5500);
    await report(state, second);
    await tick(2000);
    expect(service).not.toHaveBeenCalled();
    expect(find(root, up).getAttribute("aria-disabled")).toBe("true");
    await report("heat", second);
    expect(find(root, up).getAttribute("aria-disabled")).not.toBe("true");
  });

  it.each([
    ["heat", false, { temperature: 21.5 }],
    ["cool", true, { temperature: 21.5 }],
    ["heat_cool", true, { target_temp_low: 17.5, target_temp_high: 24 }],
  ] as const)("adjusts %s with Quick Boost (indefinite %s) in the running mode", async (mode, indefinite, target) => {
    const { tap, service } = await mount(mode, {
      ...quick, everyday_mode_control: "temperature", everyday_excluded_hvac_modes: { [zone]: [mode] },
    });
    await tap(down);
    if (indefinite) await tap(".quick-boost-infinity");
    await tap('.quick-boost button[type="submit"]');
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", indefinite ? "enter_manual_adjustment" : "boost", {
      entity_id: zone, hvac_mode: mode, ...target, expected_boost_start: "none", ...(!indefinite && { duration_minutes: 60 }),
    });
  });

  it.each(["off", "unavailable", "heat", "view"])("drops a pending ∞ change after switching to %s", async change => {
    const options: VelairCardConfig = {
      ...quick, everyday_mode_control: "temperature", everyday_quick_boost: { ...quick.everyday_quick_boost, apply_mode: "automatic" },
    };
    const { card, root, tap, report, service } = await mount("cool", options);
    await tap(up);
    await tap(".quick-boost-infinity");
    expect(root.querySelector(".quick-boost")).not.toBeNull();
    await tick(5800);
    if (change === "view") card.setConfig(config({ ...options, everyday_mode_control: "view" }));
    else await report(change);
    await tick(7500);
    expect(service).not.toHaveBeenCalled();
  });

  it.each(["off", "cool", "view"])("rechecks %s after waiting for Manual before a policy step", async change => {
    const { root, card, report, service, enterManual } = await mount("heat", { everyday_mode_control: "temperature" });
    let resume!: () => void;
    const waiting = new Promise<void>(resolve => { resume = resolve; });
    const reply = enterManual.getMockImplementation()!;
    enterManual.mockImplementationOnce(async () => { await waiting; return reply(); });
    find(root, up).click();
    expect(enterManual).toHaveBeenCalledOnce();
    if (change === "view") card.setConfig(config({ everyday_mode_control: "view" }));
    else await report(change);
    resume();
    await tick();
    expect(service).not.toHaveBeenCalled();
  });

  it("does not offer a mode switch in Open Boost and invalidates the proposal if the equipment turns off", async () => {
    const { tap, root, report, service } = await mount("cool", {
      everyday_mode_control: "temperature", everyday_temperature_buttons: "boost",
    });
    await tap(up);
    const dialog = find(root, 'dialog[data-page="boost"]');
    expect(dialog.querySelector(modePicker)).toBeNull();
    expect(find<HTMLButtonElement>(dialog, 'button[type="submit"]').disabled).toBe(false);
    await report("off");
    root.querySelector<HTMLButtonElement>('dialog button[type="submit"]')?.click();
    await tick();
    expect(service).not.toHaveBeenCalled();
  });
});
