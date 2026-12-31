import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { assertFitsViewport, connect, login, openPanel, readState, theme } from "./helpers.mjs";

const state = readState();
const longName = "Home configuration with a deliberately long name for narrow mobile and tablet selectors";

for (const dark of [false, true]) {
  test(`Planned Return typed selections survive native library updates in ${dark ? "dark" : "light"} theme`, async ({ page }, testInfo) => {
    const api = await connect(state);
    const suffix = randomUUID().replaceAll("-", "");
    const sharedKey = `quality_return_ui_shared_${suffix}`;
    const draftKey = `quality_return_ui_draft_${suffix}`;
    let before;
    let modeCreated = false;
    const created = [];
    try {
      before = await api.call({ type: "velair/get_schedule" });
      expect(before.profiles.some(profile => [sharedKey, draftKey].includes(profile.key))).toBe(false);
      expect(before.modes.some(mode => mode.key === sharedKey)).toBe(false);
      for (const key of [sharedKey, draftKey]) {
        await api.call({ type: "velair/set_profile", profile: { key, name: key === sharedKey ? longName : "Unsaved Profile", zones: {} } });
        created.push(key);
      }
      await api.call({ type: "velair/set_mode", mode: { key: sharedKey, name: longName, profile_ids: [sharedKey] } });
      modeCreated = true;
      const { away_mode_id, destination_mode_id, ...routine } = before.planned_return;
      await api.call({ type: "velair/update_planned_return", planned_return: {
        ...routine, enabled: false, occupancy_entity_ids: [],
        away_target: { kind: "profile", id: sharedKey }, destination_target: { kind: "mode", id: sharedKey },
      } });
      await login(page, state);
      await theme(page, dark);
      const card = await openPanel(page, "/planned-return");
      const element = card.locator("velair-planned-return");
      const away = element.locator('select[data-field="away_target"]');
      const destination = element.locator('select[data-field="destination_target"]');
      await expect(away).toHaveValue(`profile:${sharedKey}`);
      await expect(destination).toHaveValue(`mode:${sharedKey}`);
      await expect(away.locator("option:checked")).toHaveText(`Profile: ${longName}`);
      await expect(destination.locator("option:checked")).toHaveText(`Mode: ${longName}`);
      await assertFitsViewport(away, page);
      await assertFitsViewport(destination, page);

      await away.selectOption(`profile:${draftKey}`);
      await api.call({ type: "velair/delete_profile", key: draftKey });
      created.splice(created.indexOf(draftKey), 1);
      await expect.poll(() => element.evaluate((node, key) => node.data.profiles.some(profile => profile.key === key), draftKey)).toBe(false);
      await expect(away).toHaveValue(`profile:${draftKey}`);
      await expect(away.locator("option:checked")).toHaveText(`Profile: ${draftKey}`);
      await element.locator('.footer-actions button[type="button"]').click();
      await expect(away).toHaveValue(`profile:${sharedKey}`);

      await destination.selectOption(`profile:${sharedKey}`);
      await element.locator('.footer-actions button[type="submit"]').click();
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).planned_return.destination_target)
        .toEqual({ kind: "profile", id: sharedKey });
      await expect(destination).toBeEnabled();
      await away.selectOption("default");
      await element.locator('.footer-actions button[type="submit"]').click();
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).planned_return.away_target).toEqual({ kind: "default" });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(away).toHaveValue("default");
      await expect(destination).toHaveValue(`profile:${sharedKey}`);
      expect((await api.call({ type: "velair/get_schedule" })).profile_selection).toEqual(before.profile_selection);
      await assertFitsViewport(away, page);
      await assertFitsViewport(destination, page);
      await element.screenshot({ path: testInfo.outputPath("planned-return-targets.png"), animations: "disabled" });

      await expect(away.locator('option[value="previous"]')).toHaveCount(0);
      await destination.selectOption("previous");
      await element.locator('.footer-actions button[type="submit"]').click();
      await expect.poll(async () => (await api.call({ type: "velair/get_schedule" })).planned_return.destination_target)
        .toEqual({ kind: "previous" });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(destination).toHaveValue("previous");
      await expect(away).toHaveValue("default");
      await expect(element.locator("#destination-help")).toBeVisible();
      await assertFitsViewport(destination, page);
      expect((await api.call({ type: "velair/get_schedule" })).profile_selection).toEqual(before.profile_selection);
    } finally {
      const cleanupErrors = [];
      const operations = [
        ...(before ? [() => api.call({ type: "velair/update_planned_return", planned_return: before.planned_return })] : []),
        ...(modeCreated ? [() => api.call({ type: "velair/delete_mode", key: sharedKey })] : []),
        ...created.reverse().map(key => () => api.call({ type: "velair/delete_profile", key })),
      ];
      try {
        for (const operation of operations) {
          try { await operation(); } catch (error) { cleanupErrors.push(error); }
        }
      } finally { api.close(); }
      if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "Could not fully restore Planned Return test data");
    }
  });
}
