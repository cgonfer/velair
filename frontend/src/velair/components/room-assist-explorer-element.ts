import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { VelairApiClient } from "../api/client";
import { controlUnitId, controlUnitName, controlUnitState } from "../domain/control-units";
import { climateRequiresRangeTarget, climateSupportedModes, configurationTargetFormatPolicy } from "../domain/climate";
import { preconditioningSettings } from "../domain/preconditioning";
import { equipmentShutdownSecondsValid, equipmentShutdownStatusKey, isEquipmentShutdownTime } from "../domain/equipment-shutdown";
import { convertAbsoluteTemperature } from "../domain/temperature-units";
import { roomAssistScheduledProtection, type RoomAssistScheduledProtection } from "../domain/room-assist";
import { ROOM_ASSIST_PREVIEW_FIELDS, ROOM_ASSIST_PREVIEW_LABELS, roomAssistPreviewConvertPatch, roomAssistPreviewDomain, roomAssistPreviewHasEffect, roomAssistPreviewPatch, roomAssistPreviewSameOutput, roomAssistPreviewSignature, roomAssistPreviewStageKey } from "../domain/room-assist-preview";
import type { VelairViewHost } from "../host-types";
import type { TranslationKey } from "../translations";
import type { HomeAssistant, PreconditioningSettings, RoomAssistPreviewCursor, RoomAssistPreviewExample, RoomAssistPreviewField, RoomAssistPreviewFrame, RoomAssistPreviewResponse, ScheduleResponse } from "../types";
import { handleDialogKeydown } from "../views/documentation-links";
import { observePanelDialogAlignment } from "../views/panel-dialog-alignment";
import "./room-assist-graph-element";
import type { VelairRoomAssistGraph } from "./room-assist-graph-element";

const QUESTIONS = [
  { id:"timing", icon:"mdi:thermometer-lines", title:"roomAssistPreviewNeedTiming", help:"roomAssistPreviewTimingHelp", fields:["room_sensor_assist_deadband","room_sensor_assist_braking_level"] },
  { id:"shutdown", icon:"mdi:power", title:"equipmentShutdownPreviewQuestion", help:"equipmentShutdownPreviewHelp", fields:["room_sensor_assist_shutdown_enabled","room_sensor_assist_minimum_on_seconds","room_sensor_assist_minimum_off_seconds"] },
  { id:"response", icon:"mdi:tune", title:"roomAssistPreviewNeedResponse", help:"roomAssistPreviewResponseHelp", fields:["room_sensor_assist_minimum_margin","room_sensor_assist_max_delta"] },
  { id:"withdrawal", icon:"mdi:hand-back-right-outline", title:"roomAssistPreviewNeedWithdrawal", help:"roomAssistPreviewWithdrawalHelp", fields:["room_sensor_assist_withdrawal_margin"] },
  { id:"limit", icon:"mdi:shield-outline", title:"roomAssistPreviewNeedLimit", help:"roomAssistPreviewLimitHelp", fields:["room_sensor_assist_target_limit_enabled"] },
  { id:"updates", icon:"mdi:timer-outline", title:"roomAssistPreviewNeedUpdates", help:"roomAssistPreviewUpdatesHelp", fields:["room_sensor_assist_debounce_seconds"] },
] as const;
const FRAME_DURATION = 1100;
const FIELD_HELP: Record<RoomAssistPreviewField,TranslationKey> = {
  room_sensor_assist_deadband:"roomAssistPreviewBandFieldHelp", room_sensor_assist_braking_level:"roomAssistPreviewBrakingFieldHelp",
  room_sensor_assist_minimum_margin:"roomAssistPreviewRequestFieldHelp", room_sensor_assist_withdrawal_margin:"roomAssistPreviewWithdrawalFieldHelp",
  room_sensor_assist_max_delta:"roomAssistPreviewMaximumFieldHelp", room_sensor_assist_target_limit_enabled:"roomAssistPreviewLimitFieldHelp",
  room_sensor_assist_debounce_seconds:"roomAssistPreviewDelayFieldHelp",
  room_sensor_assist_shutdown_enabled:"equipmentShutdownHelp",
  room_sensor_assist_minimum_on_seconds:"equipmentShutdownMinimumOnHelp",
  room_sensor_assist_minimum_off_seconds:"equipmentShutdownMinimumOffHelp",
};

