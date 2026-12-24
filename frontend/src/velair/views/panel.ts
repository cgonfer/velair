import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { cache } from "lit/directives/cache.js";
import { weekdayForDate } from "../domain/schedule-events";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { PANEL_VIEWS } from "../constants";
import { VelairApiClient } from "../api/client";
import {
  activePanelShortcut, movablePanelShortcuts, panelShortcuts, type IntroOutcome, type PanelShortcut,
  type PanelNavigationPreferences, type PanelNavigationUpdate,
} from "../domain/panel-navigation";
import { languageFromHass, translate } from "../i18n";
import type { SupportedLanguage, TranslationKey } from "../translations";
import type { HassConnection, HomeAssistant, VelairPanelInfo, VelairPanelRoute, VelairPanelView } from "../types";
import { panelDestination, panelPath, parsePanelPath, scheduleUsageFromSearch, type PanelDestination, type PanelRouteDestination, type PanelSubsection } from "../domain/panel-routes";
import type { VelairCard } from "../components/velair-card-element";
import { panelTabIcon } from "./tabs";
import { measurePanelTab, panelMenuAccessStyles, panelTabBarStyles, renderPanelMenuAccess, renderPanelTabBar } from "./panel-tab-bar";
import { PanelScheduleSession } from "../controllers/panel-schedule-session";
import { cardSurfaceStyles } from "../styles/base-styles";
import type { VelairFloatingNotice } from "./floating-notice";
import "./panel-quick-menu";
import type { VelairPanelQuickMenu } from "./panel-quick-menu";
import "./floating-notice";
import "./navigation-catalog";
import "./navigation-introduction";

