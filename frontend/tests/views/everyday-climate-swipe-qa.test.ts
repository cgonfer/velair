// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, ZoneRuntimeStatus } from "../../src/velair/types";

const thermostats = [
  { id: "climate.bedroom", name: "Bedroom", mode: "heat", temperature: 21 },
  { id: "climate.studio", name: "Studio", mode: "cool", temperature: 24 },
  { id: "climate.kitchen", name: "Kitchen", mode: "heat", temperature: 22 },
] as const;
const [bedroom, studio, kitchen] = thermostats;
const increase = 'button[aria-label="Increase target temperature"]';
type EverydayView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  expect(found, `missing ${selector}`).not.toBeNull();
  return found!;
}

async function mount(layout: "wrap" | "scroll" = "wrap", count = thermostats.length) {
  const managed = thermostats.slice(0, count);
  const ids = managed.map(({ id }) => id);
  const states: Record<string, HassState> = Object.fromEntries(managed.map(({ id, name, mode, temperature }) => [id, {
    state: mode,
    attributes: {
      friendly_name: name, temperature, current_temperature: 22, hvac_modes: ["off", "heat", "cool"],
      supported_features: 1, min_temp: 8, max_temp: 30, target_temp_step: 0.5,
    },
  }]));
  const runtime: ZoneRuntimeStatus = {
    state: "paused", control_mode: "manual", manual_adjustment_allowed: false,
    pause_count: 1, pause_ids: ["velair.manual_adjustment"],
    manual_control: { active: true, source: "explicit", policy: "until_resumed" },
  };
  const schedule: ScheduleResponse = {
    configured_entities: ids, configuration_revision: 1, global: { mode: "auto" },
    operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: ids },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: Object.fromEntries(ids.map(id => [id, { enabled: true, schedule: {} }])),
    zone_runtime: Object.fromEntries(ids.map(id => [id, runtime])),
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const send = vi.fn(async (_message: { type: string }) => schedule);
  const hass = {
    states, callService, language: "en", locale: { language: "en", time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: send,
      subscribeMessage: async (listener: (value: unknown) => void, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      },
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday",
    entities: ids, everyday_thermostat_layout: layout, everyday_logo_opens_panel: true });
  card.hass = hass;
  document.body.append(card);
  const settle = async () => {
    for (let turn = 0; turn < 4; turn++) {
      await card.updateComplete;
      await card.shadowRoot?.querySelector<EverydayView>("velair-everyday-climate")?.updateComplete;
    }
  };
  await settle();
  send.mockClear();
  return { settle, callService, send, view: find<EverydayView>(card.shadowRoot!, "velair-everyday-climate").shadowRoot };
}

function selection(view: ShadowRoot, thermostat: typeof thermostats[number]) {
  expect(find(view, ".everyday").getAttribute("aria-label")).toBe(thermostat.name);
  expect([...view.querySelectorAll('nav button[aria-pressed="true"]')].map(button =>
    button.getAttribute("data-thermostat"))).toEqual([thermostat.id]);
}

function point(target: Element, type: string, coordinates: [number, number], options: PointerEventInit = {}) {
  const [clientX, clientY] = coordinates;
  return target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType: "touch",
    isPrimary: true, button: type === "pointermove" ? -1 : 0,
    buttons: type === "pointerup" || type === "pointercancel" || type === "click" ? 0 : 1,
    detail: type === "click" ? 1 : 0, clientX, clientY, ...options,
  }));
}

function swipe(target: Element, direction: "left" | "right", options: PointerEventInit = {}) {
  const delta = direction === "left" ? -1 : 1;
  point(target, "pointerdown", [180, 90], options);
  point(target, "pointermove", [180 + 55 * delta, 93], options);
  point(target, "pointerup", [180 + 125 * delta, 96], options);
}

function tap(button: Element, pointerId: number) {
  point(button, "pointerdown", [180, 90], { pointerId });
  point(button, "pointermove", [177, 91], { pointerId });
  point(button, "pointerup", [177, 91], { pointerId });
  point(button, "click", [177, 91], { pointerId });
}

