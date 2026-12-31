import { expect, test } from "@playwright/test";
import { assertFitsViewport, connect, openPanel } from "./helpers.mjs";

test("reorders More shortcuts and keeps both button formats usable", async ({ page }, testInfo) => {
  const api = await connect();
  const read = () => api.call({ type: "velair/get_panel_navigation" });
  const update = (operation, fields) => api.call({ type: "velair/update_panel_navigation", operation, ...fields });
  const previous = await read();
  const mobile = testInfo.project.name === "mobile";
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  let firstShortcut;
  let secondShortcut;
  try {
    if (mobile) await page.setViewportSize({ width: 320, height: 700 });
    await update("set_more_order_mode", { mode: "automatic" });
    await update("set_more_display", { display: "both" });
    await openPanel(page);

    const header = page.locator("velair-sidebar-panel .toolbar");
    const more = header.getByRole("button", { name: "More", exact: true });
    const settings = page.getByRole("dialog", { name: "Customize More", exact: true });
    const quick = page.getByRole("dialog", { name: "Quick access", exact: true });
    const preview = settings.locator(".header-preview .navigation-more");
    const trigger = page.getByRole("button", { name: "Customize More…", exact: true });
    const rows = settings.locator("[data-more-order-item]");
    const names = rows.locator(".shortcut-name");

    await assertFitsViewport(more, page, { vertical: true });
    const withText = await more.boundingBox();
    await activate(more);
    await activate(quick.getByRole("button", { name: "Customize menu", exact: true }));
    await expect(page).toHaveURL(/\/velair\/more$/);
    await activate(trigger);
    await expect(settings).toBeVisible();
    await assertFitsViewport(settings, page, { vertical: true });
    await expect(settings.getByRole("button", { name: "Automatic", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(settings.locator("[data-direction]")).toHaveCount(0);
    await expect(preview).toHaveText("More");
    const automatic = await names.allTextContents();
    expect(automatic.length).toBeGreaterThan(1);

    await activate(settings.getByRole("button", { name: "Custom", exact: true }));
    const first = rows.nth(0);
    const second = rows.nth(1);
    await expect(first.locator('[data-direction="up"]')).toBeDisabled();
    const up = second.locator('[data-direction="up"]');
    await expect(up).toBeEnabled();
    firstShortcut = await first.getAttribute("data-more-order-item");
    secondShortcut = await second.getAttribute("data-more-order-item");
    if (mobile) {
      const target = await up.boundingBox();
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
      const down = await second.locator('[data-direction="down"]').boundingBox();
      expect(target.x + target.width).toBeLessThanOrEqual(down.x);
    }
    const custom = await names.allTextContents();
    const reordered = [custom[1], custom[0], ...custom.slice(2)];
    await activate(up);
    await expect(names).toHaveText(reordered.map(name => name.trim()));
    await expect(rows.first().locator('[data-direction="down"]')).toBeFocused();
    await activate(settings.getByRole("button", { name: "Automatic", exact: true }));
    await expect(names).toHaveText(automatic.map(name => name.trim()));
    await activate(settings.getByRole("button", { name: "Custom", exact: true }));
    await expect(names).toHaveText(reordered.map(name => name.trim()));

    await activate(settings.getByRole("button", { name: "Icon only", exact: true }));
    await expect(preview).toHaveText("");
    await expect(preview.locator("ha-icon")).toHaveAttribute("icon", "mdi:view-grid-outline");
    await expect(more).toHaveAttribute("title", "More");
    if (mobile && process.env.VELAIR_QUALITY_VISUAL === "capture") {
      await settings.locator(".header-preview").scrollIntoViewIfNeeded();
      await settings.screenshot({ path: testInfo.outputPath("more-settings-icon.png") });
    }
    await activate(settings.getByRole("button", { name: "Close", exact: true }));
    await expect(trigger).toBeFocused();
    await assertFitsViewport(more, page, { vertical: true });
    const iconOnly = await more.boundingBox();
    expect(iconOnly.width).toBeLessThan(withText.width);
    expect(iconOnly.width).toBeGreaterThanOrEqual(44);
    expect(iconOnly.height).toBe(withText.height);
    expect(iconOnly.x + iconOnly.width).toBeCloseTo(withText.x + withText.width, 0);

    await page.reload();
    await expect(more).toHaveText("");
    await activate(more);
    await expect(quick.getByRole("heading", { level: 3 })).toHaveCount(0);
    await expect(quick.locator(".shortcuts").getByRole("button")).toHaveText(reordered.map(name => name.trim()));
    await activate(quick.getByRole("button", { name: "Customize menu", exact: true }));
    await activate(trigger);
    await expect(settings.getByRole("button", { name: "Icon only", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(names).toHaveText(reordered.map(name => name.trim()));
    await activate(settings.getByRole("button", { name: "Icon and text", exact: true }));
    await expect(preview).toHaveText("More");
    await expect(more).toHaveText("More");
    expect((await read()).more_shortcuts).toEqual(previous.more_shortcuts);
  } finally {
    try {
      const current = await read();
      if (firstShortcut && secondShortcut && current.more_order.indexOf(firstShortcut) > current.more_order.indexOf(secondShortcut)) {
        await update("set_more_order_mode", { mode: "custom" });
        await update("move_more_shortcut", { shortcut: firstShortcut, direction: "up" });
      }
      await update("set_more_order_mode", { mode: previous.more_order_mode });
      await update("set_more_display", { display: previous.more_display });
    } finally { api.close(); }
  }
});
