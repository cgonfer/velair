// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { ExternalChangePolicy, HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const entityId = "climate.study";
const increase = 'button[aria-label^="Increase target temperature"]';
const decrease = 'button[aria-label^="Decrease target temperature"]';
const manualCommand = { type: "velair/enter_manual_adjustment", entity_id: entityId };
const boostShortcut = { everyday_boost_from_temperature_buttons: true } as const;

const automatic: ZoneRuntimeStatus = {
  state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
  target_action: "set_temperature", target_temperature: 26,
};
const manual: ZoneRuntimeStatus = {
  state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
  manual_control: { active: true, source: "explicit", policy: "until_resumed" },
};

function equipment(state = "heat", attributes: HassState["attributes"] = {}): HassState {
  return {
    state,
    attributes: {
      friendly_name: "Study", current_temperature: 19, temperature: 21, hvac_modes: ["off", "heat", "cool", "heat_cool"],
      supported_features: 1, min_temp: 8, max_temp: 30, target_temp_step: 0.5, ...attributes,
    },
  };
}

function homeAssistant(initialState = equipment(), runtime = automatic, policy: ExternalChangePolicy = { action: "until_next_block" }) {
  function schedule(status: ZoneRuntimeStatus, revision = 1): ScheduleResponse {
    return {
      configured_entities: [entityId], configuration_revision: revision, global: { mode: "auto" },
      temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
      settings: { first_weekday: "monday", zone_order: [entityId] },
      zones: { [entityId]: { enabled: true, schedule: {}, external_change_policy: policy } },
      zone_runtime: { [entityId]: status },
      operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
    };
  }
  const initial = schedule(runtime);
  const manualRequests = vi.fn((_message: Record<string, unknown>) => Promise.resolve(schedule(manual, 2)));
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const listeners = new Set<(data: { loaded: boolean; schedule: ScheduleResponse }) => void>();
  const hass: HomeAssistant = {
    language: "en", states: { [entityId]: initialState }, callService,
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>): Promise<T> {
        return (message.type === manualCommand.type ? await manualRequests(message) : initial) as T;
      },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type !== "velair/subscribe_updates") return () => {};
        const publish = (data: { loaded: boolean; schedule: ScheduleResponse }) => listener(data as T);
        listeners.add(publish);
        publish({ loaded: true, schedule: initial });
        return () => { listeners.delete(publish); };
      },
    },
  };
  return { hass, schedule, manualRequests, callService, push(status: ZoneRuntimeStatus) {
    for (const listener of listeners) listener({ loaded: true, schedule: schedule(status, 2) });
  } };
}

async function settle(card: VelairCard) {
  for (let turn = 0; turn < 4; turn++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<HTMLElement & { updateComplete: Promise<boolean> }>("velair-everyday-climate")?.updateComplete;
  }
}

async function mount(hass: HomeAssistant, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId, ...config });
  card.hass = hass;
  document.body.append(card);
  await settle(card);
  const view = card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot;
  if (!view) throw new Error("Everyday card is missing");
  return { card, view };
}

