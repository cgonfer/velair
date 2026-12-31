import { movedLibraryIds, libraryOrderResponseIsCurrent } from "../domain/library-order";
import { focusLibraryOrderControl } from "../views/library-order-controls";
import { climateCardBoostTemperatureError, climateCardBoostTargetPayload, type ClimateCardBoostDraft } from "../domain/climate-card-boost";
import { controlUnitId, controlUnitIds, controlUnitState, controlUnitZone } from "../domain/control-units";
import { currentArrivalPreparation, preparationRoom } from "../domain/planned-return-preparation";
import { everydayControlLevel, everydayRunningMode } from "../domain/everyday-climate";
import { targetFormatsForEntity } from "../domain/target-format-policy";
import { activeClimateProfileZoneEffect } from "../domain/climate-profiles";
import { resolveDayLayout, selectedDayGroup, schedulesEqual } from "../domain/day-layouts";
import { scheduleUsagePath, type PanelSubsection } from "../domain/panel-routes";
import { isScheduleResponseCurrent, rawScheduleHass, type PanelScheduleSession, type PanelScheduleState } from "../controllers/panel-schedule-session";
import { acquireLovelaceScheduleSession } from "../controllers/lovelace-schedule-sessions";
import { isRuntimeScheduleSnapshot } from "../controllers/schedule-runtime-updates";
import { OverviewPauseRemoval } from "../controllers/overview-pause-removal";
import { normalizeTemplateBlocks } from "../controllers/template-impact";
import { cancelTemplatePreview, queueTemplatePreview, refreshTemplatePreview } from "../controllers/template-preview";
import { LitElement, type PropertyValues } from "lit";
import { dismissInlineHelpWithin, dismissDisconnectedInlineHelp } from "../views/inline-help";
import { property, state } from "lit/decorators.js";
import { draftBlocksFromScheduleBlocks } from "../domain/draft-blocks";
import { PresetPreviewCache, presetPreviewKey } from "../domain/preset-preview";
import { resolvedResourceBlock } from "../domain/resource-display";
import { linkDraftDay, linkedDraftBlocks } from "../domain/linked-schedules";
import { type TemplateImpact } from "../controllers/template-impact";
import { backendErrorMessage } from "../domain/backend-errors";
import {
  INITIAL_LOADING_DELAY_MS,
  OPERATION_SUCCESS_VISIBLE_MS,
  PORTABLE_SECTIONS,
  WEEKDAYS,
} from "../constants";
import {
  asCardContextHost,
  dictionaryLabelForHost,
  effectiveView,
  firstWeekdayForHost,
  inputValue,
  isCardView,
  languageForHost,
  orderedWeekdaysForHost,
  orderedZoneIdsForHost,
  preconditioningInputsChanged,
  shortWeekdayNameForHost,
  shouldUpdateForHass,
  translateForHost,
  visibleZoneIdsForHost,
  weekdayNameForHost,
} from "../controllers/card-context";
import type {
  BlockDraftSource,
  ClimateCardCustomAction,
  ComfortSettings,
  ComfortSettingsUpdate,
  DraftScheduleBlock,
  DiagnosticsSnapshot,
  EntityDiagnostic,
  HomeAssistant,
  NormalizedBlocks,
  PortableSection,
  PanelSettings,
  ExternalChangePolicy,
  ScheduleBlock,
  ScheduleEvent,
  ScheduleResponse,
  ZonePauseReason,
  ScheduleTemplate,
  PreconditioningSettings,
  PreconditioningSettingsUpdate,
  VelairCardConfig,
  VelairCardView,
  VelairPortablePayload,
} from "../types";
import { EMPTY_DIAGNOSTIC_HISTORY_FILTERS } from "../domain/diagnostics-history";
import { climateCardMenuPosition } from "../domain/climate-card-menu";
import { validScriptEntityId, type ClimateCardPauseDraft } from "../domain/climate-card-actions";
import { climateCardOwner } from "../domain/climate-card";
import {
  climateCardPublishedHvacModes,
  climateCardRuntimeBlocksThermostat,
  climateCardTargetPayload,
  climateCardControlState,
  climateCardKeepsAutomatic,
  climateCardNativeTargetState,
  type ClimateCardTargetField,
} from "../domain/climate-card-controls";
import {
  DEFAULT_DIAGNOSTICS_LOG_COLUMNS,
  diagnosticsLogContentWidth,
  fitDiagnosticsLogColumns,
} from "../domain/diagnostics-log-layout";
import type { SupportedLanguage, TranslationKey } from "../translations";
import { cardStyles } from "../styles/card-styles";
import { VelairApiClient } from "../api/client";
import type { PortableSummaryItem } from "../domain/portable";
import { changedPreconditioningEventEntityIds, weekdayForDate } from "../domain/schedule-events";
import { availableScheduleTemplates, scheduleTemplatesFromStored, templateLabel } from "../domain/templates";
import {
  overviewTimelineInitialScrollLeft,
  timelineNowMarker,
  type TimelineBlock,
} from "../domain/timeline";
import {
  asSchedulerControlsHost,
  canResumeScheduler,
  closeSchedulerMenu,
  handleSchedulerMenuToggle,
  nextCountdownExpirationMs,
  pauseExpirationMs,
  pauseProgressPercent,
  pauseScheduler,
  resumeScheduler,
  stopPauseTick,
  syncPauseTick,
  toggleNextEvents,
} from "../controllers/scheduler-controls";
import {
  asNoticeHost,
  clearSuccessNoticeTimer,
  dismissNotice,
  showSuccess,
  type SuccessNoticeCountdown,
} from "../controllers/notice-actions";
import { NoticeTransitions } from "../controllers/notice-transitions";
import {
  addBlock,
  asDraftActionsHost,
  removeBlock,
  setDraftBlockStart,
  toggleCopyTarget,
  setCopyTargetPreset,
  toggleZoneTarget,
  updateDraftBlock,
} from "../controllers/draft-actions";
import {
  asDraftValidationHost,
  hasDraftValidationError,
  temperatureError,
} from "../controllers/draft-validation";
import {
  asPortabilityHost,
  asSensorEntityIdsHost,
  resetSensorEntityIdsReview,
  previewSensorEntityIds,
  applySensorEntityIds,
  toggleSensorEntityId,
  downloadPortablePayload,
  exportPortableData,
  handlePortableImportFile,
  importAvailableSections,
  importPortableData,
  portableExportItems,
  portableImportItems,
  portableSectionLabel,
  portableSummaryItem,
  resetVelairData,
  togglePortableSection,
} from "../controllers/portability-actions";
import {
  asSettingsActionsHost,
  handleSettingsZoneDragEnd,
  handleSettingsZoneDragOver,
  handleSettingsZoneDragStart,
  handleSettingsZoneDrop,
  moveSettingsZone,
  saveSettings,
  saveZoneComfort,
  saveZonePreconditioning,
  resetZonePreconditioningLearning,
  resetZonePreconditioningSettings,
  updateSettingsFirstWeekday,
  updateSettingsZoneOrder,
} from "../controllers/settings-actions";
import {
  asTimelineHost,
  handleTimelineDragEnd,
  handleTimelineDragOver,
  handleTimelineDragStart,
  handleTimelineDrop,
  handleTimelineResizeEnd,
  handleTimelineResizeMove,
  handleTimelineResizeStart,
  resizeTimelineBlock,
  sortDraftBlocks,
  timelineBlocks,
} from "../controllers/timeline-interactions";
import {
  applySelectedDayToZones,
  asScheduleActionsHost,
  clampBlocksForEntity,
  copySelectedDay,
  normalizeDraftBlocks,
  saveSelectedDay,
  unsupportedModeError,
} from "../controllers/schedule-actions";
import {
  applyScheduleData,
  asScheduleStateHost,
  draftContentFingerprint,
  blocksForSource,
  loadSchedule,
  receiveScheduleUpdate,
  resetDraftBlocks,
  selectEntity,
  selectWeekday,
  setBlocksForSource,
} from "../controllers/schedule-state";
import {
  asClimateDisplayHost,
  climateProvidedData,
  climateSupportedModesForHost,
  dateLocaleForHost,
  entityDiagnostic,
  entityExists,
  entityFanModeOptionsForHost,
  entityHumidityLimitsForHost,
  entityPresetModeOptionsForHost,
  entitySwingHorizontalModeOptionsForHost,
  entitySwingModeOptionsForHost,
  entityTemperatureLimitsForHost,
  entityTemperatureStepForHost,
  fanModeOptions,
  formatDateTimeForHost,
  formatEventActionForHost,
  formatEventModeForHost,
  formatRemaining,
  formatScheduleTimeForHost,
  formatTemperatureForHost,
  formatTemperatureLimit,
  friendlyEntityName,
  humidityLimits,
  hvacModeOptions,
  presetModeOptions,
  swingHorizontalModeOptions,
  swingModeOptions,
  temperatureLimits,
  temperatureStep,
  temperatureUnitForHost,
  templateTemperatureLimits,
  uniqueModes,
} from "../controllers/climate-display";
import {
  applySelectedTemplate,
  applyTemplateToTargets,
  asTemplateActionsHost,
  createTemplate,
  createTemplateKey,
  deleteSelectedTemplate,
  resetTemplateDraft,
  saveSelectedTemplateFromLibrary,
  saveTemplate,
  selectScheduleTemplate,
  selectTemplate,
  setTemplateListScrollIndicators,
  syncTemplateListScrollIndicators,
  templateListClass,
  templateNameInputValue,
  templateTargetKey,
  toggleTemplateApplyPanel,
  toggleTemplateApplyTargetForHost,
  uniqueTemplateNameForHost,
  updateTemplateDirty,
  updateTemplateNameDraft,
} from "../controllers/template-actions";
import { asVelairViewHost, type ClimateServiceOptions } from "../host-types";
import { renderCardContent } from "../views/card-content";
import {
  dismissOperationStatusAcrossViews,
  OPERATION_STATUS_DISMISSED_EVENT,
} from "../views/operation-status-view";

export class VelairCard extends LitElement {
  private _panelScheduleSession?: PanelScheduleSession;
  private _lovelaceScheduleLease?: ReturnType<typeof acquireLovelaceScheduleSession>;
  private _detachPanelSchedule?: () => void;

  public get scheduleSession(): PanelScheduleSession | undefined { return this._panelScheduleSession ?? this._lovelaceScheduleLease?.session; }
  public set scheduleSession(session: PanelScheduleSession | undefined) {
    if (session === this._panelScheduleSession) return;
    this._detachPanelSchedule?.();
    this._detachPanelSchedule = undefined;
    this._panelScheduleSession = session;
    if (this.isConnected) this._syncScheduleSession();
  }

  private _syncScheduleSession(): void {
    if (this._panelScheduleSession || !this._hass?.connection || !this.isConnected) {
      this._releaseLovelaceSchedule();
    } else {
      const lease = acquireLovelaceScheduleSession(this._hass, this);
      if (lease !== this._lovelaceScheduleLease) {
        this._releaseLovelaceSchedule();
        this._lovelaceScheduleLease = lease;
      }
    }
    this._attachPanelSchedule();
  }

  private _releaseLovelaceSchedule(): void {
    if (!this._lovelaceScheduleLease) return;
    this._detachPanelSchedule?.();
    this._detachPanelSchedule = undefined;
    this._lovelaceScheduleLease.release();
    this._lovelaceScheduleLease = undefined;
  }

  private _attachPanelSchedule(): void {
    if (!this.scheduleSession || this._detachPanelSchedule) return;
    this._detachPanelSchedule = this.scheduleSession.attach((state) => {
      if (state.data && state.data !== this._panelScheduleData) {
        this._panelScheduleData = state.data;
        this._applyLocalScheduleData(state.data);
      } else if (!state.data) {
        this._panelScheduleData = undefined;
        this._data = undefined;
      }
      this._loading = state.loading;
      this._snapshotStatus = state.snapshotStatus;
      if (!this._error || this._error === this._panelScheduleError) this._error = state.error;
      this._panelScheduleError = state.error;
    });
  }
  private _panelScheduleData?: ScheduleResponse;
  private _panelScheduleError?: string;
  private _hass?: HomeAssistant;

  public get hass(): HomeAssistant | undefined {
    return this.scheduleSession?.hassFor(this._hass) ?? this._hass;
  }

  public set hass(value: HomeAssistant | undefined) {
    value = value && rawScheduleHass(value);
    const oldValue = this._hass;
    const oldGlobalUnit = oldValue?.config?.unit_system?.temperature;
    const nextGlobalUnit = value?.config?.unit_system?.temperature;
    const globalUnitChanged = oldGlobalUnit !== nextGlobalUnit;
    const refreshPreconditioning = preconditioningInputsChanged(
      asCardContextHost(this),
      value,
      oldValue,
    );
    this._hass = value;
    if (oldValue?.connection !== value?.connection) {
      resetSensorEntityIdsReview(asSensorEntityIdsHost(this));
      if (oldValue?.connection) {
        this._diagnosticsSubscriptionGeneration += 1;
        this._subscribingDiagnostics = false;
        if (this._unsubscribeDiagnostics) void this._unsubscribeDiagnostics();
        this._unsubscribeDiagnostics = undefined;
        this._diagnosticsSnapshotAuthoritative = false;
        this._latestDiagnostics = undefined;
        if (this._data?.diagnostics) this._data = { ...this._data, diagnostics: undefined };
      }
      this._scheduleSubscriptionGeneration += 1;
      this._subscribing = false;
      if (!this.scheduleSession) this._loading = false;
      if (this._unsubscribeUpdates) void this._unsubscribeUpdates();
      this._unsubscribeUpdates = undefined;
    }
    if (this.isConnected) this._syncScheduleSession();
    if (this._shouldUpdateForHass(value, oldValue)) {
      this.requestUpdate("hass", oldValue);
    }
    if (refreshPreconditioning) {
      this._schedulePreconditioningRefresh();
    }
    if (globalUnitChanged && oldValue && this._data) {
      // Stored values are migrated atomically by the backend. Never mutate
      // drafts from a Home Assistant state update: doing so can double-convert
      // values while the scheduler is deliberately blocked.
      this._temperatureUnitReloadPending = true;
      if (this.scheduleSession && value) {
        this._temperatureUnitReloadPending = false;
        void this.scheduleSession.refresh(value);
      } else void this._loadSchedule();
    }
  }

  private _api(): VelairApiClient | undefined {
    return this.hass ? new VelairApiClient(this.hass) : undefined;
  }

  @property({ type: String }) public view: VelairCardView = "overview-status";
  @property({ attribute: false }) public learningDiagnosticEntity?: string;
  @property({ attribute: false }) public resourceUsage?: import("../types").ResourceUsage;
  @property({ attribute: false }) public subsection?: PanelSubsection;
  @property({ attribute: false }) public presetKey?: string;
  private _presetKeyApplied = false;
  private _resourceUsageApplied = false;
  private _learningDiagnosticEntityApplied?: string;

  private _openLearningDiagnostics(entityId: string): void {
    this.dispatchEvent(new CustomEvent("velair-open-learning-diagnostics", {
      bubbles: true, composed: true, detail: entityId,
    }));
  }

  private _applyLearningDiagnosticEntity(): void {
    if (this._effectiveView() !== "diagnostics" || !this.learningDiagnosticEntity
      || this._learningDiagnosticEntityApplied === this.learningDiagnosticEntity) return;
    this._learningDiagnosticEntityApplied = this.learningDiagnosticEntity;
    this._selectedDiagnosticEntity = this.learningDiagnosticEntity;
    this._diagnosticsHistoryFilters = {
      sources: new Set([this.learningDiagnosticEntity]), category: "preconditioning", from: "", to: "",
    };
  }

