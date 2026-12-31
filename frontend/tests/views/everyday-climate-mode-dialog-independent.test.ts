// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { ExternalChangePolicy, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const entityId = "climate.attic";
const modes = ["off", "heat", "cool"];
const automatic: ZoneRuntimeStatus = {
  state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
  target_action: "set_temperature", target_temperature: 22,
};
const manual: ZoneRuntimeStatus = {
  state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
  manual_control: { active: true, source: "explicit", policy: "until_resumed" },
};

function fixture({ mode = "heat", published = modes, policy = "keep_automatic", runtime = automatic, language = "en" }: {
  mode?: string; published?: string[]; policy?: ExternalChangePolicy["action"]; runtime?: ZoneRuntimeStatus; language?: string;
} = {}) {
  const schedule: ScheduleResponse = {
    configured_entities: [entityId], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [entityId] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [entityId]: { enabled: true, schedule: {}, external_change_policy: { action: policy, duration_minutes: 45 } } },
    zone_runtime: { [entityId]: runtime }, operational_status: "running", active_overrides: {}, next_event: null, next_events: [],
  };
  const callService = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  const manualRequests = vi.fn(() => ({
    ...schedule, configuration_revision: 2, zone_runtime: { [entityId]: manual },
  }));
  const hass: HomeAssistant = {
    language,
    states: {
      [entityId]: { state: mode, attributes: {
        friendly_name: "Attic", current_temperature: 20, temperature: 22, min_temp: 8, max_temp: 32,
        target_temp_step: 0.5, supported_features: 1, hvac_modes: published,
      } },
    },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      async sendMessagePromise<T>(message: Record<string, unknown>) {
        return (message.type === "velair/enter_manual_adjustment" ? manualRequests() : schedule) as T;
      },
      async subscribeMessage<T>(listener: (message: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule } as T);
        return () => {};
      },
    },
    callService,
  };
  return { hass, callService, manualRequests };
}

type EverydayElement = HTMLElement & { updateComplete: Promise<boolean> };

async function settle(card: VelairCard) {
  for (let turn = 0; turn < 4; turn++) {
    await card.updateComplete;
    await card.shadowRoot?.querySelector<EverydayElement>("velair-everyday-climate")?.updateComplete;
  }
}

async function mount(mock: ReturnType<typeof fixture>, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId, ...config });
  card.hass = mock.hass;
  document.body.append(card);
  await settle(card);
  const view = required<EverydayElement>(card.shadowRoot!, "velair-everyday-climate").shadowRoot!;
  return { card, view };
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

function press(element: Element, key: string) {
  return element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true }));
}

function picker(root: ParentNode, id: string) {
  return required<HTMLDetailsElement>(root, `details[data-picker="${id}"]`);
}

function trigger(root: ParentNode) {
  return required<HTMLElement>(root, "summary");
}

function option(root: ParentNode, value: string) {
  return required<HTMLButtonElement>(root, `button[data-value="${value}"]`);
}

function choose(root: HTMLDetailsElement, value: string) {
  trigger(root).click();
  expect(root.open).toBe(true);
  const choice = option(root, value);
  expect(choice.disabled).toBe(false);
  choice.click();
}

function submitAction(dialog: ParentNode) {
  return required<HTMLButtonElement>(dialog, 'footer button[type="submit"]');
}

function fill(root: ParentNode, selector: string, value: string) {
  const input = required<HTMLInputElement>(root, selector);
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return input;
}

function visibleGuidance(view: ShadowRoot) {
  return view.querySelector<HTMLElement>('#mode-policy-help[role="tooltip"].visible');
}

async function openAction(card: VelairCard, view: ShadowRoot, action: "boost" | "pause") {
  choose(picker(view, "commands"), action);
  await settle(card);
  const dialog = required<HTMLDialogElement>(view, `dialog[data-page="${action}"]`);
  expect(dialog.open).toBe(true);
  return dialog;
}

afterEach(() => document.body.replaceChildren());

