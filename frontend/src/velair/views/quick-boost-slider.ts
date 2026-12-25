import { fontSize, fontWeight } from "../styles/typography";
import { css, html } from "lit";
import { live } from "lit/directives/live.js";
import type { VelairViewHost } from "../host-types";

const END_GAP = 48;

type Slider = {
  index: number;
  last: number;
  current: string;
  minimum?: string;
  maximum: string;
  disabled: boolean;
  indefinite: boolean;
  choose: (index: number, restore?: boolean) => void;
};

// Reserve a full touch target for infinity even with hundreds of finite steps.
// The native range continues to own keyboard and assistive-technology input.
function drag(event: PointerEvent, slider: Slider, fromInfinity: boolean) {
  if (!event.isPrimary || event.button !== 0 || slider.disabled) return;
  const control = event.currentTarget as HTMLElement;
  const line = control.parentElement!.querySelector<HTMLElement>(".quick-boost-line")!;
  const bounds = line.getBoundingClientRect();
  if (bounds.width <= END_GAP) return;
  // WebKit suppresses the button's click when its touch pointerdown is canceled.
  if (!fromInfinity) event.preventDefault();
  const focus = (control.getRootNode() as ShadowRoot).activeElement;
  if (focus instanceof HTMLElement) focus.blur();
  const rtl = getComputedStyle(control).direction === "rtl";
  const length = bounds.width - END_GAP;
  let moved = !fromInfinity;
  let awaitingDirection = event.pointerType === "touch";
  // A typed duration can share the thumb position of a different stop.
  let index: number | undefined;
  const move = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    if (awaitingDirection) {
      const dx = Math.abs(e.clientX - event.clientX);
      const dy = Math.abs(e.clientY - event.clientY);
      if (e.type !== "pointerup" && dx < 6) return;
      if (dy >= 6 && dy >= dx) return;
      awaitingDirection = false;
    }
    const x = rtl ? bounds.right - e.clientX : e.clientX - bounds.left;
    if (!moved && x > length + END_GAP / 2) return;
    moved = true;
    const next = x > length + END_GAP / 2 ? slider.last + 1
      : Math.round(Math.max(0, Math.min(1, x / length)) * slider.last);
    if (next !== index) slider.choose(next, next > slider.last);
    index = next;
  };
  const finish = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    if (awaitingDirection && e.type === "pointerup" && !fromInfinity) move(e);
    control.removeEventListener("pointermove", move);
    control.removeEventListener("pointerup", finish);
    control.removeEventListener("lostpointercapture", finish);
    if (fromInfinity && moved) control.dataset.dragged = "";
  };
  delete control.dataset.dragged;
  control.setPointerCapture(event.pointerId);
  control.addEventListener("pointermove", move);
  control.addEventListener("pointerup", finish);
  control.addEventListener("lostpointercapture", finish);
  if (!fromInfinity) move(event);
}

export function renderQuickBoostSlider(host: VelairViewHost, slider: Slider) {
  const { last, current, minimum, maximum, indefinite, disabled, choose } = slider;
  // Older cards can have a zero maximum. Keep the explicit hold option without offering a zero timer.
  if (!minimum) return html`<div class="quick-boost-actions"><button type="button" aria-pressed=${String(indefinite)}
    ?disabled=${disabled} @click=${() => choose(indefinite ? -1 : last + 1)}>
    <ha-icon icon="mdi:infinity" aria-hidden="true"></ha-icon>${host._t("quickBoostIndefinite")}
  </button></div>`;
  const ratio = last ? slider.index / last : 0;
  const progress = indefinite ? "100%" : `calc(${100 * ratio}% - ${ratio * END_GAP}px)`;
  return html`<div class="quick-boost-slider quick-boost-continuous" ?data-indefinite=${indefinite}
      style=${`--end-gap:${END_GAP}px;--fill:${progress}`}>
    <div class="quick-boost-limits" aria-hidden="true">
      <span>${minimum}</span>${last ? html`<span ?data-selected=${!indefinite && slider.index === last}>${maximum}</span>` : ""}
    </div>
    <div class="quick-boost-line" aria-hidden="true"><i></i></div>
    <input class="quick-boost-range" type="range" min="0" max=${last + 1} step="1" .value=${live(String(slider.index))}
      aria-label=${host._t("quickBoostDurationLabel")} aria-valuetext=${indefinite ? host._t("quickBoostIndefinite") : current}
      ?disabled=${disabled} @pointerdown=${(e: PointerEvent) => drag(e, slider, false)}
      @keydown=${(event: KeyboardEvent) => { if (event.key === "Home") choose(0); }}
      @input=${(event: Event) => choose((event.currentTarget as HTMLInputElement).valueAsNumber)}>
    <button class="quick-boost-infinity" type="button" aria-pressed=${String(indefinite)} ?disabled=${disabled}
      aria-label=${indefinite ? host._t("quickBoostRestoreDuration", { duration: current }) : host._t("quickBoostIndefinite")}
      @pointerdown=${(e: PointerEvent) => drag(e, slider, true)}
      @click=${(e: MouseEvent) => {
        const button = e.currentTarget as HTMLElement;
        if (!e.detail || button.dataset.dragged === undefined) choose(indefinite ? -1 : last + 1);
        delete button.dataset.dragged;
      }}>
      <ha-icon icon="mdi:infinity" aria-hidden="true"></ha-icon>
    </button>
  </div>`;
}

