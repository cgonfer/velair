// @vitest-environment jsdom
/**
 * Original independent scenarios, adapted by the primary agent to icon-only presentation.
 * Fixture structure may reuse the existing public-view host setup; all expected
 * identity, Unicode and interaction results come from the approved requirements.
 */
import { html, render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../src/velair/i18n";
import type { TranslationKey } from "../../src/velair/translations";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { EffectiveNextEvent, ScheduleEvent } from "../../src/velair/types";
import { renderPresetReference } from "../../src/velair/views/preset-reference";
import { dismissInlineHelpWithin } from "../../src/velair/views/inline-help";
import { renderOverviewZones, renderNextEvents } from "../../src/velair/views/overview-view";
import { renderClimateCard } from "../../src/velair/views/climate-card-view";
import { renderDiagnosticsView } from "../../src/velair/views/diagnostics-view";
import { renderPlannedReturnPreparation } from "../../src/velair/views/planned-return-preparation-view";

const t = (key: TranslationKey, values?: Record<string, string | number>) => translate("en", key, values);
const entity = "climate.qa_compact";
const current = { preset_key: "qa_current", preset_name: "Current comfort" };
const future = { preset_key: "qa_future", preset_name: "Future cooling" };
const arrival = { preset_key: "qa_arrival", preset_name: "Arrival range" };
const mounts: HTMLElement[] = [];

function mount(template: unknown): HTMLDivElement {
  const root = document.createElement("div");
  document.body.append(root);
  render(template, root);
  mounts.push(root);
  return root;
}
afterEach(() => {
  for (const root of mounts.splice(0)) {
    dismissInlineHelpWithin(root);
    render(null, root);
    root.remove();
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function anchor(root: ParentNode): HTMLElement {
  const icon = root.querySelector('ha-icon[icon="mdi:thermometer-lines"]');
  expect(icon, "the identifier's thermometer icon").not.toBeNull();
  const button = icon!.closest<HTMLElement>('button, [role="button"]');
  expect(button, "the icon and name themselves are keyboard operable").not.toBeNull();
  if (root.querySelector(".preset-reference-name")) expect(button!.contains(root.querySelector(".preset-reference-name"))).toBe(true);
  return button!;
}
function openTooltip(root: ParentNode): HTMLElement | null {
  return root.querySelector<HTMLElement>('[role="tooltip"].visible');
}
function assertCompact(root: ParentNode, name: string) {
  const button = anchor(root);
  expect(button.textContent?.trim()).toBe(root.querySelector(".preset-reference-detail") ? name : "");
  expect(button.querySelector('ha-icon[icon*="information"]')).toBeNull();
  expect(button.getAttribute("aria-label")).toContain(name);
  expect(root.querySelector(".preset-reference-label")).toBeNull();
  return button;
}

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
        hvac_mode: "heat", manual_adjustment_allowed: true, ...current } },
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
    _clearOverviewTimelineDetail: vi.fn(), _handleClimateCardActionsScroll: vi.fn(),
    _selectedDiagnosticEntity: entity, _diagnosticsHistorySearch: "", _diagnosticsHistoryCategory: "all",
    _diagnosticsHistorySeverity: "all", _diagnosticsHistoryKind: "all", requestUpdate: vi.fn(),
  } as unknown as VelairViewHost;
}

