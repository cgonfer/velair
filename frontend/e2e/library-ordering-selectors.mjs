/** Additional native schedule/Profile preset controls and HA card editor. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { browserConnectOptions } from "./browser.mjs";
import { login, openPanel, readState, theme, connect } from "./helpers.mjs";
import { ensureOrderingDashboard } from "./library-ordering-dashboard.mjs";

const output = process.env.VELAIR_QUALITY_OUTPUT;
const phase = process.env.VELAIR_ORDERING_PHASE;
const state = readState();
const scenario = JSON.parse(readFileSync(process.env.VELAIR_ORDERING_SCENARIO, "utf8"));
const sizes = [["narrow-mobile", 320, 844], ["mobile", 390, 844], ["mobile-landscape", 844, 390],
  ["tablet", 768, 1024], ["tablet-landscape", 1024, 768], ["desktop", 1440, 900]];
const captures = [];
const containers = [];
mkdirSync(output, { recursive: true });
const options = browserConnectOptions();
const browser = await chromium.connect(options.wsEndpoint, options);
const api = await connect(state);
try {
  await ensureOrderingDashboard(api);
  const context = await browser.newContext({ baseURL: state.base_url, viewport: { width: 1440, height: 900 }, locale: "en-US", timezoneId: "Europe/Madrid" });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  await login(page, state);
  async function capture(surface, size, width, height, dark, target) {
    await expect(target).toBeVisible();
    await target.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    const suffix = dark ? "dark" : "light";
    const name = `${surface}-${size}-${suffix}.png`;
    const detail = `${surface}-${size}-${suffix}-detail.png`;
    await page.screenshot({ path: join(output, name), animations: "disabled", caret: "hide" });
    await target.screenshot({ path: join(output, detail), animations: "disabled", caret: "hide" });
    const records = surface === "container-active-setup" ? containers : captures;
    records.push({ library: surface, size, width, height, theme: suffix, file: name, detail,
      sha256: createHash("sha256").update(readFileSync(join(output, name))).digest("hex") });
    writeFileSync(join(output, surface === "container-active-setup" ? "containers-manifest.json" : "selectors-manifest.json"), JSON.stringify({ phase, captures: records }, null, 2));
    console.log(`${phase}: ${surface} ${size} ${suffix}`);
  }
  for (const [size, width, height] of process.env.VELAIR_ORDERING_CONTAINERS_ONLY ? [] : sizes) {
    await page.setViewportSize({ width, height });
    for (const dark of [false, true]) {
      let card = await openPanel(page, `/schedules/default?entity_id=${scenario.groups[0]}&weekday=monday`);
      await theme(page, dark);
      await card.locator(".schedule .advanced-climate-options .climate-options-toggle").first().click();
      await capture("selector-schedule-presets", size, width, height, dark,
        card.locator(".schedule .advanced-climate-options[open] .advanced-climate-options-fields"));
      card = await openPanel(page, "/schedules/profiles");
      await theme(page, dark);
      await card.locator("velair-profiles-view .profile-item-main").first().click();
      await capture("selector-profile-templates", size, width, height, dark,
        card.locator("velair-profiles-view .profile-editor .schedule-config-row").first());
      await card.locator("velair-profiles-view .profile-editor .advanced-climate-options .climate-options-toggle").first().click();
      await capture("selector-profile-presets", size, width, height, dark,
        card.locator("velair-profiles-view .profile-editor .advanced-climate-options[open] .advanced-climate-options-fields"));
      await page.goto("/velair-ordering/ordering?edit=1", { waitUntil: "domcontentloaded" });
      await theme(page, dark);
      const edit = page.locator("hui-card-options").getByRole("button", { name: "Edit", exact: true }).first();
      await expect(edit).toBeVisible();
      await edit.click();
      const editor = page.locator("hui-dialog-edit-card velair-card-editor");
      await expect(editor.locator("select.supply-live-selector option")).toHaveCount(4);
      await capture("selector-supply-card-editor", size, width, height, dark, editor.locator(".supply-live-options"));
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const dark of [false, true]) {
    await page.goto("/velair-ordering/compact", { waitUntil: "domcontentloaded" });
    await theme(page, dark);
    const compact = page.locator("hui-grid-card velair-card").first();
    await expect(compact.locator(".active-setup-card")).toBeVisible();
    const box = await compact.boundingBox();
    expect(box.width, "desktop dashboard actually constrains the card width").toBeLessThanOrEqual(480);
    await compact.locator(".active-setup-change").click();
    await capture("container-active-setup", "desktop", 1440, 900, dark, compact.locator(".active-setup-card"));
  }
  await context.close();
} catch (error) {
  console.error(error);
  throw error;
} finally {
  api.close();
  await browser.close();
}
