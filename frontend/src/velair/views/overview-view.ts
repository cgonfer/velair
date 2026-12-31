import { presetActionLabel, renderPresetReference, type PresetIdentity } from "./preset-reference";
import { renderPreconditioningOffset } from "./preconditioning-offset";
import { controlUnitId, controlUnitZone, controlUnitNameContext, controlUnitState } from "../domain/control-units";
import { overviewEquipmentIndicator } from "../domain/overview-equipment";
import { activePauseBehaviorKey, pauseBehaviorKey } from "../domain/overrides";
import { renderEntityNameContext } from "./entity-name";
import { climateRequiresRangeTarget } from "../domain/climate";
import { dateLocale } from "../domain/formatters";
import { renderOverviewTimelineGraphic, overviewTimelineGraphicClasses } from "./timeline-block-graphic";
import { dependencyReasonDetailKeys, dependencyReasonKeys, renderPreconditioningDependency } from "./preconditioning-dependency";
import { html, nothing } from "lit";
import { ACTION_SET_CLIMATE_OPTIONS, ACTION_SET_HVAC_MODE, ACTION_TURN_OFF } from "../constants";
import { everydayScheduleSpans, everydayTimelineSetpoint, everydayTimelineSetpointColor } from "../domain/everyday-timeline";
import { blockPresetColors, presetKeysByStart } from "../domain/preset-colors";
import {
  activePauseOverrideForEntity,
  activeOverrideEntityIds,
  activeOverrideForEntity,
  asOverviewDataHost,
  boostDetailText,
  climateHvacAction,
  climateMode,
  currentTemperature,
  overviewEffectiveNextEvents,
  pauseDetailText,
  todayWeekday,
  type ClimateHvacAction,
} from "../controllers/overview-data";
import {
  timelineBlocksFromScheduleBlocks,
  timelineBoostBlockFromOverride,
  timelineCarryOverFromWeeklySchedule,
  timelineModeClass,
  timelineNowMarker,
  timelinePauseBlockFromOverride,
  type ReadonlyTimelineBlock,
  type TimelineBoostBlock,
  type TimelineCarryOverBlock,
  type TimelinePauseBlock,
} from "../domain/timeline";
import {
  activeClimateProfileZoneEffect,
  climateProfileAccentColor,
  effectiveClimateSchedule,
} from "../domain/climate-profiles";
import { scheduledEventAt } from "../domain/schedule-events";
import {
  appliedAssistOffset,
  appliedAssistRange,
  roomAssistRangeShift,
  scheduledAssistRange,
} from "../domain/room-assist";
import { renderInlineHelp } from "./inline-help";
import { zonePauses } from "../controllers/overview-pause-removal";
import { pauseAction, renderPauseAction, renderPauseDialog } from "./overview-pauses";
import { renderPlannedReturnOverview, renderPlannedReturnZoneSignal } from "./planned-return-visibility";
import { plannedReturnSetupName } from "./planned-return-visibility";
import { plannedReturnPreparationReasons } from "./planned-return-preparation-view";
import type { VelairViewHost } from "../host-types";
import type {
  ComfortAssessment, EffectiveNextEvent, EverydayTimelineLabels, EverydayTimelineTemperatureColors, ExternalExecutionInfo,
  RoomSensorAssistStatus, ScheduleBlock, ScheduleEvent, ScheduleZone, ZoneRuntimeStatus,
} from "../types";

type OverviewViewHost = VelairViewHost;
type OverviewSchedulerState = "running" | "paused" | "stopped";

function overviewSchedulerState(host: OverviewViewHost): { detail: string; icon: string; label: string; state: OverviewSchedulerState } {
  const pauseExpiresAt = host._pauseExpirationMs();
  if (pauseExpiresAt && pauseExpiresAt > Date.now()) {
    return {
      detail: host._t("overviewStatusPausedDetail"),
      icon: "mdi:pause-circle",
      label: host._t("overviewStatusPaused"),
      state: "paused",
    };
  }

  if (host._data?.global.mode === "paused" || host._data?.operational_status === "paused") {
    return {
      detail: host._t("overviewStatusStoppedDetail"),
      icon: "mdi:stop-circle",
      label: host._t("overviewStatusStopped"),
      state: "stopped",
    };
  }

  return {
    detail: host._t("overviewStatusRunningDetail"),
    icon: "mdi:play-circle",
    label: host._t("overviewStatusRunning"),
    state: "running",
  };
}

export function renderSchedulerSummary(host: OverviewViewHost) {
  if (!host._data) {
    return nothing;
  }

  return html`
    <section class="summary">
      <div>
        <span class="label">${host._t("mode")}</span>
        <strong>${host._schedulerModeLabel(host._data.global.mode)}</strong>
      </div>
      <div class=${host._pauseExpirationMs() ? "summary-status paused" : "summary-status"}>
        <div class="summary-status-header">
          <div>
            <span class="label">${host._t("status")}</span>
            <strong>${host._schedulerStatusLabel(host._data.operational_status)}</strong>
          </div>
          ${renderSchedulerControls(host)}
        </div>
        ${renderPauseProgress(host)}
      </div>
      <div class="summary-events">
        <div class="summary-status-header">
          <div>
            <span class="label">${host._t("nextEvents")}</span>
            <strong>${overviewEffectiveNextEvents(asOverviewDataHost(host)).length}</strong>
          </div>
          <button
            class="summary-icon-button"
            type="button"
            title=${host._t("nextEvents")}
            aria-label=${host._t("nextEvents")}
            @click=${host._toggleNextEvents}
          >
            <ha-icon icon=${host._nextEventsOpen ? "mdi:chevron-up" : "mdi:chevron-down"}></ha-icon>
          </button>
        </div>
      </div>
    </section>
  `;
}

export function renderOverviewSummary(host: OverviewViewHost, zoneIds: string[]) {
  if (!host._data) {
    return nothing;
  }

  const schedulerState = overviewSchedulerState(host);
  const externalCount = zoneIds.filter(
    (entityId) => controlUnitZone(host._data, entityId)?.execution?.type === "external",
  ).length;
  return html`
    <section class="overview-summary">
      ${renderPlannedReturnOverview(host)}
      <div class=${`overview-status-card status-${schedulerState.state}`}>
        <div class="overview-status-heading">
          <div class="overview-scheduler-state">
            <span class="label">${host._t("status")}</span>
            <span class=${`overview-state-value ${schedulerState.state}`}>
              <ha-icon icon=${schedulerState.icon}></ha-icon>
              <strong>${schedulerState.label}</strong>
            </span>
          </div>
          ${renderOverviewSchedulerControls(host)}
          <span class="overview-scheduler-detail">${schedulerState.detail}</span>
        </div>
        ${renderPauseProgress(host)}
        ${externalCount ? html`
          <div class="notice external-execution-notice overview-external-summary" role="status">
            <ha-icon icon="mdi:information-outline"></ha-icon>
            <span>${host._t("overviewExternalZonesUnaffected", { count: externalCount })}</span>
          </div>
        ` : nothing}
      </div>
    </section>
  `;
}

export function renderOverviewActiveBoosts(host: OverviewViewHost, zoneIds?: string[]) {
  if (!host._data) {
    return nothing;
  }

  const overviewHost = asOverviewDataHost(host);
  const visibleEntities = zoneIds ? new Set(zoneIds) : undefined;
  const activeBoosts = activeOverrideEntityIds(overviewHost).filter(
    (entityId: string) => (!visibleEntities || visibleEntities.has(entityId))
      && controlUnitZone(host._data, entityId)?.execution?.type !== "external",
  );
  return html`
    <section class="overview-boost-panel">
      ${activeBoosts.length
        ? html`
            ${renderOverviewSectionHeading(host._t("activeBoosts"), "mdi:lightning-bolt")}
            <div class="event-list overview-boost-list">
              ${activeBoosts.map((entityId: string) => {
                const override = activeOverrideForEntity(overviewHost, entityId, controlUnitZone(host._data, entityId));
                return html`
                  <div class="event">
                    <div>
                      <strong class="overview-climate-name">${host._friendlyEntityName(entityId)}</strong>${renderEntityNameContext(host._data, host.hass, entityId)}
                    </div>
                    ${override ? renderBoostEventDetails(host, entityId, override) : html`<span>${host._t("boostActive")}</span>`}
                  </div>
                `;
              })}
            </div>
          `
        : renderOverviewEmptyState(
            host._t("activeBoosts"),
            "mdi:lightning-bolt",
            host._t("noActiveBoosts"),
          )}
    </section>
  `;
}

export function renderBoostEventDetails(
  host: OverviewViewHost,
  entityId: string,
  override: Record<string, unknown>,
) {
  const temperature = Number(override.temperature);
  const low = Number(override.target_temp_low);
  const high = Number(override.target_temp_high);
  const untilMs = typeof override.until === "string" ? new Date(override.until).getTime() : undefined;
  const hvacMode = typeof override.hvac_mode === "string" ? override.hvac_mode : "";
  const timing = untilMs && !Number.isNaN(untilMs)
    ? `${host._formatDateTime(new Date(untilMs).toISOString())} (${host._formatRemaining(Math.max(0, untilMs - Date.now()))})`
    : host._t("boostActive");

  return html`
    <div class="event-details">
      <span class="event-time">${timing}</span>
      <strong class="event-target">${Number.isFinite(temperature)
        ? host._formatTemperature(temperature, entityId)
        : Number.isFinite(low) && Number.isFinite(high)
          ? formatOverviewRange(host, low, high, entityId)
          : "-"}</strong>
      <span class="event-mode">${hvacMode ? host._modeLabel(hvacMode) : host._t("keepMode")}</span>
    </div>
  `;
}

export function renderOverviewZones(host: OverviewViewHost, zoneIds: string[]) {
  if (!host._data || !zoneIds.length) {
    return nothing;
  }

  return html`
    <section class="overview-zones">
      ${renderOverviewSectionHeading(host._t("overviewZones"), "mdi:thermostat")}
      <div class="overview-zone-cards">
        ${zoneIds.map((entityId) => renderOverviewRuntimeZone(host, entityId))}
      </div>
    </section>
  `;
}

const zoneStatePresentation: Record<ZoneRuntimeStatus["state"], { icon: string; key: string }> = {
  externally_managed: { icon: "mdi:calendar-export", key: "overviewZoneExternal" },
  stopped: { icon: "mdi:stop-circle-outline", key: "overviewZoneAutomationOff" },
  paused: { icon: "mdi:pause-circle", key: "overviewZonePaused" },
  boost: { icon: "mdi:lightning-bolt", key: "overviewZoneBoost" },
  preconditioning: { icon: "mdi:clock-fast", key: "overviewZonePreconditioning" },
  scheduled: { icon: "mdi:calendar-clock", key: "overviewZoneScheduled" },
  idle: { icon: "mdi:hand-back-right-outline", key: "overviewZoneManual" },
};

