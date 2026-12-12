import { LitElement, html, nothing, type PropertyValues } from "lit";
import { eventOptions, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { EVERYDAY_CLIMATE_PAUSE_ID, VELAIR_LOADING_ICON_URL } from "../constants";
import { EverydayThermostatScroll } from "../controllers/everyday-thermostat-scroll";
import { horizontalDragClickGuard, moveHorizontalDrag } from "../controllers/horizontal-drag-scroll";
import { asOverviewDataHost, overviewEffectiveNextEvents, todayWeekday } from "../controllers/overview-data";
import { climateCardAction, climateCardModeIcon, climateCardOwner, comfortAccent } from "../domain/climate-card";
import { climateCardBoostTemperatureError } from "../domain/climate-card-boost";
import { everydayClimateConfiguredActions } from "../domain/climate-card-actions";
import { validClimateCardActionColor, validClimateCardActionIcon } from "../domain/climate-card-menu";
import { climateIsRangeOnly } from "../domain/climate";
import {
  climateCardControlState, climateCardKeepsAutomatic, climateCardNativeTargetState, climateCardPublishedHvacModes, climateCardPublishedTemperatureGrid,
  climateCardRuntimeBlocksThermostat, climateCardTarget, climateCardTargetPayload, type ClimateCardTargetField,
} from "../domain/climate-card-controls";
import { effectiveClimateSchedule } from "../domain/climate-profiles";
import { controlUnitId, controlUnitState, controlUnitZone } from "../domain/control-units";
import { everydayDurationMinutes, everydayDurationValue, everydayThermostatLayout, everydayThermostatName, type EverydayDurationUnit } from "../domain/everyday-climate";
import { dateLocale, formatDateTime } from "../domain/formatters";
import { targetFormatsForEntity } from "../domain/target-format-policy";
import { parseTemperatureInput, stepTemperatureInput } from "../domain/temperature-input";
import { timelineNowMarker } from "../domain/timeline";
import type { VelairViewHost } from "../host-types";
import { everydayClimateStyles } from "../styles/everyday-climate-styles";
import { inlineHelpStyles } from "../styles/inline-help-styles";
import { overviewStyles } from "../styles/overview-styles";
import { timelineStyles } from "../styles/timeline-styles";
import type { TranslationKey } from "../translations";
import type { ComfortAssessment, HomeAssistant, ScheduleEvent, ScheduleResponse } from "../types";
import { issueText } from "../views/diagnostics-view";
import { dismissDisconnectedInlineHelp, dismissInlineHelpWithin, inlineHelpAnchorHandlers, renderInlineHelpTooltip } from "../views/inline-help";
import { renderOverviewTimelineTrack } from "../views/overview-view";

type Action = "manual" | "boost" | "pause";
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
  choices: Choice<Value>[];
  choose: (value: Value, trigger: HTMLElement) => void;
  triggerIcon?: string;
  inDialog?: boolean;
  disabled?: boolean;
};
type TransitionTarget = Pick<ScheduleEvent, "action" | "hvac_mode" | "temperature" | "target_temp_low" | "target_temp_high" | "temperature_only">;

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
  static styles = [overviewStyles, timelineStyles, inlineHelpStyles, everydayClimateStyles];

  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) data?: ScheduleResponse;
  @property({ attribute: false }) entityIds: readonly string[] = [];
  @property({ attribute: false }) now?: Date;
  @state() private selectedId?: string;
  @state() private dialog?: Action;
  @state() private busy = false;
  @state() private formError?: string;
  @state() private durationAmount = "1";
  @state() private durationUnit: EverydayDurationUnit = "hours";
  @state() private boostKind: BoostKind = "fixed";
  @state() private boostOffset = "";

  private turnOff = false;
  private boostFromModePicker = false;
  private returnFocus?: HTMLElement;
  private dialogEntityId?: string;
  private readonly thermostatScroll = new EverydayThermostatScroll(id => this.selectThermostat(id));

  private get entityId(): string | undefined {
    return this.selectedId && this.entityIds.includes(this.selectedId) ? this.selectedId : this.entityIds[0];
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has("entityIds") && this.dialog && this.dialogEntityId !== this.entityId) this.closeDialog();
  }

  protected updated() {
    dismissDisconnectedInlineHelp();
    this.syncChoiceDismissal();
    this.syncThermostatScroll();
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.syncThermostatScroll();
  }

  disconnectedCallback() {
    this.thermostatScroll.disconnect();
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
    for (const picker of this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]")) {
      if (path.includes(picker)) continue;
      picker.open = false;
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

  private context(host: VelairViewHost, entityId: string) {
    const data = this.data ?? host._data;
    const hass = this.hass ?? host.hass;
    const unit = controlUnitId(data, entityId);
    const zone = controlUnitZone(data, entityId);
    const runtime = data?.zone_runtime?.[unit];
    const state = hass?.states?.[entityId];
    const device = climateCardControlState(data, hass, entityId);
    const modes = climateCardPublishedHvacModes(controlUnitState(data, hass, unit) ?? state);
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
    return { data, hass, entityId, unit, zone, runtime, state, device, modes, mode, action, owner, available, override, busy, blocked,
      grid, boostModes, localPause, canControl, canEnterManual, canResumeManual, canBoost, canPause };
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
    const halo = this.haloDirection(c);
    const motion = config.everyday_animate_background === true && !this.dialog ? this.motionDirection(c, halo) : undefined;
    const commands = this.renderCommands(host, c);
    return html`
      <section class="everyday" data-halo=${halo} data-override=${c.override?.kind ?? ""}
        ?data-preparing=${c.runtime?.state === "preconditioning"} aria-label=${name}>
        <div class="content" ?inert=${Boolean(this.dialog)}>
          <header class="identity">
            ${this.entityIds.length > 1 ? this.renderThermostatSelector(host, entityId, nameFor) : html`<h2>${name}</h2>`}
          </header>
          <div class="thermostat">
            ${this.renderTarget(host, c, motion)}
            ${this.renderMeasurements(host, c)}
            ${this.renderIndicators(host, c)}
            <div class="thermostat-controls">
              ${this.renderMode(host, c)}
              ${commands === nothing ? nothing : html`<span class="controls-divider" aria-hidden="true"></span>${commands}`}
            </div>
          </div>
          ${c.owner !== "external" && config.everyday_show_timeline !== false ? this.renderTimeline(host, c) : nothing}
          ${c.owner !== "external" && config.everyday_show_next_event !== false ? this.renderNext(host, c) : nothing}
          ${this.renderWatermark(host)}
        </div>
        ${this.dialog ? this.renderDialog(host, c, name) : nothing}
      </section>
    `;
  }

  private renderWatermark(host: VelairViewHost) {
    const logo = html`<span class="velair-watermark" aria-hidden="true" style=${`--watermark-image: url(${VELAIR_LOADING_ICON_URL})`}></span>`;
    if (host._config.everyday_logo_opens_panel !== true) return logo;
    const label = host._t("climateCardOpenVelair");
    return html`<button class="velair-panel-shortcut" type="button" aria-label=${label} title=${label}
      @click=${() => host._navigateToVelair()}>${logo}</button>`;
  }

  private renderThermostatSelector(host: VelairViewHost, selected: string, nameFor: (id: string) => string) {
    const layout = everydayThermostatLayout(host._config);
    const scrolls = layout === "scroll";
    return html`<nav class="thermostat-navigation" data-layout=${layout} aria-label=${host._t("climateCardManagedClimate")}>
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
        ${repeat(this.entityIds, id => id, id => html`<button type="button" data-thermostat=${id}
          aria-pressed=${String(id === selected)}
          @click=${() => scrolls ? this.thermostatScroll.choose(id) : this.selectThermostat(id)}>${nameFor(id)}</button>`)}
      </div>
      ${scrolls ? html`<button type="button" disabled class="thermostat-scroll-arrow thermostat-next"
        aria-label=${host._t("everydayNextThermostat")} @click=${() => this.thermostatScroll.advance(1)}>
        <ha-icon icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
      </button>` : nothing}
    </nav>`;
  }

  private selectThermostat(id: string) {
    if (this.entityId === id || !this.entityIds.includes(id)) return;
    if (this.dialog) this.closeDialog();
    dismissInlineHelpWithin(this);
    for (const picker of this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]")) picker.open = false;
    this.host?._clearOverviewTimelineDetail();
    this.selectedId = id;
  }

  private haloDirection(c: EverydayContext): string {
    if (!c.available || (c.mode === "off" && !c.override && c.runtime?.state !== "preconditioning")) return "off";
    const direction = c.runtime?.state === "preconditioning" || c.override?.kind === "boost"
      ? c.runtime?.preconditioning_offset?.direction ?? c.runtime?.target_hvac_mode ?? c.runtime?.hvac_mode : undefined;
    if (direction === "heat" || direction === "cool") return direction;
    if (c.action === "heating" || c.action === "preheating") return "heat";
    if (c.action === "cooling") return "cool";
    if (c.action === "idle") return "idle";
    return c.mode === "heat" || c.mode === "cool" ? c.mode : "idle";
  }

  private motionDirection(c: EverydayContext, halo: string): "heat" | "cool" | undefined {
    if (!c.available || c.mode === "off" || c.override?.kind === "pause" || c.action === "idle") return;
    if (c.action === "heating" || c.action === "preheating") return "heat";
    if (c.action === "cooling") return "cool";
    if (c.action === c.mode && (c.runtime?.state === "preconditioning" || c.override?.kind === "boost")
      && (halo === "heat" || halo === "cool")) return halo;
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

  private renderTarget(host: VelairViewHost, c: EverydayContext, motion?: "heat" | "cool") {
    // The displayed editable value is the same equipment target that +/− will step.
    const target = c.owner === "automatic" && !c.blocked
      && c.available && c.mode !== "off" ? climateCardTarget(c.device, c.zone?.target_format_policy) : this.targetForDisplay(c);
    return html`<div class="target-surface">
      ${motion ? html`<velair-everyday-motion aria-hidden="true" .direction=${motion}
        .boost=${c.override?.kind === "boost"} .preparing=${c.runtime?.state === "preconditioning"}></velair-everyday-motion>` : nothing}
      ${target?.kind === "range"
        ? html`<div class="target-range">
            ${this.renderStepper(host, c, "target_temp_low", target.low)}
            ${this.renderStepper(host, c, "target_temp_high", target.high)}
          </div>`
        : this.renderStepper(host, c, "temperature", target?.temperature)}
    </div>`;
  }

  private renderStepper(host: VelairViewHost, c: EverydayContext, field: ClimateCardTargetField, value?: number) {
    const unit = host._temperatureUnit(c.entityId);
    const label = host._t(field === "temperature" ? "targetTemperature" : field === "target_temp_low" ? "climateCardLowerTarget" : "climateCardUpperTarget");
    const editable = c.owner === "manual" ? c.canControl : c.canEnterManual;
    const state = climateCardNativeTargetState(c.device);
    const policyLocked = c.canEnterManual && value !== undefined && Boolean(state) && climateCardKeepsAutomatic(c.zone);
    const policyLabel = host._t("externalChangeKeepAutomatic");
    const step = (direction: -1 | 1) => {
      const stepLabel = host._t(direction > 0 ? "climateCardIncreaseTarget" : "climateCardDecreaseTarget");
      const actionLabel = field === "temperature" ? stepLabel : `${stepLabel} · ${label}`;
      const symbol = direction > 0 ? "+" : "−";
      if (policyLocked) {
        const id = `keep-automatic-${field}-${direction > 0 ? "increase" : "decrease"}`;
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
      const payload = value !== undefined && editable ? climateCardTargetPayload(
        state, field, direction, unit,
        host._entityTemperatureStep(c.entityId), c.zone?.target_format_policy,
      ) : undefined;
      return html`<button type="button" class="step" aria-label=${actionLabel}
        ?disabled=${!payload} @click=${() => {
          if (payload) void host._adjustClimateCardTarget(c.entityId, field, direction, true);
        }}>${symbol}</button>`;
    };
    return html`<div class="target-stepper" role="group" aria-label=${label}>
      ${step(-1)}
      <div class="setpoint" aria-live="polite">${field !== "temperature" ? html`<small>${host._t(field === "target_temp_low" ? "minimumShort" : "maximumShort")}</small>` : nothing}
        <strong>${value === undefined ? "—" : html`${this.number(host, value)}<span>${unit}</span>`}</strong>
      </div>
      ${step(1)}
    </div>`;
  }

  private renderMeasurements(host: VelairViewHost, c: EverydayContext) {
    const showTemperature = host._config.everyday_show_temperature !== false;
    const showHumidity = host._config.everyday_show_humidity !== false;
    const comfort = host._config.everyday_show_comfort !== false ? c.data?.comfort?.[c.entityId] : undefined;
    if (!showTemperature && !showHumidity && !comfort?.enabled) return nothing;
    const { current_temperature: room, current_humidity: humidity } = c.state?.attributes ?? {};
    return html`<div class="measurements">
      ${showTemperature ? this.renderMeasurement("temperature", "mdi:thermometer", host._t("currentTemperature"),
        c.available && typeof room === "number" && Number.isFinite(room) ? this.temperature(host, room, c.entityId) : "—") : nothing}
      ${showHumidity ? this.renderMeasurement("humidity", "mdi:water-percent", host._t("currentHumidity"),
        c.available && typeof humidity === "number" && Number.isFinite(humidity) ? `${this.number(host, humidity)} %` : "—") : nothing}
      ${comfort?.enabled ? this.renderComfort(host, comfort) : nothing}
    </div>`;
  }

  private renderComfort(host: VelairViewHost, comfort: ComfortAssessment) {
    const comfortKey = `comfortCondition${comfort.condition.split("_").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join("")}` as TranslationKey;
    return html`<button class="measurement comfort-help" data-tone=${comfortAccent(comfort)} type="button"
        aria-label=${host._t("comfort")} aria-controls="comfort" aria-describedby="comfort" aria-expanded="false"
        @focus=${inlineHelpAnchorHandlers.focus} @focusout=${inlineHelpAnchorHandlers.focusout}
        @pointerenter=${inlineHelpAnchorHandlers.pointerenter} @pointerleave=${inlineHelpAnchorHandlers.pointerleave}
        @pointercancel=${inlineHelpAnchorHandlers.pointercancel} @click=${inlineHelpAnchorHandlers.click}
        @keydown=${inlineHelpAnchorHandlers.keydown}><ha-icon icon="mdi:sofa" aria-hidden="true"></ha-icon></button>
      ${renderInlineHelpTooltip("comfort", undefined, host._t(comfortKey))}`;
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
    if (assist?.status !== "assisting" && assist?.status !== "holding" && !preparing && !hasError && !override) return nothing;
    return html`<div class="indicators">
      ${assist?.status === "assisting" || assist?.status === "holding" ? this.help("assist", "mdi:thermometer-auto",
        `${host._t("roomSensorAssistBadge")} · ${host._t(assist.status === "assisting" ? "climateCardRoomAssistAssisting" : "climateCardRoomAssistHolding")}`, "info") : nothing}
      ${preparing ? this.help("preparing", "mdi:clock-fast", c.runtime?.target_when
        ? host._t("everydayPreparingBy", { time: this.clockTime(host, c.runtime.target_when) }) : host._t("preconditioning"), "preparing") : nothing}
      ${hasError ? this.help("error", "mdi:alert-circle-outline", errorIssues.length
        ? host._t("diagnosticsStatusWithIssues", { status: host._t("diagnosticsStatusError"),
          issues: [...new Set(errorIssues.map(issue => issueText(host, issue.code)))].join(" · ") })
        : host._t("diagnosticsStatusError"), "bad") : nothing}
      ${override ? this.renderOverride(host, c, override) : nothing}
    </div>`;
  }

  private help(id: string, icon: string, label: string, tone: string) {
    const buttonId = `${id}-trigger`;
    return html`<span class="indicator">
      <button class="indicator-button" data-tone=${tone} id=${buttonId} type="button" aria-label=${label}
        aria-controls=${id} aria-expanded="false" @focus=${inlineHelpAnchorHandlers.focus}
        @focusout=${inlineHelpAnchorHandlers.focusout} @pointerenter=${inlineHelpAnchorHandlers.pointerenter}
        @pointerleave=${inlineHelpAnchorHandlers.pointerleave} @pointercancel=${inlineHelpAnchorHandlers.pointercancel}
        @click=${inlineHelpAnchorHandlers.click} @keydown=${inlineHelpAnchorHandlers.keydown}>
        <ha-icon icon=${icon} aria-hidden="true"></ha-icon>
      </button>
      ${renderInlineHelpTooltip(id, buttonId, label)}
    </span>`;
  }

  private renderOverride(host: VelairViewHost, c: EverydayContext, override: Override) {
    const { kind, until } = override;
    const enabled = kind === "manual" ? c.canResumeManual : kind === "pause" ? c.localPause && !c.busy : !c.busy;
    const content = html`<ha-icon icon=${ACTION_ICONS[kind]} aria-hidden="true"></ha-icon>
      <strong>${host._t(kind === "pause" ? "pauseActive" : ACTION_LABELS[kind])}</strong>
      ${until ? html`<span>${this.eventTime(host, until)}</span>` : nothing}`;
    return enabled ? html`<button class="override" type="button" data-kind=${kind} aria-haspopup="dialog"
        @click=${(event: MouseEvent) => this.openDialog(kind, event.currentTarget as HTMLElement)}>
      ${content}<ha-icon class="chevron" icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
    </button>` : html`<span class="override" data-kind=${kind}>${content}</span>`;
  }

  private renderMode(host: VelairViewHost, c: EverydayContext) {
    if (!c.available) return html`<div class="mode">${host._t("climateCardUnavailable")}</div>`;
    const modeLabel = host._modeLabel(c.mode);
    const editable = c.owner === "manual" ? c.canControl
      : c.canBoost || c.canEnterManual && c.modes.includes("off");
    const modes = c.owner === "automatic"
      ? c.modes.filter(mode => mode === c.mode || (mode === "off" ? c.canEnterManual : c.canBoost))
      : c.modes;
    const tone = c.action === "cooling" ? "cool" : c.action === "heating" || c.action === "preheating" ? "heat" : "muted";
    return html`<div class="mode">
      ${this.help("operation", climateCardModeIcon(c.mode), host._hvacActionLabel(c.action), tone)}
      ${editable && modes.some(mode => mode !== c.mode) ? this.renderModePicker(
        host, c.mode, [...new Set([c.mode, ...modes])], (requested, trigger) => {
          if (c.owner === "manual") void host._setClimateCardHvacMode(c.entityId, requested);
          else this.openDialog(requested === "off" ? "manual" : "boost", trigger, requested);
        },
      ) : html`<span>${modeLabel}</span>`}
      ${c.owner === "external" ? html`<small>${host._t("climateCardExternalControl")}</small>` : nothing}
    </div>`;
  }

  private renderModePicker(
    host: VelairViewHost,
    selected: string,
    modes: string[],
    choose: (mode: string, trigger: HTMLElement) => void,
    inDialog = false,
    disabled = false,
  ) {
    return this.renderChoicePicker({
      id: "mode", label: host._t("mode"), value: selected, choose, inDialog, disabled,
      choices: modes.map(mode => ({
        value: mode, label: mode ? host._modeLabel(mode) : host._t("keepMode"),
        icon: mode ? climateCardModeIcon(mode) : "mdi:sync",
      })),
    });
  }

  private renderCommands(host: VelairViewHost, c: EverydayContext) {
    const actions = everydayClimateConfiguredActions(host._config);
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
    if (!choices.length) return nothing;
    return this.renderChoicePicker({
      id: "commands", label: host._t("everydayActions"), inDialog: false, disabled: c.busy,
      triggerIcon: "mdi:format-list-bulleted",
      choices,
      choose: (value, trigger) => {
        if (value === "manual" || value === "boost" || value === "pause") {
          this.openDialog(value, trigger);
          return;
        }
        const index = Number(value.slice("script-".length));
        const action = actions[index];
        if (action?.type === "script") void host._runClimateCardScriptAction(action, index);
      },
    });
  }

  private renderChoicePicker<Value extends string>({
    id, label, value, choices, choose, triggerIcon, inDialog = true, disabled = false,
  }: ChoicePicker<Value>) {
    const selected = choices.find(choice => choice.value === value);
    const triggerLabel = selected?.shortLabel ?? selected?.label ?? value;
    return html`<details class="choice-picker" data-picker=${id} ?data-in-dialog=${inDialog}
      @toggle=${this.syncChoiceDismissal}
      @focusout=${(event: FocusEvent) => {
        const picker = event.currentTarget as HTMLDetailsElement;
        if (!event.relatedTarget || !picker.contains(event.relatedTarget as Node)) picker.open = false;
      }}
      @keydown=${this.handleChoicePickerKey}>
      <summary aria-label=${selected ? `${label} · ${selected.label}` : label}
        aria-disabled=${String(disabled)} tabindex=${disabled ? -1 : nothing}
        @click=${(event: MouseEvent) => {
          if (disabled) { event.preventDefault(); return; }
          this.placeChoiceOptions(event.currentTarget as HTMLElement, choices.length);
        }}>
        ${inDialog && selected?.icon ? html`<ha-icon class="choice-icon" data-value=${value} icon=${selected.icon} aria-hidden="true"></ha-icon>` : nothing}
        ${triggerIcon ? html`<ha-icon class="choice-trigger-icon" icon=${triggerIcon} aria-hidden="true"></ha-icon><span>${label}</span>`
          : html`<span>${triggerLabel}</span><ha-icon class="chevron" icon="mdi:chevron-down" aria-hidden="true"></ha-icon>`}
      </summary>
      <div class="choice-options" role="group" aria-label=${label}>
        ${choices.map(choice => html`<button class="selection-row" type="button" data-value=${choice.value}
          title=${choice.title ?? nothing} style=${choice.color ? `--choice-icon-color:${choice.color}` : nothing}
          aria-current=${choice.value === value ? "true" : nothing} ?data-icon=${Boolean(choice.icon)}
          ?disabled=${disabled || choice.disabled === true} @click=${(event: Event) => {
            const picker = (event.currentTarget as HTMLElement).closest<HTMLDetailsElement>("details")!;
            const trigger = picker.querySelector<HTMLElement>("summary")!;
            picker.open = false;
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

  private placeChoiceOptions(trigger: HTMLElement, count: number) {
    const picker = trigger.closest<HTMLDetailsElement>("details")!;
    if (picker.open) return;
    for (const open of this.renderRoot.querySelectorAll<HTMLDetailsElement>(".choice-picker[open]")) open.open = false;
    const bounds = trigger.getBoundingClientRect();
    const viewport = this.ownerDocument.defaultView!;
    const card = picker.closest(".everyday")!.getBoundingClientRect();
    const dialog = picker.closest(".dialog")?.getBoundingClientRect();
    const surface = dialog ?? card;
    const below = Math.min(viewport.innerHeight, surface.bottom) - bounds.bottom;
    const above = bounds.top - Math.max(0, surface.top);
    const rowHeight = viewport.matchMedia?.("(pointer: coarse)")?.matches ? 44 : 38;
    const opensUp = below < Math.min(232, count * (rowHeight + 3) + 20) && above > below;
    picker.toggleAttribute("data-opens-up", opensUp);
    picker.style.setProperty("--choice-menu-height", `${Math.max(0, Math.min(232, (opensUp ? above : below) - 12))}px`);
    if (!dialog) {
      dismissInlineHelpWithin(this);
      const center = (bounds.left + bounds.right) / 2;
      picker.style.setProperty("--choice-room-left", `${center - Math.max(card.left, 0) - 4}px`);
      picker.style.setProperty("--choice-room-right", `${Math.min(card.right, viewport.innerWidth) - center - 4}px`);
    }
  }

  private handleChoicePickerKey(event: KeyboardEvent) {
    const picker = event.currentTarget as HTMLDetailsElement;
    const trigger = picker.querySelector<HTMLElement>('summary:not([aria-disabled="true"])');
    if (!trigger) return;
    if (event.key === "Escape" && picker.open) {
      event.preventDefault();
      event.stopPropagation();
      picker.open = false;
      trigger.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const options = [...picker.querySelectorAll<HTMLButtonElement>(".choice-options button:not(:disabled)")];
    if (!options.length) return;
    event.preventDefault();
    this.placeChoiceOptions(trigger, options.length);
    picker.open = true;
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
    const marker = timelineNowMarker(now, timeZone);
    const schedule = effectiveClimateSchedule(c.data, c.entityId);
    return html`<section class="timeline" aria-label=${host._t("todayTimeline")} @click=${this.refreshTimelineDetail}
      @keydown=${(event: KeyboardEvent) => {
        if (event.key !== "Escape" || !host._overviewTimelineDetail) return;
        host._clearOverviewTimelineDetail();
        this.requestUpdate();
      }}>
      <div class="overview-timeline-rows" style=${`--overview-now-left: ${marker.left}%`}>
        <div class="overview-timeline-axis">
          ${[0, 6, 12, 18, 24].map(hour => html`<span data-collision=${axisCollision(Math.abs(hour * 60 - marker.minute)) ?? nothing}>
            ${String(hour).padStart(2, "0")}
          </span>`)}
          <div class="overview-timeline-now-label" aria-label=${host._t("currentTime", { time: marker.label })}>${marker.label}</div>
        </div>
        ${renderOverviewTimelineTrack(host, c.entityId, schedule?.[weekday] ?? [], schedule, weekday, timeZone, {
          formatTemperature: value => this.temperature(host, value, c.entityId),
        })}
        <div class="overview-timeline-now-line" aria-hidden="true"></div>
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

  private openDialog(page: Action, source: HTMLElement, requestedMode?: string) {
    const host = this.host;
    const entityId = this.entityId;
    if (!host || !entityId || this.busy) return;
    const c = this.context(host, entityId);
    dismissInlineHelpWithin(this);
    host._clearOverviewTimelineDetail();
    this.returnFocus = source;
    this.turnOff = page === "manual" && requestedMode === "off";
    this.boostFromModePicker = page === "boost" && Boolean(requestedMode);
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
      const current = this.targetForDisplay(c);
      const mode = requestedMode
        ?? (c.override?.kind === "boost" ? c.runtime?.target_hvac_mode ?? c.runtime?.hvac_mode : undefined)
        ?? (c.boostModes.includes(c.mode) ? c.mode : c.boostModes[0]);
      if (mode && c.boostModes.includes(mode)) host._updateClimateCardBoostOption("hvacMode", mode);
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
      this.renderRoot.querySelector<HTMLElement>(".dialog h3")?.focus();
    });
  }

  private closeDialog(returnToCommands = false) {
    const action = this.dialog;
    const source = this.returnFocus;
    this.host?._cancelClimateCardBoost();
    this.host?._cancelClimateCardPause();
    this.dialog = undefined;
    this.dialogEntityId = undefined;
    this.boostFromModePicker = false;
    this.formError = undefined;
    this.returnFocus = undefined;
    void this.updateComplete.then(() => {
      if (this.dialog) return;
      if (!source?.isConnected || source.matches(':disabled, [aria-disabled="true"]')) {
        this.renderRoot.querySelector<HTMLElement>('[data-picker="commands"] summary[aria-disabled="false"]')?.focus();
        return;
      }
      const commands = source.closest<HTMLDetailsElement>('details[data-picker="commands"]');
      if (returnToCommands && commands) {
        const options = commands.querySelectorAll<HTMLButtonElement>(".selection-row");
        this.placeChoiceOptions(source, options.length);
        commands.open = true;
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
    return html`<div class="backdrop" @click=${(event: MouseEvent) => {
      if (!this.busy && event.target === event.currentTarget) this.closeDialog();
    }}>
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" data-page=${page}
        aria-busy=${String(this.busy)} @keydown=${this.dialogKeydown}>
        <header class="dialog-header">
          <span class="dialog-symbol" aria-hidden="true"><ha-icon icon=${ACTION_ICONS[page]}></ha-icon></span>
          <div class="dialog-heading"><p>${name}</p><h3 id="dialog-title" tabindex="-1">${title}</h3></div>
          <button type="button" class="dialog-close" aria-label=${host._t("close")} ?disabled=${this.busy}
            @click=${() => this.closeDialog()}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
        </header>
        ${this.renderDialogBody(host, c, page)}
      </section>
    </div>`;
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
    const canApply = page === "boost" ? Boolean(boost && c.canBoost && !boostError && !timeError)
      : page === "pause" ? c.localPause || Boolean(pause && c.canPause && !timeError)
        : c.canEnterManual || c.canResumeManual;
    const label: TranslationKey = page === "manual" ? c.owner === "manual" ? "resumeAutomaticControl" : this.turnOff ? "off" : "manualAdjustment"
      : page === "pause" && c.localPause ? "resume" : "apply";
    const summary = page === "manual"
      ? host._t(c.owner === "manual" ? "everydayResumeDescription" : this.turnOff ? "everydayTurnOffManualDescription" : "everydayEnterManualDescription")
      : page === "pause" && c.localPause ? host._t("everydayResumeDescription")
        : page === "boost" && !boost && c.override?.kind === "boost" ? host._t("boostActive") : undefined;
    const end = minutes === undefined || indefinite ? undefined
      : new Date((this.now ?? host._currentTimelineNow()).getTime() + minutes * 60000).toISOString();
    const canCancelBoost = page === "boost" && c.override?.kind === "boost";
    const formats = boost ? targetFormatsForEntity(c.data, c.entityId, c.device, boost.hvacMode) : undefined;
    return html`<form class="adjustment" novalidate @submit=${(event: SubmitEvent) => {
      event.preventDefault();
      if (canApply && !c.busy) void this.applyAction(host, c, page, minutes, offset);
    }}>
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
        ${this.renderModePicker(host, boost.hvacMode ?? "", ["", ...c.boostModes], mode => {
          host._updateClimateCardBoostOption("hvacMode", mode);
          this.requestUpdate();
        }, true, c.busy)}
      </div>` : nothing}
      ${pause ? html`<div class="field"><span class="field-label">${host._t("profilePauseAction")}</span>
        ${this.renderChoicePicker({
          id: "pause-action", label: host._t("profilePauseAction"), value: pause.action, disabled: c.busy,
          choices: [
            { value: "none", label: host._t("profilePauseKeep") },
            { value: "turn_off", label: host._t("profilePauseTurnOff") },
          ],
          choose: action => {
            host._updateClimateCardPause("action", action);
            this.requestUpdate();
          },
        })}
      </div>` : nothing}
      ${showDuration ? this.renderDuration(host, c, indefinite, timeError) : nothing}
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
      <footer class="form-actions">
        <button type="button" ?disabled=${c.busy} @click=${this.back}>${host._t("cancel")}</button>
        ${canCancelBoost ? html`<button type="button" class="stop" ?disabled=${c.busy}
          @click=${() => void this.runAction(host, () => host._runClimateCardService("cancel-boost", c.entityId))}>${host._t("cancelBoost")}</button>` : nothing}
        ${boost || pause || page === "manual" || c.localPause && page === "pause"
          ? html`<button type="submit" class="apply" ?disabled=${!canApply || c.busy}>${host._t(label)}</button>` : nothing}
      </footer>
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

  private renderDuration(host: VelairViewHost, c: EverydayContext, inactive: boolean, invalid: boolean) {
    const hoursShort = host._t("everydayDurationHoursShort");
    const minutesShort = host._t("everydayDurationMinutesShort");
    const disabled = c.busy || inactive;
    return html`<div class="field">
      <label class="field-label" for="duration-amount">${host._t("everydayDurationAmount")}</label>
      <div class="duration">
        <input id="duration-amount" type="text" .value=${live(this.durationAmount)}
          inputmode=${this.durationUnit === "hours" ? "decimal" : "numeric"} ?disabled=${disabled}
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

  private applyAction(host: VelairViewHost, c: EverydayContext, page: Action, minutes?: number, offset?: number) {
    const id = c.entityId;
    if (page === "boost" && minutes !== undefined) {
      host._updateClimateCardBoost("durationMinutes", String(minutes));
      return this.runAction(host, () => host._runClimateCardService("boost", id, { temperatureOffset: offset }));
    }
    if (page === "pause") {
      if (minutes !== undefined && !c.localPause) host._updateClimateCardPause("durationMinutes", String(minutes));
      return this.runAction(host, () => host._runClimateCardService(c.localPause ? "resume" : "pause", id,
        { pauseId: EVERYDAY_CLIMATE_PAUSE_ID }));
    }
    if (page === "manual") {
      return this.runAction(host, async () => {
        if (c.owner === "manual") await host._resumeAutomaticControl(id);
        else {
          await host._enterManualAdjustment(id);
          if (this.turnOff && !host._error) await host._setClimateCardHvacMode(id, "off");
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
