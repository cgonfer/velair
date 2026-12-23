import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { panelShortcuts, type PanelNavigationPreferences } from "../domain/panel-navigation";
import { translate } from "../i18n";
import { scheduleSourceStyles } from "../styles/schedule-source-styles";
import type { SupportedLanguage, TranslationKey } from "../translations";
import { isDialogBackdropEvent, observePanelDialogAlignment, showPanelModal } from "./panel-dialog-alignment";
import { panelMenuAccessStyles, panelTabBarStyles, renderPanelMenuAccess, renderPanelTabBar } from "./panel-tab-bar";
import { renderTemplateLibrarySelector } from "./template-library-selector";
import "./navigation-catalog";

export type NavigationIntroductionOutcome = "deferred" | "completed" | "suppressed";
const DISMISS_EVENT = "velair-navigation-introduction-dismissed";
const EXAMPLE_PREFERENCES: PanelNavigationPreferences = {
  pinned_views: [],
  groups: {
    schedules: { mode: "first", default_subsection: "default" },
    templates: { mode: "none", default_subsection: "templates" },
  },
  introduction: "ineligible",
  show_intro: false,
};
const UPGRADED_BAR: PanelNavigationPreferences = { ...EXAMPLE_PREFERENCES, pinned_views: ["sensors"] };
const PINNED_COMFORT: PanelNavigationPreferences = { ...EXAMPLE_PREFERENCES, pinned_views: ["comfort"] };
const GROUPED_TEMPLATES: PanelNavigationPreferences = {
  ...EXAMPLE_PREFERENCES,
  groups: {
    schedules: { mode: "none", default_subsection: "default" },
    templates: { mode: "both", default_subsection: "templates" },
  },
};
const PREFERRED_PRESETS: PanelNavigationPreferences = {
  ...GROUPED_TEMPLATES,
  groups: { ...GROUPED_TEMPLATES.groups, templates: { mode: "both", default_subsection: "presets" } },
};
const INTRO_STEPS = [
  ["navigationIntroBarTitle", "navigationIntroBarDescription"],
  ["navigationIntroMoreTitle", "navigationIntroEditMenuDescription"],
  ["navigationIntroDefaultTitle", "navigationIntroDefaultDescription"],
] as const satisfies readonly (readonly [TranslationKey, TranslationKey])[];
const SCENE_DURATIONS = [5300, 5750, 6050] as const;

export class VelairNavigationIntroduction extends LitElement {
  @property({ attribute: false }) public language: SupportedLanguage = "en";
  @state() private _step = 0;
  @state() private _phase = 0;
  @state() private _reducedMotion = false;
  @state() private _paused = false;
  @state() private _cycle = 0;
  private readonly _timers: number[] = [];
  private _motionQuery?: MediaQueryList;
  private _alignmentCleanup?: () => void;
  private _highlight?: Animation;
  private _backdropPressed = false;
  private _finished = false;
  private readonly _handleMotion = (event: MediaQueryListEvent) => { this._reducedMotion = event.matches; };

  public connectedCallback(): void {
    super.connectedCallback();
    this._motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    this._reducedMotion = this._motionQuery?.matches ?? false;
    this._motionQuery?.addEventListener("change", this._handleMotion);
  }

  public disconnectedCallback(): void {
    this._motionQuery?.removeEventListener("change", this._handleMotion);
    this._stopScene();
    this._alignmentCleanup?.();
    this._alignmentCleanup = undefined;
    super.disconnectedCallback();
  }

