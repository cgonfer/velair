import { css } from "lit";
import { baseStyles } from "./base-styles";
import { comfortStyles } from "./comfort-styles";
import { climateCardStyles } from "./climate-card-styles";
import { diagnosticsStyles } from "./diagnostics-styles";
import { inlineHelpStyles } from "./inline-help-styles";
import { loadingStyles } from "./loading-styles";
import { noticeStyles } from "./notice-styles";
import { operationStatusStyles } from "./operation-status-styles";
import { overviewStyles } from "./overview-styles";
import { portabilityStyles } from "./portability-styles";
import { preconditioningStyles } from "./preconditioning-styles";
import { sensorsStyles } from "./sensors-styles";
import { settingsStyles } from "./settings-styles";
import { templateStyles } from "./template-styles";
import { timelineStyles } from "./timeline-styles";
import { responsiveStyles } from "./responsive-styles";
import { resourceUsageStyles } from "./resource-usage-styles";
import { linkedHoursStyles } from "./linked-hours-styles";
import { documentationStyles } from "./documentation-styles";
import { plannedReturnPreparationStatusStyles } from "../views/planned-return-preparation-status";
import { libraryOrderStyles } from "./library-order-styles";

export const cardStyles = [baseStyles, climateCardStyles, comfortStyles, diagnosticsStyles, inlineHelpStyles, loadingStyles, noticeStyles, operationStatusStyles, overviewStyles, portabilityStyles, preconditioningStyles, sensorsStyles, settingsStyles, templateStyles, timelineStyles, linkedHoursStyles, resourceUsageStyles, documentationStyles, plannedReturnPreparationStatusStyles, css`
    .temperature-migration-banner {
      align-items: start;
      background: color-mix(in srgb, var(--warning-color, #c99500) 12%, var(--card-background-color));
      border: 1px solid var(--warning-color, #c99500);
      border-radius: 8px;
      color: var(--primary-text-color);
      display: grid;
      gap: 10px;
      grid-template-columns: auto minmax(0, 1fr);
      margin-bottom: 12px;
      padding: 12px;
    }

    .temperature-migration-banner ha-icon {
      color: var(--warning-color, #c99500);
    }

    .temperature-migration-banner strong,
    .temperature-migration-banner span {
      display: block;
    }

    .temperature-migration-banner span {
      color: var(--secondary-text-color);
      font-size: 12px;
      margin-top: 3px;
    }

    .summary {
      display: grid;
      gap: 8px;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      margin: 0 0 16px;
    }

    .summary > div,
    .next,
    .editor {
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      padding: 12px;
    }

    .summary > div {
      min-width: 0;
      overflow: hidden;
      position: relative;
    }

    .summary > .summary-status {
      overflow: visible;
      z-index: 3;
    }

    .summary-status.paused {
      padding-bottom: 20px;
    }

    .summary-status-header {
      align-items: start;
      display: grid;
      gap: 8px;
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .summary-events {
      overflow: visible;
    }

    .summary strong,
    .summary span,
    label span {
      display: block;
    }

    .next,
    .schedule,
    .zones {
      margin-top: 14px;
    }

    .schedule-zone-picker {
      display: grid;
      gap: 8px;
      margin-top: 0;
    }

    .schedule-source-selector {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-bottom: 16px;
    }

    .schedule-source-selector > button,
    .schedule-source-option > button {
      align-items: center;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 10px;
      color: var(--primary-text-color);
      cursor: pointer;
      display: grid;
      gap: 10px;
      grid-template-columns: 24px minmax(0, 1fr);
      min-width: 0;
      padding: 12px;
      text-align: left;
    }

    .schedule-source-selector > button.active {
      background: color-mix(in srgb, var(--primary-color) 10%, var(--card-background-color));
      border-color: var(--primary-color);
    }

    .schedule-source-option {
      align-items: center;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 10px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 44px;
      min-width: 0;
      padding-right: 4px;
    }

    .schedule-source-option.active {
      background: color-mix(in srgb, var(--primary-color) 10%, var(--card-background-color));
      border-color: var(--primary-color);
    }

    .schedule-source-option > button {
      background: transparent;
      border: 0;
      height: 100%;
    }

    .schedule-source-option > button:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -3px;
    }

    .schedule-source-selector > button > ha-icon,
    .schedule-source-option > button > ha-icon {
      color: var(--primary-color);
    }

    .schedule-source-selector > button > span,
    .schedule-source-option > button > span {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .schedule-source-selector > button small,
    .schedule-source-option > button small {
      color: var(--secondary-text-color);
      font-size: 12px;
      line-height: 1.35;
    }

    @media (max-width: 600px) {
      .schedule-source-selector {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .schedule-zone-picker .zones {
      margin-top: 0;
    }

    .schedule-zone-heading,
    .schedule-editor-heading,
    .schedule-step-heading {
      align-items: center;
      display: flex;
      gap: 12px;
      justify-content: space-between;
      min-width: 0;
    }

    .schedule-zone-heading > div,
    .schedule-editor-heading > div:first-child {
      min-width: 0;
    }

    .schedule-zone-heading strong,
    .schedule-editor-heading h2,
    .schedule-editor-entity {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .schedule-editor-heading {
      margin-top: 16px;
    }

    .schedule-step-heading {
      margin-top: 14px;
    }

    .schedule-step-heading strong,
    .schedule-editor-heading strong {
      font-size: 14px;
      font-weight: 600;
      min-width: 0;
    }

    .schedule-editor-entity {
      color: var(--secondary-text-color);
      display: block;
      font-size: 12px;
      margin-top: 2px;
    }

    .schedule-editor-badges {
      align-items: center;
      display: flex;
      flex: 0 0 auto;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: flex-end;
    }

    .schedule-editor-badges .pill {
      font-size: 12px;
      line-height: 1.2;
      padding: 4px 8px;
    }

    .external-execution-notice {
      background: color-mix(in srgb, var(--info-color, #039be5) 10%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--info-color, #039be5) 42%, var(--divider-color));
      box-shadow: none;
      color: var(--primary-text-color);
      font-size: 12px;
      justify-content: flex-start;
      line-height: 1.4;
      margin-top: 10px;
      padding: 9px 10px;
    }

    .room-group-schedule-note > .room-group-schedule-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .room-group-schedule-note > .inline-help-wrapper { flex: 0 0 auto; }

    .external-execution-notice ha-icon {
      --mdc-icon-size: 18px;
      color: var(--info-color, #039be5);
      flex: 0 0 auto;
    }

    .zones {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 8px;
      scrollbar-gutter: stable;
    }

    .day-tabs {
      display: grid;
      gap: 8px;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      padding-bottom: 2px;
    }

    .zone,
    .day-tab {
      background: transparent;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      color: var(--primary-text-color);
      cursor: pointer;
      min-height: 40px;
      padding: 8px 12px;
    }

    .zone {
      flex: 0 0 auto;
      position: relative;
    }

    .zone.dirty::after,
    .day-tab.dirty::after {
      background: var(--warning-color, #f9a825);
      border: 2px solid var(--card-background-color);
      border-radius: 999px;
      content: "";
      height: 9px;
      position: absolute;
      right: -2px;
      top: -2px;
      width: 9px;
    }

    .zone.active,
    .day-tab.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color);
    }

    .day-tab {
      align-items: center;
      display: grid;
      gap: 3px;
      justify-items: center;
      min-width: 0;
      padding: 8px 6px;
      position: relative;
    }

    .day-tab span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .day-tab strong {
      background: color-mix(in srgb, var(--secondary-text-color) 14%, transparent);
      border-radius: 999px;
      font-size: 11px;
      line-height: 1;
      min-width: 18px;
      padding: 4px 6px;
    }

    .day-tabs { gap: 4px; }
    .day-tab { min-height: 44px; }
    .day-tab:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; z-index: 2; }
    .day-tab.active:focus-visible { outline-color: var(--primary-text-color); }
    .grouped-day-tabs .day-tab.active { border-width: 0; padding: 9px 7px; }
    .day-tab.joined-previous { border-start-start-radius: 0; border-end-start-radius: 0; }
    .day-tab.joined-next { border-start-end-radius: 0; border-end-end-radius: 0; }
    .day-tab.joined-next::before { content: ""; position: absolute; top: 0; bottom: 0; inset-inline-end: -5px; width: 5px; background: var(--primary-color); pointer-events: none; }
    .day-conflict-list { display: grid; gap: 8px; margin-top: 12px; min-width: 0; }
    .day-conflict-heading { padding: 12px; background: color-mix(in srgb, var(--warning-color) 10%, var(--card-background-color)); border: 1px solid var(--divider-color); border-radius: 8px; }
    .day-conflict-heading p { color: var(--secondary-text-color); font-size: 12px; line-height: 1.5; margin: 6px 0 0; }
    .day-conflict-row { display: grid; gap: 0; padding: 0; background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 8px; min-width: 0; }
    .day-conflict-candidate-header { display: flex; gap: 8px; align-items: center; justify-content: space-between; min-width: 0; }
    .day-conflict-title { display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
    .day-conflict-days { display: flex; flex-wrap: wrap; gap: 3px; }
    .day-conflict-days > span { font-size: 11px; font-weight: 600; line-height: 1.2; padding: 3px 6px; border-radius: 5px; border: 1px solid color-mix(in srgb, var(--primary-color) 50%, var(--divider-color)); background: color-mix(in srgb, var(--primary-color) 22%, var(--card-background-color)); color: var(--primary-text-color); }
    .day-conflict-count { color: var(--secondary-text-color); font-size: 11px; white-space: nowrap; }
    .day-conflict-row { position: relative; }
    .day-conflict-candidate-header { padding-inline-end: 44px; }
    .day-conflict-inspector { position: absolute; inset-inline-end: 10px; top: 4px; }
    .day-conflict-inspector .inline-help { width: 44px; height: 44px; }
    .day-conflict-timeline { height: 34px; overflow: hidden; }
    .overview-timeline-readonly { cursor: inherit; pointer-events: none; }
    .overview-timeline-block.unresolved { --timeline-bg: var(--secondary-background-color); --timeline-border: var(--divider-color); }
    .day-conflict-summary { display: grid; gap: 4px; min-width: 0; }
    .day-conflict-link { color: var(--secondary-text-color); overflow-wrap: anywhere; line-height: 1.4; font-size: 11px; }
    .day-conflict-choice { display: grid; gap: 8px; padding: 12px; min-height: 44px; cursor: pointer; border-radius: 8px; }
    .day-conflict-choice[aria-disabled="true"] { cursor: wait; opacity: 0.7; }
    .day-conflict-choice:hover { background: color-mix(in srgb, var(--primary-color) 6%, var(--card-background-color)); }
    .day-conflict-choice:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .day-conflict-row.selected { border-color: color-mix(in srgb, var(--primary-color) 65%, var(--primary-text-color)); background: color-mix(in srgb, var(--primary-color) 12%, var(--card-background-color)); }
    .day-conflict-row.selected .day-conflict-choice:hover { background: transparent; }
    .group-save-summaries { display: grid; gap: 6px; flex: 1 1 220px; min-width: 0; max-width: 100%; }
    .group-save-summary-list { display: grid; gap: 6px; min-width: 0; min-height: 0; }
    .group-save-summaries > small { color: var(--secondary-text-color); font-size: 11px; overflow-wrap: anywhere; }
    .group-save-summary { flex: 1 1 180px; min-width: 0; max-width: 100%; font-size: 12px; line-height: 1.45; color: var(--secondary-text-color); overflow-wrap: anywhere; margin: 0; }
    .group-save-summary strong { color: var(--primary-text-color); }
    .schedule-save-footer { align-items: center; flex-wrap: wrap; gap: 12px; padding-top: 16px; margin-top: 20px; border-top: 1px solid var(--divider-color); justify-content: flex-end; }
    .day-conflict-empty { color: var(--secondary-text-color); font-size: 12px; }

    .day-tabs,
    .editor {
      margin-top: 10px;
    }

    .copy-panel {
      border-top: 1px solid var(--divider-color);
      display: grid;
      gap: 10px;
      margin-top: 12px;
      padding-top: 12px;
    }

    .copy-targets {
      grid-template-columns: repeat(auto-fit, minmax(54px, 1fr));
    }

    .copy-targets.wide {
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    }

    .copy-actions {
      display: flex;
      justify-content: flex-end;
    }

    .copy-actions .command-button {
      width: auto;
    }

    .copy-presets {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: space-between;
    }

    .copy-preset-options {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .copy-preset-clear-group {
      border-left: 1px solid var(--divider-color);
      margin-left: auto;
      padding-left: 8px;
    }

    .copy-preset-button {
      align-items: center;
      background: color-mix(in srgb, var(--primary-color) 7%, var(--card-background-color));
      border: 1px solid color-mix(in srgb, var(--primary-color) 24%, var(--divider-color));
      border-radius: 999px;
      color: var(--primary-text-color);
      cursor: pointer;
      display: inline-flex;
      font: inherit;
      font-size: 13px;
      gap: 6px;
      justify-content: center;
      min-height: 34px;
      padding: 6px 11px;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms ease;
    }

    .copy-preset-button:hover,
    .copy-preset-button:focus-visible {
      background: color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 42%, var(--divider-color));
    }

    .copy-preset-button:active {
      transform: translateY(1px);
    }

    .copy-preset-button ha-icon {
      --mdc-icon-size: 17px;
      color: var(--primary-color);
    }

    .copy-preset-button:disabled {
      cursor: default;
      opacity: .46;
      transform: none;
    }

    .copy-preset-clear {
      background: transparent;
      border-color: color-mix(in srgb, var(--secondary-text-color) 28%, var(--divider-color));
      color: var(--secondary-text-color);
    }

    .copy-preset-clear.actionable {
      background: color-mix(in srgb, var(--primary-color) 10%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 42%, var(--divider-color));
      color: var(--primary-text-color);
    }

    .copy-preset-clear.actionable:hover,
    .copy-preset-clear.actionable:focus-visible {
      background: color-mix(in srgb, var(--primary-color) 17%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 62%, var(--divider-color));
    }

    .copy-preset-clear ha-icon {
      color: currentColor;
    }

    .copy-preset-clear.actionable ha-icon {
      color: var(--primary-color);
    }

    .scheduler-menu {
      justify-self: end;
      position: relative;
      z-index: 30;
    }

    .scheduler-menu summary {
      align-items: center;
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      color: var(--primary-text-color);
      cursor: pointer;
      display: inline-flex;
      height: 34px;
      justify-content: center;
      list-style: none;
      width: 34px;
    }

    .scheduler-menu summary::-webkit-details-marker {
      display: none;
    }

    .scheduler-menu summary:hover,
    .scheduler-menu[open] summary {
      background: color-mix(in srgb, var(--primary-color) 12%, var(--secondary-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 38%, var(--divider-color));
    }

    .scheduler-menu summary ha-icon {
      --mdc-icon-size: 18px;
    }

    .scheduler-actions {
      align-items: stretch;
      background: color-mix(in srgb, var(--card-background-color) 94%, var(--primary-color) 6%);
      border: 1px solid color-mix(in srgb, var(--primary-color) 34%, var(--divider-color));
      border-radius: 8px;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28), var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.16));
      display: grid;
      gap: 10px;
      grid-template-columns: minmax(0, 1fr);
      padding: 18px 12px 12px;
      position: absolute;
      right: 50%;
      top: calc(100% + 8px);
      transform: translateX(50%);
      width: 280px;
      z-index: 20;
    }

    .dialog-close {
      align-items: center;
      background: color-mix(in srgb, var(--card-background-color) 88%, var(--primary-color) 12%);
      border: 1px solid color-mix(in srgb, var(--primary-color) 26%, var(--divider-color));
      border-radius: 999px;
      color: var(--primary-text-color);
      cursor: pointer;
      display: inline-flex;
      height: 26px;
      justify-content: center;
      padding: 0;
      position: absolute;
      right: 8px;
      top: 8px;
      width: 26px;
      z-index: 1;
    }

    .dialog-close:hover {
      background: color-mix(in srgb, var(--primary-color) 18%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 42%, var(--divider-color));
    }

    .dialog-close ha-icon {
      --mdc-icon-size: 18px;
    }

    .pause-action-group {
      align-items: end;
      background: color-mix(in srgb, var(--primary-text-color) 5%, var(--card-background-color));
      border: 1px solid color-mix(in srgb, var(--primary-text-color) 12%, var(--divider-color));
      border-radius: 8px;
      display: grid;
      gap: 10px;
      grid-template-columns: 80px minmax(0, 1fr);
      padding: 10px;
    }

    .pause-duration-field {
      width: 80px;
    }

    .scheduler-actions .command-button {
      min-width: 0;
      width: 100%;
    }

    .scheduler-actions .command-button span {
      overflow: visible;
      text-overflow: clip;
    }

    .scheduler-secondary-actions {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .pause-progress {
      bottom: 0;
      border-bottom-left-radius: 8px;
      border-bottom-right-radius: 8px;
      display: grid;
      gap: 3px;
      left: 0;
      overflow: hidden;
      position: absolute;
      right: 0;
    }

    .pause-progress span {
      color: var(--secondary-text-color);
      display: block;
      font-size: 12px;
      line-height: 1.2;
      overflow: hidden;
      padding: 0 12px 2px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .progress-track {
      background: color-mix(in srgb, var(--warning-color, #f9a825) 16%, var(--card-background-color));
      height: 4px;
      overflow: hidden;
    }

    .progress-fill {
      background: var(--warning-color, #f9a825);
      border-radius: inherit;
      height: 100%;
      transition: width 200ms ease;
    }

    .boost-status {
      align-items: center;
      background: color-mix(in srgb, var(--warning-color, #f9a825) 12%, var(--card-background-color));
      border: 1px solid color-mix(in srgb, var(--warning-color, #f9a825) 38%, var(--divider-color));
      border-radius: 8px;
      display: grid;
      gap: 10px;
      grid-template-columns: 24px minmax(0, 1fr);
      margin-top: 10px;
      padding: 10px 12px;
    }

    .boost-status ha-icon {
      color: var(--warning-color, #f9a825);
    }

    .boost-status span {
      color: var(--secondary-text-color);
      display: block;
      font-size: 12px;
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .check-target {
      align-items: center;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      gap: 8px;
      min-height: 38px;
      padding: 8px 10px;
    }

    .copy-targets:not(.wide) .check-target {
      justify-content: center;
      padding: 8px 6px;
    }

    .copy-targets:not(.wide) .check-target.disabled {
      color: var(--disabled-text-color, var(--secondary-text-color));
      cursor: default;
      opacity: 0.52;
    }

    .copy-targets:not(.wide) .check-target input {
      height: 16px;
      margin: 0;
      width: 16px;
    }

    .copy-targets:not(.wide) .check-target span {
      font-size: 12px;
      line-height: 1;
    }

    .check-target input {
      accent-color: var(--primary-color);
      background: transparent;
      border: 0;
      height: auto;
      margin: 0;
      padding: 0;
      width: auto;
    }

    .template-panel {
      align-items: end;
      display: grid;
      gap: 10px;
      grid-template-columns: minmax(140px, 1fr);
      margin: 0;
      width: 100%;
    }

    .template-panel > div {
      min-width: 0;
    }

    .schedule-config-helper {
      color: var(--secondary-text-color);
      font-size: 12px;
      line-height: 1.35;
      margin-top: 12px;
    }

    .schedule-config-row {
      align-items: end;
      display: grid;
      gap: 12px;
      grid-template-columns: minmax(0, 1fr) auto;
      margin: 8px 0 12px;
      min-width: 0;
    }

    .schedule-config-row .template-panel {
      grid-column: 1;
    }

    .schedule-config-row .schedule-block-actions {
      grid-column: 2;
    }

    .external-switchpoint-usage {
      background: color-mix(in srgb, var(--primary-color) 7%, var(--card-background-color));
      border: 1px solid color-mix(in srgb, var(--primary-color) 26%, var(--divider-color));
      border-radius: 8px;
      box-sizing: border-box;
      display: grid;
      gap: 3px;
      margin-bottom: 10px;
      padding: 9px 12px;
      width: 100%;
    }

    .external-switchpoint-usage strong {
      font-size: 13px;
      line-height: 1.3;
    }

    .external-switchpoint-usage span {
      color: var(--secondary-text-color);
      font-size: 12px;
      line-height: 1.35;
    }

    .external-switchpoint-usage.at-limit {
      background: color-mix(in srgb, var(--primary-color) 11%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--primary-color) 46%, var(--divider-color));
    }

    .external-switchpoint-usage.at-limit strong {
      color: var(--primary-color);
    }

    .external-switchpoint-usage.over-limit {
      background: color-mix(in srgb, var(--error-color, #db4437) 10%, var(--card-background-color));
      border-color: color-mix(in srgb, var(--error-color, #db4437) 48%, var(--divider-color));
    }

    .external-switchpoint-usage.over-limit strong {
      color: var(--error-color, #db4437);
    }

    .external-switchpoint-meter {
      background: color-mix(in srgb, var(--primary-color) 12%, var(--card-background-color));
      border-radius: 999px;
      height: 3px;
      margin-top: 4px;
      overflow: hidden;
    }

    .external-switchpoint-meter span {
      background: var(--primary-color);
      border-radius: inherit;
      display: block;
      height: 100%;
      transition: width 180ms ease;
    }

    .external-switchpoint-usage.over-limit .external-switchpoint-meter {
      background: color-mix(in srgb, var(--error-color, #db4437) 15%, var(--card-background-color));
    }

    .external-switchpoint-usage.over-limit .external-switchpoint-meter span {
      background: var(--error-color, #db4437);
    }

    .editor-actions {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      margin-bottom: 12px;
      margin-top: 12px;
      width: 100%;
    }

    .editor-actions .command-button {
      width: 100%;
    }

    .schedule-block-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      margin: 0;
      width: auto;
    }

    .schedule-block-actions .command-button {
      width: auto;
    }

    .template-editor .editor-actions {
      grid-template-columns: minmax(0, 180px);
    }

    .schedule-save-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: flex-end;
      margin-top: 12px;
    }

    .schedule-save-actions .command-button {
      width: auto;
    }

    .schedule-copy-helper {
      color: var(--secondary-text-color);
      font-size: 12px;
      line-height: 1.35;
      margin-top: 14px;
    }

    .draft-list {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      column-gap: 4px;
      display: grid;
      grid-template-columns: minmax(106px, 0.95fr) minmax(130px, 1.15fr) minmax(78px, 0.7fr) 40px 40px;
      overflow: visible;
      padding: 12px;
      row-gap: 10px;
    }

    .draft-list-header,
    .editable-block {
      display: contents;
    }

    .climate-options-inline-summary.preset-link-summary { align-items: center; display: flex; flex-wrap: wrap; gap: 6px; }
    .climate-options-inline-summary.preset-link-summary::before { display: none; }
    .preset-link-summary ha-icon { --mdc-icon-size: 14px; color: var(--primary-color); flex: 0 0 auto; }
    .preset-link-summary strong { color: var(--primary-color); font-weight: 600; }
    .preset-preview-retry { background: transparent; border: 0; color: var(--primary-color); cursor: pointer; font: inherit; padding: 2px 4px; text-decoration: underline; }
    .velair-preset-settings { border-bottom: 1px solid var(--divider-color); display: grid; gap: 8px; grid-column: 1 / -1; padding-bottom: 12px; min-width: 0; }
    .velair-preset-settings > label { display: grid; gap: 4px; }
    .device-settings-fields { border: 0; display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); grid-column: 1 / -1; margin: 0; padding: 0; min-width: 0; }
    .advanced-climate-options-fields .device-settings-fields > legend { background: transparent; margin: 0; padding: 0 0 8px; color: var(--primary-text-color); font-size: 12px; font-weight: 600; text-transform: none; }
    .advanced-climate-options-fields > .block-command-preview { margin-top: 4px; }

    .draft-add-row {
      align-items: center;
      display: flex;
      grid-column: 1 / -1;
      justify-content: center;
      min-width: 0;
      padding: 2px 0;
    }

    .draft-add-button {
      border-radius: 999px;
      flex: 0 0 auto;
      height: 34px;
      width: 34px;
    }

    .draft-add-button ha-icon {
      --mdc-icon-size: 18px;
    }

    .editable-block label {
      min-width: 0;
    }

    .temperature-range-fields {
      min-width: 0;
      position: relative;
    }

    .temperature-range-control {
      align-items: stretch;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 6px;
      box-sizing: border-box;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      height: 38px;
      min-width: 0;
      overflow: visible;
    }

    .temperature-range-control.invalid {
      border-color: var(--error-color, #c62828);
      box-shadow: 0 0 0 1px var(--error-color, #c62828);
    }

    .range-temperature-field {
      display: block;
      min-width: 0;
      position: relative;
    }

    .range-temperature-field + .range-temperature-field {
      border-inline-start: 1px solid var(--divider-color);
    }

    .range-input-label {
      color: var(--secondary-text-color);
      font-size: 9px;
      font-weight: 600;
      inset-inline: 4px;
      line-height: 1;
      pointer-events: none;
      position: absolute;
      text-align: center;
      text-transform: uppercase;
      top: 4px;
      z-index: 1;
    }

    .editable-block .range-temperature-field input {
      appearance: textfield;
      background: transparent;
      border: 0;
      border-radius: 0;
      box-shadow: none;
      height: 100%;
      min-width: 0;
      padding: 13px 3px 1px;
      text-align: center;
      width: 100%;
    }

    .editable-block .range-temperature-field input::-webkit-inner-spin-button,
    .editable-block .range-temperature-field input::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    .editable-block .range-temperature-field input:focus {
      box-shadow: inset 0 0 0 2px var(--primary-color);
      outline: 0;
    }

    .temperature-range-fields .range-error {
      margin-top: 0;
    }

    .editable-block > label > .label,
    .editable-block > .block-time-field > label.label,
    .editable-block > .target-action-field > label.label {
      display: none;
    }

    .editable-block .icon-button.danger {
      background: transparent;
      border-color: transparent;
      color: var(--error-color, #c62828);
      height: 38px;
      min-width: 0;
      padding: 0;
      width: 38px;
    }

    .editable-block .icon-button.danger:hover {
      background: color-mix(in srgb, var(--error-color, #c62828) 10%, transparent);
      border-color: transparent;
    }

    .editable-block input,
    .editable-block select {
      margin-top: 0;
    }

    .editable-block input:disabled,
    .editable-block select:disabled,
    .editable-block button:disabled {
      cursor: not-allowed;
    }

    .target-action-field {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 36px;
      min-width: 0;
    }

    .target-action-range {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 36px;
    }

    .target-action-range > .field-error {
      grid-column: 1 / -1;
    }

    .target-action-range .temperature-range-control {
      border-end-end-radius: 0;
      border-start-end-radius: 0;
    }

    .target-action-field > label,
    .target-action-field > .field-error {
      grid-column: 1 / -1;
    }

    .target-action-field input {
      border-end-end-radius: 0;
      border-start-end-radius: 0;
      min-width: 0;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }

    .target-action-field input:disabled,
    .target-action-range input:disabled {
      background: color-mix(in srgb, var(--secondary-background-color) 82%, var(--card-background-color));
      color: var(--disabled-text-color);
      opacity: 1;
      -webkit-text-fill-color: var(--disabled-text-color);
    }

    .target-action-field input:disabled::placeholder,
    .target-action-range input:disabled::placeholder {
      color: var(--disabled-text-color);
      opacity: 1;
    }

    .target-action-toggle,
    .target-action-indicator {
      align-items: center;
      align-self: start;
      background: color-mix(in srgb, var(--primary-color) 8%, var(--card-background-color));
      border: 1px solid var(--divider-color);
      border-end-end-radius: 6px;
      border-inline-start: 0;
      border-start-end-radius: 6px;
      box-sizing: border-box;
      color: var(--primary-color);
      cursor: pointer;
      display: inline-flex;
      height: 38px;
      justify-content: center;
      min-width: 0;
      padding: 0;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }

    .target-action-toggle.device-controlled {
      background: color-mix(in srgb, var(--disabled-text-color) 9%, var(--card-background-color));
      color: var(--secondary-text-color);
    }

    .target-action-toggle:disabled {
      color: var(--disabled-text-color);
      cursor: not-allowed;
      opacity: 0.65;
    }

    .target-action-indicator {
      background: color-mix(in srgb, var(--secondary-background-color) 82%, var(--card-background-color));
      color: var(--disabled-text-color);
      cursor: default;
    }

    .target-action-toggle ha-icon,
    .target-action-indicator ha-icon {
      --mdc-icon-size: 17px;
    }

    .select-wrap {
      display: block;
      margin-top: 4px;
      position: relative;
    }

    .select-wrap select {
      appearance: none;
      margin-top: 0;
      padding-right: 24px;
    }

    .select-wrap::after {
      border: solid var(--secondary-text-color);
      border-radius: 1px;
      border-width: 0 2px 2px 0;
      content: "";
      height: 7px;
      pointer-events: none;
      position: absolute;
      right: 11px;
      top: 50%;
      transform: translateY(-62%) rotate(45deg);
      transition: transform 120ms ease;
      width: 7px;
    }

    .select-wrap:has(select:open)::after,
    .select-wrap[open]::after {
      transform: translateY(-28%) rotate(225deg);
    }

    .editable-block .select-wrap {
      margin-top: 0;
    }

    .advanced-climate-options {
      align-self: start;
      display: block;
      grid-column: auto;
      min-width: 0;
      position: relative;
      z-index: 8;
    }

    .advanced-climate-options-placeholder {
      display: block;
      height: 38px;
      width: 38px;
    }

    .advanced-climate-options[open] {
      z-index: 1000;
    }

    .advanced-climate-options summary {
      background: transparent;
      border-color: transparent;
      color: var(--secondary-text-color);
      height: 38px;
      list-style: none;
      min-width: 0;
      padding: 0;
      position: relative;
      width: 38px;
    }

    .advanced-climate-options summary::-webkit-details-marker {
      display: none;
    }

    .advanced-climate-options summary ha-icon {
      --mdc-icon-size: 18px;
      color: var(--primary-color);
    }

    .climate-options-badge {
      align-items: center;
      background: var(--primary-color);
      border: 2px solid var(--card-background-color);
      border-radius: 999px;
      color: var(--text-primary-color);
      display: inline-flex;
      font-size: 10px;
      font-weight: 700;
      height: 17px;
      justify-content: center;
      line-height: 1;
      min-width: 17px;
      padding: 0 4px;
      position: absolute;
      right: -5px;
      top: -6px;
    }

    .advanced-climate-options[open] summary {
      background: transparent;
      border-color: transparent;
      color: var(--primary-text-color);
    }

    .advanced-climate-options summary:hover {
      background: color-mix(in srgb, var(--primary-color) 10%, transparent);
      border-color: transparent;
    }

    .climate-options-scrim {
      -webkit-backdrop-filter: blur(1px);
      backdrop-filter: blur(1px);
      background: color-mix(in srgb, var(--primary-background-color, #000) 32%, transparent);
      border: 0;
      bottom: 0;
      cursor: default;
      display: block;
      left: 0;
      padding: 0;
      position: fixed;
      right: 0;
      top: 0;
      z-index: 1000;
    }

    .advanced-climate-options-fields {
      background: color-mix(in srgb, var(--card-background-color) 96%, var(--primary-color) 4%);
      border: 1px solid color-mix(in srgb, var(--primary-color) 28%, var(--divider-color));
      border-radius: 8px;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.34), var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.16));
      box-sizing: border-box;
      display: grid;
      gap: 8px;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      margin: 0;
      max-height: min(560px, var(--climate-options-max-height, calc(100vh - 48px)));
      min-width: 0;
      overflow-y: auto;
      padding: 10px;
      position: fixed;
      left: var(--climate-options-left, 16px);
      top: var(--climate-options-top, 50%);
      transform: translateY(var(--climate-options-translate-y, 0));
      width: var(--climate-options-width, min(420px, calc(100vw - 32px)));
      z-index: 1001;
    }

    .command-button.target-format-action {
      background: var(--secondary-background-color);
      border-color: var(--divider-color);
      color: var(--primary-text-color);
      justify-self: start;
      max-width: 100%;
      text-align: start;
    }

    .advanced-climate-options-fields > .target-format-action {
      grid-column: 1 / -1;
    }

    @media (max-width: 600px) {
      .command-button.target-format-action { min-height: 44px; }
    }

    .advanced-climate-options-fields > .full-template-settings {
      grid-column: 1 / -1;
      margin: 0;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .advanced-climate-options-fields legend {
      background: var(--card-background-color);
      color: var(--secondary-text-color);
      font-size: 10px;
      font-weight: 700;
      line-height: 1;
      margin-left: 4px;
      padding: 0 5px;
      text-transform: uppercase;
    }

    .climate-options-inline-summary {
      align-self: start;
      background: color-mix(in srgb, var(--primary-color) 4%, transparent);
      border-radius: 0 0 6px 6px;
      border-top: 1px solid color-mix(in srgb, var(--primary-color) 18%, var(--divider-color));
      color: var(--secondary-text-color);
      display: block;
      font-size: 11px;
      grid-column: 1 / -1;
      line-height: 1.3;
      margin: -6px 0 4px;
      min-width: 0;
      overflow: hidden;
      padding: 6px 8px 3px 18px;
      position: relative;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .climate-options-inline-summary.invalid {
      color: var(--error-color, #db4437);
      white-space: normal;
    }

    .climate-options-inline-summary::before {
      background: color-mix(in srgb, var(--primary-color) 42%, transparent);
      border-radius: 999px;
      bottom: 5px;
      content: "";
      left: 8px;
      position: absolute;
      top: 6px;
      width: 2px;
    }

    .block-mode-warning {
      align-items: flex-start;
      display: flex;
      flex-wrap: wrap;
      font-size: 11px;
      gap: 3px 5px;
      grid-column: 1 / -1;
      line-height: 1.4;
      min-width: 0;
      padding: 6px 8px;
      white-space: normal;
    }

    .block-command-preview {
      border-bottom: 1px solid var(--divider-color);
      color: var(--secondary-text-color);
      display: grid;
      font-size: 12px;
      gap: 3px;
      grid-column: 1 / -1;
      line-height: 1.4;
      min-width: 0;
      overflow-wrap: anywhere;
      padding: 2px 2px 8px;
    }

    .block-command-preview strong {
      color: var(--primary-text-color);
      font-weight: 600;
    }

    .block-mode-warning {
      background: color-mix(in srgb, var(--warning-color, #e69b00) 9%, transparent);
      border-left: 2px solid var(--warning-color, #e69b00);
      border-radius: 4px;
      color: var(--primary-text-color);
      margin: -2px 0 6px;
    }

    .block-mode-warning ha-icon {
      --mdc-icon-size: 16px;
      color: var(--warning-color, #e69b00);
      flex: 0 0 16px;
    }

    .block-mode-warning span {
      flex: 1 1 180px;
      min-width: 0;
    }

    input,
    select,
    .select-wrap > summary {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      box-sizing: border-box;
      color: var(--primary-text-color);
      font: inherit;
      height: 38px;
      margin-top: 4px;
      padding: 6px 8px;
      width: 100%;
    }

    .select-wrap > summary {
      margin-top: 0;
      padding-right: 24px;
    }

    input:disabled,
    select:disabled {
      cursor: default;
      opacity: 0.55;
    }

    input.invalid {
      border-color: var(--error-color, #c62828);
      box-shadow: 0 0 0 1px var(--error-color, #c62828);
    }

    .field-error {
      color: var(--error-color, #c62828);
      display: block;
      font-size: 11px;
      margin-top: 4px;
    }

    .draft-list-header {
      color: var(--secondary-text-color);
      font-size: 11px;
      text-transform: uppercase;
    }

    .draft-list-header span {
      padding: 2px 8px 4px;
    }

    .mode,
    .pill {
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
      border-radius: 999px;
      color: var(--primary-text-color);
      display: inline-flex;
      justify-self: start;
      padding: 3px 8px;
      white-space: nowrap;
    }

    .pill.muted {
      background: var(--secondary-background-color);
      border: 1px solid var(--divider-color);
    }

    .pill.accent {
      background: color-mix(in srgb, var(--warning-color) 18%, transparent);
    }

    .pill.warning {
      background: color-mix(in srgb, var(--warning-color, #f9a825) 22%, transparent);
      border: 1px solid color-mix(in srgb, var(--warning-color, #f9a825) 60%, var(--divider-color));
      color: var(--primary-text-color);
    }

  `, responsiveStyles, libraryOrderStyles];

