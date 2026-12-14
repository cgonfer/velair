// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const office = "climate.office";
const loft = "climate.loft";
const unconfigured = "climate.garage";
const dots = ".thermostat-activity-dot";
const activityToggle = 'input[name="everyday_show_thermostat_activity"]';

function thermostat(name: string, state: string, activity?: string): HassState {
  return {
    state,
    attributes: {
      friendly_name: name, hvac_modes: ["off", "heat", "cool"], hvac_action: activity,
      current_temperature: 22, temperature: 21, min_temp: 8, max_temp: 30,
      target_temp_step: 0.5, supported_features: 1,
    },
  };
}

function fixture(language = "en") {
  const states = {
    [office]: thermostat("Office", "heat_cool", "heating"),
    [loft]: thermostat("North-facing attic heat pump", "heat_cool", "cooling"),
    [unconfigured]: thermostat("Garage", "heat", "heating"),
  };
  const runtime: ZoneRuntimeStatus = {
    state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
    target_action: "set_temperature", target_temperature: 21,
  };
  const schedule = {
    configured_entities: [office, loft], configuration_revision: 1,
    global: { mode: "auto" }, operational_status: "running",
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    active_overrides: {}, next_events: [], next_event: null,
    settings: { first_weekday: "monday", zone_order: [office, loft] },
    zones: { [office]: { enabled: true, schedule: {} }, [loft]: { enabled: true, schedule: {} } },
    zone_runtime: {
      [office]: { ...runtime, state: "boost", target_hvac_mode: "cool" },
      [loft]: runtime,
    },
  } as unknown as ScheduleResponse;
  const callService = vi.fn(async () => undefined);
  const sendMessagePromise = vi.fn(async (_message: { type: string }) => schedule);
  const hass = {
    states, callService, language, locale: { language, time_format: "24" },
    config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
    connection: {
      sendMessagePromise,
      subscribeMessage: vi.fn(async (
        listener: (message: { loaded: boolean; schedule: ScheduleResponse }) => void,
        message: { type: string },
      ) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      }),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, callService, sendMessagePromise };
}

function config(overrides: Partial<VelairCardConfig> = {}): VelairCardConfig {
  return {
    type: "custom:velair-card", view: "climate-everyday", entities: [office, loft],
    everyday_thermostat_transition: "instant", ...overrides,
  };
}

function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  expect(found, `Missing ${selector}`).not.toBeNull();
  return found!;
}

function mountCard(hass: HomeAssistant, settings = config()) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(settings);
  card.hass = hass;
  document.body.append(card);
  return card;
}

async function everydayRoot(card: VelairCard) {
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot).toBeTruthy());
  const view = element<HTMLElement & { updateComplete: Promise<boolean> }>(card.shadowRoot!, "velair-everyday-climate");
  await view.updateComplete;
  return view.shadowRoot!;
}

function button(root: ParentNode, entity: string) {
  return element<HTMLButtonElement>(root, `button[data-thermostat="${entity}"]`);
}

function expectStatus(button: HTMLButtonElement, name: string, activity: string, status: string) {
  const marker = element<HTMLElement>(button, dots);
  expect(marker.dataset.thermostatActivity).toBe(activity);
  expect(marker.getAttribute("aria-hidden")).toBe("true");
  expect(marker.tabIndex).toBe(-1);
  expect(button.textContent?.trim()).toBe(name);
  expect(button.getAttribute("aria-label")).toBe(`${name}, ${status}`);
}

function expectReadOnly(mock: ReturnType<typeof fixture>) {
  expect(mock.callService).not.toHaveBeenCalled();
  expect(mock.sendMessagePromise.mock.calls.map(([message]) => message.type).every(
    type => type === "velair/get_schedule",
  )).toBe(true);
}

afterEach(() => document.body.replaceChildren());