  protected firstUpdated(): void {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>("dialog")!;
    if (!showPanelModal(dialog)) {
      this._dismiss("deferred");
      return;
    }
    this._alignmentCleanup = observePanelDialogAlignment(dialog, this, "navigation-intro");
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has("_step") || changed.has("_reducedMotion")) this._playScene();
  }

  private _t(key: TranslationKey, replacements?: Record<string, string | number>): string {
    return translate(this.language, key, replacements);
  }

  private _stopScene(): void {
    this._timers.splice(0).forEach(timer => window.clearTimeout(timer));
    this._highlight?.cancel();
    this._highlight = undefined;
    this.renderRoot?.querySelector(".scene")?.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
  }

  private _at(delay: number, action: () => void): void {
    this._timers.push(window.setTimeout(action, delay));
  }

  private _playScene(): void {
    this._stopScene();
    this._phase = 0;
    this._scrollTabs(false);
    if (this._reducedMotion || this._finished) return;
    this._cycle++;
    if (this._paused) return;

    if (this._step === 0) {
      this._at(900, () => this._scrollTabs(true));
      this._at(2050, () => {
        const remaining = new Set(panelShortcuts(UPGRADED_BAR).map(tab => tab.id));
        this.renderRoot.querySelectorAll<HTMLElement>(".scene ha-tab-group-tab").forEach(tab => {
          if (!remaining.has(tab.getAttribute("panel") ?? "")) {
            tab.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: "forwards" });
          }
        });
      });
      this._at(2400, () => { this._phase = 1; this._scrollTabs(false); });
    } else if (this._step === 1) {
      this._at(650, () => this._press(this.renderRoot.querySelector(".scene .navigation-more")));
      this._at(1100, () => { this._phase = 1; });
      this._at(1500, () => this._press(this.renderRoot.querySelector(".scene-edit-menu")));
      this._at(1950, () => { this._phase = 2; });
      this._at(2300, () => this._press(this._catalogControl('[data-pin-view="comfort"]')));
      this._at(2750, () => { this._phase = 3; });
      this._at(2900, () => this._scrollTabs(true));
    } else {
      this._at(380, () => this._scrollTabs(true));
      this._at(950, () => this._press(this._catalogControl('[data-default-section="templates"]')));
      this._at(1400, () => { this._phase = 1; });
      this._at(2600, () => this._press(this.renderRoot.querySelector('.scene ha-tab-group-tab[panel="templates"]')));
      this._at(3050, () => { this._phase = 2; });
    }
    this._at(SCENE_DURATIONS[this._step], () => this._playScene());
  }

  private _scrollTabs(toEnd: boolean): void {
    const root = this.renderRoot.querySelector(".scene ha-tab-group")?.shadowRoot;
    const rail = root?.querySelector<HTMLElement>('[part~="tabs"]');
    if (!rail) return;
    const direction = getComputedStyle(rail).direction === "rtl" ? -1 : 1;
    rail.scrollTo?.({ left: toEnd ? direction * rail.scrollWidth : 0, behavior: toEnd ? "smooth" : "instant" });
  }

  private _catalogControl(selector: string): HTMLElement | null | undefined {
    return this.renderRoot.querySelector(".scene velair-navigation-catalog")?.shadowRoot?.querySelector<HTMLElement>(selector);
  }

  private _press(control?: Element | null): void {
    this._highlight?.cancel();
    this._highlight = control?.animate?.([
      { transform: "none" },
      { transform: "scale(.94)", boxShadow: "inset 0 0 0 2px var(--primary-color)" },
      { transform: "none" },
    ], { duration: 440, easing: "ease-in-out" });
  }

  private _togglePlayback(): void {
    this._paused = !this._paused;
    if (this._paused) this._stopScene();
    else this._playScene();
  }

  private async _advance(direction: -1 | 1): Promise<void> {
    if (direction === 1 && this._step === INTRO_STEPS.length - 1) {
      this._dismiss("completed");
      return;
    }
    this._phase = 0;
    this._step += direction;
    await this.updateComplete;
    this.renderRoot.querySelector(".tour-body")?.scrollTo?.(0, 0);
    this.renderRoot.querySelector<HTMLButtonElement>(".next")?.focus({ preventScroll: true });
  }

  private _dismiss(outcome: NavigationIntroductionOutcome): void {
    if (this._finished) return;
    this._finished = true;
    this._stopScene();
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>("dialog");
    if (dialog?.open) dialog.close();
    this.dispatchEvent(new CustomEvent<NavigationIntroductionOutcome>(DISMISS_EVENT, { detail: outcome, bubbles: true, composed: true }));
  }

  private _skip(): void {
    const optOut = this.renderRoot.querySelector<HTMLInputElement>(".opt-out input");
    this._dismiss(optOut?.checked ? "suppressed" : "deferred");
  }

  private _bar(preferences?: PanelNavigationPreferences, active = "overview", moreOpen = false) {
    return html`<div class="scene-header">
      <div class="scene-toolbar">
        <span>Velair</span>
        ${preferences ? renderPanelMenuAccess({
          label: this._t("more"),
          open: moreOpen,
        }) : nothing}
      </div>
      ${renderPanelTabBar({ shortcuts: panelShortcuts(preferences), active, t: key => this._t(key) })}
    </div>`;
  }

  private _comparisonFrame(updated: boolean) {
    return html`<div class="comparison-frame">
      <div class="scene-caption" ?data-current=${updated}>${this._t(updated ? "navigationIntroAfter" : "navigationIntroBefore")}</div>
      ${updated ? this._bar(UPGRADED_BAR) : this._bar()}
    </div>`;
  }

  private _barScene() {
    return html`
      ${this._reducedMotion ? this._comparisonFrame(false) : nothing}
      ${this._comparisonFrame(this._reducedMotion || this._phase === 1)}
    `;
  }

  private _pinScene() {
    const showQuickMenu = !this._reducedMotion && this._phase === 1;
    const showDirectory = this._reducedMotion || this._phase >= 2;
    const preferences = this._reducedMotion || this._phase === 3 ? PINNED_COMFORT : EXAMPLE_PREFERENCES;
    return html`
      ${this._bar(preferences, showDirectory ? "" : "overview", showQuickMenu)}
      ${showQuickMenu ? html`<div class="scene-quick-menu">
        <strong>${this._t("navigationQuickAccess")}</strong>
        <span>${this._t("comfort")}</span>
        <button type="button" class="scene-edit-menu">${this._t("navigationCustomizeMenu")}</button>
      </div>` : html`<div class="scene-content" ?data-concealed=${!showDirectory}>
        <velair-navigation-catalog .language=${this.language} .preferences=${preferences} .previewView=${"comfort"}></velair-navigation-catalog>
      </div>`}
    `;
  }

  private _defaultScene() {
    const preferences = this._reducedMotion || this._phase >= 1 ? PREFERRED_PRESETS : GROUPED_TEMPLATES;
    const opened = this._reducedMotion || this._phase === 2;
    return html`
      ${this._bar(preferences, opened ? "templates" : "")}
      <div class="scene-content scene-destination" ?data-static=${this._reducedMotion}>
        <velair-navigation-catalog .language=${this.language} .preferences=${preferences} .previewView=${"templates"}
          ?data-concealed=${opened && !this._reducedMotion}></velair-navigation-catalog>
        <div ?data-concealed=${!opened}>
          ${renderTemplateLibrarySelector({ source: "presets", t: key => this._t(key) })}
        </div>
      </div>
    `;
  }

  protected render() {
    const [title, description] = INTRO_STEPS[this._step];
    return html`
      <dialog aria-labelledby="navigation-introduction-title"
        @cancel=${(event: Event) => { event.preventDefault(); this._dismiss("deferred"); }}
        @pointerdown=${(event: PointerEvent) => { this._backdropPressed = isDialogBackdropEvent(event); }}
        @click=${(event: MouseEvent) => {
          if (this._backdropPressed && isDialogBackdropEvent(event)) this._dismiss("deferred");
          this._backdropPressed = false;
        }}>
        <header>
          <h2 id="navigation-introduction-title">${this._t("navigationIntroTitle")}</h2>
          <button type="button" class="close" aria-label=${this._t("close")} @click=${() => this._dismiss("deferred")}>
            <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
          </button>
        </header>
        <div class="tour-body">
          <section aria-live="polite">
            <h3 id="navigation-intro-step-title">${this._t(title)}</h3>
            <p>${this._t(description, { more: this._t("more"), edit: this._t("navigationCustomizeMenu") })}</p>
            <figure class="scene-player" aria-labelledby="navigation-intro-step-title">
              <div id="navigation-intro-scene" class="scene" ?data-comparison=${this._step === 0} aria-hidden="true" inert>
                ${this._step === 0 ? this._barScene() : this._step === 1 ? this._pinScene() : this._defaultScene()}
              </div>
              ${this._reducedMotion ? nothing : html`
                <div class="player-controls">
                  <button type="button" class="animation-toggle" aria-label=${this._t(this._paused ? "resume" : "pause")}
                    aria-controls="navigation-intro-scene" title=${this._t(this._paused ? "resume" : "pause")} @click=${this._togglePlayback}>
                    <ha-icon icon=${this._paused ? "mdi:play" : "mdi:pause"} aria-hidden="true"></ha-icon>
                  </button>
                  <div class="playback-track" aria-hidden="true">
                    ${keyed(this._cycle, html`<span ?data-paused=${this._paused} style=${`--scene-duration: ${SCENE_DURATIONS[this._step]}ms`}></span>`)}
                  </div>
                </div>`}
            </figure>
          </section>
          <section class="reason">
            <h3>${this._t("navigationIntroWhy")}</h3>
            <p>${this._t("navigationIntroReason")}</p>
            <a href="https://github.com/cgonfer/velair/discussions" target="_blank" rel="noopener noreferrer">
              ${this._t("navigationIntroFeedback")} <ha-icon icon="mdi:open-in-new" aria-hidden="true"></ha-icon>
            </a>
          </section>
        </div>
        <footer>
          <div class="skip-group">
            <button type="button" class="skip" @click=${this._skip}>${this._t("navigationIntroSkip")}</button>
            <label class="opt-out"><input type="checkbox"> ${this._t("navigationIntroOptOut")}</label>
          </div>
          <span class="progress" aria-live="polite">${this._t("navigationIntroProgress", { step: this._step + 1, total: INTRO_STEPS.length })}</span>
          <div class="step-actions">
            ${this._step ? html`<button type="button" @click=${() => void this._advance(-1)}>${this._t("navigationIntroBack")}</button>` : nothing}
            <button type="button" class="next" autofocus @click=${() => void this._advance(1)}>
              ${this._t(this._step === INTRO_STEPS.length - 1 ? "navigationIntroReview" : "navigationIntroNext")}
            </button>
          </div>
        </footer>
      </dialog>
    `;
  }

  static styles = css`
    ${typographyBase}
    ${panelTabBarStyles}
    ${panelMenuAccessStyles}
    ${scheduleSourceStyles}

    dialog {
      display: none;
      position: fixed;
      left: var(--navigation-intro-center, 50%);
      right: auto;
      margin-inline: 0;
      transform: translateX(-50%);
      width: min(640px, calc(100vw - 24px), var(--navigation-intro-container-width, 640px));
      max-height: calc(100dvh - 24px);
      box-sizing: border-box;
      padding: clamp(10px, 3vw, 18px);
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      color: var(--primary-text-color);
      background: var(--card-background-color, var(--primary-background-color));
      box-shadow: var(--ha-card-box-shadow, 0 16px 48px rgb(0 0 0 / 28%));
      overflow: hidden;
      container-type: inline-size;
    }
    dialog[open] { display: flex; flex-direction: column; gap: 12px; }
    dialog::backdrop { background: rgb(0 0 0 / 50%); }
    header { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
    header, footer { flex: none; }
    h2 { font-size: ${fontSize.dialog}; font-weight: ${fontWeight.semibold}; line-height: 1.3; }
    h3 { font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; }
    h2, h3, p { margin: 0; }
    header h2 { padding-block-start: 6px; }
    p { color: var(--secondary-text-color); }
    .tour-body { display: grid; align-content: start; gap: 12px; min-height: 0; overflow: auto; overscroll-behavior: contain; }
    section { display: grid; gap: 6px; min-width: 0; }
    .reason { padding-block-start: 10px; border-block-start: 1px solid var(--divider-color); }
    .reason a { display: inline-flex; gap: 4px; align-items: center; justify-self: start; color: var(--primary-color); }
    ha-icon { --mdc-icon-size: 18px; }
    header button, footer button, .animation-toggle {
      box-sizing: border-box;
      min-height: 44px;
      padding: 5px 10px;
      border: 1px solid var(--divider-color);
      border-radius: 7px;
      color: var(--primary-text-color);
      background: transparent;
      font: inherit;
      font-weight: ${fontWeight.medium};
      cursor: pointer;
    }
    header button:hover, footer button:hover, .animation-toggle:hover { background: var(--secondary-background-color, var(--primary-background-color)); }
    .close { display: grid; place-items: center; flex: none; width: 44px; padding: 0; border-color: transparent; }
    .next { border-color: var(--primary-color); background: var(--primary-color); color: var(--text-primary-color); }
    .next:hover { background: color-mix(in srgb, var(--primary-color) 85%, var(--primary-background-color)); }
    .skip { border-color: transparent; }
    footer, .step-actions, .skip-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .step-actions { margin-inline-start: auto; justify-content: flex-end; }
    .skip-group { padding-inline-end: 6px; border-radius: 7px; background: var(--secondary-background-color, var(--primary-background-color)); }
    .opt-out { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; font-size: ${fontSize.secondary}; cursor: pointer; }
    .opt-out input { accent-color: var(--primary-color); }
    .progress { color: var(--secondary-text-color); font-size: ${fontSize.secondary}; }
    .scene-player {
      margin: 4px 0 0;
      min-width: 0;
      overflow: hidden;
      border: 1px solid var(--divider-color);
      border-radius: 10px;
      background: var(--primary-background-color);
    }
    .scene { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; overflow: hidden; }
    .scene[data-comparison] {
      box-sizing: border-box;
      min-block-size: clamp(94px, 16dvh, 132px);
      align-content: center;
      padding: 10px 8px;
      background: var(--secondary-background-color, var(--primary-background-color));
    }
    .comparison-frame { min-width: 0; overflow: hidden; border-radius: 6px; background: var(--primary-background-color); }
    .scene-caption {
      display: block;
      padding: 7px 10px;
      border-inline-start: 4px solid var(--secondary-text-color);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      font-size: ${fontSize.heading};
      font-weight: ${fontWeight.semibold};
      line-height: 1.25;
    }
    .scene-caption[data-current] {
      border-inline-start-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 20%, var(--primary-background-color));
    }
    .player-controls {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      padding: 2px 10px 2px 2px;
      border-block-start: 1px solid var(--divider-color);
      background: var(--secondary-background-color, var(--primary-background-color));
    }
    .animation-toggle { display: grid; place-items: center; width: 44px; padding: 0; border-color: transparent; }
    .animation-toggle:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
    .playback-track { overflow: hidden; border-radius: 4px; background: var(--divider-color); }
    .playback-track span {
      display: block;
      block-size: 4px;
      border-radius: inherit;
      background: var(--primary-color);
      transform-origin: left center;
      animation: scene-playback var(--scene-duration) linear both;
    }
    .playback-track span:dir(rtl) { transform-origin: right center; }
    .playback-track span[data-paused] { animation-play-state: paused; }
    @keyframes scene-playback { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    @media (prefers-reduced-motion: reduce) { .playback-track span { animation: none; } }
    .scene-header {
      min-width: 0;
      background: var(--app-header-background-color, var(--primary-background-color));
      border-block-end: 1px solid var(--divider-color);
      color: var(--app-header-text-color, var(--primary-text-color));
    }
    .scene-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      box-sizing: border-box;
      min-height: 56px;
      padding: 4px 12px;
    }
    .scene-toolbar > span { font-size: ${fontSize.page}; font-weight: ${fontWeight.semibold}; }
    .scene-toolbar .navigation-more { max-inline-size: 70%; }
    .scene-quick-menu {
      display: grid; gap: 8px; margin: 8px; padding: 8px 12px;
      border: 1px solid var(--divider-color); border-radius: 8px;
    }
    .scene-edit-menu { justify-self: end; }
    .scene-content { min-width: 0; padding: 8px; }
    .scene-content .schedule-source-selector { margin: 0; }
    .scene-destination { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
    .scene-destination:not([data-static]) > * { grid-area: 1 / 1; align-self: start; }
    [data-concealed] { visibility: hidden; }
    @container (max-width: 430px) {
      footer { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr); }
      .skip-group { grid-column: 1 / -1; }
      header button, footer button { padding-inline: 8px; }
      .scene { --velair-tab-inset: 0px; --velair-tab-inline-padding: .85em; }
    }
  `;
}

if (!customElements.get("velair-navigation-introduction")) {
  customElements.define("velair-navigation-introduction", VelairNavigationIntroduction);
}
