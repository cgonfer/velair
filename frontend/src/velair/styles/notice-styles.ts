import { css } from "lit";
import { fontWeight } from "./typography";
import { NOTICE_AUTO_DISMISS_MS } from "../constants";

export const noticeStyles = css`
  .notice-stack {
    box-sizing: border-box;
    display: grid;
    gap: 8px;
    width: 100%;
  }

  .notice-stack.floating {
    --notice-sidebar-width: var(--ha-sidebar-width, var(--mdc-drawer-width, 0px));
    bottom: max(calc(16px + var(--velair-draft-action-clearance, 0px)), env(safe-area-inset-bottom));
    inset-inline: var(--notice-sidebar-width) 0;
    margin-inline: auto;
    max-height: calc(100dvh - 32px - env(safe-area-inset-bottom) - var(--velair-draft-action-clearance, 0px));
    overflow: auto;
    position: fixed;
    width: min(348px, calc(100% - var(--notice-sidebar-width) - 32px));
    z-index: 1000;
  }

  .notice-stack.contextual {
    margin: 0;
    max-width: none;
  }

  .notice-row {
    display: grid;
    grid-template-rows: 1fr;
    opacity: 1;
    transition: grid-template-rows 140ms ease, opacity 140ms ease, transform 160ms ease;
  }

  .notice-row > .notice {
    min-height: 0;
  }

  .notice-row.entering {
    grid-template-rows: 0fr;
    opacity: 0;
    transform: translateY(6px);
  }

  .notice-row.leaving {
    grid-template-rows: 0fr;
    opacity: 0;
  }

  .notice {
    align-items: center;
    background: var(--secondary-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    box-shadow: var(--ha-card-box-shadow, 0 4px 18px rgba(0, 0, 0, 0.18));
    box-sizing: border-box;
    display: flex;
    gap: 10px;
    justify-content: space-between;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    padding: 12px;
    position: relative;
    width: 100%;
  }

  .notice > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .notice-close {
    align-items: center;
    background: transparent;
    border: 0;
    color: currentColor;
    cursor: pointer;
    display: inline-flex;
    flex: 0 0 auto;
    height: 28px;
    justify-content: center;
    padding: 0;
    width: 28px;
  }

  .notice-close ha-icon {
    --mdc-icon-size: 18px;
  }

  .notice.error {
    background: color-mix(in srgb, var(--error-color) 12%, transparent);
    border-color: var(--error-color);
  }

  .notice.success {
    background: color-mix(in srgb, var(--success-color) 12%, transparent);
    border-color: var(--success-color);
    padding-bottom: 16px;
  }

  .notice-stack.floating .notice {
    --notice-accent: var(--success-color, #2e7d32);
    --notice-surface: var(--secondary-background-color, var(--card-background-color, var(--primary-background-color)));
    background: var(--notice-surface);
    background-color: rgb(from var(--notice-surface) r g b / 1);
    border-color: var(--divider-color);
    border-radius: 10px;
    color: var(--primary-text-color);
    display: grid;
    font-weight: ${fontWeight.medium};
    grid-template-columns: 24px minmax(0, 1fr) 44px;
    min-height: 58px;
    padding: 6px 6px 9px 14px;
  }

  .notice-stack.floating .notice.error {
    --notice-accent: var(--error-color, #c62828);
  }

  .notice-mark {
    display: grid;
    place-items: center;
    inline-size: 24px;
    block-size: 24px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--notice-accent) 15%, transparent);
    color: var(--notice-accent);
  }

  .notice-mark ha-icon {
    --mdc-icon-size: 16px;
  }

  .notice-stack.floating .notice-close {
    border-radius: 7px;
    color: var(--secondary-text-color);
    width: 44px;
    height: 44px;
  }

  .notice-stack.floating .notice-close:is(:hover, :focus-visible) {
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--primary-text-color);
  }

  .notice-progress-track {
    background: var(--divider-color);
    border-radius: 2px;
    bottom: 6px;
    height: 3px;
    inset-inline: 12px;
    overflow: hidden;
    position: absolute;
  }

  .notice-progress-fill {
    animation: velair-notice-countdown ${NOTICE_AUTO_DISMISS_MS}ms linear both;
    background: var(--notice-accent);
    border-radius: inherit;
    height: 100%;
    transform-origin: left center;
  }

  .notice-progress-fill:dir(rtl) {
    transform-origin: right center;
  }

  @keyframes velair-notice-countdown {
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
  }

  @media (prefers-reduced-motion: reduce) {
    .notice-row {
      transition-duration: 0ms;
    }
  }

  @media (forced-colors: active) {
    .notice-progress-fill {
      forced-color-adjust: none;
      background: Highlight;
    }
  }
`;
