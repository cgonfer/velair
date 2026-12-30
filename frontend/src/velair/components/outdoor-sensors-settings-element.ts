import { LitElement, css, html, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { guard } from "lit/directives/guard.js";
import { keyed } from "lit/directives/keyed.js";
import { repeat } from "lit/directives/repeat.js";
import { VelairApiClient } from "../api/client";
import { backendErrorMessage } from "../domain/backend-errors";
import { comfortSensorOptions } from "../domain/comfort";
import { outdoorAssignments, type OutdoorAssignment } from "../domain/outdoor-assignments";
import { entityName } from "../domain/entity-name";
import { controlUnitLabel, orderedControlUnitIds } from "../domain/control-units";
import type { VelairViewHost } from "../host-types";
import { cardStyles } from "../styles/card-styles";
import { roomGroupsStyles } from "../styles/room-groups-styles";
import { fontSize, fontWeight } from "../styles/typography";
import type { TranslationKey } from "../translations";
import type { ApplyOutdoorSensorsRequest, ScheduleResponse } from "../types";
import { isDialogBackdropEvent, observePanelDialogAlignment, showPanelModal } from "../views/panel-dialog-alignment";
import { renderSettingsDisclosure } from "../views/settings-disclosure";

type Feature = keyof ReturnType<typeof outdoorAssignments>;
type AssignmentDraft = ReturnType<typeof outdoorAssignments> & {
  feature: Feature;
  revision: number;
  selected: Map<OutdoorAssignment, boolean>;
};

export class VelairOutdoorSensorsSettings extends LitElement {
  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) data?: ScheduleResponse;
  @property({ attribute: false }) saving = false;
  @state() private _draft?: AssignmentDraft;
  @state() private _busy = false;
  @state() private _error = "";
  @state() private _applied = false;
  private _stopAlignment?: () => void;

  static styles = [cardStyles, roomGroupsStyles, css`
    :host { min-width: 0; }
    .room-group-copy { margin: 0; }
    .room-group-field select { text-overflow: ellipsis; }
    .settings-disclosure { background: var(--secondary-background-color); }
    .command-button[data-action="apply-to-zones"] { justify-self: start; width: auto; max-width: 100%; }
    .documentation-dialog {
      max-height: calc(100vh - 32px);
      max-height: calc(100dvh - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
      overflow-wrap: anywhere;
    }
    .editor-content { display: flex; flex-direction: column; min-height: 0; }
    .editor-content > :not(.sensor-ids-dialog-body) { flex-shrink: 0; }
    .sensor-ids-dialog-body {
      min-height: 0; overflow-y: auto; overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch; scroll-padding-top: 56px;
    }
    .documentation-dialog .room-group-copy { margin: 0 0 12px; font-size: ${fontSize.action}; }
    .documentation-dialog .note { margin: 10px 6px 0; font-size: ${fontSize.secondary}; }
    .documentation-dialog .schedule-source-selector {
      grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 12px; gap: 8px;
    }
    .schedule-source-selector > button { padding: 10px; min-height: 44px; }
    .schedule-source-selector > button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -3px; }
    .feature-header, .zone-row {
      display: grid; align-items: center;
      grid-template-columns: minmax(0, 1fr) repeat(var(--readings), clamp(82px, 26%, 116px));
      padding-inline-start: 10px;
    }
    .feature-header {
      position: sticky; top: 0; z-index: 1;
      background: var(--secondary-background-color); border-radius: 8px;
      color: var(--secondary-text-color); font-size: ${fontSize.secondary}; font-weight: ${fontWeight.semibold};
      min-height: 44px;
    }
    .metric { text-align: center; padding-block: 4px; }
    .zone-row { min-height: 52px; }
    .zone-row + .zone-row { border-top: 1px solid var(--divider-color); }
    .zone-name { font-weight: ${fontWeight.medium}; line-height: 1.4; padding-block: 6px; }
    .choice {
      display: flex; justify-content: center; align-items: center; min-height: 44px; gap: 8px;
      cursor: pointer; touch-action: manipulation;
    }
    .choice input[type=checkbox] {
      accent-color: var(--primary-color); flex: 0 0 18px; height: 18px; width: 18px;
      min-height: 0; padding: 0; margin: 0; box-sizing: border-box;
    }
    .linked { flex-direction: column; gap: 2px; color: var(--secondary-text-color); cursor: default; }
    .linked small { font-size: ${fontSize.compact}; text-align: center; }
    .local {
      display: flex; gap: 6px; align-items: center; justify-content: start; grid-column: 1 / -1;
      color: var(--secondary-text-color); font-size: ${fontSize.secondary}; padding: 0 6px 8px 0;
    }
    .local ha-icon { --mdc-icon-size: 16px; flex: none; }
    .local.choice { padding-block: 0; }
    .select-all { justify-content: start; color: var(--primary-text-color); font-size: ${fontSize.action}; }
    .documentation-dialog-footer { gap: 8px; margin-top: 8px; border-top: 1px solid var(--divider-color); }
    .documentation-dialog-footer [role=status] { display: grid; gap: 2px; flex: 1 1 0; min-width: 0; }
    .documentation-dialog-footer strong { color: var(--primary-text-color); font-size: ${fontSize.action}; }
    .documentation-dialog-footer .command-button { min-height: 44px; }
    @media (max-width: 480px), (max-height: 450px) {
      .documentation-dialog { padding: 10px; }
      .schedule-source-selector > button { padding: 8px; gap: 6px; font-size: ${fontSize.action}; }
      .feature-header, .zone-row { padding-inline-start: 6px; }
      .sensor-ids-dialog .documentation-dialog-footer { padding-top: 6px; }
    }
    @media (max-width: 370px) {
      .schedule-source-selector > button { grid-template-columns: 1fr; text-align: center; }
      .schedule-source-selector > button > ha-icon { display: none; }
      .select-all { gap: 4px; font-size: ${fontSize.secondary}; }
    }
    @media (max-height: 500px) {
      .editor-content { display: block; overflow-y: auto; overscroll-behavior: contain; }
      .feature-header { position: static; }
      .sensor-ids-dialog-body { overflow: visible; }
    }
  `];

  disconnectedCallback() {
    this._stopAlignment?.();
    super.disconnectedCallback();
  }

  private _t(key: TranslationKey, values?: Record<string, string | number>) {
    return this.host!._t(key, values);
  }

  private get _blocked() {
    return this._busy || this.saving || !this.host?.hass || this.data?.temperature_migration?.required
      || this.data?.configuration_revision === undefined;
  }

  private get _dialog() { return this.renderRoot.querySelector<HTMLDialogElement>("dialog"); }

  private async _open() {
    if (this._blocked) return;
    this._error = "";
    this._applied = false;
    this._draft = { ...outdoorAssignments(this.data!), feature: "comfort", selected: new Map(), revision: this.data!.configuration_revision! };
    await this.updateComplete;
    const dialog = this._dialog;
    if (!dialog || !showPanelModal(dialog)) {
      this._draft = undefined;
      this._error = this._t("outdoorSensorsOpenError");
      return;
    }
    this._stopAlignment = observePanelDialogAlignment(dialog, this, "member-dialog");
  }

  private _close() {
    if (this._busy) return;
    this._dialog?.close();
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    this._draft = undefined;
    this._error = "";
    // Saving temporarily disables the trigger. Restore focus after Lit reenables it.
    void this.updateComplete.then(() => {
      if (!this._draft && this.isConnected) {
        this.renderRoot.querySelector<HTMLButtonElement>("[data-action=apply-to-zones]")?.focus({ preventScroll: true });
      }
    });
  }

  private async _save(send: (api: VelairApiClient) => Promise<ScheduleResponse>) {
    if (this._blocked || !this.host?.hass) return;
    this._busy = true;
    this._applied = false;
    this._error = "";
    try {
      const response = await send(new VelairApiClient(this.host.hass));
      if ((response.configuration_revision ?? 0) >= (this.data?.configuration_revision ?? 0)
          && this.host._isScheduleResponseCurrent?.(response) !== false) {
        this.host._applyScheduleData(response);
        this.data = response;
      }
    } catch (error) {
      this._error = (error as { code?: string })?.code === "revision_conflict"
        ? this._t("outdoorSensorsStale") : backendErrorMessage(error, this._t("unableSaveSettings"));
      return;
    } finally { this._busy = false; }
    if (this._draft) {
      this._close();
      this._applied = true;
    }
  }

  private _selector(kind: "temperature" | "humidity") {
    const sensors = this.data?.settings?.outdoor_sensors;
    const revision = this.data?.configuration_revision;
    const key = `${kind}_entity_id` as const;
    const value = sensors?.[key] ?? "";
    const change = (event: Event) => {
      const select = event.currentTarget as HTMLSelectElement;
      const outdoor_sensors = {
        temperature_entity_id: sensors?.temperature_entity_id ?? null,
        humidity_entity_id: sensors?.humidity_entity_id ?? null,
        [key]: select.value || null,
      };
      // Keep the displayed selection in sync with confirmed settings, including failed saves.
      select.value = value;
      void this._save(api => api.updateSettings({ outdoor_sensors }, revision));
    };
    return html`<label class="room-group-field">
      <span class="label">${this._t(kind === "temperature" ? "outdoorSensorTemperature" : "outdoorSensorHumidity")}</span>
      <span class="select-wrap"><select data-setting=${key} .value=${value} ?disabled=${this._blocked} @change=${change}>
        <option value="" .selected=${!value}>${this._t("none")}</option>
        ${guard([this.host?.hass?.states, value], () =>
          repeat(comfortSensorOptions(this.host?.hass, value, kind), option => option.entityId, option => html`
            <option value=${option.entityId} .selected=${value === option.entityId}>
              ${option.label === option.entityId ? option.label : `${option.label} · ${option.entityId}`}
            </option>`))}
      </select></span>
    </label>`;
  }

  protected render() {
    if (!this.host || !this.data) return nothing;
    const sensors = this.data.settings?.outdoor_sensors;
    const zones = orderedControlUnitIds(this.data);
    const configured = sensors?.temperature_entity_id || sensors?.humidity_entity_id;
    return html`${renderSettingsDisclosure("outdoor-sensors", "mdi:weather-partly-cloudy", this._t("outdoorSensors"), html`
      <p class="room-group-copy">${this._t("outdoorSensorsHelp")}</p>
      ${this._selector("temperature")}
      ${this._selector("humidity")}
      <button type="button" class="command-button primary compact" data-action="apply-to-zones"
        ?disabled=${this._blocked || !configured || !zones.length} @click=${this._open}>
        ${this._t("outdoorSensorsApply")}
      </button>
      ${this._draft ? nothing : this._error
        ? html`<span role="alert" class="room-group-error">${this._error}</span>`
        : this._applied ? html`<span role="status">${this._t("outdoorSensorsApplied")}</span>` : nothing}
    `)}${this._draft ? this._editor(this._draft) : nothing}`;
  }

  private _select(choices: OutdoorAssignment[], checked: boolean, replace = false) {
    if (this._blocked || !this._draft) return;
    const selected = new Map(this._draft.selected);
    for (const choice of choices) {
      if (!checked) selected.delete(choice);
      else selected.set(choice, choice.custom.length > 0 && replace);
    }
    this._draft = { ...this._draft, selected };
    this._error = "";
  }

  private _metric(choice: OutdoorAssignment) {
    return this._t(choice.field === "comfort_humidity" ? "comfortHumidity" : "comfortOutdoorTemperatureComparison");
  }

  private _reading(choice: OutdoorAssignment, name: string, draft: AssignmentDraft) {
    const { zone, field, available, custom } = choice;
    const linked = !available && !custom.length;
    return html`<label class="choice ${linked ? "linked" : ""}">
      <input type="checkbox" data-zone=${zone} data-field=${field}
        aria-label=${[name, this._metric(choice), linked ? this._t("outdoorSensorsLinked") : ""].filter(Boolean).join(" · ")}
        aria-describedby=${custom.length ? `local-${zone}-${field}` : nothing}
        .checked=${linked || draft.selected.has(choice)} ?disabled=${this._blocked || linked}
        @change=${(event: Event) => this._select([choice], (event.currentTarget as HTMLInputElement).checked, !available)}>
      ${linked ? html`<small>${this._t("outdoorSensorsLinked")}</small>` : nothing}
    </label>`;
  }

  private _localSensor(choice: OutdoorAssignment, name: string, draft: AssignmentDraft) {
    const { zone, field, available, custom } = choice;
    if (!custom.length) return nothing;
    const ids = [...new Set(custom)];
    const sensors = ids.map(id => entityName(this.host?.hass, id, undefined, this.data)).join(", ");
    const replace = this._t("outdoorSensorsReplace", { sensors });
    const details = html`<ha-icon aria-hidden="true"
        icon=${field === "comfort_humidity" ? "mdi:water-percent" : "mdi:thermometer"}></ha-icon>
      <span id=${`local-${zone}-${field}`} title=${ids.join(", ")}>${draft.selected.has(choice) ? replace : sensors}</span>`;
    // A group can have both unassigned members and members with local overrides.
    if (!available || !draft.selected.has(choice)) return html`<div class="local">${details}</div>`;
    return html`<label class="choice local">
      <input type="checkbox" data-zone=${zone} data-replace=${field}
        aria-label=${[name, this._metric(choice), replace].join(" · ")}
        .checked=${draft.selected.get(choice)} ?disabled=${this._blocked}
        @change=${(event: Event) => this._select([choice], true, (event.currentTarget as HTMLInputElement).checked)}>
      ${details}
    </label>`;
  }

  private _section(draft: AssignmentDraft) {
    const { feature, selected } = draft;
    const choices = draft[feature];
    const eligible = choices.filter(choice => choice.available || choice.custom.length);
    const all = eligible.length > 0 && eligible.every(choice =>
      selected.has(choice) && (!choice.custom.length || selected.get(choice)));
    const rows = new Map<string, OutdoorAssignment[]>();
    for (const choice of choices) {
      const row = rows.get(choice.zone) ?? [];
      row.push(choice);
      rows.set(choice.zone, row);
    }
    const columns = rows.values().next().value ?? [];
    const title = this._t(feature);
    return html`<section aria-label=${title} style=${`--readings: ${columns.length}`}>
      <div class="feature-header">
        <label class="choice select-all">
          <input type="checkbox" data-all=${feature} aria-label=${`${this._t("outdoorSensorsSelectAll")} · ${title}`}
            .checked=${all} .indeterminate=${!all && eligible.some(choice => selected.has(choice))}
            ?disabled=${this._blocked || !eligible.length}
            @change=${(event: Event) => this._select(eligible, (event.currentTarget as HTMLInputElement).checked, true)}>
          <span>${this._t("outdoorSensorsSelectAll")}</span>
        </label>
        ${columns.map(choice => html`<span class="metric">${this._metric(choice)}</span>`)}
      </div>
      ${repeat([...rows], ([id]) => id, ([id, readings]) => {
        const name = controlUnitLabel(this.data!, this.host?.hass, id);
        return html`<div class="zone-row">
          <span class="zone-name">${name}</span>
          ${readings.map(choice => this._reading(choice, name, draft))}
          ${readings.map(choice => this._localSensor(choice, name, draft))}
        </div>`;
      })}
    </section>`;
  }

  private _featureButton(feature: Feature, draft: AssignmentDraft, count: number) {
    const active = draft.feature === feature;
    return html`<button type="button" class=${active ? "active" : ""} data-feature=${feature}
      aria-pressed=${String(active)} @click=${() => { this._draft = { ...draft, feature }; }}>
      <ha-icon aria-hidden="true" icon=${feature === "comfort" ? "mdi:home-thermometer" : "mdi:timer-outline"}></ha-icon>
      <span><strong>${this._t(feature)}</strong><small>${this._t("outdoorSensorsPreview", { count })}</small></span>
    </button>`;
  }

  private _editor(draft: AssignmentDraft) {
    const data = this.data!;
    const stale = draft.revision !== data.configuration_revision;
    const error = stale ? this._t("outdoorSensorsStale") : this._error;
    const showFeatures = draft.preconditioning.length > 0;
    const assignments: ApplyOutdoorSensorsRequest["assignments"] = [];
    const counts = { comfort: 0, preconditioning: 0 };
    let replacements = 0;
    for (const [choice, replace_custom] of draft.selected) {
      assignments.push({ zone_id: choice.zone, field: choice.field, replace_custom });
      const replaced = replace_custom ? choice.custom.length : 0;
      replacements += replaced;
      counts[choice.field === "preconditioning_temperature" ? "preconditioning" : "comfort"] += choice.available + replaced;
    }
    const count = counts.comfort + counts.preconditioning;
    return html`<dialog class="documentation-dialog sensor-ids-dialog room-group-member-dialog"
      aria-labelledby="outdoor-editor-title" aria-busy=${String(this._busy)}
      @click=${(event: MouseEvent) => { if (isDialogBackdropEvent(event)) this._close(); }}
      @cancel=${(event: Event) => { event.preventDefault(); this._close(); }}>
      <header class="documentation-dialog-header">
        <h2 id="outdoor-editor-title">${this._t("outdoorSensorsApply")}</h2>
        <button type="button" class="documentation-close" aria-label=${this._t("close")} ?disabled=${this._busy}
          @click=${this._close}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
      </header>
      <div class="editor-content">
        <p class="room-group-copy">${this._t("outdoorSensorsIntro")}</p>
        ${showFeatures ? html`<div class="schedule-source-selector" role="group" aria-label=${this._t("outdoorSensorsApply")}>
          ${this._featureButton("comfort", draft, counts.comfort)}
          ${this._featureButton("preconditioning", draft, counts.preconditioning)}
        </div>` : html`<h3>${this._t("comfort")}</h3>`}
        ${keyed(draft.feature, html`<div class="sensor-ids-dialog-body">
          ${this._section(draft)}
          ${draft.feature === "comfort" && draft.comfort.some(choice => data.room_groups?.[choice.zone])
            ? html`<p class="room-group-copy note">${this._t("outdoorSensorsGroup")}</p>` : nothing}
          ${(!showFeatures || draft.feature === "preconditioning") && data.settings.outdoor_sensors?.temperature_entity_id
            && Object.values(data.zones).some(zone => zone.execution?.type === "external")
            ? html`<p class="room-group-copy note">${this._t("outdoorSensorsExternal")}</p>` : nothing}
        </div>`)}
      </div>
      ${error ? html`<span role="alert" class="room-group-error">${error}</span>` : nothing}
      <footer class="documentation-dialog-footer">
        <span role="status">
          <strong>${this._t("outdoorSensorsPreview", { count })}</strong>
          ${replacements ? html`<span>${this._t("outdoorSensorsReplacements", { count: replacements })}</span>` : nothing}
        </span>
        <button type="button" class="command-button secondary compact" ?disabled=${this._busy} @click=${this._close}>${this._t("cancel")}</button>
        <button type="button" class="command-button primary compact" ?disabled=${this._blocked || stale || !count}
          @click=${() => this._save(api => api.applyOutdoorSensors({ expected_revision: draft.revision, assignments }))}>${this._t("apply")}</button>
      </footer>
    </dialog>`;
  }
}

if (!customElements.get("velair-outdoor-sensors-settings")) {
  customElements.define("velair-outdoor-sensors-settings", VelairOutdoorSensorsSettings);
}
