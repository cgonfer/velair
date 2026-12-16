import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { eventOptions, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { EVERYDAY_CLIMATE_PAUSE_ID, VELAIR_LOADING_ICON_URL } from "../constants";
import { CONTINUOUS_DRAG_THRESHOLD, EverydayThermostatMotion } from "../controllers/everyday-thermostat-motion";
import { EverydayThermostatScroll } from "../controllers/everyday-thermostat-scroll";
import { EverydayThermostatSwipe } from "../controllers/everyday-thermostat-swipe";
import { horizontalDragClickGuard, moveHorizontalDrag } from "../controllers/horizontal-drag-scroll";
import { asOverviewDataHost, overviewEffectiveNextEvents, todayWeekday } from "../controllers/overview-data";
import { climateCardAction, climateCardModeIcon, climateCardOwner, climateCardWindows, comfortAccent } from "../domain/climate-card";
import { climateCardBoostTemperatureError } from "../domain/climate-card-boost";
import { everydayClimateConfiguredActions } from "../domain/climate-card-actions";
import { validClimateCardActionColor, validClimateCardActionIcon } from "../domain/climate-card-menu";
import { climateIsRangeOnly } from "../domain/climate";
import {
  climateCardControlState, climateCardKeepsAutomatic, climateCardNativeTargetState, climateCardPublishedHvacModes, climateCardPublishedTemperatureGrid,
  climateCardRuntimeBlocksThermostat, climateCardTarget, climateCardTargetPayload, type ClimateCardTarget,
  type ClimateCardTargetField,
} from "../domain/climate-card-controls";
import { effectiveClimateSchedule } from "../domain/climate-profiles";
import { controlUnitId, controlUnitState, controlUnitZone } from "../domain/control-units";
import {
  everydayDurationMinutes, everydayDurationValue, everydayExcludedHvacModes, everydayHasModeRestrictions,
  everydayHumidityReading, everydayModeChangesEnabled, everydayQuickBoostDuration, everydayQuickBoostMinutes,
  everydayQuickBoostSettings, everydayTemperatureButtons, everydayThermostatLayout, everydayThermostatName,
  everydayWindowEntities, everydayWindowIndicatorsEnabled,
  type EverydayDurationUnit, type EverydayQuickBoostDuration,
} from "../domain/everyday-climate";
import { everydayTimelineLabels, everydayTimelineTemperatureColors } from "../domain/everyday-timeline";
import { dateLocale, formatDateTime } from "../domain/formatters";
import { targetFormatsForEntity } from "../domain/target-format-policy";
import { parseTemperatureInput, stepTemperatureInput } from "../domain/temperature-input";
import { timelineNowMarker } from "../domain/timeline";
import type { VelairViewHost } from "../host-types";
import { everydayClimateStyles } from "../styles/everyday-climate-styles";
import { everydayTimelineColorStyles } from "../styles/everyday-timeline-colors";
import { inlineHelpStyles } from "../styles/inline-help-styles";
import { overviewStyles } from "../styles/overview-styles";
import { timelineStyles } from "../styles/timeline-styles";
import type { TranslationKey } from "../translations";
import type { ComfortAssessment, EverydayThermostatTransition, HassState, HomeAssistant, ScheduleEvent, ScheduleResponse } from "../types";
import { issueText } from "../views/diagnostics-view";
import {
  dismissDisconnectedInlineHelp, dismissInlineHelpWithin, inlineHelpAnchorHandlers, renderInlineHelpTooltip, showInlineHelp,
} from "../views/inline-help";
import { renderOverviewTimelineTrack } from "../views/overview-view";

type Action = "manual" | "boost" | "pause";
type TemperatureStep = { field: ClimateCardTargetField; direction: -1 | 1 };
type QuickBoostDraft = {
  entityId: string;
  mode: string;
  target: ClimateCardTarget;
  duration: EverydayQuickBoostDuration;
  sliderMinutes: number;
  source: HTMLElement;
};
type Override = { kind: Action; until?: string | null };
type BoostKind = "fixed" | "relative";
type Choice<Value extends string> = {
  value: Value;
  label: string;
  icon?: string;
  color?: string;
  shortLabel?: string;
  disabled?: boolean;
  title?: string;
};
type ChoicePicker<Value extends string> = {
  id: string;
  label: string;
  value?: Value;
  currentLabel?: string;
  choices: Choice<Value>[];
  choose: (value: Value, trigger: HTMLElement) => void;
  triggerIcon?: string;
  triggerTitle?: string;
  inDialog?: boolean;
  disabled?: boolean;
  helpId?: string;
};
type TransitionTarget = Pick<ScheduleEvent, "action" | "hvac_mode" | "temperature" | "target_temp_low" | "target_temp_high" | "temperature_only">;

const MODE_POLICY_HELP_ID = "mode-policy-help";
const THERMOSTAT_ACTIVITY_ACTIONS = { heat: "heating", cool: "cooling", idle: "idle", off: "off" } as const;
const WINDOW_ICON_PATHS = {
  open: "M5 3H19A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3ZM6 6V18H9V6H6ZM11 5V19L18 16.5V7.5L11 5ZM14 9L16.3 9.8V14.2L14 15V9Z",
  closed: "M5 3H19A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3ZM6 6V11H11V6H6ZM13 6V11H18V6H13ZM6 13V18H11V13H6ZM13 13V18H18V13H13Z",
};

const ACTION_ICONS: Record<Action, string> = {
  manual: "mdi:hand-back-right-outline",
  boost: "mdi:lightning-bolt",
  pause: "mdi:pause-circle",
};

const ACTION_LABELS: Record<Action, TranslationKey> = {
  manual: "overviewControlManual",
  boost: "boost",
  pause: "pause",
};

function axisCollision(distanceMinutes: number) {
  // Hide a tick if the time badge could overlap it at the current card width.
  return distanceMinutes < 60 ? "always" : distanceMinutes < 110 ? "regular"
    : distanceMinutes < 165 ? "compact" : distanceMinutes < 250 ? "narrow" : undefined;
}

export class VelairEverydayClimate extends LitElement {
  static styles = [overviewStyles, timelineStyles, inlineHelpStyles, everydayClimateStyles, everydayTimelineColorStyles];

  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) data?: ScheduleResponse;
  @property({ attribute: false }) entityIds: readonly string[] = [];
  @property({ attribute: false }) thermostatTransition: EverydayThermostatTransition = "continuous";
  @property({ attribute: false }) now?: Date;
  @state() private selectedId?: string;
  @state() private thermostatPreview?: string;
  @state() private dialog?: Action;
  @state() private quickBoost?: QuickBoostDraft;
  @state() private busy = false;
  @state() private formError?: string;
  @state() private durationAmount = "1";
  @state() private durationUnit: EverydayDurationUnit = "hours";
  @state() private boostKind: BoostKind = "fixed";
  @state() private boostOffset = "";

  private turnOff = false;
  private boostFromModePicker = false;
  private boostFromTemperatureStep = false;
  private returnFocus?: HTMLElement;
  private dialogEntityId?: string;
  private dialogViewport?: VisualViewport;
  private backdropPointerDown = false;
  private readonly thermostatScroll = new EverydayThermostatScroll(id => this.selectThermostat(id));
  private readonly thermostatSwipe = new EverydayThermostatSwipe(() => this.returnThermostatDrag());
  private readonly thermostatMotion = new EverydayThermostatMotion(() => { this.thermostatPreview = undefined; });
  private thermostatChange?: { from?: string; direction: -1 | 1; offset: number; returning?: boolean };
  private thermostatDrag?: { direction: -1 | 1; offset: number };
  private thermostatReducedMotion?: MediaQueryList;
  private readonly pointerDownWithOpenChoice = new WeakSet<Event>();

  private get entityId(): string | undefined {
    return this.selectedId && this.entityIds.includes(this.selectedId) ? this.selectedId : this.entityIds[0];
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has("entityIds") && this.dialog && this.dialogEntityId !== this.entityId) this.closeDialog();
    if (this.quickBoost && !this.busy && !this.quickBoostHost(this.quickBoost)) this.closeQuickBoost();
    const previousIds = changed.get("entityIds");
    if (changed.has("thermostatTransition") || previousIds && (
      previousIds.length !== this.entityIds.length || previousIds.some((id, index) => id !== this.entityIds[index])
    )) {
      this.thermostatSwipe.reset();
      this.clearThermostatMotion();
    }
  }

  protected updated() {
    dismissDisconnectedInlineHelp();
    this.syncChoiceDismissal();
    this.syncThermostatScroll();
    this.playThermostatTransition();
  }

  connectedCallback() {
    super.connectedCallback();
    this.thermostatReducedMotion = this.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.thermostatReducedMotion?.addEventListener?.("change", this.onThermostatMotionPreference);
    if (this.hasUpdated) this.syncThermostatScroll();
  }

  disconnectedCallback() {
    if (this.dialog) this.closeDialog();
    this.closeQuickBoost();
    this.thermostatScroll.disconnect();
    this.thermostatSwipe.reset();
    this.thermostatReducedMotion?.removeEventListener?.("change", this.onThermostatMotionPreference);
    this.thermostatReducedMotion = undefined;
    this.clearThermostatMotion();
    dismissInlineHelpWithin(this);
    this.ownerDocument.removeEventListener("pointerdown", this.dismissChoicesOutside, true);
    super.disconnectedCallback();
  }

  private syncThermostatScroll() {
    if (!this.isConnected) return;
    const navigation = this.renderRoot.querySelector<HTMLElement>('.thermostat-navigation[data-layout="scroll"]');
    this.thermostatScroll.update(navigation, this.entityId);
  }

  private readonly dismissChoicesOutside = (event: Event) => {
    const path = event.composedPath();
    const openChoices = this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]");
    if (openChoices.length) this.pointerDownWithOpenChoice.add(event);
    for (const picker of openChoices) {
      if (path.includes(picker)) continue;
      this.setChoiceOpen(picker, false);
      if (path[0] === picker.closest(".everyday")) picker.querySelector("summary")?.focus();
    }
  };

  private syncChoiceDismissal() {
    if (this.isConnected && this.renderRoot.querySelector(".choice-picker[open]")) {
      this.ownerDocument.addEventListener("pointerdown", this.dismissChoicesOutside, true);
    } else {
      this.ownerDocument.removeEventListener("pointerdown", this.dismissChoicesOutside, true);
    }
  }

  private context(host: VelairViewHost, entityId: string, preview = false) {
    const data = this.data ?? host._data;
    const hass = this.hass ?? host.hass;
    const unit = controlUnitId(data, entityId);
    const zone = controlUnitZone(data, entityId);
    const runtime = data?.zone_runtime?.[unit];
    const state = hass?.states?.[entityId];
    const device = climateCardControlState(data, hass, entityId);
    const publishedModes = climateCardPublishedHvacModes(controlUnitState(data, hass, unit) ?? state);
    const modeChanges = everydayModeChangesEnabled(host._config);
    const excludedModes = everydayExcludedHvacModes(host._config, unit);
    const modes = modeChanges ? publishedModes.filter(mode => !excludedModes.includes(mode)) : [];
    const restrictedModes = !modeChanges || excludedModes.length > 0;
    const pauseCanTurnOff = modeChanges && !excludedModes.includes("off");
    const mode = state?.state ?? "unknown";
    const action = climateCardAction(state);
    const owner = data ? climateCardOwner(data, entityId) : "automatic";
    const available = Boolean(state && mode !== "unavailable" && mode !== "unknown");
    const blocked = climateCardRuntimeBlocksThermostat(owner, runtime);
    const override: Override | undefined = runtime?.state === "boost" ? { kind: "boost", until: runtime.until }
      : runtime?.state === "paused" && blocked ? { kind: "pause", until: runtime.pause_ends_at === undefined ? runtime.until : runtime.pause_ends_at }
        : owner === "manual" ? { kind: "manual", until: runtime?.manual_control?.until } : undefined;
    const busy = this.busy || Boolean(host._climateCardServiceAction || host._climateCardThermostatAction || host._manualControlActions[entityId]);
    const editable = owner !== "external" && available && !busy;
    const grid = climateCardPublishedTemperatureGrid(device, host._temperatureUnit(entityId), host._entityTemperatureStep(entityId));
    const boostModes = modes.filter(candidate => candidate !== "off");
    const localPause = runtime?.pause_ids?.includes(EVERYDAY_CLIMATE_PAUSE_ID) === true;
    const canControl = editable && !blocked;
    const canEnterManual = canControl && owner === "automatic" && runtime?.manual_adjustment_allowed === true;
    const canResumeManual = editable && owner === "manual" && runtime?.manual_adjustment_unavailable_reason !== "temperature_migration";
    const canBoost = editable && owner === "automatic" && (!blocked || runtime?.state === "boost") && Boolean(grid && boostModes.length);
    const canPause = editable && owner === "automatic" && runtime?.state !== "stopped" && (runtime?.state !== "paused" || localPause);
    const helpPrefix = preview ? "preview-" : "";
    return { data, hass, entityId, unit, zone, runtime, state, device, modes, mode, action, owner, available, override, busy, blocked, helpPrefix,
      grid, boostModes, restrictedModes, localPause, pauseCanTurnOff, canControl, canEnterManual, canResumeManual, canBoost, canPause };
  }

  protected render() {
    const host = this.host;
    const entityId = this.entityId;
    if (!host) return nothing;
    if (!entityId) return html`<p class="empty">${host._t("noManagedEntities")}</p>`;
    const c = this.context(host, entityId);
    const config = host._config;
    const nameFor = (id: string) => everydayThermostatName(config, id, this.entityIds.length === 1) ?? host._friendlyEntityName(id);
    const name = nameFor(entityId);
    const halo = this.haloDirection(c.state);
    const motion = config.everyday_animate_background === true && !this.dialog && c.override?.kind !== "pause"
      && (halo === "heat" || halo === "cool") ? halo : undefined;
    const boostMode = c.override?.kind === "boost" ? c.runtime?.target_hvac_mode ?? c.runtime?.hvac_mode ?? c.mode : c.mode;
    const boostCooling = boostMode === "cool" || (boostMode !== "heat" && halo === "cool");
    const preview = this.thermostatPreview ? this.context(host, this.thermostatPreview, true) : undefined;
    return html`
      <section class="everyday" data-halo=${halo} data-override=${c.override?.kind ?? ""}
        ?data-boost-cooling=${boostCooling}
        ?data-preparing=${c.runtime?.state === "preconditioning"} aria-label=${name}>
        <div class="content" ?inert=${Boolean(this.dialog)} ?data-thermostat-swipe=${this.entityIds.length > 1}
          @pointerdown=${this.startThermostatSwipe}
          @pointermove=${this.moveThermostatSwipe}
          @pointerup=${this.finishThermostatSwipe}
          @pointercancel=${(event: PointerEvent) => this.thermostatSwipe.cancel(event)}
          @keydown=${this.quickBoostKeydown}
          @lostpointercapture=${(event: PointerEvent) => {
            if (event.target === event.currentTarget) this.thermostatSwipe.cancel(event);
          }}
          @click=${this.thermostatSwipe.guardClick}>
          <header class="identity">
            ${this.entityIds.length > 1 ? this.renderThermostatSelector(host, c.hass, entityId, nameFor) : html`<h2>${name}</h2>`}
          </header>
          <div class="thermostat-viewport">
            <div class="thermostat">${this.renderThermostatBody(host, c, motion)}</div>
            ${preview ? html`<div class="thermostat thermostat-preview" inert aria-hidden="true"
              data-halo=${this.haloDirection(preview.state)} data-override=${preview.override?.kind ?? ""}
              ?data-preparing=${preview.runtime?.state === "preconditioning"}>${this.renderThermostatBody(host, preview)}</div>` : nothing}
          </div>
          ${c.owner !== "external" && config.everyday_show_timeline !== false ? this.renderTimeline(host, c) : nothing}
          ${c.owner !== "external" && config.everyday_show_next_event !== false ? this.renderNext(host, c) : nothing}
          ${this.renderWatermark(host)}
        </div>
        ${this.dialog ? this.renderDialog(host, c, name) : nothing}
      </section>
    `;
  }

  private renderThermostatBody(host: VelairViewHost, c: EverydayContext, motion?: "heat" | "cool") {
    const commands = this.renderCommands(host, c);
    const quickBoost = this.quickBoost?.entityId === c.entityId && !c.helpPrefix ? this.quickBoost : undefined;
    return html`
      ${this.renderTarget(host, c, motion, quickBoost)}
      ${quickBoost ? this.renderQuickBoost(host, c, quickBoost) : nothing}
      ${this.renderMeasurements(host, c)}
      ${this.renderIndicators(host, c)}
      <div class="thermostat-controls" ?data-has-commands=${commands !== nothing}>
        ${this.renderMode(host, c)}
        ${commands === nothing ? nothing : html`<span class="controls-divider" aria-hidden="true"></span>${commands}`}
      </div>`;
  }

  private renderWatermark(host: VelairViewHost) {
    const logo = html`<span class="velair-watermark" aria-hidden="true" style=${`--watermark-image: url(${VELAIR_LOADING_ICON_URL})`}></span>`;
    if (host._config.everyday_logo_opens_panel !== true) return logo;
    const label = host._t("climateCardOpenVelair");
    return html`<button class="velair-panel-shortcut" type="button" aria-label=${label} title=${label}
      @click=${() => host._navigateToVelair()}>${logo}</button>`;
  }

  private renderThermostatSelector(host: VelairViewHost, hass: HomeAssistant | undefined, selected: string, nameFor: (id: string) => string) {
    const layout = everydayThermostatLayout(host._config);
    const scrolls = layout === "scroll";
    const showActivity = host._config.everyday_show_thermostat_activity === true;
    return html`<nav class="thermostat-navigation" data-layout=${layout} ?data-show-activity=${showActivity}
      aria-label=${host._t("climateCardManagedClimate")}>
      ${scrolls ? html`<button type="button" disabled class="thermostat-scroll-arrow thermostat-previous"
        aria-label=${host._t("everydayPreviousThermostat")} @click=${() => this.thermostatScroll.advance(-1)}>
        <ha-icon icon="mdi:chevron-left" aria-hidden="true"></ha-icon>
      </button>` : nothing}
      <div class="thermostat-tabs"
        @scroll=${scrolls ? () => this.thermostatScroll.onScroll() : nothing}
        @scrollend=${scrolls ? () => this.thermostatScroll.settle() : nothing}
        @pointerdown=${scrolls ? (event: PointerEvent) => this.thermostatScroll.startDrag(event) : nothing}
        @pointermove=${scrolls ? moveHorizontalDrag : nothing}
        @pointerup=${scrolls ? (event: PointerEvent) => this.thermostatScroll.finishDrag(event) : nothing}
        @pointercancel=${scrolls ? (event: PointerEvent) => this.thermostatScroll.finishDrag(event, true) : nothing}
        @lostpointercapture=${scrolls ? (event: PointerEvent) => this.thermostatScroll.finishDrag(event, true) : nothing}
        @click=${scrolls ? horizontalDragClickGuard : nothing}>
        ${repeat(this.entityIds, id => id, id => {
          const name = nameFor(id);
          const state = showActivity ? hass?.states?.[id] : undefined;
          const activity = showActivity ? this.haloDirection(state) : undefined;
          const label = activity && (climateCardAction(state) === "unavailable"
            ? host._t("unavailable") : host._hvacActionLabel(THERMOSTAT_ACTIVITY_ACTIONS[activity]));
          return html`<button type="button" data-thermostat=${id}
            aria-pressed=${String(id === selected)} aria-label=${label ? `${name}, ${label}` : nothing} title=${label || nothing}
            @click=${() => scrolls ? this.thermostatScroll.choose(id) : this.selectThermostat(id)}>${activity
              ? html`<span class="thermostat-activity-dot" data-thermostat-activity=${activity} aria-hidden="true"></span><span class="thermostat-tab-name">${name}</span>`
              : name}</button>`;
        })}
      </div>
      ${scrolls ? html`<button type="button" disabled class="thermostat-scroll-arrow thermostat-next"
        aria-label=${host._t("everydayNextThermostat")} @click=${() => this.thermostatScroll.advance(1)}>
        <ha-icon icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
      </button>` : nothing}
    </nav>`;
  }

  private selectThermostat(id: string, dragOffset = 0) {
    const previous = this.entityId;
    if (previous === id || !this.entityIds.includes(id)) return;
    if (this.dialog) this.closeDialog();
    this.closeQuickBoost();
    dismissInlineHelpWithin(this);
    for (const picker of this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]")) this.setChoiceOpen(picker, false);
    this.host?._clearOverviewTimelineDetail();
    const from = this.thermostatChange?.from ?? previous;
    this.thermostatSwipe.resetGesture();
    this.clearThermostatMotion();
    if (from && from !== id && this.canAnimateThermostat) {
      const direction = this.entityIds.indexOf(id) > this.entityIds.indexOf(from) ? 1 : -1;
      this.thermostatChange = { from, direction: (direction * this.thermostatOrderDirection) as -1 | 1, offset: dragOffset };
      if (this.thermostatTransition !== "scale") this.thermostatPreview = from;
    }
    this.selectedId = id;
  }

  private get thermostatOrderDirection(): -1 | 1 {
    return this.ownerDocument.defaultView?.getComputedStyle(this).direction === "rtl" ? -1 : 1;
  }

  private get canAnimateThermostat() {
    return this.thermostatTransition !== "instant" && !this.thermostatReducedMotion?.matches;
  }

  private get thermostatViewport() {
    return this.renderRoot.querySelector<HTMLElement>(".thermostat-viewport");
  }

  private playThermostatTransition() {
    const change = this.thermostatChange;
    if (!change) return;
    this.thermostatChange = undefined;
    const viewport = this.thermostatViewport;
    if (!viewport || !this.isConnected || !this.canAnimateThermostat || this.thermostatTransition === "instant") {
      this.clearThermostatMotion();
      return;
    }
    this.thermostatMotion.play(viewport, this.thermostatTransition, change.direction, change.offset, change.returning);
  }

  private clearThermostatMotion() {
    this.thermostatMotion.stop();
    this.thermostatChange = undefined;
    this.thermostatDrag = undefined;
    this.thermostatPreview = undefined;
  }

  private readonly onThermostatMotionPreference = (event: MediaQueryListEvent) => {
    if (event.matches) this.clearThermostatMotion();
  };

  private startThermostatSwipe(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null;
    const surface = event.pointerType === "mouse"
      ? target?.closest(".thermostat") && !target.closest(
        ".thermostat-controls, button, a[href], input, select, textarea, label, summary, [tabindex], [contenteditable]",
      )
      : target?.closest(".thermostat, .next");
    const enabled = this.entityIds.length > 1 && !this.dialog && !this.pointerDownWithOpenChoice.has(event)
      && !this.renderRoot.querySelector(".choice-picker[open]")
      && Boolean(surface) && !target?.closest(".choice-options, .inline-help-tooltip, .quick-boost");
    this.thermostatSwipe.start(event, enabled);
  }

  private readonly moveThermostatSwipe = (event: PointerEvent) => {
    const distance = this.thermostatSwipe.move(event);
    if (distance === undefined || this.thermostatTransition !== "continuous" || !this.canAnimateThermostat) return;
    const viewport = this.thermostatViewport;
    const width = viewport?.clientWidth;
    if (!viewport || !width) return;
    if (!this.thermostatDrag) dismissInlineHelpWithin(this);
    const direction = distance < 0 ? 1 : -1;
    const next = distance === 0 ? undefined : this.adjacentThermostat(direction);
    const clamped = Math.max(-width, Math.min(width, distance));
    const offset = next ? clamped : clamped * .18;
    this.thermostatChange = undefined;
    this.thermostatDrag = { direction, offset };
    this.thermostatPreview = next;
    this.thermostatMotion.drag(viewport, offset, offset + width * direction);
  };

  private adjacentThermostat(direction: -1 | 1) {
    const current = this.entityIds.indexOf(this.entityId ?? "");
    return this.entityIds[current + direction * this.thermostatOrderDirection];
  }

  private returnThermostatDrag() {
    const drag = this.thermostatDrag;
    if (!drag) return;
    this.thermostatDrag = undefined;
    if (!drag.offset || !this.canAnimateThermostat) {
      this.clearThermostatMotion();
      return;
    }
    this.thermostatChange = { ...drag, returning: true };
    this.requestUpdate();
  }

  private finishThermostatSwipe(event: PointerEvent) {
    const width = this.thermostatViewport?.clientWidth;
    const threshold = this.thermostatTransition === "continuous" && width ? width * CONTINUOUS_DRAG_THRESHOLD : undefined;
    const result = this.thermostatSwipe.finish(event, threshold);
    if (!result) return;
    const { direction } = result;
    const next = direction && !this.dialog && !this.renderRoot.querySelector(".choice-picker[open]")
      ? this.adjacentThermostat(direction) : undefined;
    if (next) {
      const drag = this.thermostatDrag;
      this.selectThermostat(next, drag && drag.direction === direction ? drag.offset : 0);
    } else {
      this.returnThermostatDrag();
    }
  }

  private haloDirection(state?: HassState): keyof typeof THERMOSTAT_ACTIVITY_ACTIONS {
    if (!state || state.state === "off" || state.state === "unknown" || state.state === "unavailable") return "off";
    const activity = state.attributes?.hvac_action;
    if (activity === "heating" || activity === "preheating") return "heat";
    if (activity === "cooling") return "cool";
    return "idle";
  }

  private targetForDisplay(c: EverydayContext) {
    const runtime = c.runtime;
    if (!c.available || c.mode === "off" || (c.owner === "automatic" && runtime?.target_action && runtime.target_action !== "set_temperature")) return undefined;
    if (c.owner === "automatic") {
      if (typeof runtime?.target_temp_low === "number" && typeof runtime.target_temp_high === "number") {
        return { kind: "range", low: runtime.target_temp_low, high: runtime.target_temp_high } as const;
      }
      if (typeof runtime?.target_temperature === "number") return { kind: "single", temperature: runtime.target_temperature } as const;
    }
    return climateCardTarget(c.device, c.zone?.target_format_policy);
  }

  private renderTarget(host: VelairViewHost, c: EverydayContext, motion?: "heat" | "cool", quickBoost?: QuickBoostDraft) {
    // The displayed editable value is the same equipment target that +/− will step.
    const target = quickBoost?.target ?? (c.owner === "automatic" && !c.blocked && c.available && c.mode !== "off"
      ? climateCardTarget(c.device, c.zone?.target_format_policy) : this.targetForDisplay(c));
    return html`<div class="target-surface" ?data-quick-boost=${Boolean(quickBoost)}>
      ${motion ? html`<velair-everyday-motion aria-hidden="true" .direction=${motion}
        .boost=${c.override?.kind === "boost"} .preparing=${c.runtime?.state === "preconditioning"}></velair-everyday-motion>` : nothing}
      ${target?.kind === "range"
        ? html`<div class="target-range">
            ${this.renderStepper(host, c, "target_temp_low", target.low, quickBoost)}
            ${this.renderStepper(host, c, "target_temp_high", target.high, quickBoost)}
          </div>`
        : this.renderStepper(host, c, "temperature", target?.temperature, quickBoost)}
    </div>`;
  }

  private renderStepper(host: VelairViewHost, c: EverydayContext, field: ClimateCardTargetField, value?: number, quickBoost?: QuickBoostDraft) {
    const label = host._t(field === "temperature" ? "targetTemperature" : field === "target_temp_low" ? "climateCardLowerTarget" : "climateCardUpperTarget");
    const useBoost = this.usesBoostFromStep(host, c);
    const editable = c.owner === "manual" ? c.canControl : c.canEnterManual && !useBoost;
    const state = climateCardNativeTargetState(c.device);
    const policyLocked = c.canEnterManual && !useBoost && value !== undefined && Boolean(state) && climateCardKeepsAutomatic(c.zone);
    const boostShortcut = useBoost && value !== undefined && this.canStartBoostFromStep(c, field);
    const opensQuickBoost = boostShortcut && everydayTemperatureButtons(host._config) === "quick-boost";
    const policyLabel = host._t("externalChangeKeepAutomatic");
    const step = (direction: -1 | 1) => {
      const stepLabel = host._t(direction > 0 ? "climateCardIncreaseTarget" : "climateCardDecreaseTarget");
      const actionLabel = field === "temperature" ? stepLabel : `${stepLabel} · ${label}`;
      const symbol = direction > 0 ? "+" : "−";
      if (policyLocked) {
        const id = `${c.helpPrefix}keep-automatic-${field}-${direction > 0 ? "increase" : "decrease"}`;
        const triggerId = `${id}-trigger`;
        const help = host._t("everydayKeepAutomaticSetpointHelp", {
          policy: policyLabel,
          settings: host._t("settings"),
          thermostat: host._friendlyEntityName(c.unit),
          externalAdjustments: host._t("externalChangePolicy"),
          examplePolicy: host._t("externalChangeUntilNextBlock"),
        });
        return html`<span class="step-help">
          <button type="button" class="step" data-policy-lock id=${triggerId}
            aria-label=${`${actionLabel} · ${policyLabel}`} aria-controls=${id} aria-describedby=${id} aria-expanded="false"
            @focus=${inlineHelpAnchorHandlers.focus} @focusout=${inlineHelpAnchorHandlers.focusout}
            @pointerenter=${inlineHelpAnchorHandlers.pointerenter} @pointerleave=${inlineHelpAnchorHandlers.pointerleave}
            @pointercancel=${inlineHelpAnchorHandlers.pointercancel} @click=${inlineHelpAnchorHandlers.click}
            @keydown=${inlineHelpAnchorHandlers.keydown}>${symbol}</button>
          ${renderInlineHelpTooltip(id, undefined, help)}
        </span>`;
      }
      const target = value !== undefined && (editable || boostShortcut)
        ? this.steppedTarget(host, c, { field, direction }, quickBoost?.target) : undefined;
      return html`<button type="button" class="step" aria-label=${boostShortcut
        ? host._t("everydayStepPreparesBoost", { action: actionLabel }) : actionLabel}
        aria-haspopup=${boostShortcut && !opensQuickBoost ? "dialog" : nothing}
        aria-expanded=${opensQuickBoost ? String(Boolean(quickBoost)) : nothing}
        aria-controls=${quickBoost ? "quick-boost" : nothing}
        ?disabled=${!target} @click=${(event: MouseEvent) => {
          if (!target) return;
          const source = event.currentTarget as HTMLElement;
          if (opensQuickBoost) this.adjustQuickBoost(source, { field, direction });
          else if (boostShortcut) this.openDialog("boost", source, { step: { field, direction } });
          else void host._adjustClimateCardTarget(c.entityId, field, direction, true);
        }}>${symbol}</button>`;
    };
    return html`<div class="target-stepper" role="group" aria-label=${label}>
      ${step(-1)}
      <div class="setpoint" aria-live="polite">${field !== "temperature" ? html`<small>${host._t(field === "target_temp_low" ? "minimumShort" : "maximumShort")}</small>` : nothing}
        <strong>${value === undefined ? "—" : html`${this.number(host, value)}<span>${host._temperatureUnit(c.entityId)}</span>`}</strong>
      </div>
      ${step(1)}
    </div>`;
  }

  private usesBoostFromStep(host: VelairViewHost, c: EverydayContext): boolean {
    return c.owner === "automatic" && everydayTemperatureButtons(host._config) !== "policy";
  }

  private canStartBoostFromStep(c: EverydayContext, field: ClimateCardTargetField): boolean {
    return c.canBoost && !c.override && c.boostModes.includes(c.mode)
      && targetFormatsForEntity(c.data, c.entityId, c.device, c.mode).formats.includes(field === "temperature" ? "single" : "range");
  }

  private steppedTarget(host: VelairViewHost, c: EverydayContext, step: TemperatureStep, target?: ClimateCardTarget): ClimateCardTarget | undefined {
    const native = climateCardNativeTargetState(c.device);
    if (!native) return undefined;
    const state = target ? { ...native, attributes: { ...native.attributes,
      ...(target.kind === "single" ? { temperature: target.temperature } : { target_temp_low: target.low, target_temp_high: target.high }),
    } } : native;
    const payload = climateCardTargetPayload(state, step.field, step.direction, host._temperatureUnit(c.entityId),
      host._entityTemperatureStep(c.entityId), c.zone?.target_format_policy);
    if (!payload) return undefined;
    return step.field === "temperature" ? { kind: "single", temperature: payload.temperature }
      : { kind: "range", low: payload.target_temp_low, high: payload.target_temp_high };
  }

  private quickBoostHost(draft: QuickBoostDraft): VelairViewHost | undefined {
    const host = this.host;
    if (!host || draft.entityId !== this.entityId || everydayTemperatureButtons(host._config) !== "quick-boost") return undefined;
    const c = this.context(host, draft.entityId);
    const field = draft.target.kind === "single" ? "temperature" : "target_temp_low";
    return c.mode === draft.mode && this.usesBoostFromStep(host, c) && this.canStartBoostFromStep(c, field) ? host : undefined;
  }

  private adjustQuickBoost(source: HTMLElement, step: TemperatureStep): void {
    const host = this.host;
    const id = this.entityId;
    if (!host || !id || this.busy || this.dialog || everydayTemperatureButtons(host._config) !== "quick-boost") return;
    const c = this.context(host, id);
    if (!this.usesBoostFromStep(host, c) || !this.canStartBoostFromStep(c, step.field)) return;
    const draft = this.quickBoost?.entityId === id && this.quickBoost.mode === c.mode ? this.quickBoost : undefined;
    const target = this.steppedTarget(host, c, step, draft?.target);
    if (!target) return;
    this.formError = undefined;
    if (draft) {
      this.quickBoost = { ...draft, target };
      return;
    }
    const { min_minutes, max_minutes } = everydayQuickBoostSettings(host._config);
    const minutes = Math.max(min_minutes, Math.min(60, max_minutes));
    host._clearOverviewTimelineDetail();
    this.quickBoost = { entityId: id, mode: c.mode, target, duration: everydayQuickBoostDuration(minutes), sliderMinutes: minutes, source };
  }

  private closeQuickBoost(restoreFocus = false): void {
    const draft = this.quickBoost;
    if (!draft) return;
    this.quickBoost = undefined;
    this.formError = undefined;
    if (restoreFocus) void this.updateComplete.then(() => {
      if (!this.isConnected || this.entityId !== draft.entityId || this.dialog || this.quickBoost) return;
      if (draft.source.isConnected && !draft.source.matches(":disabled")) draft.source.focus();
      else this.renderRoot.querySelector<HTMLElement>('button.override[data-kind="boost"], .direct-command:not(:disabled), [data-picker="commands"] summary')?.focus();
    });
  }

  private readonly quickBoostKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.key !== "Escape" || !this.quickBoost || this.busy
      || this.renderRoot.querySelector(".choice-picker[open]")) return;
    event.preventDefault();
    event.stopPropagation();
    this.closeQuickBoost(true);
  };

  private readonly selectDurationText = (event: Event) => (event.currentTarget as HTMLInputElement).select();

  private readonly selectDurationOnClick = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    input.select();
    const value = input.value;
    // WebKit can place the caret after the first tap's click handlers have run.
    this.ownerDocument.defaultView?.requestAnimationFrame(() => {
      if (this.shadowRoot?.activeElement === input && input.value === value
        && (input.selectionStart !== 0 || input.selectionEnd !== value.length)) input.select();
    });
  };

  private renderQuickBoost(host: VelairViewHost, c: EverydayContext, draft: QuickBoostDraft) {
    const { min_minutes: min, max_minutes: max, step_minutes: step } = everydayQuickBoostSettings(host._config);
    const minutes = everydayQuickBoostMinutes(draft.duration);
    const valid = minutes !== undefined && minutes >= min && minutes <= max;
    const end = valid && minutes > 0 ? new Date((this.now ?? host._currentTimelineNow()).getTime() + minutes * 60000) : undefined;
    // The last slider stop is always the maximum, even when the interval is not a multiple of the step.
    const last = Math.ceil((max - min) / step);
    const toMinutes = (index: number) => Math.min(max, min + index * step);
    const regular = Math.max(0, Math.min(last - 1, Math.round((draft.sliderMinutes - min) / step)));
    const sliderValue = Math.abs(max - draft.sliderMinutes) <= Math.abs(toMinutes(regular) - draft.sliderMinutes) ? last : regular;
    const hoursShort = host._t("everydayDurationHoursShort");
    const minutesShort = host._t("everydayDurationMinutesShort");
    const formatDuration = (total: number) => {
      const hours = Math.floor(total / 60);
      const minutes = total % 60;
      if (!hours) return `${this.number(host, minutes, 0)} ${minutesShort}`;
      const wholeHours = `${this.number(host, hours, 0)} ${hoursShort}`;
      return minutes ? `${wholeHours} ${this.number(host, minutes, 0)} ${minutesShort}` : wholeHours;
    };
    const setDuration = (duration: EverydayQuickBoostDuration) => {
      if (!this.quickBoost) return;
      const parsed = everydayQuickBoostMinutes(duration);
      const sliderMinutes = parsed !== undefined && parsed >= min && parsed <= max ? parsed : this.quickBoost.sliderMinutes;
      this.quickBoost = { ...this.quickBoost, duration, sliderMinutes };
      this.formError = undefined;
    };
    const setPart = (unit: EverydayDurationUnit, value: string) => {
      const duration = this.quickBoost?.duration;
      if (duration && duration[unit] !== value) setDuration({ ...duration, [unit]: value });
    };
    const durationKeydown = (event: KeyboardEvent, unit: EverydayDurationUnit) => {
      if (event.isComposing || !this.quickBoost) return;
      const input = event.currentTarget as HTMLInputElement;
      if (event.key === "Enter") {
        event.preventDefault();
        if (unit === "hours") this.renderRoot.querySelector<HTMLInputElement>('input[name="quick-boost-minutes"]')?.focus();
        else input.blur();
        return;
      }
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      const delta = (unit === "hours" ? 60 : 1) * (event.key === "ArrowUp" ? 1 : -1);
      const next = Math.max(min, Math.min(max, this.quickBoost.sliderMinutes + delta));
      setDuration(everydayQuickBoostDuration(next));
      void this.updateComplete.then(() => {
        if (this.shadowRoot?.activeElement === input) input.select();
      });
    };
    const durationInput = (unit: EverydayDurationUnit, label: string, shortLabel: string) => html`<label>
      <input type="text" inputmode="numeric" name=${`quick-boost-${unit}`}
        enterkeyhint=${unit === "hours" ? "next" : "done"} maxlength=${unit === "hours" ? 3 : 2}
        .value=${live(draft.duration[unit])} aria-label=${label} aria-invalid=${String(!valid)}
        aria-describedby=${valid ? nothing : "quick-boost-duration-error"} ?disabled=${c.busy}
        @focus=${this.selectDurationText} @click=${this.selectDurationOnClick}
        @input=${(event: Event) => setPart(unit, (event.currentTarget as HTMLInputElement).value)}
        @blur=${(event: FocusEvent) => { if (!(event.currentTarget as HTMLInputElement).value) setPart(unit, "0"); }}
        @keydown=${(event: KeyboardEvent) => durationKeydown(event, unit)}>
      <span aria-hidden="true">${shortLabel}</span>
    </label>`;
    return html`<form id="quick-boost" class="quick-boost" aria-labelledby="quick-boost-title" aria-busy=${String(c.busy)} novalidate
      @submit=${(event: SubmitEvent) => { event.preventDefault(); void this.applyQuickBoost(); }}>
      <div class="quick-boost-header">
        <strong id="quick-boost-title"><ha-icon icon="mdi:lightning-bolt" aria-hidden="true"></ha-icon>${host._t("everydayQuickBoost")}</strong>
        <div class="quick-boost-duration" role="group" aria-label=${host._t("everydayQuickBoostDuration")} ?data-invalid=${!valid}>
          ${durationInput("hours", host._t("everydayDurationHours"), hoursShort)}
          ${durationInput("minutes", host._t("everydayDurationMinutes"), minutesShort)}
        </div>
      </div>
      ${last > 0 ? html`<div class="quick-boost-slider">
        <input class="quick-boost-range" type="range" min="0" max=${last} step="1" .value=${live(String(sliderValue))}
          style=${`--quick-boost-progress: ${sliderValue / last * 100}%`}
          aria-label=${host._t("everydayQuickBoostSlider")} aria-valuetext=${formatDuration(toMinutes(sliderValue))}
          ?disabled=${c.busy}
          @input=${(event: Event) => setDuration(everydayQuickBoostDuration(toMinutes((event.currentTarget as HTMLInputElement).valueAsNumber)))}>
        <div class="quick-boost-limits" aria-hidden="true"><span>${formatDuration(min)}</span><span>${formatDuration(max)}</span></div>
      </div>` : nothing}
      ${!valid ? html`<small id="quick-boost-duration-error" class="field-error" role="status">${host._t("everydayQuickBoostDurationRange", {
        min: formatDuration(min), max: formatDuration(max),
      })}</small>` : nothing}
      <div class="quick-boost-footer">
        ${end ? html`<span class="quick-boost-end">${host._t("everydayAppliesUntil", { time: this.eventTime(host, end.toISOString()) })}</span>` : nothing}
        <div class="quick-boost-actions">
          <button type="button" ?disabled=${c.busy} @click=${() => this.closeQuickBoost(true)}>${host._t("everydayQuickBoostDiscard")}</button>
          <button type="submit" class="quick-boost-apply" ?disabled=${c.busy || !end}>${host._t("apply")}</button>
        </div>
      </div>
      ${this.formError ? html`<small class="field-error" role="alert">${this.formError}</small>` : nothing}
    </form>`;
  }

  private async applyQuickBoost(): Promise<void> {
    const draft = this.quickBoost;
    if (!draft || this.busy) return;
    const host = this.quickBoostHost(draft);
    if (!host) { this.closeQuickBoost(true); return; }
    const { min_minutes, max_minutes } = everydayQuickBoostSettings(host._config);
    const minutes = everydayQuickBoostMinutes(draft.duration);
    if (minutes === undefined || minutes < Math.max(1, min_minutes) || minutes > max_minutes) return;

    this.busy = true;
    this.formError = undefined;
    try {
      host._cancelClimateCardBoost();
      host._openClimateCardBoost(draft.entityId);
      if (host._climateCardBoost?.entityId !== draft.entityId) return;
      host._updateClimateCardBoostOption("hvacMode", draft.mode);
      host._updateClimateCardBoostOption("targetKind", draft.target.kind);
      if (draft.target.kind === "single") host._updateClimateCardBoost("target", String(draft.target.temperature));
      else {
        host._updateClimateCardBoost("low", String(draft.target.low));
        host._updateClimateCardBoost("high", String(draft.target.high));
      }
      host._updateClimateCardBoost("durationMinutes", String(minutes));
      await host._runClimateCardService("boost", draft.entityId);
      if (this.quickBoost !== draft) return;
      if (host._error) this.formError = host._error;
      else this.closeQuickBoost(true);
    } catch (error) {
      if (this.quickBoost === draft) this.formError = error instanceof Error ? error.message : host._t("climateCardActionFailed");
    } finally {
      host._cancelClimateCardBoost();
      this.busy = false;
    }
  }

  private renderMeasurements(host: VelairViewHost, c: EverydayContext) {
    const showTemperature = host._config.everyday_show_temperature !== false;
    const showHumidity = host._config.everyday_show_humidity !== false;
    const comfort = host._config.everyday_show_comfort !== false ? c.data?.comfort?.[c.entityId] : undefined;
    if (!showTemperature && !showHumidity && !comfort?.enabled) return nothing;
    const room = c.state?.attributes?.current_temperature;
    const humidity = showHumidity ? everydayHumidityReading(host._config, c.data, c.hass, c.entityId) : undefined;
    return html`<div class="measurements">
      ${showTemperature ? this.renderMeasurement("temperature", "mdi:thermometer", host._t("currentTemperature"),
        c.available && typeof room === "number" && Number.isFinite(room) ? this.temperature(host, room, c.entityId) : "—") : nothing}
      ${showHumidity ? this.renderMeasurement("humidity", "mdi:water-percent", host._t("currentHumidity"),
        typeof humidity === "number" && Number.isFinite(humidity) ? `${this.number(host, humidity)} %` : "—") : nothing}
      ${comfort?.enabled ? this.renderComfort(host, comfort, `${c.helpPrefix}comfort`) : nothing}
    </div>`;
  }

  private renderComfort(host: VelairViewHost, comfort: ComfortAssessment, id: string) {
    const comfortKey = `comfortCondition${comfort.condition.split("_").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join("")}` as TranslationKey;
    return html`<button class="measurement comfort-help" data-tone=${comfortAccent(comfort)} type="button"
        aria-label=${host._t("comfort")} aria-controls=${id} aria-describedby=${id} aria-expanded="false"
        @focus=${inlineHelpAnchorHandlers.focus} @focusout=${inlineHelpAnchorHandlers.focusout}
        @pointerenter=${inlineHelpAnchorHandlers.pointerenter} @pointerleave=${inlineHelpAnchorHandlers.pointerleave}
        @pointercancel=${inlineHelpAnchorHandlers.pointercancel} @click=${inlineHelpAnchorHandlers.click}
        @keydown=${inlineHelpAnchorHandlers.keydown}><ha-icon icon="mdi:sofa" aria-hidden="true"></ha-icon></button>
      ${renderInlineHelpTooltip(id, undefined, host._t(comfortKey))}`;
  }

  private renderMeasurement(kind: string, icon: string, label: string, value: string) {
    return html`<span class="measurement" data-kind=${kind} title=${label}>
      <ha-icon icon=${icon} aria-hidden="true"></ha-icon><strong><span class="sr-only">${label} </span>${value}</strong>
    </span>`;
  }

  private renderIndicators(host: VelairViewHost, c: EverydayContext) {
    const config = host._config;
    const assist = config.everyday_show_room_assist !== false ? c.data?.room_sensor_assist?.[c.unit] : undefined;
    const preparing = config.everyday_show_preconditioning !== false && c.runtime?.state === "preconditioning";
    const diagnostics = config.everyday_show_diagnostics !== false ? c.data?.diagnostics : undefined;
    const override = config.everyday_show_override !== false ? c.override : undefined;
    const units = [...new Set([c.unit, c.entityId])].map(id => diagnostics?.units?.[id]);
    const errorIssues = [...(diagnostics?.overall?.issues ?? []), ...units.flatMap(unit => unit?.issues ?? [])]
      .filter(issue => issue.severity === "error");
    const hasError = errorIssues.length > 0 || units.some(unit => unit?.status === "error");
    const windows = everydayWindowIndicatorsEnabled(config) ? climateCardWindows(c.hass, everydayWindowEntities(config, c.entityId)) : [];
    const open = config.everyday_show_open_windows === true
      ? windows.filter(window => window.state === "open").map(window => window.name) : [];
    const closed = config.everyday_show_closed_windows === true
      ? windows.filter(window => window.state === "closed").map(window => window.name) : [];
    if (assist?.status !== "assisting" && assist?.status !== "holding" && !preparing && !hasError && !override && !open.length && !closed.length) return nothing;
    return html`<div class="indicators">
      ${assist?.status === "assisting" || assist?.status === "holding" ? this.help(`${c.helpPrefix}assist`, "mdi:thermometer-auto",
        `${host._t("roomSensorAssistBadge")} · ${host._t(assist.status === "assisting" ? "climateCardRoomAssistAssisting" : "climateCardRoomAssistHolding")}`, "info") : nothing}
      ${preparing ? this.help(`${c.helpPrefix}preparing`, "mdi:clock-fast", c.runtime?.target_when
        ? host._t("everydayPreparingBy", { time: this.clockTime(host, c.runtime.target_when) }) : host._t("preconditioning"), "preparing") : nothing}
      ${hasError ? this.help(`${c.helpPrefix}error`, "mdi:alert-circle-outline", errorIssues.length
        ? host._t("diagnosticsStatusWithIssues", { status: host._t("diagnosticsStatusError"),
          issues: [...new Set(errorIssues.map(issue => issueText(host, issue.code)))].join(" · ") })
        : host._t("diagnosticsStatusError"), "bad") : nothing}
      ${override ? this.renderOverride(host, c, override) : nothing}
      ${open.length ? this.renderWindowIndicator(host, c, "open", open) : nothing}
      ${closed.length ? this.renderWindowIndicator(host, c, "closed", closed) : nothing}
    </div>`;
  }

  private renderWindowIndicator(host: VelairViewHost, c: EverydayContext, state: "open" | "closed", names: string[]) {
    const icon = html`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d=${WINDOW_ICON_PATHS[state]}></path>
    </svg>`;
    const count = host._t(state === "open" ? "climateCardWindowsOpen" : "climateCardWindowsClosed", { count: names.length });
    return this.help(`${c.helpPrefix}windows-${state}`, icon, `${host._t("everydayWindowContacts")} · ${count}`,
      state === "open" ? "warning" : "muted", names);
  }

  private help(id: string, icon: string | TemplateResult, label: string, tone: string, windowNames?: readonly string[]) {
    const buttonId = `${id}-trigger`;
    return html`<span class="indicator" ?data-window-indicator=${Boolean(windowNames)}>
      <button class="indicator-button" data-tone=${tone} id=${buttonId} type="button" aria-label=${label}
        aria-controls=${id} aria-describedby=${windowNames ? id : nothing} aria-expanded="false" @focus=${inlineHelpAnchorHandlers.focus}
        @focusout=${inlineHelpAnchorHandlers.focusout} @pointerenter=${inlineHelpAnchorHandlers.pointerenter}
        @pointerleave=${inlineHelpAnchorHandlers.pointerleave} @pointercancel=${inlineHelpAnchorHandlers.pointercancel}
        @click=${inlineHelpAnchorHandlers.click} @keydown=${inlineHelpAnchorHandlers.keydown}>
        ${typeof icon === "string" ? html`<ha-icon icon=${icon} aria-hidden="true"></ha-icon>` : icon}
        ${windowNames ? html`<span aria-hidden="true">${windowNames.length}</span>` : nothing}
      </button>
      ${renderInlineHelpTooltip(id, windowNames ? undefined : buttonId, windowNames ?? label)}
    </span>`;
  }

  private renderOverride(host: VelairViewHost, c: EverydayContext, override: Override) {
    const { kind, until } = override;
    const enabled = kind === "manual" ? c.canResumeManual : kind === "pause" ? c.localPause && !c.busy : !c.busy;
    const content = html`<ha-icon icon=${ACTION_ICONS[kind]} aria-hidden="true"></ha-icon>
      <strong>${host._t(kind === "pause" ? "pauseActive" : ACTION_LABELS[kind])}</strong>
      ${until ? html`<span>${this.eventTime(host, until)}</span>` : nothing}`;
    const indicator = enabled ? html`<button class="override" type="button" data-kind=${kind} aria-haspopup="dialog"
        @click=${(event: MouseEvent) => this.openDialog(kind, event.currentTarget as HTMLElement)}>
      ${content}<ha-icon class="chevron" icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
    </button>` : html`<span class="override" data-kind=${kind}>${content}</span>`;
    const isBoost = kind === "boost";
    const isEverydayPause = kind === "pause" && c.localPause;
    if (c.owner === "external" || (!isBoost && !isEverydayPause)) return indicator;
    const actionLabel = host._t(isBoost ? "cancelBoost" : "resume");
    const runAction = () => isBoost
      ? host._runClimateCardService("cancel-boost", c.entityId)
      : host._runClimateCardService("resume", c.entityId, { pauseId: EVERYDAY_CLIMATE_PAUSE_ID });
    return html`<span class="override-chip" data-kind=${kind}>
      ${indicator}
      <button class="override-action" type="button" aria-label=${actionLabel} title=${actionLabel} ?disabled=${c.busy}
        @click=${runAction}></button>
    </span>`;
  }

  private renderMode(host: VelairViewHost, c: EverydayContext) {
    if (!c.available) return html`<div class="mode">${host._t("climateCardUnavailable")}</div>`;
    const modeLabel = host._modeLabel(c.mode);
    const policyLocked = c.owner === "automatic" && climateCardKeepsAutomatic(c.zone);
    const editable = c.owner === "manual" ? c.canControl
      : c.canBoost || (policyLocked ? c.canControl : c.canEnterManual && c.modes.includes("off"));
    const modes = c.owner === "automatic" && !policyLocked
      ? c.modes.filter(mode => mode === c.mode || (mode === "off" ? c.canEnterManual : c.canBoost))
      : c.modes;
    const showPicker = editable && modes.some(mode => mode !== c.mode);
    const helpId = policyLocked && showPicker ? `${c.helpPrefix}${MODE_POLICY_HELP_ID}` : undefined;
    const tone = c.action === "cooling" ? "cool" : c.action === "heating" || c.action === "preheating" ? "heat" : "muted";
    const activityLabel = host._hvacActionLabel(c.action);
    return html`<div class="mode" ?data-editable=${showPicker} data-tone=${tone}>
      ${showPicker ? this.renderModePicker(
        host, c.mode, modes.includes(c.mode) ? [c.mode, ...modes.filter(mode => mode !== c.mode)] : modes, (requested, trigger) => {
          if (!this.context(host, c.entityId).modes.includes(requested)) return;
          if (policyLocked) showInlineHelp(trigger);
          else if (c.owner === "manual") void host._setClimateCardHvacMode(c.entityId, requested);
          else this.openDialog(requested === "off" ? "manual" : "boost", trigger, { mode: requested });
        }, { inDialog: false, helpId, triggerTitle: activityLabel },
      ) : html`${this.help(`${c.helpPrefix}operation`, climateCardModeIcon(c.mode), activityLabel, tone)}<span>${modeLabel}</span>`}
      ${helpId ? renderInlineHelpTooltip(helpId, `${helpId}-trigger`, host._t("everydayKeepAutomaticModeHelp", {
        policy: host._t("externalChangeKeepAutomatic"),
        manual: host._t("manualAdjustment"),
        overview: host._t("overview"),
        settings: host._t("settings"),
        thermostat: host._friendlyEntityName(c.unit),
        externalAdjustments: host._t("externalChangePolicy"),
        examplePolicy: host._t("externalChangeForDuration"),
      })) : nothing}
      ${c.owner === "external" ? html`<small>${host._t("climateCardExternalControl")}</small>` : nothing}
    </div>`;
  }

  private renderModePicker(
    host: VelairViewHost,
    selected: string,
    modes: string[],
    choose: (mode: string, trigger: HTMLElement) => void,
    options: Pick<ChoicePicker<string>, "inDialog" | "disabled" | "helpId" | "triggerTitle">,
  ) {
    return this.renderChoicePicker({
      id: "mode", label: host._t("mode"), value: selected, choose, ...options,
      triggerIcon: options.inDialog === false ? climateCardModeIcon(selected) : undefined,
      currentLabel: selected ? host._modeLabel(selected) : host._t("everydayChooseHvacMode"),
      choices: modes.map(mode => ({
        value: mode, label: mode ? host._modeLabel(mode) : host._t("keepMode"),
        icon: mode ? climateCardModeIcon(mode) : "mdi:sync",
      })),
    });
  }

  private renderCommands(host: VelairViewHost, c: EverydayContext) {
    const configured = everydayClimateConfiguredActions(host._config);
    const actions = this.canRunScripts(host, c.data) ? configured : configured.filter(action => action.type !== "script");
    const builtInsAvailable = c.owner !== "external" && (c.available || c.localPause || c.override?.kind === "boost");
    const choices = actions.flatMap((action, index): Choice<string>[] => {
      if (action.type === "script") {
        const state = c.hass?.states?.[action.script];
        const available = Boolean(state && state.state !== "unavailable" && state.state !== "unknown");
        return [{
          value: `script-${index}`, label: action.name,
          icon: validClimateCardActionIcon(action.icon) ?? validClimateCardActionIcon(state?.attributes?.icon) ?? "mdi:script-text-outline",
          color: validClimateCardActionColor(action.color) ?? "var(--primary-color)",
          disabled: !available || Boolean(host._climateCardScriptAction),
          title: available ? undefined : host._t("climateCardScriptUnavailable"),
        }];
      }
      if (!builtInsAvailable || action.enabled === false) return [];
      const { type } = action;
      const label = type === "manual" && c.owner === "manual" ? "resumeAutomaticControl"
        : type === "pause" && c.localPause ? "resume" : ACTION_LABELS[type];
      const disabled = type === "manual" ? !c.canEnterManual && !c.canResumeManual
        : type === "boost" ? !c.canBoost && c.override?.kind !== "boost" : !c.canPause && !c.localPause;
      return [{ value: type, label: host._t(label), icon: ACTION_ICONS[type], disabled }];
    });
    const [choice] = choices;
    if (!choice) return nothing;
    const choose = (value: string, trigger: HTMLElement) => {
      if (value === "manual" || value === "boost" || value === "pause") {
        this.openDialog(value, trigger);
        return;
      }
      const index = Number(value.slice("script-".length));
      const action = actions[index];
      if (action?.type === "script" && this.canRunScripts(host, this.data ?? host._data)) {
        void host._runClimateCardScriptAction(action, index);
      }
    };
    if (actions.filter(action => action.type === "script" || action.enabled !== false).length === 1) {
      return html`<button class="direct-command" type="button"
        ?disabled=${c.busy || choice.disabled === true} title=${choice.title ?? nothing}
        aria-haspopup=${choice.value.startsWith("script-") ? nothing : "dialog"}
        style=${choice.color ? `--choice-icon-color:${choice.color}` : nothing}
        @click=${(event: Event) => choose(choice.value, event.currentTarget as HTMLButtonElement)}>
        <ha-icon class="choice-icon" data-value=${choice.value} icon=${choice.icon ?? nothing} aria-hidden="true"></ha-icon>
        <span>${choice.label}</span>
      </button>`;
    }
    return this.renderChoicePicker({
      id: "commands", label: host._t("everydayActions"), inDialog: false, disabled: c.busy,
      triggerIcon: "mdi:format-list-bulleted",
      choices,
      choose,
    });
  }

  private canRunScripts(host: VelairViewHost, data: ScheduleResponse | undefined): boolean {
    return !everydayHasModeRestrictions(host._config, this.entityIds.map(id => controlUnitId(data, id)));
  }

  private renderChoicePicker<Value extends string>({
    id, label, value, currentLabel, choices, choose, triggerIcon, triggerTitle, inDialog = true, disabled = false, helpId,
  }: ChoicePicker<Value>) {
    const selected = choices.find(choice => choice.value === value);
    const selectedLabel = selected?.label ?? currentLabel;
    const triggerLabel = selected?.shortLabel ?? selectedLabel ?? value;
    const popover = inDialog && this.ownerDocument.defaultView?.HTMLElement.prototype.showPopover ? "manual" : nothing;
    return html`<details class="choice-picker" data-picker=${id} ?data-in-dialog=${inDialog}
      @focusout=${(event: FocusEvent) => {
        const picker = event.currentTarget as HTMLDetailsElement;
        if (!event.relatedTarget || !picker.contains(event.relatedTarget as Node)) this.setChoiceOpen(picker, false);
      }}
      @keydown=${this.handleChoicePickerKey}>
      <summary id=${helpId ? `${helpId}-trigger` : nothing} aria-describedby=${helpId ?? nothing}
        title=${triggerTitle ?? nothing} aria-description=${triggerTitle ?? nothing}
        aria-label=${selectedLabel ? `${label} · ${selectedLabel}` : label}
        aria-disabled=${String(disabled)} tabindex=${disabled ? -1 : nothing}
        @click=${(event: MouseEvent) => {
          event.preventDefault();
          if (disabled) return;
          const trigger = event.currentTarget as HTMLElement;
          const picker = trigger.closest<HTMLDetailsElement>("details")!;
          if (!picker.open) this.placeChoiceOptions(trigger, choices.length);
          this.setChoiceOpen(picker, !picker.open);
        }}>
        ${inDialog && selected?.icon ? html`<ha-icon class="choice-icon" data-value=${value} icon=${selected.icon} aria-hidden="true"></ha-icon>` : nothing}
        ${triggerIcon ? html`<ha-icon class="choice-trigger-icon" icon=${triggerIcon} aria-hidden="true"></ha-icon>` : nothing}
        <span class="choice-trigger-label">${triggerLabel ?? label}</span>
        <ha-icon class="chevron" icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
      </summary>
      <div class="choice-options" role="group" aria-label=${label} popover=${popover}>
        ${triggerTitle ? html`<span class="choice-status">${triggerTitle}</span>` : nothing}
        ${choices.map(choice => html`<button class="selection-row" type="button" data-value=${choice.value}
          title=${choice.title ?? nothing} style=${choice.color ? `--choice-icon-color:${choice.color}` : nothing}
          aria-current=${choice.value === value ? "true" : nothing} ?data-icon=${Boolean(choice.icon)}
          ?disabled=${disabled || choice.disabled === true} @mousedown=${this.preserveChoiceFocus} @click=${(event: Event) => {
            const picker = (event.currentTarget as HTMLElement).closest<HTMLDetailsElement>("details")!;
            const trigger = picker.querySelector<HTMLElement>("summary")!;
            this.setChoiceOpen(picker, false);
            trigger.focus();
            if (choice.value !== value) choose(choice.value, trigger);
          }}>
          ${choice.icon ? html`<ha-icon class="choice-icon" data-value=${choice.value} icon=${choice.icon} aria-hidden="true"></ha-icon>` : nothing}
          <span>${choice.label}</span>
          ${choice.value === value ? html`<ha-icon class="choice-selected" icon="mdi:check" aria-hidden="true"></ha-icon>` : nothing}
        </button>`)}
      </div>
    </details>`;
  }

  private readonly preserveChoiceFocus = (event: MouseEvent) => {
    // WebKit may move focus out of the picker on a tap before delivering its click.
    if (event.button === 0) event.preventDefault();
  };

  private setChoiceOpen(picker: HTMLDetailsElement, open: boolean) {
    if (picker.open === open) return;
    picker.open = open;
    const popover = picker.querySelector<HTMLElement>(".choice-options[popover]");
    if (open) popover?.showPopover();
    else if (popover?.matches(":popover-open")) popover.hidePopover();
    this.syncChoiceDismissal();
  }

  private placeChoiceOptions(trigger: HTMLElement, count: number) {
    const picker = trigger.closest<HTMLDetailsElement>("details")!;
    if (picker.open) return;
    for (const open of this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]")) this.setChoiceOpen(open, false);
    dismissInlineHelpWithin(this);
    if (picker.hasAttribute("data-in-dialog")) {
      this.positionDialogChoice(picker, trigger);
      return;
    }
    const bounds = trigger.getBoundingClientRect();
    const viewport = this.ownerDocument.defaultView!;
    const card = picker.closest(".everyday")!.getBoundingClientRect();
    const below = Math.min(viewport.innerHeight, card.bottom) - bounds.bottom;
    const above = bounds.top - Math.max(0, card.top);
    const rowHeight = viewport.matchMedia?.("(pointer: coarse)")?.matches ? 44 : 38;
    const statusHeight = picker.querySelector(".choice-status") ? 26 : 0;
    const opensUp = below < Math.min(232, count * (rowHeight + 3) + 20 + statusHeight) && above > below;
    picker.toggleAttribute("data-opens-up", opensUp);
    picker.style.setProperty("--choice-menu-height", `${Math.max(0, Math.min(232, (opensUp ? above : below) - 12))}px`);
    const center = (bounds.left + bounds.right) / 2;
    picker.style.setProperty("--choice-room-left", `${center - Math.max(card.left, 0) - 4}px`);
    picker.style.setProperty("--choice-room-right", `${Math.min(card.right, viewport.innerWidth) - center - 4}px`);
  }

  private positionDialogChoice(picker: HTMLDetailsElement, trigger: HTMLElement) {
    const options = picker.querySelector<HTMLElement>(".choice-options")!;
    const fields = picker.closest<HTMLElement>(".dialog-fields")!.getBoundingClientRect();
    const bounds = trigger.getBoundingClientRect();
    if (picker.open && (bounds.bottom <= fields.top || bounds.top >= fields.bottom)) {
      this.setChoiceOpen(picker, false);
      return;
    }
    const viewport = this.ownerDocument.defaultView!;
    const gap = 4;
    const popover = options.hasAttribute("popover");
    const top = popover ? picker.closest("dialog")!.getBoundingClientRect().top + gap : fields.top;
    const below = fields.bottom - bounds.bottom - gap;
    const above = bounds.top - top - gap;
    const rowHeight = viewport.matchMedia?.("(pointer: coarse)").matches ? 44 : 38;
    const opensUp = below < Math.min(232, options.childElementCount * (rowHeight + 3) + 10) && above > below;
    picker.toggleAttribute("data-opens-up", opensUp);
    picker.style.setProperty("--choice-menu-height", `${Math.max(0, Math.min(232, opensUp ? above : below))}px`);
    if (!popover) return;

    const width = Math.max(0, Math.min(Math.max(144, bounds.width), fields.width - 2 * gap));
    const alignedLeft = viewport.getComputedStyle(trigger).direction === "rtl" ? bounds.right - width : bounds.left;
    const left = Math.min(Math.max(alignedLeft, fields.left + gap), fields.right - gap - width);
    picker.style.setProperty("--dialog-choice-left", `${left}px`);
    picker.style.setProperty("--dialog-choice-width", `${width}px`);
    picker.style.setProperty("--dialog-choice-top", `${opensUp ? bounds.top - gap : bounds.bottom + gap}px`);
  }

  private readonly positionOpenDialogChoice = () => {
    const picker = this.renderRoot.querySelector<HTMLDetailsElement>(".choice-picker[data-in-dialog][open]");
    const trigger = picker?.querySelector("summary");
    if (picker && trigger) this.positionDialogChoice(picker, trigger);
  };

  private handleChoicePickerKey(event: KeyboardEvent) {
    const picker = event.currentTarget as HTMLDetailsElement;
    const trigger = picker.querySelector<HTMLElement>('summary:not([aria-disabled="true"])');
    if (!trigger) return;
    if (event.key === "Escape" && picker.open) {
      event.preventDefault();
      event.stopPropagation();
      this.setChoiceOpen(picker, false);
      trigger.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const options = [...picker.querySelectorAll<HTMLButtonElement>(".choice-options button:not(:disabled)")];
    if (!options.length) return;
    event.preventDefault();
    this.placeChoiceOptions(trigger, options.length);
    this.setChoiceOpen(picker, true);
    const current = options.indexOf(this.shadowRoot?.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
      : event.key === "ArrowDown" ? (current + 1) % options.length
        : current <= 0 ? options.length - 1 : current - 1;
    options[next]?.focus();
  }

  private renderTimeline(host: VelairViewHost, c: EverydayContext) {
    const now = this.now ?? host._currentTimelineNow();
    const weekday = todayWeekday(c.hass, now);
    const timeZone = c.hass?.config?.time_zone;
    const marker = host._config.everyday_show_current_time !== false ? timelineNowMarker(now, timeZone) : undefined;
    const schedule = effectiveClimateSchedule(c.data, c.entityId);
    return html`<section class="timeline overview-timeline-fit-labels" aria-label=${host._t("todayTimeline")} @click=${this.refreshTimelineDetail}
      @keydown=${(event: KeyboardEvent) => {
        if (event.key !== "Escape" || !host._overviewTimelineDetail) return;
        host._clearOverviewTimelineDetail();
        this.requestUpdate();
      }}>
      <div class="overview-timeline-rows" style=${marker ? `--overview-now-left: ${marker.left}%` : nothing}>
        <div class="overview-timeline-axis">
          ${[0, 6, 12, 18, 24].map(hour => html`<span data-collision=${marker ? axisCollision(Math.abs(hour * 60 - marker.minute)) ?? nothing : nothing}>
            ${String(hour).padStart(2, "0")}
          </span>`)}
          ${marker ? html`<div class="overview-timeline-now-label" aria-label=${host._t("currentTime", { time: marker.label })}>${marker.label}</div>` : nothing}
        </div>
        ${renderOverviewTimelineTrack(host, c.entityId, schedule?.[weekday] ?? [], schedule, weekday, timeZone, {
          formatTemperature: value => this.temperature(host, value, c.entityId),
          labels: everydayTimelineLabels(host._config.everyday_timeline_labels),
          unit: host._temperatureUnit(c.entityId),
          colors: everydayTimelineTemperatureColors(host._config.everyday_timeline_temperature_colors),
        })}
        ${marker ? html`<div class="overview-timeline-now-line" aria-hidden="true"></div>` : nothing}
      </div>
    </section>`;
  }

  @eventOptions({ capture: true })
  private refreshTimelineDetail() {
    this.requestUpdate();
  }

  private renderNext(host: VelairViewHost, c: EverydayContext) {
    const { runtime, override } = c;
    let label = host._t("nextEvent");
    let icon = "mdi:calendar-clock";
    let when: string | null | undefined;
    let target: TransitionTarget | null | undefined;
    let fallback = host._t("noUpcomingEvent");
    let showClock = true;
    if (override) {
      const { kind } = override;
      icon = ACTION_ICONS[kind];
      label = host._t(kind === "boost" ? "everydayEndBoost" : kind === "pause" && override.until ? "everydayEndPause"
        : kind === "pause" ? "pauseActive" : override.until ? "everydayScheduled" : "overviewControlManual");
      when = kind === "manual" ? override.until : runtime?.override_transition?.when ?? override.until;
      const transition = runtime?.override_transition;
      target = when && transition && Date.parse(transition.when) === Date.parse(when) ? transition : undefined;
      fallback = host._t("overviewZoneUntilResumed");
    } else if (runtime?.state === "preconditioning" && runtime.target_when) {
      when = runtime.target_when;
      label = host._t("everydayPreparingBy", { time: this.eventTime(host, when) });
      icon = "mdi:clock-fast";
      showClock = false;
      target = { action: runtime.target_action, temperature: runtime.target_temperature, target_temp_low: runtime.target_temp_low,
        target_temp_high: runtime.target_temp_high, hvac_mode: runtime.target_hvac_mode ?? runtime.hvac_mode };
    } else if (runtime?.state !== "stopped") {
      const next = overviewEffectiveNextEvents(asOverviewDataHost(host)).find(event => event.entity_id === c.unit || event.entity_id === c.entityId);
      when = next?.when;
      target = next?.event;
    }
    return html`<div class="next" role="status" data-kind=${override?.kind ?? ""}>
      <span class="next-caption"><ha-icon icon=${icon} aria-hidden="true"></ha-icon><span>${label}</span></span>
      <span class="next-body">
        ${when && showClock ? html`<time datetime=${when} title=${this.dateTime(host, when)}>${this.eventTime(host, when)}</time>` : nothing}
        ${target ? this.renderNextTarget(host, c.entityId, target) : when ? nothing : html`<strong>${fallback}</strong>`}
      </span>
    </div>`;
  }

  private renderNextTarget(host: VelairViewHost, entityId: string, target: TransitionTarget) {
    const mode = target.action === "turn_off" ? "off" : target.hvac_mode;
    const value = typeof target.temperature === "number" ? this.temperature(host, target.temperature, entityId)
      : typeof target.target_temp_low === "number" && typeof target.target_temp_high === "number"
        ? `${this.number(host, target.target_temp_low)}–${this.temperature(host, target.target_temp_high, entityId)}`
        : undefined;
    if (!mode && !value) return nothing;
    const modeLabel = mode ? host._modeLabel(mode) : undefined;
    return html`<strong class="next-target" data-mode=${mode ?? ""}>
      ${mode ? html`<ha-icon icon=${climateCardModeIcon(mode)} aria-hidden="true"></ha-icon>` : nothing}
      <span>${modeLabel && value && mode !== "off" ? html`<span class="sr-only">${modeLabel} </span>` : modeLabel}${mode === "off" ? nothing : value}</span>
    </strong>`;
  }

  private openDialog(page: Action, source: HTMLElement, options: { mode?: string; step?: TemperatureStep } = {}) {
    const host = this.host;
    const entityId = this.entityId;
    if (!host || !entityId || this.busy) return;
    const c = this.context(host, entityId);
    const { mode: requestedMode, step: temperatureStep } = options;
    if (requestedMode && !c.modes.includes(requestedMode)) return;
    let proposedTarget: ClimateCardTarget | undefined;
    if (temperatureStep) {
      if (!this.usesBoostFromStep(host, c) || everydayTemperatureButtons(host._config) !== "boost"
        || !this.canStartBoostFromStep(c, temperatureStep.field)) return;
      proposedTarget = this.steppedTarget(host, c, temperatureStep);
      if (!proposedTarget) return;
    }
    this.closeQuickBoost();
    dismissInlineHelpWithin(this);
    this.thermostatSwipe.resetGesture();
    this.clearThermostatMotion();
    host._clearOverviewTimelineDetail();
    this.returnFocus = source;
    this.turnOff = page === "manual" && requestedMode === "off";
    this.boostFromModePicker = page === "boost" && Boolean(requestedMode);
    this.boostFromTemperatureStep = Boolean(proposedTarget);
    this.formError = undefined;
    this.dialogEntityId = entityId;
    this.durationUnit = "hours";
    this.durationAmount = "1";
    this.boostKind = "fixed";
    this.boostOffset = "";
    host._cancelClimateCardBoost();
    host._cancelClimateCardPause();
    if (page === "boost" && c.canBoost) {
      host._openClimateCardBoost(entityId);
      const current = proposedTarget ?? this.targetForDisplay(c);
      const activeMode = c.override?.kind === "boost" ? c.runtime?.target_hvac_mode ?? c.runtime?.hvac_mode : undefined;
      const preferredMode = requestedMode ?? activeMode ?? c.mode;
      const fallbackMode = c.restrictedModes || activeMode ? undefined : c.boostModes[0];
      const mode = c.boostModes.includes(preferredMode) ? preferredMode : fallbackMode;
      if (mode) host._updateClimateCardBoostOption("hvacMode", mode);
      if (proposedTarget) host._updateClimateCardBoostOption("targetKind", proposedTarget.kind);
      const { temperature, target_temp_low: low, target_temp_high: high } = c.state?.attributes ?? {};
      const draftValue = (value?: number | null) => typeof value === "number" && Number.isFinite(value)
        ? this.number(host, value, 12) : "";
      host._updateClimateCardBoost("target", draftValue(current?.kind === "single" ? current.temperature : temperature));
      host._updateClimateCardBoost("low", draftValue(current?.kind === "range" ? current.low : low));
      host._updateClimateCardBoost("high", draftValue(current?.kind === "range" ? current.high : high));
      // Reopening an active Boost keeps its remaining duration unless edited.
      if (c.override?.kind === "boost" && c.override.until) {
        const remaining = Math.ceil((Date.parse(c.override.until) - (this.now ?? host._currentTimelineNow()).getTime()) / 60000);
        if (Number.isFinite(remaining) && remaining > 0) this.durationAmount = everydayDurationValue(Math.min(remaining, 10080), this.durationUnit, host._language());
      }
    } else if (page === "pause" && !c.localPause && c.canPause) {
      host._openClimateCardPause(entityId);
    }
    this.dialog = page;
    void this.updateComplete.then(() => {
      if (!this.isConnected || this.dialog !== page || this.dialogEntityId !== entityId) return;
      const dialog = this.renderRoot.querySelector<HTMLDialogElement>(".dialog");
      if (!dialog || dialog.open) return;
      this.dialogViewport = this.ownerDocument.defaultView?.visualViewport ?? undefined;
      this.updateDialogViewport();
      this.dialogViewport?.addEventListener("resize", this.updateDialogViewport);
      this.dialogViewport?.addEventListener("scroll", this.updateDialogViewport);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.open = true;
      dialog.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
    });
  }

  private readonly updateDialogViewport = () => {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>(".dialog");
    const viewport = this.dialogViewport;
    if (!dialog || !viewport) return;
    dialog.style.setProperty("--dialog-viewport-x", `${viewport.offsetLeft}px`);
    dialog.style.setProperty("--dialog-viewport-y", `${viewport.offsetTop}px`);
    dialog.style.setProperty("--dialog-viewport-width", `${viewport.width}px`);
    dialog.style.setProperty("--dialog-viewport-height", `${viewport.height}px`);
    this.positionOpenDialogChoice();
  };

  private closeDialog(returnToCommands = false) {
    const action = this.dialog;
    const source = this.returnFocus;
    this.host?._cancelClimateCardBoost();
    this.host?._cancelClimateCardPause();
    this.dialog = undefined;
    this.dialogEntityId = undefined;
    this.boostFromModePicker = false;
    this.boostFromTemperatureStep = false;
    this.formError = undefined;
    this.returnFocus = undefined;
    this.backdropPointerDown = false;
    this.dialogViewport?.removeEventListener("resize", this.updateDialogViewport);
    this.dialogViewport?.removeEventListener("scroll", this.updateDialogViewport);
    this.dialogViewport = undefined;
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>(".dialog");
    if (dialog?.open) {
      const picker = dialog.querySelector<HTMLDetailsElement>(".choice-picker[open]");
      if (picker) this.setChoiceOpen(picker, false);
      if (typeof dialog.close === "function") dialog.close();
      else dialog.open = false;
    }
    void this.updateComplete.then(() => {
      if (!this.isConnected || this.dialog) return;
      if (!source?.isConnected || source.matches(':disabled, [aria-disabled="true"]')) {
        this.renderRoot.querySelector<HTMLElement>('.direct-command:not(:disabled), [data-picker="commands"] summary[aria-disabled="false"]')?.focus();
        return;
      }
      const commands = source.closest<HTMLDetailsElement>('details[data-picker="commands"]');
      if (returnToCommands && commands) {
        const options = commands.querySelectorAll<HTMLButtonElement>(".selection-row");
        this.placeChoiceOptions(source, options.length);
        this.setChoiceOpen(commands, true);
        const option = commands.querySelector<HTMLButtonElement>(`[data-value="${action}"]:not(:disabled)`);
        (option ?? source).focus();
      } else {
        source.focus();
      }
    });
  }

  private back() {
    if (!this.busy) this.closeDialog(true);
  }

  private isDialogBackdrop(event: MouseEvent): boolean {
    if (event.target !== event.currentTarget) return false;
    const bounds = (event.currentTarget as HTMLDialogElement).getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom;
  }

  private dialogKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.back();
      return;
    }
    if (event.key !== "Tab") return;
    const dialog = event.currentTarget as HTMLElement;
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), summary:not([aria-disabled="true"])')]
      .filter(el => !el.closest(".choice-options") || el.closest<HTMLDetailsElement>("details")?.open);
    const edge = event.shiftKey ? focusable[0] : focusable.at(-1);
    const active = this.shadowRoot?.activeElement;
    if (!edge || active === edge || !focusable.includes(active as HTMLElement)) {
      event.preventDefault();
      (event.shiftKey ? focusable.at(-1) : focusable[0] ?? dialog.querySelector<HTMLElement>("h3"))?.focus();
    }
  }

  private renderDialog(host: VelairViewHost, c: EverydayContext, name: string) {
    const page = this.dialog!;
    const requestedMode = this.boostFromModePicker ? host._climateCardBoost?.hvacMode : undefined;
    const title = requestedMode
      ? host._t("everydayTemporaryModeTitle", { mode: host._modeLabel(requestedMode).toLocaleLowerCase(host._language()) })
      : host._t(ACTION_LABELS[page]);
    return html`<dialog class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" data-page=${page}
        aria-busy=${String(c.busy)} @keydown=${this.dialogKeydown}
        @pointerdown=${(event: PointerEvent) => { this.backdropPointerDown = this.isDialogBackdrop(event); }}
        @click=${(event: MouseEvent) => {
          event.stopPropagation();
          const dismiss = this.backdropPointerDown && this.isDialogBackdrop(event);
          this.backdropPointerDown = false;
          if (dismiss && !this.busy) this.closeDialog();
        }}
        @cancel=${(event: Event) => {
          event.preventDefault();
          event.stopPropagation();
          this.back();
        }}
        @close=${(event: Event) => {
          event.stopPropagation();
          if (this.dialog && !(event.currentTarget as HTMLDialogElement).open) this.closeDialog();
        }}>
        <header class="dialog-header">
          <span class="dialog-symbol" aria-hidden="true"><ha-icon icon=${ACTION_ICONS[page]}></ha-icon></span>
          <div class="dialog-heading"><p>${name}</p><h3 id="dialog-title" tabindex="-1">${title}</h3></div>
          <button type="button" class="dialog-close" aria-label=${host._t("close")}
            ?disabled=${page === "boost" ? c.busy : this.busy}
            @click=${page === "boost" ? this.back : () => this.closeDialog()}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
        </header>
        ${this.renderDialogBody(host, c, page)}
    </dialog>`;
  }

  private renderDialogBody(host: VelairViewHost, c: EverydayContext, page: Action) {
    const boost = page === "boost" ? host._climateCardBoost : undefined;
    const pause = page === "pause" ? host._climateCardPause : undefined;
    const minutes = everydayDurationMinutes(this.durationAmount, this.durationUnit);
    const indefinite = pause?.indefinite === true;
    const showDuration = Boolean(boost || pause);
    const [minimum, maximum] = host._entityTemperatureLimits(c.entityId);
    const step = host._entityTemperatureStep(c.entityId) ?? 0.5;
    const relative = Boolean(boost && this.boostKind === "relative");
    const offsetText = this.boostOffset.trim().replace(/^−/, "-").replace(/^\+/, "");
    const offset = relative ? parseTemperatureInput(offsetText) : undefined;
    const reported = relative ? controlUnitState(c.data, c.hass, c.unit) : undefined;
    const reference = reported?.state === "off" && climateIsRangeOnly(reported)
      ? { kind: "range" as const, low: reported.attributes?.target_temp_low, high: reported.attributes?.target_temp_high }
      : climateCardTarget(reported, c.zone?.target_format_policy);
    const validTarget = (value: unknown): value is number => typeof value === "number" && value >= minimum && value <= maximum;
    const hasReference = reference?.kind === "single" ? validTarget(reference.temperature)
      : validTarget(reference?.low) && validTarget(reference?.high) && reference.low <= reference.high;
    const boostError = relative
      ? !hasReference ? host._t("everydayBoostRelativeNoTarget")
        : !Number.isFinite(offset) ? host._t("everydayBoostOffsetInvalid") : undefined
      : boost ? climateCardBoostTemperatureError(boost, minimum, maximum, step, {
      rangeError: host._t("invalidTemperatureRange", { min: minimum, max: maximum }),
      stepError: host._t("invalidTemperatureStep", { step }),
      rangeOrderError: host._t("invalidTargetRangeOrder"),
    }) : undefined;
    const timeError = showDuration && !indefinite && minutes === undefined;
    const boostAlreadyActive = this.boostFromTemperatureStep && c.override?.kind === "boost";
    const canApply = page === "boost" ? Boolean(boost && this.canApplyBoostMode(c, boost.hvacMode) && !boostAlreadyActive && !boostError && !timeError)
      : page === "pause" ? c.localPause || Boolean(pause && c.canPause && !timeError)
        : c.canResumeManual || (c.canEnterManual && (!this.turnOff || c.modes.includes("off")));
    const label: TranslationKey = page === "manual" ? c.owner === "manual" ? "resumeAutomaticControl" : this.turnOff ? "off" : "manualAdjustment"
      : page === "pause" && c.localPause ? "resume" : "apply";
    const summary = page === "manual"
      ? host._t(c.owner === "manual" ? "everydayResumeDescription" : this.turnOff ? "everydayTurnOffManualDescription" : "everydayEnterManualDescription")
      : page === "pause" && c.localPause ? host._t("everydayResumeDescription")
        : page === "boost" && (boostAlreadyActive || !boost && c.override?.kind === "boost") ? host._t("boostActive") : undefined;
    const end = minutes === undefined || indefinite ? undefined
      : new Date((this.now ?? host._currentTimelineNow()).getTime() + minutes * 60000).toISOString();
    const canCancelBoost = page === "boost" && c.override?.kind === "boost" && !this.boostFromTemperatureStep;
    const showApply = Boolean(boost || pause || page === "manual" || c.localPause && page === "pause");
    const formats = boost ? targetFormatsForEntity(c.data, c.entityId, c.device, boost.hvacMode) : undefined;
    const selectedBoostMode = boost?.hvacMode && c.boostModes.includes(boost.hvacMode) ? boost.hvacMode : "";
    const singleBoostMode = c.boostModes.length === 1 ? selectedBoostMode : "";
    return html`<form class="adjustment" novalidate @submit=${(event: SubmitEvent) => {
      event.preventDefault();
      if (this.boostFromTemperatureStep && this.context(host, c.entityId).override?.kind === "boost") return;
      if (canApply && !c.busy) void this.applyAction(host, c, page, minutes, offset);
    }}>
      <div class="dialog-fields" @scroll=${this.positionOpenDialogChoice}>
      ${summary ? html`<p class="form-summary">${summary}</p>` : nothing}
      ${boost ? html`<div class="field"><span class="field-label">${host._t("everydayBoostType")}</span>
        ${this.renderChoicePicker<BoostKind>({
          id: "boost-type", label: host._t("everydayBoostType"), value: this.boostKind, disabled: c.busy,
          choices: [
            { value: "fixed", label: host._t("everydayBoostFixed") },
            { value: "relative", label: host._t("everydayBoostRelative") },
          ],
          choose: kind => { this.boostKind = kind; },
        })}
      </div>
      ${relative ? html`<div class="field">
        <label class="field-label" for="boost-offset">${host._t("everydayBoostOffset")}</label>
        <div class="boost-offset">
          <input id="boost-offset" type="text" placeholder="+2 / −2" .value=${live(this.boostOffset)}
            aria-describedby="boost-offset-help" ?disabled=${c.busy}
            @input=${(event: Event) => { this.boostOffset = (event.currentTarget as HTMLInputElement).value; }}>
          <span>${c.hass?.config?.unit_system?.temperature ?? host._temperatureUnit(c.entityId)}</span>
        </div>
        <small class=${boostError && (!hasReference || this.boostOffset.trim()) ? "field-error" : "field-help"}
          id="boost-offset-help">${!hasReference || (boostError && this.boostOffset.trim())
            ? boostError : host._t("everydayBoostOffsetHelp")}</small>
      </div>` : html`<div class="field">
        <span class="field-label">${host._t("targetTemperature")}</span>
        ${formats && (formats.formats.length > 1 || formats.uncertain) ? this.renderChoicePicker({
          id: "boost-target", label: host._t("boostTarget"), value: boost.targetKind, disabled: c.busy,
          choices: [
            { value: "single", label: host._t("externalCapability_target_scalar") },
            { value: "range", label: host._t("externalCapability_target_range") },
          ],
          choose: kind => {
            host._updateClimateCardBoostOption("targetKind", kind);
            this.requestUpdate();
          },
        }) : nothing}
        ${boost.targetKind === "range" ? html`<div class="boost-range">
          ${this.renderBoostTemperature(host, c, "low", boost.low, minimum, maximum, step)}
          ${this.renderBoostTemperature(host, c, "high", boost.high, minimum, maximum, step)}
        </div>` : this.renderBoostTemperature(host, c, "target", boost.target, minimum, maximum, step)}
        ${boostError ? html`<small class="field-error" role="status">${boostError}</small>` : nothing}
      </div>`}
      <div class="field"><span class="field-label">${host._t("mode")}</span>
        ${singleBoostMode ? html`<span class="boost-mode">
          <ha-icon class="choice-icon" data-value=${singleBoostMode} icon=${climateCardModeIcon(singleBoostMode)} aria-hidden="true"></ha-icon>
          <span>${host._modeLabel(singleBoostMode)}</span>
        </span>` : this.renderModePicker(host, selectedBoostMode, c.restrictedModes ? c.boostModes : ["", ...c.boostModes], mode => {
          host._updateClimateCardBoostOption("hvacMode", mode);
          this.requestUpdate();
        }, { inDialog: true, disabled: c.busy })}
      </div>` : nothing}
      ${pause ? html`<div class="field"><span class="field-label">${host._t("profilePauseAction")}</span>
        ${c.pauseCanTurnOff ? this.renderChoicePicker({
          id: "pause-action", label: host._t("profilePauseAction"), value: pause.action, disabled: c.busy,
          choices: [
            { value: "none", label: host._t("profilePauseKeep") },
            { value: "turn_off", label: host._t("profilePauseTurnOff") },
          ],
          choose: action => {
            host._updateClimateCardPause("action", action);
            this.requestUpdate();
          },
        }) : html`<span>${host._t("profilePauseKeep")}</span>`}
      </div>` : nothing}
      ${showDuration ? this.renderDuration(host, c, indefinite, timeError, page === "boost") : nothing}
      ${pause ? html`<label class="indefinite"><input type="checkbox" .checked=${indefinite} ?disabled=${c.busy}
          @change=${(event: Event) => {
            host._updateClimateCardPause("indefinite", (event.currentTarget as HTMLInputElement).checked);
            this.requestUpdate();
          }}>
        ${host._t("pauseIndefinite")}
      </label>` : nothing}
      ${page === "pause" && pause && c.override?.kind === "boost"
        ? html`<p class="form-summary">${host._t("everydayBoostPauseNotice")}</p>` : nothing}
      ${showDuration && (end || indefinite) ? html`<p class="end-preview" role="status">
        <ha-icon icon="mdi:calendar-clock" aria-hidden="true"></ha-icon>
        ${end ? host._t(this.boostFromModePicker ? "everydayTemporaryModeUntil" : "everydayAppliesUntil", {
          time: this.dateTime(host, end),
        }) : host._t("overviewZoneUntilResumed")}
      </p>` : nothing}
      ${this.formError ? html`<p class="field-error" role="alert">${this.formError}</p>` : nothing}
      </div>
      ${page !== "boost" || canCancelBoost || showApply ? html`<footer class="form-actions">
        ${page !== "boost" ? html`<button type="button" ?disabled=${c.busy} @click=${this.back}>${host._t("cancel")}</button>` : nothing}
        ${canCancelBoost ? html`<button type="button" class="stop" ?disabled=${c.busy}
          @click=${() => void this.runAction(host, () => host._runClimateCardService("cancel-boost", c.entityId))}>${host._t("cancelBoost")}</button>` : nothing}
        ${showApply ? html`<button type="submit" class="apply" ?disabled=${!canApply || c.busy}>${host._t(label)}</button>` : nothing}
      </footer>` : nothing}
    </form>`;
  }

  private renderBoostTemperature(host: VelairViewHost, c: EverydayContext, field: "target" | "low" | "high",
    value: number | string | undefined, minimum: number, maximum: number, step: number) {
    const name = host._t(field === "low" ? "climateCardLowerTarget" : field === "high" ? "climateCardUpperTarget" : "targetTemperature");
    const text = String(value ?? "");
    const update = (next: string) => {
      host._updateClimateCardBoost(field, next);
      this.requestUpdate();
    };
    const button = (direction: -1 | 1) => {
      const next = stepTemperatureInput(text, direction, minimum, maximum, step);
      return html`<button type="button" aria-label=${host._t(direction > 0 ? "climateCardIncreaseTarget" : "climateCardDecreaseTarget")}
        ?disabled=${c.busy || next === undefined} @click=${() => {
          if (next !== undefined) update(this.number(host, parseTemperatureInput(next), 12));
        }}>${direction > 0 ? "+" : "−"}</button>`;
    };
    return html`<div class="boost-temperature">
      ${button(-1)}
      <span class="boost-value">
        ${field !== "target" ? html`<small>${host._t(field === "low" ? "minimumShort" : "maximumShort")}</small>` : nothing}
        <label><input type="text" inputmode="decimal" aria-label=${name} .value=${live(text)} ?disabled=${c.busy}
          @input=${(event: Event) => update((event.currentTarget as HTMLInputElement).value)}><span>${host._temperatureUnit(c.entityId)}</span></label>
      </span>
      ${button(1)}
    </div>`;
  }

  private renderDuration(host: VelairViewHost, c: EverydayContext, inactive: boolean, invalid: boolean, isBoost: boolean) {
    const hoursShort = host._t("everydayDurationHoursShort");
    const minutesShort = host._t("everydayDurationMinutesShort");
    const disabled = c.busy || inactive;
    return html`<div class="field">
      <label class="field-label" for="duration-amount">${host._t("everydayDurationAmount")}</label>
      <div class="duration">
        <input id="duration-amount" type="text" .value=${live(this.durationAmount)}
          inputmode=${this.durationUnit === "hours" ? "decimal" : "numeric"} ?disabled=${disabled}
          @focus=${isBoost ? this.selectDurationText : nothing} @click=${isBoost ? this.selectDurationOnClick : nothing}
          aria-invalid=${String(invalid)} @input=${(event: Event) => { this.durationAmount = (event.currentTarget as HTMLInputElement).value; }}>
        ${this.renderChoicePicker<EverydayDurationUnit>({
          id: "duration-unit", label: host._t("everydayDurationUnit"), value: this.durationUnit, disabled,
          choices: [
            { value: "hours", label: `${hoursShort} · ${host._t("everydayDurationHours")}`, shortLabel: hoursShort },
            { value: "minutes", label: `${minutesShort} · ${host._t("everydayDurationMinutes")}`, shortLabel: minutesShort },
          ],
          choose: next => {
            const minutes = everydayDurationMinutes(this.durationAmount, this.durationUnit);
            if (minutes !== undefined) this.durationAmount = everydayDurationValue(minutes, next, host._language());
            this.durationUnit = next;
          },
        })}
      </div>
      ${invalid ? html`<small class="field-error" role="status">${host._t("everydayDurationInvalid")}</small>` : nothing}
    </div>`;
  }

  private canApplyBoostMode(c: EverydayContext, mode: string | undefined): boolean {
    // An implicit Boost mode can turn an off thermostat on in its first supported mode.
    return c.canBoost && (mode ? c.boostModes.includes(mode) : !c.restrictedModes);
  }

  private applyAction(host: VelairViewHost, c: EverydayContext, page: Action, minutes?: number, offset?: number) {
    const id = c.entityId;
    if (page === "boost" && minutes !== undefined) {
      const boost = host._climateCardBoost;
      if (!boost || !this.canApplyBoostMode(this.context(host, id), boost.hvacMode)) return;
      host._updateClimateCardBoost("durationMinutes", String(minutes));
      return this.runAction(host, () => host._runClimateCardService("boost", id, { temperatureOffset: offset }));
    }
    if (page === "pause") {
      if (!c.localPause && !this.context(host, id).pauseCanTurnOff) host._updateClimateCardPause("action", "none");
      if (minutes !== undefined && !c.localPause) host._updateClimateCardPause("durationMinutes", String(minutes));
      return this.runAction(host, () => host._runClimateCardService(c.localPause ? "resume" : "pause", id,
        { pauseId: EVERYDAY_CLIMATE_PAUSE_ID }));
    }
    if (page === "manual") {
      return this.runAction(host, async () => {
        if (c.owner === "manual") await host._resumeAutomaticControl(id);
        else {
          if (this.turnOff && !this.context(host, id).modes.includes("off")) return;
          await host._enterManualAdjustment(id);
          if (this.turnOff && !host._error && this.context(host, id).modes.includes("off")) await host._setClimateCardHvacMode(id, "off");
        }
      });
    }
  }

  private async runAction(host: VelairViewHost, invoke: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.formError = undefined;
    const id = this.dialogEntityId;
    try {
      await invoke();
      if (id !== this.dialogEntityId || !this.dialog) return;
      if (host._error) this.formError = host._error;
      else this.closeDialog();
    } catch (error) {
      if (id === this.dialogEntityId && this.dialog) this.formError = error instanceof Error ? error.message : host._t("climateCardActionFailed");
    } finally {
      this.busy = false;
      if (this.formError) {
        void this.updateComplete.then(() => {
          this.renderRoot.querySelector<HTMLElement>('.dialog-fields [role="alert"]')?.scrollIntoView?.({ block: "nearest" });
        });
      }
    }
  }

  private number(host: VelairViewHost, value: number, maximumFractionDigits = 2): string {
    return new Intl.NumberFormat(dateLocale(host._language()), { maximumFractionDigits, useGrouping: false }).format(value);
  }

  private temperature(host: VelairViewHost, value: number, entityId: string): string {
    return `${this.number(host, value)} ${host._temperatureUnit(entityId)}`;
  }

  private eventTime(host: VelairViewHost, time: string): string {
    const date = new Date(time);
    if (!Number.isFinite(date.getTime())) return "";
    const now = this.now ?? host._currentTimelineNow();
    const timezone = (this.hass ?? host.hass)?.config?.time_zone;
    try {
      const calendar = new Intl.DateTimeFormat(host._language(), { timeZone: timezone });
      return calendar.format(date) === calendar.format(now) ? this.clockTime(host, time) : this.dateTime(host, time);
    } catch { return this.dateTime(host, time); }
  }

  private dateTime(host: VelairViewHost, time: string): string {
    const hass = this.hass ?? host.hass;
    return formatDateTime(time, dateLocale(host._language()), hass?.locale?.time_format, hass?.config?.time_zone);
  }

  private clockTime(host: VelairViewHost, time: string): string {
    const date = new Date(time);
    if (!Number.isFinite(date.getTime())) return "";
    const zone = (this.hass ?? host.hass)?.config?.time_zone;
    return host._formatScheduleTime(timelineNowMarker(date, zone).label);
  }
}

type EverydayContext = ReturnType<VelairEverydayClimate["context"]>;
