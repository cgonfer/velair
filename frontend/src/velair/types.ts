export type HassConnection = {
  addEventListener?(event: string, callback: () => void): void;
  removeEventListener?(event: string, callback: () => void): void;
  sendMessagePromise<T>(message: Record<string, unknown>): Promise<T>;
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: Record<string, unknown>,
  ): Promise<() => Promise<void> | void>;
};

export type HassState = {
  entity_id?: string;
  state?: string;
  attributes?: {
    current_temperature?: number;
    current_humidity?: number;
    device_class?: string;
    velair_hvac_group_id?: string;
    fan_mode?: string;
    fan_modes?: string[];
    friendly_name?: string;
    icon?: string;
    hvac_action?: string;
    hvac_modes?: string[];
    humidity?: number;
    max_humidity?: number;
    max_temp?: number;
    min_humidity?: number;
    min_temp?: number;
    preset_mode?: string;
    preset_modes?: string[];
    swing_horizontal_mode?: string;
    swing_horizontal_modes?: string[];
    swing_mode?: string;
    swing_modes?: string[];
    supported_features?: number;
    target_temp_high?: number;
    target_temp_low?: number;
    target_temp_step?: number;
    temperature?: number;
    unit_of_measurement?: string;
  };
};

export type SensorEntityIdsPreview = {
  preview_id: string;
  rows: Array<{
    entity_id: string;
    proposed_entity_id: string;
    climate_entity_id: string;
    sensor_key: string;
    name: string;
    status: "ready" | "unchanged" | "conflict";
  }>;
};

export type SensorEntityIdsResult = {
  status: "applied" | "rolled_back" | "recovery_required";
  renamed: Array<{ old_entity_id: string; new_entity_id: string }>;
  failed: Array<{ entity_id: string; code: "rename_failed" | "rollback_failed"; message: string }>;
  preview: SensorEntityIdsPreview;
};

export type HomeAssistant = {
  user?: { id?: string; is_admin?: boolean };
  callService(domain: string, service: string, serviceData?: Record<string, unknown>): Promise<void>;
  connection: HassConnection;
  formatEntityName?(state: HassState, name?: string | HassEntityNameItem | HassEntityNameItem[], options?: { separator?: string }): string;
  entities?: Record<string, HassEntityRegistryEntry>;
  devices?: Record<string, HassDeviceRegistryEntry>;
  areas?: Record<string, HassAreaRegistryEntry>;
  floors?: Record<string, { name?: string | null }>;
  config?: {
    time_zone?: string;
    unit_system?: {
      temperature?: string;
    };
  };
  language?: string;
  locale?: {
    language?: string;
    time_format?: string;
  };
  selectedLanguage?: string;
  states?: Record<string, HassState>;
};

export type ActiveSetupControls = "both" | "modes" | "profiles";

export type HassEntityNameItem = { type: "entity" | "device" | "parent_device" | "area" | "floor" }
  | { type: "text"; text: string };

export type HassEntityRegistryEntry = {
  platform?: string;
  name?: string | null;
  original_name?: string | null;
  device_id?: string | null;
  area_id?: string | null;
  next_name_part?: "device" | "area" | null;
};

export type HassDeviceRegistryEntry = {
  name?: string | null;
  name_by_user?: string | null;
  area_id?: string | null;
  parent_device_id?: string | null;
  next_name_part?: "parent_device" | "area" | null;
};

export type HassAreaRegistryEntry = { name?: string | null; floor_id?: string | null };

export type EntityNameDisplay = "legacy" | "legacy_area" | "entity_context";

export type ClimateCardActionPlacement = "auto" | "more";

export type ClimateCardCustomAction = {
  name: string;
  script: string;
  icon?: string;
  color?: string;
  confirmation?: boolean;
  hide_name?: boolean;
  placement?: ClimateCardActionPlacement;
};

export type ClimateCardAction =
  | { type: "boost"; enabled?: boolean; hide_name?: boolean; placement?: ClimateCardActionPlacement }
  | { type: "planned-return"; enabled?: boolean; hide_name?: boolean; placement?: ClimateCardActionPlacement }
  | { type: "pause"; enabled?: boolean; hide_name?: boolean; placement?: ClimateCardActionPlacement }
  | ({ type: "script" } & ClimateCardCustomAction);

export type EverydayClimateAction =
  | { type: "manual"; enabled?: boolean }
  | Exclude<ClimateCardAction, { type: "planned-return" }>;

export type EverydayThermostatTransition = "continuous" | "cross-slide" | "scale" | "instant";
export type EverydayModeDisplay = "controls" | "indicator" | "hidden";
export type EverydayInformationItem = "temperature" | "humidity" | "comfort" | "room_assist"
  | "preconditioning" | "diagnostics" | "override" | "windows_open" | "windows_closed" | "mode";
export type EverydayTemperatureButtons = "policy" | "boost" | "quick-boost";
export type EverydayQuickBoostSettings = {
  presentation?: "overlay" | "expandable";
  apply_mode?: "manual" | "automatic";
  apply_delay_seconds?: number;
  duration_mode?: "timed" | "timed-or-indefinite" | "indefinite";
  auto_close_seconds?: number;
  min_minutes: number;
  max_minutes: number;
  step_minutes: number;
  initial_minutes?: number;
};
export type EverydayTimelineLabels = "temperature" | "mode" | "both";
export type EverydayTimelineTemperatureUnit = "°C" | "°F";
export type EverydayTimelineTemperatureRange = { max: number | null; color: string };
export type EverydayTimelineTemperatureColors = {
  enabled: boolean;
  unit: EverydayTimelineTemperatureUnit;
  ranges: EverydayTimelineTemperatureRange[];
};

