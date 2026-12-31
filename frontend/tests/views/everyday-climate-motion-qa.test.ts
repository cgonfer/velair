// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const entityId = "climate.qa_thermostat";
const everyday = { type: "custom:velair-card", view: "climate-everyday" } as const;
const automatic: ZoneRuntimeStatus = {
  state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
  target_action: "set_temperature", target_temperature: 22,
};

function climateFixture() {
  let schedule = {
    configured_entities: [entityId], configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running",
    next_event: null, next_events: [], active_overrides: {},
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    settings: { first_weekday: "monday", zone_order: [entityId] },
    zones: { [entityId]: { enabled: true, schedule: {}, external_change_policy: { action: "keep_automatic" } } },
    zone_runtime: { [entityId]: automatic },
  } as unknown as ScheduleResponse;
  type Listener = (message: { loaded: boolean; schedule: ScheduleResponse }) => void;
  const listeners = new Set<Listener>();
  const connection = {
    sendMessagePromise: vi.fn(async () => schedule),
    subscribeMessage: vi.fn(async (listener: Listener, message: { type: string }) => {
      if (message.type === "velair/subscribe_updates") {
        listeners.add(listener);
        listener({ loaded: true, schedule });
      }
      return () => listeners.delete(listener);
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const callService = vi.fn(async () => undefined);
  return {
    callService,
    hass(state: string, activity?: string, language = "en") {
      return {
        callService, connection, language, locale: { language, time_format: "24" },
        config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
        states: {
          [entityId]: {
            state,
            attributes: {
              friendly_name: "QA thermostat", temperature: 22, current_temperature: 20,
              hvac_action: activity, hvac_modes: ["off", "heat", "cool", "heat_cool"],
              supported_features: 1, min_temp: 8, max_temp: 32, target_temp_step: 0.5,
            },
          },
        },
      } as unknown as HomeAssistant;
    },
    runtime(status: Partial<ZoneRuntimeStatus>) {
      schedule = {
        ...schedule, configuration_revision: (schedule.configuration_revision ?? 0) + 1,
        zone_runtime: { [entityId]: { ...automatic, ...status } },
      };
      for (const listener of listeners) listener({ loaded: true, schedule });
    },
  };
}

type Fixture = ReturnType<typeof climateFixture>;
type LitView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  expect(node, selector).not.toBeNull();
  return node!;
}

async function everydayView(card: VelairCard) {
  for (let i = 0; i < 5; i++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<LitView>("velair-everyday-climate")?.updateComplete;
  }
  return find<LitView>(card.shadowRoot!, "velair-everyday-climate").shadowRoot;
}

function motionView(view: ShadowRoot) {
  return view.querySelector<LitView>("velair-everyday-motion");
}

function mount(fixture: Fixture, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ ...everyday, ...config });
  card.hass = fixture.hass("heat_cool", "heating");
  document.body.append(card);
  return card;
}

