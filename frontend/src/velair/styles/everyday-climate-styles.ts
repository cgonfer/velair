import { css } from "lit";
import { fontSize, fontWeight, typographyBase } from "./typography";
import { compactCommandHeight, touchCommandHeight } from "./base-styles";
import { quickBoostDurationStyles } from "../views/quick-boost-duration";
import { quickBoostSliderStyles } from "../views/quick-boost-slider";
import { everydayAvailabilityStyles } from "./everyday-availability-styles";

export const everydayClimateStyles = css`
  ${typographyBase}
  ${everydayAvailabilityStyles}
  :host {
    display: block;
    color: var(--primary-text-color);
  }

  .everyday {
    --compact-button-height: ${compactCommandHeight};
    --choice-height: 36px;
    --surface: var(--ha-card-background, var(--card-background-color, white));
    --soft-surface: color-mix(in srgb, var(--secondary-text-color) 11%, var(--surface));
    --line: color-mix(in srgb, var(--secondary-text-color) 20%, transparent);
    --warm: var(--velair-everyday-heat-color, color-mix(in srgb, var(--deep-orange-color, #e3703c) 74%, var(--primary-text-color)));
    --cool: var(--velair-everyday-cool-color, color-mix(in srgb, var(--blue-color, #3585d5) 74%, var(--primary-text-color)));
    --gold: color-mix(in srgb, var(--warning-color, #d29d30) 70%, var(--primary-text-color));
    --boost-color: var(--velair-everyday-boost-color, var(--gold));
    --violet: color-mix(in srgb, var(--purple-color, #9868d1) 72%, var(--primary-text-color));
    --red: color-mix(in srgb, var(--error-color, #d75555) 78%, var(--primary-text-color));
    --green: color-mix(in srgb, var(--success-color, #4baa6d) 72%, var(--primary-text-color));
    --accent: var(--velair-everyday-accent-color, color-mix(in srgb, var(--primary-color, #03a9f4) 72%, var(--primary-text-color)));
    --halo: transparent;
    --halo-edge: transparent;
    container: everyday / inline-size;
    text-align: center;
    position: relative;
    isolation: isolate;
    border-radius: var(--ha-card-border-radius, 12px);
  }

  :is(.everyday, .thermostat-preview)[data-halo="heat"] { --halo: color-mix(in srgb, var(--warm) 24%, transparent); }
  :is(.everyday, .thermostat-preview)[data-halo="cool"] { --halo: color-mix(in srgb, var(--cool) 27%, transparent); }
  :is(.everyday, .thermostat-preview)[data-halo="idle"] { --halo: color-mix(in srgb, var(--secondary-text-color) 13%, transparent); }
  :is(.everyday, .thermostat-preview)[data-preparing] { --halo-edge: color-mix(in srgb, var(--violet) 28%, transparent); }
  :is(.everyday, .thermostat-preview)[data-override="pause"] {
    --halo: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    --halo-edge: transparent;
  }

  .content { padding: 13px clamp(12px, 4cqi, 20px) 5px; }
  .content[data-offline] {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    min-block-size: var(--everyday-min-height);
  }
  .content[data-offline] .thermostat-viewport { display: grid; flex: 1; }
  .content[data-offline] .everyday-status { height: 100%; }
  .content[data-thermostat-swipe] { touch-action: pan-y pinch-zoom; }
  .content[data-quick-boost] {
    position: relative;
    box-sizing: border-box;
    min-block-size: calc(var(--quick-boost-height, 0px) + 14px);
  }
  .content[data-quick-boost] :is(.thermostat-details, .timeline, .next, .velair-watermark, .velair-panel-shortcut)[inert] {
    visibility: hidden;
    opacity: 0;
  }
  button, select, input { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :is(button, select, input):disabled { cursor: default; opacity: .48; }
  :is(button, select, input):focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  ha-icon { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; }
  .chevron { --mdc-icon-size: 15px; color: var(--secondary-text-color); }
  .empty { color: var(--secondary-text-color); padding: 12px 16px; }
  .sr-only { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; white-space: nowrap; }

  .thermostat-tabs {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 2px 3px 4px;
  }
  .thermostat-tabs [data-thermostat] {
    box-sizing: border-box;
    transition: none;
    max-width: 100%;
    min-height: var(--choice-height);
    padding: 6px 10px;
    overflow-wrap: anywhere;
    color: var(--primary-text-color);
    background: var(--soft-surface);
    font-size: var(--velair-everyday-name-size, ${fontSize.section});
    font-weight: var(--velair-everyday-name-weight, ${fontWeight.semibold});
    border: 1px solid transparent;
    border-radius: 9px;
  }
  .thermostat-tabs [aria-pressed="true"] {
    border-color: color-mix(in srgb, var(--primary-text-color) 72%, var(--surface));
    background: color-mix(in srgb, var(--primary-text-color) 7%, var(--surface));
  }
  @media (prefers-reduced-motion: no-preference) {
    .thermostat-navigation[data-animate-selection] [data-thermostat] {
      transition: border-color 180ms ease, background-color 180ms ease;
    }
  }
  .thermostat-names { display: contents; }
  .thermostat-navigation[data-overflow] .thermostat-names { display: flex; flex: none; }
  .thermostat-navigation[data-overflow] [data-thermostat] { max-width: 100cqi; }
  .thermostat-navigation[data-show-activity] .thermostat-tabs [data-thermostat] {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
  }
  .thermostat-tab-name { min-width: 0; }
  .thermostat-activity-dot {
    box-sizing: border-box;
    flex: none;
    inline-size: 8px;
    block-size: 8px;
    border-radius: 50%;
    background: var(--secondary-text-color);
  }
  .thermostat-activity-dot[data-thermostat-activity="heat"] { background: var(--warm); }
  .thermostat-activity-dot[data-thermostat-activity="cool"] { background: var(--cool); }
  .thermostat-activity-dot[data-thermostat-activity="off"] {
    border: 1.5px solid var(--secondary-text-color);
    background: transparent;
  }
  .thermostat-tabs [data-thermostat]:hover { background: color-mix(in srgb, var(--primary-text-color) 14%, var(--surface)); }
  .thermostat-navigation {
    min-width: 0;
    --thermostat-arrow-width: 24px;
    --thermostat-fade-width: 8px;
  }
  .thermostat-navigation[data-overflow] {
    display: grid;
    grid-template-columns: var(--thermostat-arrow-width) minmax(0, 1fr) var(--thermostat-arrow-width);
    align-items: center;
  }
  .thermostat-navigation[data-layout="scroll"] .thermostat-tabs {
    flex-wrap: nowrap;
    justify-content: flex-start;
    justify-content: safe center;
    gap: 0;
    padding-block: 4px;
    overflow-x: auto;
    scrollbar-width: none;
    overscroll-behavior-inline: contain;
    overflow-anchor: none;
  }
  .thermostat-navigation[data-layout="scroll"] .thermostat-tabs::-webkit-scrollbar { display: none; }
  .thermostat-navigation[data-layout="scroll"] [data-thermostat] { flex: 0 0 auto; scroll-snap-align: center; }
  .thermostat-navigation[data-layout="scroll"] [data-thermostat] + [data-thermostat] { margin-inline-start: 6px; }
  .thermostat-navigation[data-overflow] .thermostat-tabs {
    container-type: inline-size;
    --fade-direction: to right;
    --fade-start: 0px;
    --fade-end: 0px;
    justify-content: flex-start;
    scroll-snap-type: x mandatory;
    user-select: none;
    mask-image: linear-gradient(var(--fade-direction), transparent, black var(--fade-start),
      black calc(100% - var(--fade-end)), transparent);
  }
  .thermostat-navigation[data-overflow] .thermostat-tabs:dir(rtl) { --fade-direction: to left; }
  .thermostat-navigation:has(.thermostat-previous:not(:disabled)) .thermostat-tabs { --fade-start: var(--thermostat-fade-width); }
  .thermostat-navigation:has(.thermostat-next:not(:disabled)) .thermostat-tabs { --fade-end: var(--thermostat-fade-width); }
  .thermostat-navigation[data-overflow] .thermostat-tabs:is(.horizontal-dragging, [data-measuring], [data-centering]) { scroll-snap-type: none; }
  .thermostat-navigation[data-overflow] .thermostat-tabs::before,
  .thermostat-navigation[data-overflow] .thermostat-tabs::after {
    content: "";
    flex: 0 0 max(0px, calc((100% - var(--thermostat-edge-width, 0px)) / 2));
  }
  .thermostat-tabs::before { --thermostat-edge-width: var(--first-thermostat-width); }
  .thermostat-tabs::after { --thermostat-edge-width: var(--last-thermostat-width); }
  .thermostat-tabs.horizontal-dragging, .thermostat-tabs.horizontal-dragging button { cursor: grabbing; }
  .thermostat-scroll-arrow {
    display: none;
    place-items: center;
    min-height: var(--choice-height);
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-text-color);
  }
  .thermostat-navigation[data-overflow] .thermostat-scroll-arrow { display: grid; }
  .thermostat-scroll-arrow:disabled { visibility: hidden; }
  .thermostat-scroll-arrow:hover:not(:disabled) { background: var(--soft-surface); color: var(--primary-text-color); }
  .thermostat-scroll-arrow ha-icon { --mdc-icon-size: 15px; }
  .thermostat-scroll-arrow:dir(rtl) ha-icon { transform: scaleX(-1); }

  .identity:not([hidden]) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    min-height: 42px;
  }
  .identity h2 {
    margin: 0;
    overflow-wrap: anywhere;
    font-size: var(--velair-everyday-name-size, ${fontSize.heading});
    font-weight: var(--velair-everyday-name-weight, ${fontWeight.semibold});
    line-height: 1.2;
  }

  .thermostat-viewport { position: relative; }
  .identity:not([hidden]) + .thermostat-viewport { margin-top: clamp(14px, 3cqi, 18px); }
  .thermostat { --reading-size: var(--velair-everyday-reading-size, max(${fontSize.heading}, 1rem)); }
  .thermostat:has(> .quick-boost) { position: relative; }
  .thermostat-preview {
    --halo: transparent;
    --halo-edge: transparent;
    position: absolute;
    inset: 0;
    pointer-events: none;
    visibility: hidden;
  }
  /* The moving halo extends above and below the controls. Clip only at the sides. */
  .thermostat-viewport[data-thermostat-motion] { overflow-x: clip; }
  .thermostat-viewport[data-thermostat-motion] > .thermostat {
    transform: translateX(var(--thermostat-offset, 0px));
  }
  .thermostat-viewport[data-thermostat-motion] > .thermostat-preview {
    transform: translateX(var(--preview-offset, 0px));
    visibility: visible;
  }
  /* Anchor the halo here while letting setpoint help layer with the rest of the card. */
  .target-surface { position: relative; }
  .target-surface::before {
    content: "";
    position: absolute;
    pointer-events: none;
    inset-inline: -12px;
    height: 220px;
    top: 50%;
    transform: translateY(-50%);
    z-index: -1;
    background:
      radial-gradient(ellipse 42% 45% at 50% 50%, var(--halo), transparent 95%),
      radial-gradient(ellipse 53% 52% at 50% 50%, var(--halo-edge), transparent 100%);
  }
  .target-surface > velair-everyday-motion {
    --motion-wave-color: color-mix(in srgb, var(--warm) 84%, var(--primary-text-color));
    --motion-snow-color: color-mix(in srgb, var(--cool) 68%, var(--primary-text-color));
    position: absolute;
    inset-inline: 0;
    top: -16px;
    width: min(72%, 250px);
    height: 131px;
    margin-inline: auto;
    z-index: -1;
  }
  .target-stepper {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: clamp(5px, 2cqi, 14px);
    width: min(100%, 300px);
    margin-inline: auto;
  }
  .target-range {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 6px 12px;
    margin: 0 auto;
    max-width: 440px;
  }
  .target-range .target-stepper { flex: 1 1 190px; width: auto; gap: 4px; }
  .target-range .setpoint strong { font-size: var(--velair-everyday-target-size, clamp(22px, 6.6cqi, 29px)); }
  .target-range .step { width: var(--choice-height); font-size: 24px; }
  .setpoint { min-width: 0; padding-block: 4px; }
  .setpoint strong {
    display: block;
    font-size: var(--velair-everyday-target-size, clamp(31px, 11cqi, 50px));
    font-weight: var(--velair-everyday-target-weight, ${fontWeight.semibold});
    color: var(--velair-everyday-target-color, inherit);
    line-height: 1.05;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: -.055em;
  }
  .setpoint small { color: var(--secondary-text-color); }
  .setpoint strong span { font-size: .43em; font-weight: var(--velair-everyday-target-weight, ${fontWeight.semibold}); letter-spacing: -.025em; margin-inline-start: .17em; }
  .target-surface[data-quick-boost] .setpoint strong { color: var(--boost-color); }
  button.setpoint {
    position: relative;
    background: transparent;
    border: 0;
    border-radius: 10px;
    padding-inline: 0;
    min-height: 44px;
  }
  .quick-boost-slot { display: flow-root; overflow: clip; }
  .quick-boost-slot .quick-boost { position: static; margin-block: 14px 0; }
  /* The shared duration and slider controls use --gold. Keep warnings and pauses independent. */
  .quick-boost, .quick-boost-summary { --gold: var(--boost-color); }
  .quick-boost-summary {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    padding-block: 4px;
    gap: 2px 7px;
  }
  .quick-boost-summary .quick-boost-actions { margin-inline-start: 0; }
  .quick-boost-summary .override-chip::before { inset-block: 0; }
  .quick-boost-summary .override-chip:only-child::before { inset-block: calc((var(--compact-button-height) - 34px) / 2); }
  .thermostat-information { display: flow-root; }
  .quick-boost-pending:focus-visible { outline-offset: -3px; }

  .quick-boost {
    position: absolute;
    inset-inline: 0;
    z-index: 3;
    display: grid;
    gap: 7px;
    box-sizing: border-box;
    width: min(100%, 375px);
    margin: 11px auto 10px;
    padding: 9px 12px 10px;
    border: 1px solid color-mix(in srgb, var(--gold) 31%, var(--surface));
    border-radius: 12px;
    background: color-mix(in srgb, var(--gold) 5%, var(--surface));
    text-align: start;
  }
  .quick-boost-header, .quick-boost-header strong, .quick-boost-footer, .quick-boost-actions {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .quick-boost-header, .quick-boost-footer { justify-content: space-between; }
  .quick-boost-header { flex-wrap: wrap; }
  .quick-boost-header strong { min-width: 0; font-weight: ${fontWeight.semibold}; font-size: ${fontSize.section}; overflow-wrap: anywhere; }
  .quick-boost-header ha-icon {
    --mdc-icon-size: 17px;
    flex: none;
    padding: 5px;
    border-radius: 7px;
    color: var(--gold);
    background: color-mix(in srgb, var(--gold) 14%, var(--surface));
  }
  ${quickBoostDurationStyles}
  .quick-boost-range {
    appearance: none;
    display: block;
    width: 100%;
    height: 38px;
    margin: 0;
    padding: 0;
    background: transparent;
    cursor: pointer;
    --quick-boost-direction: to right;
    --quick-boost-track: linear-gradient(var(--quick-boost-direction), var(--gold) var(--quick-boost-progress), var(--line) 0);
  }
  .quick-boost-range:dir(rtl) { --quick-boost-direction: to left; }
  .quick-boost-range:active { outline: none; }
  .quick-boost-range::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: var(--quick-boost-track); }
  .quick-boost-range::-moz-range-track { height: 5px; border-radius: 99px; background: var(--quick-boost-track); }
  .quick-boost-range::-webkit-slider-thumb {
    appearance: none;
    width: 19px;
    height: 19px;
    margin-top: -7px;
    border: 2px solid color-mix(in srgb, var(--gold) 70%, white);
    border-radius: 50%;
    background: var(--gold);
  }
  .quick-boost-range::-moz-range-thumb { width: 15px; height: 15px; border: 2px solid color-mix(in srgb, var(--gold) 70%, white); border-radius: 50%; background: var(--gold); }
  .quick-boost-limits { display: flex; justify-content: space-between; }
  .quick-boost-limits, .quick-boost-end, .quick-boost .field-error { font-size: ${fontSize.secondary}; }
  .quick-boost-limits, .quick-boost-end { color: var(--secondary-text-color); }
  ${quickBoostSliderStyles}
  .quick-boost-footer, .quick-boost-actions { flex-wrap: wrap; }
  .quick-boost-actions { margin-inline-start: auto; }
  .quick-boost-result {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--compact-button-height);
    font-size: ${fontSize.secondary};
    font-weight: ${fontWeight.semibold};
    color: var(--green);
    --mdc-icon-size: 15px;
  }
  .quick-boost-result:empty { display: none; }
  .quick-boost-footer { min-height: var(--compact-button-height); }
  /* Move both actions below the end time together on narrow cards. */
  .quick-boost-actions[data-countdown] { flex-wrap: nowrap; max-width: 100%; }
  .quick-boost-actions[data-countdown] button { min-width: 0; overflow-wrap: anywhere; }
  .quick-boost-actions[data-countdown] .quick-boost-apply {
    display: inline-flex;
    flex-shrink: 0;
    max-width: 65%;
    gap: 6px;
    align-items: center;
    justify-content: center;
  }
  @container everyday (max-width: 310px) {
    /* Two lines of translated text still fit the 34px desktop action. */
    .quick-boost-actions[data-countdown] button { padding: 1px 4px; line-height: 1.15; }
    .quick-boost-actions[data-countdown] .quick-boost-apply { gap: 4px; }
  }
  .quick-boost-progress {
    display: grid;
    place-items: center;
    flex: none;
    min-width: 18px;
    padding: 2px;
    box-sizing: border-box;
    border-radius: 99px;
    background: conic-gradient(var(--gold) var(--sweep, 100%), var(--line) 0);
    font-variant-numeric: tabular-nums;
    font-size: ${fontSize.compact};
  }
  .quick-boost-progress span {
    min-width: 14px;
    min-height: 14px;
    padding-inline: 1px;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    background: var(--soft-surface);
    border-radius: inherit;
  }
  @media (prefers-reduced-motion: reduce) {
    .quick-boost-progress { background: var(--gold); }
  }
  :is(.quick-boost-actions, .form-actions) button {
    box-sizing: border-box;
    min-height: var(--compact-button-height);
    padding: 4px 10px;
    border-radius: 8px;
    line-height: 1.25;
    font-weight: ${fontWeight.medium};
  }
  .quick-boost-actions button {
    border: 1px solid var(--line);
    background: var(--soft-surface);
    font-size: ${fontSize.action};
  }
  .quick-boost-actions button.quick-boost-apply {
    border-color: color-mix(in srgb, var(--accent) 41%, var(--surface));
    background: color-mix(in srgb, var(--accent) 27%, var(--surface));
  }
  .step {
    width: 44px;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--soft-surface);
    color: var(--primary-text-color);
    font-size: 30px;
    line-height: 1;
  }
  .step:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 18%, var(--surface)); }
  .step-help { display: inline-flex; }
  .step[data-policy-lock], .step[data-policy-lock]:hover:not(:disabled) {
    background: var(--soft-surface);
    color: var(--secondary-text-color);
    cursor: help;
  }
  .step[data-policy-lock] { opacity: .63; }
  .inline-help-tooltip { z-index: 10; }
  :is(.step-help, .measurements, .information-row, .mode, [data-window-indicator]) .inline-help-tooltip {
    border-color: var(--line);
    border-radius: 9px;
    background: var(--surface);
    color: var(--primary-text-color);
    padding: 8px 10px;
    line-height: 1.35;
    text-align: start;
    box-shadow: 0 5px 16px rgb(0 0 0 / 22%);
  }
  .measurements, .information-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    row-gap: 5px;
    margin-top: 7px;
    color: var(--secondary-text-color);
    font-size: var(--reading-size);
    line-height: 1.25;
  }
  .information-row + .information-row { margin-top: 2px; }
  .measurement {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding-inline: clamp(7px, 2.4cqi, 12px);
    white-space: nowrap;
  }
  :is(.measurement, .comfort-help + .inline-help-tooltip) + .measurement { position: relative; }
  :is(.measurement, .comfort-help + .inline-help-tooltip) + .measurement::before {
    content: "";
    position: absolute;
    inset-inline-start: 0;
    height: 1.25em;
    border-inline-start: 1px solid var(--line);
  }
  .comfort-help {
    justify-content: center;
    min-width: 44px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    cursor: help;
  }
  @media (pointer: coarse) {
    .comfort-help { min-height: 44px; }
  }
  .measurement strong { font-weight: ${fontWeight.medium}; font-variant-numeric: tabular-nums; }
  :is(.measurement, .indicator-button, .override, .next-caption, .next-target) ha-icon:not(.chevron) {
    --mdc-icon-size: 1em;
    width: var(--mdc-icon-size);
    height: var(--mdc-icon-size);
  }
  .measurement ha-icon { color: var(--warm); }
  .measurement[data-kind="humidity"] ha-icon { color: var(--cool); }
  .comfort-help ha-icon { color: var(--tone, var(--accent)); }

  .indicators {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 2px;
    margin-top: 2px;
  }
  .indicator { display: inline-flex; }
  .indicator-button, .override {
    --tone: var(--accent);
    --tint: color-mix(in srgb, var(--tone) 17%, var(--surface));
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--compact-button-height);
    border: 0;
    border-radius: 999px;
    color: var(--tone);
    background: transparent;
    isolation: isolate;
  }
  .indicator-button { width: var(--compact-button-height); padding: 0; cursor: help; }
  :is(.indicators, .measurements, .information-row) .indicator-button { font-size: var(--reading-size); }
  [data-window-indicator] .indicator-button {
    width: auto;
    min-width: 44px;
    padding-inline: 7px;
    gap: 5px;
    font-weight: ${fontWeight.semibold};
    font-variant-numeric: tabular-nums;
  }
  [data-window-indicator] .indicator-button span { color: var(--secondary-text-color); }
  [data-window-indicator] .indicator-button svg { width: 1em; height: 1em; }
  [data-window-indicator] .indicator-button::before { display: none; }
  [data-window-indicator] .inline-help-tooltip-content { gap: 3px; }
  .indicator-button::before, .override::before {
    content: "";
    position: absolute;
    inset: 5px;
    z-index: -1;
    border-radius: inherit;
    background: var(--tint);
  }
  :is(.indicator-button, button.override):hover::before, .indicator-button[aria-expanded="true"]::before {
    background: color-mix(in srgb, var(--tone) 24%, var(--surface));
  }
  :is(.indicator-button, .comfort-help)[data-tone="good"] { --tone: var(--green); }
  :is(.indicator-button, .comfort-help)[data-tone="warning"] { --tone: var(--gold); }
  :is(.override, .override-chip)[data-kind="pause"] { --tone: var(--secondary-text-color); }
  :is(.indicator-button, .comfort-help)[data-tone="bad"] { --tone: var(--red); }
  :is(.indicator-button, .comfort-help)[data-tone="muted"] { --tone: var(--secondary-text-color); }
  .indicator-button[data-tone="preparing"] { --tone: var(--violet); }
  .indicator-button[data-tone="heat"] { --tone: var(--warm); }
  .indicator-button[data-tone="cool"] { --tone: var(--cool); }
  .override { gap: 5px; padding: 0 9px; font-size: ${fontSize.compact}; }
  .override::before { inset-inline: 0; inset-block: 7px; }
  .override[data-kind="pause"] {
    box-sizing: border-box;
    padding-block: 9px;
    line-height: 1.2;
    text-align: center;
  }
  .override[data-kind="pause"] strong { text-wrap: balance; }
  :is(.override, .override-chip):is([data-kind="pending"], [data-kind="boost"]) { --tone: var(--boost-color); }
  .everyday[data-boost-cooling] :is(.override, .override-chip)[data-kind="boost"] { --tone: var(--velair-everyday-boost-color, var(--cool)); }

  .override-chip {
    display: inline-flex;
    align-items: stretch;
    position: relative;
    isolation: isolate;
    min-width: 0;
    max-width: 100%;
    border-radius: 999px;
  }
  .override-chip::before, .override-action::before {
    content: "";
    position: absolute;
    inset: calc((var(--compact-button-height) - 26px) / 2) 0;
    z-index: -1;
    border-radius: inherit;
    pointer-events: none;
  }
  .override-chip::before { background: color-mix(in srgb, var(--tone) 17%, var(--surface)); }
  .override-chip .override {
    min-width: 0;
    padding-inline: 11px 9px;
  }
  .override-chip .override:not(:only-child) {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }
  :is(.override-chip, .information-row) .override strong { min-width: 0; overflow-wrap: anywhere; }
  /* A date may wrap at spaces, but the clock must stay together. */
  .override > span { min-width: min-content; overflow-wrap: normal; font-variant-numeric: tabular-nums; }
  .override-chip .override::before { background: transparent; }
  .override-action {
    --action-tone: var(--red);
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: var(--compact-button-height);
    min-height: var(--compact-button-height);
    padding: 0;
    border: 0;
    border-start-end-radius: 999px;
    border-end-end-radius: 999px;
    color: var(--action-tone);
    background: transparent;
  }
  .override-chip[data-kind="manual"], .override-chip[data-kind="manual"] .override { --tone: var(--gold); }
  .override-action::before {
    border-inline-start: 1px solid color-mix(in srgb, var(--action-tone) 34%, var(--surface));
    background: color-mix(in srgb, var(--action-tone) 15%, var(--surface));
  }
  .override-action:hover:not(:disabled)::before { background: color-mix(in srgb, var(--action-tone) 23%, var(--surface)); }
  .override-action::after { content: ""; width: 11px; height: 11px; border-radius: 2px; background: currentColor; }

  .thermostat-notice {
    display: block;
    margin-top: 6px;
    color: var(--secondary-text-color);
    overflow-wrap: anywhere;
  }
  .thermostat-controls {
    --controls-padding: 5px;
    position: relative;
    display: grid;
    align-items: center;
    box-sizing: border-box;
    width: fit-content;
    max-width: 100%;
    min-height: var(--compact-button-height);
    margin: 9px auto 0;
    padding-inline: var(--controls-padding);
    border-radius: 999px;
  }
  .thermostat-controls[data-has-commands]:not([data-commands-only]) {
    min-width: min(100%, 246px);
    grid-template-columns: minmax(0, auto) 1px minmax(0, auto);
  }
  /* Anchor the highlight to the active grid track so it follows the divider in either direction. */
  .thermostat-controls::before, .thermostat-controls::after {
    position: absolute;
    inset: calc((var(--compact-button-height) - ${compactCommandHeight}) / 2) 0;
    z-index: -1;
    border-radius: inherit;
  }
  .thermostat-controls:is([data-has-commands], :has(.mode[data-editable]))::before {
    content: "";
    background: color-mix(in srgb, var(--secondary-text-color) 9%, var(--surface));
  }
  .thermostat-controls:has(.choice-picker[open], summary[aria-disabled="false"]:hover, .direct-command:enabled:hover)::after {
    content: "";
    background: color-mix(in srgb, var(--secondary-text-color) 7%, transparent);
  }
  .thermostat-controls[data-has-commands]:has(.mode .choice-picker[open], .mode summary[aria-disabled="false"]:hover)::after {
    grid-column: 1 / 2;
    inset-inline-start: calc(-1 * var(--controls-padding));
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }
  .thermostat-controls:not([data-commands-only]):has(> .direct-command:enabled:hover, > .choice-picker[open], > .choice-picker > summary[aria-disabled="false"]:hover)::after {
    grid-column: 3 / 4;
    inset-inline-end: calc(-1 * var(--controls-padding));
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }
  .controls-divider {
    block-size: 16px;
    background: color-mix(in srgb, var(--secondary-text-color) 25%, transparent);
  }
  .mode {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0 6px;
    min-width: 0;
    min-height: var(--compact-button-height);
    color: var(--secondary-text-color);
    font-size: ${fontSize.action};
    font-weight: ${fontWeight.medium};
  }
  .mode[data-tone="heat"] { --mode-icon-color: var(--warm); }
  .mode[data-tone="cool"] { --mode-icon-color: var(--cool); }
  .mode:not(:has(small)) { flex-wrap: nowrap; }
  .mode > span:not(.indicator, .inline-help-tooltip), .mode .choice-trigger-label {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mode .indicator-button {
    width: auto;
    padding: 0;
    font-size: ${fontSize.heading};
  }
  .mode .indicator-button::before { display: none; }
  .mode small { flex-basis: 100%; overflow-wrap: anywhere; }
  .choice-picker { position: relative; min-width: 0; }
  .choice-picker[open]:not([data-in-dialog]) { z-index: 19; }
  .choice-picker summary {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: var(--choice-height);
    list-style: none;
    border-radius: 8px;
    cursor: pointer;
  }
  .choice-picker summary::-webkit-details-marker { display: none; }
  .choice-picker summary[aria-disabled="true"] { cursor: default; opacity: .48; }
  .choice-picker summary .chevron { margin-inline-start: auto; }
  .choice-picker[open] summary .chevron { transform: rotate(180deg); }
  .thermostat-controls .choice-picker { width: 100%; }
  .direct-command { display: flex; align-items: center; gap: 6px; min-width: 0; border: 0; }
  .thermostat-controls :is(.direct-command > span, .choice-trigger-label) { min-width: 0; overflow-wrap: anywhere; text-align: start; }
  .direct-command .choice-icon { flex: none; }
  .thermostat-controls :is(.choice-picker summary, .direct-command) {
    justify-content: center;
    box-sizing: border-box;
    min-height: var(--compact-button-height);
    padding-inline: 6px;
    border-radius: 999px;
    background: transparent;
    color: var(--primary-text-color);
    font-size: ${fontSize.action};
    font-weight: ${fontWeight.medium};
  }
  .thermostat-controls .choice-trigger-icon { --mdc-icon-size: 17px; color: var(--secondary-text-color); flex: none; }
  .mode .choice-trigger-icon { --mdc-icon-size: 16px; color: var(--mode-icon-color, var(--secondary-text-color)); }
  .thermostat-controls .choice-picker summary .chevron {
    --mdc-icon-size: 14px;
    flex: none;
    margin-inline-start: 2px;
    color: var(--secondary-text-color);
  }
  .choice-picker[data-in-dialog] summary {
    box-sizing: border-box;
    border: 1px solid var(--line);
    padding: 5px 8px;
    background: var(--soft-surface);
  }
  .choice-options {
    position: absolute;
    z-index: 18;
    inset-block-start: calc(100% + 4px);
    left: 50%;
    transform: translateX(clamp(
      calc(-1 * var(--choice-room-left, 100vw)),
      -50%,
      calc(var(--choice-room-right, 100vw) - 100%)
    ));
    box-sizing: border-box;
    min-width: min(182px, 80cqi);
    max-width: min(240px, 92cqi);
    max-height: var(--choice-menu-height, 232px);
    display: grid;
    gap: 3px;
    padding: 4px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: var(--surface);
    color: var(--primary-text-color);
    box-shadow: 0 6px 18px rgb(0 0 0 / 22%);
  }
  .choice-status {
    padding: 3px 8px;
    border-block-end: 1px solid var(--line);
    color: var(--secondary-text-color);
    font-size: ${fontSize.compact};
    text-align: start;
  }
  .choice-picker[data-opens-up] .choice-options { inset-block: auto calc(100% + 4px); }
  .choice-picker[data-in-dialog] .choice-options {
    inset-inline: 0;
    transform: none;
    min-width: 0;
    max-width: none;
    overscroll-behavior: contain;
  }
  .choice-picker[data-picker="duration-unit"] .choice-options:not([popover]) {
    inset-inline: auto 0;
    min-width: min(144px, 44cqi);
  }
  .choice-picker[data-in-dialog] .choice-options[popover] {
    position: fixed;
    inset: auto;
    top: var(--dialog-choice-top);
    left: var(--dialog-choice-left);
    width: var(--dialog-choice-width);
    margin: 0;
  }
  .choice-picker[data-in-dialog][data-opens-up] .choice-options[popover] { transform: translateY(-100%); }
  .choice-options[popover]:not(:popover-open) { display: none; }
  .choice-picker[data-picker="commands"] .choice-options {
    inline-size: max-content;
    font-size: ${fontSize.body};
  }
  .selection-row {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    text-align: start;
  }
  .selection-row[aria-current="true"] {
    background: color-mix(in srgb, var(--secondary-text-color) 7%, var(--surface));
  }
  @media (hover: hover) {
    .selection-row:hover:not(:disabled) { background: var(--soft-surface); }
  }
  .selection-row:active:not(:disabled) {
    background: color-mix(in srgb, var(--secondary-text-color) 17%, var(--surface));
  }
  .selection-row:focus-visible, .choice-picker summary:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
  .choice-options .selection-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 16px;
    align-items: center;
    gap: 8px;
    min-height: var(--choice-height);
    padding: 5px 8px;
    overflow-wrap: anywhere;
  }
  .choice-options .selection-row[data-icon] { grid-template-columns: 19px minmax(0, 1fr) 16px; }
  .choice-picker[data-picker="commands"] .selection-row { grid-template-columns: 26px minmax(0, 1fr); }
  .choice-icon {
    --mdc-icon-size: 17px;
    width: var(--mdc-icon-size);
    height: var(--mdc-icon-size);
    justify-self: center;
    color: var(--choice-icon-color, var(--secondary-text-color));
  }
  .choice-picker[data-picker="commands"] .choice-icon {
    --mdc-icon-size: 18px;
    box-sizing: content-box;
    padding: 4px;
    border-radius: 8px;
    background: color-mix(in srgb, currentColor 15%, var(--surface));
  }
  .choice-icon[data-value="heat"] { color: var(--warm); }
  .choice-icon[data-value="cool"] { color: var(--cool); }
  .choice-icon[data-value="heat_cool"] { color: var(--accent); }
  .choice-icon[data-value="manual"] { color: var(--accent); }
  .choice-icon[data-value="boost"] { color: var(--boost-color); }
  .choice-icon[data-value="pause"] { color: var(--gold); }
  .choice-selected { --mdc-icon-size: 15px; color: var(--primary-text-color); }

  .timeline { margin-top: 2px; isolation: isolate; }
  .timeline .overview-timeline-track { height: 29px; }
  .timeline .overview-timeline-now-line { z-index: 6; }
  /* Even the borders can be wider than a few minutes on a phone. */
  .timeline .overview-timeline-block { padding: 0; border-width: 0; }
  .timeline .overview-timeline-block::after {
    content: "";
    position: absolute;
    inset: 0;
    border: inherit;
    border-width: 1px;
    border-radius: inherit;
    pointer-events: none;
  }
  .timeline .overview-timeline-block .overview-timeline-block-main {
    box-sizing: border-box;
    padding-inline: 4px;
  }
  .timeline .overview-timeline-block-main {
    justify-content: center;
    margin-left: var(--marker-left, 0%);
    margin-right: var(--marker-right, 0%);
  }
  .timeline :is(.overview-timeline-boost, .overview-timeline-pause) {
    min-width: 18px;
    padding-inline: 0;
    justify-content: center;
  }
  .timeline .overview-timeline-boost:not([data-setpoint-color]) {
    --timeline-handle: var(--boost-color);
    background: color-mix(in srgb, var(--boost-color) 32%, var(--surface));
    border: 1px solid var(--boost-color);
    box-shadow: none;
  }
  .timeline .overview-timeline-boost:not([data-setpoint-color])::before,
  .timeline .overview-timeline-boost:not([data-setpoint-color])::after { content: none; }
  .timeline .overview-timeline-pause[data-kind="manual"] {
    background: color-mix(in srgb, var(--gold) 15%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--gold) 68%, var(--surface));
    color: color-mix(in srgb, var(--gold) 78%, var(--primary-text-color));
  }
  .timeline .overview-timeline-pause[data-kind="pause"] { border-style: dashed; }
  .timeline .overview-timeline-pause ha-icon { color: currentColor; }
  .timeline .overview-timeline-pause .overview-timeline-block-main > span { flex: none; }
  /* Keep the icon on the only visible line. Labels wrap out of view independently. */
  .timeline :is(.overview-timeline-boost, .overview-timeline-pause) .overview-timeline-block-main {
    height: 13px;
    --icon-gap: clamp(0px, 50% - 6.5px, 7px);
    margin-left: max(var(--icon-gap), min(var(--marker-left, 0%), 100% - var(--icon-gap) - 13px));
    margin-right: max(var(--icon-gap), min(var(--marker-right, 0%), 100% - var(--icon-gap) - 13px));
    align-content: start;
    justify-content: center;
  }
  .timeline .overview-timeline-boost .overview-timeline-boost-label { display: contents; }
  .timeline .overview-timeline-boost-label::before { content: none; }
  .timeline .overview-timeline-boost .overview-timeline-boost-label > small { margin-inline-start: 0; }
  .timeline .overview-timeline-block .overview-timeline-block-main > small,
  .timeline .overview-timeline-boost-label > small { font-size: inherit; }
  .timeline :is(.overview-timeline-block-main, .overview-timeline-boost-label) > small::before { content: "· "; }
  .timeline .overview-timeline-tap-detail {
    display: flex;
    top: auto;
    bottom: calc(100% + 32px);
    z-index: 7;
    max-width: min(100%, 360px);
    transform: none;
  }
  .timeline .overview-timeline-tap-detail.align-start { left: 0; }
  .timeline .overview-timeline-tap-detail.align-center { left: 50%; transform: translateX(-50%); }
  .timeline .overview-timeline-tap-detail.align-end { right: 0; }
  .timeline .overview-timeline-tap-detail span { white-space: pre-line; text-align: start; overflow-wrap: anywhere; }
  .timeline .overview-timeline-tap-detail span::first-line { font-weight: ${fontWeight.semibold}; }
  .timeline [data-collision="always"] { visibility: hidden; }
  @container everyday (max-width: 700px) {
    .timeline [data-collision="regular"] { visibility: hidden; }
  }
  @container everyday (max-width: 425px) {
    .thermostat-navigation[data-layout="wrap"] .thermostat-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .timeline [data-collision="compact"] { visibility: hidden; }
  }
  @container everyday (max-width: 290px) {
    .timeline [data-collision="narrow"] { visibility: hidden; }
  }
  .next {
    --tone: var(--accent);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-top: 13px;
    color: var(--secondary-text-color);
    font-size: ${fontSize.secondary};
    text-align: start;
  }
  .next-caption, .next-body, .next-target { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
  .next-body { flex-wrap: wrap; margin-inline-start: auto; }
  .next-caption ha-icon { color: var(--tone); }
  .next-body time { font-variant-numeric: tabular-nums; }
  .next-body strong { color: var(--primary-text-color); font-weight: ${fontWeight.semibold}; }
  .next-target[data-mode="heat"] ha-icon { color: var(--warm); }
  .next-target[data-mode="cool"] ha-icon { color: var(--cool); }
  .velair-watermark {
    display: block;
    width: 18px;
    height: 18px;
    margin: 3px auto 0;
    background: color-mix(in srgb, var(--primary-text-color) 28%, transparent);
    mask: var(--watermark-image) center / contain no-repeat;
    pointer-events: none;
  }
  .velair-panel-shortcut {
    display: grid;
    place-items: center;
    width: 44px;
    min-height: 26px;
    margin: 3px auto 0;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
  }
  .velair-panel-shortcut .velair-watermark {
    margin: 0;
    background: color-mix(in srgb, var(--primary-text-color) 52%, transparent);
  }
  .velair-panel-shortcut:is(:hover, :focus-visible) .velair-watermark {
    background: color-mix(in srgb, var(--primary-text-color) 72%, transparent);
  }

  .everyday:has(.choice-picker[open]:not([data-in-dialog]))::after {
    content: "";
    z-index: 18;
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, var(--primary-background-color, var(--surface)) 66%, transparent);
    backdrop-filter: brightness(.81) blur(2px);
  }
  .dialog {
    --dialog-tone: var(--accent);
    --dialog-tint: color-mix(in srgb, var(--dialog-tone) 15%, var(--surface));
    --dialog-gutter: clamp(12px, 4vw, 16px);
    --dialog-secondary-size: max(${fontSize.secondary}, .84rem);
    --dialog-close-size: var(--choice-height);
    --dialog-width: 352px;
    --dialog-viewport-width: 100vw;
    --dialog-viewport-height: 100vh;
    --dialog-margin-x: max(12px, env(safe-area-inset-left), env(safe-area-inset-right));
    --dialog-margin-y: max(12px, env(safe-area-inset-top), env(safe-area-inset-bottom));
    position: fixed;
    inset: auto;
    top: calc(var(--dialog-viewport-y, 0px) + var(--dialog-viewport-height) / 2);
    left: calc(var(--dialog-viewport-x, 0px) + var(--dialog-viewport-width) / 2);
    transform: translate(-50%, -50%);
    width: min(var(--dialog-width), calc(var(--dialog-viewport-width) - 2 * var(--dialog-margin-x)));
    max-width: none;
    max-height: calc(var(--dialog-viewport-height) - 2 * var(--dialog-margin-y));
    margin: 0;
    padding: 0;
    overflow: hidden;
    box-sizing: border-box;
    text-align: start;
    font-size: max(${fontSize.body}, .9rem);
    line-height: 1.45;
    overflow-wrap: anywhere;
    color: var(--primary-text-color);
    border: 1px solid color-mix(in srgb, var(--dialog-tone) 15%, var(--line));
    border-radius: 17px;
    background: var(--surface);
    box-shadow: 0 12px 30px rgb(0 0 0 / 28%);
    overscroll-behavior: contain;
    container: everyday-dialog / inline-size;
    z-index: 20;
  }
  @supports (height: 100dvh) {
    .dialog { --dialog-viewport-height: 100dvh; }
  }
  .dialog[open] { display: flex; flex-direction: column; }
  .dialog::backdrop {
    background: rgb(0 0 0 / 40%);
    backdrop-filter: blur(2px);
  }
  .dialog[data-page="manual"] { --dialog-width: 308px; }
  .dialog[data-page="boost"] { --dialog-tone: var(--boost-color); }
  .everyday[data-boost-cooling] .dialog[data-page="boost"] { --dialog-tone: var(--velair-everyday-boost-color, var(--cool)); }
  .dialog[data-page="pause"] { --dialog-tone: var(--gold); }
  .dialog-header {
    flex: none;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) var(--dialog-close-size);
    align-items: center;
    gap: 10px;
    padding: 11px var(--dialog-gutter);
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--dialog-tint) 48%, var(--surface));
  }
  .dialog-symbol {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: var(--dialog-tone);
    background: var(--dialog-tint);
  }
  .dialog-symbol ha-icon { --mdc-icon-size: 18px; }
  .dialog-heading p, .dialog-heading h3 { margin: 0; overflow-wrap: anywhere; }
  .dialog-heading p { color: var(--secondary-text-color); font-size: var(--dialog-secondary-size); margin-bottom: 2px; }
  .dialog-heading h3 { font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; line-height: 1.25; outline: none; }
  .dialog-close {
    display: grid;
    place-items: center;
    min-width: var(--dialog-close-size);
    min-height: var(--dialog-close-size);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--soft-surface);
    color: var(--secondary-text-color);
  }
  .dialog-close ha-icon { --mdc-icon-size: 16px; }
  .dialog-close:hover:not(:disabled) { background: var(--soft-surface); }

  .adjustment { display: flex; flex-direction: column; min-height: 0; }
  .dialog-fields {
    display: grid;
    gap: 7px;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 10px var(--dialog-gutter) 12px;
  }
  .field { display: grid; grid-template-columns: minmax(84px, 27%) minmax(0, 1fr); align-items: center; gap: 5px 9px; }
  .field-label { color: var(--secondary-text-color); font-size: var(--dialog-secondary-size); }
  .boost-mode { display: flex; align-items: center; gap: 6px; min-height: 26px; padding-inline: 8px; font-weight: ${fontWeight.semibold}; }
  .boost-mode .choice-icon { flex: none; }
  .duration > input, .boost-offset {
    display: block;
    width: 100%;
    min-width: 0;
    min-height: 36px;
    box-sizing: border-box;
    padding: 5px 8px;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--soft-surface);
  }
  .field:has(.boost-range, [data-picker="boost-target"], [data-picker="pause-action"]) { grid-template-columns: 1fr; }
  .boost-range { display: flex; flex-wrap: wrap; gap: 6px; }
  .boost-range .boost-temperature { flex: 1 1 123px; }
  .boost-temperature {
    min-width: 0;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 11px;
    background: var(--dialog-tint);
    text-align: center;
  }
  .boost-temperature button {
    width: 33px;
    min-height: 34px;
    border: 0;
    border-radius: 8px;
    color: var(--dialog-tone);
    background: var(--surface);
    font-size: ${fontSize.metric};
  }
  .boost-value { display: grid; justify-items: center; }
  .boost-value small { color: var(--secondary-text-color); font-size: var(--dialog-secondary-size); }
  .boost-value label { display: flex; min-width: 0; align-items: baseline; justify-content: center; gap: 2px; font-weight: ${fontWeight.semibold}; }
  .boost-value input {
    min-width: 0;
    width: 4.7ch;
    max-width: 76%;
    field-sizing: content;
    box-sizing: content-box;
    padding: 0 1px;
    border: 0;
    border-radius: 3px;
    background: transparent;
    text-align: center;
    font-size: ${fontSize.touch};
    font-weight: inherit;
    font-variant-numeric: tabular-nums;
  }
  .boost-value label span { font-size: var(--dialog-secondary-size); }
  .duration { display: grid; align-items: start; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; min-height: 36px; }
  .boost-offset { display: flex; align-items: center; gap: 5px; border-radius: 11px; background: var(--dialog-tint); }
  .boost-offset input { flex: 1; width: 100%; min-width: 0; padding: 0; border: 0; background: transparent; }
  :is(.boost-offset, .boost-temperature):has(input:focus-visible) {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  :is(.boost-offset, .boost-temperature) input:focus-visible { outline: none; }
  .boost-offset span, .field-help { color: var(--secondary-text-color); }
  .field-help { grid-column: 1 / -1; font-size: ${fontSize.secondary}; }
  .indefinite { display: flex; align-items: center; gap: 4px; min-height: 23px; }
  .indefinite input { accent-color: var(--primary-color); }
  .form-summary, .end-preview, .field-error { margin: 0; }
  .form-summary { padding-block: 2px; }
  .end-preview {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 26px;
    padding: 3px 7px;
    border-radius: 7px;
    background: var(--soft-surface);
    color: var(--secondary-text-color);
  }
  .end-preview ha-icon { --mdc-icon-size: 15px; color: var(--dialog-tone); }
  .field-error { grid-column: 1 / -1; color: var(--red); font-size: ${fontSize.secondary}; }
  .form-actions {
    flex: none;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 8px var(--dialog-gutter) 12px;
    border-top: 1px solid var(--line);
  }
  .form-actions button {
    border: 0;
    background: var(--soft-surface);
  }
  .dialog[data-page="boost"] .form-actions { flex-wrap: nowrap; }
  .dialog[data-page="boost"] .form-actions button.apply { flex: none; }
  .form-actions button.stop {
    margin-inline-end: auto;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--red);
    background: color-mix(in srgb, var(--red) 12%, var(--surface));
  }
  .form-actions button.apply { color: var(--primary-text-color); background: color-mix(in srgb, var(--accent) 27%, var(--surface)); }
  .form-actions button:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 19%, var(--soft-surface)); }
  .form-actions button.stop:hover:not(:disabled) { background: color-mix(in srgb, var(--red) 20%, var(--surface)); }

  @container everyday (max-width: 240px) {
    .content { padding-inline: 9px; }
    .thermostat-controls { --controls-padding: 3px; }
    .thermostat-controls :is(.choice-picker summary, .direct-command) { padding-inline: 4px; gap: 4px; }
  }
  @container everyday-dialog (max-width: 240px) {
    .field { grid-template-columns: 1fr; }
  }
  @media (pointer: coarse) {
    .thermostat-navigation { --thermostat-arrow-width: 44px; --thermostat-fade-width: 3px; }
    .velair-panel-shortcut { min-height: 44px; }
  }
  @media (any-pointer: coarse) {
    .everyday {
      --compact-button-height: ${touchCommandHeight};
      --choice-height: ${touchCommandHeight};
    }
  }
`;
