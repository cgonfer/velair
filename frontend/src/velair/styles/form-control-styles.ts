import { css } from "lit";
import { fontSize, fontWeight } from "./typography";

export const formControlStyles = css`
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

  input,
  select,
  .select-wrap > summary {
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    box-sizing: border-box;
    color: var(--primary-text-color);
    font: inherit;
    font-size: ${fontSize.body};
    font-weight: ${fontWeight.regular};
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
`;
