// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleBlock, VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";

const entity = "climate.study";
const monday = "2026-12-07T14:00:00Z";
const cardType = "custom:velair-card";
const blocks = ".overview-timeline-block";
const timelineToggle = 'input[name="everyday_show_timeline"]';
const labelChoice = 'select[name="everyday_timeline_labels"]';
const colorMode = 'select[name="everyday_timeline_color_mode"]';
const boundaryInput = 'input[name="everyday_timeline_range_limit"]';
const colorInput = 'input[name="everyday_timeline_range_color"]';
const addRange = ".everyday-timeline-add-range";
const rangeEdit = ".everyday-timeline-range-edit";
const palette = ["#1267A5", "#237739", "#A83D16"];
const colors = {
  enabled: true,
  unit: "°C" as const,
  ranges: [{ max: 18, color: palette[0] }, { max: 22, color: palette[1] }, { max: null, color: palette[2] }],
};

type EverydayView = HTMLElement & { updateComplete: Promise<boolean>; shadowRoot: ShadowRoot };

function setpoint(start: string, temperature: number, hvac_mode?: string): ScheduleBlock {
  return { start, action: "set_temperature", temperature, hvac_mode };
}

function range(start: string, target_temp_low: number, target_temp_high: number): ScheduleBlock {
  return { start, action: "set_temperature", target_temp_low, target_temp_high, hvac_mode: "heat_cool" };
}

