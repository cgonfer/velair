import { controlUnitIds, controlUnitLabel } from "../domain/control-units";
import { WEEKDAYS } from "../constants";
import { fontSize, fontWeight } from "../styles/typography";
import { entityName } from "../domain/entity-name";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { plannedReturnDelay, plannedReturnTimeline, plannedReturnTimelineLabels, plannedReturnPreparationSummary } from "../domain/planned-return-timeline";
import { languageFromHass } from "../i18n";
import { settingsStyles } from "../styles/settings-styles";
import { renderInlineHelp, dismissInlineHelpWithin, dismissDisconnectedInlineHelp } from "../views/inline-help";
import { renderDraftActionFooter } from "../views/draft-action-footer";
import { inlineHelpStyles } from "../styles/inline-help-styles";
import { baseStyles } from "../styles/base-styles";
import { orderedWeekdays } from "../domain/settings";
import { VelairApiClient } from "../api/client";
import { backendErrorMessage } from "../domain/backend-errors";
import { plannedReturnDraft, plannedReturnEpisodeActive, plannedReturnTarget, plannedReturnTargetKey, plannedReturnTargetFromKey, plannedReturnTargetPresentation, returnWallTime, returnWallTimeToIso, type PlannedReturnDraft } from "../domain/planned-return";
import { plannedReturnPreparationStyles, renderPlannedReturnPreparation, plannedReturnPreparationReasons } from "../views/planned-return-preparation-view";
import { currentArrivalPreparation, preparationRoom } from "../domain/planned-return-preparation";
import { renderPreparationBadges, plannedReturnPreparationStatusStyles } from "../views/planned-return-preparation-status";
import { plannedReturnDepartureHelp, plannedReturnPhaseHelp, plannedReturnDepartureStatusStyles, renderPlannedReturnDepartureStatus } from "../views/planned-return-departure-status";
import { overviewPreparationPoints } from "../domain/overview-preparation-timeline";
import "./overview-preparation-timeline-element";
import type { HomeAssistant, PlannedReturnStatus, ScheduleResponse } from "../types";
import type { TranslationKey } from "../translations";

