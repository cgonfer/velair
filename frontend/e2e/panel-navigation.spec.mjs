import { expect, test } from "@playwright/test";
import { assertFitsViewport, connect, openPanel, theme } from "./helpers.mjs";

const read = { type: "velair/get_panel_navigation" };
const update = { type: "velair/update_panel_navigation" };
const section = (page, group) => page.locator(`#pin-choices-${group}`);
const quickMenu = page => page.getByRole("dialog", { name: "Quick access", exact: true });
const editMenu = page => quickMenu(page).getByRole("button", { name: "Customize menu", exact: true });

async function expectAlignedPinGlyphs(button) {
  await expect.poll(async () => {
    const [pin, chevron] = await Promise.all([
      button.locator(".pin-icon path").boundingBox(),
      button.locator(".chevron path").boundingBox(),
    ]);
    if (!pin || !chevron) return Infinity;
    return Math.abs(pin.y + pin.height / 2 - chevron.y - chevron.height / 2);
  }).toBeLessThanOrEqual(1);
}

async function choose(page, group, mode) {
  const trigger = page.locator(`[data-pin-group="${group}"]`);
  await trigger.click();
  const menu = section(page, group);
  await expect(menu.locator("[data-pin-choice]")).toHaveCount(4);
  await expectAlignedPinGlyphs(trigger);
  await assertFitsViewport(menu, page, { vertical: true });
  await menu.locator(`[data-pin-choice="${mode}"]`).click();
  await expect(trigger).toBeEnabled();
  await expect(trigger.locator('.pin-icon')).toHaveAttribute("icon", mode === "none" ? "mdi:pin-outline" : "mdi:pin");
}

async function restorePreferences(api, previous) {
  let current = await api.call(read);
  for (const view of new Set([...current.pinned_views, ...previous.pinned_views])) {
    await api.call({ ...update, operation: "pin", view, pinned: previous.pinned_views.includes(view) });
  }
  for (const [group, state] of Object.entries(previous.groups)) {
    await api.call({ ...update, operation: "set_default", group, subsection: state.default_subsection });
    current = await api.call({ ...update, operation: "set_group", group, mode: state.mode });
  }
  for (const tab of new Set([...Object.keys(current.tab_display), ...Object.keys(previous.tab_display)])) {
    const display = previous.tab_display[tab] || "text";
    if (display !== (current.tab_display[tab] || "text")) {
      await api.call({ ...update, operation: "set_tab_display", tab, display });
    }
  }
  for (const [index, tab] of previous.tab_order.entries()) {
    while (current.tab_order.indexOf(tab) > index) {
      current = await api.call({ ...update, operation: "move_tab", tab, direction: "up" });
    }
  }
}

test("opens the catalog directly and only offers the pin hint when editing on mobile", async ({ page }) => {
  const api = await connect();
  try {
    const previous = await api.call(read);
    const firstMobileVisit = page.viewportSize().width <= 600 && !previous.pin_hint_seen;
    await page.goto("/velair/more", { waitUntil: "domcontentloaded" });
    const catalog = page.locator("velair-navigation-catalog");
    await expect(catalog.getByRole("heading", { name: "Your Velair menu" })).toBeVisible();
    await expect(catalog.getByRole("button", { name: "Customize tabs…" })).toBeVisible();
    const more = page.getByRole("button", { name: "More", exact: true });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("velair-sidebar-panel ha-tab-group-tab[active]")).toHaveCount(0);
    const hint = catalog.getByText("Tap the pin to show a section as a tab.");
    if (firstMobileVisit) {
      await expect(hint).toBeVisible();
      expect((await api.call(read)).pin_hint_seen).toBe(true);
    } else {
      await expect(hint).toHaveCount(0);
      expect((await api.call(read)).pin_hint_seen).toBe(previous.pin_hint_seen);
    }
    await page.reload();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(catalog.getByRole("heading", { name: "Your Velair menu" })).toBeVisible();
    await expect(hint).toHaveCount(0);
    await expect(page).toHaveURL(/\/velair\/more$/);
  } finally { api.close(); }
});

test("keeps More visible through a mobile tab swipe and opens unpinned sections", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.isMobile, "The tab swipe uses a mobile touch viewport");
  const api = await connect();
  const previous = await api.call(read);
  let addedComfort = false;
  try {
    for (const group of ["schedules", "templates"]) {
      await api.call({ ...update, operation: "set_group", group, mode: "both" });
    }
    for (const view of ["modes", "room-groups", "preconditioning", "supply-control", "settings"]) {
      await api.call({ ...update, operation: "pin", view, pinned: true });
    }
    await api.call({ ...update, operation: "pin", view: "comfort", pinned: false });
    const { pinned_views: pinned, more_shortcuts: shortcuts } = await api.call(read);
    if (!shortcuts.includes("comfort")) {
      await api.call({ ...update, operation: "set_more_shortcut", shortcut: "comfort", shown: true });
      addedComfort = true;
    }
    await openPanel(page);
    const more = page.getByRole("button", { name: "More", exact: true });
    const rail = page.locator("velair-sidebar-panel ha-tab-group.panel-tabs .nav");
    await expect(rail).toBeVisible();
    await assertFitsViewport(more, page, { vertical: true });
    const initial = await more.boundingBox();
    expect(initial.height).toBeGreaterThanOrEqual(44);
    const tabs = await rail.boundingBox();
    const start = await rail.evaluate(node => node.scrollLeft);
    const cdp = await page.context().newCDPSession(page);
    try {
      const x = tabs.x + tabs.width * 0.8;
      const y = tabs.y + tabs.height / 2;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let step = 1; step <= 12; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - step * tabs.width * 0.05, y }] });
      }
      // Check the header while the touch gesture is still active, then lift after the position settles.
      await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBeGreaterThan(start + 50);
      expect(await more.boundingBox()).toEqual(initial);
      await new Promise(resolve => setTimeout(resolve, 200));
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } finally { await cdp.detach(); }
    expect(await more.boundingBox()).toEqual(initial);
    await more.tap();
    await expect(quickMenu(page)).toBeVisible();
    await assertFitsViewport(quickMenu(page), page, { vertical: true });
    await expect(page).toHaveURL(/\/velair$/);
    await expect(page.locator('ha-tab-group-tab[panel="overview"][active]')).toBeVisible();
    await expect(page.locator("[data-pin-view]")).toHaveCount(0);
    await quickMenu(page).getByRole("button", { name: "Comfort", exact: true }).tap();
    await expect(page).toHaveURL(/\/velair\/comfort$/);
    await expect(quickMenu(page)).toHaveCount(0);
    expect((await api.call(read)).pinned_views).toEqual(pinned);
    await page.goBack();
    await expect(page).toHaveURL(/\/velair$/);
    await more.tap();
    await editMenu(page).tap();
    await expect(page).toHaveURL(/\/velair\/more$/);
    await expect(page.locator('[data-pin-view="comfort"]')).toHaveAttribute("aria-pressed", "false");
  } finally {
    try {
      if (addedComfort) await api.call({ ...update, operation: "set_more_shortcut", shortcut: "comfort", shown: false });
      await restorePreferences(api, previous);
    } finally { api.close(); }
  }
});

