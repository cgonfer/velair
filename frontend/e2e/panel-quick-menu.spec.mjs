import { expect, test } from "@playwright/test";
import { assertFitsViewport, openPanel, theme } from "./helpers.mjs";

const available = [
  ["schedules/profiles", "Profile schedules"],
  ["templates/templates", "Templates"],
  ["templates/presets", "Climate presets"],
  ["planned-return", "Planned return"],
  ["sensors", "Room Assist"],
  ["comfort", "Comfort"],
  ["preconditioning", "Preconditioning"],
  ["room-groups", "Room groups"],
  ["supply-control", "Supply control"],
  ["diagnostics", "Diagnostics"],
  ["settings", "Settings"],
];

const scenarios = [
  { name: "empty", shortcuts: [], grouped: false },
  { name: "two shortcuts", shortcuts: [available[1], available[7]], grouped: false },
  { name: "many shortcuts", shortcuts: available, grouped: true },
];

for (const { name, shortcuts, grouped } of scenarios) {
  test(`lays out Quick access with ${name}`, async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 320, height: 700 });
    // Keep the real HA connection and supply only a view-specific selection for this page.
    await page.routeWebSocket(/\/api\/websocket(?:\?.*)?$/, socket => {
      const server = socket.connectToServer();
      socket.onMessage(raw => {
        const message = JSON.parse(String(raw));
        if (message.type !== "velair/get_panel_navigation") {
          server.send(raw);
          return;
        }
        socket.send(JSON.stringify({ type: "result", id: message.id, success: true, result: {
          pinned_views: ["modes"],
          groups: {
            schedules: { mode: "first", default_subsection: "default" },
            templates: { mode: "none", default_subsection: "templates" },
          },
          introduction: "ineligible",
          show_intro: false,
          more_shortcuts: shortcuts.map(([key]) => key),
        } }));
      });
    });

    await openPanel(page, "/schedules/default");
    const more = page.getByRole("button", { name: "More", exact: true });
    const dialog = page.getByRole("dialog", { name: "Quick access", exact: true });
    const list = dialog.locator(".shortcuts");
    const edit = dialog.getByRole("button", { name: "Customize menu", exact: true });
    for (const dark of [false, true]) {
      await theme(page, dark);
      if (testInfo.project.use.hasTouch) await more.tap();
      else await more.click();
      await expect(dialog).toBeVisible();
      await expect.poll(() => list.evaluate(element => element.scrollTop)).toBe(0);
      await expect.poll(() => dialog.evaluate(element => {
        const red = Number(getComputedStyle(element).backgroundColor.match(/[\d.]+/)?.[0]);
        return red < 128;
      })).toBe(dark);
      await expect(list.getByRole("button")).toHaveText(shortcuts.map(([, label]) => label));
      await expect(dialog.getByRole("heading", { level: 3 })).toHaveText(grouped ? [
        "Routines and schedules", "Temperature and comfort", "Equipment", "Settings and support",
      ] : []);
      if (!shortcuts.length) await expect(list.getByRole("status")).toHaveText("No shortcuts yet.");
      await assertFitsViewport(dialog, page, { vertical: true });
      await assertFitsViewport(edit, page, { vertical: true });
      const footer = dialog.locator("footer");
      await expect(footer).toHaveCSS("border-top-width", "1px");
      await expect(edit.locator("ha-icon")).toHaveAttribute("icon", "mdi:cog-outline");
      await expect(edit.locator("ha-icon")).toHaveAttribute("aria-hidden", "true");
      const emphasis = await edit.evaluate(button => {
        const style = getComputedStyle(button);
        const surface = getComputedStyle(button.closest("dialog"));
        return { filled: style.backgroundColor !== "rgba(0, 0, 0, 0)", primaryText: style.color === surface.color };
      });
      const empty = shortcuts.length === 0;
      expect(emphasis).toEqual({ filled: empty, primaryText: empty });
      const footerBounds = await footer.boundingBox();
      const editBounds = await edit.boundingBox();
      expect(footerBounds.height).toBeLessThanOrEqual(50);
      expect(editBounds.height).toBeGreaterThanOrEqual(44);
      const footerPadding = await footer.evaluate(element => {
        const { paddingLeft, paddingRight } = getComputedStyle(element);
        return { left: parseFloat(paddingLeft), right: parseFloat(paddingRight) };
      });
      expect(editBounds.x).toBeCloseTo(footerBounds.x + footerPadding.left, 0);
      expect(editBounds.width).toBeCloseTo(footerBounds.width - footerPadding.left - footerPadding.right, 0);
      if (!empty && !grouped) {
        const shortcutBounds = await list.getByRole("button").first().boundingBox();
        expect(editBounds.x).toBeCloseTo(shortcutBounds.x, 0);
        expect(editBounds.width).toBeCloseTo(shortcutBounds.width, 0);
      }
      expect(await list.getByRole("button").evaluateAll(items => items.every(item => item.offsetHeight >= 44))).toBe(true);
      const dimensions = await list.evaluate(element => ({ height: element.scrollHeight, visible: element.clientHeight }));
      expect(dimensions.height > dimensions.visible + 1).toBe(grouped);

      if (process.env.VELAIR_QUALITY_VISUAL === "capture") {
        await page.screenshot({ path: testInfo.outputPath(`${dark ? "dark" : "light"}.png`), animations: "disabled" });
      }
      if (grouped) {
        await list.evaluate(element => { element.scrollTop = element.scrollHeight; });
        expect(await footer.boundingBox()).toEqual(footerBounds);
        await expect(list.getByRole("button", { name: "Settings", exact: true })).toBeInViewport();
      }

      if (dark) {
        await dialog.evaluate(element => { element.style.fontSize = "20px"; });
        await assertFitsViewport(dialog, page, { vertical: true });
        await assertFitsViewport(edit, page, { vertical: true });
        expect(await list.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(more).toBeFocused();
      await expect(page).toHaveURL(/\/velair\/schedules\/default$/);
    }
  });
}
