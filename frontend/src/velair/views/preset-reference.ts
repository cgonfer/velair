import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import type { TranslationKey } from "../translations";
import { renderInlineHelp } from "./inline-help";

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
export type PresetIdentity = { preset_key?: string; preset_name?: string };
const nameSegmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined;
let referenceId = 0;

function compactName(name: string): string {
  const characters = nameSegmenter ? Array.from(nameSegmenter.segment(name), part => part.segment) : Array.from(name);
  return characters.length > 24 ? `${characters.slice(0, 23).join("").trimEnd()}…` : name;
}

/** Identity comes from the goal's backend provenance, never a temperature lookup. */
export function renderPresetReference(
  t: Translate,
  identity: unknown,
  options: { variant?: "inline" | "detail"; nominal?: string } = {},
) {
  if (!identity || typeof identity !== "object") return nothing;
  const { preset_key: key, preset_name: name } = identity as PresetIdentity;
  if (typeof key !== "string" || !key.trim() || typeof name !== "string" || !name.trim()) return nothing;
  const variant = options.variant ?? "inline";
  const label = t("presetReferenceName", { name });
  return html`<span class=${`preset-reference preset-reference-${variant}${variant === "inline" ? " preset-reference-icon" : ""}`}>
    ${keyed(`${key}\u0000${name}`, renderInlineHelp(`preset-reference-${++referenceId}`, label, options.nominal ? [label, options.nominal] : label, {
      content: html`<span class="preset-reference-identity"><ha-icon icon="mdi:thermometer-lines" aria-hidden="true"></ha-icon>${variant === "detail" ? html`<span class="preset-reference-name">${compactName(name)}</span>` : nothing}</span>`,
    }))}
    ${variant === "detail" ? html`<code class="preset-reference-key">${key}</code>` : nothing}
  </span>`;
}

/** Present nonthermal goals with their action rather than a retained device temperature. */
export function presetActionLabel(t: Translate, action?: string, hvacMode?: string | null, modeLabel?: (mode: string) => string): string | undefined {
  if (action === "turn_off") return t("off");
  if (action === "set_climate_options") return t("climateOptionsOnly");
  if (action === "set_hvac_mode") return hvacMode ? modeLabel?.(hvacMode) ?? hvacMode : t("mode");
  return undefined;
}
