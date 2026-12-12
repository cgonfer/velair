import { renderRoomAssistGraph } from "../components/room-assist-graph-element";
import { html, nothing } from "lit";
import "../components/room-sensor-schedule-element";
import "../components/room-assist-explorer-element";
import { brakingStepEquivalent, hasRoomAssistScheduledTarget } from "../domain/room-assist";
import { temperatureMatchesStep } from "../domain/climate";
import { preconditioningSettings } from "../domain/preconditioning";
import { controlUnitState } from "../domain/control-units";
import { equipmentShutdownReasonKey, equipmentShutdownSecondsValid, equipmentShutdownStatusKey } from "../domain/equipment-shutdown";
import { temperatureDeltaMaximum, temperatureDeltaMinimum } from "../domain/temperature-units";
import type { VelairViewHost } from "../host-types";
import type { TranslationKey } from "../translations";
import type { PreconditioningSettings, RoomAssistBrakingLevel, RoomAssistPreviewField, RoomSensorAssistStatus } from "../types";
import { renderInlineHelp } from "./inline-help";
import { renderDocumentationHelp } from "./documentation-links";
import { renderSettingsDisclosure } from "./settings-disclosure";

type SensorsViewHost = VelairViewHost;

export type RoomSensorViewOptions = {
  showAssistSwitch: boolean;
  showDeadband: boolean;
  showDebounce: boolean;
  showLiveStatus: boolean;
  showMaxDelta: boolean;
  showRoomSensor: boolean;
};

const SENSOR_HELP_KEYS: Partial<Record<TranslationKey, TranslationKey>> = {
  roomSensorAssist: "roomSensorAssistHelp",
  roomSensorAssistDeadband: "roomSensorAssistDeadbandHelp",
  roomSensorAssistMaxDelta: "roomSensorAssistMaxDeltaHelp",
  roomSensorAssistDebounce: "roomSensorAssistDebounceHelp",
  roomSensorAssistRequestMargin: "roomSensorAssistRequestMarginHelp",
  roomSensorAssistWithdrawalMargin: "roomSensorAssistWithdrawalMarginHelp",
  roomSensorAssistTargetLimit: "roomSensorAssistTargetLimitHelp",
  roomSensorAssistBraking: "roomSensorAssistBrakingConfigurableHelp",
  equipmentShutdownEnable: "equipmentShutdownHelp",
  equipmentShutdownMinimumOn: "equipmentShutdownMinimumOnHelp",
  equipmentShutdownMinimumOff: "equipmentShutdownMinimumOffHelp",
  roomSensorTemperatureEntity: "roomSensorTemperatureEntityHelp",
};
const SENSOR_PREVIEW_FIELDS: Partial<Record<TranslationKey, RoomAssistPreviewField>> = {
  roomSensorAssistDeadband: "room_sensor_assist_deadband",
  roomSensorAssistBraking: "room_sensor_assist_braking_level",
  roomSensorAssistRequestMargin: "room_sensor_assist_minimum_margin",
  roomSensorAssistWithdrawalMargin: "room_sensor_assist_withdrawal_margin",
  roomSensorAssistMaxDelta: "room_sensor_assist_max_delta",
  roomSensorAssistTargetLimit: "room_sensor_assist_target_limit_enabled",
  roomSensorAssistDebounce: "room_sensor_assist_debounce_seconds",
  equipmentShutdownEnable: "room_sensor_assist_shutdown_enabled",
  equipmentShutdownMinimumOn: "room_sensor_assist_minimum_on_seconds",
  equipmentShutdownMinimumOff: "room_sensor_assist_minimum_off_seconds",
};
const DEFAULT_ROOM_SENSOR_VIEW_OPTIONS: RoomSensorViewOptions = {
  showAssistSwitch: true,
  showDeadband: true,
  showDebounce: true,
  showLiveStatus: true,
  showMaxDelta: true,
  showRoomSensor: true,
};

export function renderSensorsView(
  host: SensorsViewHost,
  zoneIds: string[],
  options: Partial<RoomSensorViewOptions> = {},
) {
  const viewOptions = roomSensorViewOptions(options);
  return html`
    <section class="sensors-view">
      <header class="sensors-intro">
        <ha-icon icon="mdi:home-thermometer-outline"></ha-icon>
        <span>
          <strong>${host._t("roomSensorIntroTitle")}</strong>
          <small>${host._t("roomSensorIntroDetail")}</small>
        </span>
        ${renderDocumentationHelp(host, "roomAssist")}
      </header>
      ${zoneIds.length
        ? zoneIds.map((entityId) => renderSensorZone(host, entityId, viewOptions))
        : html`<span class="empty">${host._t("noManagedEntities")}</span>`}
    </section>
  `;
}

