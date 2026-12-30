import { html } from "lit";
import { renderAddButton, type AddDisabled } from "./add-list-button";

/** Common empty state for resource libraries, matching Templates. */
export function renderEmptyLibrary(options: {
  message: string;
  addLabel: string;
  onAdd: () => void;
  disabled?: AddDisabled;
  className?: string;
}) {
  return html`<div class=${`template-placeholder compact${options.className ? ` ${options.className}` : ""}`}>
    <span>${options.message}</span>
    ${renderAddButton(options.addLabel, options.onAdd, options.disabled ?? false, "primary", "add")}
  </div>`;
}