export type VelairCardConfig = {
  everyday_thermostat_layout?: "wrap" | "scroll";
  everyday_show_name?: boolean;
  everyday_show_thermostat_activity?: boolean;
  everyday_thermostat_transition?: EverydayThermostatTransition;
  everyday_thermostat_names?: Record<string, string>;
  everyday_animate_background?: boolean;
  everyday_logo_opens_panel?: boolean;
  everyday_information_layout?: "auto" | "custom" | "classic" | "compact";
  everyday_information_rows?: EverydayInformationItem[][];
  everyday_show_temperature?: boolean;
  everyday_show_humidity?: boolean;
  everyday_humidity_entities?: Record<string, string>;
  everyday_show_comfort?: boolean;
  everyday_show_room_assist?: boolean;
  everyday_show_preconditioning?: boolean;
  everyday_show_diagnostics?: boolean;
  everyday_show_override?: boolean;
  everyday_show_open_windows?: boolean;
  everyday_show_closed_windows?: boolean;
  everyday_window_entities?: Record<string, string[]>;
  everyday_show_timeline?: boolean;
  everyday_show_current_time?: boolean;
  everyday_timeline_labels?: EverydayTimelineLabels;
  everyday_timeline_temperature_colors?: EverydayTimelineTemperatureColors;
  everyday_show_next_event?: boolean;
  everyday_actions?: EverydayClimateAction[];
  everyday_mode_display?: EverydayModeDisplay;
  everyday_mode_control?: "view" | "temperature" | "change" | "show";
  everyday_excluded_hvac_modes?: Record<string, string[]>;
  everyday_temperature_buttons?: EverydayTemperatureButtons;
  everyday_quick_boost?: Partial<EverydayQuickBoostSettings>;
  everyday_boost_from_temperature_buttons?: boolean;
  supply_id?: string;
  supply_show_header?: boolean;
  supply_show_connection?: boolean;
  supply_show_switch_state?: boolean;
  supply_show_room_count?: boolean;
  supply_show_legend?: boolean;
  supply_show_demand_description?: boolean;
  active_setup_controls?: ActiveSetupControls;
  climate_name?: string;
  climate_actions?: ClimateCardAction[];
  /** @deprecated Read for existing cards; the editor writes climate_actions. */
  climate_custom_actions?: ClimateCardCustomAction[];
  climate_humidity_entity?: string;
  climate_outdoor_temperature_entity?: string;
  climate_current_state_default_collapsed?: boolean;
  climate_preconditioning_display?: "both" | "chart" | "text";
  climate_preconditioning_default_collapsed?: boolean;
  climate_room_assist_display?: "both" | "chart" | "text";
  climate_room_assist_default_collapsed?: boolean;
  climate_show_actions?: boolean;
  /** @deprecated Read for existing cards; the editor writes climate_actions. */
  climate_show_boost_action?: boolean;
  climate_show_comfort?: boolean;
  climate_show_comfort_absolute_humidity?: boolean;
  climate_show_comfort_dew_point?: boolean;
  climate_show_comfort_humidex?: boolean;
  climate_show_comfort_collapsed_readings?: boolean;
  climate_show_current_humidity?: boolean;
  climate_show_current_temperature?: boolean;
  climate_show_name?: boolean;
  climate_show_group?: boolean;
  climate_show_operation?: boolean;
  climate_show_outdoor_temperature?: boolean;
  climate_show_preconditioning?: boolean;
  /** @deprecated Read for existing cards; the editor writes climate_actions. */
  climate_show_pause_action?: boolean;
  climate_show_room_assist?: boolean;
  climate_show_state_bar?: boolean;
  /** @deprecated Ignored; the control surface is composed from its internal visibility options. */
  climate_show_thermostat_controls?: boolean;
  climate_show_control_mode?: boolean;
  climate_show_target_control?: boolean;
  climate_show_hvac_mode_control?: boolean;
  climate_show_native_climate_link?: boolean;
  climate_show_timeline?: boolean;
  climate_show_timeline_mode?: boolean;
  climate_show_timeline_profile?: boolean;
  climate_show_timeline_title?: boolean;
  /** @deprecated Ignored; the Velair header shortcut is always visible. */
  climate_show_velair_link?: boolean;
  climate_show_windows?: boolean;
  climate_window_entities?: string[];
  climate_window_display?: "grouped" | "individual";
  entities?: string[];
  first_weekday?: string;
  show_comfort_co2?: boolean;
  show_comfort_configuration?: boolean;
  show_comfort_humidity?: boolean;
  show_comfort_temperature?: boolean;
  show_room_assist_debounce?: boolean;
  show_room_assist_deadband?: boolean;
  show_room_assist_live_status?: boolean;
  show_room_assist_max_delta?: boolean;
  show_room_assist_sensor?: boolean;
  show_room_assist_switch?: boolean;
  title?: string;
  selected_entity?: string;
  selected_weekday?: string;
  view?: VelairCardView;
  zone_order?: string[];
};

export type VelairPanelConfig = {
  module_url?: string;
};

export type VelairPanelInfo = {
  config?: VelairPanelConfig;
};

export type VelairPanelRoute = {
  path?: string;
  prefix?: string;
};

export type VelairPanelView = "overview" | "modes" | "schedules" | "templates" | "room-groups" | "supply-control" | "sensors" | "comfort" | "preconditioning" | "planned-return" | "diagnostics" | "settings";
export type VelairOverviewCardView =
  | "overview-status"
  | "active-setup"
  | "overview-boosts"
  | "overview-events"
  | "overview-timeline"
  | "overview-zones";
// `profiles` remains accepted as a legacy panel/card route. New navigation
// exposes Profiles through the Schedules workspace and uses `modes` here.
export type VelairCardView = VelairPanelView | VelairOverviewCardView | "climate" | "climate-everyday" | "profiles" | "planned-return" | "supply-live";

export type SharedDemandLiveVisibility = {
  header?: boolean;
  connection?: boolean;
  switchState?: boolean;
  roomCount?: boolean;
  legend?: boolean;
  demandDescription?: boolean;
};

export type ScheduleBlock = {
  preset_key?: string;
  slot_id?: string;
  action?: string;
  fan_mode?: string;
  start: string;
  temperature?: number;
  target_temp_low?: number;
  target_temp_high?: number;
  temperature_only?: boolean;
  hvac_mode?: string;
  humidity?: number;
  preset_mode?: string;
  swing_horizontal_mode?: string;
  swing_mode?: string;
};

export type ZonePauseAction = "none" | "turn_off" | "turn_off_once";

export type ClimateProfileZone =
  | { behavior: "normal" }
  | { behavior: "schedule"; day_layout_key?: string; schedule: Record<string, ScheduleBlock[]>; template_links?: Record<string, TemplateLink> }
  | { behavior: "pause"; action: ZonePauseAction };

export type ClimateProfile = {
  key: string;
  name: string;
  icon?: string;
  color?: string;
  description?: string;
  show_in_active_setup?: boolean;
  zones: Record<string, ClimateProfileZone>;
};

export type ClimateProfileInput = {
  key?: string;
  name: string;
  icon?: string;
  color?: string;
  description?: string;
  show_in_active_setup?: boolean;
  zones: Record<string, ClimateProfileZone>;
};

export type VelairMode = {
  key: string;
  name: string;
  profile_ids: string[];
};

export type VelairModeInput = {
  key?: string;
  name: string;
  profile_ids: string[];
};

export type DraftScheduleBlock = {
  preset_key?: string;
  slot_id?: string;
  action: string;
  fan_mode?: string;
  start: string;
  temperature?: number | string;
  target_temp_low?: number | string;
  target_temp_high?: number | string;
  temperature_only?: boolean;
  hvac_mode: string;
  humidity?: number | string;
  preset_mode?: string;
  swing_horizontal_mode?: string;
  swing_mode?: string;
};

export type ScheduleTemplate = {
  key: string;
  name?: string;
  blocks: DraftScheduleBlock[];
};

export type StoredScheduleTemplate = {
  key: string;
  name: string;
  blocks: ScheduleBlock[];
};