test("keeps the tab row full width and lays out More in both themes", async ({ page }, testInfo) => {
  const api = await connect();
  const previous = await api.call(read);
  try {
    for (const group of ["schedules", "templates"]) {
      await api.call({ ...update, operation: "set_group", group, mode: "both" });
    }
    for (const view of ["modes", "sensors", "supply-control"]) {
      await api.call({ ...update, operation: "pin", view, pinned: true });
    }

    const viewport = page.viewportSize();
    await openPanel(page);
    const more = page.getByRole("button", { name: "More", exact: true });
    await expect(more).toHaveAttribute("aria-haspopup", "dialog");
    await expect(more.locator("ha-icon")).toHaveAttribute("icon", "mdi:view-grid-outline");
    await expect(more.locator("ha-icon path")).toBeVisible();
    await expect(more).toHaveCSS("cursor", "pointer");
    await expect(more).toHaveCSS("border-top-width", "1px");
    if (!testInfo.project.use.hasTouch) {
      const idle = await more.evaluate(element => getComputedStyle(element).backgroundColor);
      await more.hover();
      await expect(more).not.toHaveCSS("background-color", idle);
      await more.focus();
      await page.keyboard.press("Enter");
    } else {
      await more.tap();
    }
    await editMenu(page).click();
    await expect(page).toHaveURL(/\/velair\/more$/);
    const surface = page.locator("#velair-more > ha-card");
    const catalog = surface.locator(".card > velair-navigation-catalog");
    const pins = catalog.locator(".pin-action");
    const pin = catalog.locator('[data-pin-view="sensors"]');
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await expect(pin).toHaveAccessibleName("Show as a tab — Room Assist");
    await expect(pin).toHaveAttribute("title", "Hide tab");
    await expect(pin.locator('.pin-icon')).toHaveAttribute("icon", "mdi:pin");
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await expect(pin).toHaveAccessibleName("Show as a tab — Room Assist");
    await expect(pin).toHaveAttribute("title", "Show as a tab");
    await expect(pin.locator('.pin-icon')).toHaveAttribute("icon", "mdi:pin-outline");
    const grid = catalog.locator('[data-more-shortcut="sensors"]');
    const included = (await api.call(read)).more_shortcuts.includes("sensors");
    for (const shown of [included, !included]) {
      if (!testInfo.project.use.hasTouch) await grid.hover();
      await expect(grid).toHaveAttribute("aria-pressed", String(shown));
      await expect(grid).toHaveAccessibleName("Add to More — Room Assist");
      await expect(grid).toHaveAttribute("title", shown ? "Remove from More" : "Add to More");
      await expect(grid).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(grid).toHaveText("");
      await expect(grid.locator("ha-icon")).toHaveAttribute("icon", shown ? "mdi:view-grid" : "mdi:view-grid-outline");
      await expect(grid.locator("ha-icon path")).toBeVisible();
      if (testInfo.project.use.hasTouch) await grid.tap();
      else await grid.click();
      await expect(grid).toHaveAttribute("aria-pressed", String(!shown));
    }
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await expect(pins.filter({ hasText: /\S/ })).toHaveCount(0);
    const order = catalog.getByRole("button", { name: "Customize tabs…", exact: true });
    await expect(order).toHaveAccessibleDescription("Order and appearance Choose whether each tab shows an icon, text, or both.");
    const orderHeading = catalog.getByRole("heading", { name: "Order and appearance", exact: true });
    await orderHeading.click();
    await expect(catalog.getByRole("dialog", { name: "Customize tabs", exact: true })).toBeHidden();
    for (const dark of [false, true]) {
      if (dark && viewport.width < 400) await page.setViewportSize({ width: 320, height: viewport.height });
      await theme(page, dark);
      await assertFitsViewport(surface, page);
      const standardCard = page.locator("velair-panel-card").locator("ha-card").first();
      const cardStyle = await standardCard.evaluate(element => {
        const { backgroundColor, borderRadius, borderTopWidth, boxShadow } = getComputedStyle(element);
        const { paddingInlineStart } = getComputedStyle(element.querySelector(".card"));
        return { backgroundColor, borderRadius, borderTopWidth, boxShadow, paddingInlineStart };
      });
      await expect(surface).toHaveCSS("background-color", cardStyle.backgroundColor);
      await expect(surface).toHaveCSS("border-top-width", cardStyle.borderTopWidth);
      await expect(surface).toHaveCSS("border-radius", cardStyle.borderRadius);
      await expect(surface).toHaveCSS("box-shadow", cardStyle.boxShadow);
      await expect(surface.locator(".card")).toHaveCSS("padding-inline-start", cardStyle.paddingInlineStart);
      await assertFitsViewport(more, page, { vertical: true });
      expect(await more.evaluate(link => {
        const toolbar = link.closest(".toolbar");
        const header = toolbar.parentElement;
        const rail = header.querySelector(".panel-tabs").getBoundingClientRect();
        const button = link.getBoundingClientRect();
        return button.bottom <= rail.top + 1 && Math.abs(rail.width - header.clientWidth) <= 1;
      })).toBe(true);
      await assertFitsViewport(catalog, page);
      const { width, fullWidthOrderRow, flatOrderRow, orderActionFits, cards, buttons, pinTargets, gridTargets, alignment } = await catalog.evaluate(element => {
        const root = element.shadowRoot;
        const orderRow = root.querySelector(".order-settings");
        const order = orderRow.getBoundingClientRect();
        const orderStyle = getComputedStyle(orderRow);
        const copy = root.querySelector(".order-settings-copy").getBoundingClientRect();
        const action = root.querySelector("[data-order-tabs]").getBoundingClientRect();
        const heading = root.querySelector(".catalog-header").getBoundingClientRect();
        const centerY = target => {
          const { top, bottom } = target.getBoundingClientRect();
          return (top + bottom) / 2;
        };
        return {
          width: element.clientWidth,
          fullWidthOrderRow: Math.abs(order.width - element.clientWidth) <= 1 && heading.bottom < order.top,
          flatOrderRow: orderStyle.backgroundColor === "rgba(0, 0, 0, 0)"
            && orderStyle.borderInlineStartWidth === "0px" && orderStyle.borderInlineEndWidth === "0px"
            && orderStyle.borderBlockEndWidth === "0px",
          orderActionFits: action.right <= order.right && (element.clientWidth <= 480
            ? action.top > copy.bottom && Math.abs(action.left - copy.left) <= 1
            : action.left > copy.right && Math.abs((action.top + action.bottom - copy.top - copy.bottom) / 2) <= 1),
          cards: [...root.querySelectorAll(".category")].map(card => {
            const { x, top, bottom } = card.getBoundingClientRect();
            return { x, top, bottom };
          }),
          buttons: [...root.querySelectorAll(".pin-action, .more-action, button.destination, [data-order-tabs]")].map(button => ({
            name: button.getAttribute("aria-label") ?? button.querySelector("strong")?.textContent,
            cursor: getComputedStyle(button).cursor, height: button.getBoundingClientRect().height,
            overflow: button.scrollWidth - button.clientWidth,
          })),
          pinTargets: [...root.querySelectorAll(".pin-action")].map(button => {
            const target = button.getBoundingClientRect();
            const pin = button.querySelector(".pin-icon").getBoundingClientRect();
            const arrow = button.querySelector(".chevron")?.getBoundingClientRect();
            return {
              name: button.getAttribute("aria-label"),
              width: target.width,
              iconWidth: pin.width,
              centerOffset: Math.abs((target.left + target.right - pin.left - pin.right) / 2),
              fitsTogether: !arrow || (arrow.left >= pin.right - 1 && arrow.right <= target.right + 1),
            };
          }),
          gridTargets: [...root.querySelectorAll(".more-action")].map(button => {
            const target = button.getBoundingClientRect();
            const icon = button.querySelector("ha-icon").getBoundingClientRect();
            const row = button.parentElement;
            const pin = row.querySelector(".pin-icon") ?? row.closest(".entry").querySelector(".pin-icon");
            const pinIcon = pin.getBoundingClientRect();
            const [destination, , pinButton] = row.children;
            const before = target.left - destination.getBoundingClientRect().right;
            const after = pinButton ? pinButton.getBoundingClientRect().left - target.right : before;
            return {
              name: button.getAttribute("aria-label"),
              width: target.width,
              sameSize: icon.width === pinIcon.width && icon.height === pinIcon.height,
              centerOffset: Math.abs((target.left + target.right - icon.left - icon.right) / 2),
              gapDifference: Math.abs(before - after),
            };
          }),
          alignment: [...root.querySelectorAll(".feature-row, .links li")].map(row => {
            const copy = row.querySelector(".destination-copy");
            const title = copy.firstElementChild.getBoundingClientRect();
            const lastLine = copy.lastElementChild.getBoundingClientRect();
            const textCenter = (title.top + lastLine.bottom) / 2;
            const iconCenter = centerY(row.querySelector(".destination ha-icon"));
            const pin = row.querySelector(".pin-icon");
            const actionCenter = pin ? centerY(pin) : textCenter;
            const grid = row.querySelector(".more-action ha-icon");
            const gridCenter = grid ? centerY(grid) : textCenter;
            return {
              name: copy.firstElementChild.textContent.trim(),
              offset: Math.max(...[iconCenter, actionCenter, gridCenter].map(center => Math.abs(textCenter - center))),
            };
          }),
        };
      });
      expect(fullWidthOrderRow).toBe(true);
      expect(flatOrderRow).toBe(true);
      expect(orderActionFits).toBe(true);
      expect(buttons.filter(button => button.cursor !== "pointer" || button.height < 44 || button.overflow > 1)).toEqual([]);
      for (const { name, width: targetWidth, iconWidth, centerOffset, fitsTogether } of pinTargets) {
        expect(targetWidth, name).toBe(44);
        expect(iconWidth, name).toBeGreaterThan(0);
        expect(centerOffset, name).toBeLessThanOrEqual(1);
        expect(fitsTogether, name).toBe(true);
      }
      expect(gridTargets.length).toBeGreaterThan(0);
      for (const { name, width: targetWidth, sameSize, centerOffset, gapDifference } of gridTargets) {
        expect(targetWidth, name).toBe(44);
        expect(sameSize, name).toBe(true);
        expect(centerOffset, name).toBeLessThanOrEqual(1);
        expect(gapDifference, name).toBeLessThanOrEqual(1);
      }
      await expect(catalog.locator('[data-pin-group="templates"] .chevron')).toBeVisible();
      for (const trigger of await catalog.locator("[data-pin-group]").all()) {
        await expectAlignedPinGlyphs(trigger);
        const group = trigger.locator("xpath=../..");
        const select = group.getByRole("combobox", { name: /^When opening the tab / });
        await expect(select.locator("option")).toHaveCount(2);
        await expect(select).toHaveCSS("cursor", "pointer");
        await assertFitsViewport(select, page);
        expect(await select.evaluate(element => {
          const label = element.closest("label");
          const lastLink = label.previousElementSibling.lastElementChild.getBoundingClientRect();
          const caption = label.firstElementChild.getBoundingClientRect();
          const top = element.getBoundingClientRect().top;
          const narrow = element.getRootNode().host.clientWidth <= 480;
          return top > lastLink.bottom && (!narrow || top >= caption.bottom);
        })).toBe(true);
        const checks = group.locator(".in-tab-bar");
        await expect(checks).toHaveCount(2);
        const pin = await trigger.locator(".pin-icon path").boundingBox();
        const accent = await trigger.locator(".pin-icon").evaluate(icon => getComputedStyle(icon).color);
        for (const check of await checks.all()) {
          await expect(check).toHaveAttribute("icon", "mdi:check");
          await expect(check).toHaveCSS("color", accent);
          await expect(check).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
          const mark = await check.locator("path").boundingBox();
          expect(Math.abs(pin.x + pin.width / 2 - mark.x - mark.width / 2)).toBeLessThanOrEqual(1);
        }
      }
      for (const { name, offset } of alignment) expect(offset, name).toBeLessThanOrEqual(1);
      const [routines, temperature, equipment, settings] = cards;
      if (width >= 760) {
        expect(temperature.top).toBe(routines.top);
        expect(temperature.x).toBeGreaterThan(routines.x);
        expect(equipment.top - temperature.bottom).toBeCloseTo(settings.top - equipment.bottom);
        expect(equipment.top).toBeLessThan(routines.bottom);
      } else {
        expect(cards.map(card => card.x)).toEqual(Array(4).fill(routines.x));
        expect(cards.slice(1).every((card, index) => card.top > cards[index].bottom)).toBe(true);
      }
    }
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

test("switches grouped shortcuts, preserves exact routes and keeps More accessible", async ({ page }) => {
  const api = await connect();
  const previous = await api.call(read);
  const more = page.getByRole("button", { name: "More", exact: true });
  const shortcuts = page.locator("velair-sidebar-panel ha-tab-group-tab");
  try {
    expect(previous.introduction).toBe("ineligible");
    await openPanel(page, "/templates/presets");
    await expect(page.getByRole("dialog", { name: "New navigation in Velair" })).toHaveCount(0);
    await more.click();
    await editMenu(page).click();
    await expect(page.locator("velair-navigation-catalog")).toBeVisible();
    const groups = {
      schedules: ["schedules", "schedules-profiles", "default", "profiles"],
      templates: ["templates", "templates-presets", "templates", "presets"],
    };
    for (const [group, [firstTab, secondTab, firstSubsection, secondSubsection]] of Object.entries(groups)) {
      const firstShortcut = page.locator(`velair-sidebar-panel ha-tab-group-tab[panel="${firstTab}"]`);
      const secondShortcut = page.locator(`velair-sidebar-panel ha-tab-group-tab[panel="${secondTab}"]`);
      const select = page.locator(`[data-default-section="${group}"]`);
      const groupCatalog = page.locator(`[data-pin-group="${group}"]`).locator("xpath=../..");
      const marker = groupCatalog.locator(".in-tab-bar");
      await choose(page, group, "none");
      await expect(marker).toHaveCount(0);
      await expect(select).toHaveCount(0);
      await expect(firstShortcut).toHaveCount(0);
      await expect(secondShortcut).toHaveCount(0);
      await choose(page, group, "first");
      await expect(marker).toHaveCount(1);
      await expect(groupCatalog.locator(`[data-destination="${group}/${firstSubsection}"] .in-tab-bar`)).toHaveAttribute("icon", "mdi:check");
      await expect(select).toHaveCount(0);
      await expect(firstShortcut).toHaveCount(1);
      await expect(secondShortcut).toHaveCount(0);
      await choose(page, group, "second");
      await expect(marker).toHaveCount(1);
      const destination = groupCatalog.locator(`[data-destination="${group}/${secondSubsection}"]`);
      await expect(destination.locator(".in-tab-bar")).toHaveAttribute("icon", "mdi:check");
      await expect(destination).toHaveAccessibleDescription(/Available from the tabs$/);
      await expect(destination.getByText("Available from the tabs", { exact: true })).toBeHidden();
      await assertFitsViewport(marker, page);
      await expect(select).toHaveCount(0);
      await expect(firstShortcut).toHaveCount(0);
      await expect(secondShortcut).toHaveCount(1);
      await choose(page, group, "both");
      await expect(marker).toHaveCount(2);
      await expect(firstShortcut).toHaveCount(1);
      await expect(secondShortcut).toHaveCount(0);
      if (await select.inputValue() !== firstSubsection) await select.selectOption(firstSubsection);
      await expect(select).toHaveValue(firstSubsection);
      await select.focus();
      await select.selectOption(secondSubsection);
      await expect(select).toHaveValue(secondSubsection);
      await expect(select).toBeFocused();
      await firstShortcut.click();
      await expect(page).toHaveURL(new RegExp(`/velair/${group}/${secondSubsection}$`));
      await more.click();
      await editMenu(page).click();
      await expect(select).toHaveValue(secondSubsection);
    }
    const pinViews = ["modes", "room-groups", "supply-control", "sensors", "comfort", "preconditioning", "planned-return", "diagnostics", "settings"];
    for (const view of pinViews) {
      const pin = page.locator(`[data-pin-view="${view}"]`);
      if (await pin.getAttribute("aria-pressed") === "false") await pin.click();
      await expect(pin).toHaveAttribute("aria-pressed", "true");
    }
    await expect(shortcuts).toHaveCount(12);
    const settings = page.locator('velair-sidebar-panel ha-tab-group-tab[panel="settings"]');
    await settings.scrollIntoViewIfNeeded();
    await assertFitsViewport(more, page);
    await settings.click();
    await expect(page).toHaveURL(/\/velair\/settings$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/velair\/more$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/velair\/templates\/presets$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/velair\/more$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/velair\/settings$/);
    await page.reload();
    await expect(settings).toBeVisible();
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

test("orders visible shortcuts without disturbing a draft and appends newly pinned tabs", async ({ page }) => {
  const api = await connect();
  const previous = await api.call(read);
  try {
    for (const view of previous.pinned_views) await api.call({ ...update, operation: "pin", view, pinned: false });
    await api.call({ ...update, operation: "set_group", group: "schedules", mode: "first" });
    await api.call({ ...update, operation: "set_group", group: "templates", mode: "none" });

    await page.setViewportSize({ width: page.viewportSize().width, height: 360 });
    const card = await openPanel(page, "/schedules/profiles");
    const profiles = card.locator("velair-profiles-view");
    await profiles.locator('button[title="New profile"]').click();
    const name = profiles.locator('input[aria-label="Profile name"]');
    await name.fill("Draft while sorting shortcuts");
    const more = page.locator("velair-sidebar-panel").getByRole("button", { name: "More", exact: true });
    await more.click();
    await editMenu(page).click();
    const orderButton = page.locator("[data-order-tabs]");
    await expect(orderButton).toBeVisible();
    await orderButton.click();
    const dialog = page.locator("dialog#navigation-order-dialog");
    await expect(dialog.locator('[data-order-tab="overview"] select')).toBeVisible();
    await expect(dialog.locator("[data-direction]")).toHaveCount(0);
    await page.keyboard.press("Escape");

    async function setPin(view, pinned) {
      const button = page.locator(`[data-pin-view="${view}"]`);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", String(pinned));
    }
    await setPin("comfort", true);
    await setPin("modes", true);
    await orderButton.click();
    const tabKeys = () => dialog.locator("[data-order-tab]").evaluateAll(rows => rows.map(row => row.dataset.orderTab));
    const tabBar = () => page.locator("velair-sidebar-panel ha-tab-group-tab").evaluateAll(tabs => tabs.map(tab => tab.getAttribute("panel")));
    await expect(dialog).toBeVisible();
    await assertFitsViewport(dialog, page, { vertical: true });
    await expect.poll(tabKeys).toEqual(["overview", "schedules", "comfort", "modes"]);
    await dialog.locator('[data-order-tab="comfort"] [data-direction="up"]').click();
    await expect.poll(tabKeys).toEqual(["overview", "comfort", "schedules", "modes"]);
    await expect.poll(tabBar).toEqual(["overview", "comfort", "schedules", "modes"]);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(orderButton).toBeFocused();

    await choose(page, "schedules", "second");
    await expect.poll(tabBar).toEqual(["overview", "comfort", "schedules-profiles", "modes"]);
    await setPin("comfort", false);
    await setPin("comfort", true);
    await expect.poll(tabBar).toEqual(["overview", "schedules-profiles", "modes", "comfort"]);
    await page.goBack();
    await expect(name).toBeVisible();
    await expect(name).toHaveValue("Draft while sorting shortcuts");
    await expect(page).toHaveURL(/\/velair\/schedules\/profiles$/);
    await assertFitsViewport(more, page);
    await page.reload();
    await expect.poll(tabBar).toEqual(["overview", "schedules-profiles", "modes", "comfort"]);
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

test("customizes tabs with the standard selector and keeps icon-only tabs accessible", async ({ page }, testInfo) => {
  const api = await connect();
  const previous = await api.call(read);
  try {
    await api.call({ ...update, operation: "set_group", group: "schedules", mode: "first" });
    for (const tab of ["overview", "schedules"]) {
      await api.call({ ...update, operation: "set_tab_display", tab, display: "text" });
    }
    const viewport = page.viewportSize();
    if (viewport.width < 400) await page.setViewportSize({ width: 320, height: 360 });
    const selectAppearance = element => {
      const style = getComputedStyle(element);
      const chevron = getComputedStyle(element.parentElement, "::after");
      return {
        appearance: style.appearance,
        background: style.backgroundColor,
        border: style.borderBottom,
        radius: style.borderRadius,
        padding: style.padding,
        chevron: [chevron.width, chevron.height, chevron.borderBottomWidth, chevron.right, chevron.transform],
      };
    };
    const dark = Boolean(testInfo.project.use.hasTouch);
    const waitForTheme = () => page.waitForFunction(expectedDark =>
      document.querySelector("home-assistant")?.hass?.themes?.darkMode === expectedDark, dark);
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    const settings = await openPanel(page, "/settings");
    await theme(page, dark);
    await waitForTheme();
    const weekday = settings.getByRole("combobox", { name: "First day of week", exact: true });
    const standardAppearance = await weekday.evaluate(selectAppearance);
    const standardHeight = await weekday.evaluate(element => element.getBoundingClientRect().height);
    await openPanel(page, "/schedules/default");
    await waitForTheme();
    const panel = page.locator("velair-sidebar-panel");
    const more = panel.getByRole("button", { name: "More", exact: true });
    await more.click();
    await editMenu(page).click();
    const customize = panel.getByRole("button", { name: "Customize tabs…", exact: true });
    await expect(customize).toHaveAttribute("aria-haspopup", "dialog");
    if (testInfo.project.use.hasTouch) await customize.tap();
    else await customize.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Customize tabs", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(page).toHaveURL(/\/velair\/more$/);
    await assertFitsViewport(dialog, page, { vertical: true });
    const overviewDisplay = dialog.getByRole("combobox", { name: "Tab display for Overview" });
    const scheduleDisplay = dialog.locator('[data-tab-display="schedules"]');
    const overview = panel.locator('ha-tab-group-tab[panel="overview"]');
    const schedules = panel.locator('ha-tab-group-tab[panel="schedules"]');
    await expect(overviewDisplay).toHaveValue("text");
    await expect(overviewDisplay.locator("option")).toHaveCount(3);
    await expect.poll(() => overviewDisplay.evaluate(selectAppearance)).toEqual(standardAppearance);
    const displayHeight = await overviewDisplay.evaluate(element => element.getBoundingClientRect().height);
    if (testInfo.project.use.hasTouch) expect(displayHeight).toBeGreaterThanOrEqual(44);
    else expect(displayHeight).toBe(standardHeight);
    await overviewDisplay.selectOption("icon");
    await expect(overview).toHaveAttribute("data-display", "icon");
    await expect(overview.locator("ha-icon")).toHaveCount(1);
    await expect(overview.locator(".panel-tab-content > span")).toHaveCount(0);
    await expect(scheduleDisplay).toHaveValue("text");
    await scheduleDisplay.selectOption("both");
    await expect(schedules).toHaveAttribute("data-display", "both");
    await expect(schedules.locator("ha-icon")).toHaveCount(1);
    await expect(schedules.locator(".panel-tab-content > span")).toHaveText("Schedules");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(customize).toBeFocused();
    await customize.press("Enter");
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    if (testInfo.project.use.hasTouch) await close.tap();
    else await close.click();
    await expect(dialog).toBeHidden();
    await expect(customize).toBeFocused();
    const accessibleOverview = panel.getByRole("tab", { name: "Overview", exact: true });
    await accessibleOverview.focus();
    await expect(accessibleOverview).toBeFocused();
    await accessibleOverview.press("Enter");
    await expect(page).toHaveURL(/\/velair$/);
    await page.reload();
    await expect(overview).toHaveAttribute("data-display", "icon");
    await expect(schedules).toHaveAttribute("data-display", "both");
    await schedules.press("Space");
    await expect(page).toHaveURL(/\/velair\/schedules\/default$/);
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

test("keeps the editor draft under More and checks before leaving it", async ({ page }) => {
  const card = await openPanel(page, "/schedules/profiles");
  const profiles = card.locator("velair-profiles-view");
  await profiles.locator('button[title="New profile"]').click();
  const name = profiles.locator('input[aria-label="Profile name"]');
  await name.fill("Draft under More");
  const more = page.getByRole("button", { name: "More", exact: true });
  await more.click();
  await expect(name).toBeVisible();
  await editMenu(page).click();
  await expect(page).toHaveURL(/\/velair\/more$/);
  await expect(name).toBeHidden();
  await expect(name).toHaveValue("Draft under More");
  await page.goBack();
  await expect(name).toBeVisible();
  await page.goForward();
  await expect(page.locator("velair-navigation-catalog")).toBeVisible();
  page.once("dialog", dialog => dialog.dismiss());
  await page.locator('[data-destination="templates/presets"]').click();
  await expect(page).toHaveURL(/\/velair\/more$/);
  await expect(page.locator("velair-navigation-catalog")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-destination="templates/presets"]').click();
  await expect(page).toHaveURL(/\/velair\/templates\/presets$/);
  await expect(page.locator("velair-navigation-catalog")).toHaveCount(0);
});

test("previews and persists a tab bar reset while keeping the open draft", async ({ page }, testInfo) => {
  const api = await connect();
  const previous = await api.call(read);
  try {
    await api.call({ ...update, operation: "set_group", group: "schedules", mode: "second" });
    await api.call({ ...update, operation: "set_group", group: "templates", mode: "both" });
    await api.call({ ...update, operation: "set_default", group: "templates", subsection: "presets" });
    await api.call({ ...update, operation: "pin", view: "comfort", pinned: true });
    await api.call({ ...update, operation: "set_tab_display", tab: "overview", display: "icon" });
    await page.setViewportSize({ width: Math.max(320, page.viewportSize().width), height: 360 });
    const card = await openPanel(page, "/schedules/profiles");
    const profiles = card.locator("velair-profiles-view");
    await profiles.locator('button[title="New profile"]').click();
    const name = profiles.locator('input[aria-label="Profile name"]');
    await name.fill("Draft while resetting shortcuts");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await editMenu(page).click();
    const customize = page.getByRole("button", { name: "Customize tabs…", exact: true });
    const customizeDialog = page.getByRole("dialog", { name: "Customize tabs", exact: true });
    const pressOutside = () => testInfo.project.use.hasTouch ? page.touchscreen.tap(4, 4) : page.mouse.click(4, 4);
    await customize.click();
    await expect(customizeDialog).toBeVisible();
    await pressOutside();
    await expect(customizeDialog).toBeHidden();
    await expect(customize).toBeFocused();
    const customized = await api.call(read);
    await customize.click();
    const resetTrigger = page.getByRole("button", { name: "Reset tabs", exact: true });
    await assertFitsViewport(resetTrigger, page, { vertical: true });
    await resetTrigger.click();
    const confirmation = page.getByRole("dialog", { name: "Reset tabs", exact: true });
    await expect(confirmation).toBeVisible();
    await pressOutside();
    await expect(confirmation).toBeHidden();
    await expect(customize).toBeFocused();
    expect(await api.call(read)).toEqual(customized);
    await customize.click();
    await resetTrigger.click();
    await expect(confirmation.locator(".reset-preview li")).toHaveText(["Overview", "Schedules"]);
    const confirm = confirmation.getByRole("button", { name: "Reset tabs", exact: true });
    const cancel = confirmation.getByRole("button", { name: "Cancel", exact: true });
    await expect(cancel).toBeFocused();
    await assertFitsViewport(cancel, page, { vertical: true });
    await assertFitsViewport(confirm, page, { vertical: true });
    for (const dark of [false, true]) {
      await theme(page, dark);
      const buttonsMatchTheme = await confirmation.evaluate(dialog => {
        const probe = document.createElement("span");
        probe.hidden = true;
        dialog.append(probe);
        try {
          return [
            ["[data-cancel-reset]", "--secondary-background-color", "--primary-text-color", "--divider-color"],
            ["[data-confirm-reset]", "--primary-color", "--text-primary-color", "--primary-color"],
          ].every(([selector, background, text, border]) => {
            probe.style.cssText = `background-color: var(${background}); color: var(${text}); border-color: var(${border});`;
            const expected = getComputedStyle(probe);
            const actual = getComputedStyle(dialog.querySelector(selector));
            return actual.backgroundColor === expected.backgroundColor && actual.color === expected.color
              && actual.borderTopColor === expected.borderTopColor;
          });
        } finally { probe.remove(); }
      });
      expect(buttonsMatchTheme).toBe(true);
    }
    await cancel.click();
    expect(await api.call(read)).toEqual(customized);
    await resetTrigger.click();
    await confirm.click();
    await expect(confirmation).toBeHidden();
    await expect(page.locator("velair-floating-notice .notice.success")).toHaveText(/Tabs reset/);
    const shortcuts = page.locator("velair-sidebar-panel ha-tab-group-tab");
    await expect(shortcuts).toHaveCount(2);
    await page.goBack();
    await expect(name).toBeVisible();
    await expect(name).toHaveValue("Draft while resetting shortcuts");
    await page.reload();
    await expect(shortcuts).toHaveCount(2);
    expect(await api.call(read)).toMatchObject({
      pinned_views: [], tab_order: ["schedules"], tab_display: {},
      introduction: previous.introduction,
      groups: {
        schedules: { mode: "first", default_subsection: "default" },
        templates: { mode: "none", default_subsection: "templates" },
      },
    });
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

test("confirms an offscreen pin and reveals the tab on navigation", async ({ page }) => {
  const api = await connect();
  const previous = await api.call(read);
  try {
    await api.call({ ...update, operation: "pin", view: "comfort", pinned: false });
    for (const view of ["modes", "room-groups", "supply-control", "sensors", "preconditioning", "planned-return", "diagnostics", "settings"]) {
      await api.call({ ...update, operation: "pin", view, pinned: true });
      await api.call({ ...update, operation: "set_tab_display", tab: view, display: "text" });
    }
    await api.call({ ...update, operation: "set_group", group: "schedules", mode: "both" });
    await api.call({ ...update, operation: "set_group", group: "templates", mode: "both" });
    await openPanel(page);
    await page.getByRole("button", { name: "More", exact: true }).click();
    await editMenu(page).click();
    const rail = page.locator("velair-sidebar-panel ha-tab-group.panel-tabs .nav");
    const initialScroll = await rail.evaluate(node => node.scrollLeft);
    const pin = page.locator('[data-pin-view="comfort"]');
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    const notice = page.locator("velair-floating-notice .notice.success");
    await expect(notice).toHaveText("Comfort added as a tab.");
    expect(await rail.evaluate(node => node.scrollLeft)).toBe(initialScroll);
    await expect(notice.locator(".notice-progress-fill")).toHaveCSS("animation-timing-function", "linear");
    await assertFitsViewport(notice, page, { vertical: true });

    const shortcut = page.locator('velair-sidebar-panel ha-tab-group-tab[panel="comfort"]');
    const visibleFraction = () => shortcut.evaluate(tab => {
      const group = tab.closest("ha-tab-group");
      const rail = group.shadowRoot.querySelector(".nav").getBoundingClientRect();
      const current = tab.getBoundingClientRect();
      return Math.max(0, Math.min(rail.right, current.right) - Math.max(rail.left, current.left)) / current.width;
    });
    expect(await visibleFraction()).toBe(0);
    await page.locator('[data-destination="comfort"]').click();
    await expect(page).toHaveURL(/\/velair\/comfort$/);
    await expect(shortcut).toHaveAttribute("active", "");
    await expect.poll(visibleFraction).toBeGreaterThanOrEqual(0.98);
    await page.reload();
    await expect(shortcut).toHaveAttribute("active", "");
    await expect.poll(visibleFraction).toBeGreaterThanOrEqual(0.98);
    await page.goBack();
    await expect(page).toHaveURL(/\/velair\/more$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/velair\/comfort$/);
    await expect.poll(visibleFraction).toBeGreaterThanOrEqual(0.98);
  } finally {
    try { await restorePreferences(api, previous); }
    finally { api.close(); }
  }
});

async function offerIntroduction(page) {
  // Keep the real Home Assistant connection and simulate an upgraded account.
  const api = await connect();
  let preferences;
  try { preferences = { ...await api.call(read), introduction: "pending" }; }
  finally { api.close(); }
  await page.routeWebSocket(/\/api\/websocket(?:\?.*)?$/, socket => {
    const server = socket.connectToServer();
    socket.onMessage(raw => {
      const message = JSON.parse(String(raw));
      if (message.type !== read.type && message.type !== update.type) {
        server.send(raw);
        return;
      }
      let showIntro = false;
      if (message.action === "offer" && preferences.introduction === "pending") {
        preferences.introduction = "deferred";
        showIntro = true;
      } else if (message.action === "complete" || message.action === "suppress") {
        preferences.introduction = message.action === "complete" ? "completed" : "suppressed";
      }
      socket.send(JSON.stringify({ type: "result", id: message.id, success: true,
        result: { ...preferences, show_intro: showIntro } }));
    });
  });
  return preferences;
}

test("the introduction repeats the real panel controls and can pause", async ({ page }) => {
  const preferences = await offerIntroduction(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openPanel(page);
  const dialog = page.getByRole("dialog", { name: "New navigation in Velair" });
  const scene = dialog.locator(".scene");
  const tabs = scene.locator("ha-tab-group-tab");
  const next = dialog.getByRole("button", { name: "Next", exact: true });
  const player = dialog.locator(".scene-player");
  const caption = scene.locator(".scene-caption");
  await expect(dialog.getByRole("heading", { name: "Your new tab bar" })).toBeVisible();
  await expect(player.getByText("Animation", { exact: true })).toHaveCount(0);
  expect(await player.evaluate(element => {
    const scene = element.querySelector(".scene").getBoundingClientRect();
    const playback = element.querySelector(".player-controls").getBoundingClientRect();
    return playback.top >= scene.bottom - 1;
  })).toBe(true);
  await expect(tabs).toHaveCount(12);
  await expect(caption).toHaveText("Before");
  await expect(caption).toBeVisible();
  expect(await caption.evaluate(element => {
    const captionStyle = getComputedStyle(element);
    const description = element.closest("section").querySelector("p");
    return parseFloat(captionStyle.fontSize) > parseFloat(getComputedStyle(description).fontSize)
      && Number(captionStyle.fontWeight) >= 700;
  })).toBe(true);
  await expect(tabs).toHaveCount(3);
  await expect(caption).toHaveText("Now");
  await expect(tabs).toHaveCount(12);
  await next.click();
  await expect(dialog.getByRole("heading", { name: "Choose which tabs to show" })).toBeVisible();
  const pin = scene.locator('[data-pin-view="comfort"]');
  await expect(pin).toBeVisible();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  const comfortTab = scene.locator('[panel="comfort"]');
  await expect(comfortTab).toBeVisible();
  await expect.poll(() => comfortTab.evaluate(tab => {
    const rail = tab.closest("ha-tab-group")?.shadowRoot?.querySelector('[part~="tabs"]');
    if (!rail) return 0;
    const bounds = tab.getBoundingClientRect();
    const clip = rail.getBoundingClientRect();
    return (Math.min(bounds.right, clip.right) - Math.max(bounds.left, clip.left)) / bounds.width;
  })).toBeGreaterThanOrEqual(0.9);
  const pause = dialog.getByRole("button", { name: "Pause", exact: true });
  await pause.click();
  await expect.poll(() => pin.getAttribute("aria-pressed")).toBe("true");
  await dialog.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await next.click();
  const defaultSection = scene.locator('[data-default-section="templates"]');
  await expect(defaultSection).toHaveValue("presets");
  await expect(scene.locator('.schedule-source-option.active strong')).toBeVisible();
  await expect(scene.locator('.schedule-source-option.active strong')).toHaveText("Climate presets");
  await expect(defaultSection).toHaveValue("templates");
  await expect(scene.locator('.schedule-source-option.active strong')).toBeHidden();
  expect(preferences.introduction).toBe("deferred");
});

for (const outcome of ["completed", "suppressed"]) {
  test(`shows the upgrade introduction once and keeps ${outcome} after reload`, async ({ page }) => {
    const preferences = await offerIntroduction(page);
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: viewport.width < 400 ? 320 : viewport.width, height: 360 });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
    await openPanel(page);
    const dialog = page.getByRole("dialog", { name: "New navigation in Velair" });
    const help = page.getByRole("button", { name: "Menu changes" });
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    await expect(dialog).toBeVisible();
    await assertFitsViewport(close, page, { vertical: true });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(help).toBeVisible();
    await expect(help).toHaveText("Menu changes");
    await expect(help.locator('ha-icon[icon="mdi:information-outline"]')).toHaveCount(1);
    await expect(help).toHaveCSS("border-top-left-radius", "8px");
    await expect(help).toHaveCSS("cursor", "pointer");
    await assertFitsViewport(help, page, { vertical: true });
    const edit = page.getByRole("button", { name: "More", exact: true });
    await assertFitsViewport(edit, page, { vertical: true });
    expect(await edit.evaluate(link => {
      const a = link.getBoundingClientRect();
      const b = link.closest(".toolbar").querySelector(".navigation-help").getBoundingClientRect();
      return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    })).toBe(true);
    await expect(help).toBeFocused();
    await page.reload();
    await expect(help).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await help.click();
    if (outcome === "completed") {
      const next = dialog.getByRole("button", { name: "Next", exact: true });
      await next.click();
      await next.click();
      const review = dialog.getByRole("button", { name: "Review tabs" });
      await assertFitsViewport(review, page, { vertical: true });
      await review.click();
      await expect(page.locator("velair-navigation-catalog")).toBeVisible();
      await expect(page).toHaveURL(/\/velair\/more$/);
    } else {
      await dialog.getByRole("checkbox", { name: /Don.t show again/ }).check();
      await dialog.getByRole("button", { name: "Skip", exact: true }).click();
    }
    await expect.poll(() => preferences.introduction).toBe(outcome);
    await expect(help).toHaveCount(0);
    await page.reload();
    if (outcome === "completed") await expect(page.locator("velair-navigation-catalog")).toBeVisible();
    else await expect(page.locator("velair-sidebar-panel velair-panel-card")).toBeVisible();
    await expect(help).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
  });
}
