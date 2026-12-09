// @vitest-environment jsdom
/** Original requirements-first QA, adapted by the primary agent to the approved icon-only UI. */
import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { EffectiveNextEvent, ScheduleEvent } from "../../src/velair/types";
import { translate } from "../../src/velair/i18n";
import { renderNextEvents, renderOverviewZones } from "../../src/velair/views/overview-view";
import { renderClimateCard } from "../../src/velair/views/climate-card-view";
import { renderDiagnosticsView } from "../../src/velair/views/diagnostics-view";
import { renderPlannedReturnPreparation } from "../../src/velair/views/planned-return-preparation-view";

const entity = "climate.qa_room";
const current = { preset_key: "present", preset_name: "Current comfort" };
const destination = { preset_key: "destination", preset_name: "Arrival comfort" };
const t = (key: Parameters<typeof translate>[1], values?: Record<string, string | number>) => translate("en", key, values);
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
    _currentTimelineNow: () => new Date("2026-05-19T18:00:00Z"),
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
function mount(template: unknown): HTMLDivElement {
  const root = document.createElement("div"); render(template, root); return root;
}
function identity(root: ParentNode, name: string, _inlineLabel = true): HTMLElement {
  const icons = Array.from(root.querySelectorAll<HTMLElement>('ha-icon[icon="mdi:thermometer-lines"]'));
  const icon = icons.find(item => {
    let node = item.parentElement;
    while (node && node !== root && !node.textContent?.includes(name)) node = node.parentElement;
    return node && node !== root;
  });
  expect(icon, `identity icon for ${name}`).toBeDefined();
  let node = icon!.parentElement!;
  while (!node.textContent?.includes(name)) node = node.parentElement!;
  // Approved compact-name revision: the identity itself discloses its full name.
  const marker = icon!.closest<HTMLElement>(".preset-reference")!;
  expect(marker.querySelector(".preset-reference-label")).toBeNull();
  expect(marker.querySelector("button")?.getAttribute("aria-label")).toBe(`Preset: ${name}`);
  return marker;
}
function eventRow(patch = {}): EffectiveNextEvent {
  return { entity_id: entity, source: "weekly_schedule", phase: "scheduled", when: "2026-05-19T19:00:00Z",
    event: { entity_id: entity, when: "2026-05-19T19:00:00Z", start: "19:00", weekday: "tuesday", action: "set_temperature", temperature: 21, hvac_mode: "heat" },
    weekly_event: null, mode_id: null, return_at: null, ...destination, ...patch } as EffectiveNextEvent;
}