export type BlockConfiguration = Omit<ScheduleBlock, "start" | "slot_id">;
export type BlockPreset = { key: string; name: string; config: BlockConfiguration; color?: string };
export type PresetLibraryDraft = { key: string; name: string; reference: string; block: DraftScheduleBlock; color?: string; revision?: number; baseline?: string | null };
export type TemplateLink = { template_key: string; mode?: "hours"; bindings: Record<string, BlockConfiguration> } | { template_key: string; mode: "full"; bindings?: never };
export type ResourceDestination = { source: "default" | "profile"; entity_id: string; weekday: string; profile_key?: string };
export type ResourceUsage = ResourceDestination & { slot_id?: string; start?: string; mode?: "hours" | "full"; template_key?: string; indirect?: boolean };
export type TemplatePresetUsage = { source: "template"; template_key: string; slot_id: string; start?: string };
export type PresetResourceUsage = ResourceUsage | TemplatePresetUsage;
export type TemplateAssignment = ResourceDestination & { bindings: Record<string, BlockConfiguration> };
export type TemplateAssignmentProposal = {
  destination: ResourceDestination; slot_id: string; binding: BlockConfiguration;
  origin: "template" | "saved_match" | "saved_previous" | "saved_next" | "manual" | "full";
  donor_slot_id?: string; donor_start?: string; effective_config?: BlockConfiguration;
};
export type TemplateUpdatePreview = {
  template: StoredScheduleTemplate; required_assignments?: ResourceUsage[]; usages?: ResourceUsage[];
  added_slot_ids: string[]; removed_slot_ids: string[]; configuration_revision: number;
  resolved_template_blocks?: ScheduleBlock[];
  resolved_destinations?: Array<{ destination: ResourceUsage; blocks?: ScheduleBlock[]; metadata?: Array<Record<string, unknown>>; error?: { code?: string; message?: string } | string }>;
  proposals?: TemplateAssignmentProposal[];
  pending?: Array<{ destination: ResourceDestination; slot_id: string; reason: string; message: string }>;
  destination_errors?: Array<{ destination: ResourceDestination; code: string; message: string }>;
  changes?: Array<{ destination: ResourceDestination; slot_id: string; kind: "added" | "removed" | "moved" | "configuration"; previous_start?: string; start?: string }>;
};

export type RoomSensorSchedulePeriod = {
  weekdays: string[];
  start: string;
  end: string;
  source: string | null;
};

export type RoomSensorSchedule = {
  enabled: boolean;
  default_source: string | null;
  periods: RoomSensorSchedulePeriod[];
};

/** Compact live projection; fetch the full calendar only when opening its editor. */
export type RoomSensorScheduleSummary = {
  enabled: boolean;
  default_source: string | null;
  period_count: number;
};

export type RoomSensorScheduleDetail = {
  entity_id: string;
  room_sensor_schedule: RoomSensorSchedule | null;
};

export type RoomAssistBrakingLevel = "default" | "moderate" | "high";

export type PreconditioningSettings = {
  master_entity_id?: string | null;
  enabled: boolean;
  heating_setpoint_offset?: number;
  cooling_setpoint_offset?: number;
  max_lead_minutes: number;
  minimum_delta_temperature: number;
  learning_history_size: number;
  similar_sample_count: number;
  comfort_percentile: number;
  adaptive_percentile_enabled: boolean;
  partial_expiry_days: number;
  recency_decay_days: number;
  min_start_minutes: number;
  fallback_minutes_per_degree: number;
  use_outdoor_temperature: boolean;
  use_global_outdoor_temperature?: boolean;
  outdoor_temperature_entity_id: string | null;
  room_temperature_entity_id: string | null;
  room_sensor_schedule?: RoomSensorSchedule | RoomSensorScheduleSummary;
  room_sensor_assist_enabled: boolean;
  room_sensor_assist_deadband: number;
  room_sensor_assist_braking_level?: RoomAssistBrakingLevel;
  room_sensor_assist_high_braking_steps?: number;
  room_sensor_assist_max_delta: number;
  room_sensor_assist_minimum_margin?: number;
  room_sensor_assist_withdrawal_margin?: number | null;
  room_sensor_assist_target_limit_enabled?: boolean;
  room_sensor_assist_shutdown_enabled?: boolean;
  room_sensor_assist_minimum_on_seconds?: number;
  room_sensor_assist_minimum_off_seconds?: number;
  room_sensor_assist_debounce_seconds: number;
};

export type PreconditioningSettingsUpdate = Omit<Partial<PreconditioningSettings>, "room_sensor_schedule"> & {
  room_sensor_schedule?: RoomSensorSchedule;
};

export type ComfortSettings = {
  enabled: boolean;
  comfort_model: "simple" | "guided" | "temperature_aware";
  temperature_entity_id: string | null;
  temperature_fallback_enabled: boolean;
  humidity_enabled: boolean;
  humidity_fallback_enabled: boolean;
  humidity_entity_id: string | null;
  co2_entity_id: string | null;
  temperature_min: number;
  temperature_max: number;
  humidity_min: number;
  humidity_max: number;
  temperature_aware: TemperatureAwareHumiditySettings;
  co2_attention: number;
  co2_poor: number;
  stale_after_minutes: number;
  outdoor_comparison_enabled: boolean;
  use_global_outdoor_temperature?: boolean;
  use_global_outdoor_humidity?: boolean;
  outdoor_temperature_entity_id: string | null;
  outdoor_humidity_entity_id: string | null;
  ventilation_temperature_threshold: number;
  ventilation_humidity_threshold: number;
  ventilation_absolute_humidity_threshold: number;
  derived_metrics: Record<DerivedComfortMetric, DerivedComfortMetricSettings>;
};

export type TemperatureAwareHumidityRange = {
  minimum: number;
  maximum: number;
};

export type TemperatureAwareHumiditySettings = {
  at_temperature_min: TemperatureAwareHumidityRange;
  at_temperature_max: TemperatureAwareHumidityRange;
};

export type DerivedComfortMetric = "dew_point" | "absolute_humidity" | "humidex";

export type DerivedComfortMetricSettings = {
  enabled: boolean;
  source: "velair" | "entity";
  entity_id: string | null;
};

export type ComfortSettingsUpdate = Omit<
  Partial<ComfortSettings>,
  "derived_metrics" | "temperature_aware"
> & {
  derived_metrics?: Partial<Record<DerivedComfortMetric, Partial<DerivedComfortMetricSettings>>>;
  temperature_aware?: Partial<{
    at_temperature_min: Partial<TemperatureAwareHumidityRange>;
    at_temperature_max: Partial<TemperatureAwareHumidityRange>;
  }>;
};

export type ComfortZoneAssessment = {
  model: "simple" | "guided" | "temperature_aware";
  temperature_min: number;
  temperature_max: number;
  points: Array<{
    temperature: number;
    humidity_min: number;
    humidity_max: number;
  }>;
  effective_humidity_range?: {
    temperature: number;
    minimum: number;
    maximum: number;
  } | null;
  reference?: {
    temperature: number;
    humidity_min: number;
    humidity_max: number;
  };
};

export type ComfortMetricAssessment = {
  attention?: number;
  availability: "current" | "missing" | "stale" | "invalid" | "not_monitored";
  freshness?: "reported" | "unverified";
  condition:
    | "cold"
    | "comfortable"
    | "hot"
    | "dry"
    | "humid"
    | "good"
    | "elevated"
    | "poor"
    | null;
  entity_id?: string | null;
  max?: number;
  metric:
    | "temperature"
    | "humidity"
    | "co2"
    | "outdoor_temperature"
    | "outdoor_humidity"
    | "indoor_absolute_humidity"
    | "outdoor_absolute_humidity"
    | DerivedComfortMetric;
  min?: number;
  source: string;
  value?: number | null;
  unit?: string | null;
  issues?: string[];
  input_entity_ids?: string[];
  fallback_entity_id?: string | null;
  fallback_source?: "climate" | "room_sensor" | null;
  using_fallback?: boolean;
  temperature_range_position?: "below" | "within" | "above" | null;
};

