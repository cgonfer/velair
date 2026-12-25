const resize = { duration: 280, easing: "cubic-bezier(.25,.7,.25,1)" };
const chipSelector = ".quick-boost-summary, .thermostat-information .override-chip";

/** Animate only changes of presentation. A clock tick or a new target must not restart the transition. */
export class EverydayBoostMotion {
  private entity?: string;
  private state?: string;
  private play?: () => void;
  private readonly animations = new Set<Animation>();
  private fading?: HTMLElement;

  private track(animation: Animation) {
    this.animations.add(animation);
    animation.onfinish = () => this.animations.delete(animation);
  }

  beforeRender(root: ParentNode, entity: string, state: string, reduced: boolean) {
    if (this.entity === entity && this.state === state) return;
    const sameRoom = this.entity === entity;
    this.entity = entity;
    this.state = state;
    const viewport = root.querySelector<HTMLElement>(".thermostat-viewport");
    if (!sameRoom || reduced || !viewport?.animate) {
      this.stop();
      return;
    }
    const body = viewport.querySelector<HTMLElement>(".thermostat");
    if (!body) return;
    const slots = [...body.querySelectorAll<HTMLElement>(".quick-boost-slot, .thermostat-information")];
    const heights = slots.map(slot => slot.getBoundingClientRect().height);
    const old = body.querySelector<HTMLElement>(chipSelector);
    const rect = old?.getBoundingClientRect();
    const origin = viewport.getBoundingClientRect();
    this.stop();
    this.play = () => {
      for (const [index, slot] of slots.entries()) {
        if (!slot.isConnected) continue;
        const height = slot.getBoundingClientRect().height;
        if (height !== heights[index]) this.track(slot.animate(
          [{ height: `${heights[index]}px` }, { height: `${height}px` }], resize,
        ));
      }
      // Lit has removed this control. Keep its pixels briefly, outside the layout and interaction tree.
      if (old && rect && !old.isConnected && rect.height) {
        old.inert = true;
        old.setAttribute("aria-hidden", "true");
        Object.assign(old.style, {
          position: "absolute", pointerEvents: "none", zIndex: "4", boxSizing: "border-box",
          left: `${rect.left - origin.left}px`, top: `${rect.top - origin.top}px`, width: `${rect.width}px`,
        });
        viewport.append(old);
        this.fading = old;
        const exit = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: "ease-out", fill: "forwards" });
        this.track(exit);
        exit.addEventListener("finish", () => {
          old.remove();
          if (this.fading === old) this.fading = undefined;
        }, { once: true });
      }
      const next = body.querySelector<HTMLElement>(chipSelector) ?? body.querySelector<HTMLElement>(".quick-boost");
      if (next && next !== old) this.track(next.animate(
        [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 40, fill: "backwards", easing: "ease-in-out" },
      ));
    };
  }

  afterRender() {
    this.play?.();
    this.play = undefined;
  }

  stop() {
    this.play = undefined;
    this.animations.forEach(animation => animation.cancel());
    this.animations.clear();
    this.fading?.remove();
    this.fading = undefined;
  }
}
