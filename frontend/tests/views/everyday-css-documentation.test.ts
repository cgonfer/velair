// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { everydayClimateStyles } from "../../src/velair/styles/everyday-climate-styles";

const guide = readFileSync(resolve("../docs/user/usage.md"), "utf8");
const examples = [...guide.matchAll(/```yaml\r?\n([\s\S]*?)\r?\n```/g)]
  .map(([, yaml]) => yaml)
  .filter(yaml => /^card_mod:/m.test(yaml))
  .map(yaml => parse(yaml));
const variables = new Set(everydayClimateStyles.cssText.match(/--velair-everyday-[a-z-]+/g));

describe("Everyday card-mod documentation", () => {
  it("lists the public style variables used in the card", () => {
    const documented = [...guide.matchAll(/^\| `(--velair-everyday-[a-z-]+)` \|/gm)].map(([, name]) => name);
    expect(new Set(documented)).toEqual(variables);
  });

  it("provides reusable YAML with valid ha-card rules and supported property names", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
    expect(examples).toContainEqual(expect.objectContaining({ type: "custom:velair-card", view: "climate-everyday" }));
    for (const example of examples) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(example.card_mod.style);
      const rule = sheet.cssRules[0] as CSSStyleRule;
      expect(rule.selectorText).toBe("ha-card");
      expect(rule.style.length).toBeGreaterThan(0);
      for (const property of Array.from(rule.style)) {
        expect(variables.has(property), property).toBe(true);
        expect(rule.style.getPropertyValue(property).trim()).not.toBe("");
      }
    }
  });
});
