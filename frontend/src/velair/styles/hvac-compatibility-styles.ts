import { css } from "lit";
import { fontSize, fontWeight } from "./typography";

export const hvacCompatibilityStyles = css`
  :host { min-width: 0; }
  .settings-disclosure { background: var(--secondary-background-color); }
  .room-group-copy { margin: 0; }
  .documentation-dialog .room-group-error { padding: 0 4px 8px; max-height: 20dvh; overflow: auto; }
  .group-heading, .members-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
  .sensor-status-pill { margin-inline-start: auto; white-space: normal; overflow-wrap: anywhere; }
  .sensor-status-pill.conflict {
    background: color-mix(in srgb, var(--error-color, #c62828) 14%, transparent);
    border-color: color-mix(in srgb, var(--error-color, #c62828) 38%, var(--divider-color));
  }

  /* The edit target fills the row. The independent delete button sits above it. */
  .group-row { grid-template-columns: minmax(0, 1fr); gap: 0; padding: 0; }
  .group-edit, .group-row .block-delete { grid-area: 1 / 1; }
  .group-row .block-delete { justify-self: end; margin-inline-end: 6px; z-index: 1; }
  .group-edit {
    display: flex; align-items: center; gap: 10px; min-height: 44px; min-width: 0;
    padding: 10px; padding-inline-end: 52px; text-align: start; font: inherit; color: inherit;
    background: transparent; border: 0; border-radius: inherit; cursor: pointer;
  }
  .group-details { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
  .group-edit .sensor-status-pill { flex-shrink: 0; max-width: 40%; }
  .group-row:hover .group-edit:enabled { background: color-mix(in srgb, var(--primary-color) 8%, transparent); }
  .group-edit:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .group-edit:disabled { cursor: default; opacity: 0.6; }

  .documentation-dialog[open] { display: flex; flex-direction: column; overflow: hidden; }
  .documentation-dialog-header, .documentation-dialog-footer { flex-shrink: 0; }
  .documentation-dialog-header { grid-template-columns: auto minmax(0, 1fr) 44px; }
  .documentation-dialog-header > ha-icon { color: var(--primary-color); }
  .dialog-body {
    display: flex; flex-direction: column; gap: 18px; padding: 8px 4px 14px; min-height: 0;
    overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere;
  }
  .dialog-body > * { flex: none; }
  .room-group-field input { width: 100%; box-sizing: border-box; }
  .room-group-field input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -1px; }
  .documentation-dialog .room-group-copy { margin: 4px 0 10px; font-size: ${fontSize.action}; line-height: 1.45; }
  .member-list {
    border: 1px solid var(--divider-color); border-radius: 10px;
    max-height: 260px; overflow: auto;
  }
  .room-group-member-choice {
    display: flex; align-items: center; gap: 12px; box-sizing: border-box; padding: 7px 12px;
    min-height: 50px; cursor: pointer; font-weight: ${fontWeight.medium}; line-height: 1.4;
  }
  .room-group-member-choice + .room-group-member-choice, .setting + .setting { border-top: 1px solid var(--divider-color); }
  .room-group-member-choice small { font-size: ${fontSize.secondary}; font-weight: ${fontWeight.regular}; }
  .assignment { margin-inline-start: auto; text-align: end; max-width: 42%; overflow-wrap: anywhere; }
  .room-group-member-choice:has(:checked) { background: color-mix(in srgb, var(--primary-color) 8%, transparent); }
  @media (hover: hover) {
    .room-group-member-choice:has(:enabled):hover { background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
    .room-group-member-choice:has(:checked):hover { background: color-mix(in srgb, var(--primary-color) 13%, transparent); }
  }
  .room-group-member-choice:has(:focus-visible) { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .monitoring-options { background: var(--secondary-background-color); border-radius: 10px; padding-inline: 12px; }
  .setting { display: flex; align-items: center; gap: 10px; padding-block: 12px; }
  .setting > ha-icon { --mdc-icon-size: 20px; color: var(--secondary-text-color); align-self: flex-start; }
  .setting > span { flex: 1; min-width: 0; line-height: 1.4; }
  .setting small { margin-top: 3px; display: block; color: var(--secondary-text-color); }
  .setting ha-switch { flex: none; }
  .documentation-dialog-footer { gap: 8px; }
  .documentation-dialog-footer .danger { margin-inline-end: auto; }
  @media (max-height: 720px) {
    .member-list { max-height: none; }
  }
  @media (any-pointer: coarse) {
    .room-group-field input { min-height: 44px; font-size: ${fontSize.touch}; }
  }
  @media (max-width: 480px) {
    .documentation-dialog { padding: 10px; }
    .setting > ha-icon { display: none; }
    .room-group-member-choice { gap: 8px; padding-inline: 8px; }
    .documentation-dialog-footer { padding-top: 8px; }
  }
`;
