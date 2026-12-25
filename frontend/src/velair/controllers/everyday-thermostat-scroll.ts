import { cancelHorizontalDrag, endHorizontalDrag, startHorizontalDrag } from "./horizontal-drag-scroll";
import { THERMOSTAT_EASE_OUT } from "./everyday-thermostat-motion";

const CENTER_TOLERANCE = 1;

/** Keep the scrolling list and the selected thermostat aligned after a gesture. */
export class EverydayThermostatScroll {
  private navigation?: HTMLElement;
  private rail?: HTMLElement;
  private resize?: ResizeObserver;
  private buttons: HTMLButtonElement[] = [];
  private layoutSignature = "";
  private width = -1;
  private selectedId?: string;
  private motion?: Animation;
  private settleTimer?: number;

  constructor(private readonly onSelect: (id: string) => void) {}

  update(navigation: HTMLElement | null, selectedId: string | undefined, animate = false) {
    if (!navigation) {
      if (this.navigation) this.disconnect();
      return;
    }
    if (navigation !== this.navigation) {
      this.disconnect();
      this.navigation = navigation;
      this.rail = navigation.querySelector(".thermostat-tabs") ?? undefined;
      if (typeof ResizeObserver !== "undefined") {
        this.resize = new ResizeObserver(() => this.measure());
        this.resize.observe(navigation);
      }
    }
    const selectionChanged = this.selectedId !== selectedId;
    this.selectedId = selectedId;
    this.buttons = Array.from(this.rail?.querySelectorAll<HTMLButtonElement>("[data-thermostat]") ?? []);
    const layoutSignature = JSON.stringify([
      navigation.hasAttribute("data-show-activity"),
      this.buttons.map(button => [button.dataset.thermostat, button.textContent]),
    ]);
    if (layoutSignature !== this.layoutSignature) {
      this.layoutSignature = layoutSignature;
      this.measure(true);
    } else if (selectionChanged) {
      const selected = this.selectedButton();
      if (selected && this.canScroll()) this.center(selected, animate);
      this.updateArrows();
    }
  }

  disconnect() {
    this.stopMotion();
    this.resize?.disconnect();
    this.resize = undefined;
    window.clearTimeout(this.settleTimer);
    this.navigation = undefined;
    this.rail = undefined;
    this.buttons = [];
    this.layoutSignature = "";
    this.width = -1;
  }

  stopMotion() {
    if (!this.motion) return;
    this.motion.cancel();
    this.motion = undefined;
    this.rail?.removeAttribute("data-centering");
  }

  choose(id: string) {
    if (id !== this.selectedId) this.onSelect(id);
    else if (this.canScroll()) {
      const selected = this.selectedButton();
      if (selected) this.center(selected);
    }
  }

  advance(direction: -1 | 1) {
    if (!this.canScroll()) return;
    const index = this.buttons.findIndex(button => button.dataset.thermostat === this.selectedId);
    const id = this.buttons[index + direction]?.dataset.thermostat;
    if (id) this.choose(id);
  }

  startDrag(event: PointerEvent) {
    if (!this.canScroll()) return;
    this.stopMotion();
    startHorizontalDrag(event);
  }

  finishDrag(event: PointerEvent, cancelled = false) {
    const dragged = this.rail?.classList.contains("horizontal-dragging");
    if (cancelled) cancelHorizontalDrag(event);
    else endHorizontalDrag(event);
    if (dragged) this.settle();
  }

  onScroll() {
    if (this.motion || !this.rail || "onscrollend" in this.rail) return;
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => this.settle(), 160);
  }

  settle() {
    if (this.motion || !this.canScroll() || this.rail?.classList.contains("horizontal-dragging")) return;
    let nearest: HTMLButtonElement | undefined;
    let distance = Infinity;
    for (const button of this.buttons) {
      const offset = Math.abs(this.centerOffset(button));
      if (offset >= distance) continue;
      nearest = button;
      distance = offset;
    }
    const id = nearest?.dataset.thermostat;
    if (!id || !nearest) return;
    if (distance > CENTER_TOLERANCE) {
      const smooth = this.navigation?.hasAttribute("data-animate-selection")
        && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      this.rail?.scrollBy({ left: this.centerOffset(nearest), behavior: smooth ? "smooth" : "instant" });
    } else if (id !== this.selectedId) this.onSelect(id);
  }

  private measure(force = false) {
    const { navigation, rail } = this;
    const first = this.buttons[0];
    const last = this.buttons.at(-1);
    if (!navigation || !rail || !first || !last) return;
    if (!force && this.width === navigation.clientWidth) return;
    this.stopMotion();
    this.width = navigation.clientWidth;

    // Measure the full row before reserving arrow space and the centering gaps.
    rail.setAttribute("data-measuring", "");
    navigation.removeAttribute("data-overflow");
    const overflows = rail.scrollWidth > rail.clientWidth + CENTER_TOLERANCE;
    navigation.toggleAttribute("data-overflow", overflows);
    if (overflows) {
      rail.style.setProperty("--first-thermostat-width", `${first.getBoundingClientRect().width}px`);
      rail.style.setProperty("--last-thermostat-width", `${last.getBoundingClientRect().width}px`);
      const selected = this.selectedButton();
      if (selected) this.center(selected);
    }
    rail.removeAttribute("data-measuring");
    this.updateArrows();
  }

  private selectedButton() {
    return this.buttons.find(button => button.dataset.thermostat === this.selectedId);
  }

  private updateArrows() {
    if (!this.navigation) return;
    const before = this.navigation.querySelector<HTMLButtonElement>(".thermostat-previous");
    const after = this.navigation.querySelector<HTMLButtonElement>(".thermostat-next");
    const selected = this.selectedButton();
    const root = this.navigation.getRootNode();
    for (const [arrow, edge] of [[before, this.buttons[0]], [after, this.buttons.at(-1)]] as const) {
      if (!arrow) continue;
      if (selected === edge && "activeElement" in root && root.activeElement === arrow) selected?.focus({ preventScroll: true });
      arrow.disabled = selected === edge;
    }
  }

  private canScroll() {
    return this.navigation?.hasAttribute("data-overflow") === true;
  }

  private centerOffset(button: HTMLButtonElement) {
    const viewport = this.rail!.getBoundingClientRect();
    const item = button.getBoundingClientRect();
    return item.left + item.width / 2 - viewport.left - viewport.width / 2;
  }

  private center(button: HTMLButtonElement, animate = false) {
    this.stopMotion();
    const left = this.centerOffset(button);
    if (Math.abs(left) <= CENTER_TOLERANCE) return;
    // Commit the native scroll position once. Only the names move during the transition.
    this.rail?.scrollBy({ left, behavior: "instant" });
    const names = button.parentElement;
    if (!animate || !names?.animate) return;
    // Native snap would follow the transformed buttons and undo the visual movement.
    this.rail?.setAttribute("data-centering", "");
    const motion = names.animate(
      [{ transform: `translateX(${left}px)` }, { transform: "translateX(0px)" }],
      { duration: 180, easing: THERMOSTAT_EASE_OUT },
    );
    this.motion = motion;
    motion.onfinish = motion.oncancel = () => {
      if (this.motion !== motion) return;
      this.motion = undefined;
      this.rail?.removeAttribute("data-centering");
    };
  }
}
