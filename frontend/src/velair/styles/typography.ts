import { css } from "lit";

// Use the role, even when two roles currently share a size. Lit expands these
// values in each stylesheet, including cards mounted outside the sidebar.
export const fontSize = {
  page: css`20px`,
  dialog: css`18px`,
  heading: css`16px`,
  section: css`14px`,
  body: css`14px`,
  action: css`13px`,
  secondary: css`12px`,
  compact: css`11px`,
  chart: css`10px`,
  rangeLabel: css`9px`,
  rangeLabelNarrow: css`8px`,
  metric: css`18px`,
  touch: css`16px`,
} as const;

export const fontWeight = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const;

// Keep HA's typeface. Native buttons otherwise use their browser's default
// font, and <small> compounds its relative size inside compact containers.
export const typographyBase = css`
  :host {
    font-size: ${fontSize.body};
    font-weight: ${fontWeight.regular};
  }
  :where(button, input, select, textarea) {
    font-family: inherit;
    font-size: ${fontSize.body};
    font-weight: ${fontWeight.regular};
  }
  :where(strong, b, h1, h2, h3, h4, h5, h6) { font-weight: ${fontWeight.semibold}; }
  :where(small) { font-size: ${fontSize.secondary}; }
`;
