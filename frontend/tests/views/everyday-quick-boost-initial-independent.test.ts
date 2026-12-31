// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const entity = "climate.lounge";
const limits = { min_minutes: 5, max_minutes: 125, step_minutes: 15 };
const base: VelairCardConfig & { type: string } = {
  type: "custom:velair-card", view: "climate-everyday", selected_entity: entity,
  everyday_temperature_buttons: "quick-boost", everyday_show_humidity: false,
  everyday_quick_boost: limits,
};
const up = 'button[aria-label^="Increase target temperature"]';
const down = 'button[aria-label^="Decrease target temperature"]';

function fixture(mode: "heat" | "cool" = "heat") {
  const schedule: ScheduleResponse = {
    configured_entities: [entity], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [entity] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [entity]: { enabled: true, schedule: {} } },
    zone_runtime: { [entity]: {
      state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
      target_action: "set_temperature", target_temperature: 22,
    } },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const hass: HomeAssistant = {
    language: "en", locale: { language: "en", time_format: "24" }, callService,
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    states: { [entity]: { state: mode, attributes: {
      friendly_name: "Lounge", hvac_modes: ["off", mode], hvac_action: "idle", supported_features: 1,
      temperature: 22, current_temperature: 21, min_temp: 8, max_temp: 32, target_temp_step: 0.5,
    } } },
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
  };
  return { hass, callService };
}

function get<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const item = root.querySelector<T>(selector);
  if (!item) throw new Error(`Missing ${selector}`);
  return item;
}

function write(control: HTMLInputElement | HTMLSelectElement, value: string) {
  control.focus();
  control.value = value;
  control.dispatchEvent(new Event("input", { bubbles: true }));
  control.dispatchEvent(new Event("change", { bubbles: true }));
}

async function openEditor(hass: HomeAssistant, config: VelairCardConfig) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  editor.setConfig(config);
  editor.hass = hass;
  document.body.append(editor);
  await editor.updateComplete;
  const root = editor.shadowRoot!;
  get(root, '[data-everyday-section="controls"] summary').click();
  await editor.updateComplete;
  const changes: VelairCardConfig[] = [];
  editor.addEventListener("config-changed", event => changes.push((event as CustomEvent).detail.config));
  const field = (name: string) => get<HTMLInputElement>(root, `input[name="${name}"]`);
  const duration = () => [field("initial_hours").value, field("initial_minutes").value];
  async function edit(hours: string, minutes: string) {
    write(field("initial_hours"), hours);
    await editor.updateComplete;
    write(field("initial_minutes"), minutes);
    await editor.updateComplete;
    field("initial_minutes").blur();
    await editor.updateComplete;
  }
  return { editor, root, changes, field, duration, edit };
}

async function mount(hass: HomeAssistant, config: VelairCardConfig) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector("velair-everyday-climate")).toBeTruthy());
  const view = get<HTMLElement & { updateComplete: Promise<boolean> }>(card.shadowRoot!, "velair-everyday-climate");
  await view.updateComplete;
  const root = view.shadowRoot!;
  const field = (unit: string) => get<HTMLInputElement>(root, `input[name="quick-boost-${unit}"]`);
  const duration = () => [field("hours").value, field("minutes").value];
  async function click(selector: string) {
    get(root, selector).click();
    await view.updateComplete;
  }
  return { root, field, duration, click };
}

afterEach(() => document.body.replaceChildren());

