// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import type { PanelNavigationPreferences, PanelNavigationUpdate } from "../../src/velair/domain/panel-navigation";
import type { PanelDestination } from "../../src/velair/domain/panel-routes";
import { translate } from "../../src/velair/i18n";
import { VelairNavigationCatalog } from "../../src/velair/views/navigation-catalog";

const preferences: PanelNavigationPreferences = {
  pinned_views: ["comfort"],
  groups: {
    schedules: { mode: "first", default_subsection: "default" },
    templates: { mode: "both", default_subsection: "presets" },
  },
  introduction: "ineligible",
  show_intro: false,
};

const nativeShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const nativeClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

function stubDialog() {
  const returnTargets = new WeakMap<HTMLDialogElement, HTMLElement>();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) {
    const focused = (this.getRootNode() as ShadowRoot).activeElement;
    if (focused instanceof HTMLElement) returnTargets.set(this, focused);
    this.open = true;
  } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function (this: HTMLDialogElement) {
    this.open = false;
    returnTargets.get(this)?.focus();
    returnTargets.delete(this);
    this.dispatchEvent(new Event("close"));
  } });
}

async function setup(prefs?: PanelNavigationPreferences) {
  const catalog = new VelairNavigationCatalog();
  catalog.preferences = prefs;
  document.body.append(catalog);
  await catalog.updateComplete;
  const root = catalog.shadowRoot!;
  const updates: PanelNavigationUpdate[] = [];
  const destinations: PanelDestination[] = [];
  catalog.addEventListener("velair-navigation-update", event => updates.push((event as CustomEvent<PanelNavigationUpdate>).detail));
  catalog.addEventListener("velair-panel-navigate", event => destinations.push((event as CustomEvent<PanelDestination>).detail));
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
  return { catalog, root, updates, destinations, button };
}

