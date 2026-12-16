import { css } from "lit";

export const libraryOrderStyles = css`
  .library-selectable-item { cursor: pointer; }
  .library-selectable-item:has(> button.template-item-main:disabled),
  .library-selectable-item > button.template-item-main:disabled { cursor: default; }
  /* Match the existing identity column in every library. The 44px-wide targets
     extend into the row padding and gap without overlapping selection. */
  .template-library .template-item.library-order-item:has(> .library-order-controls),
  .preset-library .template-item.library-order-item:has(> .library-order-controls),
  .template-library .template-item.library-order-with-icon {
    grid-template-columns: 28px minmax(0, 1fr) auto;
    gap: 8px;
  }
  .library-order-controls { display: grid; grid-template-columns: 28px; align-content: center; justify-items: center; gap: 0; width: 28px; }
  .library-order-controls .library-order-button {
    background: transparent; border-color: transparent; color: var(--secondary-text-color);
    box-sizing: border-box; height: 28px; min-height: 28px; width: 44px; padding: 0 8px;
    position: relative; isolation: isolate;
  }
  /* Inset only the feedback surface so the full target remains easy to press. */
  .library-order-controls .library-order-button::before {
    content: ""; position: absolute; inset: 0 4px; border-radius: inherit;
    pointer-events: none; z-index: -1;
  }
  @media (any-hover: hover) {
    .library-order-controls .library-order-button:hover:not(:disabled) {
      color: var(--primary-color);
    }
    .library-order-controls .library-order-button:hover:not(:disabled)::before {
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    }
  }
  .library-order-controls .library-order-button:focus-visible {
    color: var(--primary-color); outline: none;
  }
  .library-order-controls .library-order-button:focus-visible::before {
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    outline: 2px solid var(--primary-color); outline-offset: -3px;
  }
  .library-order-controls .library-order-button:active:not(:disabled) {
    color: var(--primary-color);
  }
  .library-order-controls .library-order-button:active:not(:disabled)::before {
    background: color-mix(in srgb, var(--primary-color) 24%, transparent);
  }
  .library-order-controls .library-order-button:disabled { opacity: 0.35; }
  /* Fine pointers need only the compact glyph pair. Touch layouts keep the
     larger targets while preserving the same visual arrow spacing. */
  @media (any-pointer: coarse) {
    .library-order-controls .library-order-button { height: 44px; min-height: 44px; padding: 8px; }
    .library-order-controls [data-direction="up"] > ha-icon { transform: translateY(8px); }
    .library-order-controls [data-direction="down"] > ha-icon { transform: translateY(-8px); }
  }

  .library-item-leading {
    align-self: start; display: grid; grid-template-columns: 28px;
    justify-items: center; padding-block-start: 2px; width: 28px;
  }
  .library-item-leading-icon {
    --mdc-icon-size: 24px; display: flex; align-items: center;
    justify-content: center; height: 24px; width: 28px;
    color: var(--secondary-text-color);
  }
  .library-item-leading > .library-order-controls { margin-block-start: 12px; }
  @media (any-pointer: coarse) {
    .library-item-leading > .library-order-controls { margin-block-start: 6px; }
  }
  .profile-list .library-item-leading-icon {
    color: var(--profile-item-accent, var(--primary-color));
  }
  .mode-item.library-order-with-icon .library-item-leading { padding-block-start: 10px; }
  .mode-item.library-order-with-icon .library-item-leading-icon { --mdc-icon-size: 19px; height: 19px; }
  .mode-item.library-order-with-icon > .mode-item-main { align-self: start; }
  .library-order-with-icon > .profile-item-main,
  .mode-item.library-order-with-icon .mode-item-identity {
    grid-template-columns: minmax(0, 1fr); gap: 0;
  }
  .mode-item.library-order-with-icon .mode-profile-avatars { padding-left: 0; }
`;