afterEach(() => document.body.replaceChildren());

describe("Everyday climate touch swipe acceptance", () => {
  it.each(["wrap", "scroll"] as const)("moves one thermostat on release in a %s selector without overflow", async layout => {
    const ui = await mount(layout);
    const { view } = ui;
    const target = find(view, ".setpoint");
    selection(view, bedroom);
    point(target, "pointerdown", [260, 100]);
    point(target, "pointermove", [105, 104]);
    await ui.settle();
    selection(view, bedroom);
    point(target, "pointerup", [40, 108]);
    await ui.settle();
    selection(view, studio);

    swipe(find(view, ".next-caption"), "right");
    await ui.settle();
    selection(view, bedroom);
    swipe(find(view, ".thermostat"), "right");
    await ui.settle();
    selection(view, bedroom);
    for (const thermostat of [studio, kitchen, kitchen]) {
      swipe(find(view, ".thermostat"), "left");
      await ui.settle();
      selection(view, thermostat);
    }
    expect(ui.callService).not.toHaveBeenCalled();
    expect(ui.send).not.toHaveBeenCalled();
  });

  it("keeps a single thermostat and its temperature control available", async () => {
    const ui = await mount("wrap", 1);
    swipe(find(ui.view, ".setpoint"), "left");
    await ui.settle();
    expect(ui.view.querySelector("nav")).toBeNull();
    expect(find(ui.view, ".everyday").getAttribute("aria-label")).toBe(bedroom.name);
    tap(find(ui.view, increase), 9);
    await ui.settle();
    expect(ui.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: bedroom.id, temperature: 21.5 }],
    ]);
  });

  it("suppresses the swipe's temperature click, including a delayed one at the boundary, and preserves other activation", async () => {
    const { view, settle, callService, send } = await mount();
    const initialControl = find(view, increase);
    tap(initialControl, 9);
    await settle();
    expect(callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: bedroom.id, temperature: 21.5 }],
    ]);
    callService.mockClear();

    swipe(initialControl, "right");
    await new Promise(resolve => setTimeout(resolve, 40));
    point(initialControl, "click", [305, 96]);
    await settle();
    selection(view, bedroom);
    expect(callService).not.toHaveBeenCalled();

    swipe(initialControl, "left");
    point(initialControl, "click", [55, 96]);
    await settle();
    selection(view, studio);
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    const currentControl = find<HTMLButtonElement>(view, increase);
    tap(currentControl, 7);
    await settle();
    expect(callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: studio.id, temperature: 24.5 }],
    ]);

    // Buttons receive a detail-zero click from the browser on keyboard activation.
    swipe(currentControl, "left");
    await settle();
    selection(view, kitchen);
    find<HTMLButtonElement>(view, increase).click();
    await settle();
    expect(callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: studio.id, temperature: 24.5 }],
      ["climate", "set_temperature", { entity_id: kitchen.id, temperature: 22.5 }],
    ]);
  });

  it("leaves vertical, diagonal, canceled, and multi-contact touch gestures out of body selection", async () => {
    const { view, settle, callService } = await mount();
    const target = find(view, ".setpoint");
    for (const end of [[230, 215], [125, 215]] as [number, number][]) {
      expect(point(target, "pointerdown", [240, 100])).toBe(true);
      expect(point(target, "pointermove", end)).toBe(true);
      expect(point(target, "pointerup", end)).toBe(true);
      await settle();
      selection(view, bedroom);
    }

    point(target, "pointerdown", [180, 90]);
    point(target, "pointermove", [115, 93]);
    point(target, "pointercancel", [90, 94]);
    point(target, "pointerup", [55, 96]);
    await settle();
    selection(view, bedroom);

    point(target, "pointerdown", [180, 90]);
    point(target, "pointermove", [115, 93]);
    point(find(view, ".timeline"), "pointerdown", [235, 190], { pointerId: 8, isPrimary: false });
    point(target, "pointermove", [80, 94]);
    point(target, "pointerup", [55, 96]);
    point(find(view, ".timeline"), "pointerup", [245, 193], { pointerId: 8, isPrimary: false });
    await settle();
    selection(view, bedroom);

    expect(callService).not.toHaveBeenCalled();
    tap(find(view, increase), 7);
    await settle();
    expect(callService).toHaveBeenCalledTimes(1);
  });

  it("suppresses the mouse drag's click without intercepting other pointer clicks", async () => {
    const { view, settle, callService, send } = await mount();
    const mouse = { pointerType: "mouse", pointerId: 1 };
    swipe(find(view, ".setpoint"), "left", mouse);
    await settle();
    selection(view, studio);

    const setpoint = find(view, ".setpoint");
    const control = find(view, increase);
    expect(point(setpoint, "click", [55, 96], { pointerType: "touch", pointerId: 2 })).toBe(true);
    expect(point(control, "click", [55, 96], mouse)).toBe(false);
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    point(control, "pointerdown", [180, 90], mouse);
    point(control, "pointerup", [179, 91], mouse);
    expect(point(control, "click", [179, 91], mouse)).toBe(true);
    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "climate", "set_temperature", { entity_id: studio.id, temperature: 24.5 },
    );
  });

  it.each(["touch", "mouse"])("switches from the timeline, margins, next event and logo using %s", async pointerType => {
    const { view, settle, callService, send } = await mount();
    const navigate = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
    try {
      for (const selector of [".timeline .overview-timeline-axis", ".content", ".next-caption", ".velair-panel-shortcut"]) {
        const start = find(view, selector);
        swipe(start, "left", { pointerType });
        expect(point(start, "click", [55, 96], { pointerType })).toBe(false);
        await settle();
        selection(view, studio);
        swipe(find(view, selector), "right", { pointerType });
        await settle();
        selection(view, bedroom);
      }
      expect(navigate).not.toHaveBeenCalled();
      find(view, ".velair-panel-shortcut").click();
      expect(navigate).toHaveBeenCalledWith(null, "", "/velair");
      expect(callService).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    } finally {
      navigate.mockRestore();
    }
  });

  it("keeps priority with the thermostat selector, open menu and modal", async () => {
    const { view, settle, callService } = await mount();
    swipe(find(view, ".thermostat-tabs"), "left");
    await settle();
    selection(view, bedroom);

    const commands = find<HTMLDetailsElement>(view, 'details[data-picker="commands"]');
    find(commands, "summary").click();
    expect(commands.open).toBe(true);
    swipe(find(view, ".setpoint"), "left");
    await settle();
    selection(view, bedroom);

    if (!commands.open) find(commands, "summary").click();
    find(commands, 'button[data-value="manual"]').click();
    await settle();
    const dialog = find(view, '[role="dialog"]');
    swipe(find(dialog, "h3"), "left");
    await settle();
    selection(view, bedroom);
    expect(view.querySelector('[role="dialog"]')).toBe(dialog);
    find(dialog, ".dialog-close").click();
    await settle();
    expect(view.querySelector('[role="dialog"]')).toBeNull();

    find(view, `nav button[data-thermostat="${studio.id}"]`).click();
    await settle();
    selection(view, studio);
    expect(callService).not.toHaveBeenCalled();
  });

  it("abandons a body swipe when another finger lands outside the card", async () => {
    const { view, settle, callService } = await mount();
    const target = find(view, ".setpoint");
    point(target, "pointerdown", [180, 90]);
    point(target, "pointermove", [120, 93]);
    point(document.body, "pointerdown", [220, 350], { pointerId: 8, isPrimary: false });
    point(target, "pointermove", [80, 94]);
    point(target, "pointerup", [55, 96]);
    point(document.body, "pointerup", [220, 350], { pointerId: 8, isPrimary: false });
    await settle();
    selection(view, bedroom);
    expect(callService).not.toHaveBeenCalled();
  });
});
