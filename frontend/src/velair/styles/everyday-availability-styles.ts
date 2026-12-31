import { fontSize, fontWeight } from "./typography";
import { css } from "lit";

export const everydayAvailabilityStyles = css`
  .everyday-status {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 18px 12px;
    box-sizing: border-box;
    text-align: center;
    overflow-wrap: anywhere;
    text-wrap: balance;
    line-height: 1.4;
    color: var(--primary-text-color);
  }
  .everyday-status strong { font-size: ${fontSize.heading}; font-weight: ${fontWeight.semibold}; }
  .everyday-status > span { margin-top: 6px; color: var(--secondary-text-color); font-size: ${fontSize.secondary}; }
  .everyday-status img { margin-bottom: 10px; }
  .everyday-status > ha-icon {
    display: grid;
    place-items: center;
    --mdc-icon-size: 29px;
    width: 58px;
    height: 58px;
    margin-bottom: 12px;
    border-radius: 50%;
    color: var(--gold);
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
  .everyday-connection { min-block-size: var(--everyday-min-height); }
  .everyday-connection[data-loading] strong { font-size: ${fontSize.page}; }
  .everyday-connection:not([data-loading]) img { filter: grayscale(1); opacity: .73; }
  .everyday-connection button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    --mdc-icon-size: 19px;
    margin-top: 20px;
    padding: 8px 18px;
    min-height: 44px;
    border: 0;
    border-radius: 24px;
    font: inherit;
    font-weight: ${fontWeight.semibold};
    color: color-mix(in srgb, var(--primary-color) 72%, var(--primary-text-color));
    background: color-mix(in srgb, var(--primary-color) 13%, transparent);
    cursor: pointer;
  }
  .everyday-connection button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  .everyday-connection button:hover { background: color-mix(in srgb, var(--primary-color) 21%, transparent); }
  @media (prefers-reduced-motion: no-preference) {
    .everyday-status[data-loading] img { animation: everyday-pulse 2.6s ease-in-out infinite; }
    @keyframes everyday-pulse { 0%, 100% { opacity: .68; transform: scale(.94); } }
  }
`;