export type ComfortOutdoorAvailability = ComfortMetricAssessment["availability"];

export type ComfortOutdoorComparisonDimension = {
  availability: ComfortOutdoorAvailability;
  effect: "cooler" | "warmer" | "drier" | "more_humid" | "similar" | null;
  potential: "cooling" | "warming" | "drying" | "humidifying" | null;
  blocked_by: Array<"temperature" | "humidity">;
  delta?: number | null;
  absolute_humidity_delta?: number | null;
  equivalent_indoor_relative_humidity?: number | null;
  equivalent_indoor_relative_humidity_delta?: number | null;
};

export type ComfortOutdoorAssessment = {
  enabled: boolean;
  data_quality: "complete" | "unverified" | "partial" | "stale" | "unavailable";
  data_issues: string[];
  temperature?: ComfortMetricAssessment;
  humidity?: ComfortMetricAssessment;
  indoor_absolute_humidity?: ComfortMetricAssessment;
  absolute_humidity?: ComfortMetricAssessment;
  comparison?: {
    temperature?: ComfortOutdoorComparisonDimension;
    humidity?: ComfortOutdoorComparisonDimension;
  };
  guidance_thresholds?: {
    temperature_delta: number;
    temperature_unit: string;
    humidity_delta_percentage_points: number;
    absolute_humidity_delta_g_m3: number;
  };
};

export type VentilationOpportunityAssessment = {
  state:
    | "unavailable"
    | "no_opportunity"
    | "may_help"
    | "comfort_possible"
    | "trade_off"
    | "already_comfortable";
  evaluation_scope: "temperature_only" | "temperature_and_humidity" | null;
  potential_effects: Array<"cooling" | "warming" | "drying" | "humidifying">;
  blocked_by: Array<"temperature" | "humidity">;
  reason: string;
};

export type ComfortAssessment = {
  enabled: boolean;
  condition:
    | "monitoring_off"
    | "no_readings"
    | "comfortable"
    | "temperature_comfortable"
    | "humidity_comfortable"
    | "cold"
    | "hot"
    | "dry"
    | "humid"
    | "cold_and_dry"
    | "cold_and_humid"
    | "hot_and_dry"
    | "hot_and_humid";
  air_quality: "not_monitored" | "unavailable" | "good" | "elevated" | "poor";
  data_quality: "complete" | "unverified" | "partial" | "stale" | "unavailable";
  data_issues: string[];
  comfort_zone?: ComfortZoneAssessment;
  range_summary?: {
    status: "within_range" | "outside_range" | "mixed" | "unavailable";
    thermal_relation: "aligned" | "mixed" | "not_evaluated" | "unavailable";
    positions: {
      temperature: "below" | "within" | "above" | null;
      humidity: "below" | "within" | "above" | null;
      humidex: "below" | "within" | "above" | null;
    };
  };
  temperature?: ComfortMetricAssessment;
  humidity?: ComfortMetricAssessment;
  co2?: ComfortMetricAssessment;
  derived_metrics?: Record<DerivedComfortMetric, ComfortMetricAssessment>;
  outdoor?: ComfortOutdoorAssessment;
  ventilation_opportunity?: VentilationOpportunityAssessment;
  insights?: ComfortInsight[];
};

export type ComfortInsight = {
  code: string;
  kind: "primary" | "context";
  tone: "positive" | "neutral" | "cool" | "warm" | "attention" | "critical";
  metrics: string[];
};

export type PreconditioningLearningActivity = {
  state: "observing" | "waiting" | "unavailable" | "disabled";
  reason?: string;
  at?: string;
};

export type PreconditioningLearningTransition = {
  at: string;
  status: "started" | "skipped" | "interrupted" | "complete" | "partial" | "invalid";
  reason?: string;
  initial_temp?: number;
  target_temp?: number;
  delta_t?: number;
  minimum_delta_temperature?: number;
  minutes_observed?: number;
  max_lead_minutes?: number;
  startup_minutes?: number;
  observed_temp?: number;
  scheduled_time?: string;
  start_time?: string;
};

export type PreconditioningDirectionLearning = {
  activity?: PreconditioningLearningActivity;
  last_transition?: PreconditioningLearningTransition;
  status: "learning" | "ready" | "unsupported";
  sample_count: number;
  total_samples: number;
  required_samples: number;
  effective_lead_minutes?: number | null;
  effective_lead_source?: "history" | "initial_model" | "unsupported" | null;
  partial_sample_count?: number;
  complete_sample_count?: number;
  invalid_sample_count?: number;
  lead_limited_by_max?: boolean;
  last_quality?: "complete" | "partial" | "invalid" | null;
  model_source?: "history" | "initial_model" | null;
  comfort_percentile?: number;
  similar_sample_count?: number;
};

export type PreconditioningLearningSummary = {
  status: "disabled" | "learning" | "ready";
  required_samples: number;
  total_samples: number;
  heat: PreconditioningDirectionLearning;
  cool: PreconditioningDirectionLearning;
};

export type PreconditioningOffsetStatus = {
  direction: "heat" | "cool";
  requested: number;
  applied: number;
  base_target: { temperature: number } | { target_temp_low: number; target_temp_high: number };
  limited_by: "minimum" | "maximum" | "step" | "target_limit" | null;
};

export type RoomAssistPreviewField = "room_sensor_assist_deadband" | "room_sensor_assist_braking_level"
  | "room_sensor_assist_minimum_margin" | "room_sensor_assist_withdrawal_margin"
  | "room_sensor_assist_max_delta" | "room_sensor_assist_target_limit_enabled"
  | "room_sensor_assist_debounce_seconds" | "room_sensor_assist_shutdown_enabled"
  | "room_sensor_assist_minimum_on_seconds" | "room_sensor_assist_minimum_off_seconds";
