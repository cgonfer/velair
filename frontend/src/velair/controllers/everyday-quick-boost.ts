import type { ClimateCardTarget } from "../domain/climate-card-controls";
import { everydayQuickBoostMinutes, type EverydayQuickBoostDuration } from "../domain/everyday-climate";
import type { EverydayQuickBoostSettings } from "../types";

export const QUICK_BOOST_CONFIRM_MS = 600;
const REFILL_MS = 220;
export type ActiveQuickBoost = { startedAt: string; until: string };

export function activeQuickBoost(override: Record<string, unknown> | undefined, now: number): ActiveQuickBoost | undefined {
  const { started_at: startedAt, until } = override ?? {};
  if (typeof startedAt !== "string" || !Number.isFinite(Date.parse(startedAt))
    || typeof until !== "string" || !(Date.parse(until) > now)) return;
  return { startedAt, until };
}

/** Local proposal only. The applied override always comes from Velair. */
export type QuickBoostDraft = {
  entityId: string;
  unit: string;
  members: readonly string[];
  mode: string;
  target: ClimateCardTarget;
  initialTarget: ClimateCardTarget;
  duration: EverydayQuickBoostDuration;
  initialMinutes: number;
  sliderMinutes: number;
  source: HTMLElement;
  automatic: boolean;
  active?: ActiveQuickBoost;
  manualStart?: string;
  indefinite?: boolean;
  initialIndefinite?: boolean;
  applied?: boolean;
};

export function quickBoostChanged(draft: QuickBoostDraft): boolean {
  const { target, initialTarget } = draft;
  if (!!draft.indefinite !== !!draft.initialIndefinite) return true;
  if (!draft.indefinite && everydayQuickBoostMinutes(draft.duration) !== draft.initialMinutes) return true;
  return target.kind === "single"
    ? initialTarget.kind !== "single" || target.temperature !== initialTarget.temperature
    : initialTarget.kind !== "range" || target.low !== initialTarget.low || target.high !== initialTarget.high;
}

/** Keep expiry distinct from a new duration: the slider only displays rounded minutes. */
export type QuickBoostTiming = { kind: "duration"; minutes: number } | { kind: "keep-end"; until: string } | { kind: "indefinite" };

export function quickBoostTiming(draft: QuickBoostDraft, settings: EverydayQuickBoostSettings): QuickBoostTiming | undefined {
  if (draft.indefinite) {
    return settings.duration_mode === "timed-or-indefinite" || settings.duration_mode === "indefinite"
      ? { kind: "indefinite" } : undefined;
  }
  const minutes = everydayQuickBoostMinutes(draft.duration);
  if (draft.active && minutes === draft.initialMinutes) return { kind: "keep-end", until: draft.active.until };
  return minutes !== undefined && minutes >= Math.max(1, settings.min_minutes) && minutes <= settings.max_minutes
    ? { kind: "duration", minutes } : undefined;
}

/** Repeated HA renders must not postpone the same proposal. */
export class QuickBoostCountdown {
  private timer?: number;
  private pending?: QuickBoostDraft;
  private paused = false;
  private duration = 0;
  private start = 0;
  private from = 1;
  private ring?: HTMLElement;
  private frame?: number;

  constructor(private readonly apply: () => void) {}

  remainingMs(draft: QuickBoostDraft, seconds: number): number {
    if (this.pending !== draft || this.paused || this.duration !== seconds * 1000) return seconds * 1000;
    return Math.max(0, this.start + this.duration - performance.now());
  }

  update(draft?: QuickBoostDraft, ring?: HTMLElement, paused = false, seconds = 0) {
    // Folding replaces the button but keeps the original deadline and arc.
    const sameCountdown = this.pending === draft && this.paused === paused && this.duration === seconds * 1000;
    if (sameCountdown && this.ring === ring) return;
    this.ring = ring;
    if (this.frame !== undefined) window.cancelAnimationFrame(this.frame);
    if (draft && sameCountdown) {
      this.paint();
      return;
    }
    window.clearTimeout(this.timer);
    const now = performance.now();
    this.from = this.pending ? this.fraction(now - this.start) : 1;
    this.start = now;
    this.pending = draft;
    this.paused = paused;
    this.duration = seconds * 1000;
    if (!draft) return;
    if (!paused) this.timer = window.setTimeout(() => {
      this.update();
      this.apply();
    }, this.duration);
    this.paint();
  }