function canvasClock() {
  const callbacks = new Map<number, FrameRequestCallback>();
  const motion = new EventTarget() as MediaQueryList & { matches: boolean };
  motion.matches = false;
  let hidden = false;
  let nextId = 0;
  let time = 0;
  let activeFrame: number | undefined;
  const observerCallbacks = new Set<(visible: boolean) => void>();
  const drawFrames = new Set<number>();
  const gradient = { addColorStop: vi.fn() };
  const context = {
    canvas: undefined as HTMLCanvasElement | undefined,
    clearRect: vi.fn(() => {
      if (activeFrame !== undefined) drawFrames.add(activeFrame);
    }),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn<(x: number, y: number) => void>(),
    lineTo: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    stroke: vi.fn(),
  };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callbacks.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
  vi.stubGlobal("matchMedia", () => motion);
  vi.stubGlobal("IntersectionObserver", class {
    private readonly publish = (visible: boolean) => {
      this.callback([...this.targets].map(target => ({ target, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 })));
    };
    private readonly targets = new Set<Element>();
    constructor(private readonly callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {}
    observe(target: Element) {
      this.targets.add(target);
      observerCallbacks.add(this.publish);
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
      observerCallbacks.delete(this.publish);
    }
  });
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => hidden ? "hidden" : "visible");
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => DOMRect.fromRect({ width: 360, height: 190 }));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(190);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    context.canvas = this;
    return context as unknown as CanvasRenderingContext2D;
  });
  return {
    context, drawFrames, callbacks,
    frame(count: number, hz = 120) {
      for (let i = 0; i < count; i++) {
        const nextTime = time + 1000 / hz;
        vi.advanceTimersByTime(Math.floor(nextTime) - Math.floor(time));
        time = nextTime;
        activeFrame = time;
        const queue = [...callbacks.values()];
        callbacks.clear();
        for (const callback of queue) callback(time);
        activeFrame = undefined;
      }
    },
    paintCalls: () => context.stroke.mock.calls.length,
    async intersect(visible: boolean) {
      for (const publish of observerCallbacks) publish(visible);
      await Promise.resolve();
    },
    hide(value: boolean) {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    reduce(value: boolean) {
      motion.matches = value;
      motion.dispatchEvent(new Event("change"));
    },
  };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Everyday climate background motion acceptance", () => {
  it("keeps legacy and explicit-off configurations stationary, and scopes the opt-in to Everyday Use", async () => {
    const clock = canvasClock();
    const card = mount(climateFixture());
    await everydayView(card);
    await clock.intersect(true);
    clock.frame(120);
    expect(clock.paintCalls()).toBe(0);

    card.setConfig({ ...everyday, everyday_animate_background: false });
    await everydayView(card);
    await clock.intersect(true);
    clock.frame(120);
    expect(clock.paintCalls()).toBe(0);

    card.setConfig({ ...everyday, view: "climate", everyday_animate_background: true });
    await card.updateComplete;
    await clock.intersect(true);
    clock.frame(120);
    expect(clock.paintCalls()).toBe(0);

    card.setConfig({ ...everyday, everyday_animate_background: true });
    const view = await everydayView(card);
    await clock.intersect(true);
    await motionView(view)?.updateComplete;
    clock.frame(120);
    expect(clock.paintCalls()).toBeGreaterThan(0);
  });

  it("adds the boolean through the editor, drops it when reset, and leaves Technical settings intact", async () => {
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    const initial = { ...everyday, selected_entity: entityId, everyday_show_humidity: false } as const;
    const changed = vi.fn<(event: CustomEvent<{ config: VelairCardConfig }>) => void>();
    editor.addEventListener("config-changed", changed as EventListener);
    editor.setConfig(initial);
    editor.hass = climateFixture().hass("heat", "heating", "es");
    document.body.append(editor);
    await editor.updateComplete;
    const selector = 'input[name="everyday_animate_background"]';
    const toggle = () => find<HTMLInputElement>(editor.shadowRoot!, selector);
    expect(toggle().checked).toBe(false);
    expect(toggle().labels?.[0]?.textContent?.trim()).toBe("Animar el fondo");
    const appearance = find(editor.shadowRoot!, '[data-everyday-section="appearance"]');
    expect(toggle().closest("details")).toBe(appearance);
    find<HTMLElement>(appearance, "summary").click();
    toggle().click();
    await editor.updateComplete;
    expect(changed.mock.lastCall?.[0].detail.config).toMatchObject({
      ...initial, everyday_animate_background: true,
    });
    expect(toggle().checked).toBe(true);

    toggle().click();
    await editor.updateComplete;
    const saved = changed.mock.lastCall?.[0].detail.config;
    expect(saved).toMatchObject(initial);
    expect(saved).not.toHaveProperty("everyday_animate_background");
    expect(toggle().checked).toBe(false);

    editor.setConfig({ ...initial, view: "climate", everyday_animate_background: true });
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector(selector)).toBeNull();
  });

  it("uses reported activity, retains preconditioning color, and keeps idle, pause and off states static", async () => {
    const clock = canvasClock();
    const fixture = climateFixture();
    const card = mount(fixture, { everyday_animate_background: true });

    async function state(mode: string, activity?: string, runtime?: Partial<ZoneRuntimeStatus>) {
      if (runtime) fixture.runtime(runtime);
      card.hass = fixture.hass(mode, activity);
      const view = await everydayView(card);
      await clock.intersect(true);
      await motionView(view)?.updateComplete;
      return view;
    }

    function expectPaint(active: boolean) {
      const before = clock.paintCalls();
      clock.frame(120);
      if (active) expect(clock.paintCalls()).toBeGreaterThan(before);
      else expect(clock.paintCalls()).toBe(before);
    }

    await state("heat_cool", "heating");
    expectPaint(true);
    const cooled = await state("heat_cool", "cooling", { state: "boost", hvac_mode: "heat" });
    const cooling = find<LitView>(cooled, "velair-everyday-motion").shadowRoot;
    expect(cooling.querySelector(".snow")).not.toBeNull();
    expect(cooling.querySelector("canvas")).toBeNull();

    const preconditioning = { state: "preconditioning", target_hvac_mode: "cool" } as const;
    const view = await state("heat_cool", "cooling", preconditioning);
    const surface = find(view, ".everyday");
    expect(surface.hasAttribute("data-preparing")).toBe(true);
    const preparing = find<LitView>(view, "velair-everyday-motion").shadowRoot;
    expect(preparing.querySelector(".snow[data-preparing]")).not.toBeNull();
    await state("heat_cool", undefined, preconditioning);
    expect(surface.getAttribute("data-halo")).toBe("idle");
    expect(surface.hasAttribute("data-preparing")).toBe(true);
    expect(motionView(view)).toBeNull();
    await state("heat_cool", "idle", preconditioning);
    expect(motionView(view)).toBeNull();
    expectPaint(false);

    const boost = { state: "boost", hvac_mode: "heat" } as const;
    await state("heat_cool", undefined, boost);
    expectPaint(false);
    await state("heat", undefined, { state: "boost" });
    expectPaint(false);
    await state("heat_cool", undefined, { state: "boost" });
    expect(motionView(view)).toBeNull();
    expectPaint(false);
    await state("heat_cool", "idle", boost);
    expect(motionView(view)).toBeNull();
    expectPaint(false);
    await state("off", "heating", boost);
    expectPaint(false);
    await state("unavailable", "heating", boost);
    expectPaint(false);
    await state("unknown", "heating", boost);
    expectPaint(false);

    await state("heat", "heating", { state: "paused", pause_count: 1, pause_ids: ["velair.card.everyday"] });
    expect(find(view, ".everyday").getAttribute("data-override")).toBe("pause");
    expectPaint(false);
    await state("cool", undefined, { state: "scheduled", target_hvac_mode: "cool" });
    expectPaint(false);
  });

  it("keeps the active Boost and expiry visible when the thermostat stops heating or cooling", async () => {
    const fixture = climateFixture();
    const card = mount(fixture);
    const view = await everydayView(card);
    const surface = find(view, ".everyday");
    const until = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    fixture.runtime({
      state: "boost", until, target_hvac_mode: "heat",
      override_transition: { when: until, action: "set_temperature", temperature: 20 },
    });
    await everydayView(card);
    expect(surface.getAttribute("data-halo")).toBe("heat");

    card.hass = fixture.hass("heat", "idle");
    await everydayView(card);
    expect(surface.getAttribute("data-halo")).toBe("idle");
    expect(find(view, '.override[data-kind="boost"] ha-icon').getAttribute("icon")).toBe("mdi:lightning-bolt");
    expect(find<HTMLTimeElement>(view, ".next time").dateTime).toBe(until);

    fixture.runtime({ state: "boost", until, target_hvac_mode: "cool" });
    await everydayView(card);
    expect(surface.hasAttribute("data-boost-cooling")).toBe(true);
    expect(surface.getAttribute("data-halo")).toBe("idle");

    card.hass = fixture.hass("cool", "cooling");
    await everydayView(card);
    expect(surface.getAttribute("data-halo")).toBe("cool");
    card.hass = fixture.hass("cool");
    await everydayView(card);
    expect(surface.getAttribute("data-halo")).toBe("idle");
    expect(surface.hasAttribute("data-boost-cooling")).toBe(true);
    expect(find<HTMLTimeElement>(view, ".next time").dateTime).toBe(until);
    expect(fixture.callService).not.toHaveBeenCalled();
  });

  it("caps high-refresh drawing and suspends the frame loop until every blocker clears", async () => {
    const clock = canvasClock();
    const card = mount(climateFixture(), { everyday_animate_background: true });
    const view = await everydayView(card);
    await clock.intersect(true);
    await motionView(view)?.updateComplete;
    clock.frame(240);
    expect(clock.drawFrames.size).toBeGreaterThan(24);
    expect(clock.drawFrames.size).toBeLessThanOrEqual(48);

    const expectSuspended = () => {
      const before = clock.paintCalls();
      clock.frame(120);
      expect(clock.paintCalls()).toBe(before);
      expect(clock.callbacks.size).toBe(0);
    };

    await clock.intersect(false);
    expectSuspended();
    clock.hide(true);
    await clock.intersect(true);
    expectSuspended();
    clock.reduce(true);
    clock.hide(false);
    expectSuspended();
    clock.reduce(false);
    await motionView(view)?.updateComplete;
    const before = clock.drawFrames.size;
    clock.frame(60, 60);
    expect(clock.drawFrames.size - before).toBeGreaterThan(10);
    expect(clock.drawFrames.size - before).toBeLessThanOrEqual(24);
    card.remove();
    expectSuspended();
  });

  it("draws two independently phased rising waves and adds an intermittent central wave for heat Boost", async () => {
    let seed = 724;
    vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (48271 * seed) % 2147483647;
      return seed / 2147483647;
    });
    const clock = canvasClock();
    const fixture = climateFixture();
    const card = mount(fixture, { everyday_animate_background: true });
    const view = await everydayView(card);
    await clock.intersect(true);
    await motionView(view)?.updateComplete;

    function sample() {
      const { clearRect, moveTo } = clock.context;
      clearRect.mockClear();
      moveTo.mockClear();
      for (let frame = 0; frame < 10 && clearRect.mock.calls.length === 0; frame++) clock.frame(1);
      expect(clearRect).toHaveBeenCalledTimes(1);
      return [...moveTo.mock.calls];
    }

    const initial = sample();
    expect(initial).toHaveLength(2);
    expect(Math.abs(initial[0][1] - initial[1][1])).toBeGreaterThan(1);
    for (const [x] of initial) {
      expect(x).toBeGreaterThan(90);
      expect(x).toBeLessThan(270);
    }
    clock.frame(90);
    const later = sample();
    expect(later).toHaveLength(2);
    for (const [index, [, y]] of later.entries()) expect(y).toBeLessThan(initial[index][1]);
    for (let frame = 0; frame < 90; frame++) expect(sample().length).toBeLessThanOrEqual(2);

    fixture.runtime({ state: "boost", target_hvac_mode: "heat" });
    await everydayView(card);
    await motionView(view)?.updateComplete;
    const counts = Array.from({ length: 360 }, () => sample().length);
    const firstTriple = counts.indexOf(3);
    expect(firstTriple).toBeGreaterThan(0);
    const followup = counts.slice(firstTriple);
    expect(followup.some((_, index) =>
      index + 24 <= followup.length && followup.slice(index, index + 24).every(count => count < 3),
    )).toBe(true);
    expect(Math.max(...counts)).toBe(3);
  });

  it("adds snowflakes for cold Boost, varies flakes on later appearances, and removes motion when offscreen", async () => {
    const clock = canvasClock();
    const fixture = climateFixture();
    const card = mount(fixture, { everyday_animate_background: true });
    card.hass = fixture.hass("cool", "cooling");
    const view = await everydayView(card);
    const motion = () => motionView(view)!;
    const flakes = () => [...motion().shadowRoot.querySelectorAll<HTMLElement>(".flake")];
    await clock.intersect(true);
    await motion().updateComplete;
    const normal = flakes();
    expect(normal.length).toBeGreaterThan(0);
    for (const flake of normal) {
      const x = parseFloat(flake.style.getPropertyValue("--flake-x"));
      expect(x).toBeGreaterThanOrEqual(25);
      expect(x).toBeLessThanOrEqual(75);
      expect(parseFloat(flake.style.getPropertyValue("--flake-distance"))).toBeGreaterThan(0);
    }
    const first = normal[0];
    const previousPosition = first.style.getPropertyValue("--flake-x");
    vi.spyOn(Math, "random").mockReturnValue(0);
    const iteration = new Event("animationiteration", { bubbles: true });
    Object.defineProperty(iteration, "animationName", { value: "velair-snow-drift" });
    first.dispatchEvent(iteration);
    expect(first.style.getPropertyValue("--flake-x")).not.toBe(previousPosition);

    fixture.runtime({ state: "boost", target_hvac_mode: "cool" });
    await everydayView(card);
    await motion().updateComplete;
    expect(flakes().length).toBeGreaterThan(normal.length);

    await clock.intersect(false);
    await motion().updateComplete;
    expect(flakes()).toHaveLength(0);
  });

  it("allows the setpoint help and Boost dialog to remain operable during motion", async () => {
    const clock = canvasClock();
    const fixture = climateFixture();
    const card = mount(fixture, { everyday_animate_background: true });
    const view = await everydayView(card);
    await clock.intersect(true);
    await motionView(view)?.updateComplete;
    clock.frame(60);
    expect(clock.paintCalls()).toBeGreaterThan(0);
    const step = find<HTMLButtonElement>(view, "button.step[data-policy-lock]");
    step.click();
    expect(step.getAttribute("aria-expanded")).toBe("true");
    expect(fixture.callService).not.toHaveBeenCalled();

    const menu = find<HTMLDetailsElement>(view, 'details[data-picker="commands"]');
    find(menu, "summary").click();
    find<HTMLButtonElement>(menu, 'button[data-value="boost"]').click();
    await everydayView(card);
    const dialog = find(view, '[role="dialog"]');
    expect(dialog.textContent).toContain("Boost");
    expect(find(view, ".content").hasAttribute("inert")).toBe(true);
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await everydayView(card);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(find(view, ".content").hasAttribute("inert")).toBe(false);
    expect(fixture.callService).not.toHaveBeenCalled();
  });
});
