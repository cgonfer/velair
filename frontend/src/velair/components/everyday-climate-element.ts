import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { eventOptions, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { EVERYDAY_CLIMATE_PAUSE_ID, VELAIR_LOADING_ICON_URL } from "../constants";
import { CONTINUOUS_DRAG_THRESHOLD, EverydayThermostatMotion } from "../controllers/everyday-thermostat-motion";
import { EverydayBoostMotion } from "../controllers/everyday-boost-motion";
import { EverydayThermostatScroll } from "../controllers/everyday-thermostat-scroll";
import { EverydayThermostatSwipe } from "../controllers/everyday-thermostat-swipe";
import {
  activeQuickBoost, QUICK_BOOST_CONFIRM_MS, QuickBoostSession, QuickBoostInactivity,
  quickBoostChanged, quickBoostTiming, type QuickBoostDraft, type QuickBoostTiming,
} from "../controllers/everyday-quick-boost";
import { horizontalDragClickGuard, moveHorizontalDrag } from "../controllers/horizontal-drag-scroll";
import { asOverviewDataHost, overviewEffectiveNextEvents, todayWeekday } from "../controllers/overview-data";
import { climateCardAction, climateCardModeIcon, climateCardOwner, climateCardWindows, comfortAccent } from "../domain/climate-card";
import { climateCardBoostTemperatureError } from "../domain/climate-card-boost";
import { CLIMATE_CARD_PAUSE_ACTIONS, everydayClimateConfiguredActions } from "../domain/climate-card-actions";
import { validClimateCardActionColor, validClimateCardActionIcon } from "../domain/climate-card-menu";
import { climateIsRangeOnly } from "../domain/climate";
import {
  climateCardControlState, climateCardKeepsAutomatic, climateCardNativeTargetState, climateCardPublishedHvacModes, climateCardPublishedTemperatureGrid,
  climateCardRuntimeBlocksThermostat, climateCardTarget, climateCardTargetPayload, type ClimateCardTarget,
  type ClimateCardTargetField,
} from "../domain/climate-card-controls";
import { effectiveClimateSchedule } from "../domain/climate-profiles";
import { activePauseBehaviorKey } from "../domain/overrides";
import { controlUnitId, controlUnitState, controlUnitZone } from "../domain/control-units";
import {
  everydayDurationMinutes, everydayDurationValue, everydayExcludedHvacModes, everydayHasModeRestrictions,
  everydayControlLevel, everydayHumidityReading, everydayRunningMode, everydayQuickBoostDuration, everydayQuickBoostInitialMinutes, everydayQuickBoostMinutes,
  everydayQuickBoostSettings, quickBoostDelaySeconds, quickBoostFirstStop, everydayTemperatureButtons, everydayThermostatLayout, everydayThermostatName,
  everydayWindowEntities, everydayWindowIndicatorsEnabled, DEFAULT_QUICK_BOOST_CLOSE_SECONDS,
  type EverydayDurationUnit, type EverydayQuickBoostDuration,
} from "../domain/everyday-climate";
import { everydayInformationRows, everydayModeDisplay, informationItemEnabled, savedInformationRows } from "../domain/everyday-information";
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
import { selectDurationText } from "../views/quick-boost-duration";
import { renderQuickBoostSlider } from "../views/quick-boost-slider";
import { WINDOW_ICON_PATHS } from "../views/everyday-window-icons";
import { everydayMinHeight, renderThermostatStatus } from "../views/everyday-availability";
import {
  dismissDisconnectedInlineHelp, dismissInlineHelpWithin, inlineHelpAnchorHandlers, renderInlineHelpTooltip, showInlineHelp,
} from "../views/inline-help";
import { renderOverviewTimelineTrack } from "../views/overview-view";

type Action = "manual" | "boost" | "pause";
type TemperatureStep = { field: ClimateCardTargetField; direction: -1 | 1 };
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
  @state() private waitingForThermostats = true;
  private thermostatWaitTimer?: number;
  @state() private thermostatPreview?: string;
  @state() private dialog?: Action;
  private readonly boostSessions = new Map<string, QuickBoostSession>();

  private get boostSession() {
    const id = this.entityId;
    return id ? this.boostSessions.get(id) : undefined;
  }

  private get quickBoost() { return this.boostSession?.draft; }
  private get quickBoostFolded() { return !!this.boostSession?.folded; }

  private set quickBoostFolded(folded: boolean) {
    const session = this.boostSession;
    if (!session || session.folded === folded) return;
    session.folded = folded;
    this.requestUpdate();
  }

  private editQuickBoost(draft: QuickBoostDraft) {
    const session = this.boostSessions.get(draft.entityId);
    if (session?.sending) return;
    if (session) session.edit(draft);
    else this.boostSessions.set(draft.entityId, new QuickBoostSession(draft, () => this.sendDueBoost()));
    this.requestUpdate();
  }
  private readonly boostInactivity = new QuickBoostInactivity(() => {
    if (this.canFoldOnIdle()) this.closeQuickBoost();
  }, () => {
    if (!this.quickBoost) return;
    if (!this.quickBoost.automatic && everydayQuickBoostMinutes(this.quickBoost.duration)) return;
    if (this.boostInactivity.interacting && this.quickBoost.applied) this.editQuickBoost({ ...this.quickBoost, applied: false });
    this.requestUpdate();
  });
  private readonly boostMotion = new EverydayBoostMotion();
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
  private quickBoostResize?: ResizeObserver;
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
    const states = (this.hass ?? this.host?.hass)?.states;
    if (this.waitingForThermostats && this.entityIds.length && this.isConnected) {
      if (this.entityIds.some(id => climateCardAction(states?.[id]) !== "unavailable")) {
        this.finishThermostatWait();
      } else {
        this.thermostatWaitTimer ??= window.setTimeout(() => this.finishThermostatWait(), 8_000);
      }
    }
    if (this.dialog && (!this.dialogEntityId || this.dialogEntityId !== this.entityId
      || climateCardAction(states?.[this.dialogEntityId]) === "unavailable")) this.closeDialog();
    if (this.dialog && this.dialogEntityId && this.host) {
      const c = this.context(this.host, this.dialogEntityId, "validate");
      const stalePause = this.dialog === "pause" && !this.busy
        && (this.host._climateCardPause ? !c.canPause || c.localPause : !c.localPause);
      if (c.readOnly || stalePause || (c.level === "temperature" && (this.dialog === "pause"
        || this.dialog === "manual" && (!c.canResumeManual || this.turnOff)
        || this.dialog === "boost" && this.host._climateCardBoost?.hvacMode !== c.mode))) this.closeDialog();
    }
    for (const session of this.boostSessions.values()) {
      if (!session.sending && !this.quickBoostHost(session.draft)) this.removeQuickBoost(session);
    }
    if (this.quickBoost && !this.expandableBoost && !this.quickBoost.automatic) this.quickBoostFolded = false;
    const previousIds = changed.get("entityIds");
    if (changed.has("thermostatTransition") || previousIds && (
      previousIds.length !== this.entityIds.length || previousIds.some((id, index) => id !== this.entityIds[index])
    )) {
      this.thermostatSwipe.reset();
      this.clearThermostatMotion();
    }
  }

  private finishThermostatWait() {
    window.clearTimeout(this.thermostatWaitTimer);
    this.thermostatWaitTimer = undefined;
    this.waitingForThermostats = false;
  }

  protected updated() {
    dismissDisconnectedInlineHelp();
    this.syncChoiceDismissal();
    this.syncThermostatScroll();
    this.playThermostatTransition();
    this.syncQuickBoostHeight();
    this.boostMotion.afterRender();
    this.syncQuickBoostPanel();
  }

  connectedCallback() {
    super.connectedCallback();
    this.thermostatReducedMotion = this.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.thermostatReducedMotion?.addEventListener?.("change", this.onThermostatMotionPreference);
    if (this.hasUpdated) {
      this.syncThermostatScroll();
      if (this.waitingForThermostats) this.requestUpdate();
    }
  }

  disconnectedCallback() {
    window.clearTimeout(this.thermostatWaitTimer);
    this.thermostatWaitTimer = undefined;
    if (this.dialog) this.closeDialog();
    this.releaseQuickBoostView();
    for (const session of this.boostSessions.values()) session.dispose();
    this.boostSessions.clear();
    this.thermostatScroll.disconnect();
    this.thermostatSwipe.reset();
    this.thermostatReducedMotion?.removeEventListener?.("change", this.onThermostatMotionPreference);
    this.thermostatReducedMotion = undefined;
    this.boostMotion.stop();
    this.clearThermostatMotion();
    dismissInlineHelpWithin(this);
    this.ownerDocument.removeEventListener("pointerdown", this.dismissChoicesOutside, true);
    super.disconnectedCallback();
  }

  private syncThermostatScroll() {
    if (!this.isConnected) return;
    const navigation = this.renderRoot.querySelector<HTMLElement>('.thermostat-navigation[data-layout="scroll"]');
    this.thermostatScroll.update(navigation, this.entityId, !!this.thermostatChange && !this.thermostatChange.returning);
  }

  private syncQuickBoostHeight() {
    if (!this.isConnected || !this.quickBoost || this.expandableBoost || this.quickBoostResize) return;
    const content = this.renderRoot.querySelector<HTMLElement>(".content");
    const viewport = content?.querySelector<HTMLElement>(".thermostat-viewport");
    const thermostat = viewport?.querySelector<HTMLElement>(".thermostat");
    const form = thermostat?.querySelector<HTMLElement>(".quick-boost");
    const target = thermostat?.querySelector<HTMLElement>(".target-surface");
    const header = content?.querySelector<HTMLElement>(".identity");
    if (!content || !viewport || !thermostat || !form || !target || !header) return;

    const fit = () => {
      // The form overlays the normal layout. Extend the card only if its bottom needs the space.
      const bottom = viewport.offsetTop + thermostat.offsetTop + form.offsetTop + form.offsetHeight;
      content.style.setProperty("--quick-boost-height", `${bottom}px`);
    };
    fit();
    if (typeof ResizeObserver !== "undefined") {
      this.quickBoostResize = new ResizeObserver(fit);
      for (const element of [header, viewport, target, form]) this.quickBoostResize.observe(element, { box: "border-box" });
    }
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

  private context(host: VelairViewHost, entityId: string, purpose: "display" | "preview" | "validate" = "display") {
    const data = purpose === "validate" ? host._data ?? this.data : this.data ?? host._data;
    const hass = purpose === "validate" ? host.hass ?? this.hass : this.hass ?? host.hass;
    const unit = controlUnitId(data, entityId);
    const zone = controlUnitZone(data, entityId);
    const runtime = data?.zone_runtime?.[unit];
    const state = hass?.states?.[entityId];
    const device = climateCardControlState(data, hass, entityId);
    const publishedModes = climateCardPublishedHvacModes(controlUnitState(data, hass, unit) ?? state);
    const level = everydayControlLevel(host._config);
    const modeChanges = level === "change";
    const excludedModes = everydayExcludedHvacModes(host._config, unit);
    const modes = modeChanges ? publishedModes.filter(mode => !excludedModes.includes(mode)) : [];
    const restrictedModes = !modeChanges || excludedModes.length > 0;
    const pauseCanTurnOff = modeChanges && !excludedModes.includes("off");
    const mode = state?.state ?? "unknown";
    const temperatureLocked = level === "temperature" && !everydayRunningMode(data, hass, entityId);
    const readOnly = level === "view" || temperatureLocked;
    const action = climateCardAction(state);
    const owner = data ? climateCardOwner(data, entityId) : "automatic";
    const available = action !== "unavailable";
    const blocked = climateCardRuntimeBlocksThermostat(owner, runtime);
    const override: Override | undefined = runtime?.state === "boost" ? { kind: "boost", until: runtime.until }
      : runtime?.state === "paused" && blocked ? { kind: "pause", until: runtime.pause_ends_at === undefined ? runtime.until : runtime.pause_ends_at }
        : owner === "manual" ? { kind: "manual", until: runtime?.manual_control?.until } : undefined;
    const busy = this.busy || Boolean(this.boostSessions.get(entityId)?.sending
      || host._climateCardServiceAction || host._climateCardThermostatAction || host._manualControlActions[entityId]
      || host._manualControlActions[unit]);
    // An in-flight command temporarily disables controls but does not revoke a pending edit.
    const editable = !readOnly && owner !== "external" && available && (!busy || purpose === "validate");
    const grid = climateCardPublishedTemperatureGrid(device, host._temperatureUnit(entityId), host._entityTemperatureStep(entityId));
    const boostModes = level === "temperature" && !temperatureLocked
      ? [mode] : modes.filter(candidate => candidate !== "off");
    const localPause = runtime?.pause_ids?.includes(EVERYDAY_CLIMATE_PAUSE_ID) === true;
    const canControl = editable && !blocked;
    const canEnterManual = canControl && owner === "automatic" && runtime?.manual_adjustment_allowed === true;
    const canResumeManual = editable && owner === "manual" && runtime?.manual_adjustment_unavailable_reason !== "temperature_migration";
    const canBoost = editable && owner === "automatic" && (!blocked || runtime?.state === "boost") && Boolean(grid && boostModes.length);
    const canPause = level !== "temperature" && editable && owner === "automatic" && runtime?.state !== "stopped" && (runtime?.state !== "paused" || localPause);
    const helpPrefix = purpose === "preview" ? "preview-" : "";
    return { data, hass, entityId, unit, zone, runtime, state, device, modes, mode, action, owner, available, override, busy, blocked, helpPrefix,
      level, readOnly, temperatureLocked, grid, boostModes, restrictedModes, localPause, pauseCanTurnOff,
      canControl, canEnterManual, canResumeManual, canBoost, canPause };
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
    const preview = this.thermostatPreview ? this.context(host, this.thermostatPreview, "preview") : undefined;
    const quickBoost = !this.quickBoostFolded && this.quickBoost?.entityId === entityId ? this.quickBoost : undefined;
    const overlay = Boolean(quickBoost && !this.expandableBoost);
    this.boostMotion.beforeRender(this.renderRoot, entityId,
      quickBoost ? "open" : this.quickBoostFolded ? "pending" : c.override?.kind ?? "idle",
      !c.available || !!this.thermostatReducedMotion?.matches);
    return html`
      <section class="everyday" data-halo=${halo} data-override=${c.override?.kind ?? ""}
        ?data-boost-cooling=${boostCooling}
        ?data-preparing=${c.runtime?.state === "preconditioning"} aria-label=${name}>
        <div class="content" ?inert=${Boolean(this.dialog)} ?data-quick-boost=${overlay}
          ?data-offline=${!c.available} style=${!c.available ? everydayMinHeight(host) : nothing}
          ?data-thermostat-swipe=${this.entityIds.length > 1}
          @pointerdown=${this.startThermostatSwipe}
          @pointermove=${this.moveThermostatSwipe}
          @pointerup=${this.finishThermostatSwipe}
          @pointercancel=${(event: PointerEvent) => this.thermostatSwipe.cancel(event)}
          @keydown=${this.quickBoostKeydown}
          @lostpointercapture=${(event: PointerEvent) => {
            if (event.target === event.currentTarget) this.thermostatSwipe.cancel(event);
          }}
          @click=${this.thermostatSwipe.guardClick}>
          <header class="identity" ?hidden=${this.entityIds.length === 1 && config.everyday_show_name === false}>
            ${this.entityIds.length > 1 ? this.renderThermostatSelector(host, c.hass, entityId, nameFor) : html`<h2>${name}</h2>`}
          </header>
          <div class="thermostat-viewport">
            <div class="thermostat">${this.renderThermostatBody(host, c, motion, quickBoost)}</div>
            ${preview ? html`<div class="thermostat thermostat-preview" inert aria-hidden="true"
              data-halo=${this.haloDirection(preview.state)} data-override=${preview.override?.kind ?? ""}
              ?data-preparing=${preview.runtime?.state === "preconditioning"}>${this.renderThermostatBody(host, preview)}</div>` : nothing}
          </div>
          ${!this.waitingForThermostats && c.owner !== "external" && config.everyday_show_timeline !== false ? this.renderTimeline(host, c, overlay) : nothing}
          ${!this.waitingForThermostats && c.owner !== "external" && config.everyday_show_next_event !== false ? this.renderNext(host, c, overlay) : nothing}
          ${this.waitingForThermostats ? nothing : this.renderWatermark(host, overlay)}
        </div>
        ${this.dialog ? this.renderDialog(host, c, name) : nothing}
      </section>
    `;
  }

  private renderThermostatBody(host: VelairViewHost, c: EverydayContext, motion?: "heat" | "cool", quickBoost?: QuickBoostDraft) {
    if (!c.available) return renderThermostatStatus(host, this.waitingForThermostats, this.entityIds.length === 1);
    const commands = this.renderCommands(host, c);
    const display = everydayModeDisplay(host._config);
    const besideControls = display === "controls";
    const status = display === "hidden" && c.mode === "off" ? host._modeLabel("off") : undefined;
    const notice = [status, c.owner === "external" && host._t("climateCardExternalControl")].filter(Boolean).join(" · ");
    return html`
      ${this.renderTarget(host, c, motion, quickBoost ?? (this.quickBoostFolded && this.quickBoost?.automatic && !c.helpPrefix ? this.quickBoost : undefined))}
      ${(this.expandableBoost || this.quickBoostFolded) && !c.helpPrefix ? this.renderQuickBoostPanel(host, c, quickBoost)
        : quickBoost ? this.renderQuickBoost(host, c, quickBoost) : nothing}
      <div class="thermostat-details" ?inert=${Boolean(quickBoost && !this.expandableBoost)}>
        <div class="thermostat-information">${this.renderInformation(host, c)}</div>
        ${!besideControls && notice ? html`<small class="thermostat-notice">${notice}</small>` : nothing}
        ${besideControls || commands !== nothing ? html`
          <div class="thermostat-controls" ?data-has-commands=${commands !== nothing} ?data-commands-only=${!besideControls}>
            ${besideControls ? this.renderMode(host, c) : nothing}
            ${besideControls && commands !== nothing ? html`<span class="controls-divider" aria-hidden="true"></span>` : nothing}
            ${commands}
          </div>` : nothing}
      </div>`;
  }

  private renderWatermark(host: VelairViewHost, obscured: boolean) {
    const logo = html`<span class="velair-watermark" aria-hidden="true" ?inert=${obscured}
      style=${`--watermark-image: url(${VELAIR_LOADING_ICON_URL})`}></span>`;
    if (host._config.everyday_logo_opens_panel !== true) return logo;
    const label = host._t("climateCardOpenVelair");
    return html`<button class="velair-panel-shortcut" type="button" ?inert=${obscured} aria-label=${label} title=${label}
      @click=${() => host._navigateToVelair()}>${logo}</button>`;
  }

  private renderThermostatSelector(host: VelairViewHost, hass: HomeAssistant | undefined, selected: string, nameFor: (id: string) => string) {
    const layout = everydayThermostatLayout(host._config);
    const scrolls = layout === "scroll";
    const showActivity = host._config.everyday_show_thermostat_activity === true;
    return html`<nav class="thermostat-navigation" data-layout=${layout} ?data-show-activity=${showActivity}
      ?data-animate-selection=${this.thermostatTransition !== "instant"}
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
        <div class="thermostat-names">${repeat(this.entityIds, id => id, id => {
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
        })}</div>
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
    if (this.quickBoost && !quickBoostChanged(this.quickBoost) && !this.boostSession?.sending) this.closeQuickBoost();
    else this.releaseQuickBoostView();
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
    this.thermostatScroll.stopMotion();
    this.thermostatChange = undefined;
    this.thermostatDrag = undefined;
    this.thermostatPreview = undefined;
  }

  private readonly onThermostatMotionPreference = (event: MediaQueryListEvent) => {
    if (event.matches) {
      this.clearThermostatMotion();
      this.boostMotion.stop();
    }
  };

  private startThermostatSwipe(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null;
    const enabled = this.entityIds.length > 1 && !this.dialog && !this.pointerDownWithOpenChoice.has(event)
      && !this.renderRoot.querySelector(".choice-picker[open]")
      && target !== null && !target.closest(
        ".thermostat-navigation, .quick-boost, .choice-options, .inline-help-tooltip, .overview-timeline-tap-detail",
      );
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
      if (policyLocked || c.temperatureLocked) {
        const id = `${c.helpPrefix}${policyLocked ? "keep-automatic" : "temperature-locked"}-${field}-${direction > 0 ? "increase" : "decrease"}`;
        const triggerId = `${id}-trigger`;
        const help = c.temperatureLocked
          ? host._t(c.mode === "off" ? "everydayTemperatureOffHelp" : "everydayTemperatureGroupHelp")
          : host._t("everydayKeepAutomaticSetpointHelp", {
            policy: policyLabel,
            settings: host._t("settings"),
            thermostat: host._friendlyEntityName(c.unit),
            externalAdjustments: host._t("externalChangePolicy"),
            examplePolicy: host._t("externalChangeUntilNextBlock"),
          });
        return html`<span class="step-help">
          <button type="button" class="step" data-policy-lock id=${triggerId}
            aria-disabled=${c.temperatureLocked ? "true" : nothing}
            aria-label=${policyLocked ? `${actionLabel} · ${policyLabel}` : actionLabel} aria-controls=${id} aria-describedby=${id} aria-expanded="false"
            @focus=${inlineHelpAnchorHandlers.focus} @focusout=${inlineHelpAnchorHandlers.focusout}
            @pointerenter=${inlineHelpAnchorHandlers.pointerenter} @pointerleave=${inlineHelpAnchorHandlers.pointerleave}
            @pointercancel=${inlineHelpAnchorHandlers.pointercancel} @click=${inlineHelpAnchorHandlers.click}
            @keydown=${inlineHelpAnchorHandlers.keydown}>${symbol}</button>
          ${renderInlineHelpTooltip(id, undefined, help)}
        </span>`;
      }
      const proposal = this.quickBoost?.entityId === c.entityId ? this.quickBoost.target
        : boostShortcut && c.override?.kind === "boost" ? this.targetForDisplay(c) : undefined;
      const target = value !== undefined && (editable || boostShortcut)
        ? this.steppedTarget(host, c, { field, direction }, proposal) : undefined;
      return html`<button type="button" class="step" aria-label=${boostShortcut
        ? host._t(this.automaticBoost ? "quickBoostAutoStep" : "everydayStepPreparesBoost", { action: actionLabel }) : actionLabel}
        aria-haspopup=${boostShortcut && !opensQuickBoost ? "dialog" : nothing}
        aria-expanded=${opensQuickBoost ? String(Boolean(quickBoost && !this.quickBoostFolded)) : nothing}
        aria-controls=${opensQuickBoost && (this.expandableBoost || this.quickBoostFolded) ? "quick-boost-panel" : quickBoost ? "quick-boost" : nothing}
        ?disabled=${!target} @click=${(event: MouseEvent) => {
          if (!target) return;
          const source = event.currentTarget as HTMLElement;
          if (opensQuickBoost) this.adjustQuickBoost(source, { field, direction });
          else if (boostShortcut) this.openDialog("boost", source, { step: { field, direction } });
          else void host._adjustClimateCardTarget(c.entityId, field, direction, true);
        }}>${symbol}</button>`;
    };
    const reading = html`${field !== "temperature" ? html`<small>${host._t(field === "target_temp_low" ? "minimumShort" : "maximumShort")}</small>` : nothing}
      <strong>${value === undefined ? "—" : html`${this.number(host, value)}<span>${host._temperatureUnit(c.entityId)}</span>`}</strong>`;
    return html`<div class="target-stepper" role="group" aria-label=${label}>
      ${step(-1)}
      ${(this.expandableBoost && (opensQuickBoost || quickBoost)) || quickBoost?.automatic ? html`
        <button type="button" class="setpoint" aria-live="polite" aria-controls=${this.expandableBoost || this.quickBoostFolded ? "quick-boost-panel" : "quick-boost"}
          aria-expanded=${String(Boolean(quickBoost && !this.quickBoostFolded))} ?disabled=${c.busy}
          @click=${(event: MouseEvent) => this.toggleQuickBoost(event.currentTarget as HTMLElement)}>
          <span class="sr-only">${host._t("quickBoostToggle", { target: label })}</span>${reading}
        </button>` : html`<div class="setpoint" aria-live="polite">${reading}</div>`}
      ${step(1)}
    </div>`;
  }

  private usesBoostFromStep(host: VelairViewHost, c: EverydayContext): boolean {
    return (c.owner === "automatic" && everydayTemperatureButtons(host._config) !== "policy") || !!this.editableManualStart(c);
  }

  private get offersInfinity(): boolean {
    if (!this.host || everydayTemperatureButtons(this.host._config) !== "quick-boost") return false;
    const mode = everydayQuickBoostSettings(this.host._config).duration_mode;
    return mode === "timed-or-indefinite" || mode === "indefinite";
  }

  private editableManualStart(c: EverydayContext): string | undefined {
    const manual = c.runtime?.manual_control;
    if (this.offersInfinity && c.owner === "manual" && !c.blocked && manual?.active && manual.source === "explicit"
      && manual.policy === "until_resumed" && !manual.until && manual.started_at && Number.isFinite(Date.parse(manual.started_at))) {
      return manual.started_at;
    }
    return undefined;
  }

  private canHold(c: EverydayContext) {
    return this.offersInfinity && (c.runtime?.manual_adjustment_allowed === true || !!this.editableManualStart(c));
  }

  private canStartBoostFromStep(c: EverydayContext, field: ClimateCardTargetField): boolean {
    const canAdjust = c.canBoost && (!c.override || ((this.automaticBoost || this.offersInfinity) && !!this.editableBoost(c)))
      || (c.canResumeManual && !!this.editableManualStart(c) && !!c.grid);
    return canAdjust && c.boostModes.includes(c.mode)
      && targetFormatsForEntity(c.data, c.entityId, c.device, c.mode).formats.includes(field === "temperature" ? "single" : "range");
  }

  private get automaticBoost(): boolean {
    const config = this.host?._config;
    return !!config && everydayTemperatureButtons(config) === "quick-boost"
      && config.everyday_quick_boost?.apply_mode === "automatic";
  }

  private editableBoost(c: EverydayContext) {
    if (c.override?.kind !== "boost") return;
    const stored = c.data?.active_overrides?.[c.unit];
    // The equipment may still report its previous mode while delivery is in flight.
    const requestedMode = stored?.hvac_mode ?? c.runtime?.target_hvac_mode;
    if (requestedMode && requestedMode !== c.mode) return;
    return activeQuickBoost(stored, Date.now());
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
    if (!host || !this.entityIds.includes(draft.entityId) || everydayTemperatureButtons(host._config) !== "quick-boost") return undefined;
    const c = this.context(host, draft.entityId, "validate");
    // A pending change belongs to the original devices, even if the room is regrouped.
    const members = c.data?.room_groups?.[c.unit]?.members ?? [c.entityId];
    if (c.unit !== draft.unit || members.length !== draft.members.length
      || !members.every(id => draft.members.includes(id))) return;
    if (draft.automatic !== this.automaticBoost || this.editableBoost(c)?.startedAt !== draft.active?.startedAt) return;
    if (draft.manualStart !== this.editableManualStart(c) || (draft.indefinite && !this.canHold(c))) return;
    const field = draft.target.kind === "single" ? "temperature" : "target_temp_low";
    return c.mode === draft.mode && this.usesBoostFromStep(host, c) && this.canStartBoostFromStep(c, field) ? host : undefined;
  }

  private get expandableBoost(): boolean {
    const config = this.host?._config;
    return !!config && everydayTemperatureButtons(config) === "quick-boost"
      && config.everyday_quick_boost?.presentation === "expandable";
  }

  private canFoldOnIdle(): boolean {
    const draft = this.quickBoost;
    return !!draft && (this.expandableBoost || draft.automatic) && !this.quickBoostFolded && !this.boostSession?.sending && !this.boostSession?.error
      && !quickBoostChanged(draft) && !!quickBoostTiming(draft, everydayQuickBoostSettings(this.host!._config));
  }

  private pendingAutomaticBoost(draft: QuickBoostDraft) {
    const session = this.boostSessions.get(draft.entityId);
    return draft.automatic && !session?.sending && !session?.error
      && quickBoostChanged(draft) && !!quickBoostTiming(draft, everydayQuickBoostSettings(this.host!._config));
  }

  private syncQuickBoostPanel() {
    if (!this.isConnected) return;
    for (const session of this.boostSessions.values()) {
      const { draft, countdown } = session;
      if (session.due || !this.pendingAutomaticBoost(draft)) {
        countdown.update();
        continue;
      }
      const visible = draft.entityId === this.entityId && !this.dialog;
      const ring = visible ? this.renderRoot.querySelector<HTMLElement>(".thermostat .quick-boost-progress") : null;
      const delay = quickBoostDelaySeconds(everydayQuickBoostSettings(this.host!._config));
      countdown.update(draft, ring ?? undefined, visible && this.boostInactivity.interacting, delay);
    }
    this.sendDueBoost();
    if ((this.expandableBoost || this.quickBoostFolded) && this.quickBoostResize) {
      this.quickBoostResize.disconnect();
      this.quickBoostResize = undefined;
      this.renderRoot.querySelector<HTMLElement>(".content")?.style.removeProperty("--quick-boost-height");
    }
    this.boostInactivity.update(this.canFoldOnIdle()
      ? everydayQuickBoostSettings(this.host!._config).auto_close_seconds ?? DEFAULT_QUICK_BOOST_CLOSE_SECONDS : 0);
  }

  private renderQuickBoostPanel(host: VelairViewHost, c: EverydayContext, draft?: QuickBoostDraft) {
    return html`<div id="quick-boost-panel" class="quick-boost-slot" ?data-open=${Boolean(draft)}>
      ${draft ? this.renderQuickBoost(host, c, draft)
        : this.quickBoostFolded && this.quickBoost ? this.renderPendingBoost(host, c, this.quickBoost) : nothing}
    </div>`;
  }

  private boostEndLabel(host: VelairViewHost, draft: QuickBoostDraft, timing?: QuickBoostTiming) {
    if (!timing || timing.kind === "indefinite") return;
    const session = this.boostSessions.get(draft.entityId);
    const delay = session && !session.due && this.pendingAutomaticBoost(draft)
      ? session.countdown.remainingMs(draft, quickBoostDelaySeconds(everydayQuickBoostSettings(host._config))) : 0;
    const end = timing.kind === "keep-end" ? timing.until
      : new Date(Date.now() + delay + timing.minutes * 60000).toISOString();
    return host._t("everydayAppliesUntil", { time: this.eventTime(host, end) });
  }

  private boostDurationLabel(host: VelairViewHost, total: number) {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return [
      hours ? `${this.number(host, hours, 0)} ${host._t("everydayDurationHoursShort")}` : "",
      minutes || !hours ? `${this.number(host, minutes, 0)} ${host._t("everydayDurationMinutesShort")}` : "",
    ].filter(Boolean).join(" ");
  }

  private renderPendingBoost(host: VelairViewHost, c: EverydayContext, draft: QuickBoostDraft) {
    const timing = quickBoostTiming(draft, everydayQuickBoostSettings(host._config));
    const { automatic, target, entityId } = draft;
    const temperature = target.kind === "single" ? this.temperature(host, target.temperature, entityId)
      : `${this.number(host, target.low)}–${this.temperature(host, target.high, entityId)}`;
    const indefinite = timing?.kind === "indefinite";
    const minutes = timing?.kind === "keep-end" ? Math.ceil((Date.parse(timing.until) - Date.now()) / 60000)
      : timing?.kind === "duration" ? timing.minutes : undefined;
    const duration = indefinite ? "∞" : minutes && minutes > 0 ? this.boostDurationLabel(host, minutes) : undefined;
    const label = automatic
      ? indefinite ? `${host._t("overviewControlManual")} ∞` : this.boostEndLabel(host, draft, timing)
      : duration ? `${host._t("quickBoostPendingShort")} · ${temperature} · ${duration}` : undefined;
    return html`<div class="quick-boost-summary">
      <span class="override-chip" data-kind="pending">
        <button type="button" class="override quick-boost-pending" data-kind="pending" ?disabled=${this.boostSession?.sending}
          aria-expanded="false" aria-controls="quick-boost-panel"
          @click=${(event: MouseEvent) => this.toggleQuickBoost(event.currentTarget as HTMLElement)}>
          <ha-icon icon=${indefinite ? ACTION_ICONS.manual : ACTION_ICONS.boost} aria-hidden="true"></ha-icon>
          <strong>${label ?? host._t("quickBoostPending")}</strong>
          ${automatic ? nothing : html`<ha-icon class="chevron" icon="mdi:chevron-right" aria-hidden="true"></ha-icon>`}
        </button>
      </span>
      ${automatic ? this.renderAutomaticActions(host, c, draft, [temperature, label].join(" · ")) : nothing}
    </div>`;
  }

  private toggleQuickBoost(source: HTMLElement) {
    if (this.busy || this.boostSession?.sending) return;
    if (!this.quickBoost) this.adjustQuickBoost(source);
    else if (this.quickBoostFolded) {
      this.quickBoostFolded = false;
      if (source.matches(".quick-boost-pending")) this.renderRoot.querySelector<HTMLButtonElement>("button.setpoint")?.focus();
    } else this.foldQuickBoost();
  }

  private foldQuickBoost(restoreFocus = false) {
    const draft = this.quickBoost;
    if (!draft) return;
    const pending = draft.automatic ? this.pendingAutomaticBoost(draft)
      : this.expandableBoost && !this.canFoldOnIdle();
    if (!pending) {
      this.closeQuickBoost(restoreFocus);
      return;
    }
    this.boostInactivity.reset();
    this.quickBoostFolded = true;
    if (restoreFocus) this.renderRoot.querySelector<HTMLButtonElement>("button.setpoint")?.focus();
  }

  private adjustQuickBoost(source: HTMLElement, step?: TemperatureStep): void {
    const host = this.host;
    const id = this.entityId;
    if (!host || !id || this.busy || this.dialog || everydayTemperatureButtons(host._config) !== "quick-boost") return;
    const c = this.context(host, id);
    const active = this.editableBoost(c);
    const initialTarget = active ? this.targetForDisplay(c) : climateCardTarget(c.device, c.zone?.target_format_policy);
    if (!initialTarget) return;
    const field = step?.field ?? (initialTarget.kind === "range" ? "target_temp_low" : "temperature");
    if (!this.usesBoostFromStep(host, c) || !this.canStartBoostFromStep(c, field)) return;
    const draft = this.quickBoost?.entityId === id && this.quickBoost.mode === c.mode ? this.quickBoost : undefined;
    const target = step ? this.steppedTarget(host, c, step, draft?.target ?? initialTarget) : initialTarget;
    if (!target) return;
    this.quickBoostFolded = false;
    if (draft) {
      this.editQuickBoost({ ...draft, target, applied: false });
      return;
    }
    const settings = everydayQuickBoostSettings(host._config);
    const manualStart = this.editableManualStart(c);
    const indefinite = !!manualStart || (!active && settings.duration_mode === "indefinite" && this.canHold(c));
    const minutes = active ? Math.max(1, Math.ceil((Date.parse(active.until) - Date.now()) / 60000))
      : everydayQuickBoostInitialMinutes(settings);
    dismissInlineHelpWithin(this);
    host._clearOverviewTimelineDetail();
    const members = c.data?.room_groups?.[c.unit]?.members ?? [id];
    this.editQuickBoost({ entityId: id, unit: c.unit, members: [...members], mode: c.mode, target, initialTarget, initialMinutes: minutes,
      duration: everydayQuickBoostDuration(minutes), sliderMinutes: minutes, source, automatic: this.automaticBoost, active,
      manualStart, indefinite, initialIndefinite: indefinite });
  }

  private releaseQuickBoostView() {
    this.boostInactivity.reset();
    this.quickBoostResize?.disconnect();
    this.quickBoostResize = undefined;
    this.renderRoot.querySelector<HTMLElement>(".content")?.style.removeProperty("--quick-boost-height");
  }

  private closeQuickBoost(restoreFocus = false): void {
    if (this.boostSession) this.removeQuickBoost(this.boostSession, restoreFocus);
  }

  private removeQuickBoost(session: QuickBoostSession, restoreFocus = false) {
    const { draft } = session;
    if (this.boostSessions.get(draft.entityId) !== session) return;
    session.dispose();
    this.boostSessions.delete(draft.entityId);
    if (draft.entityId !== this.entityId) return;
    this.releaseQuickBoostView();
    this.requestUpdate();
    if (restoreFocus) void this.updateComplete.then(() => {
      if (!this.isConnected || this.entityId !== draft.entityId || this.dialog || this.quickBoost) return;
      if (draft.source.isConnected && !draft.source.matches(":disabled")) draft.source.focus();
      else this.renderRoot.querySelector<HTMLElement>('button.override[data-kind="boost"], .direct-command:not(:disabled), [data-picker="commands"] summary')?.focus();
    });
  }

  private readonly quickBoostKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.key !== "Escape" || !this.quickBoost || this.quickBoostFolded || this.busy || this.boostSession?.sending
      || this.renderRoot.querySelector(".choice-picker[open]")) return;
    event.preventDefault();
    event.stopPropagation();
    this.foldQuickBoost(true);
  };

  private renderQuickBoost(host: VelairViewHost, c: EverydayContext, draft: QuickBoostDraft) {
    const settings = everydayQuickBoostSettings(host._config);
    const { max_minutes: max, step_minutes: step } = settings;
    const min = Math.max(1, settings.min_minutes);
    const first = quickBoostFirstStop(settings);
    const idle = this.boostInactivity;
    const minutes = everydayQuickBoostMinutes(draft.duration);
    const timing = quickBoostTiming(draft, settings);
    // Let the user move from hours to minutes through a temporary zero. Submission always requires timing.
    const editing = idle.editingDuration && (minutes === 0 || !draft.duration.hours || !draft.duration.minutes);
    const showError = !timing && (!editing || !max);
    const end = this.boostEndLabel(host, draft, timing);
    // The last slider stop is always the maximum, even when the interval is not a multiple of the step.
    const last = Math.ceil((max - first) / step);
    const toMinutes = (index: number) => Math.min(max, first + index * step);
    const regular = Math.max(0, Math.min(last - 1, Math.round((draft.sliderMinutes - first) / step)));
    const sliderValue = Math.abs(max - draft.sliderMinutes) <= Math.abs(toMinutes(regular) - draft.sliderMinutes) ? last : regular;
    const formatDuration = (total: number) => this.boostDurationLabel(host, total);
    const setDuration = (duration: EverydayQuickBoostDuration) => {
      if (!this.quickBoost || this.boostSession?.sending) return;
      if (!this.quickBoost.indefinite && this.quickBoost.duration.hours === duration.hours && this.quickBoost.duration.minutes === duration.minutes) return;
      const parsed = everydayQuickBoostMinutes(duration);
      const sliderMinutes = parsed !== undefined && parsed >= min && parsed <= max ? parsed : this.quickBoost.sliderMinutes;
      this.editQuickBoost({ ...this.quickBoost, duration, sliderMinutes, indefinite: false, applied: false });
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
      if (!max || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      event.preventDefault();
      const delta = (unit === "hours" ? 60 : 1) * (event.key === "ArrowUp" ? 1 : -1);
      const next = Math.max(min, Math.min(max, this.quickBoost.sliderMinutes + delta));
      setDuration(everydayQuickBoostDuration(next));
      void this.updateComplete.then(() => {
        if (this.shadowRoot?.activeElement === input) input.select();
      });
    };
    const durationInput = (unit: EverydayDurationUnit, label: string) => html`<label>
      <input type="text" inputmode="numeric" name=${`quick-boost-${unit}`}
        enterkeyhint=${unit === "hours" ? "next" : "done"} maxlength=${unit === "hours" ? 3 : 2}
        .value=${live(draft.duration[unit])} aria-label=${label} aria-invalid=${String(showError)}
        aria-describedby=${showError ? "quick-boost-duration-error" : nothing} ?disabled=${c.busy || !max}
        @focus=${selectDurationText} @click=${selectDurationText}
        @input=${(event: Event) => setPart(unit, (event.currentTarget as HTMLInputElement).value)}
        @blur=${(event: FocusEvent) => {
          const value = (event.currentTarget as HTMLInputElement).value || "0";
          setPart(unit, unit === "minutes" && /^\d$/.test(value) ? `0${value}` : value);
        }}
        @keydown=${(event: KeyboardEvent) => durationKeydown(event, unit)}>
    </label>`;
    const pointerDown = (event: PointerEvent) => {
      const session = this.boostSession;
      const slider = event.isPrimary && (event.target as Element).closest(".quick-boost-slider");
      // Both sliders can emit a value before the browser takes over a vertical scroll.
      idle.pointerDown(event, slider && session ? () => {
        if (session !== this.boostSession || session.sending || session.draft === draft) return;
        this.editQuickBoost({ ...session.draft, duration: draft.duration, sliderMinutes: draft.sliderMinutes,
          indefinite: draft.indefinite });
      } : undefined);
    };
    return html`<form id="quick-boost" class="quick-boost" aria-labelledby="quick-boost-title" aria-busy=${String(c.busy)} novalidate
      @focusin=${idle.onFocus} @focusout=${idle.onFocus} @pointerdown=${{ capture: true, handleEvent: pointerDown }}
      @keydown=${idle.restart} @input=${idle.restart} @click=${idle.restart}
      @submit=${(event: SubmitEvent) => { event.preventDefault(); if (!draft.automatic) void this.applyQuickBoost(); }}>
      <div class="quick-boost-header">
        <strong id="quick-boost-title"><ha-icon icon="mdi:lightning-bolt" aria-hidden="true"></ha-icon>${host._t("everydayQuickBoost")}</strong>
        ${draft.indefinite ? html`<span class="quick-boost-indefinite">${host._t("quickBoostIndefinite")}</span>` : html`
        <div class="quick-boost-duration" role="group" aria-label=${host._t("everydayQuickBoostDuration")} ?data-invalid=${showError}>
          ${durationInput("hours", host._t("everydayDurationHours"))}
          <span aria-hidden="true">:</span>
          ${durationInput("minutes", host._t("everydayDurationMinutes"))}
        </div>`}
      </div>
      ${this.canHold(c) ? renderQuickBoostSlider(host, {
        last, index: draft.indefinite ? last + 1 : sliderValue, disabled: c.busy, indefinite: !!draft.indefinite,
        minimum: first ? formatDuration(first) : undefined, maximum: formatDuration(max), current: formatDuration(draft.sliderMinutes),
        choose: (index, restore) => {
          if (!this.quickBoost || this.boostSession?.sending) return;
          if (index > last && this.quickBoost.indefinite) return;
          if (index >= 0 && index <= last) {
            setDuration(everydayQuickBoostDuration(toMinutes(index)));
            return;
          }
          // A drag through the finite stops remembers the duration from before the gesture.
          const sliderMinutes = restore ? draft.sliderMinutes : this.quickBoost.sliderMinutes;
          this.editQuickBoost({ ...this.quickBoost, indefinite: index > last, applied: false,
            sliderMinutes, duration: everydayQuickBoostDuration(sliderMinutes) });
        },
      }) : last > 0 ? html`<div class="quick-boost-slider">
        <input class="quick-boost-range" type="range" min="0" max=${last} step="1" .value=${live(String(sliderValue))}
          style=${`--quick-boost-progress: ${sliderValue / last * 100}%`}
          aria-label=${host._t("everydayQuickBoostSlider")} aria-valuetext=${formatDuration(draft.sliderMinutes)}
          ?disabled=${c.busy}
          @keydown=${(event: KeyboardEvent) => { if (event.key === "Home") setDuration(everydayQuickBoostDuration(first)); }}
          @click=${(event: MouseEvent) => {
            if ((event.currentTarget as HTMLInputElement).valueAsNumber === 0) setDuration(everydayQuickBoostDuration(first));
          }}
          @input=${(event: Event) => setDuration(everydayQuickBoostDuration(toMinutes((event.currentTarget as HTMLInputElement).valueAsNumber)))}>
        <div class="quick-boost-limits" aria-hidden="true"><span>${formatDuration(first)}</span><span>${formatDuration(max)}</span></div>
      </div>` : nothing}
      ${showError ? html`<small id="quick-boost-duration-error" class="field-error" role="status">${max === 0
        ? host._t("quickBoostPositiveDuration")
        : minutes !== undefined && minutes < min ? host._t("quickBoostMinimumDurationError", { min: formatDuration(min) })
        : host._t("everydayQuickBoostDurationRange", {
          min: formatDuration(min), max: formatDuration(max),
        })}</small>` : nothing}
      <div class="quick-boost-footer">
        ${draft.indefinite ? html`<span class="quick-boost-end">${host._t("quickBoostUntilResumed")}</span>`
          : end ? html`<span class="quick-boost-end">${end}</span>` : nothing}
        ${draft.automatic ? this.renderAutomaticActions(host, c, draft) : html`<div class="quick-boost-actions">
          <button type="button" ?disabled=${c.busy} @click=${() => this.closeQuickBoost(true)}>${host._t("everydayQuickBoostDiscard")}</button>
          <button type="submit" class="quick-boost-apply" ?disabled=${c.busy || !timing}>${host._t("apply")}</button>
        </div>`}
      </div>
      ${this.boostSession?.error ? html`<small class="field-error" role="alert">${this.boostSession.error}</small>` : nothing}
    </form>`;
  }

  private renderAutomaticActions(host: VelairViewHost, c: EverydayContext, draft: QuickBoostDraft, summary?: string) {
    const changed = quickBoostChanged(draft);
    const pending = this.pendingAutomaticBoost(draft);
    return html`<div class="quick-boost-actions" ?data-countdown=${pending}>
      <span class="quick-boost-result" role="status">${this.boostSession?.sending ? host._t("quickBoostApplying")
        : draft.applied && !changed ? html`<ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>${host._t("quickBoostApplied")}` : nothing}</span>
      ${this.boostSession?.sending ? nothing : changed ? html`
        <button type="button" class="quick-boost-undo" @click=${() => this.closeQuickBoost(true)}>${host._t("quickBoostUndo")}</button>
        ${pending ? html`
          <button type="button" class="quick-boost-apply" ?disabled=${c.busy}
            @click=${() => { if (this.quickBoost === draft) void this.applyQuickBoost(); }}>
            <span class="quick-boost-progress" aria-hidden="true"><span></span></span>
            <span>${host._t("apply")}</span>
          </button>
          <span class="sr-only" role="status">${[host._t("quickBoostAutoPending"), summary].filter(Boolean).join(" · ")}</span>
        ` : nothing}
        ${this.boostSession?.error ? html`<button type="button" class="quick-boost-retry" @click=${() => this.applyQuickBoost()}>${host._t("quickBoostRetry")}</button>` : nothing}
      ` : !this.expandableBoost && !draft.applied ? html`<button type="button" @click=${() => this.closeQuickBoost(true)}>${host._t("close")}</button>` : nothing}
    </div>`;
  }

  // The host serializes climate services. Keep a second expired timer due until the first request settles.
  private sendDueBoost() {
    const host = this.host;
    if (!host || !this.isConnected || this.busy || host._climateCardServiceAction || host._climateCardThermostatAction) return;
    if (Array.from(this.boostSessions.values()).some(session => session.sending)) return;
    for (const session of this.boostSessions.values()) {
      if (session.due && !host._manualControlActions[session.draft.entityId]) {
        void this.applyQuickBoost(session);
        return;
      }
    }
  }

  private async applyQuickBoost(session = this.boostSession): Promise<void> {
    if (!session || session.sending || this.busy || !this.isConnected) return;
    const { draft } = session;
    const host = this.quickBoostHost(draft);
    if (!host) { this.removeQuickBoost(session); return; }
    if (host._climateCardServiceAction || host._climateCardThermostatAction || host._manualControlActions[draft.entityId]) return;
    session.due = false;
    const timing = quickBoostTiming(draft, everydayQuickBoostSettings(host._config));
    if (!timing || (!draft.automatic && session.folded)) return;
    if (draft.automatic && (!quickBoostChanged(draft) || (session === this.boostSession && !this.dialog && this.boostInactivity.interacting))) return;

    session.sending = true;
    session.countdown.update();
    session.error = undefined;
    this.requestUpdate();
    try {
      const { entityId, target } = draft;
      const guarded = draft.automatic || draft.manualStart || draft.active || this.offersInfinity;
      await host._runClimateCardService("boost", entityId, {
        boostDraft: {
          entityId, hvacMode: draft.mode, targetKind: target.kind,
          durationMinutes: timing.kind === "duration" ? timing.minutes : draft.sliderMinutes,
          ...(target.kind === "single" ? { target: target.temperature } : { low: target.low, high: target.high }),
        },
        expectedManualStart: draft.manualStart,
        expectedBoostStart: guarded && !draft.manualStart ? draft.active?.startedAt ?? "none" : undefined,
        keepBoostEnd: timing.kind === "keep-end", indefinite: timing.kind === "indefinite",
      });
      if (this.boostSessions.get(entityId) !== session) return;
      if (host._error) session.error = host._error;
      else if (!draft.automatic || session.folded || this.dialog || session !== this.boostSession) {
        this.removeQuickBoost(session, !draft.automatic);
      } else {
        const unit = controlUnitId(host._data, entityId);
        const active = activeQuickBoost(host._data?.active_overrides?.[unit], Date.now());
        const manualStart = timing.kind === "indefinite" ? host._data?.zone_runtime?.[unit]?.manual_control?.started_at : undefined;
        const confirmed = { ...draft, active, manualStart, applied: true, initialTarget: target,
          initialIndefinite: draft.indefinite, initialMinutes: draft.sliderMinutes };
        session.edit(confirmed);
        session.confirmationTimer = window.setTimeout(() => {
          if (session.draft === confirmed) this.removeQuickBoost(session);
        }, QUICK_BOOST_CONFIRM_MS);
      }
    } catch (error) {
      session.error = error instanceof Error ? error.message : host._t("climateCardActionFailed");
    } finally {
      if (session.error) session.folded = false;
      session.sending = false;
      this.requestUpdate();
    }
  }

  private renderInformation(host: VelairViewHost, c: EverydayContext) {
    const custom = savedInformationRows(host._config);
    const items = { ...this.measurementItems(host, c), ...this.indicatorItems(host, c) };
    return everydayInformationRows(host._config).map((row, index) => {
      if (row.every(key => items[key] === nothing)) return nothing;
      const rowClass = custom ? "information-row" : index === 0 ? "measurements" : "indicators";
      return html`<div class=${rowClass}>${row.map(key => items[key])}</div>`;
    });
  }

  private measurementItems(host: VelairViewHost, c: EverydayContext) {
    const showTemperature = informationItemEnabled(host._config, "temperature");
    const showHumidity = informationItemEnabled(host._config, "humidity");
    const comfort = informationItemEnabled(host._config, "comfort") ? c.data?.comfort?.[c.entityId] : undefined;
    const room = c.state?.attributes?.current_temperature;
    const humidity = showHumidity ? everydayHumidityReading(host._config, c.data, c.hass, c.entityId) : undefined;
    return {
      mode: c.available && informationItemEnabled(host._config, "mode") ? this.renderModeIndicator(host, c) : nothing,
      temperature: showTemperature ? this.renderMeasurement("temperature", "mdi:thermometer", host._t("currentTemperature"),
        c.available && typeof room === "number" && Number.isFinite(room) ? this.temperature(host, room, c.entityId) : "—") : nothing,
      humidity: showHumidity ? this.renderMeasurement("humidity", "mdi:water-percent", host._t("currentHumidity"),
        typeof humidity === "number" && Number.isFinite(humidity) ? `${this.number(host, humidity)} %` : "—") : nothing,
      comfort: comfort?.enabled ? this.renderComfort(host, comfort, `${c.helpPrefix}comfort`) : nothing,
    };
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

  private indicatorItems(host: VelairViewHost, c: EverydayContext) {
    const config = host._config;
    const assist = informationItemEnabled(config, "room_assist") ? c.data?.room_sensor_assist?.[c.unit] : undefined;
    const preparing = informationItemEnabled(config, "preconditioning") && c.runtime?.state === "preconditioning";
    const diagnostics = informationItemEnabled(config, "diagnostics") ? c.data?.diagnostics : undefined;
    const editingBoost = (c.override?.kind === "boost" || c.override?.kind === "manual")
      && this.quickBoost?.entityId === c.entityId && (this.quickBoost.automatic || this.offersInfinity);
    const override = !editingBoost && informationItemEnabled(config, "override") ? c.override : undefined;
    const units = [...new Set([c.unit, c.entityId])].map(id => diagnostics?.units?.[id]);
    const errorIssues = [...(diagnostics?.overall?.issues ?? []), ...units.flatMap(unit => unit?.issues ?? [])]
      .filter(issue => issue.severity === "error");
    const hasError = errorIssues.length > 0 || units.some(unit => unit?.status === "error");
    const windows = everydayWindowIndicatorsEnabled(config) ? climateCardWindows(c.hass, everydayWindowEntities(config, c.entityId)) : [];
    const open = informationItemEnabled(config, "windows_open")
      ? windows.filter(window => window.state === "open").map(window => window.name) : [];
    const closed = informationItemEnabled(config, "windows_closed")
      ? windows.filter(window => window.state === "closed").map(window => window.name) : [];
    return {
      room_assist: assist?.status === "assisting" || assist?.status === "holding" ? this.help(`${c.helpPrefix}assist`, "mdi:thermometer-auto",
        `${host._t("roomSensorAssistBadge")} · ${host._t(assist.status === "assisting" ? "climateCardRoomAssistAssisting" : "climateCardRoomAssistHolding")}`, "info") : nothing,
      preconditioning: preparing ? this.help(`${c.helpPrefix}preparing`, "mdi:clock-fast", c.runtime?.target_when
        ? host._t("everydayPreparingBy", { time: this.clockTime(host, c.runtime.target_when) }) : host._t("preconditioning"), "preparing") : nothing,
      diagnostics: hasError ? this.help(`${c.helpPrefix}error`, "mdi:alert-circle-outline", errorIssues.length
        ? host._t("diagnosticsStatusWithIssues", { status: host._t("diagnosticsStatusError"),
          issues: [...new Set(errorIssues.map(issue => issueText(host, issue.code)))].join(" · ") })
        : host._t("diagnosticsStatusError"), "bad") : nothing,
      override: override ? this.renderOverride(host, c, override) : nothing,
      windows_open: open.length ? this.renderWindowIndicator(host, c, "open", open) : nothing,
      windows_closed: closed.length ? this.renderWindowIndicator(host, c, "closed", closed) : nothing,
    };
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
    const manualHold = kind === "manual" && !!this.editableManualStart(c);
    const target = this.targetForDisplay(c);
    const quickEdit = this.offersInfinity && !!target && (manualHold || kind === "boost")
      && this.canStartBoostFromStep(c, target.kind === "range" ? "target_temp_low" : "temperature");
    const passive = c.readOnly || (c.level === "temperature" && kind === "pause");
    const enabled = !passive && (kind === "manual" ? c.canResumeManual : kind === "pause" ? c.localPause && !c.busy : !c.busy);
    const behavior = kind === "pause" && activePauseBehaviorKey(c.data, c.entityId);
    const content = html`<ha-icon icon=${ACTION_ICONS[kind]} aria-hidden="true"></ha-icon>
      <strong>${host._t(kind === "pause" ? "plannedReturnEffectPause" : ACTION_LABELS[kind])}${behavior ? ` · ${host._t(behavior)}` : ""}</strong>
      ${until ? html`<span>${this.eventTime(host, until)}</span>`
        : kind !== "boost" ? html`<span aria-label=${host._t("overviewZoneUntilResumed")}>∞</span>` : nothing}`;
    const indicator = enabled ? html`<button class="override" type="button" data-kind=${kind} aria-haspopup=${quickEdit ? nothing : "dialog"}
        @click=${(event: MouseEvent) => quickEdit ? this.adjustQuickBoost(event.currentTarget as HTMLElement)
          : this.openDialog(kind, event.currentTarget as HTMLElement)}>
      ${content}<ha-icon class="chevron" icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
    </button>` : html`<span class="override" data-kind=${kind}>${content}</span>`;
    const isBoost = kind === "boost";
    const isEverydayPause = kind === "pause" && c.localPause;
    const isManual = kind === "manual" && !c.blocked;
    if (passive || c.owner === "external" || (!isBoost && !isEverydayPause && !isManual)) return indicator;
    const actionLabel = host._t(isManual ? "resumeAutomaticControl" : isBoost ? "cancelBoost" : "resume");
    const runAction = () => isManual ? host._resumeAutomaticControl(c.entityId) : isBoost
      ? host._runClimateCardService("cancel-boost", c.entityId)
      : this.resumeEverydayPause(host, c);
    return html`<span class="override-chip" data-kind=${kind}>
      ${indicator}
      <button class="override-action" type="button" aria-label=${actionLabel} title=${actionLabel} ?disabled=${!enabled}
        @click=${runAction}></button>
    </span>`;
  }

  private modeTone(c: EverydayContext) {
    return c.action === "cooling" ? "cool" : c.action === "heating" || c.action === "preheating" ? "heat" : "muted";
  }

  private renderModeIndicator(host: VelairViewHost, c: EverydayContext) {
    const mode = host._modeLabel(c.mode);
    const activity = host._hvacActionLabel(c.action);
    const detail = c.action === c.mode || activity === mode ? mode : `${mode} · ${activity}`;
    return this.help(`${c.helpPrefix}operation`, climateCardModeIcon(c.mode), detail, this.modeTone(c));
  }

  private renderMode(host: VelairViewHost, c: EverydayContext) {
    const modeLabel = host._modeLabel(c.mode);
    const policyLocked = c.owner === "automatic" && climateCardKeepsAutomatic(c.zone);
    const editable = c.owner === "manual" ? c.canControl
      : c.canBoost || (policyLocked ? c.canControl : c.canEnterManual && c.modes.includes("off"));
    const modes = c.owner === "automatic" && !policyLocked
      ? c.modes.filter(mode => mode === c.mode || (mode === "off" ? c.canEnterManual : c.canBoost))
      : c.modes;
    const showPicker = editable && modes.some(mode => mode !== c.mode);
    const helpId = policyLocked && showPicker ? `${c.helpPrefix}${MODE_POLICY_HELP_ID}` : undefined;
    const tone = this.modeTone(c);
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
    if (c.readOnly) return nothing;
    const configured = everydayClimateConfiguredActions(host._config);
    const actions = c.level === "temperature" ? configured.filter(action => action.type === "boost")
      : this.canRunScripts(host, c.data) ? configured : configured.filter(action => action.type !== "script");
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

  private renderTimeline(host: VelairViewHost, c: EverydayContext, obscured: boolean) {
    const now = this.now ?? host._currentTimelineNow();
    const weekday = todayWeekday(c.hass, now);
    const timeZone = c.hass?.config?.time_zone;
    const marker = host._config.everyday_show_current_time !== false ? timelineNowMarker(now, timeZone) : undefined;
    const schedule = effectiveClimateSchedule(c.data, c.entityId);
    const manual = c.override?.kind === "manual";
    const target = manual ? this.targetForDisplay(c) : undefined;
    const track = renderOverviewTimelineTrack(host, c.entityId, schedule?.[weekday] ?? [], schedule, weekday, timeZone, {
      formatTemperature: value => this.temperature(host, value, c.entityId),
      eventTime: value => this.eventTime(host, value),
      markerLeft: marker?.left,
      manual,
      manualTarget: target?.kind === "range" ? `${this.number(host, target.low)}–${this.temperature(host, target.high, c.entityId)}`
        : target ? this.temperature(host, target.temperature, c.entityId) : undefined,
      labels: everydayTimelineLabels(host._config.everyday_timeline_labels),
      unit: host._temperatureUnit(c.entityId),
      colors: everydayTimelineTemperatureColors(host._config.everyday_timeline_temperature_colors),
      hideEmpty: !c.available,
    });
    if (track === nothing) return nothing;
    return html`<section class="timeline overview-timeline-fit-labels" ?inert=${obscured}
      aria-label=${host._t("todayTimeline")} @click=${this.refreshTimelineDetail}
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
        ${track}
        ${marker ? html`<div class="overview-timeline-now-line" aria-hidden="true"></div>` : nothing}
      </div>
    </section>`;
  }

  @eventOptions({ capture: true })
  private refreshTimelineDetail() {
    this.requestUpdate();
  }

  private renderNext(host: VelairViewHost, c: EverydayContext, obscured: boolean) {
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
      const editing = this.quickBoost?.active && quickBoostChanged(this.quickBoost);
      label = host._t(kind === "boost" ? (editing ? "everydayCurrentBoostEnd" : "everydayEndBoost") : !override.until ? "plannedReturnEffectSchedule"
        : kind === "pause" ? "everydayEndPause" : "everydayScheduled");
      when = kind === "boost" ? runtime?.override_transition?.when ?? override.until : override.until;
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
    if (!c.available && !(when && Date.parse(when) > (this.now ?? host._currentTimelineNow()).getTime())) return nothing;
    return html`<div class="next" role="status" ?inert=${obscured} data-kind=${override?.kind ?? ""}>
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
    if (c.readOnly || (c.level === "temperature" && (page === "pause" || page === "manual" && !c.canResumeManual))) return;
    if (requestedMode && !c.modes.includes(requestedMode)) return;
    let proposedTarget: ClimateCardTarget | undefined;
    if (temperatureStep) {
      if (!this.usesBoostFromStep(host, c) || everydayTemperatureButtons(host._config) !== "boost"
        || !this.canStartBoostFromStep(c, temperatureStep.field)) return;
      proposedTarget = this.steppedTarget(host, c, temperatureStep);
      if (!proposedTarget) return;
    }
    const pending = this.quickBoost;
    if (pending && !quickBoostChanged(pending)) this.closeQuickBoost();
    else this.boostInactivity.reset();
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
      const timing = this.quickBoost && !requestedMode
        ? quickBoostTiming(this.quickBoost, everydayQuickBoostSettings(host._config)) : undefined;
      const proposal = timing && timing.kind !== "indefinite" ? this.quickBoost : undefined;
      const current = proposedTarget ?? proposal?.target ?? this.targetForDisplay(c);
      const activeMode = c.override?.kind === "boost" ? c.runtime?.target_hvac_mode ?? c.runtime?.hvac_mode : undefined;
      const preferredMode = c.level === "temperature" ? c.mode : requestedMode ?? activeMode ?? c.mode;
      const fallbackMode = c.restrictedModes || activeMode ? undefined : c.boostModes[0];
      const mode = c.boostModes.includes(preferredMode) ? preferredMode : fallbackMode;
      if (mode) host._updateClimateCardBoostOption("hvacMode", mode);
      if (current && (proposedTarget || proposal)) host._updateClimateCardBoostOption("targetKind", current.kind);
      const { temperature, target_temp_low: low, target_temp_high: high } = c.state?.attributes ?? {};
      const draftValue = (value?: number | null) => typeof value === "number" && Number.isFinite(value)
        ? this.number(host, value, 12) : "";
      host._updateClimateCardBoost("target", draftValue(current?.kind === "single" ? current.temperature : temperature));
      host._updateClimateCardBoost("low", draftValue(current?.kind === "range" ? current.low : low));
      host._updateClimateCardBoost("high", draftValue(current?.kind === "range" ? current.high : high));
      // Reopening an active Boost keeps its remaining duration unless edited.
      if (timing?.kind === "duration") {
        if (timing.minutes % 60) this.durationUnit = "minutes";
        this.durationAmount = everydayDurationValue(timing.minutes, this.durationUnit, host._language());
      } else if (c.override?.kind === "boost" && c.override.until) {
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
      : page === "pause" && c.localPause ? host._t((c.runtime?.pause_count ?? 1) > 1 ? "everydayResumeOtherPause" : "everydayResumeDescription")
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
          choices: CLIMATE_CARD_PAUSE_ACTIONS.map(({ value, label }) => ({ value, label: host._t(label) })),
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
          @focus=${isBoost ? selectDurationText : nothing} @click=${isBoost ? selectDurationText : nothing}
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

  private async resumeEverydayPause(host: VelairViewHost, c: EverydayContext): Promise<void> {
    const reason = c.zone?.pauses?.find(pause => pause.pause_id === EVERYDAY_CLIMATE_PAUSE_ID);
    if (reason) {
      await host._resumeZonePause(c.unit, reason);
    } else {
      // Older snapshots expose the owner in runtime only. Never remove another owner's reason.
      await host._runClimateCardService("resume", c.entityId, { pauseId: EVERYDAY_CLIMATE_PAUSE_ID });
    }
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
      if (c.localPause) return this.runAction(host, () => this.resumeEverydayPause(host, c));
      if (!this.context(host, id).pauseCanTurnOff) host._updateClimateCardPause("action", "none");
      if (minutes !== undefined) host._updateClimateCardPause("durationMinutes", String(minutes));
      return this.runAction(host, () => host._runClimateCardService("pause", id,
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
    const pending = this.boostSession;
    try {
      await invoke();
      if (pending && !host._error) this.removeQuickBoost(pending);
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
