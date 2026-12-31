import { html, type TemplateResult } from "lit";
import type { TranslationKey } from "../translations";

type LibrarySource = "templates" | "presets";

const OPTIONS = [
  { source: "templates", title: "templates", description: "templatesPanelIntro", icon: "mdi:content-copy" },
  { source: "presets", title: "blockPresets", description: "presetLibraryHelp", icon: "mdi:thermometer-lines" },
] as const;

export function renderTemplateLibrarySelector(options: {
  source: LibrarySource;
  t: (key: TranslationKey) => string;
  disabled?: boolean;
  select?: (source: LibrarySource) => void;
  help?: (source: LibrarySource) => TemplateResult;
}) {
  const { source, t, disabled, select, help } = options;
  return html`<div class="schedule-source-selector" role="group" aria-label=${t("templates")}>
    ${OPTIONS.map(option => {
      const active = source === option.source;
      return html`<div class=${active ? "schedule-source-option active" : "schedule-source-option"}>
        <button class=${active ? "active" : ""} type="button" ?disabled=${disabled}
          @click=${select && (() => select(option.source))}>
          <ha-icon icon=${option.icon}></ha-icon><span><strong>${t(option.title)}</strong><small>${t(option.description)}</small></span>
        </button>
        ${help?.(option.source)}
      </div>`;
    })}
  </div>`;
}