describe("independent preset identity acceptance", () => {
  it("keeps future identity beside its objective rather than the active runtime identity", () => {
    const view = host(); view._data!.next_effective_events = [eventRow()];
    const root = mount(renderNextEvents(view));
    const context = identity(root, "Arrival comfort");
    expect(root.textContent).not.toContain("Current comfort");
    expect(context.closest(".effective-event-body")).not.toBeNull();
    const target = root.querySelector(".event-target")!;
    expect(target.textContent).toContain("21 °C");
    expect(context.parentElement?.contains(target) || target.parentElement?.contains(context)).toBe(true);
    expect(root.querySelectorAll(".effective-event")).toHaveLength(1);
  });

  it.each([
    { action: "turn_off", temperature: null, hvac_mode: "off" },
    { action: "set_climate_options", temperature: null, hvac_mode: null, fan_mode: "low" },
    { action: "set_temperature", temperature: 24, hvac_mode: "cool" },
    { action: "set_temperature", temperature: null, target_temp_low: 19, target_temp_high: 24, hvac_mode: "heat_cool" },
  ])("retains future identity and action semantics for %j", config => {
    const view = host(); const row = eventRow(); row.event = { ...row.event!, ...config };
    view._data!.next_effective_events = [row];
    const root = mount(renderNextEvents(view)); identity(root, "Arrival comfort");
    expect(root.querySelector(".event-target")?.textContent).toContain(view._formatEventAction(row.event));
    expect(root.querySelectorAll('ha-icon[icon="mdi:thermometer-lines"]')).toHaveLength(1);
  });

  it("omits missing optional identities even when a matching active preset exists", () => {
    const view = host(); const row = eventRow(); delete row.preset_key; delete row.preset_name;
    view._data!.next_effective_events = [row];
    const root = mount(renderNextEvents(view));
    expect(root.querySelector('ha-icon[icon="mdi:thermometer-lines"]')).toBeNull();
    expect(root.textContent).not.toContain("Current comfort");
    expect(root.querySelector(".event-target")?.textContent).toBe("21 °C");
  });

  it("keeps suspended Return identity prospective beside the dash without borrowing active intent", () => {
    // Added after explicit suspended-row presentation clarification.
    const view = host(); view._data!.next_effective_events = [eventRow({ source: "planned_return", phase: "suspended",
      event: null, when: null, return_at: "2026-05-19T21:00:00Z", reason: "boost" })];
    const root = mount(renderNextEvents(view)); const context = identity(root, "Arrival comfort");
    const target = context.closest(".event-target");
    expect(target?.textContent).toContain("—");
    expect(root.textContent).not.toContain("Current comfort");
    expect(root.textContent).not.toContain("21 °C");
    expect(root.querySelector(".event-time")?.textContent).toContain("Suspended");
  });

  it("rerenders a renamed future preset as escaped readable text without leaking the key", () => {
    const view = host(); const row = eventRow(); view._data!.next_effective_events = [row];
    const root = mount(renderNextEvents(view)); identity(root, "Arrival comfort");
    row.preset_name = "Welcome <em>home</em> & rest ".repeat(4);
    render(renderNextEvents(view), root);
    identity(root, row.preset_name);
    expect(root.textContent).not.toContain("Arrival comfort");
    expect(root.querySelector("em")).toBeNull();
    expect(root.textContent).not.toContain("destination");
  });

  it("accepts an old backend with no identity fields across current overview and card", () => {
    const view = host(); delete view._data!.zone_runtime![entity].preset_key; delete view._data!.zone_runtime![entity].preset_name;
    for (const template of [renderOverviewZones(view, [entity]), renderClimateCard(view, entity)]) {
      const root = mount(template);
      expect(root.querySelector('ha-icon[icon="mdi:thermometer-lines"]')).toBeNull();
      expect(root.textContent).not.toContain("undefined");
      expect(root.textContent).toContain("21 °C");
    }
  });

  it("keeps overview identity in the objective row with timeline hidden", () => {
    const root = mount(renderOverviewZones(host(), [entity]));
    const context = identity(root, "Current comfort");
    expect(context.closest(".overview-zone-details, .overview-zone-setpoint")).not.toBeNull();
    expect(root.textContent).toContain("21 °C");
    expect(root.querySelector("velair-overview-timeline")).toBeNull();
  });

  it.each(["heat", "cool"])("omits %s card identity and preserves +/- actions", mode => {
    const view = host(); view.hass!.states[entity].state = mode;
    const root = mount(renderClimateCard(view, entity));
    expect(root.querySelector(".preset-reference")).toBeNull();
    const surface = root.querySelector(".climate-card-control-surface")!;
    const automaticButtons = surface.querySelectorAll<HTMLButtonElement>(".climate-card-target-stepper button");
    expect(automaticButtons).toHaveLength(2);
    expect([...automaticButtons].every(button => button.disabled)).toBe(true);
    automaticButtons[0].click(); expect(view._adjustClimateCardTarget).not.toHaveBeenCalled();
    // Existing ownership contract: Manual removes active preset identity.
    view._data!.zone_runtime![entity] = { state: "paused", control_mode: "manual", pause_count: 1,
      pause_ids: ["velair.manual_adjustment"] };
    render(renderClimateCard(view, entity), root);
    expect(root.querySelector('ha-icon[icon="mdi:thermometer-lines"]')).toBeNull();
    const buttons = root.querySelectorAll<HTMLButtonElement>(".climate-card-target-stepper button");
    expect([...buttons].every(button => !button.disabled)).toBe(true);
    buttons[0].click(); buttons[1].click();
    expect(view._adjustClimateCardTarget).toHaveBeenNthCalledWith(1, entity, "temperature", -1);
    expect(view._adjustClimateCardTarget).toHaveBeenNthCalledWith(2, entity, "temperature", 1);
  });

  it("omits card identity for range controls with both target adjusters intact", () => {
    const view = host(); view.hass!.states[entity].state = "heat_cool";
    Object.assign(view.hass!.states[entity].attributes, { supported_features: 2, temperature: undefined, target_temp_low: 19, target_temp_high: 24 });
    Object.assign(view._data!.zone_runtime![entity], { target_temperature: undefined, target_temp_low: 19, target_temp_high: 24, hvac_mode: "heat_cool" });
    const root = mount(renderClimateCard(view, entity)); expect(root.querySelector(".preset-reference")).toBeNull();
    expect(root.querySelectorAll('ha-icon[icon="mdi:thermometer-lines"]')).toHaveLength(0);
    expect(root.querySelectorAll(".climate-card-target-control")).toHaveLength(2);
    expect(root.querySelectorAll(".climate-card-target-stepper button")).toHaveLength(4);
  });

  it("keeps adjusted device target intact without card preset help", () => {
    const view = host(); view.hass!.states[entity].attributes.temperature = 23;
    Object.assign(view._data!.zone_runtime![entity], { target_action: "set_temperature", target_temperature: 21, applied_temperature: 23 });
    const root = mount(renderClimateCard(view, entity)); expect(root.querySelector(".preset-reference")).toBeNull();
    const surface = root.querySelector(".climate-card-control-surface")!;
    expect(surface.querySelector(".climate-card-target-value strong")?.textContent).toBe("23 °C");
    expect(root.querySelector(".preset-reference [role=tooltip]")).toBeNull();
  });

  it.each([["turn_off", "Off"], ["set_climate_options", "options"]] as const)(
    "omits preset identity for current %s without presenting residual temperature as its goal", (action, _label) => {
      const view = host();
      Object.assign(view._data!.zone_runtime![entity], { target_action: action, target_temperature: undefined, applied_temperature: 21 });
      const root = mount(renderClimateCard(view, entity)); expect(root.querySelector(".preset-reference")).toBeNull();
      expect(root.querySelector(".climate-card-operation [role=tooltip]")).toBeNull();
      expect(root.querySelector(".climate-card-target-control")).toBeNull();
      expect(root.querySelector(".climate-card-control-surface")?.textContent).not.toContain("21 °C");
    },
  );

  it.each([["cool", "cool"], [undefined, "Mode"]] as const)(
    "uses the explicit mode-only goal %s or old-API generic Mode instead of physical Heat", (goal, expected) => {
      // Post-inspection defect regression; target_hvac_mode contract approved
      // to preserve the original nominal-versus-actual acceptance invariant.
      const view = host();
      Object.assign(view._data!.zone_runtime![entity], { target_action: "set_hvac_mode", target_hvac_mode: goal,
        hvac_mode: "heat", target_temperature: undefined, applied_temperature: 21 });
      const card = mount(renderClimateCard(view, entity));
      const overview = mount(renderOverviewZones(view, [entity]));
      expect(card.querySelector(".preset-reference")).toBeNull(); const overviewIdentity = identity(overview, "Current comfort");
      expect(card.querySelector(".climate-card-target-control")).toBeNull();
      for (const objective of [overviewIdentity.closest(".overview-zone-metric")]) {
        expect(objective?.textContent).toContain(expected);
        expect(objective?.textContent?.toLowerCase()).not.toContain("heat");
      }
    },
  );

  it("renders a single titled diagnostics field with readable name and key stacked", () => {
    const view = host();
    // Post-inspection snapshot coherence regression: global runtime can be
    // newer/staler than the independently refreshed Diagnostics snapshot.
    Object.assign(view._data!.zone_runtime![entity], { preset_key: "wrong", preset_name: "Stale global identity" });
    view._data!.diagnostics = {
      generated_at: "2026-05-19T18:00:00Z", history_limit: 100, history_policy: { categories: {}, runtime_only: true, cleared_on_restart: true },
      overall: { status: "ok", scheduler_mode: "auto", scheduler_status: "scheduled", unit_counts: { ok: 1, warning: 0, error: 0 }, issues: [] },
      units: { [entity]: { status: "ok", issues: [], state: "heat", capabilities: {}, configuration: {},
        effective_setup: { schedule_source: "default" }, intent: { ...current, target_action: "set_temperature", temperature: 21 }, last_application: null,
        delivery: { status: "idle", retry_count: 0 }, override: null, pauses: [], room_assist: null, comfort: null, sensors: [], preconditioning_learning: null } }, history: [],
    } as never;
    const root = mount(renderDiagnosticsView(view));
    // Diagnostics uses its one field title instead of duplicating an inline label.
    const field = identity(root, "Current comfort", false);
    const value = Array.from(root.querySelectorAll("dd")).find(node => node.textContent?.includes("Current comfort"));
    expect(value).toBeDefined(); expect(value!.textContent).toContain("present");
    expect(value!.previousElementSibling?.textContent?.toLowerCase()).toContain("preset");
    expect(value!.querySelector(".preset-reference-label")).toBeNull();
    expect(value!.querySelector("small, code")).not.toBeNull();
    expect(root.querySelectorAll('ha-icon[icon="mdi:thermometer-lines"]')).toHaveLength(1);
    expect(field.textContent).toContain("Current comfort");
    expect(root.textContent).not.toContain("Stale global identity");
    view._data!.diagnostics!.units[entity].intent = null;
    render(renderDiagnosticsView(view), root);
    expect(root.querySelector('ha-icon[icon="mdi:thermometer-lines"]')).toBeNull();
    expect(root.textContent).not.toContain("Stale global identity");
    expect(root.textContent).not.toContain("Current comfort");
  });

  it.each(["pending", "preparing", "reached", "suspended"])("uses Return destination provenance beside arrival objective in %s state", state => {
    const view = host();
    const preparation = { context: "arrival", return_at: "2026-05-19T21:00:00Z", zones: [{ entity_id: entity,
      schedule_source: "profile", profile_id: "home", preparation: "adaptive", state, target: { temperature: 21 }, ...destination }] };
    const root = mount(renderPlannedReturnPreparation({ preparation: preparation as never, data: view._data!, hass: view.hass,
      t, expanded: true, toggle: vi.fn(), displayTime: value => value }));
    const context = identity(root, "Arrival comfort");
    const row = context.closest(".preparation-room")!;
    expect(row.textContent).toContain("21"); expect(row.textContent).not.toContain("Current comfort");
    expect(context.closest(".preparation-room-status")).not.toBeNull();
  });

  it.each([
    ["turn_off", undefined, "Off"],
    ["set_climate_options", undefined, "options"],
    ["set_hvac_mode", { hvac_mode: "cool" }, "cool"],
  ] as const)("keeps nonthermal Return %s identity without attributing residual device temperature", (action, target, label) => {
    // Added after the approved target_action contract clarification.
    const view = host();
    const preparation = { context: "arrival", return_at: "2026-05-19T21:00:00Z", zones: [{ entity_id: entity,
      schedule_source: "profile", preparation: "none", state: "unavailable", reason: "missing_target", target_action: action, target, ...destination }] };
    const root = mount(renderPlannedReturnPreparation({ preparation: preparation as never, data: view._data!, hass: view.hass,
      t, expanded: true, toggle: vi.fn(), displayTime: value => value }));
    const context = identity(root, "Arrival comfort");
    expect(context.closest(".preparation-room-status")?.textContent?.toLowerCase()).toContain(label.toLowerCase());
    expect(context.closest(".preparation-room-status")?.textContent).not.toContain("21");
    expect(context.closest(".preparation-room-status")?.textContent).not.toContain("18");
  });
});
