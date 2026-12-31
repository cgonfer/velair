import { css } from "lit";

export const draftActionFooterStyles = css`
  .draft-action-footer {
    align-items: center;
    border-block-start: 1px solid var(--divider-color);
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    justify-content: flex-end;
    margin-block-start: 16px;
    min-width: 0;
    padding-block: 10px;
  }

  .draft-action-footer-anchor { block-size: 0; display: block; pointer-events: none; }
  .draft-action-footer .draft-action-primary { max-width: 100%; white-space: normal; width: auto; }
  .draft-action-feedback { flex: 0 0 100%; margin: 0; min-width: 0; overflow-wrap: anywhere; }

  .draft-action-footer[data-floating] {
    border-block-start-color: transparent;
    bottom: max(var(--velair-draft-action-inset, 8px), env(safe-area-inset-bottom));
    isolation: isolate;
    position: sticky;
    z-index: 5;
  }

  .draft-action-footer[data-floating]::before {
    background: var(--card-background-color, var(--primary-background-color));
    box-shadow: 0 -7px 14px -10px color-mix(in srgb, var(--primary-text-color) 30%, transparent);
    content: "";
    inset-block: 0 calc(0px - max(8px, env(safe-area-inset-bottom)));
    inset-inline: calc(0px - var(--velair-draft-action-bleed, 0px));
    pointer-events: none;
    position: absolute;
    z-index: -1;
  }

  .draft-action-footer .group-save-summary-list {
    max-height: min(20dvh, 128px);
    overflow: auto;
    overscroll-behavior: contain;
  }

  @media (max-width: 600px) {
    .draft-action-footer .draft-action-primary, .draft-action-footer > button { min-height: 44px; }
    .draft-action-footer:not(:has(> button + button)) .draft-action-primary { width: 100%; }
    .draft-action-footer:has(> button + button) > button { flex: 1 1 auto; }
  }
`;
