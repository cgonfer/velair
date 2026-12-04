/** Real-HA paired captures; no browser/API response replacement. */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { browserConnectOptions } from "./browser.mjs";
import { login, openPanel, readState, theme, connect } from "./helpers.mjs";
import { assertLibraryGeometry } from "./library-ordering-geometry.mjs";

const output = process.env.VELAIR_QUALITY_OUTPUT;
const phase = process.env.VELAIR_ORDERING_PHASE;
const cancellation = join(output, ".cancel-capture");
if (existsSync(cancellation)) {
  unlinkSync(cancellation);
  throw new Error("Capture cancelled by its task owner before browser work");
}
const state = readState();
const scenario = JSON.parse(readFileSync(process.env.VELAIR_ORDERING_SCENARIO, "utf8"));
const sizes = [["narrow-mobile", 320, 844], ["mobile", 390, 844], ["mobile-landscape", 844, 390],
  ["tablet", 768, 1024], ["tablet-landscape", 1024, 768], ["desktop", 1440, 900]];
const libraries = [
  ["profiles", "/schedules/profiles", "velair-profiles-view .profile-library .template-list-wrap"],
  ["modes", "/modes", "velair-profiles-view .mode-library .template-list-wrap"],
  ["templates", "/templates/templates", ".templates-view .template-list-wrap"],
  ["presets", "/templates/presets", "velair-preset-library .template-list-wrap"],
  ["room-groups", "/room-groups", "velair-room-groups-settings .template-list-wrap"],
  ["supply-control", "/supply-control", "velair-shared-demand-settings .template-list-wrap"],
];
const captures = [];
async function captureSurface(page, surface, size, width, height, dark, target) {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const suffix = dark ? "dark" : "light";
  const name = `${surface}-${size}-${suffix}.png`;
  const detail = `${surface}-${size}-${suffix}-detail.png`;
  await page.screenshot({ path: join(output, name), animations: "disabled", caret: "hide" });
  await target.screenshot({ path: join(output, detail), animations: "disabled", caret: "hide" });
  captures.push({ library: surface, size, width, height, theme: suffix, file: name, detail,
    sha256: createHash("sha256").update(readFileSync(join(output, name))).digest("hex") });
  writeFileSync(join(output, "manifest.json"), JSON.stringify({ phase, captures }, null, 2));
  console.log(`${phase}: ${surface} ${size} ${suffix}`);
}
mkdirSync(output, { recursive: true });
const options = browserConnectOptions();
const browser = await chromium.connect(options.wsEndpoint, options);
const api = await connect(state);
try {
  await expect.poll(async () => (await api.call({ type: "get_config" })).state, { timeout: 90_000 }).toBe("RUNNING");
  const context = await browser.newContext({ baseURL: state.base_url, viewport: { width: 1440, height: 900 },
    locale: "en-US", timezoneId: "Europe/Madrid" });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  await login(page, state);
  for (const [size, width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const dark of [false, true]) {
      for (const [library, route, selector] of libraries) {
        const card = await openPanel(page, route);
        await theme(page, dark);
        const list = card.locator(selector);
        await expect(list).toBeVisible();
        await expect(list.locator(".template-item").first()).toBeVisible();
        if (phase === "after") {
          await assertLibraryGeometry(card, { presets: "block_presets", "room-groups": "room_groups", "supply-control": "shared_demand_groups" }[library] ?? library, width);
        }
        await list.scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(150);
        const suffix = dark ? "dark" : "light";
        const name = `${library}-${size}-${suffix}.png`;
        await page.screenshot({ path: join(output, name), animations: "disabled", caret: "hide" });
        const detail = `${library}-${size}-${suffix}-library.png`;
        await list.screenshot({ path: join(output, detail), animations: "disabled", caret: "hide" });
        captures.push({ library, size, width, height, theme: suffix, file: name, detail,
          sha256: createHash("sha256").update(readFileSync(join(output, name))).digest("hex") });
        writeFileSync(join(output, "manifest.json"), JSON.stringify({ phase, captures }, null, 2));
        console.log(`${phase}: ${library} ${size} ${suffix}`);
      }
      let card = await openPanel(page);
      await theme(page, dark);
      const setup = card.locator("velair-profiles-view .active-setup-card");
      await setup.locator(".active-setup-change").click();
      await captureSurface(page, "selector-active-setup", size, width, height, dark, setup.locator(".active-setup-popover"));
      card = await openPanel(page, "/modes");
      await theme(page, dark);
      await card.locator("velair-profiles-view .mode-item.custom .mode-item-main").first().click();
      await captureSurface(page, "selector-mode-profiles", size, width, height, dark,
        card.locator("velair-profiles-view .mode-profile-choices"));
      card = await openPanel(page, `/schedules/default?entity_id=${scenario.groups[0]}&weekday=monday`);
      await theme(page, dark);
      await captureSurface(page, "selector-schedule-templates", size, width, height, dark,
        card.locator(".schedule .schedule-config-row").first());
      card = await openPanel(page, "/planned-return");
      await theme(page, dark);
      await captureSurface(page, "selector-planned-return", size, width, height, dark,
        card.locator("velair-planned-return .absence-rule"));
    }
  }
  await context.close();
} finally {
  api.close();
  await browser.close();
}