export type RoomAssistPreviewPatch = Pick<Partial<PreconditioningSettings>, RoomAssistPreviewField>;
export type RoomAssistPreviewExample = {
  temperature?: number; target_temp_low?: number; target_temp_high?: number; climate_temperature?: number;
};
export type RoomAssistPreviewCursor = {
  room_temperature: number; leg: "outbound" | "return";
};
export type RoomAssistPreviewContext = RoomAssistPreviewExample & {
  entity_id: string; hvac_mode: "heat" | "cool"; available_modes: ("heat" | "cool")[];
  temperature_unit: string; minimum: number; maximum: number; step: number | null;
  reference: "low" | "high" | null; climate_temperature: number;
  illustrative_temperature: boolean; illustrative_climate: boolean;
  shutdown_supported?: boolean;
};
/** Computed example readings, never a delivered/confirmed runtime status. */
export type RoomAssistPreviewFrame = Omit<Partial<RoomSensorAssistStatus>, "status" | "enabled" | "configured" | "control_intent" | "preconditioning_offset"> & {
  index: number; stage: "request" | "continuity" | "withdrawal" | "resume";
  leg?: RoomAssistPreviewCursor["leg"];
  room_temperature: number; climate_temperature: number; direction: "heat" | "cool"; demand: boolean;
  phase: "towards_lower" | "towards_upper" | null;
  thresholds: { target: number; start_temperature: number; stop_temperature: number };
};
export type RoomAssistPreviewDelay = {
  configured: number; effective: number; other_zone_limited: boolean;
  events: { time: number; type: "reading" | "recalculation"; reading?: number }[];
};
export type RoomAssistPreviewResponse = {
  configuration_revision: number; context: RoomAssistPreviewContext;
  settings: { current: PreconditioningSettings; trial: PreconditioningSettings };
  frames: { current: RoomAssistPreviewFrame[]; trial: RoomAssistPreviewFrame[] };
  delay: { current: RoomAssistPreviewDelay; trial: RoomAssistPreviewDelay };
  shutdown_timing_examples?: { current: EquipmentShutdownTimingExample; trial: EquipmentShutdownTimingExample };
  cursor?: RoomAssistPreviewCursor & { index: number };
};
export type EquipmentShutdownTimingExample = {
  minimum_on_seconds: number;
  minimum_off_seconds: number;
  events: { time: number; status: string; thermal_demand: boolean; requested_hvac_mode: string; pending_seconds?: number }[];
};
export type RoomAssistPreviewRequest = {
  entity_id: string; hvac_mode?: "heat" | "cool"; preconditioning?: RoomAssistPreviewPatch;
  example?: RoomAssistPreviewExample; expected_revision?: number;
  cursor?: RoomAssistPreviewCursor;
};

export type EquipmentShutdownStatus = {
  enabled: boolean;
  applicable: boolean;
  reason: string | null;
  status: string;
  thermal_demand: boolean | null;
  requested_hvac_mode: string | null;
  observed_hvac_mode: string | null;
  pending_until: string | null;
  /** Deterministic preview time; live status uses pending_until. */
  pending_seconds?: number;
  illustrative?: boolean;
  supplies?: { id: string; name: string; status: string; output_state: string; pending_until: string | null }[];
};

export type RoomSensorAssistStatus = {
  equipment_shutdown?: EquipmentShutdownStatus;
  minimum_margin?: {
    configured: number;
    active: boolean;
    selected?: "request" | "withdrawal" | "neutral";
    request?: number;
    withdrawal?: number;
    withdrawal_inherited?: boolean;
    limited_by: "step" | "minimum" | "maximum" | "range_width" | null;
  };
  target_limit?: {
    enabled: boolean;
    applicable: boolean;
    active: boolean;
    reason: string | null;
    direction: "heat" | "cool" | null;
    boundary: number | null;
    requested_target: PreconditioningOffsetStatus["base_target"] | null;
    applied_target: PreconditioningOffsetStatus["base_target"] | null;
    absorbed_extra: number | null;
  };
  reference_setpoint?: {
    boundary: "low" | "high";
    calculated_temperature: number;
    requested_temperature: number;
    applied_temperature: number;
    scheduled_target_guard: "heating_ceiling" | "cooling_floor" | null;
    pre_step_temperature: number | null;
    target_temp_step: number | null;
  };
  control_intent?: {
    active: boolean;
    valid: boolean;
    demand: boolean | null;
    direction: "heat" | "cool" | null;
    source?: "normal" | "preconditioning";
    thresholds?: Partial<Record<"heat" | "cool", {
      target: number;
      start_temperature: number;
      stop_temperature: number;
    }>>;
  };
  preconditioning_offset?: PreconditioningOffsetStatus;
  braking?: {
    high_steps?: number;
    steps?: number;
    temperature_delta?: number | null;
    configured_level: RoomAssistBrakingLevel;
    effective_level: RoomAssistBrakingLevel;
    active: boolean;
    stop_temperature: number | null;
    resume_temperature: number | null;
    setpoint_bound: number | null;
    reason: string | null;
  };
  status: "not_configured" | "disabled" | "idle" | "ready" | "assisting" | "holding" | "blocked" | "unavailable";
  enabled: boolean;
  configured: boolean;
  reason?: "missing_target_step" | "unsupported_temperature_range" | "unsupported_range_mode" | "range_reference_not_configured" | "native_reference" | "room_sensor_unavailable" | null;
  room_sensor_schedule?: {
    enabled: boolean;
    effective_source: string | null;
    next_change: string | null;
    next_source: string | null;
  };
  room_temperature_entity_id?: string | null;
  target_temperature?: number | null;
  target_temp_low?: number | null;
  target_temp_high?: number | null;
  applied_temperature?: number | null;
  applied_target_temp_low?: number | null;
  applied_target_temp_high?: number | null;
  climate_target_temperature?: number | null;
  climate_target_temp_low?: number | null;
  climate_target_temp_high?: number | null;
  room_temperature?: number | null;
  climate_temperature?: number | null;
  applied_offset?: number | null;
  range_shift?: number | null;
  target_boundary?: "low" | "high" | null;
  effective_hvac_mode?: string | null;
  limited_by?: "minimum" | "maximum" | null;
  limit_temperature?: number | null;
  requested_temperature?: number | null;
  calculated_temperature?: number | null;
  scheduled_target_guard?: "heating_ceiling" | "cooling_floor" | null;
  pre_step_temperature?: number | null;
  target_temp_step?: number | null;
  requested_target_temp_low?: number | null;
  requested_target_temp_high?: number | null;
  assist_delta?: number | null;
  direction?: "heat" | "cool" | null;
  hysteresis_phase?: "towards_lower" | "towards_upper" | null;
  hysteresis_target?: number | null;
  deadband_low?: number | null;
  deadband_high?: number | null;
  temperature_only?: boolean;
  hvac_mode?: string | null;
  weekday?: string | null;
  start?: string | null;
  active_from?: string | null;
  target_when?: string | null;
};

export type ZonePauseReason = NonNullable<ScheduleZone["pauses"]>[number];

export type ScheduleZone = {
  target_range_modes?: string[];
  target_range_reference?: TargetRangeReference;
  target_format_policy?: TargetFormatPolicy;
  day_layout_key?: string;
  template_links?: Record<string, TemplateLink>;
  enabled: boolean;
  schedule: Record<string, ScheduleBlock[]>;
  override?: Record<string, unknown> | null;
  pauses?: Array<{
    started_at: string;
    action: string;
    until?: string;
    pause_id?: string;
  }>;
  preconditioning?: PreconditioningSettings;
  comfort?: ComfortSettings;
  external_change_policy?: ExternalChangePolicy;
  automatic_delivery_retries?: boolean;
  target_temp_step_alignment?: "minimum" | "zero";
  target_temp_step_override?: number;
  last_reported_target_temp_step?: number;
  execution?: { type: "external"; provider: string };
};

export type TargetRangeReference = Partial<Record<"heat" | "cool", "low" | "high">>;

