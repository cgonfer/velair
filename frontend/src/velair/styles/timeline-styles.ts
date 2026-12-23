import { css } from "lit";
import { fontSize, fontWeight } from "./typography";

export const timelineStyles = css`
  .timeline-panel {
    display: grid;
    gap: 8px;
    margin: 12px 0;
  }

  .timeline-header {
    display: grid;
    gap: 6px;
  }

  .overview-timeline-scroll:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }

  .timeline-hours {
    color: var(--secondary-text-color);
    font-size: ${fontSize.compact};
    min-height: 22px;
    position: relative;
  }

  .timeline-hours > span {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    z-index: 1;
  }

  .timeline-hours > span:nth-of-type(1) {
    left: 0;
    transform: translateY(-50%);
  }

  .timeline-hours > span:nth-of-type(2) {
    left: 25%;
  }

  .timeline-hours > span:nth-of-type(3) {
    left: 50%;
  }

  .timeline-hours > span:nth-of-type(4) {
    left: 75%;
  }

  .timeline-hours > span:nth-of-type(5) {
    left: 100%;
    transform: translate(-100%, -50%);
  }

  .timeline-track {
    background:
      linear-gradient(to right, var(--divider-color) 1px, transparent 1px) 0 0 / 25% 100%,
      var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    min-height: 76px;
    overflow: hidden;
    position: relative;
  }

  .timeline-now-marker {
    bottom: 0;
    left: 0;
    pointer-events: none;
    position: absolute;
    right: 0;
    top: 0;
    z-index: 2;
  }

  .timeline-now-marker::before {
    background: color-mix(in srgb, var(--primary-color) 82%, var(--card-background-color));
    border-radius: 999px;
    content: "";
    height: 22px;
    left: var(--timeline-now-left);
    position: absolute;
    top: 50%;
    transform: translateX(-50%);
    width: 2px;
  }

  .timeline-now-marker span {
    background: color-mix(in srgb, var(--card-background-color) 84%, var(--primary-color) 16%);
    border: 1px solid color-mix(in srgb, var(--primary-color) 58%, var(--divider-color));
    border-radius: 999px;
    color: var(--primary-text-color);
    font-size: ${fontSize.chart};
    font-weight: ${fontWeight.semibold};
    left: clamp(26px, var(--timeline-now-left), calc(100% - 26px));
    line-height: 1;
    padding: 2px 5px;
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    white-space: nowrap;
  }

  .timeline-block {
    align-items: start;
    background: var(--timeline-bg, color-mix(in srgb, var(--primary-color) 20%, var(--card-background-color)));
    border: 1px solid var(--timeline-border, color-mix(in srgb, var(--primary-color) 48%, var(--divider-color)));
    border-radius: 8px;
    box-sizing: border-box;
    color: var(--primary-text-color);
    cursor: grab;
    display: grid;
    gap: 1px;
    height: calc(100% - 12px);
    justify-items: start;
    left: 0;
    min-width: 0;
    overflow: hidden;
    padding: 8px 12px;
    position: absolute;
    text-align: left;
    top: 6px;
    user-select: none;
  }

  .timeline-block.compact {
    gap: 0;
    padding: 8px 10px;
  }

  .timeline-block.tiny {
    padding: 8px 6px;
  }

  .timeline-block.mode-heat,
  .overview-timeline-block.mode-heat,
  .overview-timeline-boost.mode-heat {
    --timeline-bg: color-mix(in srgb, #d95f24 18%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, #d95f24 48%, var(--divider-color));
    --timeline-handle: #d95f24;
  }

  .timeline-block.mode-cool,
  .overview-timeline-block.mode-cool,
  .overview-timeline-boost.mode-cool {
    --timeline-bg: color-mix(in srgb, #2d7dd2 18%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, #2d7dd2 48%, var(--divider-color));
    --timeline-handle: #2d7dd2;
  }

  .timeline-block.mode-heat-cool,
  .overview-timeline-block.mode-heat-cool {
    background:
      linear-gradient(
        90deg,
        color-mix(in srgb, #d95f24 16%, var(--card-background-color)),
        color-mix(in srgb, #2d7dd2 16%, var(--card-background-color))
      );
    --timeline-border: color-mix(in srgb, #6f7f91 45%, var(--divider-color));
    --timeline-handle: #6f7f91;
  }

  .overview-timeline-boost.mode-heat-cool {
    --timeline-border: color-mix(in srgb, #6f7f91 45%, var(--divider-color));
    --timeline-handle: #6f7f91;
  }

  .timeline-block.mode-auto,
  .overview-timeline-block.mode-auto,
  .overview-timeline-boost.mode-auto {
    --timeline-bg: color-mix(in srgb, #6f7f91 18%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, #6f7f91 45%, var(--divider-color));
    --timeline-handle: #6f7f91;
  }

  .timeline-block.mode-dry,
  .overview-timeline-block.mode-dry,
  .overview-timeline-boost.mode-dry {
    --timeline-bg: color-mix(in srgb, #b4872b 16%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, #b4872b 42%, var(--divider-color));
    --timeline-handle: #b4872b;
  }

  .timeline-block.mode-fan,
  .overview-timeline-block.mode-fan,
  .overview-timeline-boost.mode-fan {
    --timeline-bg: color-mix(in srgb, #2f8f83 16%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, #2f8f83 42%, var(--divider-color));
    --timeline-handle: #2f8f83;
  }

  .timeline-block.mode-keep,
  .overview-timeline-block.mode-keep,
  .overview-timeline-boost.mode-keep {
    --timeline-bg: color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, var(--primary-color) 38%, var(--divider-color));
    --timeline-handle: var(--primary-color);
  }

  .timeline-resize-handle {
    bottom: 0;
    cursor: ew-resize;
    pointer-events: auto;
    position: absolute;
    top: 0;
    width: 10px;
    z-index: 1;
  }

  .timeline-resize-handle::after {
    background: color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 72%, var(--card-background-color));
    border-radius: 999px;
    bottom: 10px;
    content: "";
    position: absolute;
    top: 10px;
    width: 3px;
  }

  .timeline-resize-handle.left {
    left: 0;
  }

  .timeline-resize-handle.left::after {
    left: 3px;
  }

  .timeline-resize-handle.right {
    right: 0;
  }

  .timeline-resize-handle.right::after {
    right: 3px;
  }

  .timeline-block:active {
    cursor: grabbing;
  }

  .timeline-block:active strong,
  .timeline-block:active span,
  .timeline-block:active small {
    cursor: grabbing;
  }

  .timeline-block:active .timeline-resize-handle {
    cursor: ew-resize;
  }

  .timeline-block.off,
  .overview-timeline-block.mode-off,
  .overview-timeline-boost.mode-off {
    --timeline-bg: color-mix(in srgb, var(--secondary-text-color) 14%, var(--card-background-color));
    --timeline-border: var(--divider-color);
    --timeline-handle: var(--secondary-text-color);
  }

  .timeline-block strong,
  .timeline-block span,
  .timeline-block small {
    cursor: inherit;
    display: block;
    max-width: 100%;
    overflow: hidden;
    pointer-events: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .timeline-block strong {
    font-size: ${fontSize.secondary};
  }

  .timeline-block span,
  .timeline-block small {
    font-size: ${fontSize.compact};
  }

  .timeline-block .timeline-primary-line {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .timeline-primary-line ha-icon {
    --mdc-icon-size: 12px;
    flex: 0 0 12px;
    pointer-events: none;
  }

  .timeline-primary-line > span { min-width: 0; }
  strong.timeline-primary-line > span { font-size: inherit; }
  .timeline-block.compact small { display: none; }
  .timeline-block,
  .timeline-block.compact,
  .timeline-block.tiny {
    container-type: inline-size;
    container-name: timeline-block;
    --timeline-content-inset: 10px;
    padding-inline: 2px;
  }

  .timeline-block.compact { --timeline-content-inset: 8px; }
  .timeline-block.tiny { --timeline-content-inset: 4px; }

  .timeline-block .timeline-primary-line,
  .timeline-block > small {
    box-sizing: border-box;
    padding-inline: var(--timeline-content-inset);
    width: 100%;
  }

  .timeline-primary-line > span { flex: 1; }

  @container timeline-block (max-width: 64px) {
    .timeline-block .timeline-primary-line { gap: 0; }
    .timeline-primary-line ha-icon { display: none; }
    .timeline-block .timeline-primary-line,
    .timeline-block > small { padding-inline: 0; }
    .timeline-block > small { display: none; }
  }
  .timeline-block:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }

  .timeline-empty {
    left: 12px;
    position: absolute;
    top: 12px;
  }

  .timeline-block.timeline-carry-over,
  .overview-timeline-block.overview-timeline-carry-over {
    background:
      repeating-linear-gradient(
        135deg,
        color-mix(in srgb, var(--secondary-background-color) 88%, var(--secondary-text-color) 12%) 0 7px,
        color-mix(in srgb, var(--secondary-background-color) 72%, var(--secondary-text-color) 28%) 7px 9px
      );
    border-color: color-mix(in srgb, var(--secondary-text-color) 55%, var(--divider-color));
    border-style: dashed;
    color: var(--secondary-text-color);
    cursor: default;
    opacity: 0.82;
    pointer-events: none;
  }

  .timeline-block.timeline-carry-over { pointer-events: auto; cursor: help; }

  .overview-timeline-block.overview-timeline-carry-over {
    cursor: pointer;
    pointer-events: auto;
    z-index: 2;
  }

  :is(.timeline-block, .overview-timeline-block)[data-preset-color] {
    --timeline-bg: color-mix(in srgb, var(--velair-preset-color) 18%, var(--card-background-color));
    --timeline-border: color-mix(in srgb, var(--velair-preset-color) 48%, var(--divider-color));
    --timeline-handle: var(--velair-preset-color);
    background: var(--timeline-bg);
    border-color: var(--timeline-border);
    color: var(--primary-text-color);
  }

  :is(.timeline-carry-over, .overview-timeline-carry-over)[data-preset-color] {
    background: repeating-linear-gradient(
      135deg,
      var(--timeline-bg) 0 7px,
      color-mix(in srgb, var(--velair-preset-color) 30%, var(--card-background-color)) 7px 9px
    );
  }

  .editable-block[data-preset-color] .block-time-field input {
    background-color: color-mix(in srgb, var(--velair-preset-color) 12%, var(--card-background-color));
    border-color: color-mix(in srgb, var(--velair-preset-color) 48%, var(--divider-color));
  }
`;
