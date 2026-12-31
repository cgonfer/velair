// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import { translate } from "../../src/velair/i18n";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, ZoneRuntimeStatus } from "../../src/velair/types";

const entityId = "climate.study";
const amount = "#duration-amount";
const scalar = 'input[aria-label="Target temperature"]';
const low = 'input[aria-label="Lower target"]';
const high = 'input[aria-label="Upper target"]';

function backend(range = false, language = "en", policy: "keep_automatic" | "for_duration" = "keep_automatic", runtime?: Partial<ZoneRuntimeStatus>) {
  const schedule = {
    configured_entities: [entityId], configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running", active_overrides: {},
    next_event: null, next_events: [],
    settings: { first_weekday: "monday", zone_order: [entityId] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [entityId]: { enabled: true, schedule: {}, external_change_policy: { action: policy, duration_minutes: 60 } } },
    zone_runtime: {
      [entityId]: { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
        target_action: "set_temperature", target_temperature: 22, ...runtime },
    },
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async (_domain: string, _service: string, _payload?: Record<string, unknown>) => undefined);
  const hass = {
    callService, language, locale: { language, time_format: "24" },
    states: {
      [entityId]: { state: "heat", attributes: { friendly_name: "Study", temperature: 22, current_temperature: 21,
        hvac_modes: range ? ["off", "heat", "cool", "heat_cool"] : ["off", "heat"],
        supported_features: range ? 3 : 1, min_temp: 8, max_temp: 30, target_temp_step: 0.5,
        ...(range ? { target_temp_low: 19, target_temp_high: 24 } : {}),
      } },
    },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise: vi.fn(async () => schedule),
      subscribeMessage: vi.fn(async (listener: (value: unknown) => void, message: { type: string }) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      }),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, callService };
}

type CardView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function find<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  expect(found, `missing ${selector}`).not.toBeNull();
  return found!;
}

async function mount(mock: ReturnType<typeof backend>) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: entityId });
  card.hass = mock.hass;
  document.body.append(card);
  const settle = async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      await card.updateComplete;
      await card.shadowRoot?.querySelector<CardView>("velair-everyday-climate")?.updateComplete;
    }
  };
  await settle();
  return { settle, view: find<CardView>(card.shadowRoot!, "velair-everyday-climate").shadowRoot };
}

function picker(root: ParentNode, name: string) {
  return find<HTMLDetailsElement>(root, `details[data-picker="${name}"]`);
}

function trigger(control: HTMLDetailsElement) {
  return find<HTMLElement>(control, "summary");
}

function row(control: HTMLDetailsElement, value: string) {
  return find<HTMLButtonElement>(control, `button[data-value="${value}"]`);
}

function choose(root: ParentNode, name: string, value: string) {
  const control = picker(root, name);
  trigger(control).click();
  expect(control.open).toBe(true);
  row(control, value).click();
  expect(control.open).toBe(false);
}

function checkChoice(root: ParentNode, name: string, value: string) {
  const control = picker(root, name);
  const current = row(control, value);
  expect([...control.querySelectorAll('[aria-current="true"]')]).toEqual([current]);
  expect([...control.querySelectorAll('ha-icon[icon="mdi:check"]')]).toEqual([
    find(current, 'ha-icon[icon="mdi:check"][aria-hidden="true"]'),
  ]);
}

