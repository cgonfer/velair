// @vitest-environment jsdom
/**
 * Fresh requirements-first QA. Scenarios S1-S8 and identity validity clarification
 * were sent to the parent before source or feature-test inspection. Existing
 * view-host fixture shape is reused; expected UI values are requirement-derived.
 * jsdom interaction assertions do not constitute browser appearance evidence.
 */
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../src/velair/i18n";
import type { TranslationKey } from "../../src/velair/translations";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { EffectiveNextEvent, ScheduleEvent } from "../../src/velair/types";
import { renderPresetReference } from "../../src/velair/views/preset-reference";
import { dismissInlineHelpWithin } from "../../src/velair/views/inline-help";
import { renderOverviewZones, renderNextEvents } from "../../src/velair/views/overview-view";
import { renderClimateCard } from "../../src/velair/views/climate-card-view";
import { renderPlannedReturnPreparation } from "../../src/velair/views/planned-return-preparation-view";

const entity = "climate.icon_qa";
const active = { preset_key: "active_identity_key", preset_name: "Active winter identity" };
const future = { preset_key: "future_identity_key", preset_name: "Future summer identity" };
const fullName = "Llegada & relax <family> — calefacción 🌡️ para todos los fines de semana";
const t = (key: TranslationKey, values?: Record<string, string | number>) => translate("en", key, values);
const mounts: HTMLElement[] = [];
function mount(template: unknown) {
  const root = document.createElement("div"); document.body.append(root);
  render(template, root); mounts.push(root); return root;
}
afterEach(() => {
  for (const root of mounts.splice(0)) { dismissInlineHelpWithin(root); render(null, root); root.remove(); }
  vi.useRealTimers(); vi.restoreAllMocks();
});
function host(): VelairViewHost {
  return {
    hass: { config: { time_zone: "UTC" }, states: { [entity]: { state: "heat", attributes: {
      friendly_name: "QA room", current_temperature: 18, temperature: 21, min_temp: 7, max_temp: 35,
      target_temp_step: 0.5, supported_features: 1, hvac_modes: ["off", "heat", "cool", "heat_cool"],
    } } } },
    _config: { view: "climate", selected_entity: entity, climate_show_timeline: false },
    _data: { configured_entities: [entity], temperature_unit: "°C", home_assistant_temperature_unit: "°C",
      temperature_migration: { required: false }, global: { mode: "auto" }, settings: { first_weekday: "monday", zone_order: [] },
      zones: { [entity]: { enabled: true, schedule: {} } }, operational_status: "running", active_overrides: {},
      next_event: null, next_events: [], modes: [], profiles: [],
      zone_runtime: { [entity]: { state: "scheduled", control_mode: "automatic", target_temperature: 21,
        hvac_mode: "heat", manual_adjustment_allowed: true, ...active } },
    },
    _t: t, _language: () => "en", _formatTemperature: (value: number) => `${value} °C`, _temperatureUnit: () => "°C",
    _formatDateTime: (value: string) => value, _formatScheduleTime: (value: string) => value,
    _formatEventAction: (event: ScheduleEvent) => event.action === "turn_off" ? "Turn off" : event.target_temp_low != null
      ? `${event.target_temp_low}–${event.target_temp_high} °C` : event.temperature != null ? `${event.temperature} °C` : "Mode/options change",
    _formatEventMode: (event: ScheduleEvent) => event.hvac_mode ?? "", _friendlyEntityName: () => "QA room",
    _orderedZoneIds: (ids: string[]) => ids, _visibleZoneIds: (ids: string[]) => ids,
    _shortWeekdayName: (day: string) => day.slice(0, 3), _weekdayName: (day: string) => day,
    _modeLabel: (value: string) => value, _hvacActionLabel: (value: string) => value,
    _schedulerModeLabel: (value: string) => value, _schedulerStatusLabel: (value: string) => value,
    _currentTimelineNow: () => new Date("2026-12-07T18:00:00Z"),
    _entityTemperatureLimits: () => [7, 35], _entityTemperatureStep: () => 0.5,
    _entityFanModeOptions: () => [], _entityPresetModeOptions: () => [], _entitySwingModeOptions: () => [],
    _entitySwingHorizontalModeOptions: () => [], _entityHumidityLimits: () => undefined, _climateSupportedModes: () => ["heat", "cool", "heat_cool"],
    _manualControlActions: {}, _adjustClimateCardTarget: vi.fn(), _enterManualAdjustment: vi.fn(),
    _resumeAutomaticControl: vi.fn(), _setClimateCardHvacMode: vi.fn(), _openClimateEntity: vi.fn(),
    _openEntityHistory: vi.fn(), _openClimateCardBoost: vi.fn(), _openClimateCardPause: vi.fn(),
    _navigateToVelair: vi.fn(), _runClimateCardService: vi.fn(), _showOverviewTimelineDetail: vi.fn(),
    _clearOverviewTimelineDetail: vi.fn(), _handleClimateCardActionsScroll: vi.fn(), requestUpdate: vi.fn(),
  } as unknown as VelairViewHost;
}
function trigger(root: ParentNode) { return root.querySelector<HTMLButtonElement>(".preset-reference button")!; }
function popup(root: ParentNode) { return root.querySelector<HTMLElement>(".preset-reference [role=tooltip]")!; }
function assertIconOnly(root: ParentNode, expectedName: string) {
  const button = trigger(root); expect(button).not.toBeNull();
  expect(button.textContent?.trim()).toBe("");
  expect(button.querySelectorAll("ha-icon")).toHaveLength(1);
  expect(button.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:thermometer-lines");
  expect(button.getAttribute("aria-label")).toBe(`Preset: ${expectedName}`);
  expect(root.querySelector(".preset-reference-name, .preset-reference-key")).toBeNull();
  return button;
}
function pointer(type: string, pointerType = "mouse") {
  const event = new Event(type, { bubbles: true, composed: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  return event;
}

describe("independent icon-only preset acceptance", () => {
  it.each(["en", "es"] as const)("opens translated %s popup with the entire escaped long name", language => {
    const localized = (key: TranslationKey, values?: Record<string, string | number>) => translate(language, key, values);
    const root = mount(renderPresetReference(localized, { preset_key: "family", preset_name: fullName }));
    const button = assertIconOnly(root, fullName);
    expect(popup(root).classList.contains("visible")).toBe(false);
    button.click();
    expect(popup(root).classList.contains("visible")).toBe(true);
    expect(popup(root).textContent).toBe(`Preset: ${fullName}`);
    expect(popup(root).querySelector("family")).toBeNull();
    expect(button.getAttribute("aria-controls")).toBe(popup(root).id);
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("preserves focus opening, Escape focus restoration, tap toggle and outside dismissal", () => {
    const root = mount(renderPresetReference(t, active)); const button = trigger(root);
    button.focus(); expect(document.activeElement).toBe(button);
    expect(popup(root).classList.contains("visible")).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    button.dispatchEvent(pointer("pointerenter", "touch"));
    button.click(); expect(popup(root).classList.contains("visible")).toBe(true);
    button.click(); expect(popup(root).classList.contains("visible")).toBe(false);
    button.click(); document.body.dispatchEvent(pointer("pointerdown"));
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on deliberate mouse hover, cancels departed hover and ignores touch hover", () => {
    vi.useFakeTimers();
    const root = mount(renderPresetReference(t, active)); const button = trigger(root);
    button.dispatchEvent(pointer("pointerenter"));
    vi.advanceTimersByTime(499); expect(popup(root).classList.contains("visible")).toBe(false);
    button.dispatchEvent(pointer("pointerleave")); vi.advanceTimersByTime(1000);
    expect(popup(root).classList.contains("visible")).toBe(false);
    button.dispatchEvent(pointer("pointerenter", "touch")); vi.advanceTimersByTime(1000);
    expect(popup(root).classList.contains("visible")).toBe(false);
    button.dispatchEvent(pointer("pointerenter")); vi.advanceTimersByTime(500);
    expect(popup(root).classList.contains("visible")).toBe(true);
    button.dispatchEvent(pointer("pointerleave")); expect(popup(root).classList.contains("visible")).toBe(false);
  });

  it.each([undefined, null, {}, { preset_key: "x" }, { preset_name: "x" },
    { preset_key: " ", preset_name: "x" }, { preset_key: "x", preset_name: "\n\t" },
    { preset_key: 12, preset_name: "x" }, { preset_key: "x", preset_name: {} }])("rejects invalid identity %j", identity => {
    const root = mount(renderPresetReference(t, identity));
    expect(root.querySelector("button, [role=tooltip], ha-icon")).toBeNull();
  });

  it("does not leave a stale open name when the backend changes identity", () => {
    const root = mount(renderPresetReference(t, active)); trigger(root).click();
    render(renderPresetReference(t, future), root);
    expect(root.textContent).not.toContain(active.preset_name);
    expect(popup(root).classList.contains("visible")).toBe(false);
    assertIconOnly(root, future.preset_name).click();
    expect(popup(root).textContent).toBe("Preset: Future summer identity");
  });

  it.each([{}, { climate_show_timeline: true }, { climate_show_name: false, climate_show_operation: false },
    { climate_show_thermostat_controls: false }, { climate_show_target_control: false, climate_show_hvac_mode_control: false }])(
    "removes identity from climate card configuration %j", config => {
      const view = host(); Object.assign(view._config, config);
      const root = mount(renderClimateCard(view, entity));
      expect(root.querySelector(".preset-reference")).toBeNull();
      expect(root.textContent).not.toContain(active.preset_name);
      expect(root.textContent).not.toContain(active.preset_key);
      expect(root.querySelector(`[aria-label*="${active.preset_name}"]`)).toBeNull();
    });

  it.each(["heat", "cool"])("keeps %s nominal objective and icon while physical target differs", mode => {
    const view = host(); view.hass!.states[entity].state = mode;
    Object.assign(view._data!.zone_runtime![entity], { hvac_mode: mode, applied_temperature: 23 });
    const before = JSON.stringify(view._data);
    const root = mount(renderOverviewZones(view, [entity]));
    const button = assertIconOnly(root, active.preset_name);
    expect(button.closest(".overview-zone-metric")?.textContent).toContain("21 °C");
    expect(root.textContent).toContain("23 °C"); button.click();
    expect(JSON.stringify(view._data)).toBe(before);
    expect(view._runClimateCardService).not.toHaveBeenCalled();
    expect(view._adjustClimateCardTarget).not.toHaveBeenCalled();
  });

  it.each([
    { target_action: "turn_off", expected: "Off" },
    { target_action: "set_climate_options", expected: "Climate options" },
    { target_action: "set_hvac_mode", target_hvac_mode: "cool", expected: "cool" },
  ])("retains the current nonthermal objective %j beside its icon", config => {
    const view = host(); const { expected, ...action } = config;
    Object.assign(view._data!.zone_runtime![entity], action, { target_temperature: undefined, applied_temperature: 23 });
    const root = mount(renderOverviewZones(view, [entity]));
    const objective = assertIconOnly(root, active.preset_name).closest(".overview-zone-metric")!;
    expect(objective.textContent).toContain(expected);
    expect(objective.textContent).not.toContain("21 °C");
    expect(objective.textContent).not.toContain("23 °C");
  });

  it.each([
    { action: "set_temperature", temperature: 25, hvac_mode: "cool", expected: "25 °C" },
    { action: "set_temperature", target_temp_low: 19, target_temp_high: 24, hvac_mode: "heat_cool", expected: "19–24 °C" },
    { action: "turn_off", expected: "Turn off" },
    { action: "set_climate_options", expected: "Mode/options change" },
  ])("uses future provenance beside next action %j", config => {
    const view = host(); const { expected, ...action } = config;
    view._data!.next_effective_events = [{ entity_id: entity, source: "weekly_schedule", phase: "scheduled",
      when: "2026-12-07T19:00:00Z", ...future,
      event: { entity_id: entity, when: "2026-12-07T19:00:00Z", start: "19:00", weekday: "monday", ...action },
    } as EffectiveNextEvent];
    const root = mount(renderNextEvents(view)); const button = assertIconOnly(root, future.preset_name);
    expect(button.closest(".event-target")?.textContent).toContain(expected);
    expect(root.textContent).not.toContain(active.preset_name);
    button.click(); expect(popup(root).textContent).toBe("Preset: Future summer identity");
  });

  it.each(["pending", "preparing", "reached", "suspended"])("keeps Return %s destination icon by its range goal", state => {
    const view = host();
    const root = mount(renderPlannedReturnPreparation({ data: view._data!, hass: view.hass, t,
      expanded: true, toggle: vi.fn(), displayTime: value => value,
      preparation: { context: "arrival", return_at: "2026-12-07T21:00:00Z", zones: [{ entity_id: entity,
        preparation: "adaptive", schedule_source: "default", state, ...future,
        target: { target_temp_low: 19, target_temp_high: 24 } }] } as never }));
    const button = assertIconOnly(root, future.preset_name);
    expect(button.closest(".preset-goal")?.textContent).toContain("19–24");
    expect(root.textContent).not.toContain(active.preset_name);
    button.click(); expect(popup(root).textContent).toBe("Preset: Future summer identity");
  });

  it("retains diagnostics detail name and untruncated key text", () => {
    const root = mount(renderPresetReference(t, { preset_name: fullName, preset_key: "selectable_long_diagnostics_key_0123456789" }, { variant: "detail" }));
    expect(root.querySelector(".preset-reference-name")?.textContent?.trim()).not.toBe("");
    expect(root.querySelector("code")?.textContent).toBe("selectable_long_diagnostics_key_0123456789");
    trigger(root).click(); expect(popup(root).textContent).toBe(`Preset: ${fullName}`);
  });
});
