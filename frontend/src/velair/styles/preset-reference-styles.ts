import { css } from "lit";
import { fontSize, fontWeight } from "./typography";

export const presetReferenceStyles = css`
  .preset-goal { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-height: 24px; min-width: 0; max-width: 100%; }
  .preset-goal > :first-child { align-items: center; display: inline-flex; min-height: 24px; }
  .preset-reference { color: var(--secondary-text-color); display: inline-flex; flex-direction: column; min-width: 0; max-width: 100%; font-size: ${fontSize.secondary}; font-weight: ${fontWeight.regular}; line-height: 1.4; white-space: normal; overflow-wrap: anywhere; text-align: start; }
  .preset-reference .inline-help-wrapper { align-items: center; flex: 0 1 auto; min-width: 0; max-width: 100%; }
  .preset-reference .inline-help { align-items: center; width: auto; height: auto; min-width: 0; min-height: 24px; max-width: 100%; border-radius: 0; color: inherit; font: inherit; line-height: inherit; text-align: inherit; }
  .preset-reference-identity { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; }
  .preset-reference .preset-reference-identity ha-icon { --mdc-icon-size: 15px; align-items: center; color: var(--secondary-text-color); display: inline-flex; flex: 0 0 15px; height: 15px; justify-content: center; width: 15px; align-self: center; }
  .preset-reference-name { display: block; min-width: 0; max-width: 24ch; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--primary-text-color); font-weight: ${fontWeight.medium}; }
  .preset-reference-key { display: block; font-size: ${fontSize.compact}; user-select: text; overflow-wrap: anywhere; white-space: normal; margin-top: 4px; }
  .preset-reference-icon { font-size: inherit; }
  .preset-reference-icon .inline-help { justify-content: center; min-width: 24px; }
  .preset-reference-icon .preset-reference-identity ha-icon { --mdc-icon-size: 1em; flex-basis: 1em; height: 1em; width: 1em; }
  .overview-zone-metric:has(.preset-reference), .overview-assist-metric:has(.preset-reference) { min-width: 0; max-width: 100%; }
  .overview-zone-metric, .overview-assist-metric { align-content: start; grid-template-rows: max-content max-content; }
  .overview-assist-group { grid-template-rows: max-content 1fr; }
  .overview-assist-offset > strong { align-items: center; display: inline-flex; min-height: 24px; }
  .event-target.preset-goal { white-space: normal; }
  .preparation-detail.preset-goal { display: inline-flex; }
  .preparation-room .preset-reference .preset-reference-identity ha-icon { color: var(--secondary-text-color); }
`;
