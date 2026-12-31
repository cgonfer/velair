import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  orderedMoreShortcuts, panelMoreGroups, panelShortcuts,
  type MoreButtonDisplay, type MoreOrderMode, type MoreShortcutKey,
  type PanelNavigationPreferences, type PanelNavigationUpdate,
} from "../domain/panel-navigation";
import { translate } from "../i18n";
import { libraryOrderStyles } from "../styles/library-order-styles";
import type { SupportedLanguage, TranslationKey } from "../translations";
import { focusLibraryOrderControl, renderLibraryOrderControls } from "./library-order-controls";
import { isDialogBackdropEvent, observePanelDialogAlignment, showPanelModal } from "./panel-dialog-alignment";
import { panelMenuAccessStyles, panelTabBarStyles, renderPanelMenuAccess, renderPanelTabBar } from "./panel-tab-bar";
import { panelShortcutIcon } from "./tabs";

const ORDER_MODES = [
  ["automatic", "navigationMoreOrderAutomatic"], ["custom", "navigationMoreOrderCustom"],
] as const satisfies readonly (readonly [MoreOrderMode, TranslationKey])[];
const BUTTON_FORMATS = [
  ["both", "navigationTabDisplayBoth"], ["icon", "navigationTabDisplayIcon"],
] as const satisfies readonly (readonly [MoreButtonDisplay, TranslationKey])[];

export class VelairNavigationMoreSettings extends LitElement {
  @property({ attribute: false }) public language: SupportedLanguage = "en";
  @property({ attribute: false }) public preferences?: PanelNavigationPreferences;
  @property({ type: Boolean }) public saving = false;
  @property({ attribute: false }) public error?: TranslationKey;
  @state() private _inline = false;
  private _trigger?: HTMLButtonElement;
  private _stopAlignment?: () => void;
  private _backdropPressed = false;
  private _moveFocus?: { shortcut: MoreShortcutKey; direction: -1 | 1 };

