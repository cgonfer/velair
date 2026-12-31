import type { ReactiveController, ReactiveControllerHost } from "lit";
import { MANUAL_ADJUSTMENT_PAUSE_ID } from "../domain/climate-card-controls";
import { controlUnitId, controlUnitZone } from "../domain/control-units";
import { asVelairViewHost, type OverviewPauseDialog, type VelairViewHost } from "../host-types";
import type { ZonePauseReason } from "../types";

export const PAUSE_UNDO_MS = 5000;

type PendingRemoval = {
  reason: ZonePauseReason;
  entityId: string;
  source: "zone" | "dialog";
  deadline: number;
  counters: Set<(seconds: number) => void>;
  timer?: number;
};

/** Global, Profile and Manual adjustment pauses have separate controls. */
export function zonePauses(host: VelairViewHost, entityId: string): ZonePauseReason[] {
  const zone = controlUnitZone(host._data, entityId);
  if (zone?.execution?.type === "external" || host._data?.temperature_migration?.required) return [];
  return (zone?.pauses ?? []).filter(reason => reason.pause_id !== MANUAL_ADJUSTMENT_PAUSE_ID);
}

export function samePause(a: ZonePauseReason, b: ZonePauseReason): boolean {
  return a.started_at === b.started_at && a.action === b.action
    && a.pause_id === b.pause_id && a.until === b.until;
}

/** A changing list must never turn a removal into an unconfirmed final resume. */
export function dialogMatchesPauses(dialog: OverviewPauseDialog, reasons: ZonePauseReason[]): boolean {
  return dialog.singleReason
    ? reasons.length === 1 && samePause(reasons[0], dialog.singleReason)
    : reasons.length > 1;
}

/** Undo cancels a pending command. It never recreates someone else's pause. */
export class OverviewPauseRemoval implements ReactiveController {
  private readonly pending = new Map<string, PendingRemoval>();

  constructor(private readonly host: ReactiveControllerHost) {
    host.addController(this);
  }

  pendingRemoval(owner: string): Readonly<Pick<PendingRemoval, "reason" | "source" | "entityId">> | undefined {
    return this.pending.get(owner);
  }

  watch(owner: string, update: (seconds: number) => void): (() => void) | undefined {
    const item = this.pending.get(owner);
    if (!item) return;
    item.counters.add(update);
    update(Math.max(1, Math.ceil((item.deadline - Date.now()) / 1000)));
    return () => item.counters.delete(update);
  }

  start(entityId: string, owner: string, reason: ZonePauseReason, source: PendingRemoval["source"]): void {
    if (this.pending.has(owner)) return;
    const item: PendingRemoval = {
      entityId, source, reason: { ...reason }, deadline: Date.now() + PAUSE_UNDO_MS, counters: new Set(),
    };
    if (!this.current(owner, item)) return;
    this.pending.set(owner, item);
    this.host.requestUpdate();
    this.tick(owner, item);
  }

  cancel(owner: string): void {
    window.clearTimeout(this.pending.get(owner)?.timer);
    if (this.pending.delete(owner)) this.host.requestUpdate();
  }

  hostDisconnected(): void {
    for (const item of this.pending.values()) window.clearTimeout(item.timer);
    this.pending.clear();
  }

  hostUpdated(): void {
    const host = asVelairViewHost(this.host);
    const dialog = host._overviewPauseDialog;
    if (dialog && (!dialog.trigger.isConnected || controlUnitId(host._data, dialog.entityId) !== dialog.owner
      || !dialogMatchesPauses(dialog, zonePauses(host, dialog.entityId)))) {
      this.cancel(dialog.owner);
      host._overviewPauseDialog = undefined;
      dialog.trigger.focus({ preventScroll: true });
    }
    for (const [owner, item] of this.pending) {
      if (!item.counters.size || !this.current(owner, item)) this.cancel(owner);
    }
  }

  private current(owner: string, { entityId, reason, source }: PendingRemoval): boolean {
    const host = asVelairViewHost(this.host);
    const reasons = zonePauses(host, entityId);
    const dialog = host._overviewPauseDialog;
    return controlUnitId(host._data, entityId) === owner
      && (source !== "dialog" || (dialog?.entityId === entityId && dialogMatchesPauses(dialog, reasons)))
      && (!reason.until || Date.parse(reason.until) > Date.now())
      && reasons.some(candidate => samePause(reason, candidate));
  }

  private tick(owner: string, item: PendingRemoval): void {
    if (this.pending.get(owner) !== item) return;
    const ms = item.deadline - Date.now();
    if (ms <= 0) {
      this.cancel(owner);
      if (this.current(owner, item)) void asVelairViewHost(this.host)._resumeZonePause(owner, item.reason);
      return;
    }
    // Only the visible timer labels change each second. Avoid a full panel update.
    for (const update of item.counters) update(Math.ceil(ms / 1000));
    item.timer = window.setTimeout(() => this.tick(owner, item), Math.min(ms, 1000));
  }
}
