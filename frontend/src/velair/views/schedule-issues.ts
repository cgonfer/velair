import { html, nothing } from "lit";
import { join } from "lit/directives/join.js";
import { controlUnitLabel } from "../domain/control-units";
import { scheduleIssueMessage, scheduleIssueSummary } from "../domain/schedule-issues";
import type { VelairViewHost } from "../host-types";
import type { ScheduleIssue } from "../types";

function navigate(event: Event, name: string) {
  event.currentTarget?.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
}

export function renderScheduleIssueNotice(host: VelairViewHost) {
  const summary = scheduleIssueSummary(host._data?.schedule_issues);
  if (!summary || host._hasExternalConfig) return nothing;
  return html`<div class="schedule-issue-notice">
    <ha-icon icon="mdi:alert-outline"></ha-icon>
    <span>${scheduleIssueMessage(summary.count, host._t.bind(host))}</span>
    <button class="command-button" type="button" @click=${(e: Event) => navigate(e, "velair-open-schedule-issues")}>
      ${host._t("scheduleIssuesOpen")}
    </button>
  </div>`;
}

function renderDestination(host: VelairViewHost, issue: ScheduleIssue) {
  if (host._hasExternalConfig) return nothing;
  const preset = issue.preset_key;
  const template = issue.template_link_mode === "full" ? issue.template_key : undefined;
  const key = preset ? "scheduleIssuePreset" : template ? "scheduleIssueTemplate" : "scheduleIssueEdit";
  return html`<button class="command-button" type="button" @click=${(event: Event) => {
    if (!host._data?.schedule_issues?.includes(issue)) return;
    if (preset) host._editPreset?.(preset);
    else host._openResourceUsage?.(issue);
  }}><ha-icon icon="mdi:pencil-outline"></ha-icon>${host._t(key)}</button>`;
}

export function renderScheduleIssues(host: VelairViewHost) {
  const data = host._data;
  const summary = scheduleIssueSummary(data?.schedule_issues);
  if (!summary || !data) return nothing;
  const fmt = new Intl.NumberFormat(host._language(), { maximumFractionDigits: 6 });
  const profiles = new Map(data.profiles?.map(p => [p.key, p.name]));
  const presets = new Map(data.block_presets?.map(p => [p.key, p.name]));
  const templates = new Map(data.templates?.map(t => [t.key, t.name]));
  function target(t: ScheduleIssue) {
    const target = fmt.format(t.value) + " " + t.unit;
    return t.field === "temperature" ? target : host._t(t.field === "target_temp_low" ? "scheduleIssueLow" : "scheduleIssueHigh", { target });
  }
  return html`<details class="schedule-issues" open>
    <summary>
      <ha-icon icon="mdi:alert-outline"></ha-icon>
      <strong>${host._t("scheduleIssuesTitle")}<small>${scheduleIssueMessage(summary.count, host._t.bind(host))}</small></strong>
      <ha-icon icon="mdi:chevron-down"></ha-icon>
    </summary>
    ${summary.groups.map(({ issue, targets, days }) => {
      const source = issue.profile_key ? [host._t("diagnosticsProfile"), profiles.get(issue.profile_key)].join(" · ") : host._t("modeDefault");
      const shared = issue.preset_key ? presets.get(issue.preset_key)
        : issue.template_link_mode === "full" && issue.template_key ? templates.get(issue.template_key) : undefined;
      return html`<div class="schedule-issue-row">
        <div><strong>${controlUnitLabel(data, host.hass, issue.entity_id)}</strong><small>${source}</small></div>
        <div>${days.map(day => host._weekdayName(day)).join(", ")}<small>${issue.start}${issue.hvac_mode ? " · " + host._modeLabel(issue.hvac_mode) : nothing}</small></div>
        <div><strong>${join(targets.map(t => html`<span class="schedule-issue-target">${target(t)}</span>`), " · ")}</strong><small>${host._t("scheduleIssueRange", {
          minimum: fmt.format(issue.minimum), maximum: fmt.format(issue.maximum), unit: issue.unit,
        })}</small></div>
        ${renderDestination(host, issue)}
        ${shared ? html`<small class="schedule-issue-shared">${shared} · ${host._t("scheduleIssueShared")}</small>` : nothing}
      </div>`;
    })}
  </details>`;
}
