import { test, expect } from "@playwright/test";
import {
  assertFitsViewport, connect, openPanel, openSchedule,
  readState,
} from "./helpers.mjs";
import { setDay, setWeek } from "./control-helpers.mjs";

const state = readState();
const action = (id, variant = "default") => ({ annotation: [
  { type: "velair-action", description: id }, { type: "velair-variant", description: variant },
] });
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

async function useControl(locator, testInfo) {
  // WebKit's automatic scroll can tuck the input behind the sticky HA header.
  if (testInfo.project.use.browserName === "webkit" && testInfo.project.use.hasTouch
      && await locator.evaluate(element => element.matches("input.temperature-input"))) {
    await locator.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await assertFitsViewport(locator, locator.page(), { vertical: true });
    const box = await locator.boundingBox();
    await locator.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(locator).toBeFocused();
    return;
  }
  await locator.scrollIntoViewIfNeeded();
  if (testInfo.project.use.hasTouch) await locator.tap();
  else await locator.click();
}

async function restoreAll(operations, message) {
  const errors = [];
  for (const operation of operations) {
    try { await operation(); } catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, message);
}

async function restoreSelection(api, selection) {
  const base = selection.base_mode_id
    ? { type: "velair/select_mode", selection: { kind: "custom", key: selection.base_mode_id } }
    : { type: "velair/activate_profiles", profile_ids: selection.base_profile_ids || [] };
  await restoreAll([
    () => api.call(base),
    ...Object.entries(selection.zone_profile_overrides || {}).map(([entity_id, profile_id]) =>
      () => api.call({ type: "velair/set_zone_profile", entity_id, profile_id })),
  ], "Could not fully restore the previous profile selection");
}

test("panel navigation and critical surfaces fit the viewport", action("panel.navigate"), async ({ page }) => {
  await test.step("panel.open-pages", async () => {
    for (const route of ["", "/schedules/default", "/modes", "/settings"]) {
      const card = await openPanel(page, route);
      await assertFitsViewport(card, page);
      await expect(card.locator(".notice.error")).toHaveCount(0);
      if (route === "/settings") {
        const title = card.locator(".settings-zone-toolbar .section-label");
        const name = card.locator(".settings-zone-title strong").first();
        const summary = card.locator(".settings-zone-summary").first();
        for (const label of [title, name]) {
          await expect(label).toHaveCSS("font-size", "14px");
          await expect(label).toHaveCSS("font-weight", "600");
        }
        await expect(summary).toHaveCSS("font-size", "12px");
        await expect(summary).toHaveCSS("font-weight", "400");
      }
    }
  });
});

