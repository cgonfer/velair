import { html, nothing } from "lit";
import { ref } from "lit/directives/ref.js";
import { EVERYDAY_CLIMATE_PAUSE_ID } from "../constants";
import { dialogMatchesPauses, samePause, zonePauses } from "../controllers/overview-pause-removal";
import { CLIMATE_CARD_PAUSE_ACTIONS } from "../domain/climate-card-actions";
import { activeClimateProfileZoneEffect } from "../domain/climate-profiles";
import { MANUAL_ADJUSTMENT_PAUSE_ID } from "../domain/climate-card-controls";
import { controlUnitId, controlUnitName } from "../domain/control-units";
import type { OverviewPauseDialog, VelairViewHost } from "../host-types";
import type { ZonePauseReason } from "../types";
import { isDialogBackdropEvent, showPanelModal } from "./panel-dialog-alignment";

type Source = OverviewPauseDialog["source"];

function reasonName(host: VelairViewHost, reason: ZonePauseReason) {
  if (reason.pause_id === EVERYDAY_CLIMATE_PAUSE_ID) return host._t("zonePauseEveryday");
  return reason.pause_id ?? host._t("zonePauseManual");
}

function resumeBlocker(host: VelairViewHost, owner: string) {
  const data = host._data;
  const zone = data?.zones[owner];
  const status = data?.zone_runtime?.[owner];
  if (zone?.enabled === false) return host._t("manualUnavailableDisabled");
  if (data?.global?.mode && data.global.mode !== "auto") return host._t("manualUnavailableScheduler");
  if (activeClimateProfileZoneEffect(data, owner)?.zone.behavior === "pause") return host._t("manualUnavailableProfilePause");
  if (status?.control_mode === "manual" || zone?.pauses?.some(r => r.pause_id === MANUAL_ADJUSTMENT_PAUSE_ID)) {
    return host._t("zonePauseManualRemains");
  }
  if (status?.manual_adjustment_unavailable_reason === "unavailable") return host._t("manualUnavailableClimate");
  return undefined;
}

export function pauseAction(host: VelairViewHost, entityId: string, source: Source, reasons: ZonePauseReason[]) {
  const owner = controlUnitId(host._data, entityId);
  const name = controlUnitName(host._data, host.hass, owner);
  const multiple = reasons.length > 1;
  const opensDialog = source === "timeline" || multiple;
  const blocker = multiple ? undefined : resumeBlocker(host, owner);
  const action = opensDialog ? "manage" : blocker ? "remove" : "resume";
  const pending = host._overviewPauseRemoval?.pendingRemoval(owner);
  const disabled = !!pending || !!host._manualControlActions?.[owner] || !!host._manualControlActions?.[entityId];
  const label = host._t(opensDialog ? "zonePauseManageLabel" : blocker ? "zonePauseRemoveLabel" : "zonePauseResumeLabel", { name });
  const description = [label, !multiple && reasonName(host, reasons[0]),
    host._data?.room_groups?.[owner] && host._t("zonePauseGroup"), blocker].filter(Boolean).join(" · ");
  return {
    action, multiple, disabled, description,
    text: host._t(opensDialog ? "zonePauseManage" : blocker ? "remove" : "resume"),
    undo: pending?.entityId === entityId && pending.source === source ? countdown(host, owner, "zone") : nothing,
    activate(event: Event) {
      event.stopPropagation();
      if (disabled) return;
      host._clearOverviewTimelineDetail();
      if (opensDialog) {
        host._overviewPauseDialog = {
          entityId, source, owner, trigger: event.currentTarget as HTMLElement,
          singleReason: multiple ? undefined : reasons[0],
        };
      } else {
        host._overviewPauseRemoval.start(entityId, owner, reasons[0], "zone");
      }
    },
  };
}

export function renderPauseAction(host: VelairViewHost, entityId: string, reasonId: string, reasons: ZonePauseReason[]) {
  const { action, multiple, disabled, description, text, undo, activate } = pauseAction(host, entityId, "zone", reasons);
  return html`
    <small class="manual-control-reason zone-pause-actions" id=${reasonId}>
      ${undo !== nothing ? undo : html`
        <button type="button" class="zone-pause-link" data-pause-action=${action}
          aria-label=${description} title=${description}
          aria-haspopup=${multiple ? "dialog" : nothing} ?disabled=${disabled} @click=${activate}>
          <span class="zone-pause-status">
            <ha-icon icon="mdi:pause-circle-outline" aria-hidden="true"></ha-icon>
            ${multiple ? host._t("zonePauseCount", { count: reasons.length }) : host._t("pauseActive")}
          </span>
          <span class="zone-pause-action">
            <ha-icon icon=${multiple ? "mdi:tune-variant" : action === "resume" ? "mdi:play" : "mdi:close"} aria-hidden="true"></ha-icon>
            ${text}
          </span>
        </button>`}
    </small>
  `;
}

