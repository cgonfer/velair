import { css, html, LitElement } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property } from "lit/decorators.js";
import { orderedMoreShortcuts, panelMoreGroups, type PanelNavigationPreferences, type PanelShortcut } from "../domain/panel-navigation";
import type { PanelDestination } from "../domain/panel-routes";
import { translate } from "../i18n";
import type { SupportedLanguage, TranslationKey } from "../translations";
import { isDialogBackdropEvent, observePanelDialogAlignment, showPanelModal } from "./panel-dialog-alignment";
import { panelShortcutIcon } from "./tabs";

const FLAT_SHORTCUT_LIMIT = 5;

export class VelairPanelQuickMenu extends LitElement {
  @property({ attribute: false }) public language: SupportedLanguage = "en";
  @property({ attribute: false }) public preferences?: PanelNavigationPreferences;
  @property({ attribute: false }) public error?: TranslationKey;
  private _stopAlignment?: () => void;
  private _backdropPressed = false;

  private get _dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector("dialog");
  }

  public show(): boolean {
    const dialog = this._dialog;
    if (!dialog) return false;
    if (!dialog.open) {
      if (!showPanelModal(dialog)) return false;
      this._stopAlignment?.();
      this._stopAlignment = observePanelDialogAlignment(dialog, this, "quick-menu");
      const list = dialog.querySelector<HTMLElement>(".shortcuts");
      if (list) list.scrollTop = 0;
    }
    return true;
  }

  public close(): void {
    if (this._dialog?.open) this._dialog.close();
  }

  public disconnectedCallback(): void {
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    super.disconnectedCallback();
  }

  private _closed(): void {
    if (this._dialog?.open) return;
    this._stopAlignment?.();
    this._stopAlignment = undefined;
    this._backdropPressed = false;
    this.dispatchEvent(new Event("velair-quick-menu-close"));
  }

  private _select(destination: PanelDestination): void {
    const accepted = this.dispatchEvent(new CustomEvent("velair-panel-navigate", { detail: destination, cancelable: true }));
    if (accepted) this.close();
  }

  private _renderList(shortcuts: PanelShortcut[]) {
    return html`<ul>${shortcuts.map(shortcut => html`<li>
      <button type="button" class="shortcut" @click=${() => this._select(shortcut.destination)}>
        <ha-icon icon=${panelShortcutIcon(shortcut)} aria-hidden="true"></ha-icon>
        <span>${translate(this.language, shortcut.label)}</span>
      </button>
    </li>`)}</ul>`;
  }

  private _renderShortcuts(groups: ReturnType<typeof panelMoreGroups>) {
    const preferences = this.preferences;
    if (!preferences || !groups.length) {
      const message = this.preferences ? "navigationMoreEmpty" : this.error ?? "loading";
      return html`<p role="status">${translate(this.language, message)}</p>`;
    }
    const shortcuts = orderedMoreShortcuts(groups, preferences);
    if (preferences.more_order_mode === "custom" || shortcuts.length <= FLAT_SHORTCUT_LIMIT) return this._renderList(shortcuts);
    return groups.map(({ label, shortcuts }) => html`
      <section aria-labelledby=${`quick-menu-${label}`}>
        <h3 id=${`quick-menu-${label}`}>${translate(this.language, label)}</h3>
        ${this._renderList(shortcuts)}
      </section>`);
  }

  protected render() {
    const t = (key: TranslationKey) => translate(this.language, key);
    const groups = this.preferences ? panelMoreGroups(this.preferences) : [];
    return html`<dialog aria-labelledby="quick-menu-title" @close=${this._closed}
      @pointerdown=${(event: PointerEvent) => { this._backdropPressed = isDialogBackdropEvent(event); }}
      @click=${(event: MouseEvent) => {
        if (this._backdropPressed && isDialogBackdropEvent(event)) this.close();
        this._backdropPressed = false;
      }}>
      <header>
        <h2 id="quick-menu-title">${t("navigationQuickAccess")}</h2>
        <button type="button" class="close" autofocus aria-label=${t("close")} @click=${this.close}>
          <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
        </button>
      </header>
      <div class="shortcuts">${this._renderShortcuts(groups)}</div>
      <footer ?data-empty=${this.preferences && groups.length === 0}>
        <button type="button" class="edit" @click=${() => {
          this.close();
          this.dispatchEvent(new Event("velair-quick-menu-edit"));
        }}>
          <ha-icon icon="mdi:cog-outline" aria-hidden="true"></ha-icon>
          <span>${t("navigationCustomizeMenu")}</span>
        </button>
      </footer>
    </dialog>`;
  }

  static styles = css`
    ${typographyBase}
    dialog {
      display: none;
      position: fixed;
      left: var(--quick-menu-center, 50%);
      right: auto;
      margin-inline: 0;
      transform: translateX(-50%);
      box-sizing: border-box;
      width: min(384px, calc(100vw - 24px), var(--quick-menu-container-width, 384px));
      max-height: min(560px, calc(100vh - 24px));
      max-height: min(560px, calc(100dvh - 24px));
      padding: 0;
      overflow: hidden;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      box-shadow: var(--ha-card-box-shadow, 0 16px 48px rgb(0 0 0 / 28%));
    }
    dialog[open] { display: flex; flex-direction: column; }
    dialog::backdrop { background: rgb(0 0 0 / 50%); }
    header, footer { display: flex; align-items: center; flex: none; gap: 8px; }
    header { justify-content: space-between; padding-block: 3px 1px; padding-inline: 14px 6px; }
    footer {
      padding: 2px 6px;
      border-block-start: 1px solid var(--divider-color);
      background: color-mix(in srgb, var(--primary-text-color) 3%, transparent);
    }
    h2 { margin: 0; font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; line-height: 1.3; min-width: 0; overflow-wrap: anywhere; }
    h3 { margin: 0; padding: 5px 8px 0; color: var(--secondary-text-color); font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; overflow-wrap: anywhere; }
    p { margin: 0; padding: 6px 8px 12px; color: var(--secondary-text-color); overflow-wrap: anywhere; }
    .shortcuts { overflow: auto; overscroll-behavior: contain; min-height: 0; padding: 0 6px 4px; }
    section + section { margin-block-start: 4px; padding-block-start: 4px; border-block-start: 1px solid var(--divider-color); }
    ul { list-style: none; margin: 0; padding: 0; }
    button {
      box-sizing: border-box; display: inline-flex; align-items: center; gap: 10px;
      min-width: 44px; min-height: 44px; border: 1px solid transparent; border-radius: 8px;
      background: transparent; color: inherit; font: inherit; cursor: pointer;
    }
    button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
    @media (any-hover: hover) {
      button:hover { background: color-mix(in srgb, var(--primary-color) 8%, transparent); }
    }
    .close { flex: none; justify-content: center; }
    .shortcut, .edit { inline-size: 100%; padding-inline: 8px; text-align: start; }
    .shortcut span, .edit span { min-width: 0; overflow-wrap: anywhere; }
    .shortcut ha-icon { color: var(--primary-color); flex: none; --mdc-icon-size: 19px; }
    .edit { color: var(--secondary-text-color); font-weight: ${fontWeight.semibold}; }
    .edit ha-icon { flex: 0 0 19px; --mdc-icon-size: 16px; }
    footer[data-empty] .edit {
      color: var(--primary-text-color);
      background: color-mix(in srgb, var(--primary-color) 8%, transparent);
    }
    @media (any-hover: hover) {
      footer[data-empty] .edit:hover { background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
    }
  `;
}

if (!customElements.get("velair-panel-quick-menu")) {
  customElements.define("velair-panel-quick-menu", VelairPanelQuickMenu);
}
