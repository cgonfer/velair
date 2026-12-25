import type { EverydayThermostatTransition } from "../types";

export const CONTINUOUS_DRAG_THRESHOLD = 0.24;

export const THERMOSTAT_EASE_OUT = "cubic-bezier(.2,.7,.25,1)";
const slide = (offset: number) => ({ transform: `translateX(${offset}px)` });

/** Animate the thermostat body and its inert neighbor without moving the card layout. */
export class EverydayThermostatMotion {
  private viewport?: HTMLElement;
  private animations: Animation[] = [];

  constructor(private readonly onFinish: () => void) {}

  drag(viewport: HTMLElement, offset: number, previewOffset: number) {
    if (this.animations.length) this.stop();
    this.viewport = viewport;
    viewport.setAttribute("data-thermostat-motion", "");
    viewport.style.setProperty("--thermostat-offset", `${offset}px`);
    viewport.style.setProperty("--preview-offset", `${previewOffset}px`);
  }

  play(
    viewport: HTMLElement,
    effect: Exclude<EverydayThermostatTransition, "instant">,
    direction: -1 | 1,
    offset = 0,
    returning = false,
  ) {
    this.stop();
    const body = viewport.querySelector<HTMLElement>(".thermostat");
    const preview = viewport.querySelector<HTMLElement>(".thermostat-preview");
    if (!body?.animate) {
      this.onFinish();
      return;
    }

    this.viewport = viewport;
    viewport.setAttribute("data-thermostat-motion", "");
    const animations: Animation[] = [];
    const animate = (element: HTMLElement | null, frames: Keyframe[], duration: number) => {
      if (element) animations.push(element.animate(frames, { duration, easing: THERMOSTAT_EASE_OUT, fill: "both" }));
    };

    // Only the new schedule and event fade in. Keep the clock and its axis stationary.
    if (!returning) {
      const details = viewport.parentElement?.querySelectorAll<HTMLElement>(
        ".timeline:not([inert]) .overview-timeline-track, .next:not([inert])",
      );
      details?.forEach(element => animations.push(element.animate(
        [{ opacity: .65 }, { opacity: 1 }], { duration: 160, easing: "ease-out" },
      )));
    }

    if (effect === "continuous") {
      const side = viewport.clientWidth * direction;
      if (returning) {
        animate(preview, [slide(side + offset), slide(side)], 220);
        animate(body, [slide(offset), slide(0)], 220);
      } else {
        animate(preview, [slide(offset), slide(-side)], 220);
        animate(body, [slide(side + offset), slide(0)], 220);
      }
    } else if (effect === "cross-slide") {
      const distance = 28 * direction;
      animate(preview, [{ ...slide(0), opacity: 1 }, { ...slide(-distance), opacity: 0 }], 190);
      animate(body, [{ ...slide(distance), opacity: 0 }, { ...slide(0), opacity: 1 }], 190);
    } else {
      animate(body, [{ transform: "scale(.96)", opacity: .57 }, { transform: "scale(1)", opacity: 1 }], 180);
    }

    this.animations = animations;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (this.animations !== animations) return;
      this.stop();
      this.onFinish();
    });
  }

  stop() {
    const animations = this.animations;
    this.animations = [];
    for (const animation of animations) animation.cancel();
    this.viewport?.removeAttribute("data-thermostat-motion");
    this.viewport?.style.removeProperty("--thermostat-offset");
    this.viewport?.style.removeProperty("--preview-offset");
    this.viewport = undefined;
  }
}