for (const [index, kind] of ["heat", "cool", "range"].entries()) {
  test(`${kind} schedule controls remain usable and saved fields persist`, action("schedule.edit-save", { heat: "heating-usable", cool: "cooling-usable", range: "range-usable" }[kind]), async ({ page }, testInfo) => {
    const api = await connect(state);
    const entity = state.climate_entities[index];
    const before = await api.call({ type: "velair/get_schedule" });
    const original = before.zones[entity].schedule.monday || [];
    const originalLink = before.zones[entity].template_links?.monday;
    const block = kind === "range"
      ? { start: "00:00", action: "set_temperature", hvac_mode: "heat_cool", target_temp_low: 19, target_temp_high: 25 }
      : { start: "00:00", action: "set_temperature", hvac_mode: kind, temperature: 21 };
    try {
      await setDay(api, entity, "monday", [block, { ...block, start: "23:59" }]);
      const expected = structuredClone((await api.call({ type: "velair/get_schedule" })).zones[entity].schedule.monday);
      expected[0][kind === "range" ? "target_temp_low" : "temperature"] = kind === "range" ? 19.5 : 21.5;
      const card = await test.step("schedule.open", () => openSchedule(page, entity));
      if (kind === "range") {
        const labels = card.locator(".editable-block").first().locator(".range-input-label");
        await expect(labels).toHaveCount(2);
        for (const label of await labels.all()) {
          await expect(label).toHaveCSS("font-size", testInfo.project.name === "mobile" ? "8px" : "9px");
          await expect(label).toHaveCSS("font-weight", "600");
        }
      }
      const target = card.locator(".editable-block input.temperature-input").first();
      await test.step("schedule.change-temperature", async () => {
        await useControl(target, testInfo);
        await assertFitsViewport(target, page, { vertical: true });
        await target.fill(kind === "range" ? "19.5" : "21.5");
        await target.press("Tab");
      });
      await test.step("schedule.help-return", async () => {
        await useControl(card.locator(".documentation-help-button").first(), testInfo);
        const dialog = card.locator("dialog.documentation-dialog[open]");
        await expect(dialog).toBeVisible();
        await assertFitsViewport(dialog, page, { vertical: true });
        await useControl(dialog.getByRole("button", { name: "Close", exact: true }), testInfo);
        await expect(dialog).toHaveCount(0);
        await useControl(target, testInfo);
        await expect(target).toBeFocused();
        await expect(target).toHaveValue(kind === "range" ? "19.5" : "21.5");
      });
      await test.step("schedule.save", async () => {
        const save = card.locator(".schedule-save-footer button");
        await expect(save).toBeEnabled();
        await save.scrollIntoViewIfNeeded();
        await assertFitsViewport(save, page, { vertical: true });
        await useControl(save, testInfo);
        await expect.poll(async () => {
          const result = await api.call({ type: "velair/get_schedule" });
          return result.zones[entity].schedule.monday;
        }).toEqual(expected);
      });
      await test.step("schedule.reload", async () => {
        await page.reload({ waitUntil: "domcontentloaded" });
        // Re-select persisted Monday; the panel consumes transient query parameters.
        await openSchedule(page, entity);
        await expect(page.locator(".editable-block input.temperature-input").first()).toHaveValue(kind === "range" ? "19.5" : "21.5");
        expect((await api.call({ type: "velair/get_schedule" })).zones[entity].schedule.monday).toEqual(expected);
        if (kind === "range") {
          await expect(page.locator(".editable-block").first().locator("input.temperature-input").nth(1)).toHaveValue("25");
        }
      });
    } finally {
      try { await setDay(api, entity, "monday", original, originalLink); }
      finally { api.close(); }
    }
  });
}

