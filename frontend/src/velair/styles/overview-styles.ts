import { css } from "lit";
import { PAUSE_UNDO_MS } from "../controllers/overview-pause-removal";
import { fontSize, fontWeight } from "./typography";
import { plannedReturnDepartureStatusStyles } from "../views/planned-return-departure-status";

export const overviewStyles = css`
${plannedReturnDepartureStatusStyles}
.overview-return-identity > .return-departure-confirmation { margin-inline-start: 34px; }
.overview-planned-return-summary { width: 100%; box-sizing: border-box; display: grid; grid-template-columns: minmax(0,1fr) 24px; column-gap: 12px; align-items: center; text-align: start; min-height: 44px; padding: 12px; margin-bottom: 12px; border: 1px solid color-mix(in srgb, var(--purple-color, #9c6ade) 35%, var(--divider-color)); border-radius: 10px; color: var(--primary-text-color); background: var(--secondary-background-color); }
.overview-return-body { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; min-width: 0; }
.overview-planned-return-summary { container-type: inline-size; }
.overview-return-end { display: flex; align-items: center; justify-content: center; width: 24px; min-height: 44px; border: 0; padding: 0; background: transparent; color: inherit; cursor: pointer; }
.overview-return-end:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 4px; }
.overview-return-identity { flex: 1 1 300px; min-width: 0; display: grid; grid-template-columns: minmax(0,1fr); align-items: center; gap: 4px 12px; }
.overview-return-open { flex: 1 1 180px; min-width: 0; display: grid; grid-template-columns: 24px minmax(0,1fr); gap: 10px; align-items: center; min-height: 44px; border: 0; padding: 0; color: inherit; font: inherit; background: transparent; text-align: start; cursor: pointer; }
.overview-return-open > span { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
.overview-return-open:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 3px; border-radius: 4px; }
.overview-return-counts { display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 4px 8px; min-width: 0; margin-inline-start: 34px; }
.overview-return-count { position: relative; display: inline-flex; align-items: center; min-height: 32px; gap: 6px; font-size: ${fontSize.secondary}; line-height: 18px; padding: 0 8px; border-radius: 6px; background: color-mix(in srgb, var(--card-background-color) 80%, #000); }
.overview-return-count > span[aria-hidden] { display: inline-flex; align-items: center; height: 32px; }
.overview-return-count-value { padding: 0; }
.overview-return-count .inline-help-overlay-wrapper { position: absolute; inset: 0; margin: 0; }
.overview-return-count .inline-help.inline-help-overlay { width: 100%; height: 100%; min-width: 0; min-height: 32px; border-radius: 6px; }
.overview-return-count > ha-icon { --mdc-icon-size: 18px; display: inline-flex; align-items: center; width: 18px; height: 18px; line-height: 18px; }
.overview-return-count-keyword { white-space: nowrap; }
.overview-planned-return-summary { cursor: pointer; }
.overview-planned-return-summary [title] { cursor: help; }
.overview-return-count .inline-help ha-icon { --mdc-icon-size: 18px; display: inline-flex; align-items: center; width: 18px; height: 18px; line-height: 18px; }
.overview-return-count .inline-help { min-width: 32px; min-height: 32px; line-height: 18px; }
.overview-return-timeline { flex: 2 1 100%; min-width: 0; max-width: 100%; display: grid; gap: 8px; box-sizing: border-box; padding-inline-start: 34px; }
@container (max-width: 819px) {
  .overview-return-end { align-self: start; }
}
@container (min-width: 560px) and (max-width: 819px) {
  .overview-return-identity { display: flex; flex-wrap: wrap; justify-content: start; gap: 4px 24px; padding-inline-start: 34px; }
  .overview-return-open { flex: 0 1 auto; margin-inline-start: -34px; }
  .overview-return-counts { margin-inline-start: 0; }
  .overview-return-identity > .return-departure-confirmation { flex-basis: 100%; margin-inline-start: 0; }
}
@container (min-width: 820px) {
  .overview-return-identity { flex-basis: 380px; grid-template-columns: minmax(0,1fr); gap: 2px; align-self: flex-start; }
  .overview-return-open { width: 100%; }
  .overview-return-counts { margin-inline-start: 34px; }
  .overview-return-timeline { flex-basis: 380px; padding-inline-start: 0; }
}
.overview-return-endpoints, .overview-return-modes { display: flex; justify-content: space-between; gap: 12px; min-width: 0; }
.overview-return-timeline-help { position: relative; min-height: 32px; }
.overview-return-timeline-help .inline-help-overlay-wrapper { position: absolute; inset: 0; }
.overview-return-timeline-help .inline-help-overlay { border-radius: 4px; }
.overview-return-endpoints > span, .overview-return-modes > span { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; flex: 0 1 auto; }
.overview-return-endpoints > span:last-child, .overview-return-modes > span:last-child { justify-content: flex-end; text-align: end; }
.overview-return-endpoints { font-weight: ${fontWeight.semibold}; font-size: ${fontSize.body}; }
.overview-return-modes { font-size: ${fontSize.secondary}; color: var(--secondary-text-color); }
.overview-return-timeline ha-icon { flex-shrink: 0; --mdc-icon-size: 18px; }
.overview-planned-return-summary small { color: var(--secondary-text-color); line-height: 1.5; }
.overview-planned-return-summary ha-icon { --mdc-icon-size: 20px; color: inherit; }
.overview-return-open > ha-icon, .overview-planned-return-signal ha-icon { --mdc-icon-size: 20px; color: var(--purple-color, #9c6ade); }
.overview-planned-return-signal, .overview-planned-return-forecast { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; font-size: ${fontSize.secondary}; line-height: 1.5; }
.overview-planned-return-signal { color: var(--primary-text-color); }
.overview-planned-return-forecast { color: var(--secondary-text-color); }
.overview-planned-return-forecast ha-icon { --mdc-icon-size: 16px; }
.overview-zone-return { --overview-return-accent: #65468b; position: relative; box-sizing: border-box; flex: 0 1 auto; max-width: 100%; height: 28px; padding: 0 9px 0 0; border: 1px solid var(--overview-return-accent); border-radius: 8px; background: var(--secondary-background-color); color: var(--primary-text-color); cursor: help; }
.overview-zone-return-label { display: inline-flex; align-items: center; align-self: stretch; gap: 7px; min-width: 0; max-width: 100%; }
.overview-zone-return-accent { display: inline-flex; align-items: center; align-self: stretch; gap: 5px; padding: 4px 8px; background: var(--overview-return-accent); color: white; border-radius: 7px 0 0 7px; flex: 0 0 auto; }
.overview-zone-return-accent small { font-size: ${fontSize.compact}; font-weight: ${fontWeight.semibold}; letter-spacing: .02em; line-height: 1; white-space: nowrap; }
.overview-zone-return-value { font-size: ${fontSize.secondary}; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.overview-zone-return .overview-zone-return-accent ha-icon { --mdc-icon-size: 17px; flex: 0 0 17px; width: 17px; height: 17px; color: inherit; }
.overview-zone-return .inline-help-tooltip:not(.visible) { display: none; }
.overview-summary {
  margin: 0;
}

.overview-status-card {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: grid;
  gap: 12px;
  padding: 14px;
}

.overview-status-card.status-running {
  border-color: color-mix(in srgb, var(--success-color, #2e7d32) 38%, var(--divider-color));
}

.overview-status-card.status-paused {
  border-color: color-mix(in srgb, var(--warning-color, #f9a825) 58%, var(--divider-color));
}

.overview-status-card.status-stopped {
  border-color: color-mix(in srgb, var(--error-color, #c62828) 54%, var(--divider-color));
}

.overview-status-heading {
  align-items: center;
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.overview-scheduler-state {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.overview-scheduler-state strong {
  font-size: ${fontSize.metric};
  line-height: 1.2;
}

.overview-state-value {
  align-items: center;
  display: inline-flex;
  gap: 6px;
  min-width: 0;
}

.overview-state-value ha-icon {
  --mdc-icon-size: 20px;
  flex: 0 0 auto;
}

.overview-state-value.running ha-icon {
  color: var(--success-color, #2e7d32);
}

.overview-state-value.paused ha-icon {
  color: var(--warning-color, #f9a825);
}

.overview-state-value.stopped ha-icon {
  color: var(--error-color, #c62828);
}

.overview-scheduler-detail {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  grid-column: 1 / -1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.overview-status-card .pause-progress {
  border-radius: 0;
  position: static;
}

.overview-status-card .pause-progress span {
  padding: 0 0 2px;
}

.overview-controls {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: end;
  justify-self: end;
  max-width: 100%;
}

.overview-pause-control {
  display: grid;
  width: fit-content;
}

.overview-pause-input {
  --overview-pause-digits: 6ch;
  align-items: stretch;
  background: var(--card-background-color);
  border: 1px solid #c99500;
  border-radius: 8px;
  display: grid;
  grid-template-columns: calc(var(--overview-pause-digits) + 18px) 28px 34px;
  height: 36px;
  width: fit-content;
}

.overview-pause-input input {
  background: transparent;
  border: 0;
  box-sizing: border-box;
  color: var(--primary-text-color);
  font: inherit;
  font-size: ${fontSize.body};
  height: 100%;
  margin-top: 0;
  min-width: 0;
  padding: 0 8px;
  width: calc(var(--overview-pause-digits) + 18px);
}

.overview-pause-input input:focus {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.overview-pause-unit {
  align-items: center;
  color: var(--secondary-text-color);
  display: inline-flex;
  font-size: ${fontSize.secondary};
  justify-content: center;
}

.overview-inline-button {
  align-items: center;
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  color: var(--primary-text-color);
  cursor: pointer;
  display: inline-flex;
  font: inherit;
  height: 36px;
  justify-content: center;
  min-width: 36px;
  padding: 0;
  white-space: nowrap;
}

.overview-pause-input .overview-inline-button {
  border-block: 0;
  border-inline-end: 0;
  border-inline-start: 0;
  border-radius: 0;
  border-top-right-radius: 7px;
  border-bottom-right-radius: 7px;
  height: 100%;
  min-width: 34px;
}

.overview-inline-button.warning {
  background: #c99500;
  border-color: #c99500;
  color: var(--text-primary-color);
}

.overview-inline-button.resume {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--text-primary-color);
}

.overview-inline-button.danger {
  background: var(--error-color, #c62828);
  border-color: var(--error-color, #c62828);
  color: var(--text-primary-color);
}

.overview-inline-button:disabled {
  cursor: default;
  opacity: 0.55;
}

.overview-boost-panel {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: grid;
  gap: 14px;
  margin-top: 14px;
  min-width: 0;
  padding: 12px;
}

.overview-boost-list {
  display: grid;
  gap: 8px;
  grid-template-columns: 1fr;
}

.overview-muted {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
}

.overview-empty-state {
  align-items: center;
  display: grid;
  gap: 10px;
  grid-template-columns: 28px minmax(0, 1fr);
  min-width: 0;
}

.overview-empty-state > ha-icon {
  --mdc-icon-size: 20px;
  color: var(--primary-color);
  justify-self: center;
}

.overview-empty-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.overview-climate-name {
  font-size: ${fontSize.section};
  font-weight: ${fontWeight.semibold};
  line-height: 1.2;
}

.overview-timeline-panel {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: grid;
  gap: 10px;
  isolation: isolate;
  margin-top: 14px;
  min-width: 0;
  padding: 12px;
  position: relative;
  z-index: 0;
}

.overview-timeline-scroll {
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding-bottom: 8px;
  position: relative;
  scrollbar-gutter: stable;
}

.overview-timeline-layout {
  --overview-timeline-name-column: 168px;
  --overview-timeline-row-gap: 8px;
  display: grid;
  grid-template-columns: var(--overview-timeline-name-column) minmax(480px, 1fr);
  min-width: calc(var(--overview-timeline-name-column) + 480px);
}

.overview-timeline-names,
.overview-timeline-rows {
  display: grid;
  gap: var(--overview-timeline-row-gap);
  grid-auto-rows: 34px;
  min-width: 0;
}

.overview-timeline-names {
  background: var(--secondary-background-color);
  left: 0;
  padding-right: 8px;
  position: sticky;
  z-index: 7;
}

/* Share row sizing across both columns when names need more than two lines. */
.overview-timeline-layout.has-name-context {
  grid-template-rows: repeat(var(--overview-timeline-row-count), minmax(34px, auto));
  row-gap: var(--overview-timeline-row-gap);
}
.overview-timeline-layout.has-name-context > .overview-timeline-names,
.overview-timeline-layout.has-name-context > .overview-timeline-rows {
  grid-row: span var(--overview-timeline-row-count);
  grid-template-rows: subgrid;
}
.overview-timeline-layout.has-name-context .overview-timeline-name {
  box-sizing: border-box;
  padding-block: 4px;
}
.overview-timeline-name .entity-name-context {
  overflow: visible;
  white-space: normal;
}

.overview-timeline-axis,
.overview-timeline-axis-spacer {
  min-height: 22px;
}

.overview-timeline-axis-spacer {
  grid-row: 1;
}

.overview-timeline-axis {
  color: var(--secondary-text-color);
  font-size: ${fontSize.compact};
  position: relative;
}

.overview-timeline-axis > span {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
}

.overview-timeline-axis > span:nth-of-type(1) {
  left: 0;
  transform: translateY(-50%);
}

.overview-timeline-axis > span:nth-of-type(2) {
  left: 25%;
}

.overview-timeline-axis > span:nth-of-type(3) {
  left: 50%;
}

.overview-timeline-axis > span:nth-of-type(4) {
  left: 75%;
}

.overview-timeline-axis > span:nth-of-type(5) {
  left: 100%;
  transform: translate(-100%, -50%);
}

.overview-timeline-now-label {
  background: color-mix(in srgb, var(--card-background-color) 84%, var(--primary-color) 16%);
  border: 1px solid color-mix(in srgb, var(--primary-color) 58%, var(--divider-color));
  border-radius: 999px;
  color: var(--primary-text-color);
  font-size: ${fontSize.chart};
  font-weight: ${fontWeight.semibold};
  left: clamp(26px, var(--overview-now-left), calc(100% - 26px));
  line-height: 1;
  padding: 2px 5px;
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  white-space: nowrap;
  z-index: 3;
}

.overview-timeline-rows {
  position: relative;
}

.overview-timeline-now-line {
  bottom: 0;
  left: var(--overview-now-left);
  pointer-events: none;
  position: absolute;
  top: 22px;
  transform: translateX(-50%);
  width: 2px;
  z-index: 2;
}

.overview-timeline-now-line::before {
  background: color-mix(in srgb, var(--primary-color) 76%, var(--card-background-color));
  border-radius: 999px;
  bottom: 0;
  content: "";
  left: 0;
  position: absolute;
  top: 0;
  width: 2px;
}

.overview-timeline-name {
  align-items: center;
  background: var(--secondary-background-color);
  border-bottom: 1px solid var(--divider-color);
  display: flex;
  gap: 6px;
  /* Put separators halfway between tracks so both text lines have breathing room. */
  margin-block: calc(var(--overview-timeline-row-gap) / -2);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.overview-timeline-name span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.overview-timeline-name ha-icon {
  --mdc-icon-size: 16px;
  align-items: center;
  color: var(--secondary-text-color);
  display: inline-flex;
  flex: 0 0 auto;
  height: 100%;
  justify-content: center;
  line-height: 1;
}

.overview-climate-identity { display: grid; align-content: center; gap: 2px; min-width: 0; }
.overview-group-subtitle { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; font-weight: ${fontWeight.regular}; line-height: 1.2; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.overview-timeline-name .overview-climate-identity { flex: 1; }
.overview-timeline-name .overview-climate-name { display: block; line-height: 1.2; }

.overview-timeline-name.paused {
  color: var(--secondary-text-color);
}

.overview-timeline-name.paused ha-icon {
  color: var(--warning-color, #c99500);
}

.overview-timeline-name.profiled ha-icon {
  color: var(--overview-profile-accent, var(--primary-color));
}

.overview-timeline-track {
  background:
    linear-gradient(to right, var(--divider-color) 1px, transparent 1px) 0 0 / 25% 100%,
    var(--card-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  min-width: 0;
  overflow: visible;
  position: relative;
}

.overview-timeline-track.paused-indefinite .overview-timeline-block,
.overview-timeline-track.paused-indefinite .overview-timeline-boost {
  filter: grayscale(0.9) saturate(0.35);
}

.overview-timeline-block {
  align-items: center;
  background: var(--timeline-bg, color-mix(in srgb, var(--primary-color) 20%, var(--card-background-color)));
  border: 1px solid var(--timeline-border, color-mix(in srgb, var(--primary-color) 48%, var(--divider-color)));
  border-radius: 8px;
  bottom: 0;
  box-sizing: border-box;
  color: var(--primary-text-color);
  cursor: pointer;
  display: flex;
  min-width: 0;
  overflow: hidden;
  padding: 0 7px;
  position: absolute;
  text-align: left;
  top: 0;
  z-index: 3;
}

.overview-timeline-pause {
  align-items: center;
  background:
    linear-gradient(
      135deg,
      color-mix(in srgb, var(--card-background-color) 84%, var(--secondary-text-color) 16%) 0%,
      color-mix(in srgb, var(--card-background-color) 84%, var(--secondary-text-color) 16%) 42%,
      color-mix(in srgb, var(--card-background-color) 70%, var(--secondary-text-color) 30%) 42%,
      color-mix(in srgb, var(--card-background-color) 70%, var(--secondary-text-color) 30%) 58%,
      color-mix(in srgb, var(--card-background-color) 84%, var(--secondary-text-color) 16%) 58%,
      color-mix(in srgb, var(--card-background-color) 84%, var(--secondary-text-color) 16%) 100%
    ) 0 0 / 14px 14px,
    color-mix(in srgb, var(--card-background-color) 74%, var(--secondary-text-color) 26%);
  border: 1px solid color-mix(in srgb, var(--secondary-text-color) 58%, var(--divider-color));
  border-radius: 8px;
  bottom: 0;
  box-sizing: border-box;
  color: var(--primary-text-color);
  cursor: pointer;
  display: flex;
  justify-content: center;
  min-width: 0;
  overflow: hidden;
  padding: 0 7px;
  position: absolute;
  text-align: center;
  top: 0;
  z-index: 5;
}

.overview-timeline-pause.indefinite {
  border-style: dashed;
}

.overview-timeline-pause ha-icon {
  --mdc-icon-size: 13px;
  color: var(--warning-color, #c99500);
  flex: 0 0 auto;
}

.overview-timeline-boost {
  align-items: center;
  background: color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 12%, var(--card-background-color));
  border: 2px solid color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 86%, var(--card-background-color));
  border-radius: 8px;
  bottom: 0;
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--card-background-color) 70%, transparent),
    0 0 10px color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 28%, transparent);
  box-sizing: border-box;
  color: var(--primary-text-color);
  cursor: pointer;
  display: flex;
  isolation: isolate;
  min-width: 0;
  overflow: hidden;
  padding: 0 7px;
  position: absolute;
  text-align: left;
  top: 0;
  z-index: 4;
}

.overview-timeline-boost::before,
.overview-timeline-boost::after {
  animation: velair-overview-boost-bars 4.8s linear infinite;
  background:
    linear-gradient(
      110deg,
      transparent 0%,
      color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 18%, transparent) 28%,
      color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 58%, transparent) 50%,
      color-mix(in srgb, var(--timeline-handle, var(--primary-color)) 18%, transparent) 72%,
      transparent 100%
    );
  background-position: -72% 0;
  background-repeat: no-repeat;
  background-size: 42% 100%;
  border-radius: inherit;
  content: "";
  inset: 0;
  opacity: 0;
  pointer-events: none;
  position: absolute;
  width: auto;
  z-index: 0;
}

.overview-timeline-boost::after {
  animation-delay: -2.4s;
}

.overview-timeline-boost ha-icon {
  --mdc-icon-size: 13px;
  color: var(--timeline-handle, var(--primary-color));
  flex: 0 0 auto;
}

.overview-timeline-block-main {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0 4px;
  line-height: 1.1;
  max-width: 100%;
  overflow: hidden;
  pointer-events: none;
  position: relative;
  z-index: 1;
}

.overview-timeline-block-main > span,
.overview-timeline-block-main > small {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.overview-timeline-block-main > span {
  font-size: ${fontSize.compact};
}

.overview-timeline-block-main > small {
  font-size: ${fontSize.chart};
}

.overview-timeline-block.compact .overview-timeline-block-main > small,
.overview-timeline-block.tiny .overview-timeline-block-main {
  display: none;
}

.overview-timeline-fit-labels .overview-timeline-block .overview-timeline-block-main,
.overview-timeline-fit-labels .overview-timeline-boost-label {
  display: flex;
  flex-wrap: wrap;
  align-content: start;
  height: 1.15em;
  font-size: ${fontSize.compact};
  line-height: 1.15;
}

.overview-timeline-fit-labels .overview-timeline-block .overview-timeline-block-main { width: 100%; gap: 0; }

/* A zero-width first item lets an oversized label wrap out of the visible line. */
.overview-timeline-fit-labels .overview-timeline-block .overview-timeline-block-main::before,
.overview-timeline-fit-labels .overview-timeline-boost-label::before {
  content: "";
  flex: 0 0 0px;
  height: 1.15em;
  order: -2;
}

.overview-timeline-fit-labels .overview-timeline-block .overview-timeline-block-main > :is(span, small),
.overview-timeline-fit-labels .overview-timeline-boost-label > :is(span, small) {
  display: block;
  flex: none;
}

.overview-timeline-fit-labels .overview-timeline-carry-target {
  order: -1;
  font-size: inherit;
}

.overview-timeline-fit-labels :is(.overview-timeline-block-main, .overview-timeline-boost-label) > small:not(.overview-timeline-carry-target),
.overview-timeline-fit-labels .overview-timeline-carry-source { margin-inline-start: 4px; }

@keyframes velair-overview-boost-bars {
  0% {
    background-position: -72% 0;
    opacity: 0;
  }

  14% {
    opacity: 1;
  }

  86% {
    opacity: 1;
  }

  100% {
    background-position: 172% 0;
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .overview-timeline-boost::before,
  .overview-timeline-boost::after {
    animation: none;
  }
}

.overview-timeline-tap-detail {
  align-items: center;
  background: var(--card-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.16));
  box-sizing: border-box;
  color: var(--primary-text-color);
  display: none;
  gap: 8px;
  max-width: min(calc(100% - 16px), 360px);
  min-width: 0;
  padding: 8px 8px 8px 10px;
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 6;
}

.overview-timeline-tap-detail.align-start {
  left: max(8px, var(--overview-detail-left, 50%));
}

.overview-timeline-tap-detail.align-center {
  left: clamp(88px, var(--overview-detail-left, 50%), calc(100% - 88px));
  transform: translate(-50%, -50%);
}

.overview-timeline-tap-detail.align-end {
  right: max(8px, calc(100% - var(--overview-detail-left, 50%)));
}

.overview-timeline-tap-detail span {
  flex: 1 1 auto;
  font-size: ${fontSize.secondary};
  min-width: 0;
}

.overview-timeline-tap-detail button {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--secondary-text-color);
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 auto;
  height: 24px;
  justify-content: center;
  padding: 0;
  width: 24px;
}

.overview-timeline-tap-detail ha-icon {
  --mdc-icon-size: 16px;
}

@media (hover: none), (pointer: coarse) {
  .overview-timeline-tap-detail {
    display: flex;
  }
}

.overview-timeline-empty {
  align-items: center;
  background: color-mix(in srgb, var(--card-background-color) 92%, transparent);
  bottom: 0;
  color: var(--secondary-text-color);
  display: flex;
  font-size: ${fontSize.secondary};
  left: 10px;
  padding: 0 10px;
  position: absolute;
  top: 0;
  width: max-content;
  z-index: 6;
}

.overview-zones {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: grid;
  gap: 10px;
  margin-top: 14px;
  min-width: 0;
  padding: 12px;
}

.overview-section-title {
  grid-column: 1 / -1;
  padding: 0 2px;
}

.overview-zone-cards { display: grid; gap: 10px; }
.overview-zone-card { background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 8px; container-name: overview-zone-card; container-type: inline-size; display: grid; gap: 10px; padding: 12px; }
.overview-zone-profile { align-items: center; background: var(--secondary-background-color); border: 1px solid var(--overview-profile-accent, var(--primary-color)); border-radius: 8px; box-sizing: border-box; display: inline-flex; flex: 0 1 auto; gap: 7px; max-width: 100%; min-height: 28px; min-width: 0; overflow: hidden; padding: 0 9px 0 0; }
.overview-zone-profile-accent { align-items: center; align-self: stretch; background: var(--overview-profile-accent, var(--primary-color)); color: white; display: inline-flex; flex: 0 0 auto; gap: 5px; justify-content: center; padding: 4px 8px; }
.overview-zone-profile ha-icon { --mdc-icon-size: 17px; align-items: center; display: inline-flex; justify-content: center; line-height: 1; }
.overview-zone-profile small { color: inherit; font-size: ${fontSize.compact}; font-weight: ${fontWeight.semibold}; letter-spacing: .02em; line-height: 1; }
.overview-zone-profile strong { color: var(--primary-text-color); font-size: ${fontSize.secondary}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.overview-zone-card-heading { align-items: start; display: grid; gap: 12px; grid-template-columns: minmax(150px, .75fr) minmax(0, 1.5fr) minmax(160px, 220px); min-width: 0; }
.overview-zone-card-name { display: grid; gap: 2px; min-width: 0; }
.overview-zone-card-name strong, .overview-zone-card-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.overview-zone-card-name span { color: var(--secondary-text-color); font-size: ${fontSize.compact}; }
.overview-zone-card-name .entity-name-context { font-size: ${fontSize.secondary}; overflow: visible; white-space: normal; }
.overview-zone-activity { align-items: center; align-self: start; box-sizing: border-box; display: grid; gap: 8px; grid-column: 3; grid-template-columns: minmax(0, max-content) 38px; justify-self: end; max-width: 220px; min-width: 0; width: fit-content; }
.overview-manual-control { align-items: center; display: grid; gap: 4px; grid-column: 2; justify-self: start; min-width: 0; }
.manual-control-segmented { background: var(--secondary-background-color); border: 1px solid color-mix(in srgb, var(--primary-text-color) 24%, var(--divider-color)); border-radius: 8px; display: grid; grid-template-columns: repeat(2, max-content); max-width: 100%; min-width: 0; overflow: hidden; width: fit-content; }
.manual-control-segmented button { align-items: center; background: transparent; border: 0; border-radius: 0; box-sizing: border-box; color: var(--secondary-text-color); cursor: pointer; display: inline-flex; font: inherit; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; gap: 4px; justify-content: center; line-height: 1; min-height: 26px; min-width: 0; padding: 3px 7px; transition: background-color 120ms ease, color 120ms ease, filter 120ms ease; white-space: nowrap; }
.manual-control-segmented button ha-icon { --mdc-icon-size: 13px; color: currentColor; flex: 0 0 auto; width: 13px; height: 13px; }
.manual-control-segmented button + button { border-inline-start: 1px solid color-mix(in srgb, var(--primary-text-color) 20%, var(--divider-color)); }
.manual-control-segmented button:not([aria-pressed="true"]):not([aria-disabled="true"]):hover { background: color-mix(in srgb, var(--primary-color) 18%, var(--secondary-background-color)); color: var(--primary-text-color); }
.manual-control-segmented button[aria-pressed="true"] { background: var(--primary-color); color: var(--text-primary-color, var(--card-background-color)); font-weight: ${fontWeight.semibold}; }
.manual-control-segmented button[aria-pressed="true"]:not([aria-disabled="true"]):hover { background: color-mix(in srgb, var(--primary-color) 88%, var(--primary-text-color)); }
.manual-control-segmented button:active:not([aria-disabled="true"]) { filter: brightness(.92); }
.manual-control-segmented button[aria-disabled="true"] { cursor: not-allowed; opacity: .55; }
.manual-control-segmented button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -3px; position: relative; z-index: 1; }
.manual-control-segmented button[aria-pressed="true"]:focus-visible { outline-color: var(--text-primary-color, var(--card-background-color)); }
.manual-control-detail, .manual-control-reason { color: var(--secondary-text-color); font-size: ${fontSize.compact}; line-height: 1.35; }
.zone-pause-actions { min-width: 0; margin-top: 2px; }
.zone-pause-link, .zone-pause-countdown {
  box-sizing: border-box; display: inline-flex; align-items: center; justify-content: space-between;
  background: color-mix(in srgb, var(--primary-color) 7%, var(--card-background-color));
  border: 1px solid color-mix(in srgb, var(--primary-color) 22%, var(--divider-color));
  border-radius: 8px; max-width: 100%; min-height: 32px; padding: 4px 8px; gap: 8px;
  font: inherit; font-size: ${fontSize.secondary}; color: var(--secondary-text-color); overflow-wrap: anywhere;
}
.zone-pause-link, .zone-pause-undo { cursor: pointer; }
.zone-pause-link:hover, .zone-pause-undo:hover { background: color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color)); }
.zone-pause-status, .zone-pause-action, .zone-pause-undo {
  display: inline-flex; align-items: center; gap: 4px; min-width: 0; --mdc-icon-size: 16px;
}
.zone-pause-status { color: var(--primary-text-color); }
.zone-pause-status ha-icon, .zone-pause-info ha-icon { color: var(--warning-color, #f9a825); }
.zone-pause-link ha-icon, .zone-pause-undo ha-icon { flex-shrink: 0; }
.zone-pause-undo { background: transparent; padding: 3px 0; border: 0; font: inherit; }
.zone-pause-action, .zone-pause-undo {
  border-inline-start: 1px solid var(--divider-color); padding-inline-start: 8px;
  color: var(--primary-color); font-weight: ${fontWeight.semibold};
}
.zone-pause-link:focus-visible, .zone-pause-undo:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
.zone-pause-link:disabled { opacity: .55; cursor: wait; }
.zone-pause-countdown {
  --notice-accent: var(--primary-color); position: relative; font-variant-numeric: tabular-nums;
  padding-block: 2px 9px;
}
.zone-pause-countdown .notice-progress-track { inset: auto 8px 5px; }
.zone-pause-countdown .notice-progress-fill { display: block; animation-duration: ${PAUSE_UNDO_MS}ms; }
@media (prefers-reduced-motion: no-preference) {
  .zone-pause-countdown, .zone-pause-actions, .zone-pause-confirm { animation: zone-pause-enter 150ms ease-out; }
}
@keyframes zone-pause-enter { from { opacity: 0; transform: translateY(3px); } }
.documentation-dialog.zone-pause-dialog {
  margin: auto; padding: 0 0 16px; font: inherit; font-size: ${fontSize.action}; overflow-wrap: anywhere;
}
.zone-pause-dialog .documentation-dialog-header {
  gap: 10px; padding: 6px 10px 6px 16px; border-bottom: 1px solid var(--divider-color);
}
.zone-pause-dialog .documentation-dialog-header h2 {
  font-size: ${fontSize.heading}; font-weight: ${fontWeight.semibold}; line-height: 1.25;
}
.zone-pause-dialog .documentation-close span {
  display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%;
  background: var(--secondary-background-color);
}
.zone-pause-dialog .documentation-close ha-icon { --mdc-icon-size: 16px; width: 16px; height: 16px; }
.zone-pause-dialog .documentation-close:hover { background: transparent; color: var(--primary-text-color); }
.zone-pause-dialog .documentation-close:hover span {
  background: color-mix(in srgb, var(--primary-text-color) 9%, var(--secondary-background-color));
}
.zone-pause-dialog .documentation-close:focus-visible { outline-color: var(--primary-text-color); outline-offset: -5px; }
.zone-pause-dialog > :is(.zone-pause-item, p) { margin-inline: 16px; }
.zone-pause-dialog .documentation-dialog-header + * { margin-top: 14px; }
.zone-pause-item {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center;
}
.zone-pause-item + .zone-pause-item { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--divider-color); }
.zone-pause-item[data-selected] .zone-pause-info, .zone-pause-confirm, .zone-pause-item .zone-pause-countdown { grid-column: 1 / -1; }
.zone-pause-info, .zone-pause-confirm { display: grid; grid-template-columns: 18px minmax(0, 1fr); column-gap: 8px; }
.zone-pause-info { row-gap: 4px; align-items: center; }
.zone-pause-item .zone-pause-countdown {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; padding: 6px 12px 16px;
  border-color: var(--divider-color); background: var(--secondary-background-color);
}
.zone-pause-item .notice-progress-track { inset: auto 12px 7px; }
.zone-pause-item [role="timer"] { color: var(--primary-text-color); font-weight: ${fontWeight.semibold}; }
.zone-pause-hint { display: flex; grid-column: 1 / -1; gap: 6px; align-items: start; }
.zone-pause-hint ha-icon { --mdc-icon-size: 15px; flex-shrink: 0; }
.zone-pause-info ha-icon { --mdc-icon-size: 18px; }
.zone-pause-info small { grid-column: 2; }
.zone-pause-dialog strong { font-weight: ${fontWeight.semibold}; }
.zone-pause-dialog p, .zone-pause-item small { color: var(--secondary-text-color); }
.zone-pause-item small { font-size: ${fontSize.secondary}; line-height: 1.4; }
.zone-pause-confirm .notice { grid-column: 2; margin: 0 0 12px; gap: 8px; }
.zone-pause-dialog-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.zone-pause-dialog-actions > .command-button { width: auto; }
@media (any-pointer: coarse) {
  .zone-pause-link { min-height: 40px; }
  .zone-pause-undo { min-height: 36px; }
}
.overview-zone-activity-copy { display: grid; gap: 1px; min-width: 0; text-align: end; }
.overview-zone-activity-copy strong, .overview-zone-activity-copy small { overflow-wrap: anywhere; white-space: normal; }
.overview-zone-activity-summary { display: grid; font-size: ${fontSize.secondary}; gap: 2px; grid-template-columns: minmax(0, 1fr); line-height: 1.3; min-width: 0; }
.overview-zone-activity-summary.stacked { grid-template-columns: minmax(0, 1fr); }
.overview-zone-activity-separator { display: none; }
.overview-zone-activity-summary.stacked .overview-zone-activity-context { grid-column: 1 / -1; }
.overview-zone-activity-summary strong { color: var(--primary-text-color); font-size: ${fontSize.action}; font-weight: ${fontWeight.semibold}; line-height: inherit; }
.overview-zone-activity-context,
.overview-zone-activity-separator { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: inherit; }
.overview-zone-activity-detail { color: var(--secondary-text-color); font-size: ${fontSize.compact}; line-height: 1.25; }
.overview-zone-activity-icon { align-items: center; background: color-mix(in srgb, var(--primary-color) 10%, transparent); border-radius: 9px; color: var(--primary-color); display: inline-flex; height: 38px; justify-content: center; width: 38px; }
.overview-zone-activity-icon ha-icon { --mdc-icon-size: 21px; }
.overview-zone-activity.state-boost .overview-zone-activity-icon { background: color-mix(in srgb, var(--warning-color, #f9a825) 12%, transparent); color: var(--warning-color, #f9a825); }
.overview-zone-activity.state-paused .overview-zone-activity-icon,
.overview-zone-activity.state-stopped .overview-zone-activity-icon,
.overview-zone-activity.state-idle .overview-zone-activity-icon { background: color-mix(in srgb, var(--secondary-text-color) 10%, transparent); color: var(--secondary-text-color); }
.overview-zone-activity.action-heating .overview-zone-activity-icon { background: color-mix(in srgb, var(--deep-orange-color, #e65100) 12%, transparent); color: var(--deep-orange-color, #e65100); }
.overview-zone-activity.action-cooling .overview-zone-activity-icon { background: color-mix(in srgb, var(--info-color, #0277bd) 12%, transparent); color: var(--info-color, #0277bd); }
.overview-zone-activity.action-drying .overview-zone-activity-icon,
.overview-zone-activity.action-fan .overview-zone-activity-icon { background: color-mix(in srgb, var(--primary-color) 10%, transparent); color: var(--primary-color); }
.overview-zone-activity.action-idle .overview-zone-activity-icon,
.overview-zone-activity.action-off .overview-zone-activity-icon { background: color-mix(in srgb, var(--secondary-text-color) 10%, transparent); color: var(--secondary-text-color); }
.overview-zone-activity[data-equipment-tone] .overview-zone-activity-icon { background: color-mix(in srgb, var(--secondary-text-color) 10%, transparent); color: var(--secondary-text-color); }
.overview-zone-activity-timing { color: var(--primary-text-color); font-size: ${fontSize.compact}; font-variant-numeric: tabular-nums; line-height: 1.3; }
.overview-zone-signal.overview-external-signal { --overview-external-accent: var(--info-color, #039be5); --overview-external-state-color: var(--info-color, #039be5); background: var(--secondary-background-color); border-color: var(--overview-external-accent); box-sizing: border-box; flex: 0 1 auto; gap: 7px; max-width: 100%; min-height: 28px; min-width: 0; overflow: hidden; padding: 0 8px 0 0; }
.overview-external-signal-accent { align-items: center; align-self: stretch; background: var(--overview-external-accent); color: white; display: inline-flex; flex: 0 1 auto; gap: 5px; justify-content: center; min-width: 0; padding: 4px 8px; }
.overview-external-signal .overview-external-signal-accent small { align-items: center; align-self: center; color: inherit; display: inline-flex; font-size: ${fontSize.compact}; font-weight: ${fontWeight.semibold}; height: 20px; letter-spacing: .02em; line-height: 1; overflow: hidden; text-overflow: ellipsis; }
.overview-external-signal .overview-external-signal-accent ha-icon { --mdc-icon-size: 17px; color: inherit; flex: 0 0 20px; height: 20px; transform: none; width: 20px; }
.overview-external-signal > strong { color: var(--primary-text-color); flex: 0 1 auto; font-size: ${fontSize.secondary}; line-height: 1.3; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.overview-external-state { align-items: center; background: color-mix(in srgb, var(--overview-external-state-color) 12%, transparent); border: 1px solid color-mix(in srgb, var(--overview-external-state-color) 34%, transparent); border-radius: 50%; box-sizing: border-box; color: var(--overview-external-state-color); display: inline-flex; flex: 0 0 20px; height: 20px; justify-content: center; line-height: 0; width: 20px; }
.overview-external-state ha-icon { --mdc-icon-size: 13px; color: inherit; flex: 0 0 13px; height: 13px; transform: none; width: 13px; }
.overview-external-signal .inline-help-wrapper { flex: 0 0 auto; overflow: visible; }
.overview-external-signal .inline-help { color: var(--secondary-text-color); }
.overview-external-signal.external-accepted { --overview-external-state-color: var(--success-color, #43a047); }
.overview-external-signal.external-publishing { --overview-external-state-color: var(--primary-color); }
.overview-external-signal.external-failed,
.overview-external-signal.external-unavailable { --overview-external-state-color: var(--error-color, #d93025); }
.overview-zone-details { background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 7px; min-width: 0; padding: 7px 9px; }
.overview-zone-metrics { display: flex; flex-wrap: wrap; gap: 6px; }
.overview-zone-metric { border-right: 1px solid var(--divider-color); display: grid; gap: 2px; min-width: 66px; padding: 1px 12px 1px 2px; }
.overview-zone-metric:last-child { border-right: 0; padding-right: 2px; }
.overview-zone-metric small { color: var(--secondary-text-color); font-size: ${fontSize.compact}; text-transform: uppercase; }
.overview-zone-metric strong, .overview-zone-metric .preset-goal { font-size: ${fontSize.metric}; }
.overview-assist-flow { align-items: stretch; display: flex; flex-wrap: wrap; gap: 6px; }
.overview-assist-group { border-right: 1px solid var(--divider-color); display: grid; gap: 5px; padding: 1px 14px 1px 2px; }
.overview-assist-group > small, .overview-assist-offset small { color: var(--secondary-text-color); font-size: ${fontSize.compact}; text-transform: uppercase; }
.overview-assist-group > div { display: flex; gap: 14px; }
.overview-assist-metric, .overview-assist-offset { display: grid; gap: 2px; }
.overview-assist-offset { align-content: end; border-right: 1px solid var(--divider-color); padding: 1px 14px 1px 2px; }
.overview-assist-flow > :last-child { border-right: 0; padding-right: 2px; }
.overview-assist-metric small { color: var(--secondary-text-color); font-size: ${fontSize.compact}; text-transform: uppercase; }
.overview-assist-metric strong, .overview-assist-metric .preset-goal { font-size: ${fontSize.heading}; }
.overview-assist-offset strong { font-size: ${fontSize.heading}; }
.overview-zone-signals { align-items: center; display: flex; flex-wrap: wrap; gap: 10px; grid-column: 1 / -1; grid-row: 2; min-width: 0; overflow: visible; white-space: normal; }
.overview-zone-signals:not(:has(> *)) { display: none; }
.overview-zone-signal {
  align-items: center;
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: inline-flex;
  flex: 0 0 auto;
  gap: 5px;
  padding: 3px 7px 3px 5px;
  white-space: nowrap;
}
.overview-zone-signal > span { align-items: baseline; display: flex; gap: 3px; line-height: 1.3; min-width: 0; }
.overview-zone-signal small { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: inherit; }
.overview-zone-signal strong { font-size: ${fontSize.secondary}; line-height: inherit; overflow: hidden; text-overflow: ellipsis; }
.overview-zone-signal ha-icon {
  --mdc-icon-size: 16px;
  align-items: center;
  align-self: center;
  color: var(--secondary-text-color);
  display: inline-flex;
  flex: 0 0 20px;
  height: 20px;
  justify-content: center;
  line-height: 0;
  transform: translateY(-1px);
  width: 20px;
}
.overview-zone-signal.room-assist {
  background: color-mix(in srgb, var(--info-color, #039be5) 9%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--info-color, #039be5) 38%, var(--divider-color));
}
.overview-zone-signal.room-assist ha-icon { color: var(--info-color, #039be5); }
.overview-zone-signal.comfort-environment {
  background: color-mix(in srgb, var(--success-color, #43a047) 9%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--success-color, #43a047) 38%, var(--divider-color));
}
.overview-zone-signal.comfort-environment ha-icon { color: var(--success-color, #43a047); }
.overview-zone-signal.comfort-air {
  background: color-mix(in srgb, var(--cyan-color, #00897b) 9%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--cyan-color, #00897b) 38%, var(--divider-color));
}
.overview-zone-signal.comfort-air ha-icon { color: var(--cyan-color, #00897b); }
.overview-zone-signal.comfort-data {
  background: color-mix(in srgb, var(--warning-color, #f9a825) 9%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--warning-color, #f9a825) 38%, var(--divider-color));
}
.overview-zone-signal.comfort-data ha-icon { color: var(--warning-color, #f9a825); }
.overview-zone-signal.comfort-data.info {
  background: color-mix(in srgb, var(--info-color, #039be5) 9%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--info-color, #039be5) 38%, var(--divider-color));
}
.overview-zone-signal.comfort-data.info ha-icon { color: var(--info-color, #039be5); }
.overview-zone-signal.warning {
  background: color-mix(in srgb, var(--warning-color, #f9a825) 10%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--warning-color, #f9a825) 45%, var(--divider-color));
}
.overview-zone-signal.warning ha-icon { color: var(--warning-color, #f9a825); }
.overview-zone-signal.error {
  background: color-mix(in srgb, var(--error-color, #d93025) 10%, var(--card-background-color));
  border-color: color-mix(in srgb, var(--error-color, #d93025) 45%, var(--divider-color));
}
.overview-zone-signal.error ha-icon { color: var(--error-color, #d93025); }
.overview-zone-signals :is(.overview-zone-profile, .overview-zone-return, .overview-zone-signal) { font-family: inherit; font-size: ${fontSize.secondary}; line-height: 1.2; }
.overview-zone-signals :is(.overview-zone-profile, .overview-zone-return, .overview-zone-signal) strong { font-family: inherit; font-size: ${fontSize.secondary}; font-weight: ${fontWeight.semibold}; line-height: 1.2; }
.overview-zone-signals :is(.overview-zone-profile-accent, .overview-zone-return-accent, .overview-zone-signal-accent) small { font-family: inherit; font-size: ${fontSize.compact}; font-weight: ${fontWeight.semibold}; letter-spacing: .02em; line-height: 1; }
.overview-zone-signals .overview-zone-signal:not(.overview-external-signal) { --overview-signal-accent: color-mix(in srgb, var(--info-color, #039be5) 60%, #000); position: relative; box-sizing: border-box; height: 28px; max-width: 100%; min-width: 0; flex: 0 1 auto; gap: 7px; padding: 0 9px 0 0; border-color: var(--overview-signal-accent); background: var(--secondary-background-color); cursor: help; }
.overview-zone-signals .overview-zone-signal .inline-help-tooltip:not(.visible) { display: none; }
.overview-zone-signals .comfort-environment.normal { --overview-signal-accent: color-mix(in srgb, var(--success-color, #43a047) 60%, #000); }
.overview-zone-signals .comfort-air.normal { --overview-signal-accent: color-mix(in srgb, var(--cyan-color, #00897b) 60%, #000); }
.overview-zone-signals .overview-zone-signal.warning { --overview-signal-accent: color-mix(in srgb, var(--warning-color, #f9a825) 55%, #000); }
.overview-zone-signals .overview-zone-signal.error { --overview-signal-accent: color-mix(in srgb, var(--error-color, #d93025) 65%, #000); }
.overview-zone-signals .overview-zone-signal-accent { align-items: center; align-self: stretch; background: var(--overview-signal-accent); border-radius: 7px 0 0 7px; color: white; display: inline-flex; flex: 0 0 auto; gap: 5px; padding: 4px 8px; }
.overview-zone-signals .overview-zone-signal-accent small { color: inherit; white-space: nowrap; }
.overview-zone-signals .overview-zone-signal-accent ha-icon { --mdc-icon-size: 17px; color: inherit; flex: 0 0 17px; height: 17px; width: 17px; transform: none; }
.overview-zone-signals .overview-zone-signal .overview-zone-signal-value { color: var(--primary-text-color); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@container overview-zone-card (max-width: 1120px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr) minmax(120px, 220px); }
  .overview-zone-card-name { grid-column: 1; grid-row: 1; }
  .overview-zone-activity { grid-column: 2; grid-row: 1; max-width: 220px; }
  .overview-manual-control { grid-column: 1 / -1; grid-row: 2; }
  .overview-zone-signals { grid-column: 1 / -1; grid-row: 3; }
  .overview-zone-signal strong { overflow: visible; text-overflow: clip; }
}
@media (max-width: 1200px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr) minmax(120px, 220px); }
  .overview-zone-card-name { grid-column: 1; grid-row: 1; }
  .overview-zone-activity { grid-column: 2; grid-row: 1; max-width: 220px; }
  .overview-manual-control { grid-column: 1 / -1; grid-row: 2; }
  .overview-zone-signals { grid-column: 1 / -1; grid-row: 3; }
  .overview-zone-signal strong { overflow: visible; text-overflow: clip; }
}
@container overview-zone-card (max-width: 600px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr) minmax(120px, 46%); }
  .overview-zone-card-name { grid-column: 1; grid-row: 1; }
  .overview-zone-activity { grid-column: 2; grid-row: 1; grid-template-columns: minmax(0, max-content) 38px; justify-self: end; max-width: 100%; width: fit-content; }
  .overview-zone-activity-copy strong,
  .overview-zone-activity-copy small { overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }
  .overview-zone-activity-summary.stacked { display: grid; }
  .overview-zone-signals { gap: 7px; margin: 3px 0; padding: 2px 0; }
}
@media (max-width: 600px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr) minmax(120px, 46%); }
  .overview-zone-card-name { grid-column: 1; grid-row: 1; }
  .overview-zone-activity { grid-column: 2; grid-row: 1; grid-template-columns: minmax(0, max-content) 38px; justify-self: end; max-width: 100%; width: fit-content; }
  .overview-zone-activity-copy strong,
  .overview-zone-activity-copy small { overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }
  .overview-zone-activity-summary.stacked { display: grid; }
  .overview-zone-signals { gap: 7px; margin: 3px 0; padding: 2px 0; }
  .overview-zone-profile { max-width: 100%; }
  .overview-zone-details { padding: 6px 8px; }
  .overview-zone-metric, .overview-assist-group, .overview-assist-offset { padding-right: 9px; }
}
@container overview-zone-card (max-width: 420px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr) minmax(120px, 55%); gap: 10px; }
}
/* Keep the selector below the name independently of the activity text's height. */
@container overview-zone-card (min-width: 320px) and (max-width: 1120px) {
  .overview-zone-card-heading:has(> .overview-manual-control) {
    grid-template-columns: minmax(min-content, 1fr) minmax(0, min(46%, 220px));
    grid-template-rows: auto 1fr;
    row-gap: 10px;
  }
  .overview-manual-control { grid-column: 1; min-width: min-content; }
  .manual-control-segmented { min-width: max-content; }
  .overview-manual-control + .overview-zone-activity { grid-row: 1 / 3; }
}
@container overview-zone-card (max-width: 240px) {
  .overview-zone-card-heading { grid-template-columns: minmax(0, 1fr); }
  .overview-zone-activity { grid-column: 1; grid-row: 2; justify-self: start; }
  .overview-zone-activity-copy { text-align: start; }
  .overview-zone-activity-summary { justify-content: flex-start; }
  .overview-manual-control { grid-row: 3; }
  .overview-zone-signals { grid-row: 4; }
}

.panel-empty.embedded {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  padding: 12px;
}

.overview-zone-table-scroll {
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding-bottom: 8px;
  scrollbar-gutter: stable;
}

.overview-zone-table {
  display: grid;
  grid-template-columns:
    minmax(148px, 190px)
    minmax(120px, 0.75fr)
    minmax(230px, 1.35fr)
    minmax(190px, 1.25fr);
  min-width: 680px;
}

.overview-zone-table-row {
  display: contents;
}

.overview-zone-cell {
  align-items: center;
  background: var(--card-background-color);
  border-top: 1px solid var(--divider-color);
  display: flex;
  gap: 6px;
  min-height: 42px;
  min-width: 0;
  padding: 8px 10px;
}

.overview-zone-table-row.header .overview-zone-cell {
  background: var(--secondary-background-color);
  border-top: 0;
  color: var(--secondary-text-color);
  font-size: ${fontSize.compact};
  font-weight: ${fontWeight.semibold};
  min-height: 28px;
  text-transform: uppercase;
}

.overview-zone-cell.sticky {
  border-right: 1px solid var(--divider-color);
  left: 0;
  position: sticky;
  z-index: 2;
}

.overview-zone-table-row.header .overview-zone-cell.sticky {
  z-index: 3;
}

.overview-zone-cell.name {
  align-items: start;
  flex-direction: column;
  gap: 2px;
  justify-content: center;
}

.overview-zone-cell.name strong,
.overview-zone-cell.name span,
.overview-zone-setpoint,
.overview-zone-state,
.overview-mode-value,
.overview-mode-value span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.overview-zone-cell.name strong {
  max-width: 100%;
}

.overview-zone-cell.name span {
  color: var(--secondary-text-color);
  font-size: ${fontSize.compact};
  max-width: 100%;
}

.overview-zone-setpoint {
  align-items: center;
  display: grid;
  gap: 7px;
  max-width: 100%;
  min-width: 0;
}

.overview-zone-setpoint.overridden {
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
}

.overview-zone-state {
  display: grid;
  gap: 3px;
  line-height: 1.2;
}

.overview-zone-state.previous {
  color: var(--secondary-text-color);
}

.overview-zone-state.previous strong,
.overview-zone-state.previous span {
  text-decoration: line-through;
}

.overview-zone-transition {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: 28px;
}

.overview-zone-transition-symbol {
  align-items: center;
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 999px;
  box-sizing: border-box;
  display: grid;
  justify-items: center;
  min-width: 28px;
  padding: 2px 4px;
}

.overview-zone-transition-symbol ha-icon {
  --mdc-icon-size: 15px;
  flex: 0 0 auto;
}

.overview-zone-transition .overview-zone-cause {
  margin-bottom: -2px;
}

.overview-zone-transition .overview-zone-arrow {
  color: var(--secondary-text-color);
}

.overview-zone-setpoint.boost .overview-zone-cause,
.overview-zone-status.boost ha-icon {
  color: var(--warning-color, #f9a825);
}

.overview-zone-setpoint.pause .overview-zone-cause,
.overview-zone-status.pause ha-icon {
  color: var(--warning-color, #c99500);
}

.overview-zone-status {
  align-items: flex-start;
  display: inline-flex;
  gap: 6px;
  line-height: 1.35;
  max-width: 100%;
  min-width: 0;
  white-space: normal;
}

.overview-zone-status span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.overview-zone-status ha-icon {
  --mdc-icon-size: 16px;
  flex: 0 0 auto;
}

.overview-mode-value {
  align-items: center;
  display: inline-flex;
  line-height: 1.2;
  min-width: 0;
}

.overview-mode-value span {
  overflow: hidden;
  line-height: 1.2;
  text-overflow: ellipsis;
}

.overview-boost-status {
  align-items: center;
  background: color-mix(in srgb, var(--warning-color, #f9a825) 14%, var(--card-background-color));
  border: 1px solid color-mix(in srgb, var(--warning-color, #f9a825) 44%, var(--divider-color));
  border-radius: 8px;
  color: var(--primary-text-color);
  display: grid;
  gap: 10px;
  grid-template-columns: auto minmax(0, 1fr);
  min-width: 0;
  padding: 10px;
}

.overview-boost-status ha-icon {
  color: var(--warning-color, #f9a825);
}

.overview-boost-status strong,
.overview-boost-status span {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.panel-empty.embedded {
  align-items: center;
  display: grid;
  gap: 16px;
  grid-template-columns: auto minmax(0, 1fr);
}

.panel-empty.embedded ha-icon {
  color: var(--primary-color);
  height: 28px;
  width: 28px;
}

.event-list,
.draft-list,
.copy-targets {
  display: grid;
  gap: 8px;
}

.event-list {
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding-bottom: 8px;
  scrollbar-gutter: stable;
}
.next.effective-next .effective-event-list { display: grid; gap: 0; margin-top: 14px; min-width: 0; overflow-x: auto; overscroll-behavior-x: contain; padding: 0 0 8px; scrollbar-gutter: stable; }
.effective-next { container: next-events / inline-size; }
.effective-event-grid { display: grid; grid-template-columns: minmax(130px,1fr) repeat(4,max-content) 32px; column-gap: 16px; width: max-content; min-width: 100%; }
.next.effective-next .effective-event { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; gap: 8px 16px; align-items: center; border-top: 1px solid var(--divider-color); padding-block: 6px; min-width: 0; }
.effective-event-body, .next.effective-next .effective-event .event-details { display: contents; }
.effective-event-identity { display: grid; gap: 2px; min-width: 0; }
.effective-event-schedule { background: transparent; border: 0; color: var(--primary-text-color); cursor: pointer; font: inherit; padding: 0; text-align: start; min-height: 44px; max-width: 320px; }
.effective-event-schedule:hover { color: var(--primary-color); }
.effective-event-schedule:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 4px; }
.next.effective-next .effective-event-identity .overview-climate-name { white-space: normal; overflow-wrap: anywhere; max-width: 320px; }
.effective-event-origin { justify-self: start; font-size: ${fontSize.secondary}; color: var(--secondary-text-color); padding: 3px 6px; border-radius: 5px; background: var(--secondary-background-color); }
.next.effective-next .event-time { justify-self: end; min-width: 0; white-space: nowrap; overflow: visible; }
.next.effective-next .event-time-flow { flex-wrap: nowrap; white-space: nowrap; }
.next.effective-next .event-time-flow > span { white-space: nowrap; }
.next.effective-next .event-target { justify-self: end; min-width: 0; white-space: nowrap; }
.next.effective-next .event-mode { justify-self: end; max-width: 100%; }
.effective-event-help { display: flex; justify-content: end; }
.next.effective-next .effective-event-help { grid-column: 6; grid-row: 1; }
.effective-event-master {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 320px;
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  line-height: 1.4;
}
.effective-event-master > span:first-child {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.effective-event-master > .inline-help-wrapper { flex: 0 0 auto; }
.effective-event-master .inline-help { width: 24px; height: 24px; }
.next.effective-next .inline-help-tooltip:not(.visible) { display: none; }
@container next-events (max-width: 800px) {
  .effective-event-grid { grid-template-columns: minmax(150px,1fr) repeat(4,max-content) 32px; }
  .next.effective-next .effective-event-identity { position: sticky; left: 0; z-index: 2; background: var(--secondary-background-color); align-self: stretch; display: flex; flex-direction: column; align-items: start; justify-content: center; box-shadow: 1px 0 0 var(--divider-color); padding-inline-end: 10px; }
  .next.effective-next .effective-event-master { max-width: 140px; }
  .next.effective-next .effective-event-schedule { width: 140px; max-width: 140px; }
  .next.effective-next .effective-event-identity .overview-climate-name { width: 140px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .next.effective-next .event-time-flow { flex-wrap: nowrap; white-space: nowrap; }
  .next.effective-next .event-time-flow > span, .next.effective-next .event-target { white-space: nowrap; }
}

.next .event-list {
  margin-top: 14px;
  padding-inline-start: 2px;
}

.next .event {
  box-sizing: border-box;
  min-width: calc(150px + 62ch + 24px);
  width: 100%;
}

.draft-empty {
  align-items: center;
  background: var(--card-background-color);
  border: 1px dashed var(--divider-color);
  border-radius: 8px;
  display: flex;
  justify-content: center;
  min-height: 46px;
  padding: 10px;
  text-align: center;
}

.event {
  align-items: center;
  border-top: 1px solid var(--divider-color);
  display: grid;
  gap: 8px;
  grid-template-columns: minmax(110px, 1fr) max-content;
  min-width: 0;
  padding-top: 8px;
}

.event > div:first-child {
  min-width: 0;
}

.event > div:first-child strong {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-details {
  align-items: center;
  display: grid;
  gap: 8px;
  grid-template-columns: 18ch 8ch 12ch;
  justify-content: end;
  min-width: 0;
  width: max-content;
}

.next .event-details,
.next .event-details.preconditioned {
  grid-template-columns: 42ch 8ch 12ch;
}

.event-details strong,
.event-details span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-details strong {
  color: var(--primary-text-color);
  font-size: ${fontSize.section};
  text-align: end;
}

.event-time {
  color: var(--secondary-text-color);
}

.next .event-time {
  align-items: center;
  display: flex;
  justify-content: flex-end;
  overflow: visible;
  width: 100%;
}

.event-time-flow {
  align-items: center;
  display: inline-flex;
  gap: 6px;
  justify-content: flex-end;
  overflow: visible;
  white-space: nowrap;
}

.event-time-sequence ha-icon {
  --mdc-icon-size: 16px;
  color: var(--secondary-text-color);
  flex: 0 0 auto;
}

.event-time-sequence .preconditioning-icon {
  color: var(--primary-color);
}

.event-time-sequence .preconditioning-arrow {
  color: var(--primary-text-color);
}

.event-time-sequence .target-time {
  color: var(--secondary-text-color);
  font-weight: ${fontWeight.regular};
}

.event-time-sequence .preconditioning-start {
  color: var(--primary-text-color);
  font-weight: ${fontWeight.semibold};
}

.event-target {
  justify-self: end;
}

.event-mode {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 999px;
  justify-self: end;
  line-height: 1;
  padding: 3px 7px;
}

.event:first-of-type {
  border-top: 0;
  padding-top: 0;
}

.event-time-flow.next-event-updated {
  border-radius: 3px;
}

.event-time-flow.next-event-updated.update-odd {
  animation: velair-next-event-updated-odd 2.2s ease-out;
}

.event-time-flow.next-event-updated.update-even {
  animation: velair-next-event-updated-even 2.2s ease-out;
}

@keyframes velair-next-event-updated-odd {
  0% {
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--primary-color) 18%, transparent);
  }
  100% {
    background: transparent;
    box-shadow: 0 0 0 4px transparent;
  }
}

@keyframes velair-next-event-updated-even {
  0% {
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--primary-color) 18%, transparent);
  }
  100% {
    background: transparent;
    box-shadow: 0 0 0 4px transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .event-time-flow.next-event-updated.update-odd,
  .event-time-flow.next-event-updated.update-even {
    animation: none;
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--primary-color) 18%, transparent);
  }
}

.summary-icon-button {
  align-items: center;
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  color: var(--primary-text-color);
  cursor: pointer;
  display: inline-flex;
  height: 34px;
  justify-content: center;
  list-style: none;
  width: 34px;
}

.summary-icon-button:hover {
  background: color-mix(in srgb, var(--primary-color) 12%, var(--secondary-background-color));
  border-color: color-mix(in srgb, var(--primary-color) 38%, var(--divider-color));
}

.summary-icon-button ha-icon {
  --mdc-icon-size: 18px;
}
`;
