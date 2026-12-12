import type { PortableSection, VelairCardView, VelairPanelView } from "./types";

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

export const HVAC_MODES = ["heat", "cool", "heat_cool", "auto", "dry", "fan_only", "off"];
export const ACTION_SET_TEMPERATURE = "set_temperature";
export const ACTION_SET_HVAC_MODE = "set_hvac_mode";
export const ACTION_SET_CLIMATE_OPTIONS = "set_climate_options";
export const ACTION_TURN_OFF = "turn_off";
export const DOMAIN = "velair";
export const NOTICE_AUTO_DISMISS_MS = 5_000;
export const OPERATION_SUCCESS_VISIBLE_MS = 5_000;
export const INITIAL_LOADING_DELAY_MS = 300;
export const VELAIR_LOADING_ICON_URL = "/velair_frontend/velair-icon.png";
export const PROFILE_DESCRIPTION_MAX_LENGTH = 500;
export const MODE_NAME_MAX_LENGTH = 255;
export const DEFAULT_EXTERNAL_CHANGE_DURATION_MINUTES = 120;
export const DEFAULT_TARGET_TEMP_STEP = 1;
export const EVERYDAY_CLIMATE_PAUSE_ID = "velair.card.everyday";
export const PANEL_VIEWS: VelairPanelView[] = [
  "overview",
  "schedules",
  "modes",
  "templates",
  "room-groups",
  "supply-control",
  "sensors",
  "comfort",
  "preconditioning",
  "planned-return",
  "diagnostics",
  "settings",
];
export const LOVELACE_CARD_VIEWS: VelairCardView[] = [
  "climate",
  "climate-everyday",
  "overview-status",
  "overview-boosts",
  "overview-events",
  "overview-timeline",
  "overview-zones",
  "active-setup",
  "schedules",
  "supply-live",
  "sensors",
  "comfort",
  "preconditioning",
  "planned-return",
];
export const PORTABLE_FORMAT = "velair_portable_data";
export const PORTABLE_MODEL_VERSION = 33;
export const PORTABLE_SECTIONS: PortableSection[] = [
  "room_groups",
  "planned_return",
  "zones",
  "templates",
  "block_presets",
  "settings",
  "preconditioning_learning",
  "profiles",
  "modes",
];
