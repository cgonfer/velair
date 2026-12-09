// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { VelairPanel } from "../../src/velair/views/panel";
import type { HomeAssistant } from "../../src/velair/types";

customElements.define("velair-menu-binding-test", class extends VelairPanel {});

type MenuButton = HTMLElement & { hass?: HomeAssistant; narrow?: boolean };

afterEach(() => {
  document.querySelectorAll("velair-menu-binding-test").forEach(panel => panel.remove());
});

describe("panel native menu bindings", () => {
  it.each([false, true])("passes HA the panel's initial narrow state (%s)", async narrow => {
    const panel = document.createElement("velair-menu-binding-test") as VelairPanel;
    panel.narrow = narrow;
    document.body.append(panel);
    await panel.updateComplete;

    expect(panel.shadowRoot!.querySelector<MenuButton>("ha-menu-button")!.narrow).toBe(narrow);
  });

  it("updates HA inputs without replacing the native menu control", async () => {
    const panel = document.createElement("velair-menu-binding-test") as VelairPanel;
    document.body.append(panel);
    await panel.updateComplete;
    const menu = panel.shadowRoot!.querySelector<MenuButton>("ha-menu-button")!;

    const hass = { language: "en" } as HomeAssistant;
    panel.hass = hass;
    panel.narrow = true;
    await panel.updateComplete;
    expect(menu.hass).toBe(hass);
    expect(menu.narrow).toBe(true);

    const updatedHass = { language: "es" } as HomeAssistant;
    panel.hass = updatedHass;
    panel.narrow = false;
    await panel.updateComplete;
    expect(menu.hass).toBe(updatedHass);
    expect(menu.narrow).toBe(false);
    expect(panel.shadowRoot!.querySelectorAll("ha-menu-button")).toHaveLength(1);
    expect(panel.shadowRoot!.querySelector("ha-menu-button")).toBe(menu);
  });

  it("leaves menu visibility to HA at every responsive breakpoint", () => {
    const menuRules = [...VelairPanel.styles.cssText.matchAll(/ha-menu-button\s*\{([^}]*)\}/g)];
    expect(menuRules.length).toBeGreaterThan(0);
    for (const [, declarations] of menuRules) {
      expect(declarations).not.toMatch(/(?:display|visibility|opacity)\s*:/);
    }
  });
});
