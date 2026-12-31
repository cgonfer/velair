import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { controlUnitId, controlUnitIds, controlUnitName, controlUnitLabel, controlUnitState, everydayClimateEntityIds, filteredPhysicalClimateIds } from "../domain/control-units";
import { acquireLovelaceScheduleSession } from "../controllers/lovelace-schedule-sessions";
import { rawScheduleHass } from "../controllers/panel-schedule-session";
import { isRuntimeScheduleSnapshot } from "../controllers/schedule-runtime-updates";
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { LOVELACE_CARD_VIEWS, WEEKDAYS } from "../constants";
import { validClimateCardActionColor, validClimateCardActionIcon } from "../domain/climate-card-menu";
import { climateCardConfiguredActions, everydayClimateConfiguredActions, EVERYDAY_CLIMATE_COMMANDS } from "../domain/climate-card-actions";
import { climateCardPublishedHvacModes } from "../domain/climate-card-controls";
import { everydayAdvanced, everydayEditorSummaries, everydayGroup, everydaySection } from "./everyday-editor-sections";
import { everydayModeDisplay } from "../domain/everyday-information";
import { entityArea } from "../domain/entity-name";
import {
  everydayComfortHumidity, everydayExcludedHvacModes, everydayHasModeRestrictions, everydayHumidityEntity,
  everydayControlLevel, everydayQuickBoostSettings, everydayTemperatureButtons, quickBoostFirstStop,
  everydayQuickBoostDuration, everydayQuickBoostInitialMinutes, everydayQuickBoostMinutes,
  everydayThermostatLayout, everydayThermostatName, everydayThermostatTransition, everydayWindowEntities,
  MAX_DURATION_MINUTES, DEFAULT_QUICK_BOOST_CLOSE_SECONDS, MAX_QUICK_BOOST_CLOSE_SECONDS,
  MIN_QUICK_BOOST_DELAY_SECONDS, MAX_QUICK_BOOST_DELAY_SECONDS, quickBoostDelaySeconds,
} from "../domain/everyday-climate";
import {
  DEFAULT_EVERYDAY_TIMELINE_COLOR, MAX_EVERYDAY_TIMELINE_RANGES, everydayTimelineLabels, everydayTimelineMergedRange,
  everydayTimelineRangeIndex, everydayTimelineTemperatureColors, everydayTimelineTemperatureUnit,
} from "../domain/everyday-timeline";
import { dateLocale } from "../domain/formatters";
import { parseTemperatureInput } from "../domain/temperature-input";
import { convertAbsoluteTemperature } from "../domain/temperature-units";
import { dictionaryLabel, languageFromHass, translate, weekdayName } from "../i18n";
import { everydayTimelineColorStyles } from "../styles/everyday-timeline-colors";
import { informationEditorStyles, renderInformationEditor } from "./everyday-information-editor";
import { quickBoostDurationStyles, selectDurationText } from "./quick-boost-duration";
import { inlineHelpStyles } from "../styles/inline-help-styles";
import { dismissDisconnectedInlineHelp, dismissInlineHelpWithin, renderInlineHelp } from "./inline-help";
import type { SupportedLanguage, TranslationKey } from "../translations";
import type {
  ActiveSetupControls,
  ClimateCardAction,
  ClimateCardCustomAction,
  EverydayClimateAction,
  EverydayQuickBoostSettings,
  EverydayInformationItem,
  EverydayTimelineTemperatureColors,
  HomeAssistant,
  HassConnection,
  ScheduleResponse,
  VelairCardConfig,
  VelairCardView,
} from "../types";

const FIRST_WEEKDAY_CARD_VIEWS = new Set<VelairCardView>(["schedules"]);
const PHYSICAL_CLIMATE_CARD_VIEWS = new Set<VelairCardView>([
  "comfort", "overview", "overview-events", "overview-timeline", "overview-zones",
]);
const ACTIVE_SETUP_CONTROL_CARD_VIEWS = new Set<VelairCardView>(["active-setup"]);
const THERMOSTAT_FILTER_CARD_VIEWS = new Set<VelairCardView>([
  "climate-everyday",
  "comfort",
  "overview",
  "overview-boosts",
  "overview-events",
  "overview-timeline",
  "overview-zones",
  "schedules",
  "templates",
  "sensors",
  "preconditioning",
  "settings",
]);
const COMFORT_VISIBILITY_CARD_VIEWS = new Set<VelairCardView>(["comfort"]);
const COMFORT_VISIBILITY_FIELDS = [
  ["show_comfort_configuration", "comfortCardShowConfiguration"],
  ["show_comfort_temperature", "comfortCardShowTemperature"],
  ["show_comfort_humidity", "comfortCardShowHumidity"],
  ["show_comfort_co2", "comfortCardShowCo2"],
] as const;
const ROOM_ASSIST_VISIBILITY_CARD_VIEWS = new Set<VelairCardView>(["sensors"]);
const CLIMATE_CARD_VIEWS = new Set<VelairCardView>(["climate"]);
const EVERYDAY_HUMIDITY_HELP_ID = "everyday-humidity-automatic-help";
const EVERYDAY_HUMIDITY_HEADING_ID = "everyday-humidity-source";
const WINDOW_PAUSE_BLUEPRINT_URL = "https://github.com/cgonfer/velair/blob/main/docs/user/blueprints/pause-zone-for-open-windows.md";
const ROOM_ASSIST_VISIBILITY_FIELDS = [
  ["show_room_assist_switch", "roomAssistShowSwitch"],
  ["show_room_assist_sensor", "roomAssistShowSensor"],
  ["show_room_assist_deadband", "roomAssistShowDeadband"],
  ["show_room_assist_max_delta", "roomAssistShowMaxDelta"],
  ["show_room_assist_debounce", "roomAssistShowDebounce"],
  ["show_room_assist_live_status", "roomAssistShowLiveStatus"],
] as const;
type ComfortVisibilityField = typeof COMFORT_VISIBILITY_FIELDS[number][0];
type RoomAssistVisibilityField = typeof ROOM_ASSIST_VISIBILITY_FIELDS[number][0];
type CardVisibilityField = ComfortVisibilityField | RoomAssistVisibilityField;
type EditableClimateAction = ClimateCardAction | EverydayClimateAction;
type TimelineRangeEdit = { kind: "add"; limit: string; color: string } | { kind: "remove"; index: number };
type SensorOption = { id: string; label: string; context: string; areaId?: string };
const BUILT_IN_CLIMATE_ACTIONS = {
  manual: { label: "overviewControlManual", icon: "mdi:hand-back-right-outline", toggle: "everydayShowManualAction" },
  boost: { label: "boost", icon: "mdi:lightning-bolt", toggle: "climateCardShowBoostAction" },
  pause: { label: "pause", icon: "mdi:pause-circle", toggle: "climateCardShowPauseAction" },
  "planned-return": { label: "plannedReturnControls", icon: "mdi:home-clock-outline", toggle: "climateCardShowPlannedReturnAction" },
} satisfies Record<Exclude<EditableClimateAction["type"], "script">, { label: TranslationKey; icon: string; toggle: TranslationKey }>;

