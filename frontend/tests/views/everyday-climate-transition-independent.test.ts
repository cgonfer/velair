// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const climates = {
  "climate.study": { name: "Study", mode: "heat", current: 18.5, target: 22 },
  "climate.porch": { name: "Porch", mode: "cool", current: 27.5, target: 25 },
  "climate.attic": { name: "Attic", mode: "off", current: 30.5, target: 28 },
} as const;
const [study, porch, attic] = Object.keys(climates) as (keyof typeof climates)[];
const all = [study, porch, attic];
const config = { type: "custom:velair-card", view: "climate-everyday", entities: all } as const;
const transitionField = 'select[name="everyday_thermostat_transition"]';
const layoutField = 'select[name="everyday_thermostat_layout"]';
type CardView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function fixture(language = "en") {
  const states: Record<string, HassState> = Object.fromEntries(all.map(id => {
    const { name, mode, current, target } = climates[id];
    return [id, { state: mode, attributes: {
      friendly_name: name, hvac_modes: ["off", "heat", "cool"],
      hvac_action: { heat: "heating", cool: "cooling", off: "off" }[mode],
      temperature: target, current_temperature: current, supported_features: 1,
      min_temp: 8, max_temp: 32, target_temp_step: 0.5,
    } }];
  }));
  const manual: ZoneRuntimeStatus = {
    state: "paused", control_mode: "manual", manual_adjustment_allowed: false,
    pause_ids: ["velair.manual_adjustment"], pause_count: 1,
    manual_control: { active: true, source: "explicit", policy: "until_resumed" },
  };
  const schedule: ScheduleResponse = {
    configured_entities: all, configuration_revision: 1, global: { mode: "auto" },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: all },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: Object.fromEntries(all.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(all.map(id => [id, manual])),
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const hass = {
    states, callService, language, locale: { language, time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: vi.fn(async () => schedule),
      subscribeMessage: async (listener: (value: unknown) => void, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      },
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, callService };
}

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, `missing ${selector}`).not.toBeNull();
  return element!;
}

async function mountCard(hass: HomeAssistant, options: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ ...config, ...options });
  card.hass = hass;
  document.body.append(card);
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector("velair-everyday-climate")).toBeTruthy());
  const view = find<CardView>(card.shadowRoot!, "velair-everyday-climate");
  const settle = async () => {
    await card.updateComplete;
    await view.updateComplete;
  };
  await settle();
  Object.defineProperty(find(view.shadowRoot, ".thermostat-viewport"), "clientWidth", { value: 320 });
  return { card, view, root: view.shadowRoot, settle };
}

async function mountEditor(hass: HomeAssistant, options: Partial<VelairCardConfig>) {
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  let saved: VelairCardConfig = { ...config, ...options };
  editor.setConfig(saved);
  editor.hass = hass;
  editor.addEventListener("config-changed", (event) => {
    saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
  });
  document.body.append(editor);
  await vi.waitFor(() => expect(editor.shadowRoot?.querySelectorAll(".zone-row")).toHaveLength(all.length));
  return { editor, root: editor.shadowRoot!, get saved() { return saved; } };
}

function selected(root: ShadowRoot, id: keyof typeof climates) {
  expect(find(root, '.thermostat-tabs [aria-pressed="true"]').getAttribute("data-thermostat")).toBe(id);
  expect(find(root, ".everyday").getAttribute("aria-label")).toBe(climates[id].name);
  expect(find(root, '.measurement[data-kind="temperature"]').textContent).toContain(String(climates[id].current));
}

function choose(root: ShadowRoot, id: keyof typeof climates) {
  find<HTMLButtonElement>(root, `button[data-thermostat="${id}"]`).click();
}

function swipe(target: HTMLElement, endX: number, endY = 103, pointerType = "touch") {
  for (const [type, clientX, clientY, buttons] of [
    ["pointerdown", 160, 100, 1], ["pointermove", endX, endY, 1], ["pointerup", endX, endY, 0],
  ] as const) {
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, composed: true, cancelable: true, pointerId: 5, pointerType, isPrimary: true,
      clientX, clientY, button: type === "pointermove" ? -1 : 0, buttons,
    }));
  }
}

const animateDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");

function recordMotion(reduced = false) {
  const preference = new EventTarget();
  Object.defineProperties(preference, {
    matches: { get: () => reduced },
    media: { value: "(prefers-reduced-motion: reduce)" },
  });
  vi.stubGlobal("matchMedia", () => preference);
  const calls: {
    target: HTMLElement;
    transform?: string;
    duration?: number | string;
    cancel: ReturnType<typeof vi.fn>;
  }[] = [];
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value(this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions | number) {
      const cancel = vi.fn();
      calls.push({
        target: this, transform: keyframes[0].transform ?? keyframes[0].translate,
        duration: typeof options === "number" ? options : options.duration, cancel,
      });
      return { cancel, finished: new Promise(() => {}) };
    },
  });
  return {
    get calls() { return calls.filter(({ target }) => target.matches(".thermostat")); },
    get details() { return calls.filter(({ target }) => !target.matches(".thermostat")); },
    expectLatest(body: HTMLElement, offset: number, duration: number) {
      const motion = calls.at(-1);
      expect(motion?.target).toBe(body);
      expect(motion?.duration).toBe(duration);
      expect(Number(motion?.transform?.match(/(-?\d+)px/)?.[1])).toBe(offset);
    },
    setReduced(value: boolean) {
      reduced = value;
      preference.dispatchEvent(Object.assign(new Event("change"), { matches: value }));
    },
  };
}