function renderOverviewRuntimeZone(host: OverviewViewHost, entityId: string) {
  const runtime = host._data?.zone_runtime?.[controlUnitId(host._data, entityId)];
  const hasRuntime = runtime !== undefined && runtime !== null;
  const fallback: ZoneRuntimeStatus = { state: "idle" };
  const status = (runtime ?? fallback) as ZoneRuntimeStatus & {
    active_from: string;
    target_when: string;
    until: string;
  };
  const externallyManaged = controlUnitZone(host._data, entityId)?.execution?.type === "external";
  const displayStatus: ZoneRuntimeStatus & typeof status = externallyManaged
    && status.state !== "externally_managed"
    ? { ...status, state: "externally_managed" }
    : status;
  const climateState = host.hass?.states?.[entityId];
  const climateAvailable = climateState
    && climateState.state !== "off"
    && climateState.state !== "unknown"
    && climateState.state !== "unavailable";
  const groupedMember = controlUnitId(host._data, entityId) !== entityId;
  const memberUnavailable = groupedMember && (!climateState || ["unknown", "unavailable"].includes(climateState.state ?? ""));
  const roomTemperature = groupedMember ? memberUnavailable ? undefined : numericTemperature(climateState?.attributes?.current_temperature) : numericTemperature(status.room_temperature)
    ?? (!hasRuntime ? numericTemperature(climateState?.attributes?.current_temperature) : undefined);
  const targetTemperature = climateRequiresRangeTarget(climateState, undefined, controlUnitZone(host._data, entityId)?.target_format_policy) ? undefined
    : groupedMember ? memberUnavailable ? undefined : numericTemperature(climateState?.attributes?.temperature) : numericTemperature(status.target_temperature)
      ?? (!hasRuntime && climateAvailable ? numericTemperature(climateState.attributes?.temperature) : undefined);
  const targetLow = groupedMember ? memberUnavailable ? undefined : numericTemperature(climateState?.attributes?.target_temp_low) : numericTemperature(status.target_temp_low)
    ?? (!hasRuntime && climateAvailable ? numericTemperature(climateState.attributes?.target_temp_low) : undefined);
  const targetHigh = groupedMember ? memberUnavailable ? undefined : numericTemperature(climateState?.attributes?.target_temp_high) : numericTemperature(status.target_temp_high)
    ?? (!hasRuntime && climateAvailable ? numericTemperature(climateState.attributes?.target_temp_high) : undefined);
  const targetRange = targetLow !== undefined && targetHigh !== undefined && targetLow <= targetHigh
    ? formatOverviewRange(host, targetLow, targetHigh, entityId)
    : undefined;
  const appliedTemperature = numericTemperature(status.applied_temperature);
  const appliedLow = numericTemperature(status.applied_target_temp_low);
  const appliedHigh = numericTemperature(status.applied_target_temp_high);
  const appliedRange = appliedLow !== undefined && appliedHigh !== undefined && (appliedLow !== targetLow || appliedHigh !== targetHigh)
    ? formatOverviewRange(host, appliedLow, appliedHigh, entityId) : undefined;
  const manualDetail = displayStatus.control_mode === "manual"
    ? manualControlSessionDetail(host, displayStatus)
    : undefined;
  const manualAllowed = displayStatus.manual_adjustment_allowed !== false;
  const manualUnavailable = manualAllowed
    ? ""
    : manualAdjustmentUnavailableDetail(host, displayStatus.manual_adjustment_unavailable_reason);
  const assist = host._data?.room_sensor_assist?.[controlUnitId(host._data, entityId)];
  const comfort = host._data?.comfort?.[entityId];
  const externalExecution = host._data?.external_execution?.zones[entityId];
  const externalProvider = host._data?.external_execution?.systems.find(
    (system) => system.provider === externalExecution?.provider,
  );
  const activityStatus = externallyManaged
    ? { ...displayStatus, state: "scheduled" as const }
    : displayStatus;
  const assistIsActive = Boolean(assist && (assist.status === "assisting" || assist.status === "holding")
    && hasRoomAssistThermalData(assist));
  const presetAction = presetActionLabel(host._t.bind(host), status.target_action, status.target_hvac_mode, host._modeLabel.bind(host));
  const nominalTemperature = numericTemperature(status.target_temperature);
  const nominalLow = numericTemperature(status.target_temp_low);
  const nominalHigh = numericTemperature(status.target_temp_high);
  const nominal = groupedMember && !memberUnavailable && status.preset_key && status.preset_name && !presetAction
    ? nominalTemperature !== undefined && nominalTemperature !== targetTemperature
      ? `${host._t("overviewZoneTarget")}: ${host._formatTemperature(nominalTemperature, entityId)}`
      : nominalLow !== undefined && nominalHigh !== undefined && (nominalLow !== targetLow || nominalHigh !== targetHigh)
        ? `${host._t("overviewZoneTarget")}: ${formatOverviewRange(host, nominalLow, nominalHigh, entityId)}` : undefined
    : undefined;
  const presetReference = renderPresetReference(host._t.bind(host), status, { nominal });
  const hasStandardDetails = presetAction !== undefined || roomTemperature !== undefined
    || targetTemperature !== undefined
    || targetRange !== undefined
    || appliedRange !== undefined
    || (appliedTemperature !== undefined && targetTemperature !== undefined
      && Math.abs(appliedTemperature - targetTemperature) >= 0.05);
  return html`
    <article class=${`overview-zone-card state-${displayStatus.state}`}>
      <div class="overview-zone-card-heading">
        <div class="overview-zone-card-name">
          <strong>${host._friendlyEntityName(entityId)}</strong>${renderEntityNameContext(host._data, host.hass, entityId)}<span>${entityId}</span>${renderGroupOwnership(host, entityId)}
        </div>
        ${externallyManaged ? nothing : renderManualControlSelector(
          host,
          entityId,
          displayStatus,
          manualDetail,
          manualAllowed,
          manualUnavailable,
        )}
        ${renderOverviewStateBadge(
          host,
          entityId,
          activityStatus,
          zoneStatePresentation[activityStatus.state],
        )}
        <div class="overview-zone-signals">
          ${externallyManaged ? nothing : renderPreconditioningOffset(host, entityId, status, "overview")}
          ${externallyManaged ? nothing : renderPlannedReturnZoneSignal(host, entityId)}
          ${renderOverviewZoneProfile(host, entityId)}
          ${externallyManaged && externalExecution
            ? renderExternalControllerSignal(
              host,
              entityId,
              externalProvider?.name ?? externalExecution.provider ?? host._t("externalProviderUnavailable"),
              externalExecution,
            )
            : nothing}
          ${externallyManaged ? nothing : renderRoomAssistSignal(host, assist, entityId)}
          ${externallyManaged ? nothing : renderOverviewComfortSignals(host, comfort, entityId)}
        </div>
      </div>
      ${assistIsActive || hasStandardDetails ? html`<div class="overview-zone-details">
        ${assistIsActive && !groupedMember && !presetAction ? renderRoomAssistThermalFlow(host, entityId, assist!, status) : html`<div class="overview-zone-metrics">
          ${roomTemperature !== undefined
            ? renderOverviewMetric(host._t("overviewZoneRoom"), roomTemperature, host, entityId)
            : nothing}
          ${presetAction !== undefined
            ? renderOverviewTextMetric(host._t("overviewZoneTarget"), presetAction, presetReference)
            : targetTemperature !== undefined
            ? renderOverviewMetric(host._t("overviewZoneTarget"), targetTemperature, host, entityId, presetReference)
            : targetRange !== undefined
              ? renderOverviewTextMetric(host._t("overviewZoneTarget"), targetRange, presetReference)
            : nothing}
          ${appliedRange ? renderOverviewTextMetric(host._t("overviewZoneApplied"), appliedRange) : nothing}
          ${appliedTemperature !== undefined && targetTemperature !== undefined
            && Math.abs(appliedTemperature - targetTemperature) >= 0.05
            ? renderOverviewMetric(host._t("overviewZoneApplied"), appliedTemperature, host, entityId)
            : nothing}
        </div>`}
      </div>` : nothing}
    </article>`;
}

type ExternalZoneExecution = ExternalExecutionInfo["zones"][string];

