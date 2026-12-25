import { css, html, nothing } from "lit";
import { fontSize, fontWeight } from "../styles/typography";
import { repeat } from "lit/directives/repeat.js";
import type { MoreButtonDisplay, PanelShortcut } from "../domain/panel-navigation";
import type { TranslationKey } from "../translations";
import { MORE_MENU_ICON, panelShortcutIcon } from "./tabs";

export function measurePanelTab(tabGroup: HTMLElement, id: string): { rail: HTMLElement; offset: number } | undefined {
  const tabs = tabGroup.shadowRoot?.querySelector<HTMLElement>('[part~="tabs"]');
  // Home Assistant scrolls the viewport around the tabs, between the scroll buttons.
  const rail = tabs?.closest<HTMLElement>(".nav") ?? tabs;
  const tab = [...tabGroup.querySelectorAll("ha-tab-group-tab")].find(candidate => candidate.getAttribute("panel") === id);
  if (!rail || !tab) return;
  const bounds = tab.getBoundingClientRect();
  const clip = rail.getBoundingClientRect();
  const group = tabGroup.getBoundingClientRect();
  const left = Math.max(clip.left, group.left);
  const right = Math.min(clip.right, group.right);
  if (right <= left || bounds.width <= 0) return;

  const start = bounds.left - left;
  const end = bounds.right - right;
  // An oversized tab can only fill the rail. Move to its nearest edge.
  if (bounds.width > right - left) return { rail, offset: start > 1 ? start : end < -1 ? end : 0 };
  return { rail, offset: start < -1 ? start : end > 1 ? end : 0 };
}

export function renderPanelTabBar(options: {
  shortcuts: PanelShortcut[];
  active: string;
  t: (key: TranslationKey) => string;
  onTabClick?: (shortcut: PanelShortcut, event: Event) => void;
}) {
  const { shortcuts, active, t, onTabClick } = options;
  return html`<ha-tab-group class="panel-tabs" .active=${active} active=${active}>
      ${repeat(shortcuts, shortcut => shortcut.id, shortcut => {
        const label = t(shortcut.label);
        const display = shortcut.display ?? "text";
        return html`<ha-tab-group-tab slot="nav" panel=${shortcut.id} ?active=${shortcut.id === active}
          aria-label=${label} title=${display === "icon" ? label : nothing} data-display=${display}
          @click=${onTabClick && ((event: Event) => onTabClick(shortcut, event))}
          @keydown=${onTabClick && ((event: KeyboardEvent) => {
            if (!event.repeat && (event.key === "Enter" || event.key === " ")) onTabClick(shortcut, event);
          })}>
          <span class="panel-tab-content">
            ${display === "text" ? nothing : html`<ha-icon icon=${panelShortcutIcon(shortcut)} aria-hidden="true"></ha-icon>`}
            ${display === "icon" ? nothing : html`<span>${label}</span>`}
          </span>
        </ha-tab-group-tab>`;
      })}
    </ha-tab-group>`;
}

export function renderPanelMenuAccess(options: {
  label: string;
  display?: MoreButtonDisplay;
  open?: boolean;
  onClick?: () => void;
}) {
  const { label, display = "both", open = false, onClick } = options;
  return html`<button type="button" class="navigation-more" aria-haspopup="dialog"
    aria-label=${label} title=${display === "icon" ? label : nothing} aria-expanded=${String(open)} @click=${onClick}>
    <ha-icon icon=${MORE_MENU_ICON} aria-hidden="true"></ha-icon>
    ${display === "both" ? html`<span>${label}</span>` : nothing}
  </button>`;
}

export const panelMenuAccessStyles = css`
  .navigation-more {
    align-items: center;
    background: transparent;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    box-sizing: border-box;
    color: inherit;
    cursor: pointer;
    display: inline-flex;
    flex: 0 0 auto;
    font: inherit;
    font-size: var(--ha-font-size-m, ${fontSize.body});
    font-weight: ${fontWeight.semibold};
    gap: 6px;
    justify-content: center;
    line-height: 1.2;
    min-height: 40px;
    min-width: 44px;
    overflow-wrap: anywhere;
    padding: 5px 12px;
    text-align: center;
    text-decoration: none;
  }
  .navigation-more ha-icon {
    --mdc-icon-size: 18px;
    flex: 0 0 auto;
  }
  .navigation-more span { min-inline-size: 0; }
  .navigation-more[aria-expanded="true"] {
    background: var(--secondary-background-color, var(--primary-background-color));
    border-color: color-mix(in srgb, var(--primary-color) 45%, var(--divider-color));
    color: color-mix(in srgb, var(--app-header-text-color, var(--primary-text-color)) 50%, var(--primary-color));
  }
  .navigation-more:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  @media (any-hover: hover) {
    .navigation-more:hover {
      background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    }
  }
  @media (any-pointer: coarse) {
    .navigation-more { min-height: 44px; }
  }
`;

export const panelTabBarStyles = css`
  .panel-tab-content ha-icon {
    --mdc-icon-size: 18px;
  }

  .panel-tab-content {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .panel-tabs {
    color: var(--primary-text-color);
    display: block;
    height: 48px;
    max-width: 100%;
    min-width: 0;
    --track-width: 2px;
    width: 100%;
  }

  ha-tab-group::part(nav) {
    margin-inline: var(--velair-tab-inset, 24px);
    min-height: 48px;
  }

  ha-tab-group::part(tabs) {
    border-block-end: 0;
    border-bottom: 0;
    display: flex;
    min-height: 48px;
  }

  ha-tab-group::part(scroll-button) {
    color: var(--secondary-text-color);
    flex: 0 0 1.5em;
    width: 1.5em;
  }

  ha-tab-group::part(scroll-button__base) {
    min-width: 1.5em;
    padding-inline: 0;
    width: 1.5em;
  }

  ha-tab-group-tab {
    border-block-end: solid var(--track-width) transparent;
    box-sizing: border-box;
    color: var(--secondary-text-color);
    flex: 0 0 auto;
    font-size: var(--ha-font-size-m, ${fontSize.body});
    font-weight: ${fontWeight.semibold};
  }

  ha-tab-group-tab::part(base) {
    align-items: center;
    box-sizing: border-box;
    cursor: pointer;
    display: inline-flex;
    font: inherit;
    padding: 1em var(--velair-tab-inline-padding, 1.5em);
    user-select: none;
    white-space: nowrap;
  }

  ha-tab-group-tab[active] {
    border-block-end: solid var(--track-width) var(--indicator-color);
    color: var(--primary-text-color);
    margin-block-end: 0 !important;
  }

  ha-tab-group-tab[active]::part(base) {
    color: var(--primary-text-color);
  }

  ha-tab-group-tab[data-display="icon"]::part(base) {
    padding-inline: var(--velair-tab-icon-padding, 1em);
  }

  ha-tab-group-tab::part(base):focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -3px;
  }

  @media (any-hover: hover) {
    ha-tab-group-tab::part(base):hover {
      background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
      color: var(--primary-text-color);
    }
  }
`;
