// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, ZoneRuntimeStatus } from "../../src/velair/types";

const thermostats = [
  { id: "climate.living_room", name: "Living room", mode: "heat", target: 20 },
  { id: "climate.hall", name: "Hall", mode: "heat_cool", target: 22 },
  { id: "climate.office", name: "Office", mode: "cool", target: 25 },
] as const;
const [livingRoom, hall, office] = thermostats;

const target = ".setpoint strong > span";
const increase = 'button[aria-label="Increase target temperature"]';
const decrease = 'button[aria-label="Decrease target temperature"]';
const commandMenu = 'details[data-picker="commands"]';
const modeMenu = 'details[data-picker="mode"]';
type EverydayView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  expect(element, `missing ${selector}`).not.toBeNull();
  return element!;
}

async function mount(count = thermostats.length) {
  const managed = thermostats.slice(0, count);
  const ids = managed.map(({ id }) => id);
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
    states: Object.fromEntries(managed.map(({ id, name, mode, target }) => [id, {
      state: mode,
      attributes: {
        friendly_name: name, temperature: target, current_temperature: 23,
        hvac_modes: ["off", "heat", "heat_cool", "cool"], supported_features: 1,
        min_temp: 8, max_temp: 34, target_temp_step: 0.5,
      },
    }])),
    callService, language: "en", locale: { language: "en", time_format: "24" },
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
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", entities: ids });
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

function selected(view: ShadowRoot, thermostat: typeof thermostats[number]) {
  expect(find(view, ".everyday").getAttribute("aria-label")).toBe(thermostat.name);
  expect(find(view, ".setpoint strong").textContent).toContain(String(thermostat.target));
  if (view.querySelector("nav")) {
    expect(find(view, 'nav button[aria-pressed="true"]').getAttribute("data-thermostat")).toBe(thermostat.id);
  }
}

type Point = readonly [number, number];
const center: Point = [200, 125];
const left: Point = [30, 128];
const right: Point = [350, 124];

function pointer(element: Element, type: string, [clientX, clientY]: Point, options: PointerEventInit = {}) {
  const released = type === "pointerup" || type === "pointercancel" || type === "click";
  return element.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, isPrimary: true,
    pointerId: 1, pointerType: "mouse", clientX, clientY,
    button: type === "pointermove" ? -1 : 0, buttons: released ? 0 : 1,
    detail: type === "click" ? 1 : 0, ...options,
  }));
}

function drag(element: Element, end: Point, type = "mouse") {
  const options = { pointerType: type, pointerId: type === "touch" ? 6 : 1 };
  pointer(element, "pointerdown", center, options);
  pointer(element, "pointermove", end, options);
  pointer(element, "pointerup", end, options);
}

afterEach(() => document.body.replaceChildren());

describe("Everyday climate mouse drag acceptance", () => {
  it("changes one visible target on release, reverses direction, and stops at both ends", async () => {
    const { view, settle, callService, send } = await mount();
    const first = find(view, target);
    selected(view, livingRoom);
    pointer(first, "pointerdown", center);
    pointer(first, "pointermove", [95, 125]);
    await settle();
    selected(view, livingRoom);
    pointer(first, "pointerup", left);
    await settle();
    selected(view, hall);

    for (const [end, expected] of [[left, office], [left, office], [right, hall], [right, livingRoom], [right, livingRoom]] as const) {
      drag(find(view, target), end);
      await settle();
      selected(view, expected);
    }
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("ignores clicks, small and vertical movements, other mouse buttons, and canceled mouse drags", async () => {
    const { view, settle, callService, send } = await mount();
    const displayedUnit = find(view, target);
    pointer(displayedUnit, "pointerdown", center);
    pointer(displayedUnit, "pointerup", center);
    expect(pointer(displayedUnit, "click", center)).toBe(true);
    for (const end of [[197, 125], [201, 230], [155, 250]] as const) drag(displayedUnit, end);

    for (const [button, buttons] of [[1, 4], [2, 2]]) {
      pointer(displayedUnit, "pointerdown", center, { button, buttons });
      pointer(displayedUnit, "pointermove", left, { buttons });
      pointer(displayedUnit, "pointerup", left, { button });
    }

    pointer(displayedUnit, "pointerdown", center);
    pointer(displayedUnit, "pointermove", left);
    pointer(displayedUnit, "pointercancel", left);
    pointer(displayedUnit, "pointerup", left);
    await settle();
    selected(view, livingRoom);
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    drag(displayedUnit, left);
    await settle();
    selected(view, hall);
  });

  it("allows dragging from closed controls without activating them and preserves menu and selector interactions", async () => {
    const { view, settle, callService, send } = await mount();
    const selectors = [
      increase, decrease, `${modeMenu} summary span`, `${commandMenu} summary ha-icon`,
    ];
    for (const selector of selectors) {
      drag(find(view, selector), left);
      expect(pointer(find(view, selector), "click", left)).toBe(false);
      await settle();
      selected(view, hall);
      expect(view.querySelector("details[open]")).toBeNull();
      drag(find(view, target), right);
      await settle();
      selected(view, livingRoom);
    }
    drag(find(view, `nav button[data-thermostat="${hall.id}"]`), left);
    await settle();
    selected(view, livingRoom);
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    const commands = find<HTMLDetailsElement>(view, commandMenu);
    find(commands, "summary").click();
    expect(commands.open).toBe(true);
    drag(find(commands, 'button[data-value="manual"] span'), left);
    await settle();
    selected(view, livingRoom);
    expect(commands.open).toBe(true);
    find(commands, "summary").click();

    // A detail-zero click is how keyboard activation reaches the button.
    find<HTMLButtonElement>(view, increase).click();
    await settle();
    expect(callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: livingRoom.id, temperature: 20.5 }],
    ]);
    find(view, `nav button[data-thermostat="${office.id}"]`).click();
    await settle();
    selected(view, office);
    expect(callService).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the existing touch swipe behavior on the same informational surface", async () => {
    const { view, settle, callService, send } = await mount();
    drag(find(view, target), [205, 250], "touch");
    await settle();
    selected(view, livingRoom);
    drag(find(view, target), left, "touch");
    await settle();
    selected(view, hall);
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the single thermostat selected during a mouse drag", async () => {
    const { view, settle, callService, send } = await mount(1);
    drag(find(view, target), left);
    await settle();
    selected(view, livingRoom);
    expect(view.querySelector("nav")).toBeNull();
    expect(callService).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
