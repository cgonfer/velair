import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import {
  isNavigationGroup, movablePanelShortcuts, NAVIGATION_CATALOG, NAVIGATION_GROUPS, panelNavigationLabel,
  type MoreShortcutKey, type NavigationGroup, type NavigationGroupMode, type PanelNavigationPreferences,
  type PanelNavigationUpdate, type PanelTabDisplay, type PanelTabKey,
} from "../domain/panel-navigation";
import { panelDestination, type PanelDestination } from "../domain/panel-routes";
import { translate } from "../i18n";
import { formControlStyles } from "../styles/form-control-styles";
import { libraryOrderStyles } from "../styles/library-order-styles";
import type { SupportedLanguage, TranslationKey } from "../translations";
import { focusLibraryOrderControl, renderLibraryOrderControls } from "./library-order-controls";
import { isDialogBackdropEvent, observePanelDialogAlignment } from "./panel-dialog-alignment";
import { MORE_MENU_ICON, MORE_MENU_INCLUDED_ICON, panelShortcutIcon, panelTabIcon } from "./tabs";
import type { VelairNavigationMoreSettings } from "./navigation-more-settings";
import "./navigation-more-settings";

type PinnableView = PanelNavigationPreferences["pinned_views"][number];
type CatalogueView = PinnableView | NavigationGroup;
type DisplayTab = "overview" | PanelTabKey;

const HINTS: Record<PinnableView, TranslationKey> = {
  modes: "navigationModesHint",
  "room-groups": "navigationRoomGroupsHint",
  "supply-control": "navigationSupplyHint",
  sensors: "navigationRoomAssistHint",
  comfort: "navigationComfortHint",
  preconditioning: "navigationPreconditioningHint",
  "planned-return": "navigationReturnHint",
  diagnostics: "navigationDiagnosticsHint",
  settings: "navigationSettingsHint",
};

const GROUP_ICONS = {
  schedules: { first: "mdi:calendar-clock", second: "mdi:account-clock-outline" },
  templates: { first: "mdi:content-copy", second: "mdi:tune-variant" },
};

const GROUP_HINTS = {
  schedules: { group: "navigationSchedulesHint", first: "navigationDefaultSchedulesHint", second: "navigationProfileSchedulesHint" },
  templates: { group: "navigationTemplatesHint", first: "navigationDailyTemplatesHint", second: "navigationPresetsHint" },
} as const;

const TAB_DISPLAY_CHOICES = [
  ["both", "navigationTabDisplayBoth"],
  ["icon", "navigationTabDisplayIcon"],
  ["text", "navigationTabDisplayText"],
] as const satisfies readonly (readonly [PanelTabDisplay, TranslationKey])[];

export class VelairNavigationCatalog extends LitElement {
  @property({ attribute: false }) public language: SupportedLanguage = "en";
  @property({ attribute: false }) public preferences?: PanelNavigationPreferences;
  @property({ type: Boolean }) public saving = false;
  @property({ attribute: false }) public error?: TranslationKey;
  @property({ attribute: false }) public previewView?: CatalogueView;
  @property({ type: Boolean }) public showPinHint = false;
  @state() private _openGroup?: NavigationGroup;
  @state() private _confirmReset = false;
  @state() private _resetFailed = false;
  private _resetSubmitting = false;
  private _orderBackdropPressed = false;
  private _stopOrderAlignment?: () => void;
  private _orderFocus?: { tab: DisplayTab; direction?: -1 | 1 };
  private _defaultFocus?: NavigationGroup;
  private _moreFocus?: MoreShortcutKey;

  public disconnectedCallback(): void {
    this._closeChoices();
    this._stopOrderAlignment?.();
    this._stopOrderAlignment = undefined;
    this._orderFocus = undefined;
    this._defaultFocus = undefined;
    this._moreFocus = undefined;
    super.disconnectedCallback();
  }

  protected updated(changed: PropertyValues<this>): void {
    if (this._resetSubmitting && !this.saving && (changed.has("preferences") || changed.has("error") || changed.has("saving"))) {
      this._resetSubmitting = false;
      if (this.error || !changed.has("preferences")) {
        this._resetFailed = true;
        void this._focusResetControl("[data-confirm-reset]");
      } else {
        this._orderDialog?.close();
      }
    }
    if (this.saving) return;
    if (!changed.has("saving") && !changed.has("preferences") && !changed.has("error")) return;
    if (this._moreFocus) {
      const shortcut = this._moreFocus;
      this._moreFocus = undefined;
      if (!this.shadowRoot?.activeElement) {
        this.renderRoot.querySelector<HTMLButtonElement>(`[data-more-shortcut="${shortcut}"]`)?.focus({ preventScroll: true });
      }
    }
    if (this._defaultFocus) {
      const group = this._defaultFocus;
      this._defaultFocus = undefined;
      if (!this.shadowRoot?.activeElement) {
        this.renderRoot.querySelector<HTMLSelectElement>(`[data-default-section="${group}"]`)?.focus({ preventScroll: true });
      }
    }
    if (!this._orderFocus) return;
    const { tab, direction } = this._orderFocus;
    this._orderFocus = undefined;
    const dialog = this._orderDialog;
    if (!dialog?.open) return;
    if (direction === undefined) {
      dialog.querySelector<HTMLSelectElement>(`[data-tab-display="${tab}"]`)?.focus({ preventScroll: true });
    } else {
      focusLibraryOrderControl(dialog, "panel-navigation", tab, direction);
    }
  }