export class VelairPanel extends LitElement {
  private readonly _scheduleSession = new PanelScheduleSession();
  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ type: Boolean }) public narrow = false;
  @property({ attribute: false }) public panel?: VelairPanelInfo;
  @property({ attribute: false }) public route?: VelairPanelRoute;
  @state() private _activeView: VelairPanelView = "overview";
  @state() private _activeViewDirty = false;
  @state() private _pendingLearningDiagnosticEntity?: string;
  @state() private _pendingResourceUsage?: import("../types").ResourceUsage;
  private _returnVisit?: { dirty: boolean; entity: string; position: number };
  @state() private _pendingPresetKey?: string;
  @state() private _navigation?: PanelNavigationPreferences;
  @state() private _navigationSaving = false;
  @state() private _navigationError?: TranslationKey;
  @state() private _catalogOpen = false;
  @state() private _showPinHint = false;
  @state() private _introOpen = false;
  @state() private _quickMenuOpen = false;
  private _catalogVisit = 0;
  private _offeredPinHintVisit?: number;
  private _mobileCatalog?: MediaQueryList;
  private readonly _mobileCatalogChanged = () => this.requestUpdate();
  private _navigationConnection?: HassConnection;
  private _navigationUser?: string;
  private _navigationGeneration = 0;
  private _queuedIntroAction?: "complete" | "suppress";
  private readonly _navigationReady = () => { void this._loadNavigation(); };
  private readonly _navigationDisconnected = () => {
    this._navigationGeneration++;
    this._navigationSaving = false;
  };
  private _usesScopedDirtyEvents = false;
  @state() private _activeSubsection?: PanelSubsection;
  private _routeInitialized = false;
  private _applyingDestination = false;
  private _historyPosition = 0;
  private _restoringHistory = false;
  private readonly _locationChanged = (event: Event) => this._readLocation(
    window.location.pathname,
    event.type === "location-changed" && !(event as CustomEvent<{ replace?: boolean }>).detail?.replace,
  );

  public connectedCallback(): void {
    super.connectedCallback();
    this._scheduleSession.connect(this.hass);
    this._connectNavigation(this.hass);
    this._mobileCatalog = window.matchMedia?.("(max-width: 600px)");
    this._mobileCatalog?.addEventListener?.("change", this._mobileCatalogChanged);
    window.addEventListener("popstate", this._locationChanged);
    window.addEventListener("location-changed", this._locationChanged);
  }

  public disconnectedCallback(): void {
    this._scheduleSession.disconnect();
    this._connectNavigation(undefined);
    this._mobileCatalog?.removeEventListener?.("change", this._mobileCatalogChanged);
    window.removeEventListener("popstate", this._locationChanged);
    window.removeEventListener("location-changed", this._locationChanged);
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues): void {
    if (changed.has("hass")) {
      this._scheduleSession.setHass(this.hass);
      this._connectNavigation(this.hass);
    }
    if (changed.has("route") || !this._routeInitialized) {
      if (!this.route && !window.location.pathname.startsWith("/velair")) return;
      // Home Assistant supplies a path relative to the panel prefix.
      const routePath = this.route?.path || "";
      const path = !this._routeInitialized && this.route
        ? (routePath.startsWith(this._prefix()) ? routePath : `${this._prefix()}/${routePath.replace(/^\/+/, "")}`)
        : window.location.pathname;
      this._readLocation(path);
    }
  }

  protected updated(changed: PropertyValues): void {
    if (this._catalogOpen || changed.has("_activeView") || changed.has("_activeSubsection")
      || changed.has("_catalogOpen") || (changed.has("_navigation") && !changed.get("_navigation"))) {
      void this._revealActiveTab();
    }
    void this._offerPinHint();
  }

  private _prefix(): string { return this.route?.prefix?.replace(/\/$/, "") || "/velair"; }

  private _destination(): PanelDestination { return panelDestination(this._activeView, this._activeSubsection); }

  private _setCatalogOpen(open: boolean): void {
    if (this._catalogOpen === open) return;
    this._catalogOpen = open;
    this._catalogVisit++;
    this._showPinHint = false;
  }

  private _readLocation(path = window.location.pathname, pushedByHa = false): void {
    if (!window.location.pathname.startsWith(`${this._prefix()}/`) && window.location.pathname !== this._prefix()) return;
    if (this._restoringHistory) {
      if (window.history.state?.velairPosition === this._historyPosition) this._restoringHistory = false;
      return;
    }
    const destination = parsePanelPath(path, this._prefix());
    const existingPosition = window.history.state?.velairPosition as number | undefined;
    const position = existingPosition ?? (pushedByHa && this._routeInitialized
      ? this._historyPosition + 1 : undefined);
    if (pushedByHa && existingPosition === undefined && position !== undefined) {
      window.history.replaceState({ ...window.history.state, velairPosition: position }, "");
    }
    if (destination.view !== "more" && !this._selectDestination(destination)) {
      if (typeof position === "number" && position !== this._historyPosition) {
        this._restoringHistory = true;
        window.history.go(this._historyPosition - position);
      } else this._writeLocation(this._catalogOpen ? { view: "more" } : this._destination(), true);
      return;
    }
    this._closeQuickMenu();
    this._setCatalogOpen(destination.view === "more");
    this._historyPosition = position ?? this._historyPosition;
    this._routeInitialized = true;
    if (destination.view === "schedules") {
      const usage = scheduleUsageFromSearch(window.location.search, destination.subsection);
      if (usage) this._pendingResourceUsage = usage;
      const params = new URLSearchParams(window.location.search);
      if (params.has("entity_id") || params.has("weekday") || params.has("profile_key")) {
        params.delete("entity_id"); params.delete("weekday"); params.delete("profile_key");
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`);
      }
    }
    this._writeLocation(destination, true);
  }

  private _writeLocation(destination: PanelRouteDestination, replace = false): void {
    const path = panelPath(destination, this._prefix());
    const current = window.location.pathname;
    if (!replace && path === current) return;
    if (!replace) this._historyPosition++;
    // Match HA navigation semantics: replaced entries retain router/dialog state,
    // while pushed entries point back to the actual previous URL.
    const state = replace
      ? { ...window.history.state, velairPosition: this._historyPosition }
      : { from: `${current}${window.location.search}${window.location.hash}`, velairPosition: this._historyPosition };
    window.history[replace ? "replaceState" : "pushState"](state, "", `${path}${window.location.search}${window.location.hash}`);
    if (path !== current) window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace } }));
  }

  private _selectDestination(destination: PanelDestination): boolean {
    const visit = this._returnVisit;
    const activeCard = this.renderRoot.querySelector<VelairCard>("velair-panel-card");
    if ((destination.view !== this._activeView || destination.subsection !== this._activeSubsection) && activeCard?.canNavigatePanel && !activeCard.canNavigatePanel()) return false;
    if (destination.view !== this._activeView) {
      const openingSchedule = visit && this._activeView === "planned-return" && destination.view === "schedules";
      const returning = visit && destination.view === "planned-return";
      const discardsDraft = this._activeViewDirty || (visit?.dirty && !returning);
      if (!openingSchedule && discardsDraft && !window.confirm(this._t("discardUnsavedChanges"))) return false;
      this._activeViewDirty = returning ? visit.dirty : false;
      if (!openingSchedule) this._returnVisit = undefined;
      this._usesScopedDirtyEvents = false;
      this._pendingLearningDiagnosticEntity = undefined;
      this._pendingResourceUsage = undefined;
      this._pendingPresetKey = undefined;
    } else if (destination.subsection !== this._activeSubsection) {
      const card = this.renderRoot.querySelector<VelairCard>("velair-panel-card");
      this._applyingDestination = true;
      try {
        if (card?.selectPanelSubsection && !card.selectPanelSubsection(destination.subsection)) return false;
      } finally { this._applyingDestination = false; }
    }
    this._activeView = destination.view;
    this._activeSubsection = destination.subsection;
    if (visit && destination.view === "planned-return") void this._focusReturnField(visit.entity);
    return true;
  }

  protected render() {
    const shortcuts = panelShortcuts(this._navigation);
    const active = this._catalogOpen ? "" : activePanelShortcut(shortcuts, this._destination())?.id ?? "";
    return html`
      <main class=${this.narrow ? "panel narrow" : "panel"}>
        <div class="header">
          <div class="toolbar">
            <ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button>
            <div class="main-title">Velair</div>
            ${this._navigation?.introduction === "deferred" && !this._introOpen ? html`
              <button type="button" class="navigation-help" aria-haspopup="dialog" @click=${() => { this._introOpen = true; }}>
                <ha-icon icon="mdi:information-outline" aria-hidden="true"></ha-icon>
                <span>${this._t("navigationChanges")}</span>
              </button>` : ""}
            ${renderPanelMenuAccess({
              label: this._t("more"),
              display: this._navigation?.more_display,
              open: this._quickMenuOpen,
              onClick: () => this._openQuickMenu(),
            })}
          </div>
          ${renderPanelTabBar({
            shortcuts, active, t: key => this._t(key),
            onTabClick: (shortcut, event) => this._handleTabClick(shortcut.destination, shortcut.wholeView && !this._navigation, event),
          })}
        </div>
        <section class="view panel-content" ?hidden=${this._catalogOpen}>
          ${this._returnVisit ? html`<button class="return-to-planning" type="button" @click=${this._returnToPlanning}>
            <ha-icon icon="mdi:arrow-left" aria-hidden="true"></ha-icon>${this._t("plannedReturnBack")}
          </button>` : nothing}
          ${this._activeView === "planned-return" || this._returnVisit
            ? cache(this._returnVisit ? nothing : this._renderActiveView()) : nothing}
          ${this._activeView !== "planned-return" ? keyed(this._activeView, this._renderActiveView()) : nothing}
        </section>
        <section id="velair-more" class="view panel-content" ?hidden=${!this._catalogOpen}>
          ${this._catalogOpen ? html`
            <ha-card>
              <div class="card">
                <velair-navigation-catalog .language=${this._language()} .preferences=${this._navigation}
                  .saving=${this._navigationSaving} .error=${this._navigationError}
                  .showPinHint=${this._showPinHint && this._mobileCatalog?.matches === true}
                  @velair-panel-navigate=${(event: CustomEvent<PanelDestination>) => {
                    if (this._navigate(event.detail)) void this._focusNavigation();
                  }}
                  @velair-navigation-update=${(event: CustomEvent<PanelNavigationUpdate>) => this._updateNavigation(event.detail)}
                  @velair-navigation-retry=${this._navigationReady}
                ></velair-navigation-catalog>
              </div>
            </ha-card>` : ""}
        </section>
        <velair-panel-quick-menu .language=${this._language()} .preferences=${this._navigation} .error=${this._navigationError}
          @velair-quick-menu-close=${() => { this._quickMenuOpen = false; }}
          @velair-quick-menu-edit=${() => void this._openCatalog()}
          @velair-panel-navigate=${(event: CustomEvent<PanelDestination>) => {
            if (this._navigate(event.detail)) void this._focusNavigation();
            else event.preventDefault();
          }}
        ></velair-panel-quick-menu>
        ${this._introOpen ? html`
          <velair-navigation-introduction .language=${this._language()}
            @velair-navigation-introduction-dismissed=${(event: CustomEvent<IntroOutcome>) => this._finishIntroduction(event.detail)}
          ></velair-navigation-introduction>` : ""}
        ${!this._catalogOpen && this._navigationError === "navigationSaveError" ? html`
          <p class="navigation-notice" role="status">${this._t(this._navigationError)}</p>` : ""}
        <velair-floating-notice .language=${this._language()}></velair-floating-notice>
      </main>
    `;
  }

  private async _openReturnSchedule(event: CustomEvent<string>): Promise<void> {
    if (this._activeView !== "planned-return") return;
    // Keep the actual editor in Lit's cache for this detour, including incomplete inputs.
    this._returnVisit = { dirty: this._activeViewDirty, entity: event.detail, position: this._historyPosition };
    if (!this._selectView("schedules", undefined, "default")) {
      this._returnVisit = undefined;
      return;
    }
    this._pendingResourceUsage = { source: "default", entity_id: event.detail, weekday: weekdayForDate(new Date()) };
    await this.updateComplete;
    const back = this.renderRoot.querySelector<HTMLButtonElement>(".return-to-planning");
    back?.focus({ preventScroll: true });
    back?.scrollIntoView?.({ block: "start" });
  }

  private _returnToPlanning(): void {
    if (this._returnVisit && this._historyPosition === this._returnVisit.position + 1) window.history.back();
    else this._selectView("planned-return");
  }

  private async _focusReturnField(entity: string): Promise<void> {
    await this.updateComplete;
    // Let history traversal finish and the refreshed week remove any newly scheduled room.
    if (window.requestAnimationFrame) await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
    const root = this.renderRoot.querySelector("velair-panel-card")?.shadowRoot?.querySelector("velair-planned-return")?.shadowRoot;
    if (!root || this._catalogOpen) return;
    const field = Array.from(root.querySelectorAll<HTMLElement>(".default-schedule-warning button"))
      .find(button => button.dataset.entity === entity) ?? root.querySelector<HTMLElement>('[data-field="destination_target"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView?.({ block: "center" });
  }

  private _renderActiveView() {
    return html`<velair-panel-card
        .scheduleSession=${this._scheduleSession}
        .hass=${this.hass}
        .view=${this._activeView}
        .subsection=${this._activeSubsection}
        @velair-subsection-changed=${(event: CustomEvent<PanelSubsection>) => {
          if (this._applyingDestination) return;
          const destination = panelDestination(this._activeView, event.detail);
          this._activeSubsection = destination.subsection;
          this._writeLocation(destination);
        }}
        .learningDiagnosticEntity=${this._pendingLearningDiagnosticEntity}
        @velair-open-learning-diagnostics=${(event: CustomEvent<string>) => { if (this._selectView("diagnostics")) this._pendingLearningDiagnosticEntity = event.detail; }}
        .resourceUsage=${this._pendingResourceUsage}
        .presetKey=${this._pendingPresetKey}
        @velair-open-schedule-issues=${() => this._selectView("diagnostics")}
        view=${this._activeView}
        @velair-dirty-changed=${(event: CustomEvent<{ dirty: boolean }>) => {
          this._usesScopedDirtyEvents = true;
          this._activeViewDirty = Boolean(event.detail?.dirty);
        }}
        @velair-open-resource-usage=${(event: CustomEvent<import("../types").ResourceUsage>) => {
          const usage = event.detail;
          const accepted = "template_link_mode" in usage && usage.template_link_mode === "full"
            ? this._selectView("templates", undefined, "templates")
            : this._selectView("schedules", undefined, usage.source === "default" ? "default" : "profiles");
          if (accepted) this._pendingResourceUsage = usage;
        }}
        @velair-open-planned-return=${() => this._selectView("planned-return")}
        @velair-open-return-schedule=${this._openReturnSchedule}
        @velair-open-preset=${(event: CustomEvent<string>) => { if (this._selectView("templates", undefined, "presets")) this._pendingPresetKey = event.detail; }}
        @profile-dirty-changed=${(event: CustomEvent<boolean>) => {
          // Compatibility for an already-rendered 1.5/early-1.6 Profile view.
          if (!this._usesScopedDirtyEvents || event.detail) this._activeViewDirty = Boolean(event.detail);
        }}
      ></velair-panel-card>`;
  }

  private _handleTabClick(destination: PanelDestination, legacy: boolean | undefined, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (legacy) this._selectView(destination.view, event);
    else this._navigate(destination, event);
  }

  private _selectView(view: VelairPanelView, source?: Event | HTMLElement, subsection?: PanelSubsection): boolean {
    if (!PANEL_VIEWS.includes(view)) return false;
    const destination = panelDestination(view, subsection ?? (view === this._activeView ? this._activeSubsection : undefined));
    return this._navigate(destination, source);
  }

  private _navigate(destination: PanelDestination, source?: Event | HTMLElement): boolean {
    if (!this._selectDestination(destination)) return false;
    this._closeQuickMenu();
    this._setCatalogOpen(false);
    this._writeLocation(destination);
    const shortcut = activePanelShortcut(panelShortcuts(this._navigation), destination);
    this._syncTabGroupActive(shortcut?.id ?? "", source);
    return true;
  }

  private _syncTabGroupActive(id: string, source?: Event | HTMLElement): void {
    const sourceElement =
      source instanceof Event ? (source.currentTarget as HTMLElement | null) : source;
    const tabGroup = (
      sourceElement?.matches("ha-tab-group")
        ? sourceElement
        : sourceElement?.closest("ha-tab-group")
    ) as (HTMLElement & { active?: string }) | null | undefined;

    if (!tabGroup) {
      return;
    }

    tabGroup.active = id;
    tabGroup.setAttribute("active", id);
    tabGroup.querySelectorAll("ha-tab-group-tab").forEach((tab, index) => {
      const isActive = tab.getAttribute("panel") === id;
      tab.toggleAttribute("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
      tab.setAttribute("tabindex", isActive || (!id && index === 0) ? "0" : "-1");
    });
  }

  private _connectNavigation(hass?: HomeAssistant): void {
    const connection = hass?.connection;
    const user = hass?.user?.id;
    if (connection === this._navigationConnection && user === this._navigationUser) return;
    this._navigationConnection?.removeEventListener?.("ready", this._navigationReady);
    this._navigationConnection?.removeEventListener?.("disconnected", this._navigationDisconnected);
    this._navigationGeneration++;
    this._navigationConnection = connection;
    this._navigationUser = user;
    this._navigation = undefined;
    this._navigationError = undefined;
    this._navigationSaving = false;
    this._queuedIntroAction = undefined;
    this._introOpen = false;
    this._closeQuickMenu();
    this._showPinHint = false;
    this._offeredPinHintVisit = undefined;
    connection?.addEventListener?.("ready", this._navigationReady);
    connection?.addEventListener?.("disconnected", this._navigationDisconnected);
    if (connection) void this._loadNavigation();
  }

  private async _loadNavigation(): Promise<void> {
    if (!this.hass?.connection || !this._navigationConnection || this._navigationSaving) return;
    const generation = this._navigationGeneration;
    this._navigationSaving = true;
    this._navigationError = undefined;
    try {
      const client = new VelairApiClient(this.hass);
      const preferences = await client.getPanelNavigation();
      if (generation !== this._navigationGeneration) return;
      if (!Array.isArray(preferences?.pinned_views) || !preferences.groups?.schedules || !preferences.groups?.templates) {
        this._navigationError = "navigationLoadError";
        return;
      }
      this._navigation = preferences;
      if (preferences.introduction === "pending") {
        const offered = await client.updatePanelNavigation({ operation: "introduction", action: "offer" });
        if (generation !== this._navigationGeneration) return;
        this._navigation = offered;
        if (offered.show_intro) this._introOpen = true;
      }
    } catch {
      if (generation === this._navigationGeneration) this._navigationError = "navigationLoadError";
    } finally {
      if (generation === this._navigationGeneration) {
        this._navigationSaving = false;
        this._flushIntroChoice();
      }
    }
  }

  private async _updateNavigation(update: PanelNavigationUpdate): Promise<void> {
    if (!this.hass?.connection || !this._navigation || this._navigationSaving) return;
    const previous = this._navigation;
    const generation = this._navigationGeneration;
    const visit = this._catalogVisit;
    this._navigationSaving = true;
    if (update.operation !== "offer_pin_hint") this._navigationError = undefined;
    try {
      const preferences = await new VelairApiClient(this.hass).updatePanelNavigation(update);
      if (generation !== this._navigationGeneration) return;
      this._navigation = preferences;
      if (update.operation === "offer_pin_hint") {
        this._showPinHint = this._catalogOpen && this._catalogVisit === visit && preferences.show_pin_hint === true;
      } else if (update.operation === "reset") {
        this._showNavigationSuccess(this._t("navigationBarReset"));
      } else if (update.operation === "pin" || update.operation === "set_group") {
        const key = update.operation === "pin" ? update.view : update.group;
        if (!movablePanelShortcuts(previous).some(shortcut => shortcut.key === key)) {
          const pinned = movablePanelShortcuts(preferences).find(shortcut => shortcut.key === key);
          if (pinned) void this._notifyPinnedTab(pinned, visit, generation);
        }
      }
    } catch {
      if (generation === this._navigationGeneration && update.operation !== "offer_pin_hint") {
        this._navigationError = "navigationSaveError";
      }
    } finally {
      if (generation === this._navigationGeneration) {
        this._navigationSaving = false;
        this._flushIntroChoice();
      }
    }
  }

  private async _offerPinHint(): Promise<void> {
    if (!this._catalogOpen || !this._mobileCatalog?.matches || this._introOpen || this._navigationSaving
      || !this._navigation || this._navigation.pin_hint_seen || this._offeredPinHintVisit === this._catalogVisit) return;
    this._offeredPinHintVisit = this._catalogVisit;
    await this._updateNavigation({ operation: "offer_pin_hint" });
  }

  private get _quickMenu(): VelairPanelQuickMenu | null {
    return this.renderRoot?.querySelector("velair-panel-quick-menu") ?? null;
  }

  private _openQuickMenu(): void {
    if (this._quickMenu?.show()) this._quickMenuOpen = true;
    else void this._openCatalog();
  }

  private _closeQuickMenu(): void {
    this._quickMenu?.close();
    this._quickMenuOpen = false;
  }

  private async _openCatalog(): Promise<void> {
    this._closeQuickMenu();
    if (!this._catalogOpen) this._writeLocation({ view: "more" });
    await this.updateComplete;
    if (this._catalogOpen && !this._introOpen) {
      await this.renderRoot.querySelector<HTMLElement & { focusEntry(): Promise<void> }>("velair-navigation-catalog")?.focusEntry();
    }
  }

  private async _readyPanelTabs(): Promise<HTMLElement | null> {
    await this.updateComplete;
    const group = this.renderRoot.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>("ha-tab-group.panel-tabs");
    await group?.updateComplete;
    return this.isConnected ? group : null;
  }

  private async _revealActiveTab(): Promise<void> {
    const group = await this._readyPanelTabs();
    if (!group) return;
    // Let Home Assistant assign its slotted tabs and the browser restore scroll on history traversal.
    if (window.requestAnimationFrame) await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
    if (!this.isConnected) return;
    const active = this._catalogOpen ? undefined : activePanelShortcut(panelShortcuts(this._navigation), this._destination());
    if (!active) {
      this._syncTabGroupActive("", group);
      return;
    }
    const measurement = measurePanelTab(group, active.id);
    if (!measurement?.offset) return;
    const { rail, offset } = measurement;
    rail.scrollTo?.({ left: rail.scrollLeft + offset, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  private async _notifyPinnedTab(shortcut: PanelShortcut, visit: number, generation: number): Promise<void> {
    const group = await this._readyPanelTabs();
    if (!group || !this._catalogOpen || this._catalogVisit !== visit || this._navigationGeneration !== generation) return;
    if (measurePanelTab(group, shortcut.id)?.offset) this._showNavigationSuccess(this._t("navigationShortcutPinned", { name: this._t(shortcut.label) }));
  }

  private _showNavigationSuccess(message: string): void {
    this.renderRoot.querySelector<VelairFloatingNotice>("velair-floating-notice")?.showSuccess(message);
  }

  private async _focusNavigation(): Promise<void> {
    await this.updateComplete;
    (this.renderRoot.querySelector<HTMLElement>(".panel-tabs ha-tab-group-tab[active]")
      ?? this.renderRoot.querySelector<HTMLElement>(".navigation-more"))?.focus({ preventScroll: true });
  }

  private async _finishIntroduction(outcome: IntroOutcome): Promise<void> {
    this._introOpen = false;
    if (outcome === "completed") void this._openCatalog();
    if (outcome !== "deferred") {
      this._queuedIntroAction = outcome === "completed" ? "complete" : "suppress";
      await this._flushIntroChoice();
    }
    if (!this._catalogOpen) {
      await this.updateComplete;
      (this.renderRoot.querySelector<HTMLElement>(".navigation-help")
        ?? this.renderRoot.querySelector<HTMLElement>(".navigation-more"))?.focus();
    }
  }

  private async _flushIntroChoice(): Promise<void> {
    if (!this._queuedIntroAction || this._navigationSaving) return;
    const action = this._queuedIntroAction;
    this._queuedIntroAction = undefined;
    await this._updateNavigation({ operation: "introduction", action });
  }

  private _toPanelView(value?: string | null): VelairPanelView | undefined {
    if (value === "profiles") return "modes";
    return this._isPanelView(value) ? value : undefined;
  }

  private _isPanelView(value?: string | null): value is VelairPanelView {
    return typeof value === "string" && PANEL_VIEWS.includes(value as VelairPanelView);
  }

  private _viewIcon(view: VelairPanelView): string {
    return panelTabIcon(view);
  }

  private _t(
    key: TranslationKey,
    replacements: Record<string, string | number> = {},
  ): string {
    return translate(this._language(), key, replacements);
  }

  private _language(): SupportedLanguage {
    return languageFromHass(this.hass);
  }

  static styles = css`
    ${typographyBase}
    ${cardSurfaceStyles}

    :host {
      display: block;
      min-height: 100%;
    }

    .panel {
      box-sizing: border-box;
      container-type: inline-size;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      min-height: 100%;
      width: 100%;
    }

    .panel.narrow {
      min-height: 100%;
    }

    .header {
      background: var(--app-header-background-color, var(--primary-background-color));
      border-bottom: 1px solid var(--divider-color);
      color: var(--app-header-text-color, var(--primary-text-color));
      box-sizing: border-box;
      min-height: 104px;
      max-width: 100%;
      min-width: 0;
      position: sticky;
      top: 0;
      width: 100%;
      z-index: 30;
    }

    .toolbar {
      align-items: center;
      box-sizing: border-box;
      display: flex;
      min-height: 56px;
      gap: 8px;
      padding: 0 16px;
    }

    ha-menu-button {
      flex: 0 0 auto;
    }

    .main-title {
      color: inherit;
      flex: 1 1 auto;
      font-size: ${fontSize.page};
      font-weight: ${fontWeight.semibold};
      letter-spacing: 0;
      line-height: 56px;
      margin-inline-start: 16px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    ${panelTabBarStyles}
    ${panelMenuAccessStyles}

    .toolbar .navigation-more {
      max-inline-size: 45%;
    }

    .navigation-help {
      align-items: center;
      background: color-mix(in srgb, var(--primary-color) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--primary-color) 35%, var(--divider-color));
      border-radius: 8px;
      box-sizing: border-box;
      color: inherit;
      cursor: pointer;
      display: inline-flex;
      flex: 0 1 auto;
      font: inherit;
      font-weight: ${fontWeight.semibold};
      gap: 6px;
      line-height: 1.2;
      min-height: 44px;
      min-width: 0;
      overflow-wrap: anywhere;
      padding: 4px 10px;
      text-align: start;
    }

    .navigation-help ha-icon {
      color: var(--primary-color);
      flex: none;
      --mdc-icon-size: 18px;
    }

    .navigation-help:hover {
      background: color-mix(in srgb, var(--primary-color) 18%, transparent);
    }

    .navigation-help:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }

    .navigation-notice {
      margin: 0 16px 16px;
      color: var(--error-color, var(--secondary-text-color));
    }

    .panel-content[hidden] {
      display: none;
    }

    .panel-content {
      box-sizing: border-box;
      margin: 0 auto;
      max-width: 1120px;
      min-width: 0;
      padding: 16px 24px 24px;
      width: 100%;
    }

    .return-to-planning {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      margin-bottom: 8px;
      scroll-margin-top: calc(112px + var(--velair-header-extra-height, 0px));
      border: 0;
      background: none;
      color: color-mix(in srgb, var(--primary-color) 70%, var(--primary-text-color));
      font: inherit;
      font-weight: ${fontWeight.semibold};
      cursor: pointer;
    }

    velair-panel-card {
      --velair-panel-content-scroll-margin: calc(112px + var(--velair-header-extra-height, 0px));
      --velair-operation-sticky-top: var(--velair-panel-content-scroll-margin);
      display: block;
    }

    .panel-empty {
      align-items: center;
      display: grid;
      gap: 16px;
      grid-template-columns: auto minmax(0, 1fr);
      padding: 20px;
    }

    .panel-empty ha-icon {
      color: var(--primary-color);
      height: 28px;
      width: 28px;
    }

    .panel-empty h2 {
      color: var(--primary-text-color);
      font-size: ${fontSize.heading};
      font-weight: ${fontWeight.semibold};
      letter-spacing: 0;
      margin: 0;
    }

    @media (max-width: 870px) {
      .header {
        min-height: 104px;
      }

      .panel-content {
        padding-top: 16px;
      }
    }

    @media (max-width: 640px) {
      .header {
        min-height: 104px;
      }

      .panel-content {
        padding: 8px 8px 16px;
      }
    }

    @media (max-width: 480px) {
      .header {
        --velair-tab-inset: 8px;
        --velair-tab-inline-padding: 12px;
      }

      .toolbar { padding-inline: 12px; }
      .main-title { margin-inline-start: 0; }
      .toolbar .navigation-more { padding-inline: 8px; }
    }

    @container (max-width: 350px) {
      .header:has(.navigation-help),
      .header:has(.navigation-help) ~ .panel-content { --velair-header-extra-height: 48px; }

      .toolbar:has(.navigation-help) {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) max-content;
        grid-template-rows: 56px minmax(44px, auto);
        row-gap: 0;
        min-height: calc(56px + var(--velair-header-extra-height));
        padding-block-end: 4px;
      }

      .toolbar .navigation-help {
        grid-area: 2 / 2 / 3 / -1;
        justify-self: end;
      }

      .toolbar:has(.navigation-help) .navigation-more {
        grid-area: 1 / 3;
        max-inline-size: 140px;
      }
    }
  `;
}
