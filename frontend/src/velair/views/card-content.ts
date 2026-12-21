import { controlUnitIds, controlUnitZone, everydayClimateEntityIds, filteredPhysicalClimateIds } from "../domain/control-units";
import { html, nothing } from "lit";
import type { VelairViewHost } from "../host-types";
import type { ScheduleResponse, ScheduleZone, VelairCardView } from "../types";
import type { ActiveSetupControls } from "../types";
import { VELAIR_LOADING_ICON_URL } from "../constants";
import { incompatibleScheduleTargetCount } from "../domain/schedule-compatibility";
import { everydayThermostatTransition } from "../domain/everyday-climate";
import { renderNoticeStack } from "./notice-view";
import { renderEverydayConnection } from "./everyday-availability";
import { operationStatusIsVisible, renderOperationStatus } from "./operation-status-view";
import { renderComfortView, type ComfortViewOptions } from "./comfort-view";
import {
  renderOverviewActiveBoosts,
  renderNextEvents,
  renderOverviewSummary,
  renderOverviewTimelines,
  renderOverviewZones,
} from "./overview-view";
import { renderPreconditioningView } from "./preconditioning-view";
import { renderPlannedReturn } from "./planned-return-view";
import { renderSchedulesView } from "./schedule-view";
import { renderSensorsView, type RoomSensorViewOptions } from "./sensors-view";
import { renderSettingsView } from "./settings-view";
import { renderSupplyControlView } from "./supply-control-view";
import { renderRoomGroupsView } from "./room-groups-view";
import { renderDiagnosticsView } from "./diagnostics-view";
import { renderTemplatesView } from "./templates-view";
import "../components/profiles-view-element";
import { renderClimateCard } from "./climate-card-view";
import "../components/shared-demand-live-element";

type CardContentHost = VelairViewHost;

export function renderCardContent(host: CardContentHost) {
  const view = host._effectiveView();
  if (view === "climate-everyday" && (!host._data || host._snapshotStatus)) {
    return html`<ha-card><div class="card" data-view=${view}>${renderEverydayConnection(host)}</div></ha-card>`;
  }
  const showOperationStatus = !host._hasExternalConfig || view === "active-setup";
  const zoneIds = host._orderedZoneIds(controlUnitIds(host._data));
  const visibleZoneIds = host._visibleZoneIds(host._data?.configured_entities ?? []);
  const selectedEntity = host._selectedEntity && visibleZoneIds.includes(host._selectedEntity)
    ? host._selectedEntity
    : visibleZoneIds[0];
  const selectedZone = selectedEntity ? controlUnitZone(host._data, selectedEntity) : undefined;
  const incompatibleTargets = host._data && !host._data.temperature_migration.required
    ? incompatibleScheduleTargetCount(
      host._data.zones,
      (entityId) => host._entityTemperatureLimits(entityId),
      (entityId) => host._entityTemperatureStep(entityId),
    )
    : 0;

  return html`
    <ha-card>
      <div
        class=${host._schedulerMenuOpen ? "card scheduler-dialog-open" : "card"}
        data-view=${view}
      >
        ${host._schedulerMenuOpen
          ? html`<button class="card-scrim" type="button" @click=${host._closeSchedulerMenu}></button>`
          : nothing}

        ${showOperationStatus
          && host._data?.operation_status
          && operationStatusIsVisible(
            host._data.operation_status,
            host._dismissedOperationId,
          )
          ? renderOperationStatus(host, host._data.operation_status)
          : nothing}
        ${renderNoticeStack(host, host._noticeStackEntries?.() ?? [
          ...(host._saveMessage ? [{ id: "success", type: "success" as const, message: host._saveMessage }] : []),
          ...(host._error ? [{ id: "error", type: "error" as const, message: host._error }] : []),
        ])}
        ${host._showInitialLoading && host._loading && !host._data
          ? html`
              <div class="initial-loading" role="status" aria-live="polite">
                <img
                  class="initial-loading-logo"
                  src=${VELAIR_LOADING_ICON_URL}
                  alt=""
                  width="40"
                  height="40"
                >
                <div class="initial-loading-copy">
                  <strong>Velair</strong>
                  <span>${host._t("loading")}</span>
                </div>
              </div>
            `
          : nothing}
        ${host._data?.temperature_migration?.required
          ? html`
              <div class="temperature-migration-banner" role="alert">
                <ha-icon icon="mdi:thermometer-alert"></ha-icon>
                <div>
                  <strong>${host._t("temperatureMigrationRequired")}</strong>
                  <span>${host._t(
                    host._data?.temperature_migration?.reason === "legacy_celsius_upgrade_reset_required"
                      ? "temperatureLegacyResetStopped"
                      : "temperatureMigrationStopped",
                  )}</span>
                </div>
              </div>
            `
          : nothing}
        ${host._data?.operation_recovery
          ? html`
              <div class="temperature-migration-banner" role="alert">
                <ha-icon icon="mdi:database-alert"></ha-icon>
                <div>
                  <strong>${host._t("operationRecoveryRequired")}</strong>
                  <span>${host._t("operationRecoveryDescription")}</span>
                </div>
              </div>
            `
          : nothing}
        ${incompatibleTargets
          ? html`
              <div class="temperature-migration-banner" role="alert">
                <ha-icon icon="mdi:calendar-alert"></ha-icon>
                <div>
                  <strong>${host._t("incompatibleScheduleTargets")}</strong>
                  <span>${host._t("incompatibleScheduleTargetsDescription", { count: incompatibleTargets })}</span>
                </div>
              </div>
            `
          : nothing}

        ${host._data ? renderViewContent(host, view, zoneIds, visibleZoneIds, selectedEntity, selectedZone) : nothing}
      </div>
    </ha-card>
  `;
}

