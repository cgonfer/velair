import { describe, expect, it } from "vitest";
import { activePanelShortcut, panelShortcuts, type PanelNavigationPreferences } from "../../src/velair/domain/panel-navigation";
import { panelDestination } from "../../src/velair/domain/panel-routes";

const preferences: PanelNavigationPreferences = {
  pinned_views: ["modes", "comfort"],
  groups: {
    schedules: { mode: "second", default_subsection: "default" },
    templates: { mode: "both", default_subsection: "presets" },
  },
  introduction: "ineligible",
  show_intro: false,
};

describe("panel shortcuts", () => {
  it("keeps Overview first and uses the committed order across group modes", () => {
    const shortcuts = panelShortcuts({ ...preferences, tab_order: ["templates", "comfort", "schedules", "modes"] });
    expect(shortcuts.map(shortcut => shortcut.id)).toEqual(["overview", "templates", "comfort", "schedules-profiles", "modes"]);
    expect(shortcuts[1].destination).toEqual(panelDestination("templates", "presets"));
    expect(activePanelShortcut(shortcuts, panelDestination("templates", "templates"))).toBe(shortcuts[1]);
    expect(activePanelShortcut(shortcuts, panelDestination("schedules", "default"))).toBeUndefined();
  });

  it("uses the established order for old preferences and ignores stale order entries", () => {
    expect(panelShortcuts(preferences).map(shortcut => shortcut.id))
      .toEqual(["overview", "schedules-profiles", "modes", "templates", "comfort"]);
    expect(panelShortcuts({ ...preferences, tab_order: ["comfort", "comfort", "settings"] }).map(shortcut => shortcut.id))
      .toEqual(["overview", "comfort", "schedules-profiles", "modes", "templates"]);
  });
});
