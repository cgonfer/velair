import { css } from "lit";

export function selectDurationText(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  input.select();
  if (event.type !== "click") return;
  const value = input.value;
  // WebKit can place the caret after the first tap's click handlers have run.
  input.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (input.matches(":focus") && input.value === value
      && (input.selectionStart !== 0 || input.selectionEnd !== value.length)) input.select();
  });
}

export const quickBoostDurationStyles = css`
  .quick-boost-duration {
    display: inline-flex;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--surface);
    color: var(--secondary-text-color);
  }
  .quick-boost-duration:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .quick-boost-duration[data-invalid] { border-color: var(--red); }
  .quick-boost-duration label {
    display: flex;
    align-items: baseline;
    justify-content: center;
    box-sizing: border-box;
    min-width: 44px;
    padding-inline: 5px 8px;
    position: relative;
    font-size: .75rem;
    line-height: 1.15;
  }
  .quick-boost-duration label + label::before {
    content: "";
    position: absolute;
    inset-block: 9px;
    inset-inline-start: 0;
    border-inline-start: 1px solid var(--line);
  }
  .quick-boost-duration input {
    box-sizing: border-box;
    width: 2.5ch;
    height: var(--choice-height);
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--gold);
    font-size: max(16px, 1rem);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .quick-boost-duration input[maxlength="3"] { width: 3.2ch; }
  .quick-boost-duration input:focus-visible { outline-offset: -3px; }
`;