  public async focusEntry(): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>("[data-destination]")?.focus({ preventScroll: true });
  }

  public closeChoices(): void {
    this._closeChoices();
  }

  protected render() {
    const shortcuts = this.preferences ? movablePanelShortcuts(this.preferences) : [];
    const previewView = this.previewView;
    const preview = previewView && NAVIGATION_CATALOG.find(category => category.views.includes(previewView));
    const [routines, ...otherCategories] = NAVIGATION_CATALOG;
    return html`
      ${this.error ? html`
        <div class="notice" role="status">
          <span>${this._t(this.error)}</span>
          <button type="button" class="action" ?disabled=${this.saving}
            @click=${() => this._emit("velair-navigation-retry")}>${this._t("navigationRetry")}</button>
        </div>
      ` : nothing}
      <header class="catalog-header">
        <h2>${this._t("navigationAllSections")}</h2>
        ${!preview ? html`<p class="catalog-description">${this._t("navigationConfigureShortcuts", { more: this._t("more") })}</p>` : nothing}
        ${this.showPinHint && !preview ? html`<p class="catalog-hint">${this._t("navigationPinHint")}</p>` : nothing}
      </header>
      ${!preview && this.preferences ? html`
        <div class="order-settings">
          <div class="order-settings-copy">
            <h3 id="navigation-order-heading">${this._t("navigationTabSettings")}</h3>
            <p id="navigation-order-hint">${this._t("navigationOrderBarTabsHint")}</p>
          </div>
          <button type="button" class="action order-trigger" data-order-tabs aria-haspopup="dialog"
            aria-controls="navigation-order-dialog" aria-describedby="navigation-order-heading navigation-order-hint"
            ?disabled=${this.saving} @click=${this._showOrderDialog}>${this._t("navigationOrderTabs")}…</button>
        </div>
        <div class="order-settings">
          <div class="order-settings-copy">
            <h3 id="navigation-more-heading">${this._t("navigationMoreSettings")}</h3>
            <p id="navigation-more-hint">${this._t("navigationMoreSettingsHint", { more: this._t("more") })}</p>
          </div>
          <button type="button" class="action order-trigger" data-customize-more aria-haspopup="dialog"
            aria-controls="navigation-more-settings" aria-describedby="navigation-more-heading navigation-more-hint"
            ?disabled=${this.saving} @click=${this._showMoreSettings}>${this._t("navigationCustomizeMore", { more: this._t("more") })}…</button>
        </div>
        <velair-navigation-more-settings id="navigation-more-settings" .language=${this.language}
          .preferences=${this.preferences} .saving=${this.saving} .error=${this.error}>
        </velair-navigation-more-settings>` : nothing}
      <div class="catalog" ?data-preview=${Boolean(preview)}>
        ${preview && previewView ? this._renderCategory(preview, [previewView]) : html`
          <div class="category-column">${this._renderCategory(routines)}</div>
          <div class="category-column">${otherCategories.map(category => this._renderCategory(category))}</div>`}
      </div>
      ${!preview && this.preferences ? this._renderOrderDialog(shortcuts) : nothing}
    `;
  }

  private _renderCategory(category: typeof NAVIGATION_CATALOG[number], views = category.views) {
    return html`<section class="category" aria-label=${this._t(category.label)}>
      <h3>${this._t(category.label)}</h3>
      ${views.map(view => this._renderEntry(view))}
    </section>`;
  }

  private _renderOrderDialog(shortcuts: ReturnType<typeof movablePanelShortcuts>) {
    return html`
      <dialog id="navigation-order-dialog" aria-labelledby="navigation-order-title"
        aria-describedby=${this._confirmReset ? "navigation-reset-description" : nothing}
        @close=${this._orderDialogClosed} @cancel=${this._cancelOrderDialog}
        @pointerdown=${(event: PointerEvent) => { this._orderBackdropPressed = isDialogBackdropEvent(event); }}
        @click=${this._handleOrderDialogClick}>
        <header class="order-header">
          <h2 id="navigation-order-title">${this._t(this._confirmReset ? "navigationResetBar" : "navigationOrderTabs")}</h2>
          <button type="button" class="action order-close" autofocus aria-label=${this._t("close")}
            ?disabled=${this._resetSubmitting}
            @click=${() => this._orderDialog?.close()}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
        </header>
        ${this.error || this._resetFailed ? html`<p class="notice order-notice" role="status">${this._t(this.error ?? "navigationSaveError")}</p>` : nothing}
        ${this._confirmReset ? this._renderResetConfirmation() : html`
          <ol class="order-list" role="list" aria-busy=${this.saving}>
            ${this._renderOrderRow("overview", this._t("overview"), panelTabIcon("overview"), -1, shortcuts.length)}
            ${repeat(shortcuts, shortcut => shortcut.key, (shortcut, index) =>
              this._renderOrderRow(shortcut.key, this._t(shortcut.label), panelShortcutIcon(shortcut), index, shortcuts.length))}
          </ol>
          <footer class="order-footer">
            <button type="button" class="action reset-start" data-reset-tabs ?disabled=${this._controlsDisabled}
              @click=${this._openResetConfirmation}>${this._t("navigationResetBar")}</button>
          </footer>`}
      </dialog>
    `;
  }

  private _renderResetConfirmation() {
    return html`
      <div class="reset-summary">
        <p id="navigation-reset-description">${this._t("navigationResetDescription")}</p>
        <ul class="reset-preview" aria-label=${this._t("navigationDefaultBar")}>
          ${(["overview", "schedules"] as const).map(key => html`<li>${this._t(key)}</li>`)}
        </ul>
      </div>
      <footer class="order-footer" aria-busy=${this.saving}>
        <button type="button" class="action cancel-reset" data-cancel-reset ?disabled=${this._resetSubmitting}
          @click=${this._cancelResetConfirmation}>${this._t("cancel")}</button>
        <button type="button" class="action confirm-reset" data-confirm-reset ?disabled=${this._controlsDisabled || this._resetSubmitting}
          @click=${this._submitReset}>${this._t(this._resetFailed ? "navigationRetry" : "navigationResetBar")}</button>
      </footer>`;
  }

  private _renderOrderRow(tab: DisplayTab, name: string, icon: string, index: number, total: number) {
    const display = this.preferences?.tab_display?.[tab] ?? "text";
    return html`<li data-order-tab=${tab}>
      <span class="order-name"><ha-icon icon=${icon} aria-hidden="true"></ha-icon>${name}</span>
      <label class="tab-display-field">
        <span>${this._t("navigationTabDisplay")}</span>
        <span class="select-wrap">
          <select data-tab-display=${tab} aria-label=${this._t("navigationTabDisplayFor", { name })}
            ?disabled=${this._controlsDisabled}
            @change=${(event: Event) => this._changeTabDisplay(tab, event.currentTarget as HTMLSelectElement)}>
            ${TAB_DISPLAY_CHOICES.map(([value, key]) => html`<option value=${value} .selected=${live(value === display)}>${this._t(key)}</option>`)}
          </select>
        </span>
      </label>
      ${tab !== "overview" ? renderLibraryOrderControls({
        library: "panel-navigation", id: tab, name, index, total, disabled: this._controlsDisabled,
        t: key => this._t(key), move: direction => this._moveTab(tab, direction),
      }) : nothing}
    </li>`;
  }

  private get _orderDialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector<HTMLDialogElement>("#navigation-order-dialog");
  }

  private _showOrderDialog(event: MouseEvent): void {
    const dialog = this._orderDialog;
    if (!dialog || dialog.open || this._controlsDisabled) return;
    this._closeChoices();
    // Set the native return target even when a tap did not focus the button.
    (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
    dialog.showModal();
    this._stopOrderAlignment?.();
    this._stopOrderAlignment = observePanelDialogAlignment(dialog, this, "navigation-order");
  }

  private _showMoreSettings(event: MouseEvent): void {
    this._closeChoices();
    void this.renderRoot.querySelector<VelairNavigationMoreSettings>("velair-navigation-more-settings")
      ?.open(event.currentTarget as HTMLButtonElement, this);
  }

  private _orderDialogClosed(): void {
    if (this._orderDialog?.open) return;
    this._orderBackdropPressed = false;
    this._stopOrderAlignment?.();
    this._stopOrderAlignment = undefined;
    this._orderFocus = undefined;
    this._confirmReset = false;
    this._resetFailed = false;
    // The browser restores focus before delivering close. Only fill a gap if focus was lost.
    const { activeElement, body } = this.ownerDocument;
    if (activeElement && activeElement !== body) return;
    const trigger = this.renderRoot.querySelector<HTMLButtonElement>("[data-order-tabs]:enabled");
    (trigger ?? this.renderRoot.querySelector<HTMLElement>("[data-destination]"))?.focus({ preventScroll: true });
  }

  private _handleOrderDialogClick(event: MouseEvent): void {
    const clickedBackdrop = this._orderBackdropPressed && isDialogBackdropEvent(event);
    this._orderBackdropPressed = false;
    if (clickedBackdrop && !this._resetSubmitting) this._orderDialog?.close();
  }

  private _cancelOrderDialog(event: Event): void {
    if (!this._confirmReset) return;
    event.preventDefault();
    if (!this._resetSubmitting) this._cancelResetConfirmation();
  }

  private _openResetConfirmation(): void {
    if (this._controlsDisabled) return;
    this._confirmReset = true;
    void this._focusResetControl("[data-cancel-reset]");
  }

  private _cancelResetConfirmation(): void {
    this._confirmReset = false;
    this._resetFailed = false;
    void this._focusResetControl("[data-reset-tabs]");
  }

  private async _focusResetControl(selector: string): Promise<void> {
    await this.updateComplete;
    if (this._orderDialog?.open) this._orderDialog.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
  }

  private _submitReset(): void {
    if (this._controlsDisabled || this._resetSubmitting) return;
    this._resetSubmitting = true;
    this._resetFailed = false;
    this._update({ operation: "reset" });
  }

  private _moveTab(tab: PanelTabKey, direction: -1 | 1): void {
    if (this._controlsDisabled) return;
    this._orderFocus = { tab, direction };
    this._update({ operation: "move_tab", tab, direction: direction === -1 ? "up" : "down" });
  }

  private _changeTabDisplay(tab: DisplayTab, select: HTMLSelectElement): void {
    const choice = TAB_DISPLAY_CHOICES.find(([value]) => value === select.value)?.[0];
    const confirmed = this.preferences?.tab_display?.[tab] ?? "text";
    select.value = confirmed;
    if (!choice || choice === confirmed || this._controlsDisabled) return;
    this._orderFocus = { tab };
    this._update({ operation: "set_tab_display", tab, display: choice });
  }

  private _changeDefaultSection(group: NavigationGroup, select: HTMLSelectElement): void {
    const preference = this.preferences?.groups[group];
    if (!preference) return;
    const { first, second } = NAVIGATION_GROUPS[group];
    const choice = [first, second].find(section => section.subsection === select.value)?.subsection;
    select.value = preference.default_subsection;
    if (!choice || choice === preference.default_subsection || preference.mode !== "both" || this._controlsDisabled) return;
    if (this.shadowRoot?.activeElement === select) this._defaultFocus = group;
    this._update({ operation: "set_default", group, subsection: choice });
  }

  private _renderEntry(view: CatalogueView) {
    if (isNavigationGroup(view)) return this._renderGroup(view);
    const label = this._t(panelNavigationLabel(view));
    const pinned = this.preferences?.pinned_views.includes(view) ?? false;
    const pinLabel = this._t("navigationPin");
    const showMoreControl = !this.previewView && !pinned;
    return html`
      <div class="entry feature-row" ?data-more-control=${showMoreControl}>
        <button type="button" class="destination" data-destination=${view}
          @click=${() => this._navigate(panelDestination(view))}>
          <span class="feature-icon" aria-hidden="true"><ha-icon icon=${panelTabIcon(view)}></ha-icon></span>
          <span class="destination-copy"><strong>${label}</strong><small>${this._t(HINTS[view])}</small></span>
        </button>
        ${showMoreControl ? this._renderMoreToggle(view, label) : nothing}
        <button type="button" class="action pin-action" data-pin-view=${view} aria-pressed=${String(pinned)}
          aria-label=${`${pinLabel} — ${label}`} title=${pinned ? this._t("navigationUnpin") : pinLabel} ?disabled=${this._controlsDisabled}
          @click=${() => this._update({ operation: "pin", view, pinned: !pinned })}>
          <ha-icon class="pin-icon" aria-hidden="true" icon=${pinned ? "mdi:pin" : "mdi:pin-outline"}></ha-icon>
        </button>
      </div>
    `;
  }

  private _renderMoreToggle(shortcut: MoreShortcutKey, name: string) {
    const shown = this.preferences?.more_shortcuts?.includes(shortcut) ?? Boolean(this.preferences);
    const labels = { more: this._t("more") };
    const label = this._t("navigationShowInMore", labels);
    return html`<button type="button" class="action more-action" data-more-shortcut=${shortcut}
      aria-pressed=${String(shown)} aria-label=${`${label} — ${name}`}
      title=${shown ? this._t("navigationHideFromMore", labels) : label} ?disabled=${this._controlsDisabled}
      @click=${(event: MouseEvent) => {
        if (this.shadowRoot?.activeElement === event.currentTarget) this._moreFocus = shortcut;
        this._update({ operation: "set_more_shortcut", shortcut, shown: !shown });
      }}>
      <ha-icon icon=${shown ? MORE_MENU_INCLUDED_ICON : MORE_MENU_ICON} aria-hidden="true"></ha-icon>
    </button>`;
  }

  private _renderGroup(group: NavigationGroup) {
    const rules = NAVIGATION_GROUPS[group];
    const hints = GROUP_HINTS[group];
    const preference = this.preferences?.groups[group];
    const mode = preference?.mode ?? "none";
    const pinned = mode !== "none";
    const label = this._t(panelNavigationLabel(group));
    const action = this._t(pinned ? "navigationPinned" : "navigationPin");
    const actionTarget = mode === "both" ? this._t(rules.label)
      : mode === "none" ? label : this._t(rules[mode].shortcut);
    const groupOpen = this._openGroup === group;
    const groupTitleId = `navigation-group-title-${group}`;
    const defaultLabelId = `navigation-default-label-${group}`;
    const links = html`
      <ul class="links" aria-label=${label}>
        ${(["first", "second"] as const).map(slot => {
          const item = rules[slot];
          const name = this._t(item.label);
          const inTabBar = mode === "both" || mode === slot;
          const showMoreControl = !this.previewView && !inTabBar;
          const descriptionId = `navigation-${group}-${item.subsection}-description`;
          const statusId = `${descriptionId}-in-tab-bar`;
          return html`
            <li ?data-more-control=${showMoreControl}>
              <button type="button" class="destination child" ?data-in-tab-bar=${inTabBar} data-destination=${`${group}/${item.subsection}`}
                aria-label=${name} aria-describedby=${inTabBar ? `${descriptionId} ${statusId}` : descriptionId}
                @click=${() => this._navigate(panelDestination(group, item.subsection))}>
                <ha-icon aria-hidden="true" icon=${GROUP_ICONS[group][slot]}></ha-icon>
                <span class="destination-copy">
                  <span>${name}</span>
                  <small id=${descriptionId}>${this._t(hints[slot])}</small>
                </span>
                ${inTabBar ? html`
                  <ha-icon class="in-tab-bar" icon="mdi:check" aria-hidden="true"></ha-icon>
                  <span id=${statusId} hidden>${this._t("navigationInBar")}</span>
                ` : nothing}
              </button>
              ${showMoreControl ? this._renderMoreToggle(`${group}/${item.subsection}` as MoreShortcutKey, name) : nothing}
            </li>
          `;
        })}
      </ul>
    `;
    return html`
      <div class="entry">
        <div class="feature-row">
          <div class="destination">
            <span class="feature-icon" aria-hidden="true"><ha-icon icon=${panelTabIcon(group)}></ha-icon></span>
            <span class="destination-copy"><strong id=${groupTitleId}>${label}</strong><small>${this._t(hints.group)}</small></span>
          </div>
          <button type="button" class="action pin-action" data-pin-group=${group} ?data-pinned=${pinned}
            aria-label=${`${action} — ${actionTarget}`} aria-expanded=${String(groupOpen)} aria-controls=${`pin-choices-${group}`}
            title=${this._t("navigationShowInBar")}
            ?disabled=${this._controlsDisabled} @click=${() => void this._toggleChoices(group)}>
            <ha-icon class="pin-icon" aria-hidden="true" icon=${pinned ? "mdi:pin" : "mdi:pin-outline"}></ha-icon>
            <ha-icon class="chevron" aria-hidden="true" icon="mdi:chevron-down"></ha-icon>
          </button>
          ${this._renderChoices(group, mode, label, groupOpen)}
        </div>
        <div class="group-destinations" ?data-pinned=${pinned}>
          ${links}
          ${preference?.mode === "both" ? html`
            <label class="group-default-field">
              <span id=${defaultLabelId}>${this._t("navigationOpenFirst")}</span>
              <span class="select-wrap">
                <select data-default-section=${group} aria-labelledby=${`${defaultLabelId} ${groupTitleId}`}
                  ?disabled=${this._controlsDisabled}
                  @change=${(event: Event) => this._changeDefaultSection(group, event.currentTarget as HTMLSelectElement)}>
                  ${[rules.first, rules.second].map(item => html`
                    <option value=${item.subsection} .selected=${live(item.subsection === preference.default_subsection)}>${this._t(item.label)}</option>
                  `)}
                </select>
              </span>
            </label>
          ` : nothing}
        </div>
      </div>
    `;
  }

  private _renderChoices(group: NavigationGroup, mode: NavigationGroupMode, label: string, open: boolean) {
    const groupRule = NAVIGATION_GROUPS[group];
    const choices: [NavigationGroupMode, string][] = [
      ["both", this._t("navigationKeepBoth")],
      ["first", this._t("navigationOnlyShortcut", { name: this._t(groupRule.first.shortcut) })],
      ["second", this._t("navigationOnlyShortcut", { name: this._t(groupRule.second.shortcut) })],
      ["none", this._t(mode === "none" ? "navigationNotPinned" : "navigationUnpin")],
    ];
    return html`
      <div class="choices" id=${`pin-choices-${group}`} popover="auto" role="group" ?hidden=${!open}
        aria-label=${`${this._t("navigationShowInBar")} — ${label}`}
        @toggle=${(event: ToggleEvent) => {
          if (event.newState === "closed" && this._openGroup === group) this._closeChoices();
        }}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          this._closeChoices(true);
        }}>
        ${choices.map(([value, name]) => html`
          <button type="button" data-pin-choice=${value} aria-pressed=${String(mode === value)}
            @click=${() => {
              this._closeChoices(true);
              if (value !== mode) this._update({ operation: "set_group", group, mode: value });
            }}>
            <span>${name}</span>${mode === value ? html`<ha-icon aria-hidden="true" icon="mdi:check"></ha-icon>` : nothing}
          </button>
        `)}
      </div>
    `;
  }

  private get _controlsDisabled(): boolean {
    return this.saving || !this.preferences;
  }

  private _t(key: TranslationKey, replacements: Record<string, string> = {}): string {
    return translate(this.language, key, replacements);
  }

  private _emit(name: string, detail?: PanelDestination | PanelNavigationUpdate): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private _navigate(destination: PanelDestination): void {
    this._closeChoices();
    this._emit("velair-panel-navigate", destination);
  }

  private _update(operation: PanelNavigationUpdate): void {
    if (!this._controlsDisabled) this._emit("velair-navigation-update", operation);
  }

  private _trigger(group: NavigationGroup): HTMLButtonElement | null {
    return this.renderRoot.querySelector<HTMLButtonElement>(`[data-pin-group="${group}"]`);
  }

  private _menu(group: NavigationGroup): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`#pin-choices-${group}`);
  }

  private async _toggleChoices(group: NavigationGroup): Promise<void> {
    if (this._openGroup === group) {
      this._closeChoices(true);
      return;
    }
    this._closeChoices();
    if (this._controlsDisabled) return;
    this._openGroup = group;
    await this.updateComplete;
    if (!this.isConnected || this._openGroup !== group) return;
    const menu = this._menu(group);
    if (!menu) return;
    if (menu.showPopover) {
      try {
        menu.showPopover();
      } catch {
        menu.dataset.fallback = "";
      }
    } else {
      menu.dataset.fallback = "";
    }
    this._positionChoices();
    if (this._openGroup !== group) return;
    this.ownerDocument.addEventListener("pointerdown", this._onOutsidePointer, true);
    this.ownerDocument.addEventListener("scroll", this._positionChoices, true);
    this.ownerDocument.defaultView?.addEventListener("resize", this._positionChoices);
    this.ownerDocument.defaultView?.visualViewport?.addEventListener("resize", this._positionChoices);
    this.ownerDocument.defaultView?.visualViewport?.addEventListener("scroll", this._positionChoices);
    (menu.querySelector<HTMLElement>('[aria-pressed="true"]') ?? menu.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
  }

  private _closeChoices(restoreFocus = false): void {
    const group = this._openGroup;
    if (!group) return;
    this._openGroup = undefined;
    this.ownerDocument.removeEventListener("pointerdown", this._onOutsidePointer, true);
    this.ownerDocument.removeEventListener("scroll", this._positionChoices, true);
    this.ownerDocument.defaultView?.removeEventListener("resize", this._positionChoices);
    this.ownerDocument.defaultView?.visualViewport?.removeEventListener("resize", this._positionChoices);
    this.ownerDocument.defaultView?.visualViewport?.removeEventListener("scroll", this._positionChoices);
    const menu = this._menu(group);
    if (menu) {
      try {
        menu.hidePopover?.();
      } catch {
        // The browser may already have dismissed this popover.
      }
      delete menu.dataset.fallback;
    }
    if (restoreFocus) this._trigger(group)?.focus({ preventScroll: true });
  }

  private _onOutsidePointer = (event: PointerEvent): void => {
    const group = this._openGroup;
    if (!group) return;
    const path = event.composedPath();
    const trigger = this._trigger(group);
    const menu = this._menu(group);
    if (trigger && menu && !path.includes(trigger) && !path.includes(menu)) this._closeChoices();
  };

  private _positionChoices = (): void => {
    const group = this._openGroup;
    const window = this.ownerDocument.defaultView;
    if (!group || !window) return;
    const anchor = this._trigger(group);
    const menu = this._menu(group);
    if (!anchor || !menu) return;
    const bounds = anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
    const viewportRight = viewportLeft + (viewport?.width ?? window.innerWidth);
    if (bounds.bottom < viewportTop || bounds.top > viewportBottom) {
      this._closeChoices();
      return;
    }
    const gutter = 8;
    const gap = 6;
    const width = Math.max(0, Math.min(288, viewportRight - viewportLeft - 2 * gutter));
    const below = viewportBottom - bounds.bottom - gap - gutter;
    const above = bounds.top - viewportTop - gap - gutter;
    menu.style.width = `${width}px`;
    const aboveAnchor = menu.scrollHeight > below && above > below;
    const desiredLeft = window.getComputedStyle(anchor).direction === "rtl" ? bounds.left : bounds.right - width;
    menu.style.left = `${Math.max(viewportLeft + gutter, Math.min(desiredLeft, viewportRight - gutter - width))}px`;
    menu.style.maxHeight = `${Math.max(0, aboveAnchor ? above : below)}px`;
    menu.style.top = `${aboveAnchor ? bounds.top - gap - menu.offsetHeight : bounds.bottom + gap}px`;
  };

  static styles = [typographyBase, libraryOrderStyles, formControlStyles, css`
    :host {
      display: block;
      min-width: 0;
      container-type: inline-size;
      color: var(--primary-text-color);
      --catalog-gap: 16px;
      --catalog-surface: var(--card-background-color, var(--primary-background-color));
      --catalog-inset: color-mix(in srgb, var(--secondary-background-color, var(--primary-background-color)) 52%, var(--catalog-surface));
      --catalog-accent-surface: color-mix(in srgb, var(--primary-color) 10%, var(--catalog-surface));
      --catalog-hover: color-mix(in srgb, var(--primary-color) 8%, transparent);
      --catalog-divider: color-mix(in srgb, var(--divider-color) 72%, transparent);
    }
    :host([hidden]) { display: none; }
    h2 { margin: 0; font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; line-height: 1.25; }
    .catalog-header { margin-block-end: 14px; }
    .catalog-header h2 { font-size: ${fontSize.page}; }
    .catalog-description,
    .catalog-hint { margin: 5px 0 0; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 1.45; }
    .catalog, .category-column { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; min-width: 0; gap: var(--catalog-gap); }
    .catalog { --row-inset: 12px; }
    .category {
      min-width: 0;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--catalog-surface);
    }
    .category h3 {
      margin: 0;
      padding: 13px calc(var(--row-inset) + 6px);
      border-block-end: 1px solid var(--catalog-divider);
      border-start-start-radius: inherit;
      border-start-end-radius: inherit;
      background: var(--catalog-inset);
      font-size: ${fontSize.section};
      font-weight: ${fontWeight.semibold};
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .entry + .entry { border-block-start: 1px solid var(--catalog-divider); }
    .feature-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 44px;
      align-items: center;
      gap: 8px;
      padding: 5px var(--row-inset);
    }
    .feature-row[data-more-control] { grid-template-columns: minmax(0, 1fr) 44px 44px; }
    button { box-sizing: border-box; font: inherit; color: inherit; border: 0; background: transparent; cursor: pointer; }
    button:disabled { cursor: default; opacity: .5; }
    button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
    .destination { box-sizing: border-box; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 7px 6px; min-height: 44px; text-align: start; border-radius: 8px; }
    .destination-copy { min-width: 0; overflow-wrap: anywhere; }
    .destination strong, .destination small { display: block; }
    .destination strong { font-weight: ${fontWeight.semibold}; line-height: 1.3; }
    .destination small { margin-block-start: 3px; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 1.4; }
    ha-icon { flex: 0 0 auto; --mdc-icon-size: 18px; }
    .feature-icon {
      flex: 0 0 auto;
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border-radius: 9px;
      color: var(--primary-color);
      background: var(--catalog-accent-surface);
    }
    .action { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 5px 10px; min-width: 44px; min-height: 44px; border-radius: 8px; }
    .pin-action {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      place-items: center;
      gap: 0;
      padding: 0;
      color: var(--secondary-text-color);
    }
    .pin-action ha-icon,
    .more-action ha-icon,
    .child .in-tab-bar {
      display: grid;
      place-items: center;
      width: var(--mdc-icon-size);
      height: var(--mdc-icon-size);
    }
    .pin-icon { grid-area: 1 / 2; }
    .pin-action[aria-pressed="true"] .pin-icon, .pin-action[data-pinned] .pin-icon { color: var(--primary-color); }
    .more-action { padding: 0; color: var(--secondary-text-color); }
    .more-action[aria-pressed="true"] { color: var(--primary-color); }
    .pin-action[aria-expanded="true"], .choices button[aria-pressed="true"] { background: var(--catalog-accent-surface); }
    .pin-action[aria-expanded="true"] .chevron { transform: rotate(180deg); }
    .chevron {
      grid-area: 1 / 3;
      --mdc-icon-size: 12px;
      color: var(--secondary-text-color);
    }
    .group-destinations {
      --group-padding: 4px;
      margin-block: 0 12px;
      margin-inline: calc(var(--row-inset) + 18px) calc(var(--row-inset) - var(--group-padding));
      padding: var(--group-padding);
      background: var(--catalog-inset);
      border-radius: 9px;
    }
    .links { list-style: none; margin: 0; padding: 0; }
    .links li + li { border-block-start: 1px solid var(--catalog-divider); }
    .links .child { width: 100%; padding-inline: 8px; gap: 8px; line-height: 1.3; }
    .links li[data-more-control] { display: grid; grid-template-columns: minmax(0, 1fr) 44px; align-items: center; }
    .group-destinations .child[data-in-tab-bar] {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) 44px;
      padding-inline-end: 0;
    }
    .links .destination-copy small { margin-block-start: 0; }
    .child ha-icon { color: var(--secondary-text-color); }
    .child .in-tab-bar { justify-self: center; color: var(--primary-color); }
    .group-default-field {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      padding: 8px;
      border-block-start: 1px solid var(--catalog-divider);
      color: var(--secondary-text-color);
    }
    .group-default-field > span:first-child { min-width: 0; overflow-wrap: anywhere; font-size: ${fontSize.secondary}; }
    .group-default-field .select-wrap { flex: 1 1 14rem; }
    @media (any-hover: hover) {
      button.destination:hover, .action:hover:not(:disabled, .more-action, .cancel-reset, .confirm-reset), .choices button:hover {
        background: var(--catalog-hover);
      }
    }
    .choices {
      position: fixed; inset: auto; margin: 0; padding: 6px; box-sizing: border-box; display: none; gap: 2px;
      border: 1px solid var(--divider-color); border-radius: 10px; box-shadow: var(--ha-card-box-shadow, 0 8px 24px #0004);
      background: var(--catalog-surface); color: var(--primary-text-color); overflow: auto; overscroll-behavior: contain; z-index: 31;
    }
    .choices:popover-open:not([hidden]) { display: grid; }
    .choices[data-fallback]:not([hidden]) { display: grid; }
    .choices button { min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; text-align: start; border-radius: 7px; }
    .choices button span { min-width: 0; overflow-wrap: anywhere; }
    .choices button ha-icon { color: var(--primary-color); }
    .notice { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; padding-inline: 10px; background: var(--catalog-inset); border-radius: 8px; }
    .order-settings {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
      align-items: center;
      gap: 10px 20px;
      padding-block-start: 12px;
      margin-block-end: 20px;
      border-block-start: 1px solid var(--catalog-divider);
    }
    .order-settings-copy { display: grid; gap: 3px; overflow-wrap: anywhere; }
    .order-settings-copy h3 { margin: 0; font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; }
    .order-settings-copy p { margin: 0; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; line-height: 1.4; }
    .order-trigger { padding-inline: 14px; font-weight: ${fontWeight.semibold}; overflow-wrap: anywhere; }
    .order-name ha-icon { color: var(--primary-color); }
    #navigation-order-dialog {
      position: fixed; left: var(--navigation-order-center, 50%); right: auto; margin-inline: 0;
      transform: translateX(-50%); width: min(520px, calc(100vw - 24px), var(--navigation-order-container-width, 520px));
      max-height: calc(100dvh - 24px); box-sizing: border-box; padding: 14px; overflow: hidden;
      border: 1px solid var(--divider-color); border-radius: 12px; color: var(--primary-text-color);
      background: var(--catalog-surface);
      box-shadow: var(--ha-card-box-shadow, 0 16px 48px rgb(0 0 0 / 28%));
    }
    #navigation-order-dialog[open] { display: flex; flex-direction: column; gap: 8px; }
    #navigation-order-dialog::backdrop { background: rgb(0 0 0 / 50%); }
    .order-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; }
    .order-header h2, .order-name { overflow-wrap: anywhere; }
    .order-close { flex: none; border-radius: 7px; }
    .order-notice { margin: 0; padding-block: 8px; }
    .order-footer {
      display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; flex: none;
      border-block-start: 1px solid var(--catalog-divider); padding-block-start: 6px;
    }
    .order-footer .action { max-width: 100%; overflow-wrap: anywhere; }
    .reset-start { color: var(--secondary-text-color); }
    .order-trigger, .cancel-reset { background: var(--secondary-background-color); border: 1px solid var(--divider-color); color: var(--primary-text-color); }
    .confirm-reset { background: var(--primary-color); border: 1px solid var(--primary-color); color: var(--text-primary-color); }
    .reset-summary { overflow: auto; min-height: 0; }
    .reset-summary p { margin: 0 0 10px; line-height: 1.4; }
    .reset-preview {
      display: flex; flex-wrap: wrap; gap: 5px 10px; list-style: none; margin: 0 0 6px;
      padding: 8px 10px; background: var(--catalog-inset); border-radius: 8px; font-weight: ${fontWeight.semibold};
    }
    .reset-preview li { min-width: 0; overflow-wrap: anywhere; }
    .order-list { list-style: none; margin: 0; padding: 0 8px; min-height: 0; overflow: auto; overscroll-behavior: contain; background: var(--catalog-inset); border-radius: 9px; }
    .order-list li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 168px) 44px;
      align-items: center;
      gap: 8px 12px;
      padding: 8px 6px;
    }
    .order-list li + li { border-block-start: 1px solid var(--catalog-divider); }
    .order-list .library-order-controls { justify-self: center; }
    .order-list .library-order-button { border-radius: 7px; }
    .order-list .library-order-button ha-icon { color: inherit; }
    .order-name { display: flex; align-items: center; min-width: 0; gap: 8px; }
    .tab-display-field { display: grid; gap: 3px; min-width: 0; }
    .tab-display-field > span:first-child { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; }
    :is(.tab-display-field, .group-default-field) .select-wrap { min-width: 0; margin-top: 0; }
    :is(.tab-display-field, .group-default-field) select:enabled { cursor: pointer; }
    :is(.tab-display-field, .group-default-field) select:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
    @media (any-pointer: coarse) {
      :is(.tab-display-field, .group-default-field) select { min-height: 44px; }
    }
    @container (min-width: 760px) {
      .catalog:not([data-preview]) { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
    }
    @container (max-width: 480px) {
      .catalog { --row-inset: 8px; }
      .order-settings { grid-template-columns: minmax(0, 1fr); }
      .order-trigger { justify-self: start; max-width: 100%; }
      .feature-row { gap: 6px; }
      .destination { gap: 8px; }
      .feature-icon { width: 30px; height: 30px; border-radius: 8px; }
      .group-default-field { display: grid; grid-template-columns: minmax(0, 1fr); }
      .order-list li { grid-template-columns: minmax(0, 1fr) 44px; }
      .tab-display-field { grid-column: 1; }
      .order-list .library-order-controls { grid-column: 2; grid-row: 1 / span 2; }
    }
    @container (max-width: 370px) {
      .feature-row { column-gap: 4px; }
      .feature-row .destination { gap: 6px; padding-inline-end: 0; }
    }
  `];
}

if (!customElements.get("velair-navigation-catalog")) {
  customElements.define("velair-navigation-catalog", VelairNavigationCatalog);
}
