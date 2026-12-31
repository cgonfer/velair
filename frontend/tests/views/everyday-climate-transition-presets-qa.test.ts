// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const thermostats = [
  { id: "climate.study", name: "Study", mode: "heat", action: "heating", target: 20 },
  { id: "climate.sunroom", name: "Sunroom", mode: "cool", action: "cooling", target: 25 },
  { id: "climate.den", name: "Den", mode: "off", action: "off", target: 22 },
] as const;
const ids = thermostats.map(({ id }) => id);
const [study, sunroom, den] = thermostats;
const presetField = 'select[name="everyday_thermostat_transition"]';
const selectedTab = '.thermostat-tabs button[aria-pressed="true"]';
const increaseButton = 'button[aria-label="Increase target temperature"]';
const preview = '.thermostat-preview[inert][aria-hidden="true"]';
const width = 400;
type CardView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

const motionMedia = new EventTarget();
let reducedMotion = false;
Object.defineProperty(motionMedia, "matches", { get: () => reducedMotion });

function fixture(language = "en") {
  const manual: ZoneRuntimeStatus = {
    state: "paused", control_mode: "manual", manual_adjustment_allowed: false,
    pause_ids: ["velair.manual_adjustment"], pause_count: 1,
    manual_control: { active: true, source: "explicit", policy: "until_resumed" },
  };
  const schedule: ScheduleResponse = {
    configured_entities: ids, configuration_revision: 1, global: { mode: "auto" },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: ids },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: Object.fromEntries(ids.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(ids.map(id => [id, manual])),
  };
  const callService = vi.fn(async () => undefined);
  const hass = {
    states: Object.fromEntries(thermostats.map(({ id, name, mode, action, target }) => [id, {
      state: mode,
      attributes: {
        friendly_name: name, hvac_action: action, temperature: target, current_temperature: 23,
        hvac_modes: ["off", "heat", "cool"], supported_features: 1,
        min_temp: 8, max_temp: 32, target_temp_step: 0.5,
      },
    }])),
    callService, language, locale: { language, time_format: "24" },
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

function get<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, `missing ${selector}`).not.toBeNull();
  return element!;
}

function config(value?: string, layout = "wrap"): VelairCardConfig {
  return {
    type: "custom:velair-card", view: "climate-everyday", entities: ids,
    everyday_thermostat_layout: layout as VelairCardConfig["everyday_thermostat_layout"],
    ...(value ? { everyday_thermostat_transition: value as VelairCardConfig["everyday_thermostat_transition"] } : {}),
  };
}

async function mount(value?: string, layout?: string) {
  const { hass, callService } = fixture();
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config(value, layout));
  card.hass = hass;
  document.body.append(card);
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector("velair-everyday-climate")).toBeTruthy());
  const view = get<CardView>(card.shadowRoot!, "velair-everyday-climate");
  const root = view.shadowRoot;
  const update = async () => {
    await card.updateComplete;
    await view.updateComplete;
  };
  await update();
  return { card, view, root, hass, callService, update };
}

function expectSelection(root: ShadowRoot, thermostat: typeof thermostats[number]) {
  expect(get(root, selectedTab).getAttribute("data-thermostat")).toBe(thermostat.id);
  expect(get(root, "section.everyday").getAttribute("aria-label")).toBe(thermostat.name);
  expect(root.querySelectorAll(selectedTab)).toHaveLength(1);
}

function choose(root: ShadowRoot, thermostat: typeof thermostats[number]) {
  get<HTMLButtonElement>(root, `[data-thermostat="${thermostat.id}"]`).click();
}

function pointer(target: Element, type: string, deltaX = 0, deltaY = 0, pointerType = "touch") {
  return target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType, isPrimary: true,
    clientX: 180 + deltaX, clientY: 105 + deltaY,
    button: type === "pointermove" ? -1 : 0,
    buttons: type === "pointerdown" || type === "pointermove" ? 1 : 0,
  }));
}

function setViewportWidth(root: ShadowRoot) {
  Object.defineProperty(get(root, ".thermostat-viewport"), "clientWidth", { value: width });
}

