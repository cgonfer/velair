// @vitest-environment jsdom
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../../src/velair-card";
import { VelairProfilesView } from "../../src/velair/components/profiles-view-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import { cardStyles } from "../../src/velair/styles/card-styles";
import { renderClimateCard } from "../../src/velair/views/climate-card-view";
import { VelairPanel } from "../../src/velair/views/panel";
import { renderCopyTargets, renderEditableBlock } from "../../src/velair/views/schedule-view";
import { renderSettingsZoneOrderRow } from "../../src/velair/views/settings-view";
import { renderTemplateApplication } from "../../src/velair/views/template-application-view";
import { renderTemplatesView } from "../../src/velair/views/templates-view";

const entity = "climate.salon";
const name = "Salón y comedor de la planta baja";

function card(mode = "heat") {
  const host = document.createElement("velair-card");
  Object.assign(host, {
    hass: { language: "es", states: { [entity]: { state: mode, attributes: {
      friendly_name: name, hvac_modes: ["heat", "cool", "heat_cool", "off"],
      temperature: 21, target_temp_step: 0.5, min_temp: 7, max_temp: 35, supported_features: 3,
    } } } },
    _config: { view: "climate", selected_entity: entity, climate_show_timeline: false },
    _selectedEntity: entity,
    _data: {
      configured_entities: [entity], temperature_unit: "°C", settings: {}, global: { mode: "auto" },
      zones: { [entity]: { enabled: true, schedule: {} } }, next_events: [], active_overrides: {},
      profiles: [{ key: "work", name: "Teletrabajo", description: "Días laborables", zones: {} }],
      modes: [{ key: "winter", name: "Invierno", profile_ids: ["work"] }],
      templates: [{ key: "morning", name: "Mañanas", blocks: [] }],
    },
  });
  return host as unknown as VelairViewHost;
}

// jsdom applies document styles but does not compute styles inside a shadow root.
// Exercise the composed styles in source order, with the document as the host.
function mount(styles = cardStyles) {
  const sheet = document.createElement("style");
  sheet.textContent = styles.map(style => style.cssText).join("\n").replaceAll(":host", ":root");
  const root = document.createElement("div");
  document.body.append(sheet, root);
  return root;
}

function expectType(selector: string, size: number, weight: number) {
  const nodes = document.querySelectorAll(selector);
  expect(nodes.length, selector).toBeGreaterThan(0);
  for (const node of nodes) {
    const style = getComputedStyle(node);
    expect.soft([style.fontSize, style.fontWeight], selector).toEqual([`${size}px`, String(weight)]);
  }
}

afterEach(() => document.body.replaceChildren());

