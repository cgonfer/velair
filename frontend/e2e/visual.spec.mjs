import { test, expect } from "@playwright/test";
import { assertFitsViewport, connect, openPanel, openSchedule, readState, screenshot, theme } from "./helpers.mjs";
import { installVisualFixture, visualFixture, VISUAL_TIME } from "./visual-fixture.mjs";

async function assertHorizontalTimeline(locator) {
  await expect(locator).toHaveAttribute("tabindex", "0");
  await locator.scrollIntoViewIfNeeded();
  await locator.focus();
  // Ignore fractional layout/border overflow on an otherwise complete track.
  const scrollable = await locator.evaluate(element => element.scrollWidth > element.clientWidth + 8);
  if (scrollable) {
    await locator.evaluate(element => { element.scrollLeft = 0; });
    await locator.press("ArrowRight");
    await expect.poll(() => locator.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    // Native horizontal traversal must also expose the end of the day.
    await locator.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    await expect.poll(() => locator.evaluate(element => element.scrollLeft + element.clientWidth >= element.scrollWidth - 1)).toBe(true);
  }
  await locator.evaluate(element => { element.scrollLeft = 0; });
  await locator.blur();
}

async function assertEventDetails(card, page) {
  for (const detail of await card.locator(".effective-event .event-target, .effective-event .event-mode, .effective-event .event-time").all()) {
    // The compact event table keeps its columns accessible through native scrolling.
    await detail.scrollIntoViewIfNeeded();
    await assertFitsViewport(detail, page);
  }
  for (const detail of await card.locator(".overview-zone-activity-detail").all()) {
    expect(await detail.evaluate(element => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight), "next-event summary is readable without clipping").toBe(true);
  }
}

test("selected screens have explicit visual evidence in both themes", { annotation: [
  { type: "velair-action", description: "appearance.capture" }, { type: "velair-variant", description: "default" },
] }, async ({ page }, testInfo) => {
  const baseline = process.env.VELAIR_QUALITY_BASELINE === "true";
  if (baseline && process.env.VELAIR_QUALITY_VISUAL === "compare") {
    throw new Error("Historical appearance must not use candidate visual references");
  }
  const api = await connect();
  let fixture;
  try {
    // Velair can respond before HA finishes startup. A fresh shell must start
    // in RUNNING state, otherwise its startup toast can cover the reference.
    await expect.poll(async () => (await api.call({ type: "get_config" })).state, {
      message: "Home Assistant must finish startup before opening the visual page",
      timeout: 60_000,
    }).toBe("RUNNING");
    fixture = visualFixture(await api.call({ type: "velair/get_schedule" }), readState().climate_entities);
  }
  finally { api.close(); }
  await installVisualFixture(page, fixture);
  testInfo.annotations.push({ type: "visual-scope", description: "Deterministic rendering fixture v1; functional journeys use real HA runtime responses" });
  for (const dark of [false, true]) {
    const suffix = dark ? "dark" : "light";
    const overview = await openPanel(page);
    await theme(page, dark);
    await expect.poll(() => page.evaluate(() => Date.now())).toBe(Date.parse(VISUAL_TIME));
    await expect(overview.locator(".effective-event")).toHaveCount(3);
    await expect(overview.locator(".overview-zone-card")).toHaveCount(3);
    await expect(overview.locator(".effective-event .event-target").last()).toContainText("20–24");
    await assertEventDetails(overview, page);
    await overview.locator(".overview-timeline-scroll").evaluateAll(elements => elements.forEach(element => { element.scrollLeft = 0; }));
    await overview.locator(".effective-event-list").evaluateAll(elements => elements.forEach(element => { element.scrollLeft = 0; }));
    await screenshot(page, testInfo, `overview-${suffix}`);
    // Exercise native scrolling after the reference, so keyboard smooth-scroll
    // frames cannot alter the deliberately fixed screenshot position.
    await assertHorizontalTimeline(overview.locator(".overview-timeline-scroll"));
    const card = await openSchedule(page, readState().climate_entities[0]);
    await expect(card.locator(".editable-block")).toHaveCount(6);
    await expect(card.locator('.editable-block input[type="time"]').first()).toHaveValue("00:00");
    for (const panel of await card.locator(".timeline-panel").all()) {
      await assertFitsViewport(panel, page);
    }
    // Paired historical runs keep the same functional journeys and capture all
    // surfaces, without requiring the editor design introduced by the candidate.
    if (!baseline) {
      const editorLayout = await card.locator(".editable-block").first().evaluate(element => {
        const panel = element.closest(".card");
        const style = getComputedStyle(panel);
        return {
          display: getComputedStyle(element).display,
          panelWidth: panel.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        };
      });
      expect(editorLayout.display, "only the narrowest editors stack their block fields")
        .toBe(page.viewportSize().width <= 340 || editorLayout.panelWidth <= 340 ? "grid" : "contents");
      for (const panel of await card.locator(".timeline-panel").all()) {
        const fits = await panel.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          return [element.querySelector(".timeline-track"), ...element.querySelectorAll(".timeline-hours > span")]
            .every(child => {
              const rect = child.getBoundingClientRect();
              return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
            }) && element.scrollWidth <= element.clientWidth + 1;
        });
        expect(fits, "the editor shows the full day in its available width").toBe(true);
      }
      await expect(card.locator(".timeline-panel .timeline-scroll-hint")).toHaveCount(0);
    }
    await card.locator(".timeline-scroll").evaluateAll(elements => elements.forEach(element => { element.scrollLeft = 0; }));
    await screenshot(page, testInfo, `editor-${suffix}`);
    await card.locator(".documentation-help-button").first().click();
    const dialog = card.locator("dialog.documentation-dialog[open]");
    await expect(dialog).toBeVisible();
    await screenshot(page, testInfo, `dialog-${suffix}`, dialog);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
  }
  if (testInfo.project.name === "mobile") {
    // Keep temporary viewport changes out of the reference captures.
    await page.setViewportSize({ width: 320, height: page.viewportSize().height });
    const overview = await openPanel(page);
    await theme(page, false);
    await assertEventDetails(overview, page);
    await assertFitsViewport(overview, page);
  }
});
