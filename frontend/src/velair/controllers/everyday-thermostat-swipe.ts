const DIRECTION_THRESHOLD = 12;
const SWIPE_THRESHOLD = 40;
const HORIZONTAL_RATIO = 1.35;
const GESTURE_CLICK_WINDOW = 600;

type Gesture = {
  pointerId: number;
  pointerType: "touch" | "mouse";
  startX: number;
  startY: number;
  surface: HTMLElement;
  axis?: "horizontal" | "vertical";
};

/** Separate thermostat navigation from taps and the dashboard's native scrolling. */
export class EverydayThermostatSwipe {
  private gesture?: Gesture;
  private consumed?: Pick<Gesture, "pointerId" | "pointerType"> & { until: number };

  constructor(private readonly onCancel: () => void) {}

  start(event: PointerEvent, enabled: boolean) {
    if (event.isPrimary) this.consumed = undefined;
    const { pointerId, pointerType } = event;
    if (pointerType !== "touch" && (pointerType !== "mouse" || event.button !== 0)) return;
    if (pointerType === "mouse" && this.gesture?.pointerType === "touch") return;
    this.interrupt();
    if (!event.isPrimary || !enabled) {
      return;
    }
    const surface = event.currentTarget as HTMLElement;
    this.gesture = { pointerId, pointerType, startX: event.clientX, startY: event.clientY, surface };
    // Prevent text selection while dragging, but keep native focus on clickable controls.
    if (pointerType === "mouse" && !(event.target as Element).closest("button, summary")) event.preventDefault();
    // A second finger can land anywhere in the dashboard, including outside this card.
    surface.ownerDocument.addEventListener("pointerdown", this.cancelForAdditionalTouch, true);
    surface.ownerDocument.addEventListener("pointerup", this.cancelForOutsideRelease, true);
    surface.ownerDocument.addEventListener("pointercancel", this.cancelForOutsideRelease, true);
  }

  move(event: PointerEvent) {
    const gesture = this.gesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.pointerType === "mouse" && (event.buttons & 1) === 0) {
      this.interrupt();
      return;
    }
    const previousAxis = gesture.axis;
    this.readAxis(gesture, event);
    if (gesture.axis !== "horizontal") return;
    if (previousAxis !== "horizontal") {
      try {
        gesture.surface.setPointerCapture?.(event.pointerId);
      } catch {
        // The pointer may already have left the surface before capture.
      }
    }
    event.stopPropagation();
    return event.clientX - gesture.startX;
  }

  finish(event: PointerEvent, threshold = SWIPE_THRESHOLD): { direction?: -1 | 1 } | undefined {
    const gesture = this.gesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.pointerType === "mouse" && event.button !== 0) return;
    this.clearGesture();
    this.readAxis(gesture, event);
    if (gesture.axis !== "horizontal") return {};
    this.consumed = {
      pointerId: gesture.pointerId, pointerType: gesture.pointerType, until: event.timeStamp + GESTURE_CLICK_WINDOW,
    };
    event.stopPropagation();
    const distance = event.clientX - gesture.startX;
    const vertical = Math.abs(event.clientY - gesture.startY);
    if (Math.abs(distance) < threshold || Math.abs(distance) < vertical * HORIZONTAL_RATIO) return {};
    return { direction: distance < 0 ? 1 : -1 };
  }

  cancel(event: PointerEvent) {
    if (this.gesture?.pointerId === event.pointerId) this.interrupt();
  }

  private interrupt() {
    if (!this.gesture) return;
    this.clearGesture();
    this.onCancel();
  }

  reset() {
    this.clearGesture();
    this.consumed = undefined;
  }

  resetGesture() {
    this.clearGesture();
  }

  readonly guardClick = {
    capture: true,
    handleEvent: (event: MouseEvent) => {
      const consumed = this.consumed;
      if (!consumed || event.detail === 0 || event.timeStamp > consumed.until) return;
      if ("pointerType" in event && event.pointerType && "pointerId" in event
        && (event.pointerType !== consumed.pointerType || event.pointerId !== consumed.pointerId)) return;
      this.consumed = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
  };

  private readAxis(gesture: Gesture, event: PointerEvent) {
    if (gesture.axis) return;
    const horizontal = Math.abs(event.clientX - gesture.startX);
    const vertical = Math.abs(event.clientY - gesture.startY);
    if (Math.max(horizontal, vertical) < DIRECTION_THRESHOLD) return;
    gesture.axis = horizontal >= vertical * HORIZONTAL_RATIO ? "horizontal" : "vertical";
  }

  private readonly cancelForAdditionalTouch = (event: PointerEvent) => {
    if (event.pointerType === "touch" && event.pointerId !== this.gesture?.pointerId) this.interrupt();
  };

  private readonly cancelForOutsideRelease = (event: PointerEvent) => {
    const gesture = this.gesture;
    if (gesture?.pointerId !== event.pointerId) return;
    if (event.type === "pointercancel" || !event.composedPath().includes(gesture.surface)) this.interrupt();
  };

  private clearGesture() {
    const doc = this.gesture?.surface.ownerDocument;
    this.gesture = undefined;
    doc?.removeEventListener("pointerdown", this.cancelForAdditionalTouch, true);
    doc?.removeEventListener("pointerup", this.cancelForOutsideRelease, true);
    doc?.removeEventListener("pointercancel", this.cancelForOutsideRelease, true);
  }
}
