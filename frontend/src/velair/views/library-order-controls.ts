import { html, nothing } from "lit";
import type { LibraryKind } from "../types";
import type { TranslationKey } from "../translations";

type OrderingScope = LibraryKind | "panel-navigation";

export function renderLibraryOrderControls(options: {
  library: OrderingScope; id: string; name: string; index: number; total: number;
  disabled?: boolean; t: (key: TranslationKey) => string;
  move: (direction: -1 | 1) => void;
}) {
  // Callers supply the visible saved inventory; draft rows have index -1.
  if (options.total < 2 || options.index < 0 || options.index >= options.total) return nothing;
  return html`<span class="library-order-controls" data-library=${options.library} data-order-id=${options.id}>
    ${([-1, 1] as const).map(direction => {
      const label = `${options.t(direction === -1 ? "moveUp" : "moveDown")}: ${options.name}`;
      return html`<button class="icon-button library-order-button" type="button" data-direction=${direction === -1 ? "up" : "down"}
        title=${label} aria-label=${label}
        ?disabled=${options.disabled || (direction === -1 ? options.index <= 0 : options.index >= options.total - 1)}
        @click=${(event: Event) => { event.stopPropagation(); options.move(direction); }}>
        <ha-icon icon=${direction === -1 ? "mdi:chevron-up" : "mdi:chevron-down"} aria-hidden="true"></ha-icon>
      </button>`;
    })}
  </span>`;
}

/** Lit may reuse list positions; restore focus to the moved resource, not its row. */
export function focusLibraryOrderControl(root: ParentNode, library: OrderingScope, id: string, direction: -1 | 1): void {
  const controls = [...root.querySelectorAll<HTMLElement>(".library-order-controls")]
    .find(element => element.dataset.library === library && element.dataset.orderId === id);
  const requested = controls?.querySelector<HTMLButtonElement>(`[data-direction="${direction === -1 ? "up" : "down"}"]`);
  const button = requested && !requested.disabled ? requested : controls?.querySelector<HTMLButtonElement>("button:not(:disabled)");
  button?.focus({ preventScroll: true });
  button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}