test("a profile schedule applies to a climate and returns to the base schedule", action("profile.create-activate", "effective"), async ({ page }, testInfo) => {
  const api = await connect(state);
  const before = await api.call({ type: "velair/get_schedule" });
  const entity = state.climate_entities[0];
  const previousSelection = structuredClone(before.profile_selection || { base_profile_ids: [] });
  const originalWeek = structuredClone(before.zones[entity].schedule);
  const originalLinks = structuredClone(before.zones[entity].template_links || {});
  const config = await api.call({ type: "get_config" });
  const entityName = (await api.call({ type: "get_states" })).find(item => item.entity_id === entity).attributes.friendly_name;
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: config.time_zone, weekday: "long" }).format(new Date()).toLowerCase();
  const baseline = { start: "00:00", action: "set_temperature", hvac_mode: "heat", temperature: 19 };
  const profileTarget = 23;
  let created;
  try {
    await test.step("profile.prepare", async () => {
      await api.call({ type: "velair/activate_profiles", profile_ids: [] });
      await setWeek(api, entity, [baseline]);
      await api.call({ type: "velair/resume_automatic_control", entity_id: entity });
      await api.service("velair", "apply_schedule", { entity_id: entity });
      await expect.poll(async () => (await api.call({ type: "get_states" })).find(item => item.entity_id === entity)?.attributes.temperature).toBe(19);
    });
    const profiles = await test.step("profile.create", async () => {
      const card = await openPanel(page, "/schedules/profiles");
      const profiles = card.locator("velair-profiles-view");
      await useControl(profiles.locator('button[title="New profile"]'), testInfo);
      const previousKeys = new Set(before.profiles.map(profile => profile.key));
      const name = profiles.getByRole("textbox", { name: "Profile name", exact: true });
      await expect(name).toBeVisible();
      const afterAdd = await api.call({ type: "velair/get_schedule" });
      expect(afterAdd.profiles.filter(profile => !previousKeys.has(profile.key))).toEqual([]);
      await name.fill("Quality browser profile");
      await useControl(profiles.getByRole("button", { name: "Save Profile", exact: true }), testInfo);
      await expect.poll(async () => {
        const response = await api.call({ type: "velair/get_schedule" });
        created = response.profiles.find(profile => !previousKeys.has(profile.key));
        return created?.name;
      }).toBe("Quality browser profile");
      await expect(name).toHaveValue("Quality browser profile");
      return profiles;
    });
    await test.step("profile.edit-schedule", async () => {
      await useControl(profiles.locator(".profile-workspace-zone-option").filter({ hasText: entityName }), testInfo);
      await expect(profiles.locator(".profile-workspace-zone .profile-zone-identity")).toContainText(entity);
      await profiles.locator(".profile-workspace-zone .profile-zone-actions select").selectOption("schedule");
      await useControl(profiles.locator(`.day-tab[data-weekday="${weekday}"]`), testInfo);
      await useControl(profiles.locator(".profile-block-list .draft-add-button"), testInfo);
      const block = profiles.locator(".editable-block").first();
      await block.locator('input[type="time"]').fill("00:00");
      await block.locator("select").first().selectOption("heat");
      const input = block.locator("input.temperature-input").first();
      await useControl(input, testInfo);
      await input.fill(String(profileTarget));
      await input.press("Tab");
      await useControl(profiles.locator(".profile-workspace-save button"), testInfo);
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).profiles.find(profile => profile.key === created.key)?.zones[entity]?.schedule[weekday]?.[0]?.temperature).toBe(profileTarget);
    });
    await test.step("profile.activate", async () => {
      await useControl(profiles.getByRole("button", { name: "Set as base: Quality browser profile", exact: true }), testInfo);
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).profile_selection?.base_profile_ids).toContain(created.key);
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).effective_zone_profiles[entity]).toBe(created.key);
      await expect.poll(async () => {
        const climate = (await api.call({ type: "get_states" })).find(item => item.entity_id === entity);
        return { mode: climate?.state, temperature: climate?.attributes.temperature };
      }).toEqual({ mode: "heat", temperature: profileTarget });
    });
    await test.step("profile.reopen", async () => {
      await page.reload({ waitUntil: "domcontentloaded" });
      const reopened = page.locator("velair-profiles-view");
      await useControl(reopened.locator(".profile-item-main").filter({ hasText: "Quality browser profile" }), testInfo);
      await useControl(reopened.locator(".profile-workspace-zone-option").filter({ hasText: entityName }), testInfo);
      await useControl(reopened.locator(`.day-tab[data-weekday="${weekday}"]`), testInfo);
      await expect(reopened.locator(".editable-block input.temperature-input").first()).toHaveValue(String(profileTarget));
      const saved = await api.call({ type: "velair/get_schedule" });
      expect(saved.profile_selection.base_profile_ids).toContain(created.key);
      expect(saved.effective_zone_profiles[entity]).toBe(created.key);
    });
    await test.step("profile.restore-base", async () => {
      // The Profiles workspace edits definitions; the public Modes page owns
      // the active-setup selector and its Default action.
      const modes = (await openPanel(page, "/modes")).locator("velair-profiles-view");
      await useControl(modes.locator(".active-setup-menu > summary"), testInfo);
      await useControl(modes.locator('[data-mode-selection="default"]'), testInfo);
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).profile_selection.base_profile_ids).toEqual([]);
      await expect.poll(async () => {
        const climate = (await api.call({ type: "get_states" })).find(item => item.entity_id === entity);
        return { mode: climate?.state, temperature: climate?.attributes.temperature };
      }).toEqual({ mode: "heat", temperature: 19 });
    });
  } finally {
    try {
      await restoreAll([
        ...weekdays.map(day => () => setDay(api, entity, day, originalWeek[day] || [], originalLinks[day])),
        () => restoreSelection(api, previousSelection),
        ...(created ? [() => api.call({ type: "velair/delete_profile", key: created.key })] : []),
      ], "Could not fully restore the profile journey's original state");
    } finally { api.close(); }
  }
});