function recordMotion() {
  vi.stubGlobal("matchMedia", () => motionMedia);
  const motions: {
    target: HTMLElement;
    frames: Keyframe[];
    effect: KeyframeAnimationOptions;
    cancel: ReturnType<typeof vi.fn>;
    finish: () => void;
  }[] = [];
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value(this: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions | number) {
      let finish!: () => void;
      const finished = new Promise<void>(resolve => { finish = resolve; });
      const cancel = vi.fn();
      motions.push({ target: this, frames, effect: typeof options === "number" ? { duration: options } : options, cancel, finish });
      return { cancel, finished };
    },
  });
  return motions;
}

function setMotionPreference(matches: boolean) {
  reducedMotion = matches;
  motionMedia.dispatchEvent(Object.assign(new Event("change"), { matches }));
}

const animateDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");
afterEach(() => {
  document.body.replaceChildren();
  reducedMotion = false;
  if (animateDescriptor) Object.defineProperty(HTMLElement.prototype, "animate", animateDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Everyday thermostat movement presets", () => {
  it.each([["wrap", undefined], ["scroll", "subtle"], ["wrap", "visible"], ["scroll", "instant"]] as const)(
    "shows the new choices with %s and saved setting %s", async (layout, value) => {
      const editor = document.createElement("velair-card-editor") as VelairCardEditor;
      let saved = config(value, layout);
      editor.setConfig(saved);
      editor.hass = fixture("es").hass;
      editor.addEventListener("config-changed", (event) => {
        saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
      });
      document.body.append(editor);
      await vi.waitFor(() => expect(editor.shadowRoot?.querySelector(presetField)).not.toBeNull());
      const select = get<HTMLSelectElement>(editor.shadowRoot!, presetField);
      const available = [...select.options];
      expect(available.map(({ label }) => label)).toEqual(["Arrastre continuo", "Deslizamiento cruzado", "Escala suave", "Sin animación"]);
      expect(select.value).toBe(value === "instant" ? "instant" : "continuous");

      select.selectedIndex = value === "instant" ? 0 : 3;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
      expect(saved.everyday_thermostat_transition).toBe(value === "instant" ? undefined : "instant");
      editor.setConfig(saved);
      await editor.updateComplete;
      expect(select.value).toBe(value === "instant" ? "continuous" : "instant");

      editor.setConfig({ ...saved, entities: [study.id] });
      await editor.updateComplete;
      expect(editor.shadowRoot?.querySelector(presetField)).toBeNull();
    },
  );

  it.each(["touch", "mouse"])("keeps selection during a %s drag and commits at exactly 24%", async (kind) => {
    const motion = recordMotion();
    const ui = await mount();
    const root = ui.root;
    setViewportWidth(root);
    const target = () => get(root, '.measurements');

    pointer(target(), "pointerdown", 0, 0, kind);
    pointer(target(), "pointermove", -95.9, 0, kind);
    await ui.update();
    expect(motion).toHaveLength(0);
    expectSelection(root, study);
    expect(get(root, preview).querySelector(".setpoint")?.textContent).toContain("25");
    expect(get(root, ".thermostat-viewport").style.getPropertyValue("--thermostat-offset")).toBe("-95.9px");
    pointer(target(), "pointerup", -95.9, 0, kind);
    await ui.update();
    expectSelection(root, study);
    expect(motion.map(({ effect }) => ({ duration: effect.duration, easing: effect.easing }))).toEqual([
      { duration: 220, easing: "cubic-bezier(.2,.7,.25,1)" },
      { duration: 220, easing: "cubic-bezier(.2,.7,.25,1)" },
    ]);

    motion.forEach(({ finish }) => finish());
    await ui.update();
    pointer(target(), "pointerdown", 0, 0, kind);
    pointer(target(), "pointermove", -96, 0, kind);
    await ui.update();
    expectSelection(root, study);
    pointer(target(), "pointerup", -96, 0, kind);
    await ui.update();
    expectSelection(root, sunroom);
    expect(ui.callService).not.toHaveBeenCalled();
    motion.forEach(({ finish }) => finish());
    await ui.update();
    await vi.waitFor(() => expect(root.querySelector(preview)).toBeNull());
    const controls = [...root.querySelectorAll<HTMLButtonElement>(increaseButton)].filter(button => !button.closest("[inert]"));
    expect(controls).toHaveLength(1);
    controls[0].click();
    expect(ui.callService).toHaveBeenCalledExactlyOnceWith("climate", "set_temperature", { entity_id: sunroom.id, temperature: 25.5 });
  });

  it("keeps selection on cancellation, boundary motion and vertical touch", async () => {
    const motion = recordMotion();
    const ui = await mount();
    setViewportWidth(ui.root);
    const target = () => get(ui.root, '.measurements');
    for (const [endX, endY, finish] of [[-160, 0, "pointercancel"], [160, 0, "pointerup"], [20, 170, "pointerup"]] as const) {
      pointer(target(), "pointerdown");
      pointer(target(), "pointermove", endX, endY);
      await ui.update();
      expect(pointer(target(), finish, endX, endY)).toBe(true);
      await ui.update();
      expectSelection(ui.root, study);
      motion.forEach(({ finish: settle }) => settle());
      await ui.update();
      await vi.waitFor(() => expect(ui.root.querySelector(preview)).toBeNull());
      expect(ui.root.querySelector("[data-thermostat-motion]")).toBeNull();
    }
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("clears both running panels on a preset change and ignores stale animation completion", async () => {
    const motion = recordMotion();
    const ui = await mount("cross-slide", "scroll");
    choose(ui.root, sunroom);
    await ui.update();
    expectSelection(ui.root, sunroom);
    expect(ui.root.querySelector(preview)).not.toBeNull();
    expect(motion).toHaveLength(4);

    ui.card.setConfig(config("instant", "scroll"));
    await ui.update();
    expectSelection(ui.root, sunroom);
    expect(ui.root.querySelector(preview)).toBeNull();
    expect(ui.root.querySelector("[data-thermostat-motion]")).toBeNull();
    expect(motion.every(({ cancel }) => cancel.mock.calls.length === 1)).toBe(true);

    choose(ui.root, study);
    motion.forEach(({ finish }) => finish());
    await ui.update();
    expectSelection(ui.root, study);
    expect(motion).toHaveLength(4);
    const interactive = [...ui.root.querySelectorAll(increaseButton)].filter(button => !button.closest("[inert]"));
    expect(interactive).toHaveLength(1);
  });

  it.each(["continuous", "cross-slide", "scale"])("fades only the new schedule and event once for %s", async effect => {
    const motion = recordMotion();
    const ui = await mount(effect);
    choose(ui.root, sunroom);
    await ui.update();
    const details = motion.filter(({ target }) => !target.matches(".thermostat"));
    expect(details.map(({ target }) => target)).toEqual([
      get(ui.root, ".overview-timeline-track"), get(ui.root, ".next"),
    ]);
    for (const { frames, effect } of details) {
      expect(frames).toEqual([{ opacity: .65 }, { opacity: 1 }]);
      expect(effect).toMatchObject({ duration: 160, easing: "ease-out" });
    }
    const count = motion.length;
    ui.card.hass = { ...ui.hass };
    await ui.update();
    expect(motion).toHaveLength(count);
    choose(ui.root, study);
    await ui.update();
    expect(details.every(({ cancel }) => cancel.mock.calls.length === 1)).toBe(true);
    expectSelection(ui.root, study);
    expect(ui.callService).not.toHaveBeenCalled();
  });

  it("keeps load, a live refresh and reduced-motion name or swipe selection free from motion", async () => {
    const motion = recordMotion();
    const ui = await mount();
    setViewportWidth(ui.root);
    expectSelection(ui.root, study);
    expect(motion).toHaveLength(0);
    setMotionPreference(true);
    choose(ui.root, den);
    await ui.update();
    expectSelection(ui.root, den);
    expect(ui.root.querySelector(preview)).toBeNull();
    const target = get(ui.root, '.measurements');
    pointer(target, "pointerdown");
    pointer(target, "pointermove", 155);
    await ui.update();
    expectSelection(ui.root, den);
    pointer(target, "pointerup", 155);
    await ui.update();
    expectSelection(ui.root, sunroom);
    setMotionPreference(false);
    const old = ui.hass.states[sunroom.id];
    ui.card.hass = { ...ui.hass, states: { ...ui.hass.states, [sunroom.id]: {
      ...old, attributes: { ...old.attributes, current_temperature: 26.5 },
    } } };
    await ui.update();
    expectSelection(ui.root, sunroom);
    expect(get(ui.root, '.measurement[data-kind="temperature"]').textContent).toContain("26.5");
    expect(motion).toHaveLength(0);
  });
});