export class PlannedReturnElement extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ attribute: false }) public data?: ScheduleResponse;
  @property({ attribute: false }) public entityId?: string;
  @property({ attribute: false }) public t: (key: TranslationKey, values?: Record<string, string | number>) => string = (key) => key;
  @property({ attribute: false }) public weekdayName: (day: string) => string = (day) => day;
  @property({ type: Boolean }) public settings = false;
  @property({ type: Boolean }) public compact = false;
  @property({ type: Boolean, reflect: true }) public embedded = false;
  @state() private timelineNow = Date.now();
  private timelineTimer?: ReturnType<typeof setTimeout>;
  private readonly timelineVisibility = (): void => {
    this.timelineNow = Date.now();
    this.syncTimelineClock();
  };
  private syncTimelineClock(): void {
    if (!this.isConnected || this.ownerDocument.visibilityState === "hidden"
      || (!plannedReturnTimeline(this.data?.planned_return_status)
        && !currentArrivalPreparation(this.data?.planned_return_status, this.timelineNow))) {
      if (this.timelineTimer !== undefined) clearTimeout(this.timelineTimer);
      this.timelineTimer = undefined;
      return;
    }
    // Draft edits and live state pushes must not postpone the minute tick.
    if (this.timelineTimer !== undefined) return;
    this.timelineTimer = setTimeout(() => {
      this.timelineTimer = undefined;
      this.timelineNow = Date.now();
    }, 60_000);
  }
  @state() private draft = plannedReturnDraft();
  @state() private dirty = false;
  @state() private busy = false;
  @state() private error?: string;
  @state() private settingsError?: string;
  @state() private arrival = "";
  @state() private sourceToAdd = "";
  @state() private sourcesExpanded = false;
  @state() private runtimeSourcesExpanded = false;
  @state() private preparationExpanded = false;
  @state() private manualTime = "";
  @state() private manualDate = "";
  @state() private applyAwayNow = false;
  @state() private arrivalDirty = false;
  @state() private arrivalEditorOpen = false;
  private arrivalBaseline = "";
  @state() private delayUnit: "minutes" | "hours" = "minutes";
  @state() private delayValue = "10";
  private readonly warnBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!this.arrivalDirty) return;
    event.preventDefault();
    event.returnValue = "";
  };

  public connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("beforeunload", this.warnBeforeUnload);
    this.ownerDocument.addEventListener("visibilitychange", this.timelineVisibility);
    this.timelineNow = Date.now();
    this.syncTimelineClock();
  }
  public disconnectedCallback(): void {
    dismissInlineHelpWithin(this);
    window.removeEventListener("beforeunload", this.warnBeforeUnload);
    this.ownerDocument.removeEventListener("visibilitychange", this.timelineVisibility);
    if (this.timelineTimer !== undefined) clearTimeout(this.timelineTimer);
    this.timelineTimer = undefined;
    super.disconnectedCallback();
  }

  public static styles = [baseStyles, settingsStyles, plannedReturnPreparationStyles, plannedReturnPreparationStatusStyles, inlineHelpStyles, plannedReturnDepartureStatusStyles, css`
    :host { container-type: inline-size; display: block; min-width: 0; color: var(--primary-text-color); }
    section { padding: 20px; border: 1px solid var(--divider-color); border-radius: 12px; background: var(--card-background-color); margin-block: 12px; }
    h3 { margin: 0 0 12px; font-size: ${fontSize.section}; }
    p { color: var(--secondary-text-color); line-height: 1.5; margin: 8px 0; }
    .planned-return-settings { border: 0; padding: 0; background: transparent; margin: 0; }
    .planned-return-status { padding: 0; border: 0; border-radius: 0; background: transparent; }
    .settings-zone-order { margin: 12px 0; }
    .section-heading { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 12px; align-items: start; margin-bottom: 14px; }
    .section-heading > ha-icon { --mdc-icon-size: 24px; justify-self: center; }
    .section-heading p { font-size: ${fontSize.secondary}; margin: 4px 0 0; }
    .field-label { color: var(--primary-text-color); font-weight: ${fontWeight.semibold}; line-height: 1.4; }
    .select-wrap { display: block; position: relative; min-width: 0; }
    .select-wrap select { appearance: none; width: 100%; margin: 0; padding-right: 30px; padding-left: 40px; text-overflow: ellipsis; }
    .select-wrap > ha-icon { position: absolute; pointer-events: none; left: 12px; top: 50%; transform: translateY(-50%); --mdc-icon-size: 18px; color: var(--secondary-text-color); }
    .select-wrap::after { border: solid var(--secondary-text-color); border-radius: 1px; border-width: 0 2px 2px 0; content: ""; height: 7px; pointer-events: none; position: absolute; right: 11px; top: 50%; transform: translateY(-62%) rotate(45deg); transition: transform 120ms ease; width: 7px; }
    .select-wrap:has(select:open)::after { transform: translateY(-28%) rotate(225deg); }
    .select-wrap:has(select:disabled) { opacity: .65; }
    .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; }
    label { display: flex; flex-direction: column; gap: 6px; }
    input, select, button { box-sizing: border-box; min-height: 44px; font: inherit; color: var(--primary-text-color); background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 8px; padding: 8px 12px; max-width: 100%; }
    input, select { height: 38px; min-height: 38px; padding: 9px; font-size: ${fontSize.body}; line-height: 18px; background: var(--card-background-color); }
    input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .status-bar { display: grid; gap: 12px; }
    .status-item.routine-status { display: block; border: 1px solid var(--divider-color); border-radius: 8px; }
    .routine-header, .quick-return-heading { display: flex; align-items: center; gap: 12px; }
    .routine-header > ha-icon, .quick-return-heading > ha-icon { --mdc-icon-size: 24px; color: var(--secondary-text-color); flex: 0 0 auto; }
    .routine-header .status-copy, .quick-return-heading .status-copy { font-weight: ${fontWeight.semibold}; }
    .routine-status .routine-toggle-help { margin: 10px 0 0; }
    .routine-status.is-enabled .routine-header > ha-icon { color: var(--success-color, #2e7d32); }
    .routine-flow { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr); gap: 12px; align-items: center; margin-top: 20px; }
    .routine-step { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; text-align: center; overflow-wrap: anywhere; }
    .routine-step > ha-icon { --mdc-icon-size: 24px; color: var(--primary-color); }
    .routine-step strong { font-weight: ${fontWeight.semibold}; overflow-wrap: anywhere; }
    .routine-step small, .flow-delay { font-size: ${fontSize.secondary}; color: var(--secondary-text-color); }
    .flow-delay { display: inline-flex; align-items: center; justify-content: center; gap: 5px; flex-wrap: wrap; }
    .flow-delay ha-icon { --mdc-icon-size: 16px; }
    .flow-arrow { --mdc-icon-size: 20px; color: var(--secondary-text-color); }
    .occupancy-panel { min-width: 0; border: 1px solid var(--divider-color); border-radius: 8px; background: var(--secondary-background-color); overflow: hidden; }
    .runtime-source-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .runtime-sources-toggle { background: transparent; border-color: transparent; width: 44px; height: 44px; padding: 0; flex: 0 0 auto; }
    .runtime-sources-toggle:hover { background: color-mix(in srgb, var(--secondary-text-color) 8%, transparent); }
    .runtime-sources-toggle ha-icon { --mdc-icon-size: 20px; }
    .source-list.runtime-sources { padding: 8px 12px; padding-inline-end: 56px; margin: 0; }
    .runtime-sources li > span:last-child { flex: 0 1 auto; max-width: 40%; text-align: end; }
    .runtime-sources[hidden] { display: none; }
    .quick-return-panel { padding: 12px; border: 1px solid var(--divider-color); border-radius: 8px; background: var(--secondary-background-color); min-width: 0; }
    :host([embedded]) .planned-return-status { margin: 0; }
    :host([embedded]) .quick-return-panel { border: 0; border-radius: 0; background: transparent; }
    .quick-return-panel .actions { margin-top: 12px; }
    .quick-return-panel .help { margin-bottom: 0; }
    .absence-confirmation { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 6px 12px; align-items: center; margin-top: 18px; padding-block: 4px; }
    .absence-confirmation > ha-icon { --mdc-icon-size: 24px; color: var(--primary-color); }
    .absence-confirmation-summary { min-width: 0; }
    .absence-confirmation-heading { font-weight: ${fontWeight.semibold}; line-height: 22px; }
    .absence-confirmation-deadline { color: var(--primary-text-color); font-weight: ${fontWeight.semibold}; line-height: 22px; }
    .absence-confirmation .help { grid-column: 2 / -1; margin: 0; line-height: 20px; }
    .episode-layout { display: grid; gap: 14px; min-width: 0; }
    .arrival-editor { min-width: 0; }
    @container (min-width: 641px) {
      .panel-episode .arrival-editor,
      .panel-episode .episode-buttons { width: min(100%, 420px); justify-self: end; }
    }
    .arrival-editor, .arrival-editor-close { animation: arrival-editor-enter 150ms ease-out; }
    @keyframes arrival-editor-enter { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
    @media (prefers-reduced-motion: reduce) { .arrival-editor, .arrival-editor-close { animation: none; } }
    .arrival-value-controls { display: flex; align-items: center; gap: 6px; max-width: 100%; }
    button.arrival-editor-close { min-height: 44px; }
    .arrival-editor-close ha-icon { --mdc-icon-size: 18px; }
    .arrival-fields { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; min-width: 0; }
    .arrival-fields label { min-width: 0; flex: 1 1 130px; line-height: 20px; }
    .arrival-fields input { width: 100%; }
    .episode-actions .arrival-fields { flex: 1 1 280px; }
    .episode-buttons { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; align-items: center; min-width: 0; }
    .episode-confirm-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; }
    .episode-action { display: inline-flex; gap: 6px; align-items: center; justify-content: center; min-height: 44px; padding: 8px 10px; font-size: ${fontSize.body}; }
    .episode-action ha-icon { --mdc-icon-size: 18px; flex: 0 0 auto; }
    button.episode-action.primary { --episode-action-color: var(--primary-color); }
    button.episode-action.danger { --episode-action-color: var(--error-color, #c62828); }
    button.episode-action.success { --episode-action-color: var(--success-color, #2e7d32); }
    button.episode-action { background: color-mix(in srgb, var(--episode-action-color) 70%, #000); border-color: transparent; color: #fff; }
    button.episode-action:hover:not(:disabled), button.episode-action:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--episode-action-color) 60%, #000); }
    .quick-return-panel button:disabled {
      background: color-mix(in srgb, var(--disabled-text-color, var(--secondary-text-color)) 12%, var(--secondary-background-color));
      border-color: var(--divider-color);
      color: var(--disabled-text-color, var(--secondary-text-color));
      cursor: not-allowed;
      opacity: 1;
    }
    .arrival-unsaved { color: var(--warning-color, #c99500); }
    .actions.manual-departure { align-items: end; }
    .manual-departure .arrival-fields { flex: 0 1 360px; }
    .manual-departure > label { display: block; font-weight: ${fontWeight.semibold}; }
    .manual-departure > input { flex: 0 1 auto; }
    .manual-departure .start-return { margin-inline-start: auto; flex: 0 0 auto; min-height: 44px; padding: 8px 12px; font-size: ${fontSize.body}; }
    .manual-departure-options { flex: 1 1 100%; min-width: 0; }
    .apply-away-now { flex-direction: row; align-items: center; min-height: 44px; margin-top: 8px; cursor: pointer; }
    .apply-away-now input { flex: 0 0 20px; width: 20px; height: 20px; min-height: 20px; margin: 0 4px 0 0; accent-color: var(--primary-color); }
    @container (max-width: 540px) {
      .manual-departure .arrival-fields { flex-basis: 100%; }
      .manual-departure .start-return { margin-inline-start: auto; }
    }
    @container (max-width: 420px) { .manual-departure > label { flex-basis: 100%; } }
    @container (max-width: 420px) { .routine-flow { grid-template-columns: minmax(0, 1fr); gap: 10px; } .flow-arrow { justify-self: center; transform: rotate(90deg); } .aggregate-occupancy { flex-wrap: wrap; } .runtime-source-controls { margin-left: auto; } }
    .status-item { display: flex; align-items: center; gap: 12px; flex: 1 1 220px; min-width: 0; padding: 12px; border-radius: 10px; background: var(--secondary-background-color); }
    .status-item > ha-icon { --mdc-icon-size: 24px; flex: 0 0 auto; color: var(--secondary-text-color); }
    .status-copy { min-width: 0; flex: 1; } .status-copy small { display: block; color: var(--secondary-text-color); margin-bottom: 4px; }
    .status-copy strong { font-weight: ${fontWeight.semibold}; overflow-wrap: anywhere; }
    .status-item.is-enabled, .status-item.is-home { background: color-mix(in srgb, var(--success-color, #2e7d32) 8%, var(--secondary-background-color)); }
    .status-item.is-enabled > ha-icon, .status-item.is-home > ha-icon { color: var(--success-color, #2e7d32); }
    .status-item.is-preparing { background: color-mix(in srgb, var(--primary-color) 7%, var(--secondary-background-color)); }
    .status-item.is-preparing > ha-icon { color: var(--primary-color); }
    .status-item ha-switch { flex: 0 0 auto; }
    .occupancy-panel .status-unknown-help { margin: 0; padding: 10px 12px; }
    .unmonitored-occupancy > .help { margin: 0; padding-block-end: 12px; padding-inline: 48px 12px; line-height: 20px; }
    .days { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-block: 14px; }
    @container (max-width: 420px) { .days { grid-template-columns: minmax(0, 1fr); } }
    @container (min-width: 650px) { .days { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
    @container (min-width: 1000px) { .days { grid-template-columns: repeat(7, minmax(0, 1fr)); } }
    .help { font-size: ${fontSize.secondary}; margin: 8px 0 16px; }
    input { min-width: 0; } .day input[type=time] { width: 100%; }
    .day { display: flex; gap: 8px; align-items: center; } .day label { flex: 1; min-width: 0; }
    .source-add { display: grid; grid-template-columns: minmax(0, 1fr) 44px; align-items: end; gap: 8px; } .source-add label { min-width: 0; }
    .configured-source-panel { width: calc(100% - 52px); min-width: 0; margin-top: 12px; }
    .sources-toggle { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; width: 100%; padding: 8px 10px; text-align: start; background: transparent; border-color: transparent; }
    .sources-toggle:hover:not(:disabled) { background: color-mix(in srgb, var(--secondary-text-color) 8%, transparent); }
    .sources-toggle[aria-expanded="true"] { border-bottom-color: var(--divider-color); border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
    .sources-toggle > ha-icon { --mdc-icon-size: 20px; flex: 0 0 auto; color: var(--secondary-text-color); }
    .source-counts { display: flex; flex-wrap: wrap; gap: 8px 12px; min-width: 0; margin-inline-start: auto; }
    .source-count { display: inline-flex; align-items: center; gap: 5px; color: var(--secondary-text-color); }
    .source-count ha-icon { --mdc-icon-size: 18px; }
    .source-count.home { color: var(--success-color, #2e7d32); }
    .source-count-value { display: none; }
    @container (max-width: 540px) {
      .configured-source-panel { width: 100%; }
      .sources-toggle { gap: 8px; }
      .source-counts { gap: 8px; }
      .source-count-value { display: inline; }
      .source-count-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .source-list.configured-sources { width: 100%; }
    }
    .configured-sources[hidden] { display: none; }
    .source-list { list-style: none; padding: 0; margin: 8px 0 0; }
    .source-list.configured-sources { padding-inline: 12px; box-sizing: border-box; }
    .source-list li > ha-icon { display: flex; justify-content: center; width: 44px; }
    .source-list li { display: flex; gap: 12px; align-items: center; min-height: 44px; overflow-wrap: anywhere; padding-block: 4px; margin-block: 4px; }
    .source-list ha-icon { --mdc-icon-size: 18px; flex: 0 0 auto; }
    .source-copy { flex: 1; min-width: 0; } .source-copy small { display: block; color: var(--secondary-text-color); }
    .source-list button { margin-left: auto; }
    .icon-button { width: 44px; height: 44px; flex: 0 0 44px; padding: 0; }
    .icon-button ha-icon { --mdc-icon-size: 20px; }
    button.icon-button, button.icon-button.success, button.icon-button.danger, button.icon-button.primary { background: transparent; border-color: transparent; }
    button.icon-button.primary { color: var(--primary-color); }
    button.icon-button.success { color: var(--success-color, #2e7d32); }
    button.icon-button.danger { color: var(--error-color, #c62828); }
    button.icon-button.success:hover:not(:disabled), button.icon-button.success:focus-visible { background: color-mix(in srgb, var(--success-color, #2e7d32) 10%, transparent); }
    button.icon-button.danger:hover:not(:disabled), button.icon-button.danger:focus-visible { background: color-mix(in srgb, var(--error-color, #c62828) 10%, transparent); }
    button.icon-button.primary:hover:not(:disabled), button.icon-button.primary:focus-visible { background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
    button.icon-button.success.add-source:not(:disabled) { background: var(--success-color, #2e7d32); border-color: var(--success-color, #2e7d32); border-radius: 999px; color: var(--text-primary-color, #fff); }
    button.icon-button.success.add-source:not(:disabled) ha-icon { --mdc-icon-size: 18px; }
    button.icon-button.success.add-source:hover:not(:disabled), button.icon-button.success.add-source:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--success-color, #2e7d32) 85%, #000); }
    .absence-rule { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; margin-top: 20px; align-items: start; }
    .delay-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .delay-controls { display: grid; grid-template-columns: 80px minmax(0, 1fr); gap: 8px; }
    .delay-controls .select-wrap select { padding-left: 12px; }
    .absence-rule > .mode-field { min-width: 0; }
    .absence-rule .help { margin-bottom: 0; }
    .default-schedule-warning {
      display: block; margin-top: 10px; padding-inline-start: 10px;
      border-inline-start: 3px solid var(--warning-color); overflow-wrap: anywhere;
    }
    .default-schedule-warning strong {
      display: block; margin-bottom: 3px; color: var(--primary-text-color); font-weight: ${fontWeight.semibold};
    }
    .default-schedule-warning button {
      display: inline; min-height: 0; padding: 0; border: 0; background: none;
      color: color-mix(in srgb, var(--primary-color) 65%, var(--primary-text-color));
      font: inherit; font-weight: ${fontWeight.semibold};
      text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere;
    }
    .default-schedule-warning button:hover { text-decoration-thickness: 2px; }
    @media (pointer: coarse) {
      .default-schedule-warning button { display: inline-block; min-height: 44px; }
    }
    @container (min-width: 541px) {
      .absence-rule { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 6px; }
      .absence-rule > .delay-field, .absence-rule > .mode-field {
        display: grid; grid-row: span 3; grid-template-rows: subgrid; gap: 6px;
      }
      .absence-rule > .mode-field > label { display: grid; grid-row: span 2; grid-template-rows: subgrid; gap: 6px; }
      .absence-rule .help { margin-top: 0; }
      .delay-field { grid-column: 1 / -1; }
      .delay-controls { width: 230px; max-width: 100%; }
    }
    @container (min-width: 900px) {
      .absence-rule { grid-template-columns: 230px repeat(2, minmax(0, 1fr)); }
      .delay-field { grid-column: auto; }
    }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; align-items: end; }
    button { cursor: pointer; } button:disabled { cursor: default; opacity: .5; }
    .primary { background: var(--primary-color); color: var(--text-primary-color, white); }
    .error { color: var(--error-color); white-space: pre-line; } ul { padding-left: 20px; } li { margin: 8px 0; }
    fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
    .quick-return-heading { flex-wrap: nowrap; align-items: center; }
    .quick-return-panel ha-icon { display: inline-flex; align-items: center; justify-content: center; line-height: 1; vertical-align: middle; flex-shrink: 0; }
    .return-header-details { display: flex; align-items: center; justify-content: flex-end; min-width: 0; max-width: 55%; }
    .return-title-group { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
    .return-title-group > ha-icon { --mdc-icon-size: 24px; color: var(--secondary-text-color); flex: 0 0 auto; }
    .return-title-copy { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
    .return-title-copy .status-copy { line-height: 24px; }
    .return-title-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 6px; row-gap: 2px; align-items: center; min-width: 0; max-width: 100%; }
    .return-title-line > .return-context-status { grid-column: 1; }
    .return-title-line:has(> .preparation-info) > .return-context-status { contain: inline-size; width: 100%; }
    .return-title-line > .return-context-status span { min-width: 0; overflow-wrap: anywhere; }
    .return-title-line > .preparation-info { grid-column: 2; grid-row: 1 / span 2; display: grid; grid-template-rows: subgrid; }
    .return-title-line .preparation-info .inline-help-wrapper { grid-row: 1 / span 2; display: grid; grid-template-rows: subgrid; }
    .return-title-line .preparation-info button.inline-help { grid-row: 1 / span 2; height: 100%; display: grid; grid-template-rows: subgrid; }
    .return-title-line .preparation-info button.inline-help ha-icon { grid-row: 1; align-self: center; }
    .return-title-line .status-copy { min-width: 0; overflow-wrap: anywhere; }
    .compact-return-indicators { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 12px; }
    .compact-return-indicators ha-icon { --mdc-icon-size: 18px; }
    .compact-return-delay { display: inline-flex; align-items: center; gap: 4px; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; white-space: nowrap; }
    .return-timeline { margin: 0; min-width: 0; }
    .panel-return-timeline .panel-return-times, .panel-return-modes { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-width: 0; }
    .panel-return-times > span { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
    .panel-return-times ha-icon { --mdc-icon-size: 18px; width: 18px; height: 18px; color: var(--secondary-text-color); flex: 0 0 auto; }
    .panel-return-times .return-time-value, .panel-return-times button.arrival-edit-trigger { font-family: inherit; font-size: ${fontSize.body}; font-weight: ${fontWeight.semibold}; line-height: 22px; overflow-wrap: anywhere; }
    .panel-return-times .panel-arrival-input .arrival-trigger-value { box-sizing: border-box; display: inline-flex; align-items: center; min-height: 32px; padding: 4px 8px; border: 1px solid var(--divider-color); border-radius: 6px; background: color-mix(in srgb, var(--secondary-background-color) 80%, #000); text-decoration: none; }
    .panel-arrival-input:focus-visible .arrival-trigger-value { outline: 2px solid var(--primary-color); outline-offset: 1px; }
    .panel-return-times > span:last-child { justify-content: flex-end; text-align: end; }
    .return-endpoint-help, .compact-return-indicators > span, .return-context-status { position: relative; cursor: help; }
    .panel-return-times .arrival-icon.return-endpoint-help { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 32px; }
    .return-endpoint-help .inline-help-tooltip:not(.visible), .compact-return-indicators .inline-help-tooltip:not(.visible), .return-context-status .inline-help-tooltip:not(.visible) { display: none; }
    .panel-return-modes { font-size: ${fontSize.secondary}; color: var(--secondary-text-color); }
    .panel-return-modes .return-mode-chip { position: relative; min-width: 0; max-width: 50%; cursor: help; }
    .panel-return-modes .inline-help-tooltip:not(.visible) { display: none; }
    .return-mode-chip { display: inline-flex; align-items: center; gap: 6px; justify-self: start; min-width: 0; max-width: 100%; padding: 0; border: 0; font-size: ${fontSize.secondary}; line-height: 18px; color: var(--secondary-text-color); background: transparent; }
    .return-mode-chip.arrival-mode { justify-self: end; }
    .return-mode-chip span { overflow-wrap: anywhere; }
    .return-mode-chip ha-icon { --mdc-icon-size: 16px; }
    .return-time-value { display: flex; align-items: center; min-height: 44px; font-size: ${fontSize.heading}; font-weight: ${fontWeight.semibold}; line-height: 22px; overflow-wrap: anywhere; }
    @container (max-width: 420px) { .compact-return-indicators { justify-content: flex-end; gap: 8px; }  }
    .return-context-status { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 18px; }
    .return-context-status.state-preparing { color: color-mix(in srgb, var(--primary-color) 45%, var(--primary-text-color)); }
    .return-context-status.state-error { color: color-mix(in srgb, var(--error-color, #c62828) 45%, var(--primary-text-color)); }
    .saved-return-arrival { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-inline-start: 36px; min-width: 0; color: var(--secondary-text-color); }
    .saved-return-arrival .arrival-value-controls { min-width: 0; max-width: 100%; }
    .saved-return-arrival .arrival-context { position: relative; }
    .saved-return-arrival .arrival-icon { position: absolute; inset-inline-start: -36px; top: 50%; transform: translateY(-50%); }
    .arrival-context { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: ${fontSize.secondary}; line-height: 20px; }
    .arrival-label { white-space: nowrap; }
    button.arrival-edit-trigger { display: inline-flex; align-items: center; gap: 6px; padding: 3px 0; border: 0; background: transparent; color: var(--primary-text-color); font-size: ${fontSize.heading}; font-weight: ${fontWeight.semibold}; line-height: 22px; min-height: 44px; text-align: inherit; max-width: 100%; }
    .arrival-edit-trigger .arrival-trigger-value { text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
    button.arrival-edit-trigger.pending-arrival-chip { font-size: ${fontSize.body}; font-weight: ${fontWeight.medium}; line-height: 20px; padding: 0; }
    .pending-arrival-chip .pending-arrival-surface { padding: 5px 10px; border: 1px solid var(--divider-color); border-radius: 8px; background: color-mix(in srgb, var(--primary-color) 8%, transparent); }
    .pending-arrival-chip .arrival-trigger-value { text-decoration: none; }
    button.pending-arrival-chip:hover:not(:disabled), button.pending-arrival-chip:focus-visible { background: transparent; }
    .pending-arrival-chip:hover:not(:disabled) .pending-arrival-surface, .pending-arrival-chip:focus-visible .pending-arrival-surface { background: color-mix(in srgb, var(--primary-color) 15%, transparent); }
    .pending-arrival-chip:disabled .pending-arrival-surface { background: color-mix(in srgb, var(--secondary-text-color) 6%, transparent); color: var(--secondary-text-color); }
    .arrival-edit-trigger ha-icon { --mdc-icon-size: 16px; color: var(--primary-color); flex: 0 0 auto; }
    .arrival-edit-trigger:hover:not(:disabled), .arrival-edit-trigger:focus-visible { color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 6%, transparent); }
    .quick-return-panel button.arrival-edit-trigger:disabled { background: transparent; border: 0; }
    .preparation-info { display: inline-flex; align-items: center; flex: 0 0 auto; }
    .preparation-info button.inline-help { width: 44px; height: 44px; min-height: 44px; padding: 0; justify-content: flex-start; border: 0; background: transparent; color: var(--secondary-text-color); }
    .preparation-info button.inline-help:hover, .preparation-info button.inline-help:focus-visible { background: color-mix(in srgb, var(--primary-color) 7%, transparent); }
    button.episode-action.cancel-return { min-height: 44px; padding: 0; border: 0; background: transparent; }
    .cancel-return-surface { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 4px 10px; box-sizing: border-box; border-radius: 8px; background: color-mix(in srgb, var(--error-color, #c62828) 70%, #000); color: #fff; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; line-height: 20px; }
    button.episode-action.cancel-return:hover:not(:disabled), button.episode-action.cancel-return:focus-visible:not(:disabled) { background: transparent; }
    .cancel-return:hover:not(:disabled) .cancel-return-surface, .cancel-return:focus-visible:not(:disabled) .cancel-return-surface { background: color-mix(in srgb, var(--error-color, #c62828) 60%, #000); }
    button.episode-action.cancel-return:focus-visible { outline: 2px solid var(--error-color, #c62828); outline-offset: 2px; }
    .quick-return-panel button.cancel-return:disabled { background: transparent; border: 0; }
    .cancel-return:disabled .cancel-return-surface { background: color-mix(in srgb, var(--disabled-text-color, var(--secondary-text-color)) 12%, var(--secondary-background-color)); color: var(--disabled-text-color, var(--secondary-text-color)); }
    button.compact-editor-action { min-height: 44px; padding: 0; border: 0; background: transparent; }
    .editor-action-surface { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 4px 10px; box-sizing: border-box; border-radius: 8px; background: color-mix(in srgb, var(--episode-action-color) 70%, #000); color: #fff; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; line-height: 20px; }
    button.compact-editor-action:hover:not(:disabled), button.compact-editor-action:focus-visible:not(:disabled) { background: transparent; }
    .compact-editor-action:hover:not(:disabled) .editor-action-surface, .compact-editor-action:focus-visible:not(:disabled) .editor-action-surface { background: color-mix(in srgb, var(--episode-action-color) 60%, #000); }
    .quick-return-panel button.compact-editor-action:disabled { background: transparent; border: 0; }
    .compact-editor-action:disabled .editor-action-surface { background: color-mix(in srgb, var(--disabled-text-color, var(--secondary-text-color)) 12%, var(--secondary-background-color)); color: var(--disabled-text-color, var(--secondary-text-color)); }

  `];

  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("data")) {
      this.dismissPreparationHelp();
    }
    if (changed.has("data") || changed.has("hass") || changed.has("compact")) this.timelineNow = Date.now();
    if (!this.manualDate) this.manualDate = this.today;
    if (!this.manualTime) {
      const now = new Date();
      const next = returnWallTime(new Date(now.getTime() + 60 * 60_000).toISOString(), this.timeZone);
      this.manualTime = next.slice(0, 10) === returnWallTime(now.toISOString(), this.timeZone).slice(0, 10) ? next.slice(11) : "23:59";
    }
    if (changed.has("data") && !this.dirty) { this.draft = plannedReturnDraft(this.data?.planned_return); this.syncDelayValue(); }
    if (changed.has("data") && this.data?.planned_return_status?.return_at) this.arrivalBaseline = returnWallTime(this.data.planned_return_status.return_at, this.timeZone);
    if (changed.has("data") && (!this.data?.planned_return_status || !plannedReturnEpisodeActive(this.data.planned_return_status))) this.arrivalEditorOpen = false;
    if (changed.has("data") && this.arrivalDirty) {
      const status = this.data?.planned_return_status;
      if (!status || !this.hasArrivalControls(status) || (status.return_at && this.arrival === returnWallTime(status.return_at, this.timeZone))) this.arrivalDirty = false;
    }
    if ((changed.has("data") || changed.has("hass")) && !this.arrivalDirty) {
      this.arrival = returnWallTime(this.data?.planned_return_status?.return_at ?? new Date().toISOString(), this.timeZone);
      this.arrivalBaseline = this.arrival;
    }
  }
  protected updated(changed: PropertyValues): void {
    dismissDisconnectedInlineHelp();
    this.syncTimelineClock();
    // Replacing options can change a native select after its value binding ran.
    // Reconcile once the complete library is rendered, keeping the draft visible.
    for (const field of ["away_target", "destination_target"] as const) {
      const select = this.shadowRoot?.querySelector<HTMLSelectElement>(`select[data-field="${field}"]`);
      const value = plannedReturnTargetKey(this.draft[field]);
      if (select && select.value !== value) select.value = value;
    }
    if (changed.has("busy")) this.dispatchEvent(new CustomEvent("planned-return-busy", { bubbles: true, composed: true, detail: this.busy }));
    if (changed.has("dirty") || changed.has("arrivalDirty")) this.dispatchEvent(new CustomEvent("velair-dirty-changed", { bubbles: true, composed: true, detail: { dirty: this.dirty || this.arrivalDirty, scope: "planned-return" } }));
  }
  private get today(): string { return returnWallTime(new Date().toISOString(), this.timeZone).slice(0, 10); }
  private get timeZone(): string { return this.hass?.config?.time_zone ?? "UTC"; }
  private syncDelayValue(): void { this.delayValue = String(this.delayUnit === "hours" ? Math.round(this.draft.absence_delay_minutes / 60 * 100) / 100 : this.draft.absence_delay_minutes); }
  private get delayValid(): boolean {
    const value = Number(this.delayValue);
    return this.delayValue.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= (this.delayUnit === "hours" ? 24 : 1440) && (this.delayUnit === "hours" || Number.isInteger(value));
  }
  private editDelay(e: Event): void {
    if (this.busy) return;
    this.delayValue = (e.target as HTMLInputElement).value;
    this.dirty = true;
    if (this.delayValid) this.patch({ absence_delay_minutes: Math.round(Number(this.delayValue) * (this.delayUnit === "hours" ? 60 : 1)) });
  }
  private patch(patch: Partial<PlannedReturnDraft>): void { if (this.busy) return; this.draft = { ...this.draft, ...patch }; this.dirty = true; }
  private async run(action: (api: VelairApiClient) => Promise<ScheduleResponse>, savesConfiguration = false, closesArrivalEditor = false): Promise<void> {
    if (!this.hass || this.busy) return;
    this.busy = true; this.error = undefined; this.settingsError = undefined;
    let restoreArrivalFocus = false;
    try {
      const data = await action(new VelairApiClient(this.hass));
      if (savesConfiguration) this.dirty = false;
      if (!savesConfiguration) { this.arrivalDirty = false; this.applyAwayNow = false; }
      if (closesArrivalEditor) { this.arrivalEditorOpen = false; restoreArrivalFocus = true; }
      this.data = data;
      this.dispatchEvent(new CustomEvent("planned-return-updated", { detail: data, bubbles: true, composed: true }));
    } catch (error) {
      const message = backendErrorMessage(error, this.t("plannedReturnError"));
      if (savesConfiguration) this.settingsError = message;
      else this.error = message;
    }
    finally { this.busy = false; }
    if (restoreArrivalFocus && this.isConnected) {
      await this.updateComplete;
      this.focusArrivalControl();
    }
  }
  private targetSelect(field: "away_target" | "destination_target", label: TranslationKey) {
    const target = this.draft[field];
    const value = plannedReturnTargetKey(target);
    const presentation = plannedReturnTargetPresentation(target, this.data, this.t);
    const library = target.kind === "mode" ? this.data?.modes : this.data?.profiles;
    const missing = "id" in target && !library?.some(item => item.key === target.id);
    const destination = field === "destination_target";
    return html`<label><span class="field-label">${this.t(label)}</span><span class="select-wrap"><ha-icon icon=${presentation.icon}></ha-icon><select data-field=${field} aria-describedby=${destination ? "destination-help" : nothing} .value=${live(value)} ?disabled=${this.busy} @change=${(e: Event) => this.patch({ [field]: plannedReturnTargetFromKey((e.target as HTMLSelectElement).value) })}>
      <option value="default" ?selected=${value === "default"}>${this.t("modeDefault")}</option>
      ${destination ? html`<option value="previous" ?selected=${value === "previous"}>${this.t("plannedReturnRestorePrevious")}</option>` : nothing}
      ${missing ? html`<option value=${value} selected>${presentation.label}</option>` : nothing}
      ${(["mode", "profile"] as const).map(kind => html`<optgroup label=${this.t(kind === "mode" ? "plannedReturnModesGroup" : "profiles")}>
        ${(kind === "mode" ? this.data?.modes ?? [] : this.data?.profiles ?? []).map(item => {
          const option = { kind, id: item.key };
          const key = plannedReturnTargetKey(option);
          return html`<option value=${key} ?selected=${value === key}>${plannedReturnTargetPresentation(option, this.data, this.t).label}</option>`;
        })}
      </optgroup>`)}
    </select></span></label>`;
  }
  private destinationHelp() {
    const kind = this.draft.destination_target.kind;
    if (kind === "previous") return this.t("plannedReturnPreviousHelp");
    if (kind !== "default") return this.t("plannedReturnReturnSetupHelp");
    const empty = controlUnitIds(this.data).filter(id => {
      const zone = this.data?.zones?.[id];
      const schedule = this.data?.resolved_default_schedules?.[id];
      return zone?.enabled && !zone.execution && schedule && WEEKDAYS.every(day => schedule[day]?.length === 0);
    });
    const help = this.t("plannedReturnDefaultHelp");
    if (!empty.length) return help;
    const [before, after] = this.t("plannedReturnDefaultEmpty", { rooms: "{rooms}" }).split("{rooms}");
    const names = empty.map(id => controlUnitLabel(this.data, this.hass, id));
    const parts = new Intl.ListFormat(languageFromHass(this.hass)).formatToParts(names);
    let index = 0;
    const links = parts.map(part => {
      if (part.type === "literal") return part.value;
      const entity = empty[index++];
      return html`<button type="button" data-entity=${entity} ?disabled=${this.busy}
        aria-label=${this.t("plannedReturnOpenDefault", { room: part.value })}
        @click=${() => this.dispatchEvent(new CustomEvent("velair-open-return-schedule", {
          bubbles: true, composed: true, detail: entity,
        }))}>${part.value}</button>`;
    });
    return html`${help}<span class="default-schedule-warning">
      <strong>${this.t("plannedReturnDefaultEmptyTitle")}</strong>${before}${links}${after}
    </span>`;
  }
  private sourceState(id: string): "home" | "away" | "unknown" {
    const saved = this.data?.planned_return_status?.sources?.find((source) => source.entity_id === id);
    if (saved) return saved.state;
    const value = this.hass?.states?.[id]?.state;
    if (id === "zone.home") {
      if (value === undefined || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return "unknown";
      const count = Number(value);
      return Number.isFinite(count) && Number.isInteger(count) && count >= 0 ? (count > 0 ? "home" : "away") : "unknown";
    }
    return value === "on" || value === "home" ? "home" : value === "off" || value === "not_home" ? "away" : "unknown";
  }
  private renderSourceSummary() {
    const counts = { home: 0, away: 0, unknown: 0 };
    for (const id of this.draft.occupancy_entity_ids) counts[this.sourceState(id)]++;
    return html`<button type="button" class="sources-toggle" aria-expanded=${String(this.sourcesExpanded)} aria-controls="configured-occupancy-sources" ?disabled=${this.busy} @click=${() => { this.sourcesExpanded = !this.sourcesExpanded; }}>
      <ha-icon icon=${this.sourcesExpanded ? "mdi:chevron-down" : "mdi:chevron-right"}></ha-icon>
      <span>${this.t("plannedReturnSourceCount", { count: this.draft.occupancy_entity_ids.length })}</span>
      <span class="source-counts">
        <span class="source-count home" data-count="home" title=${this.t("plannedReturnSourceHomeCount", { count: counts.home })}><ha-icon icon="mdi:home-account" aria-hidden="true"></ha-icon><span class="source-count-label">${this.t("plannedReturnSourceHomeCount", { count: counts.home })}</span><span class="source-count-value" aria-hidden="true">${counts.home}</span></span>
        <span class="source-count away" data-count="away" title=${this.t("plannedReturnSourceAwayCount", { count: counts.away })}><ha-icon icon="mdi:home-outline" aria-hidden="true"></ha-icon><span class="source-count-label">${this.t("plannedReturnSourceAwayCount", { count: counts.away })}</span><span class="source-count-value" aria-hidden="true">${counts.away}</span></span>
        ${counts.unknown ? html`<span class="source-count unknown" data-count="unknown" title=${this.t("plannedReturnSourceUnknownCount", { count: counts.unknown })}><ha-icon icon="mdi:home-question-outline" aria-hidden="true"></ha-icon><span class="source-count-label">${this.t("plannedReturnSourceUnknownCount", { count: counts.unknown })}</span><span class="source-count-value" aria-hidden="true">${counts.unknown}</span></span>` : nothing}
      </span>
    </button>`;
  }
  private renderSettings() {
    const sources = this.draft.occupancy_entity_ids;
    const candidates = Object.keys(this.hass?.states ?? {}).filter((id) => /^(binary_sensor|input_boolean|group)\./.test(id) || id === "zone.home");
    const invalid = this.draft.enabled && (!sources.length || sources.some((id) => !candidates.includes(id)));
    return html`<section class="planned-return-settings">
      <form @submit=${(e: Event) => { e.preventDefault(); if (!invalid && this.delayValid) void this.run((api) => api.updatePlannedReturn(this.draft), true); }}>
      <fieldset ?disabled=${this.busy}>
        <p class="help">${this.t("plannedReturnSetupConflictHelp")}</p>
        <section class="settings-zone-order presence-settings">
          <div class="section-heading"><ha-icon class="settings-startup-icon" icon="mdi:home-account"></ha-icon><div><span class="section-label">${this.t("plannedReturnAwayAndReturn")}</span><p>${this.t("plannedReturnAwayAndReturnHelp")}</p></div></div>
          <p class="help occupancy-description">${this.t("plannedReturnPresenceDescription")}</p>
          <div class="occupancy-fields">
            <div><div class="source-add"><label><span class="field-label">${this.t("plannedReturnOccupancy")}</span><span class="select-wrap"><ha-icon icon="mdi:home-account"></ha-icon><select data-field="occupancy_entity_ids" .value=${this.sourceToAdd} ?disabled=${this.busy} aria-invalid=${invalid ? "true" : "false"} @change=${(e: Event) => { this.sourceToAdd = (e.target as HTMLSelectElement).value; }}><option value="">${this.t("none")}</option>${candidates.filter((id) => !sources.includes(id)).map((id) => { const name = entityName(this.hass, id); return html`<option value=${id}>${name === id ? id : `${name} (${id})`}</option>`; })}</select></span></label><button class="icon-button success add-source" type="button" title=${this.t("plannedReturnAddSource")} aria-label=${this.t("plannedReturnAddSource")} ?disabled=${this.busy || !this.sourceToAdd} @click=${() => { this.patch({ occupancy_entity_ids: [...sources, this.sourceToAdd] }); this.sourceToAdd = ""; }}><ha-icon icon="mdi:plus"></ha-icon></button></div>
            <div class="configured-source-panel">${this.renderSourceSummary()}<ul id="configured-occupancy-sources" class="source-list configured-sources" ?hidden=${!this.sourcesExpanded}>${sources.map((id) => html`<li data-source=${id}><ha-icon icon=${this.hass?.states?.[id]?.attributes?.icon ?? "mdi:home-account"}></ha-icon><span class="source-copy">${entityName(this.hass, id)}<small>${id}</small></span><button class="icon-button danger remove-source" type="button" ?disabled=${this.busy} title=${this.t("plannedReturnRemoveSource", { entity: id })} aria-label=${this.t("plannedReturnRemoveSource", { entity: id })} @click=${() => this.patch({ occupancy_entity_ids: sources.filter((source) => source !== id) })}><ha-icon icon="mdi:trash-can"></ha-icon></button></li>`)}</ul></div></div>
          </div>
          ${invalid ? html`<p class="error" role="alert">${this.t("plannedReturnSensorInvalid")}</p>` : nothing}
          <div class="absence-rule"><div class="delay-field"><label class="field-label" for="absence-delay">${this.t("plannedReturnEmptyFor")}</label><div class="delay-controls"><input id="absence-delay" type="number" min="0" max=${this.delayUnit === "hours" ? "24" : "1440"} step=${this.delayUnit === "hours" ? "any" : "1"} required ?disabled=${this.busy} aria-invalid=${this.delayValid ? "false" : "true"} .value=${live(this.delayValue)} @input=${(e: Event) => this.editDelay(e)} @blur=${() => { if (!this.busy && this.delayValid) this.syncDelayValue(); }}><span class="select-wrap"><select class="delay-unit" data-field="delay_unit" aria-label=${this.t("plannedReturnDelayUnit")} .value=${this.delayUnit} ?disabled=${this.busy} @change=${(e: Event) => { if (this.busy) return; this.delayUnit = (e.target as HTMLSelectElement).value as "minutes" | "hours"; this.syncDelayValue(); }}><option value="minutes">${this.t("plannedReturnMinutes")}</option><option value="hours">${this.t("plannedReturnHours")}</option></select></span></div>${this.delayUnit === "hours" && this.delayValid ? html`<p class="help effective-delay">${this.t("plannedReturnEffectiveDelay", { minutes: this.draft.absence_delay_minutes })}</p>` : nothing}<p class="help absence-delay-help">${this.t(sources.length ? "plannedReturnAbsenceDelayHelp" : "plannedReturnSensorlessSetupHelp")}</p></div>
            <div class="mode-field away-mode">${this.targetSelect("away_target", "plannedReturnChooseAwaySetup")}<p class="help">${this.t("plannedReturnAwaySetupHelp")}</p></div>
            <div class="mode-field return-mode">${this.targetSelect("destination_target", "plannedReturnChooseReturnSetup")}<p class="help" id="destination-help" aria-live="polite">${this.destinationHelp()}</p></div>
          </div>
        </section>
        <section class="settings-zone-order weekly-settings">
          <div class="section-heading"><ha-icon class="settings-startup-icon" icon="mdi:home-clock-outline"></ha-icon><div><span class="section-label">${this.t("plannedReturnArrivalTimes")}</span><p>${this.t("plannedReturnWeeklyDescription")}</p></div></div>
          <div class="days">${orderedWeekdays(this.data?.settings?.first_weekday ?? "monday").map((day) => html`<div class="day" data-weekday=${day}><label>${this.weekdayName(day)}<input type="time" ?disabled=${this.busy} .value=${this.draft.weekly[day] ?? ""} @input=${(e: Event) => this.patch({ weekly: { ...this.draft.weekly, [day]: (e.target as HTMLInputElement).value || null } })}></label></div>`)}</div>
          <p class="help timezone-help">${this.t("plannedReturnTimezone", { zone: this.timeZone })}</p>
        </section>
        ${renderDraftActionFooter({
          className: "footer-actions",
          pending: this.dirty,
          content: html`
            ${this.settingsError ? html`<p class="error draft-action-feedback" role="alert">${this.settingsError}</p>` : nothing}
            <button type="button" ?disabled=${this.busy || !this.dirty}
              @click=${() => { this.draft = plannedReturnDraft(this.data?.planned_return); this.syncDelayValue(); this.dirty = false; this.error = undefined; this.settingsError = undefined; }}>${this.t("cancel")}</button>
            <button class="command-button primary draft-action-primary" type="submit"
              ?disabled=${this.busy || invalid || !this.delayValid || !this.dirty}>${this.t("save")}</button>`,
        })}
      </fieldset></form></section>`;
  }
  private get displayHour12(): boolean | undefined { return this.hass?.locale?.time_format === "12" ? true : this.hass?.locale?.time_format === "24" ? false : undefined; }
  private displayTime(iso: string): string {
    return new Date(iso).toLocaleString(this.hass?.language ?? "en", { timeZone: this.timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: this.displayHour12 });
  }
  private adjust(): void {
    const iso = returnWallTimeToIso(this.arrival, this.timeZone, Date.now());
    if (!iso) { this.error = this.t("plannedReturnInvalidTime"); return; }
    void this.run((api) => api.adjustPlannedReturn(iso), false, true);
  }
  private start(): void {
    if (this.busy || this.dirty || !this.data?.planned_return_status?.can_start) return;
    const iso = returnWallTimeToIso(`${this.manualDate}T${this.manualTime}`, this.timeZone, Date.now());
    if (!iso || Date.parse(iso) <= Date.now()) { this.error = this.t("plannedReturnInvalidTime"); return; }
    const applyAwayNow = this.applyAwayNow && this.hasSavedOccupancySources(this.data.planned_return_status);
    void this.run((api) => api.startPlannedReturn(iso, applyAwayNow));
  }
  private renderNotices() { return this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing; }
  private hasArrivalControls(status: PlannedReturnStatus): boolean {
    return plannedReturnEpisodeActive(status);
  }
  private editArrival(e: Event, part: "date" | "time"): void {
    if (this.busy) { (e.target as HTMLInputElement).value = part === "date" ? this.arrival.slice(0, 10) : this.arrival.slice(11); return; }
    const value = (e.target as HTMLInputElement).value;
    this.arrival = part === "date" ? `${value}T${this.arrival.slice(11)}` : `${this.arrival.slice(0, 10)}T${value}`;
    this.arrivalDirty = this.arrival !== this.arrivalBaseline;
  }
  private renderRoutine() {
    const config = this.settings ? this.draft : plannedReturnDraft(this.data?.planned_return);
    return html`<div class=${`status-item routine-status ${config.enabled ? "is-enabled" : ""}`}>
      <div class="routine-header" role="group" aria-label=${`${this.t("plannedReturnAutomaticOrigin")}: ${this.t(config.enabled ? "plannedReturnRoutineEnabled" : "plannedReturnRoutineDisabled")}`}><ha-icon icon=${config.enabled ? "mdi:calendar-check-outline" : "mdi:calendar-blank-outline"}></ha-icon><div class="status-copy">${this.t("plannedReturnAutomaticOrigin")}</div>${this.settings ? html`<ha-switch class="routine-toggle" .checked=${config.enabled} ?disabled=${this.busy} aria-label=${this.t("plannedReturnEnabled")} aria-describedby="weekly-routine-help" @change=${(e: Event) => { const toggle = e.target as HTMLInputElement; if (this.busy) { toggle.checked = this.draft.enabled; return; } this.patch({ enabled: Boolean(toggle.checked) }); }}></ha-switch>` : nothing}</div>
      ${this.settings ? html`<p class="help routine-toggle-help" id="weekly-routine-help">${this.t("plannedReturnRoutineSetupScopeHelp")}</p>` : nothing}
      <div class="routine-flow">
        <div class="routine-step away-step"><ha-icon icon="mdi:home-export-outline"></ha-icon><small>${this.t("plannedReturnAway")}</small><strong>${plannedReturnTargetPresentation(config.away_target, this.data, this.t).label}</strong><span class="flow-delay" title=${this.t("plannedReturnConfirmationSummary", { minutes: config.absence_delay_minutes })}><ha-icon icon="mdi:timer-outline"></ha-icon>${this.t("plannedReturnDelaySummary", { minutes: config.absence_delay_minutes })}</span></div>
        <ha-icon class="flow-arrow" icon="mdi:arrow-right"></ha-icon>
        <div class="routine-step preparation-step" title=${this.t("plannedReturnPreparationHelp")}><ha-icon icon="mdi:clock-fast"></ha-icon><span>${this.t("plannedReturnZonePreparation")}</span><small>${this.t("plannedReturnAdaptiveSummary")}</small></div>
        <ha-icon class="flow-arrow" icon="mdi:arrow-right"></ha-icon>
        <div class="routine-step destination-step"><ha-icon icon="mdi:home-import-outline"></ha-icon><small>${this.t("plannedReturnDestination")}</small><strong>${plannedReturnTargetPresentation(config.destination_target, this.data, this.t).label}</strong></div>
      </div>
      ${renderPlannedReturnPreparation({
        preparation: this.data?.planned_return_status?.preparation,
        data: this.data,
        hass: this.hass,
        t: this.t,
        expanded: this.preparationExpanded,
        toggle: () => { this.preparationExpanded = !this.preparationExpanded; },
        displayTime: (iso) => this.displayTime(iso),
      })}
    </div>`;
  }
  private hasSavedOccupancySources(status: PlannedReturnStatus): boolean {
    return (this.data?.planned_return?.occupancy_entity_ids ?? (status.sources ?? []).map((source) => source.entity_id)).length > 0;
  }
  private renderOccupancy(status: PlannedReturnStatus) {
    if (!this.hasSavedOccupancySources(status)) return html`<div class="occupancy-panel unmonitored-occupancy"><div class="status-item aggregate-occupancy"><ha-icon icon="mdi:home-outline" aria-hidden="true"></ha-icon><div class="status-copy"><small>${this.t("plannedReturnHousehold")}</small><strong>${this.t("plannedReturnOccupancyUnmonitored")}</strong></div></div><p class="help">${this.t("plannedReturnUnmonitoredSetupHelp")}</p></div>`;
    const counts = { home: 0, away: 0, unknown: 0 };
    for (const source of status.sources ?? []) counts[source.state]++;
    const icon = status.occupancy === "home" ? "mdi:home-account" : status.occupancy === "away" ? "mdi:home-outline" : "mdi:home-question-outline";
    return html`<div class="occupancy-panel">
      <div class=${`status-item aggregate-occupancy ${status.occupancy === "home" ? "is-home" : ""}`}><ha-icon icon=${icon}></ha-icon><div class="status-copy"><small>${this.t("plannedReturnHousehold")}</small><strong>${this.t(`plannedReturnOccupancy_${status.occupancy}` as TranslationKey)}</strong></div><div class="runtime-source-controls">
        <span class="source-count home" data-runtime-count="home" role="img" title=${this.t("plannedReturnSourceHomeCount", { count: counts.home })} aria-label=${this.t("plannedReturnSourceHomeCount", { count: counts.home })}><ha-icon icon="mdi:home-account"></ha-icon>${counts.home}</span>
        <span class="source-count away" data-runtime-count="away" role="img" title=${this.t("plannedReturnSourceAwayCount", { count: counts.away })} aria-label=${this.t("plannedReturnSourceAwayCount", { count: counts.away })}><ha-icon icon="mdi:home-outline"></ha-icon>${counts.away}</span>
        ${counts.unknown ? html`<span class="source-count unknown" data-runtime-count="unknown" role="img" title=${this.t("plannedReturnSourceUnknownCount", { count: counts.unknown })} aria-label=${this.t("plannedReturnSourceUnknownCount", { count: counts.unknown })}><ha-icon icon="mdi:home-question-outline"></ha-icon>${counts.unknown}</span>` : nothing}
        <button type="button" class="runtime-sources-toggle" aria-label=${this.t("plannedReturnShowSources")} aria-expanded=${String(this.runtimeSourcesExpanded)} aria-controls="runtime-occupancy-sources" @click=${() => { this.runtimeSourcesExpanded = !this.runtimeSourcesExpanded; }}><ha-icon icon=${this.runtimeSourcesExpanded ? "mdi:chevron-up" : "mdi:chevron-down"}></ha-icon></button>
      </div></div>
      <ul id="runtime-occupancy-sources" class="source-list runtime-sources" ?hidden=${!this.runtimeSourcesExpanded}>${(status.sources ?? []).map((source) => html`<li data-source=${source.entity_id}><ha-icon icon=${this.hass?.states?.[source.entity_id]?.attributes?.icon ?? "mdi:home-account"}></ha-icon><span class="source-copy">${entityName(this.hass, source.entity_id)}<small>${source.entity_id}</small></span><span>${this.t(`plannedReturnOccupancy_${source.state}` as TranslationKey)}</span></li>`)}</ul>
      ${status.occupancy === "unknown" ? html`<p class="help status-unknown-help">${this.t("plannedReturnUnknownHelp")}</p>` : nothing}
    </div>`;
  }
  private dismissPreparationHelp(): void {
    const button = this.shadowRoot?.querySelector<HTMLButtonElement>("#return-preparation-help-trigger");
    if (button?.getAttribute("aria-expanded") === "true") button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  }
  private focusArrivalControl(): void {
    const trigger = this.shadowRoot?.querySelector<HTMLButtonElement>(".arrival-edit-trigger");
    if (trigger && !trigger.disabled) trigger.focus();
    else this.shadowRoot?.querySelector<HTMLButtonElement>(".return-cancel-footer .cancel-return:not(:disabled)")?.focus();
  }
  private openArrivalEditor(): void {
    this.dismissPreparationHelp();
    this.arrivalEditorOpen = true;
    void this.updateComplete.then(() => this.shadowRoot?.querySelector<HTMLInputElement>("#episode-return-date")?.focus());
  }
  private async closeArrivalEditor(): Promise<void> {
    if (this.busy) return;
    const controls = Array.from(this.shadowRoot?.querySelectorAll<HTMLElement>(".arrival-editor,.arrival-editor-close") ?? []);
    if (controls.some((control) => Boolean(control.animate)) && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      await Promise.all(controls.filter((control) => Boolean(control.animate)).map((control) => control.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: 130, easing: "ease-out" }).finished.catch(() => undefined)));
    }
    const savedArrival = this.data?.planned_return_status?.return_at;
    this.arrival = savedArrival ? returnWallTime(savedArrival, this.timeZone) : this.arrivalBaseline;
    this.arrivalBaseline = this.arrival;
    this.arrivalDirty = false;
    this.error = undefined;
    this.arrivalEditorOpen = false;
    await this.updateComplete;
    this.focusArrivalControl();
  }
  private renderArrivalTrigger(status: PlannedReturnStatus, label?: string, pending = false, panel = false) {
    return html`<div class="arrival-value-controls"><button type="button" class=${`arrival-edit-trigger${pending ? " pending-arrival-chip" : ""}${panel ? " panel-arrival-input" : ""}`} ?disabled=${this.busy || !status.can_start} aria-label=${`${this.t("plannedReturnEditArrival")}: ${status.return_at ? this.displayTime(status.return_at) : this.t("plannedReturnNoTime")}`} aria-expanded=${String(this.arrivalEditorOpen)} aria-controls="episode-arrival-editor" @click=${() => this.openArrivalEditor()}>${pending || panel ? nothing : html`<ha-icon icon="mdi:pencil-outline" aria-hidden="true"></ha-icon>`}<span class=${`arrival-trigger-value${pending ? " pending-arrival-surface" : ""}`}>${label ?? (status.return_at ? this.displayTime(status.return_at) : this.t("plannedReturnNoTime"))}</span></button></div>`;
  }
  private renderEpisodeCancel(status: PlannedReturnStatus) {
    if (this.arrivalEditorOpen || !plannedReturnEpisodeActive(status) || !(status.can_cancel ?? !status.dismissed)) return nothing;
    return html`<button type="button" class="episode-action danger cancel-return" title=${this.t("plannedReturnCancelAction")} aria-label=${this.t("plannedReturnCancelAction")} ?disabled=${this.busy} @click=${() => void this.run((api) => api.cancelPlannedReturn())}><span class="cancel-return-surface"><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon><span>${this.t("cancel")}</span></span></button>`;
  }
  private renderEpisodeActions(status: PlannedReturnStatus) {
    if (!this.arrivalEditorOpen) return nothing;
    return html`<div class="episode-buttons"><button type="button" class="episode-action primary compact-editor-action arrival-editor-close" ?disabled=${this.busy} title=${this.t("plannedReturnCloseEditor")} aria-label=${this.t("plannedReturnCloseEditor")} @click=${() => void this.closeArrivalEditor()}><span class="editor-action-surface"><ha-icon icon="mdi:arrow-left" aria-hidden="true"></ha-icon><span>${this.t("plannedReturnEditorBack")}</span></span></button><div class="episode-confirm-actions"><button type="button" class="episode-action success compact-editor-action change-arrival" title=${this.t("plannedReturnChange")} aria-label=${this.t("plannedReturnChange")} ?disabled=${this.busy || !status.can_start || !this.arrivalDirty} @click=${() => this.adjust()}><span class="editor-action-surface"><ha-icon icon="mdi:check" aria-hidden="true"></ha-icon><span>${this.t("plannedReturnChangeAction")}</span></span></button></div></div>`;
  }
  private renderEpisode(status: PlannedReturnStatus) {
    const timeline = plannedReturnTimeline(status, this.timelineNow);
    const showTimeline = timeline && (!this.embedded || this.preparationPoints(status, timeline).length > 0);
    return html`<div class=${`episode-layout${this.compact ? "" : " panel-episode"}`}>
      ${showTimeline ? this.renderTimeline(status) : html`${this.embedded && timeline ? this.renderClimatePreparationMessage(status) : nothing}<div class="saved-return-arrival"><span class="arrival-context"><span class="arrival-icon" role="img" title=${this.t("plannedReturnArrival")} aria-label=${this.t("plannedReturnArrival")}><ha-icon icon="mdi:home-import-outline" aria-hidden="true"></ha-icon></span><span class="arrival-label">${this.t("plannedReturnArrival")}</span></span>${this.renderArrivalTrigger(status, undefined, true)}</div>`}
      ${this.arrivalEditorOpen ? html`<div id="episode-arrival-editor" class="arrival-editor"><div class="arrival-fields"><label for="episode-return-date">${this.t("plannedReturnDate")}<input id="episode-return-date" type="date" min=${this.today} ?disabled=${this.busy || !status.can_start} .value=${this.arrival.slice(0, 10)} @input=${(e: Event) => this.editArrival(e, "date")}></label><label for="episode-return-time">${this.t("plannedReturnTime")}<input id="episode-return-time" type="time" ?disabled=${this.busy || !status.can_start} .value=${this.arrival.slice(11)} @input=${(e: Event) => this.editArrival(e, "time")}></label></div></div>` : nothing}
      ${this.arrivalEditorOpen ? this.renderEpisodeActions(status) : (status.can_cancel ?? !status.dismissed) ? html`<div class="return-cancel-footer">${this.renderEpisodeCancel(status)}</div>` : nothing}
    </div>`;
  }
  private preparationPoints(status: PlannedReturnStatus, timeline: NonNullable<ReturnType<typeof plannedReturnTimeline>>) {
    return overviewPreparationPoints(currentArrivalPreparation(status, this.timelineNow), timeline.departure, controlUnitIds(this.data))
      .filter(point => !this.embedded || point.entityId === this.entityId);
  }
  private renderClimatePreparationMessage(status: PlannedReturnStatus) {
    const room = this.entityId ? preparationRoom(currentArrivalPreparation(status, this.timelineNow), this.entityId) : undefined;
    const key: TranslationKey = room?.state === "reached" ? "plannedReturnVisibilityReachedHelp"
      : room?.state === "arrivalOnly" ? "plannedReturnVisibilityArrivalOnlyHelp"
      : room?.source.reason ? plannedReturnPreparationReasons[room.source.reason] ?? "plannedReturnPreparationReasonUnknown"
      : room?.state === "suspended" ? "plannedReturnVisibilitySuspendedHelp"
      : "plannedReturnClimateNoEstimate";
    return html`<p class="help climate-return-message" role="status">${this.t(key)}</p>`;
  }
  private renderCompactIndicators(status: PlannedReturnStatus) {
    if (!this.hasSavedOccupancySources(status)) return nothing;
    const counts = { home: 0, away: 0, unknown: 0 };
    for (const source of status.sources ?? []) counts[source.state]++;
    const minutes = this.data?.planned_return?.absence_delay_minutes ?? 10;
    const confirmed = plannedReturnEpisodeActive(status) && (["away", "preparing"].includes(status.state) || status.state === "error" && Boolean(status.departure_at));
    return html`<div class="compact-return-indicators">
      ${(["home", "away", "unknown"] as const).map(state => {
        if (state === "unknown" && !counts.unknown) return nothing;
        const label = this.t(state === "home" ? "plannedReturnSourceHomeCount" : state === "away" ? "plannedReturnSourceAwayCount" : "plannedReturnSourceUnknownCount", { count: counts[state] });
        const names = (status.sources ?? []).filter(source => source.state === state).map(source => String(entityName(this.hass, source.entity_id)));
        return html`<span class=${`source-count ${state}`} data-runtime-count=${state} role="group" aria-label=${label}><ha-icon aria-hidden="true" icon=${state === "home" ? "mdi:home-account" : state === "away" ? "mdi:home-outline" : "mdi:home-question-outline"}></ha-icon><span aria-hidden="true">${counts[state]}</span>${renderInlineHelp(`compact-return-source-${state}`, label, [label, ...names], { appearance: "overlay" })}</span>`;
      })}
      ${!confirmed ? html`<span class="compact-return-delay" role="group" aria-label=${this.t("plannedReturnConfirmationSummary", { minutes })}><ha-icon aria-hidden="true" icon="mdi:timer-outline"></ha-icon><span aria-hidden="true">${plannedReturnDelay(minutes)}</span>${renderInlineHelp("compact-return-delay", this.t("plannedReturnConfirmationSummary", { minutes }), this.t("plannedReturnConfirmationSummary", { minutes }), { appearance: "overlay" })}</span>` : nothing}
    </div>`;
  }
  private renderTimeline(status: PlannedReturnStatus) {
    const timeline = plannedReturnTimeline(status, this.timelineNow);
    return timeline ? this.renderPanelTimeline(status, timeline) : nothing;
  }
  private renderPanelTimeline(status: PlannedReturnStatus, timeline: NonNullable<ReturnType<typeof plannedReturnTimeline>>) {
    const labels = plannedReturnTimelineLabels(timeline.departure, timeline.arrival, this.timeZone, languageFromHass(this.hass), this.displayHour12);
    const points = this.preparationPoints(status, timeline);
    const names = Object.fromEntries(points.map(point => [point.entityId, controlUnitLabel(this.data, this.hass, point.entityId)]));
    const departureTarget = plannedReturnTarget(status.away_target, status.away_mode_id);
    const departure = plannedReturnTargetPresentation(departureTarget, this.data, this.t);
    const departureMode = departure.label;
    const arrivalTarget = plannedReturnTarget(status.destination_target, status.destination_mode_id);
    const arrival = plannedReturnTargetPresentation(arrivalTarget, this.data, this.t);
    const arrivalMode = arrival.label;
    return html`<div class="return-timeline panel-return-timeline" role="group" aria-label=${this.t("plannedReturnTimeline")}>
      <div class="panel-return-times"><span class="return-endpoint-help"><span class="departure-icon" role="img" aria-label=${this.t("plannedReturnDeparted")}><ha-icon icon="mdi:home-export-outline" aria-hidden="true"></ha-icon></span><strong class="return-time-value" aria-label=${`${this.t("plannedReturnDeparted")}: ${this.displayTime(status.departure_at!)}`}>${labels.departure}</strong>${renderInlineHelp("panel-return-departure", this.t("plannedReturnDeparted"), plannedReturnDepartureHelp(status, this.t), { appearance: "overlay" })}</span>
        <span>${this.renderArrivalTrigger(status, labels.arrival, false, true)}<span class="arrival-icon return-endpoint-help" role="group" aria-label=${this.t("plannedReturnArrival")}><ha-icon icon="mdi:home-import-outline" aria-hidden="true"></ha-icon>${renderInlineHelp("panel-return-arrival", this.t("plannedReturnArrival"), this.t("plannedReturnArrivalMeaningHelp"), { appearance: "overlay" })}</span></span></div>
      <velair-overview-preparation-timeline .points=${points} .names=${names} .progress=${timeline.progress}
        .episodeKey=${`${status.departure_at}|${status.return_at}|${plannedReturnTargetKey(arrivalTarget)}`}
        .estimateLabel=${(start: number) => this.t("plannedReturnOverviewPreparationStartEstimate", { time: plannedReturnTimelineLabels(timeline.departure, start, this.timeZone, languageFromHass(this.hass), this.displayHour12).arrival })}
        .startTimeLabel=${(start: number) => plannedReturnTimelineLabels(timeline.departure, start, this.timeZone, languageFromHass(this.hass), this.displayHour12).arrival}
        .nowLabel=${`${this.t("plannedReturnTimelineNow")}: ${this.displayTime(new Date(this.timelineNow).toISOString())}`}
        .moreLabel=${(count: number) => this.t("plannedReturnOverviewMoreClimates", { count })} .collapseLabel=${this.t("plannedReturnOverviewCollapseClimates")} .timelineLabel=${this.t("plannedReturnTimeline")}>
        <div class="panel-return-modes">${departureMode ? html`<span class="return-mode-chip departure-mode" role="group" aria-label=${`${this.t("plannedReturnAway")}: ${departureMode}`}><ha-icon icon=${departure.icon} aria-hidden="true"></ha-icon><span>${departureMode}</span>${renderInlineHelp("panel-return-away-mode", this.t("plannedReturnAway"), this.t("plannedReturnOverviewAwaySetupHelp", { setup: departureMode }), { appearance: "overlay" })}</span>` : html`<span></span>`}
          ${arrivalMode ? html`<span class="return-mode-chip arrival-mode" role="group" aria-label=${`${this.t("plannedReturnDestination")}: ${arrivalMode}`}><ha-icon icon=${arrival.icon} aria-hidden="true"></ha-icon><span>${arrivalMode}</span>${renderInlineHelp("panel-return-destination-mode", this.t("plannedReturnDestination"), this.t("plannedReturnOverviewDestinationSetupHelp", { setup: arrivalMode }), { appearance: "overlay" })}</span>` : nothing}</div>
      </velair-overview-preparation-timeline>
    </div>`;
  }
  private renderAbsenceConfirmation(status: PlannedReturnStatus) {
    const manualDeparture = status.awaiting_departure_confirmation === true;
    if (manualDeparture) return renderPlannedReturnDepartureStatus(status, this.t,
      (deadline) => plannedReturnTimelineLabels(Date.now(), Date.parse(deadline), this.timeZone, languageFromHass(this.hass), this.displayHour12).arrival);
    if (!manualDeparture && status.state !== "confirming_absence") return nothing;
    const deadline = status.absence_confirm_at;
    const instant = deadline && /(?:Z|[+-]\d{2}:\d{2})$/.test(deadline) ? Date.parse(deadline) : NaN;
    const label = Number.isFinite(instant) ? plannedReturnTimelineLabels(Date.now(), instant, this.timeZone, languageFromHass(this.hass), this.displayHour12).arrival : undefined;
    return html`<div class="absence-confirmation" role="status" title=${this.t("plannedReturnStateHelp_confirming_absence")}><ha-icon icon="mdi:timer-sand" aria-hidden="true"></ha-icon><div class="absence-confirmation-summary"><span class="absence-confirmation-heading">${this.t("plannedReturnCheckingEmpty")}${label ? html` <time class="absence-confirmation-deadline" datetime=${deadline!}>${this.t("plannedReturnCheckingUntil", { time: label }).replace(/^./u, (letter) => letter.toLocaleLowerCase())}</time>` : nothing}</span></div><p class="help">${this.t("plannedReturnCheckingSetupHelp")}</p></div>`;
  }
  private renderPreparationHelp(status: PlannedReturnStatus) {
    if (this.embedded) return nothing;
    if (currentArrivalPreparation(status, this.timelineNow)?.zones.length) return nothing;
    const timeline = plannedReturnTimeline(status, this.timelineNow);
    if (this.arrivalEditorOpen || !timeline) return nothing;
    const summary = plannedReturnPreparationSummary(status);
    const summaryKey: TranslationKey = summary === "unknown" ? "plannedReturnPreparationNoEstimate" : summary === "none" || summary === "arrival_only" ? `plannedReturnPreparationCategory_${summary}` : `plannedReturnPreparationState_${summary}`;
    return html`<span class="preparation-info">${renderInlineHelp("return-preparation-help", this.t("plannedReturnRoomPreparation"), [this.t(summaryKey), this.t(summary === "unknown" ? "plannedReturnPreparationNoEstimateHelp" : "plannedReturnPreparationSetupHelp")])}</span>`;
  }
  private renderQuickReturn(status: PlannedReturnStatus) {
    const active = plannedReturnEpisodeActive(status);
    const preparation = currentArrivalPreparation(status, this.timelineNow);
    const unavailable = status.preparation?.zones.some(zone => zone.reason === "previous_selection_unavailable");
    const validArrival = Boolean(returnWallTimeToIso(`${this.manualDate}T${this.manualTime}`, this.timeZone, Date.now()));
    return html`<div class="quick-return-panel">
      <div class="quick-return-heading"><div class="return-title-group">${this.embedded ? nothing : html`<ha-icon icon="mdi:home-clock-outline" aria-hidden="true"></ha-icon>`}<div class="return-title-copy"><div class="return-title-line"><div class="status-copy">${this.t("plannedReturnControls")}</div>${this.renderPreparationHelp(status)}${active && status.state !== "confirming_absence" ? html`<span class=${`return-context-status state-${status.state}`} role="status"><span>${this.t(`plannedReturnState_${status.state}` as TranslationKey)}</span>${renderInlineHelp("return-current-phase", this.t(`plannedReturnState_${status.state}` as TranslationKey), plannedReturnPhaseHelp(status, this.t), { appearance: "overlay" })}</span>` : nothing}</div></div></div>${this.compact ? html`<div class="return-header-details">${this.renderCompactIndicators(status)}</div>` : nothing}</div>
      ${this.renderAbsenceConfirmation(status)}
      ${preparation && this.compact && !this.embedded ? renderPreparationBadges(preparation, this.t, (value) => this.displayTime(value), this.timelineNow) : nothing}
      ${active ? this.renderEpisode(status) : html`<div class="actions manual-departure"><div class="arrival-fields">
        <label for="manual-return-date">${this.t("plannedReturnDate")}<input id="manual-return-date" type="date" min=${this.today} .value=${this.manualDate} ?disabled=${this.busy} @input=${(e: Event) => { this.manualDate = (e.target as HTMLInputElement).value; }}></label>
        <label for="manual-return-time">${this.t("plannedReturnTime")}<input id="manual-return-time" type="time" .value=${this.manualTime} ?disabled=${this.busy} @input=${(e: Event) => { this.manualTime = (e.target as HTMLInputElement).value; }}></label>
      </div>${this.hasSavedOccupancySources(status) ? html`<div class="manual-departure-options"><label class="apply-away-now" for="apply-away-now"><input id="apply-away-now" type="checkbox" .checked=${live(this.applyAwayNow)} ?disabled=${this.busy || this.dirty || !status.can_start} aria-describedby="apply-away-now-help" @change=${(e: Event) => { if (!this.busy && !this.dirty && status.can_start) this.applyAwayNow = (e.target as HTMLInputElement).checked; }}><span>${this.t("plannedReturnApplyAwaySetupNow")}</span></label><p id="apply-away-now-help" class="help">${this.t("plannedReturnApplyAwaySetupNowHelp")}</p></div>` : nothing}<button class="start-return primary compact" ?disabled=${this.busy || this.dirty || !status.can_start || !validArrival} @click=${() => this.start()}>${this.t("plannedReturnLeaving")}</button></div><p class="help manual-departure-help">${this.t(this.hasSavedOccupancySources(status) ? this.applyAwayNow ? "plannedReturnManualAwayScheduleHelp" : "plannedReturnLeavingSetupHelp" : "plannedReturnLeavingWithoutSourcesSetupHelp")}</p>`}
      ${this.arrivalDirty && active ? html`<p class="help arrival-unsaved" role="status">${this.t("plannedReturnArrivalUnsaved")}</p>` : nothing}
      ${this.dirty ? html`<p class="help">${this.t("plannedReturnSaveFirst")}</p>` : nothing}
      ${!status.can_start ? html`<p class="help quick-return-unavailable">${this.t("plannedReturnQuickSetupUnavailable")}</p>` : nothing}
      ${status.error ? html`<p class="error" role="alert">${unavailable ? this.t("plannedReturnPreviousUnavailable") : status.error}</p>` : nothing}
      ${this.renderNotices()}
    </div>`;
  }
  private renderStatus() {
    const status: PlannedReturnStatus | undefined = this.data?.planned_return_status ?? (this.settings ? { state: "disabled", occupancy: "unknown", sources: [], origin: null, can_start: false, return_at: null, absence_confirm_at: null, zones: [], error: null, notice: null } : undefined);
    if (!status) return nothing;
    return html`<section class="planned-return-status">${this.settings || this.compact ? nothing : html`<h3>${this.t("plannedReturn")}</h3>`}
      <div class="status-bar">${this.compact ? nothing : html`${this.renderRoutine()}${this.renderOccupancy(status)}`}${this.renderQuickReturn(status)}</div>
      ${this.settings || this.compact ? nothing : html`<p class="help">${this.t("plannedReturnTimezone", { zone: this.timeZone })}</p>`}
    </section>`;
  }
  protected render() { return this.settings ? html`${this.renderStatus()}${this.renderSettings()}` : this.renderStatus(); }
}
if (!customElements.get("velair-planned-return")) customElements.define("velair-planned-return", PlannedReturnElement);
