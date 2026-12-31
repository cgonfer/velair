import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const bundle = fileURLToPath(new URL("../../custom_components/velair/frontend/velair-card.js", import.meta.url));

async function mountEveryday(page, extraRooms = []) {
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body { font: 14px Arial; --primary-color:#047aaf; --primary-text-color:#202124; --divider-color:#c3ccd2;
        --card-background-color:white; --secondary-text-color:#575f65; --secondary-background-color:#eff2f5;
        --error-color:#c13131; }
      velair-card-editor, velair-card { display:block; max-width:440px; margin:auto; }
    </style>`);
  await page.addScriptTag({ type: "module", path: bundle });
  await page.evaluate(async extraRooms => {
    await customElements.whenDefined("velair-card-editor");
    customElements.define("ha-icon", class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" }).innerHTML =
          '<svg style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>';
      }
    });
    const id = "climate.lounge";
    const contact = "binary_sensor.window";
    const data = {
      configured_entities: [id], configuration_revision: 1, global: { mode: "auto" },
      operational_status: "running", active_overrides: {}, next_events: [],
      settings: { first_weekday: "monday", zone_order: [id] }, temperature_unit: "°C",
      temperature_migration: { required: false }, zones: { [id]: { enabled: true, schedule: {} } },
      zone_runtime: { [id]: { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true } },
    };
    const config = { type: "custom:velair-card", view: "climate-everyday", selected_entity: id,
      everyday_show_open_windows: true, everyday_window_entities: { [id]: [contact] } };
    const calls = [];
    const hass = {
      callService: async (...args) => { calls.push(args); },
      language: "en", locale: { language: "en", time_format: "24" },
      config: { unit_system: { temperature: "°C" }, time_zone: "UTC" },
      states: {
        [id]: { state: "cool", attributes: { friendly_name: "Lounge", hvac_modes: ["cool"],
          min_temp: 8, max_temp: 32, supported_features: 1, target_temp_step: 0.5,
          current_temperature: 22, current_humidity: 45, temperature: 21 } },
        [contact]: { state: "on", attributes: { device_class: "window", friendly_name: "Window" } },
      },
      connection: {
        sendMessagePromise: async () => data,
        subscribeMessage: async (listener, message) => {
          if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule: data });
          return () => {};
        },
      },
    };
    if (extraRooms.length) {
      const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
      data.zones[id].schedule = Object.fromEntries(days.map(day => [day, [
        { start: "00:00", action: "set_temperature", temperature: 21, hvac_mode: "cool" },
      ]]));
      for (const name of extraRooms) {
        const room = "climate." + name.toLowerCase();
        data.configured_entities.push(room);
        data.settings.zone_order.push(room);
        data.zones[room] = data.zones[id];
        data.zone_runtime[room] = data.zone_runtime[id];
        hass.states[room] = { state: "cool", attributes: { ...hass.states[id].attributes, friendly_name: name } };
      }
      config.entities = data.configured_entities;
      config.everyday_temperature_buttons = "quick-boost";
      config.everyday_quick_boost = { presentation: "expandable" };
    }
    const editor = document.createElement("velair-card-editor");
    const card = document.createElement("velair-card");
    card.calls = calls;
    for (const element of [editor, card]) {
      element.setConfig(config);
      element.hass = hass;
      document.body.append(element);
    }
    editor.addEventListener("config-changed", event => card.setConfig(event.detail.config));
  }, extraRooms);
}

test("Everyday switches rooms across the timeline and margins while preserving taps and the Boost slider", async ({ page }, testInfo) => {
  await mountEveryday(page, ["Bedroom", "Kitchen", "Office", "Bathroom", "Hall"]);
  await page.locator("velair-card-editor").evaluate(editor => editor.remove());
  const card = page.locator("velair-everyday-climate");
  const selected = card.locator(".thermostat-tabs [aria-pressed=true]");
  const block = card.locator(".overview-timeline-block").first();
  const detail = card.locator(".overview-timeline-tap-detail");
  const touch = testInfo.project.use.hasTouch;
  const activate = locator => touch ? locator.tap() : locator.click();
  const session = touch && await page.context().newCDPSession(page);
  async function drag(locator, dx, dy = 0, fraction = 0.5) {
    const box = await locator.boundingBox();
    const x = box.x + box.width * fraction;
    const y = box.y + box.height / 2;
    if (!touch) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 10 });
      await page.mouse.up();
      return;
    }
    for (let i = 0; i <= 10; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart", touchPoints: [{ x: x + dx * i / 10, y: y + dy * i / 10 }],
      });
    }
    // End the drag at rest so Chromium doesn't consume the next tap to stop a fling.
    await page.waitForTimeout(140);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await expect(selected).toHaveText("Lounge");
  await activate(block);
  await expect(detail).toBeVisible();
  await activate(detail.locator("button"));
  await expect(detail).toBeHidden();
  await drag(block, -125);
  await expect(selected).toHaveText("Bedroom");
  await expect(detail).toBeHidden();
  await drag(card.locator(".content"), 125, 0, 0.01);
  await expect(selected).toHaveText("Lounge");
  await expect(card.locator(".thermostat-preview")).toHaveCount(0);
  await activate(card.locator("button.setpoint"));
  const slider = card.locator(".quick-boost-range");
  await slider.click({ trial: true });
  const initial = await slider.inputValue();
  await drag(slider, -125, 0, 0.85);
  await expect(slider).not.toHaveValue(initial);
  await expect(selected).toHaveText("Lounge");
  await drag(card.locator(".thermostat-tabs"), -145, 0, 0.8);
  await expect(selected).not.toHaveText("Lounge");
  if (touch) {
    await page.evaluate(() => { document.body.style.height = "1800px"; });
    await drag(block, 0, -120);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(30);
  }
  expect(await page.locator("velair-card").evaluate(el => el.calls)).toEqual([]);
});

test("Everyday centers names and fades the new schedule without moving the time axis", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mountEveryday(page, ["Bedroom", "Kitchen", "Office", "Bathroom", "Hall"]);
  await page.locator("velair-card-editor").evaluate(editor => editor.remove());
  const card = page.locator("velair-everyday-climate");
  await expect(card.locator(".thermostat-navigation")).toHaveAttribute("data-overflow", "");
  const movement = await card.evaluate(async el => {
    const root = el.shadowRoot;
    const get = selector => root.querySelector(selector);
    const rail = get(".thermostat-tabs");
    const center = item => {
      const box = item.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const distance = () => center(get("[data-thermostat][aria-pressed=true]")) - center(rail);
    const axis = get(".overview-timeline-axis");
    const initial = center(axis);
    get(".thermostat-next").click();
    await el.updateComplete;
    const names = get(".thermostat-names").getAnimations()[0];
    const track = get(".overview-timeline-track").getAnimations()[0];
    const event = get(".next").getAnimations()[0];
    const sample = ms => {
      for (const animation of [names, track, event]) {
        animation.pause();
        animation.currentTime = ms;
      }
      return { distance: distance(), scroll: rail.scrollLeft, axis: center(axis) - initial,
        opacity: Number(getComputedStyle(get(".overview-timeline-track")).opacity) };
    };
    const start = sample(0);
    const midway = sample(60);
    const durations = [names, track, event].map(a => a.effect.getTiming().duration);
    for (const animation of [names, track, event]) animation.finish();
    return { start, midway, durations, final: distance() };
  });
  expect(movement.durations).toEqual([180, 160, 160]);
  expect(movement.start.opacity).toBeCloseTo(.65);
  expect(movement.midway.opacity).toBeGreaterThan(.65);
  expect(movement.midway.opacity).toBeLessThan(1);
  expect(movement.start.distance).toBeGreaterThan(movement.midway.distance);
  expect(movement.midway.distance).toBeGreaterThan(1);
  expect(movement.midway.scroll).toBe(movement.start.scroll);
  expect(movement.midway.axis).toBe(0);
  expect(Math.abs(movement.final)).toBeLessThanOrEqual(1);
  await expect(card.locator("[data-centering]")).toHaveCount(0);
  await expect(card.locator(".thermostat-tabs [aria-pressed=true]")).toHaveText("Bedroom");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await card.locator(".thermostat-next").click();
  await expect(card.locator(".thermostat-tabs [aria-pressed=true]")).toHaveText("Kitchen");
  expect(await card.evaluate(el => el.shadowRoot.getAnimations().length)).toBe(0);
});

test("hiding the single room name frees the heading space and keeps Quick Boost inside the card", async ({ page }) => {
  await mountEveryday(page);
  const card = page.locator("velair-everyday-climate");
  const heading = card.getByRole("heading", { name: "Lounge" });
  await expect(heading).toBeVisible();
  const original = await card.boundingBox();
  await page.locator('[data-everyday-section="thermostats"] > summary').click();
  await page.locator('[name="everyday_show_name"]').uncheck();
  await expect(heading).toBeHidden();
  await expect(card.getByRole("region", { name: "Lounge" })).toBeVisible();
  expect((await card.boundingBox()).height).toBeLessThan(original.height - 40);
  await page.locator('[data-everyday-section="controls"] > summary').click();
  await page.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await card.locator(".step").last().click();
  await expect(card.locator(".quick-boost-apply")).toBeVisible();
  const form = await card.locator(".quick-boost").boundingBox();
  const expanded = await card.boundingBox();
  expect(form.y + form.height).toBeLessThanOrEqual(expanded.y + expanded.height);
});

test("the five editor summaries stay reachable after collapsing a long section", async ({ page }) => {
  await mountEveryday(page);
  const editor = page.locator("velair-card-editor");
  await editor.evaluate(element => { element.style.maxHeight = "390px"; element.style.overflowY = "auto"; });
  const sections = editor.locator("[data-everyday-section]");
  const open = editor.locator("[data-everyday-section][open]");
  await expect(sections).toHaveCount(5);
  await expect(open).toHaveCount(0);
  const info = editor.locator('[data-everyday-section="information"] > summary');
  await editor.locator('[data-everyday-section="controls"] > summary').press("Enter");
  await expect(info).toContainText("8 items");
  await editor.locator('[name="everyday_mode_display"]').selectOption("indicator");
  await info.press("Enter");
  await expect(info).toContainText("9 items");
  await expect(editor.locator('[data-item="mode"]')).toBeVisible();
  const timeline = editor.locator('[data-everyday-section="timeline"] > summary');
  await timeline.click();
  await expect(open).toHaveCount(1);
  await expect(timeline).toBeInViewport({ ratio: 1 });
  await expect(editor.locator('[name="everyday_show_next_event"]')).toBeVisible();
  await timeline.press("Space");
  await expect(open).toHaveCount(0);
  await expect(info).toContainText("9 items");
});

test("temperature permissions lock the mode independently of display and explain an off thermostat", async ({ page }, testInfo) => {
  await mountEveryday(page);
  const controls = page.locator('[data-everyday-section="controls"]');
  await controls.locator(":scope > summary").click();
  const permission = controls.locator('[name="everyday_mode_control"]');
  await expect(permission.locator("option")).toHaveText(["View only", "Temperature only", "Full control"]);
  const card = page.locator("velair-everyday-climate");
  await permission.selectOption("view");
  await expect(card.locator(".step:enabled, .direct-command, [data-picker]")).toHaveCount(0);
  await permission.selectOption("temperature");
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="everyday_mode_display"]').selectOption("indicator");
  await expect(card.locator(".step:enabled")).toHaveCount(2);
  await expect(card.locator(".direct-command")).toContainText("Boost");
  await expect(card.locator('[data-picker="mode"]')).toHaveCount(0);
  await page.locator("velair-card").evaluate(el => {
    const states = el.hass.states;
    el.hass = { ...el.hass, states: { ...states, "climate.lounge": { ...states["climate.lounge"], state: "off" } } };
  });
  const up = card.locator(".step").last();
  await expect(up).toHaveAttribute("aria-disabled", "true");
  await up.scrollIntoViewIfNeeded();
  if (testInfo.project.use.hasTouch) {
    const b = await up.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  } else await up.press("Enter");
  await expect(card.locator(".step-help .inline-help-tooltip.visible")).toContainText("thermostat is off");
  await expect(card.locator(".quick-boost, dialog, .direct-command")).toHaveCount(0);
  expect(await page.locator("velair-card").evaluate(el => el.calls)).toEqual([]);
});

test("Quick Boost starts with the exact editor duration, including a change from one hour to minutes", async ({ page }) => {
  await mountEveryday(page);
  await page.locator('[data-everyday-section="controls"] > summary').click();
  const panel = page.locator('[data-everyday-group="temperature-buttons"]');
  await panel.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  const group = panel.getByRole("group", { name: "Initial duration" });
  const hours = group.getByLabel("Hours");
  const minutes = group.getByLabel("Minutes");
  await expect(panel.locator('input[type="range"]')).toHaveCount(0);
  await expect(hours).toHaveValue("1");
  await expect(minutes).toHaveValue("00");
  await hours.fill("0");
  await hours.press("Enter");
  await expect(minutes).toBeFocused();
  await minutes.fill("45");
  await minutes.press("Enter");
  await expect(hours).toHaveValue("0");
  await expect(minutes).toHaveValue("45");
  expect(await panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  const live = page.locator("velair-everyday-climate");
  await live.getByRole("button", { name: "Increase target temperature" }).click();
  await expect(live.locator('[name="quick-boost-hours"]')).toHaveValue("0");
  await expect(live.locator('[name="quick-boost-minutes"]')).toHaveValue("45");
  await expect(live.locator(".quick-boost-range")).toHaveAttribute("aria-valuetext", "45 min");
  await expect(live.locator(".quick-boost-apply")).toBeEnabled();
});

test("Quick Boost rejects zero while typing the minimum and keeps exact shorter timers", async ({ page }) => {
  await mountEveryday(page);
  const controls = page.locator('[data-everyday-section="controls"]');
  await controls.locator(":scope > summary").click();
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  const minimum = controls.locator('[name="min_minutes"]');
  await expect(minimum).toHaveAttribute("placeholder", "Automatic");
  await minimum.press("0");
  await expect(minimum).toHaveValue("");
  await minimum.pressSequentially("10");
  await minimum.blur();
  await expect(minimum).toHaveValue("10");
  await minimum.fill("0");
  await expect(minimum).toHaveValue("10");
  await minimum.fill("");
  await minimum.blur();
  await expect(controls.locator("#quick-boost-bounds-help")).toContainText("starts at 10 min");
  const live = page.locator("velair-everyday-climate");
  await live.getByRole("button", { name: "Increase target temperature" }).click();
  const slider = live.locator(".quick-boost-range");
  const minutes = live.locator('[name="quick-boost-minutes"]');
  await slider.press("Home");
  await expect(minutes).toHaveValue("10");
  await minutes.fill("7");
  await minutes.blur();
  await expect(minutes).toHaveValue("07");
  await expect(slider).toHaveAttribute("aria-valuetext", "7 min");
  await expect(live.locator(".quick-boost-apply")).toBeEnabled();
  await slider.press("Home");
  await expect(minutes).toHaveValue("10");
});

test("Quick Boost accepts a custom inactivity timer and Never without changing the thermostat", async ({ page }) => {
  await page.clock.install();
  await mountEveryday(page);
  const controls = page.locator('[data-everyday-section="controls"]');
  await controls.locator(":scope > summary").click();
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="presentation"]').selectOption("expandable");
  const group = controls.getByRole("group", { name: /Close after inactivity/ });
  const seconds = group.getByRole("spinbutton", { name: /1–300 seconds/ });
  const never = group.getByRole("checkbox", { name: "Never" });
  await expect(seconds).toHaveValue("10");
  await seconds.fill("73");
  await seconds.blur();
  await expect(seconds).toHaveValue("73");
  expect(await group.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  const target = page.locator("velair-everyday-climate button.setpoint");
  await target.click();
  await page.clock.fastForward(70_000);
  await expect(target).toHaveAttribute("aria-expanded", "true");
  await page.clock.fastForward(3_000);
  await expect(target).toHaveAttribute("aria-expanded", "false");
  await never.check();
  await expect(seconds).toBeDisabled();
  await target.click();
  await page.clock.fastForward(301_000);
  await expect(target).toHaveAttribute("aria-expanded", "true");
  await never.uncheck();
  await expect(seconds).toHaveValue("10");
  expect(await page.locator("velair-card").evaluate(card => card.calls)).toEqual([]);
});

test("expandable Quick Boost keeps the schedule visible and recovers a folded proposal", async ({ page }, testInfo) => {
  await mountEveryday(page);
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  const controls = page.locator('[data-everyday-section="controls"]');
  await activate(controls.locator(":scope > summary"));
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await expect(controls.locator('[name="presentation"]')).toHaveValue("overlay");
  await controls.locator('[name="presentation"]').selectOption("expandable");
  await expect(controls.locator('[name="auto_close_seconds"]')).toHaveValue("10");
  const card = page.locator("velair-everyday-climate");
  const target = card.locator("button.setpoint");
  await expect(target.locator("ha-icon")).toHaveCount(0);
  const before = await card.boundingBox();
  await activate(target);
  await expect(target).toHaveAttribute("aria-expanded", "true");
  await expect(card.locator(".quick-boost")).toBeVisible();
  await expect(card.locator(".timeline")).toBeVisible();
  await expect(card.locator(".next")).toBeVisible();
  await expect.poll(async () => (await card.boundingBox()).height).toBeGreaterThan(before.height + 70);
  await activate(card.locator(".step").last());
  await expect(target).toContainText("21.5");
  await target.press("Escape");
  await expect(card.locator(".quick-boost")).toHaveCount(0);
  await expect(target).toBeFocused();
  const pending = card.getByRole("button", { name: "Pending · 21.5 °C · 1 h" });
  const chip = card.locator(".quick-boost-slot .override-chip");
  await expect(chip.locator(".override-action")).toHaveCount(0);
  await expect(pending.locator(".chevron")).toBeVisible();
  expect(await chip.evaluate(node => {
    const fill = getComputedStyle(node, "::before");
    return node.getBoundingClientRect().height - parseFloat(fill.top) - parseFloat(fill.bottom);
  })).toBe(34);
  await activate(pending);
  await expect(target).toContainText("21.5");
  await expect.poll(async () => {
    const panel = await card.locator(".quick-boost").boundingBox();
    const details = await card.locator(".thermostat-details").boundingBox();
    return details.y - panel.y - panel.height;
  }).toBeGreaterThanOrEqual(-1);
  expect(await card.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await activate(card.getByRole("button", { name: "Discard" }));
  await expect(card.locator(".quick-boost-pending, .quick-boost")).toHaveCount(0);
  await expect.poll(async () => (await card.boundingBox()).height).toBe(before.height);
});

test("automatic Quick Boost allows Undo, pauses during a drag and submits only the final target", async ({ page }, testInfo) => {
  const touch = testInfo.project.use.hasTouch;
  await page.emulateMedia({ reducedMotion: touch ? "reduce" : "no-preference" });
  await mountEveryday(page);
  const activate = locator => touch ? locator.tap() : locator.click();
  const controls = page.locator('[data-everyday-section="controls"]');
  await activate(controls.locator(":scope > summary"));
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="apply_mode"]').selectOption("automatic");
  if (touch) await controls.locator('[name="presentation"]').selectOption("expandable");
  const calls = () => page.locator("velair-card").evaluate(card => card.calls);
  const card = page.locator("velair-everyday-climate");
  const up = card.locator(".step").last();
  await activate(up);
  const undo = card.getByRole("button", { name: "Undo" });
  const apply = card.getByRole("button", { name: "Apply", exact: true });
  const progress = apply.locator(".quick-boost-progress");
  await expect(undo.locator(".quick-boost-progress")).toHaveCount(0);
  await expect(progress).toBeVisible();
  await expect(progress).toHaveText("6");
  await expect(progress).toHaveCSS("width", "18px");
  await expect(undo).toHaveCSS("height", touch ? "44px" : "34px");
  await expect(apply).toHaveCSS("height", touch ? "44px" : "34px");
  await activate(undo);
  await expect(card.locator(".quick-boost")).toHaveCount(0);
  await activate(up);
  await activate(up);
  const range = card.locator(".quick-boost-range");
  await range.scrollIntoViewIfNeeded();
  const box = await range.boundingBox();
  // Target the 13th stop of 24, away from the midpoint between two stops.
  await page.mouse.move(box.x + box.width * 12 / 23, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2100);
  await expect(progress).toHaveText("6");
  await expect(progress).toHaveCSS("--sweep", "100%");
  expect(await calls()).toEqual([]);
  await page.mouse.up();
  await expect(card.locator(".quick-boost-progress")).toBeVisible();
  expect(await card.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await expect(card.locator(".quick-boost-result")).toHaveText("Applied", { timeout: 8000 });
  await expect(card.locator(".quick-boost")).toHaveCount(0);
  expect(await calls()).toEqual([["velair", "boost", {
    entity_id: "climate.lounge", temperature: 22, duration_minutes: 130, hvac_mode: "cool", expected_boost_start: "none",
  }]]);
});

for (const infinity of [false, true]) {
  test(`vertical scrolling over the ${infinity ? "infinity" : "timed"} slider never schedules a Boost`, { tag: "@touch-only" }, async ({ page }) => {
    await mountEveryday(page);
    const controls = page.locator('[data-everyday-section="controls"]');
    await controls.locator(":scope > summary").tap();
    await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
    await controls.locator('[name="presentation"]').selectOption("expandable");
    await controls.locator('[name="apply_mode"]').selectOption("automatic");
    if (infinity) await controls.locator('[name="duration_mode"]').selectOption("timed-or-indefinite");
    await page.evaluate(() => {
      document.querySelector("velair-card-editor").remove();
      document.body.style.height = "1800px";
      window.scrollTo(0, 0);
    });
    const card = page.locator("velair-everyday-climate");
    await card.locator("button.setpoint").tap();
    const range = card.locator(".quick-boost-range");
    await expect(range).toBeVisible();
    await page.waitForTimeout(300);
    const box = await range.boundingBox();
    const x = box.x + box.width * 0.62;
    const y = box.y + box.height / 2;
    const original = await range.inputValue();
    const session = await page.context().newCDPSession(page);
    const touch = (type, dy) => session.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y - dy }],
    });
    await touch("touchStart", 0);
    for (const dy of [8, 20, 50, 90, 130, 164]) await touch("touchMove", dy);
    await touch("touchEnd", 164);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(30);
    expect(await range.inputValue()).toBe(original);
    await expect(card.locator(".quick-boost-undo")).toHaveCount(0);
    await page.waitForTimeout(6100);
    expect(await page.locator("velair-card").evaluate(node => node.calls)).toEqual([]);
    await range.tap({ position: { x: box.width * 0.62, y: box.height / 2 } });
    await expect(card.locator(".quick-boost-undo")).toBeVisible();
    await card.locator(".quick-boost-undo").tap();
  });
}

test("folded summaries fade without leaving an interactive copy and respect reduced motion", async ({ page }) => {
  await mountEveryday(page);
  const controls = page.locator('[data-everyday-section="controls"]');
  await controls.locator(":scope > summary").click();
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="presentation"]').selectOption("expandable");
  const card = page.locator("velair-everyday-climate");
  await card.locator(".step").last().click();
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    const motion = await card.evaluate(async element => {
      const root = element.shadowRoot;
      root.querySelector("button.setpoint").click();
      await element.updateComplete;
      const chip = root.querySelector(".quick-boost-summary");
      const entering = chip.getAnimations().length;
      chip.querySelector("button").click();
      await element.updateComplete;
      const leaving = chip.getAnimations().length;
      const interactive = chip.isConnected && !chip.inert;
      await Promise.all(chip.getAnimations().map(animation => animation.finished));
      return { entering, leaving, interactive };
    });
    expect(motion).toEqual({ entering: reduced ? 0 : 1, leaving: reduced ? 0 : 1, interactive: false });
    await expect(card.locator(".quick-boost-summary")).toHaveCount(0);
  }
});

test("folding and reopening keep the same Quick Boost countdown", async ({ page }, testInfo) => {
  // Leave the last second available for all taps, even on slower touch browsers.
  await page.clock.install();
  await mountEveryday(page);
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  const controls = page.locator('[data-everyday-section="controls"]');
  await activate(controls.locator(":scope > summary"));
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="apply_mode"]').selectOption("automatic");
  const delay = controls.locator('[name="apply_delay_seconds"]');
  await expect(delay).toHaveValue("6");
  await delay.fill("1");
  await delay.blur();
  await expect(delay).toHaveValue("3");
  await controls.locator('[name="presentation"]').selectOption("expandable");
  const card = page.locator("velair-everyday-climate");
  const toggle = card.locator("button.setpoint");
  const undo = card.getByRole("button", { name: "Undo" });
  const ring = card.getByRole("button", { name: "Apply", exact: true }).locator(".quick-boost-progress");
  await activate(card.locator(".step").last());
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 2100));
  await expect(ring).toHaveText("1");
  await activate(toggle);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(ring).toHaveText("1");
  await expect(toggle).toContainText("21.5");
  const pending = card.locator(".quick-boost-slot .quick-boost-pending");
  await expect(pending).toContainText("Until");
  await activate(pending);
  await expect(ring).toHaveText("1");
  await toggle.press("Escape");
  await expect(card.locator(".quick-boost")).toHaveCount(0);
  await expect(ring).toBeVisible();
  await activate(undo);
  await expect(toggle).toContainText("21");
  await expect(undo).toHaveCount(0);
  expect(await page.locator("velair-card").evaluate(card => card.calls)).toEqual([]);
});

for (const folded of [false, true]) {
  test(`Quick Boost applies immediately from the ${folded ? "folded" : "open"} compact actions`, async ({ page }, testInfo) => {
    await page.clock.install();
    await mountEveryday(page);
    const card = page.locator("velair-everyday-climate");
    const touch = testInfo.project.use.hasTouch;
    await page.locator("velair-card").evaluate(el => {
      el.hass = { ...el.hass, language: "es", locale: { language: "es", time_format: "24" } };
      el.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: "climate.lounge",
        everyday_temperature_buttons: "quick-boost", everyday_quick_boost: { apply_mode: "automatic", presentation: "expandable" } });
    });
    await card.locator(".step").last().click();
    if (folded) await card.locator("button.setpoint").click();
    const undo = card.getByRole("button", { name: "Deshacer", exact: true });
    const apply = card.getByRole("button", { name: "Aplicar", exact: true });
    const ring = apply.locator(".quick-boost-progress");
    await expect(ring).toBeVisible();
    for (const width of [366, 260]) {
      await card.evaluate((el, width) => { el.style.width = width + "px"; }, width);
      const left = await undo.boundingBox();
      const right = await apply.boundingBox();
      expect(left.height).toBe(touch ? 44 : 34);
      expect(right.height).toBe(left.height);
      expect(Math.abs(left.y - right.y)).toBeLessThan(1);
      expect(left.x + left.width).toBeLessThan(right.x);
      expect(await card.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    if (touch) await ring.tap();
    else await apply.press("Enter");
    const calls = () => page.locator("velair-card").evaluate(el => el.calls);
    await expect.poll(calls).toEqual([["velair", "boost", {
      entity_id: "climate.lounge", temperature: 21.5, duration_minutes: 60, hvac_mode: "cool", expected_boost_start: "none",
    }]]);
    await page.clock.fastForward(8000);
    await expect(apply).toHaveCount(0);
    expect(await calls()).toHaveLength(1);
  });
}

test("long Dutch actions and a three-digit countdown fit a narrow card", async ({ page }, testInfo) => {
  await mountEveryday(page);
  await page.locator("velair-card").evaluate(el => {
    el.hass = { ...el.hass, language: "nl", locale: { language: "nl", time_format: "24" } };
    el.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: "climate.lounge",
      everyday_temperature_buttons: "quick-boost",
      everyday_quick_boost: { apply_mode: "automatic", presentation: "expandable", apply_delay_seconds: 120 } });
  });
  const card = page.locator("velair-everyday-climate");
  await card.evaluate(el => { el.style.width = "260px"; });
  await card.locator(".step").last().click();
  for (const folded of [false, true]) {
    if (folded) await card.locator("button.setpoint").click();
    const apply = card.getByRole("button", { name: "Toepassen", exact: true });
    const undo = card.getByRole("button", { name: "Ongedaan maken", exact: true });
    await expect(apply).toHaveCSS("height", testInfo.project.use.hasTouch ? "44px" : "34px");
    const label = apply.getByText("Toepassen", { exact: true });
    expect(await label.evaluate(el => el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)))).toBe(true);
    expect((await undo.boundingBox()).y).toBeCloseTo((await apply.boundingBox()).y, 0);
    expect(await card.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("the finite endpoint and infinity share a track, with reversible dragging and keyboard selection", async ({ page }, testInfo) => {
  await mountEveryday(page);
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  const controls = page.locator('[data-everyday-section="controls"]');
  await activate(controls.locator(":scope > summary"));
  await controls.locator('[name="everyday_temperature_buttons"]').selectOption("quick-boost");
  await controls.locator('[name="presentation"]').selectOption("expandable");
  await controls.locator('[name="duration_mode"]').selectOption("timed-or-indefinite");
  const card = page.locator("velair-everyday-climate");
  await activate(card.locator("button.setpoint"));
  const infinity = card.locator(".quick-boost-infinity");
  const range = card.locator(".quick-boost-range");
  const hours = card.locator('input[name="quick-boost-hours"]');
  await expect(hours).toHaveValue("1");
  await range.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  const line = await card.locator(".quick-boost-line").boundingBox();
  const initialHeight = (await card.locator(".quick-boost").boundingBox()).height;
  await activate(infinity);
  await expect(infinity).toHaveAttribute("aria-pressed", "true");
  await activate(infinity);
  await expect(hours).toHaveValue("1");
  const end = line.x + line.width;
  await page.mouse.move(line.x + 30, line.y);
  await page.mouse.down();
  await page.mouse.move(end - 48, line.y, { steps: 6 });
  await expect(hours).toHaveValue("4");
  await page.mouse.move(end, line.y, { steps: 3 });
  await page.mouse.up();
  await expect(infinity).toHaveAttribute("aria-pressed", "true");
  await expect(hours).toHaveCount(0);
  expect((await card.locator(".quick-boost").boundingBox()).height).toBe(initialHeight);
  await activate(infinity);
  await expect(hours).toHaveValue("1");
  await range.press("End");
  await expect(infinity).toHaveAttribute("aria-pressed", "true");
  await range.press("ArrowLeft");
  await expect(hours).toHaveValue("4");
  expect(await card.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});

test("Everyday editor rearranges enabled examples and updates the live card without horizontal overflow", async ({ page }, testInfo) => {
  const touch = testInfo.project.use.hasTouch;
  await mountEveryday(page);
  const panel = page.locator('[data-everyday-group="layout"]');
  const activate = locator => touch ? locator.tap() : locator.click();
  const live = page.locator("velair-everyday-climate");
  const reset = panel.getByRole("button", { name: "Restore default layout" });
  const rows = panel.locator(".information-row");
  const window = panel.locator('[data-item="windows_open"]');
  await activate(page.locator('[data-everyday-section="information"] > summary'));
  await expect(panel.locator("select")).toHaveCount(0);
  await expect(panel.locator('[data-item="mode"]')).toHaveCount(0);
  await expect(live.locator(".controls-divider")).toBeVisible();
  await expect(reset).toBeDisabled();
  await expect(live.locator(".measurements [data-window-indicator]")).toHaveCount(1);
  await expect(live.locator(".indicators")).toHaveCount(0);
  await activate(panel.locator("[data-add-row]"));
  if (touch) {
    await activate(window);
    await activate(panel.locator('[data-move="down"]'));
    await activate(panel.locator('[data-move="down"]'));
  } else {
    await window.dragTo(rows.nth(2).locator(".information-items"));
  }
  await expect(rows.nth(2).locator('[data-item="windows_open"]')).toHaveCount(1);
  await expect(live.locator(".information-row")).toHaveCount(2);
  await window.press("ArrowUp");
  await window.press("ArrowUp");
  await expect(window).toBeFocused();
  await expect(live.locator(".information-row")).toHaveCount(1);
  await expect(live.locator(".information-row [data-window-indicator]")).toHaveCount(1);
  for (const area of [panel, live.locator(".information-row")]) {
    expect(await area.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  }
  await window.press("ArrowDown");
  await expect(live.locator(".information-row")).toHaveCount(2);
  await activate(reset);
  await expect(reset).toBeDisabled();
  await expect(panel.locator("[data-item]").first()).toBeFocused();
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator('[data-item="windows_open"]')).toHaveCount(1);
  await expect(live.locator(".measurements [data-window-indicator]")).toHaveCount(1);
  await expect(live.locator(".controls-divider")).toBeVisible();
});

test("the icon preview reveals help and editing actions only when requested", async ({ page }, testInfo) => {
  await mountEveryday(page);
  const panel = page.locator('[data-everyday-group="layout"]');
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  await activate(page.locator('[data-everyday-section="information"] > summary'));
  const tile = panel.locator('[data-item="humidity"]');
  const tools = panel.locator(".information-move");
  await expect(tools).toHaveCount(0);
  await expect(panel.locator("[data-remove-row]")).toHaveCount(0);
  await expect(tile).toHaveCSS("border-top-width", "0px");
  await activate(panel.locator(".inline-help"));
  await expect(panel.getByRole("tooltip")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(panel.locator(".inline-help")).toHaveAttribute("aria-expanded", "false");
  await activate(tile);
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(tools).toContainText("Humidity");
  const last = await panel.locator(".information-row").last().boundingBox();
  expect((await tools.boundingBox()).y).toBeGreaterThanOrEqual(last.y + last.height);
  expect(await panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await activate(tools.getByRole("button", { name: "Close" }));
  await expect(tile).toBeFocused();
  await expect(tools).toHaveCount(0);
  await tile.press("Enter");
  await activate(tools.locator("[data-remove-row]"));
  await expect(panel.locator(".information-row")).toHaveCount(1);
  await expect(panel.locator("[data-remove-row]")).toHaveCount(0);
  await tile.press("Escape");
  await expect(tools).toHaveCount(0);
});

test("Spanish Everyday modes fit on one line beside Pause without increasing the bar height", async ({ page }) => {
  await mountEveryday(page);
  const card = page.locator("velair-card");
  const bar = card.locator(".thermostat-controls");
  const label = bar.locator(".mode .choice-trigger-label");
  const showMode = mode => card.evaluate((card, mode) => {
    const id = "climate.lounge";
    const hass = card.hass;
    const attributes = { ...hass.states[id].attributes, hvac_modes: ["heat_cool", "dry", "off"] };
    card.hass = { ...hass, language: "es", locale: { ...hass.locale, language: "es" },
      states: { ...hass.states, [id]: { state: mode, attributes } } };
  }, mode);
  await card.evaluate(card => {
    card.style.width = "300px";
    // Make the longest label require extra room even with narrower fallback fonts.
    card.style.letterSpacing = "0.5px";
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday",
      selected_entity: "climate.lounge", everyday_actions: [{ type: "pause" }] });
  });
  await showMode("off");
  await expect(label).toHaveText("Apagado");
  await expect(bar.locator(".direct-command")).toHaveText("Pausar");
  const { width, height } = await bar.boundingBox();
  expect(width).toBe(246);
  for (const [mode, text] of [["heat_cool", "Calor/frío"], ["dry", "Deshumidificación"], ["off", "Apagado"]]) {
    await showMode(mode);
    await expect(label).toHaveText(text);
    expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const box = await bar.boundingBox();
    expect(box.height).toBe(height);
    if (mode === "dry") expect(box.width).toBeGreaterThan(width);
    else expect(box.width).toBe(width);
    expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await card.evaluate(card => { card.style.width = "240px"; });
  expect((await bar.boundingBox()).width).toBeLessThan(240);
  await bar.locator(".mode summary").click();
  await expect(bar.locator('.selection-row[data-value="heat_cool"]')).toBeVisible();
});

test("mode display leaves standalone commands centered and removes the last empty row", async ({ page }, testInfo) => {
  await mountEveryday(page);
  const panel = page.locator('[data-everyday-section="controls"]');
  const display = panel.locator('[name="everyday_mode_display"]');
  const modeTile = page.locator('[data-everyday-section="information"] button[data-item="mode"]');
  const live = page.locator("velair-everyday-climate");
  const controls = live.locator(".thermostat-controls");
  const divider = controls.locator(".controls-divider");
  const indicator = live.locator('.measurements button[aria-controls="operation"]');
  const center = async locator => {
    const box = await locator.boundingBox();
    return box.x + box.width / 2;
  };
  await panel.locator(":scope > summary").click();
  await expect(display).toHaveValue("controls");
  await expect(divider).toBeVisible();
  await display.selectOption("indicator");
  await page.locator('[data-everyday-section="information"] > summary').click();
  await expect(modeTile).toBeVisible();
  await expect(indicator).toBeVisible();
  await expect(divider).toHaveCount(0);
  const menu = controls.locator("summary");
  expect(Math.abs(await center(menu) - await center(live))).toBeLessThan(1);
  // The shared help handler deliberately cancels pending hover on scroll.
  await live.scrollIntoViewIfNeeded();
  if (testInfo.project.use.hasTouch) await indicator.tap();
  else await indicator.hover();
  await expect(live.locator("#operation")).toBeVisible();
  await panel.locator(":scope > summary").click();
  await display.selectOption("hidden");
  await expect(modeTile).toHaveCount(0);
  await expect(indicator).toHaveCount(0);
  await expect(live.locator("#operation")).toHaveCount(0);
  await expect(menu).toBeVisible();

  const setActions = actions => page.locator("velair-card").evaluate((card, everyday_actions) => {
    card.setConfig({ type: "custom:velair-card", view: "climate-everyday", selected_entity: "climate.lounge",
      everyday_mode_display: "hidden", everyday_actions });
  }, actions);
  await setActions([{ type: "boost" }]);
  const direct = controls.locator(".direct-command");
  await expect(direct).toBeVisible();
  expect(Math.abs(await center(direct) - await center(live))).toBeLessThan(1);
  const withAction = await live.boundingBox();
  await setActions([]);
  await expect(controls).toHaveCount(0);
  await expect(live.locator(".thermostat-notice")).toHaveCount(0);
  expect((await live.boundingBox()).height).toBeLessThan(withAction.height);
});
