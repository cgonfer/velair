import { css } from "lit";

// Use the same theme-derived tones in the timeline and the editor's swatches.
export const everydayTimelineColorStyles = css`
  .overview-timeline-block[data-setpoint-color],
  .everyday-timeline-color-sample {
    background: color-mix(in srgb, var(--everyday-timeline-color) 18%, var(--card-background-color));
    border-color: color-mix(
      in srgb,
      var(--everyday-timeline-color) 48%,
      color-mix(in srgb, var(--divider-color) 74%, var(--primary-text-color))
    );
    color: var(--primary-text-color);
  }
  .overview-timeline-boost[data-setpoint-color] { --timeline-handle: var(--everyday-timeline-color); }
  .overview-timeline-boost[data-setpoint-color] ha-icon { color: var(--primary-text-color); }
`;