  private get _dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector("dialog");
  }

  public async open(trigger: HTMLButtonElement, anchor: HTMLElement = this): Promise<void> {
    await this.updateComplete;
    const dialog = this._dialog;
    if (!this.isConnected || !dialog || dialog.hasAttribute("open") || this.saving || !this.preferences) return;
    this._trigger = trigger;
    trigger.focus({ preventScroll: true });
    if (showPanelModal(dialog)) {
      this._stopAlignment = observePanelDialogAlignment(dialog, anchor, "more-settings");
    } else {
      this._inline = true;
      dialog.setAttribute("open", "");
      await this.updateComplete;
      dialog.querySelector<HTMLButtonElement>(".close")?.focus();
    }
    const body = dialog.querySelector<HTMLElement>(".settings-body");
    if (body && !this._inline) body.scrollTop = 0;
  }

  public disconnectedCallback(): void {
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    this._trigger = undefined;
    this._moveFocus = undefined;
    super.disconnectedCallback();
  }

  protected updated(changed: PropertyValues<this>): void {
    if (this.saving || !this._moveFocus || (!changed.has("saving") && !changed.has("preferences") && !changed.has("error"))) return;
    const { shortcut, direction } = this._moveFocus;
    this._moveFocus = undefined;
    const dialog = this._dialog;
    if (dialog?.hasAttribute("open")) focusLibraryOrderControl(dialog, "panel-navigation", shortcut, direction);
  }

  private _closed(): void {
    if (this._dialog?.hasAttribute("open")) return;
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    this._backdropPressed = false;
    this._moveFocus = undefined;
    this._trigger?.focus({ preventScroll: true });
    this._trigger = undefined;
  }

  private _close(): void {
    if (this._inline) {
      this._dialog?.removeAttribute("open");
      this._inline = false;
      this._closed();
    } else {
      this._dialog?.close();
    }
  }

  private _t(key: TranslationKey): string {
    return translate(this.language, key, { more: translate(this.language, "more") });
  }

  private _update(detail: PanelNavigationUpdate): void {
    if (this.saving || !this.preferences) return;
    this.dispatchEvent(new CustomEvent("velair-navigation-update", { detail, bubbles: true, composed: true }));
  }

  protected render() {
    const preferences = this.preferences;
    if (!preferences) return nothing;
    const orderMode = preferences.more_order_mode ?? "automatic";
    const display = preferences.more_display ?? "both";
    const shortcuts = orderedMoreShortcuts(panelMoreGroups(preferences), preferences);
    return html`
      <dialog aria-labelledby="more-settings-title" ?data-inline=${this._inline}
        @close=${this._closed}
        @keydown=${(event: KeyboardEvent) => { if (this._inline && event.key === "Escape") this._close(); }}
        @pointerdown=${(event: PointerEvent) => { this._backdropPressed = !this._inline && isDialogBackdropEvent(event); }}
        @click=${(event: MouseEvent) => {
          if (this._backdropPressed && isDialogBackdropEvent(event)) this._close();
          this._backdropPressed = false;
        }}>
        <header class="settings-header">
          <h2 id="more-settings-title">${this._t("navigationCustomizeMore")}</h2>
          <button type="button" class="close" autofocus aria-label=${this._t("close")} @click=${this._close}>
            <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
          </button>
        </header>
        <div class="settings-body">
          ${this.error ? html`<p class="settings-error" role="status">${this._t(this.error)}</p>` : nothing}
          <section aria-labelledby="more-order-title">
            <h3 id="more-order-title">${this._t("navigationMoreOrder")}</h3>
            <div class="segments" role="group" aria-labelledby="more-order-title">
              ${ORDER_MODES.map(([mode, label]) => html`
                <button type="button" aria-pressed=${String(orderMode === mode)} aria-disabled=${String(this.saving)}
                  @click=${() => { if (orderMode !== mode) this._update({ operation: "set_more_order_mode", mode }); }}>${this._t(label)}</button>
              `)}
            </div>
            ${shortcuts.length > (orderMode === "custom" ? 1 : 0) ? html`
              <p class="order-hint">${this._t(orderMode === "custom" ? "navigationMoreCustomHint" : "navigationMoreAutomaticHint")}</p>` : nothing}
            ${shortcuts.length ? html`
              <ol class="shortcut-order" aria-labelledby="more-order-title" role="list" aria-busy=${String(this.saving)}>
                ${repeat(shortcuts, shortcut => shortcut.id, (shortcut, index) => {
                  const name = this._t(shortcut.label);
                  return html`
                    <li data-more-order-item=${shortcut.id}>
                      <span class="shortcut-name"><ha-icon icon=${panelShortcutIcon(shortcut)} aria-hidden="true"></ha-icon><span>${name}</span></span>
                      ${orderMode === "custom" ? renderLibraryOrderControls({
                        library: "panel-navigation", id: shortcut.id, name, index, total: shortcuts.length,
                        disabled: this.saving, t: key => this._t(key),
                        move: direction => {
                          this._moveFocus = { shortcut: shortcut.id, direction };
                          this._update({ operation: "move_more_shortcut", shortcut: shortcut.id, direction: direction === -1 ? "up" : "down" });
                        },
                      }) : nothing}
                    </li>`;
                })}
              </ol>` : html`<p class="order-hint" role="status">${this._t("navigationMoreEmpty")}</p>`}
          </section>
          <section aria-labelledby="more-display-title">
            <h3 id="more-display-title">${this._t("navigationMoreButtonDisplay")}</h3>
            <div class="segments" role="group" aria-labelledby="more-display-title">
              ${BUTTON_FORMATS.map(([choice, label]) => html`
                <button type="button" aria-pressed=${String(display === choice)} aria-disabled=${String(this.saving)}
                  @click=${() => { if (display !== choice) this._update({ operation: "set_more_display", display: choice }); }}>${this._t(label)}</button>
              `)}
            </div>
            <div class="header-preview" role="img" aria-label=${this._t("navigationMoreHeaderPreview")}>
              <div inert aria-hidden="true">
                <div class="preview-toolbar">
                  <ha-icon icon="mdi:menu"></ha-icon><span>Velair</span>
                  ${renderPanelMenuAccess({ label: this._t("more"), display })}
                </div>
                ${renderPanelTabBar({ shortcuts: panelShortcuts(preferences).slice(0, 2), active: "overview", t: key => this._t(key) })}
              </div>
            </div>
          </section>
        </div>
      </dialog>`;
  }

  static styles = [typographyBase, libraryOrderStyles, panelMenuAccessStyles, panelTabBarStyles, css`
    dialog {
      box-sizing: border-box;
      position: fixed;
      inset-inline: auto;
      left: var(--more-settings-center, 50%);
      transform: translateX(-50%);
      width: min(384px, calc(100vw - 24px), var(--more-settings-container-width, 384px));
      max-height: calc(100vh - 24px);
      max-height: calc(100dvh - 24px);
      margin-inline: 0;
      padding: 0;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 12px);
      color: var(--primary-text-color);
      background: var(--catalog-surface);
      box-shadow: var(--ha-card-box-shadow, 0 16px 48px rgb(0 0 0 / 28%));
      overflow: hidden;
    }
    dialog[open] { display: flex; flex-direction: column; }
    dialog::backdrop { background: rgb(0 0 0 / 50%); }
    dialog[data-inline] {
      position: static;
      transform: none;
      width: 100%;
      max-height: none;
      margin-block: 0 16px;
      box-shadow: none;
    }
    h2, h3, p { margin: 0; overflow-wrap: anywhere; }
    h2 { font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; }
    h3 { font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; }
    button { box-sizing: border-box; color: inherit; font: inherit; cursor: pointer; }
    button:disabled, button[aria-disabled="true"] { cursor: default; }
    button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
    ha-icon { --mdc-icon-size: 18px; flex: none; }
    .settings-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 8px 6px 14px; border-block-end: 1px solid var(--catalog-divider);
    }
    .close {
      display: grid; place-items: center; flex: none;
      width: 44px; height: 44px; border: 0; border-radius: 8px; background: transparent;
    }
    @media (any-hover: hover) { .close:hover { background: var(--catalog-hover); } }
    .settings-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
    .settings-body section { display: grid; gap: 8px; padding: 12px 14px 14px; }
    .settings-body section + section { border-block-start: 1px solid var(--catalog-divider); }
    .settings-error { padding: 10px 14px; background: var(--catalog-inset); }
    .segments {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 3px;
      border: 1px solid var(--catalog-divider); border-radius: 8px; background: var(--catalog-inset);
    }
    .segments button {
      min-height: 44px; padding: 4px; border: 1px solid transparent;
      border-radius: 6px; background: transparent; overflow-wrap: anywhere; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium};
    }
    .segments button[aria-pressed="true"] {
      border-color: var(--primary-color); background: var(--catalog-accent-surface); font-weight: ${fontWeight.semibold};
    }
    .order-hint { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; }
    .shortcut-order {
      list-style: none; padding: 0 4px 0 9px; margin: 0; border: 1px solid var(--catalog-divider);
      border-radius: 8px; background: var(--catalog-inset);
    }
    .shortcut-order li { display: flex; align-items: center; justify-content: space-between; gap: 3px; min-height: 44px; }
    .shortcut-order li + li { border-block-start: 1px solid var(--catalog-divider); }
    .shortcut-name { display: flex; align-items: center; min-width: 0; gap: 7px; padding-block: 4px; overflow-wrap: anywhere; }
    .shortcut-name ha-icon { color: var(--primary-color); }
    .shortcut-order .library-order-controls { display: flex; width: auto; flex: none; }
    .shortcut-order .library-order-button { height: 44px; border: 0; border-radius: 8px; }
    .shortcut-order .library-order-button ha-icon { transform: none; }
    .header-preview {
      border: 1px solid var(--catalog-divider); border-radius: 8px; overflow: hidden;
      background: var(--app-header-background-color, var(--catalog-inset));
      color: var(--app-header-text-color, var(--primary-text-color));
      --velair-tab-inset: 10px;
      --velair-tab-inline-padding: .7em;
      --indicator-color: var(--primary-color);
    }
    .preview-toolbar { display: flex; align-items: center; gap: 10px; min-height: 54px; padding-inline: 8px; }
    .preview-toolbar > span { flex: 1; font-size: ${fontSize.page}; font-weight: ${fontWeight.semibold}; }
    .preview-toolbar .navigation-more { min-height: 44px; max-inline-size: 55%; }
    .header-preview .panel-tabs { border-block-start: 1px solid var(--catalog-divider); background: var(--catalog-surface); }
    @media (max-width: 345px) {
      .settings-body section { padding-inline: 10px; }
      .shortcut-order { padding-inline: 5px 1px; }
      .shortcut-name { gap: 3px; }
    }
  `];
}

if (!customElements.get("velair-navigation-more-settings")) {
  customElements.define("velair-navigation-more-settings", VelairNavigationMoreSettings);
}