afterEach(() => {
  document.body.replaceChildren();
  if (animateDescriptor) Object.defineProperty(HTMLElement.prototype, "animate", animateDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.unstubAllGlobals();
});

describe("Everyday thermostat transition acceptance", () => {
  it.each([
    { layout: "wrap", value: undefined, distance: 320, duration: 220 },
    { layout: "scroll", value: "cross-slide", distance: 28, duration: 190 },
    { layout: "wrap", value: "subtle", distance: 320, duration: 220 },
    { layout: "scroll", value: "visible", distance: 320, duration: 220 },
  ] as const)("shows updated data by name in $layout layout with $value motion", async ({ layout, value, distance, duration }) => {
    const { hass, callService } = fixture();
    const motion = recordMotion();
    const transition = value as VelairCardConfig["everyday_thermostat_transition"];
    const ui = await mountCard(hass, {
      everyday_thermostat_layout: layout, ...(value === undefined ? {} : { everyday_thermostat_transition: transition }),
    });
    const nav = find(ui.root, "nav");
    const timeline = find(ui.root, ".timeline");
    selected(ui.root, study);
    expect(motion.calls).toHaveLength(0);

    choose(ui.root, porch);
    await ui.settle();
    selected(ui.root, porch);
    expect(find(ui.root, ".setpoint").textContent).toContain("25");
    expect(motion.calls).toHaveLength(2);
    expect(motion.details.map(({ target }) => target)).toEqual([
      find(ui.root, ".overview-timeline-track"), find(ui.root, ".next"),
    ]);
    motion.expectLatest(find(ui.root, ".thermostat"), distance, duration);
    expect(find(ui.root, "nav")).toBe(nav);
    expect(find(ui.root, ".timeline")).toBe(timeline);

    choose(ui.root, attic);
    await ui.settle();
    selected(ui.root, attic);
    expect(find(ui.root, ".setpoint").textContent).not.toContain(String(climates[attic].target));
    expect(motion.calls).toHaveLength(4);
    expect(motion.calls[0].cancel).toHaveBeenCalledOnce();
    motion.expectLatest(find(ui.root, ".thermostat"), distance, duration);

    choose(ui.root, porch);
    await ui.settle();
    selected(ui.root, porch);
    expect(motion.calls).toHaveLength(6);
    expect(motion.calls[3].cancel).toHaveBeenCalledOnce();
    motion.expectLatest(find(ui.root, ".thermostat"), -distance, duration);

    choose(ui.root, porch);
    await ui.settle();
    expect(motion.calls).toHaveLength(6);
    expect(motion.calls[5].cancel).not.toHaveBeenCalled();
    const porchState = hass.states[porch];
    ui.card.hass = { ...hass, states: { ...hass.states, [porch]: {
      ...porchState, attributes: { ...porchState.attributes, current_temperature: 26.5 },
    } } };
    await ui.settle();
    expect(find(ui.root, '.measurement[data-kind="temperature"]').textContent).toContain("26.5");
    expect(motion.calls).toHaveLength(6);
    expect(callService).not.toHaveBeenCalled();
  });

  it.each(["ltr", "rtl"] as const)("uses physical direction for name selection, touch, and mouse in %s", async direction => {
    const { hass, callService } = fixture();
    const motion = recordMotion();
    const ui = await mountCard(hass, { everyday_thermostat_transition: "cross-slide", everyday_thermostat_layout: "wrap" });
    ui.view.style.direction = direction;
    const offset = direction === "rtl" ? -28 : 28;
    const towardLater = direction === "rtl" ? 280 : 40;

    choose(ui.root, porch);
    await ui.settle();
    motion.expectLatest(find(ui.root, ".thermostat"), offset, 190);
    selected(ui.root, porch);

    swipe(find(ui.root, ".measurements"), towardLater);
    await ui.settle();
    selected(ui.root, attic);
    expect(motion.calls).toHaveLength(4);
    motion.expectLatest(find(ui.root, ".thermostat"), offset, 190);

    swipe(find(ui.root, ".measurements"), towardLater);
    swipe(find(ui.root, ".measurements"), 165, 230);
    await ui.settle();
    selected(ui.root, attic);
    expect(motion.calls).toHaveLength(4);

    swipe(find(ui.root, ".measurements"), 320 - towardLater, 102, "mouse");
    await ui.settle();
    selected(ui.root, porch);
    expect(motion.calls).toHaveLength(6);
    motion.expectLatest(find(ui.root, ".thermostat"), -offset, 190);
    find<HTMLButtonElement>(ui.root, 'button[aria-label="Increase target temperature"]').click();
    expect(callService).toHaveBeenCalledExactlyOnceWith("climate", "set_temperature", { entity_id: porch, temperature: 25.5 });
  });

  it.each([
    { value: "instant", reduced: false }, { value: "cross-slide", reduced: true },
  ] as const)("switches by name and swipe without motion for $value with reduced motion $reduced", async ({ value, reduced }) => {
    const { hass } = fixture();
    const motion = recordMotion(reduced);
    const ui = await mountCard(hass, { everyday_thermostat_transition: value });
    choose(ui.root, porch);
    await ui.settle();
    selected(ui.root, porch);
    swipe(find(ui.root, ".measurements"), 40);
    await ui.settle();
    selected(ui.root, attic);
    expect(motion.calls).toHaveLength(0);
    expect(motion.details).toHaveLength(0);
  });

  it("stops a running transition when the motion preference changes and resumes only on later navigation", async () => {
    const { hass } = fixture();
    const motion = recordMotion();
    const ui = await mountCard(hass, { everyday_thermostat_transition: "cross-slide", everyday_thermostat_layout: "wrap" });
    choose(ui.root, porch);
    await ui.settle();
    expect(motion.calls).toHaveLength(2);

    motion.setReduced(true);
    expect(motion.details.every(({ cancel }) => cancel.mock.calls.length === 1)).toBe(true);
    selected(ui.root, porch);
    expect(motion.calls[0].cancel).toHaveBeenCalledOnce();
    choose(ui.root, study);
    await ui.settle();
    selected(ui.root, study);
    expect(motion.calls).toHaveLength(2);

    motion.setReduced(false);
    await ui.settle();
    expect(motion.calls).toHaveLength(2);
    choose(ui.root, porch);
    await ui.settle();
    motion.expectLatest(find(ui.root, ".thermostat"), 28, 190);
    expect(motion.calls).toHaveLength(4);
  });

  it("edits one card independently and preserves its hidden transition when the selected list shrinks", async () => {
    const { hass } = fixture("es");
    const otherFields = {
      everyday_thermostat_layout: "wrap", everyday_thermostat_names: { [study]: "Office" },
      everyday_show_humidity: false, climate_show_timeline: false,
    } as const;
    const first = await mountEditor(hass, {
      ...otherFields, entities: [study, "climate.unknown", study], everyday_thermostat_transition: "instant",
    });
    const second = await mountEditor(hass, {
      everyday_thermostat_transition: "unsupported" as VelairCardConfig["everyday_thermostat_transition"],
    });
    expect(first.root.querySelector(transitionField)).toBeNull();
    expect(first.root.querySelector(layoutField)).toBeNull();
    const checkbox = (name: string) => {
      const row = [...first.root.querySelectorAll(".zone-row")].find(item => item.textContent?.includes(name));
      expect(row, name).toBeDefined();
      return find<HTMLInputElement>(row!, 'input[type="checkbox"]');
    };
    checkbox("Porch").click();
    await first.editor.updateComplete;
    const mode = find<HTMLSelectElement>(first.root, transitionField);
    expect(mode.value).toBe("instant");
    expect([...mode.options].map(option => option.value)).toEqual(["continuous", "cross-slide", "scale", "instant"]);
    expect([...mode.options].map(option => option.label)).toEqual([
      "Arrastre continuo", "Deslizamiento cruzado", "Escala suave", "Sin animación",
    ]);
    expect(find(first.root, layoutField).closest("label")?.textContent).toContain("Distribución de la lista de termostatos");

    mode.value = "cross-slide";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
    await first.editor.updateComplete;
    expect(first.saved).toMatchObject({ ...otherFields, everyday_thermostat_transition: "cross-slide" });
    expect(find<HTMLSelectElement>(second.root, transitionField).value).toBe("continuous");

    checkbox("Porch").click();
    await first.editor.updateComplete;
    expect(first.root.querySelector(transitionField)).toBeNull();
    expect(first.root.querySelector(layoutField)).toBeNull();
    expect(first.saved).toMatchObject({ ...otherFields, everyday_thermostat_transition: "cross-slide" });

    checkbox("Porch").click();
    await first.editor.updateComplete;
    expect(find<HTMLSelectElement>(first.root, transitionField).value).toBe("cross-slide");
    const updatedMode = find<HTMLSelectElement>(first.root, transitionField);
    updatedMode.value = "continuous";
    updatedMode.dispatchEvent(new Event("change", { bubbles: true }));
    await first.editor.updateComplete;
    first.editor.setConfig(first.saved);
    await first.editor.updateComplete;
    expect(find<HTMLSelectElement>(first.root, transitionField).value).toBe("continuous");
    expect(first.saved.everyday_thermostat_transition).toBeUndefined();
    expect(first.saved).toMatchObject(otherFields);
  });
});
