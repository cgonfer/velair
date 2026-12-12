// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { ExternalChangePolicy, HassState, HomeAssistant, ScheduleResponse, ZoneRuntimeStatus } from "../../src/velair/types";

const entityId = "climate.study";
const increase = 'button[aria-label^="Increase target temperature"]';
const decrease = 'button[aria-label^="Decrease target temperature"]';
const manualCommand = { type: "velair/enter_manual_adjustment", entity_id: entityId };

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
  const hass: HomeAssistant = {
    language: "en", states: { [entityId]: initialState }, callService,
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>): Promise<T> {
        return (message.type === manualCommand.type ? await manualRequests(message) : initial) as T;
      },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule: initial } as T);
        return () => {};
      },
    },
  };
  return { hass, schedule, manualRequests, callService };
}

async function settle(card: VelairCard) {
  for (let turn = 0; turn < 4; turn++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<HTMLElement & { updateComplete: Promise<boolean> }>("velair-everyday-climate")?.updateComplete;
  }
}

async function mount(hass: HomeAssistant) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId });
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

  it("allows direct steps when Manual is already active with Keep automatic saved", async () => {
    const mock = homeAssistant(equipment(), manual, { action: "keep_automatic" });
    const { card, view } = await mount(mock.hass);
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
      expect(button(view, increase).disabled).toBe(true);
    },
  );
});
