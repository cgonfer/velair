import { html, nothing } from "lit";
import { renderInlineHelp } from "./inline-help";

export type AddDisabled = boolean | { id: string; label: string; reason: string };

/** A native disabled button cannot receive taps or focus. Only the help overlay can. */
export function renderAddButton(label: string, onClick: () => void, disabled: AddDisabled, classes: string, action?: string) {
  const help = typeof disabled === "object" ? disabled : undefined;
  const button = html`<button class=${`icon-button ${classes}`} type="button"
    title=${help ? nothing : label} aria-label=${label} data-action=${action ?? nothing}
    aria-describedby=${help?.id ?? nothing} ?disabled=${!!disabled} @click=${disabled ? nothing : onClick}>
    <ha-icon icon="mdi:plus" aria-hidden="true"></ha-icon>
  </button>`;
  return help ? html`<span class="disabled-add-help">${button}
    ${renderInlineHelp(help.id, help.label, help.reason, { appearance: "overlay" })}
  </span>` : button;
}

/** Shared trailing add action for editable lists. */
export function renderAddListButton(label: string, onClick: () => void, disabled: AddDisabled = false, action?: string) {
  return html`<div class="draft-add-row">
    ${renderAddButton(label, onClick, disabled, "success draft-add-button", action)}
  </div>`;
}