describe("Everyday mode selector under Keep automatic", () => {
  it.each([["heat", "off"], ["heat", "cool"], ["cool", "heat"], ["off", "heat"]])(
    "shows guidance without applying a change from %s to %s", async (current, requested) => {
      const mock = fixture({ mode: current });
      const { card, view } = await mount(mock, { everyday_boost_from_temperature_buttons: true });
      const control = picker(view, "mode");
      choose(control, requested);
      await settle(card);

      expect(control.open).toBe(false);
      expect(option(control, current).getAttribute("aria-current")).toBe("true");
      expect(option(control, requested).getAttribute("aria-current")).not.toBe("true");
      expect(view.querySelector("dialog")?.getAttribute("data-page")).toBeUndefined();
      const guidance = visibleGuidance(view);
      expect(guidance?.id).toBe(trigger(control).getAttribute("aria-describedby"));
      expect(guidance?.textContent).toMatch(/Keep automatic.*Manual adjustment.*Overview/i);
      expect(guidance?.textContent).toMatch(/Settings\s*→\s*Attic\s*→\s*External adjustments/i);
      expect(guidance?.textContent).toMatch(/For a duration/i);
      expect(view.activeElement).toBe(trigger(control));
      press(trigger(control), "Escape");
      expect(visibleGuidance(view)).toBeNull();
      expect(view.activeElement).toBe(trigger(control));
      expect(mock.callService).not.toHaveBeenCalled();
      expect(mock.manualRequests).not.toHaveBeenCalled();
    },
  );

  it("keeps the existing choice quiet and only lists the device's published alternatives", async () => {
    const mock = fixture({ published: ["heat", "off"] });
    const { card, view } = await mount(mock);
    const control = picker(view, "mode");
    expect([...control.querySelectorAll<HTMLButtonElement>("button[data-value]")].map(button => button.dataset.value))
      .toEqual(["heat", "off"]);
    choose(control, "heat");
    await settle(card);
    expect(visibleGuidance(view)).toBeNull();
    expect(view.querySelector("dialog")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("offers a published fan mode as help even without temperature or Manual capability", async () => {
    const mock = fixture({
      published: ["heat", "off", "fan_only"], runtime: { ...automatic, manual_adjustment_allowed: false },
    });
    mock.hass.states[entityId].attributes = { friendly_name: "Attic", hvac_modes: ["heat", "off", "fan_only"] };
    const { card, view } = await mount(mock);
    choose(picker(view, "mode"), "fan_only");
    await settle(card);
    expect(visibleGuidance(view)?.textContent).toMatch(/External adjustments/);
    expect(view.querySelector("dialog")).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("uses existing Spanish settings labels when guidance falls back to English", async () => {
    const mock = fixture({ language: "es" });
    const { card, view } = await mount(mock);
    choose(picker(view, "mode"), "off");
    await settle(card);
    expect(visibleGuidance(view)?.textContent).toMatch(/Mantener automático.*Ajuste manual/i);
    expect(visibleGuidance(view)?.textContent).toMatch(/Ajustes\s*→\s*Attic\s*→\s*Ajustes externos/i);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("keeps cooling an explicit Boost draft with a finite policy", async () => {
    const mock = fixture({ policy: "for_duration" });
    const { card, view } = await mount(mock);
    choose(picker(view, "mode"), "cool");
    await settle(card);
    const dialog = required<HTMLDialogElement>(view, 'dialog[data-page="boost"]');
    expect(option(picker(dialog, "mode"), "cool").getAttribute("aria-current")).toBe("true");
    expect(visibleGuidance(view)).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("still sends a mode change directly while the device is already in Manual", async () => {
    const mock = fixture({ runtime: manual });
    const { card, view } = await mount(mock);
    choose(picker(view, "mode"), "cool");
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["climate", "set_hvac_mode", { entity_id: entityId, hvac_mode: "cool" }]]);
    expect(mock.manualRequests).not.toHaveBeenCalled();
    expect(visibleGuidance(view)).toBeNull();
    expect(view.querySelector("dialog")).toBeNull();
  });

  it("keeps the mode beside Controls when it changes from a selector to read only", async () => {
    const mock = fixture({ policy: "for_duration" });
    const { card, view } = await mount(mock);
    const bar = required(view, ".thermostat-controls[data-has-commands]");
    const summary = trigger(picker(bar, "mode"));
    const icon = required<HTMLElement>(summary, 'ha-icon[icon="mdi:fire"]');
    expect(summary.getAttribute("title")).toBeTruthy();
    icon.click();
    expect(picker(bar, "mode").open).toBe(true);
    expect(required(bar, '.controls-divider').nextElementSibling).toBe(picker(bar, "commands"));
    expect(trigger(picker(bar, "commands")).querySelector(".chevron")).not.toBeNull();

    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId, everyday_mode_control: "show" });
    await settle(card);
    const mode = required(bar, ".mode");
    expect(mode.textContent).toContain("Heat");
    expect(mode.querySelector('ha-icon[icon="mdi:fire"]')).not.toBeNull();
    expect(mode.querySelector("details, .chevron")).toBeNull();
    expect(mode.nextElementSibling?.classList.contains("controls-divider")).toBe(true);
    choose(picker(bar, "commands"), "pause");
    await settle(card);
    expect(required(view, 'dialog[data-page="pause"]')).toBeTruthy();
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("preserves the temperature step shortcut and the internal mode change in a dedicated Boost", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock, { everyday_boost_from_temperature_buttons: true });
    const increase = required<HTMLButtonElement>(view, 'button[aria-label^="Increase target temperature"]');
    increase.click();
    await settle(card);
    const shortcut = required<HTMLDialogElement>(view, 'dialog[data-page="boost"]');
    expect(required<HTMLInputElement>(shortcut, 'input[aria-label="Target temperature"]').value).toBe("22.5");
    expect(mock.callService).not.toHaveBeenCalled();
    required<HTMLButtonElement>(shortcut, ".dialog-close").click();
    await settle(card);
    expect(view.activeElement).toBe(increase);

    const dialog = await openAction(card, view, "boost");
    choose(picker(dialog, "mode"), "cool");
    fill(dialog, "#duration-amount", "2");
    await settle(card);
    expect(visibleGuidance(view)).toBeNull();
    expect(mock.callService).not.toHaveBeenCalled();
    submitAction(dialog).click();
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: entityId, temperature: 22, duration_minutes: 120, hvac_mode: "cool",
    }]]);
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });
});

describe("Everyday modal option and input interactions", () => {
  it.each([["mode", "off"], ["boost-type", "relative"], ["duration-unit", "minutes"]] as const)(
    "keeps focus until the %s option click is delivered", async (pickerId, value) => {
      const mainMode = pickerId === "mode";
      const mock = fixture(mainMode ? { runtime: manual } : {});
      const { card, view } = await mount(mock);
      const root = mainMode ? view : await openAction(card, view, "boost");
      const control = picker(root, pickerId);
      const summary = trigger(control);
      summary.focus();
      summary.click();
      const choice = option(control, value);

      // WebKit's compatibility mousedown can transfer focus before the click.
      const mouseDown = new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true });
      expect(choice.dispatchEvent(mouseDown)).toBe(false);
      expect(control.open).toBe(true);
      expect(view.activeElement).toBe(summary);
      choice.click();
      await settle(card);

      expect(control.open).toBe(false);
      expect(view.activeElement).toBe(summary);
      if (mainMode) {
        expect(mock.callService.mock.calls).toEqual([["climate", "set_hvac_mode", { entity_id: entityId, hvac_mode: "off" }]]);
      } else {
        expect(option(control, value).getAttribute("aria-current")).toBe("true");
        expect(mock.callService).not.toHaveBeenCalled();
      }
    },
  );

  it.each([
    ["boost", "boost-type", "relative"], ["boost", "mode", "cool"], ["boost", "duration-unit", "minutes"],
    ["pause", "pause-action", "turn_off_once"], ["pause", "duration-unit", "minutes"],
  ] as const)("keeps %s open on Escape from %s, then allows selecting %s", async (action, pickerId, choice) => {
    const mock = fixture();
    const { card, view } = await mount(mock);
    const dialog = await openAction(card, view, action);
    const control = picker(dialog, pickerId);
    const summary = trigger(control);
    summary.focus();

    expect(press(summary, "End")).toBe(false);
    expect(control.open).toBe(true);
    expect(view.activeElement).toBe(option(control, choice));
    expect(press(option(control, choice), "Escape")).toBe(false);
    expect(control.open).toBe(false);
    expect(view.activeElement).toBe(summary);
    expect(dialog.open).toBe(true);

    choose(control, choice);
    await settle(card);
    expect(control.open).toBe(false);
    expect(option(control, choice).getAttribute("aria-current")).toBe("true");
    expect(view.activeElement).toBe(summary);
    press(summary, "Escape");
    await settle(card);
    expect(view.querySelector("dialog")).toBeNull();
    expect(view.activeElement).toBe(option(picker(view, "commands"), action));
    expect(mock.callService).not.toHaveBeenCalled();
    expect(mock.manualRequests).not.toHaveBeenCalled();
  });

  it("describes an invalid relative input and clears the error after a correction", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock);
    const dialog = await openAction(card, view, "boost");
    choose(picker(dialog, "boost-type"), "relative");
    await settle(card);
    const offset = fill(dialog, "#boost-offset", "wrong");
    offset.focus();
    await settle(card);
    const description = view.getElementById(offset.getAttribute("aria-describedby")!);
    expect(description?.textContent).toMatch(/valid|number/i);
    expect(submitAction(dialog).disabled).toBe(true);

    fill(dialog, "#boost-offset", "-1.5");
    fill(dialog, "#duration-amount", "1");
    await settle(card);
    expect(description?.textContent).not.toMatch(/valid|number/i);
    expect(submitAction(dialog).disabled).toBe(false);
    expect(mock.callService).not.toHaveBeenCalled();
  });
});