function renderViewContent(
  host: CardContentHost,
  view: VelairCardView,
  zoneIds: string[],
  visibleZoneIds: string[],
  selectedEntity?: string,
  selectedZone?: ScheduleZone,
) {
  const physicalZoneIds = host._orderedZoneIds(filteredPhysicalClimateIds(host._data, host._config?.entities));
  if (view === "supply-live") {
    const supplies = host._data?.settings.shared_demand_groups ?? [];
    const supply = supplies.find(item => item.id === host._config.supply_id);
    if (!supply) return html`<div class="notice" role="status">${host._t(host._config.supply_id ? "supplyLiveCardSupplyUnavailable" : supplies.length ? "supplyLiveCardChooseSupply" : "supplyLiveCardNoSupplies")}</div>`;
    return html`<velair-shared-demand-live .host=${host} .hass=${host.hass} .supply=${supply}
      .supplyTemperatureUnit=${host._data?.temperature_unit} .embedded=${true} .heading=${host._config.title}
      .visibility=${{ header: host._config.supply_show_header, connection: host._config.supply_show_connection,
        switchState: host._config.supply_show_switch_state, roomCount: host._config.supply_show_room_count,
        legend: host._config.supply_show_legend, demandDescription: host._config.supply_show_demand_description }}
    ></velair-shared-demand-live>`;
  }
  if (host._data?.temperature_migration?.required && view !== "settings" && view !== "diagnostics") {
    return html`<div class="notice">${host._t(
      host._data.temperature_migration.reason === "legacy_celsius_upgrade_reset_required"
        ? "temperatureLegacyResetStopped"
        : "temperatureMigrationStopped",
    )}</div>`;
  }
  if (view === "overview") {
    return html`
      ${renderOverviewSummary(host, zoneIds)}
      ${renderCompactActiveSetup(host)}
      ${renderOverviewActiveBoosts(host, visibleZoneIds)}
      ${renderNextEvents(host, host._orderedZoneIds(filteredPhysicalClimateIds(host._data, host._config?.entities)))}
      ${renderOverviewTimelines(host, physicalZoneIds)}
      ${renderOverviewZones(host, physicalZoneIds)}
    `;
  }

  if (view === "climate") {
    return renderClimateCard(host, selectedEntity);
  }

  if (view === "climate-everyday") {
    return html`<velair-everyday-climate
      .host=${host}
      .hass=${host.hass}
      .data=${host._data}
      .entityIds=${everydayClimateEntityIds(host._data, host._config)}
      .thermostatTransition=${everydayThermostatTransition(host._config.everyday_thermostat_transition)}
      .now=${host._currentTimelineNow()}
    ></velair-everyday-climate>`;
  }

  if (view === "modes" || view === "profiles") {
    return html`<velair-profiles-view
      workspace="modes"
      .hass=${host.hass}
      .data=${host._data}
      @profile-data-changed=${(event: CustomEvent<ScheduleResponse>) => host._applyScheduleData(event.detail, { forceDraft: false })}
      @profile-error=${(event: CustomEvent<string | null>) => host._showError(event.detail ?? undefined)}
      @profile-success=${(event: CustomEvent<string>) => host._showSuccess(event.detail)}
    ></velair-profiles-view>`;
  }

  if (view === "overview-status") {
    return renderOverviewSummary(host, zoneIds);
  }

  if (view === "active-setup") {
    return renderCompactActiveSetup(host);
  }

  if (view === "overview-boosts") {
    return renderOverviewActiveBoosts(host, visibleZoneIds);
  }

  if (view === "overview-events") {
    return renderNextEvents(host, host._orderedZoneIds(filteredPhysicalClimateIds(host._data, host._config?.entities)));
  }

  if (view === "overview-timeline") {
    return renderOverviewTimelines(host, physicalZoneIds);
  }

  if (view === "overview-zones") {
    return renderOverviewZones(host, physicalZoneIds);
  }

  if (view === "schedules") {
    return renderSchedulesView(host, visibleZoneIds, selectedEntity, selectedZone);
  }

  if (view === "templates") {
    return renderTemplatesView(host, selectedEntity);
  }

  if (view === "supply-control") {
    return renderSupplyControlView(host);
  }

  if (view === "room-groups") {
    return renderRoomGroupsView(host);
  }

  if (view === "sensors") {
    return renderSensorsView(host, visibleZoneIds, roomSensorViewOptions(host));
  }

  if (view === "comfort") {
    return renderComfortView(host, host._orderedZoneIds(filteredPhysicalClimateIds(host._data, host._config.entities)), comfortViewOptions(host));
  }

  if (view === "planned-return") {
    return host._hasExternalConfig ? renderPlannedReturn(host, false, true) : renderPlannedReturn(host);
  }

  if (view === "preconditioning") {
    return renderPreconditioningView(host, visibleZoneIds);
  }

  if (view === "diagnostics") {
    return renderDiagnosticsView(host);
  }

  if (view === "settings") {
    return renderSettingsView(host, visibleZoneIds);
  }

  return renderOverviewSummary(host, zoneIds);
}

