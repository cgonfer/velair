import type { ClimateCardBoostDraft } from "./domain/climate-card-boost";
import type { ClimateCardPauseDraft } from "./domain/climate-card-actions";
import type { VelairApiClient } from "./api/client";
import type { PanelScheduleState } from "./controllers/panel-schedule-session";
import type { OverviewPauseRemoval } from "./controllers/overview-pause-removal";
import type { PortableSummaryItem } from "./domain/portable";
import type { TimelineBlock } from "./domain/timeline";
import type { SupportedLanguage, TranslationKey } from "./translations";
import type {
  BlockDraftSource,
  ClimateCardCustomAction,
  ComfortSettings,
  ComfortSettingsUpdate,
  DiagnosticsSnapshot,
  DraftScheduleBlock,
  EntityDiagnostic,
  HomeAssistant,
  NormalizedBlocks,
  PanelSettings,
  PlannedReturnTarget,
  PortableSection,
  PreconditioningSettings,
  PreconditioningSettingsUpdate,
  ExternalChangePolicy,
  ScheduleBlock,
  ScheduleEvent,
  ScheduleResponse,
  ZonePauseReason,
  ScheduleTemplate,
  VelairCardConfig,
  VelairCardView,
  VelairPortablePayload,
} from "./types";
import type { DiagnosticHistoryFilters } from "./domain/diagnostics-history";
import type { DiagnosticsLogColumns } from "./domain/diagnostics-log-layout";
import type { CloneDayPreset } from "./domain/schedule-editor";

export type OverviewPauseDialog = {
  owner: string;
  entityId: string;
  source: "timeline" | "zone";
  trigger: HTMLElement;
  singleReason?: ZonePauseReason;
  selected?: ZonePauseReason;
};

export type PortableSummaryViewItem = {
  label: string;
  section: PortableSection;
  title: string;
  value: string | number;
};

export type ClimateServiceOptions = {
  boostDraft?: ClimateCardBoostDraft;
  pauseId?: string;
  temperatureOffset?: number;
  expectedBoostStart?: string;
  expectedManualStart?: string;
  keepBoostEnd?: boolean;
  indefinite?: boolean;
};