export type TargetFormat = "single" | "range";
export type TargetFormatPolicy = {
  entity_id: string;
  kind: "single" | "range" | "mixed" | "unknown";
  configured_modes: string[] | null;
  range_modes: string[];
  formats_by_mode: Record<string, TargetFormat | "unknown">;
  invalid_modes: string[];
  uncertain: boolean;
};
export type TargetRangePolicyDestination = {
  source: "default" | "profile";
  profile_key?: string;
  entity_id: string;
  weekday?: string;
  message?: string;
  errors?: Array<{ weekday: string; block_index: number; block: ScheduleBlock; expected_formats: string[]; message: string }>;
  schedule?: Record<string, ScheduleBlock[]>;
  template_links?: Record<string, TemplateLink>;
};
export type TargetRangePolicyCorrections = {
  destinations?: Array<Pick<TargetRangePolicyDestination, "source" | "profile_key" | "entity_id" | "schedule" | "template_links">>;
};
export type TargetRangePolicyRequest = {
  entity_id: string;
  target_range_modes: string[];
  expected_revision: number;
  corrections?: TargetRangePolicyCorrections;
};
export type TargetRangePolicyPreview = {
  configuration_revision: number;
  policy: TargetFormatPolicy;
  affected_destinations: TargetRangePolicyDestination[];
  temporary_blockers: Array<{ entity_id: string; type: string }>;
  automatic_actions?: Array<{ entity_id: string; type: "stop_room_assist" }>;
  can_apply: boolean;
};

export type ExternalExecutionInfo = {
  systems: Array<{
    provider: string;
    name: string;
    entities: string[];
    capabilities: {
      can_publish: boolean;
      can_import: boolean;
      supports_profile_schedules: boolean;
      supports_temperature_only?: boolean;
      supported_actions: string[];
      supported_hvac_modes: string[];
      supported_target_types: string[];
      supported_option_fields: string[];
      max_switchpoints_per_day: number;
      time_step_minutes: number;
      implicit_midnight_change_counts_toward_limit: boolean;
    };
  }>;
  zones: Record<string, {
    type: "external";
    provider: string;
    available: boolean;
    publication: {
      state: "publishing" | "published" | "failed";
      error?: string | null;
      published_at?: string | null;
    } | null;
  }>;
};

export type ExternalChangePolicy = {
  action: "keep_automatic" | "until_next_block" | "for_duration" | "until_resumed";
  duration_minutes?: number;
};

export type ManualAdjustmentPolicy = Exclude<ExternalChangePolicy["action"], "keep_automatic">;

export type ManualControl = {
  active: boolean;
  started_at?: string;
  until?: string;
  policy?: ManualAdjustmentPolicy;
  source?: "external_change" | "explicit";
  duration_minutes?: number;
  changed_fields?: string[];
};

export type PlannedReturnControl = {
  phase: "away" | "preparing";
  origin: "automatic" | "manual";
  target?: PlannedReturnTarget;
  mode_id: string | null;
  profile_id?: string | null;
  effect: "schedule" | "pause" | "turn_off";
};

export type ZoneRuntimeStatus = {
  preset_key?: string;
  preset_name?: string;
  target_action?: "set_temperature" | "turn_off" | "set_hvac_mode" | "set_climate_options";
  target_hvac_mode?: string;
  preconditioning_offset?: PreconditioningOffsetStatus;
  applied_target_temp_low?: number | null;
  applied_target_temp_high?: number | null;
  planned_return?: PlannedReturnControl | null;
  state: "stopped" | "paused" | "boost" | "preconditioning" | "scheduled" | "idle" | "externally_managed";
  room_temperature?: number | null;
  target_temperature?: number | null;
  target_temp_low?: number | null;
  target_temp_high?: number | null;
  applied_temperature?: number | null;
  temperature_only?: boolean;
  hvac_mode?: string | null;
  active_from?: string | null;
  target_when?: string | null;
  until?: string | null;
  pause_ends_at?: string | null;
  override_transition?: {
    when: string;
    action?: string;
    temperature?: number | null;
    target_temp_low?: number | null;
    target_temp_high?: number | null;
    hvac_mode?: string | null;
  };
  pause_count?: number;
  pause_ids?: string[];
  manual_pause?: boolean;
  control_mode?: "automatic" | "manual";
  manual_control?: ManualControl;
  manual_adjustment_allowed?: boolean;
  manual_adjustment_unavailable_reason?:
    | "already_manual"
    | "unavailable"
    | "disabled"
    | "temperature_migration"
    | "external_execution"
    | "scheduler_not_auto"
    | "profile_paused"
    | "zone_paused";
};

export type PreconditioningDiagnostics = {
  direction?: "heat" | "cool" | string;
  target_kind?: "scalar" | "range" | string;
  boundary_temperature?: number | null;
  target_boundary?: "low" | "high" | string | null;
  current_temperature?: number | null;
  delta_temperature: number;
  complete_sample_count: number;
  partial_sample_count: number;
  invalid_sample_count: number;
  similar_sample_count: number;
  comfort_percentile: number;
  complete_rate_minutes_per_degree?: number | null;
  complete_estimate_minutes?: number | null;
  partial_floor_minutes: number;
  combined_estimate_minutes: number;
  rounded_estimate_minutes: number;
  final_lead_minutes?: number | null;
  limited_by_min_start: boolean;
  limited_by_max_lead: boolean;
  source?: string | null;
  used_outdoor_temperature: boolean;
  initial_model_lead_minutes?: number | null;
};

export type PreconditioningDependency = {
  master_entity_id: string;
  independent_start?: string | null;
  master_start?: string | null;
  effective_start?: string | null;
  independent_lead_minutes?: number;
  effective_lead_minutes?: number;
  master_target_when?: string | null;
  master_occurrence_id?: string | null;
  master_start_accepted?: boolean;
  reason?: string;
  reason_detail?: string;
  result?: string;
};

export type ScheduleEvent = {
  preconditioning_dependency?: PreconditioningDependency | null;
  entity_id: string;
  when: string;
  action?: string;
  fan_mode?: string | null;
  temperature?: number | null;
  target_temp_low?: number | null;
  target_temp_high?: number | null;
  temperature_only?: boolean;
  hvac_mode?: string | null;
  humidity?: number | null;
  preset_mode?: string | null;
  swing_horizontal_mode?: string | null;
  swing_mode?: string | null;
  weekday: string;
  start: string;
  target_when?: string | null;
  preconditioning_diagnostics?: PreconditioningDiagnostics | null;
};

export type EffectiveNextEvent = {
  preset_key?: string;
  preset_name?: string;
  entity_id: string;
  source: "weekly_schedule" | "planned_return";
  phase: "scheduled" | "preparation" | "arrival" | "suspended";
  when: string | null;
  event: ScheduleEvent | null;
  weekly_event: ScheduleEvent | null;
  target?: PlannedReturnTarget;
  mode_id?: string | null;
  reason?: string | null;
  blocked_until?: string | null;
  return_at?: string | null;
};

export type SharedSupplyDemandSource = "hysteresis" | "thermostat_activity";

export type SharedSupply = {
  id: string;
  name: string;
  enabled: boolean;
  switch_entity_id: string;
  direction: "heat" | "cool";
  demand_source?: SharedSupplyDemandSource;
  hysteresis: number;
  hysteresis_mode?: "at_target" | "symmetric" | "custom";
  hysteresis_stop?: number;
  minimum_off_seconds: number;
  on_delay_seconds?: number;
  off_delay_seconds: number;
  zones: Record<string, { demand_source?: SharedSupplyDemandSource; hysteresis?: number; hysteresis_stop?: number }>;
  suspended: boolean;
  suspension_reason?: "external_off" | "imported" | null;
};

