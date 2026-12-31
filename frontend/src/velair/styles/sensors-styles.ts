import { css } from "lit";
import { fontSize, fontWeight } from "./typography";

export const sensorsStyles = css`
.sensors-view {
  display: grid;
  gap: 12px;
  max-width: 100%;
  min-width: 0;
}

.sensor-reference-control {
  display: block;
  min-width: 0;
  grid-column: 1 / -1;
  padding: 0;
}

.sensors-intro {
  align-items: center;
  display: grid;
  gap: 10px;
  grid-template-columns: 24px minmax(0, 1fr);
  padding: 2px 4px 4px;
}

.sensors-intro > ha-icon {
  --mdc-icon-size: 22px;
  color: var(--primary-color);
}

.sensors-intro > span {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.sensors-intro strong {
  color: var(--primary-text-color);
  font-size: ${fontSize.section};
  line-height: 1.25;
}

.sensors-intro small {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  line-height: 1.35;
}

.sensor-zone {
  background: var(--card-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  display: grid;
  min-width: 0;
  overflow: visible;
  position: relative;
}

.sensor-zone-heading {
  align-items: center;
  background: var(--card-background-color);
  border-bottom: 1px solid var(--divider-color);
  border-radius: 8px 8px 0 0;
  cursor: pointer;
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr) auto;
  min-width: 0;
  padding: 12px;
}

.sensor-zone.collapsed .sensor-zone-heading {
  border-bottom: 0;
  border-radius: 8px;
}

.sensor-zone-toggle {
  align-items: center;
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
  display: grid;
  gap: 8px;
  grid-template-columns: 20px minmax(0, 1fr);
  min-width: 0;
  padding: 0;
  text-align: left;
}

.sensor-zone-toggle:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 4px;
}

.sensor-zone-toggle:disabled {
  cursor: default;
}

.sensor-zone-toggle:disabled .sensor-expand-icon {
  color: var(--disabled-text-color);
  opacity: 0.45;
}

.sensor-zone-toggle > ha-icon {
  --mdc-icon-size: 20px;
  color: var(--secondary-text-color);
}

.sensor-zone-identity {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.sensor-zone-identity strong,
.sensor-zone-identity span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sensor-zone-identity strong {
  color: var(--primary-text-color);
  font-size: ${fontSize.section};
}

.sensor-zone-identity span {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
}

.sensor-zone-actions {
  align-items: center;
  display: flex;
  flex: 0 0 auto;
  gap: 10px;
  justify-content: flex-end;
}

.sensor-enable-control.unavailable {
  cursor: help;
  opacity: 0.55;
}

.sensor-zone-content {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding: 12px;
}

.sensor-config-section,
.sensor-runtime-section {
  background: var(--card-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  max-width: 100%;
  min-width: 0;
  overflow: visible;
  position: relative;
}

.sensor-config-section:focus-within,
.sensor-config-section:hover,
.sensor-runtime-section:focus-within,
.sensor-runtime-section:hover {
  z-index: 3;
}

.sensor-config-section h3,
.sensor-runtime-section h3 {
  align-items: center;
  background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  border-bottom: 1px solid var(--divider-color);
  color: var(--primary-text-color);
  display: flex;
  font-size: ${fontSize.section};
  font-weight: ${fontWeight.semibold};
  gap: 8px;
  justify-content: space-between;
  letter-spacing: 0;
  margin: 0;
  padding: 10px 12px;
}

.sensor-config-section {
  container-type: inline-size;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.sensor-config-section h3 {
  background: transparent;
  border-bottom: 0;
  justify-content: flex-start;
  padding: 4px 0 20px;
}

.sensor-section-title {
  align-items: center;
  display: inline-flex;
  gap: 8px;
  min-width: 0;
}

.sensor-config-section h3 ha-icon,
.sensor-runtime-section h3 ha-icon {
  color: var(--primary-color);
  height: 18px;
  width: 18px;
}

.sensor-config-rows {
  display: grid;
}

.sensor-config-row {
  align-items: center;
  border: 0;
  display: grid;
  gap: 20px;
  grid-template-columns: minmax(0, 1fr) minmax(160px, 220px);
  margin: 0;
  min-width: 0;
  padding: 4px 0;
}

.sensor-field-copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

/* Keep the help hit target without letting its 44px box separate the copy. */
.sensor-field-copy .sensor-config-label { line-height: 20px; }
.sensor-field-copy .sensor-config-label > .documentation-help {
  position: relative;
  height: 20px;
  width: 32px;
}
.sensor-field-copy .sensor-config-label > .documentation-help > .documentation-help-button {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.sensor-switch-row {
  grid-template-columns: minmax(0, 1fr) auto;
}

.sensor-assist-settings {
  border-top: 1px solid var(--divider-color);
  margin-top: 22px;
  padding-top: 18px;
  min-width: 0;
}

.sensor-config-rows > .sensor-assist-settings:first-child {
  border-top: 0;
  margin-top: 0;
}

.sensor-assist-settings h4 {
  font-size: ${fontSize.action};
  font-weight: ${fontWeight.medium};
  margin: 0 0 16px;
}

.sensor-assist-settings-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-bottom: 12px;
}

.sensor-assist-settings-heading h4 { margin: 0; }
.sensor-assist-settings-heading velair-room-assist-explorer { margin-inline-start: auto; }
.sensor-assist-settings > .settings-disclosure { margin-top: 10px; }
.sensor-assist-settings .settings-disclosure-description {
  display: block;
  margin-top: 4px;
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  font-weight: ${fontWeight.regular};
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.sensor-explore-action {
  align-items: center;
  display: inline-flex;
  gap: 6px;
  min-height: 44px;
  padding: 6px 10px;
  border: 1px solid var(--divider-color);
  border-radius: 6px;
  background: var(--card-background-color);
  color: var(--primary-color);
  font: inherit;
  cursor: pointer;
}
.sensor-explore-action ha-icon { --mdc-icon-size: 18px; }
.sensor-explore-action:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 3px; }

.sensor-number-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}

.sensor-field-description {
  grid-column: 1 / -1;
  align-self: start;
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  line-height: 1.45;
}

.sensor-margin-reset {
  display: block;
  margin-top: 6px;
  padding: 4px 0;
  border: 0;
  background: none;
  color: var(--primary-color);
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.sensor-margin-reset:disabled {
  color: var(--disabled-text-color);
  cursor: default;
}

.sensor-field-error:not([hidden]) {
  color: var(--error-color);
  display: block;
  margin-top: 6px;
}

.sensor-braking-row {
  min-width: 0;
}

.sensor-braking-row .sensor-braking-control {
  margin-top: 0;
  min-width: 0;
}

.sensor-braking-control select {
  min-height: 44px;
  padding-inline-end: 32px;
  width: 100%;
}

.sensor-braking-explanation,
.sensor-braking-depth,
.sensor-braking-requirement,
.sensor-braking-inactive {
  display: block;
  margin-top: 4px;
}

.sensor-braking-summary {
  color: var(--secondary-text-color);
  display: grid;
  font-size: ${fontSize.secondary};
  gap: 4px;
  line-height: 1.45;
  min-width: 0;
  overflow-wrap: anywhere;
}

.sensor-temperature-display {
  display: grid;
  gap: 8px;
  max-width: 100%;
  min-width: 0;
}

.sensor-scale-braking-threshold {
  border-left: 2px dashed var(--primary-color, #03a9f4);
  display: block;
  height: 32px;
  position: absolute;
  top: 53px;
  width: 0;
  z-index: 2;
}

.sensor-scale-braking-threshold.braking-resume {
  border-left-style: dotted;
}

@container (max-width: 640px) {
  .sensor-config-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .sensor-switch-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
}

.sensor-config-row.inactive .sensor-config-label > label,
.sensor-config-row.inactive .sensor-config-label .inline-help,
.sensor-config-row.inactive > .sensor-number-input {
  opacity: 0.62;
}

.sensor-number-input {
  align-items: center;
  display: grid;
  gap: 8px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.sensor-number-input > span {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  white-space: nowrap;
}

.sensor-config-label {
  align-items: center;
  color: var(--primary-text-color);
  display: inline-flex;
  gap: 6px;
  min-width: 0;
}

.sensor-status-card {
  display: grid;
  gap: 12px;
  padding: 12px;
}

.sensors-view .sensor-runtime-section:not(.sensor-inactive-section) {
  background: transparent;
  border: 0;
  border-top: 1px solid var(--divider-color);
  border-radius: 0;
}

.sensors-view .sensor-runtime-heading {
  background: transparent;
  border-bottom: 0;
  padding: 14px 0;
}

.sensors-view .sensor-status-card {
  padding: 0;
}

.sensors-view velair-room-assist-graph {
  --ra-explanation-max-width: none;
}

.sensor-inactive-section p {
  color: var(--secondary-text-color);
  font-size: ${fontSize.secondary};
  line-height: 1.4;
  margin: 0;
  padding: 12px;
}

.sensor-inactive-section h3 ha-icon {
  align-items: center;
  display: inline-flex;
  justify-content: center;
  line-height: 1;
}

.sensor-status-pill {
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 999px;
  color: var(--primary-text-color);
  display: inline-flex;
  font-size: ${fontSize.secondary};
  font-weight: ${fontWeight.semibold};
  line-height: 1;
  padding: 5px 9px;
  white-space: nowrap;
}

.sensor-status-pill.assisting,
.sensor-status-pill.ready {
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
  border-color: color-mix(in srgb, var(--primary-color) 36%, var(--divider-color));
}

.sensor-status-pill.ok,
.sensor-status-pill.holding {
  background: color-mix(in srgb, var(--success-color, #43a047) 12%, transparent);
  border-color: color-mix(in srgb, var(--success-color, #43a047) 36%, var(--divider-color));
}

.sensor-status-pill.unknown,
.sensor-status-pill.blocked,
.sensor-status-pill.unavailable {
  background: color-mix(in srgb, var(--warning-color, #f9a825) 14%, transparent);
  border-color: color-mix(in srgb, var(--warning-color, #f9a825) 38%, var(--divider-color));
}

.sensor-idle-state {
  align-items: center;
  background: var(--secondary-background-color);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  color: var(--secondary-text-color);
  display: grid;
  font-size: ${fontSize.secondary};
  gap: 8px;
  grid-template-columns: 20px minmax(0, 1fr);
  line-height: 1.35;
  padding: 12px;
}

.sensor-idle-state ha-icon {
  --mdc-icon-size: 19px;
  color: var(--secondary-text-color);
}

.sensor-selected-entity {
  color: var(--secondary-text-color);
  display: block;
  font-size: ${fontSize.compact};
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 720px) {
  .sensor-zone-heading {
    align-items: center;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .sensor-zone-actions {
    justify-content: flex-end;
  }

}
`;
