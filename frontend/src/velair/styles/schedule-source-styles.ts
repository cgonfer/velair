import { css } from "lit";
import { fontSize } from "./typography";

export const scheduleSourceStyles = css`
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
    font-size: ${fontSize.secondary};
    line-height: 1.35;
  }

  @media (max-width: 600px) {
    .schedule-source-selector {
      grid-template-columns: minmax(0, 1fr);
    }
  }
`;
