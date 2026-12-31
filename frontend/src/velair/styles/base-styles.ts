import { css } from "lit";
import { fontSize, fontWeight, typographyBase } from "./typography";
import { draftActionFooterStyles } from "./draft-action-footer-styles";
import { everydayAvailabilityStyles } from "./everyday-availability-styles";

export const compactCommandHeight = css`34px`;
export const touchCommandHeight = css`44px`;

export const cardSurfaceStyles = css`
  .card {
    box-sizing: border-box;
    color: var(--primary-text-color);
    container-type: inline-size;
    max-width: 100%;
    min-width: 0;
    padding: 16px;
    position: relative;
  }

  .card:has(> :is(velair-everyday-climate, .everyday-connection)) {
    padding: 0;
  }

  .card:has(> velair-everyday-climate) > :not(velair-everyday-climate) {
    margin-inline: 12px;
  }

  @media (max-width: 600px) {
    ha-card:not(:has(velair-everyday-climate, .everyday-connection)) {
      --ha-card-background: transparent;
      --ha-card-border-width: 0;
      --ha-card-box-shadow: none;
      background: transparent;
      border: 0;
      box-shadow: none;
    }

    .card {
      padding: 0;
    }
  }
`;

export const baseStyles = css`
  ${typographyBase}
  ${everydayAvailabilityStyles}
  ${draftActionFooterStyles}
  .entity-name-identity { display: grid; gap: 2px; min-width: 0; text-align: inherit; }
  .entity-name-context {
    display: block;
    color: var(--secondary-text-color);
    font-size: ${fontSize.secondary};
    font-weight: ${fontWeight.regular};
    line-height: 1.3;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .day-layout-controls { display: grid; gap: 12px; margin: 12px 0; }
  .day-layout-controls label { display: grid; gap: 6px; }

  :host {
    display: block;
    max-width: 100%;
    min-width: 0;
  }

  :host(.timeline-resizing),
  :host(.timeline-resizing) * {
    cursor: ew-resize !important;
  }

  .card-scrim {
    -webkit-backdrop-filter: grayscale(0.85) saturate(0.55) brightness(0.72) blur(1px);
    backdrop-filter: grayscale(0.85) saturate(0.55) brightness(0.72) blur(1px);
    background: color-mix(in srgb, var(--primary-background-color, #000) 58%, transparent);
    border: 0;
    border-radius: var(--ha-card-border-radius, 12px);
    bottom: 0;
    cursor: default;
    left: 0;
    padding: 0;
    position: absolute;
    right: 0;
    top: 0;
    z-index: 1;
  }

  .header,
  .event,
  .section-title,
  .editor-header,
  .copy-header,
  .editor-actions,
  .title-actions {
    align-items: center;
    display: flex;
    gap: 12px;
    justify-content: space-between;
  }

  .title-actions {
    justify-content: flex-end;
    margin-top: 10px;
  }

  .section-heading {
    align-items: center;
    display: grid;
    gap: 10px;
    grid-template-columns: 28px minmax(0, 1fr);
    min-width: 0;
  }

  .section-heading ha-icon {
    --mdc-icon-size: 20px;
    color: var(--primary-color);
    justify-self: center;
  }

  .section-heading .section-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .section-label {
    font-size: ${fontSize.section};
    color: var(--primary-text-color);
    display: block;
    font-weight: ${fontWeight.semibold};
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  h2 {
    font-size: ${fontSize.page};
    font-weight: ${fontWeight.semibold};
  }

  h3 {
    font-size: ${fontSize.heading};
    font-weight: ${fontWeight.semibold};
  }

  .subtle,
  .label,
  .empty,
  .event span {
    color: var(--secondary-text-color);
    font-size: ${fontSize.secondary};
  }

  .icon-button,
  .command-button {
    align-items: center;
    background: var(--secondary-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    color: var(--primary-text-color);
    cursor: pointer;
    display: inline-flex;
    justify-content: center;
  }

  .icon-button {
    height: 40px;
    width: 40px;
  }

  .command-button {
    box-sizing: border-box;
    align-self: center;
    font: inherit;
    line-height: 1.25;
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: var(--text-primary-color);
    flex: 0 1 auto;
    gap: 8px;
    min-width: 0;
    min-height: 38px;
    padding: 6px 12px;
  }

  .command-button span {
    min-width: 0;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .editor-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .command-button.primary {
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: var(--text-primary-color);
  }

  .command-button.secondary {
    background: var(--secondary-background-color);
    border-color: var(--divider-color);
    color: var(--primary-text-color);
  }

  .command-button.success {
    background: var(--success-color, #2e7d32);
    border-color: var(--success-color, #2e7d32);
    color: var(--text-primary-color);
  }

  .icon-button.success {
    background: var(--success-color, #2e7d32);
    border-color: var(--success-color, #2e7d32);
    color: var(--text-primary-color);
  }

  .icon-button.primary {
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: var(--text-primary-color);
  }

  .command-button.warning {
    background: color-mix(in srgb, var(--warning-color, #f9a825) 16%, var(--card-background-color));
    border-color: color-mix(in srgb, var(--warning-color, #f9a825) 55%, var(--divider-color));
    color: var(--primary-text-color);
  }

  .command-button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .icon-button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .icon-button.danger {
    background: var(--error-color, #c62828);
    border-color: var(--error-color, #c62828);
  }

  .command-button.danger {
    background: var(--error-color, #c62828);
    border-color: var(--error-color, #c62828);
  }

  .icon-button.danger,
  .command-button.danger {
    color: var(--text-primary-color);
  }

  .command-button.compact {
    font-size: ${fontSize.action};
    font-weight: ${fontWeight.medium};
    min-height: ${compactCommandHeight};
    padding: 4px 10px;
  }

  @media (any-pointer: coarse) {
    .command-button,
    .command-button.compact { min-height: ${touchCommandHeight}; }
  }
`;
