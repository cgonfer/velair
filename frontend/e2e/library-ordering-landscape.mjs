/** Repair native landscape framing and record real expanded-height details. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { browserConnectOptions } from "./browser.mjs";
import { login, openPanel, readState, theme, connect } from "./helpers.mjs";
import { ensureOrderingDashboard } from "./library-ordering-dashboard.mjs";
import { positionCaptureTarget } from "../../scripts/screenshots/browser/capture-framing.mjs";

const output = process.env.VELAIR_QUALITY_OUTPUT;
const state = readState();
const scenario = JSON.parse(readFileSync(process.env.VELAIR_ORDERING_SCENARIO, "utf8"));
const manifests = ["manifest.json", "selectors-manifest.json"].map(file => ({ file, data: JSON.parse(readFileSync(join(output, file), "utf8")) }));
const landscapeRecords = manifests.flatMap(item => item.data.captures).filter(row => row.size === "mobile-landscape");
expect(landscapeRecords).toHaveLength(28);
const records = process.env.VELAIR_ORDERING_REFRAME_RESUME
  ? landscapeRecords.filter(row => !row.framing || !row.detailViewport) : landscapeRecords;
const hash = file => createHash("sha256").update(readFileSync(join(output, file))).digest("hex");
const options = browserConnectOptions();
const browser = await chromium.connect(options.wsEndpoint, options);
const api = await connect(state);
const context = await browser.newContext({ baseURL: state.base_url, viewport: { width: 844, height: 390 }, locale: "en-US", timezoneId: "Europe/Madrid" });
const page = await context.newPage();
page.setDefaultTimeout(25_000);

async function position(target) {
  await expect(target).toBeVisible();
  const header = page.locator("velair-sidebar-panel .header");
  const bounds = await header.count() ? await header.boundingBox() : null;
  // HA's native card dialog has a 56px title bar; its editor tabs scroll with
  // the body. The sidebar panel instead has two sticky bars totalling 104px.
  const cardDialog = await page.locator("hui-dialog-edit-card").count();
  const clearance = bounds ? bounds.height + 12 : cardDialog ? 64 : 116;
  await target.evaluate(positionCaptureTarget, clearance);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return clearance;
}

async function prepare(surface, dark) {
  const libraries = {
    profiles: ["/schedules/profiles", "velair-profiles-view .profile-library .template-list-wrap"],
    modes: ["/modes", "velair-profiles-view .mode-library .template-list-wrap"],
    templates: ["/templates/templates", ".templates-view .template-list-wrap"],
    presets: ["/templates/presets", "velair-preset-library .template-list-wrap"],
    "room-groups": ["/room-groups", "velair-room-groups-settings .template-list-wrap"],
    "supply-control": ["/supply-control", "velair-shared-demand-settings .template-list-wrap"],
  };
  let target;
  if (libraries[surface]) {
    const [route, selector] = libraries[surface];
    const card = await openPanel(page, route);
    await theme(page, dark);
    target = card.locator(selector);
  } else if (surface === "selector-active-setup") {
    const card = await openPanel(page);
    await theme(page, dark);
    const setup = card.locator("velair-profiles-view .active-setup-card");
    await position(setup.locator(".active-setup-change"));
    await setup.locator(".active-setup-change").click();
    target = setup.locator(".active-setup-popover");
  } else if (surface === "selector-mode-profiles") {
    const card = await openPanel(page, "/modes");
    await theme(page, dark);
    await card.locator(".mode-item.custom .mode-item-main").first().click();
    target = card.locator(".mode-profile-choices");
  } else if (surface.startsWith("selector-schedule") || surface.startsWith("selector-profile")) {
    const profile = surface.startsWith("selector-profile");
    const card = await openPanel(page, profile ? "/schedules/profiles" : `/schedules/default?entity_id=${scenario.groups[0]}&weekday=monday`);
    await theme(page, dark);
    if (profile) await card.locator("velair-profiles-view .profile-item-main").first().click();
    const editor = profile ? card.locator("velair-profiles-view .profile-editor") : card.locator(".schedule");
    if (surface.endsWith("presets")) {
      const trigger = editor.locator(".advanced-climate-options .climate-options-toggle").first();
      await position(trigger);
      await trigger.click();
      target = editor.locator(".advanced-climate-options[open] .advanced-climate-options-fields");
    } else target = editor.locator(".schedule-config-row").first();
  } else if (surface === "selector-planned-return") {
    const card = await openPanel(page, "/planned-return");
    await theme(page, dark);
    target = card.locator("velair-planned-return .absence-rule");
  } else if (surface === "selector-supply-card-editor") {
    await page.goto("/velair-ordering/ordering?edit=1", { waitUntil: "domcontentloaded" });
    await theme(page, dark);
    await page.locator("hui-card-options").getByRole("button", { name: "Edit", exact: true }).first().click();
    target = page.locator("hui-dialog-edit-card velair-card-editor .supply-live-options");
    await expect(target.locator("select.supply-live-selector option")).toHaveCount(4);
  } else throw new Error(`Unknown landscape surface ${surface}`);
  await page.evaluate(() => document.fonts.ready);
  const clearance = await position(target);
  const bounds = await target.boundingBox();
  expect(bounds.y, `${surface} starts below sticky HA bars`).toBeGreaterThanOrEqual(clearance - 1);
  expect(bounds.y, `${surface} heading starts within native viewport`).toBeLessThan(page.viewportSize().height - 70);
  return { target, clearance, bounds };
}

try {
  await ensureOrderingDashboard(api);
  await login(page, state);
  for (const row of records) {
    const dark = row.theme === "dark";
    await page.setViewportSize({ width: 844, height: 390 });
    let prepared = await prepare(row.library, dark);
    await page.screenshot({ path: join(output, row.file), animations: "disabled", caret: "hide" });
    row.sha256 = hash(row.file);
    row.framing = { targetTop: prepared.bounds.y, stickyHeaderClearance: prepared.clearance, viewport: { width: 844, height: 390 } };
    const fullHeight = await prepared.target.evaluate(element => Math.max(element.scrollHeight, element.getBoundingClientRect().height));
    const detailHeight = Math.max(900, Math.ceil(fullHeight) + 240);
    await page.setViewportSize({ width: 844, height: detailHeight });
    prepared = await prepare(row.library, dark);
    const box = prepared.bounds;
    expect(box.y + box.height, `${row.library} complete detail fits expanded viewport`).toBeLessThanOrEqual(detailHeight + 1);
    await page.screenshot({ path: join(output, row.detail), clip: { x: box.x, y: box.y, width: box.width, height: box.height }, animations: "disabled", caret: "hide" });
    row.detailSha256 = hash(row.detail);
    row.detailViewport = { width: 844, height: detailHeight };
    const detailBytes = readFileSync(join(output, row.detail));
    row.detailSize = { width: detailBytes.readUInt32BE(16), height: detailBytes.readUInt32BE(20) };
    row.detailBounds = { x: box.x, y: box.y, width: box.width, height: box.height };
    row.detailFraming = "Actual element crop at the same width in an expanded-height browser viewport; native primary remains 844x390";
    for (const manifest of manifests) writeFileSync(join(output, manifest.file), JSON.stringify(manifest.data, null, 2));
    console.log(`landscape framed: ${row.library} ${row.theme}; native844x390, detail844x${detailHeight}`);
  }
} finally {
  await context.close();
  api.close();
  await browser.close();
}
