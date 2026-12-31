import { describe, expect, it } from "vitest";

import { fontSize, fontWeight, typographyBase } from "../../src/velair/styles/typography";

describe("Velair typography", () => {
  it("uses the same base scale in native controls and standalone shadow roots", () => {
    expect(typographyBase.cssText).toContain(`font-size: ${fontSize.body.cssText};`);
    expect(typographyBase.cssText).toContain(`font-weight: ${fontWeight.regular};`);
    expect(typographyBase.cssText).toContain(`font-size: ${fontSize.secondary.cssText};`);
    expect(fontSize.section.cssText).toBe("14px");
    expect(fontSize.action.cssText).toBe("13px");
    expect(fontSize.compact.cssText).toBe("11px");
    expect(fontSize.touch.cssText).toBe("16px");
  });

  it("keeps literal text sizes and weights out of new component styles", () => {
    const sources = import.meta.glob("../../src/velair/**/*.ts", {
      eager: true, query: "?raw", import: "default",
    }) as Record<string, string>;
    const exceptions: string[] = [];
    for (const [file, source] of Object.entries(sources)) {
      for (const match of source.matchAll(/\bfont(?:-size|-weight)?\s*:\s*([.\d]+(?:rem|em|px)?|bold(?:er)?)\b/g)) {
        exceptions.push(`${file.split("/").pop()}: ${match[0]}`);
      }
    }
    // The two +/- glyphs and the unit relative to the adjustable setpoint.
    expect(exceptions.sort()).toEqual([
      "everyday-climate-styles.ts: font-size: .43em",
      "everyday-climate-styles.ts: font-size: 24px",
      "everyday-climate-styles.ts: font-size: 30px",
    ]);
  });
});