  private async _applyResourceUsage(usage: import("../types").ResourceUsage): Promise<void> {
    if (!("code" in usage) || usage.code !== "temperature_out_of_range") return this._openResourceUsage(usage);
    const issue = usage as import("../types").ScheduleIssue;
    let root = this.renderRoot;
    if (issue.template_link_mode === "full" && issue.template_key) {
      if (this._effectiveView() !== "templates" || !this._scheduleTemplates().some(t => t.key === issue.template_key)) return;
      this._selectTemplate(issue.template_key);
      await this.updateComplete;
      if (this._selectedTemplateKey !== issue.template_key) return;
    } else {
      await this._openResourceUsage(usage);
      await this.updateComplete;
      if (usage.source === "profile") {
        const profile = this.renderRoot.querySelector<import("./profiles-view-element").VelairProfilesView>("velair-profiles-view");
        if (!profile) return;
        await profile.updateComplete;
        root = profile.renderRoot;
      }
    }
    const row = Array.from(root.querySelectorAll<HTMLElement>(".editable-block")).find(el => el.dataset.blockStart === usage.start);
    const field = Array.from(row?.querySelectorAll<HTMLInputElement>("input[data-target-field]") ?? [])
      .find(el => el.dataset.targetField === issue.field);
    field?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "center", inline: "nearest" });
  }

  private async _openResourceUsage(usage: import("../types").ResourceUsage): Promise<void> {
    if (!controlUnitIds(this._data).includes(usage.entity_id) || !WEEKDAYS.includes(usage.weekday)) return;
    if (usage.source === "profile" && this._data?.profiles?.find(profile => profile.key === usage.profile_key)?.zones[usage.entity_id]?.behavior !== "schedule") return;
    if (this._effectiveView() !== "schedules") {
      this.dispatchEvent(new CustomEvent("velair-open-resource-usage", { bubbles: true, composed: true, detail: usage }));
      return;
    }
    this._selectScheduleSource(usage.source === "default" ? "default" : "profile");
    if (this._scheduleSource !== (usage.source === "default" ? "default" : "profile")) return;
    if (usage.source === "default") { this._selectEntity(usage.entity_id); if (this._selectedEntity === usage.entity_id) this._selectWeekday(usage.weekday); }
    else { await this.updateComplete; this.renderRoot.querySelector<import("./profiles-view-element").VelairProfilesView>("velair-profiles-view")?.focusUsage(usage); }
  }

  private async _openNextEventSchedule(entityId: string, weekday?: string, target?: string | import("../types").PlannedReturnTarget): Promise<void> {
    const owner = controlUnitId(this._data, entityId);
    if (!controlUnitIds(this._data).includes(owner)) return;
    if (typeof target === "object" && target.kind === "previous") {
      const status = this._data?.planned_return_status;
      if (status?.destination_target?.kind !== "previous") return;
      const room = preparationRoom(currentArrivalPreparation(status), owner)?.source;
      if (room?.schedule_source === "profile" && room.profile_id) target = { kind: "profile", id: room.profile_id };
      else if (room?.schedule_source === "default") target = { kind: "default" };
      else return;
    }
    const day = weekday && WEEKDAYS.includes(weekday) ? weekday
      : WEEKDAYS.includes(this._selectedWeekday) ? this._selectedWeekday : weekdayForDate(new Date());
    const modeId = typeof target === "string" ? target : target?.kind === "mode" ? target.id : undefined;
    const mode = modeId ? this._data?.modes?.find(candidate => candidate.key === modeId) : undefined;
    if (modeId && modeId !== "default" && !mode) return;
    const profile = typeof target === "object" && target.kind === "profile"
      ? this._data?.profiles?.find(candidate => candidate.key === target.id) : undefined;
    if (typeof target === "object" && target.kind === "profile" && !profile) return;
    const selectionData = target && this._data ? {
      ...this._data,
      profile_selection: { base_profile_ids: profile ? [profile.key] : mode?.profile_ids ?? [], base_mode_id: mode?.key ?? null, zone_profile_overrides: {} },
      effective_zone_profiles: undefined, effective_profile_ids: undefined,
    } : this._data;
    const effect = activeClimateProfileZoneEffect(selectionData, owner);
    const usage: import("../types").ResourceUsage = {
      source: effect?.zone.behavior === "schedule" ? "profile" : "default",
      entity_id: owner, weekday: day,
      ...(effect?.zone.behavior === "schedule" ? { profile_key: effect.profile.key } : {}),
    };
    if (!this._hasExternalConfig) { await this._openResourceUsage(usage); return; }
    window.history.pushState({ from: `${window.location.pathname}${window.location.search}${window.location.hash}` }, "", scheduleUsagePath(usage));
    window.dispatchEvent(new CustomEvent("location-changed"));
  }

  @state() private _config: VelairCardConfig = {};
  @state() private _changedNextEventIds = new Set<string>();
  @state() private _climateCardBoost?: ClimateCardBoostDraft;
  @state() private _climateCardPause?: ClimateCardPauseDraft;
  @state() private _climateCardServiceAction?: "boost" | "cancel-boost" | "pause" | "resume";
  @state() private _climateCardThermostatAction?: "temperature" | "hvac-mode";
  @state() private _climateCardActionsMenuOpen = false;
  @state() private _climateCardActionsHasOverflow = false;
  @state() private _climateCardActionsCanScrollLeft = false;
  @state() private _climateCardActionsCanScrollRight = false;
  @state() private _climateCardCurrentStateCollapsed = true;
  @state() private _climateCardPreconditioningCollapsed = true;
  @state() private _climateCardRoomAssistCollapsed = true;
  @state() private _climateCardScriptAction?: string;
  @state() private _climateCardScriptFeedback?: { key: string; status: "success" | "error"; message: string };
  @state() private _data?: ScheduleResponse;
  @state() private _error?: string;
  @state() private _loading = false;
  @state() private _showInitialLoading = false;
  @state() private _snapshotStatus?: PanelScheduleState["snapshotStatus"];

  private _retrySchedule(): void {
    this.scheduleSession?.retry();
  }
  @state() private _saving = false;
  @state() private _saveMessage?: string;
  @state() private _selectedEntity?: string;
  @state() private _scheduleSource: "default" | "profile" = "default";
  @state() private _climateCardPlannedReturnOpen = false;
  @state() private _plannedReturnDirty = false;
  @state() private _plannedReturnBusy = false;
  private _setPlannedReturnBusy(busy: boolean): void { this._plannedReturnBusy = busy; }
  public canNavigatePanel(): boolean {
    return !this._roomGroupsBusy && !this._plannedReturnBusy && !this._applyingTemplateTargets && !this._sharedDemandBusy
      && !this._presetLibraryBusy && !this._templateAction
      && !this.renderRoot?.querySelector<import("./profiles-view-element").VelairProfilesView>("velair-profiles-view")?.scheduleSavePending;
  }
  private _setPlannedReturnDirty(dirty: boolean): void { this._plannedReturnDirty = dirty; }
  @state() private _profileScheduleDirty = false;
  @state() private _presetLibraryDirty = false;
  @state() private _presetLibraryBusy = false;
  @state() private _presetLibraryDraft?: import("../types").PresetLibraryDraft;
  @state() private _roomGroupsDirty = false;
  @state() private _roomGroupsBusy = false;
  private _roomGroupsDraft?: import("./room-groups-settings-element").RoomGroupsDraft;
  private _setRoomGroupsState(dirty: boolean, busy: boolean, draft?: import("./room-groups-settings-element").RoomGroupsDraft): void {
    this._roomGroupsDirty = dirty;
    this._roomGroupsBusy = busy;
    this._roomGroupsDraft = draft;
  }
  @state() private _sharedDemandDirty = false;
  @state() private _sharedDemandBusy = false;
  @state() private _sharedSupplyLibraryDraft?: import("./shared-demand-settings-element").SharedSupplyLibraryDraft;
  private _setSharedSupplyLibraryState(dirty: boolean, draft?: import("./shared-demand-settings-element").SharedSupplyLibraryDraft, busy = false): void {
    this._sharedDemandDirty = dirty;
    this._sharedSupplyLibraryDraft = draft;
    this._sharedDemandBusy = busy;
  }
  private _setPresetLibraryDirty(dirty: boolean, draft?: import("../types").PresetLibraryDraft, busy = false): void { this._presetLibraryDirty = dirty; this._presetLibraryDraft = draft; this._presetLibraryBusy = busy; }
  @state() private _selectedWeekday = "monday";
  @state() private _draftBlocks: DraftScheduleBlock[] = [];
  @state() private _draftTemplateLink?: import("../types").TemplateLink;
  @state() private _templateImpact?: TemplateImpact;
  @state() private _templatePreviewPending = false;
  @state() private _templatePreviewError?: string;
  @state() private _templateLinkedDaysOpen = false;
  private _setTemplateLinkedDaysOpen(open: boolean): void { this._templateLinkedDaysOpen = open; }
  private _templateConfigurationRevision?: number;
  @state() private _templateLibrarySource: "templates" | "presets" = "templates";
  public selectPanelSubsection(subsection?: PanelSubsection): boolean {
    if (this._effectiveView() === "schedules") {
      const source = subsection === "profiles" ? "profile" : "default";
      this._selectScheduleSource(source);
      return this._scheduleSource === source;
    }
    if (this._effectiveView() === "templates") {
      const source = subsection === "presets" ? "presets" : "templates";
      this._selectTemplateLibrarySource(source);
      return this._templateLibrarySource === source;
    }
    return true;
  }

  private _notifySubsection(subsection: PanelSubsection): void {
    this.dispatchEvent(new CustomEvent("velair-subsection-changed", { bubbles: true, composed: true, detail: subsection }));
  }

  private _selectTemplateLibrarySource(source: "templates" | "presets"): void {
    if (source === this._templateLibrarySource) return;
    if (this._applyingTemplateTargets || this._templateAction || this._presetLibraryBusy) return;
    if ((this._newTemplateDraft || this._templateApplication?.dirty) && !this._confirmDiscardChanges()) return;
    if (this._newTemplateDraft) this._resetTemplateDraft();
    this._templateApplication = undefined;
    this._templateApplyOpen = false;
    this._templateLibrarySource = source;
    this._notifySubsection(source);
  }
  private async _editPreset(key: string): Promise<void> {
    if (this._effectiveView() !== "templates") {
      this.dispatchEvent(new CustomEvent("velair-open-preset", { bubbles: true, composed: true, detail: key }));
      return;
    }
    this._selectTemplateLibrarySource("presets");
    await this.updateComplete;
    this.renderRoot.querySelector<import("./preset-library-element").VelairPresetLibrary>("velair-preset-library")?.editPreset(key);
  }
  private _setTemplateImpact(impact?: TemplateImpact): void {
    this._templateImpact = impact;
    this._templateDirty = true;
    queueTemplatePreview(asTemplateActionsHost(this));
  }
  private _draftConfigurationRevision?: number;
  private _draftSavedDayLayoutKey?: string;
  private _layoutOnlyDirty = false;
  @state() private _draftDayLayoutKey = "individual";
  @state() private _dayLayoutConflict = false;
  @state() private _groupBaseChosen = false;
  private _draftContentBaseline?: string;
  private _selectDayLayout(key: string): boolean {
    if (this._saving) return false;
    if (key === this._draftDayLayoutKey) return true;
    if (this._dirty && !this._layoutOnlyDirty && !this._confirmDiscardChanges()) return false;
    this._resetDraftBlocks();
    this._draftDayLayoutKey = resolveDayLayout(key).layout.key;
    this._groupBaseChosen = false;
    this._markDirty();
    return true;
  }
  private _chooseGroupBase(day: string): boolean {
    if (this._saving || this._materializingTemplate) return false;
    if (this._dayLayoutConflict) { this._error = this._t("dayLayoutConflict"); return false; }
    if (this._groupBaseChosen && draftContentFingerprint(asScheduleStateHost(this)) !== this._draftContentBaseline && !this._confirmDiscardChanges()) return false;
    const layout = this._draftDayLayoutKey;
    const revision = this._draftConfigurationRevision;
    const savedLayout = this._draftSavedDayLayoutKey;
    this._selectedWeekday = day;
    this._resetDraftBlocks();
    this._draftDayLayoutKey = layout;
    this._draftConfigurationRevision = revision;
    this._draftSavedDayLayoutKey = savedLayout;
    this._groupBaseChosen = true;
    this._markDirty();
    return true;
  }

  private readonly _presetPreviews = new PresetPreviewCache();

  private _presetPreviewKey(block: DraftScheduleBlock, index: number, source: BlockDraftSource): string {
    return presetPreviewKey([this._selectedEntity, this._selectedWeekday, this._scheduleSource, source, index, this._data?.configuration_revision, this._data?.temperature_unit, source === "schedule" && this._draftTemplateLink?.mode === "full" ? this._draftTemplateLink : undefined], block);
  }

  private _effectivePresetBlock(block: DraftScheduleBlock, index: number, source: BlockDraftSource): ScheduleBlock | undefined {
    if (source === "template") {
      const candidate = this._templateImpact?.preview;
      const preview = candidate?.configuration_revision === this._data?.configuration_revision ? candidate : undefined;
      if (this._templatePreviewPending || this._templatePreviewError) return undefined;
      const raw = preview?.template.key === this._templateDraftKey
        ? preview.template.blocks : this._data?.templates?.find((template) => template.key === this._templateDraftKey)?.blocks;
      const original = raw?.find((item) => block.slot_id ? item.slot_id === block.slot_id : item.start === block.start);
      if (!original || original.preset_key !== block.preset_key) return undefined;
      const concrete = preview?.template.key === this._templateDraftKey ? preview.resolved_template_blocks : this._data?.resolved_template_blocks?.[this._templateDraftKey];
      const effective = concrete?.find((item) => block.slot_id ? item.slot_id === block.slot_id : item.start === original.start);
      return effective ? { ...effective, start: block.start } : undefined;
    }
    const cached = this._presetPreviews.get(this._presetPreviewKey(block, index, source))?.block;
    if (cached) return { ...cached, start: block.start };
    if (!block.preset_key || source !== "schedule") return undefined;
    const resolved = resolvedResourceBlock(this._data, { source: "default", entity_id: this._selectedEntity ?? "", weekday: this._selectedWeekday, start: block.start, slot_id: block.slot_id }, block.preset_key)?.block;
    if (resolved) this._presetPreviews.remember(this._presetPreviewKey(block, index, source), resolved);
    return resolved ? { ...resolved, start: block.start } : undefined;
  }

  private _timelineTemplateLinkForDay(weekday: string): import("../types").TemplateLink | undefined {
    return weekday === this._selectedWeekday ? this._draftTemplateLink : this._data?.zones[this._selectedEntity ?? ""]?.template_links?.[weekday];
  }

  private _effectivePresetBlockForDay(block: DraftScheduleBlock, index: number, weekday: string): ScheduleBlock | undefined {
    if (weekday === this._selectedWeekday) return this._effectivePresetBlock(block, index, "schedule");
    return (block.preset_key || this._timelineTemplateLinkForDay(weekday)?.mode === "full") ? resolvedResourceBlock(this._data, {
      source: "default", entity_id: this._selectedEntity ?? "", weekday, start: block.start, slot_id: block.slot_id,
    }, block.preset_key)?.block : undefined;
  }

  private _presetSettingsStatusForDay(block: DraftScheduleBlock, index: number, weekday: string): "loading" | "unavailable" | undefined {
    return weekday === this._selectedWeekday ? this._presetSettingsStatus(block, index, "schedule")
      : this._effectivePresetBlockForDay(block, index, weekday) ? undefined : "unavailable";
  }

  private _presetSettingsStatus(block: DraftScheduleBlock, index: number, source: BlockDraftSource): "loading" | "unavailable" | undefined {
    if (this._effectivePresetBlock(block, index, source)) return undefined;
    if (source === "template") return this._templatePreviewPending ? "loading" : "unavailable";
    return this._presetPreviews.get(this._presetPreviewKey(block, index, source))?.status ?? "loading";
  }

  private _retryPresetSettings(block: DraftScheduleBlock, index: number, source: BlockDraftSource): void {
    if (source === "template") { void refreshTemplatePreview(asTemplateActionsHost(this)); return; }
    this._presetPreviews.invalidate(this._presetPreviewKey(block, index, source));
    this._refreshPresetPreviews();
  }

  private _refreshPresetPreviews(): void {
    if (this._draftTemplateLink?.mode === "full") {
      const blocks = linkedDraftBlocks(this._draftTemplateLink, this._data?.templates ?? [], this._data?.temperature_unit);
      if (JSON.stringify(blocks) !== JSON.stringify(this._draftBlocks)) this._draftBlocks = blocks;
    }
    if (this._scheduleSource !== "default") { this._presetPreviews.retain(new Set()); return; }
    this._presetPreviews.retain(new Set(this._draftBlocks.map((block, index) => this._presetPreviewKey(block, index, "schedule"))));
    const fullLink = this._draftTemplateLink?.mode === "full" ? { ...this._draftTemplateLink } : undefined;
    let fullDayPreview: ReturnType<VelairApiClient["previewDailySchedule"]> | undefined;
    this._draftBlocks.forEach((block, index) => {
      if ((!block.preset_key && !fullLink) || this._effectivePresetBlock(block, index, "schedule")) return;
      const key = this._presetPreviewKey(block, index, "schedule");
      const entityId = this._selectedEntity;
      const weekday = this._selectedWeekday;
      const start = block.start;
      this._presetPreviews.request(key, async () => {
        const api = this._api();
        if (!api || !entityId) throw new Error(this._t("unableLoad"));
        const response = await (fullLink
          ? (fullDayPreview ??= api.previewDailySchedule(entityId, weekday, { template_link: fullLink }))
          : api.previewDailySchedule(entityId, weekday, { blocks: [{ start, preset_key: block.preset_key }] }));
        return response.blocks.find((item) => item.start === start);
      }, () => key === this._presetPreviewKey(this._draftBlocks[index] ?? {} as DraftScheduleBlock, index, "schedule"), () => this.requestUpdate(), () => undefined);
    });
  }

  private _setPresetForBlock(index: number, key: string, source: BlockDraftSource): void {
    if (source === "schedule" && this._draftTemplateLink?.mode === "full") return;
    if (!key) { void this._unlinkPresetBlock(index, source); return; }
    const blocks = this._blocksForSource(source);
    if (blocks[index]) this._presetPreviews.invalidate(this._presetPreviewKey(blocks[index], index, source));
    this._setBlocksForSource(source, blocks.map((block, i) => i === index ? { start: block.start, slot_id: block.slot_id, preset_key: key, action: "", hvac_mode: "" } : block));
    this._markBlocksDirty(source);
  }

  private async _unlinkPresetBlock(index: number, source: BlockDraftSource): Promise<void> {
    const blocks = this._blocksForSource(source);
    if (!blocks[index]?.preset_key || (source === "schedule" && (!this._selectedEntity || this._draftTemplateLink?.mode === "full"))) return;
    const key = this._presetPreviewKey(blocks[index], index, source);
    const start = blocks[index].start;
    const current = () => start === this._blocksForSource(source)[index]?.start && key === this._presetPreviewKey(this._blocksForSource(source)[index] ?? {} as DraftScheduleBlock, index, source);
    try {
      let effective = this._effectivePresetBlock(blocks[index], index, source);
      if (!effective) {
        const api = this._api();
        if (!api) throw new Error(this._t("unableLoad"));
        if (source === "template") {
          await refreshTemplatePreview(asTemplateActionsHost(this));
          effective = this._effectivePresetBlock(blocks[index], index, source);
        } else {
          const response = await api.previewDailySchedule(this._selectedEntity!, this._selectedWeekday, { blocks: [{ start: blocks[index].start, preset_key: blocks[index].preset_key }] });
          effective = response.blocks.find((block) => block.start === blocks[index].start);
        }
      }
      if (!effective || !current()) return;
      const draft = draftBlocksFromScheduleBlocks([{ ...effective, slot_id: blocks[index].slot_id }], this._data?.temperature_unit)[0];
      this._setBlocksForSource(source, this._blocksForSource(source).map((block, i) => i === index ? draft : block));
      this._markBlocksDirty(source);
    } catch (error) { if (current()) this._error = backendErrorMessage(error, this._t("unableSave")); }
  }

  private _setDayTemplateLink(key: string): boolean {
    if (this._materializingTemplate) return false;
    if (key === this._draftTemplateLink?.template_key) return true;
    const template = availableScheduleTemplates(this._data?.templates).find((item) => item.key === key);
    if (!template || (this._draftBlocks.length > 0
      && !window.confirm(this._t("hoursReplaceConfirmation", { name: template.name ?? template.key })))) return false;
    this._draftTemplateLink = this._draftTemplateLink?.mode === "full"
      ? { mode: "full", template_key: key } : linkDraftDay(template, this._draftBlocks);
    this._draftBlocks = linkedDraftBlocks(this._draftTemplateLink, this._data?.templates ?? [], this._data?.temperature_unit);
    this._markBlocksDirty("schedule");
    return true;
  }

  @state() private _materializingTemplate = false;
  private _materializationError?: string;
  private async _materializeFullDay(link: import("../types").TemplateLink): Promise<DraftScheduleBlock[] | undefined> {
    const api = this._api();
    if (!api || !this._selectedEntity || this._materializingTemplate) return undefined;
    const fingerprint = () => JSON.stringify([this._selectedEntity, this._selectedWeekday, this._scheduleSource, this._data?.configuration_revision, this._draftTemplateLink, this._draftBlocks]);
    const snapshot = fingerprint();
    const revision = this._data?.configuration_revision;
    const entity = this._selectedEntity;
    const day = this._selectedWeekday;
    if (this._error === this._materializationError) this._error = undefined;
    this._materializationError = undefined;
    this._materializingTemplate = true;
    try {
      const preview = await api.previewDailySchedule(entity, day, { template_link: link });
      if (snapshot !== fingerprint()) return undefined;
      if ((revision !== undefined && preview.configuration_revision !== revision) || !Array.isArray(preview.materialized_blocks)) throw new Error(this._t("linkedConfigurationUnavailable"));
      return draftBlocksFromScheduleBlocks(preview.materialized_blocks, this._data?.temperature_unit);
    } catch (error) {
      if (snapshot === fingerprint()) {
        this._materializationError = backendErrorMessage(error, this._t("unableLoad"));
        this._error = this._materializationError;
      }
      return undefined;
    } finally { this._materializingTemplate = false; }
  }

  private async _setDayTemplateScope(mode: "hours" | "full"): Promise<boolean> {
    if (this._materializingTemplate) return false;
    const link = this._draftTemplateLink;
    if (!link || (link.mode ?? "hours") === mode) return true;
    const template = availableScheduleTemplates(this._data?.templates).find((item) => item.key === link.template_key);
    if (!template) return false;
    if (mode === "full" && !window.confirm(this._t("templateFullReplaceConfirmation"))) return false;
    const blocks = mode === "hours" ? await this._materializeFullDay(link) : this._draftBlocks;
    if (!blocks) return false;
    this._draftTemplateLink = mode === "full" ? { mode, template_key: link.template_key } : linkDraftDay(template, blocks);
    this._draftBlocks = linkedDraftBlocks(this._draftTemplateLink, this._data?.templates ?? [], this._data?.temperature_unit);
    this._markBlocksDirty("schedule");
    return true;
  }

  private async _restoreOwnDaySchedule(): Promise<boolean> {
    if (this._materializingTemplate) return false;
    if (this._draftBlocks.length > 0 && !window.confirm(this._t("hoursRestoreConfirmation"))) return false;
    const zone = this._selectedEntity ? this._data?.zones[this._selectedEntity] : undefined;
    const savedLink = zone?.template_links?.[this._selectedWeekday];
    const blocks = savedLink?.mode === "full" ? await this._materializeFullDay(savedLink) : savedLink
      ? linkedDraftBlocks(savedLink, this._data?.templates ?? [], this._data?.temperature_unit)
      : draftBlocksFromScheduleBlocks(zone?.schedule[this._selectedWeekday] ?? [], this._data?.temperature_unit);
    if (!blocks) return false;
    this._draftBlocks = blocks.map(({ slot_id: _slot, ...block }) => block);
    this._draftTemplateLink = undefined;
    this._markBlocksDirty("schedule");
    return true;
  }

  private async _unlinkDayTemplate(): Promise<void> {
    if (!this._draftTemplateLink || this._materializingTemplate) return;
    const blocks = this._draftTemplateLink.mode === "full" ? await this._materializeFullDay(this._draftTemplateLink) : this._draftBlocks;
    if (!blocks) return;
    this._draftTemplateLink = undefined;
    this._draftBlocks = blocks.map(({ slot_id: _slot, ...block }) => block);
    this._markBlocksDirty("schedule");
  }
  @state() private _dirty = false;
  @state() private _dismissedOperationId?: string;
  @state() private _dirtyEntityId?: string;
  @state() private _copyTargets = new Set<string>();
  @state() private _copying = false;
  @state() private _zoneTargets = new Set<string>();
  @state() private _applyingZones = false;
  @state() private _selectedTemplateKey = "";
  @state() private _newTemplateDraft?: ScheduleTemplate;
  @state() private _newTemplateSaveError?: string;
  @state() private _templateNameDraft = "";
  @state() private _templateNameDraftKey = "";
  @state() private _templateDraftBlocks: DraftScheduleBlock[] = [];
  @state() private _templateDraftKey = "";
  @state() private _templateDirty = false;
  @state() private _templateApplication?: import("../controllers/template-application").TemplateApplicationState;
  @state() private _templateApplyOpen = false;
  @state() private _templateApplyTargets = new Set<string>();
  @state() private _applyingTemplateTargets = false;
  @state() private _templateListCanScrollUp = false;
  @state() private _templateListCanScrollDown = false;
  @state() private _templateAction?: "save" | "delete" | "order";
  @state() private _settingsSaving = false;
  @state() private _selectedDiagnosticEntity?: string;
  @state() private _diagnosticsHistorySaving = false;
  @state() private _diagnosticsHistoryFilters = { ...EMPTY_DIAGNOSTIC_HISTORY_FILTERS };
  @state() private _diagnosticsSourceFilterOpen = false;
  @state() private _diagnosticsSourcePlacement: "up" | "down" = "down";
  @state() private _diagnosticsSourceMaxHeight?: number;
  @state() private _diagnosticsLogColumns = { ...DEFAULT_DIAGNOSTICS_LOG_COLUMNS };
  @state() private _diagnosticsLogAvailableWidth = diagnosticsLogContentWidth(900);
  @state() private _diagnosticsExportOpen = false;
  @state() private _diagnosticsRedactEntityIds = true;
  @state() private _temperatureMigrationAction?: "°C" | "°F";
  @state() private _sensorIdsPreview?: import("../types").SensorEntityIdsPreview;
  @state() private _sensorIdsResult?: import("../types").SensorEntityIdsResult;
  @state() private _sensorIdsSelected = new Set<string>();
  @state() private _sensorIdsAction?: "preview" | "apply";
  @state() private _sensorIdsError?: string;
  @state() private _maintenanceAction?: "reset";
  @state() private _portabilityAction?: "export" | "import";
  @state() private _exportSections = new Set<PortableSection>(PORTABLE_SECTIONS);
  @state() private _expandedComfortZones = new Set<string>();
  @state() private _expandedPreconditioningZones = new Set<string>();
  @state() private _importSections = new Set<PortableSection>();
  @state() private _importPayload?: VelairPortablePayload;
  @state() private _importFileName = "";
  @state() private _pauseDurationMinutes = 60;
  @state() private _controlAction?: "pause" | "resume";
  @state() private _manualControlActions: Record<string, "enter" | "resume"> = {};
  @state() private _schedulerMenuOpen = false;
  @state() private _nextEventsOpen = false;
  @state() private _nextEventChangeRevision = 0;
  private readonly _overviewPauseRemoval = new OverviewPauseRemoval(this);
  @state() private _overviewPauseDialog?: import("../host-types").OverviewPauseDialog;
  @state() private _overviewTimelineDetail?: string;
  @state() private _overviewTimelineDetailAnchor?: number;
  @state() private _overviewTimelineDetailEntityId?: string;
  @state() private _successNoticeCountdown?: SuccessNoticeCountdown;
  @state() private _timelineNow = new Date();
  private _scheduleSubscriptionGeneration = 0;
  private _unsubscribeUpdates?: () => Promise<void> | void;
  private _unsubscribeDiagnostics?: () => Promise<void> | void;
  private _subscribingDiagnostics = false;
  private _diagnosticsSubscriptionGeneration = 0;
  private _latestDiagnostics?: DiagnosticsSnapshot;
  private _diagnosticsSnapshotAuthoritative = false;
  private _diagnosticsLogResizeObserver?: ResizeObserver;
  private _diagnosticsLogObservedElement?: Element;
  private _climateCardActionsResizeObserver?: ResizeObserver;
  private _climateCardActionsObservedElement?: HTMLElement;
  private _subscribing = false;
  private _successNoticeTimeout?: number;
  private _operationStatusTimeout?: number;
  private _pauseTick?: number;
  private _pauseTickDelay?: number;
  private _preconditioningRefreshTimer?: number;
  private _nextEventChangeTimeout?: number;
  private _timelineNowTick?: number;
  private _initialLoadingTimer?: number;
  private readonly _operationalNotices = new NoticeTransitions(() => this.requestUpdate());
  private _temperatureUnitReloadPending = false;
  private _overviewTimelineScrollInitialized = false;
  private _draggedTimelineIndex?: number;
  private _timelineResize?: {
    edge: "start" | "end";
    index: number;
    source: BlockDraftSource;
    track: HTMLElement;
  };
  private _draggedSettingsEntity?: string;
  private _hasExternalConfig = false;
  private _previousBodyCursor?: string;
  private _previousDocumentCursor?: string;
  private _diagnosticsSourcePositionFrame?: number;
  private _climateCardActionsMenuPositionFrame?: number;
  private _climateCardScriptFeedbackTimeout?: number;
  private readonly _handleOperationStatusDismissed = (event: Event): void => {
    const operationId = (event as CustomEvent<string>).detail;
    if (operationId !== this._data?.operation_status?.id) {
      return;
    }
    this._dismissedOperationId = operationId;
    this._clearOperationStatusTimer();
  };
  private readonly _handleDiagnosticsOutsidePointerDown = (event: PointerEvent): void => {
    if (!this._diagnosticsSourceFilterOpen) return;
    const inside = event.composedPath().some((item) =>
      item instanceof Element && item.classList.contains("diagnostics-source-filter"));
    if (!inside) this._setDiagnosticsSourceFilterOpen(false);
  };
  private readonly _scheduleDiagnosticsSourcePosition = (): void => {
    if (this._diagnosticsSourcePositionFrame !== undefined) return;
    const view = this.ownerDocument.defaultView;
    if (!view) return;
    this._diagnosticsSourcePositionFrame = view.requestAnimationFrame(() => {
      this._diagnosticsSourcePositionFrame = undefined;
      this._positionDiagnosticsSourceFilter();
    });
  };
  private readonly _handleClimateCardActionsOutsidePointerDown = (event: PointerEvent): void => {
    if (!this._climateCardActionsMenuOpen) return;
    const inside = event.composedPath().some((item) => item instanceof Element && (
      item.classList.contains("climate-card-actions-menu")
      || item.classList.contains("climate-card-actions-menu-trigger")
    ));
    if (!inside) this._closeClimateCardActionsMenu();
  };
  private readonly _scheduleClimateCardActionsMenuPosition = (): void => {
    if (this._climateCardActionsMenuPositionFrame !== undefined) return;
    const view = this.ownerDocument.defaultView;
    if (!view) return;
    this._climateCardActionsMenuPositionFrame = view.requestAnimationFrame(() => {
      this._climateCardActionsMenuPositionFrame = undefined;
      this._positionClimateCardActionsMenu();
    });
  };
  public setConfig(config: VelairCardConfig): void {
    if (this._climateCardPlannedReturnOpen && !this._closeClimateCardPlannedReturn()) return;
    if (this._climateCardActionsMenuOpen) this._closeClimateCardActionsMenu();
    const previousConfig = this._config;
    const hadExternalConfig = this._hasExternalConfig;
    const nextConfig = config ?? {};
    if (!hadExternalConfig || previousConfig.climate_current_state_default_collapsed !== nextConfig.climate_current_state_default_collapsed) {
      this._climateCardCurrentStateCollapsed = nextConfig.climate_current_state_default_collapsed !== false;
    }
    if (!hadExternalConfig || previousConfig.climate_room_assist_default_collapsed !== nextConfig.climate_room_assist_default_collapsed) {
      this._climateCardRoomAssistCollapsed = nextConfig.climate_room_assist_default_collapsed !== false;
    }
    if (!hadExternalConfig || previousConfig.climate_preconditioning_default_collapsed !== nextConfig.climate_preconditioning_default_collapsed) {
      this._climateCardPreconditioningCollapsed = nextConfig.climate_preconditioning_default_collapsed !== false;
    }
    this._hasExternalConfig = true;
    const previousSelectedEntity = this._selectedEntity;
    this._config = nextConfig;
    this._selectedEntity = config?.selected_entity;
    if (this._data) {
      const visibleZoneIds = this._visibleZoneIds(this._data.configured_entities);
      if (!this._selectedEntity || !visibleZoneIds.includes(this._selectedEntity)) {
        this._selectedEntity = visibleZoneIds[0];
      }
    }
    this._selectedWeekday = this._firstWeekday();
    if (this._selectedEntity !== previousSelectedEntity || nextConfig.view !== previousConfig.view) {
      this._cancelClimateCardPause();
    }
    if (this._selectedEntity !== previousSelectedEntity) {
      this._resetDraftBlocks();
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._syncScheduleSession();
    if (!this.scheduleSession) void this._loadSchedule();
    this._syncInitialLoadingState();
    void this._subscribeUpdates();
    void this._syncDiagnosticsSubscription();
    this._syncTimelineNowTick();
    window.addEventListener(
      OPERATION_STATUS_DISMISSED_EVENT,
      this._handleOperationStatusDismissed,
    );
  }

  public disconnectedCallback(): void {
    resetSensorEntityIdsReview(asSensorEntityIdsHost(this));
    dismissInlineHelpWithin(this);
    this._detachPanelSchedule?.();
    this._detachPanelSchedule = undefined;
    this._releaseLovelaceSchedule();
    if (this._climateCardPlannedReturnOpen) {
      this._climateCardPlannedReturnOpen = false;
      this._plannedReturnDirty = false;
      this._plannedReturnBusy = false;
    }
    cancelTemplatePreview(asTemplateActionsHost(this));
    super.disconnectedCallback();
    this.ownerDocument.removeEventListener(
      "pointerdown", this._handleDiagnosticsOutsidePointerDown, true,
    );
    this.ownerDocument.defaultView?.removeEventListener("resize", this._scheduleDiagnosticsSourcePosition);
    this.ownerDocument.removeEventListener("scroll", this._scheduleDiagnosticsSourcePosition, true);
    this._cancelDiagnosticsSourcePosition();
    this._diagnosticsSourceFilterOpen = false;
    this._closeClimateCardActionsMenu();
    this._resetDiagnosticsExport();
    this._disconnectDiagnosticsLogResizeObserver();
    this._disconnectClimateCardActionsResizeObserver();
    this._diagnosticsSubscriptionGeneration += 1;
    this._scheduleSubscriptionGeneration += 1;
    this._loading = false;
    this._subscribing = false;
    if (this._unsubscribeUpdates) {
      void this._unsubscribeUpdates();
      this._unsubscribeUpdates = undefined;
    }
    if (this._unsubscribeDiagnostics) {
      void this._unsubscribeDiagnostics();
      this._unsubscribeDiagnostics = undefined;
    }
    this._dismissNotice("success");
    this._clearClimateCardScriptFeedback();
    this._operationalNotices.dispose();
    this._clearOperationStatusTimer();
    this._clearNextEventChangeTimer();
    this._clearPreconditioningRefreshTimer();
    this._clearOverviewTimelineDetail();
    this._overviewPauseDialog = undefined;
    this._clearInitialLoadingTimer();
    this._stopPauseTick();
    this._stopTimelineNowTick();
    window.removeEventListener(
      OPERATION_STATUS_DISMISSED_EVENT,
      this._handleOperationStatusDismissed,
    );
  }

  public getCardSize(): number {
    return 8;
  }

  public getGridOptions() {
    return {
      columns: 12,
      min_columns: 6,
      // Content grows with zones, notices and expanded controls in Sections dashboards.
      rows: "auto" as const,
    };
  }

  public static getStubConfig(): VelairCardConfig {
    return {
      title: "Velair",
      view: "overview-status",
      climate_actions: [{ type: "boost", enabled: true }, { type: "pause", enabled: true }, { type: "planned-return", enabled: true }],
    };
  }

  public static getConfigElement(): HTMLElement {
    return document.createElement("velair-card-editor");
  }

  protected updated(changedProperties: Map<string, unknown>): void {
    dismissDisconnectedInlineHelp();
    this._refreshPresetPreviews();
    if (changedProperties.has("presetKey")) this._presetKeyApplied = false;
    this._applyLearningDiagnosticEntity();
    if (changedProperties.has("resourceUsage")) this._resourceUsageApplied = false;
    if (this.presetKey && this._data && !this._presetKeyApplied) { this._presetKeyApplied = true; void this._editPreset(this.presetKey); }
    if (this.resourceUsage && this._data && !this._resourceUsageApplied) {
      this._resourceUsageApplied = true;
      void this._applyResourceUsage(this.resourceUsage);
    }
    if (!this.scheduleSession && changedProperties.has("hass") && this.hass && !this._data && !this._loading) {
      void this._loadSchedule();
    }
    if (changedProperties.has("hass") && this.hass) {
      void this._subscribeUpdates();
    }
    if (changedProperties.has("_saveMessage") && !this._saveMessage) {
      this._clearSuccessNoticeTimer();
    }
    if (changedProperties.has("_data")) {
      const previous = changedProperties.get("_data") as ScheduleResponse | undefined;
      if (previous && previous.configuration_revision !== this._data?.configuration_revision && this._templateDirty && this._templateDraftBlocks.some((block) => block.preset_key)) queueTemplatePreview(asTemplateActionsHost(this));
      this._syncOperationStatusTimer();
    }
    if (changedProperties.has("_loading") || changedProperties.has("_data")) {
      this._syncInitialLoadingState();
    }
    if (
      this._effectiveView() === "templates" &&
      (changedProperties.has("view") ||
        changedProperties.has("_data") ||
        changedProperties.has("_selectedTemplateKey") ||
        changedProperties.has("_templateListCanScrollUp") ||
        changedProperties.has("_templateListCanScrollDown"))
    ) {
      window.requestAnimationFrame(() => this._syncTemplateListScrollIndicators());
    }
    if (changedProperties.has("view") || changedProperties.has("_data") || changedProperties.has("_config")) {
      this._syncTimelineNowTick();
    }
    if (changedProperties.has("view") || changedProperties.has("_config") || changedProperties.has("hass")) {
      void this._syncDiagnosticsSubscription();
    }
    this._syncDiagnosticsLogResizeObserver();
    this._syncClimateCardActionsResizeObserver();
    if (changedProperties.has("_roomGroupsDirty") || changedProperties.has("_sharedDemandDirty") || changedProperties.has("_plannedReturnDirty") || changedProperties.has("_dirty") || changedProperties.has("_profileScheduleDirty") || changedProperties.has("_presetLibraryDirty") || changedProperties.has("_templateDirty") || changedProperties.has("_templateApplication")) {
      this.dispatchEvent(new CustomEvent("velair-dirty-changed", {
        bubbles: true,
        composed: true,
        detail: {
          dirty: this._roomGroupsDirty || this._sharedDemandDirty || this._plannedReturnDirty || Boolean(this._templateApplication?.dirty) || this._templateDirty || this._presetLibraryDirty || (this._scheduleSource === "profile" ? this._profileScheduleDirty : this._dirty),
          scope: this._scheduleSource === "profile" ? "profile" : "default-schedule",
        },
      }));
    }
    const effectiveView = this._effectiveView();
    const showsOverviewTimeline = effectiveView === "overview"
      || effectiveView === "overview-timeline"
      || effectiveView === "climate";
    if (!showsOverviewTimeline) {
      this._overviewTimelineScrollInitialized = false;
    } else if (this._data && !this._overviewTimelineScrollInitialized) {
      this._overviewTimelineScrollInitialized = true;
      window.requestAnimationFrame(() => this._scrollOverviewTimelineToNow());
    }
    if (this._climateCardActionsMenuOpen && (
      !this.renderRoot.querySelector(".climate-card-actions-menu-trigger")
      || !this.renderRoot.querySelector(".climate-card-actions-menu")
    )) {
      this._closeClimateCardActionsMenu();
    }
  }

  protected render() {
    return renderCardContent(asVelairViewHost(this));
  }

  protected willUpdate(changed: PropertyValues = new Map()): void {
    if (changed.has("subsection") && this.subsection) this.selectPanelSubsection(this.subsection);
    if (this._climateCardPause && this._effectiveView() === "climate" && this._pauseDraftBlocked(this._climateCardPause)) {
      this._cancelClimateCardPause();
    }

    this._operationalNotices.sync([
      ...(this._saveMessage ? [{ id: "success", message: this._saveMessage }] : []),
      ...(this._error && !(this._effectiveView() === "climate-everyday" && this._snapshotStatus && this._error === this._panelScheduleError)
        ? [{ id: "error", message: this._error }] : []),
    ]);
  }

  private _noticeStackEntries() {
    return this._operationalNotices.entries.map((entry) => ({
      ...entry,
      type: entry.id === "success" ? "success" as const : "error" as const,
    }));
  }

  private _dismissOperationStatus(): void {
    const operationId = this._data?.operation_status?.id;
    if (!operationId) {
      return;
    }
    dismissOperationStatusAcrossViews(operationId);
  }

  private _syncOperationStatusTimer(): void {
    this._clearOperationStatusTimer();
    const operation = this._data?.operation_status;
    if (!operation || operation.state === "running") {
      if (operation?.id !== this._dismissedOperationId) {
        this._dismissedOperationId = undefined;
      }
      return;
    }
    if (operation.state !== "completed" || !operation.finished_at) {
      return;
    }
    const finishedAt = Date.parse(operation.finished_at);
    const remaining = Number.isFinite(finishedAt)
      ? OPERATION_SUCCESS_VISIBLE_MS - (Date.now() - finishedAt)
      : OPERATION_SUCCESS_VISIBLE_MS;
    if (remaining <= 0) {
      this._dismissedOperationId = operation.id;
      return;
    }
    this._operationStatusTimeout = window.setTimeout(() => {
      if (this._data?.operation_status?.id === operation.id) {
        this._dismissedOperationId = operation.id;
      }
      this._operationStatusTimeout = undefined;
    }, remaining);
  }

  private _clearOperationStatusTimer(): void {
    if (this._operationStatusTimeout !== undefined) {
      window.clearTimeout(this._operationStatusTimeout);
      this._operationStatusTimeout = undefined;
    }
  }

  private _syncInitialLoadingState(): void {
    this._clearInitialLoadingTimer();
    if (!this._loading || this._data) {
      this._showInitialLoading = false;
      return;
    }

    this._showInitialLoading = false;
    this._initialLoadingTimer = window.setTimeout(() => {
      this._initialLoadingTimer = undefined;
      if (this.isConnected && this._loading && !this._data) {
        this._showInitialLoading = true;
      }
    }, INITIAL_LOADING_DELAY_MS);
  }

  private _clearInitialLoadingTimer(): void {
    if (this._initialLoadingTimer !== undefined) {
      window.clearTimeout(this._initialLoadingTimer);
      this._initialLoadingTimer = undefined;
    }
  }

  private _effectiveView(): VelairCardView {
    return effectiveView(this.getAttribute("view"), this.view, this._config.view);
  }

  private _timelineShouldTick(): boolean {
    if (!this._data) {
      return false;
    }
    const view = this._effectiveView();
    return view === "overview" || view.startsWith("overview-") || view === "climate" || view === "climate-everyday" || view === "schedules" || view === "templates" || view === "preconditioning";
  }

  private _syncTimelineNowTick(): void {
    if (!this._timelineShouldTick()) {
      this._stopTimelineNowTick();
      return;
    }
    if (this._timelineNowTick !== undefined) {
      return;
    }
    this._timelineNow = new Date();
    this._scheduleTimelineNowTick();
  }

  private _scheduleTimelineNowTick(): void {
    this._stopTimelineNowTick();
    const now = new Date();
    const delayMs = Math.max(1000, (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50);
    this._timelineNowTick = window.setTimeout(() => {
      this._timelineNowTick = undefined;
      this._timelineNow = new Date();
      this._syncTimelineNowTick();
    }, delayMs);
  }

  private _stopTimelineNowTick(): void {
    if (this._timelineNowTick !== undefined) {
      window.clearTimeout(this._timelineNowTick);
      this._timelineNowTick = undefined;
    }
  }

  private _currentTimelineNow(): Date {
    return this._timelineNow;
  }

  private _scrollOverviewTimelineToNow(): void {
    const scroller = this.renderRoot.querySelector<HTMLElement>(".overview-timeline-scroll");
    const stickyNames = scroller?.querySelector<HTMLElement>(".overview-timeline-names");
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) {
      return;
    }

    const marker = timelineNowMarker(this._currentTimelineNow(), this.hass?.config?.time_zone);
    scroller.scrollLeft = overviewTimelineInitialScrollLeft(
      marker.left,
      scroller.scrollWidth,
      scroller.clientWidth,
      stickyNames?.offsetWidth ?? 0,
    );
  }

  private _showOverviewTimelineDetail(
    entityId: string,
    detail: string,
    anchorPercent: number,
    event: Event,
    alwaysInteractive = false,
  ): void {
    const shouldUseTapDetail = alwaysInteractive || window.matchMedia("(hover: none), (pointer: coarse)").matches;
    if (!shouldUseTapDetail) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const anchor = Math.max(0, Math.min(100, anchorPercent));
    if (alwaysInteractive && this._overviewTimelineDetailEntityId === entityId &&
      this._overviewTimelineDetailAnchor === anchor && this._overviewTimelineDetail === detail) {
      this._clearOverviewTimelineDetail();
      return;
    }
    this._overviewTimelineDetail = detail;
    this._overviewTimelineDetailAnchor = anchor;
    this._overviewTimelineDetailEntityId = entityId;
  }

  private _clearOverviewTimelineDetail(): void {
    this._overviewTimelineDetail = undefined;
    this._overviewTimelineDetailAnchor = undefined;
    this._overviewTimelineDetailEntityId = undefined;
  }

  private _isCardView(value?: string | null): value is VelairCardView {
    return isCardView(value);
  }

  private _shouldUpdateForHass(value?: HomeAssistant, oldValue?: HomeAssistant): boolean {
    return shouldUpdateForHass(asCardContextHost(this), value, oldValue);
  }

  private _canResumeScheduler(): boolean {
    return canResumeScheduler(asSchedulerControlsHost(this));
  }

  private _selectTemplate(key: string): void {
    selectTemplate(asTemplateActionsHost(this), key);
  }

  private async _selectScheduleTemplate(key: string): Promise<void> {
    await selectScheduleTemplate(asTemplateActionsHost(this), key);
  }

  private _resetTemplateDraft(template?: ScheduleTemplate): void {
    resetTemplateDraft(asTemplateActionsHost(this), template);
  }

  private _templateListClass(templateCount: number): string {
    return templateListClass(asTemplateActionsHost(this), templateCount);
  }

  private _handleTemplateListScroll = (): void => {
    this._syncTemplateListScrollIndicators();
  };

  private _syncTemplateListScrollIndicators(): void {
    syncTemplateListScrollIndicators(asTemplateActionsHost(this));
  }

  private _setTemplateListScrollIndicators(canScrollUp: boolean, canScrollDown: boolean): void {
    setTemplateListScrollIndicators(asTemplateActionsHost(this), canScrollUp, canScrollDown);
  }

  private _templateNameInputValue(template: ScheduleTemplate): string {
    return templateNameInputValue(asTemplateActionsHost(this), template);
  }

  private _updateTemplateNameDraft(key: string, value: string): void {
    updateTemplateNameDraft(asTemplateActionsHost(this), key, value);
    queueTemplatePreview(asTemplateActionsHost(this));
  }

  private _createTemplate(): boolean {
    return createTemplate(asTemplateActionsHost(this));
  }

  private async _saveSelectedTemplateFromLibrary(template: ScheduleTemplate): Promise<void> {
    await saveSelectedTemplateFromLibrary(asTemplateActionsHost(this), template);
  }

  private _uniqueTemplateName(baseName: string): string {
    return uniqueTemplateNameForHost(asTemplateActionsHost(this), baseName);
  }

  private _scheduleTemplates(): ScheduleTemplate[] {
    return scheduleTemplatesFromStored(this._data?.templates, this._temperatureUnit());
  }

  private _templateLabel(template: ScheduleTemplate): string {
    return templateLabel(template);
  }

  private async _loadSchedule(invalidate = false): Promise<void> {
    if (this.scheduleSession) {
      this._temperatureUnitReloadPending = false;
      await this.scheduleSession.refresh(invalidate ? {} : undefined);
      return;
    }
    if (this._loading) {
      return;
    }
    const generation = this._scheduleSubscriptionGeneration;
    do {
      this._temperatureUnitReloadPending = false;
      await loadSchedule(asScheduleStateHost(this));
    } while (this._temperatureUnitReloadPending && this.isConnected
      && generation === this._scheduleSubscriptionGeneration);
  }

  private async _subscribeUpdates(): Promise<void> {
    if (this.scheduleSession) return;
    const api = this._api();
    if (!api || !this.isConnected || this._subscribing || this._unsubscribeUpdates) return;
    const generation = this._scheduleSubscriptionGeneration;
    const connection = this.hass?.connection;
    const current = () => this.isConnected
      && generation === this._scheduleSubscriptionGeneration
      && connection === this.hass?.connection;
    this._subscribing = true;
    try {
      const unsubscribe = await api.subscribeUpdates((message) => {
        if (!current()) return;
        receiveScheduleUpdate(asScheduleStateHost(this), message);
      });
      if (!current()) await unsubscribe();
      else this._unsubscribeUpdates = unsubscribe;
    } catch (error) {
      if (current()) this._error = error instanceof Error ? error.message : this._t("unableSubscribe");
    } finally {
      if (current()) this._subscribing = false;
    }
  }

  private _applyScheduleData(data: ScheduleResponse, options: { forceDraft?: boolean } = {}): void {
    if (!this._isScheduleResponseCurrent(data)) return;
    if (this.scheduleSession) {
      const accepted = this.scheduleSession.publish(data);
      if (accepted) this._applyLocalScheduleData(accepted, options);
      return;
    }
    this._applyLocalScheduleData(data, options);
  }

  public _isScheduleResponseCurrent(data: ScheduleResponse): boolean {
    return isScheduleResponseCurrent(this.scheduleSession, data);
  }

  private _applyLocalScheduleData(data: ScheduleResponse, options: { forceDraft?: boolean } = {}): void {
    if (isRuntimeScheduleSnapshot(data)) {
      this._data = {
        ...data,
        diagnostics: this._diagnosticsSnapshotAuthoritative
          ? this._latestDiagnostics
          : data.diagnostics ?? this._data?.diagnostics,
      };
      return;
    }
    const changedEntityIds = changedPreconditioningEventEntityIds(
      this._data?.next_events ?? [],
      data.next_events,
    );
    applyScheduleData(
      asScheduleStateHost(this),
      {
        ...data,
        diagnostics: this._diagnosticsSnapshotAuthoritative
          ? this._latestDiagnostics
          : data.diagnostics ?? this._data?.diagnostics,
      },
      options,
    );
    this._markChangedNextEvents(changedEntityIds);
  }

  public _applyDiagnosticsSnapshot(diagnostics?: DiagnosticsSnapshot): void {
    this._diagnosticsSnapshotAuthoritative = true;
    this._latestDiagnostics = diagnostics;
    if (this._data) this._data = { ...this._data, diagnostics };
    else this.requestUpdate();
  }

  public _setDiagnosticsSourceFilterOpen(open: boolean, returnFocus = false): void {
    this._diagnosticsSourceFilterOpen = open;
    this.ownerDocument.removeEventListener(
      "pointerdown", this._handleDiagnosticsOutsidePointerDown, true,
    );
    this.ownerDocument.defaultView?.removeEventListener("resize", this._scheduleDiagnosticsSourcePosition);
    this.ownerDocument.removeEventListener("scroll", this._scheduleDiagnosticsSourcePosition, true);
    if (!open) this._cancelDiagnosticsSourcePosition();
    if (open) this.ownerDocument.addEventListener(
      "pointerdown", this._handleDiagnosticsOutsidePointerDown, true,
    );
    if (open) {
      this.ownerDocument.defaultView?.addEventListener("resize", this._scheduleDiagnosticsSourcePosition);
      this.ownerDocument.addEventListener("scroll", this._scheduleDiagnosticsSourcePosition, true);
    }
    this.requestUpdate();
    if (returnFocus) window.requestAnimationFrame(() => {
      this.renderRoot.querySelector<HTMLElement>(".diagnostics-source-trigger")?.focus();
    });
    if (open) this._scheduleDiagnosticsSourcePosition();
  }

  private _cancelDiagnosticsSourcePosition(): void {
    if (this._diagnosticsSourcePositionFrame === undefined) return;
    this.ownerDocument.defaultView?.cancelAnimationFrame(
      this._diagnosticsSourcePositionFrame,
    );
    this._diagnosticsSourcePositionFrame = undefined;
  }

  private _positionDiagnosticsSourceFilter(): void {
    if (!this._diagnosticsSourceFilterOpen) return;
    const trigger = this.renderRoot.querySelector(".diagnostics-source-trigger");
    const popover = this.renderRoot.querySelector<HTMLElement>(".diagnostics-source-popover");
    if ((this.ownerDocument.defaultView?.innerWidth ?? 0) <= 600) {
      this._diagnosticsSourcePlacement = "down";
      this._diagnosticsSourceMaxHeight = undefined;
      return;
    }
    if (!trigger || !popover) return;
    const rect = trigger.getBoundingClientRect();
    const viewportHeight = this.ownerDocument.defaultView?.innerHeight ?? 800;
    const below = viewportHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const requiredHeight = popover.scrollHeight || 320;
    this._diagnosticsSourcePlacement = below >= requiredHeight || below >= above
      ? "down"
      : "up";
    const available = this._diagnosticsSourcePlacement === "down" ? below : above;
    this._diagnosticsSourceMaxHeight = Math.max(0, Math.floor(available));
  }

  private _syncDiagnosticsLogResizeObserver(): void {
    if (this._effectiveView() !== "diagnostics") {
      this._disconnectDiagnosticsLogResizeObserver();
      if (this._diagnosticsSourceFilterOpen) this._setDiagnosticsSourceFilterOpen(false);
      this._resetDiagnosticsExport();
      return;
    }
    const element = this.renderRoot.querySelector(".diagnostics-history-table");
    if (!element) {
      this._disconnectDiagnosticsLogResizeObserver();
      return;
    }
    if (typeof ResizeObserver === "undefined"
      || element === this._diagnosticsLogObservedElement) return;
    this._disconnectDiagnosticsLogResizeObserver();
    this._diagnosticsLogObservedElement = element;
    this._diagnosticsLogResizeObserver = new ResizeObserver((entries) => {
      const outerWidth = entries[0]?.contentRect.width;
      const width = outerWidth ? diagnosticsLogContentWidth(outerWidth) : 0;
      if (!width || width === this._diagnosticsLogAvailableWidth) return;
      this._diagnosticsLogAvailableWidth = width;
      this._diagnosticsLogColumns = fitDiagnosticsLogColumns(this._diagnosticsLogColumns, width);
    });
    this._diagnosticsLogResizeObserver.observe(element);
  }

  private _resetDiagnosticsExport(): void {
    this._diagnosticsExportOpen = false;
    this._diagnosticsRedactEntityIds = true;
  }

  private _disconnectDiagnosticsLogResizeObserver(): void {
    this._diagnosticsLogResizeObserver?.disconnect();
    this._diagnosticsLogResizeObserver = undefined;
    this._diagnosticsLogObservedElement = undefined;
  }

  private _handleDiagnosticsSubscriptionMessage(message: {
    loaded: boolean;
    diagnostics?: DiagnosticsSnapshot;
  }): void {
    if (message.loaded && message.diagnostics) {
      this._applyDiagnosticsSnapshot(message.diagnostics);
    } else if (!message.loaded) {
      this._applyDiagnosticsSnapshot(undefined);
    }
  }

  private _usesLiveDiagnostics(): boolean {
    const view = this._effectiveView();
    return view === "diagnostics" || view === "climate-everyday";
  }

  private async _syncDiagnosticsSubscription(): Promise<void> {
    if (!this._usesLiveDiagnostics() || !this.hass) {
      this._diagnosticsSubscriptionGeneration += 1;
      this._subscribingDiagnostics = false;
      const unsubscribe = this._unsubscribeDiagnostics;
      this._unsubscribeDiagnostics = undefined;
      if (unsubscribe) await unsubscribe();
      return;
    }
    const api = this._api();
    if (!api || this._subscribingDiagnostics || this._unsubscribeDiagnostics) return;
    const generation = ++this._diagnosticsSubscriptionGeneration;
    this._subscribingDiagnostics = true;
    try {
      // The subscription sends a fresh initial snapshot before live updates.
      const unsubscribe = await api.subscribeDiagnostics((message) => {
        if (
          generation !== this._diagnosticsSubscriptionGeneration
          || !this.isConnected
          || !this._usesLiveDiagnostics()
        ) return;
        this._handleDiagnosticsSubscriptionMessage(message);
      });
      if (
        generation !== this._diagnosticsSubscriptionGeneration
        || !this.isConnected
        || !this._usesLiveDiagnostics()
      ) {
        await unsubscribe();
        return;
      }
      this._unsubscribeDiagnostics = unsubscribe;
    } catch {
      if (generation === this._diagnosticsSubscriptionGeneration && this.isConnected && this._effectiveView() === "diagnostics") {
        this._error = this._t("diagnosticsLoadError");
      }
    } finally {
      if (generation === this._diagnosticsSubscriptionGeneration) this._subscribingDiagnostics = false;
      if (
        generation !== this._diagnosticsSubscriptionGeneration
        && this.isConnected
        && this._usesLiveDiagnostics()
        && !this._unsubscribeDiagnostics
        && !this._subscribingDiagnostics
      ) void this._syncDiagnosticsSubscription();
    }
  }

  private _schedulePreconditioningRefresh(): void {
    if (this.scheduleSession) {
      this.scheduleSession.schedulePreconditioningRefresh();
      return;
    }
    if (this._preconditioningRefreshTimer !== undefined || !this.isConnected) {
      return;
    }
    this._preconditioningRefreshTimer = window.setTimeout(() => {
      this._preconditioningRefreshTimer = undefined;
      void this._loadSchedule();
    }, 1200);
  }

  private _clearPreconditioningRefreshTimer(): void {
    if (this._preconditioningRefreshTimer === undefined) {
      return;
    }
    window.clearTimeout(this._preconditioningRefreshTimer);
    this._preconditioningRefreshTimer = undefined;
  }

  private _markChangedNextEvents(entityIds: string[]): void {
    if (!entityIds.length) {
      return;
    }
    this._clearNextEventChangeTimer(false);
    this._changedNextEventIds = new Set(entityIds);
    this._nextEventChangeRevision += 1;
    this._nextEventChangeTimeout = window.setTimeout(() => {
      this._nextEventChangeTimeout = undefined;
      this._changedNextEventIds = new Set();
    }, 2200);
  }

  private _clearNextEventChangeTimer(clearIds = true): void {
    if (this._nextEventChangeTimeout !== undefined) {
      window.clearTimeout(this._nextEventChangeTimeout);
      this._nextEventChangeTimeout = undefined;
    }
    if (clearIds && this._changedNextEventIds.size) {
      this._changedNextEventIds = new Set();
    }
  }

  private _resetDraftBlocks(): void {
    resetDraftBlocks(asScheduleStateHost(this));
  }

  private _selectEntity(entityId: string): void {
    if (this._saving) return;
    if (entityId !== this._selectedEntity && this._climateCardPlannedReturnOpen && !this._closeClimateCardPlannedReturn()) return;
    if (this._materializingTemplate) return;
    selectEntity(asScheduleStateHost(this), entityId);
  }

  private _selectWeekday(weekday: string): void {
    if (this._materializingTemplate) return;
    selectWeekday(asScheduleStateHost(this), weekday);
  }

  private _confirmDiscardChanges(): boolean {
    if (this._materializingTemplate) return false;
    return window.confirm(this._t("discardUnsavedChanges"));
  }

  private _selectScheduleSource(source: "default" | "profile"): void {
    if (this._saving || this.renderRoot?.querySelector<import("./profiles-view-element").VelairProfilesView>("velair-profiles-view")?.scheduleSavePending) return;
    if (source === this._scheduleSource || this._hasExternalConfig) return;
    const dirty = this._scheduleSource === "profile" ? this._profileScheduleDirty : this._dirty;
    if (dirty && !window.confirm(this._t(
      this._scheduleSource === "profile" ? "profileDiscardChanges" : "discardUnsavedChanges",
    ))) return;
    if (this._scheduleSource === "default" && this._dirty) this._resetDraftBlocks();
    this._profileScheduleDirty = false;
    this._scheduleSource = source;
    this._notifySubsection(source === "profile" ? "profiles" : "default");
    this.dispatchEvent(new CustomEvent("velair-dirty-changed", {
      bubbles: true,
      composed: true,
      detail: { dirty: this._presetLibraryDirty, scope: source === "profile" ? "profile" : "default-schedule" },
    }));
  }

  private _setProfileScheduleDirty(dirty: boolean): void {
    this._profileScheduleDirty = dirty;
  }

  private _blocksForSource(source: BlockDraftSource): DraftScheduleBlock[] {
    return blocksForSource(asScheduleStateHost(this), source);
  }

  private _setBlocksForSource(source: BlockDraftSource, blocks: DraftScheduleBlock[]): void {
    setBlocksForSource(asScheduleStateHost(this), source, blocks);
  }

  private _markBlocksDirty(source: BlockDraftSource): void {
    if (source === "template") {
      const host = asTemplateActionsHost(this);
      updateTemplateDirty(host);
      queueTemplatePreview(host);
      return;
    }
    this._markDirty();
    this._refreshPresetPreviews();
  }

  private _addBlock = (source: BlockDraftSource = "schedule"): void => {
    addBlock(asDraftActionsHost(this), source);
  };

  private _toggleTemplateApplyPanel(): void {
    toggleTemplateApplyPanel(asTemplateActionsHost(this));
  }

  private _templateApplyTargetKey(entityId: string, weekday: string): string {
    return templateTargetKey(entityId, weekday);
  }

  private _toggleTemplateApplyTarget(entityId: string, weekday: string, checked: boolean): void {
    toggleTemplateApplyTargetForHost(asTemplateActionsHost(this), entityId, weekday, checked);
  }

  private async _applyTemplateToTargets(template: ScheduleTemplate): Promise<void> {
    await applyTemplateToTargets(asTemplateActionsHost(this), template);
  }

  private _applySelectedTemplate = async (): Promise<boolean> => {
    return await applySelectedTemplate(asTemplateActionsHost(this));
  };

  private async _saveTemplate(saveAsNew: boolean): Promise<void> {
    await saveTemplate(asTemplateActionsHost(this), saveAsNew);
  }

  private _newTemplateKey(): string {
    return createTemplateKey();
  }

  private async _deleteSelectedTemplate(): Promise<void> {
    await deleteSelectedTemplate(asTemplateActionsHost(this));
  }

  private _pauseScheduler = async (
    indefinite: boolean,
    options: { showSuccess?: boolean } = {},
  ): Promise<void> => {
    await pauseScheduler(asSchedulerControlsHost(this), indefinite, options);
  };

  private _resumeScheduler = async (options: { showSuccess?: boolean } = {}): Promise<void> => {
    await resumeScheduler(asSchedulerControlsHost(this), options);
  };

  private _closeSchedulerMenu(): void {
    closeSchedulerMenu(asSchedulerControlsHost(this));
  }

  private _handleSchedulerMenuToggle = (event: MouseEvent): void => {
    handleSchedulerMenuToggle(asSchedulerControlsHost(this), event);
  };

  private _toggleNextEvents = (): void => {
    toggleNextEvents(asSchedulerControlsHost(this));
  };

  private _removeBlock(index: number, source: BlockDraftSource = "schedule"): void {
    removeBlock(asDraftActionsHost(this), index, source);
  }

  private _updateDraftBlock(index: number, field: keyof DraftScheduleBlock, value: string, source: BlockDraftSource = "schedule"): void {
    updateDraftBlock(asDraftActionsHost(this), index, field, value, source);
  }

  private _markDirty(): void {
    const contentChanged = this._draftContentBaseline === undefined
      || draftContentFingerprint(asScheduleStateHost(this)) !== this._draftContentBaseline;
    const layoutChanged = this._draftDayLayoutKey !== (this._draftSavedDayLayoutKey ?? "individual");
    const zone = this._data?.zones[this._selectedEntity ?? ""];
    const replacingDays = Boolean(this._groupBaseChosen && zone && !schedulesEqual(zone,
      selectedDayGroup(this._draftDayLayoutKey, this._selectedWeekday)));
    this._layoutOnlyDirty = layoutChanged && !contentChanged && !replacingDays;
    this._dirty = contentChanged || layoutChanged || replacingDays;
    this._dirtyEntityId = this._dirty ? this._selectedEntity : undefined;
  }

  private _handleTimelineDragStart(index: number, source: BlockDraftSource, event: DragEvent): void {
    handleTimelineDragStart(asTimelineHost(this), index, source, event);
  }

  private _handleTimelineDragOver = (event: DragEvent): void => {
    handleTimelineDragOver(event);
  };

  private _handleTimelineDrop(event: DragEvent, fallbackSource: BlockDraftSource = "schedule"): void {
    handleTimelineDrop(asTimelineHost(this), event, fallbackSource);
  }

  private _handleTimelineDragEnd = (): void => {
    handleTimelineDragEnd(asTimelineHost(this));
  };

  private _handleTimelineResizeStart(index: number, edge: "start" | "end", source: BlockDraftSource, event: PointerEvent): void {
    handleTimelineResizeStart(asTimelineHost(this), index, edge, source, event);
  }

  private _handleTimelineResizeMove = (event: PointerEvent): void => {
    handleTimelineResizeMove(asTimelineHost(this), event);
  };

  private _handleTimelineResizeEnd = (): void => {
    handleTimelineResizeEnd(asTimelineHost(this));
  };

  private _resizeTimelineBlock(index: number, edge: "start" | "end", minute: number, source: BlockDraftSource = "schedule"): void {
    resizeTimelineBlock(asTimelineHost(this), index, edge, minute, source);
  }

  private _setDraftBlockStart(index: number, start: string, options: { sort?: boolean } = {}, source: BlockDraftSource = "schedule"): void {
    setDraftBlockStart(asDraftActionsHost(this), index, start, options, source);
  }

  private _sortDraftBlocksByStart(source: BlockDraftSource = "schedule"): void {
    sortDraftBlocks(asTimelineHost(this), source);
  }

  private _toggleCopyTarget(weekday: string, checked: boolean): void {
    toggleCopyTarget(asDraftActionsHost(this), weekday, checked);
  }

  private _setCopyTargetPreset(preset: import("../domain/schedule-editor").CloneDayPreset): void {
    setCopyTargetPreset(asDraftActionsHost(this), preset);
  }

  private _toggleZoneTarget(entityId: string, checked: boolean): void {
    toggleZoneTarget(asDraftActionsHost(this), entityId, checked);
  }

  private _dismissNotice(type: "error" | "success"): void {
    dismissNotice(asNoticeHost(this), type);
  }

  private _showSuccess(message: string): void {
    showSuccess(asNoticeHost(this), message);
  }

  private _showError(message?: string | null): void {
    this._error = message ?? undefined;
  }

  private _clearSuccessNoticeTimer(): void {
    clearSuccessNoticeTimer(asNoticeHost(this));
  }

  private _hasDraftValidationError(source: BlockDraftSource = "schedule"): boolean {
    if (source === "schedule" && this._draftTemplateLink?.mode === "full") return false;
    return hasDraftValidationError(asDraftValidationHost(this), source);
  }

  private _temperatureError(block: DraftScheduleBlock, source: BlockDraftSource = "schedule"): string | undefined {
    return temperatureError(asDraftValidationHost(this), block, source);
  }

  private async _saveSelectedDay(): Promise<void> {
    if (this._materializingTemplate) return;
    await saveSelectedDay(asScheduleActionsHost(this));
  }

  private async _copySelectedDay(): Promise<void> {
    await copySelectedDay(asScheduleActionsHost(this));
  }

  private async _applySelectedDayToZones(): Promise<void> {
    await applySelectedDayToZones(asScheduleActionsHost(this));
  }

  private _normalizeDraftBlocks(source: BlockDraftSource = "schedule"): NormalizedBlocks {
    return source === "template" ? normalizeTemplateBlocks({ _t: (key) => this._t(key) }, this._templateDraftBlocks) : normalizeDraftBlocks(asScheduleActionsHost(this), source);
  }

  private _clampBlocksForEntity(blocks: ScheduleBlock[], entityId: string): ScheduleBlock[] {
    return clampBlocksForEntity(asScheduleActionsHost(this), blocks, entityId);
  }

  private _unsupportedModeError(blocks: Array<ScheduleBlock | DraftScheduleBlock>, entityId: string): string | undefined {
    return unsupportedModeError(asScheduleActionsHost(this), blocks, entityId);
  }

  private _pauseExpirationMs(): number | undefined {
    return pauseExpirationMs(asSchedulerControlsHost(this));
  }

  private _pauseProgressPercent(expiresAt: number): number {
    return pauseProgressPercent(asSchedulerControlsHost(this), expiresAt);
  }

  private _syncPauseTick(): void {
    syncPauseTick(asSchedulerControlsHost(this));
  }

  private _nextCountdownExpirationMs(): number | undefined {
    return nextCountdownExpirationMs(asSchedulerControlsHost(this));
  }

  private _stopPauseTick(): void {
    stopPauseTick(asSchedulerControlsHost(this));
  }

  private _timelineBlocks(source: BlockDraftSource = "schedule"): TimelineBlock[] {
    return timelineBlocks(asTimelineHost(this), source);
  }

  private _inputValue(event: Event): string {
    return inputValue(event);
  }

  private _t(
    key: TranslationKey,
    replacements: Record<string, string | number> = {},
  ): string {
    return translateForHost(asCardContextHost(this), key, replacements);
  }

  private _language(): SupportedLanguage {
    return languageForHost(asCardContextHost(this));
  }

  private _weekdayName(weekday: string): string {
    return weekdayNameForHost(asCardContextHost(this), weekday);
  }

  private _shortWeekdayName(weekday: string): string {
    return shortWeekdayNameForHost(asCardContextHost(this), weekday);
  }

  private _modeLabel(mode: string): string {
    return this._dictionaryLabel("hvacModes", mode);
  }

  private _schedulerModeLabel(mode: string): string {
    return this._dictionaryLabel("schedulerModes", mode);
  }

  private _schedulerStatusLabel(status: string): string {
    return this._dictionaryLabel("schedulerStatuses", status);
  }

  private _hvacActionLabel(action: string): string {
    return this._dictionaryLabel("hvacActions", action);
  }

  private _dictionaryLabel(
    group: "hvacActions" | "hvacModes" | "schedulerModes" | "schedulerStatuses",
    key: string,
  ): string {
    return dictionaryLabelForHost(asCardContextHost(this), group, key);
  }

  private _firstWeekday(): string {
    return firstWeekdayForHost(asCardContextHost(this));
  }

  private _initialScheduleWeekday(firstWeekday: string): string {
    return this._effectiveView() === "schedules"
      ? weekdayForDate(this._currentTimelineNow())
      : firstWeekday;
  }

  private _orderedWeekdays(): string[] {
    return orderedWeekdaysForHost(asCardContextHost(this));
  }

  private _orderedZoneIds(entityIds: string[]): string[] {
    return orderedZoneIdsForHost(asCardContextHost(this), entityIds);
  }

  private _visibleZoneIds(entityIds: string[]): string[] {
    return visibleZoneIdsForHost(asCardContextHost(this), entityIds);
  }

  private async _updateSettingsFirstWeekday(value: string): Promise<void> {
    await updateSettingsFirstWeekday(asSettingsActionsHost(this), value);
  }

  private async _moveTemplateItem(id: string, direction: -1 | 1): Promise<void> {
    const api = this._api();
    if (!api || this._templateAction || this._applyingTemplateTargets || this._data?.configuration_revision === undefined) return;
    const order = movedLibraryIds(this._scheduleTemplates().map(item => item.key), id, direction);
    if (!order) return;
    const revision = this._data.configuration_revision;
    const connection = this.hass?.connection;
    this._templateAction = "order";
    this._error = undefined;
    try {
      const response = await api.reorderLibrary("templates", order, revision);
      if (this.hass?.connection !== connection || !this._isScheduleResponseCurrent(response)
        || !libraryOrderResponseIsCurrent(response, this._data)) return;
      if (this._templateConfigurationRevision === revision) this._templateConfigurationRevision = response.configuration_revision;
      if (this._draftConfigurationRevision === revision) this._draftConfigurationRevision = response.configuration_revision;
      this._applyScheduleData(response);
    } catch (error) { this._showError(backendErrorMessage(error, this._t("unableSave"))); }
    finally {
      this._templateAction = undefined;
      await this.updateComplete;
      focusLibraryOrderControl(this.renderRoot, "templates", id, direction);
    }
  }

  private async _saveSettings(settings: Partial<PanelSettings>): Promise<void> {
    await saveSettings(asSettingsActionsHost(this), settings);
  }

  private async _saveExternalChangePolicy(
    entityId: string,
    policy: ExternalChangePolicy,
  ): Promise<void> {
    const api = this._api();
    if (!api || this._settingsSaving) return;
    this._settingsSaving = true;
    this._error = undefined;
    try {
      this._applyScheduleData(await api.updateExternalChangePolicy(entityId, policy));
      this._showSuccess(this._t("externalChangePolicySaved"));
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("unableSaveSettings");
    } finally {
      this._settingsSaving = false;
    }
  }

  private async _setZoneExecution(entityId: string, provider?: string): Promise<boolean> {
    const api = this._api();
    if (!api || this._settingsSaving) return false;
    this._settingsSaving = true;
    this._error = undefined;
    try {
      this._applyScheduleData(await api.setZoneExecution(entityId, provider));
      this._showSuccess(this._t(provider ? "externalExecutionEnabled" : "externalExecutionDisabled"));
      return true;
    } catch (error) {
      const websocketError = error && typeof error === "object"
        ? error as { code?: unknown; message?: unknown }
        : undefined;
      if (websocketError?.code === "external_schedule_required") {
        this._error = this._t("externalScheduleRequired");
        return false;
      }
      this._error = error instanceof Error
        ? error.message
        : typeof websocketError?.message === "string"
          ? websocketError.message
          : this._t("unableSaveSettings");
      try {
        this._applyScheduleData(await api.getSchedule());
        return this._data?.external_execution?.zones[entityId]?.provider === provider;
      } catch {
        // Without authoritative state, do not visually claim that ownership rolled back.
        return true;
      }
    } finally {
      this._settingsSaving = false;
    }
  }

  private async _resumeZonePause(entityId: string, reason: ZonePauseReason): Promise<boolean> {
    const api = this._api();
    if (!api || this._manualControlActions[entityId] || this._climateCardThermostatAction) return false;
    this._manualControlActions = { ...this._manualControlActions, [entityId]: "resume" };
    this._error = undefined;
    try {
      this._applyScheduleData(await api.resumeZonePause(entityId, reason), { forceDraft: false });
      this._showSuccess(this._t("zonePauseRemoved"));
      return true;
    } catch (error) {
      const stale = (error as { code?: string })?.code === "invalid_pause";
      if (stale) {
        try {
          this._applyScheduleData(await api.getSchedule(), { forceDraft: false });
        } catch {
          // Keep the original error if a refresh is temporarily unavailable.
        }
      }
      this._error = this._t(stale ? "zonePauseChanged" : "unableResume");
      return false;
    } finally {
      const { [entityId]: _finished, ...remaining } = this._manualControlActions;
      this._manualControlActions = remaining;
    }
  }

  private async _resumeAutomaticControl(entityId: string): Promise<void> {
    const api = this._api();
    if (!api || this._manualControlActions[entityId] || this._climateCardThermostatAction) return;
    this._manualControlActions = { ...this._manualControlActions, [entityId]: "resume" };
    this._error = undefined;
    try {
      this._applyScheduleData(await api.resumeAutomaticControl(entityId));
      this._showSuccess(this._t("automaticControlResumed"));
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("unableResume");
    } finally {
      const { [entityId]: _finished, ...remaining } = this._manualControlActions;
      this._manualControlActions = remaining;
    }
  }

  private async _saveZoneDeliveryRetries(entityId: string, enabled: boolean): Promise<void> {
    const api = this._api();
    if (!api || this._settingsSaving || !this._data) return;
    this._settingsSaving = true;
    this._error = undefined;
    try {
      this._applyScheduleData(await api.updateZoneDeliveryRetries({
        entity_id: entityId,
        automatic_delivery_retries: enabled,
        expected_revision: this._data.configuration_revision ?? 0,
      }));
      this._showSuccess(this._t("automaticDeliveryRetriesSaved"));
    } catch (error) {
      this._error = backendErrorMessage(error, this._t("unableSaveSettings"));
    } finally {
      this._settingsSaving = false;
    }
  }

  private async _saveZoneTargetTempStepAlignment(entityId: string, alignment: "minimum" | "zero"): Promise<void> {
    const api = this._api();
    if (!api || this._settingsSaving || !this._data) return;
    if (!window.confirm(this._t("targetTempStepAlignmentConfirm", { name: this._friendlyEntityName(entityId) }))) return;
    this._settingsSaving = true;
    this._error = undefined;
    try {
      this._applyScheduleData(await api.updateZoneTargetTempStepAlignment({
        entity_id: entityId,
        target_temp_step_alignment: alignment,
        expected_revision: this._data.configuration_revision ?? 0,
      }));
      this._showSuccess(this._t("targetTempStepAlignmentSaved"));
    } catch (error) {
      this._error = backendErrorMessage(error, this._t("unableSaveSettings"));
    } finally {
      this._settingsSaving = false;
    }
  }

  private async _saveZoneTargetTempStep(
    entityId: string,
    targetTempStep: number,
  ): Promise<void> {
    const api = this._api();
    if (!api || this._settingsSaving) return;
    this._settingsSaving = true;
    this._error = undefined;
    try {
      this._applyScheduleData(await api.updateZoneTargetTempStep(entityId, targetTempStep));
      this._showSuccess(this._t("targetTempStepSaved"));
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("unableSaveSettings");
    } finally {
      this._settingsSaving = false;
    }
  }

  private _openClimateCardBoost(entityId: string): void {
    if (this._climateCardPlannedReturnOpen && !this._closeClimateCardPlannedReturn()) return;
    if (this._climateCardBoost?.entityId === entityId) {
      this._climateCardBoost = undefined;
      return;
    }
    this._climateCardPause = undefined;
    const state = this.hass?.states?.[entityId];
    const attributes = state?.attributes;
    const runtime = this._data?.zone_runtime?.[controlUnitId(this._data, entityId)];
    const low = attributes?.target_temp_low ?? runtime?.target_temp_low;
    const high = attributes?.target_temp_high ?? runtime?.target_temp_high;
    const target = attributes?.temperature ?? runtime?.target_temperature ?? attributes?.current_temperature;
    this._climateCardBoost = {
      entityId,
      durationMinutes: 60,
      targetKind: targetFormatsForEntity(this._data, entityId, state, state?.state === "off" ? undefined : state?.state).preferred,
      target,
      low: typeof low === "number" && Number.isFinite(low) ? low : undefined,
      high: typeof high === "number" && Number.isFinite(high) ? high : undefined,
    };
  }

  private _cancelClimateCardBoost(): void {
    this._climateCardBoost = undefined;
  }

  private _pauseDraftBlocked(draft: ClimateCardPauseDraft): boolean {
    const unit = controlUnitId(this._data, draft.entityId);
    const zone = controlUnitZone(this._data, draft.entityId);
    const runtime = this._data?.zone_runtime?.[unit];
    return unit !== (draft.groupId ?? draft.entityId) || Boolean(zone?.pauses?.length)
      || zone?.override?.type === "pause" || zone?.execution?.type === "external"
      || runtime?.state === "paused" || runtime?.state === "stopped" || runtime?.control_mode === "manual";
  }

  private _openClimateCardPause(entityId: string): void {
    if (this._climateCardPlannedReturnOpen && !this._closeClimateCardPlannedReturn()) return;
    if (this._climateCardPause?.entityId === entityId) {
      this._climateCardPause = undefined;
      return;
    }
    this._climateCardBoost = undefined;
    this._climateCardPause = {
      entityId,
      groupId: this._data?.member_to_unit?.[entityId],
      indefinite: false,
      durationMinutes: 60,
      action: "none",
    };
  }

  private _openClimateCardPlannedReturn(): void {
    if (this._climateCardPlannedReturnOpen) { this._closeClimateCardPlannedReturn(); return; }
    if (this._plannedReturnBusy) return;
    this._climateCardBoost = undefined;
    this._climateCardPause = undefined;
    this._climateCardPlannedReturnOpen = true;
  }
  private _closeClimateCardPlannedReturn(): boolean {
    if (this._plannedReturnBusy) return false;
    if (this._plannedReturnDirty && !window.confirm(this._t("discardUnsavedChanges"))) return false;
    this._climateCardPlannedReturnOpen = false;
    this._plannedReturnDirty = false;
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLButtonElement>("button.planned-return, .climate-card-actions-menu-trigger")?.focus());
    return true;
  }
  private _cancelClimateCardPause(): void {
    this._climateCardPause = undefined;
  }

  private _openClimateCardActionsMenu = (): void => {
    if (this._climateCardActionsMenuOpen) {
      this._closeClimateCardActionsMenu(true);
      return;
    }
    this._climateCardActionsMenuOpen = true;
    this.ownerDocument.addEventListener("pointerdown", this._handleClimateCardActionsOutsidePointerDown, true);
    this.ownerDocument.defaultView?.addEventListener("resize", this._scheduleClimateCardActionsMenuPosition);
    this.ownerDocument.addEventListener("scroll", this._scheduleClimateCardActionsMenuPosition, true);
    this.ownerDocument.defaultView?.visualViewport?.addEventListener("resize", this._scheduleClimateCardActionsMenuPosition);
    this.ownerDocument.defaultView?.visualViewport?.addEventListener("scroll", this._scheduleClimateCardActionsMenuPosition);
    this.requestUpdate();
    void this.updateComplete.then(() => {
      if (!this._climateCardActionsMenuOpen) return;
      const menu = this.renderRoot.querySelector<HTMLElement>(".climate-card-actions-menu");
      if (!menu) return;
      try {
        menu.showPopover?.();
      } catch {
        // A manual fallback remains visible and fixed when Popover is unavailable.
      }
      this._positionClimateCardActionsMenu();
      this.ownerDocument.defaultView?.requestAnimationFrame(() => {
        menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
      });
    });
  };

  private _closeClimateCardActionsMenu(returnFocus = false): void {
    const wasOpen = this._climateCardActionsMenuOpen;
    this._climateCardActionsMenuOpen = false;
    this.ownerDocument.removeEventListener("pointerdown", this._handleClimateCardActionsOutsidePointerDown, true);
    this.ownerDocument.defaultView?.removeEventListener("resize", this._scheduleClimateCardActionsMenuPosition);
    this.ownerDocument.removeEventListener("scroll", this._scheduleClimateCardActionsMenuPosition, true);
    this.ownerDocument.defaultView?.visualViewport?.removeEventListener("resize", this._scheduleClimateCardActionsMenuPosition);
    this.ownerDocument.defaultView?.visualViewport?.removeEventListener("scroll", this._scheduleClimateCardActionsMenuPosition);
    if (this._climateCardActionsMenuPositionFrame !== undefined) {
      this.ownerDocument.defaultView?.cancelAnimationFrame(this._climateCardActionsMenuPositionFrame);
      this._climateCardActionsMenuPositionFrame = undefined;
    }
    const menu = (this.renderRoot as Element | ShadowRoot | undefined)?.querySelector<HTMLElement>(".climate-card-actions-menu");
    try {
      menu?.hidePopover?.();
    } catch {
      // It may already have been light-dismissed by the browser.
    }
    if (wasOpen) this.requestUpdate();
    if (returnFocus && wasOpen) this.ownerDocument.defaultView?.requestAnimationFrame(() => {
      (this.renderRoot as Element | ShadowRoot | undefined)?.querySelector<HTMLElement>(".climate-card-actions-menu-trigger")?.focus();
    });
  }

  private _positionClimateCardActionsMenu(): void {
    if (!this._climateCardActionsMenuOpen) return;
    const trigger = this.renderRoot.querySelector<HTMLElement>(".climate-card-actions-menu-trigger");
    const menu = this.renderRoot.querySelector<HTMLElement>(".climate-card-actions-menu");
    const view = this.ownerDocument.defaultView;
    if (!trigger || !menu || !view) return;
    const visual = view.visualViewport;
    const position = climateCardMenuPosition(
      trigger.getBoundingClientRect(),
      menu.scrollWidth || 280,
      menu.scrollHeight || 240,
      {
        top: visual?.offsetTop ?? 0,
        left: visual?.offsetLeft ?? 0,
        width: visual?.width ?? view.innerWidth,
        height: visual?.height ?? view.innerHeight,
      },
    );
    menu.dataset.placement = position.placement;
    menu.style.left = `${position.left}px`;
    menu.style.top = `${position.top}px`;
    menu.style.width = `${position.width}px`;
    menu.style.maxHeight = `${position.maxHeight}px`;
  }

  private async _runClimateCardScriptAction(action: ClimateCardCustomAction, index: number): Promise<void> {
    if (!this.hass || this._climateCardScriptAction) return;
    if (!validScriptEntityId(action.script)) {
      this._error = this._t("climateCardScriptUnavailable");
      this._closeClimateCardActionsMenu();
      return;
    }
    const state = this.hass.states?.[action.script];
    if (!state || state.state === "unavailable" || state.state === "unknown") {
      this._error = this._t("climateCardScriptUnavailable");
      return;
    }
    const name = action.name.trim() || this._friendlyEntityName(action.script);
    if (action.confirmation && !window.confirm(this._t("climateCardConfirmScriptAction", { name }))) return;
    const key = `${index}:${action.script}`;
    this._clearClimateCardScriptFeedback();
    this._climateCardScriptAction = key;
    this._closeClimateCardActionsMenu(true);
    this._error = undefined;
    try {
      await this.hass.callService("script", "turn_on", { entity_id: action.script });
      const message = this._t("climateCardScriptExecuted", { name });
      this._showSuccess(message);
      this._setClimateCardScriptFeedback({ key, status: "success", message });
    } catch (error) {
      const message = error instanceof Error ? error.message : this._t("climateCardActionFailed");
      this._error = message;
      this._setClimateCardScriptFeedback({ key, status: "error", message });
    } finally {
      this._climateCardScriptAction = undefined;
    }
  }

  private _setClimateCardScriptFeedback(feedback: { key: string; status: "success" | "error"; message: string }): void {
    this._clearClimateCardScriptFeedback();
    this._climateCardScriptFeedback = feedback;
    this._climateCardScriptFeedbackTimeout = this.ownerDocument.defaultView?.setTimeout(() => {
      this._climateCardScriptFeedbackTimeout = undefined;
      this._climateCardScriptFeedback = undefined;
    }, 2000);
  }

  private _clearClimateCardScriptFeedback(): void {
    if (this._climateCardScriptFeedbackTimeout !== undefined) {
      this.ownerDocument.defaultView?.clearTimeout(this._climateCardScriptFeedbackTimeout);
      this._climateCardScriptFeedbackTimeout = undefined;
    }
    this._climateCardScriptFeedback = undefined;
  }

  private _handleClimateCardActionsScroll = (event: Event): void => {
    this._updateClimateCardActionsScrollState(event.currentTarget as HTMLElement);
  };

  private _scrollClimateCardActions(direction: -1 | 1): void {
    const row = this.renderRoot.querySelector<HTMLElement>(".climate-card-actions-row");
    if (!row) return;
    const reducedMotion = this.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    row.scrollBy({
      left: direction * Math.max(96, row.clientWidth * 0.7),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }

  private _syncClimateCardActionsResizeObserver(): void {
    const row = this.renderRoot.querySelector<HTMLElement>(".climate-card-actions-row");
    if (row === this._climateCardActionsObservedElement) {
      if (row) this._updateClimateCardActionsScrollState(row);
      return;
    }
    this._disconnectClimateCardActionsResizeObserver();
    if (!row) {
      this._setClimateCardActionsScrollState(false, false, false);
      return;
    }
    this._climateCardActionsObservedElement = row;
    this._updateClimateCardActionsScrollState(row);
    if (typeof ResizeObserver !== "undefined") {
      this._climateCardActionsResizeObserver = new ResizeObserver(() => this._updateClimateCardActionsScrollState(row));
      this._climateCardActionsResizeObserver.observe(row);
    }
  }

  private _disconnectClimateCardActionsResizeObserver(): void {
    this._climateCardActionsResizeObserver?.disconnect();
    this._climateCardActionsResizeObserver = undefined;
    this._climateCardActionsObservedElement = undefined;
  }

  private _updateClimateCardActionsScrollState(row: HTMLElement): void {
    const tolerance = 1;
    const viewportWidth = row.parentElement?.clientWidth || row.clientWidth;
    const hasOverflow = row.scrollWidth > viewportWidth + tolerance;
    this._setClimateCardActionsScrollState(
      hasOverflow,
      hasOverflow && row.scrollLeft > tolerance,
      hasOverflow && row.scrollLeft + row.clientWidth < row.scrollWidth - tolerance,
    );
  }

  private _setClimateCardActionsScrollState(hasOverflow: boolean, canScrollLeft: boolean, canScrollRight: boolean): void {
    if (this._climateCardActionsHasOverflow !== hasOverflow) this._climateCardActionsHasOverflow = hasOverflow;
    if (this._climateCardActionsCanScrollLeft !== canScrollLeft) this._climateCardActionsCanScrollLeft = canScrollLeft;
    if (this._climateCardActionsCanScrollRight !== canScrollRight) this._climateCardActionsCanScrollRight = canScrollRight;
  }

  private _updateClimateCardBoost(
    field: "durationMinutes" | "target" | "low" | "high" | "humidity",
    value: string,
  ): void {
    if (!this._climateCardBoost) return;
    const numeric = Number(value);
    this._climateCardBoost = {
      ...this._climateCardBoost,
      [field]: field === "target" || field === "low" || field === "high"
        ? value : value.trim() && Number.isFinite(numeric) ? numeric : undefined,
    };
  }

  private _updateClimateCardBoostOption(
    field: "targetKind" | "hvacMode" | "fanMode" | "presetMode" | "swingMode" | "swingHorizontalMode",
    value: string,
  ): void {
    if (!this._climateCardBoost) return;
    this._climateCardBoost = { ...this._climateCardBoost, [field]: value || undefined } as typeof this._climateCardBoost;
    if (field === "hvacMode") {
      const boost = this._climateCardBoost!;
      const choice = targetFormatsForEntity(this._data, boost.entityId, this.hass?.states?.[boost.entityId], value || undefined);
      if (choice.formats.length === 1 && !choice.uncertain) this._climateCardBoost = { ...boost, targetKind: choice.formats[0] };
    }
  }

  private _updateClimateCardPause(
    field: "durationMinutes" | "action" | "indefinite",
    value: string | boolean,
  ): void {
    if (!this._climateCardPause) return;
    this._climateCardPause = {
      ...this._climateCardPause,
      [field]: field === "durationMinutes" ? Number(value) : value,
    } as typeof this._climateCardPause;
  }

  private async _runClimateCardService(
    action: "boost" | "cancel-boost" | "pause" | "resume",
    entityId: string,
    options?: ClimateServiceOptions,
  ): Promise<void> {
    if (!this.hass || this._climateCardServiceAction) return;
    this._climateCardServiceAction = action;
    this._error = undefined;
    try {
      if (action === "boost") {
        // A Quick Boost can expire while an unrelated advanced form is open.
        const boost = options?.boostDraft ?? this._climateCardBoost;
        if (!boost || boost.entityId !== entityId) return;
        const [minimum, maximum] = this._entityTemperatureLimits(entityId);
        const step = this._entityTemperatureStep(entityId) ?? 0.5;
        const humidityLimits = this._entityHumidityLimits(entityId);
        const offset = options?.temperatureOffset;
        const needsDuration = !options?.keepBoostEnd && !options?.indefinite;
        const targetInvalid = offset === undefined
          ? Boolean(climateCardBoostTemperatureError(boost, minimum, maximum, step))
          : !Number.isFinite(offset);
        if (targetInvalid
          || (needsDuration && (!Number.isInteger(boost.durationMinutes) || boost.durationMinutes < 1 || boost.durationMinutes > 10080))
          || (boost.humidity !== undefined && (!Number.isInteger(boost.humidity) || !humidityLimits
            || boost.humidity < humidityLimits[0] || boost.humidity > humidityLimits[1]))) {
          this._error = this._t("climateCardActionFailed");
          return;
        }
        const data: Record<string, unknown> = {
          entity_id: entityId,
          ...(needsDuration ? { duration_minutes: boost.durationMinutes } : {}),
          ...(options?.expectedManualStart ? { expected_manual_start: options.expectedManualStart } : {}),
          ...(options?.expectedBoostStart ? { expected_boost_start: options.expectedBoostStart } : {}),
          ...(offset === undefined ? climateCardBoostTargetPayload(boost) : { temperature_offset: offset }),
        };
        if (boost.hvacMode) data.hvac_mode = boost.hvacMode;
        if (boost.fanMode) data.fan_mode = boost.fanMode;
        if (boost.presetMode) data.preset_mode = boost.presetMode;
        if (boost.swingMode) data.swing_mode = boost.swingMode;
        if (boost.swingHorizontalMode) data.swing_horizontal_mode = boost.swingHorizontalMode;
        if (typeof boost.humidity === "number") data.humidity = boost.humidity;
        await this.hass.callService("velair", options?.indefinite ? "enter_manual_adjustment" : "boost", data);
        if (this._climateCardBoost === boost) this._climateCardBoost = undefined;
        if (!options?.expectedBoostStart && !options?.expectedManualStart) this._showSuccess(this._t("climateCardBoostStarted"));
      } else if (action === "cancel-boost") {
        await this.hass.callService("velair", "cancel_boost", { entity_id: entityId });
        this._showSuccess(this._t("climateCardBoostCancelled"));
      } else if (action === "pause") {
        const pause = this._climateCardPause;
        if (!pause || pause.entityId !== entityId) return;
        if (this._pauseDraftBlocked(pause)) {
          this._cancelClimateCardPause();
          this._error = this._t("zonePauseChanged");
          return;
        }
        await this.hass.callService("velair", "pause_zone", {
          entity_id: entityId,
          expected_unpaused: true,
          action: pause.action,
          ...(options?.pauseId ? { pause_id: options.pauseId } : {}),
          ...(!pause.indefinite ? { duration_minutes: pause.durationMinutes } : {}),
        });
        this._climateCardPause = undefined;
        this._showSuccess(this._t("climateCardZonePaused"));
      } else if (options?.pauseId) {
        await this.hass.callService("velair", "resume_zone", {
          entity_id: entityId,
          apply_current_schedule: true,
          pause_id: options.pauseId,
        });
      } else {
        // Never translate a stale or missing reason into an unconditional resume-all.
        return;
      }
      await this._loadSchedule(true);
      if (action === "resume") {
        const runtime = this._data?.zone_runtime?.[controlUnitId(this._data, entityId)];
        if (runtime?.state !== "paused") this._showSuccess(this._t("climateCardZoneResumed"));
      }
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("climateCardActionFailed");
    } finally {
      this._climateCardServiceAction = undefined;
    }
  }

  private _navigateToVelair(): void {
    this._closeClimateCardActionsMenu();
    window.history.pushState(null, "", "/velair");
    window.dispatchEvent(new Event("location-changed"));
  }

  private _openClimateEntity(entityId: string): void {
    if (!this.hass?.states?.[entityId]) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId },
    }));
  }

  private _openEntityHistory(entityId: string): void {
    if (!this.hass?.states?.[entityId]) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId, view: "history" },
    }));
  }

  private _toggleClimateCardCurrentState(): void {
    this._climateCardCurrentStateCollapsed = !this._climateCardCurrentStateCollapsed;
  }

  private _toggleClimateCardRoomAssist(): void {
    this._climateCardRoomAssistCollapsed = !this._climateCardRoomAssistCollapsed;
  }

  private _toggleClimateCardPreconditioning(): void {
    this._climateCardPreconditioningCollapsed = !this._climateCardPreconditioningCollapsed;
  }

  private async _adjustClimateCardTarget(
    entityId: string,
    field: ClimateCardTargetField,
    direction: -1 | 1,
    startManual = false,
  ): Promise<void> {
    if (!this._climateCardThermostatReady(entityId, startManual)) return;
    const hass = this.hass;
    if (!hass || !this._data) return;
    const originalMode = hass.states?.[entityId]?.state;
    const readPayload = () => {
      // Entering Manual is asynchronous. Recheck the card and the live equipment before writing.
      if (startManual) {
        const level = everydayControlLevel(this._config);
        if (level === "view" || (level === "temperature" &&
          (!originalMode || everydayRunningMode(this._data, this.hass, entityId) !== originalMode))) return;
      }
      const state = climateCardControlState(this._data, this.hass, entityId);
      return climateCardTargetPayload(
        startManual ? climateCardNativeTargetState(state) : state, field, direction,
        this._temperatureUnit(entityId), this._entityTemperatureStep(entityId),
        controlUnitZone(this._data, entityId)?.target_format_policy,
      );
    };
    let payload = readPayload();
    if (!payload) return;
    this._climateCardThermostatAction = "temperature";
    this._error = undefined;
    try {
      if (climateCardOwner(this._data, entityId) === "automatic") {
        const api = this._api();
        if (!api) return;
        // Establish Manual before changing the device so Automatic cannot reapply its target.
        const schedule = await api.enterManualAdjustment(entityId);
        if (this.hass?.connection !== hass.connection) return;
        this._applyScheduleData(schedule);
        if (!this._climateCardThermostatAvailable(entityId) || !(payload = readPayload())) {
          this._error = this._t("climateCardThermostatActionFailed");
          return;
        }
      }
      const grouped = controlUnitId(this._data, entityId) !== entityId;
      await hass.callService(grouped ? "velair" : "climate", "set_temperature", {
        entity_id: entityId,
        ...payload,
      });
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("climateCardThermostatActionFailed");
    } finally {
      this._climateCardThermostatAction = undefined;
    }
  }

  private async _setClimateCardHvacMode(entityId: string, mode: string): Promise<void> {
    if (!this._climateCardThermostatReady(entityId)) return;
    const hass = this.hass;
    if (!hass) return;
    const state = hass.states?.[entityId];
    if (!climateCardPublishedHvacModes(controlUnitState(this._data, hass, controlUnitId(this._data, entityId)) ?? state).includes(mode)) return;
    this._climateCardThermostatAction = "hvac-mode";
    this._error = undefined;
    try {
      await hass.callService(controlUnitId(this._data, entityId) !== entityId ? "velair" : "climate", "set_hvac_mode", {
        entity_id: entityId,
        hvac_mode: mode,
      });
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("climateCardThermostatActionFailed");
    } finally {
      this._climateCardThermostatAction = undefined;
    }
  }

  private _climateCardThermostatReady(entityId: string, startManual = false): boolean {
    return !this._climateCardThermostatAction && !this._manualControlActions[entityId]
      && this._climateCardThermostatAvailable(entityId, startManual);
  }

  private _climateCardThermostatAvailable(entityId: string, startManual = false): boolean {
    const hass = this.hass;
    if (!hass || !this._data?.configured_entities.includes(entityId)) return false;
    const owner = climateCardOwner(this._data, entityId);
    const runtime = this._data.zone_runtime?.[controlUnitId(this._data, entityId)];
    if (owner !== "manual" && (!startManual || owner !== "automatic" || !runtime?.manual_adjustment_allowed
      || climateCardKeepsAutomatic(controlUnitZone(this._data, entityId))
      || this._data.temperature_migration?.required || this._climateCardServiceAction)) return false;
    const state = hass.states?.[entityId];
    return Boolean(state && state.state !== "unavailable" && state.state !== "unknown"
      && !climateCardRuntimeBlocksThermostat(owner, runtime));
  }

  private async _enterManualAdjustment(entityId: string): Promise<void> {
    const api = this._api();
    if (!api || this._manualControlActions[entityId] || this._climateCardThermostatAction) return;
    this._manualControlActions = { ...this._manualControlActions, [entityId]: "enter" };
    this._error = undefined;
    try {
      this._applyScheduleData(await api.enterManualAdjustment(entityId));
      this._showSuccess(this._t("manualAdjustmentStarted"));
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("unableEnterManualAdjustment");
    } finally {
      const { [entityId]: _finished, ...remaining } = this._manualControlActions;
      this._manualControlActions = remaining;
    }
  }

  private async _saveZonePreconditioning(
    entityId: string,
    preconditioning: PreconditioningSettingsUpdate,
  ): Promise<void> {
    await saveZonePreconditioning(asSettingsActionsHost(this), entityId, preconditioning);
  }

  private async _resolveTemperatureMigration(sourceUnit: "°C" | "°F"): Promise<void> {
    const api = this._api();
    const migration = this._data?.temperature_migration;
    if (!api || this._temperatureMigrationAction || !migration?.required) {
      return;
    }
    const targetUnit = migration.target_unit ?? this._temperatureUnit();
    if (!window.confirm(this._t("temperatureMigrationConfirm", {
      source: sourceUnit,
      target: targetUnit,
    }))) {
      return;
    }
    this._temperatureMigrationAction = sourceUnit;
    this._error = undefined;
    try {
      const migrationId = globalThis.crypto?.randomUUID?.()
        ?? `velair-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      this._applyScheduleData(await api.resolveTemperatureMigration(
        sourceUnit,
        migrationId,
        migration.temperature_revision ?? 0,
      ), { forceDraft: true });
      showSuccess(asNoticeHost(this), this._t("temperatureMigrationComplete"));
    } catch (error) {
      this._error = error instanceof Error ? error.message : this._t("temperatureMigrationFailed");
    } finally {
      this._temperatureMigrationAction = undefined;
    }
  }

  private async _saveZoneComfort(
    entityId: string,
    comfort: ComfortSettingsUpdate,
  ): Promise<void> {
    await saveZoneComfort(asSettingsActionsHost(this), entityId, comfort);
  }

  private _togglePreconditioningZone(entityId: string): void {
    const expandedZones = new Set(this._expandedPreconditioningZones);
    if (expandedZones.has(entityId)) {
      expandedZones.delete(entityId);
    } else {
      expandedZones.add(entityId);
    }
    this._expandedPreconditioningZones = expandedZones;
  }


  private _toggleComfortZone(entityId: string): void {
    const expandedZones = new Set(this._expandedComfortZones);
    if (expandedZones.has(entityId)) {
      expandedZones.delete(entityId);
    } else {
      expandedZones.add(entityId);
    }
    this._expandedComfortZones = expandedZones;
  }

  private async _resetZonePreconditioningLearning(
    entityId: string,
    direction: "heat" | "cool",
    directionLabel: string,
  ): Promise<void> {
    await resetZonePreconditioningLearning(asSettingsActionsHost(this), entityId, direction, directionLabel);
  }

  private async _resetZonePreconditioningSettings(entityId: string): Promise<void> {
    await resetZonePreconditioningSettings(asSettingsActionsHost(this), entityId);
  }

  private _togglePortableSection(target: "export" | "import", section: PortableSection, checked: boolean): void {
    togglePortableSection(asPortabilityHost(this), target, section, checked);
  }

  private async _handlePortableImportFile(event: Event): Promise<void> {
    await handlePortableImportFile(asPortabilityHost(this), event);
  }

  private async _exportPortableData(): Promise<void> {
    await exportPortableData(asPortabilityHost(this));
  }

  private async _importPortableData(): Promise<void> {
    await importPortableData(asPortabilityHost(this));
  }

  private async _previewSensorEntityIds(): Promise<void> {
    await previewSensorEntityIds(asSensorEntityIdsHost(this));
  }

  private async _applySensorEntityIds(): Promise<void> {
    await applySensorEntityIds(asSensorEntityIdsHost(this));
  }

  private _toggleSensorEntityId(entityId: string, checked: boolean): void {
    toggleSensorEntityId(asSensorEntityIdsHost(this), entityId, checked);
  }

  private async _resetVelairData(): Promise<void> {
    await resetVelairData(asPortabilityHost(this));
  }

  private _importAvailableSections(): PortableSection[] {
    return importAvailableSections(asPortabilityHost(this));
  }

  private _portableExportSummaryItems(): Array<{ label: string; title: string; value: string | number }> {
    return portableExportItems(asPortabilityHost(this));
  }

  private _portableImportSummaryItems(): Array<{ label: string; title: string; value: string | number }> {
    return portableImportItems(asPortabilityHost(this));
  }

  private _portableSummaryItem(item: PortableSummaryItem): { label: string; title: string; value: string | number } {
    return portableSummaryItem(asPortabilityHost(this), item);
  }

  private _portableSectionLabel(section: PortableSection): string {
    return portableSectionLabel(asPortabilityHost(this), section);
  }

  private _downloadPortablePayload(payload: VelairPortablePayload): void {
    downloadPortablePayload(payload);
  }

  private _moveSettingsZone(entityId: string, direction: -1 | 1): void {
    moveSettingsZone(asSettingsActionsHost(this), entityId, direction);
  }

  private _handleSettingsZoneDragStart(entityId: string, event: DragEvent): void {
    handleSettingsZoneDragStart(asSettingsActionsHost(this), entityId, event);
  }

  private _handleSettingsZoneDragOver(event: DragEvent): void {
    handleSettingsZoneDragOver(event);
  }

  private _handleSettingsZoneDrop(targetEntityId: string, event: DragEvent): void {
    handleSettingsZoneDrop(asSettingsActionsHost(this), targetEntityId, event);
  }

  private _handleSettingsZoneDragEnd = (): void => {
    handleSettingsZoneDragEnd(asSettingsActionsHost(this));
  };

  private _updateSettingsZoneOrder(entityIds: string[]): void {
    updateSettingsZoneOrder(asSettingsActionsHost(this), entityIds);
  }

  private _temperatureLimits(source: BlockDraftSource = "schedule", entityId = this._selectedEntity): [number, number] {
    return temperatureLimits(asClimateDisplayHost(this), source, entityId);
  }

  private _entityTemperatureLimits(entityId?: string): [number, number] {
    return entityTemperatureLimitsForHost(asClimateDisplayHost(this), entityId);
  }

  private _templateTemperatureLimits(): [number, number] {
    return templateTemperatureLimits(asClimateDisplayHost(this));
  }

  private _temperatureStep(source: BlockDraftSource = "schedule", entityId = this._selectedEntity): number | undefined {
    return temperatureStep(asClimateDisplayHost(this), source, entityId);
  }

  private _entityTemperatureStep(entityId?: string): number | undefined {
    return entityTemperatureStepForHost(asClimateDisplayHost(this), entityId);
  }

  private _formatTemperatureLimit(value: number): string {
    return formatTemperatureLimit(value);
  }

  private _entityExists(entityId: string): boolean {
    return entityExists(asClimateDisplayHost(this), entityId);
  }

  private _entityFanModeOptions(entityId: string): string[] {
    return entityFanModeOptionsForHost(asClimateDisplayHost(this), entityId);
  }

  private _entityPresetModeOptions(entityId: string): string[] {
    return entityPresetModeOptionsForHost(asClimateDisplayHost(this), entityId);
  }

  private _entitySwingModeOptions(entityId: string): string[] {
    return entitySwingModeOptionsForHost(asClimateDisplayHost(this), entityId);
  }

  private _entitySwingHorizontalModeOptions(entityId: string): string[] {
    return entitySwingHorizontalModeOptionsForHost(asClimateDisplayHost(this), entityId);
  }

  private _entityHumidityLimits(entityId: string): [number, number] | undefined {
    return entityHumidityLimitsForHost(asClimateDisplayHost(this), entityId);
  }

  private _friendlyEntityName(entityId: string): string {
    return friendlyEntityName(asClimateDisplayHost(this), entityId);
  }

  private _climateSupportedModes(entityId: string): string[] {
    return climateSupportedModesForHost(asClimateDisplayHost(this), entityId);
  }

  private _hvacModeOptions(source: BlockDraftSource = "schedule"): string[] {
    return hvacModeOptions(asClimateDisplayHost(this), source);
  }

  private _fanModeOptions(source: BlockDraftSource = "schedule"): string[] {
    return fanModeOptions(asClimateDisplayHost(this), source);
  }

  private _presetModeOptions(source: BlockDraftSource = "schedule"): string[] {
    return presetModeOptions(asClimateDisplayHost(this), source);
  }

  private _swingModeOptions(source: BlockDraftSource = "schedule"): string[] {
    return swingModeOptions(asClimateDisplayHost(this), source);
  }

  private _swingHorizontalModeOptions(source: BlockDraftSource = "schedule"): string[] {
    return swingHorizontalModeOptions(asClimateDisplayHost(this), source);
  }

  private _humidityLimits(source: BlockDraftSource = "schedule"): [number, number] | undefined {
    return humidityLimits(asClimateDisplayHost(this), source);
  }

  private _uniqueModes(modes: string[]): string[] {
    return uniqueModes(modes);
  }

  private _entityDiagnostic(entityId: string): EntityDiagnostic {
    return entityDiagnostic(asClimateDisplayHost(this), entityId);
  }

  private _climateProvidedData(entityId: string): { icon: string; label: string }[] {
    return climateProvidedData(asClimateDisplayHost(this), entityId);
  }

  private _formatDateTime(value: string): string {
    return formatDateTimeForHost(asClimateDisplayHost(this), value);
  }

  private _formatScheduleTime(value: string): string {
    return formatScheduleTimeForHost(asClimateDisplayHost(this), value);
  }

  private _dateLocale(): string {
    return dateLocaleForHost(asClimateDisplayHost(this));
  }

  private _formatRemaining(valueMs: number): string {
    return formatRemaining(valueMs);
  }

  private _formatTemperature(value: number, entityId?: string): string {
    return formatTemperatureForHost(asClimateDisplayHost(this), value, entityId);
  }

  private _formatEventAction(event: ScheduleEvent): string {
    return formatEventActionForHost(asClimateDisplayHost(this), event);
  }

  private _formatEventMode(event: ScheduleEvent): string {
    return formatEventModeForHost(asClimateDisplayHost(this), event);
  }

  private _temperatureUnit(entityId?: string): string {
    return temperatureUnitForHost(asClimateDisplayHost(this), entityId);
  }

  static styles = cardStyles;
}