export class VelairCardEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @state() private _config: VelairCardConfig = {};
  @state() private _entities: string[] = [];
  private _scheduleData?: ScheduleResponse;
  @state() private _loading = false;
  @state() private _loaded = false;
  @state() private _error?: string;
  @state() private _expandedClimateAction?: number;
  @state() private _timelineRangeEdit?: TimelineRangeEdit;
  @state() private _timelineLimitError?: number;
  @state() private _selectedInformation?: EverydayInformationItem;
  private _openThermostatsInitially = true;
  private _draggedEntity?: string;
  private _scheduleLease?: ReturnType<typeof acquireLovelaceScheduleSession>;
  private _scheduleConnection?: HassConnection;
  private _detachScheduleSession?: () => void;
  private _managedLoadGeneration = 0;
  private _managedConnection?: HassConnection;
  private _managedView?: VelairCardView;
  private _resumeManagedLoad = false;

  public connectedCallback(): void {
    super.connectedCallback();
    this._resumeManagedLoad = true;
    this.requestUpdate();
  }

  public disconnectedCallback(): void {
    dismissInlineHelpWithin(this);
    this._releaseLiveScheduleSession();
    this._invalidateManagedLoad();
    super.disconnectedCallback();
  }

  private _invalidateManagedLoad(clearData = false): void {
    ++this._managedLoadGeneration;
    this._loading = false;
    if (clearData) {
      this._loaded = false;
      this._scheduleData = undefined;
      this._entities = [];
      this._error = undefined;
    }
  }

  private _releaseLiveScheduleSession(): void {
    this._detachScheduleSession?.();
    this._detachScheduleSession = undefined;
    this._scheduleLease?.release();
    this._scheduleLease = undefined;
    this._scheduleConnection = undefined;
  }

  private _syncLiveScheduleSession(viewChanged: boolean): void {
    const view = this._selectedView();
    if (!this.isConnected || !this.hass || (view !== "supply-live" && view !== "climate-everyday")) {
      if (this._scheduleLease) { this._releaseLiveScheduleSession(); this._loading = false; }
      return;
    }
    const connection = rawScheduleHass(this.hass).connection;
    if (connection === this._scheduleConnection && !viewChanged) { this._scheduleLease?.session.setHass(this.hass); return; }
    this._releaseLiveScheduleSession();
    this._invalidateManagedLoad(true);
    const lease = acquireLovelaceScheduleSession(this.hass, this);
    this._scheduleLease = lease;
    this._scheduleConnection = connection;
    this._detachScheduleSession = lease.session.attach(state => {
      if (this._scheduleLease !== lease || !this.isConnected) return;
      this._loading = state.loading;
      this._error = state.error;
      const data = state.data;
      if (!data || data === this._scheduleData || (data.configuration_revision ?? 0) < (this._scheduleData?.configuration_revision ?? 0)) return;
      if (this._scheduleData && isRuntimeScheduleSnapshot(data)) {
        if (this._selectedView() !== "climate-everyday") return;
        const sourceChanged = this._config.everyday_show_humidity !== false && this._selectedEntities().some(id =>
          this._everydayHumidityAutomaticSource(this._scheduleData, id).label !== this._everydayHumidityAutomaticSource(data, id).label);
        this._scheduleData = data;
        if (sourceChanged) this.requestUpdate();
        return;
      }
      this._scheduleData = data;
      this._entities = data.configured_entities;
      this._loaded = true;
      this.requestUpdate();
    });
  }

  public setConfig(config: VelairCardConfig): void {
    if (JSON.stringify(this._config.everyday_timeline_temperature_colors) !== JSON.stringify(config?.everyday_timeline_temperature_colors)) {
      this._timelineRangeEdit = undefined;
      this._timelineLimitError = undefined;
    }
    if (config?.view === "climate-everyday" && this._config.view !== config.view) {
      this._openThermostatsInitially = !config.entities?.length && !config.selected_entity && !config.zone_order?.length
        && !Object.keys(config).some(key => key.startsWith("everyday_"));
    }
    this._config = config ?? {};
  }

  protected updated(changedProperties: Map<string, unknown>): void {
    dismissDisconnectedInlineHelp();
    const connection = this.hass && rawScheduleHass(this.hass).connection;
    const view = this._selectedView();
    const connectionChanged = connection !== this._managedConnection;
    const viewChanged = view !== this._managedView;
    const resume = this._resumeManagedLoad;
    this._resumeManagedLoad = false;
    if (connectionChanged) {
      this._managedConnection = connection;
      this._invalidateManagedLoad(true);
    } else if (viewChanged && this._loading && !this._scheduleLease) {
      this._invalidateManagedLoad();
    }
    this._managedView = view;
    this._syncLiveScheduleSession(viewChanged);
    // Native option selectedness survives user changes; inserting/removing or
    // moving options can otherwise change the displayed choice after Lit binds it.
    for (const select of this.renderRoot.querySelectorAll<HTMLSelectElement>(".climate-card-humidity-source select")) {
      const thermostatId = select.dataset.entity;
      const source = thermostatId ? everydayHumidityEntity(this._config, thermostatId) : this._config.climate_humidity_entity;
      if (select.value !== (source ?? "")) select.value = source ?? "";
    }
    const supplySelect = this.renderRoot.querySelector<HTMLSelectElement>(".supply-live-selector");
    const selectedSupply = this._config.supply_id ?? "";
    if (supplySelect && supplySelect.value !== selectedSupply) supplySelect.value = selectedSupply;
    if (
      (resume || connectionChanged || viewChanged || changedProperties.has("hass") || changedProperties.has("_config"))
      && this.isConnected
      && this.hass
      && (this._showsThermostatOptions() || this._showsClimateCardOptions())
      && !this._scheduleLease
      && !this._loaded
      && !this._loading
    ) {
      void this._loadManagedEntities();
    }
  }

  protected render() {
    const firstWeekday = this._firstWeekday();
    const showActiveSetupControls = this._showsActiveSetupControls();
    const orderedEntities = this._orderedEntities();
    const showFirstWeekday = this._showsFirstWeekdayOption();
    const showComfortVisibilityOptions = this._showsComfortVisibilityOptions();
    const showThermostatOptions = this._showsThermostatOptions();
    const showRoomAssistVisibilityOptions = this._showsRoomAssistVisibilityOptions();
    const showClimateCardOptions = this._showsClimateCardOptions();
    const showEverydayClimateOptions = this._selectedView() === "climate-everyday";

    return html`
      <div class="editor">
        ${this._error ? html`<div class="notice error">${this._error}</div>` : nothing}
        ${this._loading ? html`<div class="notice">${this._t("loadingEntities")}</div>` : nothing}

        ${showClimateCardOptions || showEverydayClimateOptions ? nothing : html`<label>
          <span>${this._t("title")}</span>
          <input
            type="text"
            .value=${this._config.title ?? ""}
            placeholder="Velair"
            @input=${(event: Event) => this._updateConfig("title", this._inputValue(event))}
          />
        </label>`}

        <label>
          <span>${this._t("cardView")}</span>
          <select
            .value=${this._config.view ?? "overview-status"}
            @change=${(event: Event) => this._updateView(this._inputValue(event))}
          >
            ${LOVELACE_CARD_VIEWS.map((view) => html`
              <option
                value=${view}
                ?selected=${view === (this._config.view ?? "overview-status")}
              >
                ${this._viewLabel(view)}
              </option>
            `)}
          </select>
        </label>

        ${showActiveSetupControls
          ? html`
              <label class="active-setup-controls-option">
                <span>${this._t("activeSetupCardControls")}</span>
                <select
                  .value=${this._activeSetupControls()}
                  @change=${(event: Event) => this._updateActiveSetupControls(this._inputValue(event))}
                >
                  <option value="both">${this._t("activeSetupCardControlsBoth")}</option>
                  <option value="modes">${this._t("activeSetupCardControlsModes")}</option>
                  <option value="profiles">${this._t("activeSetupCardControlsProfiles")}</option>
                </select>
                <small>${this._t("activeSetupCardControlsDescription")}</small>
              </label>
            `
          : nothing}

        ${showFirstWeekday
          ? html`
              <label class="first-weekday-option">
                <span>${this._t("firstWeekday")}</span>
                <select
                  .value=${firstWeekday}
                  @change=${(event: Event) => this._updateFirstWeekday(this._inputValue(event))}
                >
                  ${WEEKDAYS.map((weekday) => html`<option value=${weekday}>${this._weekdayName(weekday)}</option>`)}
                </select>
              </label>
            `
          : nothing}

        ${showThermostatOptions && !showEverydayClimateOptions
          ? html`
              <section class="zone-order">
                <div>
                  <span class="section-label">${this._t("cardThermostats")}</span>
                  <p>${this._t("cardThermostatsDescription")}</p>
                </div>
                ${this._renderThermostatList(orderedEntities)}
              </section>
            `
          : nothing}

        ${showClimateCardOptions ? this._renderClimateCardOptions() : nothing}
        ${showEverydayClimateOptions ? this._renderEverydayClimateOptions(orderedEntities) : nothing}
        ${this._selectedView() === "supply-live" ? this._renderSupplyLiveOptions() : nothing}

        ${showComfortVisibilityOptions
          ? html`
              <section class="card-visibility-options">
                <div>
                  <span class="section-label">${this._t("comfortCardVisibility")}</span>
                  <p>${this._t("comfortCardVisibilityDescription")}</p>
                </div>
                <div class="visibility-list">
                  ${COMFORT_VISIBILITY_FIELDS.map(([field, label]) =>
                    this._renderVisibilityOption(field, label),
                  )}
                </div>
              </section>
            `
          : nothing}

        ${showRoomAssistVisibilityOptions
          ? html`
              <section class="card-visibility-options">
                <div>
                  <span class="section-label">${this._t("roomAssistCardVisibility")}</span>
                  <p>${this._t("roomAssistCardVisibilityDescription")}</p>
                </div>
                <div class="visibility-list">
                  ${ROOM_ASSIST_VISIBILITY_FIELDS.map(([field, label]) =>
                    this._renderVisibilityOption(field, label),
                  )}
                </div>
              </section>
            `
          : nothing}
      </div>
    `;
  }

  private _renderSupplyLiveOptions() {
    const supplies = this._scheduleData?.settings?.shared_demand_groups ?? [];
    const selected = this._config.supply_id ?? "";
    const missing = Boolean(selected && this._loaded && !supplies.some(supply => supply.id === selected));
    const visibility = [
      ["supply_show_header", "supplyLiveCardShowHeader"],
      ["supply_show_connection", "supplyLiveCardShowConnection"],
      ["supply_show_switch_state", "supplyLiveCardShowSwitchState"],
      ["supply_show_room_count", "supplyLiveCardShowRoomCount"],
      ["supply_show_legend", "supplyLiveCardShowLegend"],
      ["supply_show_demand_description", "supplyLiveCardShowDemandDescription"],
    ] as const;
    return html`
      <section class="card-visibility-options supply-live-options">
        <label>
          <span>${this._t("supplyLiveCardSupply")}</span>
          <select class="supply-live-selector" .value=${selected}
            @change=${(event: Event) => this._setStringConfig("supply_id", this._inputValue(event))}>
            <option value="" .selected=${!selected}>${this._t("supplyLiveCardChooseSupply")}</option>
            ${selected && !supplies.some(supply => supply.id === selected)
              ? html`<option value=${selected} .selected=${true}>${this._t("supplyLiveCardSupplyUnavailable")} (${selected})</option>` : nothing}
            ${supplies.map(supply => html`<option value=${supply.id} .selected=${supply.id === selected}>${supply.name || supply.id}</option>`)}
          </select>
        </label>
        ${missing ? html`<div class="notice warning supply-live-unavailable">${this._t("supplyLiveCardSupplyUnavailable")}</div>` : nothing}
        ${this._loaded && !supplies.length ? html`<p class="supply-live-empty">${this._t("supplyLiveCardNoSupplies")}</p>` : nothing}
        <div class="visibility-list">
          ${visibility.map(([field, label]) => html`<label class="visibility-option">
            <input type="checkbox" data-option=${field} .checked=${this._config[field] !== false}
              @change=${(event: Event) => this._setBooleanConfig(field, Boolean((event.currentTarget as HTMLInputElement).checked))}>
            <span>${this._t(label)}</span>
          </label>`)}
        </div>
      </section>
    `;
  }

  private _renderClimateCardOptions() {
    const legacySelected = this._config.entities?.length === 1 ? this._config.entities[0] : undefined;
    const selected = this._config.selected_entity ?? legacySelected ?? this._orderedEntities()[0] ?? "";
    const windows = this._config.climate_window_entities ?? [];
    const binarySensors = Object.keys(this.hass?.states ?? {})
      .filter((entityId) => entityId.startsWith("binary_sensor."))
      .sort((left, right) => this._friendlyEntityName(left).localeCompare(this._friendlyEntityName(right)));
    const temperatureSensors = Object.entries(this.hass?.states ?? {})
      .filter(([entityId, state]) => entityId.startsWith("sensor.") && (
        state.attributes?.device_class === "temperature"
        || String(state.attributes?.unit_of_measurement ?? "").includes("°")
      ))
      .map(([entityId]) => entityId)
      .sort((left, right) => this._friendlyEntityName(left).localeCompare(this._friendlyEntityName(right)));
    const showOutdoor = this._config.climate_show_outdoor_temperature !== false
      && Boolean(this._config.climate_outdoor_temperature_entity);
    const showWindows = this._config.climate_show_windows !== false && windows.length > 0;
    const showTimeline = this._config.climate_show_timeline !== false;
    const showRoomAssist = this._config.climate_show_room_assist !== false;
    const showPreconditioning = this._config.climate_show_preconditioning !== false;
    const preconditioningDisplay = this._config.climate_preconditioning_display ?? "both";
    return html`<section class="climate-card-options">
      <div><span class="section-label">${this._t("climateCardConfiguration")}</span><p>${this._t("climateCardConfigurationDescription")}</p></div>
      <label><span>${this._t("climateCardManagedClimate")}</span><select .value=${selected} @change=${(event: Event) => this._setClimateEntity(this._inputValue(event))}>
        ${this._orderedEntities().map((entityId) => html`<option value=${entityId} ?selected=${entityId === selected}>${controlUnitLabel(this._scheduleData, this.hass, entityId)}</option>`)}
      </select></label>
      <details class="climate-card-option-group climate-card-header-editor" open>
        <summary><span class="section-label">${this._t("climateCardHeaderOptions")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content">
        ${this._renderClimateToggle("climateCardShowStateBar", "climate_show_state_bar")}
        ${this._renderClimateToggle("climateCardShowName", "climate_show_name")}
        ${this._config.climate_show_name !== false ? html`<div class="nested-option"><label><span>${this._t("climateCardCustomName")}</span><div class="climate-card-name-row"><input type="text" maxlength="80" .value=${this._config.climate_name ?? this._friendlyEntityName(selected)} @input=${(event: Event) => this._setClimateName(this._inputValue(event))}><button class="icon-button" type="button" title=${this._t("climateCardResetName")} ?disabled=${this._config.climate_name === undefined} @click=${this._resetClimateName}><ha-icon icon="mdi:restore"></ha-icon></button></div></label></div>` : nothing}
        ${this._renderClimateToggle("climateCardShowOperation", "climate_show_operation")}
        ${this._renderClimateToggle("climateCardShowGroup", "climate_show_group")}
        </div>
      </details>
      <details class="climate-card-option-group climate-card-thermostat-editor" open>
        <summary><span class="section-label">${this._t("climateCardThermostatControls")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content">
          <div class="climate-card-feature-editor-body">
            ${this._renderClimateToggle("climateCardShowControlMode", "climate_show_control_mode")}
            ${this._renderClimateActionsGroup()}
            ${this._renderClimateToggle("climateCardShowTargetControl", "climate_show_target_control")}
            ${this._renderClimateToggle("climateCardShowHvacModeControl", "climate_show_hvac_mode_control")}
            ${this._renderClimateToggle("climateCardShowNativeClimateLink", "climate_show_native_climate_link")}
            <small class="option-description">${this._t("climateCardThermostatControlsDescription")}</small>
          </div>
        </div>
      </details>
      <details class="climate-card-option-group climate-card-current-editor" open>
        <summary><span class="section-label">${this._t("climateCardCurrentState")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content">
        ${this._renderClimateToggle("climateCardCollapsedByDefault", "climate_current_state_default_collapsed")}
        ${this._renderClimateToggle("climateCardShowCurrentTemperature", "climate_show_current_temperature")}
        ${this._renderClimateToggle("climateCardShowCurrentHumidity", "climate_show_current_humidity")}
        ${this._config.climate_show_current_humidity !== false ? html`<div class="nested-option climate-card-humidity-source"><label>
          <span>${this._t("climateCardHumiditySource")}</span>
          ${this._renderHumiditySourceSelect(this._humiditySensorOptions(), this._config.climate_humidity_entity,
            value => this._setStringConfig("climate_humidity_entity", value), selected)}
          <small>${this._t("climateCardHumiditySourceDescription")}</small>
        </label></div>` : nothing}
        <label class="visibility-option"><input type="checkbox" .checked=${showOutdoor} ?disabled=${!temperatureSensors.length} @change=${(event: Event) => this._toggleClimateOutdoor(Boolean((event.currentTarget as HTMLInputElement).checked), temperatureSensors[0])}><span>${this._t("climateCardShowOutdoorTemperature")}</span></label>
        ${showOutdoor ? html`<div class="nested-option climate-card-outdoor-source"><label><span>${this._t("climateCardOutdoorSensor")}</span><select .value=${this._config.climate_outdoor_temperature_entity ?? ""} @change=${(event: Event) => this._setStringConfig("climate_outdoor_temperature_entity", this._inputValue(event))}>
          ${temperatureSensors.map((entityId) => html`<option value=${entityId} ?selected=${entityId === this._config.climate_outdoor_temperature_entity}>${this._friendlyEntityName(entityId)}</option>`)}
        </select><small>${this._t("climateCardOutdoorSensorDescription")}</small></label></div>` : nothing}
        <label class="visibility-option"><input type="checkbox" .checked=${showWindows} ?disabled=${!binarySensors.length} @change=${(event: Event) => this._toggleClimateWindows(Boolean((event.currentTarget as HTMLInputElement).checked), binarySensors[0])}><span>${this._t("climateCardShowWindows")}</span></label>
        ${showWindows ? html`<div class="nested-option climate-card-window-editor">
        <label><span>${this._t("climateCardWindowDisplay")}</span><select .value=${this._config.climate_window_display ?? "grouped"} @change=${(event: Event) => this._setStringConfig("climate_window_display", this._inputValue(event))}>
          <option value="grouped" ?selected=${!this._config.climate_window_display || this._config.climate_window_display === "grouped"}>${this._t("climateCardWindowGrouped")}</option><option value="individual" ?selected=${this._config.climate_window_display === "individual"}>${this._t("climateCardWindowIndividual")}</option>
        </select></label>
          ${windows.map((entityId, index) => html`<div class="climate-card-window-row"><select .value=${entityId} @change=${(event: Event) => this._updateWindowEntity(index, this._inputValue(event))}>
            ${binarySensors.map((candidate) => html`<option value=${candidate} ?selected=${candidate === entityId}>${this._friendlyEntityName(candidate)}</option>`)}
          </select><button type="button" class="icon-button" title=${this._t("remove")} @click=${() => this._removeWindowEntity(index)}><ha-icon icon="mdi:delete-outline"></ha-icon></button></div>`)}
          <button type="button" class="add-window" @click=${this._addWindowEntity}><ha-icon icon="mdi:plus"></ha-icon>${this._t("climateCardAddWindow")}</button>
          <small class="option-description">${this._t("climateCardWindowsDescription")} <a href=${WINDOW_PAUSE_BLUEPRINT_URL} target="_blank" rel="noopener noreferrer">${this._t("climateCardWindowBlueprintLink")}</a></small>
        </div>` : nothing}
        ${this._renderClimateToggle("climateCardShowComfort", "climate_show_comfort")}
        ${this._config.climate_show_comfort !== false ? html`<div class="nested-option visibility-list">
          ${this._renderClimateToggle("comfortHumidex", "climate_show_comfort_humidex")}
          ${this._renderClimateToggle("comfortDewPoint", "climate_show_comfort_dew_point")}
          ${this._renderClimateToggle("comfortAbsoluteHumidity", "climate_show_comfort_absolute_humidity")}
          <label class="visibility-option climate-card-collapsed-comfort-readings"><input type="checkbox" .checked=${this._config.climate_show_comfort_collapsed_readings === true} @change=${(event: Event) => this._setBooleanConfig("climate_show_comfort_collapsed_readings", Boolean((event.currentTarget as HTMLInputElement).checked), false)}><span>${this._t("climateCardShowCollapsedComfortReadings")}</span></label>
        </div>` : nothing}
        </div>
      </details>
      <details class="climate-card-option-group climate-card-timeline-editor" open>
        <summary><span class="section-label">${this._t("todayTimeline")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content">
        <label class="visibility-option"><input type="checkbox" .checked=${showTimeline} @change=${(event: Event) => this._setBooleanConfig("climate_show_timeline", Boolean((event.currentTarget as HTMLInputElement).checked))}><span>${this._t("climateCardShowTimeline")}</span></label>
        ${showTimeline ? html`<div class="nested-option visibility-list">
          ${this._renderClimateToggle("climateCardTimelineShowTitle", "climate_show_timeline_title")}
          ${this._renderClimateToggle("climateCardTimelineShowProfile", "climate_show_timeline_profile")}
          ${this._renderClimateToggle("climateCardTimelineShowMode", "climate_show_timeline_mode")}
        </div>` : nothing}
        </div>
      </details>
      ${this._renderClimateRoomAssistGroup()}
      <details class="climate-card-option-group climate-card-preconditioning-editor" open>
        <summary><span class="section-label">${this._t("preconditioning")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content climate-card-feature-editor-body">
          <label class="visibility-option"><input type="checkbox" .checked=${showPreconditioning} @change=${(event: Event) => this._setBooleanConfig("climate_show_preconditioning", Boolean((event.currentTarget as HTMLInputElement).checked))}><span>${this._t("climateCardShowPreconditioning")}</span></label>
          ${showPreconditioning ? html`<label class="nested-option"><span>${this._t("climateCardPreconditioningDisplay")}</span><select .value=${preconditioningDisplay} @change=${(event: Event) => this._setStringConfig("climate_preconditioning_display", this._inputValue(event))}>
            <option value="both" ?selected=${preconditioningDisplay === "both"}>${this._t("climateCardDisplayBoth")}</option>
            <option value="chart" ?selected=${preconditioningDisplay === "chart"}>${this._t("climateCardDisplayChart")}</option>
            <option value="text" ?selected=${preconditioningDisplay === "text"}>${this._t("climateCardDisplayText")}</option>
          </select></label>
          ${preconditioningDisplay !== "text" ? html`<div class="nested-option visibility-list">
            ${this._renderClimateToggle("climateCardCollapsedByDefault", "climate_preconditioning_default_collapsed")}
          </div>` : nothing}` : nothing}
        </div>
      </details>
    </section>`;
  }

  private _renderThermostatList(entityIds: readonly string[]) {
    return html`<div class="zone-list">${entityIds.length
      ? entityIds.map((entityId, index) => this._renderZoneOrderRow(entityId, index, entityIds.length))
      : html`<span class="empty">${this._t("noManagedEntities")}</span>`}</div>`;
  }

  private _renderEverydayClimateOptions(orderedEntities: readonly string[]) {
    const level = everydayControlLevel(this._config);
    const selected = this._selectedEntities();
    const summaries = everydayEditorSummaries(this._config, selected.length, (key, values) => this._t(key, values));
    return html`<section class="climate-card-options everyday-options">
      ${everydaySection("thermostats", this._t("cardThermostats"), summaries.thermostats, html`
        <p>${this._t("everydayThermostatsDescription")}</p>
        ${this._renderThermostatList(orderedEntities)}
        ${this._renderEverydayThermostatOptions(selected)}
      `, this._openThermostatsInitially)}
      ${everydaySection("controls", this._t("everydayControlsBehavior"), summaries.controls, html`
        ${everydayGroup("mode", this._t("everydayThermostatMode"), this._renderEverydayModeOptions(selected))}
        ${level === "view" ? nothing : everydayGroup("temperature-buttons", this._t("everydayTemperatureButtons"), this._renderEverydayTemperatureButtons())}
        ${level === "view" ? nothing : this._renderClimateActionsGroup()}
      `)}
      ${everydaySection("information", this._t("everydayInformationIndicators"), summaries.information,
        this._renderEverydayInformation(selected))}
      ${everydaySection("timeline", this._t("nextEffectiveCompactSchedule"), summaries.timeline, html`
        ${this._renderClimateToggle("climateCardShowTimeline", "everyday_show_timeline")}
        ${this._config.everyday_show_timeline !== false ? html`
          ${this._renderClimateToggle("everydayShowCurrentTime", "everyday_show_current_time")}
          ${this._renderEverydayTimelineOptions()}
        ` : nothing}
        ${this._renderClimateToggle("everydayShowNextEvent", "everyday_show_next_event")}
      `)}
      ${everydaySection("appearance", this._t("everydayAppearance"), summaries.appearance, html`
        ${this._renderClimateToggle("everydayAnimateBackground", "everyday_animate_background", false)}
        ${this._renderClimateToggle("everydayLogoOpensPanel", "everyday_logo_opens_panel", false)}
      `)}
    </section>`;
  }

  private _renderEverydayInformation(selected: string[]) {
    return html`
      ${everydayGroup("readings", this._t("everydayReadingsAndComfort"), html`
        ${this._renderClimateToggle("climateCardShowCurrentTemperature", "everyday_show_temperature")}
        ${this._renderClimateToggle("climateCardShowCurrentHumidity", "everyday_show_humidity")}
        ${this._config.everyday_show_humidity !== false && selected.length
          ? everydayAdvanced(this._t("everydayHumiditySensors"), this._renderEverydayHumiditySources(selected)) : nothing}
        ${this._renderClimateToggle("climateCardShowComfort", "everyday_show_comfort")}
      `)}
      ${everydayGroup("indicators", this._t("everydayStatusIndicators"), html`
        ${this._renderClimateToggle("climateCardShowRoomAssist", "everyday_show_room_assist")}
        ${this._renderClimateToggle("climateCardShowPreconditioning", "everyday_show_preconditioning")}
        ${this._renderClimateToggle("everydayShowDiagnostics", "everyday_show_diagnostics")}
        ${this._renderClimateToggle("everydayShowOverride", "everyday_show_override")}
      `)}
      ${everydayGroup("windows", this._t("everydayWindowContacts"), this._renderEverydayWindowOptions(selected))}
      ${everydayGroup("layout", this._t("everydayInformationLayout"), renderInformationEditor({
        config: this._config,
        t: (key, values) => this._t(key, values),
        fahrenheit: this.hass?.config?.unit_system?.temperature === "°F",
        mode: this.hass?.states?.[selected[0]]?.state,
        selected: this._selectedInformation,
        select: item => { this._selectedInformation = item; },
        update: (config, focus) => {
          this._emitConfig(config);
          if (focus) void this.updateComplete.then(() => {
            this.renderRoot.querySelector<HTMLElement>(`[data-everyday-section="information"] ${focus}`)?.focus();
          });
        },
      }))}
    `;
  }

  private _renderEverydayModeDisplay() {
    const display = everydayModeDisplay(this._config);
    const besideControls = display === "controls";
    return html`<label><span>${this._t("everydayModeDisplay")}</span>
      <select name="everyday_mode_display" .value=${display} @change=${(event: Event) => {
        const value = this._inputValue(event);
        this._setStringConfig("everyday_mode_display", value === "controls" ? "" : value);
      }}>
        <option value="controls" ?selected=${besideControls}>${this._t("everydayModeDisplayControls")}</option>
        <option value="indicator" ?selected=${display === "indicator"}>${this._t("everydayModeDisplayIndicator")}</option>
        <option value="hidden" ?selected=${display === "hidden"}>${this._t("everydayModeDisplayHidden")}</option>
      </select>
      ${besideControls ? nothing : html`<small>${this._t(display === "indicator" ? "everydayModeIndicatorHelp" : "everydayModeHiddenHelp")}</small>`}
    </label>`;
  }

  private _renderEverydayModeOptions(selected: string[]) {
    const display = everydayModeDisplay(this._config);
    const besideControls = display === "controls";
    const level = everydayControlLevel(this._config);
    const editable = level === "change";
    const help = level === "show" ? "everydayLegacyControlHelp" : level === "view" ? "everydayViewOnlyHelp"
      : level === "temperature" ? "everydayTemperatureOnlyHelp" : undefined;
    const units = new Map(selected.map(id => [controlUnitId(this._scheduleData, id), id]));
    const language = languageFromHass(this.hass);
    return html`${this._renderEverydayModeDisplay()}
    <label><span>${this._t("everydayControlLevel")}</span>
      <select name="everyday_mode_control" .value=${level}
        @change=${(event: Event) => {
          const value = this._inputValue(event);
          this._setStringConfig("everyday_mode_control", value === "change" ? "" : value);
        }}>
        ${level === "show" ? html`<option value="show" selected disabled>${this._t("everydayLegacyControl")}</option>` : nothing}
        <option value="view" ?selected=${level === "view"}>${this._t("everydayViewOnly")}</option>
        <option value="temperature" ?selected=${level === "temperature"}>${this._t("everydayTemperatureOnly")}</option>
        <option value="change" ?selected=${editable}>${this._t("everydayFullControl")}</option>
      </select>
      ${help ? html`<small>${this._t(help)}</small>` : nothing}
    </label>
    ${editable && units.size ? everydayAdvanced(this._t("everydayAllowedModes"), html`<small class="option-description">${this._t(besideControls ? "everydayModeOptionsHelp" : "everydayModeActionHelp")}</small>
      ${Array.from(units, ([unit, member]) => {
        const state = controlUnitState(this._scheduleData, this.hass, unit) ?? this.hass?.states?.[member];
        const modes = climateCardPublishedHvacModes(state);
        if (!modes.length) return nothing;
        const name = (unit === member && everydayThermostatName(this._config, member, selected.length === 1))
          || this._friendlyEntityName(unit);
        const excluded = everydayExcludedHvacModes(this._config, unit);
        return html`<div class="nested-option" role="group" aria-label=${name}>
          <p>${name}</p>
          ${modes.map(mode => html`<label class="visibility-option">
            <input type="checkbox" name="everyday_hvac_mode" data-unit=${unit} value=${mode} .checked=${!excluded.includes(mode)}
              @change=${(event: Event) => this._setEverydayModeEnabled(unit, mode, (event.currentTarget as HTMLInputElement).checked)}>
            <span>${dictionaryLabel(language, "hvacModes", mode)}</span>
          </label>`)}
        </div>`;
      })}`) : nothing}`;
  }

  private _setEverydayModeEnabled(unit: string, mode: string, enabled: boolean): void {
    const next = { ...this._config };
    const exclusions = { ...next.everyday_excluded_hvac_modes };
    const excluded = everydayExcludedHvacModes(next, unit).filter(value => value !== mode);
    if (!enabled) excluded.push(mode);
    if (excluded.length) exclusions[unit] = excluded;
    else delete exclusions[unit];
    if (Object.keys(exclusions).length) next.everyday_excluded_hvac_modes = exclusions;
    else delete next.everyday_excluded_hvac_modes;
    this._emitConfig(next);
  }

  private _renderEverydayThermostatOptions(selected: string[]) {
    const layout = everydayThermostatLayout(this._config);
    const transition = everydayThermostatTransition(this._config.everyday_thermostat_transition);
    return html`
      ${selected.length === 1 ? this._renderClimateToggle("climateCardShowName", "everyday_show_name") : nothing}
      ${selected.length > 1 ? html`<label>
        <span>${this._t("everydayThermostatLayout")}</span>
        <select name="everyday_thermostat_layout" .value=${layout}
          @change=${(event: Event) => this._setStringConfig("everyday_thermostat_layout", this._inputValue(event) === "wrap" ? "wrap" : "")}>
          <option value="scroll" ?selected=${layout === "scroll"}>${this._t("everydayThermostatLayoutScroll")}</option>
          <option value="wrap" ?selected=${layout === "wrap"}>${this._t("everydayThermostatLayoutWrap")}</option>
        </select>
      </label>
      <label>
        <span>${this._t("everydayThermostatTransition")}</span>
        <select name="everyday_thermostat_transition" .value=${transition} @change=${(event: Event) => {
          const value = everydayThermostatTransition(this._inputValue(event));
          this._setStringConfig("everyday_thermostat_transition", value === "continuous" ? "" : value);
        }}>
          <option value="continuous" ?selected=${transition === "continuous"}>${this._t("everydayThermostatTransitionContinuous")}</option>
          <option value="cross-slide" ?selected=${transition === "cross-slide"}>${this._t("everydayThermostatTransitionCrossSlide")}</option>
          <option value="scale" ?selected=${transition === "scale"}>${this._t("everydayThermostatTransitionScale")}</option>
          <option value="instant" ?selected=${transition === "instant"}>${this._t("everydayThermostatTransitionInstant")}</option>
        </select>
        <small>${this._t("everydayThermostatTransitionDescription")}</small>
      </label>
      ${this._renderClimateToggle("everydayShowThermostatActivity", "everyday_show_thermostat_activity", false)}` : nothing}
      ${selected.length ? html`<details class="climate-card-option-group">
        <summary><span class="section-label">${this._t("everydayThermostatNames")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
        <div class="climate-card-option-content">
          ${repeat(selected, id => id, id => {
            const name = everydayThermostatName(this._config, id, selected.length === 1);
            return html`<label>
              <span>${controlUnitLabel(this._scheduleData, this.hass, id)}</span>
              <div class="climate-card-name-row">
                <input type="text" name="everyday_thermostat_names" data-entity=${id} maxlength="80"
                  placeholder=${this._friendlyEntityName(id)} .value=${name ?? ""}
                  @change=${(event: Event) => {
                    const input = event.currentTarget as HTMLInputElement;
                    input.value = input.value.trim().slice(0, 80);
                    this._setEverydayThermostatName(id, input.value);
                  }}>
                <button type="button" class="icon-button" title=${this._t("climateCardResetName")} ?disabled=${name === undefined}
                  @click=${() => this._setEverydayThermostatName(id, "")}><ha-icon icon="mdi:restore"></ha-icon></button>
              </div>
            </label>`;
          })}
        </div>
      </details>` : nothing}
    `;
  }

  private _sensorOption(id: string): SensorOption {
    const name = this._friendlyEntityName(id);
    const area = entityArea(this.hass, id);
    const context = area?.name ? `${area.name} · ${id}` : id;
    return { id, label: name === id ? context : `${name} · ${context}`, context, areaId: area?.id };
  }

  private _humiditySensorOptions(): SensorOption[] {
    return Object.entries(this.hass?.states ?? {})
      .filter(([entityId, state]) => {
        const { device_class, unit_of_measurement } = state.attributes ?? {};
        return entityId.startsWith("sensor.") && (device_class === "humidity"
          || (!device_class && String(unit_of_measurement ?? "").trim() === "%"));
      })
      .map(([id]) => this._sensorOption(id))
      .sort((left, right) => left.label.localeCompare(right.label));
  }

  private _renderHumiditySourceSelect(
    sensors: SensorOption[], selected: string | undefined, change: (value: string) => void,
    thermostatId: string, everyday?: { labelledBy: string; automaticLabel: string },
  ) {
    const ordered = this._preferSensorsInThermostatArea(sensors, thermostatId);
    const selectedOption = selected ? sensors.find(sensor => sensor.id === selected) : undefined;
    const retained = selected && !selectedOption ? this._sensorOption(selected) : undefined;
    const context = (selectedOption ?? retained)?.context;
    return html`<select name=${everyday ? "everyday_humidity_entities" : "climate_humidity_entity"}
      data-entity=${everyday ? thermostatId : nothing} aria-labelledby=${everyday?.labelledBy ?? nothing}
      aria-describedby=${everyday ? EVERYDAY_HUMIDITY_HELP_ID : nothing}
      .value=${selected ?? ""} @change=${(event: Event) => change(this._inputValue(event))}>
      <option value="" ?selected=${!selected}>${everyday?.automaticLabel ?? this._t("climateCardHumidityClimateSource")}</option>
      ${retained ? html`<option value=${retained.id} selected disabled>${retained.label}</option>` : nothing}
      ${ordered.map(sensor => html`<option value=${sensor.id} ?selected=${sensor.id === selected}>${sensor.label}</option>`)}
    </select>
    ${!everyday && context ? html`<small class="humidity-source-selection">${context}</small>` : nothing}`;
  }

  private _preferSensorsInThermostatArea(sensors: SensorOption[], thermostatId: string): SensorOption[] {
    const areaId = entityArea(this.hass, thermostatId)?.id;
    return areaId ? [...sensors.filter(sensor => sensor.areaId === areaId), ...sensors.filter(sensor => sensor.areaId !== areaId)] : sensors;
  }

  private _renderEverydayWindowOptions(thermostats: string[]) {
    const { everyday_show_open_windows: open, everyday_show_closed_windows: closed } = this._config;
    const display = open === true ? closed === true ? "both" : "open" : closed === true ? "closed" : "none";
    const options = [
      ["none", "none"], ["open", "everydayShowOpenWindows"],
      ["closed", "everydayShowClosedWindows"], ["both", "everydayShowAllWindows"],
    ] as const;
    return html`<label><span>${this._t("climateCardWindowDisplay")}</span>
      <select name="everyday_window_display" .value=${display} @change=${(event: Event) => {
        const value = this._inputValue(event);
        const next = { ...this._config };
        delete next.everyday_show_open_windows;
        delete next.everyday_show_closed_windows;
        if (value === "open" || value === "both") next.everyday_show_open_windows = true;
        if (value === "closed" || value === "both") next.everyday_show_closed_windows = true;
        this._emitConfig(next);
      }}>
        ${options.map(([value, key]) => html`<option value=${value} ?selected=${value === display}>${this._t(key)}</option>`)}
      </select>
    </label>
    ${display !== "none" && thermostats.length
      ? everydayAdvanced(this._t("everydayConfigureContacts"), this._renderEverydayWindowContacts(thermostats)) : nothing}`;
  }

  private _renderEverydayWindowContacts(thermostats: string[]) {
    const contacts = Object.entries(this.hass?.states ?? {})
      .filter(([id, state]) => id.startsWith("binary_sensor.") && ["window", "door", "opening"].includes(state.attributes?.device_class ?? ""))
      .map(([id]) => this._sensorOption(id))
      .sort((left, right) => left.label.localeCompare(right.label));
    const addLabel = this._t("everydayAddWindowContact");
    return html`<div class="nested-option">
      ${repeat(thermostats, id => id, id => {
        const selected = everydayWindowEntities(this._config, id);
        const available = this._preferSensorsInThermostatArea(contacts.filter(contact => !selected.includes(contact.id)), id);
        const name = everydayThermostatName(this._config, id, thermostats.length === 1) ?? controlUnitLabel(this._scheduleData, this.hass, id);
        return html`<div class="climate-card-window-editor" role="group" aria-label=${name}>
          ${thermostats.length > 1 ? html`<small>${name}</small>` : nothing}
          ${repeat(selected, contact => contact, contact => {
            const label = this._sensorOption(contact).label;
            return html`<div class="climate-card-window-row everyday-window-contact-row">
              <span>${label}</span>
              <button type="button" class="icon-button danger" title=${this._t("remove")} aria-label=${`${this._t("remove")} · ${label}`}
                @click=${() => this._updateEverydayWindowContacts(id, selected.filter(existing => existing !== contact))}>
                <ha-icon icon="mdi:trash-can" aria-hidden="true"></ha-icon>
              </button>
            </div>`;
          })}
          <select name="everyday_window_entities" data-entity=${id} aria-label=${`${addLabel} · ${name}`} ?disabled=${!available.length}
            @change=${(event: Event) => {
              const control = event.currentTarget as HTMLSelectElement;
              const contact = control.value;
              control.value = "";
              if (available.some(sensor => sensor.id === contact)) this._updateEverydayWindowContacts(id, [...selected, contact]);
            }}>
            <option value="">${available.length ? addLabel : this._t("everydayNoWindowContacts")}</option>
            ${available.map(sensor => html`<option value=${sensor.id}>${sensor.label}</option>`)}
          </select>
        </div>`;
      })}
    </div>`;
  }

  private _updateEverydayWindowContacts(thermostatId: string, contacts: string[]): void {
    const next = { ...this._config };
    const mapping = { ...next.everyday_window_entities };
    if (contacts.length) mapping[thermostatId] = contacts;
    else delete mapping[thermostatId];
    if (Object.keys(mapping).length) next.everyday_window_entities = mapping;
    else delete next.everyday_window_entities;
    this._emitConfig(next);
  }

  private _renderEverydayHumiditySources(thermostats: string[]) {
    const sensors = this._humiditySensorOptions();
    const sourceLabel = this._t("climateCardHumiditySource");
    const sourceCaption = this._t("comfortMetricSource");
    const showNames = thermostats.length > 1;
    return html`<div class="nested-option climate-card-humidity-source" role="group" aria-labelledby=${EVERYDAY_HUMIDITY_HEADING_ID}>
      <div class="climate-card-humidity-heading">
        <strong id=${EVERYDAY_HUMIDITY_HEADING_ID}>${sourceLabel}</strong>
        ${renderInlineHelp(EVERYDAY_HUMIDITY_HELP_ID, sourceLabel, this._t("everydayHumidityAutomaticHelp"))}
      </div>
      ${repeat(thermostats, id => id, id => {
        const nameId = `everyday-humidity-name-${id}`;
        const labelledBy = showNames ? `${EVERYDAY_HUMIDITY_HEADING_ID} ${nameId}` : EVERYDAY_HUMIDITY_HEADING_ID;
        const selected = everydayHumidityEntity(this._config, id);
        const automatic = this._everydayHumidityAutomaticSource(this._scheduleData, id);
        return html`<label class="everyday-humidity-source">
          <span class="humidity-source-row-heading">
            ${showNames ? html`<span id=${nameId}>${controlUnitLabel(this._scheduleData, this.hass, id)}</span>` : nothing}
            <small class="humidity-source-selection">${sourceCaption} <code>${selected ?? automatic.id}</code></small>
          </span>
          ${this._renderHumiditySourceSelect(sensors, selected,
            value => this._setEverydayHumidityEntity(id, value), id, { labelledBy, automaticLabel: automatic.label })}
        </label>`;
      })}
    </div>`;
  }

  private _everydayHumidityAutomaticSource(data: ScheduleResponse | undefined, entityId: string) {
    const humidity = everydayComfortHumidity(data, entityId);
    const id = humidity?.entity_id ?? entityId;
    const name = id === entityId ? this._t("thermostat") : this._friendlyEntityName(id);
    const backup = humidity?.using_fallback ? ` (${this._t("comfortBackupInUse")})` : "";
    const source = name === id ? id : `${name} · ${id}`;
    return { id, label: `${this._t("overviewControlAutomatic")} · ${source}${backup}` };
  }

  private _renderEverydayTimelineOptions() {
    const labels = everydayTimelineLabels(this._config.everyday_timeline_labels);
    const colors = this._everydayTimelineColors();
    const colorMode = colors.enabled ? "temperature" : "preset";
    return html`
      <label>
        <span>${this._t("everydayTimelineLabels")}</span>
        <select name="everyday_timeline_labels" .value=${labels} @change=${(event: Event) => {
          const value = everydayTimelineLabels(this._inputValue(event));
          this._setStringConfig("everyday_timeline_labels", value === "both" ? "" : value);
        }}>
          <option value="temperature" ?selected=${labels === "temperature"}>${this._t("everydayTimelineTemperature")}</option>
          <option value="mode" ?selected=${labels === "mode"}>${this._t("mode")}</option>
          <option value="both" ?selected=${labels === "both"}>${this._t("everydayTimelineTemperatureAndMode")}</option>
        </select>
      </label>
      <label>
        <span>${this._t("everydayTimelineColors")}</span>
        <select name="everyday_timeline_color_mode" .value=${colorMode} aria-describedby="everyday-timeline-color-help"
          @change=${(event: Event) => this._writeTimelineColors({ ...colors, enabled: this._inputValue(event) === "temperature" })}>
          <option value="preset" ?selected=${colorMode === "preset"}>${this._t("everydayTimelineColorByPreset")}</option>
          <option value="temperature" ?selected=${colorMode === "temperature"}>${this._t("everydayTimelineColorByTemperature")}</option>
        </select>
      </label>
      <small id="everyday-timeline-color-help" class="option-description">
        ${this._t(colors.enabled ? "everydayTimelineTemperatureColorsHelp" : "everydayTimelinePresetColorsHelp")}
      </small>
      ${colors.enabled ? everydayAdvanced(this._t("everydayTimelineRanges"), this._renderTimelineRanges(colors)) : nothing}
    `;
  }

  private _everydayTimelineColors(): EverydayTimelineTemperatureColors {
    return everydayTimelineTemperatureColors(this._config.everyday_timeline_temperature_colors) ?? {
      enabled: false,
      unit: this._timelineDisplayUnit(),
      ranges: [{ max: null, color: DEFAULT_EVERYDAY_TIMELINE_COLOR }],
    };
  }

  private _timelineDisplayUnit() {
    return everydayTimelineTemperatureUnit(this.hass?.config?.unit_system?.temperature ?? this._scheduleData?.temperature_unit);
  }

  private _timelineTemperatureText(value: number, storedUnit: string): string {
    const temperature = convertAbsoluteTemperature(value, storedUnit, this._timelineDisplayUnit());
    return new Intl.NumberFormat(dateLocale(this._language()), {
      maximumSignificantDigits: 14, useGrouping: false,
    }).format(temperature);
  }

  private _timelineRangeName(lower: number | null, upper: number | null, unit: string): string {
    const temperature = (value: number) => `${this._timelineTemperatureText(value, unit)} ${this._timelineDisplayUnit()}`;
    if (lower === null) return upper === null
      ? this._t("everydayTimelineAnyTemperature")
      : this._t("everydayTimelineUpTo", { upper: temperature(upper) });
    return upper === null ? this._t("everydayTimelineAbove", { lower: temperature(lower) })
      : this._t("everydayTimelineBetween", { lower: temperature(lower), upper: temperature(upper) });
  }

  private _renderTimelineColorSample(color: string, value: number, storedUnit: string) {
    return html`<span class="everyday-timeline-color-sample" style=${`--everyday-timeline-color: ${color}`}>
      ${this._timelineTemperatureText(value, storedUnit)} ${this._timelineDisplayUnit()}
    </span>`;
  }

  private _renderTimelineRanges(colors: EverydayTimelineTemperatureColors) {
    const { ranges, unit } = colors;
    const atLimit = ranges.length >= MAX_EVERYDAY_TIMELINE_RANGES;
    return html`<section class="everyday-timeline-ranges" aria-label=${this._t("everydayTimelineRanges")}>
      <small class="option-description">${this._t("everydayTimelineRangeHelp")}</small>
      <ul class="everyday-timeline-range-list" aria-label=${this._t("everydayTimelineRanges")}>
        ${ranges.map(({ max, color }, index) => {
          const lower = index === 0 ? null : ranges[index - 1].max;
          const range = this._timelineRangeName(lower, max, unit);
          const error = this._timelineLimitError === index;
          return html`<li class="everyday-timeline-range">
            <div class="everyday-timeline-range-bounds">
              ${max === null || lower !== null ? html`<span>${this._timelineRangeName(lower, null, unit)}</span>` : nothing}
              ${max !== null ? html`<label class="everyday-timeline-range-limit">
                <span>${this._t(lower === null ? "everydayTimelineUntil" : "everydayTimelineAndUntil")}</span>
                <input type="text" inputmode="decimal" name="everyday_timeline_range_limit"
                  aria-label=${this._t("everydayTimelineRangeLimit", { range })}
                  aria-invalid=${String(error)} .value=${this._timelineTemperatureText(max, unit)}
                  @change=${(event: Event) => this._changeTimelineLimit(index, event)}
                  @keydown=${(event: KeyboardEvent) => this._timelineLimitKeydown(index, event)}>
                <span>${this._timelineDisplayUnit()}</span>
              </label>` : nothing}
            </div>
            <div class="everyday-timeline-range-color">
              <input type="color" name="everyday_timeline_range_color" .value=${color}
                aria-label=${this._t("everydayTimelineRangeColor", { range })}
                @input=${(event: Event) => this._changeTimelineColor(index, this._inputValue(event))}>
              ${this._renderTimelineColorSample(color, max ?? (lower === null ? (unit === "°F" ? 68 : 20) : lower + 1), unit)}
            </div>
            <button type="button" class="icon-button danger" data-range-remove=${index}
              aria-label=${this._t("everydayTimelineRemoveRange", { range })} ?disabled=${ranges.length === 1}
              @click=${() => this._openTimelineRangeEdit({ kind: "remove", index })}><ha-icon icon="mdi:trash-can"></ha-icon></button>
            ${error ? html`<small class="everyday-timeline-range-error" role="alert">${this._t("everydayTimelineLimitsInvalid")}</small>` : nothing}
          </li>`;
        })}
      </ul>
      <button type="button" class="add-window everyday-timeline-add-range"
        aria-expanded=${String(this._timelineRangeEdit?.kind === "add")} ?disabled=${atLimit}
        @click=${() => this._openTimelineRangeEdit({ kind: "add", limit: "", color: "#9251c9" })}>
        <ha-icon icon="mdi:plus"></ha-icon>${this._t("everydayTimelineAddRange")}
      </button>
      ${atLimit ? html`<small class="option-description">${this._t("everydayTimelineMaxRanges", { count: MAX_EVERYDAY_TIMELINE_RANGES })}</small>` : nothing}
      ${this._renderTimelineRangeEdit(colors)}
    </section>`;
  }

  private _renderTimelineRangeEdit(colors: EverydayTimelineTemperatureColors) {
    const edit = this._timelineRangeEdit;
    if (!edit) return nothing;
    if (edit.kind === "remove") {
      if (colors.ranges.length < 2 || !colors.ranges[edit.index]) return nothing;
      const { first, range } = everydayTimelineMergedRange(colors.ranges, edit.index);
      const lower = first === 0 ? null : colors.ranges[first - 1].max;
      return html`<div class="everyday-timeline-range-edit">
        <div class="everyday-timeline-range-result" role="status">
          <span>${this._t("everydayTimelineMergedRange", { range: this._timelineRangeName(lower, range.max, colors.unit) })}</span>
          ${this._renderTimelineColorSample(range.color, range.max ?? (lower ?? 0) + 1, colors.unit)}
        </div>
        <div class="everyday-timeline-range-buttons">
          <button type="button" class="add-window" @click=${() => this._cancelTimelineRangeEdit()}>${this._t("cancel")}</button>
          <button type="button" class="add-window everyday-timeline-confirm" @click=${() => this._applyTimelineRangeEdit()}>
            ${this._t("everydayTimelineMergeRanges")}
          </button>
        </div>
      </div>`;
    }

    const limit = this._timelineStoredLimit(edit.limit, colors.unit);
    const valid = Number.isFinite(limit) && !colors.ranges.some(range => range.max === limit);
    const index = valid ? everydayTimelineRangeIndex(colors.ranges, limit) : 0;
    return html`<div class="everyday-timeline-range-edit">
      <div class="everyday-timeline-new-range">
        <label><span>${this._t("everydayTimelineNewLimit", { unit: this._timelineDisplayUnit() })}</span>
          <input type="text" inputmode="decimal" name="everyday_timeline_new_limit" .value=${edit.limit}
            aria-invalid=${String(Boolean(edit.limit) && !valid)}
            @input=${(event: Event) => { this._timelineRangeEdit = { ...edit, limit: this._inputValue(event) }; }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key === "Enter" && valid) { event.preventDefault(); this._applyTimelineRangeEdit(); }
              if (event.key === "Escape") { event.stopPropagation(); this._cancelTimelineRangeEdit(); }
            }}>
        </label>
        <label><span>${this._t("everydayTimelineNewRangeColor")}</span>
          <input type="color" name="everyday_timeline_new_color" .value=${edit.color}
            @input=${(event: Event) => { this._timelineRangeEdit = { ...edit, color: this._inputValue(event) }; }}>
        </label>
      </div>
      ${valid ? html`<div class="everyday-timeline-range-result" role="status">
        <span>${this._t("everydayTimelineRangeAddedPreview", { range: this._timelineRangeName(limit, colors.ranges[index].max, colors.unit) })}</span>
        ${this._renderTimelineColorSample(edit.color, colors.ranges[index].max ?? limit + 1, colors.unit)}
      </div>` : edit.limit ? html`<small class="everyday-timeline-range-error" role="alert">${this._t("everydayTimelineNewLimitInvalid")}</small>` : nothing}
      <div class="everyday-timeline-range-buttons">
        <button type="button" class="add-window" @click=${() => this._cancelTimelineRangeEdit()}>${this._t("cancel")}</button>
        <button type="button" class="add-window" ?disabled=${!valid} @click=${() => this._applyTimelineRangeEdit()}>${this._t("everydayTimelineAddRange")}</button>
      </div>
    </div>`;
  }

  private _timelineStoredLimit(value: string, unit: string): number {
    const temperature = parseTemperatureInput(value);
    const display = this._timelineDisplayUnit();
    return display === unit ? temperature : Number(convertAbsoluteTemperature(temperature, display, unit).toPrecision(14));
  }

  private _changeTimelineLimit(index: number, event: Event): void {
    const colors = this._everydayTimelineColors();
    const max = this._timelineStoredLimit(this._inputValue(event), colors.unit);
    const previous = colors.ranges[index - 1]?.max ?? -Infinity;
    const next = colors.ranges[index + 1]?.max ?? Infinity;
    if (!Number.isFinite(max) || max <= previous || max >= next) {
      const currentMax = colors.ranges[index].max;
      if (currentMax !== null) (event.currentTarget as HTMLInputElement).value = this._timelineTemperatureText(currentMax, colors.unit);
      this._timelineLimitError = index;
      return;
    }
    if (colors.ranges[index].max === max) { this._timelineLimitError = undefined; return; }
    colors.ranges[index] = { ...colors.ranges[index], max };
    this._writeTimelineColors(colors);
  }

  private _timelineLimitKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      this._changeTimelineLimit(index, event);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      const colors = this._everydayTimelineColors();
      const max = colors.ranges[index]?.max;
      if (max != null) (event.currentTarget as HTMLInputElement).value = this._timelineTemperatureText(max, colors.unit);
      this._timelineLimitError = undefined;
    }
  }

  private _changeTimelineColor(index: number, value: string): void {
    const color = validClimateCardActionColor(value);
    if (!color) return;
    const colors = this._everydayTimelineColors();
    colors.ranges[index] = { ...colors.ranges[index], color };
    this._writeTimelineColors(colors);
  }

  private _openTimelineRangeEdit(edit: TimelineRangeEdit): void {
    this._timelineRangeEdit = edit;
    this._focusTimelineEditor(edit.kind === "add" ? 'input[name="everyday_timeline_new_limit"]' : ".everyday-timeline-confirm");
  }

  private _cancelTimelineRangeEdit(): void {
    const edit = this._timelineRangeEdit;
    this._timelineRangeEdit = undefined;
    this._focusTimelineEditor(edit?.kind === "remove" ? `[data-range-remove="${edit.index}"]` : ".everyday-timeline-add-range");
  }

  private _applyTimelineRangeEdit(): void {
    const edit = this._timelineRangeEdit;
    const colors = this._everydayTimelineColors();
    if (!edit || !colors.enabled) return;
    let focusIndex: number;
    if (edit.kind === "remove") {
      if (colors.ranges.length < 2 || !colors.ranges[edit.index]) return;
      const { first, range } = everydayTimelineMergedRange(colors.ranges, edit.index);
      colors.ranges.splice(first, 2, range);
      focusIndex = first;
    } else {
      const limit = this._timelineStoredLimit(edit.limit, colors.unit);
      const color = validClimateCardActionColor(edit.color);
      if (!color || !Number.isFinite(limit) || colors.ranges.length >= MAX_EVERYDAY_TIMELINE_RANGES
        || colors.ranges.some(range => range.max === limit)) return;
      const index = everydayTimelineRangeIndex(colors.ranges, limit);
      const original = colors.ranges[index];
      colors.ranges.splice(index, 1, { ...original, max: limit }, { max: original.max, color });
      focusIndex = index + 1;
    }
    this._writeTimelineColors(colors);
    void this.updateComplete.then(() => {
      this.renderRoot.querySelectorAll<HTMLInputElement>('input[name="everyday_timeline_range_color"]')[focusIndex]?.focus();
    });
  }

  private _focusTimelineEditor(selector: string): void {
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(selector)?.focus());
  }

  private _writeTimelineColors(colors: EverydayTimelineTemperatureColors): void {
    this._timelineRangeEdit = undefined;
    this._timelineLimitError = undefined;
    this._emitConfig({ ...this._config, everyday_timeline_temperature_colors: colors });
  }

  private _setEverydayThermostatName(entityId: string, value: string): void {
    const names = { ...this._config.everyday_thermostat_names };
    // An empty alias can reset the name without changing a Technical card's legacy name.
    if (value || (this._selectedEntities().length === 1 && this._config.climate_name)) names[entityId] = value;
    else delete names[entityId];
    const next = { ...this._config };
    if (Object.keys(names).length) next.everyday_thermostat_names = names;
    else delete next.everyday_thermostat_names;
    this._emitConfig(next);
  }

  private _setClimateEntity(entityId: string): void {
    if (!entityId) return;
    const next = { ...this._config, selected_entity: entityId };
    delete next.entities;
    delete next.climate_name;
    this._emitConfig(next);
  }

  private _setEverydayHumidityEntity(entityId: string, value: string): void {
    const sources = { ...this._config.everyday_humidity_entities };
    if (value) sources[entityId] = value;
    else delete sources[entityId];
    const next = { ...this._config };
    if (Object.keys(sources).length) next.everyday_humidity_entities = sources;
    else delete next.everyday_humidity_entities;
    this._emitConfig(next);
  }

  private _setClimateName(value: string): void {
    this._emitConfig({ ...this._config, climate_name: value });
  }

  private _resetClimateName = (): void => {
    const next = { ...this._config };
    delete next.climate_name;
    this._emitConfig(next);
  };

  private _renderClimateToggle(label: TranslationKey, field: keyof VelairCardConfig, checkedIsDefault = true, descriptionId?: string) {
    const checked = checkedIsDefault ? this._config[field] !== false : this._config[field] === true;
    return html`<label class="visibility-option"><input type="checkbox" name=${field} .checked=${checked} aria-describedby=${descriptionId ?? nothing}
      @change=${(event: Event) => this._setBooleanConfig(field, (event.currentTarget as HTMLInputElement).checked, checkedIsDefault)}><span>${this._t(label)}</span></label>`;
  }

  private _renderClimateRoomAssistGroup() {
    const shown = this._config.climate_show_room_assist !== false;
    const display = this._config.climate_room_assist_display ?? "both";
    return html`<details class="climate-card-option-group climate-card-room-assist-editor" open>
      <summary><span class="section-label">${this._t("roomSensorAssistBadge")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
      <div class="climate-card-option-content climate-card-feature-editor-body">
        <label class="visibility-option"><input type="checkbox" .checked=${shown} @change=${(event: Event) => this._setBooleanConfig("climate_show_room_assist", Boolean((event.currentTarget as HTMLInputElement).checked))}><span>${this._t("climateCardShowRoomAssist")}</span></label>
        ${shown ? html`<label class="nested-option"><span>${this._t("climateCardRoomAssistDisplay")}</span><select .value=${display} @change=${(event: Event) => this._setStringConfig("climate_room_assist_display", this._inputValue(event))}>
          <option value="both" ?selected=${display === "both"}>${this._t("climateCardDisplayBoth")}</option>
          <option value="chart" ?selected=${display === "chart"}>${this._t("climateCardDisplayChart")}</option>
          <option value="text" ?selected=${display === "text"}>${this._t("climateCardDisplayText")}</option>
        </select></label>
        ${display !== "text" ? html`<div class="nested-option visibility-list">
          ${this._renderClimateToggle("climateCardCollapsedByDefault", "climate_room_assist_default_collapsed")}
        </div>` : nothing}` : nothing}
      </div>
    </details>`;
  }

  private _climateEditorActions(): EditableClimateAction[] {
    const everyday = this._selectedView() === "climate-everyday";
    const actions: EditableClimateAction[] = everyday
      ? everydayClimateConfiguredActions(this._config) : climateCardConfiguredActions(this._config);
    for (const type of everyday ? EVERYDAY_CLIMATE_COMMANDS : ["boost", "pause", "planned-return"] as const) {
      if (!actions.some((action) => action.type === type)) actions.push({ type, enabled: false });
    }
    return actions;
  }

  private _renderClimateActionsGroup() {
    const everyday = this._selectedView() === "climate-everyday";
    const shown = everyday || this._config.climate_show_actions !== false;
    const actions = this._climateEditorActions();
    if (everyday && everydayControlLevel(this._config) === "temperature") {
      const index = actions.findIndex(action => action.type === "boost");
      const boost = actions[index];
      return everydayGroup("actions", this._t("everydayActionsTitle"), html`<label class="visibility-option">
        <input type="checkbox" .checked=${boost.type === "boost" && boost.enabled !== false}
          @change=${(event: Event) => this._toggleClimateAction(index, (event.currentTarget as HTMLInputElement).checked)}>
        <span>${this._t("climateCardShowBoostAction")}</span>
      </label>`);
    }
    const moveIndices = this._climateActionMoveIndices(actions);
    const rows = actions.map((action, index) => ({ action, index }));
    if (!everyday) {
      const order = ["boost", "pause", "planned-return", "script"];
      rows.sort((left, right) => order.indexOf(left.action.type) - order.indexOf(right.action.type));
    }
    const scripts = Object.keys(this.hass?.states ?? {})
      .filter((entityId) => entityId.startsWith("script."))
      .sort((left, right) => this._friendlyEntityName(left).localeCompare(this._friendlyEntityName(right)));
    const restrictedModes = everyday && everydayHasModeRestrictions(this._config,
      this._selectedEntities().map(id => controlUnitId(this._scheduleData, id)));
    return html`<details class=${everyday ? "climate-card-actions-editor climate-card-option-group" : "climate-card-actions-editor"}
      ?open=${!everyday}>
      <summary><span class="section-label">${this._t(everyday ? "everydayActionsTitle" : "climateCardActions")}</span><ha-icon icon="mdi:chevron-down"></ha-icon></summary>
      <div class="climate-card-option-content">
      ${!everyday ? this._renderClimateToggle("climateCardShowActions", "climate_show_actions") : nothing}
      ${shown ? html`<div class="climate-card-feature-editor-body">
        <div class="climate-card-custom-actions">
          <div><small>${this._t(everyday ? "everydayActionsOrderDescription" : "climateCardActionsOrderDescription")}</small><small>${this._t("climateCardCustomActionsDescription")}</small></div>
          ${restrictedModes ? html`<small class="option-description">${this._t("everydayRestrictedModeScripts")}</small>` : nothing}
          ${rows.map(({ action, index }) => this._renderClimateAction(action, index, moveIndices, scripts, everyday))}
          <button class="add-window" type="button" ?disabled=${!scripts.length} @click=${() => this._addClimateCustomAction(scripts[0])}><ha-icon icon="mdi:plus"></ha-icon>${this._t("climateCardAddCustomAction")}</button>
          ${scripts.length ? nothing : html`<small class="option-description">${this._t("climateCardNoScripts")}</small>`}
        </div>
      </div>` : nothing}
      </div>
    </details>`;
  }

  private _renderClimateAction(action: EditableClimateAction, index: number, moveIndices: number[], scripts: string[], everyday: boolean) {
    const builtIn = action.type !== "script";
    const name = builtIn
      ? this._t(BUILT_IN_CLIMATE_ACTIONS[action.type].label)
      : action.name || this._friendlyEntityName(action.script);
    const subtitle = builtIn ? this._t("climateCardProvidedByVelair") : action.script;
    const icon = builtIn
      ? BUILT_IN_CLIMATE_ACTIONS[action.type].icon
      : validClimateCardActionIcon(action.icon) ?? "mdi:script-text-outline";
    const color = builtIn
      ? undefined
      : validClimateCardActionColor(action.color) ?? "var(--primary-color)";
    const inlineToggle = everyday && builtIn;
    const expanded = !inlineToggle && this._expandedClimateAction === index;
    const toggleLabel = builtIn ? this._t(BUILT_IN_CLIMATE_ACTIONS[action.type].toggle) : undefined;
    const toggle = builtIn ? html`<input type="checkbox" aria-label=${toggleLabel}
      .checked=${action.enabled !== false}
      @change=${(event: Event) => this._toggleClimateAction(index, (event.currentTarget as HTMLInputElement).checked)}>` : nothing;
    return html`<div class=${`climate-card-action-editor ${builtIn ? `climate-card-fixed-action ${action.type}` : "climate-card-custom-action"}`} data-action=${action.type}>
      <div class="climate-card-action-heading">
        ${moveIndices.includes(index) ? this._renderClimateActionMoveControls(index, moveIndices) : nothing}
        <ha-icon icon=${icon} style=${color ? `color:${color}` : ""}></ha-icon>
        <span><strong>${name}</strong><small>${subtitle}</small></span>
        ${builtIn ? nothing : html`<button class="icon-button danger climate-card-action-remove" type="button" title=${this._t("climateCardRemoveCustomAction")} aria-label=${this._t("climateCardRemoveCustomAction")} @click=${() => this._removeClimateCustomAction(index)}><ha-icon icon="mdi:trash-can" aria-hidden="true"></ha-icon></button>`}
        ${inlineToggle ? html`<label class="climate-card-action-toggle" title=${toggleLabel}>${toggle}</label>` : html`
          <button class="icon-button climate-card-action-disclosure" type="button" aria-expanded=${String(expanded)} aria-label=${this._t(expanded ? "climateCardCollapseAction" : "climateCardExpandAction", { name })} @click=${() => this._toggleClimateActionExpanded(index)}><ha-icon icon="mdi:chevron-down"></ha-icon></button>
        `}
      </div>
      ${expanded ? html`<div class="climate-card-custom-action-body">
        ${builtIn ? html`<label class="visibility-option">${toggle}<span>${toggleLabel}</span></label>` : nothing}
        ${!everyday && action.type !== "manual" ? html`
          ${this._renderClimateActionPlacement(action, index)}
          ${this._renderClimateActionNameVisibility(action, index)}
        ` : nothing}
        ${builtIn ? nothing : this._renderClimateCustomActionFields(action, index, scripts)}
      </div>` : nothing}
    </div>`;
  }

  private _renderEverydayTemperatureButtons() {
    const behavior = everydayTemperatureButtons(this._config);
    return html`<select name="everyday_temperature_buttons" .value=${behavior}
      aria-labelledby="everyday-temperature-buttons-heading"
      aria-describedby=${behavior === "boost" ? "everyday-temperature-buttons-help" : nothing}
      @change=${(event: Event) => this._setEverydayTemperatureButtons(this._inputValue(event))}>
      <option value="policy" ?selected=${behavior === "policy"}>${this._t("everydayTemperatureButtonsPolicy")}</option>
      <option value="boost" ?selected=${behavior === "boost"}>${this._t("everydayTemperatureButtonsBoost")}</option>
      <option value="quick-boost" ?selected=${behavior === "quick-boost"}>${this._t("everydayTemperatureButtonsQuickBoost")}</option>
    </select>
    ${behavior === "boost" ? html`<small id="everyday-temperature-buttons-help" class="option-description">
      ${this._t("everydayTemperatureButtonsHelp")}
    </small>` : nothing}
    ${behavior === "quick-boost" ? this._renderEverydayQuickBoostSettings() : nothing}`;
  }

  private _setEverydayTemperatureButtons(value: string): void {
    const next = { ...this._config };
    delete next.everyday_boost_from_temperature_buttons;
    if (value === "boost" || value === "quick-boost") next.everyday_temperature_buttons = value;
    else delete next.everyday_temperature_buttons;
    this._emitConfig(next);
  }

  private _renderEverydayQuickBoostSettings() {
    const settings = everydayQuickBoostSettings(this._config);
    const save = (changes: Partial<EverydayQuickBoostSettings>) => {
      const next = { ...this._config, everyday_quick_boost: { ...settings, ...changes } };
      next.everyday_quick_boost = everydayQuickBoostSettings(next);
      this._emitConfig(next);
    };
    const input = (field: "min_minutes" | "max_minutes" | "step_minutes", label: TranslationKey, min: number, max: number) => {
      const minimum = field === "min_minutes";
      const displayed = minimum && !settings.min_minutes ? "" : String(settings[field]);
      return html`<label><span>${this._t(label)}</span>
        <input type="number" name=${field} ?required=${!minimum} min=${min} max=${max} step="1" .value=${displayed}
          ?disabled=${minimum && !settings.max_minutes}
          placeholder=${minimum ? this._t("quickBoostAutomaticMinimum") : nothing}
          aria-describedby=${field === "step_minutes" ? nothing : "quick-boost-bounds-help"}
          @input=${(event: Event) => {
            const control = event.currentTarget as HTMLInputElement;
            if (control.valueAsNumber === 0) {
              control.value = displayed;
              control.select();
            }
          }}
          @change=${(event: Event) => {
            const control = event.currentTarget as HTMLInputElement;
            if (minimum && !control.value && !control.validity.badInput) {
              if (settings.min_minutes) save({ min_minutes: 0 });
              return;
            }
            const value = control.valueAsNumber;
            if (!Number.isInteger(value) || value < min || value > max) {
              control.value = displayed;
              return;
            }
            if (value !== settings[field]) save({ [field]: value });
          }}>
      </label>`;
    };
    const expandable = settings.presentation === "expandable";
    const automatic = settings.apply_mode === "automatic";
    const durationMode = settings.duration_mode ?? "timed";
    const applyDelay = quickBoostDelaySeconds(settings);
    const delay = settings.auto_close_seconds ?? DEFAULT_QUICK_BOOST_CLOSE_SECONDS;
    return html`<div class="nested-option everyday-quick-boost-settings">
      <label><span>${this._t("quickBoostPresentation")}</span>
        <select name="presentation" .value=${settings.presentation ?? "overlay"}
          @change=${(event: Event) => save({ presentation: this._inputValue(event) === "expandable" ? "expandable" : "overlay" })}>
          <option value="overlay" ?selected=${!expandable}>${this._t("quickBoostOverlay")}</option>
          <option value="expandable" ?selected=${expandable}>${this._t("quickBoostExpandable")}</option>
        </select>
      </label>
      <label><span>${this._t("quickBoostApplyMode")}</span>
        <select name="apply_mode" .value=${settings.apply_mode ?? "manual"}
          @change=${(event: Event) => save({ apply_mode: this._inputValue(event) === "automatic" ? "automatic" : "manual" })}>
          <option value="manual" ?selected=${!automatic}>${this._t("quickBoostManually")}</option>
          <option value="automatic" ?selected=${automatic}>${this._t("quickBoostAutomatically")}</option>
        </select>
      </label>
      ${automatic ? html`<label><span>${this._t("quickBoostApplyDelay")}</span>
        <input type="number" name="apply_delay_seconds" required step="1"
          min=${MIN_QUICK_BOOST_DELAY_SECONDS} max=${MAX_QUICK_BOOST_DELAY_SECONDS} .value=${String(applyDelay)}
          @change=${(event: Event) => {
            const control = event.currentTarget as HTMLInputElement;
            const seconds = Number.isSafeInteger(control.valueAsNumber)
              ? quickBoostDelaySeconds({ apply_delay_seconds: control.valueAsNumber }) : applyDelay;
            control.value = String(seconds);
            if (seconds !== applyDelay) save({ apply_delay_seconds: seconds });
          }}>
        <small>${this._t("quickBoostAutoHelp")}</small>
      </label>` : nothing}
      ${expandable || automatic ? html`<div>
        <label id="quick-boost-close-label" for="quick-boost-close"><span>
          ${this._t("quickBoostAutoClose")} (${this._t("quickBoostSeconds", { seconds: `1–${MAX_QUICK_BOOST_CLOSE_SECONDS}` })})
        </span></label>
        <div class="quick-boost-bounds" role="group" aria-labelledby="quick-boost-close-label" aria-describedby="quick-boost-close-help">
          <input id="quick-boost-close" type="number" inputmode="numeric" name="auto_close_seconds"
            min="1" max=${MAX_QUICK_BOOST_CLOSE_SECONDS} step="1" required ?disabled=${delay === 0}
            .value=${delay ? String(delay) : ""}
            @change=${(event: Event) => {
              const control = event.currentTarget as HTMLInputElement;
              const seconds = Number.isSafeInteger(control.valueAsNumber)
                ? Math.max(1, Math.min(MAX_QUICK_BOOST_CLOSE_SECONDS, control.valueAsNumber)) : delay;
              control.value = String(seconds);
              if (seconds !== delay) save({ auto_close_seconds: seconds });
            }}>
          <label class="visibility-option">
            <input type="checkbox" name="auto_close_never" .checked=${delay === 0}
              @change=${(event: Event) => save({ auto_close_seconds: (event.currentTarget as HTMLInputElement).checked
                ? 0 : DEFAULT_QUICK_BOOST_CLOSE_SECONDS })}>
            <span>${this._t("quickBoostNever")}</span>
          </label>
        </div>
        <small id="quick-boost-close-help" class="option-description">${this._t(automatic ? "quickBoostAutoCloseAfterApply" : "quickBoostAutoCloseHelp")}</small>
      </div>` : nothing}
      <label><span>${this._t("quickBoostDurationMode")}</span>
        <select name="duration_mode" .value=${durationMode}
          @change=${(event: Event) => save({ duration_mode: this._inputValue(event) as EverydayQuickBoostSettings["duration_mode"] })}>
          <option value="timed" ?selected=${durationMode === "timed"}>${this._t("quickBoostTimedOnly")}</option>
          <option value="timed-or-indefinite" ?selected=${durationMode === "timed-or-indefinite"}>${this._t("quickBoostTimedFirst")}</option>
          <option value="indefinite" ?selected=${durationMode === "indefinite"}>${this._t("quickBoostIndefiniteFirst")}</option>
        </select>
        ${durationMode !== "timed" ? html`<small>${this._t("quickBoostIndefiniteHelp")}</small>` : nothing}
      </label>
      ${this._renderQuickBoostInitial(settings, minutes => save({ initial_minutes: minutes }))}
      <div class="quick-boost-bounds">
        ${input("min_minutes", "everydayQuickBoostMinimum", 1, settings.max_minutes)}
        ${input("max_minutes", "everydayQuickBoostMaximum", Math.max(1, settings.min_minutes), MAX_DURATION_MINUTES)}
      </div>
      <small id="quick-boost-bounds-help" class="option-description">${!settings.max_minutes ? this._t("quickBoostPositiveDuration")
        : settings.min_minutes ? this._t("quickBoostResetMinimum")
        : this._t("quickBoostAutomaticMinimumHelp", { minutes: quickBoostFirstStop(settings) })}</small>
      ${input("step_minutes", "everydayQuickBoostStep", 1, MAX_DURATION_MINUTES)}
    </div>`;
  }

  private _renderQuickBoostInitial(settings: EverydayQuickBoostSettings, save: (minutes: number) => void) {
    const initial = everydayQuickBoostInitialMinutes(settings);
    const duration = everydayQuickBoostDuration(initial);
    const fixed = settings.min_minutes === settings.max_minutes;
    const commit = (event: Event) => {
      const group = event.currentTarget as HTMLElement;
      if (event instanceof FocusEvent && event.relatedTarget instanceof Node && group.contains(event.relatedTarget)) return;
      const [hours, minutes] = group.querySelectorAll("input");
      const value = everydayQuickBoostMinutes({ hours: hours.value || "0", minutes: minutes.value || "0" });
      // Allow intermediate values such as 0 h 00 min while moving to the minutes field.
      const current = everydayQuickBoostInitialMinutes(everydayQuickBoostSettings(this._config));
      const next = value ? everydayQuickBoostInitialMinutes(settings, value) : current;
      // WebKit clears :focus-within before change. Only focusout knows whether
      // the user left the group or moved from hours to minutes.
      if (event.type === "change" && next !== value) return;
      const normalized = everydayQuickBoostDuration(next);
      hours.value = normalized.hours;
      minutes.value = normalized.minutes;
      if (next !== current) save(next);
    };
    const part = (hours: boolean) => html`<label>
      <input type="text" inputmode="numeric" name=${hours ? "initial_hours" : "initial_minutes"}
        aria-label=${this._t(hours ? "everydayDurationHours" : "everydayDurationMinutes")}
        maxlength=${hours ? 3 : 2} enterkeyhint=${hours ? "next" : "done"} ?disabled=${fixed}
        .value=${hours ? duration.hours : duration.minutes}
        @focus=${selectDurationText} @click=${selectDurationText}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          if (hours) this.renderRoot.querySelector<HTMLInputElement>('[name="initial_minutes"]')?.focus();
          else (event.currentTarget as HTMLInputElement).blur();
        }}>
    </label>`;
    const label = settings.duration_mode === "indefinite" ? "quickBoostTimedDuration" : "everydayQuickBoostInitial";
    return html`<div>
      <div class="initial-duration-label" id="initial-duration-label">${this._t(label)}</div>
      <div class="quick-boost-duration" role="group" aria-labelledby="initial-duration-label"
        @change=${commit} @focusout=${commit}>${part(true)}<span aria-hidden="true">:</span>${part(false)}</div>
    </div>`;
  }

  private _climateActionMoveIndices(actions: EditableClimateAction[]): number[] {
    const everyday = this._selectedView() === "climate-everyday";
    return actions.flatMap((action, index) => everyday || action.type === "script" ? [index] : []);
  }

  private _renderClimateActionMoveControls(index: number, indices: number[]) {
    const position = indices.indexOf(index);
    return html`<div class="climate-card-custom-action-controls">
      <button class="icon-button" type="button" title=${this._t("moveUp")} ?disabled=${position === 0} @click=${() => this._moveClimateAction(index, -1)}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
      <button class="icon-button" type="button" title=${this._t("moveDown")} ?disabled=${position === indices.length - 1} @click=${() => this._moveClimateAction(index, 1)}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
    </div>`;
  }

  private _renderClimateActionPlacement(action: ClimateCardAction, index: number) {
    const placement = action.placement ?? "auto";
    return html`<label><span>${this._t("climateCardActionPlacement")}</span><select .value=${placement} @change=${(event: Event) => this._updateClimateActionPlacement(index, this._inputValue(event))}>
      <option value="auto" ?selected=${placement === "auto"}>${this._t("climateCardActionPlacementAuto")}</option>
      <option value="more" ?selected=${placement === "more"}>${this._t("climateCardActionPlacementMore")}</option>
    </select><small class="option-description">${this._t(placement === "more" ? "climateCardActionPlacementMoreDescription" : "climateCardActionPlacementAutoDescription")}</small></label>`;
  }

  private _renderClimateActionNameVisibility(action: ClimateCardAction, index: number) {
    return html`<label class="visibility-option"><input type="checkbox" .checked=${action.hide_name === true} @change=${(event: Event) => this._toggleClimateActionName(index, Boolean((event.currentTarget as HTMLInputElement).checked))}><span>${this._t("climateCardHideActionName")}</span></label>`;
  }

  private _renderClimateCustomActionFields(action: ClimateCardCustomAction & { type: "script" }, index: number, scripts: string[]) {
    const availableScripts = action.script && !scripts.includes(action.script)
      ? [action.script, ...scripts]
      : scripts;
    return html`
      <label><span>${this._t("climateCardCustomActionName")}</span><input type="text" maxlength="60" .value=${action.name} @input=${(event: Event) => this._updateClimateCustomAction(index, "name", this._inputValue(event))}></label>
      <label><span>${this._t("climateCardCustomActionScript")}</span><select .value=${action.script} @change=${(event: Event) => this._selectClimateCustomActionScript(index, this._inputValue(event))}>
        ${availableScripts.map((entityId) => html`<option value=${entityId} ?selected=${entityId === action.script}>${scripts.includes(entityId) ? this._friendlyEntityName(entityId) : `${entityId} · ${this._t("climateCardScriptUnavailable")}`}</option>`)}
      </select></label>
      <div class="climate-card-custom-action-appearance">
        <label><span class="climate-card-custom-action-icon-heading">${this._t("climateCardCustomActionIcon")}<a href="https://pictogrammers.com/library/mdi/" target="_blank" rel="noopener noreferrer">${this._t("profileBrowseIcons")}</a></span><input type="text" spellcheck="false" placeholder="mdi:script-text-outline" .value=${action.icon ?? ""} @input=${(event: Event) => this._updateClimateCustomAction(index, "icon", this._inputValue(event))}></label>
        <label><span>${this._t("climateCardCustomActionColor")}</span><input type="color" .value=${validClimateCardActionColor(action.color) ?? "#03a9f4"} @input=${(event: Event) => this._updateClimateCustomAction(index, "color", this._inputValue(event))}></label>
      </div>
      <label class="visibility-option"><input type="checkbox" .checked=${action.confirmation === true} @change=${(event: Event) => this._updateClimateCustomAction(index, "confirmation", Boolean((event.currentTarget as HTMLInputElement).checked))}><span>${this._t("climateCardCustomActionConfirmation")}</span></label>
    `;
  }

  private _toggleClimateOutdoor(checked: boolean, firstEntity?: string): void {
    const next = { ...this._config };
    if (checked) {
      delete next.climate_show_outdoor_temperature;
      if (!next.climate_outdoor_temperature_entity && firstEntity) next.climate_outdoor_temperature_entity = firstEntity;
    } else {
      next.climate_show_outdoor_temperature = false;
    }
    this._emitConfig(next);
  }

  private _toggleClimateWindows(checked: boolean, firstEntity?: string): void {
    const next = { ...this._config };
    if (checked) {
      delete next.climate_show_windows;
      if (!(next.climate_window_entities?.length) && firstEntity) next.climate_window_entities = [firstEntity];
    } else {
      next.climate_show_windows = false;
    }
    this._emitConfig(next);
  }

  private _addClimateCustomAction(script?: string): void {
    if (!script) return;
    const action: ClimateCardAction = {
      type: "script",
      name: this._friendlyEntityName(script),
      script,
      icon: this.hass?.states?.[script]?.attributes?.icon ?? "mdi:script-text-outline",
      color: "#03a9f4",
      confirmation: false,
    };
    this._writeClimateActions([...this._climateEditorActions(), action]);
  }

  private _updateClimateCustomAction(
    index: number,
    field: keyof ClimateCardCustomAction,
    value: string | boolean,
  ): void {
    const actions = [...this._climateEditorActions()];
    if (!actions[index] || actions[index].type !== "script") return;
    actions[index] = { ...actions[index], [field]: value };
    this._writeClimateActions(actions);
  }

  private _selectClimateCustomActionScript(index: number, script: string): void {
    const actions = [...this._climateEditorActions()];
    if (!actions[index] || actions[index].type !== "script" || !script) return;
    actions[index] = {
      ...actions[index],
      script,
      name: this._friendlyEntityName(script),
    };
    this._writeClimateActions(actions);
  }

  private _moveClimateAction(index: number, direction: -1 | 1): void {
    const actions = [...this._climateEditorActions()];
    const indices = this._climateActionMoveIndices(actions);
    const target = indices[indices.indexOf(index) + direction];
    if (!actions[index] || target === undefined) return;
    [actions[index], actions[target]] = [actions[target], actions[index]];
    this._expandedClimateAction = undefined;
    this._writeClimateActions(actions);
  }

  private _removeClimateCustomAction(index: number): void {
    this._expandedClimateAction = undefined;
    this._writeClimateActions(this._climateEditorActions().filter((_, candidate) => candidate !== index));
  }

  private _toggleClimateActionExpanded(index: number): void {
    this._expandedClimateAction = this._expandedClimateAction === index ? undefined : index;
  }

  private _updateClimateActionPlacement(index: number, placement: string): void {
    const actions = [...this._climateEditorActions()];
    const action = actions[index];
    if (!action || action.type === "manual" || (placement !== "auto" && placement !== "more")) return;
    actions[index] = { ...action, placement };
    this._writeClimateActions(actions);
  }

  private _toggleClimateAction(index: number, enabled: boolean): void {
    const actions = [...this._climateEditorActions()];
    const action = actions[index];
    if (!action || action.type === "script") return;
    actions[index] = { ...action, enabled };
    this._writeClimateActions(actions);
  }

  private _toggleClimateActionName(index: number, hidden: boolean): void {
    const actions = [...this._climateEditorActions()];
    const action = actions[index];
    if (!action || action.type === "manual") return;
    const updated: ClimateCardAction = { ...action };
    if (hidden) updated.hide_name = true;
    else delete updated.hide_name;
    actions[index] = updated;
    this._writeClimateActions(actions);
  }

  private _writeClimateActions(actions: EditableClimateAction[]): void {
    if (this._selectedView() === "climate-everyday") {
      this._emitConfig({ ...this._config, everyday_actions: actions.filter(action => action.type !== "planned-return") });
      return;
    }
    const next = { ...this._config, climate_actions: actions.filter(action => action.type !== "manual") };
    delete next.climate_custom_actions;
    delete next.climate_show_boost_action;
    delete next.climate_show_pause_action;
    this._emitConfig(next);
  }

  private _setStringConfig(field: keyof VelairCardConfig, value: string): void {
    const next = { ...this._config };
    if (value) (next as Record<string, unknown>)[field] = value;
    else delete next[field];
    this._emitConfig(next);
  }

  private _setBooleanConfig(field: keyof VelairCardConfig, checked: boolean, checkedIsDefault = true): void {
    if (field === "everyday_show_timeline" && !checked) {
      this._timelineRangeEdit = undefined;
      this._timelineLimitError = undefined;
    }
    const next = { ...this._config };
    if (checked === checkedIsDefault) delete next[field];
    else (next as Record<string, unknown>)[field] = checked;
    this._emitConfig(next);
  }

  private _addWindowEntity = (): void => {
    const first = Object.keys(this.hass?.states ?? {}).find((entityId) => entityId.startsWith("binary_sensor."));
    if (!first) return;
    this._emitConfig({ ...this._config, climate_window_entities: [...(this._config.climate_window_entities ?? []), first] });
  };

  private _updateWindowEntity(index: number, entityId: string): void {
    const windows = [...(this._config.climate_window_entities ?? [])];
    if (entityId) windows[index] = entityId;
    else windows.splice(index, 1);
    this._emitConfig({ ...this._config, climate_window_entities: windows });
  }

  private _removeWindowEntity(index: number): void {
    const windows = (this._config.climate_window_entities ?? []).filter((_, candidate) => candidate !== index);
    const next = { ...this._config };
    if (windows.length) next.climate_window_entities = windows;
    else delete next.climate_window_entities;
    this._emitConfig(next);
  }

  private _renderVisibilityOption(
    field: CardVisibilityField,
    label: TranslationKey,
  ) {
    return html`
      <label class="visibility-option">
        <input
          type="checkbox"
          .checked=${this._config[field] !== false}
          @change=${(event: Event) =>
            this._toggleBooleanConfig(
              field,
              Boolean((event.currentTarget as HTMLInputElement).checked),
            )}
        />
        <span>${this._t(label)}</span>
      </label>
    `;
  }

  private _renderZoneOrderRow(entityId: string, index: number, total: number) {
    const checked = this._selectedEntities().includes(entityId);
    return html`
      <div
        class="zone-row"
        draggable="true"
        @dragstart=${(event: DragEvent) => this._handleZoneDragStart(entityId, event)}
        @dragover=${(event: DragEvent) => this._handleZoneDragOver(event)}
        @drop=${(event: DragEvent) => this._handleZoneDrop(entityId, event)}
        @dragend=${this._handleZoneDragEnd}
      >
        <ha-icon icon="mdi:drag"></ha-icon>
        <label
          class="zone-visibility"
          title=${this._t(checked ? "cardThermostatVisible" : "cardThermostatHidden")}
          @click=${(event: Event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            aria-label=${controlUnitLabel(this._scheduleData, this.hass, entityId)}
            .checked=${checked}
            ?disabled=${checked && this._selectedEntities().length <= 1}
            @change=${(event: Event) =>
              this._toggleEntityVisibility(entityId, Boolean((event.currentTarget as HTMLInputElement).checked))}
          />
        </label>
        <span>${controlUnitLabel(this._scheduleData, this.hass, entityId)}</span>
        <div class="row-actions">
          <button
            class="icon-button"
            type="button"
            title=${this._t("moveUp")}
            ?disabled=${index === 0}
            @click=${() => this._moveZone(entityId, -1)}
          >
            <ha-icon icon="mdi:chevron-up"></ha-icon>
          </button>
          <button
            class="icon-button"
            type="button"
            title=${this._t("moveDown")}
            ?disabled=${index === total - 1}
            @click=${() => this._moveZone(entityId, 1)}
          >
            <ha-icon icon="mdi:chevron-down"></ha-icon>
          </button>
        </div>
      </div>
    `;
  }

  private async _loadManagedEntities(): Promise<void> {
    if (!this.hass || this._loading) {
      return;
    }

    this._loading = true;
    this._error = undefined;
    const generation = ++this._managedLoadGeneration;
    const connection = rawScheduleHass(this.hass).connection;
    const view = this._selectedView();
    const current = () => this.isConnected && generation === this._managedLoadGeneration
      && this.hass !== undefined && rawScheduleHass(this.hass).connection === connection && this._selectedView() === view;
    try {
      const data = await connection.sendMessagePromise<ScheduleResponse>({
        type: "velair/get_schedule",
      });
      if (!current()) return;
      this._entities = data.configured_entities;
      this._scheduleData = data;
      this._loaded = true;
    } catch (error) {
      if (!current()) return;
      this._error = error instanceof Error ? error.message : this._t("unableLoad");
      this._entities = this._config.selected_entity ? [this._config.selected_entity] : [];
    } finally {
      if (current()) this._loading = false;
    }
  }

  private _orderedEntities(): string[] {
    if (this._selectedView() === "climate-everyday") {
      return everydayClimateEntityIds(this._scheduleData, {
        zone_order: this._config.zone_order ?? this._selectedEntities(),
      });
    }
    if (PHYSICAL_CLIMATE_CARD_VIEWS.has(this._config.view ?? "overview-status") && this._scheduleData) {
      const entities = filteredPhysicalClimateIds(this._scheduleData);
      const ordered = (this._config.zone_order ?? []).filter(id => entities.includes(id));
      return [...ordered, ...entities.filter(id => !ordered.includes(id))];
    }
    const entities = this._config.view === "climate" || !this._scheduleData ? [...this._entities] : controlUnitIds(this._scheduleData);
    const selected = this._config.selected_entity && this._config.view !== "climate" ? controlUnitId(this._scheduleData, this._config.selected_entity) : this._config.selected_entity;
    if (selected && !entities.includes(selected)) entities.unshift(selected);

    const knownEntities = new Set(entities);
    const orderedEntities = (this._config.zone_order ?? []).filter((entityId) => knownEntities.has(entityId));
    const unorderedEntities = entities.filter((entityId) => !orderedEntities.includes(entityId));
    return [...orderedEntities, ...unorderedEntities];
  }

  private _selectedEntities(): string[] {
    if (this._selectedView() === "climate-everyday") {
      return everydayClimateEntityIds(this._scheduleData, this._config);
    }
    if (PHYSICAL_CLIMATE_CARD_VIEWS.has(this._config.view ?? "overview-status") && this._scheduleData) {
      return filteredPhysicalClimateIds(this._scheduleData, this._config.entities);
    }
    const entities = this._orderedEntities();
    const selectedEntities = [...new Set(this._config.entities?.map(id => this._config.view === "climate" ? id : controlUnitId(this._scheduleData, id)).filter((entityId) => entities.includes(entityId)) ?? [])];
    return selectedEntities.length ? selectedEntities : entities;
  }

  private _updateConfig(field: "title", value: string): void {
    const nextConfig: VelairCardConfig = { ...this._config };
    const trimmed = value.trim();

    if (trimmed) {
      nextConfig[field] = trimmed;
    } else {
      delete nextConfig[field];
    }

    this._emitConfig(nextConfig);
  }

  private _updateFirstWeekday(value: string): void {
    const nextConfig: VelairCardConfig = { ...this._config };
    nextConfig.first_weekday = WEEKDAYS.includes(value) ? value : "monday";
    delete nextConfig.selected_weekday;
    this._emitConfig(nextConfig);
  }

  private _updateActiveSetupControls(value: string): void {
    const nextConfig: VelairCardConfig = { ...this._config };
    if (value === "modes" || value === "profiles") {
      nextConfig.active_setup_controls = value as ActiveSetupControls;
    } else {
      delete nextConfig.active_setup_controls;
    }
    this._emitConfig(nextConfig);
  }

  private _activeSetupControls(): ActiveSetupControls {
    const value = this._config.active_setup_controls;
    return value === "modes" || value === "profiles" ? value : "both";
  }

  private _toggleBooleanConfig(field: CardVisibilityField, checked: boolean): void {
    const nextConfig: VelairCardConfig = { ...this._config };
    if (checked) {
      delete nextConfig[field];
    } else {
      nextConfig[field] = false;
    }
    this._emitConfig(nextConfig);
  }

  private _moveZone(entityId: string, direction: -1 | 1): void {
    const entities = this._orderedEntities();
    const currentIndex = entities.indexOf(entityId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= entities.length) {
      return;
    }

    const nextEntities = [...entities];
    [nextEntities[currentIndex], nextEntities[nextIndex]] = [nextEntities[nextIndex], nextEntities[currentIndex]];
    this._updateZoneOrder(nextEntities);
  }

  private _handleZoneDragStart(entityId: string, event: DragEvent): void {
    this._draggedEntity = entityId;
    event.dataTransfer?.setData("text/plain", entityId);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
    }
  }

  private _handleZoneDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
  }

  private _handleZoneDrop(targetEntityId: string, event: DragEvent): void {
    event.preventDefault();
    const draggedEntityId = event.dataTransfer?.getData("text/plain") || this._draggedEntity;
    this._draggedEntity = undefined;
    if (!draggedEntityId || draggedEntityId === targetEntityId) {
      return;
    }

    const entities = this._orderedEntities().filter((entityId) => entityId !== draggedEntityId);
    const targetIndex = entities.indexOf(targetEntityId);
    if (targetIndex < 0) {
      return;
    }

    entities.splice(targetIndex, 0, draggedEntityId);
    this._updateZoneOrder(entities);
  }

  private _handleZoneDragEnd = (): void => {
    this._draggedEntity = undefined;
  };

  private _updateZoneOrder(entityIds: string[]): void {
    const nextConfig: VelairCardConfig = {
      ...this._config,
      zone_order: entityIds,
    };
    if (this._selectedView() !== "climate-everyday") delete nextConfig.selected_entity;
    this._emitConfig(nextConfig);
  }

  private _toggleEntityVisibility(entityId: string, checked: boolean): void {
    const entities = this._orderedEntities();
    const selectedEntities = new Set(this._selectedEntities());
    if (checked) {
      selectedEntities.add(entityId);
    } else if (selectedEntities.size > 1) {
      selectedEntities.delete(entityId);
    }

    const orderedSelection = entities.filter((candidate) => selectedEntities.has(candidate));
    const nextConfig: VelairCardConfig = { ...this._config };
    if (this._selectedView() === "climate-everyday") {
      nextConfig.entities = orderedSelection;
      this._emitConfig(nextConfig);
      return;
    }
    if (orderedSelection.length === entities.length) {
      delete nextConfig.entities;
    } else {
      nextConfig.entities = orderedSelection;
    }
    if (nextConfig.selected_entity && !orderedSelection.includes(nextConfig.selected_entity)) {
      delete nextConfig.selected_entity;
    }
    this._emitConfig(nextConfig);
  }

  private _emitConfig(nextConfig: VelairCardConfig): void {
    this._config = nextConfig;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        bubbles: true,
        composed: true,
        detail: { config: nextConfig },
      }),
    );
  }

  private _inputValue(event: Event): string {
    return (event.currentTarget as HTMLInputElement | HTMLSelectElement).value;
  }

  private _t(
    key: TranslationKey,
    replacements: Record<string, string | number> = {},
  ): string {
    return translate(this._language(), key, replacements);
  }

  private _updateView(value: string): void {
    this._openThermostatsInitially = true;
    this._expandedClimateAction = undefined;
    const nextConfig: VelairCardConfig = { ...this._config };
    nextConfig.view = LOVELACE_CARD_VIEWS.includes(value as VelairCardView)
      ? value as VelairCardView
      : "overview-status";
    this._emitConfig(nextConfig);
  }

  private _language(): SupportedLanguage {
    return languageFromHass(this.hass);
  }

  private _firstWeekday(): string {
    const configuredWeekday = this._config.first_weekday ?? this._config.selected_weekday ?? "monday";
    return WEEKDAYS.includes(configuredWeekday) ? configuredWeekday : "monday";
  }

  private _weekdayName(weekday: string): string {
    return weekdayName(this._language(), weekday);
  }

  private _viewLabel(view: VelairCardView): string {
    const labels: Record<VelairCardView, TranslationKey> = {
      "overview": "overview",
      "climate": "cardViewClimate",
      "climate-everyday": "cardViewClimateEveryday",
      "profiles": "profiles",
      "modes": "modesTitle",
      "overview-status": "cardViewOverviewStatus",
      "overview-boosts": "cardViewOverviewBoosts",
      "overview-events": "cardViewOverviewEvents",
      "overview-timeline": "cardViewOverviewTimeline",
      "overview-zones": "cardViewOverviewZones",
      "active-setup": "cardViewActiveSetup",
      "schedules": "cardViewSchedules",
      "templates": "templates",
      "room-groups": "roomGroups",
      "supply-control": "supplyControl",
      "supply-live": "supplyLiveCardView",
      "sensors": "cardViewSensors",
      "comfort": "cardViewComfort",
      "preconditioning": "cardViewPreconditioning",
      "planned-return": "plannedReturn",
      "diagnostics": "diagnostics",
      "settings": "settings",
    };
    return this._t(labels[view]);
  }

  private _selectedView(): VelairCardView {
    const configuredView = this._config.view;
    return configuredView && LOVELACE_CARD_VIEWS.includes(configuredView)
      ? configuredView
      : "overview-status";
  }

  private _showsFirstWeekdayOption(): boolean {
    return FIRST_WEEKDAY_CARD_VIEWS.has(this._selectedView());
  }

  private _showsActiveSetupControls(): boolean {
    return ACTIVE_SETUP_CONTROL_CARD_VIEWS.has(this._selectedView());
  }

  private _showsComfortVisibilityOptions(): boolean {
    return COMFORT_VISIBILITY_CARD_VIEWS.has(this._selectedView());
  }

  private _showsThermostatOptions(): boolean {
    return THERMOSTAT_FILTER_CARD_VIEWS.has(this._selectedView());
  }

  private _showsRoomAssistVisibilityOptions(): boolean {
    return ROOM_ASSIST_VISIBILITY_CARD_VIEWS.has(this._selectedView());
  }

  private _showsClimateCardOptions(): boolean {
    return CLIMATE_CARD_VIEWS.has(this._selectedView());
  }

  private _friendlyEntityName(entityId: string): string {
    return controlUnitName(this._scheduleData, this.hass, entityId);
  }

  static styles = [css`
    ${typographyBase}
    .editor {
      display: grid;
      gap: 16px;
      padding: 4px 0;
    }

    label span {
      color: var(--secondary-text-color);
      display: block;
      font-size: ${fontSize.secondary};
      margin-bottom: 4px;
    }

    p {
      color: var(--secondary-text-color);
      font-size: ${fontSize.secondary};
      margin: 4px 0 0;
    }

    .section-label {
      color: var(--primary-text-color);
      display: block;
      font-size: ${fontSize.section};
      font-weight: ${fontWeight.semibold};
    }

    input,
    select {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      box-sizing: border-box;
      color: var(--primary-text-color);
      font: inherit;
      min-height: 40px;
      padding: 8px;
      width: 100%;
    }
    @media (max-width: 600px) {
      input:not([type="checkbox"], [type="radio"]), select { font-size: ${fontSize.touch}; }
    }

    .climate-card-options, .climate-card-window-editor { display: grid; gap: 12px; }
    .climate-card-option-group { background: color-mix(in srgb, var(--secondary-background-color) 72%, var(--card-background-color)); border: 1px solid var(--divider-color); border-radius: 10px; padding: 11px; }
    .climate-card-actions-editor:not(.climate-card-option-group) { background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 9px; padding: 9px 10px; }
    .climate-card-option-group > summary, .climate-card-actions-editor > summary { align-items: center; cursor: pointer; display: flex; gap: 8px; justify-content: space-between; list-style: none; min-height: 24px; }
    .climate-card-option-group > summary::-webkit-details-marker, .climate-card-actions-editor > summary::-webkit-details-marker { display: none; }
    .climate-card-option-group > summary > ha-icon, .climate-card-actions-editor > summary > ha-icon { --mdc-icon-size: 20px; color: var(--secondary-text-color); flex: 0 0 auto; transition: transform .16s ease; }
    .climate-card-option-group[open] > summary > ha-icon, .climate-card-actions-editor[open] > summary > ha-icon { transform: rotate(180deg); }
    .climate-card-option-content { display: grid; gap: 10px; padding-top: 10px; }
    .everyday-options { gap: 9px; }
    .everyday-options :is(details, .climate-card-option-content, .everyday-group, label, select) { min-width: 0; }
    .everyday-options > details { overflow-anchor: none; padding-block: 0; }
    .everyday-options > details > summary { min-height: 44px; padding-block: 9px; scroll-margin-block-end: min(30vh, 180px); }
    .everyday-heading { display: grid; gap: 4px; overflow-wrap: anywhere; }
    .everyday-heading small { font-size: ${fontSize.secondary}; color: var(--secondary-text-color); line-height: 1.35; }
    .everyday-options > details > .climate-card-option-content {
      padding-block: 12px;
      border-top: 1px solid var(--divider-color);
    }
    .everyday-group { display: grid; gap: 8px; }
    .everyday-group + .everyday-group { padding-top: 12px; border-top: 1px solid var(--divider-color); }
    .everyday-options .everyday-advanced { padding: 0; background: none; border: 0; }
    .everyday-advanced > summary { min-height: 44px; font-size: ${fontSize.action}; }
    .everyday-advanced > summary .section-label { color: color-mix(in srgb, var(--primary-color) 60%, var(--primary-text-color)); }
    .everyday-options .visibility-option { box-sizing: border-box; min-height: 44px; cursor: pointer; }
    .everyday-group[data-everyday-group="indicators"] { grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
    .everyday-group > .section-label { grid-column: 1 / -1; }
    .everyday-advanced > .climate-card-option-content { padding: 0 0 6px; }
    .everyday-options summary:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .climate-card-option-group label > small { color: var(--secondary-text-color); display: block; font-size: ${fontSize.secondary}; line-height: 1.4; margin-top: 5px; }
    .humidity-source-selection { overflow-wrap: anywhere; }
    .everyday-humidity-source { min-width: 0; }
    label > .humidity-source-row-heading {
      align-items: baseline; display: flex; flex-wrap: wrap; gap: 2px 12px; justify-content: space-between;
    }
    .humidity-source-row-heading > span { color: var(--primary-text-color); font-weight: ${fontWeight.medium}; margin: 0; overflow-wrap: anywhere; }
    .humidity-source-row-heading > small { font-size: ${fontSize.compact}; }
    .humidity-source-selection > code { font-size: inherit; }
    .climate-card-name-row { align-items: center; display: grid; gap: 7px; grid-template-columns: minmax(0, 1fr) auto; }
    .climate-card-name-row .icon-button { min-height: 40px; width: 40px; }
    .climate-card-feature-editor-body { border-left: 2px solid color-mix(in srgb, var(--primary-color) 32%, var(--divider-color)); display: grid; gap: 9px; padding-left: 10px; }
    .nested-option { border-left: 2px solid color-mix(in srgb, var(--primary-color) 45%, var(--divider-color)); display: grid; gap: 8px; margin-left: 9px; padding-left: 10px; }
    .quick-boost-bounds { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr)); gap: 8px; align-items: end; }
    .quick-boost-bounds > input { min-height: 44px; }
    .quick-boost-bounds > input:disabled { opacity: .6; }
    .quick-boost-bounds input::placeholder { color: var(--secondary-text-color); opacity: 1; }
    .initial-duration-label { font-size: ${fontSize.secondary}; color: var(--secondary-text-color); margin-bottom: 4px; }
    .quick-boost-duration {
      --choice-height: 40px;
      --accent: var(--primary-color);
      --line: var(--divider-color);
      --surface: var(--card-background-color);
      --gold: var(--primary-text-color);
      width: 100%;
      box-sizing: border-box;
    }
    .quick-boost-duration label { flex: 1; }
    .quick-boost-duration input:disabled { opacity: .6; }
    .option-description { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 1.4; }
    .climate-card-humidity-heading { align-items: center; display: flex; font-size: ${fontSize.secondary}; gap: 4px; }
    .option-description a { color: var(--primary-color); }
    .everyday-timeline-ranges, .everyday-timeline-range-edit { display: grid; gap: 8px; }
    .everyday-timeline-range-list { list-style: none; margin: 0; padding: 0; }
    .everyday-timeline-range {
      align-items: center; border-bottom: 1px solid var(--divider-color); display: grid; gap: 5px 8px;
      grid-template-columns: minmax(0, 1fr) auto 40px; min-height: 48px; padding-block: 4px;
    }
    .everyday-timeline-range-bounds, .everyday-timeline-range-limit, .everyday-timeline-range-color,
    .everyday-timeline-range-result { align-items: center; display: flex; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
    .everyday-timeline-range-limit > span { display: inline; margin: 0; }
    .everyday-timeline-range-limit > input { padding-inline: 5px; width: 7ch; }
    :is(.everyday-timeline-range, .everyday-window-contact-row, .climate-card-action-heading) > .icon-button.danger {
      background: transparent;
      border-color: transparent;
      color: var(--error-color, #c62828);
      min-height: 40px;
      padding: 0;
      width: 40px;
    }
    :is(.everyday-timeline-range, .everyday-window-contact-row, .climate-card-action-heading) > .icon-button.danger:enabled:hover {
      background: color-mix(in srgb, var(--error-color, #c62828) 10%, transparent);
    }
    .everyday-timeline-range-color > input, .everyday-timeline-new-range input[type="color"] { padding: 4px; width: 40px; }
    .everyday-timeline-color-sample {
      border: 1px solid; border-radius: 6px; display: inline-flex; font-size: ${fontSize.compact}; padding: 4px; white-space: nowrap;
    }
    .everyday-timeline-range-edit { background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 8px; padding: 8px; }
    .everyday-timeline-new-range { display: flex; flex-wrap: wrap; gap: 8px 12px; }
    .everyday-timeline-new-range input[type="text"] { width: 10ch; }
    .everyday-timeline-range-buttons { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
    .everyday-timeline-add-range { justify-self: start; }
    .everyday-timeline-range-error { color: var(--error-color, var(--primary-text-color)); grid-column: 1 / -1; }
    @media (max-width: 420px) {
      .everyday-timeline-range { gap: 4px; }
      .everyday-timeline-range-color { flex-direction: column; }
    }
    .climate-card-window-row { display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr) auto; }
    .everyday-window-contact-row { align-items: center; font-size: ${fontSize.secondary}; overflow-wrap: anywhere; }
    .add-window { align-items: center; background: transparent; border: 1px dashed var(--divider-color); border-radius: 8px; color: var(--primary-color); cursor: pointer; display: inline-flex; gap: 6px; justify-content: center; padding: 8px; }
    .add-window:disabled { color: var(--disabled-text-color, var(--secondary-text-color)); cursor: default; opacity: .65; }
    .climate-card-custom-actions { border-top: 1px solid var(--divider-color); display: grid; gap: 10px; padding-top: 10px; }
    .climate-card-custom-actions > div:first-child { display: grid; gap: 3px; }
    .climate-card-custom-actions > div:first-child small { color: var(--secondary-text-color); line-height: 1.4; }
    .climate-card-action-editor { background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 9px; padding: 9px 10px; }
    .climate-card-action-heading { align-items: center; display: grid; gap: 7px; grid-template-columns: auto auto minmax(0, 1fr) auto auto; }
    .climate-card-action-heading:has(> .climate-card-action-toggle) { grid-template-columns: auto auto minmax(0, 1fr) auto; }
    .climate-card-action-toggle { cursor: pointer; display: grid; min-height: 44px; min-width: 44px; place-items: center; }
    .climate-card-action-heading > ha-icon { --mdc-icon-size: 20px; }
    .climate-card-fixed-action.boost .climate-card-action-heading > ha-icon { color: var(--warning-color, #e69b35); }
    .climate-card-fixed-action.planned-return .climate-card-action-heading > ha-icon { color: var(--velair-planned-return-color, #9575cd); }
    .climate-card-fixed-action.pause .climate-card-action-heading > ha-icon { color: var(--info-color, #3aa7c9); }
    .climate-card-action-heading > span { display: grid; min-width: 0; }
    .climate-card-action-heading strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .climate-card-action-heading small { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 1.3; margin-top: 2px; overflow-wrap: anywhere; white-space: normal; }
    .climate-card-custom-action-body { border-top: 1px solid var(--divider-color); display: grid; gap: 9px; margin-top: 9px; padding-top: 10px; }
    .climate-card-custom-action-controls { display: flex; gap: 2px; }
    .climate-card-custom-action-controls .icon-button, .climate-card-action-heading > .icon-button { min-height: 36px; width: 36px; }
    .climate-card-action-disclosure ha-icon { transition: transform .16s ease; }
    .climate-card-action-disclosure { grid-column: -2 / -1; }
    .climate-card-action-disclosure[aria-expanded="true"] ha-icon { transform: rotate(180deg); }
    .climate-card-custom-action-appearance { display: grid; gap: 4px 8px; grid-template-columns: minmax(0, 1fr) 72px; }
    .climate-card-custom-action-appearance > label { display: grid; grid-row: span 2; grid-template-rows: subgrid; min-width: 0; }
    .climate-card-custom-action-appearance > label > span { align-self: start; margin: 0; overflow-wrap: anywhere; }
    label .climate-card-custom-action-icon-heading { align-items: baseline; display: flex; flex-wrap: wrap; gap: 4px 8px; }
    .climate-card-custom-action-icon-heading > a { color: var(--link-text-color, var(--primary-color)); font-size: ${fontSize.secondary}; line-height: 1.3; text-decoration: none; }
    .climate-card-custom-action-icon-heading > a:hover { text-decoration: underline; }
    .climate-card-custom-action-icon-heading > a:focus-visible { border-radius: 3px; outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .climate-card-custom-action input[type="color"] { cursor: pointer; padding: 4px; }

    @media (prefers-reduced-motion: reduce) {
      .climate-card-option-group > summary > ha-icon, .climate-card-actions-editor > summary > ha-icon, .climate-card-action-disclosure ha-icon { transition: none; }
    }

    @media (max-width: 420px) {
      .climate-card-action-editor { padding-inline: 7px; }
      .climate-card-action-heading { gap: 4px; }
      .climate-card-custom-action-controls .icon-button, .climate-card-action-heading > .icon-button { min-height: 36px; width: 36px; }
    }

    .notice {
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      padding: 12px;
    }

    .notice.error {
      background: color-mix(in srgb, var(--error-color) 12%, transparent);
      border-color: var(--error-color);
    }

    .zone-order,
    .zone-list,
    .card-visibility-options,
    .visibility-list {
      display: grid;
      gap: 8px;
    }

    .zone-row {
      align-items: center;
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      cursor: grab;
      display: grid;
      gap: 8px;
      grid-template-columns: 24px 24px minmax(0, 1fr) auto;
      min-height: 42px;
      padding: 8px;
    }

    .zone-row:active {
      cursor: grabbing;
    }

    .zone-row span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .zone-visibility {
      align-items: center;
      display: inline-flex;
      justify-content: center;
      margin: 0;
      min-height: 24px;
    }

    .zone-visibility input {
      cursor: pointer;
      height: 16px;
      margin: 0;
      min-height: 0;
      padding: 0;
      width: 16px;
    }

    .zone-visibility input:disabled {
      cursor: default;
    }

    .visibility-option {
      align-items: center;
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      display: grid;
      gap: 8px;
      grid-template-columns: 20px minmax(0, 1fr);
      margin: 0;
      min-height: 42px;
      padding: 8px;
    }

    .visibility-option input, .climate-card-action-toggle input {
      cursor: pointer;
      height: 16px;
      margin: 0;
      min-height: 0;
      padding: 0;
      width: 16px;
    }

    .visibility-option span {
      color: var(--primary-text-color);
      font-size: ${fontSize.body};
      margin: 0;
    }

    .row-actions {
      display: inline-flex;
      gap: 4px;
    }

    .icon-button {
      align-items: center;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      color: var(--primary-text-color);
      cursor: pointer;
      display: inline-flex;
      height: 32px;
      justify-content: center;
      width: 32px;
    }

    .icon-button:disabled {
      cursor: default;
      opacity: 0.45;
    }

    .empty {
      color: var(--secondary-text-color);
      font-size: ${fontSize.secondary};
    }
  `, everydayTimelineColorStyles, inlineHelpStyles, informationEditorStyles, quickBoostDurationStyles];
}