export type SharedDemandZoneStatus = {
  demand?: boolean | null;
  source?: string;
  reason?: string | null;
  temperature?: number;
  target?: number;
  target_low?: number;
  target_high?: number;
  temperature_unit?: string;
  sensor_entity_id?: string | null;
  start_temperature?: number;
  stop_temperature?: number;
};

export type SharedDemandStatus = {
  status: string;
  direction?: SharedSupply["direction"];
  enabled?: boolean;
  suspended?: boolean;
  suspension_reason?: "external_off" | "imported" | null;
  demand?: boolean;
  output_state?: string;
  pending_until?: string | null;
  zones?: Record<string, SharedDemandZoneStatus>;
  [key: string]: unknown;
};

export type RoomGroup = {
  id: string;
  name: string;
  members: string[];
  temperature_entity_id: string;
  delivery_mode: "all" | "selected";
  delivery_entity_id?: string;
};

export type RoomGroupPreview = {
  group: RoomGroup;
  source_entity_id?: string;
  conflicts: Array<{ entity_id: string; fields: string[] }>;
  removed_members: string[];
  learning_reset: boolean;
  temporary_control_reset?: boolean;
  configuration_revision: number;
};

export type LibraryKind = "profiles" | "modes" | "templates" | "block_presets" | "room_groups" | "shared_demand_groups";

export type OutdoorSensors = {
  temperature_entity_id?: string | null;
  humidity_entity_id?: string | null;
};

export type OutdoorSensorField = "comfort_temperature" | "comfort_humidity" | "preconditioning_temperature";

export type ApplyOutdoorSensorsRequest = {
  assignments: Array<{ zone_id: string; field: OutdoorSensorField; replace_custom: boolean }>;
  expected_revision: number;
};

export type HvacCompatibilityGroup = {
  id: string;
  name: string;
  members: string[];
  enabled: boolean;
  notifications: boolean;
};

export type PanelSettings = {
  library_order?: Partial<Record<Exclude<LibraryKind, "room_groups">, string[]>>;
  entity_name_display?: EntityNameDisplay;
  unit_order?: string[];
  first_weekday: string;
  zone_order: string[];
  min_temperature?: number;
  max_temperature?: number;
  apply_active_schedule_on_startup?: boolean;
  shared_demand_groups?: SharedSupply[];
  hvac_compatibility_groups?: HvacCompatibilityGroup[];
  outdoor_sensors?: OutdoorSensors;
};

export type OperationStatus = {
  id: string;
  kind: "mode_change" | "profile_activation" | "profile_selection";
  state: "running" | "completed" | "completed_with_errors" | "failed";
  target_id?: string | null;
  completed: number;
  total: number;
  current_entity_id?: string | null;
  failed_entity_ids: string[];
  error_code?: "cancelled" | "operation_failed" | null;
  error_message?: string | null;
  started_at: string;
  finished_at?: string | null;
};

export type DiagnosticIssue = { severity: "warning" | "error"; code: string; purpose?: string };
export type DiagnosticHistoryCategory =
  | "control"
  | "room_assist"
  | "preconditioning"
  | "comfort"
  | "delivery"
  | "availability"
  | "planned_return";
export type DiagnosticHistoryItem = {
  at: string;
  kind: string;
  category: DiagnosticHistoryCategory;
  severity: "info" | "warning" | "error";
  entity_id?: string | null;
  data: Record<string, unknown>;
};
export type UnitDiagnostics = {
  preconditioning_dependency?: PreconditioningDependency | null;
  command_settling?: {
    active?: boolean;
    fields?: string[];
    window_seconds?: number;
    mismatches: Record<string, { expected?: unknown; observed?: unknown }>;
  };
  status: "ok" | "warning" | "error";
  issues: DiagnosticIssue[];
  state: string;
  capabilities: Record<string, unknown>;
  configuration: Record<string, unknown>;
  effective_setup: Record<string, unknown>;
  intent?: (Record<string, unknown> & { planned_return?: PlannedReturnControl | null }) | null;
  last_application?: Record<string, unknown> | null;
  delivery: Record<string, unknown>;
  override?: Record<string, unknown> | null;
  pauses: Record<string, unknown>[];
  room_assist?: Record<string, unknown> | null;
  comfort?: Record<string, unknown> | null;
  preconditioning_learning?: Record<string, unknown> | null;
  sensors: Array<{ purpose: string; entity_id: string; state: string }>;
};
export type DiagnosticsSnapshot = {
  planned_return?: (PlannedReturnStatus & { weekly_enabled?: boolean }) | null;
  generated_at: string;
  history_limit: number;
  history_policy: {
    categories: Partial<Record<DiagnosticHistoryCategory, boolean>>;
    runtime_only: true;
    cleared_on_restart: true;
  };
  overall: {
    status: "ok" | "warning" | "error";
    scheduler_mode: string;
    scheduler_status: string;
    unit_counts: Record<"ok" | "warning" | "error", number>;
    issues: DiagnosticIssue[];
  };
  units: Record<string, UnitDiagnostics>;
  history: DiagnosticHistoryItem[];
};

export type PlannedReturnTarget = { kind: "default" } | { kind: "previous" } | { kind: "mode" | "profile"; id: string };
export type PlannedReturnConfig = {
  enabled: boolean;
  occupancy_entity_ids: string[];
  away_target?: PlannedReturnTarget;
  destination_target?: PlannedReturnTarget;
  away_mode_id?: string | null;
  destination_mode_id?: string | null;
  absence_delay_minutes: number;
  weekly: Record<string, string | null>;
};
export type PlannedReturnPreparationZone = {
  preset_key?: string;
  preset_name?: string;
  target_action?: "set_temperature" | "turn_off" | "set_hvac_mode" | "set_climate_options";
  preconditioning_dependency?: PreconditioningDependency | null;
  entity_id: string;
  profile_id: string | null;
  schedule_source: "profile" | "default" | "paused" | "unavailable";
  preparation: "adaptive" | "arrival_only" | "none";
  state: "configured" | "pending" | "preparing" | "reached" | "suspended" | "unavailable";
  reason: string | null;
  start_at: string | null;
  target?: { temperature?: number; target_temp_low?: number; target_temp_high?: number; hvac_mode?: string } | null;
};
export type PlannedReturnPreparation = {
  context: "configuration" | "arrival";
  return_at: string | null;
  target?: PlannedReturnTarget;
  mode_id: string | null;
  zones: PlannedReturnPreparationZone[];
};
export type PlannedReturnStatus = {
  state: "armed" | "disabled" | "idle" | "confirming_absence" | "away" | "preparing" | "fulfilled" | "cancelled" | "skipped" | "error";
  occupancy: "home" | "away" | "unknown";
  sources: Array<{ entity_id: string; state: "home" | "away" | "unknown" }>;
  origin: "automatic" | "manual" | null;
  can_start: boolean;
  episode_active?: boolean;
  can_cancel?: boolean;
  can_dismiss?: boolean;
  dismissed?: boolean;
  notice?: string | null;
  return_at: string | null;
  absence_confirm_at: string | null;
  awaiting_departure_confirmation?: boolean;
  departure_at?: string | null;
  away_target?: PlannedReturnTarget | null;
  destination_target?: PlannedReturnTarget | null;
  away_mode_id?: string | null;
  destination_mode_id?: string | null;
  preparation?: PlannedReturnPreparation;
  zones: Array<{ entity_id: string; start_at: string; target_when: string; temperature?: number; target_temp_low?: number; target_temp_high?: number; preparing: boolean }>;
  error: string | null;
};

