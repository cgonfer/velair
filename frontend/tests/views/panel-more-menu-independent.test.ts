// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VelairPanel } from "../../src/velair/views/panel";
import type { HomeAssistant } from "../../src/velair/types";
import { TRANSLATIONS } from "../../src/velair/translations";

class MoreMenuTestPanel extends VelairPanel {}
customElements.define("more-menu-test-panel", MoreMenuTestPanel);

function shadowRoots(context: ParentNode): ParentNode[] {
  return [context, ...Array.from(context.querySelectorAll("*")).flatMap(el =>
    el.shadowRoot ? shadowRoots(el.shadowRoot) : [])];
}

function control(context: ParentNode, name: string) {
  return shadowRoots(context).flatMap(root => Array.from(root.querySelectorAll<HTMLElement>("a, button")))
    .find(el => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name);
}

function popup(panel: VelairPanel) {
  return shadowRoots(panel.shadowRoot!).map(root => root.querySelector<HTMLDialogElement>("dialog[open]"))
    .find(dialog => dialog != null);
}

function backend(moreShortcuts: string[]) {
  const preferences = {
    pinned_views: ["comfort"],
    tab_order: ["comfort", "templates", "schedules"],
    tab_display: { comfort: "icon" },
    groups: {
      schedules: { mode: "first", default_subsection: "default" },
      templates: { mode: "both", default_subsection: "presets" },
    },
    introduction: "completed",
    show_intro: false,
    pin_hint_seen: true,
    more_shortcuts: moreShortcuts,
  };
  const save = vi.fn(async (_shortcut: string, _shown: boolean) => undefined);
  const send = vi.fn(async (message: Record<string, unknown>) => {
    const { type } = message;
    if (type === "velair/get_panel_navigation") return { ...preferences };
    if (type === "velair/update_panel_navigation" && message.operation === "set_more_shortcut") {
      const { shortcut, shown } = message as { shortcut: string; shown: boolean };
      await save(shortcut, shown);
      preferences.more_shortcuts = shown
        ? [...new Set([...preferences.more_shortcuts, shortcut])]
        : preferences.more_shortcuts.filter(id => id !== shortcut);
      return { ...preferences };
    }
    return {};
  });
  return { send, save };
}

async function openPanel(mock: ReturnType<typeof backend>, language = "en") {
  window.history.replaceState(null, "", "/velair/comfort");
  const panel = document.createElement("more-menu-test-panel") as VelairPanel;
  panel.hass = {
    language,
    user: { id: "alice" },
    connection: { sendMessagePromise: mock.send, subscribeMessage: async () => () => undefined },
  } as unknown as HomeAssistant;
  panel.narrow = true;
  document.body.append(panel);
  await vi.waitFor(() => expect(panel.shadowRoot?.querySelector('[panel="comfort"]')?.getAttribute("data-display")).toBe("icon"));
  return panel;
}

