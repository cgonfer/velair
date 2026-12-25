import { html, nothing } from "lit";
import { VELAIR_LOADING_ICON_URL } from "../constants";
import type { VelairViewHost } from "../host-types";

export function everydayMinHeight(host: VelairViewHost) {
  const config = host._config;
  return `--everyday-min-height: ${230 + (config.everyday_show_timeline === false ? 0 : 68)
    + (config.everyday_show_next_event === false ? 0 : 42)}px`;
}

function logo(size: number) {
  return html`<img src=${VELAIR_LOADING_ICON_URL} alt="" width=${size} height=${size}>`;
}

export function renderEverydayConnection(host: VelairViewHost) {
  const failed = host._snapshotStatus === "unavailable" || host._snapshotStatus === "timed-out";
  return html`<div class="everyday-status everyday-connection" style=${everydayMinHeight(host)}
    role="status" aria-live="polite" ?data-loading=${!failed}>
    ${failed ? html`
      ${logo(72)}
      <strong>${host._t("everydayVelairUnavailable")}</strong>
      <span>${host._t("everydayConnectionFailed")}</span>
      <button type="button" @click=${() => host._retrySchedule()}>
        <ha-icon icon="mdi:refresh" aria-hidden="true"></ha-icon>${host._t("navigationRetry")}
      </button>` : host._showInitialLoading || host._data ? html`
      ${logo(76)}
      <strong>Velair</strong>
      <span>${host._t("everydayConnecting")}</span>` : nothing}
  </div>`;
}

export function renderThermostatStatus(host: VelairViewHost, waiting: boolean, single: boolean) {
  return html`<div class="everyday-status" role="status" aria-live="polite" ?data-loading=${waiting}>
    ${waiting ? html`
      ${logo(60)}
      <strong>${host._t(single ? "everydayWaitingThermostat" : "everydayWaitingThermostats")}</strong>` : html`
      <ha-icon icon="mdi:thermometer-off" aria-hidden="true"></ha-icon>
      <strong>${host._t("everydayThermostatUnavailable")}</strong>
      <span>${host._t("everydayThermostatRecovery")}</span>`}
  </div>`;
}