export type ScheduleIssue = ResourceDestination & {
  code: "temperature_out_of_range";
  hvac_mode?: string;
  start: string;
  field: "temperature" | "target_temp_low" | "target_temp_high";
  value: number;
  minimum: number;
  maximum: number;
  unit: string;
  preset_key?: string;
  template_key?: string;
  template_link_mode?: "full" | "hours";
  slot_id?: string;
};

export type ScheduleResponse = {
  schedule_issues?: ScheduleIssue[];
  planned_return?: PlannedReturnConfig;
  planned_return_status?: PlannedReturnStatus;
  resource_diagnostics?: Array<{ source: "default" | "profile"; entity_id: string; profile_key?: string; code: string; message: string }>;
  resolved_block_metadata?: { default: Record<string, Record<string, ResolvedBlockMetadata[]>>; profiles: Record<string, Record<string, Record<string, ResolvedBlockMetadata[]>>> };
  resolved_template_blocks?: Record<string, ScheduleBlock[] | null>;
  resource_usages?: { presets: Record<string, PresetResourceUsage[]>; templates: Record<string, ResourceUsage[]> };
  block_presets?: BlockPreset[];
  configuration_revision?: number;
  preset_usages?: Record<string, PresetResourceUsage[]>;
  template_usages?: Record<string, ResourceUsage[]>;
  resolved_default_schedules?: Record<string, Record<string, ScheduleBlock[]>>;
  resolved_profile_schedules?: Record<string, Record<string, Record<string, ScheduleBlock[]>>>;
  effective_schedules?: Record<string, Record<string, ScheduleBlock[]> | null>;
  profile_id?: string;
  mode_id?: string;
  configured_entities: string[];
  control_units?: string[];
  room_groups?: Record<string, RoomGroup>;
  member_to_unit?: Record<string, string>;
  control_unit_states?: Record<string, HassState>;
  group_delivery_status?: Record<string, Record<string, { status: "success" | "failed"; message?: string }>>;
  temperature_unit: "°C" | "°F";
  home_assistant_temperature_unit: "°C" | "°F";
  temperature_migration: {
    required: boolean;
    reason?: string;
    source_unit?: "°C" | "°F";
    target_unit?: "°C" | "°F";
    temperature_revision?: number;
    last_temperature_migration?: {
      migration_id?: string;
      source_unit?: "°C" | "°F";
      target_unit?: "°C" | "°F";
      temperature_revision?: number;
    } | null;
  };
  operation_recovery?: {
    operation: string;
    phase: string;
    persisted: boolean;
    message: string;
  } | null;
  operation_status?: OperationStatus | null;
  global: {
    mode: string;
    active_profile_ids?: string[];
    paused_started_at?: string | null;
    paused_until?: string | null;
  };
  settings: PanelSettings;
  shared_demand_status?: Record<string, SharedDemandStatus>;
  zones: Record<string, ScheduleZone>;
  external_execution?: ExternalExecutionInfo;
  operational_status: string;
  next_event: ScheduleEvent | null;
  next_events: ScheduleEvent[];
  next_effective_events?: EffectiveNextEvent[];
  active_overrides: Record<string, Record<string, unknown>>;
  room_sensor_assist?: Record<string, RoomSensorAssistStatus>;
  comfort?: Record<string, ComfortAssessment>;
  comfort_settings?: Record<string, ComfortSettings>;
  zone_runtime?: Record<string, ZoneRuntimeStatus>;
  preconditioning_learning?: Record<string, PreconditioningLearningSummary>;
  diagnostics?: DiagnosticsSnapshot;
  templates?: StoredScheduleTemplate[];
  profiles?: ClimateProfile[];
  modes?: VelairMode[];
  active_mode_id?: string | null;
  profile_selection?: { base_profile_ids: string[]; base_mode_id: string | null; zone_profile_overrides: Record<string, string | null> };
  effective_zone_profiles?: Record<string, string | null>;
  effective_profile_ids?: string[];
  versions?: {
    export_format?: string;
    integration?: string;
    model?: number;
    portable_model?: number;
    storage?: number;
  };
};

export type ResolvedBlockMetadata = { start: string; preset_key?: string; template_key?: string; slot_id?: string; adaptations?: Record<string, { requested: unknown; effective: unknown }> };

export type ScheduleUpdateMessage = {
  loaded: boolean;
  schedule?: ScheduleResponse;
  comfort?: ScheduleResponse["comfort"];
  operation_status?: OperationStatus | null;
};

export type PortableSection =
  | "room_groups"
  | "planned_return"
  | "block_presets"
  | "zones"
  | "templates"
  | "settings"
  | "preconditioning_learning"
  | "profiles"
  | "modes";

export type VelairPortablePayload = {
  format?: string;
  model_version?: number;
  temperature_unit?: "°C" | "°F";
  exported_at?: string;
  sections?: Partial<Record<PortableSection, unknown>> & {
    /** Backend-owned dependency of grouped configuration, not a separate UI option. */
    member_comfort?: Record<string, ComfortSettings>;
  };
};

export type EntityDiagnostic = {
  messages: string[];
  status: "ok" | "warning" | "error";
  tooltip: string;
};

export type NormalizedBlocks =
  | {
      ok: true;
      blocks: ScheduleBlock[];
    }
  | {
      ok: false;
      error: string;
    };

export type BlockDraftSource = "schedule" | "template";


export type TemplateApplicationGroup = { entity_id: string; weekdays: string[]; base_weekday?: string; bindings?: Record<string, BlockConfiguration> };
export type TemplateApplicationRequest = {
  template_key: string; source: "default" | "profile"; profile_key?: string;
  day_layout_key: string; mode: "copy" | "hours" | "full";
  groups: TemplateApplicationGroup[]; expected_revision?: number;
};
export type TemplateApplicationIssue = { code: string; message: string; entity_id?: string; weekdays?: string[] };
export type TemplateApplicationPreview = {
  configuration_revision: number; can_apply: boolean;
  groups: Array<TemplateApplicationGroup & {
    requires_base: boolean; alternatives: Array<{ weekday: string; weekdays: string[]; blocks: ScheduleBlock[] }>;
    proposals: Array<{ slot_id: string; start: string; binding?: BlockConfiguration; origin?: string; donor_start?: string; effective_config?: BlockConfiguration }>;
    pending: Array<{ slot_id: string; message: string }>; errors: TemplateApplicationIssue[];
    layout_before?: string; behavior_before?: string;
    replacements: Array<{ weekday: string; mode?: string; template_key?: string }>;
  }>;
  warnings: TemplateApplicationIssue[]; errors: TemplateApplicationIssue[];
};
