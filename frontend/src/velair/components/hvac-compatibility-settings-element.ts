import { LitElement, html, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { VelairApiClient } from "../api/client";
import { backendErrorMessage } from "../domain/backend-errors";
import { entityArea, entityName } from "../domain/entity-name";
import { compatibilityStatuses, type CompatibilityStatus } from "../domain/hvac-compatibility";
import { resourceId } from "../domain/resource-id";
import type { VelairViewHost } from "../host-types";
import { cardStyles } from "../styles/card-styles";
import { hvacCompatibilityStyles } from "../styles/hvac-compatibility-styles";
import { roomGroupsStyles } from "../styles/room-groups-styles";
import type { TranslationKey } from "../translations";
import type { HomeAssistant, HvacCompatibilityGroup, ScheduleResponse } from "../types";
import { renderAddListButton } from "../views/add-list-button";
import { renderEmptyLibrary } from "../views/empty-library";
import { dismissDisconnectedInlineHelp, dismissInlineHelpWithin } from "../views/inline-help";
import { isDialogBackdropEvent, observePanelDialogAlignment, showPanelModal } from "../views/panel-dialog-alignment";
import { renderSettingsDisclosure } from "../views/settings-disclosure";

/** Physical climates are selected independently of the room's schedule owner. */
export class VelairHvacCompatibilitySettings extends LitElement {
  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) data?: ScheduleResponse;
  @property({ attribute: false }) saving = false;
  @state() private _draft?: HvacCompatibilityGroup;
  @state() private _busy = false;
  @state() private _error = "";
  private _original?: HvacCompatibilityGroup;
  private _revision?: number;
  private _stopAlignment?: () => void;

  static styles = [cardStyles, roomGroupsStyles, hvacCompatibilityStyles];

  disconnectedCallback() {
    dismissInlineHelpWithin(this);
    this._stopAlignment?.();
    super.disconnectedCallback();
  }

  protected updated() { dismissDisconnectedInlineHelp(); }

  private _t(key: TranslationKey, values?: Record<string, string | number>) {
    return this.host!._t(key, values);
  }

  private get _groups() { return this.data?.settings?.hvac_compatibility_groups ?? []; }
  private get _blocked() { return this._busy || this.saving || !this.host?.hass || this.data?.temperature_migration?.required; }
  private get _climates() { return (this.data?.configured_entities ?? []).filter(id => id.startsWith("climate.")); }
  private get _dialog() { return this.renderRoot.querySelector<HTMLDialogElement>("dialog"); }

  private async _open(group?: HvacCompatibilityGroup) {
    if (this._blocked) return;
    this._error = "";
    this._revision = this.data?.configuration_revision;
    this._original = group;
    this._draft = group ?? { id: resourceId(), name: "", members: [], enabled: true, notifications: true };
    await this.updateComplete;
    const dialog = this._dialog;
    if (!dialog || !showPanelModal(dialog)) {
      this._draft = undefined;
      this._error = this._t("hvacCompatibilityDialogError");
      return;
    }
    this._stopAlignment = observePanelDialogAlignment(dialog, this, "member-dialog");
    dialog.querySelector<HTMLInputElement>("[data-field=name]")?.focus();
  }

  private _close() {
    if (this._busy) return;
    this._dialog?.close();
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    this._draft = undefined;
    this._error = "";
  }

  private _patch(value: Partial<HvacCompatibilityGroup>) {
    if (!this._draft || this._blocked) return;
    this._draft = { ...this._draft, ...value };
    this._error = "";
  }

  private _validate(group: HvacCompatibilityGroup): TranslationKey | undefined {
    if (!group.name) return "roomGroupNameRequired";
    if (group.name.length > 100) return "sharedDemandNameTooLong";
    const others = this._groups.filter(item => item.id !== this._original?.id);
    if (others.some(item => item.name.toLowerCase() === group.name.toLowerCase())) return "hvacCompatibilityDuplicateName";
    const members = new Set(group.members);
    if (members.size < 2) return "roomGroupMinimumMembers";
    const available = new Set(this._climates);
    if (members.size !== group.members.length || group.members.some(id => !available.has(id))
      || others.some(item => item.id === group.id || item.members.some(id => members.has(id)))) {
      return "hvacCompatibilityStale";
    }
  }

  private async _save(remove?: HvacCompatibilityGroup) {
    const source = remove ?? this._draft;
    if (!this.host?.hass || this._blocked || !source) return;
    const group = { ...source, name: source.name.trim() };
    const revision = this._draft ? this._revision : this.data?.configuration_revision;
    const stale = this._draft ? "hvacCompatibilityStale" : "hvacCompatibilityListStale";
    if (revision === undefined || this.data?.configuration_revision !== revision) {
      this._error = this._t(stale);
      return;
    }
    if (remove) {
      if (!window.confirm(this._t("hvacCompatibilityRemove", { name: group.name }))) return;
    } else {
      const error = this._validate(group);
      if (error) {
        this._error = this._t(error);
        if (error === "hvacCompatibilityStale") return;
        const target = error === "roomGroupMinimumMembers" ? "input[type=checkbox]:enabled:not(:checked)" : "[data-field=name]";
        await this.updateComplete;
        this._dialog?.querySelector<HTMLInputElement>(target)?.focus();
        return;
      }
    }
    const groups = remove ? this._groups.filter(item => item.id !== group.id)
      : this._original ? this._groups.map(item => item.id === group.id ? group : item) : [...this._groups, group];
    this._busy = true;
    try {
      const response = await new VelairApiClient(this.host.hass).updateSettings({ hvac_compatibility_groups: groups }, revision);
      if ((response.configuration_revision ?? 0) >= (this.data?.configuration_revision ?? 0)
        && this.host._isScheduleResponseCurrent?.(response) !== false) {
        this.host._applyScheduleData(response);
        this.data = response;
      }
    } catch (error) {
      this._error = (error as { code?: string })?.code === "revision_conflict"
        ? this._t(stale) : backendErrorMessage(error, this._t("unableSaveSettings"));
      return;
    } finally { this._busy = false; }
    this._close();
  }

  private _name(id: string) { return entityName(this.host?.hass, id, undefined, this.data); }

  private _status(status?: CompatibilityStatus, groupId?: string) {
    if (!status) return nothing;
    const key = status === "conflict" ? "hvacCompatibilityConflict" : status === "ok" ? "hvacCompatibilityOk" : status;
    return html`<span class="sensor-status-pill ${status}" id=${groupId ? `group-status-${groupId}` : nothing}>${this._t(key)}</span>`;
  }

  protected render() {
    if (!this.host || !this.data) return nothing;
    const groups = this._groups;
    const assigned = new Set(groups.flatMap(group => group.members));
    const canAdd = this._climates.filter(id => !assigned.has(id)).length >= 2;
    const addDisabled = canAdd ? this._blocked : {
      id: "hvac-add-help",
      label: this._t("hvacCompatibilityAddHelp"),
      reason: this._t("hvacCompatibilityNoSpace"),
    };
    const add = () => this._open();
    const addLabel = this._t("hvacCompatibilityAdd");
    const { statuses, overall } = compatibilityStatuses(groups, this.hass ?? this.host.hass);
    const heading = html`<span class="group-heading">${this._t("hvacCompatibility")}${this._status(overall)}</span>`;
    return renderSettingsDisclosure("hvac-compatibility", "mdi:air-conditioner", heading, html`
      <p class="room-group-copy">${this._t("hvacCompatibilityDescription")}</p>
      ${repeat(groups, group => group.id, group => html`
        <div class="group-row template-item">
          <button type="button" class="group-edit" data-edit=${group.id} ?disabled=${this._blocked}
            aria-label=${this._t("hvacCompatibilityEditNamed", { name: group.name })} title=${this._t("hvacCompatibilityEdit")}
            aria-describedby=${group.enabled ? `group-status-${group.id} group-info-${group.id}` : `group-info-${group.id}`}
            @click=${() => this._open(group)}>
            <span class="group-details">
              <strong>${group.name}</strong>
              <span class="room-group-copy" id=${`group-info-${group.id}`}>${this._t(group.enabled ? "hvacCompatibilityStatusEnabled" : "hvacCompatibilityStatusDisabled")} · ${group.members.map(id => this._name(id)).join(", ")}</span>
            </span>
            ${this._status(statuses.get(group.id), group.id)}
          </button>
          <button type="button" class="icon-button danger block-delete" data-remove=${group.id} ?disabled=${this._blocked}
            aria-label=${this._t("hvacCompatibilityRemoveNamed", { name: group.name })} title=${this._t("remove")}
            @click=${() => this._save(group)}><ha-icon icon="mdi:trash-can" aria-hidden="true"></ha-icon></button>
        </div>`)}
      ${!groups.length ? renderEmptyLibrary({
        message: this._t("hvacCompatibilityEmpty"),
        addLabel, onAdd: add, disabled: addDisabled,
      }) : renderAddListButton(addLabel, add, addDisabled, "add")}
      ${this._draft ? this._editor(this._draft)
        : this._error ? html`<span role="alert" class="room-group-error">${this._error}</span>` : nothing}
    `);
  }

  private _members(group: HvacCompatibilityGroup) {
    const owners = new Map(this._groups.filter(item => item.id !== group.id).flatMap(item => item.members.map(id => [id, item.name] as const)));
    const selected = new Set(group.members);
    return html`<section class="members" role="group" aria-labelledby="members-title" aria-describedby="members-help">
      <div class="members-heading">
        <strong id="members-title">${this._t("hvacCompatibilityUnits")}</strong>
        <span class="sensor-status-pill" role="status">${this._t("roomGroupMembersSelected", { count: selected.size })}</span>
      </div>
      <p class="room-group-copy" id="members-help">${this._t("hvacCompatibilityMembers")}</p>
      <div class="member-list">
        ${this._climates.map(id => {
          const owner = owners.get(id);
          const area = entityArea(this.host?.hass, id)?.name;
          return html`<label class="room-group-member-choice">
            <input type="checkbox" .value=${id} .checked=${selected.has(id)} ?disabled=${this._blocked || !!owner}
              @change=${(event: Event) => this._patch({ members: (event.target as HTMLInputElement).checked
                ? [...group.members, id] : group.members.filter(member => member !== id) })}>
            <span>${this._name(id)}<small>${area ? area + " · " : ""}${id}</small></span>
            ${owner ? html`<small class="assignment">${this._t("roomGroupAssignedTo", { group: owner })}</small>` : nothing}
          </label>`;
        })}
      </div>
    </section>`;
  }

  private _editor(group: HvacCompatibilityGroup) {
    return html`<dialog class="documentation-dialog room-group-member-dialog" aria-labelledby="hvac-editor-title"
        @click=${(event: MouseEvent) => { if (isDialogBackdropEvent(event)) this._close(); }}
        @cancel=${(event: Event) => { event.preventDefault(); this._close(); }}>
      <header class="documentation-dialog-header">
        <ha-icon icon="mdi:air-conditioner" aria-hidden="true"></ha-icon>
        <h2 id="hvac-editor-title">${this._t(this._original ? "hvacCompatibilityEdit" : "hvacCompatibilityAdd")}</h2>
        <button type="button" class="documentation-close" aria-label=${this._t("close")} ?disabled=${this._busy}
          @click=${this._close}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
      </header>
      <div class="dialog-body">
        <label class="room-group-field">
          <strong>${this._t("hvacCompatibilityName")}</strong>
          <input data-field="name" required maxlength="100" .value=${group.name} ?disabled=${this._blocked}
            placeholder=${this._t("hvacCompatibilityNameExample")}
            @input=${(event: Event) => this._patch({ name: (event.target as HTMLInputElement).value })}>
        </label>
        ${this._members(group)}
        <div class="monitoring-options">
          ${this._switch(group, "enabled", "hvacCompatibilityMonitor")}
          ${this._switch(group, "notifications", "hvacCompatibilityNotifications")}
        </div>
      </div>
      ${this._error ? html`<span role="alert" class="room-group-error">${this._error}</span>` : nothing}
      <footer class="documentation-dialog-footer room-group-review-footer">
        ${this._original ? html`<button type="button" class="command-button danger compact" ?disabled=${this._blocked}
            @click=${() => this._save(this._original)}>${this._t("remove")}</button>` : nothing}
        <button type="button" class="command-button secondary compact" ?disabled=${this._busy}
          @click=${this._close}>${this._t("cancel")}</button>
        <button type="button" class="command-button primary compact" ?disabled=${this._blocked}
          @click=${() => this._save()}>${this._t(this._busy ? "saving" : "save")}</button>
      </footer>
    </dialog>`;
  }

  private _switch(group: HvacCompatibilityGroup, field: "enabled" | "notifications", label: TranslationKey) {
    const help = field === "enabled" ? "hvacCompatibilityMonitorHelp" : "hvacCompatibilityNotificationsHelp";
    const disabled = this._blocked || (field === "notifications" && !group.enabled);
    return html`<div class="setting">
      <ha-icon icon=${field === "enabled" ? "mdi:pulse" : "mdi:bell-outline"} aria-hidden="true"></ha-icon>
      <span><strong>${this._t(label)}</strong><small id=${help}>${this._t(help)}</small></span>
      <ha-switch data-field=${field} aria-label=${this._t(label)} aria-describedby=${help}
        .checked=${group[field]} ?disabled=${disabled}
        @change=${(event: Event) => {
          if (!disabled) this._patch({ [field]: (event.target as HTMLInputElement).checked });
        }}></ha-switch>
    </div>`;
  }
}

if (!customElements.get("velair-hvac-compatibility-settings")) {
  customElements.define("velair-hvac-compatibility-settings", VelairHvacCompatibilitySettings);
}