test("documentation dialog opens, fits and can be dismissed", action("help.open-close"), async ({ page }) => {
  const card = await openPanel(page, "/schedules/default");
  const dialog = await test.step("help.open", async () => {
    await card.locator(".documentation-help-button").first().click();
    const dialog = card.locator("dialog.documentation-dialog[open]");
    await expect(dialog).toBeVisible();
    await assertFitsViewport(dialog, page, { vertical: true });
    return dialog;
  });
  await test.step("help.close", async () => {
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test("committed frontend registers and controls a real Lovelace climate card", action("card.manual-temperature"), async ({ page }) => {
  const api = await connect(state);
  let dashboard;
  try {
    // A restart intentionally restores the virtual device off. Establish this
    // scenario's state rather than depending on earlier tests.
    await api.service("velair_test", "control", { entity_id: state.climate_entities[0], available: true, hvac_mode: "heat", temperature: 21 });
    dashboard = await api.call({ type: "lovelace/dashboards/create", url_path: "quality-dashboard", title: "Velair quality", mode: "storage", show_in_sidebar: false, require_admin: true });
    await api.call({ type: "lovelace/config/save", url_path: "quality-dashboard", config: { views: [{ title: "Velair quality", path: "quality", cards: [{
      type: "custom:velair-card", title: "Quality climate", view: "climate", selected_entity: state.climate_entities[0],
      entities: [state.climate_entities[0]], climate_show_controls: true,
    }] }] } });
    const card = await test.step("card.open", async () => {
      await page.goto("/quality-dashboard/quality", { waitUntil: "domcontentloaded" });
      const card = page.locator("velair-card");
      await expect(card).toBeVisible({ timeout: 45_000 });
      await expect(card.locator(".climate-card-view")).toBeVisible();
      await assertFitsViewport(card, page);
      return card;
    });
    await test.step("card.manual", () => card.getByRole("button", { name: "Manual", exact: true }).click());
    await test.step("card.change-temperature", async () => {
      const increase = card.getByRole("button", { name: "Increase target temperature", exact: true });
      await expect(increase).toBeEnabled();
      const states = await api.call({ type: "get_states" });
      const previousTarget = states.find((item) => item.entity_id === state.climate_entities[0]).attributes.temperature;
      await increase.click();
      await expect.poll(async () => (await api.call({ type: "get_states" })).find((item) => item.entity_id === state.climate_entities[0]).attributes.temperature).toBeGreaterThan(previousTarget);
      await expect(card.locator(".notice.error")).toHaveCount(0);
    });
  } finally {
    await api.call({ type: "velair/resume_automatic_control", entity_id: state.climate_entities[0] });
    if (dashboard) await api.call({ type: "lovelace/dashboards/delete", dashboard_id: dashboard.id });
    api.close();
  }
});

async function expectCompactPauseHeader(dialog) {
  // Browsers can focus the modal itself or its first control on open.
  expect(await dialog.evaluate(element => element.matches(":focus-within"))).toBe(true);
  const header = dialog.locator(".documentation-dialog-header");
  const title = header.getByRole("heading");
  const close = header.locator('[data-pause-action="close"]');
  await expect(title).toHaveCSS("font-size", "16px");
  await expect(header).toHaveCSS("border-bottom-width", "1px");
  const hitArea = await close.boundingBox();
  expect(hitArea).toMatchObject({ width: 44, height: 44 });
  expect(await close.locator("span").boundingBox()).toMatchObject({ width: 32, height: 32 });
  expect(await close.locator("ha-icon").boundingBox()).toMatchObject({ width: 16, height: 16 });
  const bar = await header.boundingBox();
  const firstItem = await dialog.locator(".zone-pause-item").first().boundingBox();
  expect(firstItem.y - bar.y - bar.height).toBeCloseTo(14, 0);
  expect(firstItem.x).toBeCloseTo((await title.boundingBox()).x, 0);
  expect(bar.x + bar.width - hitArea.x - hitArea.width).toBeCloseTo(10, 0);
}

test("pause controls stay readable on a narrow phone", { tag: "@mobile-only" }, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const api = await connect(state);
  const entity_id = state.climate_entities[0];
  const url_path = "quality-pause";
  const reasons = ["kitchen_window", "balcony"];
  let dashboard;
  try {
    dashboard = await api.call({ type: "lovelace/dashboards/create", url_path, title: "Pause", mode: "storage", show_in_sidebar: false, require_admin: true });
    await api.call({ type: "lovelace/config/save", url_path, config: { views: [{
      title: "Climate", path: "cards", cards: [{
        type: "custom:velair-card", view: "climate", selected_entity: entity_id,
        climate_actions: [{ type: "pause", enabled: true }],
      }],
    }] } });
    await page.goto("/quality-pause/cards", { waitUntil: "domcontentloaded" });
    await page.locator("velair-card button.pause").tap();
    const selector = page.locator(".climate-card-pause-action select");
    await selector.selectOption("turn_off_once");
    // Native WebKit clips the selected line when the 38px field has vertical padding.
    await expect(selector).toHaveCSS("padding-top", "0px");
    await expect(selector).toHaveCSS("padding-bottom", "0px");
    await assertFitsViewport(selector, page);
    for (const pause_id of reasons) {
      await api.service("velair", "pause_zone", {
        entity_id, pause_id, action: pause_id === reasons[0] ? "turn_off_once" : "none",
      });
    }
    const panel = await openPanel(page);
    const zones = panel.locator(".overview-zone-card");
    await expect(zones).toHaveCount(state.climate_entities.length);
    for (const zone of await zones.all()) {
      const name = await zone.locator(".overview-zone-card-name").boundingBox();
      const activity = await zone.locator(".overview-zone-activity").boundingBox();
      const icon = await zone.locator(".overview-zone-activity-icon").boundingBox();
      const heading = await zone.locator(".overview-zone-card-heading").boundingBox();
      const control = await zone.locator(".manual-control-segmented").boundingBox();
      expect(activity.y).toBeCloseTo(name.y, 0);
      expect(activity.x).toBeGreaterThanOrEqual(name.x + name.width);
      expect(icon.x + icon.width).toBeCloseTo(heading.x + heading.width, 0);
      expect(control.x).toBeCloseTo(name.x, 0);
      expect(control.y).toBeGreaterThanOrEqual(activity.y + activity.height);
    }
    await panel.locator('[data-pause-action="manage"]').tap();
    const dialog = panel.locator("dialog.zone-pause-dialog[open]");
    await expect(dialog).toBeVisible();
    await expectCompactPauseHeader(dialog);
    await assertFitsViewport(dialog, page, { vertical: true });
    const buttons = dialog.locator('[data-pause-action="remove"]');
    await expect(buttons).toHaveCount(reasons.length);
    for (const button of await buttons.all()) {
      const lines = await button.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getClientRects().length;
      });
      expect(lines).toBe(1);
    }
    await buttons.first().tap();
    const selected = dialog.locator(".zone-pause-item[data-selected]");
    await expect(selected).toHaveCSS("border-inline-start-width", "0px");
    await expect(selected.locator(".zone-pause-info strong")).toHaveCount(1);
    const description = await selected.locator(".zone-pause-info small").boundingBox();
    const info = selected.locator(".zone-pause-confirm .notice");
    await expect(info).toBeVisible();
    const infoBox = await info.boundingBox();
    expect(infoBox.x).toBeCloseTo(description.x, 0);
    expect(infoBox.width).toBeCloseTo(description.width, 0);
    const confirm = dialog.locator('[data-pause-action="confirm"]');
    await assertFitsViewport(confirm, page, { vertical: true });
    const footer = await dialog.locator(".zone-pause-dialog-actions").boundingBox();
    const cancelBox = await dialog.locator('[data-pause-action="cancel"]').boundingBox();
    const confirmBox = await confirm.boundingBox();
    expect(confirmBox.height).toBe(44);
    expect(cancelBox.height).toBe(confirmBox.height);
    await expect(buttons).toBeDisabled();
    expect((await buttons.boundingBox()).height).toBe(confirmBox.height);
    expect(confirmBox.y).toBeCloseTo(cancelBox.y, 0);
    expect(confirmBox.x + confirmBox.width).toBeCloseTo(footer.x + footer.width, 0);
    await confirm.tap();
    await expect(dialog.locator(".zone-pause-item")).toHaveCount(2);
    await expect(panel.locator(".zone-pause-countdown")).toHaveCount(1);
    const row = dialog.locator(".zone-pause-item[data-selected]");
    const fill = row.locator(".notice-progress-fill");
    await expect(fill).toBeVisible();
    await expect(row.locator(".zone-pause-countdown .zone-pause-hint")).toBeVisible();
    await expect(fill).toHaveCSS("animation-name", "velair-notice-countdown");
    await expect(fill).toHaveCSS("animation-timing-function", "linear");
    await expect(fill).toHaveCSS("animation-duration", "5s");
    await row.locator('[data-pause-action="undo"]').tap();
    await expect(buttons).toHaveCount(2);
    await expect(buttons.first()).toBeEnabled();
    await expect(dialog).toBeVisible();
  } finally {
    try {
      await restoreAll([
        ...reasons.map(pause_id => () => api.service("velair", "resume_zone", { entity_id, pause_id })),
        ...dashboard ? [() => api.call({ type: "lovelace/dashboards/delete", dashboard_id: dashboard.id })] : [],
      ], "Could not clean up the pause dashboard");
    } finally { api.close(); }
  }
});

async function expectSmoothCountdown(fill) {
  await expect(fill).toBeVisible();
  await expect(fill).toHaveCSS("animation-timing-function", "linear");
  await expect(fill).toHaveCSS("animation-duration", "5s");
  // A once-per-second jump also passes a simple "width decreased" check.
  const widths = new Set();
  await expect.poll(async () => {
    widths.add(await fill.evaluate(element => element.getBoundingClientRect().width));
    return widths.size;
  }, { intervals: [100], timeout: 1800 }).toBeGreaterThanOrEqual(4);
  const samples = [...widths];
  expect(samples.at(-1)).toBeLessThan(samples[0]);
}

test("the timeline pause dialog waits for confirmation while the zone resumes directly", async ({ page }) => {
  const api = await connect(state);
  const entity_id = state.climate_entities[0];
  const pause_id = "quality_pause_notice";
  try {
    await api.service("velair", "pause_zone", { entity_id, pause_id, action: "none" });
    const panel = await openPanel(page);
    const zone = panel.locator(".overview-zone-card").filter({ hasText: entity_id });
    const resume = zone.locator('[data-pause-action="resume"]');
    await expect(resume).toBeVisible();
    const heading = await zone.locator(".overview-zone-card-heading").boundingBox();
    const name = await zone.locator(".overview-zone-card-name").boundingBox();
    const control = await zone.locator(".overview-manual-control").boundingBox();
    const activity = await zone.locator(".overview-zone-activity").boundingBox();
    if (heading.width >= 320 && heading.width <= 1120) {
      expect(control.x).toBeCloseTo(name.x, 0);
      expect(control.y - name.y - name.height).toBeCloseTo(10, 0);
      expect(control.x + control.width).toBeLessThanOrEqual(activity.x);
      expect(activity.y).toBeCloseTo(name.y, 0);
      expect(activity.x + activity.width).toBeCloseTo(heading.x + heading.width, 0);
    }
    await expect(zone.locator(".overview-zone-signals:not(:has(> *))")).toBeHidden();
    const dialog = panel.locator("dialog.zone-pause-dialog");
    const timeline = panel.locator(".overview-timeline-pause");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(timeline).toHaveAttribute("aria-haspopup", "dialog");
    await timeline.click();
    await expect(dialog).toBeVisible();
    await expectCompactPauseHeader(dialog);
    await expect(dialog.locator(".zone-pause-info strong")).toHaveText(pause_id);
    await expect(panel.locator(".zone-pause-countdown")).toHaveCount(0);
    const confirm = dialog.locator('[data-pause-action="confirm"]');
    await expect(confirm).toHaveText("Resume");
    await assertFitsViewport(confirm, page, { vertical: true });
    await dialog.locator('[data-pause-action="cancel"]').click();
    await expect(dialog).toHaveCount(0);
    await expect(timeline).toBeFocused();
    await timeline.click();
    await confirm.click();
    await expect(panel.locator(".zone-pause-countdown")).toHaveCount(1);
    await expect(resume).toBeDisabled();
    await expectSmoothCountdown(dialog.locator(".notice-progress-fill"));
    await dialog.locator('[data-pause-action="undo"]').click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await resume.click();
    await expect(dialog).toHaveCount(0);
    await expect(panel.locator(".zone-pause-countdown")).toHaveCount(1);
    await expect(timeline).toBeDisabled();
    await expectSmoothCountdown(zone.locator(".zone-pause-countdown .notice-progress-fill"));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const fill = panel.locator(".notice.success .notice-progress-fill");
    await expect(fill).toBeVisible({ timeout: 10000 });
    await expectSmoothCountdown(fill);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectSmoothCountdown(fill);
    await expect(fill).toBeHidden({ timeout: 6000 });
  } finally {
    try {
      const { zones } = await api.call({ type: "velair/get_schedule" });
      if (zones[entity_id].pauses?.some(reason => reason.pause_id === pause_id)) {
        await api.service("velair", "resume_zone", { entity_id, pause_id });
      }
    } finally { api.close(); }
  }
});

test("the Everyday thermostat halo keeps its full height during a drag", async ({ page }) => {
  const api = await connect(state);
  const [first, second] = state.climate_entities;
  const urlPath = "quality-everyday";
  let dashboard;
  try {
    dashboard = await api.call({ type: "lovelace/dashboards/create", url_path: urlPath, title: "Velair Everyday", mode: "storage", show_in_sidebar: false, require_admin: true });
    await api.call({ type: "lovelace/config/save", url_path: urlPath, config: { views: [{ title: "Everyday", path: "quality", cards: [{
      type: "custom:velair-card", view: "climate-everyday", entities: [first, second],
      everyday_thermostat_transition: "continuous",
    }] }] } });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`/${urlPath}/quality`, { waitUntil: "domcontentloaded" });
    const viewport = page.locator("velair-everyday-climate .thermostat-viewport");
    const setpoint = viewport.locator(".setpoint").first();
    await expect(setpoint).toBeVisible({ timeout: 45_000 });
    const { x, y, width, height } = await setpoint.boundingBox();
    const startX = x + width / 2;
    const startY = y + height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    try {
      await page.mouse.move(startX - 40, startY, { steps: 4 });
      await expect(viewport).toHaveAttribute("data-thermostat-motion", "");
      await expect(viewport.locator(".thermostat-preview")).toBeVisible();
      await expect(viewport).toHaveCSS("overflow-x", "clip");
      await expect(viewport).toHaveCSS("overflow-y", "visible");
    } finally {
      await page.mouse.up();
    }
  } finally {
    if (dashboard) await api.call({ type: "lovelace/dashboards/delete", dashboard_id: dashboard.id });
    api.close();
  }
});

test("an unavailable climate does not prevent editing another zone", action("schedule.other-zone-unavailable"), async ({ page }) => {
  const api = await connect(state);
  const entity = state.climate_entities[0];
  const original = (await api.call({ type: "velair/get_schedule" })).zones[entity].schedule.monday;
  try {
    await test.step("offline.prepare", () => api.service("velair_test", "control", { entity_id: state.climate_entities[1], available: false }));
    await test.step("offline.edit-save", async () => {
      const card = await openSchedule(page, entity);
      const input = card.locator(".editable-block input.temperature-input").first();
      await expect(input).toBeEnabled();
      await input.fill("21.5");
      await input.press("Tab");
      await card.locator(".schedule-save-footer button").click();
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).zones[entity].schedule.monday[0].temperature).toBe(21.5);
    });
  } finally {
    await api.service("velair_test", "control", { entity_id: state.climate_entities[1], available: true });
    await expect.poll(async () => (await api.call({ type: "get_states" })).find((item) => item.entity_id === state.climate_entities[1]).state).not.toBe("unavailable");
    await api.call({ type: "velair/set_daily_schedule", entity_id: entity, weekday: "monday", blocks: original });
    api.close();
  }
});