afterEach(() => {
  document.body.replaceChildren();
  if (nativeShowModal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", nativeShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (nativeClose) Object.defineProperty(HTMLDialogElement.prototype, "close", nativeClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

describe("navigation catalog", () => {
  it("configures More independently for unpinned views and grouped destinations", async () => {
    const confirmed = { ...preferences, more_shortcuts: ["sensors"] } satisfies PanelNavigationPreferences;
    const { catalog, updates, button } = await setup(confirmed);
    const sensors = button('[data-more-shortcut="sensors"]');
    const profiles = button('[data-more-shortcut="schedules/profiles"]');
    expect(sensors.getAttribute("aria-pressed")).toBe("true");
    expect(profiles.getAttribute("aria-pressed")).toBe("false");
    expect(sensors.textContent?.trim()).toBe("");
    expect(profiles.textContent?.trim()).toBe("");
    expect(sensors.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:view-grid");
    expect(profiles.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:view-grid-outline");
    expect(sensors.title).toBe("Remove from More");
    expect(profiles.title).toBe("Add to More");
    expect(button('[data-more-shortcut="schedules/default"]')).toBeNull();
    expect(button('[data-more-shortcut="comfort"]')).toBeNull();
    sensors.click();
    profiles.click();
    expect(updates).toEqual([
      { operation: "set_more_shortcut", shortcut: "sensors", shown: false },
      { operation: "set_more_shortcut", shortcut: "schedules/profiles", shown: true },
    ]);
    expect(sensors.getAttribute("aria-pressed")).toBe("true");
    catalog.preferences = { ...confirmed, more_shortcuts: ["schedules/profiles"] };
    await catalog.updateComplete;
    expect(sensors.getAttribute("aria-pressed")).toBe("false");
    expect(profiles.getAttribute("aria-pressed")).toBe("true");
    expect(sensors.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:view-grid-outline");
    expect(profiles.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:view-grid");
    expect(sensors.title).toBe("Add to More");
    expect(profiles.title).toBe("Remove from More");
    catalog.language = "es";
    await catalog.updateComplete;
    expect(sensors.title).toBe("Añadir a Más");
    expect(profiles.title).toBe("Quitar de Más");
  });

  it("keeps editor destinations available while preferences fail to load", async () => {
    const { catalog, root, updates, destinations, button } = await setup();
    let retries = 0;
    catalog.addEventListener("velair-navigation-retry", () => retries++);
    catalog.error = "navigationLoadError";
    await catalog.focusEntry();

    expect(root.activeElement).toBe(button('[data-destination="schedules/default"]'));
    expect(button('[data-pin-view="comfort"]').disabled).toBe(true);
    expect(button('[data-pin-group="templates"]').disabled).toBe(true);
    button('[data-pin-view="comfort"]').click();
    button('[data-destination="templates/presets"]').click();
    button('[role="status"] button').click();

    expect(updates).toEqual([]);
    expect(destinations).toEqual([{ view: "templates", subsection: "presets" }]);
    expect(retries).toBe(1);
  });

  it("requests an individual pin or removal and waits for saved preferences", async () => {
    const { catalog, updates, button } = await setup(preferences);
    const pin = button('[data-pin-view="sensors"]');
    const remove = button('[data-pin-view="comfort"]');
    pin.click();
    remove.click();

    expect(updates).toEqual([
      { operation: "pin", view: "sensors", pinned: true },
      { operation: "pin", view: "comfort", pinned: false },
    ]);
    expect(pin.getAttribute("aria-pressed")).toBe("false");
    expect(remove.getAttribute("aria-pressed")).toBe("true");

    catalog.preferences = { ...preferences, pinned_views: ["sensors"] };
    await catalog.updateComplete;
    expect(pin.getAttribute("aria-pressed")).toBe("true");
    expect(remove.getAttribute("aria-pressed")).toBe("false");
  });

  it("offers four group modes and closes the choices on Escape and outside pointer input", async () => {
    const { catalog, root, updates, button } = await setup(preferences);
    const trigger = button('[data-pin-group="schedules"]');
    const menu = root.querySelector<HTMLElement>('#pin-choices-schedules')!;
    trigger.click();
    await catalog.updateComplete;

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect([...menu.querySelectorAll('button')].map(choice => choice.dataset.pinChoice)).toEqual(["both", "first", "second", "none"]);
    const current = menu.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;
    expect(current.dataset.pinChoice).toBe("first");
    expect(root.activeElement).toBe(current);

    current.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await catalog.updateComplete;
    expect(menu.hidden).toBe(true);
    expect(root.activeElement).toBe(trigger);

    trigger.click();
    await catalog.updateComplete;
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    await catalog.updateComplete;
    expect(menu.hidden).toBe(true);

    trigger.click();
    await catalog.updateComplete;
    menu.querySelector<HTMLButtonElement>('[data-pin-choice="second"]')!.click();
    await catalog.updateComplete;
    expect(updates).toEqual([{ operation: "set_group", group: "schedules", mode: "second" }]);
    expect(menu.hidden).toBe(true);
  });

  it("selects a single starting destination while group links stay exact", async () => {
    const { catalog, root, updates, destinations, button } = await setup(preferences);
    const select = root.querySelector<HTMLSelectElement>('[data-default-section="templates"]')!;
    expect(root.querySelector('[data-default-section="schedules"]')).toBeNull();
    expect([...select.options].map(option => option.value)).toEqual(["templates", "presets"]);
    expect(select.value).toBe("presets");
    const change = () => {
      select.value = "templates";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    };

    change();
    expect(updates).toEqual([{ operation: "set_default", group: "templates", subsection: "templates" }]);
    catalog.saving = true;
    await catalog.updateComplete;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe("presets");
    change();
    expect(updates).toHaveLength(1);

    catalog.saving = false;
    catalog.error = "navigationSaveError";
    await catalog.updateComplete;
    expect(select.disabled).toBe(false);
    expect(select.value).toBe("presets");

    change();
    expect(updates).toHaveLength(2);
    catalog.preferences = { ...preferences, groups: { ...preferences.groups, templates: { mode: "both", default_subsection: "templates" } } };
    catalog.error = undefined;
    await catalog.updateComplete;
    expect(select.value).toBe("templates");
    button('[data-destination="templates/presets"]').click();
    expect(destinations).toEqual([{ view: "templates", subsection: "presets" }]);
  });

  it("describes all destinations while keeping the introduction preview focused on its example", async () => {
    const { catalog, root } = await setup(preferences);
    const destinations = [...root.querySelectorAll(".destination")];
    expect(destinations).toHaveLength(15);
    expect(destinations.every(destination => destination.querySelector("small")?.textContent?.trim())).toBe(true);

    catalog.previewView = "templates";
    await catalog.updateComplete;
    expect(root.querySelector("[data-order-tabs]")).toBeNull();
    expect(root.querySelector("#navigation-order-dialog")).toBeNull();
    expect(root.querySelectorAll(".destination")).toHaveLength(3);
  });

  it("puts the first-visit pin hint below the catalog description only when offered", async () => {
    const { catalog, root } = await setup(preferences);
    expect(root.querySelector(".catalog-hint")).toBeNull();
    catalog.showPinHint = true;
    await catalog.updateComplete;
    expect(root.querySelector(".catalog-header .catalog-description + .catalog-hint")?.textContent).toBe("Tap the pin to show a section as a tab.");
    catalog.previewView = "comfort";
    await catalog.updateComplete;
    expect(root.querySelector(".catalog-hint")).toBeNull();
  });

  it("previews reset in the same dialog, cancels and retries a failed save", async () => {
    stubDialog();
    const { catalog, root, updates, button } = await setup(preferences);
    const dialog = root.querySelector<HTMLDialogElement>("#navigation-order-dialog")!;
    button("[data-order-tabs]").click();
    button("[data-reset-tabs]").click();
    await catalog.updateComplete;
    expect(root.activeElement).toBe(button("[data-cancel-reset]"));
    expect([...dialog.querySelectorAll(".reset-preview li")].map(item => item.textContent))
      .toEqual(["Overview", "Schedules"]);
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    await catalog.updateComplete;
    expect(dialog.open).toBe(true);
    expect(updates).toEqual([]);
    expect(root.activeElement).toBe(button("[data-reset-tabs]"));

    button("[data-reset-tabs]").click();
    await catalog.updateComplete;
    button("[data-confirm-reset]").click();
    expect(updates).toEqual([{ operation: "reset" }]);
    catalog.saving = true;
    await catalog.updateComplete;
    expect(button("[data-confirm-reset]").disabled).toBe(true);
    catalog.error = "navigationSaveError";
    catalog.saving = false;
    await catalog.updateComplete;
    await catalog.updateComplete;
    expect(dialog.open).toBe(true);
    expect(button("[data-confirm-reset]").textContent?.trim()).toBe("Retry");
    expect(root.activeElement).toBe(button("[data-confirm-reset]"));
    button("[data-confirm-reset]").click();
    expect(updates).toEqual([{ operation: "reset" }, { operation: "reset" }]);
    catalog.error = undefined;
    catalog.preferences = { ...preferences, pinned_views: [], groups: {
      ...preferences.groups, templates: { mode: "none", default_subsection: "templates" },
    } };
    await catalog.updateComplete;
    expect(dialog.open).toBe(false);
    expect(root.activeElement).toBe(button("[data-order-tabs]"));
  });

  it("preserves focus that has already moved outside the dialog when close is delivered", async () => {
    stubDialog();
    const { root, button } = await setup(preferences);
    const tab = document.createElement("button");
    document.body.append(tab);
    const dialog = root.querySelector<HTMLDialogElement>("#navigation-order-dialog")!;
    button("[data-order-tabs]").click();

    dialog.open = false;
    tab.focus();
    dialog.dispatchEvent(new Event("close"));

    expect(document.activeElement === tab).toBe(true);
  });

  it("dismisses the reset preview on a backdrop press and preserves it while saving", async () => {
    stubDialog();
    const { catalog, root, updates, button } = await setup(preferences);
    const dialog = root.querySelector<HTMLDialogElement>("#navigation-order-dialog")!;
    dialog.getBoundingClientRect = () => new DOMRect(30, 30, 300, 240);
    const clickBackdrop = (start = 5) => {
      dialog.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: start, clientY: start }));
      dialog.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 }));
    };

    button("[data-order-tabs]").click();
    button("[data-reset-tabs]").click();
    await catalog.updateComplete;
    clickBackdrop(40);
    expect(dialog.open).toBe(true);
    clickBackdrop();
    await catalog.updateComplete;
    expect(dialog.open).toBe(false);
    expect(updates).toEqual([]);
    expect(root.activeElement).toBe(button("[data-order-tabs]"));

    button("[data-order-tabs]").click();
    button("[data-reset-tabs]").click();
    await catalog.updateComplete;
    button("[data-confirm-reset]").click();
    catalog.saving = true;
    await catalog.updateComplete;
    clickBackdrop();
    expect(dialog.open).toBe(true);
    expect(updates).toEqual([{ operation: "reset" }]);
  });

  it("offers appearance settings for Overview when it is the only visible tab", async () => {
    stubDialog();
    const { catalog, root, updates } = await setup();
    const trigger = () => root.querySelector<HTMLButtonElement>("[data-order-tabs]");
    expect(trigger()).toBeNull();
    catalog.preferences = {
      ...preferences, pinned_views: [],
      groups: {
        schedules: { mode: "none", default_subsection: "default" },
        templates: { mode: "none", default_subsection: "presets" },
      },
    };
    await catalog.updateComplete;
    expect(trigger()?.textContent?.trim()).toBe("Customize tabs…");
    const description = trigger()!.getAttribute("aria-describedby")!.split(" ")
      .map(id => root.getElementById(id)?.textContent);
    expect(description).toEqual(["Order and appearance", "Choose whether each tab shows an icon, text, or both."]);
    expect(trigger()?.parentElement?.previousElementSibling?.querySelector("h2")?.textContent?.trim()).toBe(translate("en", "navigationAllSections"));
    trigger()!.click();
    const dialog = root.querySelector<HTMLDialogElement>("#navigation-order-dialog")!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelectorAll("[data-order-tab]")).toHaveLength(1);
    expect(dialog.querySelector('[data-order-tab="overview"] [data-direction]')).toBeNull();
    const select = dialog.querySelector<HTMLSelectElement>('[data-tab-display="overview"]')!;
    expect([...select.options].map(option => option.value)).toEqual(["both", "icon", "text"]);
    expect(select.value).toBe("text");

    select.value = "icon";
    select.dispatchEvent(new Event("change"));
    expect(updates).toEqual([{ operation: "set_tab_display", tab: "overview", display: "icon" }]);
    expect(select.value).toBe("text");
    catalog.saving = true;
    await catalog.updateComplete;
    expect(select.disabled).toBe(true);
    catalog.preferences = { ...catalog.preferences, tab_display: { overview: "icon" } };
    catalog.saving = false;
    await catalog.updateComplete;
    expect(select.value).toBe("icon");
    expect(root.activeElement).toBe(select);

    select.value = "both";
    select.dispatchEvent(new Event("change"));
    catalog.saving = true;
    await catalog.updateComplete;
    catalog.saving = false;
    catalog.error = "navigationSaveError";
    await catalog.updateComplete;
    expect(select.value).toBe("icon");
    expect(root.activeElement).toBe(select);
  });

  it("keeps the confirmed order during writes and restores focus after movement or failure", async () => {
    stubDialog();
    const confirmed: PanelNavigationPreferences = { ...preferences, tab_order: ["comfort", "templates", "schedules"] };
    const { catalog, root, updates, destinations, button } = await setup(confirmed);
    const trigger = button("[data-order-tabs]");
    trigger.click();
    const dialog = root.querySelector<HTMLDialogElement>("#navigation-order-dialog")!;
    const rows = () => [...dialog.querySelectorAll<HTMLElement>("[data-order-tab]")].map(row => row.dataset.orderTab);
    const move = (tab: string, direction: "up" | "down") => button(`[data-order-tab="${tab}"] [data-direction="${direction}"]`);

    expect(dialog.open).toBe(true);
    expect(rows()).toEqual(["overview", "comfort", "templates", "schedules"]);
    expect(move("comfort", "up").disabled).toBe(true);
    expect(move("schedules", "down").disabled).toBe(true);
    move("templates", "up").click();
    expect(updates).toEqual([{ operation: "move_tab", tab: "templates", direction: "up" }]);
    expect(destinations).toEqual([]);
    catalog.saving = true;
    await catalog.updateComplete;
    expect(rows()).toEqual(["overview", "comfort", "templates", "schedules"]);
    expect([...dialog.querySelectorAll<HTMLButtonElement>("[data-direction]")].every(control => control.disabled)).toBe(true);

    catalog.preferences = { ...confirmed, tab_order: ["templates", "comfort", "schedules"] };
    catalog.saving = false;
    await catalog.updateComplete;
    expect(rows()).toEqual(["overview", "templates", "comfort", "schedules"]);
    expect(root.activeElement).toBe(move("templates", "down"));

    move("templates", "down").click();
    catalog.saving = true;
    await catalog.updateComplete;
    catalog.saving = false;
    catalog.error = "navigationSaveError";
    await catalog.updateComplete;
    expect(dialog.querySelector('[role="status"]')?.textContent).toBeTruthy();
    expect(rows()).toEqual(["overview", "templates", "comfort", "schedules"]);
    expect(root.activeElement).toBe(move("templates", "down"));
    button(".order-close").click();
    expect(dialog.open).toBe(false);
    expect(root.activeElement).toBe(trigger);
  });
});