describe("Everyday thermostat activity dots", () => {
  it.each(["scroll", "wrap"] as const)("keeps %s selection and focus while unselected equipment reports change", async layout => {
    const mock = fixture();
    const settings = { everyday_thermostat_layout: layout, everyday_thermostat_names: { [loft]: "Attic heat pump" } };
    const card = mountCard(mock.hass, config({ ...settings, everyday_show_thermostat_activity: true }));
    const legacy = mountCard(mock.hass, config(settings));
    const root = await everydayRoot(card);
    const legacyRoot = await everydayRoot(legacy);
    const officeTab = button(root, office);
    const loftTab = button(root, loft);

    expect(element(root, "nav").getAttribute("data-layout")).toBe(layout);
    expect(root.querySelectorAll(dots)).toHaveLength(2);
    expect(legacyRoot.querySelectorAll(dots)).toHaveLength(0);
    expect(root.querySelectorAll("nav button")).toHaveLength(legacyRoot.querySelectorAll("nav button").length);
    expect(element(root, ".everyday").getAttribute("data-override")).toBe("boost");
    expectStatus(officeTab, "Office", "heat", "Heating");
    expectStatus(loftTab, "Attic heat pump", "cool", "Cooling");
    expect(officeTab.getAttribute("aria-pressed")).toBe("true");
    expect(loftTab.getAttribute("aria-pressed")).toBe("false");
    loftTab.focus();
    expect(root.activeElement).toBe(loftTab);

    const publishLoft = async (state: HassState | undefined, group: string, label: string) => {
      const { [loft]: previous, ...others } = mock.hass.states;
      card.hass = { ...mock.hass, states: state ? { ...others, [loft]: state } : others };
      await vi.waitFor(() => expectStatus(button(root, loft), "Attic heat pump", group, label));
      expect(button(root, loft)).toBe(loftTab);
      expect(root.activeElement).toBe(loftTab);
      expect(officeTab.getAttribute("aria-pressed")).toBe("true");
      expectStatus(officeTab, "Office", "heat", "Heating");
    };

    await publishLoft(thermostat("North-facing attic heat pump", "heat_cool", "idle"), "idle", "Idle");
    await publishLoft(thermostat("North-facing attic heat pump", "heat"), "idle", "Idle");
    await publishLoft(thermostat("North-facing attic heat pump", "heat", "off"), "idle", "Idle");
    await publishLoft(thermostat("North-facing attic heat pump", "off", "heating"), "off", "Off");
    await publishLoft(thermostat("North-facing attic heat pump", "unavailable", "heating"), "off", "Unavailable");
    await publishLoft(undefined, "off", "Unavailable");
    await publishLoft(thermostat("North-facing attic heat pump", "cool", "preheating"), "heat", "Heating");

    loftTab.click();
    await vi.waitFor(() => expect(loftTab.getAttribute("aria-pressed")).toBe("true"));
    expect(officeTab.getAttribute("aria-pressed")).toBe("false");
    expect(root.activeElement).toBe(loftTab);
    expect(element(root, ".everyday").getAttribute("data-halo")).toBe("heat");
    expectReadOnly(mock);
  });

  it("only offers activity for multiple managed thermostats and preserves a saved opt-in through the editor", async () => {
    const mock = fixture("es");
    const initial = config({ entities: [office, unconfigured] });
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    let saved = initial;
    editor.addEventListener("config-changed", (event: Event) => {
      saved = (event as CustomEvent<{ config: VelairCardConfig }>).detail.config;
    });
    editor.setConfig(initial);
    editor.hass = mock.hass;
    document.body.append(editor);

    const loftSelection = '.zone-row input[aria-label="North-facing attic heat pump"]';
    await vi.waitFor(() => expect(editor.shadowRoot?.querySelector(loftSelection)).toBeTruthy());
    const root = editor.shadowRoot!;
    const loftVisibility = element<HTMLInputElement>(root, loftSelection);
    expect(loftVisibility.checked).toBe(false);
    expect(root.querySelector(activityToggle)).toBeNull();

    loftVisibility.click();
    await editor.updateComplete;
    const activity = element<HTMLInputElement>(root, activityToggle);
    expect(activity.checked).toBe(false);
    expect(activity.closest("label")?.textContent?.trim()).toBe("Mostrar actividad junto a los nombres de los termostatos");
    activity.click();
    await editor.updateComplete;
    expect(saved.everyday_show_thermostat_activity).toBe(true);

    loftVisibility.click();
    await editor.updateComplete;
    expect(root.querySelector(activityToggle)).toBeNull();
    expect(saved.everyday_show_thermostat_activity).toBe(true);
    const single = mountCard(mock.hass, saved);
    const singleView = await everydayRoot(single);
    expect(singleView.querySelector("nav")).toBeNull();
    expect(singleView.querySelectorAll(dots)).toHaveLength(0);

    editor.setConfig(JSON.parse(JSON.stringify(saved)) as VelairCardConfig);
    await editor.updateComplete;
    element<HTMLInputElement>(root, loftSelection).click();
    await editor.updateComplete;
    expect(element<HTMLInputElement>(root, activityToggle).checked).toBe(true);
    const enabledView = await everydayRoot(mountCard(mock.hass, saved));
    const explicitOffView = await everydayRoot(mountCard(mock.hass, { ...saved, everyday_show_thermostat_activity: false }));
    expect(enabledView.querySelectorAll(dots)).toHaveLength(2);
    expectStatus(button(enabledView, office), "Office", "heat", "Calentando");
    expectStatus(button(enabledView, loft), "North-facing attic heat pump", "cool", "Enfriando");
    expect(explicitOffView.querySelectorAll(dots)).toHaveLength(0);

    editor.setConfig(config({ entities: [], everyday_show_thermostat_activity: true }));
    await editor.updateComplete;
    expect(root.querySelector(activityToggle)).toBeNull();
    expectReadOnly(mock);
  });
});
