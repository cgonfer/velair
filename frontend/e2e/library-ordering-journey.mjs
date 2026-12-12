/** Exercise visible ordering controls against an owned real HA instance. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { browserConnectOptions } from "./browser.mjs";
import { login, openPanel, readState, theme, connect, assertFitsViewport } from "./helpers.mjs";
import { ensureOrderingDashboard } from "./library-ordering-dashboard.mjs";
import { assertLibraryGeometry } from "./library-ordering-geometry.mjs";

const output = process.env.VELAIR_QUALITY_OUTPUT;
const state = readState();
const scenario = JSON.parse(readFileSync(process.env.VELAIR_ORDERING_SCENARIO, "utf8"));
const libraries = [
  ["profiles", "/schedules/profiles", 320, 844],
  ["modes", "/modes", 390, 844],
  ["templates", "/templates/templates", 844, 390],
  ["block_presets", "/templates/presets", 768, 1024],
  ["room_groups", "/room-groups", 1024, 768],
  ["shared_demand_groups", "/supply-control", 1440, 900],
];
function ids(data, library) {
  if (library === "room_groups") return Object.keys(data.room_groups);
  const items = library === "shared_demand_groups" ? data.settings.shared_demand_groups : data[library];
  return items.map(item => item.key ?? item.id);
}
function selection(data) {
  return { profile_selection: data.profile_selection, active_profile_ids: data.active_profile_ids,
    active_mode_id: data.active_mode_id, planned_return: data.planned_return,
    memberships: Object.fromEntries(data.modes.map(item => [item.key, item.profile_ids])) };
}
const api = await connect(state);
const options = browserConnectOptions();
const browser = await chromium.connect(options.wsEndpoint, options);
const report = { checks: [], expected_orders: {}, service_events: [] };
const context = await browser.newContext({ baseURL: state.base_url, viewport: { width: 1440, height: 900 },
  locale: "en-US", timezoneId: "Europe/Madrid", hasTouch: true });
const page = await context.newPage();
page.setDefaultTimeout(25_000);
page.on("dialog", dialog => dialog.accept()); // Only intentional fixture draft reloads use this.
try {
  await login(page, state);
  await ensureOrderingDashboard(api);
  const before = await api.call({ type: "velair/get_schedule" });
  report.selection = selection(before);
  const unsubscribe = await api.subscribe("call_service", event => {
    if (["climate", "switch"].includes(event.data?.domain)) report.service_events.push({ domain: event.data.domain, service: event.data.service });
  });
  // Calibrate the observer on an unused fictional fixture output; otherwise an
  // obsolete event subscription could make a no-actuation check pass vacuously.
  const calibrationSwitch = "switch.quality_switch_10";
  await api.service("switch", "turn_on", { entity_id: calibrationSwitch });
  await expect.poll(() => report.service_events.some(event => event.domain === "switch" && event.service === "turn_on")).toBe(true);
  await api.service("switch", "turn_off", { entity_id: calibrationSwitch });
  await expect.poll(() => report.service_events.some(event => event.domain === "switch" && event.service === "turn_off")).toBe(true);
  report.observer_calibration = "PASS: unused fictional switch turn_on and turn_off events received";
  report.service_events.length = 0;
  for (const [index, [library, route, width, height]] of libraries.entries()) {
    let interleavedUnits;
    if (library === "room_groups") {
      const current = await api.call({ type: "velair/get_schedule" });
      const groups = ids(current, "room_groups");
      const physical = current.control_units.filter(id => !groups.includes(id));
      interleavedUnits = [];
      for (let position = 0; position < Math.max(groups.length, physical.length); position++) {
        if (groups[position]) interleavedUnits.push(groups[position]);
        if (physical[position]) interleavedUnits.push(physical[position]);
      }
      await api.call({ type: "velair/update_settings", unit_order: interleavedUnits });
    }
    await page.setViewportSize({ width, height });
    const card = await openPanel(page, route);
    await theme(page, index % 2 === 1);
    await assertLibraryGeometry(card, library, width);
    const liveBefore = await api.call({ type: "velair/get_schedule" });
    const original = ids(liveBefore, library);
    const selectFirst = {
      profiles: ".profile-item-main", modes: ".mode-item.custom .mode-item-main",
      templates: ".templates-view .template-item-main", block_presets: "velair-preset-library .template-item-main",
      room_groups: "[data-select-group]", shared_demand_groups: "[data-select-supply]",
    }[library];
    await card.locator(selectFirst).first().click();
    const nameSelector = {
      profiles: 'input[aria-label="Profile name"]', modes: "#mode-name-input",
      templates: ".template-name-field input", block_presets: "velair-preset-library .template-name-field input",
      room_groups: 'velair-room-groups-settings [data-field="name"]',
      shared_demand_groups: 'velair-shared-demand-settings [data-field="name"]',
    }[library];
    const nameInput = card.locator(nameSelector).first();
    const originalName = await nameInput.inputValue();
    const draftName = `${originalName} draft`;
    await nameInput.fill(draftName);
    const first = card.locator(`.library-order-controls[data-library="${library}"][data-order-id="${original[0]}"]`);
    const last = card.locator(`.library-order-controls[data-library="${library}"][data-order-id="${original.at(-1)}"]`);
    await expect(first.locator('[data-direction="up"]')).toBeDisabled();
    await expect(last.locator('[data-direction="down"]')).toBeDisabled();
    const move = first.locator('[data-direction="down"]');
    await move.scrollIntoViewIfNeeded();
    await assertFitsViewport(move, page);
    const target = [original[1], original[0], ...original.slice(2)];
    if (width <= 390) await move.tap();
    else { await move.focus(); await move.press("Enter"); }
    await expect.poll(async () => ids(await api.call({ type: "velair/get_schedule" }), library)).toEqual(target);
    await expect.poll(async () => card.locator(`.library-order-controls[data-library="${library}"]`).evaluateAll(nodes => nodes.map(node => node.dataset.orderId))).toEqual(target);
    const liveAfter = await api.call({ type: "velair/get_schedule" });
    expect(selection(liveAfter)).toEqual(report.selection);
    await expect(nameInput).toHaveValue(draftName);
    const persistedItems = library === "room_groups" ? Object.values(liveAfter.room_groups)
      : library === "shared_demand_groups" ? liveAfter.settings.shared_demand_groups : liveAfter[library];
    expect(persistedItems.find(item => (item.key ?? item.id) === original[0]).name,
      "moving a dirty resource never submits its name draft").toBe(originalName);
    if (interleavedUnits) {
      let position = 0;
      expect(liveAfter.settings.unit_order, "group movement preserves each interleaved physical unit slot")
        .toEqual(interleavedUnits.map(id => original.includes(id) ? target[position++] : id));
      report.checks.push("Room groups reorder only group slots in an interleaved physical-unit order");
    }
    if (width > 390) await expect(move).toBeFocused();
    await nameInput.screenshot({ path: join(output, `draft-preserved-${library}.png`), animations: "disabled" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect.poll(async () => card.locator(`.library-order-controls[data-library="${library}"]`).evaluateAll(nodes => nodes.map(node => node.dataset.orderId))).toEqual(target);
    const list = card.locator(`.library-order-controls[data-library="${library}"]`).first();
    await list.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(output, `reordered-${library}.png`), animations: "disabled" });
    report.expected_orders[library] = target;
    report.checks.push(`visible ${library} controls, touch/keyboard movement, unchanged selected resource/name draft, API order and reload`);
    console.log(`journey: ${library} visible reorder, draft preservation and reload passed`);
  }
  await unsubscribe();
  expect(report.service_events, "reordering must not call climate or switch services").toEqual([]);
  const data = await api.call({ type: "velair/get_schedule" });
  expect(selection(data)).toEqual(report.selection);
  await page.setViewportSize({ width: 768, height: 1024 });

  let card = await openPanel(page);
  const setup = card.locator("velair-profiles-view .active-setup-card");
  await setup.locator(".active-setup-change").click();
  await expect.poll(() => setup.locator('[data-mode-selection^="custom:"]').evaluateAll(nodes => nodes.map(node => node.dataset.modeSelection.slice(7)))).toEqual(report.expected_orders.modes);
  await expect.poll(() => setup.locator('.active-setup-popover [data-profile-id]').evaluateAll(nodes => nodes.map(node => node.dataset.profileId))).toEqual(report.expected_orders.profiles);
  report.checks.push("Active setup Modes and Profiles use their canonical library order");

  card = await openPanel(page, "/modes");
  await card.locator("velair-profiles-view .mode-item.custom .mode-item-main").first().click();
  await expect.poll(() => card.locator(".mode-profile-choices .mode-profile-choice code").allTextContents()).toEqual(report.expected_orders.profiles);
  report.checks.push("Mode profile choices retain membership and use Profile order");

  async function checkTemplatePresetChoices(profile) {
    let editor;
    if (profile) {
      card = await openPanel(page, "/schedules/profiles");
      await card.locator("velair-profiles-view .profile-item-main").first().click();
      editor = card.locator("velair-profiles-view .profile-editor");
    } else {
      card = await openPanel(page, `/schedules/default?entity_id=${scenario.groups[0]}&weekday=monday`);
      editor = card.locator(".schedule");
    }
    const template = editor.locator(".schedule-config-row select").first();
    await expect(template).toBeVisible();
    await expect.poll(() => template.locator('option:not([value=""])').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(report.expected_orders.templates);
    await editor.locator(".advanced-climate-options .climate-options-toggle").first().click();
    const preset = editor.locator(".advanced-climate-options[open] .velair-preset-settings select");
    await expect(preset).toBeVisible();
    await expect.poll(() => preset.locator('option:not([value=""])').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(report.expected_orders.block_presets);
    report.checks.push(`${profile ? "Profile" : "Default"} schedule Template and preset choices follow library order`);
  }
  await checkTemplatePresetChoices(false);
  await checkTemplatePresetChoices(true);

  card = await openPanel(page, "/planned-return");
  const routine = card.locator("velair-planned-return");
  for (const field of ["away_target", "destination_target"]) {
    const select = routine.locator(`select[data-field="${field}"]`);
    await expect(select).toBeVisible();
    await expect.poll(() => select.locator('optgroup option[value^="mode:"]').evaluateAll(nodes => nodes.map(node => node.value.slice(5)))).toEqual(report.expected_orders.modes);
    await expect.poll(() => select.locator('optgroup option[value^="profile:"]').evaluateAll(nodes => nodes.map(node => node.value.slice(8)))).toEqual(report.expected_orders.profiles);
  }
  const destination = routine.locator('select[data-field="destination_target"]');
  await destination.selectOption("profile:weekend");
  let snapshot = await api.call({ type: "velair/get_schedule" });
  await api.call({ type: "velair/reorder_library", library: "profiles", ordered_ids: [...report.expected_orders.profiles].reverse(), expected_revision: snapshot.configuration_revision });
  await expect(destination).toHaveValue("profile:weekend");
  snapshot = await api.call({ type: "velair/get_schedule" });
  await api.call({ type: "velair/reorder_library", library: "profiles", ordered_ids: report.expected_orders.profiles, expected_revision: snapshot.configuration_revision });
  await expect(destination).toHaveValue("profile:weekend");
  await routine.locator('.footer-actions button[type="button"]').click();
  report.checks.push("Planned Return optgroups follow library order and retain an unsaved selected target during remote reorder");

  await page.goto("/velair-ordering/ordering?edit=1", { waitUntil: "domcontentloaded" });
  await page.locator("hui-card-options").getByRole("button", { name: "Edit", exact: true }).first().click();
  const supply = page.locator("hui-dialog-edit-card velair-card-editor select.supply-live-selector");
  await expect(supply).toHaveValue("living");
  await expect.poll(() => supply.locator('option:not([value=""])').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(report.expected_orders.shared_demand_groups);
  for (const id of ["office", "living", "office"]) {
    await supply.selectOption(id);
    await expect(supply).toHaveValue(id);
    await expect(supply.locator("option:checked")).toHaveAttribute("value", id);
  }
  snapshot = await api.call({ type: "velair/get_schedule" });
  const remoteSupplyOrder = [...report.expected_orders.shared_demand_groups].reverse();
  await api.call({ type: "velair/reorder_library", library: "shared_demand_groups", ordered_ids: remoteSupplyOrder, expected_revision: snapshot.configuration_revision });
  await expect.poll(() => supply.locator('option:not([value=""])').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(remoteSupplyOrder);
  await expect(supply).toHaveValue("office");
  snapshot = await api.call({ type: "velair/get_schedule" });
  await api.call({ type: "velair/reorder_library", library: "shared_demand_groups", ordered_ids: report.expected_orders.shared_demand_groups, expected_revision: snapshot.configuration_revision });
  await expect.poll(() => supply.locator('option:not([value=""])').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(report.expected_orders.shared_demand_groups);
  await expect(supply).toHaveValue("office");
  report.checks.push("native supply editor retains repeated office/living/office choices while live backend reorders update its options");
  report.checks.push("native Home Assistant card editor supply choices follow library order and retain selected ID");
  const nativeMode = (await api.call({ type: "get_states" })).find(item => item.entity_id.startsWith("select.") && item.attributes.options?.includes(data.modes[0].name));
  expect(nativeMode.attributes.options.slice(-data.modes.length)).toEqual(data.modes.map(item => item.name));
  report.checks.push("native Home Assistant Mode entity options follow custom Mode order");
  console.log("journey: all dependent selectors, native Mode and dirty Planned Return target passed");
  report.geometry_checks = [];
  for (const width of [320, 390, 844, 768, 1024, 1440, 340, 341, 420, 421, 480, 481, 600, 601, 760, 761, 900, 901]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [library, route] of libraries) {
      card = await openPanel(page, route);
      await assertLibraryGeometry(card, library, width);
      report.geometry_checks.push({ library, viewport_width: width, status: "PASS" });
    }
    console.log(`journey: six complete library row geometries passed at ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/velair-ordering/compact", { waitUntil: "domcontentloaded" });
  const compact = page.locator("hui-grid-card velair-card").first();
  await expect(compact.locator(".active-setup-card")).toBeVisible();
  expect((await compact.boundingBox()).width).toBeLessThanOrEqual(480);
  await compact.locator(".active-setup-change").click();
  await assertFitsViewport(compact.locator(".active-setup-change"), page);
  await assertFitsViewport(compact.locator(".active-setup-popover"), page);
  report.checks.push("real desktop dashboard narrow card container preserves visible Active setup controls and menu");
  report.status = "PASS";
} finally {
  writeFileSync(join(output, "journey.json"), JSON.stringify(report, null, 2));
  await context.close();
  api.close();
  await browser.close();
}
