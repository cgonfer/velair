import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const bundle = fileURLToPath(new URL("../../custom_components/velair/frontend/velair-card.js", import.meta.url));

async function mountTimeline(page, kind, { language = "en", until = "12:00" } = {}) {
  await page.clock.setFixedTime(new Date("2026-12-07T10:00:00Z"));
  await page.addScriptTag({ type: "module", path: bundle });
  await page.evaluate(async ({ kind, language, until }) => {
    await customElements.whenDefined("velair-card");
    // Give the icon its HA dimensions without requiring a live thermostat or a running Boost.
    customElements.define("ha-icon", class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" }).innerHTML =
          '<svg style="width:var(--mdc-icon-size);height:var(--mdc-icon-size)"></svg>';
      }
    });
    const id = "climate.study";
    const manual = kind === "manual";
    const override = kind === "schedule" ? undefined : kind === "boost" ? {
      type: "boost", temperature: 18.5, hvac_mode: "heat",
      started_at: "2026-12-07T10:00:00Z", until: `2026-12-07T${until}:00Z`,
    } : { type: "pause", started_at: "2026-12-07T09:00:00Z" };
    const schedule = {
      configured_entities: [id], configuration_revision: 1, global: { mode: "auto" },
      operational_status: "running", active_overrides: { [id]: override }, next_events: [],
      settings: { first_weekday: "monday", zone_order: [id] }, temperature_unit: "°C",
      temperature_migration: { required: false }, zones: { [id]: { enabled: true, schedule: {
        monday: ["00:00", "04:00", "16:00"].map(start => ({ start, action: "set_temperature", temperature: 20, hvac_mode: "heat" })),
      }, override } },
      zone_runtime: { [id]: !override ? { state: "scheduled", control_mode: "automatic" }
        : kind === "boost" ? { state: "boost", control_mode: "automatic", until: override.until } : {
        state: "paused", control_mode: manual ? "manual" : "automatic", pause_count: 1,
        pause_ids: [manual ? "velair.manual_adjustment" : "velair.card.everyday"],
        manual_control: manual ? { active: true, policy: "until_resumed", started_at: override.started_at } : undefined,
      } },
    };
    const card = document.createElement("velair-card");
    // Supply the HA theme tokens used by the striped Pause and solid Manual fills.
    card.style.cssText = "--card-background-color:#fff;--primary-text-color:#222;--secondary-text-color:#666;";
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: id,
      everyday_timeline_labels: "both" });
    card.hass = {
      language, locale: { language, time_format: "24" },
      config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
      states: { [id]: { state: "heat", attributes: { hvac_modes: ["heat"], temperature: 18.5 } } },
      connection: {
        sendMessagePromise: async () => schedule,
        subscribeMessage: async (listener, message) => {
          if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
          return () => {};
        },
      },
    };
    document.body.append(card);
  }, { kind, language, until });
}

test("a short schedule segment after Boost stays inside its time slot", async ({ page }) => {
  await mountTimeline(page, "boost", { until: "15:49" });
  const card = page.locator("velair-everyday-climate");
  await expect(card).toBeVisible();
  for (const width of [320, 366, 520]) {
    await card.evaluate((node, px) => { node.style.width = px + "px"; }, width);
    const blocks = card.locator(".overview-timeline-block");
    const short = blocks.nth(-2);
    const box = await short.boundingBox();
    const next = await blocks.last().boundingBox();
    expect(box.width).toBeGreaterThan(0);
    expect(Math.abs(next.x - box.x - box.width)).toBeLessThan(0.5);
    await short.press("Enter");
    await expect(card.locator(".overview-timeline-tap-detail")).toContainText("15:49");
    await page.keyboard.press("Escape");
  }
});