  private fraction(elapsed: number) {
    if (elapsed < REFILL_MS) return 1 - (1 - this.from) * (1 - elapsed / REFILL_MS) ** 3;
    if (this.paused) return 1;
    return Math.max(0, (this.duration - elapsed) / (this.duration - REFILL_MS));
  }

  // Only the small ring animates. The timeout above owns the service call.
  private readonly paint = () => {
    this.frame = undefined;
    if (!this.pending || !this.ring) return;
    const elapsed = performance.now() - this.start;
    this.ring.style.setProperty("--sweep", `${this.fraction(elapsed) * 100}%`);
    const digit = this.ring.firstElementChild;
    const seconds = String(Math.max(1, Math.ceil((this.duration - (this.paused ? 0 : elapsed)) / 1000)));
    if (digit && digit.textContent !== seconds) digit.textContent = seconds;
    if (elapsed < (this.paused ? REFILL_MS : this.duration)) this.frame = window.requestAnimationFrame(this.paint);
  };
}

/** The clock belongs to the room, while its progress ring belongs to the visible card. */
export class QuickBoostSession {
  readonly countdown: QuickBoostCountdown;
  folded = false;
  due = false;
  sending = false;
  error?: string;
  confirmationTimer?: number;

  constructor(public draft: QuickBoostDraft, onDue: () => void) {
    this.countdown = new QuickBoostCountdown(() => {
      this.due = true;
      onDue();
    });
  }

  edit(draft: QuickBoostDraft) {
    window.clearTimeout(this.confirmationTimer);
    this.draft = draft;
    this.error = undefined;
    this.due = false;
  }

  dispose() {
    this.countdown.update();
    window.clearTimeout(this.confirmationTimer);
  }
}

/** Inactivity only controls visibility. It never schedules a climate command. */
export class QuickBoostInactivity {
  private timer?: number;
  private seconds = 0;
  private pointerDocument?: Document;
  private readonly pointers = new Map<number, (() => void) | undefined>();
  private editing = false;

  constructor(private readonly onIdle: () => void, private readonly onInteraction?: () => void) {}

  get interacting() {
    return this.editing || this.pointers.size > 0;
  }

  get editingDuration() {
    return this.editing;
  }

  update(seconds: number) {
    if (this.seconds === seconds) return;
    this.seconds = seconds;
    this.restart();
  }

  readonly restart = () => {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    if (this.seconds && !this.editing && !this.pointerDocument) {
      this.timer = window.setTimeout(this.onIdle, this.seconds * 1000);
    }
  };

  readonly pointerDown = (event: PointerEvent, onCancel?: () => void) => {
    this.pointers.set(event.pointerId, onCancel);
    const doc = (event.currentTarget as HTMLElement).ownerDocument;
    this.pointerDocument = doc;
    doc.addEventListener("pointerup", this.release, true);
    doc.addEventListener("pointercancel", this.release, true);
    this.restart();
    this.onInteraction?.();
  };

  private readonly release = (event?: PointerEvent) => {
    if (event?.type === "pointercancel") this.pointers.get(event.pointerId)?.();
    if (event) this.pointers.delete(event.pointerId);
    if (this.pointers.size) return;
    this.pointerDocument?.removeEventListener("pointerup", this.release, true);
    this.pointerDocument?.removeEventListener("pointercancel", this.release, true);
    this.pointerDocument = undefined;
    this.restart();
    if (event) this.onInteraction?.();
  };

  readonly onFocus = (event: FocusEvent) => {
    this.editing = event.type === "focusin" && (event.target as Element).matches('input[type="text"]');
    this.restart();
    this.onInteraction?.();
  };

  reset() {
    this.seconds = 0;
    this.editing = false;
    this.pointers.clear();
    this.release();
  }
}