describe("Everyday mode restrictions", () => {
  it("shows a mode selected outside the card without offering it as a destination", async () => {
    const mock = fixture({ runtime: manual });
    const { card, view } = await mount(mock, { everyday_excluded_hvac_modes: { [entityId]: ["cool"] } });
    const control = picker(view, "mode");
    expect(trigger(control).textContent).toContain("Heat");
    card.hass = { ...mock.hass, states: {
      ...mock.hass.states, [entityId]: { ...mock.hass.states[entityId], state: "cool" },
    } };
    await settle(card);
    expect(trigger(control).textContent).toContain("Cool");
    expect(trigger(control).getAttribute("aria-label")).toContain("Cool");
    expect([...control.querySelectorAll<HTMLButtonElement>("button[data-value]")].map(button => button.dataset.value))
      .toEqual(["off", "heat"]);
    choose(control, "heat");
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["climate", "set_hvac_mode", { entity_id: entityId, hvac_mode: "heat" }]]);
  });

  it.each(["off", "cool"])("requires an explicit permitted Boost mode when the thermostat reports %s", async mode => {
    const mock = fixture({ mode, published: ["off", "cool", "heat"] });
    const { card, view } = await mount(mock, {
      everyday_excluded_hvac_modes: { [entityId]: ["cool"] }, everyday_boost_from_temperature_buttons: true,
    });
    expect(required<HTMLButtonElement>(view, 'button[aria-label^="Increase target temperature"]').disabled).toBe(true);
    const dialog = await openAction(card, view, "boost");
    const control = picker(dialog, "mode");
    expect(trigger(control).textContent).toContain("Choose a mode");
    expect([...control.querySelectorAll<HTMLButtonElement>("button[data-value]")].map(button => button.dataset.value)).toEqual(["heat"]);
    expect(submitAction(dialog).disabled).toBe(true);
    choose(control, "heat");
    await settle(card);
    expect(submitAction(dialog).disabled).toBe(false);
    submitAction(dialog).click();
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: entityId, temperature: 22, duration_minutes: 60, hvac_mode: "heat",
    }]]);
  });

  it("revalidates a drafted Boost when the card's permitted modes change", async () => {
    const mock = fixture();
    const { card, view } = await mount(mock);
    const dialog = await openAction(card, view, "boost");
    choose(picker(dialog, "mode"), "cool");
    await settle(card);
    expect(submitAction(dialog).disabled).toBe(false);
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId,
      everyday_excluded_hvac_modes: { [entityId]: ["cool"] } });
    await settle(card);
    expect(trigger(picker(dialog, "mode")).textContent).toContain("Choose a mode");
    expect(submitAction(dialog).disabled).toBe(true);
    dialog.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it.each([
    { everyday_mode_control: "show" },
    { everyday_excluded_hvac_modes: { [entityId]: ["off", "cool"] } },
  ] satisfies Partial<VelairCardConfig>[])("keeps the active mode visible and prevents Pause turning off via %j", async config => {
    const mock = fixture({ policy: "for_duration" });
    const { card, view } = await mount(mock, config);
    expect(required(view, ".mode > span:last-child").textContent).toBe("Heat");
    expect(view.querySelector('.mode details[data-picker="mode"]')).toBeNull();
    const commands = picker(view, "commands");
    expect(option(commands, "boost").disabled).toBe(config.everyday_mode_control === "show");
    const dialog = await openAction(card, view, "pause");
    expect(dialog.textContent).toContain("Leave climate unchanged");
    expect(dialog.querySelector('button[data-value="turn_off"]')).toBeNull();
    expect(dialog.querySelector('button[data-value="turn_off_once"]')).toBeNull();
    submitAction(dialog).click();
    await settle(card);
    expect(mock.callService.mock.calls).toEqual([["velair", "pause_zone", {
      entity_id: entityId, duration_minutes: 60, action: "none", pause_id: "velair.card.everyday", expected_unpaused: true,
    }]]);
  });
});