describe("Quick Boost initial duration on a Lovelace card", () => {
  it("round-trips an exact time and keeps two cards on the same thermostat independent", async () => {
    const { hass, callService } = fixture();
    const first = await openEditor(hass, { ...base, everyday_temperature_buttons: "boost" });
    expect(first.root.querySelector('input[name="initial_hours"]')).toBeNull();
    write(get<HTMLSelectElement>(first.root, 'select[name="everyday_temperature_buttons"]'), "quick-boost");
    await first.editor.updateComplete;
    expect(first.duration()).toEqual(["1", "00"]);
    await first.edit("1", "17");
    const saved = first.changes.at(-1)!;
    expect(saved).toMatchObject({ ...base, everyday_quick_boost: { ...limits, initial_minutes: 77 } });
    expect((await openEditor(hass, saved)).duration()).toEqual(["1", "17"]);

    const second = await openEditor(hass, base);
    await second.edit("0", "31");
    expect(second.changes.at(-1)?.everyday_quick_boost?.initial_minutes).toBe(31);
    const a = await mount(hass, saved);
    const b = await mount(hass, second.changes.at(-1)!);
    await a.click(up);
    await b.click(down);
    expect(a.duration()).toEqual(["1", "17"]);
    expect(b.duration()).toEqual(["0", "31"]);
    expect(callService).not.toHaveBeenCalled();
    await b.click('.quick-boost button[type="submit"]');
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: entity, hvac_mode: "heat", temperature: 21.5, duration_minutes: 31,
    });
  });

  it("keeps live cooling edits through target changes and resets after both Discard and Apply", async () => {
    const { hass, callService } = fixture("cool");
    const card = await mount(hass, { ...base, everyday_quick_boost: { ...limits, initial_minutes: 77 } });
    await card.click(down);
    expect(card.duration()).toEqual(["1", "17"]);
    expect(get(card.root, '.quick-boost input[type="range"]').getAttribute("aria-valuetext")).toBe("1 h 17 min");
    write(card.field("minutes"), "42");
    await card.click(up);
    await card.click(down);
    expect(card.duration()).toEqual(["1", "42"]);
    await card.click('.quick-boost button[type="button"]');
    await card.click(down);
    expect(card.duration()).toEqual(["1", "17"]);
    write(card.field("minutes"), "3");
    await card.click(down);
    expect(callService).not.toHaveBeenCalled();
    await card.click('.quick-boost button[type="submit"]');
    await vi.waitFor(() => expect(card.root.querySelector(".quick-boost")).toBeNull());
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: entity, hvac_mode: "cool", temperature: 21, duration_minutes: 63,
    });
    await card.click(up);
    expect(card.duration()).toEqual(["1", "17"]);
  });

  it("restores invalid or zero editor entries without replacing the saved duration", async () => {
    const { hass } = fixture();
    const editor = await openEditor(hass, { ...base, everyday_quick_boost: { ...limits, initial_minutes: 31 } });
    for (const invalid of ["0", "", "60", "1.5"]) {
      const minutes = editor.field("initial_minutes");
      write(minutes, invalid);
      minutes.blur();
      await editor.editor.updateComplete;
      expect(editor.duration()).toEqual(["0", "31"]);
    }
    expect(editor.changes).toHaveLength(0);
  });

  it("keeps a temporary zero when WebKit fires change after clearing focus within the group", async () => {
    const { hass } = fixture();
    const { editor, changes, field, duration } = await openEditor(hass, base);
    const hours = field("initial_hours");
    const minutes = field("initial_minutes");
    hours.value = "0";
    hours.dispatchEvent(new Event("change", { bubbles: true }));
    hours.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: minutes }));
    expect(duration()).toEqual(["0", "00"]);
    expect(changes).toHaveLength(0);
    write(minutes, "45");
    minutes.blur();
    await editor.updateComplete;
    expect(changes.map(config => config.everyday_quick_boost?.initial_minutes)).toEqual([45]);
  });

  it("allows a temporary zero while advancing to minutes with Enter and commits on leaving the group", async () => {
    const { hass } = fixture();
    const { editor, root, changes, field, duration } = await openEditor(hass, base);
    const hours = field("initial_hours");
    const minutes = field("initial_minutes");
    const group = hours.closest('[role="group"]')!;
    expect(root.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Initial duration");
    expect(group.contains(minutes)).toBe(true);
    expect(root.querySelector(".everyday-quick-boost-settings input[type=range]")).toBeNull();
    const enter = (input: HTMLInputElement) =>
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true }));
    write(hours, "");
    enter(hours);
    await editor.updateComplete;
    expect(root.activeElement).toBe(minutes);
    expect(changes).toHaveLength(0);
    write(minutes, "29");
    enter(minutes);
    await editor.updateComplete;
    expect(root.activeElement).not.toBe(minutes);
    expect(duration()).toEqual(["0", "29"]);
    expect(changes.map(config => config.everyday_quick_boost?.initial_minutes)).toEqual([29]);
  });

  it("keeps the saved value in bounds as limits change, independent of slider step", async () => {
    const { hass } = fixture();
    const { editor, changes, field, duration } = await openEditor(hass, {
      ...base, everyday_quick_boost: { ...limits, initial_minutes: 77 },
    });
    for (const [name, value, expected] of [
      ["step_minutes", "30", 77], ["max_minutes", "63", 63], ["max_minutes", "125", 63], ["min_minutes", "71", 71],
    ] as const) {
      write(field(name), value);
      await editor.updateComplete;
      expect(changes.at(-1)?.everyday_quick_boost).toMatchObject({ [name]: Number(value), initial_minutes: expected });
    }
    expect(duration()).toEqual(["1", "11"]);
  });

  it.each([
    [0, 125, 1, "0", "01"],
    [0, 125, 0, "1", "00"],
    [0, 125, 10.5, "1", "00"],
    [5, 44, undefined, "0", "44"],
    [71, 155, undefined, "1", "11"],
    [5, 125, 3, "0", "05"],
    [5, 125, 150, "2", "05"],
    [37, 37, 77, "0", "37"],
    [0, 5, 2, "0", "02"],
    [0, 45, 7, "0", "07"],
    [0, 0, 77, "0", "00"],
  ] as const)("shows consistent editor and card durations for %i–%i with initial %s", async (min, max, initial, hours, minutes) => {
    const { hass, callService } = fixture();
    const config = { ...base, everyday_quick_boost: {
      min_minutes: min, max_minutes: max, step_minutes: 15, initial_minutes: initial,
    } };
    const editor = await openEditor(hass, config);
    expect(editor.duration()).toEqual([hours, minutes]);
    expect(editor.field("initial_hours").disabled).toBe(min === max);
    expect(editor.field("initial_minutes").disabled).toBe(min === max);
    const card = await mount(hass, config);
    await card.click(up);
    expect(card.duration()).toEqual([hours, minutes]);
    expect(get<HTMLButtonElement>(card.root, '.quick-boost button[type="submit"]').disabled).toBe(max === 0);
    expect(callService).not.toHaveBeenCalled();
  });
});
