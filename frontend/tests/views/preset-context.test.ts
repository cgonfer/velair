// @vitest-environment jsdom

import { render } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { renderPresetReference } from "../../src/velair/views/preset-reference";
import { translate } from "../../src/velair/i18n";
import type { TranslationKey } from "../../src/velair/translations";

const t = (key: TranslationKey, values?: Record<string, string | number>) => translate("en", key, values);

afterEach(() => {
  document.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
  document.body.replaceChildren();
});

describe("informational Velair preset identity", () => {
  it("uses its own icon as a translated accessible disclosure without visible name", () => {
    const container = document.createElement("div");
    render(renderPresetReference(t, { preset_key: "comfort", preset_name: "Evening comfort" }), container);
    expect(container.querySelector("button")?.textContent?.trim()).toBe("");
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Preset: Evening comfort");
    expect(container.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:thermometer-lines");
    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(container.querySelector(".mode-chip, .overview-zone-profile, .preset-reference-label")).toBeNull();
  });

  it.each([undefined, {}, { preset_key: "comfort" }, { preset_name: "Comfort" }, { preset_mode: "comfort" }])(
    "omits an absent or incomplete reference instead of inferring it from native preset data: %j", (identity) => {
      const container = document.createElement("div");
      render(renderPresetReference(t, identity), container);
      expect(container.textContent).toBe("");
      expect(container.querySelector("ha-icon")).toBeNull();
    },
  );

  it("groups name and stable key as one diagnostic value", () => {
    const container = document.createElement("div");
    render(renderPresetReference(t, { preset_key: "weekday_evening", preset_name: "Evening comfort" }, { variant: "detail" }), container);
    expect(container.querySelectorAll(".preset-reference")).toHaveLength(1);
    expect(container.querySelector("code")?.textContent).toBe("weekday_evening");
    expect(container.textContent).toContain("Evening comfort");
    expect(container.querySelectorAll("button")).toHaveLength(1);
  });

  it("keeps nominal clarification in the icon help", () => {
    const container = document.createElement("div");
    render(renderPresetReference(t, { preset_key: "comfort", preset_name: "Comfort" }, { nominal: "Target: 21 °C" }), container);
    expect(container.querySelector(".preset-reference-icon")).not.toBeNull();
    expect(container.textContent).toContain("Target: 21 °C");
    expect(container.querySelector("code")).toBeNull();
  });

  it("renders renamed and long names as plain text and does not expose the automation key", () => {
    const container = document.createElement("div");
    const identity = { preset_key: "stable_key", preset_name: "<Comfort> for a long winter evening in the living room" };
    render(renderPresetReference(t, identity), container);
    expect(container.textContent).toContain(identity.preset_name);
    expect(container.textContent).not.toContain(identity.preset_key);
    expect(container.querySelector("comfort")).toBeNull();
    expect(container.querySelector("button")?.textContent?.trim()).toBe("");
    document.body.append(container);
    container.querySelector("button")!.click();
    expect(container.querySelector('[role="tooltip"]')?.classList.contains("visible")).toBe(true);
    render(renderPresetReference(t, { ...identity, preset_name: "Renamed comfort" }), container);
    expect(container.textContent).toContain("Renamed comfort");
    expect(container.textContent).not.toContain("long winter");
    expect(container.querySelector('[role="tooltip"]')?.classList.contains("visible")).toBe(false);
  });
});