function button(container: ParentNode, selector: string) {
  const element = container.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Missing button ${selector}`);
  return element;
}

afterEach(() => document.body.replaceChildren());

describe("Everyday setpoint confirmation", () => {
  it("explains Keep automatic on either step without starting Manual or writing to the device", async () => {
    const mock = homeAssistant(equipment(), automatic, { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass);

    for (const selector of [increase, decrease]) {
      const step = button(view, selector);
      expect(step.hasAttribute("data-policy-lock")).toBe(true);
      expect(step.disabled).toBe(false);
      step.click();
      const tooltip = view.getElementById(step.getAttribute("aria-controls")!);
      expect(tooltip?.classList.contains("visible")).toBe(true);
      expect(tooltip?.textContent).toContain("Velair → Settings → Study → External adjustments");
      expect(tooltip?.textContent).toContain("Until next block");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      expect(step.getAttribute("aria-expanded")).toBe("false");
    }

    await settle(card);
    expect(mock.manualRequests).not.toHaveBeenCalled();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("shows the Spanish settings path and treats an older snapshot without a policy as Keep automatic", async () => {
    const mock = homeAssistant(equipment(), automatic, {} as ExternalChangePolicy);
    const { view } = await mount({ ...mock.hass, language: "es" });
    const step = button(view, ".step[data-policy-lock]");
    step.focus();
    expect(view.querySelector(".inline-help-tooltip.visible")?.textContent).toContain(
      "Velair → Ajustes → Study → Ajustes externos",
    );
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it.each<{ policy: ExternalChangePolicy; mode: string; selector: string; temperature: number }>([
    { policy: { action: "keep_automatic" }, mode: "heat", selector: increase, temperature: 21.5 },
    { policy: { action: "until_next_block" }, mode: "heat", selector: decrease, temperature: 20.5 },
    { policy: { action: "for_duration", duration_minutes: 30 }, mode: "cool", selector: increase, temperature: 21.5 },
    { policy: { action: "until_resumed" }, mode: "cool", selector: decrease, temperature: 20.5 },
  ])("prepares a fixed Boost under $policy.action and sends it only after confirmation", async ({ policy, mode, selector, temperature }) => {
    const mock = homeAssistant(equipment(mode), { ...automatic, manual_adjustment_allowed: policy.action !== "keep_automatic" }, policy);
    const { card, view } = await mount(mock.hass, boostShortcut);
    const trigger = button(view, selector);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    trigger.click();
    await settle(card);
    const dialog = view.querySelector<HTMLDialogElement>('dialog[data-page="boost"]')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="Target temperature"]')?.value).toBe(String(temperature));
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
    const duration = dialog.querySelector<HTMLInputElement>("#duration-amount")!;
    duration.value = "2";
    duration.dispatchEvent(new Event("input", { bubbles: true }));
    await settle(card);
    button(dialog, 'button[type="submit"]').click();
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([
      ["velair", "boost", { entity_id: entityId, temperature, duration_minutes: 120, hvac_mode: mode }],
    ]);
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("keeps the temperature when the card requests Boost and the current mode cannot start one", async () => {
    const mock = homeAssistant(equipment("heat", { hvac_modes: ["off"] }));
    const { card, view } = await mount(mock.hass, boostShortcut);
    const step = button(view, increase);
    expect(step.disabled).toBe(true);
    step.click();
    await settle(card);
    expect(view.querySelector("dialog")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("uses the equipment range, keeps the other bound, and restores focus on Close", async () => {
    const mock = homeAssistant(equipment("heat_cool", {
      supported_features: 2, target_temp_low: 20, target_temp_high: 24,
    }), { ...automatic, target_temperature: undefined, target_temp_low: 18, target_temp_high: 29 },
    { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass, boostShortcut);
    const trigger = button(view, '[role="group"][aria-label="Lower target"] button[aria-label^="Increase"]');
    trigger.click();
    await settle(card);
    const dialog = view.querySelector('dialog[data-page="boost"]')!;
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="Lower target"]')?.value).toBe("20.5");
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="Upper target"]')?.value).toBe("24");
    expect(dialog.querySelectorAll(".form-actions button")).toHaveLength(1);
    button(dialog, ".dialog-close").click();
    await settle(card);
    expect(view.querySelector("dialog")).toBeNull();
    expect(view.activeElement).toBe(trigger);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("offers a Boost only while available and the step stays inside the equipment limits", async () => {
    const mock = homeAssistant(equipment("heat", { temperature: 30 }), automatic, { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass, boostShortcut);
    expect(button(view, increase).disabled).toBe(true);
    expect(button(view, decrease).disabled).toBe(false);
    button(view, increase).click();
    await settle(card);
    expect(view.querySelector("dialog")).toBeNull();

    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId,
      ...boostShortcut, everyday_actions: [{ type: "boost", enabled: false }] });
    await settle(card);
    expect(button(view, increase).disabled).toBe(true);
    expect(button(view, decrease).hasAttribute("data-policy-lock")).toBe(false);
    button(view, decrease).click();
    await settle(card);
    const dialog = view.querySelector('dialog[open][data-page="boost"]');
    expect(dialog?.querySelector<HTMLInputElement>('input[aria-label="Target temperature"]')?.value).toBe("29.5");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("does not use temperature buttons to edit an active Boost or replace a newly started Boost", async () => {
    const mock = homeAssistant(equipment(), automatic, { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass, boostShortcut);
    button(view, increase).click();
    await settle(card);
    const active: ZoneRuntimeStatus = { ...automatic, state: "boost", target_hvac_mode: "heat",
      until: new Date(Date.now() + 60 * 60 * 1000).toISOString() };
    mock.push(active);
    await settle(card);
    const dialog = view.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Boost active");
    expect(button(dialog, 'button[type="submit"]').disabled).toBe(true);
    expect(dialog.querySelector(".form-actions .stop")).toBeNull();
    button(dialog, ".dialog-close").click();
    await settle(card);
    expect(button(view, increase).disabled).toBe(true);
    button(view, increase).click();
    expect(view.querySelector("dialog")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("allows direct steps when Manual is already active with Keep automatic saved", async () => {
    const mock = homeAssistant(equipment(), manual, { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass, boostShortcut);
    expect(view.querySelector(".step[data-policy-lock]")).toBeNull();
    button(view, increase).click();
    await settle(card);
    expect(mock.manualRequests).not.toHaveBeenCalled();
    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: entityId, temperature: 21.5 }],
    ]);
  });

  it.each([
    { mode: "heat", first: increase, second: decrease, current: 22, expected: 22.5 },
    { mode: "cool", first: decrease, second: increase, current: 24, expected: 23.5 },
  ])("waits for Manual, suppresses repeated $mode clicks and steps the latest equipment target", async ({ mode, first, second, current, expected }) => {
    const mock = homeAssistant(equipment(mode));
    const confirmation = Promise.withResolvers<ScheduleResponse>();
    mock.manualRequests.mockReturnValueOnce(confirmation.promise);
    const { card, view } = await mount(mock.hass);

    button(view, first).click();
    button(view, first).click();
    button(view, second).click();
    await settle(card);

    expect(mock.manualRequests.mock.calls).toEqual([[manualCommand]]);
    expect(mock.callService).not.toHaveBeenCalled();
    expect(button(view, first).disabled).toBe(true);
    expect(button(view, second).disabled).toBe(true);

    card.hass = { ...mock.hass, states: { [entityId]: equipment(mode, { temperature: current }) } };
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();
    confirmation.resolve(mock.schedule(manual, 2));
    await settle(card);

    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: entityId, temperature: expected }],
    ]);
    expect(mock.manualRequests).toHaveBeenCalledTimes(1);
  });

  it("preserves the latest opposite range bound and does not request Manual again", async () => {
    const range = (low: number, high: number) => equipment("heat_cool", {
      supported_features: 2, target_temp_low: low, target_temp_high: high,
    });
    const mock = homeAssistant(range(20, 25), {
      ...automatic, target_temperature: undefined, target_temp_low: 18, target_temp_high: 27,
    });
    const confirmation = Promise.withResolvers<ScheduleResponse>();
    mock.manualRequests.mockReturnValueOnce(confirmation.promise);
    const { card, view } = await mount(mock.hass);
    button(view, '[role="group"][aria-label="Upper target"] button[aria-label^="Decrease"]').click();
    await settle(card);
    expect(mock.callService).not.toHaveBeenCalled();

    card.hass = { ...mock.hass, states: { [entityId]: range(21, 24) } };
    confirmation.resolve(mock.schedule(manual, 2));
    await settle(card);
    button(view, '[role="group"][aria-label="Lower target"] button[aria-label^="Increase"]').click();
    await settle(card);

    expect(mock.manualRequests.mock.calls).toEqual([[manualCommand]]);
    expect(mock.callService.mock.calls).toEqual([
      ["climate", "set_temperature", { entity_id: entityId, target_temp_low: 21, target_temp_high: 23.5 }],
      ["climate", "set_temperature", { entity_id: entityId, target_temp_low: 21.5, target_temp_high: 24 }],
    ]);
  });

  it.each(["rejection", "Automatic response"])(
    "leaves equipment untouched after a Manual %s and permits an explicit retry", async failure => {
      const mock = homeAssistant();
      if (failure === "rejection") mock.manualRequests.mockRejectedValueOnce(new Error("Manual adjustment rejected"));
      else mock.manualRequests.mockResolvedValueOnce(mock.schedule(automatic));
      const { card, view } = await mount(mock.hass);

      button(view, increase).click();
      await settle(card);
      expect(mock.manualRequests.mock.calls).toEqual([[manualCommand]]);
      expect(mock.callService).not.toHaveBeenCalled();
      expect(card.shadowRoot?.textContent).toMatch(/manual adjustment rejected|unable to/i);
      expect(button(view, increase).disabled).toBe(false);

      button(view, increase).click();
      await settle(card);
      expect(mock.manualRequests.mock.calls).toEqual([[manualCommand], [manualCommand]]);
      expect(mock.callService.mock.calls).toEqual([
        ["climate", "set_temperature", { entity_id: entityId, temperature: 21.5 }],
      ]);
    },
  );

  it.each(["unavailable", "off", "unsupported", "independently paused"])(
    "does not replay the step if equipment is %s by confirmation", async condition => {
      const mock = homeAssistant();
      const confirmation = Promise.withResolvers<ScheduleResponse>();
      mock.manualRequests.mockReturnValueOnce(confirmation.promise);
      const { card, view } = await mount(mock.hass);
      button(view, increase).click();
      await settle(card);

      let confirmed = manual;
      if (condition === "independently paused") {
        confirmed = { ...manual, pause_count: 2, pause_ids: ["velair.manual_adjustment", "window-contact"] };
      } else {
        const state = condition === "unsupported" ? equipment("heat", { supported_features: 0 }) : equipment(condition);
        card.hass = { ...mock.hass, states: { [entityId]: state } };
      }
      confirmation.resolve(mock.schedule(confirmed, 2));
      await settle(card);

      expect(mock.manualRequests.mock.calls).toEqual([[manualCommand]]);
      expect(mock.callService).not.toHaveBeenCalled();
      if (condition === "unavailable") expect(view.querySelector(increase)).toBeNull();
      else expect(button(view, increase).disabled).toBe(true);
    },
  );
});