test("the Dutch Boost end time stays together beside a long label and Stop", async ({ page }) => {
  await mountTimeline(page, "boost", { language: "nl", until: "15:49" });
  const card = page.locator("velair-everyday-climate");
  const chip = card.locator('.override-chip[data-kind="boost"]');
  await expect(chip).toContainText("Tijdelijke aanpassing");
  const end = chip.getByText("15:49", { exact: true });
  for (const width of [366, 240, 320, 520]) {
    await card.evaluate((node, px) => { node.style.width = px + "px"; }, width);
    const lines = await end.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length;
    });
    expect(lines).toBe(1);
    const box = await end.boundingBox();
    const stop = await chip.locator(".override-action").boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(stop.x);
    expect(await chip.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("the current-time marker leaves centered Everyday temperatures readable", async ({ page }) => {
  await mountTimeline(page, "schedule");
  const card = page.locator("velair-everyday-climate");
  const label = card.locator(".overview-timeline-block").nth(1).locator(".overview-timeline-block-main > span");
  await expect(label).toBeInViewport({ ratio: 0.99 });
  const box = await label.boundingBox();
  const clock = await card.locator(".overview-timeline-now-line").boundingBox();
  expect(box.x + box.width < clock.x || box.x > clock.x + clock.width).toBe(true);
});

test("Everyday keeps the Boost bolt centered when timeline labels no longer fit", async ({ page }) => {
  await mountTimeline(page, "boost");
  const boost = page.locator("velair-everyday-climate .overview-timeline-boost");
  await expect(boost).toHaveAccessibleName(/18\.5\s*°C/);
  const bolt = boost.locator('ha-icon[icon="mdi:lightning-bolt"]');
  const label = boost.locator(".overview-timeline-boost-label > span");
  for (const width of [18, 35, 55, 180, 35]) {
    await boost.evaluate((button, px) => { button.style.width = px + "px"; }, width);
    const box = await boost.boundingBox();
    const icon = await bolt.boundingBox();
    await expect(bolt).toBeInViewport({ ratio: 0.99 });
    expect(Math.abs(icon.y + icon.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
    if (width < 180) {
      expect(Math.abs(icon.x + icon.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
      await expect(label).not.toBeInViewport({ ratio: 0.01 });
    } else {
      const text = await label.boundingBox();
      await expect(label).toBeInViewport({ ratio: 0.99 });
      expect(text.x).toBeGreaterThanOrEqual(icon.x + icon.width);
      expect(Math.abs(text.y + text.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
    }
  }
});

for (const kind of ["manual", "pause"]) {
  test(`Everyday keeps the ${kind} icon centered and the complete detail accessible`, async ({ page }) => {
    await mountTimeline(page, kind);
    const card = page.locator("velair-everyday-climate");
    const block = card.locator(`.overview-timeline-pause[data-kind="${kind}"]`);
    const icon = block.locator("ha-icon");
    await expect(block).toHaveAccessibleName(kind === "manual" ? /Manual adjustment.*Until resumed/ : /Paused.*Until resumed/);
    await expect(icon).toHaveAttribute("icon", kind === "manual" ? "mdi:hand-back-right-outline" : "mdi:pause");
    const image = await block.evaluate(node => getComputedStyle(node).backgroundImage);
    if (kind === "manual") {
      expect(image).toBe("none");
      expect(await block.evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    }
    else expect(image).toContain("linear-gradient");
    for (const width of [18, 38, 140, 27]) {
      await block.evaluate((button, px) => { button.style.width = px + "px"; }, width);
      const box = await block.boundingBox();
      const glyph = await icon.boundingBox();
      expect(Math.abs(glyph.y + glyph.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
      if (width < 140) {
        expect(Math.abs(glyph.x + glyph.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
        await expect(block.locator(".overview-timeline-block-main > span")).not.toBeInViewport({ ratio: 0.01 });
      } else {
        await expect(block.locator(".overview-timeline-block-main > span")).toBeInViewport({ ratio: 0.99 });
      }
    }
    await block.press("Enter");
    await expect(card.locator(".overview-timeline-tap-detail")).toContainText("Until resumed");
    await page.keyboard.press("Escape");
    await expect(card.locator(".overview-timeline-tap-detail")).toHaveCount(0);
    expect(await card.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  });
}