function renderExternalControllerSignal(
  host: OverviewViewHost,
  entityId: string,
  providerName: string,
  execution: ExternalZoneExecution,
) {
  const publication = execution.publication;
  const presentation = !execution.available
    ? { icon: "mdi:cloud-off-outline", key: "overviewExternalStatusUnavailable", state: "unavailable" }
    : publication?.state === "publishing"
      ? { icon: "mdi:cloud-sync-outline", key: "overviewExternalStatusPublishing", state: "publishing" }
      : publication?.state === "published"
        ? { icon: "mdi:cloud-check-outline", key: "overviewExternalStatusAccepted", state: "accepted" }
        : publication?.state === "failed"
          ? { icon: "mdi:cloud-alert-outline", key: "overviewExternalStatusFailed", state: "failed" }
          : { icon: "mdi:calendar-export", key: "overviewZoneExternal", state: "active" };
  const stateLabel = host._t(presentation.key as never);
  const tooltipParts = [
    host._t("overviewExternalExecutionDescription"),
    publication?.error ?? "",
  ].filter(Boolean);
  const externalLabel = host._t("overviewExternalLabel");
  const accessibleParts = [externalLabel, providerName, stateLabel].filter(Boolean);
  const helpId = `overview-external-help-${entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const isError = presentation.state === "failed" || presentation.state === "unavailable";

  return html`<section
    class=${`overview-zone-signal overview-external-signal external-${presentation.state}`}
    aria-label=${accessibleParts.join(". ")}
    aria-live=${publication?.state === "publishing" ? "polite" : nothing}
    role=${isError ? "alert" : nothing}
  >
    <span class="overview-external-signal-accent">
      <ha-icon icon="mdi:server-network"></ha-icon>
      <small>${externalLabel}</small>
    </span>
    <strong>${providerName}</strong>
    <span
      class="overview-external-state"
      aria-label=${stateLabel}
      role="img"
      title=${stateLabel}
    ><ha-icon icon=${presentation.icon} aria-hidden="true"></ha-icon></span>
    ${renderInlineHelp(
      helpId,
      host._t("overviewExternalInfoAction", { provider: providerName }),
      tooltipParts.join(" "),
    )}
  </section>`;
}

function renderManualControlSelector(
  host: OverviewViewHost,
  entityId: string,
  status: ZoneRuntimeStatus,
  manualDetail: string | undefined,
  manualAllowed: boolean,
  manualUnavailable: string,
) {
  const mode = status.control_mode === "manual" ? "manual" : "automatic";
  const busy = Boolean(host._manualControlActions?.[entityId]
    || host._manualControlActions?.[controlUnitId(host._data, entityId)]);
  const pauses = zonePauses(host, entityId);
  const migrationBlocked = status.manual_adjustment_unavailable_reason === "temperature_migration";
  const manualDisabled = mode === "automatic" && !manualAllowed;
  const automaticDisabled = mode === "manual" && migrationBlocked;
  const reasonId = `manual-control-reason-${entityId.replace(/[^a-z0-9_-]/gi, "-")}`;
  return html`
    <div class="overview-manual-control">
      <div
        class="manual-control-segmented"
        role="group"
        aria-label=${host._t("velairControl")}
        aria-busy=${String(busy)}
      >
        <button
          type="button"
          aria-pressed=${String(mode === "automatic")}
          aria-disabled=${String(busy || automaticDisabled)}
          aria-describedby=${automaticDisabled ? reasonId : nothing}
          @click=${() => {
            if (mode !== "automatic" && !busy && !automaticDisabled) {
              void host._resumeAutomaticControl(entityId);
            }
          }}
        >
          <ha-icon icon="mdi:calendar-clock" aria-hidden="true"></ha-icon>
          <span>${host._t("overviewControlAutomatic")}</span>
        </button>
        <button
          type="button"
          aria-pressed=${String(mode === "manual")}
          aria-disabled=${String(busy || manualDisabled)}
          aria-describedby=${manualDisabled ? reasonId : nothing}
          @click=${() => {
            if (mode !== "manual" && !busy && !manualDisabled) {
              void host._enterManualAdjustment(entityId);
            }
          }}
        >
          <ha-icon icon="mdi:hand-back-right-outline" aria-hidden="true"></ha-icon>
          <span>${host._t("overviewControlManual")}</span>
        </button>
      </div>
      ${mode === "manual" && manualDetail
        ? html`<small class="manual-control-detail">${manualDetail}</small>`
        : nothing}
      ${(manualDisabled || automaticDisabled) && manualUnavailable
          && (!pauses.length || status.manual_adjustment_unavailable_reason !== "zone_paused")
        ? html`<small class="manual-control-reason" id=${reasonId}>${manualUnavailable}</small>`
        : nothing}
      ${pauses.length ? renderPauseAction(host, entityId,
        status.manual_adjustment_unavailable_reason === "zone_paused" ? reasonId : `${reasonId}-pause`, pauses) : nothing}
      ${renderPauseDialog(host, entityId, "zone")}
    </div>
  `;
}

function manualControlSessionDetail(host: OverviewViewHost, status: ZoneRuntimeStatus): string {
  const manual = status.manual_control;
  if (manual?.policy === "until_next_block") {
    return manual.until
      ? host._t("manualSessionNextBlockAt", { time: host._formatDateTime(manual.until) })
      : host._t("manualSessionNoNextBlock");
  }
  if (manual?.policy === "for_duration") {
    const duration = manual.duration_minutes ?? 0;
    return manual.until
      ? host._t("manualSessionDurationUntil", {
          minutes: duration,
          time: host._formatDateTime(manual.until),
        })
      : host._t("manualSessionDuration", { minutes: duration });
  }
  return host._t("manualSessionUntilResumed");
}

function manualAdjustmentUnavailableDetail(
  host: OverviewViewHost,
  reason: ZoneRuntimeStatus["manual_adjustment_unavailable_reason"],
): string {
  const keys = {
    unavailable: "manualUnavailableClimate",
    disabled: "manualUnavailableDisabled",
    temperature_migration: "manualUnavailableTemperatureMigration",
    scheduler_not_auto: "manualUnavailableScheduler",
    profile_paused: "manualUnavailableProfilePause",
    zone_paused: "manualUnavailableZonePause",
    already_manual: "manualAdjustmentActive",
    external_execution: "externalActionsInactive",
  } as const;
  return host._t(keys[reason ?? "unavailable"]);
}

function renderOverviewZoneProfile(host: OverviewViewHost, entityId: string) {
  const effect = activeClimateProfileZoneEffect(host._data, entityId);
  if (!effect) {
    return nothing;
  }
  const accent = climateProfileAccentColor(effect.profile.key, effect.profile.color);
  const icon = effect.profile.icon || "mdi:account-outline";
  return html`
    <div
      class="overview-zone-profile"
      style=${`--overview-profile-accent: ${accent}`}
      title=${`${host._t("profileOverviewLabel")}: ${effect.profile.name}`}
    >
      <span class="overview-zone-profile-accent">
        <ha-icon icon=${icon}></ha-icon>
        <small>${host._t("profileOverviewLabel")}</small>
      </span>
      <strong>${effect.profile.name}</strong>
    </div>
  `;
}

function renderOverviewStateBadge(host: OverviewViewHost, entityId: string, status: ZoneRuntimeStatus, presentation: { icon: string; key: string }) {
  const manual = status.control_mode === "manual" || status.manual_control?.active === true;
  let detail = "";
  const pauseBehavior = status.state === "paused" ? activePauseBehaviorKey(host._data, entityId) : undefined;
  const pauseEnd = status.pause_ends_at === undefined ? status.until : status.pause_ends_at;
  if (status.state === "paused") {
    detail = pauseEnd ? host._t("overviewZoneResumes", { time: host._formatDateTime(pauseEnd) }) : host._t("overviewZoneUntilResumed");
  }
  if (status.state === "boost" && status.until) detail = host._t("overviewZoneUntil", { time: host._formatDateTime(status.until) });
  if (status.state === "preconditioning" && status.target_when) detail = host._t("overviewZoneReadyAt", { time: host._formatDateTime(status.target_when) });
  if (status.state === "scheduled") {
    const next = host._data?.next_events?.find((event) => event.entity_id === controlUnitId(host._data, entityId));
    detail = next?.when ? host._t("overviewZoneNextAt", { time: host._formatDateTime(next.when) }) : "";
  }
  const stateLabel = host._t(status.state === "idle" && !manual ? "overviewEquipmentNoSchedule" : presentation.key as never);
  const physical = host.hass?.states?.[entityId];
  const memberUnavailable = controlUnitId(host._data, entityId) !== entityId
    && (!physical || ["unknown", "unavailable"].includes(physical.state ?? ""));
  const climate = controlUnitState(host._data, host.hass, entityId);
  const unavailable = memberUnavailable || Boolean(climate && ["unknown", "unavailable"].includes(climate.state ?? ""));
  const external = controlUnitZone(host._data, entityId)?.execution?.type === "external";
  const equipment = external || unavailable ? undefined : overviewEquipmentIndicator(
    status, climate, host._data?.room_sensor_assist?.[controlUnitId(host._data, entityId)],
    (host._data?.global?.mode === undefined || host._data.global.mode === "auto")
      && controlUnitZone(host._data, entityId)?.enabled !== false, Date.now(),
  );
  const action = status.state === "externally_managed" || unavailable
    ? undefined
    : climate?.state === "off" ? "off" : climateHvacAction(asOverviewDataHost(host), entityId);
  const actionPresentation = action ? hvacActionPresentation[action] : undefined;
  const activityIcon = unavailable ? "mdi:alert-circle-outline" : equipment?.icon ?? (action === "idle"
    ? presentation.icon
    : actionPresentation?.icon ?? presentation.icon);
  const primaryLabel = unavailable ? host._t(memberUnavailable ? "roomGroupUnavailable" : "overviewEquipmentUnavailable")
    : equipment ? host._t(equipment.key, equipment.mode ? { mode: host._modeLabel(equipment.mode) } : {})
    : action ? asOverviewDataHost(host)._hvacActionLabel(action) : stateLabel;
  const reportedMode = !external && controlUnitId(host._data, entityId) !== entityId
    ? unavailable ? undefined : climate?.state : status.hvac_mode;
  const contextParts = [
    ...(action || equipment || unavailable ? [stateLabel] : []),
    ...(equipment?.tone === "wait" && action && action !== "off" && action !== "idle"
      ? [asOverviewDataHost(host)._hvacActionLabel(action)]
      : reportedMode ? [host._modeLabel(reportedMode)] : []),
  ];
  const context = contextParts.join(" · ");
  let timing = "";
  if (equipment?.detailKey && !pauseBehavior) {
    detail = equipment.key === "overviewEquipmentOffManual"
      ? manualControlSessionDetail(host, status)
      : [host._t(equipment.detailKey), equipment.key === "overviewEquipmentOff" ? detail : ""].filter(Boolean).join(" · ");
  }
  if (equipment?.pendingUntil) timing = host._t("overviewEquipmentEligibleIn", {
    time: host._formatRemaining(Math.max(0, Date.parse(equipment.pendingUntil) - Date.now())),
  });
  if (equipment?.resumeTemperature !== undefined) timing = host._t("overviewEquipmentResumeAt", {
    temperature: host._formatTemperature(equipment.resumeTemperature, entityId),
  });
  const behavior = pauseBehavior && host._t(pauseBehavior);
  const accessibleParts = [primaryLabel, context, behavior, detail, timing].filter(Boolean);
  if (behavior) detail = pauseEnd ? `${behavior} · ${detail}` : behavior;
  const actionClasses = action
    ? ` action-${action}${actionPresentation?.styleAction ? ` action-${actionPresentation.styleAction}` : ""}`
    : "";
  return html`<section
    class=${`overview-zone-activity state-${status.state}${actionClasses}`}
    data-equipment-tone=${equipment?.tone ?? nothing}
    aria-label=${accessibleParts.join(". ")}
    title=${accessibleParts.join(" · ")}
  >
    <span class="overview-zone-activity-copy">
      <span class=${`overview-zone-activity-summary${contextParts.length > 1 ? " stacked" : ""}`}>
        <strong>${primaryLabel}</strong>
        ${context ? html`
          <span class="overview-zone-activity-separator" aria-hidden="true">·</span>
          <span class="overview-zone-activity-context">${context}</span>
        ` : nothing}
      </span>
      ${detail ? html`<small class="overview-zone-activity-detail">${detail}</small>` : nothing}
      ${timing ? html`<small class="overview-zone-activity-timing">${timing}</small>` : nothing}
    </span>
    <span class="overview-zone-activity-icon"><ha-icon icon=${activityIcon} aria-hidden="true"></ha-icon></span>
  </section>`;
}

function hasRoomAssistThermalData(assist: RoomSensorAssistStatus): boolean {
  return [
    assist.room_temperature,
    assist.climate_temperature,
    assist.target_temperature,
    assist.climate_target_temperature,
    assist.applied_temperature,
    assist.applied_offset,
    assist.assist_delta,
    assist.target_temp_low,
    assist.target_temp_high,
    assist.applied_target_temp_low,
    assist.applied_target_temp_high,
    assist.climate_target_temp_low,
    assist.climate_target_temp_high,
    assist.range_shift,
  ].some((value) => numericTemperature(value) !== undefined);
}

function renderRoomAssistThermalFlow(host: OverviewViewHost, entityId: string, assist: RoomSensorAssistStatus, runtime: ZoneRuntimeStatus) {
  const reference = renderPresetReference(host._t.bind(host), runtime);
  const scheduledRange = scheduledAssistRange(assist);
  const appliedRange = appliedAssistRange(assist);
  const applied = assist.status === "assisting" || assist.status === "holding"
    ? numericTemperature(assist.applied_temperature) ?? numericTemperature(assist.climate_target_temperature)
    : numericTemperature(assist.climate_target_temperature) ?? numericTemperature(assist.applied_temperature);
  const rangeShift = roomAssistRangeShift(assist);
  const delta = scheduledRange ? rangeShift : appliedAssistOffset(assist);
  return html`<div class="overview-assist-flow" aria-label=${host._t("overviewZoneRoomAssistThermalFlow")}>
    ${renderAssistGroup(host._t("overviewZoneTemperature"), [
      renderOptionalAssistMetric(host, entityId, "overviewZoneClimate", assist.climate_temperature),
      renderOptionalAssistMetric(host, entityId, "overviewZoneSensor", assist.room_temperature),
    ])}
    ${renderAssistGroup(host._t("overviewZoneSetpoint"), [
      appliedRange
        ? renderAssistRangeMetric(host, entityId, "overviewZoneAppliedRange", appliedRange.low, appliedRange.high)
        : renderOptionalAssistMetric(host, entityId, "overviewZoneClimate", applied),
      scheduledRange
        ? renderAssistRangeMetric(host, entityId, "overviewZoneScheduledRange", scheduledRange.low, scheduledRange.high, reference)
        : renderOptionalAssistMetric(host, entityId, "overviewZoneScheduledSetpoint", assist.target_temperature, reference),
    ])}
    ${delta !== undefined ? html`<span class="overview-assist-offset"><small>${host._t(rangeShift !== undefined ? "overviewZoneRangeShift" : "overviewZoneOffset")}</small><strong>${formatSignedAssistDelta(host, entityId, delta)}</strong></span>` : nothing}
  </div>`;
}

function renderAssistGroup(label: string, metrics: unknown[]) {
  const available = metrics.filter((metric) => metric !== nothing);
  return available.length ? html`<section class="overview-assist-group"><small>${label}</small><div>${available}</div></section>` : nothing;
}

function renderOptionalAssistMetric(host: OverviewViewHost, entityId: string, key: string, value: unknown, reference: unknown = nothing) {
  const numeric = numericTemperature(value);
  return numeric === undefined ? nothing : html`<span class="overview-assist-metric"><small>${host._t(key as never)}</small><span class="preset-goal"><strong>${host._formatTemperature(numeric, entityId)}</strong>${reference}</span></span>`;
}

function formatSignedAssistDelta(host: OverviewViewHost, entityId: string, value: number): string {
  const formatted = host._formatTemperature(Math.abs(value), entityId);
  return value > 0 ? `+${formatted}` : value < 0 ? `-${formatted}` : formatted;
}

function renderRoomAssistSignal(host: OverviewViewHost, assist: RoomSensorAssistStatus | undefined, entityId: string) {
  if (!assist || !["assisting", "holding"].includes(assist.status)) return nothing;
  const value = host._t(
    assist.scheduled_target_guard
      ? "overviewZoneRoomAssistGuarded"
      : assist.hysteresis_phase === "towards_lower"
        ? "overviewZoneRoomAssistTowardsLower"
        : assist.hysteresis_phase === "towards_upper"
          ? "overviewZoneRoomAssistTowardsUpper"
      : assist.status === "holding"
        ? "overviewZoneRoomAssistHolding"
        : "overviewZoneRoomAssistActive",
  );
  return renderOverviewSignal(entityId, "room-assist", "mdi:thermometer-auto", host._t("roomSensorAssistBadge"), value);
}

const hvacActionPresentation: Record<ClimateHvacAction, { icon: string; styleAction?: string }> = {
  heating: { icon: "mdi:fire" },
  cooling: { icon: "mdi:snowflake" },
  drying: { icon: "mdi:water-percent" },
  fan: { icon: "mdi:fan" },
  idle: { icon: "mdi:pause-circle-outline" },
  off: { icon: "mdi:power" },
  preheating: { icon: "mdi:radiator", styleAction: "heating" },
  defrosting: { icon: "mdi:snowflake-melt", styleAction: "drying" },
};

function numericTemperature(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function renderOverviewMetric(label: string, value: number, host: OverviewViewHost, entityId: string, reference: unknown = nothing) {
  return html`<span class="overview-zone-metric"><small>${label}</small><span class="preset-goal"><strong>${host._formatTemperature(value, entityId)}</strong>${reference}</span></span>`;
}

function renderOverviewComfortSignals(host: OverviewViewHost, comfort: ComfortAssessment | undefined, entityId: string) {
  if (!comfort?.enabled) return nothing;
  const qualityIssue = comfort.data_quality !== "complete" && comfort.data_quality !== "unverified" && comfort.condition !== "no_readings";
  const conditionKeys: Record<string, string> = {
    comfortable: "comfortConditionComfortable",
    temperature_comfortable: "comfortConditionTemperatureComfortable",
    humidity_comfortable: "comfortConditionHumidityComfortable",
    cold: "comfortConditionCold", hot: "comfortConditionHot", dry: "comfortConditionDry", humid: "comfortConditionHumid",
    cold_and_dry: "comfortConditionColdAndDry", cold_and_humid: "comfortConditionColdAndHumid",
    hot_and_dry: "comfortConditionHotAndDry", hot_and_humid: "comfortConditionHotAndHumid", no_readings: "comfortConditionNoReadings",
  };
  const airKeys: Record<string, string> = {
    good: "comfortAirQualityGood",
    elevated: "comfortAirQualityElevated",
    poor: "comfortAirQualityPoor",
    unavailable: "comfortAirQualityUnavailable",
  };
  const environmentIssue = !["comfortable", "temperature_comfortable", "humidity_comfortable"].includes(comfort.condition);
  const environmentSeverity = comfort.condition === "no_readings"
    ? "error"
    : environmentIssue ? "warning" : "normal";
  const airSeverity = comfort.air_quality === "poor"
    ? "error"
    : comfort.air_quality === "elevated" || comfort.air_quality === "unavailable" ? "warning" : "normal";
  return html`
    ${renderOverviewSignal(entityId, "comfort-environment", "mdi:home-thermometer-outline", host._t("overviewZoneComfortLabel"), host._t((conditionKeys[comfort.condition] ?? "comfortConditionNoReadings") as never), environmentSeverity)}
    ${comfort.air_quality !== "not_monitored"
      ? renderOverviewSignal(entityId, "comfort-air", "mdi:molecule-co2", host._t("overviewZoneAirLabel"), host._t(airKeys[comfort.air_quality] as never), airSeverity)
      : nothing}
    ${qualityIssue
      ? renderOverviewSignal(
        entityId,
        "comfort-data",
        "mdi:alert-circle-outline",
        host._t("overviewZoneDataLabel"),
        host._t("overviewZoneSensorIssue"),
        "warning",
      )
      : nothing}
  `;
}

function renderOverviewSignal(entityId: string, category: string, icon: string, label: string, value: string, severity = "normal", help?: string) {
  return html`<span class=${`overview-zone-signal ${category} ${severity}`} aria-label=${`${label}: ${value}`}><span class="overview-zone-signal-accent"><ha-icon icon=${icon}></ha-icon><small>${label}</small></span><strong class="overview-zone-signal-value">${value}</strong>${renderInlineHelp(`overview-signal-${entityId}-${category}`, `${label}: ${value}`, help ?? `${label}: ${value}`, { appearance: "overlay" })}</span>`;
}

function renderOverviewZoneRow(host: OverviewViewHost, entityId: string, zone?: ScheduleZone) {
  const overviewHost = asOverviewDataHost(host);
  const boostOverride = activeOverrideForEntity(overviewHost, entityId, zone);
  const pauseOverride = activePauseOverrideForEntity(overviewHost, entityId, zone);
  const activeOverride = boostOverride ?? pauseOverride;
  const activeScheduleEvent = zone ? scheduledEventAt(entityId, zone, new Date()) : undefined;
  const currentTemperatureValue = currentTemperature(overviewHost, entityId) ?? "-";
  const targetState = overviewZoneTargetState(host, entityId, activeScheduleEvent, activeOverride);
  const modeState = overviewZoneModeState(host, entityId, activeScheduleEvent, activeOverride);

  return html`
    <div class="overview-zone-table-row" role="row">
      <div class="overview-zone-cell sticky name" role="cell">
        <strong class="overview-climate-name">${host._friendlyEntityName(entityId)}</strong>${renderEntityNameContext(host._data, host.hass, entityId)}
        <span>${entityId}</span>${renderGroupOwnership(host, entityId)}
      </div>
      <div class="overview-zone-cell" role="cell">
        <strong>${currentTemperatureValue}</strong>
      </div>
      <div class="overview-zone-cell" role="cell">
        ${renderOverviewZoneSetpoint(host, entityId, targetState, modeState, activeOverride)}
      </div>
      <div class="overview-zone-cell" role="cell">
        ${renderOverviewZoneStatus(host, entityId, boostOverride, pauseOverride)}
      </div>
    </div>
  `;
}

function renderOverviewZoneSetpoint(
  host: OverviewViewHost,
  entityId: string,
  targetState: { base: string; effective: string },
  modeState: { base: string; effective: string },
  override?: Record<string, unknown>,
) {
  const effectiveTemplate = html`
    ${renderOverviewZoneState(host, entityId, targetState.effective, modeState.effective, "effective")}
  `;

  if (!override || (targetState.base === targetState.effective && modeState.base === modeState.effective)) {
    return html`<span class="overview-zone-setpoint">${effectiveTemplate}</span>`;
  }

  const isBoost = override.type === "boost";
  const label = isBoost ? host._t("boostActive") : host._t("pauseActive");
  return html`
    <span class=${`overview-zone-setpoint overridden ${isBoost ? "boost" : "pause"}`}>
      ${renderOverviewZoneState(host, entityId, targetState.base, modeState.base, "previous")}
      <span class="overview-zone-transition" title=${label} aria-label=${label}>
        <span class="overview-zone-transition-symbol">
          <ha-icon class="overview-zone-cause" icon=${isBoost ? "mdi:fire" : "mdi:pause-circle"}></ha-icon>
          <ha-icon class="overview-zone-arrow" icon="mdi:arrow-right"></ha-icon>
        </span>
      </span>
      ${effectiveTemplate}
    </span>
  `;
}

function renderOverviewZoneState(
  host: OverviewViewHost,
  entityId: string,
  target: string,
  mode: string,
  variant: "effective" | "previous",
) {
  if (target === host._t("off") && mode === host._t("off")) {
    return html`
      <span class=${`overview-zone-state ${variant}`}>
        <strong>${host._t("off")}</strong>
      </span>
    `;
  }

  return html`
    <span class=${`overview-zone-state ${variant}`}>
      <strong>${target}</strong>
      ${variant === "effective" ? renderOverviewZoneModeValue(host, entityId, mode) : html`<span>${mode}</span>`}
    </span>
  `;
}

function renderOverviewZoneModeValue(_host: OverviewViewHost, _entityId: string, value: string) {
  return html`
    <span class="overview-mode-value">
      <span>${value}</span>
    </span>
  `;
}

function renderOverviewZoneStatus(
  host: OverviewViewHost,
  entityId: string,
  boostOverride?: Record<string, unknown>,
  pauseOverride?: Record<string, unknown>,
) {
  if (boostOverride) {
    return html`
      <span class="overview-zone-status boost">
        <ha-icon icon="mdi:fire"></ha-icon>
        <span>${boostDetailText(asOverviewDataHost(host), entityId, boostOverride)}</span>
      </span>
    `;
  }

  if (pauseOverride) {
    return html`
      <span class="overview-zone-status pause">
        <ha-icon icon="mdi:pause-circle"></ha-icon>
        <span>${pauseDetailText(asOverviewDataHost(host), pauseOverride)}</span>
      </span>
    `;
  }

  return html`<span class="overview-muted">-</span>`;
}

function overviewZoneTargetState(
  host: OverviewViewHost,
  entityId: string,
  event?: ScheduleEvent,
  override?: Record<string, unknown>,
): { base: string; effective: string } {
  const currentTarget = currentTargetTemperature(host, entityId);
  const base = event ? eventTargetLabel(host, event) : currentTarget;
  if (!override) {
    return { base, effective: currentTarget };
  }

  if (override.type === "boost") {
    const boostTemperature = Number(override.temperature);
    const low = Number(override.target_temp_low);
    const high = Number(override.target_temp_high);
    return {
      base,
      effective: Number.isFinite(boostTemperature)
        ? host._formatTemperature(boostTemperature, entityId)
        : Number.isFinite(low) && Number.isFinite(high)
          ? formatOverviewRange(host, low, high, entityId)
          : currentTarget,
    };
  }

  if (override.type === "pause" && override.action === ACTION_TURN_OFF) {
    return { base, effective: host._t("off") };
  }

  return { base, effective: currentTarget };
}

function overviewZoneModeState(
  host: OverviewViewHost,
  entityId: string,
  event?: ScheduleEvent,
  override?: Record<string, unknown>,
): { base: string; effective: string } {
  const overviewHost = asOverviewDataHost(host);
  const currentMode = climateMode(overviewHost, entityId) ?? "-";
  const base = event ? eventModeLabel(host, event) : currentMode;
  if (!override) {
    return { base, effective: currentMode };
  }

  if (override.type === "boost" && typeof override.hvac_mode === "string" && override.hvac_mode) {
    return { base, effective: host._modeLabel(override.hvac_mode) };
  }

  if (override.type === "pause" && override.action === ACTION_TURN_OFF) {
    return { base, effective: host._t("off") };
  }

  return { base, effective: currentMode };
}

function currentTargetTemperature(host: OverviewViewHost, entityId: string): string {
  const state = host.hass?.states?.[entityId];
  if (!state || state.state === "unknown" || state.state === "unavailable") {
    return "-";
  }
  if (state.state === "off") {
    return host._t("off");
  }

  const low = state.attributes?.target_temp_low;
  const high = state.attributes?.target_temp_high;
  if (climateRequiresRangeTarget(state, undefined, controlUnitZone(host._data, entityId)?.target_format_policy)) {
    return typeof low === "number" && Number.isFinite(low)
      && typeof high === "number" && Number.isFinite(high) && low <= high
      ? formatOverviewRange(host, low, high, entityId) : "-";
  }
  const temperature = state.attributes?.temperature;
  if (typeof temperature === "number") {
    return host._formatTemperature(temperature, entityId);
  }

  return "-";
}

function eventTargetLabel(host: OverviewViewHost, event: ScheduleEvent): string {
  if (event.action === ACTION_TURN_OFF || event.hvac_mode === "off") {
    return host._t("off");
  }
  if (typeof event.temperature === "number") {
    return host._formatTemperature(event.temperature, event.entity_id);
  }
  if (typeof event.target_temp_low === "number" && typeof event.target_temp_high === "number") {
    return formatOverviewRange(host, event.target_temp_low, event.target_temp_high, event.entity_id);
  }

  return "-";
}

function eventModeLabel(host: OverviewViewHost, event: ScheduleEvent): string {
  if (event.action === ACTION_TURN_OFF || event.hvac_mode === "off") {
    return host._t("off");
  }
  return event.temperature_only ? host._t("temperatureOnly") : event.hvac_mode ? host._modeLabel(event.hvac_mode) : host._t("keepMode");
}

export function renderOverviewTimelines(host: OverviewViewHost, zoneIds: string[]) {
  if (!host._data || !zoneIds.length) {
    return nothing;
  }

  const now = host._currentTimelineNow();
  const marker = timelineNowMarker(now, host.hass?.config?.time_zone);
  const weekday = todayWeekday(host.hass, now);
  const hasNameContext = zoneIds.some(id => controlUnitNameContext(host._data, host.hass, id));

  return html`
    <section class="overview-timeline-panel overview-timeline-fit-labels">
      ${renderOverviewSectionHeading(host._t("todayTimeline"), "mdi:timeline-clock-outline")}
      <div class="overview-timeline-scroll" role="region" aria-label=${host._t("todayTimeline")} tabindex="0">
        <div class=${`overview-timeline-layout${hasNameContext ? " has-name-context" : ""}`}
          style=${hasNameContext ? `--overview-timeline-row-count: ${zoneIds.length + 1};` : nothing}>
          <div class="overview-timeline-names">
            <div class="overview-timeline-axis-spacer"></div>
            ${zoneIds.map((entityId: string) => renderOverviewTimelineName(host, entityId))}
          </div>
          <div class="overview-timeline-rows" style=${`--overview-now-left: ${marker.left}%;`}>
            <div class="overview-timeline-axis">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>24</span>
              <div class="overview-timeline-now-label" title=${host._t("currentTime", { time: marker.label })}>
                ${marker.label}
              </div>
            </div>
            <div class="overview-timeline-now-line" aria-label=${host._t("currentTime", { time: marker.label })}></div>
            ${zoneIds.map((entityId: string) => {
              const zone = controlUnitZone(host._data, entityId);
              const schedule = effectiveClimateSchedule(host._data, entityId);
              return renderOverviewTimelineTrack(
                host,
                entityId,
                schedule?.[weekday] ?? [],
                schedule,
                weekday,
              );
            })}
          </div>
        </div>
      </div>
    </section>
  `;
}

type EverydayTimelinePresentation = {
  hideEmpty?: boolean;
  manual?: boolean;
  manualTarget?: string;
  eventTime?: (value: string) => string;
  markerLeft?: number;
  formatTemperature: (value: number) => string;
  labels: EverydayTimelineLabels;
  unit: string;
  colors?: EverydayTimelineTemperatureColors;
};

export function renderOverviewTimelineTrack(
  host: OverviewViewHost,
  entityId: string,
  blocks: ScheduleBlock[],
  weeklySchedule?: Partial<Record<string, readonly ScheduleBlock[]>>,
  weekday = todayWeekday(),
  timeZone?: string,
  everyday?: EverydayTimelinePresentation,
) {
  const timelineBlocks = timelineBlocksFromScheduleBlocks(blocks);
  const carryOver = weeklySchedule
    ? timelineCarryOverFromWeeklySchedule(weeklySchedule, weekday)
    : undefined;
  const presetColors = everyday?.colors?.enabled ? undefined : blockPresetColors(host._data);
  const presetMetadata = presetColors?.size ? effectiveTimelinePresetMetadata(host, entityId) : undefined;
  const dayPresetKeys = presetKeysByStart(presetMetadata?.[weekday]);
  const carryOverPresetKey = carryOver && (carryOver.block.preset_key
    ?? presetKeysByStart(presetMetadata?.[carryOver.sourceWeekday])?.get(carryOver.block.start));
  const carryOverColor = carryOverPresetKey ? presetColors?.get(carryOverPresetKey) : undefined;
  const overviewHost = asOverviewDataHost(host);
  const zone = controlUnitZone(host._data, entityId);
  const external = zone?.execution?.type === "external";
  const override = external ? undefined : activeOverrideForEntity(overviewHost, entityId, zone);
  const zonePauseOverride = external ? undefined : activePauseOverrideForEntity(overviewHost, entityId, zone);
  const pauseOverride = external ? undefined : zonePauseOverride ?? globalTimelinePause(host);
  const manualZonePause = everyday ? Boolean(zonePauseOverride && everyday.manual) : Boolean(
    zonePauseOverride && host._data?.zone_runtime?.[controlUnitId(host._data, entityId)]?.control_mode === "manual",
  );
  const boostBlock = override ? timelineBoostBlockFromOverride(override, host._currentTimelineNow(), timeZone) : undefined;
  const pauseBlock = pauseOverride ? timelinePauseBlockFromOverride(
    pauseOverride, host._currentTimelineNow(), timeZone, everyday ? "from-start" : "full-day",
  ) : undefined;
  const active = everyday && (pauseBlock ?? boostBlock);
  const trackClass = !everyday && pauseBlock?.indefinite ? "overview-timeline-track paused-indefinite" : "overview-timeline-track";
  const hasContent = timelineBlocks.length || carryOver || boostBlock || pauseBlock;
  if (everyday?.hideEmpty && !hasContent) return nothing;

  return html`
    <div class=${trackClass}>
      ${hasContent
        ? html`
            ${!carryOver ? nothing : active ? everydayScheduleSpans(carryOver, active).map(span =>
              renderOverviewTimelineCarryOver(host, entityId, carryOver, everyday, carryOverColor, span))
              : renderOverviewTimelineCarryOver(host, entityId, carryOver, everyday, carryOverColor)}
            ${timelineBlocks.map(block => {
              const key = block.block.preset_key ?? dayPresetKeys?.get(block.block.start);
              const preset = key ? presetColors?.get(key) : undefined;
              if (!active) return renderOverviewTimelineBlock(host, entityId, block, everyday, preset);
              return everydayScheduleSpans(block, active).map(span =>
                renderOverviewTimelineBlock(host, entityId, { ...block, ...span }, everyday, preset));
            })}
          `
        : html`<span class="overview-timeline-empty">${host._t("noBlocks")}</span>`}
      ${boostBlock && override ? renderOverviewTimelineBoost(host, entityId, boostBlock, override, everyday) : nothing}
      ${pauseBlock && pauseOverride
        ? renderOverviewTimelinePause(host, entityId, pauseBlock, pauseOverride, manualZonePause, everyday)
        : nothing}
      ${host._overviewTimelineDetail && host._overviewTimelineDetailEntityId === entityId
        ? html`
            <div
              class=${`overview-timeline-tap-detail ${overviewTimelineDetailPlacementClass(
                host._overviewTimelineDetailAnchor ?? 50,
              )}`}
              role="status"
              style=${`--overview-detail-left: ${host._overviewTimelineDetailAnchor ?? 50}%;`}
            >
              <span>${host._overviewTimelineDetail}</span>
              <button
                type="button"
                title=${host._t("dismiss")}
                aria-label=${host._t("dismiss")}
                @click=${() => host._clearOverviewTimelineDetail()}
              >
                <ha-icon icon="mdi:close"></ha-icon>
              </button>
            </div>
          `
        : nothing}
    </div>
  `;
}

function effectiveTimelinePresetMetadata(host: OverviewViewHost, entityId: string) {
  const data = host._data;
  const metadata = data?.resolved_block_metadata;
  if (!metadata) return undefined;
  const ownerId = controlUnitId(data, entityId);
  const effect = activeClimateProfileZoneEffect(data, ownerId);
  if (effect?.zone.behavior === "pause") return undefined;
  return effect?.zone.behavior === "schedule" ? metadata.profiles[effect.profile.key]?.[ownerId] : metadata.default[ownerId];
}

export function renderOverviewTimelineName(host: OverviewViewHost, entityId: string) {
  const overviewHost = asOverviewDataHost(host);
  const zone = controlUnitZone(host._data, entityId);
  const external = zone?.execution?.type === "external";
  const boostOverride = external ? undefined : activeOverrideForEntity(overviewHost, entityId, zone);
  const zonePauseOverride = external ? undefined : activePauseOverrideForEntity(overviewHost, entityId, zone);
  const pauseOverride = external ? undefined : zonePauseOverride ?? globalTimelinePause(host);
  const manualZonePause = Boolean(
    zonePauseOverride && host._data?.zone_runtime?.[controlUnitId(host._data, entityId)]?.control_mode === "manual",
  );
  const effect = activeClimateProfileZoneEffect(host._data, entityId);
  const showProfile = Boolean(effect && !boostOverride && !pauseOverride);
  const groupId = controlUnitId(host._data, entityId);
  const name = host._friendlyEntityName(entityId);
  const label = name + (groupId !== entityId ? ` · ${host._friendlyEntityName(groupId)}` : "");
  const detail = pauseOverride ? pauseDetailText(overviewHost, pauseOverride) : "";
  const profileDetail = effect ? `${host._t("profileOverviewLabel")}: ${effect.profile.name}` : "";
  const pauseDescription = pauseOverride
    ? [host._t("pauseActive"), manualZonePause ? host._t("manualAdjustment") : "", detail]
        .filter(Boolean)
        .join(" - ")
    : "";
  const title = pauseOverride
    ? `${label} - ${pauseDescription}`
    : showProfile
      ? `${label} - ${profileDetail}`
      : label;

  return html`
    <div
      class=${pauseOverride ? "overview-timeline-name paused" : showProfile ? "overview-timeline-name profiled" : "overview-timeline-name"}
      style=${showProfile && effect
        ? `--overview-profile-accent: ${climateProfileAccentColor(effect.profile.key, effect.profile.color)}`
        : ""}
      title=${title}
    >
      ${pauseOverride
        ? html`<ha-icon
            icon=${manualZonePause ? "mdi:hand-back-right-outline" : "mdi:pause-circle"}
            aria-hidden="true"
          ></ha-icon>`
        : nothing}
      ${showProfile && effect
        ? html`<ha-icon icon=${effect.profile.icon || "mdi:account-outline"} aria-hidden="true"></ha-icon>`
        : nothing}
      <span class="overview-climate-identity"><span class="overview-climate-name">${name}</span>${renderEntityNameContext(host._data, host.hass, entityId)}${renderGroupOwnership(host, entityId, true)}</span>
    </div>
  `;
}

function globalTimelinePause(host: OverviewViewHost): Record<string, unknown> | undefined {
  if (host._data?.global?.mode !== "paused") {
    return undefined;
  }
  return {
    type: "pause",
    started_at: host._data.global.paused_started_at,
    until: host._data.global.paused_until,
  };
}

export function renderOverviewTimelineBlock(
  host: OverviewViewHost,
  entityId: string,
  timelineBlock: ReadonlyTimelineBlock,
  everyday?: EverydayTimelinePresentation,
  presetColor?: string,
) {
  const { block } = timelineBlock;
  const presentation = everyday && everydayTimelineBlockPresentation(host, entityId, timelineBlock, everyday);
  const label = presentation ? presentation.label : overviewTimelineBlockLabel(host, entityId, block);
  const modeLabel = presentation ? presentation.secondary : overviewTimelineBlockModeLabel(host, entityId, block);
  const detail = presentation ? presentation.detail : overviewTimelineBlockDetail(host, entityId, block);
  const color = !presetColor && presentation?.color;
  const blockClass = overviewTimelineGraphicClasses(timelineBlock.block, timelineBlock.left, timelineBlock.width);

  return html`
    <button
      class=${blockClass}
      type="button"
      data-setpoint-color=${color || nothing}
      data-preset-color=${presetColor || nothing}
      style=${overviewTimelineBlockStyle(timelineBlock, presetColor, color || undefined, everyday)}
      title=${detail}
      aria-label=${detail}
      @click=${(event: Event) =>
        showTimelineBlockDetail(host, entityId, detail, timelineBlock.left + timelineBlock.width / 2, event, Boolean(everyday))}
    >
      ${renderOverviewTimelineGraphic(label, modeLabel)}
    </button>
  `;
}

export function renderOverviewTimelineBoost(
  host: OverviewViewHost,
  entityId: string,
  boostBlock: TimelineBoostBlock,
  override: Record<string, unknown>,
  everyday?: EverydayTimelinePresentation,
) {
  const modeClass = timelineModeClass({
    hvac_mode: boostBlock.block.hvac_mode ?? host.hass?.states?.[entityId]?.state,
  });
  const formatTemperature = everyday?.formatTemperature ?? ((value: number) => host._formatTemperature(value, entityId));
  const setpoint = everydayTimelineSetpoint(boostBlock.block);
  const color = everyday && everydayTimelineSetpointColor(setpoint, everyday.unit, everyday.colors);
  const target = setpoint ? (setpoint[1] === undefined ? formatTemperature(setpoint[0])
    : formatOverviewRange(host, setpoint[0], setpoint[1], entityId, formatTemperature)) : "";
  const mode = boostBlock.block.hvac_mode ? host._modeLabel(boostBlock.block.hvac_mode) : "";
  const until = typeof override.until === "string" ? Date.parse(override.until) : NaN;
  const remaining = Number.isFinite(until) ? host._formatRemaining(Math.max(0, until - host._currentTimelineNow().getTime())) : "";
  const detail = everyday
    ? [everydayOverridePeriod(host, boostBlock, override, everyday), host._t("boostActive"), mode, target,
      remaining ? `${host._t("boostUntil")}: ${remaining}` : ""].filter(Boolean).join(" · ")
    : `${host._t("boostActive")} - ${host._formatScheduleTime(boostBlock.block.start)} - ${host._formatScheduleTime(timelineClockTime(boostBlock.endMinute))} - ${boostDetailText(asOverviewDataHost(host), entityId, override)}`;
  const label = target && everyday?.labels === "mode" ? mode || host._t("keepMode")
    : target || (everyday ? host._t("boostActive") : "");
  const everydaySecondary = target && everyday?.labels === "both" ? mode : "";

  return html`
    <button
      class=${`overview-timeline-boost mode-${modeClass}`}
      type="button"
      data-setpoint-color=${color ?? nothing}
      style=${overviewTimelineBlockStyle(boostBlock, undefined, color, everyday, true)}
      title=${detail}
      aria-label=${detail}
      @click=${(event: Event) =>
        showTimelineBlockDetail(host, entityId, detail, boostBlock.left + boostBlock.width / 2, event, Boolean(everyday))}
    >
      <span class="overview-timeline-block-main">
        <ha-icon icon="mdi:lightning-bolt"></ha-icon>
        ${label ? html`<span class="overview-timeline-boost-label">
          <span>${label}</span>${everydaySecondary ? html`<small>${everydaySecondary}</small>` : nothing}
        </span>` : nothing}
      </span>
    </button>
  `;
}

export function renderOverviewTimelinePause(
  host: OverviewViewHost,
  entityId: string,
  pauseBlock: TimelinePauseBlock,
  override: Record<string, unknown>,
  manualZonePause = false,
  everyday?: EverydayTimelinePresentation,
) {
  const manual = everyday && manualZonePause;
  const reasons = !everyday && host._effectiveView?.() !== "climate" ? zonePauses(host, entityId) : [];
  const action = reasons.length ? pauseAction(host, entityId, "timeline", reasons) : undefined;
  const label = manual ? host._t("overviewControlManual") + (pauseBlock.indefinite ? " ∞" : "") : host._t("pauseActive");
  const detail = everyday ? everydayPauseDetail(host, pauseBlock, override, everyday, manualZonePause) : [
    host._t("pauseActive"),
    manualZonePause ? host._t("manualAdjustment") : "",
    pauseDetailText(asOverviewDataHost(host), override),
    action?.disabled ? undefined : action?.description,
  ].filter(Boolean).join(" - ");

  return html`
    <button
      class=${pauseBlock.indefinite ? "overview-timeline-pause indefinite" : "overview-timeline-pause"}
      data-kind=${everyday ? manual ? "manual" : "pause" : nothing}
      type="button"
      style=${overviewTimelineBlockStyle(pauseBlock, undefined, undefined, everyday, true)}
      title=${detail}
      aria-label=${detail}
      aria-haspopup=${action ? "dialog" : nothing}
      ?disabled=${action?.disabled}
      @click=${(event: Event) => action
        ? action.activate(event)
        : showTimelineBlockDetail(host, entityId, detail, pauseBlock.left + pauseBlock.width / 2, event, Boolean(everyday))}
    >
      <span class="overview-timeline-block-main">
        <ha-icon
          icon=${manualZonePause ? "mdi:hand-back-right-outline" : "mdi:pause"}
          aria-hidden="true"
        ></ha-icon>
        <span>${action?.multiple && !action.disabled ? action.text : label}</span>
      </span>
    </button>
    ${everyday ? nothing : renderPauseDialog(host, entityId, "timeline")}
  `;
}

function everydayOverridePeriod(
  host: OverviewViewHost, block: TimelinePauseBlock | TimelineBoostBlock, override: Record<string, unknown>,
  everyday: EverydayTimelinePresentation,
) {
  // The axis is clipped to today and rounded to minutes. Detail uses the actual dates shown in the card.
  const time = (value: unknown) => typeof value === "string" && everyday.eventTime?.(value);
  const start = time(override.started_at);
  const end = time(override.until);
  return "indefinite" in block && block.indefinite
    ? [start && `${host._t("pauseFrom")} ${start}`, host._t("overviewZoneUntilResumed")].filter(Boolean).join(" · ")
    : start && end ? `${start}–${end}` : timelineInterval(host, block);
}

function everydayPauseDetail(
  host: OverviewViewHost, block: TimelinePauseBlock, override: Record<string, unknown>,
  everyday: EverydayTimelinePresentation, manual: boolean,
) {
  const count = Number(override.pause_count);
  const behavior = !manual && pauseBehaviorKey(override);
  const heading = [
    host._t(manual ? "manualAdjustment" : "pauseActive"),
    behavior && host._t(behavior),
    manual && everyday.manualTarget,
    count > 1 && `${host._t("pauseReasons")}: ${count}`,
  ].filter(Boolean).join(" · ");
  return `${heading}\n${everydayOverridePeriod(host, block, override, everyday)}`;
}

export function overviewTimelineBlockLabel(
  host: OverviewViewHost,
  entityId: string,
  block: ScheduleBlock,
): string {
  return host._formatEventAction(overviewTimelineEvent(entityId, block));
}

function everydayTimelineBlockPresentation(
  host: OverviewViewHost,
  entityId: string,
  timelineBlock: Pick<ReadonlyTimelineBlock, "block" | "startMinute" | "endMinute">,
  everyday: EverydayTimelinePresentation,
  continuation?: string,
) {
  const { block } = timelineBlock;
  const off = block.action === ACTION_TURN_OFF || block.hvac_mode === "off";
  const mode = !off && !block.temperature_only && block.hvac_mode ? host._modeLabel(block.hvac_mode) : "";
  const setpoint = everydayTimelineSetpoint(block);
  const target = setpoint ? (setpoint[1] === undefined ? everyday.formatTemperature(setpoint[0])
    : formatOverviewRange(host, setpoint[0], setpoint[1], entityId, everyday.formatTemperature)) : "";
  const action = off ? host._t("plannedReturnEffectTurnOff")
    : block.action === ACTION_SET_HVAC_MODE ? host._t("everydayTimelineChangeMode")
    : block.action === ACTION_SET_CLIMATE_OPTIONS ? overviewTimelineBlockLabel(host, entityId, block)
    : host._t(block.temperature_only ? "temperatureOnly" : "setTemperature");
  const modeLabel = mode || host._t(block.temperature_only ? "temperatureOnly" : "keepMode");
  const label = target ? (everyday.labels === "mode" ? modeLabel : target)
    : block.action === ACTION_SET_HVAC_MODE && mode ? host._t("everydayTimelineSwitchMode", { mode }) : action;
  return {
    label,
    secondary: target && everyday.labels === "both" ? modeLabel : "",
    detail: [timelineInterval(host, timelineBlock), action, mode, target, continuation].filter(Boolean).join(" · "),
    color: everydayTimelineSetpointColor(setpoint, everyday.unit, everyday.colors),
  };
}

export function overviewTimelineBlockModeLabel(host: OverviewViewHost, entityId: string, block: ScheduleBlock): string {
  if (block.action === ACTION_TURN_OFF || block.hvac_mode === "off") {
    return "";
  }

  return host._formatEventMode(overviewTimelineEvent(entityId, block));
}

export function overviewTimelineBlockDetail(host: OverviewViewHost, entityId: string, block: ScheduleBlock): string {
  const label = overviewTimelineBlockLabel(host, entityId, block);
  const modeLabel = overviewTimelineBlockModeLabel(host, entityId, block);
  return [host._formatScheduleTime(block.start), label, modeLabel].filter(Boolean).join(" - ");
}

function overviewTimelineEvent(entityId: string, block: ScheduleBlock): ScheduleEvent {
  return {
    action: block.action,
    entity_id: entityId,
    hvac_mode: block.hvac_mode ?? null,
    ...(block.temperature_only ? { temperature_only: true } : {}),
    fan_mode: block.fan_mode ?? null,
    preset_mode: block.preset_mode ?? null,
    swing_mode: block.swing_mode ?? null,
    swing_horizontal_mode: block.swing_horizontal_mode ?? null,
    humidity: block.humidity ?? null,
    start: block.start,
    temperature: block.temperature ?? null,
    target_temp_low: block.target_temp_low ?? null,
    target_temp_high: block.target_temp_high ?? null,
    weekday: todayWeekday(),
    when: new Date().toISOString(),
  };
}

export function renderOverviewTimelineCarryOver(
  host: OverviewViewHost,
  entityId: string,
  carryOver: TimelineCarryOverBlock,
  everyday?: EverydayTimelinePresentation,
  presetColor?: string,
  span: Pick<ReadonlyTimelineBlock, "startMinute" | "endMinute" | "left" | "width"> = carryOver,
) {
  const continuation = host._t("timelineContinuesFrom", {
    day: host._shortWeekdayName(carryOver.sourceWeekday),
    time: host._formatScheduleTime(carryOver.block.start),
  });
  const presentation = everyday && everydayTimelineBlockPresentation(host, entityId, { ...carryOver, ...span }, everyday, continuation);
  const label = presentation ? presentation.label : overviewTimelineBlockLabel(host, entityId, carryOver.block);
  const modeLabel = presentation ? presentation.secondary : overviewTimelineBlockModeLabel(host, entityId, carryOver.block);
  const color = !presetColor && presentation?.color;
  const detail = presentation ? presentation.detail : [continuation, label, modeLabel].filter(Boolean).join(" - ");
  const blockClass = [
    "overview-timeline-block",
    "overview-timeline-carry-over",
    span.left === 0 ? "overview-timeline-start-edge" : "",
    `mode-${timelineModeClass(carryOver.block)}`,
    span.width < 12 ? "compact" : "",
    span.width < 6 ? "tiny" : "",
  ].filter(Boolean).join(" ");

  return html`
    <button
      class=${blockClass}
      type="button"
      data-setpoint-color=${color || nothing}
      data-preset-color=${presetColor || nothing}
      style=${overviewTimelineBlockStyle(span, presetColor, color || undefined, everyday)}
      title=${detail}
      aria-label=${detail}
      @click=${(event: Event) =>
        showTimelineBlockDetail(host, entityId, detail, span.left + span.width / 2, event, Boolean(everyday))}
    >
      ${everyday ? renderOverviewTimelineGraphic(label, modeLabel) : html`<span class="overview-timeline-block-main">
        <span class="overview-timeline-carry-source">${continuation}</span>
        <small class="overview-timeline-carry-target">${label}</small>
        ${modeLabel ? html`<small>${modeLabel}</small>` : nothing}
      </span>`}
    </button>
  `;
}

function overviewTimelineBlockStyle(
  block: { left: number; width: number }, presetColor?: string, setpointColor?: string,
  everyday?: EverydayTimelinePresentation, keepIcon = false,
) {
  const left = everyday && keepIcon ? `min(${block.left}%, 100% - 18px)` : `${block.left}%`;
  let position = `left: ${left}; width: ${block.width}%;`;
  // Center the label in the larger space beside the clock line while keeping the full block clickable.
  const marker = everyday?.markerLeft;
  if (marker !== undefined && marker > block.left && marker < block.left + block.width) {
    const fraction = (marker - block.left) / block.width;
    const side = fraction < 0.5 ? "left" : "right";
    position += `--marker-${side}: ${100 * Math.min(fraction, 1 - fraction)}%;`;
  }
  if (presetColor) return `${position}--velair-preset-color: ${presetColor};`;
  return setpointColor ? `${position}--everyday-timeline-color: ${setpointColor};` : position;
}

function renderAssistRangeMetric(
  host: OverviewViewHost,
  entityId: string,
  key: string,
  low: number,
  high: number,
  reference: unknown = nothing,
) {
  return html`<span class="overview-assist-metric"><small>${host._t(key as never)}</small><span class="preset-goal"><strong>${formatOverviewRange(host, low, high, entityId)}</strong>${reference}</span></span>`;
}

function renderOverviewTextMetric(label: string, value: string, reference: unknown = nothing) {
  return html`<span class="overview-zone-metric"><small>${label}</small><span class="preset-goal"><strong>${value}</strong>${reference}</span></span>`;
}

function formatOverviewRange(
  host: OverviewViewHost,
  low: number,
  high: number,
  entityId?: string,
  formatTemperature = (value: number) => host._formatTemperature(value, entityId),
): string {
  const formattedLow = formatTemperature(low).replace(/\s+[^\s]+$/, "");
  return `${formattedLow}–${formatTemperature(high)}`;
}

function timelineInterval(host: OverviewViewHost, block: { startMinute: number; endMinute: number }): string {
  const start = host._formatScheduleTime(timelineClockTime(block.startMinute));
  let endMinute = block.endMinute;
  if (endMinute === 1440) {
    const timeFormat = host.hass?.locale?.time_format;
    const clockUsesAmPm = timeFormat === "12" || (timeFormat !== "24" &&
      new Intl.DateTimeFormat(dateLocale(host._language()), { hour: "numeric" }).resolvedOptions().hour12);
    if (clockUsesAmPm) endMinute = 0;
  }
  return `${start}–${host._formatScheduleTime(timelineClockTime(endMinute))}`;
}

function showTimelineBlockDetail(
  host: OverviewViewHost, entityId: string, detail: string, anchor: number, event: Event, everyday: boolean,
) {
  if (everyday) host._showOverviewTimelineDetail(entityId, detail, anchor, event, true);
  else host._showOverviewTimelineDetail(entityId, detail, anchor, event);
}

function timelineClockTime(minute: number): string {
  const boundedMinute = Math.max(0, Math.min(1440, minute));
  const hours = Math.floor(boundedMinute / 60);
  const minutes = boundedMinute % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function overviewTimelineDetailPlacementClass(anchorPercent: number): string {
  if (anchorPercent >= 72) {
    return "align-end";
  }
  if (anchorPercent <= 28) {
    return "align-start";
  }
  return "align-center";
}

export function renderNextEvents(host: OverviewViewHost, zoneIds?: string[]) {
  const visible = zoneIds ? new Set(zoneIds) : undefined;
  const rows = overviewEffectiveNextEvents(asOverviewDataHost(host)).flatMap(row =>
    (host._data?.room_groups?.[row.entity_id]?.members ?? [row.entity_id])
      .filter(entityId => !visible || visible.has(entityId) || visible.has(row.entity_id))
      .map(entityId => ({ row, entityId })));
  const hasPreconditioning = rows.some(({ row }) => (row.phase === "preparation" && row.return_at) || (row.event?.target_when && row.event.target_when !== row.event.when));
  return html`<section class="next effective-next">
    ${rows.length ? html`${renderOverviewSectionHeading(host._t(rows.length === 1 ? "nextEvent" : "nextEvents"), "mdi:calendar-clock")}
      <div class=${`effective-event-list event-list${hasPreconditioning ? " has-preconditioning" : ""}`}><div class="effective-event-grid">${rows.map(({ row, entityId }) => renderEffectiveEvent(host, row, entityId))}</div></div>`
      : renderOverviewEmptyState(host._t("nextEvent"), "mdi:calendar-clock", host._t("noUpcomingEvent"))}
  </section>`;
}

function renderEffectiveEvent(host: OverviewViewHost, row: EffectiveNextEvent, entityId: string) {
  const labels = { scheduled: "nextEffectiveWeekly", preparation: "nextEffectivePreparation", arrival: "nextEffectiveArrival", suspended: "nextEffectiveSuspended" } as const;
  const mode = plannedReturnSetupName(host, row.target, row.mode_id);
  const event = row.event && row.when ? { ...row.event, when: row.when,
    target_when: row.phase === "preparation" ? row.return_at ?? row.event.target_when : row.phase === "arrival" ? null : row.event.target_when } : row.event;
  const name = host._friendlyEntityName(entityId);
  const dependency = event?.preconditioning_dependency;
  const dependencyReason = dependencyReasonDetailKeys[dependency?.reason_detail ?? ""]
    ?? dependencyReasonKeys[dependency?.reason ?? ""];
  const masterLabel = dependency ? host._t("preconditioningDependencyAssociation", {
    master: host._friendlyEntityName(dependency.master_entity_id),
  }) : "";
  const describeEvent = (value: ScheduleEvent) => [host._formatDateTime(value.when),
    value.target_when && value.target_when !== value.when ? host._t("plannedReturnArrival") + ": " + host._formatDateTime(value.target_when) : "",
    host._formatEventAction(value), host._formatEventMode(value)].filter(Boolean).join(" · ");
  const help = [host._t(labels[row.phase]),
    event && row.phase !== "suspended" ? describeEvent(event) : row.when ? host._formatDateTime(row.when) : "",
    row.source === "planned_return" && mode ? host._t("plannedReturnEffectiveSetup", { setup: mode }) : "",
    row.reason ? host._t(plannedReturnPreparationReasons[row.reason] ?? "plannedReturnPreparationReasonUnknown") : "",
    row.blocked_until ? host._t("nextEffectiveBlockedUntil", { time: host._formatDateTime(row.blocked_until) }) : "",
    row.phase === "suspended" && row.blocked_until ? host._t("nextEffectiveExpiryHelp") : "",
    row.source === "planned_return" && row.weekly_event ? `${host._t("nextEffectiveWeeklyReference")}: ${describeEvent(row.weekly_event)}` : "",
  ].filter(Boolean);
  return html`<div class="effective-event event" data-source=${row.source} data-phase=${row.phase} data-entity-id=${entityId} data-control-unit-id=${row.entity_id}>
    <div class="effective-event-identity event-identity"><button class="overview-climate-identity effective-event-schedule" type="button" title=${host._t("nextEventOpenSchedule", { name })} aria-label=${host._t("nextEventOpenSchedule", { name })} @click=${() => host._openNextEventSchedule?.(entityId, event?.weekday ?? row.weekly_event?.weekday, row.source === "planned_return" ? row.target ?? row.mode_id ?? "default" : undefined)}><strong class="overview-climate-name">${name}</strong>${renderGroupOwnership(host, entityId, true)}</button>${dependency ? html`<span class="effective-event-master">
        <span>${masterLabel}</span>
        ${dependencyReason ? renderInlineHelp(`next-event-master-${entityId}`, masterLabel, host._t(dependencyReason)) : nothing}
      </span>` : nothing}</div>
    <span class="effective-event-origin">${host._t(row.source === "planned_return" ? "nextEffectiveCompactReturn" : "nextEffectiveCompactSchedule")}</span>
    <div class="effective-event-body">
      ${row.phase === "suspended" ? html`<div class="event-details"><span class="event-time">${host._t("nextEffectiveCompactSuspended")}</span><strong class="event-target preset-goal"><span>—</span>${renderPresetReference(host._t.bind(host), row)}</strong><span class="event-mode">—</span></div>`
        : event ? renderEventDetails(host, event, false, row)
          : html`<div class="event-details"><span class="event-time">${row.when ? host._formatDateTime(row.when) : "—"}</span><strong class="event-target preset-goal"><span>${host._t("plannedReturnApplySetup")}</span>${renderPresetReference(host._t.bind(host), row)}</strong><span class="event-mode">—</span></div>`}
    </div>
    <span class="effective-event-help">${renderInlineHelp(`next-event-${entityId}`, host._t("nextEffectiveDetails", { name }), help)}</span>
  </div>`;
}

function renderOverviewSectionHeading(label: string, icon: string) {
  return html`
    <div class="overview-section-title section-heading">
      <ha-icon icon=${icon}></ha-icon>
      <span class="section-label">${label}</span>
    </div>
  `;
}

export function renderEvent(host: OverviewViewHost, event: ScheduleEvent) {
  return html`
    <div class="event">
      <div class="event-identity">
        <strong class="overview-climate-name">${host._friendlyEntityName(event.entity_id)}</strong>${renderEntityNameContext(host._data, host.hass, event.entity_id)}
      </div>
      ${renderEventDetails(host, event)}
    </div>
  `;
}

export function renderEventDetails(host: OverviewViewHost, event: ScheduleEvent, showDependency = true, preset?: PresetIdentity) {
  const hasPreconditioningTarget = Boolean(event.target_when && event.target_when !== event.when);
  const changed = Boolean(host._changedNextEventIds?.has(event.entity_id));
  const changeClass = changed
    ? `next-event-updated update-${host._nextEventChangeRevision % 2 === 0 ? "even" : "odd"}`
    : "";
  return html`
    <div class=${`event-details ${hasPreconditioningTarget ? "preconditioned" : ""}`}>
      ${hasPreconditioningTarget
        ? html`
            <span class="event-time event-time-sequence">
              <span class=${`event-time-flow ${changeClass}`}>
                <ha-icon
                  class="preconditioning-icon"
                  icon="mdi:clock-fast"
                  title=${host._t("preconditioning")}
                  aria-label=${host._t("preconditioning")}
                ></ha-icon>
                <span class="preconditioning-start">${host._formatDateTime(event.when)}</span>
                <ha-icon
                  class="preconditioning-arrow"
                  icon="mdi:arrow-left"
                  aria-hidden="true"
                ></ha-icon>
                <span class="target-time">${host._formatDateTime(String(event.target_when))}</span>
              </span>
            </span>
          `
        : html`
            <span class="event-time">
              <span class=${`event-time-flow event-time-single ${changeClass}`}><span class="target-time">${host._formatDateTime(event.when)}</span></span>
            </span>
          `}
      <strong class="event-target preset-goal"><span>${host._formatEventAction(event)}</span>${renderPresetReference(host._t.bind(host), preset)}</strong>
      <span class="event-mode">${host._formatEventMode(event)}</span>
      ${showDependency ? renderPreconditioningDependency(event.preconditioning_dependency, host._t.bind(host), host._formatDateTime.bind(host), event.preconditioning_dependency ? host._friendlyEntityName(event.preconditioning_dependency.master_entity_id) : undefined) : nothing}
    </div>
  `;
}

function renderOverviewEmptyState(label: string, icon: string, message: string) {
  return html`
    <div class="overview-empty-state">
      <ha-icon icon=${icon}></ha-icon>
      <div class="overview-empty-copy">
        <span class="section-label">${label}</span>
        <span class="overview-muted">${message}</span>
      </div>
    </div>
  `;
}

export function renderOverviewBoostStatus(
  host: OverviewViewHost,
  entityId: string,
  override?: Record<string, unknown>,
) {
  if (!override) {
    return nothing;
  }

  return html`
    <div class="overview-boost-status">
      <ha-icon icon="mdi:lightning-bolt"></ha-icon>
      <div>
        <strong>${host._t("boostActive")}</strong>
        <span>${boostDetailText(asOverviewDataHost(host), entityId, override)}</span>
      </div>
    </div>
  `;
}

export function renderSchedulerControls(host: OverviewViewHost) {
  return html`
    <details class="scheduler-menu">
      <summary
        title=${host._t("schedulerControls")}
        aria-label=${host._t("schedulerControls")}
        @click=${host._handleSchedulerMenuToggle}
      >
        <ha-icon icon="mdi:tune"></ha-icon>
      </summary>
      <div class="scheduler-actions">
        <button class="dialog-close" type="button" title=${host._t("dismiss")} @click=${host._closeSchedulerMenu}>
          <ha-icon icon="mdi:close"></ha-icon>
        </button>
        <div class="pause-action-group">
          <label class="pause-duration-field">
            <span class="label">${host._t("pauseDuration")}</span>
            <input
              type="number"
              min="1"
              step="1"
              .value=${String(host._pauseDurationMinutes)}
              @input=${(event: Event) => {
                host._pauseDurationMinutes = Math.max(1, Math.round(Number(host._inputValue(event)) || 1));
              }}
            />
          </label>
          <button
            class="command-button warning"
            type="button"
            ?disabled=${host._controlAction === "pause"}
            @click=${() => host._pauseScheduler(false)}
          >
            <ha-icon icon="mdi:pause"></ha-icon>
            <span>${host._t("pause")}</span>
          </button>
        </div>
        <div class="scheduler-secondary-actions">
          <button
            class="command-button danger"
            type="button"
            ?disabled=${host._controlAction === "pause"}
            @click=${() => host._pauseScheduler(true)}
          >
            <ha-icon icon="mdi:stop"></ha-icon>
            <span>${host._t("stop")}</span>
          </button>
          <button
            class="command-button"
            type="button"
            ?disabled=${host._controlAction === "resume"}
            @click=${host._resumeScheduler}
          >
            <ha-icon icon="mdi:play"></ha-icon>
            <span>${host._t("resume")}</span>
          </button>
        </div>
      </div>
    </details>
  `;
}

export function renderOverviewSchedulerControls(host: OverviewViewHost) {
  const canResume = host._canResumeScheduler();
  return html`
    <div class="overview-controls">
      <label class="overview-pause-control">
        <span class="overview-pause-input">
          <input
            type="number"
            min="1"
            step="1"
            aria-label=${host._t("pauseDuration")}
            .value=${String(host._pauseDurationMinutes)}
            @input=${(event: Event) => {
              host._pauseDurationMinutes = Math.max(1, Math.round(Number(host._inputValue(event)) || 1));
            }}
          />
          <span class="overview-pause-unit">min</span>
          <button
            class="overview-inline-button warning"
            type="button"
            title=${host._t("pause")}
            aria-label=${host._t("pause")}
            ?disabled=${host._controlAction === "pause"}
            @click=${() => host._pauseScheduler(false, { showSuccess: false })}
          >
            <ha-icon icon="mdi:pause"></ha-icon>
          </button>
        </span>
      </label>
      <button
        class="overview-inline-button danger"
        type="button"
        title=${host._t("stop")}
        aria-label=${host._t("stop")}
        ?disabled=${host._controlAction === "pause"}
        @click=${() => host._pauseScheduler(true, { showSuccess: false })}
      >
        <ha-icon icon="mdi:stop"></ha-icon>
      </button>
      <button
        class="overview-inline-button resume"
        type="button"
        title=${host._t("resume")}
        aria-label=${host._t("resume")}
        ?disabled=${!canResume || host._controlAction === "resume"}
        @click=${() => host._resumeScheduler({ showSuccess: false })}
      >
        <ha-icon icon="mdi:play"></ha-icon>
      </button>
    </div>
  `;
}

export function renderPauseProgress(host: OverviewViewHost) {
  const expiresAt = host._pauseExpirationMs();
  if (!expiresAt || expiresAt <= Date.now()) {
    return nothing;
  }

  const remainingMs = Math.max(0, expiresAt - Date.now());
  const progress = host._pauseProgressPercent(expiresAt);
  return html`
    <div class="pause-progress">
      <div>
        <span>${host._t("pauseRemaining")}: ${host._formatRemaining(remainingMs)}</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style=${`width: ${progress}%;`}></div>
      </div>
    </div>
  `;
}

function renderGroupOwnership(host: OverviewViewHost, entityId: string, subtitle = false) {
  const owner = controlUnitId(host._data, entityId);
  if (owner === entityId) return nothing;
  const group = host._friendlyEntityName(owner);
  const description = host._t("roomGroupControlledBy", { group });
  return html`<span class=${subtitle ? "overview-group-ownership overview-group-subtitle" : "overview-group-ownership"} title=${description}>${subtitle ? group : description}</span>`;
}