describe("independent compact preset acceptance", () => {
  it.each(["inline", "detail"] as const)("shows only icon inline and retains diagnostic name in the %s identifier", variant => {
    const root = mount(renderPresetReference(t, current, { variant }));
    assertCompact(root, "Current comfort");
    expect(root.querySelectorAll('button, [role="button"]')).toHaveLength(1);
  });

  it.each(["a".repeat(24), "e\u0301".repeat(24), "👩🏽‍🚒".repeat(24), "🇪🇸".repeat(24)])(
    "preserves exactly 24 perceived characters without splitting Unicode: %s", name => {
      const root = mount(renderPresetReference(t, { preset_key: "unicode", preset_name: name }, { variant: "detail" }));
      assertCompact(root, name);
    },
  );

  it.each(["a".repeat(25), "e\u0301".repeat(25), "👩🏽‍🚒".repeat(25), "🇪🇸".repeat(25)])(
    "limits a longer name to 24 perceived characters including ellipsis: %s", name => {
      const root = mount(renderPresetReference(t, { preset_key: "unicode", preset_name: name }, { variant: "detail" }));
      const displayed = root.querySelector(".preset-reference-name")!.textContent!;
      const graphemes = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(displayed)].map(part => part.segment);
      expect(graphemes.length).toBeLessThanOrEqual(24);
      expect(displayed.endsWith("…")).toBe(true);
      expect(name.startsWith(displayed.slice(0, -1))).toBe(true);
      const button = anchor(root);
      expect(button.getAttribute("aria-label")).toContain(name);
      button.click();
      expect(openTooltip(root)?.textContent).toBe(`Preset: ${name}`);
    },
  );

  it.each(["Enter", " "])("discloses from the own name with keyboard %j and closes with Escape", key => {
    const root = mount(renderPresetReference(t, current));
    const button = anchor(root);
    // Keyboard users reach the control by focus. jsdom does not synthesize the
    // browser's native button click from Enter/Space; actual activation remains
    // a browser verification scenario, while focus disclosure is observable.
    button.focus();
    button.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(openTooltip(root)?.textContent).toBe("Preset: Current comfort");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(openTooltip(root)).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("discloses by hover over either icon/name, then outside touch dismisses", () => {
    vi.useFakeTimers();
    const root = mount(renderPresetReference(t, current));
    const button = anchor(root);
    button.dispatchEvent(Object.assign(new Event("pointerenter"), { pointerType: "mouse", buttons: 0 }));
    vi.runAllTimers();
    expect(openTooltip(root)?.textContent).toBe("Preset: Current comfort");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    expect(openTooltip(root)).toBeNull();
    button.querySelector("ha-icon")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect(openTooltip(root)?.textContent).toBe("Preset: Current comfort");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    expect(openTooltip(root)).toBeNull();
  });

  it("keeps disclosures separate for identical names in different placements", () => {
    const root = mount(html`${renderPresetReference(t, current)}${renderPresetReference(t, current, { variant: "detail" })}`);
    const buttons = root.querySelectorAll<HTMLElement>('button, [role="button"]');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].getAttribute("aria-controls")).not.toBe(buttons[1].getAttribute("aria-controls"));
    buttons[0].click(); buttons[1].click();
    expect(root.querySelectorAll('[role="tooltip"].visible')).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-expanded")).toBe("false");
    expect(buttons[1].getAttribute("aria-expanded")).toBe("true");
  });

  it("escapes a renamed name and preserves a diagnostic key and nominal goal", () => {
    const root = mount(renderPresetReference(t, current, { variant: "detail", nominal: "Target: 21 °C" }));
    const renamed = "<img src=x onerror=alert(1)>";
    render(renderPresetReference(t, { ...current, preset_name: renamed }, { variant: "detail", nominal: "Target: 21 °C" }), root);
    const button = anchor(root); button.click();
    expect(openTooltip(root)?.textContent).toBe(`Preset: ${renamed}Target: 21 °C`);
    expect(root.querySelector("img")).toBeNull();
    expect(button.getAttribute("aria-label")).toContain(renamed);
    expect(root.querySelector("code")?.textContent).toBe("qa_current");
    expect(root.querySelector(".preset-reference-nominal")).toBeNull();
    expect(button.textContent).not.toContain("Current comfort");
  });

  it.each([undefined, {}, { preset_key: "missing" }, { preset_name: "No key" }, { preset_key: " ", preset_name: "Blank" }])(
    "omits an incomplete identity: %j", identity => {
      const root = mount(renderPresetReference(t, identity));
      expect(root.textContent).toBe("");
      expect(root.querySelector("ha-icon, button, [role=button]")).toBeNull();
    },
  );

  it.each(["heat", "cool"])("keeps current identity in Overview and omits it from the %s card", mode => {
    const view = host(); view.hass!.states[entity].state = mode;
    expect(mount(renderClimateCard(view, entity)).querySelector(".preset-reference")).toBeNull();
    for (const template of [renderOverviewZones(view, [entity])]) {
      const root = mount(template);
      const button = assertCompact(root, "Current comfort");
      // User-approved header revision: card goal details are in the name's help.
      const objective = button.closest(".overview-zone-metric, .climate-card-operation");
      expect(objective?.textContent).toContain("21 °C");
      if (mode === "cool") expect(root.querySelectorAll('ha-icon[icon="mdi:thermometer-lines"]')).toHaveLength(1);
    }
  });

  it("retains future provenance beside its own cooling goal", () => {
    const view = host();
    view._data!.next_effective_events = [{ entity_id: entity, source: "weekly_schedule", phase: "scheduled", when: "2026-12-07T19:00:00Z",
      event: { entity_id: entity, when: "2026-12-07T19:00:00Z", start: "19:00", weekday: "monday", action: "set_temperature", temperature: 25, hvac_mode: "cool" },
      weekly_event: null, mode_id: null, return_at: null, ...future } as EffectiveNextEvent];
    const root = mount(renderNextEvents(view));
    const button = assertCompact(root, "Future cooling");
    expect(button.closest(".event-target")?.textContent).toContain("25 °C");
    expect(root.textContent).not.toContain("Current comfort");
  });

  it.each([
    ["turn_off", "Turn off"],
    ["set_climate_options", "Mode/options change"],
  ])("retains the future %s action beside the future identity", (action, expected) => {
    const view = host();
    view._data!.next_effective_events = [{ entity_id: entity, source: "weekly_schedule", phase: "scheduled", when: "2026-12-07T19:00:00Z",
      event: { entity_id: entity, when: "2026-12-07T19:00:00Z", start: "19:00", weekday: "monday", action },
      weekly_event: null, mode_id: null, return_at: null, ...future } as EffectiveNextEvent];
    const root = mount(renderNextEvents(view));
    const button = assertCompact(root, "Future cooling");
    expect(button.closest(".event-target")?.textContent).toContain(expected);
    expect(root.textContent).not.toContain("Current comfort");
    expect(root.querySelector(".event-target")?.textContent).not.toContain("21 °C");
  });

  it("keeps range controls with four target adjusters without card identity", () => {
    const view = host(); view.hass!.states[entity].state = "heat_cool";
    Object.assign(view.hass!.states[entity].attributes, { supported_features: 2, temperature: undefined, target_temp_low: 19, target_temp_high: 24 });
    Object.assign(view._data!.zone_runtime![entity], { target_temperature: undefined, target_temp_low: 19, target_temp_high: 24, hvac_mode: "heat_cool" });
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    const range = root.querySelector(".climate-card-range-controls")!;
    expect(range.querySelectorAll(".climate-card-target-value")).toHaveLength(2);
    const targetValues = range.querySelectorAll(".climate-card-target-value");
    expect(targetValues[0].textContent).toContain("19 °C");
    expect(targetValues[1].textContent).toContain("24 °C");
    expect(range.querySelectorAll(".climate-card-target-control button:not(.inline-help)")).toHaveLength(4);
  });

  it("preserves applied target without card preset identity", () => {
    const view = host(); view.hass!.states[entity].attributes.temperature = 23;
    Object.assign(view._data!.zone_runtime![entity], { target_action: "set_temperature", target_temperature: 21, applied_temperature: 23 });
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    expect(root.querySelector(".climate-card-target-value strong")?.textContent).toBe("23 °C");
    expect(root.querySelector(".climate-card-operation [role=tooltip]")).toBeNull();
    expect(root.querySelector(".preset-reference-nominal")).toBeNull();
  });

  it("retains Return destination provenance beside its own range goal", () => {
    const view = host();
    const root = mount(renderPlannedReturnPreparation({ data: view._data!, hass: view.hass, t, expanded: true, toggle: vi.fn(), displayTime: value => value,
      preparation: { context: "arrival", return_at: "2026-12-07T21:00:00Z", zones: [{ entity_id: entity, schedule_source: "profile", preparation: "adaptive",
        state: "pending", target: { target_temp_low: 19, target_temp_high: 24 }, ...arrival }] } as never }));
    const button = assertCompact(root, "Arrival range");
    expect(button.closest(".preparation-detail")?.textContent).toContain("19–24");
    expect(root.textContent).not.toContain("Current comfort");
  });

  it("uses the Diagnostics snapshot identity and keeps full selectable key below it", () => {
    const view = host();
    view._data!.diagnostics = { generated_at: "2026-12-07T18:00:00Z", history_limit: 100, history_policy: { categories: {}, runtime_only: true, cleared_on_restart: true },
      overall: { status: "ok", scheduler_mode: "auto", scheduler_status: "scheduled", unit_counts: { ok: 1, warning: 0, error: 0 }, issues: [] },
      units: { [entity]: { status: "ok", issues: [], state: "heat", capabilities: {}, configuration: {}, effective_setup: { schedule_source: "default" },
        intent: { preset_key: "a_very_long_stable_key_that_must_stay_complete", preset_name: "Diagnostic comfort", target_action: "set_temperature", temperature: 22 }, last_application: null,
        delivery: { status: "idle", retry_count: 0 }, override: null, pauses: [], room_assist: null, comfort: null, sensors: [], preconditioning_learning: null } }, history: [] } as never;
    const root = mount(renderDiagnosticsView(view));
    const button = assertCompact(root, "Diagnostic comfort");
    const value = button.closest("dd")!;
    const key = value.querySelector("code")!;
    expect(key.textContent).toBe("a_very_long_stable_key_that_must_stay_complete");
    expect(button.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(value.previousElementSibling?.textContent?.toLowerCase()).toContain("preset");
    expect(root.textContent).not.toContain("Current comfort");
  });

  it("removes identity on backend manual state while keeping manual +/- controls", () => {
    const view = host(); const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    view._data!.zone_runtime![entity] = { state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"] };
    render(renderClimateCard(view, entity), root);
    expect(root.querySelector('ha-icon[icon="mdi:thermometer-lines"]')).toBeNull();
    const buttons = root.querySelectorAll<HTMLButtonElement>(".climate-card-target-control button");
    expect(buttons).toHaveLength(2);
    buttons[0].click(); buttons[1].click();
    expect(view._adjustClimateCardTarget).toHaveBeenNthCalledWith(1, entity, "temperature", -1);
    expect(view._adjustClimateCardTarget).toHaveBeenNthCalledWith(2, entity, "temperature", 1);
  });
});

// Primary-authored acceptance for the subsequent card-only header revision.
describe("preset omitted from climate card", () => {
  it("omits identity when target controls and timeline are hidden", () => {
    const view = host(); view._config.climate_show_target_control = false;
    view._config.climate_show_timeline = false;
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    expect(root.querySelector(".climate-card-thermostat-controls .preset-reference")).toBeNull();
    expect(root.querySelector(".climate-card-target-control")).toBeNull();
    expect(root.querySelector(".climate-card-operation [role=tooltip]")).toBeNull();
  });

  it("honors the existing operation-row visibility setting without a lower fallback", () => {
    const view = host(); view._config.climate_show_operation = false;
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".climate-card-operation, .preset-reference")).toBeNull();
    expect(root.querySelector(".climate-card-target-value strong")?.textContent).toBe("21 °C");
  });

  it("does not label an unavailable climate with the scheduled preset", () => {
    const view = host(); view.hass!.states[entity].state = "unavailable";
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
  });

  it("does not retain stale preset metadata after switching to manual", () => {
    const view = host(); Object.assign(view._data!.zone_runtime![entity], {
      state: "paused", control_mode: "manual", pause_count: 1, pause_ids: ["velair.manual_adjustment"],
    });
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    expect(root.querySelectorAll(".climate-card-target-stepper button:not(:disabled)")).toHaveLength(2);
  });
});