function renderCompactActiveSetup(host: CardContentHost) {
  return html`<velair-profiles-view
    compact
    .activeSetupControls=${activeSetupControls(host._config?.active_setup_controls)}
    .hass=${host.hass}
    .data=${host._data}
    @profile-data-changed=${(event: CustomEvent<ScheduleResponse>) => host._applyScheduleData(event.detail, { forceDraft: false })}
    @profile-error=${(event: CustomEvent<string | null>) => host._showError(event.detail ?? undefined)}
    @profile-success=${(event: CustomEvent<string>) => host._showSuccess(event.detail)}
  ></velair-profiles-view>`;
}

function activeSetupControls(value?: string): ActiveSetupControls {
  return value === "modes" || value === "profiles" ? value : "both";
}

function comfortViewOptions(host: CardContentHost): ComfortViewOptions {
  return {
    showCo2: host._config.show_comfort_co2 !== false,
    showConfiguration: host._config.show_comfort_configuration !== false,
    showHumidity: host._config.show_comfort_humidity !== false,
    showTemperature: host._config.show_comfort_temperature !== false,
  };
}

function roomSensorViewOptions(host: CardContentHost): RoomSensorViewOptions {
  return {
    showAssistSwitch: host._config.show_room_assist_switch !== false,
    showDeadband: host._config.show_room_assist_deadband !== false,
    showDebounce: host._config.show_room_assist_debounce !== false,
    showLiveStatus: host._config.show_room_assist_live_status !== false,
    showMaxDelta: host._config.show_room_assist_max_delta !== false,
    showRoomSensor: host._config.show_room_assist_sensor !== false,
  };
}
