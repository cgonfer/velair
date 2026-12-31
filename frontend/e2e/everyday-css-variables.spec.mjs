import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const bundle = fileURLToPath(new URL("../../custom_components/velair/frontend/velair-card.js", import.meta.url));

async function mount(page, multiple = false) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-12-07T10:00:00Z"));
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body { font: 14px Arial; --primary-color:#03698d; --primary-text-color:#202124;
        --card-background-color:white; --secondary-text-color:#575f65; --divider-color:#c3ccd2;
        --secondary-background-color:#eff2f5; --warning-color:#af7409; }
      velair-card { display:block; max-width:540px; margin:auto; background:var(--card-background-color); }
    </style>`);
  await page.addScriptTag({ type: "module", path: bundle });
  await page.evaluate(async multiple => {
    await customElements.whenDefined("velair-card");
    customElements.define("ha-icon", class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" }).innerHTML =
          '<svg style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>';
      }
    });
    const heat = "climate.study";
    const range = "climate.loft";
    const windowId = "binary_sensor.window";
    const entities = multiple ? [heat, range] : [heat];
    const schedule = {
      configured_entities: entities, configuration_revision: 1, global: { mode: "auto" },
      operational_status: "running", active_overrides: {}, next_events: [],
      settings: { first_weekday: "monday", zone_order: entities }, temperature_unit: "°C",
      temperature_migration: { required: false },
      zones: Object.fromEntries(entities.map(id => [id, { enabled: true, schedule: {
        monday: [{ start: "00:00", action: "set_temperature", temperature: 20, hvac_mode: "heat" }],
      } }])),
      zone_runtime: Object.fromEntries(entities.map(id => [id, {
        state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true,
      }])),
    };
    const common = { min_temp: 8, max_temp: 32, target_temp_step: 0.5, current_temperature: 19, current_humidity: 45 };
    const card = document.createElement("velair-card");
    card.setConfig({
      type: "custom:velair-card", view: "climate-everyday", entities,
      everyday_temperature_buttons: "quick-boost", everyday_show_thermostat_activity: true,
      everyday_show_open_windows: true, everyday_window_entities: { [heat]: [windowId] },
      everyday_timeline_temperature_colors: { enabled: true, unit: "°C", ranges: [{ max: null, color: "#bc9a67" }] },
    });
    card.hass = {
      language: "en", locale: { language: "en", time_format: "24" },
      config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
      states: {
        [heat]: { state: "heat", attributes: { ...common, friendly_name: "Study", hvac_action: "heating",
          hvac_modes: ["heat"], supported_features: 1, temperature: 20 } },
        [range]: { state: "heat_cool", attributes: { ...common, friendly_name: "Loft", hvac_action: "cooling",
          hvac_modes: ["heat_cool"], supported_features: 2, target_temp_low: 18.5, target_temp_high: 23.5 } },
        [windowId]: { state: "on", attributes: { device_class: "window", friendly_name: "Window" } },
      },
      connection: {
        sendMessagePromise: async () => schedule,
        subscribeMessage: async (listener, message) => {
          if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
          return () => {};
        },
      },
    };
    document.body.append(card);
  }, multiple);
  const outer = page.locator("velair-card ha-card");
  await expect(outer.locator(".setpoint strong")).toBeVisible();
  return outer;
}

async function customize(outer) {
  await outer.evaluate(node => {
    node.style.cssText += `
      --velair-everyday-name-size: 19px;
      --velair-everyday-name-weight: 800;
      --velair-everyday-target-size: 27px;
      --velair-everyday-target-weight: 700;
      --velair-everyday-target-color: rgb(40, 65, 110);
      --velair-everyday-reading-size: 18px;
      --velair-everyday-heat-color: rgb(184, 45, 28);
      --velair-everyday-cool-color: rgb(22, 94, 210);
      --velair-everyday-boost-color: rgb(144, 52, 126);
      --velair-everyday-accent-color: rgb(19, 110, 75);`;
  });
}

async function checkType(label, targets, count) {
  await expect(label).toHaveCSS("font-size", "19px");
  await expect(label).toHaveCSS("font-weight", "800");
  await expect(targets).toHaveCount(count);
  for (const target of await targets.all()) {
    await expect(target).toHaveCSS("font-size", "27px");
    await expect(target).toHaveCSS("font-weight", "700");
    await expect(target.locator("span")).toHaveCSS("font-weight", "700");
    await expect(target).toHaveCSS("color", "rgb(40, 65, 110)");
    expect(await target.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  }
}

const color = node => node.evaluate(element => getComputedStyle(element).color);

test("outer card styles reach the room, readings and target while warnings and timeline keep their colors", async ({ page }) => {
  const card = await mount(page);
  const heading = card.getByRole("heading", { name: "Study" });
  const target = card.locator(".setpoint strong");
  const warning = card.locator('.indicator-button[data-tone="warning"]');
  const block = card.locator('.overview-timeline-block[data-setpoint-color="#bc9a67"]').first();
  const background = () => block.evaluate(node => getComputedStyle(node).backgroundColor);
  const initialWarning = await color(warning);
  const initialTimeline = await background();
  const initialSize = await target.evaluate(node => getComputedStyle(node).fontSize);
  await expect(target).toHaveCSS("color", "rgb(32, 33, 36)");
  await customize(card);
  await checkType(heading, target, 1);
  for (const kind of ["temperature", "humidity"]) {
    await expect(card.locator(`.measurement[data-kind="${kind}"] strong`)).toHaveCSS("font-size", "18px");
  }
  expect(await color(warning)).toBe(initialWarning);
  expect(await background()).toBe(initialTimeline);
  await card.evaluate(node => {
    for (const property of Array.from(node.style)) {
      if (property.startsWith("--velair-everyday-")) node.style.removeProperty(property);
    }
  });
  await page.locator("velair-card").evaluate(node => {
    node.style.setProperty("--primary-text-color", "#eceff2");
    node.style.setProperty("--secondary-text-color", "#b4bec7");
    node.style.setProperty("--card-background-color", "#202124");
  });
  await expect(target).toHaveCSS("font-size", initialSize);
  await expect(target).toHaveCSS("color", "rgb(236, 239, 242)");
});

test("Quick Boost wins over target color and leaves Pause independent of Boost and Manual", async ({ page }) => {
  const card = await mount(page);
  const menu = card.locator('[data-picker="commands"]');
  await menu.locator("summary").click();
  const pause = menu.locator('.choice-icon[data-value="pause"]');
  const initialPause = await color(pause);
  await customize(card);
  expect(await color(pause)).toBe(initialPause);
  await expect(menu.locator('.choice-icon[data-value="manual"]')).toHaveCSS("color", "rgb(19, 110, 75)");
  await expect(menu.locator('.choice-icon[data-value="boost"]')).toHaveCSS("color", "rgb(144, 52, 126)");
  await menu.locator("summary").click();
  const target = card.locator(".setpoint strong");
  await expect(target).toHaveCSS("color", "rgb(40, 65, 110)");
  await card.getByRole("button", { name: "Increase target temperature" }).click();
  await expect(target).toHaveCSS("color", "rgb(144, 52, 126)");
  await expect(card.locator(".quick-boost-apply")).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(target).toHaveCSS("color", "rgb(40, 65, 110)");
});

test("thermostat names, activity dots and both range targets inherit outer card styles", async ({ page }) => {
  const card = await mount(page, true);
  await customize(card);
  await expect(card.locator('[data-thermostat-activity="heat"]')).toHaveCSS("background-color", "rgb(184, 45, 28)");
  await expect(card.locator('[data-thermostat-activity="cool"]')).toHaveCSS("background-color", "rgb(22, 94, 210)");
  const loft = card.getByRole("button", { name: /Loft/ });
  await loft.click();
  await checkType(loft.locator(".thermostat-tab-name"), card.locator(".target-range .setpoint strong"), 2);
  expect(await card.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});