function countdown(host: VelairViewHost, owner: string, placement: "zone" | "dialog") {
  let unsubscribe: (() => void) | undefined;
  const timer = ref(element => {
    unsubscribe?.();
    if (!element) return;
    unsubscribe = host._overviewPauseRemoval.watch(owner, seconds => {
      element.textContent = host._t("zonePauseCountdown", { seconds });
    });
  });
  return html`
    <span class="zone-pause-countdown">
      <span role="timer" ${timer}></span>
      <button type="button" class="zone-pause-undo" data-pause-action="undo"
        @click=${() => host._overviewPauseRemoval.cancel(owner)}>
        <ha-icon icon="mdi:undo" aria-hidden="true"></ha-icon>${host._t("quickBoostUndo")}
      </button>
      ${placement === "dialog" ? html`
        <small class="zone-pause-hint">
          <ha-icon icon="mdi:information-outline" aria-hidden="true"></ha-icon>
          ${host._t("zonePauseCloseCancels")}
        </small>` : nothing}
      <span class="notice-progress-track" aria-hidden="true"><span class="notice-progress-fill"></span></span>
    </span>`;
}

function showPauseDialog(element?: Element) {
  if (!(element instanceof HTMLDialogElement)) return;
  queueMicrotask(() => {
    if (element.isConnected && !element.open && !showPanelModal(element)) element.open = true;
  });
}

export function renderPauseDialog(host: VelairViewHost, entityId: string, source: Source) {
  const state = host._overviewPauseDialog;
  if (!state || state.entityId !== entityId || state.source !== source) return nothing;
  const { owner, selected, trigger, singleReason } = state;
  const reasons = zonePauses(host, entityId);
  if (!dialogMatchesPauses(state, reasons) || owner !== controlUnitId(host._data, entityId)) return nothing;
  const hint = singleReason ? resumeBlocker(host, owner) : host._t("zonePauseRemaining");
  const resume = singleReason && !hint;
  const name = controlUnitName(host._data, host.hass, owner);
  const grouped = !!host._data?.room_groups?.[owner];
  const busy = !!host._manualControlActions?.[owner];
  const pending = host._overviewPauseRemoval.pendingRemoval(owner)?.reason;
  const stale = selected && !reasons.some(r => samePause(r, selected));
  const close = (event: Event) => {
    if (pending) host._overviewPauseRemoval.cancel(owner);
    const dialog = (event.currentTarget as HTMLElement).closest("dialog");
    if (dialog?.open) dialog.close?.();
    host._overviewPauseDialog = undefined;
    trigger.focus({ preventScroll: true });
  };
  const choose = (reason?: ZonePauseReason) => {
    host._overviewPauseDialog = { ...state, selected: reason };
  };
  const remove = (reason: ZonePauseReason) => {
    if (busy || pending) return;
    if (!singleReason) choose();
    host._overviewPauseRemoval.start(entityId, owner, reason, "dialog");
  };
  return html`
    <dialog class="documentation-dialog zone-pause-dialog" autofocus aria-label=${host._t("zonePauseManageLabel", { name })}
      ${ref(showPauseDialog)}
      @cancel=${close} @click=${(event: MouseEvent) => { if (isDialogBackdropEvent(event)) close(event); }}>
      <div class="documentation-dialog-header">
        <h2>${name}</h2>
        <button type="button" class="documentation-close" data-pause-action="close" aria-label=${host._t("dismiss")} @click=${close}>
          <span aria-hidden="true"><ha-icon icon="mdi:close"></ha-icon></span>
        </button>
      </div>
      ${grouped ? html`<p>${host._t("zonePauseGroup")}</p>` : nothing}
      ${stale ? html`<p role="status">${host._t("zonePauseChanged")}</p>` : reasons.map(reason => {
        const action = CLIMATE_CARD_PAUSE_ACTIONS.find(option => option.value === reason.action);
        const label = reasonName(host, reason);
        const confirming = !!singleReason || (selected && samePause(reason, selected));
        const removing = pending && samePause(reason, pending);
        return html`
          <div class="zone-pause-item" ?data-selected=${confirming || removing}>
            <div class="zone-pause-info">
              <ha-icon icon="mdi:pause-circle-outline" aria-hidden="true"></ha-icon>
              <strong>${label}</strong>
              <small>${action ? host._t(action.label) : reason.action}${reason.until
                ? html` · ${host._t("pauseTo")} ${host._formatDateTime(reason.until)}` : nothing}</small>
            </div>
            ${removing ? countdown(host, owner, "dialog") : confirming ? html`
              <div class="zone-pause-confirm">
                ${hint ? html`<div class="notice external-execution-notice">
                  <ha-icon icon="mdi:information-outline" aria-hidden="true"></ha-icon>
                  <span>${hint}</span>
                </div>` : nothing}
                <div class="zone-pause-dialog-actions">
                  <button type="button" class="command-button secondary" data-pause-action="cancel" ?disabled=${busy}
                    @click=${singleReason ? close : () => choose()}>${host._t("cancel")}</button>
                  <button type="button" class=${resume ? "command-button primary" : "command-button danger"}
                    data-pause-action="confirm" ?disabled=${busy} @click=${() => remove(reason)}>${host._t(resume ? "resume" : "remove")}</button>
                </div>
              </div>
            ` : html`
              <button type="button" class="command-button secondary" data-pause-action="remove"
                ?disabled=${busy || !!pending || !!selected}
                aria-label=${host._t("zonePauseRemoveLabel", { name: label })}
                @click=${() => choose(reason)}>${host._t("remove")}</button>
            `}
          </div>`;
      })}
    </dialog>
  `;
}
