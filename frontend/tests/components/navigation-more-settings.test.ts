// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PanelNavigationPreferences, PanelNavigationUpdate } from "../../src/velair/domain/panel-navigation";
import { VelairNavigationMoreSettings } from "../../src/velair/views/navigation-more-settings";

const preferences: PanelNavigationPreferences = {
  pinned_views: [],
  groups: {
    schedules: { mode: "first", default_subsection: "default" },
    templates: { mode: "none", default_subsection: "templates" },
  },
  introduction: "ineligible",
  show_intro: false,
  more_shortcuts: [],
};

afterEach(() => document.body.replaceChildren());

describe("More settings", () => {
  it("offers the same settings inline when a browser cannot open the modal", async () => {
    const trigger = document.createElement("button");
    const settings = new VelairNavigationMoreSettings();
    settings.preferences = preferences;
    document.body.append(trigger, settings);
    await settings.updateComplete;
    const root = settings.shadowRoot!;
    const dialog = root.querySelector("dialog")!;
    const update = vi.fn<(event: CustomEvent<PanelNavigationUpdate>) => void>();
    settings.addEventListener("velair-navigation-update", update as EventListener);
    Object.defineProperty(dialog, "showModal", { value: () => { throw new Error("Modal unavailable"); } });

    await settings.open(trigger);
    expect(dialog.open).toBe(true);
    expect(dialog.hasAttribute("data-inline")).toBe(true);
    expect(root.activeElement).toBe(root.querySelector(".close"));
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe("No shortcuts yet.");
    expect(dialog.querySelectorAll(".order-hint")).toHaveLength(1);

    const format = root.querySelectorAll<HTMLButtonElement>(".segments button")[3];
    format.click();
    expect(update.mock.calls[0][0].detail).toEqual({ operation: "set_more_display", display: "icon" });
    expect(format.getAttribute("aria-pressed")).toBe("false");
    settings.preferences = { ...preferences, more_display: "icon" };
    await settings.updateComplete;
    expect(format.getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".header-preview .navigation-more")?.getAttribute("aria-label")).toBe("More");
    expect(root.querySelector(".header-preview .navigation-more span")).toBeNull();

    format.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});