describe("typography of rendered controls and resource names", () => {
  it("retains the page title in the narrow sidebar toolbar", async () => {
    const panel = new VelairPanel();
    panel.narrow = true;
    document.body.append(panel);
    await panel.updateComplete;
    const root = mount([VelairPanel.styles]);
    root.append(panel.shadowRoot!.querySelector(".panel.narrow .toolbar")!.cloneNode(true));
    expectType(".main-title", 20, 600);
  });

  it("keeps a long thermostat name distinct from its summary, controls and help dialog", () => {
    const host = card();
    const root = mount();
    const toggle = vi.fn();
    render(renderSettingsZoneOrderRow(host, entity, 0, 1, { expanded: false, toggle }), root);
    expectType(".settings-zone-title strong", 14, 600);
    expectType(".settings-zone-summary", 12, 400);
    const title = root.querySelector<HTMLElement>(".settings-zone-title strong")!;
    expect(title.textContent).toBe(name);
    title.click();
    expect(toggle).toHaveBeenCalledOnce();
    render(renderSettingsZoneOrderRow(host, entity, 0, 1, { expanded: true, busy: true }), root);
    expectType(".settings-zone-title strong", 14, 600);
    expectType(".settings-zone-configuration h3", 14, 600);
    expectType(".settings-policy-controls select:disabled", 14, 400);
    expectType(".documentation-dialog h2", 18, 600);
    expectType(".documentation-dialog p", 14, 400);
  });

  it("distinguishes the step comparison action from its inline help", () => {
    const host = card();
    // A non-aligned minimum offers both zero-based and minimum-based steps.
    host.hass!.states![entity].attributes!.min_temp = 7.1;
    const root = mount();
    render(renderSettingsZoneOrderRow(host, entity, 0, 1, { expanded: true }), root);
    expectType(".settings-step-comparison summary", 13, 500);
    expectType(".inline-help-tooltip", 12, 400);
  });

  it("retains template selection through the name, distinct from the block summary", () => {
    const host = card();
    host._selectTemplate = vi.fn();
    const root = mount();
    render(renderTemplatesView(host), root);
    expectType(".template-item-main strong", 14, 600);
    expectType(".resource-item-heading + span", 12, 400);
    root.querySelector<HTMLElement>(".template-item-main strong")!.click();
    expect(host._selectTemplate).toHaveBeenCalledWith("morning");
  });

  it("uses the same thermostat name style when selecting template destinations", () => {
    const host = card();
    host._templateApplyOpen = true;
    render(renderTemplateApplication(host, host._scheduleTemplates()[0]), mount());
    expectType(".template-application-target strong", 14, 600);
    expectType(".application-method-help", 12, 400);
    expectType(".template-application-controls select", 14, 400);
  });

  it("applies the compact action scale to copy presets and the disabled clear action", () => {
    render(renderCopyTargets(card()), mount());
    expectType(".copy-preset-button:enabled", 13, 500);
    expectType(".copy-preset-button:disabled", 13, 500);
  });

  it.each(["profiles", "modes"] as const)("gives all %s the same name hierarchy", async workspace => {
    const element = new VelairProfilesView();
    element.workspace = workspace;
    element.data = card()._data;
    document.body.append(element);
    await element.updateComplete;
    const root = mount(VelairProfilesView.styles.flat());
    root.append(element.shadowRoot!.querySelector(".template-list")!.cloneNode(true));
    if (workspace === "profiles") {
      expectType(".profile-item-copy strong", 14, 600);
      expectType(".profile-item-description", 12, 400);
      expect(getComputedStyle(root.querySelector(".profile-item-id")!).fontSize).toMatch(/^1[12]px$/);
    } else {
      expectType(".built-in .mode-item-main strong", 14, 600);
      expectType(".custom .mode-item-main strong", 14, 600);
    }
  });

  it("keeps both range labels compact while preserving keyboard adjustment", () => {
    const host = card("heat_cool");
    host._updateDraftBlock = vi.fn();
    const root = mount();
    render(renderEditableBlock(host, {
      start: "08:00", action: "set_temperature", hvac_mode: "",
      target_temp_low: 19, target_temp_high: 24,
    }, 0), root);
    expect(root.querySelectorAll(".range-input-label")).toHaveLength(2);
    expectType(".range-input-label", 9, 600);
    expectType(".target-format-action", 13, 500);
    root.querySelector('[data-target-field="target_temp_low"]')!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(host._updateDraftBlock).toHaveBeenCalledWith(0, "target_temp_low", "19.5", "schedule");
  });

  it.each(["heat", "cool", "off"])("keeps the standalone card setpoint legible in %s", mode => {
    const root = mount();
    render(renderClimateCard(card(mode), entity), root);
    expectType(".climate-card-title h2", 18, 600);
    if (mode === "off") {
      expect(root.querySelector(".climate-card-target-value")).toBeNull();
    } else {
      expectType(".climate-card-target-value small", 11, 500);
      expectType(".climate-card-target-value strong", 16, 600);
      expect(root.querySelector(".climate-card-target-value strong")!.textContent).toContain("21");
    }
  });
});