function homeAssistant(
  week: Record<string, ScheduleBlock[]>,
  unit: "°C" | "°F" = "°C",
  options: { language?: string; override?: Record<string, unknown> } = {},
) {
  const { language = "en", override } = options;
  const schedule = {
    configured_entities: [entity],
    configuration_revision: 1,
    global: { mode: "auto" },
    operational_status: "running",
    active_overrides: override ? { [entity]: override } : {},
    next_event: null,
    next_events: [],
    settings: { first_weekday: "monday", zone_order: [entity] },
    temperature_unit: unit,
    home_assistant_temperature_unit: unit,
    temperature_migration: { required: false },
    zones: { [entity]: { enabled: true, schedule: week, override } },
    zone_runtime: { [entity]: { state: "scheduled", control_mode: "automatic", target_action: "set_temperature" } },
  };
  const send = vi.fn(async (_message: { type: string }) => schedule);
  const callService = vi.fn();
  const hass = {
    language,
    locale: { language, time_format: "24" },
    config: { unit_system: { temperature: unit }, time_zone: "UTC" },
    states: {
      [entity]: {
        state: "heat",
        attributes: { friendly_name: "Study", hvac_modes: ["off", "heat", "cool", "heat_cool"], temperature: 27 },
      },
    },
    callService,
    connection: {
      sendMessagePromise: send,
      subscribeMessage: vi.fn(async (
        listener: (event: { loaded: boolean; schedule: typeof schedule }) => void,
        message: { type: string },
      ) => {
        if (message.type === "velair/subscribe_updates") listener({ loaded: true, schedule });
        return () => {};
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  } as unknown as HomeAssistant;
  return { hass, send, callService };
}

function configFor(overrides: Partial<VelairCardConfig> = {}): VelairCardConfig {
  return { type: cardType, view: "climate-everyday", selected_entity: entity, ...overrides };
}

function find<T extends Element = HTMLElement>(parent: ParentNode, selector: string): T {
  const match = parent.querySelector<T>(selector);
  expect(match, selector).not.toBeNull();
  return match!;
}

function words(element: Node): string {
  return (element.textContent ?? "").replace(/\s+/g, " ").trim();
}

async function settled(card: VelairCard): Promise<ShadowRoot> {
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector("velair-everyday-climate")?.shadowRoot?.querySelector(".everyday")).toBeTruthy());
  const view = find<EverydayView>(card.shadowRoot!, "velair-everyday-climate");
  await card.updateComplete;
  await view.updateComplete;
  return view.shadowRoot;
}

async function mountCard(hass: HomeAssistant, config: Partial<VelairCardConfig> = {}) {
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(configFor(config));
  card.hass = hass;
  document.body.append(card);
  return { card, view: await settled(card) };
}

async function mountEditor(hass: HomeAssistant, initial: VelairCardConfig) {
  const changes: VelairCardConfig[] = [];
  const editor = document.createElement("velair-card-editor") as VelairCardEditor;
  editor.setConfig(initial);
  editor.hass = hass;
  editor.addEventListener("config-changed", event => {
    changes.push((event as CustomEvent<{ config: VelairCardConfig }>).detail.config);
  });
  document.body.append(editor);
  await vi.waitFor(() => expect(editor.shadowRoot?.querySelector(timelineToggle)).toBeTruthy());
  find(find(editor.shadowRoot!, timelineToggle).closest("details")!, "summary").click();
  await editor.updateComplete;
  return { editor, root: editor.shadowRoot!, changes, get saved() { return changes.at(-1) ?? initial; } };
}

function graphicLabels(view: ShadowRoot) {
  return [...view.querySelectorAll(`${blocks} .overview-timeline-block-main`)].map(graphic =>
    [...graphic.children].map(words).filter(Boolean).join(" "),
  );
}

function appliedBases(view: ShadowRoot) {
  return [...view.querySelectorAll(blocks)].map(block =>
    palette.find(color => (block.getAttribute("style") ?? "").toLowerCase().includes(color.toLowerCase())) ?? null,
  );
}

async function detail(card: VelairCard, view: ShadowRoot, selector: string) {
  find<HTMLButtonElement>(view, selector).click();
  await settled(card);
  return words(find(view, ".overview-timeline-tap-detail"));
}

function setValue(input: HTMLInputElement | HTMLSelectElement, value: string, eventType = "change") {
  input.value = value;
  input.dispatchEvent(new Event(eventType, { bubbles: true }));
}

function button(parent: ParentNode, name: string) {
  const found = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(candidate => words(candidate) === name);
  expect(found, name).toBeDefined();
  return found!;
}

function boundaries(parent: ParentNode) {
  return [...parent.querySelectorAll<HTMLInputElement>(boundaryInput)];
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("Everyday climate timeline independent acceptance", () => {
  it("keeps label choices local and always describes an action without a setpoint", async () => {
    vi.setSystemTime(new Date(monday));
    const { hass, callService } = homeAssistant({ monday: [
      setpoint("00:00", 21, "heat"),
      setpoint("06:00", 24, "cool"),
      setpoint("12:00", 20),
      { start: "18:00", action: "turn_off" },
    ] });
    const untouched = await mountCard(hass);
    const edited = await mountCard(hass, { everyday_timeline_labels: "mode" });

    expect(graphicLabels(untouched.view)[0]).toMatch(/21\s*°C.*\bheat\b/i);
    expect(graphicLabels(untouched.view)[1]).toMatch(/24\s*°C.*\bcool\b/i);
    expect(graphicLabels(untouched.view)[2]).toMatch(/20\s*°C/);
    expect(graphicLabels(untouched.view)[2]).not.toMatch(/\bheat\b/i);
    expect(graphicLabels(untouched.view)[3]).toMatch(/off/i);
    expect(graphicLabels(edited.view)[0]).toMatch(/\bheat\b/i);
    expect(graphicLabels(edited.view)[1]).toMatch(/\bcool\b/i);
    expect(graphicLabels(edited.view).join(" ")).not.toMatch(/°C/);
    expect(graphicLabels(edited.view)[2]).not.toMatch(/\bheat\b/i);
    expect(graphicLabels(edited.view)[3]).toMatch(/off/i);

    edited.card.setConfig(configFor({ everyday_timeline_labels: "temperature" }));
    await settled(edited.card);
    expect(graphicLabels(edited.view)[0]).toMatch(/21\s*°C/);
    expect(graphicLabels(edited.view)[0]).not.toMatch(/\bheat\b/i);
    expect(graphicLabels(edited.view)[3]).toMatch(/off/i);
    expect(graphicLabels(untouched.view)[0]).toMatch(/21\s*°C.*\bheat\b/i);
    expect(callService).not.toHaveBeenCalled();
  });

  it("keeps selected detail complete and ordered for carried, range and implicit-mode blocks", async () => {
    vi.setSystemTime(new Date(monday));
    const { hass } = homeAssistant({
      sunday: [setpoint("22:00", 21, "heat")],
      monday: [range("06:00", 20, 24), setpoint("15:00", 23), { start: "19:00", action: "turn_off" }],
    });
    const { card, view } = await mountCard(hass, { everyday_timeline_labels: "mode" });
    expect(await detail(card, view, `${blocks}:nth-child(1)`))
      .toMatch(/0?0:00\s*[–-]\s*0?6:00.*set temperature.*\bheat\b.*21\s*°C.*(?:from|continu).*sun.*22:00/i);
    expect(await detail(card, view, `${blocks}:nth-child(2)`))
      .toMatch(/0?6:00\s*[–-]\s*15:00.*set temperature.*heat.*cool.*20\s*[–-]\s*24\s*°C/i);
    const implicit = await detail(card, view, `${blocks}:nth-child(3)`);
    expect(implicit).toMatch(/15:00\s*[–-]\s*19:00.*set temperature.*23\s*°C/i);
    expect(implicit).not.toMatch(/\bheat\b/i);
    const off = await detail(card, view, `${blocks}:nth-child(4)`);
    expect(off).toMatch(/19:00\s*[–-]\s*24:00.*off/i);
    expect(off).not.toMatch(/°C/);
  });

  it("keeps the complete temperature in the detail of a short Boost with a separate visual label", async () => {
    vi.setSystemTime(new Date(monday));
    const { hass } = homeAssistant({ monday: [setpoint("00:00", 21, "heat")] }, "°C", {
      override: { type: "boost", started_at: monday, until: "2026-12-07T14:15:00Z", temperature: 18.5, hvac_mode: "heat" },
    });
    const { card, view } = await mountCard(hass, { everyday_timeline_labels: "temperature" });
    const boost = find<HTMLButtonElement>(view, ".overview-timeline-boost");
    const target = find(boost, ".overview-timeline-boost-label > span");

    expect(words(target)).toMatch(/18\.5\s*°C/);
    expect(boost.getAttribute("aria-label")).toMatch(/18\.5\s*°C/);
    expect(await detail(card, view, ".overview-timeline-boost")).toMatch(/14:00–14:15.*Boost.*18\.5\s*°C/);
  });

  it.each([
    { unit: "°C", values: [18, 18.1, 22, 22.1, 19] },
    { unit: "°F", values: [64.4, 64.58, 71.6, 71.78, 66.2] },
  ] as const)("shares temperature bands between the schedule and Boost in $unit", async ({ unit, values }) => {
    vi.setSystemTime(new Date(monday));
    const [lowerEdge, overLower, upperEdge, overUpper, between] = values;
    const { hass } = homeAssistant({ monday: [
      setpoint("00:00", lowerEdge, "heat"), setpoint("03:00", overLower, "heat"),
      setpoint("06:00", upperEdge, "cool"), setpoint("09:00", overUpper, "cool"),
      range("12:00", between, upperEdge), range("15:00", lowerEdge, upperEdge),
      { start: "18:00", action: "turn_off" },
    ] }, unit, { override: { type: "boost", started_at: "2026-12-07T13:00:00Z", until: "2026-12-07T16:00:00Z", temperature: between } });
    const { card, view } = await mountCard(hass, { everyday_timeline_temperature_colors: colors });
    expect(appliedBases(view)).toEqual([palette[0], palette[1], palette[1], palette[2], palette[1], null, null]);
    const boost = find<HTMLElement>(view, ".overview-timeline-boost");
    expect(boost.getAttribute("aria-label")).toMatch(/boost/i);
    expect(boost.dataset.setpointColor).toBe(palette[1]);
    expect(boost.style.getPropertyValue("--everyday-timeline-color")).toBe(palette[1]);
    expect(boost.querySelector('ha-icon[icon="mdi:lightning-bolt"]')).not.toBeNull();
    expect(graphicLabels(view)[2]).toMatch(/cool/i);

    card.setConfig(configFor({ everyday_timeline_temperature_colors: { ...colors, enabled: false } }));
    await settled(card);
    expect(appliedBases(view)).toEqual(Array(7).fill(null));
    expect(boost.dataset.setpointColor).toBeUndefined();
    expect(boost.style.getPropertyValue("--everyday-timeline-color")).toBe("");
  });

  it.each([
    { target: { target_temp_low: 19, target_temp_high: 22 }, expected: palette[1] },
    { target: { target_temp_low: 18, target_temp_high: 22 }, expected: undefined },
  ])("colors a Boost range $target only when both targets belong to one band", async ({ target, expected }) => {
    vi.setSystemTime(new Date(monday));
    const { hass } = homeAssistant({ monday: [setpoint("00:00", 20, "heat")] }, "°C", {
      override: { type: "boost", started_at: monday, until: "2026-12-07T16:00:00Z", hvac_mode: "heat_cool", ...target },
    });
    const { view } = await mountCard(hass, { everyday_timeline_temperature_colors: colors });
    const boost = find<HTMLElement>(view, ".overview-timeline-boost");
    expect(boost.dataset.setpointColor).toBe(expected);
    expect(boost.querySelector('ha-icon[icon="mdi:lightning-bolt"]')).not.toBeNull();
  });

  it("uses normal styling for malformed persisted palettes and active Pause", async () => {
    vi.setSystemTime(new Date(monday));
    const { hass } = homeAssistant({ monday: [setpoint("00:00", 20, "heat")] }, "°C", {
      override: { type: "pause", started_at: "2026-12-07T13:00:00Z", until: "2026-12-07T16:00:00Z" },
    });
    const { card, view } = await mountCard(hass, {
      everyday_timeline_labels: "temperature",
      everyday_timeline_temperature_colors: { ...colors, ranges: [{ max: 18, color: palette[0] }, { max: 18, color: palette[1] }, { max: null, color: palette[2] }] },
    });
    // Both visible parts of the same block retain its color on either side of the pause.
    expect(appliedBases(view)).toEqual([null, null]);
    expect(graphicLabels(view)[0]).toMatch(/20\s*°C/);
    card.setConfig(configFor({ everyday_timeline_temperature_colors: colors, everyday_timeline_labels: "temperature" }));
    await settled(card);
    expect(appliedBases(view)).toEqual([palette[1], palette[1]]);
    const pause = find(view, ".overview-timeline-pause");
    expect(words(pause)).toMatch(/pause/i);
    expect(pause.getAttribute("style")).not.toMatch(/#[\da-f]{6}/i);
  });

  it("round-trips edits through Lovelace while hiding settings when the parent timeline is disabled", async () => {
    vi.setSystemTime(new Date(monday));
    const { hass, send, callService } = homeAssistant({ monday: [setpoint("00:00", 20, "heat")] });
    const otherConfig = configFor({ everyday_timeline_labels: "temperature" });
    const other = await mountCard(hass, otherConfig);
    const ui = await mountEditor(hass, configFor({ climate_show_timeline: false }));
    const chooseLabel = find<HTMLSelectElement>(ui.root, labelChoice);
    expect(chooseLabel.value).toBe("both");
    const chooseColors = find<HTMLSelectElement>(ui.root, colorMode);
    expect(chooseColors.value).toBe("preset");
    expect(ui.root.querySelector(colorInput)).toBeNull();

    setValue(chooseLabel, "mode");
    setValue(chooseColors, "temperature");
    await ui.editor.updateComplete;
    setValue(find<HTMLInputElement>(ui.root, colorInput), palette[1], "input");
    await ui.editor.updateComplete;
    const colorChoice = { enabled: true, unit: "°C", ranges: [{ max: null, color: palette[1] }] };
    expect(ui.saved.everyday_timeline_temperature_colors).toEqual(colorChoice);

    find<HTMLInputElement>(ui.root, timelineToggle).click();
    await ui.editor.updateComplete;
    expect(ui.root.querySelector(`${labelChoice}, ${colorMode}, ${colorInput}`)).toBeNull();
    expect(ui.saved).toMatchObject({
      everyday_show_timeline: false,
      everyday_timeline_labels: "mode",
      everyday_timeline_temperature_colors: colorChoice,
      climate_show_timeline: false,
    });
    const hidden = await mountCard(hass, ui.saved);
    expect(hidden.view.querySelector(".timeline")).toBeNull();

    ui.editor.remove();
    const reopened = await mountEditor(hass, ui.saved);
    expect(reopened.root.querySelector(labelChoice)).toBeNull();
    find<HTMLInputElement>(reopened.root, timelineToggle).click();
    await reopened.editor.updateComplete;
    expect(find<HTMLSelectElement>(reopened.root, labelChoice).value).toBe("mode");
    const chooseSavedColors = find<HTMLSelectElement>(reopened.root, colorMode);
    expect(chooseSavedColors.value).toBe("temperature");
    expect(find<HTMLInputElement>(reopened.root, colorInput).value).toBe(palette[1].toLowerCase());
    setValue(chooseSavedColors, "preset");
    await reopened.editor.updateComplete;
    expect(reopened.root.querySelector(colorInput)).toBeNull();
    expect(reopened.saved.everyday_timeline_temperature_colors).toEqual({ ...colorChoice, enabled: false });
    setValue(chooseSavedColors, "temperature");
    await reopened.editor.updateComplete;
    expect(reopened.saved.everyday_timeline_temperature_colors).toEqual(colorChoice);
    expect(find<HTMLInputElement>(reopened.root, colorInput).value).toBe(palette[1].toLowerCase());

    hidden.card.setConfig(reopened.saved);
    await settled(hidden.card);
    expect(graphicLabels(hidden.view)[0]).toMatch(/^heat$/i);
    expect(appliedBases(hidden.view)).toEqual([palette[1]]);
    expect(graphicLabels(other.view)[0]).toMatch(/^20\s*°C$/);
    expect(appliedBases(other.view)).toEqual([null]);
    expect(otherConfig.everyday_timeline_temperature_colors).toBeUndefined();
    expect(callService).not.toHaveBeenCalled();
    expect(send.mock.calls.every(([message]) => message.type.startsWith("velair/get"))).toBe(true);
  });

  it("treats each shared bound as one edit and supports validated split and confirmed merge", async () => {
    const { hass } = homeAssistant({});
    const ui = await mountEditor(hass, configFor({ everyday_timeline_temperature_colors: colors }));
    expect(boundaries(ui.root).map(input => input.value)).toEqual(["18", "22"]);
    expect(ui.root.querySelectorAll(colorInput)).toHaveLength(3);

    setValue(boundaries(ui.root)[0], "22");
    await ui.editor.updateComplete;
    expect(find(ui.root, '[role="alert"]')).toBeTruthy();
    expect(ui.changes).toHaveLength(0);
    setValue(boundaries(ui.root)[0], "23");
    await ui.editor.updateComplete;
    expect(ui.changes).toHaveLength(0);
    setValue(boundaries(ui.root)[0], "17");
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_timeline_temperature_colors?.ranges.map(({ max }) => max)).toEqual([17, 22, null]);
    expect(ui.root.querySelector('[role="alert"]')).toBeNull();

    find<HTMLButtonElement>(ui.root, addRange).click();
    await ui.editor.updateComplete;
    const draft = find(ui.root, rangeEdit);
    const splitAt = find<HTMLInputElement>(draft, 'input[name="everyday_timeline_new_limit"]');
    const newColor = find<HTMLInputElement>(draft, 'input[type="color"]');
    expect(ui.root.activeElement).toBe(splitAt);
    setValue(splitAt, "22", "input");
    await ui.editor.updateComplete;
    expect(button(draft, "Add range").disabled).toBe(true);
    const beforeSplit = ui.changes.length;
    setValue(splitAt, "20", "input");
    await ui.editor.updateComplete;
    const picked = "#532681";
    setValue(newColor, picked, "input");
    await ui.editor.updateComplete;
    expect(words(find(draft, '[role="status"]'))).toMatch(/20\s*°C.*22\s*°C/);
    expect(ui.changes).toHaveLength(beforeSplit);
    button(draft, "Add range").click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_timeline_temperature_colors?.ranges).toEqual([
      { max: 17, color: palette[0] }, { max: 20, color: palette[1] },
      { max: 22, color: picked }, { max: null, color: palette[2] },
    ]);

    const removeEdge = find<HTMLButtonElement>(ui.root, '[data-range-remove="0"]');
    removeEdge.click();
    await ui.editor.updateComplete;
    const merge = find(ui.root, rangeEdit);
    expect(words(find(merge, '[role="status"]'))).toMatch(/20\s*°C/);
    expect(ui.changes).toHaveLength(beforeSplit + 1);
    button(merge, "Cancel").click();
    await ui.editor.updateComplete;
    expect(ui.changes).toHaveLength(beforeSplit + 1);
    expect(ui.root.activeElement).toBe(removeEdge);

    removeEdge.click();
    await ui.editor.updateComplete;
    button(find(ui.root, rangeEdit), "Merge ranges").click();
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_timeline_temperature_colors?.ranges).toEqual([
      { max: 20, color: palette[1] }, { max: 22, color: picked }, { max: null, color: palette[2] },
    ]);
    expect(colors.ranges.map(({ max }) => max)).toEqual([18, 22, null]);
  });

  it("enforces range count limits and displays the saved boundaries in the current HA unit", async () => {
    const { hass } = homeAssistant({}, "°F");
    const ui = await mountEditor(hass, configFor({ everyday_timeline_temperature_colors: colors }));
    expect(boundaries(ui.root).map(input => input.value)).toEqual(["64.4", "71.6"]);
    expect(ui.changes).toHaveLength(0);
    setValue(boundaries(ui.root)[0], "68");
    await ui.editor.updateComplete;
    expect(ui.saved.everyday_timeline_temperature_colors).toMatchObject({ unit: "°C", ranges: [
      { max: 20 }, { max: 22 }, { max: null },
    ] });

    const full = await mountEditor(hass, configFor({ everyday_timeline_temperature_colors: {
      ...colors, ranges: [...Array.from({ length: 11 }, (_, i) => ({ max: 15 + i, color: palette[1] })), { max: null, color: palette[1] }],
    } }));
    expect(boundaries(full.root)).toHaveLength(11);
    expect(full.root.querySelectorAll(colorInput)).toHaveLength(12);
    expect(find<HTMLButtonElement>(full.root, addRange).disabled).toBe(true);

    const minimal = await mountEditor(hass, configFor({ everyday_timeline_temperature_colors: {
      ...colors, ranges: [{ max: null, color: palette[2] }],
    } }));
    expect(boundaries(minimal.root)).toHaveLength(0);
    expect(find<HTMLButtonElement>(minimal.root, "[data-range-remove]").disabled).toBe(true);
  });
});