function input(root: ParentNode, selector: string, value?: string) {
  const field = find<HTMLInputElement>(root, selector);
  if (value !== undefined) {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return field.value;
}

function press(element: Element, key: string) {
  return element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

async function command(ui: Awaited<ReturnType<typeof mount>>, action: string) {
  const control = picker(ui.view, "commands");
  const commands = trigger(control);
  commands.click();
  expect(control.open).toBe(true);
  row(control, action).click();
  await ui.settle();
  return { commands, dialog: find<HTMLElement>(ui.view, '[role="dialog"]') };
}

afterEach(() => document.body.replaceChildren());

describe("Everyday Use selection and draft acceptance", () => {
  it("edits an active Boost from its name or time, and cancels it directly from the same chip", async () => {
    const mock = backend(false, "es", "keep_automatic", {
      state: "boost", target_hvac_mode: "heat", until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const ui = await mount(mock);
    const chip = find(ui.view, '.override-chip[data-kind="boost"]');
    const stop = find<HTMLButtonElement>(chip, ".override-action");
    expect(Array.from(chip.children, (element) => element.tagName)).toEqual(["BUTTON", "BUTTON"]);
    expect(stop.getAttribute("aria-label")).toBe("Cancelar refuerzo");

    for (const selector of ["strong", "span"]) {
      find<HTMLElement>(chip, `button.override > ${selector}`).click();
      await ui.settle();
      const dialog = find(ui.view, 'dialog[data-page="boost"]');
      find<HTMLButtonElement>(dialog, ".dialog-close").click();
      await ui.settle();
    }
    expect(mock.callService).not.toHaveBeenCalled();

    const request = Promise.withResolvers<void>();
    mock.callService.mockReturnValueOnce(request.promise);
    stop.click();
    stop.click();
    await ui.settle();
    expect(stop.disabled).toBe(true);
    expect(ui.view.querySelector("dialog")).toBeNull();
    expect(mock.callService.mock.calls).toEqual([["velair", "cancel_boost", { entity_id: entityId }]]);
    request.resolve();
    await vi.waitFor(() => expect(stop.disabled).toBe(false));
  });

  it("discards edits with Close, reopens Controls, and offers a separate action to stop an active Boost", async () => {
    const mock = backend(false, "en", "keep_automatic", {
      state: "boost", target_hvac_mode: "heat", until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const ui = await mount(mock);
    const { dialog } = await command(ui, "boost");
    const actions = [...dialog.querySelectorAll(".form-actions button")];
    expect(actions.map(button => button.textContent?.trim())).toEqual(["Cancel boost", "Apply"]);
    input(dialog, amount, "4");
    await ui.settle();

    find<HTMLButtonElement>(dialog, ".dialog-close").click();
    const commands = picker(ui.view, "commands");
    const boost = row(commands, "boost");
    await vi.waitFor(() => {
      expect(ui.view.querySelector('[role="dialog"]')).toBeNull();
      expect(commands.open).toBe(true);
      expect(ui.view.activeElement).toBe(boost);
    });
    expect(mock.callService).not.toHaveBeenCalled();

    boost.click();
    await ui.settle();
    const reopened = find(ui.view, '[role="dialog"]');
    expect(input(reopened, amount)).not.toBe("4");
    find<HTMLButtonElement>(reopened, ".form-actions .stop").click();
    await ui.settle();
    expect(mock.callService.mock.calls).toEqual([["velair", "cancel_boost", { entity_id: entityId }]]);
  });

  it("selects the Boost duration on focus and tap so it can be replaced without clearing the draft", async () => {
    const mock = backend();
    const ui = await mount(mock);
    const { dialog } = await command(ui, "boost");
    const field = find<HTMLInputElement>(dialog, amount);
    field.focus();
    expect(field.value).toBe("1");
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1]);

    input(dialog, amount, "12");
    await ui.settle();
    field.setSelectionRange(1, 1);
    field.click();
    expect(field.value).toBe("12");
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 2]);
    expect(mock.callService).not.toHaveBeenCalled();

    field.setRangeText("2", 0, 2, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await ui.settle();
    find<HTMLButtonElement>(dialog, 'button[type="submit"]').click();
    await ui.settle();
    expect(mock.callService).toHaveBeenCalledWith("velair", "boost", expect.objectContaining({ duration_minutes: 120 }));
  });

  it("uses the same disclosure for the Velair commands and the mode choices", async () => {
    const mock = backend();
    const ui = await mount(mock);
    expect(ui.view.querySelector(".override-action")).toBeNull();
    const commands = picker(ui.view, "commands");
    const mode = picker(ui.view, "mode");
    expect(trigger(commands).querySelector('ha-icon[icon="mdi:format-list-bulleted"]')).not.toBeNull();
    expect([...commands.querySelectorAll(".selection-row")].map(option => [
      option.textContent?.trim(), option.querySelector("ha-icon")?.getAttribute("icon"),
    ])).toEqual([
      ["Manual", "mdi:hand-back-right-outline"],
      ["Boost", "mdi:lightning-bolt"],
      ["Pause", "mdi:pause-circle"],
    ]);

    trigger(mode).click();
    expect(mode.open).toBe(true);
    trigger(commands).click();
    expect(mode.open).toBe(false);
    expect(commands.open).toBe(true);
    expect(ui.view.querySelector('[role="dialog"]')).toBeNull();
    expect(press(trigger(commands), "ArrowDown")).toBe(false);
    expect(ui.view.activeElement).toBe(row(commands, "manual"));
    await vi.waitFor(() => {
      find(ui.view, ".everyday").dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
      expect(commands.open).toBe(false);
    });
    expect(ui.view.activeElement).toBe(trigger(commands));
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("retains separate fixed targets and a shared duration through the Boost selectors", async () => {
    const mock = backend(true, "en", "for_duration");
    const ui = await mount(mock);
    checkChoice(ui.view, "mode", "heat");
    choose(ui.view, "mode", "cool");
    await ui.settle();
    const dialog = find<HTMLElement>(ui.view, '[role="dialog"]');
    expect(find(dialog, "#dialog-title").textContent).toBe("Temporarily switch to cool");
    expect(dialog.querySelector(".boost-mode")).toBeNull();
    checkChoice(dialog, "mode", "cool");
    checkChoice(dialog, "boost-type", "fixed");
    input(dialog, scalar, "23.5");
    input(dialog, amount, "1.25");

    choose(dialog, "boost-type", "relative");
    await ui.settle();
    checkChoice(dialog, "boost-type", "relative");
    input(dialog, "#boost-offset", "-1.5");
    choose(dialog, "duration-unit", "minutes");
    await ui.settle();
    checkChoice(dialog, "duration-unit", "minutes");
    expect(input(dialog, amount)).toBe("75");
    choose(dialog, "boost-type", "fixed");
    await ui.settle();
    expect(input(dialog, scalar)).toBe("23.5");
    choose(dialog, "boost-type", "relative");
    await ui.settle();
    expect(input(dialog, "#boost-offset")).toBe("-1.5");
    choose(dialog, "boost-type", "fixed");
    await ui.settle();

    choose(dialog, "mode", "");
    await ui.settle();
    expect(find(dialog, "#dialog-title").textContent).toBe("Boost");
    checkChoice(dialog, "mode", "");
    checkChoice(dialog, "boost-target", "single");
    choose(dialog, "boost-target", "range");
    await ui.settle();
    input(dialog, low, "18.5");
    input(dialog, high, "25");
    choose(dialog, "boost-target", "single");
    await ui.settle();
    expect(input(dialog, scalar)).toBe("23.5");
    choose(dialog, "boost-target", "range");
    await ui.settle();
    checkChoice(dialog, "boost-target", "range");
    expect(input(dialog, low)).toBe("18.5");
    expect(input(dialog, high)).toBe("25");

    expect(mock.callService).not.toHaveBeenCalled();
    find<HTMLButtonElement>(dialog, 'button[type="submit"]').click();
    await ui.settle();
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: entityId, duration_minutes: 75, target_temp_low: 18.5, target_temp_high: 25,
    }]]);
    await vi.waitFor(() => expect(ui.view.querySelector('[role="dialog"]')).toBeNull());
  });

  it("explains the timed mode change and keeps the normal title for a Boost opened from Controls", async () => {
    const mock = backend(true, "es", "for_duration");
    const ui = await mount(mock);
    choose(ui.view, "mode", "cool");
    await ui.settle();
    const dialog = find<HTMLElement>(ui.view, '[role="dialog"]');
    const title = find(dialog, "#dialog-title");
    const preview = find(dialog, ".end-preview");
    expect(title.textContent).toBe("Cambiar a frío temporalmente");
    expect(preview.textContent).toMatch(/Hasta [\s\S]+\. Después, se retoma el horario\./);

    choose(dialog, "mode", "heat");
    await ui.settle();
    expect(title.textContent).toBe("Cambiar a calor temporalmente");
    const originalEnd = preview.textContent;
    input(dialog, amount, "2");
    await ui.settle();
    expect(preview.textContent).not.toBe(originalEnd);
    expect(preview.textContent).toContain("Después, se retoma el horario.");

    press(title, "Escape");
    await ui.settle();
    expect(ui.view.querySelector('[role="dialog"]')).toBeNull();
    const controls = trigger(picker(ui.view, "commands"));
    expect(controls.getAttribute("aria-label")).toBe("Controles");
    const label = find<HTMLElement>(controls, "span");
    expect(label.textContent).toBe("Controles");
    label.click();
    expect(picker(ui.view, "commands").open).toBe(true);
    row(picker(ui.view, "commands"), "boost").click();
    await ui.settle();
    const boost = find(ui.view, '[role="dialog"]');
    expect(find(boost, "#dialog-title").textContent).toBe("Refuerzo");
    expect(find(boost, ".end-preview").textContent).not.toContain("se retoma el horario");
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it.each([
    { mode: "heat", state: "heat", label: "Heat", target: { temperature: 22 } },
    { mode: "cool", state: "cool", label: "Cool", target: { temperature: 22 } },
    { mode: "heat_cool", state: "heat_cool", label: "Heat/cool", target: { target_temp_low: 19, target_temp_high: 24 } },
    { mode: "cool", state: "off", label: "Cool", target: { temperature: 22 } },
  ])("shows the only Boost mode ($mode) as text when the thermostat is $state", async ({ mode, state, label, target }) => {
    const mock = backend(mode === "heat_cool");
    const climate = mock.hass.states[entityId];
    climate.state = state;
    climate.attributes.hvac_modes = ["off", mode];

    const ui = await mount(mock);
    const { dialog } = await command(ui, "boost");
    expect(dialog.querySelector('[data-picker="mode"]')).toBeNull();
    const display = find<HTMLElement>(dialog, ".boost-mode");
    expect(display.textContent?.trim()).toBe(label);
    expect(display.previousElementSibling?.textContent).toBe("Mode");
    expect(find(display, "ha-icon").getAttribute("data-value")).toBe(mode);
    expect(mock.callService).not.toHaveBeenCalled();

    find<HTMLButtonElement>(dialog, 'button[type="submit"]').click();
    await ui.settle();
    expect(mock.callService.mock.calls).toEqual([["velair", "boost", {
      entity_id: entityId, duration_minutes: 60, hvac_mode: mode, ...target,
    }]]);
  });

  it("closes only the open choice on Escape and returns from a canceled Boost without writing", async () => {
    const mock = backend();
    const ui = await mount(mock);
    const { commands, dialog } = await command(ui, "boost");
    expect(dialog.querySelector('details[data-picker="boost-target"]')).toBeNull();
    input(dialog, scalar, "23.5");
    const type = picker(dialog, "boost-type");
    const unit = picker(dialog, "duration-unit");
    trigger(type).focus();
    expect(press(trigger(type), "End")).toBe(false);
    expect(ui.view.activeElement).toBe(row(type, "relative"));
    expect(type.open).toBe(true);
    expect(press(row(type, "relative"), "Escape")).toBe(false);
    expect(type.open).toBe(false);
    expect(ui.view.activeElement).toBe(trigger(type));
    expect(input(dialog, scalar)).toBe("23.5");

    trigger(type).click();
    trigger(unit).click();
    expect(type.open).toBe(false);
    expect(unit.open).toBe(true);
    await vi.waitFor(() => {
      find<HTMLInputElement>(dialog, amount).dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
      expect(unit.open).toBe(false);
    });
    checkChoice(dialog, "boost-type", "fixed");
    checkChoice(dialog, "duration-unit", "hours");
    expect(input(dialog, scalar)).toBe("23.5");
    press(trigger(unit), "Escape");
    await ui.settle();
    const commandPicker = picker(ui.view, "commands");
    expect(commandPicker.open).toBe(true);
    expect(ui.view.querySelector('[role="dialog"]')).toBeNull();
    const boost = row(commandPicker, "boost");
    expect(ui.view.activeElement).toBe(boost);
    press(boost, "Escape");
    await ui.settle();
    expect(commandPicker.open).toBe(false);
    expect(ui.view.querySelector('[role="dialog"]')).toBeNull();
    expect(ui.view.activeElement).toBe(commands);
    expect(mock.callService).not.toHaveBeenCalled();
  });

  it("keeps a selected Spanish Pause action and sends the exact round-trip duration", async () => {
    const mock = backend(false, "es");
    const ui = await mount(mock);
    const { dialog } = await command(ui, "pause");
    const action = picker(dialog, "pause-action");
    expect(row(action, "none").textContent).toContain("Mantener el clima sin cambios");
    expect(row(action, "turn_off").textContent).toContain(translate("es", "zonePauseKeepOff"));
    expect(row(action, "turn_off_once").textContent).toContain(translate("es", "zonePauseTurnOffOnce"));
    choose(dialog, "pause-action", "turn_off");
    await ui.settle();
    choose(dialog, "duration-unit", "minutes");
    await ui.settle();
    input(dialog, amount, "61");
    choose(dialog, "duration-unit", "hours");
    await ui.settle();
    choose(dialog, "duration-unit", "minutes");
    await ui.settle();
    checkChoice(dialog, "pause-action", "turn_off");
    checkChoice(dialog, "duration-unit", "minutes");
    expect(trigger(action).getAttribute("aria-label")).toContain(translate("es", "zonePauseKeepOff"));
    expect(input(dialog, amount)).toBe("61");
    expect(mock.callService).not.toHaveBeenCalled();

    find<HTMLButtonElement>(dialog, 'button[type="submit"]').click();
    await ui.settle();
    expect(mock.callService.mock.calls).toEqual([["velair", "pause_zone", {
      entity_id: entityId, action: "turn_off", duration_minutes: 61, pause_id: "velair.card.everyday", expected_unpaused: true,
    }]]);
    await vi.waitFor(() => expect(ui.view.querySelector('[role="dialog"]')).toBeNull());
  });
});
