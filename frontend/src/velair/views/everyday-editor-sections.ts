import { html, type TemplateResult } from "lit";
import { everydayClimateConfiguredActions } from "../domain/climate-card-actions";
import { everydayControlLevel, everydayTemperatureButtons, everydayThermostatLayout } from "../domain/everyday-climate";
import { everydayInformationRows, informationItemEnabled } from "../domain/everyday-information";
import type { TranslationKey } from "../translations";
import type { VelairCardConfig } from "../types";

type Translate = (key: TranslationKey, values?: Record<string, number>) => string;

export function everydayEditorSummaries(config: VelairCardConfig, thermostats: number, t: Translate) {
  const count = (n: number, one: TranslationKey, many: TranslationKey) => n === 1 ? t(one) : t(many, { count: n });
  const join = (...labels: (string | false)[]) => labels.filter(Boolean).join(" · ");
  const buttons = everydayTemperatureButtons(config);
  const level = everydayControlLevel(config);
  const behavior = t(buttons === "quick-boost" ? "everydayQuickBoost" : buttons === "boost" ? "boost" : "everydayTemperatureButtonsPolicy");
  const actions = everydayClimateConfiguredActions(config).filter(action => action.type === "script" || action.enabled !== false);
  const rows = everydayInformationRows(config).map(row => row.filter(item => informationItemEnabled(config, item)));
  const items = rows.flat().length;
  return {
    thermostats: join(count(thermostats, "everydayOneThermostat", "everydayThermostatCount"),
      thermostats > 1 && t(everydayThermostatLayout(config) === "scroll" ? "everydayThermostatLayoutScroll" : "everydayListWrapped")),
    controls: level === "view" ? t("everydayViewOnly")
      : level === "temperature" ? join(t("everydayTemperatureOnly"), behavior)
      : join(level === "show" && t("everydayLegacyControl"), behavior, count(actions.length, "everydayOneAction", "everydayActionCount")),
    information: join(count(items, "everydayOneItem", "everydayItemCount"),
      items > 0 && count(rows.filter(row => row.length).length, "everydayOneRow", "everydayRowCount")),
    timeline: join(config.everyday_show_timeline !== false && t("timeline"),
      config.everyday_show_next_event !== false && t("nextEvent")) || t("everydayModeDisplayHidden"),
    appearance: join(t(config.everyday_animate_background ? "everydayAnimatedBackground" : "everydayStaticBackground"),
      config.everyday_logo_opens_panel === true && t("everydayLogoShortcut")),
  };
}

function openSection(event: Event) {
  const heading = event.currentTarget as HTMLElement;
  const section = heading.parentElement as HTMLDetailsElement;
  if (section.open) return;
  // Close only a sibling. Advanced controls retain their own disclosure state.
  const previous = section.parentElement?.querySelector<HTMLDetailsElement>("[data-everyday-section][open]");
  if (previous) previous.open = false;
  // Collapsing a long section above the selected heading can move it off screen.
  heading.ownerDocument.defaultView?.requestAnimationFrame?.(() => {
    if (section.isConnected && section.open) heading.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  });
}

export function everydaySection(
  section: keyof ReturnType<typeof everydayEditorSummaries>, title: string, summary: string, body: TemplateResult, initiallyOpen = false,
) {
  return html`<details class="climate-card-option-group" data-everyday-section=${section} ?open=${initiallyOpen}>
    <summary @click=${openSection}>
      <span class="everyday-heading"><span class="section-label">${title}</span><small>${summary}</small></span>
      <ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
    </summary>
    <div class="climate-card-option-content">${body}</div>
  </details>`;
}

export function everydayGroup(group: string, title: string, body: TemplateResult) {
  const id = `everyday-${group}-heading`;
  return html`<section class="everyday-group" data-everyday-group=${group} aria-labelledby=${id}>
    <span id=${id} class="section-label">${title}</span>
    ${body}
  </section>`;
}

export function everydayAdvanced(title: string, body: TemplateResult) {
  return html`<details class="climate-card-option-group everyday-advanced">
    <summary><span class="section-label">${title}</span><ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon></summary>
    <div class="climate-card-option-content">${body}</div>
  </details>`;
}