export type VelairViewHost = {
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
  _draftSavedDayLayoutKey?: string;
  _draftDayLayoutKey?: string;
  _layoutOnlyDirty?: boolean;
  _dayLayoutConflict?: boolean;
  _groupBaseChosen?: boolean;
  _selectDayLayout?(key: string): boolean;
  _chooseGroupBase?(day: string): boolean | void;
  _setPlannedReturnBusy?(busy: boolean): void;
  _setPlannedReturnDirty?(dirty: boolean): void;
  _templatePreviewPending?: boolean;
  _templatePreviewError?: string;
  _templateLinkedDaysOpen?: boolean;
  _setTemplateLinkedDaysOpen?(open: boolean): void;
  _templateImpact?: import("./controllers/template-impact").TemplateImpact;
  _saveTemplateImpact?(): Promise<void>;
  _setTemplateImpact?(impact?: import("./controllers/template-impact").TemplateImpact): void;
  _templateLibrarySource: "templates" | "presets";
  _selectTemplateLibrarySource(source: "templates" | "presets"): void;
  _editPreset?(key: string): void;
  _setPresetLibraryDirty?(dirty: boolean, draft?: import("./types").PresetLibraryDraft, busy?: boolean): void;
  _presetLibraryBusy?: boolean;
  _presetLibraryDraft?: import("./types").PresetLibraryDraft;
  _sharedSupplyLibraryDraft?: import("./components/shared-demand-settings-element").SharedSupplyLibraryDraft;
  _setSharedSupplyLibraryState?(dirty: boolean, draft?: import("./components/shared-demand-settings-element").SharedSupplyLibraryDraft, busy?: boolean): void;
  _resourceProfileKey?: string;
  _openResourceUsage?(usage: import("./types").ResourceUsage): void;
  _openNextEventSchedule?(entityId: string, weekday?: string, target?: string | PlannedReturnTarget): void | Promise<void>;
  _draftTemplateLink?: import("./types").TemplateLink;
  _draftConfigurationRevision?: number;
  _materializingTemplate?: boolean;
  _linkedHours?: boolean;
  _fullTemplateLinked?: boolean;
  _setDayTemplateScope?(mode: "hours" | "full"): boolean | void | Promise<boolean | void>;
  _unboundedTemperatureTargets?: boolean;
  _allowBlockPresets?: boolean;
  _effectivePresetBlock?(block: DraftScheduleBlock, index: number, source: BlockDraftSource): ScheduleBlock | undefined;
  _effectivePresetBlockForDay?(block: DraftScheduleBlock, index: number, weekday: string): ScheduleBlock | undefined;
  _presetSettingsStatusForDay?(block: DraftScheduleBlock, index: number, weekday: string): "loading" | "unavailable" | undefined;
  _timelineTemplateLinkForDay?(weekday: string): import("./types").TemplateLink | undefined;
  _presetSettingsStatus?(block: DraftScheduleBlock, index: number, source: BlockDraftSource): "loading" | "unavailable" | undefined;
  _retryPresetSettings?(block: DraftScheduleBlock, index: number, source: BlockDraftSource): void;
  _setPresetForBlock?(index: number, key: string, source: BlockDraftSource): void;
  _unlinkPresetBlock?(index: number, source: BlockDraftSource): Promise<void>;
  _setDayTemplateLink?(key: string): boolean | void | Promise<boolean | void>;
  _restoreOwnDaySchedule?(): boolean | void | Promise<boolean | void>;
  _unlinkDayTemplate?(): void | Promise<void>;
  readonly hass?: HomeAssistant;
  readonly renderRoot: Element | ShadowRoot;
  readonly classList: DOMTokenList;

  _applyingTemplateTargets: boolean;
  _applyingZones: boolean;
  _changedNextEventIds: Set<string>;
  _climateCardBoost?: ClimateCardBoostDraft;
  _climateCardPause?: ClimateCardPauseDraft;
  _climateCardActionsMenuOpen: boolean;
  _climateCardActionsHasOverflow: boolean;
  _climateCardActionsCanScrollLeft: boolean;
  _climateCardActionsCanScrollRight: boolean;
  _climateCardCurrentStateCollapsed: boolean;
  _climateCardPreconditioningCollapsed: boolean;
  _climateCardRoomAssistCollapsed: boolean;
  _climateCardScriptAction?: string;
  _climateCardScriptFeedback?: { key: string; status: "success" | "error"; message: string };
  _climateCardServiceAction?: "boost" | "cancel-boost" | "pause" | "resume";
  _climateCardThermostatAction?: "temperature" | "hvac-mode";
  _config: VelairCardConfig;
  _controlAction?: "pause" | "resume";
  _manualControlActions: Record<string, "enter" | "resume">;
  _copying: boolean;
  _copyTargets: Set<string>;
  _data?: ScheduleResponse;
  _dirty: boolean;
  _dismissedOperationId?: string;
  _dirtyEntityId?: string;
  _draftBlocks: DraftScheduleBlock[];
  _error?: string;
  _expandedComfortZones: Set<string>;
  _expandedPreconditioningZones: Set<string>;
  _exportSections: Set<PortableSection>;
  _hasExternalConfig: boolean;
  _importFileName: string;
  _importPayload?: VelairPortablePayload;
  _importSections: Set<PortableSection>;
  _loading: boolean;
  _showInitialLoading: boolean;
  _snapshotStatus?: PanelScheduleState["snapshotStatus"];
  _retrySchedule(): void;
  _sensorIdsPreview?: import("./types").SensorEntityIdsPreview;
  _sensorIdsResult?: import("./types").SensorEntityIdsResult;
  _sensorIdsSelected: Set<string>;
  _sensorIdsAction?: "preview" | "apply";
  _sensorIdsError?: string;
  _previewSensorEntityIds(): Promise<void>;
  _applySensorEntityIds(): Promise<void>;
  _toggleSensorEntityId(entityId: string, checked: boolean): void;
  _maintenanceAction?: "reset";
  _nextEventsOpen: boolean;
  _nextEventChangeRevision: number;
  _overviewTimelineDetail?: string;
  _overviewPauseDialog?: OverviewPauseDialog;
  _overviewPauseRemoval: OverviewPauseRemoval;
  _overviewTimelineDetailAnchor?: number;
  _overviewTimelineDetailEntityId?: string;
  _pauseDurationMinutes: number;
  _portabilityAction?: "export" | "import";
  _saveMessage?: string;
  _saving: boolean;
  _schedulerMenuOpen: boolean;
  _scheduleSource: "default" | "profile";
  _profileScheduleDirty: boolean;
  _roomGroupsDraft?: import("./components/room-groups-settings-element").RoomGroupsDraft;
  _setRoomGroupsState(dirty: boolean, busy: boolean, draft?: import("./components/room-groups-settings-element").RoomGroupsDraft): void;
  _selectedEntity?: string;
  _selectedTemplateKey: string;
  _selectedWeekday: string;
  _settingsSaving: boolean;
  _selectedDiagnosticEntity?: string;
  _diagnosticsHistorySaving: boolean;
  _diagnosticsHistoryFilters: DiagnosticHistoryFilters;
  _diagnosticsSourceFilterOpen: boolean;
  _diagnosticsSourcePlacement: "up" | "down";
  _diagnosticsSourceMaxHeight?: number;
  _diagnosticsLogColumns: DiagnosticsLogColumns;
  _diagnosticsLogAvailableWidth: number;
  _diagnosticsExportOpen: boolean;
  _diagnosticsRedactEntityIds: boolean;
  _temperatureMigrationAction?: "°C" | "°F";
  _templateAction?: "save" | "delete" | "order";
  _blockEditorIdPrefix?: string;
  _targetFormatEntityId?: string;
  _templateApplication?: import("./controllers/template-application").TemplateApplicationState;
  _templateApplyOpen: boolean;
  _templateApplyTargets: Set<string>;
  _templateDirty: boolean;
  _templateDraftBlocks: DraftScheduleBlock[];
  _templateDraftKey: string;
  _templateListCanScrollDown: boolean;
  _templateListCanScrollUp: boolean;
  _zoneTargets: Set<string>;

  requestUpdate(): void;

  _addBlock(source?: BlockDraftSource): void;
  _api(): VelairApiClient | undefined;
  _applySelectedDayToZones(): Promise<void>;
  _applyScheduleData(data: ScheduleResponse, options?: { forceDraft?: boolean }): void;
  _isScheduleResponseCurrent?(data: ScheduleResponse): boolean;
  _openLearningDiagnostics(entityId: string): void;
  _applyDiagnosticsSnapshot(diagnostics?: DiagnosticsSnapshot): void;
  _setDiagnosticsSourceFilterOpen(open: boolean, returnFocus?: boolean): void;
  _applyTemplateToTargets(template: ScheduleTemplate): Promise<void>;
  _canResumeScheduler(): boolean;
  _clearOverviewTimelineDetail(): void;
  _climateProvidedData(entityId: string): { icon: string; label: string }[];
  _climateSupportedModes(entityId: string): string[];
  _cancelClimateCardBoost(): void;
  _cancelClimateCardPause(): void;
  _climateCardPlannedReturnOpen?: boolean;
  _plannedReturnBusy?: boolean;
  _openClimateCardPlannedReturn(): void;
  _closeClimateCardPlannedReturn(): boolean;
  _closeClimateCardActionsMenu(returnFocus?: boolean): void;
  _handleClimateCardActionsScroll(event: Event): void;
  _closeSchedulerMenu(): void;
  _copySelectedDay(): Promise<void>;
  _createTemplate(): boolean;
  _newTemplateDraft?: ScheduleTemplate;
  _newTemplateSaveError?: string;
  _currentTimelineNow(): Date;
  _deleteSelectedTemplate(): Promise<void>;
  _dismissNotice(type: "error" | "success"): void;
  _dismissOperationStatus(): void;
  _showError(message?: string | null): void;
  _showSuccess(message: string): void;
  _effectiveView(): VelairCardView;
  _entityDiagnostic(entityId: string): EntityDiagnostic;
  _entityExists(entityId: string): boolean;
  _entityFanModeOptions(entityId: string): string[];
  _entityHumidityLimits(entityId: string): [number, number] | undefined;
  _entityPresetModeOptions(entityId: string): string[];
  _entitySwingHorizontalModeOptions(entityId: string): string[];
  _entitySwingModeOptions(entityId: string): string[];
  _entityTemperatureLimits(entityId?: string): [number, number];
  _entityTemperatureStep(entityId?: string): number | undefined;
  _fanModeOptions(source?: BlockDraftSource): string[];
  _exportPortableData(): Promise<void>;
  _firstWeekday(): string;
  _formatDateTime(value: string): string;
  _formatEventAction(event: ScheduleEvent): string;
  _supportsTemperatureOnly?: boolean;
  _formatEventMode(event: ScheduleEvent): string;
  _formatRemaining(valueMs: number): string;
  _formatScheduleTime(value: string): string;
  _formatTemperature(value: number, entityId?: string): string;
  _formatTemperatureLimit(value: number): string;
  _friendlyEntityName(entityId: string): string;
  _handlePortableImportFile(event: Event): Promise<void>;
  _handleSchedulerMenuToggle(event: MouseEvent): void;
  _handleSettingsZoneDragEnd(): void;
  _handleSettingsZoneDragOver(event: DragEvent): void;
  _handleSettingsZoneDragStart(entityId: string, event: DragEvent): void;
  _handleSettingsZoneDrop(targetEntityId: string, event: DragEvent): void;
  _handleTemplateListScroll(): void;
  _handleTimelineDragEnd(): void;
  _handleTimelineDragOver(event: DragEvent): void;
  _handleTimelineDragStart(index: number, source: BlockDraftSource, event: DragEvent): void;
  _handleTimelineDrop(event: DragEvent, fallbackSource?: BlockDraftSource): void;
  _handleTimelineResizeStart(index: number, edge: "start" | "end", source: BlockDraftSource, event: PointerEvent): void;
  _hasDraftValidationError(source?: BlockDraftSource): boolean;
  _humidityLimits(source?: BlockDraftSource): [number, number] | undefined;
  _hvacActionLabel(action: string): string;
  _hvacModeOptions(source?: BlockDraftSource): string[];
  _importAvailableSections(): PortableSection[];
  _importPortableData(): Promise<void>;
  _inputValue(event: Event): string;
  _navigateToVelair(): void;
  _openClimateCardActionsMenu(): void;
  _openClimateCardBoost(entityId: string): void;
  _openClimateCardPause(entityId: string): void;
  _openClimateEntity(entityId: string): void;
  _openEntityHistory(entityId: string): void;
  _toggleClimateCardCurrentState(): void;
  _toggleClimateCardPreconditioning(): void;
  _toggleClimateCardRoomAssist(): void;
  _adjustClimateCardTarget(entityId: string, field: "temperature" | "target_temp_low" | "target_temp_high", direction: -1 | 1, startManual?: boolean): Promise<void>;
  _setClimateCardHvacMode(entityId: string, mode: string): Promise<void>;
  _updateClimateCardBoost(field: "durationMinutes" | "target" | "low" | "high" | "humidity", value: string): void;
  _updateClimateCardBoostOption(field: "targetKind" | "hvacMode" | "fanMode" | "presetMode" | "swingMode" | "swingHorizontalMode", value: string): void;
  _updateClimateCardPause(field: "durationMinutes" | "action" | "indefinite", value: string | boolean): void;
  _initialScheduleWeekday(firstWeekday: string): string;
  _language(): SupportedLanguage;
  _modeLabel(mode: string): string;
  _noticeStackEntries?(): readonly {
    id: string;
    type: "error" | "success";
    message: string;
    phase?: "entering" | "active" | "leaving";
  }[];
  _moveSettingsZone(entityId: string, direction: -1 | 1): void;
  _moveTemplateItem(id: string, direction: -1 | 1): Promise<void>;
  _orderedWeekdays(): string[];
  _orderedZoneIds(entityIds: string[]): string[];
  _visibleZoneIds(entityIds: string[]): string[];
  _pauseExpirationMs(): number | undefined;
  _pauseProgressPercent(expiresAt: number): number;
  _pauseScheduler(indefinite: boolean, options?: { showSuccess?: boolean }): Promise<void>;
  _presetModeOptions(source?: BlockDraftSource): string[];
  _portableExportSummaryItems(): PortableSummaryViewItem[];
  _portableImportSummaryItems(): PortableSummaryViewItem[];
  _portableSectionLabel(section: PortableSection): string;
  _portableSummaryItem(item: PortableSummaryItem): PortableSummaryViewItem;
  _removeBlock(index: number, source?: BlockDraftSource): void;
  _resetVelairData(): Promise<void>;
  _resolveTemperatureMigration(sourceUnit: "°C" | "°F"): Promise<void>;
  _resetZonePreconditioningLearning(entityId: string, direction: "heat" | "cool", directionLabel: string): Promise<void>;
  _resetZonePreconditioningSettings(entityId: string): Promise<void>;
  _resumeScheduler(options?: { showSuccess?: boolean }): Promise<void>;
  _saveSelectedDay(): Promise<void>;
  _saveSelectedTemplateFromLibrary(template: ScheduleTemplate): Promise<void>;
  _saveSettings(settings: Partial<PanelSettings>): Promise<void>;
  _saveExternalChangePolicy(entityId: string, policy: ExternalChangePolicy): Promise<void>;
  _saveZoneDeliveryRetries(entityId: string, enabled: boolean): Promise<void>;
  _saveZoneTargetTempStepAlignment(entityId: string, alignment: "minimum" | "zero"): Promise<void>;
  _saveZoneTargetTempStep(entityId: string, targetTempStep: number): Promise<void>;
  _setZoneExecution(entityId: string, provider?: string): Promise<boolean>;
  _resumeAutomaticControl(entityId: string): Promise<void>;
  _resumeZonePause(entityId: string, reason: ZonePauseReason): Promise<boolean>;
  _runClimateCardService(
    action: "boost" | "cancel-boost" | "pause" | "resume",
    entityId: string,
    options?: ClimateServiceOptions,
  ): Promise<void>;
  _runClimateCardScriptAction(action: ClimateCardCustomAction, index: number): Promise<void>;
  _scrollClimateCardActions(direction: -1 | 1): void;
  _enterManualAdjustment(entityId: string): Promise<void>;
  _saveZoneComfort(entityId: string, comfort: ComfortSettingsUpdate): Promise<void>;
  _saveZonePreconditioning(entityId: string, preconditioning: PreconditioningSettingsUpdate): Promise<void>;
  _saveTemplate(saveAsNew: boolean): Promise<void>;
  _scheduleTemplates(): ScheduleTemplate[];
  _schedulerModeLabel(mode: string): string;
  _schedulerStatusLabel(status: string): string;
  _swingHorizontalModeOptions(source?: BlockDraftSource): string[];
  _swingModeOptions(source?: BlockDraftSource): string[];
  _selectEntity(entityId: string): void;
  _selectScheduleTemplate(key: string): void;
  _selectTemplate(key: string): void;
  _selectWeekday(weekday: string): void;
  _selectScheduleSource(source: "default" | "profile"): void;
  _setProfileScheduleDirty(dirty: boolean): void;
  _shortWeekdayName(weekday: string): string;
  _showOverviewTimelineDetail(entityId: string, detail: string, anchorPercent: number, event: Event, alwaysInteractive?: boolean): void;
  _successNoticeCountdown?: import("./controllers/notice-actions").SuccessNoticeCountdown;
  _t(key: TranslationKey, replacements?: Record<string, string | number>): string;
  _temperatureError(block: DraftScheduleBlock, source?: BlockDraftSource): string | undefined;
  _temperatureLimits(source?: BlockDraftSource, entityId?: string): [number, number];
  _temperatureStep(source?: BlockDraftSource, entityId?: string): number | undefined;
  _temperatureUnit(entityId?: string): string;
  _templateApplyTargetKey(entityId: string, weekday: string): string;
  _templateLabel(template: ScheduleTemplate): string;
  _templateListClass(templateCount: number): string;
  _templateNameInputValue(template: ScheduleTemplate): string;
  _timelineBlocks(source?: BlockDraftSource): TimelineBlock[];
  _toggleCopyTarget(weekday: string, checked: boolean): void;
  _setCopyTargetPreset(preset: CloneDayPreset): void;
  _toggleComfortZone(entityId: string): void;
  _togglePreconditioningZone(entityId: string): void;
  _togglePortableSection(target: "export" | "import", section: PortableSection, checked: boolean): void;
  _toggleTemplateApplyPanel(): void;
  _toggleTemplateApplyTarget(entityId: string, weekday: string, checked: boolean): void;
  _toggleNextEvents(): void;
  _toggleZoneTarget(entityId: string, checked: boolean): void;
  _updateDraftBlock(index: number, field: keyof DraftScheduleBlock, value: string, source?: BlockDraftSource): void;
  _updateSettingsFirstWeekday(value: string): Promise<void>;
  _updateTemplateNameDraft(key: string, value: string): void;
  _weekdayName(weekday: string): string;
  _unsupportedModeError(blocks: Array<ScheduleBlock | DraftScheduleBlock>, entityId: string): string | undefined;
  _normalizeDraftBlocks(source?: BlockDraftSource): NormalizedBlocks;
};

export function asVelairViewHost(host: unknown): VelairViewHost {
  return host as VelairViewHost;
}