/** Local trial only. Playback displays backend-computed frames; Apply is the only write. */
export class VelairRoomAssistExplorer extends LitElement {
  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) data?: ScheduleResponse;
  @property({ attribute: false }) availableFields: readonly RoomAssistPreviewField[] = ROOM_ASSIST_PREVIEW_FIELDS;
  @property() entityId = "";
  @state() private _opened = false;
  @state() private _field: RoomAssistPreviewField = "room_sensor_assist_deadband";
  @state() private _variant: "current" | "trial" = "trial";
  @state() private _draft?: PreconditioningSettings;
  @state() private _preview?: RoomAssistPreviewResponse;
  @state() private _loading = false;
  @state() private _pausedCursor?: RoomAssistPreviewCursor;
  @state() private _saving = false;
  @state() private _stale = false;
  @state() private _error = "";
  @state() private _exampleError = "";
  @state() private _exampleDetailsOpen = false;
  @state() private _index = 0;
  @state() private _playing = false;
  @state() private _reducedMotion = false;
  @state() private _question?: string;
  @state() private _transitionMs = 0;
  private _saved?: PreconditioningSettings;
  private _revision = 0;
  private _capturedUnit = "°C";
  private _signature = "";
  private _owner = "";
  private _mode?: "heat" | "cool";
  private _example: RoomAssistPreviewExample = {};
  private _invalidExample:Partial<Record<keyof RoomAssistPreviewExample,string>> = {};
  private _domain?: { low:number; high:number };
  private _effectIndexes:number[] = [];
  private _protections?:Record<"current"|"trial",(RoomAssistScheduledProtection|undefined)[]>;
  private _generation = 0;
  private _calculationCursor?: RoomAssistPreviewCursor;
  private _editingExample = false;
  private _cyclePosition?: { index:number; cursor?:RoomAssistPreviewCursor; field?:RoomAssistPreviewField };
  private _timer?: ReturnType<typeof setTimeout>;
  private _deadline = 0;
  private _remaining = 0;
  private _playbackGeneration = 0;
  private _positionGeneration = 0;
  private _backdropPressed = false;
  private _alignmentCleanup?: () => void;
  private _trigger?: HTMLElement;
  private _motion?: MediaQueryList;
  private _motionChanged = (event: MediaQueryListEvent) => { this._reducedMotion = event.matches; if (event.matches) this._stop(); };
  private _visibilityChanged = () => { if (document.hidden) this._pause(); };

  static styles = css`
    ${typographyBase}
    :host { display:block; min-width:0; color:var(--primary-text-color); }
    * { box-sizing:border-box; }
    button,input,select { font:inherit; color:inherit; }
    button { cursor:pointer; }
    button:disabled { opacity:.5; cursor:default; }
    button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible { outline:2px solid var(--primary-color); outline-offset:3px; }
    .entry { display:inline-flex; align-items:center; justify-content:center; gap:7px; padding:8px 12px; border:1px solid var(--divider-color); border-radius:7px; color:var(--primary-color); background:var(--card-background-color); font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; min-height:44px; }
    ha-icon { --mdc-icon-size:18px; }
    /* Keep fixed-position chip help anchored to the viewport, without a dialog transform. */
    dialog { --ra-explorer-dialog-width:min(980px,calc(100% - 32px),var(--ra-explorer-dialog-container-width,980px)); position:fixed; inset:0; left:calc(var(--ra-explorer-dialog-center,50vw) - var(--ra-explorer-dialog-width) / 2); right:auto; margin:auto 0; height:fit-content; color:var(--primary-text-color); background:var(--card-background-color,#fff); border:1px solid var(--divider-color); border-radius:12px; padding:0; overflow:hidden; width:var(--ra-explorer-dialog-width); max-width:calc(100vw - 24px); max-height:calc(100dvh - 32px); }
    dialog::backdrop { background:rgba(0,0,0,.5); }
    .layout { display:flex; flex-direction:column; max-height:calc(100dvh - 34px); }
    header,footer { display:flex; align-items:center; gap:12px; padding:16px 20px; flex-shrink:0; }
    header { border-bottom:1px solid var(--divider-color); }
    header div { flex:1; min-width:0; }
    h2 { margin:0; font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; line-height:1.35; }
    header small { display:block; margin-top:4px; }
    .body { overflow-x:hidden; overflow-y:auto; scrollbar-gutter:stable; min-width:0; min-height:0; padding:16px 20px; display:grid; grid-template-columns:minmax(0,1fr); grid-auto-rows:max-content; align-content:start; gap:16px; overscroll-behavior:contain; }
    p { margin:0; font-size: ${fontSize.body}; line-height:1.5; }
    small,.muted { color:var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height:1.5; }
    .switcher button,.stages button { border:1px solid var(--divider-color); border-radius:7px; padding:6px 9px; background:transparent; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; min-height:34px; }
    .switcher button[aria-pressed=true],.stages button[aria-current=step] { color:var(--primary-color); border-color:var(--primary-color); background:color-mix(in srgb,var(--primary-color) 9%,transparent); }
    label { display:grid; gap:6px; min-width:0; font-size: ${fontSize.body}; }
    input[type=number],select { width:100%; min-width:0; min-height:38px; border:1px solid var(--divider-color); border-radius:6px; padding:8px; background:var(--secondary-background-color); }
    .select-wrap { display:block; position:relative; min-width:0; }
    .select-wrap select { appearance:none; padding-right:30px; border-radius:8px; text-overflow:ellipsis; }
    .select-wrap::after { border:solid var(--secondary-text-color); border-radius:1px; border-width:0 2px 2px 0; content:""; height:7px; width:7px; pointer-events:none; position:absolute; right:11px; top:50%; transform:translateY(-62%) rotate(45deg); transition:transform 120ms ease; }
    .select-wrap:has(select:open)::after { transform:translateY(-28%) rotate(225deg); }
    .select-wrap:has(select:disabled)::after { opacity:.55; }
    select:disabled { cursor:default; opacity:.55; }
    .field { display:grid; gap:4px; }
    .field-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(90px,180px); gap:12px; align-items:center; }
    .field-row label { gap:3px; }
    .field-control { justify-self:stretch; }
    .field-control ha-switch { float:inline-end; }
    .number { display:flex; align-items:center; gap:8px; }
    .number span { white-space:nowrap; font-size: ${fontSize.secondary}; }
    .link { border:0; color:var(--primary-color); background:transparent; padding:3px 0; justify-self:start; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; min-height:30px; }
    .preview { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; min-width:0; }
    .preview-toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; }
    .preview-toolbar label { display:flex; align-items:center; gap:10px; }
    .preview-toolbar .select-wrap { width:110px; min-width:110px; }
    .preview-slot { min-height:340px; }
    .preview-placeholder { min-height:340px; display:grid; place-items:center; border:1px solid var(--divider-color); border-radius:8px; }
    .preview[data-loading=true],.preview.invalid { opacity:.65; }
    .switcher,.transport,.stages { display:flex; gap:5px; align-items:center; flex-wrap:wrap; }
    .icon-button { display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border:1px solid var(--divider-color); border-radius:7px; background:transparent; padding:6px; }
    .transport input { min-width:70px; flex:1; accent-color:var(--primary-color); }
    .transport { flex-wrap:nowrap; }
    .transport .step { white-space:nowrap; font-size: ${fontSize.secondary}; min-width:48px; text-align:end; }
    .feedback { display:flex; align-items:center; gap:10px; min-height:62px; padding:10px 12px; border:1px solid color-mix(in srgb,var(--primary-color) 25%,var(--divider-color)); border-radius:8px; background:color-mix(in srgb,var(--primary-color) 6%,var(--card-background-color)); }
    .feedback > ha-icon { color:var(--primary-color); flex:0 0 18px; }
    .feedback-copy { display:grid; gap:3px; min-width:0; }
    .feedback-copy small { font-size: ${fontSize.compact}; font-weight: ${fontWeight.semibold}; }
    .feedback-copy p { display:flex; align-items:center; font-size: ${fontSize.secondary}; }
    .preview > .feedback .feedback-copy > p { min-height:2lh; }
    .preview > .feedback .room-decision { min-height:1lh; }
    .effect-navigation { font-size: ${fontSize.secondary}; color:var(--secondary-text-color); }
    .preview-support { display:grid; align-items:start; }
    .preview-support > * { grid-area:1/1; }
    .preview-support > [aria-hidden=true] { visibility:hidden; }
    @media(max-width:768px) {
      .preview > .feedback .feedback-copy > p { min-height:3lh; }
      .preview > .feedback .room-decision { min-height:2lh; }
    }
    .compact-result { display:none; border-top:1px solid var(--divider-color); padding-top:12px; }
    .compact-result dl { grid-template-columns:minmax(0,1fr) minmax(0,1fr); margin:8px 0; }
    .compact-result dd { text-align:start; }
    .compact-result .feedback { min-height:0; margin-top:8px; }
    .scope { font-size: ${fontSize.secondary}; color:var(--secondary-text-color); }
    @media(max-width:768px) { .compact-result { display:block; } }
    .notice { padding:10px 12px; border:1px solid var(--divider-color); border-radius:7px; background:var(--secondary-background-color); font-size: ${fontSize.body}; line-height:1.5; }
    .error { color:var(--error-color); }
    .stale { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
    details { border:1px solid var(--divider-color); border-radius:8px; padding:10px 12px; }
    summary { cursor:pointer; font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; }
    .questions { display:grid; gap:8px; }
    .questions h3 { margin:0 0 2px; }
    .question { padding:0; border-radius:6px; }
    .question summary { padding:8px 10px; min-height:44px; line-height:1.4; display:flex; align-items:center; gap:8px; list-style:none; color:var(--primary-text-color); background:var(--secondary-background-color); border-radius:5px; }
    .question summary::-webkit-details-marker { display:none; }
    .question summary::marker { content:""; }
    .question summary > span { flex:1; min-width:0; }
    .question summary > ha-icon:first-child { color:var(--primary-color); flex:0 0 18px; }
    .question summary .chevron { flex:0 0 18px; color:var(--secondary-text-color); transition:transform 120ms ease; }
    .question[open] summary { border-bottom:1px solid var(--divider-color); border-radius:5px 5px 0 0; }
    .question[open] summary .chevron { transform:rotate(180deg); }
    .question-content { padding:12px; display:grid; gap:14px; }
    .question-content > p { color:var(--secondary-text-color); font-size: ${fontSize.secondary}; }
    .example-data { display:grid; gap:8px; margin-top:8px; }
    .examples { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
    .examples p { grid-column:1/-1; }
    .changes { border:1px solid var(--divider-color); border-radius:8px; overflow:hidden; }
    .changes h3 { margin:0; padding:10px 12px; background:var(--secondary-background-color); border-bottom:1px solid var(--divider-color); }
    .change-table { display:grid; }
    .change-head,.change-row { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 18px minmax(0,1fr); align-items:center; column-gap:12px; padding:9px 12px; }
    .change-head { font-size: ${fontSize.compact}; color:var(--secondary-text-color); }
    .change-head > span:not(:first-child) { text-align:center; }
    .change-row { border-top:1px solid var(--divider-color); font-size: ${fontSize.secondary}; }
    .change-label { min-width:0; overflow-wrap:anywhere; }
    .change-value { padding:6px 8px; border:1px solid var(--divider-color); border-radius:6px; text-align:center; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
    .change-value.before { color:var(--secondary-text-color); }
    .change-value.after { color:var(--primary-text-color); font-weight: ${fontWeight.semibold}; background:color-mix(in srgb,var(--primary-color) 7%,var(--card-background-color)); border-color:color-mix(in srgb,var(--primary-color) 30%,var(--divider-color)); }
    .change-row > ha-icon { color:var(--secondary-text-color); --mdc-icon-size:16px; }
    h3 { margin:0 0 8px; font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; }
    dl { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:8px 18px; font-size: ${fontSize.secondary}; margin:0; }
    dt { color:var(--secondary-text-color); }
    dd { margin:0; text-align:end; overflow-wrap:anywhere; }
    footer { border-top:1px solid var(--divider-color); justify-content:flex-end; background:var(--card-background-color); }
    .action { min-height:38px; border:1px solid var(--divider-color); border-radius:7px; padding:8px 14px; background:transparent; }
    .primary { color:var(--text-primary-color,#fff); border-color:var(--primary-color); background:var(--primary-color); }
    .delay { display:grid; gap:12px; }
    .delay ul { display:grid; gap:6px; padding:0; margin:0; list-style:none; }
    .delay li { display:flex; justify-content:space-between; gap:12px; padding:8px 10px; border:1px solid var(--divider-color); border-radius:6px; font-size: ${fontSize.secondary}; opacity:.5; }
    .delay li.elapsed { opacity:1; border-color:color-mix(in srgb,var(--primary-color) 45%,var(--divider-color)); }
    @media(max-width:600px) { dialog { max-width:calc(100vw - 16px); max-height:calc(100dvh - 16px); } .layout { max-height:calc(100dvh - 18px); } header,footer { padding:12px; } .body { padding:14px 12px; gap:16px; } .examples.range,.field-row { grid-template-columns:minmax(0,1fr); } .field-control ha-switch { float:none; } .change-head,.change-row { grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr); gap:8px; } .change-head .change-setting { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap; } .change-label { grid-column:1/-1; } .feedback { min-height:92px; } }
    @media(max-width:560px) { dialog { --ra-explorer-dialog-width:calc(100% - 16px); } }
    @media(prefers-reduced-motion:reduce) { .question summary .chevron,.select-wrap::after { transition:none; } }
  `;

  private t(key: TranslationKey, values?: Record<string, string | number>) { return this.host!._t(key, values); }
  private get _hass() { return this.hass ?? this.host?.hass; }
  private get _data() { return this.data ?? this.host?._data; }
  private get _fields() { return this.availableFields.filter(field => ROOM_ASSIST_PREVIEW_FIELDS.includes(field)); }
  private get _patch() { return this._saved && this._draft ? roomAssistPreviewPatch(this._saved, this._draft, this._fields) : {}; }
  private get _delayView() { return this._field === "room_sensor_assist_debounce_seconds"; }
  private get _delayTimes() { return [...new Set([...(this._preview?.delay.current.events ?? []), ...(this._preview?.delay.trial.events ?? [])].map(event => event.time))].sort((a,b) => a-b); }
  private get _length() { return this._delayView ? this._delayTimes.length : Math.min(this._preview?.frames.current.length ?? 0, this._preview?.frames.trial.length ?? 0); }
  private get _frame() { return this._preview?.frames[this._variant][this._index]; }
  private get _unit() { return this._preview?.context.temperature_unit ?? this._capturedUnit; }
  private temperature(value: number) { return `${Number(value.toFixed(6)).toLocaleString(this.host?._language?.() ?? "en", { maximumFractionDigits:6 })} ${this._unit}`; }
  private value(field: RoomAssistPreviewField, settings: PreconditioningSettings) {
    const value = settings[field];
    return value === null ? this.t("roomAssistPreviewInherited") : typeof value === "boolean" ? this.t(value ? "enabled" : "roomSensorStatusDisabled")
      : field === "room_sensor_assist_braking_level" ? this.t(value === "high" ? "roomSensorAssistBrakingHigh" : value === "moderate" ? "roomSensorAssistBrakingModerate" : "roomSensorAssistBrakingDefault")
      : (field === "room_sensor_assist_debounce_seconds" || isEquipmentShutdownTime(field)) ? `${value} s` : this.temperature(value as number);
  }

  public async open(field?: RoomAssistPreviewField) {
    if (!this.host || !this._hass || !this._fields.length || this._saving) return;
    this._trigger = (this.shadowRoot?.activeElement ?? (this.getRootNode() as ShadowRoot).activeElement) as HTMLElement | undefined;
    this._field = field && this._fields.includes(field) ? field : this._fields[0];
    this._question = field ? QUESTIONS.find(question => question.fields.some(value => value === field))?.id : undefined;
    this._exampleDetailsOpen=false;
    this._opened = true; this._variant = "trial"; this._index = 0;
    const owner=controlUnitId(this._data,this.entityId),climate=controlUnitState(this._data,this._hass,owner);
    const modes=climateSupportedModes(climate).filter((mode):mode is "heat"|"cool"=>mode === "heat" || mode === "cool");
    const effective=this._data?.room_sensor_assist?.[owner]?.effective_hvac_mode ?? climate?.state;
    this._mode=modes.includes(effective as "heat"|"cool") ? effective as "heat"|"cool" : modes[0];
    this._example = {}; this._invalidExample={}; this._preview = undefined; this._error = ""; this._exampleError=""; this._editingExample=false; this._stale = false;
    this._cyclePosition = undefined; this._calculationCursor = undefined;
    this._draft = undefined;
    this._motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    this._reducedMotion = this._motion?.matches ?? false;
    this._motion?.addEventListener?.("change", this._motionChanged);
    document.addEventListener("visibilitychange", this._visibilityChanged);
    this._captureSaved();
    await this.updateComplete;
    if (!this.isConnected || !this._opened) return;
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>("dialog");
    if (dialog && !dialog.open) dialog.showModal();
    this._alignmentCleanup?.();
    this._alignmentCleanup=dialog ? observePanelDialogAlignment(dialog,this,"ra-explorer-dialog") : undefined;
    if (field) dialog?.querySelector<HTMLElement>(`[data-field-editor="${field}"] input, [data-field-editor="${field}"] select, [data-field-editor="${field}"] ha-switch`)?.focus();
    void this._calculate();
  }

  private _captureSaved() {
    this._capturedUnit = this._data?.temperature_unit ?? this.host?._temperatureUnit(this.entityId) ?? "°C";
    this._saved = preconditioningSettings(this._data?.zones[controlUnitId(this._data, this.entityId)]?.preconditioning, this._capturedUnit);
    this._draft = { ...this._saved };
    this._revision = this._data?.configuration_revision ?? 0;
    this._signature = roomAssistPreviewSignature(this._data, this._hass, this.entityId);
    this._owner = controlUnitId(this._data, this.entityId);
  }
  protected updated(changed: PropertyValues) {
    if (this._opened && ((changed.has("entityId") && changed.get("entityId") !== undefined && changed.get("entityId") !== this.entityId)
      || this._owner !== controlUnitId(this._data,this.entityId))) {
      this.renderRoot.querySelector<HTMLDialogElement>("dialog")?.close(); this._closed(); return;
    }
    if (this._opened && changed.has("availableFields")) {
      if (!this._fields.length) { this.renderRoot.querySelector<HTMLDialogElement>("dialog")?.close(); this._closed(); return; }
      if (!this._fields.includes(this._field)) this._chooseField(this._fields[0]);
    }
    if (this._opened && !this._saving && (changed.has("data") || changed.has("hass") || changed.has("entityId"))) {
      if (this._signature !== roomAssistPreviewSignature(this._data, this._hass, this.entityId)) {
        this._stale = true; this._generation++; this._loading = false; this._stop();
      }
    }
  }
  disconnectedCallback() { this._cleanup(); super.disconnectedCallback(); }
  private get _graph() { return this.renderRoot.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph"); }
  private _pause() {
    if (!this._playing) { this._playbackGeneration++; return; }
    this._remaining = Math.max(0, this._deadline - performance.now());
    if (this._timer !== undefined) clearTimeout(this._timer);
    this._timer = undefined; this._playing = false; this._playbackGeneration++;
    this._graph?.holdExampleMotion();
    this._pausedCursor = this._captureCursor();
  }
  private _stop(holdGeometry = false) {
    const wasPlaying = this._playing;
    if (this._timer !== undefined) clearTimeout(this._timer);
    this._timer = undefined; this._playing = false; this._remaining = 0;
    this._playbackGeneration++;
    if (holdGeometry) {
      if (wasPlaying || this._pausedCursor) { this._graph?.holdExampleMotion(); this._pausedCursor = this._captureCursor(); }
      else this._graph?.pauseExampleMotion();
    } else { this._pausedCursor = undefined; this._transitionMs = 0; this._graph?.finishExampleMotion(); }
  }
  private _cleanup() {
    this._stop(); this._generation++; this._opened = false; this._backdropPressed = false;
    this._alignmentCleanup?.(); this._alignmentCleanup=undefined;
    this._motion?.removeEventListener?.("change", this._motionChanged);
    document.removeEventListener("visibilitychange", this._visibilityChanged);
  }
  private _closed() { this._cleanup(); if (this._trigger?.isConnected) this._trigger.focus(); }
  private _close() { if (!this._saving) this.renderRoot.querySelector<HTMLDialogElement>("dialog")?.close(); }
  private _requestClose() {
    if (!this._opened || this._saving) return;
    const focused=this.shadowRoot?.activeElement;
    let draft=this._draft;
    // Escape can arrive before a number editor's change event. Inspect its
    // visible value without committing it or requesting another preview.
    if (focused instanceof HTMLInputElement) {
      const field=focused.closest<HTMLElement>("[data-field-editor]")?.dataset.fieldEditor as RoomAssistPreviewField | undefined;
      if (field && draft && this._fields.includes(field)) {
        const raw=focused.value.trim();
        draft={...draft,[field]:raw === "" ? Number.NaN : Number(raw)};
      }
    }
    const patch=this._saved && draft ? roomAssistPreviewPatch(this._saved,draft,this._fields) : {};
    if (Object.keys(patch).length && !window.confirm(this.t("discardUnsavedChanges"))) return;
    this._close();
  }
  private _isBackdrop(event: MouseEvent) {
    if (event.target !== event.currentTarget) return false;
    const bounds=(event.currentTarget as HTMLDialogElement).getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
  }
  private _backdropClick(event: MouseEvent) {
    event.stopPropagation();
    const dismiss=this._backdropPressed && this._isBackdrop(event);
    this._backdropPressed=false;
    if (dismiss) this._requestClose();
  }
  private _refresh() {
    if (Object.keys(this._invalidExample).length && !this._stale) { this._error=this._exampleError=this.t("roomAssistPreviewInvalidNumber");return; }
    let cursor = this._captureCursor();
    this._stop(); const patch = this._patch;
    const sourceUnit=this._unit, targetUnit=this._data?.temperature_unit ?? this.host?._temperatureUnit(this.entityId) ?? sourceUnit;
    const preservePreview=!this._stale && sourceUnit === targetUnit
      && this._signature === roomAssistPreviewSignature(this._data,this._hass,this.entityId);
    Object.assign(patch, roomAssistPreviewConvertPatch(patch, sourceUnit, targetUnit));
    this._example=Object.fromEntries(Object.entries(this._example).map(([field,value])=>[field,Math.round(convertAbsoluteTemperature(value,sourceUnit,targetUnit)*1e6)/1e6]));
    if (cursor) cursor={...cursor,room_temperature:convertAbsoluteTemperature(cursor.room_temperature,sourceUnit,targetUnit)};
    if (this._cyclePosition) this._cyclePosition.cursor=cursor;
    if (!preservePreview) this._preview=undefined;
    this._captureSaved();
    this._draft = { ...this._saved!, ...patch }; this._stale = false; this._error = "";
    void this._calculate(cursor);
  }
  private _validationError(): string {
    if (Object.keys(this._invalidExample).length) return this.t("roomAssistPreviewInvalidNumber");
    if (!this._draft) return "";
    const maximum = this._unit === "°F" ? 18 : 10;
    for (const field of this._fields) {
      const value = this._draft[field];
      if (typeof value !== "number") continue;
      const max = isEquipmentShutdownTime(field) ? 86400 : field === "room_sensor_assist_debounce_seconds" ? 300 : field === "room_sensor_assist_deadband" ? this._unit === "°F" ? 9 : 5 : maximum;
      const min = field === "room_sensor_assist_max_delta" ? .1 : 0;
      if (isEquipmentShutdownTime(field) && !equipmentShutdownSecondsValid(value)) return this.t("equipmentShutdownTimeValidation");
      if (!Number.isFinite(value) || value < min || value > max) return this.t("roomAssistPreviewInvalidNumber");
    }
    if (Math.max(this._draft.room_sensor_assist_minimum_margin ?? 0, this._draft.room_sensor_assist_withdrawal_margin ?? this._draft.room_sensor_assist_minimum_margin ?? 0) > this._draft.room_sensor_assist_max_delta) return this.t("roomSensorAssistMinimumMarginValidation");
    if (this._draft.room_sensor_assist_shutdown_enabled && this._draft.room_sensor_assist_deadband <= 0) return this.t("equipmentShutdownRequiresBand");
    if (this._draft.room_sensor_assist_braking_level !== "default" && this._draft.room_sensor_assist_deadband <= 0) return this.t("roomSensorAssistBrakingRequiresBand");
    return "";
  }
  private _captureCursor(): RoomAssistPreviewCursor | undefined {
    if (this._delayView) return this._cyclePosition?.cursor;
    if (this._loading && this._calculationCursor) return this._calculationCursor;
    if (this._pausedCursor) return this._pausedCursor;
    const frame = this._frame;
    if (!frame || !this._preview) return this._calculationCursor;
    const room = this._graph?.displayedExampleRoomTemperature() ?? frame.room_temperature;
    if (!Number.isFinite(room)) return undefined;
    const frames = this._preview.frames[this._variant];
    const tip = frames.reduce((best,candidate,index) => this._preview!.context.hvac_mode === "heat"
      ? candidate.room_temperature > frames[best].room_temperature ? index : best
      : candidate.room_temperature < frames[best].room_temperature ? index : best, 0);
    return {room_temperature:room,leg:frame.leg ?? (this._index > tip ? "return" : "outbound")};
  }
  private async _calculate(cursor?: RoomAssistPreviewCursor) {
    if (!this._opened || this._stale || !this._hass) return;
    const resumePlayback = this._playing;
    this._stop(Boolean(cursor)); const error = this._validationError();
    this._calculationCursor = cursor;
    const playbackGeneration = this._playbackGeneration;
    const positionGeneration = this._positionGeneration;
    const generation = ++this._generation;
    if (error) { this._error = error; this._loading = false;if(!this._preview)this._exampleDetailsOpen=true; return; }
    this._loading = true; this._error = "";
    try {
      const response = await new VelairApiClient(this._hass).previewRoomSensorAssist({ entity_id:this.entityId,
        ...(this._mode ? { hvac_mode:this._mode } : {}), preconditioning:this._patch, example:this._example, expected_revision:this._revision,
        ...(cursor ? {cursor} : {}) });
      if (generation !== this._generation || !this._opened || this._stale) return;
      if (this._signature !== roomAssistPreviewSignature(this._data, this._hass, this.entityId)) { this._stale = true; return; }
      this._domain = roomAssistPreviewDomain(response);
      this._transitionMs = 0; this._graph?.finishExampleMotion();
      this._preview = response; this._saved = response.settings.current; this._draft = { ...response.settings.trial };
      this._exampleError=""; this._editingExample=false;
      this._effectIndexes=response.frames.current.flatMap((frame,index)=>response.frames.trial[index] && roomAssistPreviewHasEffect(frame,response.frames.trial[index]) ? [index] : []);
      this._protections={current:[],trial:[]};
      for (const variant of ["current","trial"] as const) this._protections[variant]=response.frames[variant].map(frame=>roomAssistScheduledProtection(frame,{computed:true,direction:response.context.hvac_mode,demand:frame.demand,target:frame.thresholds.target}));
      this._revision = response.configuration_revision; this._mode = response.context.hvac_mode;
      this._example = { ...(response.context.temperature === undefined ? {} : { temperature:response.context.temperature }),
        ...(response.context.target_temp_low === undefined ? {} : { target_temp_low:response.context.target_temp_low }),
        ...(response.context.target_temp_high === undefined ? {} : { target_temp_high:response.context.target_temp_high }), climate_temperature:response.context.climate_temperature };
      if (response.cursor && positionGeneration === this._positionGeneration && !this._delayView) this._index = response.cursor.index;
      if (response.cursor && this._delayView && this._cyclePosition?.cursor
        && this._cyclePosition.cursor.leg === response.cursor.leg && this._cyclePosition.cursor.room_temperature === response.cursor.room_temperature) this._cyclePosition.index = response.cursor.index;
      this._index = Math.max(0, Math.min(this._index, this._length - 1));
    } catch (error) {
      if (generation === this._generation && this._opened) {
        this._error = this._message(error, "roomAssistPreviewLoadError");
        if (this._editingExample) this._exampleError=this._error;
        if (this._editingExample || !this._preview) this._exampleDetailsOpen=true;
      }
    } finally {
      if (generation === this._generation) {
        this._loading = false;
        if (resumePlayback && playbackGeneration === this._playbackGeneration && !document.hidden && !this._error && !this._stale && this._opened) void this._play();
      }
    }
  }
  private _message(error: unknown, fallback: TranslationKey) { return error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : this.t(fallback); }
  private _edit(field: RoomAssistPreviewField, value: number | boolean | string | null) {
    const cursor = this._captureCursor();
    this._field = field; this._variant = "trial";
    this._draft = { ...this._draft!, [field]:value }; void this._calculate(cursor);
  }
  private _chooseField(field: RoomAssistPreviewField) {
    const changedView = this._delayView !== (field === "room_sensor_assist_debounce_seconds");
    const fromDelay = this._delayView;
    if (changedView && !fromDelay) this._cyclePosition={index:this._index,cursor:this._captureCursor(),field:this._field};
    this._stop(!changedView); this._field = field;
    this._question = QUESTIONS.find(question => question.fields.some(value => value === field))?.id;
    if (changedView) {
      this._positionGeneration++;
      this._index = fromDelay ? this._cyclePosition?.index ?? 0 : 0;
      const cursor = fromDelay ? this._cyclePosition?.cursor : undefined;
      if (cursor && this._frame && (Math.abs(this._frame.room_temperature-cursor.room_temperature)>.000001 || (this._frame.leg && this._frame.leg!==cursor.leg))) void this._calculate(cursor);
    }
  }
  private _returnToCycle() {
    const previous=this._cyclePosition?.field;
    const field=previous && previous !== "room_sensor_assist_debounce_seconds" && this._fields.includes(previous)
      ? previous : this._fields.find(field=>field !== "room_sensor_assist_debounce_seconds") ?? "room_sensor_assist_deadband";
    this._chooseField(field); this._question=undefined;
  }
  private _seeChange() {
    const index=this._effectIndexes.find(index=>index>this._index) ?? this._effectIndexes[0];
    if (index !== undefined) this._seek(index);
  }
  private _seek(index: number) { this._positionGeneration++; this._stop(); this._index = Math.max(0, Math.min(this._length - 1, index)); }
  private _switchVariant(variant:"current"|"trial") {
    const cursor = this._captureCursor();
    this._positionGeneration++; this._stop(true); this._variant = variant;
    if (!this._delayView && cursor && this._frame && (this._loading || Math.abs(this._frame.room_temperature-cursor.room_temperature)>.000001)) void this._calculate(cursor);
    else this._stop();
  }
  private _restartExample() {
    this._editingExample=true;
    this._positionGeneration++; this._cyclePosition=undefined; this._index=0;
    void this._calculate();
  }
  private _editExample(field:keyof RoomAssistPreviewExample,raw:string) {
    if (!raw.trim() || !Number.isFinite(Number(raw))) {
      this._invalidExample={...this._invalidExample,[field]:raw};
      this._exampleDetailsOpen=true;
      this._stop();this._error=this._exampleError=this.t("roomAssistPreviewInvalidNumber");this._generation++;this._loading=false;return;
    }
    const invalid={...this._invalidExample};delete invalid[field];this._invalidExample=invalid;
    this._example={...this._example,[field]:Number(raw)};this._restartExample();
  }
  private async _advance(generation: number) {
    if (!this._opened || !this._playing || generation !== this._playbackGeneration) return;
    if (this._index >= this._length - 1) { this._stop(); return; }
    this._transitionMs = this._delayView ? 0 : FRAME_DURATION;
    this._index++;
    this._deadline = performance.now() + FRAME_DURATION;
    await this.updateComplete;
    await this._graph?.updateComplete;
    if (generation !== this._playbackGeneration || !this._playing) {
      if (!this._playing && this._remaining > 0) this._graph?.pauseExampleMotion();
      return;
    }
    this._deadline = performance.now() + FRAME_DURATION;
    this._timer = setTimeout(() => { void this._advance(generation); }, FRAME_DURATION);
  }
  private async _play() {
    if (this._playing) { this._pause(); return; }
    if (this._reducedMotion || this._loading || this._stale || this._error || this._length < 2) return;
    this._playing = true;
    this._pausedCursor = undefined;
    const generation = ++this._playbackGeneration;
    this._graph?.resumeExampleMotion();
    if (this._remaining > 0) {
      const remaining = this._remaining; this._remaining = 0;
      this._deadline = performance.now() + remaining;
      this._timer = setTimeout(() => { void this._advance(generation); }, remaining);
      return;
    }
    if (this._index >= this._length - 1) {
      this._transitionMs = 0; this._index = 0;
      await this.updateComplete; await this._graph?.updateComplete;
    }
    void this._advance(generation);
  }
  private async _apply() {
    const patch = this._patch;
    if (!this._hass || this._saving || this._loading || this._stale || this._error || !this._preview || !Object.keys(patch).length) return;
    if (this._signature !== roomAssistPreviewSignature(this._data, this._hass, this.entityId)) { this._stale = true; return; }
    this._stop(); this._saving = true; this._error = "";
    try {
      const data = await new VelairApiClient(this._hass).updateZonePreconditioning(this.entityId, patch, this._revision);
      this.host!._applyScheduleData(data); this._saving = false; this._close();
    } catch (error) { this._error = this._message(error, "roomAssistPreviewSaveError"); }
    finally { this._saving = false; }
  }

  private _renderField(field: RoomAssistPreviewField = this._field) {
    const draft = this._draft!;
    const label = ROOM_ASSIST_PREVIEW_LABELS[field];
    const disabled = this._saving || this._stale;
    const number = draft[field] ?? draft.room_sensor_assist_minimum_margin ?? 0;
    const maximum = this._unit === "°F" ? 18 : 10;
    const max = isEquipmentShutdownTime(field) ? 86400 : field === "room_sensor_assist_debounce_seconds" ? 300 : field === "room_sensor_assist_deadband" ? this._unit === "°F" ? 9 : 5 : maximum;
    const id = `trial-${field}`;
    return html`<div class="field" data-field-editor=${field}><div class="field-row"><label for=${id}><span>${this.t(label)}</span>
      <small id=${`${id}-description`}>${this.t(field === "room_sensor_assist_withdrawal_margin" && draft[field] == null ? "roomAssistPreviewInheritedFieldHelp" : FIELD_HELP[field])}</small></label><span class="field-control">
      ${field === "room_sensor_assist_braking_level" ? html`<span class="select-wrap"><select id=${id} aria-describedby=${`${id}-description`} .value=${draft.room_sensor_assist_braking_level ?? "default"} ?disabled=${disabled} @change=${(event: Event) => this._edit(field,(event.target as HTMLSelectElement).value)}>
        ${(["default","moderate","high"] as const).map(level => html`<option value=${level} .selected=${(draft.room_sensor_assist_braking_level ?? "default") === level}>${this.t(level === "high" ? "roomSensorAssistBrakingHigh" : level === "moderate" ? "roomSensorAssistBrakingModerate" : "roomSensorAssistBrakingDefault")}</option>`)}
      </select></span>` : (field === "room_sensor_assist_target_limit_enabled" || field === "room_sensor_assist_shutdown_enabled") ? html`<ha-switch id=${id} aria-describedby=${`${id}-description`} .checked=${Boolean(draft[field])} .disabled=${disabled}
        aria-label=${this.t(label)} .accessibleLabel=${this.t(label)} @change=${(event: Event) => this._edit(field,Boolean((event.target as HTMLInputElement).checked))}></ha-switch>`
        : html`<span class="number"><input id=${id} aria-describedby=${`${id}-description`} type="number" .value=${String(number)} min=${field === "room_sensor_assist_max_delta" ? ".1" : "0"} max=${String(max)} step=${field === "room_sensor_assist_debounce_seconds" || isEquipmentShutdownTime(field) ? "1" : field === "room_sensor_assist_deadband" || field === "room_sensor_assist_max_delta" ? ".1" : String(this._preview?.context.step ?? .1)} ?disabled=${disabled}
          @change=${(event: Event) => { const raw=(event.target as HTMLInputElement).value.trim(); this._edit(field,raw === "" ? Number.NaN : Number(raw)); }} /><span>${field === "room_sensor_assist_debounce_seconds" || isEquipmentShutdownTime(field) ? "s" : this._unit}</span></span>`}
    </span></div>
    ${field === "room_sensor_assist_withdrawal_margin" ? html`
      <button class="link" type="button" ?disabled=${disabled || draft[field] == null} @click=${()=>this._edit(field,null)}>${this.t("roomSensorAssistWithdrawalReset")}</button>` : nothing}
    ${field === "room_sensor_assist_braking_level" ? html`<small>${this.t("roomAssistPreviewHighSteps",{steps:draft.room_sensor_assist_high_braking_steps ?? 2})}</small>` : nothing}</div>`;
  }
  private _output(frame?: RoomAssistPreviewFrame) {
    if (frame?.equipment_shutdown?.enabled && frame.equipment_shutdown.applicable && frame.equipment_shutdown.requested_hvac_mode === "off") return this.host!._modeLabel("off");
    return frame?.applied_temperature !== undefined && frame.applied_temperature !== null ? this.temperature(frame.applied_temperature)
    : frame?.applied_target_temp_low !== undefined && frame.applied_target_temp_low !== null && frame?.applied_target_temp_high !== undefined && frame.applied_target_temp_high !== null
      ? `${this.temperature(frame.applied_target_temp_low)} – ${this.temperature(frame.applied_target_temp_high)}` : "—"; }
  private _sameReason(current:RoomAssistPreviewFrame,trial:RoomAssistPreviewFrame):string {
    const visible=this._variant === "current" ? current : trial;
    if (visible.target_limit?.active) return this.t("roomSensorAssistTargetLimitApplied");
    if (trial.limited_by) return this.t("raGraphContextPhysicalLimit");
    if ((this._field === "room_sensor_assist_minimum_margin" && trial.minimum_margin?.selected === "withdrawal" && !trial.minimum_margin.withdrawal_inherited)
      || (this._field === "room_sensor_assist_withdrawal_margin" && trial.minimum_margin?.selected === "request")) return this.t("roomAssistPreviewOtherPhase");
    if (this._field === "room_sensor_assist_max_delta" && typeof current.assist_delta === "number" && typeof trial.assist_delta === "number"
      && Math.abs(current.assist_delta) < this._preview!.settings.current.room_sensor_assist_max_delta
      && Math.abs(trial.assist_delta) < this._preview!.settings.trial.room_sensor_assist_max_delta) return this.t("roomAssistPreviewMaximumNotBinding");
    if (this._field === "room_sensor_assist_target_limit_enabled" && trial.target_limit?.reason === "within_limit") return this.t("roomSensorAssistTargetLimitReady");
    if (trial.minimum_margin?.limited_by === "step") return this.t("roomSensorAssistMinimumMarginStep");
    if ((this._field === "room_sensor_assist_minimum_margin" || this._field === "room_sensor_assist_withdrawal_margin")
      && trial.minimum_margin?.configured === 0) return this.t("roomAssistPreviewMarginZero");
    if ((this._field === "room_sensor_assist_minimum_margin" || this._field === "room_sensor_assist_withdrawal_margin") && trial.minimum_margin) {
      const setpoint=trial.reference_setpoint?.applied_temperature ?? trial.applied_temperature
        ?? (this._preview?.context.reference === "low" ? trial.applied_target_temp_low : this._preview?.context.reference === "high" ? trial.applied_target_temp_high : undefined);
      const sign=(trial.direction === "heat" ? 1 : -1)*(trial.minimum_margin.selected === "withdrawal" ? -1 : 1);
      if (typeof setpoint === "number" && (trial.minimum_margin.selected === "request" || trial.minimum_margin.selected === "withdrawal")
        && (setpoint-trial.climate_temperature)*sign >= trial.minimum_margin.configured-.000001) return this.t("roomAssistPreviewMarginCovered");
    }
    return this.t("roomAssistPreviewSame");
  }
  private _roomDecision(frame:RoomAssistPreviewFrame) {
    return this.t("roomAssistPreviewRoomDecision",{room:this.t("raGraphRoom"),action:this.t(frame.demand ? "roomAssistPreviewStopAction" : "roomAssistPreviewResumeAction"),
      temperature:this.temperature(frame.demand ? frame.thresholds.stop_temperature : frame.thresholds.start_temperature)});
  }
  private _protectionSummary(protection:RoomAssistScheduledProtection,variant:"current"|"trial") {
    return this.t(protection.laterCause ? "roomAssistProtectionEarlierComparison" : "roomAssistProtectionComparison",{
      variant:this.t(variant === "current" ? "roomAssistPreviewCurrent" : "roomAssistPreviewTrial"),setpoint:this.t("raGraphSetpoint"),
      protection:this.t(protection.kind === "braking" ? "raGraphBraked" : "roomAssistProtectionShort"),boundary:this.temperature(protection.boundary)});
  }
  private get _roleNames() { return {room:this.t("raGraphRoom"),equipment:this.t("raGraphEquipment"),setpoint:this.t("raGraphSetpoint")}; }
  private _demandLabel(frame:RoomAssistPreviewFrame) { return this.t(frame.demand ? frame.direction === "heat" ? "raGraphHeat" : "raGraphCool" : "raGraphNoDemand"); }
  private _renderShutdownTiming() {
    const example = this._preview?.shutdown_timing_examples?.[this._variant];
    const settings = this._preview?.settings[this._variant];
    if (!settings?.room_sensor_assist_shutdown_enabled) return html`<p class="muted">${this.t("equipmentShutdownPreviewNoChange")}</p>`;
    if (!example) return nothing;
    return html`<section class="delay" data-shutdown-timing-example>
      <h3>${this.t("equipmentShutdownPreviewTimeline")}</h3>
      <p class="muted">${this.t("equipmentShutdownPreviewTimingHelp")}</p>
      <dl><dt>${this.t("equipmentShutdownMinimumOn")}</dt><dd>${example.minimum_on_seconds} s</dd>
        <dt>${this.t("equipmentShutdownMinimumOff")}</dt><dd>${example.minimum_off_seconds} s</dd></dl>
      <ul>${example.events.map(event=>html`<li class="elapsed"><span>${this.t(equipmentShutdownStatusKey({
        enabled:true, applicable:true, reason:null, status:event.status, thermal_demand:event.thermal_demand,
        requested_hvac_mode:event.requested_hvac_mode, observed_hvac_mode:null, pending_until:null,
      }))}<br><small>${this.t("equipmentShutdownRequestedMode")}: ${this.host!._modeLabel(event.requested_hvac_mode)}</small></span>
        <strong>${this.t("equipmentShutdownPreviewElapsed",{seconds:event.time})}</strong></li>`)}</ul>
    </section>`;
  }

  private _renderDelay() {
    const delay = this._preview!.delay[this._variant], time = this._delayTimes[this._index] ?? 0;
    return html`<section class="delay" data-delay-example><h3>${this.t("roomAssistPreviewDelay")}</h3>
      <dl><dt>${this.t("roomAssistPreviewDelayConfigured")}</dt><dd>${delay.configured} s</dd><dt>${this.t("roomAssistPreviewDelayEffective")}</dt><dd>${delay.effective} s</dd></dl>
      ${delay.other_zone_limited ? html`<p>${this.t("roomAssistPreviewDelayOther")}</p>` : nothing}
      <ul>${delay.events.map(event=>html`<li class=${event.time<=time ? "elapsed" : ""}><span>${this.t(event.type === "reading" ? "roomAssistPreviewDelayReading" : "roomAssistPreviewDelayRecalculation")}${event.type === "reading" && event.reading !== undefined ? ` ${event.reading + 1}` : ""}</span><strong>${event.time} s</strong></li>`)}</ul>
      <p class="muted">${this.t("roomAssistPreviewDelayHelp")}</p>
      <button class="link" type="button" @click=${()=>this._returnToCycle()}>${this.t("roomAssistPreviewReturnCycle")}</button></section>`;
  }
  private _renderMode(modes: readonly string[], disabled: boolean) {
    return html`<label>${this.t("roomAssistPreviewMode")}<span class="select-wrap"><select data-example-mode .value=${this._mode ?? modes[0] ?? ""} ?disabled=${disabled || !modes.length}
      @change=${(event:Event)=>{this._mode=(event.target as HTMLSelectElement).value as "heat"|"cool";this._invalidExample={};this._restartExample();}}>
      ${modes.map(mode=>html`<option value=${mode} .selected=${(this._mode ?? modes[0]) === mode}>${this.host!._modeLabel(mode)}</option>`)}</select></span></label>`;
  }
  private _renderFeedback(frame:RoomAssistPreviewFrame|undefined,current:RoomAssistPreviewFrame,trial:RoomAssistPreviewFrame,compact=false) {
    if (this._delayView || !frame || !this._preview) return nothing;
    const changed = Object.keys(this._patch).length > 0;
    const settings = this._preview.settings[this._variant];
    const currentProtection=this._protections?.current[this._index],trialProtection=this._protections?.trial[this._index];
    const sameProtection=currentProtection && trialProtection && currentProtection.kind === trialProtection.kind
      && Math.abs(currentProtection.boundary-trialProtection.boundary)<.000001 && currentProtection.laterCause === trialProtection.laterCause;
    const comparedVariants=sameProtection ? [this._variant] : ["current","trial"] as const;
    const comparedProtectionText=comparedVariants.map(variant=>{
      const model=this._protections?.[variant][this._index];return model ? ` ${this._protectionSummary(model,variant)}` : "";
    }).join("");
    const thresholds = {start:this.temperature(frame.thresholds.start_temperature),stop:this.temperature(frame.thresholds.stop_temperature)};
    const text = this._loading ? this.t("roomAssistPreviewLoading") : this._error || this._stale ? this.t("roomAssistPreviewLastCalculated")
      : this._pausedCursor ? this.t("roomAssistPreviewPausedTransition",{temperature:this.temperature(Math.round(this._pausedCursor.room_temperature*100)/100)})
      : changed && current.demand !== trial.demand && roomAssistPreviewSameOutput(current,trial)
        ? this.t("roomAssistPreviewDemandDifference",{...this._roleNames,current:this._demandLabel(current),trial:this._demandLabel(trial)})+comparedProtectionText
      : comparedProtectionText ? changed && !roomAssistPreviewSameOutput(current,trial)
        ? this.t("roomAssistPreviewEquipmentRequest",{...this._roleNames,current:this._output(current),trial:this._output(trial)})+comparedProtectionText : comparedProtectionText.trim()
      : changed && !roomAssistPreviewSameOutput(current,trial) ? this.t("roomAssistPreviewEquipmentRequest",{...this._roleNames,current:this._output(current),trial:this._output(trial)})+comparedProtectionText
        : changed && this._field === "room_sensor_assist_deadband" ? this.t("roomAssistPreviewBandEffect",{...thresholds,band:this.temperature(settings.room_sensor_assist_deadband)})
          : changed && this._field === "room_sensor_assist_braking_level" ? this.t("roomAssistPreviewBrakingEffect",thresholds)
            : changed ? this._sameReason(current,trial)
              : this._roomDecision(frame);
    return html`<aside class="feedback" data-preview-feedback role="status" aria-live=${this._playing || compact ? "off" : "polite"}><ha-icon icon="mdi:information-outline" aria-hidden="true"></ha-icon><div class="feedback-copy">
      ${this._question || changed ? html`<small data-explained-field>${this.t(ROOM_ASSIST_PREVIEW_LABELS[this._field])}</small>` : nothing}<p>${text}</p>
      ${changed && !compact ? html`<small class="room-decision">${this._roomDecision(frame)}</small>` : nothing}
      ${this._pausedCursor && compact ? html`<small>${this.t("roomAssistPreviewPausedSample",this._roleNames)}</small>` : nothing}
      ${Object.keys(this._patch).length>1 ? html`<small>${this.t("roomAssistPreviewMultipleChanges")}</small>` : nothing}
      ${compact ? this._renderEffectNavigation(true) : nothing}
    </div></aside>`;
  }
  private _renderEffectNavigation(compact=false) {
    const current=this._preview?.frames.current[this._index],trial=this._preview?.frames.trial[this._index];
    if (this._delayView || !current || !trial || !Object.keys(this._patch).length) return nothing;
    const unavailable=Boolean(this._loading || this._error || this._stale || this._pausedCursor || roomAssistPreviewHasEffect(current,trial));
    if (compact && unavailable) return nothing;
    return html`<div class="effect-navigation" data-effect-navigation aria-hidden=${String(unavailable)} ?inert=${unavailable}>${this._effectIndexes.length
      ? html`<button class="link" type="button" ?disabled=${unavailable} @click=${()=>this._seeChange()}>${this.t("roomAssistPreviewSeeChange")}</button>`
      : html`<p>${this.t("roomAssistPreviewNoChangeInCycle",this._roleNames)}</p>`}</div>`;
  }
  private _renderCompactResult() {
    if (!this._preview) return html`<section class="compact-result"><p>${this.t(this._error ? "roomAssistPreviewLoadError" : "roomAssistPreviewLoading")}</p></section>`;
    const {current,trial}=this._preview.frames;
    const left=current[this._index],right=trial[this._index];
    return html`<section class="compact-result" data-compact-result aria-label=${this.t("roomAssistPreviewResult")}><h3>${this.t("roomAssistPreviewResult")}</h3>
      <dl>${(["current","trial"] as const).map(variant=>html`<div><dt>${this.t(variant === "current" ? "roomAssistPreviewCurrent" : "roomAssistPreviewTrial")}</dt>
        <dd>${this._delayView ? `${this._preview!.delay[variant].effective} s` : html`${this.t("raGraphSetpoint")} <strong>${this._output(this._preview!.frames[variant][this._index])}</strong>
          <p>${this._demandLabel(this._preview!.frames[variant][this._index])}</p><small>${this._roomDecision(this._preview!.frames[variant][this._index])}</small>
          ${this._protections?.[variant][this._index] ? html`<p data-variant-protection=${variant}>${this._protectionSummary(this._protections[variant][this._index]!,variant)}</p>` : nothing}`}</dd></div>`)}</dl>
      ${this._delayView ? html`<p>${this._loading ? this.t("roomAssistPreviewLoading") : this._error || this._stale ? this.t("roomAssistPreviewLastCalculated") : this.t("roomAssistPreviewDelayHelp")}</p>`
        : left && right && (Object.keys(this._patch).length || this._loading || this._error || this._stale || this._pausedCursor) ? this._renderFeedback(this._frame,left,right,true) : nothing}
    </section>`;
  }
  private _renderPreview(modes: readonly string[], disabled: boolean) {
    if (!this._preview) return html`<section class="preview preview-slot"><div class="preview-toolbar">${this._renderMode(modes,disabled)}</div>
      ${this._renderExampleInputs()}
      <div class="preview-placeholder" aria-busy=${String(this._loading)}><p class="muted">${this.t(this._error ? "roomAssistPreviewLoadError" : "roomAssistPreviewLoading")}</p></div></section>`;
    const frame = this._frame;
    const current = this._preview.frames.current[this._index], trial=this._preview.frames.trial[this._index];
    return html`<section class=${this._error || this._stale ? "preview invalid" : "preview"} aria-busy=${String(this._loading)} data-loading=${String(this._loading)}>
      <div class="preview-toolbar">${this._renderMode(modes,disabled)}<div class="switcher" aria-label=${this.t("roomAssistPreviewExample")}>
        ${(["current","trial"] as const).map(variant=>html`<button type="button" aria-pressed=${String(this._variant===variant)} @click=${()=>this._switchVariant(variant)}>${this.t(variant === "current" ? "roomAssistPreviewCurrent" : "roomAssistPreviewTrial")}</button>`)}
      </div></div>
      ${this._renderExampleInputs()}
      ${this._renderFeedback(frame,current,trial)}
      ${this._delayView ? this._renderDelay() : frame ? html`<velair-room-assist-graph .host=${this.host} .entityId=${this.entityId} .example=${{frame,context:this._preview.context}} .exampleDomain=${this._domain} .protection=${this._protections?.[this._variant][this._index] ?? null}
        @room-assist-example-motion-released=${()=>{this._pausedCursor=undefined;this._remaining=0;this._transitionMs=0;}}
        .exampleTransitionMs=${this._transitionMs} .highlight=${this._question ? this._field : undefined} .settings=${this._preview.settings[this._variant]} .language=${this.host?._language?.() ?? ""}></velair-room-assist-graph>` : nothing}
      ${this._question === "shutdown" || isEquipmentShutdownTime(this._field) ? this._renderShutdownTiming() : nothing}
      <div class="transport"><button class="icon-button" type="button" ?disabled=${this._index<=0 || this._loading || this._stale} aria-label=${this.t("roomAssistPreviewPrevious")} @click=${()=>this._seek(this._index-1)}><ha-icon icon="mdi:skip-previous"></ha-icon></button>
        <button class="icon-button" type="button" ?disabled=${this._reducedMotion || this._loading || this._stale || Boolean(this._error)} aria-label=${this.t(this._playing ? "roomAssistPreviewPause" : "roomAssistPreviewPlay")} @click=${()=>this._play()}><ha-icon icon=${this._playing ? "mdi:pause" : "mdi:play"}></ha-icon></button>
        <input aria-label=${this.t("roomAssistPreviewStep")} aria-valuetext=${this._delayView ? `${this._delayTimes[this._index] ?? 0} s` : frame ? this.t("roomAssistPreviewSliderReading",{room:this.t("raGraphRoom"),temperature:this.temperature(this._pausedCursor?.room_temperature ?? frame.room_temperature),stage:this.t(roomAssistPreviewStageKey(frame.stage))}) : ""} type="range" min="0" max=${String(Math.max(0,this._length-1))} .value=${String(this._index)} ?disabled=${this._loading || this._stale} @input=${(event: Event)=>this._seek(Number((event.target as HTMLInputElement).value))}/>
        <button class="icon-button" type="button" ?disabled=${this._index>=this._length-1 || this._loading || this._stale} aria-label=${this.t("roomAssistPreviewNext")} @click=${()=>this._seek(this._index+1)}><ha-icon icon="mdi:skip-next"></ha-icon></button>
        <span class="step">${this._delayView ? `${this._delayTimes[this._index] ?? 0} s` : `${this._index+1}/${this._length}`}</span>
      </div>
      ${!this._delayView ? html`<div class="preview-support">${this._renderEffectNavigation()}
        <p class="muted" data-paused-sample aria-hidden=${String(!this._pausedCursor)}>${this.t("roomAssistPreviewPausedSample",this._roleNames)}</p></div>` : nothing}
      ${this._reducedMotion ? html`<p class="muted">${this.t("roomAssistPreviewReducedMotion")}</p>` : nothing}
      ${this._error || this._stale ? html`<p class="muted">${this.t("roomAssistPreviewLastCalculated")}</p>` : nothing}
      ${!this._delayView && frame ? html`<div class="stages">${(["request","continuity","withdrawal","resume"] as const).map(stage=>html`<button type="button" aria-current=${frame.stage===stage ? "step" : "false"} @click=${()=>{const index=this._preview!.frames[this._variant].findIndex(frame=>frame.stage===stage); if(index>=0)this._seek(index);}}>${this.t(roomAssistPreviewStageKey(stage))}</button>`)}</div>` : nothing}
    </section>`;
  }
  private _renderQuestions() {
    return html`<section class="questions" aria-label=${this.t("roomAssistPreviewQuestions")}><h3>${this.t("roomAssistPreviewQuestions")}</h3>
      ${QUESTIONS.filter(question=>question.fields.some(field=>this._fields.includes(field))).map(question=>html`
        <details class="question" data-question=${question.id} .open=${this._question===question.id}
          @toggle=${(event:Event)=>{const opened=(event.target as HTMLDetailsElement).open;
            if(opened && this._question!==question.id) this._chooseField(question.fields.find(field=>this._fields.includes(field))!);
            else if(!opened && this._question===question.id) { if(this._delayView)this._returnToCycle();else this._question=undefined; }}}>
          <summary><ha-icon icon=${question.icon} aria-hidden="true"></ha-icon><span>${this.t(question.title)}</span><ha-icon class="chevron" icon="mdi:chevron-down" aria-hidden="true"></ha-icon></summary>
          ${this._question===question.id ? html`<div class="question-content"><p>${this.t(question.help)}</p>
            ${question.fields.filter(field=>this._fields.includes(field)).map(field=>this._renderField(field))}${this._renderCompactResult()}</div>` : nothing}
        </details>`)}</section>`;
  }
  private _renderChanges() {
    const fields = Object.keys(this._patch) as RoomAssistPreviewField[];
    if (!fields.length) return nothing;
    return html`<section class="changes"><h3>${this.t("roomAssistPreviewChanges")}</h3><div class="change-table" role="table" aria-label=${this.t("roomAssistPreviewChanges")}>
      <div class="change-head" role="row"><span class="change-setting" role="columnheader">${this.t("roomAssistPreviewSetting")}</span><span role="columnheader">${this.t("roomAssistPreviewCurrent")}</span><span aria-hidden="true"></span><span role="columnheader">${this.t("roomAssistPreviewTrial")}</span></div>
      ${fields.map(field=>html`<div class="change-row" role="row"><span class="change-label" role="rowheader">${this.t(ROOM_ASSIST_PREVIEW_LABELS[field])}</span><span class="change-value before" role="cell">${this.value(field,this._saved!)}</span><ha-icon icon="mdi:arrow-right" aria-hidden="true"></ha-icon><span class="change-value after" role="cell">${this.value(field,this._draft!)}</span></div>`)}</div></section>`;
  }
  private _renderExampleInputs() {
    const context = this._preview?.context;
    const owner=controlUnitId(this._data,this.entityId),zone=this._data?.zones[owner],state=controlUnitState(this._data,this._hass,owner);
    const mode=this._mode ?? context?.hvac_mode ?? (state?.state === "heat" || state?.state === "cool" ? state.state : climateSupportedModes(state).find(mode=>mode === "heat" || mode === "cool"));
    const policy=zone?.target_format_policy ? configurationTargetFormatPolicy(state,zone.target_format_policy) : undefined;
    const range = context?.reference != null || climateRequiresRangeTarget(state,mode,policy) || Boolean(mode && zone?.target_range_modes?.includes(mode));
    const fields = range ? (["target_temp_low","target_temp_high","climate_temperature"] as const) : (["temperature","climate_temperature"] as const);
    return html`<details data-example-details .open=${this._exampleDetailsOpen} @toggle=${(event:Event)=>{this._exampleDetailsOpen=(event.target as HTMLDetailsElement).open;}}><summary>${this.t("roomAssistPreviewExampleDetails")}</summary><div class="example-data">
      <div class=${range ? "examples range" : "examples"}>
      ${this._exampleError ? html`<p class="error" data-example-error>${this._exampleError}</p>` : nothing}
      ${fields.map(field=>html`<label>${this.t(field === "climate_temperature" ? "raGraphEquipment" : "raGraphTarget")}${field === "target_temp_low" || field === "target_temp_high" ? ` · ${this.t(field === "target_temp_low" ? "roomAssistPreviewLowerBoundary" : "roomAssistPreviewUpperBoundary")}` : ""}
        <input type="number" step="any" .value=${this._invalidExample[field] ?? (this._example[field] === undefined ? "" : String(this._example[field]))} ?disabled=${this._saving || this._stale} @change=${(event:Event)=>this._editExample(field,(event.target as HTMLInputElement).value)} /></label>`)}
      </div>
      <p class="muted">${this.t("roomAssistPreviewFrozen")}</p>${context?.illustrative_temperature || context?.illustrative_climate ? html`<p class="muted">${this.t("roomAssistPreviewIllustrative")}</p>` : nothing}
    </div></details>`;
  }
  protected render() {
    if (!this.host || !this._fields.length) return nothing;
    const disabled=this._saving || this._stale;
    const modes = this._preview?.context.available_modes ?? (controlUnitState(this._data,this._hass,controlUnitId(this._data,this.entityId))?.attributes?.hvac_modes ?? []).filter((mode:string)=>mode==="heat" || mode==="cool");
    return html`<button class="entry" type="button" data-dialog-trigger @click=${()=>this.open()}><ha-icon icon="mdi:play-circle-outline" aria-hidden="true"></ha-icon>${this.t("roomAssistPreviewOpen")}</button>
      <dialog aria-label=${this.t("roomAssistPreviewTitle")} @keydown=${handleDialogKeydown} @close=${()=>this._closed()}
        @pointerdown=${(event:PointerEvent)=>{this._backdropPressed=this._isBackdrop(event);}}
        @pointercancel=${()=>{this._backdropPressed=false;}} @click=${this._backdropClick}
        @cancel=${(event:Event)=>{event.preventDefault();this._requestClose();}}>
        ${this._opened && this._draft ? html`<div class="layout"><header><div><h2>${this.t("roomAssistPreviewTitle")}</h2><small>${controlUnitName(this._data,this._hass,this.entityId)}</small></div>
          <button class="icon-button" type="button" autofocus ?disabled=${this._saving} aria-label=${this.t("close")} @click=${()=>this._requestClose()}><ha-icon icon="mdi:close"></ha-icon></button></header>
          <div class="body">
            <p class="scope" data-preview-scope>${this.t("roomAssistPreviewBriefScope")}</p>
            ${this._stale ? html`<div class="notice stale" role="status"><span>${this.t("roomAssistPreviewStale")}</span><button class="link" type="button" @click=${()=>this._refresh()}>${this.t("roomAssistPreviewRefresh")}</button></div>` : nothing}
            ${this._loading && this._preview ? html`<p role="status">${this.t("roomAssistPreviewLoading")}</p>` : nothing}
            ${this._error ? html`<div class="notice error" role="alert"><p>${this._error}</p><button class="link" type="button" ?disabled=${this._saving} @click=${()=>this._refresh()}>${this.t("roomAssistPreviewRefresh")}</button></div>` : nothing}
            ${!modes.length ? html`<p class="notice">${this.t("roomAssistPreviewUnsupported")}</p>` : nothing}
            ${this._renderPreview(modes,disabled)}${this._renderQuestions()}
            ${this._renderChanges()}
          </div><footer><button class="action" type="button" ?disabled=${this._saving} @click=${()=>this._requestClose()}>${this.t("roomAssistPreviewDiscard")}</button>
            <button class="action primary" type="button" ?disabled=${this._saving || this._loading || this._stale || Boolean(this._error) || !this._preview || !Object.keys(this._patch).length} @click=${()=>this._apply()}>${this.t("roomAssistPreviewApply")}</button></footer></div>` : nothing}
      </dialog>`;
  }
}
if (!customElements.get("velair-room-assist-explorer")) customElements.define("velair-room-assist-explorer",VelairRoomAssistExplorer);