function openMore(panel: VelairPanel, label = "More") {
  const toolbar = panel.shadowRoot!.querySelector(".toolbar")!;
  const tabs = panel.shadowRoot!.querySelector("ha-tab-group")!;
  const more = control(toolbar, label);
  expect(more).toBeDefined();
  expect(control(tabs, label)).toBeUndefined();
  more!.click();
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("Velair panel More menu acceptance", () => {
  it("keeps the active tab underneath and routes the uncovered half of a group", async () => {
    const panel = await openPanel(backend([
      "schedules/default", "schedules/profiles", "templates/templates", "templates/presets", "comfort", "settings",
    ]));
    const card = panel.shadowRoot!.querySelector("velair-panel-card")!;
    openMore(panel);
    await vi.waitFor(() => expect(popup(panel)).toBeDefined());

    expect(panel.shadowRoot!.querySelector('ha-tab-group-tab[active]')?.getAttribute("panel")).toBe("comfort");
    expect(card.closest("section")?.hidden).toBe(false);
    expect(panel.shadowRoot!.querySelector("velair-panel-card")).toBe(card);
    const dialog = popup(panel)!;
    expect(dialog.querySelectorAll("h3")).toHaveLength(0);
    expect(Array.from(dialog.querySelectorAll(".shortcut"), item => item.textContent?.trim())).toEqual([
      "Profile schedules", "Settings",
    ]);
    expect(control(dialog, "Comfort")).toBeUndefined();
    expect(control(dialog, "Default schedules")).toBeUndefined();
    expect(control(dialog, "Templates")).toBeUndefined();
    expect(control(dialog, "Climate presets")).toBeUndefined();
    expect(control(dialog, "Settings")).toBeDefined();

    control(dialog, "Profile schedules")!.click();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/velair/schedules/profiles"));
    expect(popup(panel)).toBeUndefined();
  });

  it.each([5, 6])("groups %i visible shortcuts only when the flat list limit is exceeded", async count => {
    const shortcuts = ["schedules/profiles", "modes", "planned-return", "sensors", "preconditioning", "room-groups"];
    const panel = await openPanel(backend(shortcuts.slice(0, count)));
    openMore(panel);
    await vi.waitFor(() => expect(popup(panel)).toBeDefined());
    const dialog = popup(panel)!;
    expect(dialog.querySelectorAll(".shortcut")).toHaveLength(count);
    const headings = Array.from(dialog.querySelectorAll("h3"), item => item.textContent);
    expect(headings).toEqual(count === 5 ? [] : ["Routines and schedules", "Temperature and comfort", "Equipment"]);
  });

  it.each([undefined, () => { throw new DOMException("Modal unavailable", "InvalidStateError"); }, () => {}])(
    "opens the reachable catalog when the native dialog cannot open (%s)", async showModal => {
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", { value: showModal, configurable: true });
      const panel = await openPanel(backend(["settings"]));
      openMore(panel);
      await vi.waitFor(() => expect(window.location.pathname).toBe("/velair/more"));
      expect(popup(panel)).toBeUndefined();
      const settings = () => panel.shadowRoot!.querySelector("velair-navigation-catalog")?.shadowRoot
        ?.querySelector<HTMLButtonElement>('[data-destination="settings"]');
      await vi.waitFor(() => expect(settings()).toBeDefined());
      settings()!.click();
      expect(window.location.pathname).toBe("/velair/settings");
    },
  );

  it("dismisses an empty quick menu in place and still opens the full catalog", async () => {
    const panel = await openPanel(backend([]), "es");
    openMore(panel, "Más");
    await vi.waitFor(() => expect(popup(panel)).toBeDefined());
    const dialog = popup(panel)!;
    expect(dialog.querySelector("h2")?.textContent).toBe("Accesos rápidos");
    expect(control(dialog, "Ajustes")).toBeUndefined();
    expect(control(dialog, "Planificaciones de Perfiles")).toBeUndefined();
    expect(control(dialog, "Personalizar menú")).toBeDefined();
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe(
      TRANSLATIONS.es.navigationMoreEmpty,
    );

    control(dialog, "Cerrar")!.click();
    await vi.waitFor(() => expect(popup(panel)).toBeUndefined());
    expect(window.location.pathname).toBe("/velair/comfort");

    openMore(panel, "Más");
    await vi.waitFor(() => expect(popup(panel)).toBeDefined());
    control(popup(panel)!, "Personalizar menú")!.click();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/velair/more"));
    expect(popup(panel)).toBeUndefined();
    const catalog = panel.shadowRoot!.querySelector("velair-navigation-catalog");
    expect(catalog).toBeDefined();
    await vi.waitFor(() => expect(catalog?.shadowRoot?.textContent).toContain("Tu menú de Velair"));
    expect(catalog?.shadowRoot?.textContent).toContain("Planificaciones de Perfiles");
    expect(catalog?.shadowRoot?.textContent).toContain("Ajustes");
  });

  it("publishes a catalog More edit after backend confirmation and loads it after remount", async () => {
    const mock = backend([]);
    let rejectSave!: (error: Error) => void;
    mock.save.mockImplementationOnce(() => new Promise<undefined>((_resolve, reject) => { rejectSave = reject; }));
    const panel = await openPanel(mock);
    openMore(panel);
    await vi.waitFor(() => expect(popup(panel)).toBeDefined());
    control(popup(panel)!, "Customize menu")!.click();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/velair/more"));

    const catalog = panel.shadowRoot!.querySelector("velair-navigation-catalog")!;
    const settings = () => catalog.shadowRoot?.querySelector<HTMLButtonElement>('[data-more-shortcut="settings"]');
    await vi.waitFor(() => expect(settings()?.getAttribute("aria-pressed")).toBe("false"));
    settings()!.click();
    await vi.waitFor(() => expect(settings()?.disabled).toBe(true));
    expect(settings()?.getAttribute("aria-pressed")).toBe("false");
    expect(mock.send).toHaveBeenCalledWith({
      type: "velair/update_panel_navigation", operation: "set_more_shortcut", shortcut: "settings", shown: true,
    });

    rejectSave(new Error("Disk unavailable"));
    await vi.waitFor(() => expect(catalog.shadowRoot?.textContent).toContain("Could not save your navigation preference."));
    expect(settings()?.getAttribute("aria-pressed")).toBe("false");
    settings()!.click();
    await vi.waitFor(() => expect(settings()?.getAttribute("aria-pressed")).toBe("true"));
    openMore(panel);
    await vi.waitFor(() => expect(popup(panel) && control(popup(panel)!, "Settings")).toBeDefined());

    panel.remove();
    const reopened = await openPanel(mock);
    openMore(reopened);
    await vi.waitFor(() => expect(popup(reopened) && control(popup(reopened)!, "Settings")).toBeDefined());
  });
});