function roomSensorViewOptions(options: Partial<RoomSensorViewOptions>): RoomSensorViewOptions {
  return {
    ...DEFAULT_ROOM_SENSOR_VIEW_OPTIONS,
    ...options,
  };
}

function renderSensorZone(
  host: SensorsViewHost,
  entityId: string,
  options: RoomSensorViewOptions,
) {
  if (host._data?.zones[entityId]?.execution?.type === "external") {
    return html`
      <section class="sensor-zone disabled">
        <header class="sensor-zone-heading">
          <span class="sensor-zone-identity">
            <strong title=${host._friendlyEntityName(entityId)}>${host._friendlyEntityName(entityId)}</strong>
            <span>${entityId}</span>
          </span>
        </header>
        <div class="sensor-zone-content">
          <div class="notice">${host._t("externalActionsInactive")}</div>
        </div>
      </section>
    `;
  }
  const exists = host._entityExists(entityId);
  const settings = preconditioningSettings(
    host._data?.zones[entityId]?.preconditioning,
    host._temperatureUnit(entityId),
  );
  const status = host._data?.room_sensor_assist?.[entityId];
  const expanded = exists && host._expandedPreconditioningZones.has(entityId);
  const contentId = `sensor-zone-content-${entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const toggleLabel = exists
    ? host._t(
        expanded ? "roomSensorCollapseClimate" : "roomSensorExpandClimate",
        { climate: host._friendlyEntityName(entityId) },
      )
    : host._t("roomSensorUnavailable");
  const hasReference = Boolean(settings.room_temperature_entity_id || settings.room_sensor_schedule?.enabled);
  const canEnable = exists && (hasReference || settings.room_sensor_assist_enabled);
  const nativeReference = expanded && status?.room_sensor_schedule?.enabled && status.room_sensor_schedule.effective_source === null;
  const handleToggle = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    host._togglePreconditioningZone(entityId);
  };
  const handleHeadingClick = (event: Event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(".sensor-zone-actions")) {
      return;
    }
    host._togglePreconditioningZone(entityId);
  };

  return html`
    <section class=${`sensor-zone ${settings.room_sensor_assist_enabled ? "enabled" : "disabled"} ${expanded ? "expanded" : "collapsed"}`}>
      <header class="sensor-zone-heading" @click=${handleHeadingClick}>
        <button
          type="button"
          class="sensor-zone-toggle"
          title=${toggleLabel}
          aria-label=${toggleLabel}
          aria-expanded=${String(expanded)}
          aria-controls=${expanded ? contentId : nothing}
          ?disabled=${!exists}
          @click=${handleToggle}
        >
          <ha-icon
            class="sensor-expand-icon"
            icon=${expanded ? "mdi:chevron-down" : "mdi:chevron-right"}
          ></ha-icon>
          <span class="sensor-zone-identity">
            <strong title=${host._friendlyEntityName(entityId)}>
              ${host._friendlyEntityName(entityId)}
            </strong>
            <span>${entityId}</span>
          </span>
        </button>
        ${options.showAssistSwitch
          ? html`
              <div class="sensor-zone-actions" @click=${(event: Event) => event.stopPropagation()}>
                <span
                  class=${canEnable ? "sensor-enable-control" : "sensor-enable-control unavailable"}
                  title=${canEnable ? "" : host._t("roomSensorNotConfigured")}
                >
                  <ha-switch
                    .checked=${settings.room_sensor_assist_enabled}
                    ?disabled=${host._settingsSaving || !canEnable}
                    @change=${(event: Event) =>
                      host._saveZonePreconditioning(entityId, {
                        room_sensor_assist_enabled: Boolean((event.target as HTMLInputElement).checked),
                      })}
                  ></ha-switch>
                </span>
              </div>
            `
          : nothing}
      </header>
      ${exists && expanded
        ? html`
            <div id=${contentId} class="sensor-zone-content">
              ${renderSensorConfiguration(host, entityId, settings, options)}
              ${!options.showRoomSensor && options.showLiveStatus && settings.room_sensor_schedule?.enabled && settings.room_sensor_assist_enabled
                ? html`<velair-room-sensor-schedule .host=${host} .settings=${settings} .runtime=${status}
                    .entityId=${entityId} .disabled=${host._settingsSaving}
                    .language=${host._language?.() ?? ""}
                    .showEditor=${false} .showLiveStatus=${true}></velair-room-sensor-schedule>`
                : nothing}
              ${options.showLiveStatus && hasReference && !settings.room_sensor_assist_enabled
                ? renderSensorInactiveNotice(host, Boolean(settings.room_sensor_schedule?.enabled))
                : nothing}
              ${options.showLiveStatus && nativeReference && settings.room_sensor_assist_enabled && status?.status === "blocked"
                ? renderSensorStatusPill(host, status)
                : nothing}
              ${options.showLiveStatus && hasReference && settings.room_sensor_assist_enabled && !nativeReference
                ? renderSensorRuntime(host, entityId, status, settings, options.showDeadband)
                : nothing}
            </div>
          `
        : nothing}
    </section>
  `;
}

function renderSensorConfiguration(
  host: SensorsViewHost,
  entityId: string,
  settings: PreconditioningSettings,
  options: RoomSensorViewOptions,
) {
  if (!options.showRoomSensor && !options.showDeadband && !options.showMaxDelta && !options.showDebounce) {
    return nothing;
  }

  const unit = host._temperatureUnit(entityId);
  const inactive = !(settings.room_temperature_entity_id || settings.room_sensor_schedule?.enabled)
    || !settings.room_sensor_assist_enabled;
  const fields: RoomAssistPreviewField[] = [];
  if (options.showDeadband) fields.push("room_sensor_assist_deadband", "room_sensor_assist_braking_level");
  if (options.showMaxDelta) fields.push("room_sensor_assist_minimum_margin", "room_sensor_assist_withdrawal_margin", "room_sensor_assist_max_delta", "room_sensor_assist_target_limit_enabled");
  if (options.showDebounce) fields.push("room_sensor_assist_debounce_seconds");
  if (options.showDeadband) fields.push("room_sensor_assist_shutdown_enabled", "room_sensor_assist_minimum_on_seconds", "room_sensor_assist_minimum_off_seconds");
  const amount = (value: number) => host._formatTemperature(value, entityId);
  const number = (label: TranslationKey, field: Parameters<typeof renderSensorNumber>[3], value: number, min: number, max: number, step: number, suffix = unit) =>
    renderSensorNumber(host, entityId, label, field, value, min, max, step, suffix, { inactive });
  const group = (id: string, icon: string, label: TranslationKey, body: ReturnType<typeof html>, open: boolean, summary: ReturnType<typeof html>) =>
    renderSettingsDisclosure(`room-assist-${entityId}-${id}`, icon, host._t(label), body, open, summary);

  return html`
    <section class="sensor-config-section">
      ${!options.showRoomSensor ? html`<h3><ha-icon icon="mdi:tune-variant"></ha-icon>${renderSensorLabel(host, "roomSensorAssist")}</h3>` : nothing}
      <div class="sensor-config-rows">
        ${options.showRoomSensor
          ? html`<velair-room-sensor-schedule class="sensor-reference-control"
              .host=${host} .settings=${settings} .runtime=${host._data?.room_sensor_assist?.[entityId]}
              .entityId=${entityId} .disabled=${host._settingsSaving}
              .language=${host._language?.() ?? ""} .showLiveStatus=${options.showLiveStatus}
            ></velair-room-sensor-schedule>`
          : nothing}
        ${options.showDeadband || options.showMaxDelta || options.showDebounce ? html`
        <section class="sensor-assist-settings" aria-label=${host._t("roomSensorAssistSettings")}>
          <div class="sensor-assist-settings-heading">
            <h4>${host._t("roomSensorAssistSettings")}</h4>
            <velair-room-assist-explorer .host=${host} .entityId=${entityId}
              .data=${host._data} .hass=${host.hass} .availableFields=${fields}></velair-room-assist-explorer>
          </div>
          ${options.showDeadband ? group("timing", "mdi:thermometer-lines", "roomAssistGroupTiming", html`
            ${number("roomSensorAssistDeadband", "room_sensor_assist_deadband", settings.room_sensor_assist_deadband,
              0, temperatureDeltaMaximum(unit, 5), .1)}
            ${renderBrakingConfiguration(host, entityId, settings)}`, false,
            html`±${amount(settings.room_sensor_assist_deadband)} · ${host._t(settings.room_sensor_assist_braking_level === "high" ? "roomSensorAssistBrakingHigh" : settings.room_sensor_assist_braking_level === "moderate" ? "roomSensorAssistBrakingModerate" : "roomSensorAssistBrakingDefault")}`) : nothing}
          ${options.showDeadband ? group("shutdown", "mdi:power", "equipmentShutdown", html`
            ${renderEquipmentShutdownConfiguration(host, entityId, settings, inactive)}
            <div class="sensor-number-fields">
              ${number("equipmentShutdownMinimumOn", "room_sensor_assist_minimum_on_seconds", settings.room_sensor_assist_minimum_on_seconds ?? 0, 0, 86400, 1, host._t("secondsShort"))}
              ${number("equipmentShutdownMinimumOff", "room_sensor_assist_minimum_off_seconds", settings.room_sensor_assist_minimum_off_seconds ?? 0, 0, 86400, 1, host._t("secondsShort"))}
            </div>`, false,
            html`${host._t(settings.room_sensor_assist_shutdown_enabled ? "enabled" : "roomSensorStatusDisabled")}`) : nothing}
          ${options.showMaxDelta ? group("equipment", "mdi:tune", "roomAssistGroupEquipment", html`
            <div class="sensor-number-fields">
              ${number("roomSensorAssistRequestMargin", "room_sensor_assist_minimum_margin", settings.room_sensor_assist_minimum_margin ?? 0,
                0, maxAssistDeltaForUnit(unit), host._temperatureStep?.(undefined, entityId) ?? 1)}
              ${number("roomSensorAssistWithdrawalMargin", "room_sensor_assist_withdrawal_margin", settings.room_sensor_assist_withdrawal_margin ?? settings.room_sensor_assist_minimum_margin ?? 0,
                0, maxAssistDeltaForUnit(unit), host._temperatureStep?.(undefined, entityId) ?? 1)}
              ${number("roomSensorAssistMaxDelta", "room_sensor_assist_max_delta", settings.room_sensor_assist_max_delta,
                minAssistDeltaForUnit(unit), maxAssistDeltaForUnit(unit), minAssistDeltaForUnit(unit))}
            </div>`, false, html`
              ${host._t("roomSensorAssistMarginRequest")} ${amount(settings.room_sensor_assist_minimum_margin ?? 0)} ·
              ${host._t("roomSensorAssistMarginWithdrawal")} ${settings.room_sensor_assist_withdrawal_margin == null ? host._t("roomSensorAssistWithdrawalInheritedState") : amount(settings.room_sensor_assist_withdrawal_margin)} ·
              ${host._t("roomSensorAssistMaxDelta")} ${amount(settings.room_sensor_assist_max_delta)}`) : nothing}
          ${options.showMaxDelta || options.showDebounce ? group("protection", "mdi:shield-outline", "roomAssistGroupProtection", html`
            ${options.showMaxDelta ? renderTargetLimitConfiguration(host, entityId, settings) : nothing}
            ${options.showDebounce ? number("roomSensorAssistDebounce", "room_sensor_assist_debounce_seconds", settings.room_sensor_assist_debounce_seconds,
              0, 300, 1, host._t("secondsShort")) : nothing}`, false, html`
              ${options.showMaxDelta ? html`${host._t("roomSensorAssistTargetLimitShort")}: ${host._t(settings.room_sensor_assist_target_limit_enabled ? "enabled" : "roomSensorStatusDisabled")}` : nothing}
              ${options.showMaxDelta && options.showDebounce ? " · " : nothing}
              ${options.showDebounce ? html`${host._t("roomSensorAssistDebounce")} ${settings.room_sensor_assist_debounce_seconds} ${host._t("secondsShort")}` : nothing}`) : nothing}
        </section>` : nothing}
      </div>
    </section>
  `;
}

function renderEquipmentShutdownConfiguration(host: SensorsViewHost, entityId: string, settings: PreconditioningSettings, inactive: boolean) {
  const inputId = `room-sensor-${entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}-shutdown`;
  const runtime = host._data?.room_sensor_assist?.[entityId]?.equipment_shutdown;
  const supportsOff = controlUnitState(host._data, host.hass, entityId)?.attributes?.hvac_modes?.includes("off") === true;
  const enabled = Boolean(settings.room_sensor_assist_shutdown_enabled);
  const requiresBand = settings.room_sensor_assist_deadband <= 0;
  const disabled = host._settingsSaving || inactive || (!enabled && (requiresBand || !supportsOff));
  return html`<div class="sensor-config-row sensor-switch-row">
    <div class="sensor-field-copy">
      ${renderSensorLabel(host, "equipmentShutdownEnable", { inputId, helpId: `${inputId}-help`, entityId })}
      <small class="sensor-field-description" id=${`${inputId}-description`}>
        ${host._t("equipmentShutdownDescription")}
        ${requiresBand ? html`<span>${host._t("equipmentShutdownRequiresBand")}</span>`
          : !supportsOff ? html`<span>${host._t("equipmentShutdownUnsupportedOff")}</span>`
          : enabled && runtime && !runtime.applicable ? html`<span>${host._t(equipmentShutdownReasonKey(runtime.reason))}</span>` : nothing}
        ${enabled && runtime?.applicable ? html`<span role="status">${host._t(equipmentShutdownStatusKey(runtime))}</span>` : nothing}
      </small>
    </div>
    <ha-switch id=${inputId} aria-label=${host._t("equipmentShutdownEnable")}
      aria-describedby=${`${inputId}-description`} .checked=${enabled} .disabled=${disabled}
      @change=${(event: Event) => {
        if (disabled) return;
        void host._saveZonePreconditioning(entityId, { room_sensor_assist_shutdown_enabled: Boolean((event.target as HTMLInputElement).checked) });
      }}></ha-switch>
  </div>`;
}

function renderTargetLimitConfiguration(host: SensorsViewHost, entityId: string, settings: PreconditioningSettings) {
  const inputId = `room-sensor-${entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}-target-limit`;
  const limit = host._data?.room_sensor_assist?.[entityId]?.target_limit;
  return html`<div class="sensor-config-row sensor-switch-row">
    <div class="sensor-field-copy">
      ${renderSensorLabel(host, "roomSensorAssistTargetLimit", { inputId, helpId: `${inputId}-help`, entityId })}
      <small class="sensor-field-description" id=${`${inputId}-description`}>
        ${host._t("roomSensorAssistTargetLimitDescription")}
        ${settings.room_sensor_assist_target_limit_enabled && !limit?.applicable
          ? html`<span>${host._t(limit?.reason === "unsupported_mode" ? "roomSensorAssistTargetLimitUnsupported" : "roomSensorAssistTargetLimitInactive")}</span>` : nothing}
      </small>
    </div>
    <ha-switch id=${inputId} aria-label=${host._t("roomSensorAssistTargetLimit")}
      aria-describedby=${`${inputId}-description`}
      .checked=${settings.room_sensor_assist_target_limit_enabled ?? false}
      ?disabled=${host._settingsSaving}
      @change=${(event: Event) => {
        if (host._settingsSaving) return;
        void host._saveZonePreconditioning(entityId, {
          room_sensor_assist_target_limit_enabled: Boolean((event.target as HTMLInputElement).checked),
        });
      }}></ha-switch>
  </div>`;
}

function renderBrakingConfiguration(host: SensorsViewHost, entityId: string, settings: PreconditioningSettings) {
  const level = settings.room_sensor_assist_braking_level ?? "default";
  const inactive = !(settings.room_temperature_entity_id || settings.room_sensor_schedule?.enabled)
    || !settings.room_sensor_assist_enabled;
  const disabled = host._settingsSaving || inactive;
  const inputId = `room-sensor-${entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}-braking`;
  const braking = host._data?.room_sensor_assist?.[entityId]?.braking;
  const highSteps = settings.room_sensor_assist_high_braking_steps ?? 2;
  const step = host._entityTemperatureStep(entityId);
  const equivalent = brakingStepEquivalent(highSteps, step, host._temperatureUnit(entityId));
  return html`
    <div class=${`sensor-config-row sensor-braking-row ${inactive ? "inactive" : ""}`}>
      <div class="sensor-field-copy">
        ${renderSensorLabel(host, "roomSensorAssistBraking", { inputId, entityId })}
        <small class="sensor-field-description" id=${`${inputId}-description`}>
          ${host._t("roomSensorAssistBrakingDescription")}
          ${level === "high" ? html`<span class="sensor-braking-depth">${equivalent !== undefined
            ? host._t("roomSensorAssistHighBrakingDepth", { steps: highSteps, value: equivalent })
            : host._t("roomSensorAssistHighBrakingSteps", { steps: highSteps })}</span>` : nothing}
          ${settings.room_sensor_assist_deadband <= 0
            ? html`<span class="sensor-braking-requirement">${host._t("roomSensorAssistBrakingRequiresBand")}</span>` : nothing}
          ${braking?.reason && braking.configured_level !== "default"
            ? html`<span class="sensor-braking-inactive">${brakingInactiveText(host, braking.reason)}</span>` : nothing}
        </small>
      </div>
      <span class="select-wrap sensor-braking-control">
      <select id=${inputId} class="sensor-braking-select" .value=${level}
        aria-describedby=${`${inputId}-description`} ?disabled=${disabled}
        @change=${(event: Event) => {
          const input = event.currentTarget as HTMLSelectElement;
          const next = input.value;
          // Keep the committed value visible until the existing save flow returns new data.
          input.value = level;
          if (disabled || !["default", "moderate", "high"].includes(next)
            || (next !== "default" && settings.room_sensor_assist_deadband <= 0)) return;
          void host._saveZonePreconditioning(entityId, {
            room_sensor_assist_braking_level: next as RoomAssistBrakingLevel,
          });
        }}>
        <option value="default">${host._t("roomSensorAssistBrakingDefault")}</option>
        <option value="moderate" ?disabled=${settings.room_sensor_assist_deadband <= 0}>${host._t("roomSensorAssistBrakingModerate")}</option>
        <option value="high" ?disabled=${settings.room_sensor_assist_deadband <= 0}>${host._t("roomSensorAssistBrakingHigh")}</option>
      </select>
      </span>
    </div>`;
}

function brakingInactiveText(host: SensorsViewHost, reason: string): string {
  if (reason === "zero_deadband") return host._t("roomSensorAssistBrakingRequiresBand");
  if (reason === "unsupported_mode") return host._t("roomSensorAssistBrakingUnsupported");
  if (reason === "native_reference") return host._t("roomSensorAssistBrakingNative");
  return host._t("roomSensorAssistBrakingInactive");
}

function renderSensorInactiveNotice(host: SensorsViewHost, scheduled = false) {
  return html`
    <section class="sensor-runtime-section sensor-inactive-section">
      <h3>
        <ha-icon icon="mdi:power-standby"></ha-icon>
        ${host._t("roomSensorStatusDisabled")}
      </h3>
      <p>${host._t(scheduled ? "roomSensorScheduleAssistDisabled" : "roomSensorAssistDisabledDetail")}</p>
    </section>
  `;
}

function renderSensorRuntime(
  host: SensorsViewHost,
  entityId: string,
  status?: RoomSensorAssistStatus,
  settings?: PreconditioningSettings,
  showDeadband = true,
) {
  if (!status) {
    return nothing;
  }

  const hasActiveBlock = hasRoomAssistScheduledTarget(status) && Boolean(status.start);

  return html`
    <section class="sensor-runtime-section">
      <h3 class="sensor-runtime-heading">
        <span class="sensor-section-title">
          <ha-icon icon="mdi:pulse"></ha-icon>
          ${host._t("roomSensorLiveStatus")}
        </span>
        ${renderSensorStatusPill(host, status)}
      </h3>
      <div class="sensor-status-card">
        ${status.reason === "unsupported_range_mode" || status.reason === "range_reference_not_configured"
          ? html`<p role="status">${host._t(status.reason === "range_reference_not_configured" ? "rangeReferenceNotConfigured" : "unsupportedRangeThermalMode")}</p>`
          : hasActiveBlock
            ? renderRoomAssistGraph(host, entityId, status, settings, showDeadband)
            : renderSensorIdleState(host)}
      </div>
    </section>
  `;
}

/** Reuse the exact Room Assist temperature graphic outside the Sensors view. */
export function renderRoomAssistTemperatureScale(
  host: SensorsViewHost,
  entityId: string,
  status?: RoomSensorAssistStatus,
  settings?: PreconditioningSettings,
) {
  if (!status || status.reason === "native_reference" || (status.reason === "unsupported_range_mode" || status.reason === "range_reference_not_configured") || !hasRoomAssistScheduledTarget(status) || !status.start) {
    return nothing;
  }
  return renderRoomAssistGraph(host, entityId, status, settings);
}

function renderSensorStatusPill(
  host: SensorsViewHost,
  status?: RoomSensorAssistStatus,
) {
  const state = status?.status ?? "not_configured";
  return html`
    <span class=${`sensor-status-pill ${state}`}>
      ${host._t(roomSensorStatusLabelKey(state))}
    </span>
  `;
}

function renderSensorIdleState(host: SensorsViewHost) {
  return html`
    <div class="sensor-idle-state">
      <ha-icon icon="mdi:clock-outline"></ha-icon>
      <span>${host._t("roomSensorNoActiveBlockDetail")}</span>
    </div>
  `;
}

function renderSensorLabel(
  host: SensorsViewHost,
  labelKey: TranslationKey,
  options: { helpId?: string; inputId?: string; showHelp?: boolean; entityId?: string } = {},
) {
  const helpKey = SENSOR_HELP_KEYS[labelKey];
  const help = helpKey ? host._t(helpKey) : "";
  const field = SENSOR_PREVIEW_FIELDS[labelKey];

  return html`
    <span class="label sensor-config-label">
      ${options.inputId
        ? html`<label for=${options.inputId}>${host._t(labelKey)}</label>`
        : html`<span>${host._t(labelKey)}</span>`}
      ${field && options.entityId && helpKey && options.showHelp !== false
        ? renderDocumentationHelp(host, field === "room_sensor_assist_minimum_margin" ? "roomAssistMinimumMargin" : "roomAssist", {
          title: labelKey, summary: helpKey,
          action: html`<button type="button" class="sensor-explore-action" @click=${(event: Event) => openSensorExample(event, options.entityId!, field)}>
            <ha-icon icon="mdi:play-circle-outline" aria-hidden="true"></ha-icon>${host._t("roomAssistPreviewSeeEffect")}
          </button>`,
        })
        : labelKey === "roomSensorAssistMinimumMargin" || labelKey === "roomSensorAssistRequestMargin"
        ? renderDocumentationHelp(host, "roomAssistMinimumMargin")
        : helpKey && options.showHelp !== false
        ? renderInlineHelp(options.helpId ?? `sensor-${labelKey}-help`, help, help)
        : nothing}
    </span>
  `;
}

function openSensorExample(event: Event, entityId: string, field: RoomAssistPreviewField) {
  event.stopPropagation();
  const button = event.currentTarget as HTMLElement;
  const root = button.getRootNode() as ParentNode;
  const explorer = [...root.querySelectorAll<HTMLElement & { entityId: string; open(field: RoomAssistPreviewField): void }>("velair-room-assist-explorer")]
    .find((element) => element.entityId === entityId);
  if (!explorer) return;
  const dialog = button.closest<HTMLDialogElement>("dialog");
  if (dialog?.open) {
    dialog.addEventListener("close", () => explorer.open(field), { once: true });
    dialog.close();
  } else explorer.open(field);
}

function renderSensorNumber(
  host: SensorsViewHost,
  entityId: string,
  labelKey: TranslationKey,
  field: "room_sensor_assist_debounce_seconds" | "room_sensor_assist_deadband" | "room_sensor_assist_max_delta" | "room_sensor_assist_minimum_margin" | "room_sensor_assist_withdrawal_margin" | "room_sensor_assist_minimum_on_seconds" | "room_sensor_assist_minimum_off_seconds",
  value: number,
  min: number,
  max: number,
  step: number,
  unit: string,
  options: { inactive?: boolean } = {},
) {
  const disabled = host._settingsSaving || Boolean(options.inactive);
  const brakingRequiresBand = field === "room_sensor_assist_deadband"
    && ((preconditioningSettings(host._data?.zones[entityId]?.preconditioning).room_sensor_assist_braking_level ?? "default") !== "default"
      || preconditioningSettings(host._data?.zones[entityId]?.preconditioning).room_sensor_assist_shutdown_enabled === true);
  const safeEntityId = entityId.replace(/[^a-zA-Z0-9_-]/g, "-");
  const inputId = `room-sensor-${safeEntityId}-${field}`;
  const errorId = `${inputId}-error`;
  const marginField = field === "room_sensor_assist_minimum_margin" || field === "room_sensor_assist_max_delta" || field === "room_sensor_assist_withdrawal_margin";
  const shutdownTime = field === "room_sensor_assist_minimum_on_seconds" || field === "room_sensor_assist_minimum_off_seconds";
  const settings = preconditioningSettings(host._data?.zones[entityId]?.preconditioning, unit);
  const withdrawalInherited = settings.room_sensor_assist_withdrawal_margin == null;
  const descriptionKey = field === "room_sensor_assist_deadband" ? "roomSensorAssistDeadbandDescription"
    : field === "room_sensor_assist_max_delta" ? "roomSensorAssistMaxDeltaDescription"
    : field === "room_sensor_assist_minimum_margin" ? "roomSensorAssistRequestMarginDescription"
    : field === "room_sensor_assist_withdrawal_margin" ? withdrawalInherited ? "roomSensorAssistWithdrawalInherited" : "roomSensorAssistWithdrawalMarginDescription"
    : field === "room_sensor_assist_minimum_on_seconds" ? "equipmentShutdownMinimumOnDescription"
    : field === "room_sensor_assist_minimum_off_seconds" ? "equipmentShutdownMinimumOffDescription"
    : "roomSensorAssistDebounceDescription";
  const description = host._t(descriptionKey);
  const [beforeSupply, afterSupply] = description.split("{supplyControl}");
  return html`
    <div class=${`sensor-config-row ${options.inactive ? "inactive" : ""}`}>
      <div class="sensor-field-copy">
        ${renderSensorLabel(host, labelKey, {
          helpId: `${inputId}-help`,
          inputId,
          entityId,
        })}
        <div class="sensor-field-description">
          <span id=${`${inputId}-description`}>${afterSupply === undefined ? description
            : html`${beforeSupply}${renderDocumentationHelp(host, "sharedSupplyEquipmentShutdown", { inline: true })}${afterSupply}`}</span>
          ${field === "room_sensor_assist_withdrawal_margin" && !withdrawalInherited ? html`
            <button type="button" class="sensor-margin-reset" ?disabled=${disabled}
              @click=${() => { if (!disabled) void host._saveZonePreconditioning(entityId, { room_sensor_assist_withdrawal_margin: null }); }}>
              ${host._t("roomSensorAssistWithdrawalReset")}
            </button>` : nothing}
          ${marginField || shutdownTime ? html`<span class="sensor-field-error" id=${errorId} role="alert" hidden></span>` : nothing}
        </div>
      </div>
      <span class="sensor-number-input">
        <input
          id=${inputId}
          aria-describedby=${`${inputId}-description${marginField || shutdownTime ? ` ${errorId}` : ""}`}
          type="number"
          min=${String(brakingRequiresBand ? Math.max(min, step) : min)}
          max=${String(max)}
          step=${String(step)}
          .value=${String(value)}
          ?disabled=${disabled}
          @input=${(event: Event) => {
            if (!marginField && !shutdownTime) return;
            const input = event.currentTarget as HTMLInputElement;
            input.setCustomValidity("");
            input.removeAttribute("aria-invalid");
            const error = input.closest(".sensor-config-row")?.querySelector<HTMLElement>(".sensor-field-error");
            if (error) { error.textContent = ""; error.hidden = true; }
          }}
          @change=${(event: Event) => {
            if (disabled) {
              return;
            }
            const inputValue = (event.currentTarget as HTMLInputElement).value.trim();
            const rawValue = Number(inputValue);
            if (shutdownTime) {
              const input = event.currentTarget as HTMLInputElement;
              const message = inputValue === "" || !equipmentShutdownSecondsValid(rawValue) ? host._t("equipmentShutdownTimeValidation") : "";
              const error = input.closest(".sensor-config-row")?.querySelector<HTMLElement>(".sensor-field-error");
              input.setCustomValidity(message);
              if (message) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
              if (error) { error.textContent = message; error.hidden = !message; }
              if (!message) void host._saveZonePreconditioning(entityId, { [field]: rawValue });
              return;
            }
            if (marginField) {
              const input = event.currentTarget as HTMLInputElement;
              const settings = preconditioningSettings(host._data?.zones[entityId]?.preconditioning, unit);
              const margin = field === "room_sensor_assist_minimum_margin" ? rawValue : settings.room_sensor_assist_minimum_margin ?? 0;
              const withdrawal = field === "room_sensor_assist_withdrawal_margin" ? rawValue : settings.room_sensor_assist_withdrawal_margin ?? margin;
              const maximum = field === "room_sensor_assist_max_delta" ? rawValue : settings.room_sensor_assist_max_delta;
              const invalid = inputValue === "" || !Number.isFinite(rawValue) || rawValue < min || rawValue > max;
              const message = invalid
                ? host._t("roomSensorAssistMarginValueValidation", { minimum: min, maximum: max })
                : Math.max(margin, withdrawal) > maximum ? host._t("roomSensorAssistMinimumMarginValidation") : "";
              const error = input.closest(".sensor-config-row")?.querySelector<HTMLElement>(".sensor-field-error");
              input.setCustomValidity(message);
              if (message) input.setAttribute("aria-invalid", "true");
              else input.removeAttribute("aria-invalid");
              if (error) { error.textContent = message; error.hidden = !message; }
              if (message) return;
              host._saveZonePreconditioning(entityId, { [field]: rawValue });
              return;
            }
            if (field === "room_sensor_assist_deadband") {
              if (
                inputValue === ""
                || !Number.isFinite(rawValue)
                || rawValue < min
                || (brakingRequiresBand && rawValue <= 0)
                || rawValue > max
                || !temperatureMatchesStep(rawValue, min, step, 0.000001)
              ) {
                (event.currentTarget as HTMLInputElement).value = String(value);
                return;
              }
              host._saveZonePreconditioning(entityId, { [field]: rawValue });
              return;
            }
            const boundedValue = Math.min(
              max,
              Math.max(min, Number.isFinite(rawValue) ? rawValue : value),
            );
            host._saveZonePreconditioning(entityId, {
              [field]: boundedValue,
            });
          }}
        />
        <span>${unit}</span>
      </span>
    </div>
  `;
}

function maxAssistDeltaForUnit(unit: string): number {
  return temperatureDeltaMaximum(unit, 10);
}

function minAssistDeltaForUnit(unit: string): number {
  void unit;
  return 0.1;
}

function roomSensorStatusLabelKey(
  status: RoomSensorAssistStatus["status"],
): TranslationKey {
  const keys: Record<RoomSensorAssistStatus["status"], TranslationKey> = {
    assisting: "roomSensorStatusAssisting",
    blocked: "roomSensorStatusBlocked",
    disabled: "roomSensorStatusDisabled",
    holding: "roomSensorStatusHolding",
    idle: "roomSensorStatusIdle",
    not_configured: "roomSensorStatusNotConfigured",
    ready: "roomSensorStatusReady",
    unavailable: "roomSensorStatusUnavailable",
  };
  return keys[status];
}