export const quickBoostSliderStyles = css`
  .quick-boost-continuous {
    position: relative;
    height: 57px;
    touch-action: pan-y;
    user-select: none;
    --end-pad: 15px;
  }
  .quick-boost-continuous .quick-boost-limits {
    position: absolute;
    inset-inline: 0 var(--end-pad);
    line-height: 21px;
    pointer-events: none;
  }
  .quick-boost-continuous .quick-boost-limits span + span {
    position: absolute;
    inset-inline-start: calc(100% - var(--end-gap));
    transform: translateX(-50%);
  }
  .quick-boost-continuous .quick-boost-limits span + span:dir(rtl) { transform: translateX(50%); }
  .quick-boost-continuous .quick-boost-limits [data-selected] { color: var(--gold); font-weight: ${fontWeight.semibold}; }
  .quick-boost-line {
    height: 5px;
    position: absolute;
    inset-inline: 9px var(--end-pad);
    top: 35px;
    background: linear-gradient(to right, var(--gold) var(--fill), var(--line) 0);
    border-radius: 99px;
    pointer-events: none;
  }
  .quick-boost-line:dir(rtl) { background: linear-gradient(to left, var(--gold) var(--fill), var(--line) 0); }
  .quick-boost-line::before, .quick-boost-line i, .quick-boost-line::after {
    content: "";
    position: absolute;
    width: 8px;
    height: 8px;
    margin: -4px;
    top: 50%;
    inset-inline-start: calc(100% - var(--end-gap));
    border-radius: 50%;
    background: var(--secondary-text-color);
  }
  .quick-boost-line i { inset-inline-start: 100%; }
  .quick-boost-line::after {
    inset-inline-start: var(--fill);
    width: 18px;
    height: 18px;
    margin: -9px;
    background: var(--gold);
  }
  .quick-boost-continuous[data-indefinite] .quick-boost-line::before { background: var(--gold); }
  .quick-boost-continuous .quick-boost-range {
    position: absolute;
    inset: 0;
    width: calc(100% - 37px);
    height: 100%;
    opacity: 0;
    touch-action: pan-y;
  }
  .quick-boost-continuous:has(input:focus-visible) .quick-boost-line::after {
    outline: 2px solid var(--primary-text-color);
    outline-offset: 3px;
  }
  .quick-boost-infinity {
    position: absolute;
    inset-block: 0;
    inset-inline-end: calc(var(--end-pad) - 22px);
    width: 44px;
    display: grid;
    justify-items: center;
    align-content: start;
    background: transparent;
    border: 0;
    padding: 0;
    color: var(--secondary-text-color);
    --mdc-icon-size: 23px;
    touch-action: pan-y;
  }
  .quick-boost-infinity[aria-pressed="true"] { color: var(--gold); }
  .quick-boost-indefinite {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-height: calc(var(--choice-height) + 2px);
    padding-inline: 14px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--gold) 9%, var(--surface));
    color: var(--gold);
    font-size: ${fontSize.action};
    font-weight: ${fontWeight.semibold};
  }
`;
