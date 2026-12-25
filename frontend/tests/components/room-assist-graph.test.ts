// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../src/velair/i18n";
import "../../src/velair/components/room-assist-graph-element";
import { VelairRoomAssistGraph } from "../../src/velair/components/room-assist-graph-element";
import { layoutRoomAssistChips, layoutRoomAssistExampleChips, roomAssistRailLabelPlacement } from "../../src/velair/domain/room-assist-graph";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { RoomSensorAssistStatus, RoomAssistPreviewFrame } from "../../src/velair/types";
function runtime(overrides: Partial<RoomSensorAssistStatus> = {}): RoomSensorAssistStatus {
  return {
    enabled: true, configured: true, status: "assisting", start: "17:00", hvac_mode: "heat",
    room_temperature: 20.2, target_temperature: 21, climate_temperature: 20.5, applied_temperature: 21.5,
    target_temp_step: .5, deadband_low: 20.5, deadband_high: 21.5,
    control_intent: { active: true, valid: true, demand: true, direction: "heat", source: "normal", thresholds: { heat: { target: 21, start_temperature: 20.5, stop_temperature: 21 } } },
    braking: { configured_level: "high", effective_level: "high", active: false, stop_temperature: 21, resume_temperature: 20.5, setpoint_bound: 20, reason: null },
    ...overrides,
  } as RoomSensorAssistStatus;
}
async function graph(status = runtime(), unit = "°C") {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const element = document.createElement("velair-room-assist-graph") as VelairRoomAssistGraph;
  element.entityId = "climate.test";
  element.host = {
    _t: (key: Parameters<typeof translate>[1], params?: Record<string, string>) => translate("en", key, params),
    _formatTemperature: (value: number) => `${value} ${unit}`,
    _temperatureUnit: () => unit,
    _formatScheduleTime: (value: string) => value,
    _formatDateTime: (value: string) => value,
    _modeLabel: (value: string) => value,
  } as unknown as VelairViewHost;
  element.settings = { room_sensor_assist_deadband: .5 } as never;
  element.status = status;
  document.body.append(element);
  await element.updateComplete;
  return element;
}
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); });
describe("Room Assist display geometry", () => {
  it("keeps perpendicular stems through actual points while clamping edge chips", () => {
    const { chips } = layoutRoomAssistChips([
      { id: "left", x: 16, width: 130, height: 28 },
      { id: "right", x: 300, width: 120, height: 28 },
    ], 320);
    expect(chips[0].left).toBe(4);
    expect(chips[0].x).toBe(16);
    expect(chips[1].left).toBe(196);
    for (const chip of chips) expect(chip.x).toBeGreaterThan(chip.left);
  });
  it("separates coincident labels into lanes without moving their temperature", () => {
    const { chips } = layoutRoomAssistChips(["room", "target", "equipment"].map((id) => ({ id, x: 120, width: 100, height: 28 })), 320);
    expect(chips.map((chip) => chip.lane)).toEqual([0, 1, 2]);
    expect(chips.map((chip) => chip.x)).toEqual([120, 120, 120]);
  });
  it("uses actual segment length for every line label", () => {
    expect(roomAssistRailLabelPlacement(10, 300, 120)).toEqual({ center: 155, inline: true });
    expect(roomAssistRailLabelPlacement(300, 260, 120)).toEqual({ center: 280, inline: false });
  });
});
describe("Room Assist graph", () => {
  const dataRows = (element: VelairRoomAssistGraph, group: string) => [...element.shadowRoot!.querySelectorAll(`[data-group="${group}"] dt`)].map(label => ({ label: label.textContent!.trim(), value: label.nextElementSibling!.textContent!.trim() }));
  it("fits the initial canvas before ResizeObserver delivers its first measurement", async () => {
    const bounds = vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function(this: Element) {
      return this.classList.contains("canvas") ? 306 : 0;
    });
    const observe = vi.fn();
    vi.stubGlobal("ResizeObserver", class { observe = observe; disconnect = vi.fn(); });
    try {
      const element = await graph();
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector(".canvas > svg")!.getAttribute("viewBox")!.split(" ")[2]).toBe("306");
      expect(observe).toHaveBeenCalled();
    } finally { bounds.mockRestore(); }
  });
  it("preserves illustrative threshold digits while retaining the live formatter", async () => {
    const element = await graph(runtime({ room_temperature:19.95 }));
    const liveFormatter = vi.fn(() => "20 °C");
    element.host = { ...element.host!, _formatTemperature:liveFormatter };
    await element.updateComplete;
    expect(liveFormatter).toHaveBeenCalled();
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("20 °C");
    liveFormatter.mockClear();
    element.example = {
      context:{entity_id:"climate.test",hvac_mode:"heat",available_modes:["heat"],temperature_unit:"°C",minimum:5,maximum:35,step:.5,reference:null,temperature:20,climate_temperature:20,illustrative_temperature:false,illustrative_climate:false},
      frame:{index:0,stage:"request",direction:"heat",demand:true,phase:"towards_upper",room_temperature:19.95,climate_temperature:20,target_temperature:20,applied_temperature:21,thresholds:{target:20,start_temperature:19.7,stop_temperature:20}},
    };
    await element.updateComplete;
    expect(liveFormatter).not.toHaveBeenCalled();
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("19.95 °C");
    element.example = { ...element.example, frame:{ ...element.example.frame,room_temperature:20,demand:false,phase:"towards_lower",stage:"withdrawal" } };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("20 °C");
  });
  it("does not claim the pending request already respects the target limit before confirmation", async () => {
    const targetLimit: NonNullable<RoomSensorAssistStatus["target_limit"]> = {
      enabled: true, applicable: true, active: false, reason: "awaiting_delivery", direction: "heat",
      boundary: 21, requested_target: null, applied_target: null, absorbed_extra: null,
    };
    const element = await graph(runtime({ target_limit: targetLimit,
      control_intent: { active: true, valid: false, demand: null, direction: "heat" },
    }));
    expect(dataRows(element, "target-limit")).toContainEqual({ label: "Target limit state", value: "Unavailable" });
    element.status = runtime({ target_limit: { ...targetLimit, reason: "within_limit" } });
    await element.updateComplete;
    expect(dataRows(element, "target-limit")).toContainEqual({ label: "Target limit state", value: "Enabled; request already respects the boundary" });
  });
  it("shows the final target limit instead of claiming the discarded braking setpoint", async () => {
    const element = await graph(runtime({
      applied_temperature: 21, calculated_temperature: 22, requested_temperature: 20,
      control_intent:{active:true,valid:true,demand:false,direction:"heat",source:"normal"},
      scheduled_target_guard: "heating_ceiling",
      braking: { configured_level: "high", effective_level: "high", active: true, stop_temperature: 21, resume_temperature: 20.5, setpoint_bound: 20, reason: null },
      minimum_margin: { configured: 0, active: false, limited_by: null, request: 2, withdrawal: 0, withdrawal_inherited: false, selected: "withdrawal" },
      target_limit: { enabled: true, applicable: true, active: true, reason: null, direction: "heat", boundary: 21,
        requested_target: { temperature: 20 }, applied_target: { temperature: 21 }, absorbed_extra: 0 },
    }));
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"]')!.textContent).toContain("21 °C");
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"]')!.textContent).not.toContain("braked");
    expect(dataRows(element, "target-limit")).toContainEqual({ label: "Request before target limit", value: "20 °C" });
    expect(dataRows(element, "target-limit")).toContainEqual({ label: "Final request after target limit", value: "21 °C" });
    expect(dataRows(element, "limits").some(row => row.label === "Braking setpoint bound")).toBe(false);
    expect(element.shadowRoot!.querySelector('[data-group="limits"]')!.textContent).toContain("A later adjustment also affects");
    expect(dataRows(element, "control")).toContainEqual({ label: "Minimum withdrawal margin", value: "0 °C" });
    expect(dataRows(element, "control")).toContainEqual({ label: "Selected margin", value: "Withdrawal" });
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("scheduled-target limit adjusted the final setpoint");
  });
  it("explains a limited minimum margin from confirmed backend evidence", async () => {
    const element = await graph(runtime({ minimum_margin: { configured: 10, active: true, limited_by: "step" } }));
    expect(dataRows(element, "control")).toContainEqual({ label: "Minimum request margin", value: "10 °C" });
    expect(dataRows(element, "control")).toContainEqual({ label: "Control margin state", value: "Limited by equipment step" });
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("does not confirm physical equipment activity");
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("Equipment steps or limits constrain the requested control margin.");
  });
  it("does not present a configured margin as applied during neutral holding or unconfirmed delivery", async () => {
    const element = await graph(runtime({ status: "holding", minimum_margin: { configured: 10, active: false, limited_by: null } }));
    expect(dataRows(element, "control")).toContainEqual({ label: "Control margin state", value: "Not applied during neutral holding or while Room Assist is inactive." });
    element.status = runtime({ minimum_margin: { configured: 10, active: true, limited_by: null }, control_intent: { valid: false, active: true, demand: null, direction: null } });
    await element.updateComplete;
    expect(dataRows(element, "control")).toContainEqual({ label: "Control margin state", value: "Unavailable" });
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("minimum control margin strengthens");
  });
  it("groups equivalent setpoint stages once without repeating graph readings", async () => {
    const element = await graph(runtime({ calculated_temperature: 24, requested_temperature: 24, applied_temperature: 24 }));
    expect(dataRows(element, "command")).toEqual([{ label: "Calculated · Requested · Applied", value: "24 °C" }, { label: "Equipment step", value: "0.5 °C" }]);
    expect(element.shadowRoot!.querySelector('.data [data-group="readings"]')).toBeNull();
    expect(element.shadowRoot!.querySelector('.data')!.textContent).not.toContain("Room20.2 °C");
  });
  it("keeps changed setpoint stages and step evidence separate", async () => {
    const element = await graph(runtime({ calculated_temperature: 22, requested_temperature: 21.5, pre_step_temperature: 21.5, applied_temperature: 21 }));
    expect(dataRows(element, "command")).toEqual([
      { label: "Calculated", value: "22 °C" }, { label: "Requested · Before step alignment", value: "21.5 °C" },
      { label: "Applied", value: "21 °C" }, { label: "Equipment step", value: "0.5 °C" },
    ]);
  });
  it("does not merge genuinely different stages just because formatting rounds them equally", async () => {
    const element = await graph(runtime({ calculated_temperature: 24.01, requested_temperature: 24.02, applied_temperature: 24.5 }));
    element.host = { ...element.host!, _formatTemperature: (value: number) => `${value.toFixed(1)} °C` };
    await element.updateComplete;
    expect(dataRows(element, "command").slice(0, 2)).toEqual([{ label: "Calculated", value: "24.0 °C" }, { label: "Requested", value: "24.0 °C" }]);
  });
  it("coalesces equal requested and applied ranges while preserving scalar reference evidence", async () => {
    const state = runtime({ target_temperature: null, target_temp_low: 20, target_temp_high: 24, requested_target_temp_low: 21, requested_target_temp_high: 25, applied_target_temp_low: 21, applied_target_temp_high: 25, target_boundary: "high" });
    state.reference_setpoint = { boundary: "high", calculated_temperature: 25.5, requested_temperature: 25, applied_temperature: 25, pre_step_temperature: null, scheduled_target_guard: "heating_ceiling", target_temp_step: .5 };
    const element = await graph(state);
    const rows = dataRows(element, "command");
    expect(rows.filter(row => row.value === "21–25 °C")).toEqual([{ label: "Requested range · Applied range", value: "21–25 °C" }]);
    expect(rows).toContainEqual({ label: "Calculated", value: "25.5 °C" });
    expect(rows).toContainEqual({ label: "Requested · Applied", value: "25 °C" });
    expect(element.shadowRoot!.querySelector('.data-reference')!.textContent).toBe("Upper reference setpoint");
  });
  it.each(["ready", "assisting"] as const)("only shows the reported setpoint when the current command is unconfirmed (%s)", async (status) => {
    const element = await graph(runtime({ status, calculated_temperature: 26, requested_temperature: 27, applied_temperature: 27, climate_target_temperature: 19, control_intent: { valid: false, active: true, demand: null, direction: null } }));
    expect(dataRows(element, "command")).toEqual([{ label: "Reported setpoint", value: "19 °C" }, { label: "Equipment step", value: "0.5 °C" }]);
    expect(dataRows(element, "control").some(row => row.label === "Stops" || row.label === "Resumes")).toBe(false);
  });
  it("keeps one copy of equivalent control boundaries and a concise braking state", async () => {
    const state = runtime({ hysteresis_phase: "towards_upper", hysteresis_target: 21.5 });
    state.braking = { ...state.braking!, configured_level: "default", effective_level: "default" };
    state.control_intent!.thresholds!.heat!.stop_temperature = 21.5;
    const element = await graph(state);
    const rows = dataRows(element, "control");
    expect(rows.filter(row => row.value === "21.5 °C")).toEqual([{ label: "Stops", value: "21.5 °C" }]);
    expect(rows.filter(row => row.value === "20.5 °C")).toEqual([{ label: "Resumes", value: "20.5 °C" }]);
    expect(rows).toContainEqual({ label: "Braking", value: "Default" });
    expect(rows.some(row => row.label === "Next threshold" || row.label === "Effective braking")).toBe(false);
  });
  it("preserves distinct nominal boundaries and a pending configured margin", async () => {
    const element = await graph(runtime({ deadband_low: 20, deadband_high: 22, hysteresis_phase: "towards_upper", hysteresis_target: 22 }));
    const rows = dataRows(element, "control");
    expect(rows).toContainEqual({ label: "Cycle boundary", value: "22 °C" });
    expect(rows).toContainEqual({ label: "Lower control boundary", value: "20 °C" });
    expect(rows.filter(row => row.value === "22 °C")).toHaveLength(1);
    expect(rows).toContainEqual({ label: "Configured margin", value: "0.5 °C" });
  });
  it("groups preparation evidence without adding a duplicate badge or hiding a zero extra", async () => {
    const state = runtime({ applied_temperature: 23.5 });
    state.preconditioning_offset = { direction: "heat", requested: 2, applied: 2, base_target: { temperature: 21.5 }, limited_by: null };
    const element = await graph(state);
    expect(dataRows(element, "preparation")).toEqual([{ label: "Before preparation extra", value: "21.5 °C" }, { label: "Requested · applied", value: "+2 °C" }]);
    element.status = { ...state, applied_temperature: 21.5, preconditioning_offset: { ...state.preconditioning_offset, requested: .3, applied: 0, limited_by: "step" } };
    await element.updateComplete;
    expect(dataRows(element, "preparation")).toEqual([{ label: "Requested", value: "+0.3 °C" }, { label: "Applied", value: "0 °C" }]);
    expect(element.shadowRoot!.querySelector('.data .preconditioning-offset-badge')).toBeNull();
    element.status = { ...state, limited_by: "maximum", limit_temperature: null, preconditioning_offset: { ...state.preconditioning_offset, limited_by: "maximum" } };
    await element.updateComplete;
    expect(dataRows(element, "limits")).toContainEqual({ label: "Preparation limit", value: "Limited by the device maximum." });
  });
  it("uses the dated block timestamp instead of repeating its clock time", async () => {
    const element = await graph(runtime({ room_temperature_entity_id: "sensor.room_reference", start: "17:00", active_from: "2026-11-22T17:00:00+01:00" }));
    expect(dataRows(element, "origin")).toEqual([{ label: "Room temperature sensor", value: "sensor.room_reference" }, { label: "Active since", value: "2026-11-22T17:00:00+01:00" }]);
    element.status = runtime({ start: "17:00" });
    await element.updateComplete;
    expect(dataRows(element, "origin")).toEqual([{ label: "Scheduled block", value: "17:00" }]);
  });
  it("opens one inline detail at a time and closes it with Escape or the same button", async () => {
    const element = await graph();
    const root = element.shadowRoot!;
    const button = root.querySelector<HTMLButtonElement>('[data-detail-toggle="explanation"]')!;
    const data = root.querySelector<HTMLButtonElement>('[data-detail-toggle="data"]')!;
    const panel = root.querySelector<HTMLElement>(".detail-panel")!;
    const explanation = root.querySelector<HTMLElement>(`#${button.getAttribute("aria-controls")}`)!;
    expect(root.querySelector(".why")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
    button.click();
    await element.updateComplete;
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(explanation.hidden).toBe(false);
    expect(explanation.textContent).toContain("equipment reads warmer than the room sensor");
    expect(explanation.textContent).not.toMatch(/\d|What is happening|What affects this request/);
    data.click();
    await element.updateComplete;
    expect(explanation.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(data.getAttribute("aria-expanded")).toBe("true");
    data.click();
    await element.updateComplete;
    expect(panel.hidden).toBe(true);
    button.click();
    await element.updateComplete;
    explanation.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await element.updateComplete;
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
    expect(root.activeElement).toBe(button);
  });
  it("refreshes open explanations on runtime updates and closes them on entity changes", async () => {
    const element = await graph();
    element.shadowRoot!.querySelector<HTMLButtonElement>('[data-detail-toggle="explanation"]')!.click();
    const state = runtime({ hvac_mode: "cool" });
    state.control_intent = { active: true, valid: true, demand: false, direction: "cool", source: "normal", thresholds: { cool: { target: 24, start_temperature: 24.5, stop_temperature: 23.5 } } };
    state.braking = undefined;
    element.status = state;
    await element.updateComplete;
    const root = element.shadowRoot!;
    expect(root.querySelector('[data-detail-toggle="explanation"]')?.getAttribute("aria-expanded")).toBe("true");
    expect(root.querySelector(".human-explanation")?.textContent).toContain("reach the restart boundary");
    expect(root.querySelector(".human-explanation")?.textContent).not.toContain("asking for heating");
    element.entityId = "climate.other";
    await element.updateComplete;
    await element.updateComplete;
    expect(root.querySelector<HTMLElement>(".detail-panel")!.hidden).toBe(true);
  });
  it("does not invent demand or sensor readings in the longer explanation", async () => {
    const element = await graph(runtime({ room_temperature: null, control_intent: { active: true, valid: false, direction: null, demand: null } }));
    const help = element.shadowRoot!.querySelector(".human-explanation")!;
    expect(help.textContent).toContain("have not produced a confirmed Room Assist request");
    expect(help.textContent).not.toContain("Your room sensor reads");
    expect(help.textContent).not.toContain("asking for heating");
  });
  it("explains preparation and step rounding without claiming a physical limit or an ordinary cycle", async () => {
    const state = runtime();
    state.control_intent!.source = "preconditioning";
    state.preconditioning_offset = { direction: "heat", requested: .3, applied: 0, base_target: { temperature: 21.5 }, limited_by: "step" };
    const element = await graph(state);
    const help = element.shadowRoot!.querySelector(".human-explanation")!.textContent;
    expect(help).toContain("upcoming schedule block");
    expect(help).toContain("setpoint step is affecting");
    expect(help).not.toContain("allowed temperature range is restricting");
    expect(help).not.toContain("High braking withdraws");
  });
  it("only describes an applied braking guard when committed evidence confirms it", async () => {
    const state = runtime({ calculated_temperature: 21, applied_temperature: 20, scheduled_target_guard: "heating_ceiling" });
    state.braking!.active = true;
    state.control_intent!.demand = false;
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".human-explanation")?.textContent).toContain("Braking has adjusted");
    element.status = { ...state, limited_by: "minimum", limit_temperature: 20.5 };
    await element.updateComplete;
    const help = element.shadowRoot!.querySelector(".human-explanation")!.textContent;
    expect(help).not.toContain("Braking has adjusted");
    expect(help).toContain("allowed temperature range is restricting");
  });
  it.each(["heat", "cool"].flatMap(mode => [0.1, 0.2, 0.3].map(gap => ({ mode, gap }))))(
    "keeps a short $mode braking arrow inside its positive $gap degree segment",
    async ({ mode, gap }) => {
      const heating = mode === "heat";
      const target = heating ? 21 : 24;
      const direction = heating ? 1 : -1;
      const state = runtime({
        hvac_mode: mode,
        room_temperature: target - direction * gap,
        target_temperature: target,
        climate_temperature: heating ? 35 : 10,
        applied_temperature: heating ? 35.5 : 9.5,
        deadband_low: target - 0.5,
        deadband_high: target + 0.5,
        control_intent: {
          active: true, valid: true, demand: true, direction: heating ? "heat" : "cool", source: "normal",
          thresholds: { [mode]: { target, start_temperature: target - direction * 0.5, stop_temperature: target } },
        },
        braking: {
          configured_level: "high", effective_level: "high", active: false,
          stop_temperature: target, resume_temperature: target - direction * 0.5,
          setpoint_bound: target - direction, reason: null,
        },
      });
      const element = await graph(state);
      Object.assign(element, { width: 200 });
      await element.updateComplete;
      const root = element.shadowRoot!;
      const shaft = root.querySelector('[data-demand="true"]')!;
      const start = Number(shaft.getAttribute("x1"));
      const end = Number(shaft.getAttribute("x2"));
      const stops = [...root.querySelectorAll("[data-brake-stop]")];
      expect(stops).toHaveLength(2);
      const stop = stops.reduce((sum, mark) => sum + Number(mark.getAttribute("x1")), 0) / stops.length;
      expect(Math.abs(stop - start)).toBeLessThan(5);
      expect((end - start) * direction).toBeGreaterThan(0);
      expect((stop - end) * direction).toBeGreaterThan(0);
    },
  );

  it("uses solid demand and retains the entire nominal margin beyond the braking stop", async () => {
    const element = await graph();
    const root = element.shadowRoot!;
    expect(root.querySelector('[data-demand="true"]')?.getAttribute("stroke-dasharray")).toBeNull();
    expect(root.querySelectorAll("[data-brake-stop]")).toHaveLength(2);
    const strip = root.querySelector("[data-room-assist-margin] rect")!;
    expect(strip.getAttribute("height")).toBe("8");
    expect(root.textContent).toContain("Control band");
    expect(root.querySelectorAll(".rail-label")).toHaveLength(1);
    expect(root.querySelector<HTMLElement>(".detail-panel")!.hidden).toBe(true);
  });
  it("points dashed waiting toward the committed resume threshold without inventing sensor movement", async () => {
    const state = runtime();
    state.control_intent!.demand = false;
    const element = await graph(state);
    const root = element.shadowRoot!;
    expect(root.querySelector('[data-demand="false"]')?.getAttribute("stroke-dasharray")).toBe("3 4");
    expect(root.querySelector(".rail-label.control")?.textContent).toContain("Resumes · 20.5 °C");
    expect(root.querySelector(".rail-label.control")?.textContent).not.toContain("No demand");
    expect(root.querySelector(".chip")?.textContent).not.toMatch(/[↑↓]/);
  });
  it.each([false, true])("does not infer demand from assisting status or a cold room when demand is unknown (valid=%s)", async (valid) => {
    const element = await graph(runtime({ control_intent: { active: true, valid, direction: null, demand: null } }));
    expect(element.shadowRoot!.querySelector("[data-demand]")).toBeNull();
    expect(element.shadowRoot!.querySelector(".status")?.textContent).toContain("Waiting for confirmed");
  });
  it("adds continuous measurements only in Detailed mode", async () => {
    const element = await graph();
    (element.shadowRoot!.querySelectorAll(".modes button")[1] as HTMLButtonElement).click();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-label-rail="gap"] line')?.getAttribute("stroke-dasharray")).toBeNull();
    expect(element.shadowRoot!.querySelector('[data-label-rail="total"] line')?.getAttribute("stroke-dasharray")).toBeNull();
  });
  it("explains the real configured preparation arrival margin, including effective zero extra", async () => {
    const state = runtime();
    state.control_intent = { active: true, valid: true, demand: true, direction: "heat", source: "preconditioning", thresholds: { heat: { target: 21, start_temperature: 20.7, stop_temperature: 20.7 } } };
    state.preconditioning_offset = { direction: "heat", requested: 2, applied: 0, base_target: { temperature: 21.5 }, limited_by: "maximum" };
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".status")?.textContent).toContain("Extra 0 °C");
    expect(element.shadowRoot!.querySelector(".rail-label .inline-help-tooltip")?.textContent).toContain("20.7 °C");
    expect(element.shadowRoot!.querySelector("[data-brake-stop]")).toBeNull();
    expect(element.shadowRoot!.querySelector(".human-explanation")?.textContent).toContain("upcoming schedule block");
  });
  it("does not claim a braking guard effect merely because braking is active", async () => {
    const state = runtime({ calculated_temperature: 20.5, applied_temperature: 20.5 });
    state.braking!.active = true;
    state.braking!.setpoint_bound = 20.5;
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')).toBeNull();
    expect(element.shadowRoot!.textContent).toContain("already respects");
  });
  it("annotates an actual braking guard intervention but not a physical clamp", async () => {
    const state = runtime({ calculated_temperature: 21, applied_temperature: 20, scheduled_target_guard: "heating_ceiling" });
    state.braking!.active = true;
    state.control_intent!.demand=false;
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')?.textContent).toContain("braking");
    element.status = { ...state, limited_by: "minimum" };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')).toBeNull();
  });
  it.each(["heat","cool"] as const)("shows the default %s protection in accepted and explicitly computed views without calling it braking",async(direction)=>{
    const target=direction === "heat"?20:24,calculated=direction === "heat"?23:21;
    const state=runtime({hvac_mode:direction,target_temperature:target,applied_temperature:target,calculated_temperature:calculated,requested_temperature:target,
      scheduled_target_guard:direction === "heat"?"heating_ceiling":"cooling_floor",
      control_intent:{active:true,valid:true,demand:false,direction,source:"normal",thresholds:{[direction]:{target,start_temperature:target,stop_temperature:target}}},
      braking:{configured_level:"default",effective_level:"default",active:false,reason:null,setpoint_bound:null,stop_temperature:target,resume_temperature:target}});
    const element=await graph(state),root=element.shadowRoot!;
    expect(root.querySelector('[data-measure="setpoint"] small')!.textContent).toContain("Protection");
    const help=root.querySelector('[data-measure="setpoint"]')!.parentElement!.querySelector(".inline-help-tooltip")!.textContent;
    expect(help).toContain(`calculated Setpoint ${calculated} °C at Target ${target} °C`);
    expect(help).toContain(`Final Setpoint: ${target} °C`);expect(help).not.toContain("braking limits");
    element.status={...state,control_intent:{...state.control_intent!,valid:false}};await element.updateComplete;
    expect(root.querySelector('[data-measure="setpoint"] small')).toBeNull();
    element.example={context:{entity_id:"climate.test",hvac_mode:direction,available_modes:[direction],temperature_unit:"°C",minimum:5,maximum:35,step:.5,reference:null,temperature:target,climate_temperature:target,illustrative_temperature:false,illustrative_climate:false},
      frame:{index:0,stage:"withdrawal",phase:direction === "heat"?"towards_lower":"towards_upper",direction,demand:false,room_temperature:target,climate_temperature:target,target_temperature:target,calculated_temperature:calculated,requested_temperature:target,applied_temperature:target,scheduled_target_guard:state.scheduled_target_guard,braking:state.braking,thresholds:{target,start_temperature:target,stop_temperature:target}}};
    await element.updateComplete;
    expect(root.querySelector('[data-measure="setpoint"] small')!.textContent).toContain("Protection");
    expect(root.querySelector("[data-preview-data]")!.textContent).toContain(`Final Setpoint: ${target} °C`);
    expect(element.example.frame).not.toHaveProperty("control_intent");
  });
  it.each(["default","high"] as const)("names the real Spanish %s boundary without calling a braking bound the target",async(level)=>{
    const boundary=level === "default"?20:19;
    const element=await graph(runtime({hvac_mode:"heat",target_temperature:20,calculated_temperature:23,requested_temperature:boundary,applied_temperature:boundary,
      scheduled_target_guard:"heating_ceiling",control_intent:{active:true,valid:true,demand:false,direction:"heat",source:"normal",thresholds:{heat:{target:20,start_temperature:20,stop_temperature:20}}},
      braking:{configured_level:level,effective_level:level,active:level === "high",reason:null,setpoint_bound:level === "high"?19:null,stop_temperature:20,resume_temperature:20}}));
    element.host={...element.host!,_t:(key,params)=>translate("es",key,params)};await element.updateComplete;
    const help=element.shadowRoot!.querySelector('[data-measure="setpoint"]')!.parentElement!.querySelector(".inline-help-tooltip")!.textContent!;
    expect(help).toContain(`en ${translate("es",level === "default"?"raGraphTarget":"raGraphGuard")} ${boundary} °C`);
    expect(help).toContain("Consigna calculada 23 °C");expect(help).not.toContain("at Target");
    if(level === "high")expect(help).not.toContain(`${translate("es","raGraphTarget")} 19 °C`);
  });
  it.each((["heat","cool"] as const).flatMap(direction=>(["low","high"] as const).map(reference=>({direction,reference}))))("uses the protected $reference reference for a default $direction range",async({direction,reference})=>{
    const target=direction === "heat"?20:24,low=reference === "low"?target:target-4,high=low+4;
    const element=await graph(runtime({hvac_mode:direction,target_temperature:null,target_temp_low:low,target_temp_high:high,target_boundary:reference,
      applied_temperature:null,applied_target_temp_low:low,applied_target_temp_high:high,
      control_intent:{active:true,valid:true,demand:false,direction,source:"normal",thresholds:{[direction]:{target,start_temperature:target,stop_temperature:target}}},
      braking:{configured_level:"default",effective_level:"default",active:false,reason:null,setpoint_bound:null,stop_temperature:target,resume_temperature:target},
      reference_setpoint:{boundary:reference,calculated_temperature:direction === "heat"?target+3:target-3,requested_temperature:target,applied_temperature:target,scheduled_target_guard:direction === "heat"?"heating_ceiling":"cooling_floor",pre_step_temperature:null,target_temp_step:.5}}));
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')!.textContent).toContain("Protection");
    expect(element.shadowRoot!.querySelector(".data")!.textContent).toContain(`Final Setpoint: ${low}–${high} °C`);
    expect(element.shadowRoot!.querySelector(".data")!.textContent).toContain(reference === "low" ? "Lower reference setpoint:" : "Upper reference setpoint:");
  });
  it("draws native range brackets and only the outer margin sections", async () => {
    const element = await graph(runtime({ target_temperature: null, target_temp_low: 20, target_temp_high: 24, applied_temperature: null, applied_target_temp_low: 20, applied_target_temp_high: 24, deadband_low: 19.5, deadband_high: 24.5, room_temperature: 22, control_intent: { active: true, valid: true, demand: false, direction: null, source: "normal", thresholds: {} } }));
    const root = element.shadowRoot!;
    expect(root.querySelectorAll("[data-room-assist-margin]")).toHaveLength(2);
    expect(root.textContent).toContain("Outer margin");
    expect(root.querySelector("[data-chip-stem=setpoint]")?.getAttribute("x1")).toBe(root.querySelector("[data-chip-stem=setpoint]")?.getAttribute("x2"));
  });
  it("keeps the host unit and releases observer/frame on disconnect", async () => {
    const element = await graph(runtime({ room_temperature: 70 }), "°F");
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')?.textContent).toContain("70 °F");
    element.remove();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });
  it.each([
    ["heat", 21.1, 21],
    ["cool", 23.9, 24],
    ["heat", 21, 21],
  ] as const)("does not reverse a %s demand arrow when live readings cross its committed stop", async (direction, room, target) => {
    const state = runtime({ room_temperature: room, hvac_mode: direction });
    state.control_intent = { active: true, valid: true, demand: true, direction, source: "normal", thresholds: { [direction]: { target, start_temperature: target - .5, stop_temperature: target } } };
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector("[data-demand]")).toBeNull();
    expect(element.shadowRoot!.querySelector("[data-control-threshold]")).not.toBeNull();
    expect(element.shadowRoot!.querySelector(".status")?.textContent).toContain(direction === "heat" ? "Heating requested" : "Cooling requested");
  });
  it("does not call a physically masked braking intervention an already compliant correction", async () => {
    const state = runtime({ calculated_temperature: 21, applied_temperature: 20.5, scheduled_target_guard: "heating_ceiling", limited_by: "minimum", limit_temperature: 20.5 });
    state.braking!.active = true;
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".data")?.textContent).not.toContain("already respects");
    expect(element.shadowRoot!.querySelector(".data")?.textContent).not.toContain("bound changed");
  });
  it("shows reported equipment setpoint instead of stale correction while control is not accepted", async () => {
    const element = await graph(runtime({ status: "ready", applied_temperature: 27, climate_target_temperature: 19, control_intent: { active: true, valid: false, demand: null, direction: null } }));
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"]')?.textContent).toContain("19 °C");
    expect(element.shadowRoot!.querySelector(".data")?.textContent).not.toContain("Braking ready");
  });
  it("expands chips with the shared help interaction and closes on Escape", async () => {
    const element = await graph();
    const chip = element.shadowRoot!.querySelector<HTMLButtonElement>(".chip")!;
    chip.click();
    expect(chip.getAttribute("aria-expanded")).toBe("true");
    chip.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  });
  it("uses the selected range boundary for the detailed gap inside the full range", async () => {
    const element = await graph(runtime({ target_temperature: null, target_temp_low: 20, target_temp_high: 24, target_boundary: "low", room_temperature: 22 }));
    (element.shadowRoot!.querySelectorAll(".modes button")[1] as HTMLButtonElement).click();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-label-rail="gap"]')).not.toBeNull();
    expect(element.shadowRoot!.textContent).toContain("2 °C above target");
  });
  it.each([
    ["heat", "low", 21, 20, 20],
    ["heat", "high", 25, 24, 24],
    ["cool", "low", 19, 20, 20],
    ["cool", "high", 23, 24, 24],
  ] as const)("uses committed scalar guard evidence for %s with %s range reference", async (mode, boundary, calculated, requested, applied) => {
    const state = runtime({ hvac_mode: mode, target_temperature: null, target_temp_low: 20, target_temp_high: 24, target_boundary: boundary, applied_temperature: null, applied_target_temp_low: 20, applied_target_temp_high: 24 });
    state.braking!.active = true;
    state.braking!.setpoint_bound = requested;
    state.control_intent={active:true,valid:true,demand:false,direction:mode,source:"normal"};
    state.reference_setpoint = { boundary, calculated_temperature: calculated, requested_temperature: requested, applied_temperature: applied, scheduled_target_guard: mode === "heat" ? "heating_ceiling" : "cooling_floor", pre_step_temperature: null, target_temp_step: .5 };
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')?.textContent).toContain("braking");
    expect(element.shadowRoot!.querySelector(".data")?.textContent).toContain(`${calculated} °C`);
    element.status = { ...state, applied_target_temp_low:20.5,applied_target_temp_high:24.5,reference_setpoint: { ...state.reference_setpoint, applied_temperature: requested + .5 } };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"] small')).toBeNull();
    expect(element.shadowRoot!.querySelector(".data")?.textContent).not.toContain("already respects");
  });
  it("keeps intrinsic label measurement stable across inline and below layouts", async () => {
    const element = await graph();
    const callbacks: FrameRequestCallback[] = [];
    vi.mocked(requestAnimationFrame).mockImplementation((callback) => { callbacks.push(callback); return callbacks.length; });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function(this: HTMLElement) {
      return { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 28, width: this.classList.contains("rail-text") ? 80 : this.classList.contains("inline") ? 120 : 100, height: 28, toJSON: () => ({}) };
    });
    element.remove();
    document.body.append(element);
    await element.updateComplete;
    element.requestUpdate();
    await element.updateComplete;
    for (let i = 0; i < 4; i++) { callbacks.shift()?.(0); await element.updateComplete; }
    expect(callbacks).toHaveLength(0);
    vi.restoreAllMocks();
  });
  it("identifies a group physical cap when preparation extra is reduced to zero", async () => {
    const state = runtime();
    state.preconditioning_offset = { direction: "heat", requested: 3, applied: 0, base_target: { temperature: 25 }, limited_by: "maximum" };
    const element = await graph(state);
    element.host = { ...element.host, _data: { room_groups: { "climate.test": {} }, control_unit_states: { "climate.test": { attributes: { max_temp: 25 } } } } } as unknown as VelairViewHost;
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".physical")?.textContent).toBe("Maximum 25 °C");
    expect(element.shadowRoot!.querySelector("[data-physical-limit]")).not.toBeNull();
  });
  it("keeps requested range distinct from the final accepted range in limit details", async () => {
    const element = await graph(runtime({ target_temperature: null, target_temp_low: 20, target_temp_high: 24, requested_target_temp_low: 22, requested_target_temp_high: 26, applied_target_temp_low: 21, applied_target_temp_high: 25, limited_by: "maximum", limit_temperature: 25 }));
    const data = element.shadowRoot!.querySelector(".data")!;
    expect(data.textContent).toContain("Requested range");
    expect(data.textContent).toContain("22–26 °C");
    expect(data.textContent).toContain("21–25 °C");
  });
  it("keeps temperatures in the graph and gives concise sensor context without a tutorial", async () => {
    const element = await graph();
    const state = runtime({ hysteresis_phase: "towards_upper" });
    state.braking!.configured_level = "default";
    state.braking!.effective_level = "default";
    element.status = state;
    await element.updateComplete;
    const text = element.shadowRoot!.querySelector(".human-explanation")!.textContent;
    expect(text).toContain("equipment reads warmer than the room sensor");
    expect(text).not.toMatch(/\d|Your room sensor reads|asking for heating|equipment setpoint to/);
    expect(text).not.toMatch(/hysteresis|small margin|repeatedly changing|control band/i);
  });
  it.each(["heat", "cool"] as const)("only explains continuing past the %s target when committed evidence confirms it", async (direction) => {
    const heating = direction === "heat";
    const state = runtime({ room_temperature: heating ? 21.2 : 23.8, climate_temperature: null, hvac_mode: direction, braking: undefined,
      hysteresis_phase: heating ? "towards_upper" : "towards_lower",
      control_intent: { active: true, valid: true, demand: true, direction, source: "normal", thresholds: { [direction]: { target: heating ? 21 : 24, start_temperature: heating ? 20.5 : 24.5, stop_temperature: heating ? 21.5 : 23.5 } } } });
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("comfort target has been reached");
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("equipment reads");
    element.status = { ...state, room_temperature: heating ? 20 : 25 };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("comfort target has been reached");
    element.status = { ...state, room_temperature: heating ? 22 : 23 };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("comfort target has been reached");
  });
  it("preserves a threshold fallback when the room reading cannot support its graph relation", async () => {
    const element = await graph(runtime({ room_temperature: null }));
    expect(element.shadowRoot!.querySelector(".status")!.textContent).toContain("Brakes · 21 °C");
    expect(element.shadowRoot!.querySelector(".rail-label.control")).toBeNull();
    element.status = runtime();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".status")!.textContent).toBe("Heating requested");
    expect(element.shadowRoot!.querySelector(".rail-label.control")!.textContent).toBe("Brakes · 21 °C");
  });
  it("describes cooler and matching equipment readings without inventing sensor corrections", async () => {
    const state = runtime({ room_temperature: 24.2, climate_temperature: null, hvac_mode: "cool", braking: undefined,
      control_intent: { active: true, valid: true, demand: true, direction: "cool", source: "normal", thresholds: { cool: { target: 24, start_temperature: 24.5, stop_temperature: 23.5 } } } });
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("being guided by the room sensor");
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("equipment reads");
    element.status = { ...state, climate_temperature: 23 };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("equipment reads cooler");
    element.status = { ...state, climate_temperature: 24.2 };
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).toContain("two sensors agree");
    expect(element.shadowRoot!.querySelector(".human-explanation")!.textContent).not.toContain("compensates for that difference");
  });
  it("explains a retained braking phase without inventing a completed preparation", async () => {
    const state = runtime({ calculated_temperature: 21, applied_temperature: 20, scheduled_target_guard: "heating_ceiling" });
    state.braking!.active = true;
    state.control_intent!.demand = false;
    const element = await graph(state);
    const why = element.shadowRoot!.querySelector(".human-explanation")?.textContent;
    expect(why).toContain("Braking has adjusted");
    expect(why).not.toMatch(/preparation.*(ended|reached|finished)/i);
  });
  it("distinguishes preparation step alignment from physical saturation", async () => {
    const state = runtime();
    state.preconditioning_offset = { direction: "heat", requested: .3, applied: 0, base_target: { temperature: 21.5 }, limited_by: "step" };
    state.control_intent!.source = "preconditioning";
    const element = await graph(state);
    expect(element.shadowRoot!.querySelector(".human-explanation")?.textContent).toContain("setpoint step is affecting");
    expect(element.shadowRoot!.querySelector(".human-explanation")?.textContent).not.toContain("allowed temperature range is restricting");
  });
  it("reserves the physical cap caption below the chip and relation lanes", async () => {
    const element = await graph(runtime({ limited_by: "maximum", limit_temperature: 25 }));
    const root = element.shadowRoot!;
    const physical = root.querySelector<HTMLElement>(".physical")!;
    const chipBottom = Math.max(...[...root.querySelectorAll<HTMLElement>(".tag")].map((tag) => parseFloat(tag.style.top) + 28));
    expect(parseFloat(physical.style.top)).toBeGreaterThan(chipBottom);
    const marker = root.querySelector("[data-physical-limit]")!;
    expect(Number(marker.getAttribute("y2"))).toBeLessThan(parseFloat(physical.style.top));
  });
  it("labels the actual runtime margin while a different configured margin is pending", async () => {
    const element = await graph(runtime({ deadband_low: 20, deadband_high: 22 }));
    expect(element.shadowRoot!.querySelector(".legend")?.textContent).toContain("±1 °C");
    expect(element.shadowRoot!.querySelector(".data")?.textContent).toContain("0.5 °C");
  });
  it("uses the group aggregate cap when a physical member card renders group assist", async () => {
    const state = runtime();
    state.preconditioning_offset = { direction: "heat", requested: 3, applied: 0, base_target: { temperature: 25 }, limited_by: "maximum" };
    const element = await graph(state);
    element.host = { ...element.host, hass: { states: { "climate.test": { attributes: { max_temp: 30 } } } }, _data: { member_to_unit: { "climate.test": "group.room" }, room_groups: { "group.room": {} }, control_unit_states: { "group.room": { attributes: { max_temp: 25 } } } } } as unknown as VelairViewHost;
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".physical")?.textContent).toBe("Maximum 25 °C");
  });
  it("expands live numeric sensor, target and extra details using accepted runtime values", async () => {
    const state = runtime({ applied_temperature: 23.5 });
    state.preconditioning_offset = { direction: "heat", requested: 2, applied: 2, base_target: { temperature: 21.5 }, limited_by: null };
    state.control_intent = { active: true, valid: true, demand: true, direction: "heat", source: "preconditioning", thresholds: { heat: { target: 21, start_temperature: 20.9, stop_temperature: 20.9 } } };
    const element = await graph(state);
    const root = element.shadowRoot!;
    const help = (role: string) => root.querySelector(`[data-measure="${role}"]`)!.parentElement!.querySelector(".inline-help-tooltip")!.textContent;
    expect(help("room")).toContain("Room 20.2 °C");
    expect(help("room")).toContain("+0.3 °C");
    expect(help("equipment")).toContain("Equipment 20.5 °C");
    expect(help("target")).toContain("Preparation ends · 20.9 °C");
    expect(help("setpoint")).toContain("Setpoint 23.5 °C");
    expect(help("setpoint")).toContain("21.5 °C");
    expect(help("setpoint")).toContain("+2 °C");
  });
  it("does not invent a completed preparation in expanded ordinary-control chips", async () => {
    const element = await graph();
    const help = [...element.shadowRoot!.querySelectorAll(".tag .inline-help-tooltip")].map((item) => item.textContent).join(" ");
    expect(help).not.toMatch(/preparation.*(completed|finished|already reached)/i);
    expect(help).not.toContain("Preparation ends ·");
  });
  it("reuses the existing effective step when exact alignment has no step evidence", async () => {
    const element = await graph(runtime({ target_temp_step: undefined }));
    const step = vi.fn(() => 0.5);
    element.host = { ...element.host, _entityTemperatureStep: step } as VelairViewHost;
    await element.updateComplete;
    const labels = [...element.shadowRoot!.querySelectorAll(".data dt")];
    expect(labels.find(label => label.textContent === "Equipment step")?.nextElementSibling?.textContent).toBe("0.5 °C");
    expect(step).toHaveBeenCalledWith("climate.test");
    expect(step).toHaveBeenCalledTimes(1);
  });
});

describe("cached example motion",()=>{
  type MotionRecord={ key:string; frames:Keyframe[]; options:KeyframeAnimationOptions; animation:Animation; progress:number; state:AnimationPlayState };
  let records:MotionRecord[],originalAnimate:PropertyDescriptor|undefined;
  let preference:{ matches:boolean; addEventListener:ReturnType<typeof vi.fn>; removeEventListener:ReturnType<typeof vi.fn> };
  beforeEach(()=>{
    records=[];originalAnimate=Object.getOwnPropertyDescriptor(Element.prototype,"animate");
    preference={matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()};
    vi.stubGlobal("matchMedia",vi.fn(()=>preference));
    Object.defineProperty(Element.prototype,"animate",{configurable:true,value:function(this:Element,frames:Keyframe[],options:KeyframeAnimationOptions){
      const record={key:this.getAttribute("data-motion-key")!,frames,options,progress:0,state:"running"} as MotionRecord;
      record.animation={effect:{getComputedTiming:()=>({progress:record.progress})},
        pause:vi.fn(()=>{record.state="paused";}),play:vi.fn(()=>{record.state="running";}),cancel:vi.fn(()=>{record.state="idle";}),finished:Promise.resolve()} as unknown as Animation;
      records.push(record);return record.animation;
    }});
  });
  afterEach(()=>{if(originalAnimate)Object.defineProperty(Element.prototype,"animate",originalAnimate);else delete (Element.prototype as unknown as Record<string,unknown>).animate;});
  const sample=(room:number,index=0):RoomAssistPreviewFrame=>({index,stage:"request",direction:"heat",demand:true,phase:"towards_upper",room_temperature:room,climate_temperature:20,
    target_temperature:20,applied_temperature:21,thresholds:{target:20,start_temperature:19.7,stop_temperature:20.3}});
  async function example(){
    const element=await graph();element.exampleTransitionMs=1100;element.exampleGuided=true;element.exampleDomain={low:17,high:24};
    element.example={frame:sample(18.7),context:{entity_id:"climate.test",hvac_mode:"heat",available_modes:["heat"],temperature_unit:"°C",minimum:5,maximum:35,step:.5,reference:null,temperature:20,climate_temperature:20,illustrative_temperature:false,illustrative_climate:false}};
    await element.updateComplete;return element;
  }
  it("keeps paused example help outside transformed chips and preserves its keyboard lifecycle",async()=>{
    const element=await example();
    element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    records.forEach(record=>record.progress=.4);element.holdExampleMotion();
    const anchor=element.shadowRoot!.querySelector<HTMLButtonElement>('[data-measure="setpoint"]')!;
    const tooltip=element.shadowRoot!.querySelector<HTMLElement>(`[id="${anchor.getAttribute("aria-controls")}"]`)!;
    expect(tooltip.closest("[data-motion-key]")).toBeNull();
    anchor.click();
    expect(anchor.getAttribute("aria-expanded")).toBe("true");
    expect(tooltip.classList.contains("visible")).toBe(true);
    expect(tooltip.textContent).toContain("Setpoint");
    anchor.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,composed:true}));
    expect(tooltip.classList.contains("visible")).toBe(false);
    expect(anchor.getAttribute("aria-expanded")).toBe("false");
    expect(records.every(record=>record.state==="paused")).toBe(true);
  });
  it("reads the displayed room cursor once without snapping paused motion or changing cached frames",async()=>{
    const element=await example();expect(element.displayedExampleRoomTemperature()).toBe(18.7);
    const next=sample(19.65,1),original=JSON.stringify(next);
    element.example={...element.example!,frame:next};await element.updateComplete;
    records.forEach(record=>record.progress=.4);element.pauseExampleMotion();
    const count=records.length;
    expect(element.displayedExampleRoomTemperature()).toBe(19.08);
    expect(element.displayedExampleRoomTemperature()).toBe(19.08);
    expect(records).toHaveLength(count);expect(records.every(record=>record.state==="paused")).toBe(true);
    expect(JSON.stringify(next)).toBe(original);
    element.resumeExampleMotion();records.forEach(record=>record.progress=.8);
    expect(element.displayedExampleRoomTemperature()).toBe(19.46);
    element.finishExampleMotion();expect(element.displayedExampleRoomTemperature()).toBe(19.65);
    element.example=undefined;await element.updateComplete;expect(element.displayedExampleRoomTemperature()).toBeUndefined();
  });
  it.each(["°C","°F"])("rounds only the illustrative room chip in %s without changing cursor, geometry or valid requests",async(unit)=>{
    const element=await example();element.exampleTransitionMs=0;
    const room=19.117373,request=20.555556;
    element.example={context:{...element.example!.context,temperature_unit:unit},frame:{...element.example!.frame,room_temperature:room,applied_temperature:request}};
    await element.updateComplete;
    const chip=(role:string)=>element.shadowRoot!.querySelector(`[data-measure="${role}"] strong`)!.textContent;
    expect(chip("room")).toBe(`19.12 ${unit}`);expect(chip("setpoint")).toBe(`20.555556 ${unit}`);
    expect(element.displayedExampleRoomTemperature()).toBe(room);expect(element.example!.frame.room_temperature).toBe(room);
    expect(element.shadowRoot!.querySelector('[data-motion-key="point-room"]')!.getAttribute("data-motion-x")).not.toBeNull();
    expect(element.shadowRoot!.querySelector('[aria-labelledby="ra-room-climate-test-trigger"]')!.textContent).toContain(`19.117373 ${unit}`);
    element.example={...element.example!,frame:{...element.example!.frame,room_temperature:19.95}};await element.updateComplete;
    expect(chip("room")).toBe(`19.95 ${unit}`);
  });
  it("maps cooling and range cursors through the rendered scale and snaps a changed domain",async()=>{
    const element=await example();element.exampleTransitionMs=0;element.exampleDomain={low:20,high:28};
    element.example={context:{...element.example!.context,hvac_mode:"cool",reference:"high",target_temp_low:20,target_temp_high:24},
      frame:{...sample(25),direction:"cool",target_temperature:undefined,target_temp_low:20,target_temp_high:24}};
    await element.updateComplete;element.exampleTransitionMs=1100;
    element.example={...element.example!,frame:{...element.example!.frame,room_temperature:24.2,index:1}};await element.updateComplete;
    records.forEach(record=>record.progress=.5);expect(element.displayedExampleRoomTemperature()).toBe(24.6);
    element.exampleDomain={low:18,high:30};await element.updateComplete;
    expect(element.displayedExampleRoomTemperature()).toBe(24.2);expect(records.every(record=>record.state==="idle")).toBe(true);
  });
  const bandCases=(["heat","cool"] as const).flatMap(direction=>(["default","high"] as const).flatMap(braking=>([null,"low","high"] as const).map(reference=>({direction,braking,reference}))));
  it.each(bandCases)("uses the selected band for $direction $braking reference=$reference, retaining frame stop/resume decisions",async({direction,braking,reference})=>{
    const element=await example();element.exampleTransitionMs=0;element.exampleDomain={low:10,high:30};
    const target=reference==="high"?24:20,sign=direction==="heat"?1:-1;
    const frame:RoomAssistPreviewFrame={...sample(target-sign),direction,target_temperature:reference?undefined:target,
      target_temp_low:reference?20:undefined,target_temp_high:reference?24:undefined,
      applied_temperature:reference?undefined:target+sign,applied_target_temp_low:reference?20+sign:undefined,applied_target_temp_high:reference?24+sign:undefined,
      deadband_low:target-.3,deadband_high:target+.3,
      thresholds:{target,start_temperature:target-sign,stop_temperature:braking==="high"?target:target+sign},
      braking:{configured_level:braking,effective_level:braking,active:false,stop_temperature:braking==="high"?target:target+sign,resume_temperature:target-sign,setpoint_bound:target,reason:null}};
    element.example={context:{...element.example!.context,hvac_mode:direction,reference},frame};
    element.settings={...element.settings!,room_sensor_assist_deadband:.3};await element.updateComplete;
    const stripe=()=>element.shadowRoot!.querySelector("[data-room-assist-margin] rect")!;
    const width=Number(stripe().getAttribute("width"));
    element.settings={...element.settings!,room_sensor_assist_deadband:1};await element.updateComplete;
    expect(Number(stripe().getAttribute("width"))).toBeCloseTo(width/ .3);
    expect(element.shadowRoot!.querySelector(".legend")!.textContent).toContain("±1 °C");
    const label=()=>element.shadowRoot!.querySelector('[data-measure="rail-control"]')!.textContent;
    expect(label()).toContain(`${braking==="high"?target:target+sign} °C`);
    expect(label()).toContain(braking==="high"?"Brakes":"Stops");
    element.example={...element.example!,frame:{...frame,demand:false}};await element.updateComplete;
    expect(label()).toContain(`Resumes · ${target-sign} °C`);
    if(braking==="default"){
      element.settings={...element.settings!,room_sensor_assist_deadband:0};
      element.example={...element.example!,frame:{...frame,demand:false,thresholds:{target,start_temperature:target,stop_temperature:target}}};await element.updateComplete;
      expect(element.shadowRoot!.querySelector("[data-room-assist-margin]")).toBeNull();
      expect(element.shadowRoot!.querySelector(".legend")!.textContent).toContain("±0 °C");expect(label()).toContain(`Resumes · ${target} °C`);
    }
  });
  it("reserves separate role lanes even when every reading coincides",()=>{
    const inputs=["room","target","equipment","setpoint"].map(id=>({id,x:140,width:130,height:24}));
    const same=layoutRoomAssistExampleChips(inputs,320),spread=layoutRoomAssistExampleChips(inputs.map((input,index)=>({...input,x:15+index*90})),320);
    expect(same.axis).toBe(126);expect(spread.axis).toBe(same.axis);
    expect(same.chips.map(chip=>chip.top)).toEqual([2,30,58,86]);
    expect(spread.chips.map(chip=>chip.top)).toEqual(same.chips.map(chip=>chip.top));
  });
  it("animates marker, chip, connector and rail geometry while keeping cached numbers discrete",async()=>{
    const element=await example(),next=sample(19.65,1),before=JSON.stringify(next);
    element.example={...element.example!,frame:next};await element.updateComplete;
    expect(records.map(record=>record.key)).toEqual(expect.arrayContaining(["point-room","chip-room","stem-room","rail-control","label-control"]));
    expect(records.every(record=>record.options.duration===1100 && record.options.easing==="linear")).toBe(true);
    const room=records.find(record=>record.key==="point-room")!;
    expect(room.frames[0].transform).not.toBe("translate(0px, 0px) scaleX(1)");
    expect(room.frames[1].transform).toBe("translate(0px, 0px) scaleX(1)");
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("19.65 °C");
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"]')!.textContent).toContain("21 °C");
    expect(JSON.stringify(next)).toBe(before);
  });
  it("pauses intermediate native motion and resumes it without recreating or resetting it",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    records.forEach(record=>record.progress=.4);const count=records.length;
    element.pauseExampleMotion();expect(records.every(record=>record.state==="paused")).toBe(true);
    element.resumeExampleMotion();expect(records.every(record=>record.state==="running" && record.progress===.4)).toBe(true);
    expect(records).toHaveLength(count);
    element.finishExampleMotion();expect(records.every(record=>record.state==="idle")).toBe(true);
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("19.65 °C");
  });
  it("pins native pending pause at the click time rather than the next compositor tick",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    for (const record of records) {
      record.progress=.4;
      Object.defineProperty(record.animation,"currentTime",{get:()=>record.progress*1100,set:(time:number)=>{record.progress=time/1100;}});
      vi.mocked(record.animation.pause).mockImplementation(()=>{record.state="paused";record.progress=.6;});
    }
    element.holdExampleMotion();
    expect(records.every(record=>record.progress===.4 && record.state==="paused")).toBe(true);
    expect(element.displayedExampleRoomTemperature()).toBe(19.08);
  });
  it("labels the held room cursor and cached sample request without mutating values, then resumes the original native motion",async()=>{
    const element=await example(),frame=sample(19.65,1),original=JSON.stringify(frame);
    element.example={...element.example!,frame};await element.updateComplete;records.forEach(record=>record.progress=.4);
    const chip=(role:string)=>element.shadowRoot!.querySelector(`[data-measure="${role}"]`)!.textContent;
    const requestBefore=chip("setpoint"),count=records.length;
    element.holdExampleMotion();
    expect(chip("room")).toContain("19.08 °C");expect(chip("setpoint")).toContain("Setpoint");expect(chip("setpoint")).toContain("21 °C");
    const help=(role:string)=>element.shadowRoot!.querySelector(`[aria-labelledby="ra-${role}-climate-test-trigger"]`)!.textContent;
    expect(help("room")).toContain("Room 19.08 °C");expect(help("room")).not.toContain("19.65 °C");
    expect(help("setpoint")).toContain("Setpoint 21 °C");
    expect(JSON.stringify(frame)).toBe(original);
    element.resumeExampleMotion();await element.updateComplete;
    expect(records).toHaveLength(count);expect(records.every(record=>record.state==="running" && record.progress===.4)).toBe(true);
    expect(chip("room")).toContain("19.65 °C");expect(chip("setpoint")).toBe(requestBefore);
    expect(help("room")).toContain("Room 19.65 °C");expect(help("setpoint")).toContain("Setpoint 21 °C");
    element.holdExampleMotion();element.finishExampleMotion();await element.updateComplete;
    expect(chip("room")).toContain("19.65 °C");expect(chip("setpoint")).toBe(requestBefore);
  });
  it("holds the complete view through readonly frame, band and domain rebases until explicitly released",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    records.forEach(record=>record.progress=.4);element.holdExampleMotion();
    const snapshot=element.shadowRoot!.innerHTML,count=records.length;
    element.example={...element.example!,frame:{...sample(19.08,1),applied_temperature:22.5,climate_temperature:21}};
    element.settings={...element.settings!,room_sensor_assist_deadband:1.2};element.exampleDomain={low:16,high:26};await element.updateComplete;
    expect(element.shadowRoot!.innerHTML).toBe(snapshot);expect(records).toHaveLength(count);
    expect(element.displayedExampleRoomTemperature()).toBe(19.08);expect(records.every(record=>record.state==="paused")).toBe(true);
    element.resumeExampleMotion();await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="setpoint"]')!.textContent).toContain("22.5 °C");
    expect(element.shadowRoot!.querySelector(".legend")!.textContent).toContain("±1.2 °C");
    expect(records.length).toBeGreaterThan(count);expect(records.slice(count).every(record=>record.state==="running")).toBe(true);
  });
  it("clears a held view on explicit finish, resize, unit change and disconnect",async()=>{
    const element=await example();
    for(const release of ["finish","resize","unit"]){
      element.holdExampleMotion();element.example={...element.example!,frame:{...element.example!.frame,room_temperature:20}};
      if(release==="finish") element.finishExampleMotion();
      if(release==="resize") (element as unknown as {width:number}).width=390;
      if(release==="unit") element.example={...element.example!,context:{...element.example!.context,temperature_unit:"°F"}};
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("20 ");
    }
    element.holdExampleMotion();element.remove();
    expect((element as unknown as {heldExampleTemplate:unknown}).heldExampleTemplate).toBeUndefined();
  });
  it("releases a held template when only the unit or language context changes",async()=>{
    const element=await example(),frame=element.example!.frame;
    element.holdExampleMotion();
    element.example={frame,context:{...element.example!.context,temperature_unit:"°F"}};await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("18.7 °F");
    expect((element as unknown as {heldExampleTemplate:unknown}).heldExampleTemplate).toBeUndefined();
    element.holdExampleMotion();element.language="es";await element.updateComplete;
    expect(element.shadowRoot!.querySelector('[data-measure="room"]')!.textContent).toContain("18,7 °F");
    expect((element as unknown as {heldExampleTemplate:unknown}).heldExampleTemplate).toBeUndefined();
  });
  it("allows explicit paused inspection and notifies the explorer when a held view is released",async()=>{
    const element=await example();element.exampleGuided=false;await element.updateComplete;
    const released=vi.fn();element.addEventListener("room-assist-example-motion-released",released);
    element.holdExampleMotion();
    [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".modes button")].find(button=>button.textContent==="Detailed")!.click();await element.updateComplete;
    expect(released).toHaveBeenCalledOnce();expect(element.shadowRoot!.querySelector<HTMLButtonElement>('.modes button[aria-pressed="true"]')!.textContent).toBe("Detailed");
    element.holdExampleMotion();element.shadowRoot!.querySelector<HTMLButtonElement>('[data-detail-toggle="data"]')!.click();await element.updateComplete;
    expect(released).toHaveBeenCalledTimes(2);expect(element.shadowRoot!.querySelector<HTMLButtonElement>('[data-detail-toggle="data"]')!.getAttribute("aria-expanded")).toBe("true");
    element.finishExampleMotion();expect(released).toHaveBeenCalledTimes(2);
  });
  it("preserves chip footprints while replacing held labels and restores their original widths",async()=>{
    const element=await example();
    const nodes=[...element.shadowRoot!.querySelectorAll<HTMLElement>('[data-motion-key="chip-room"],[data-motion-key="chip-setpoint"],[data-measure="room"],[data-measure="setpoint"]')];
    nodes.forEach(node=>vi.spyOn(node,"getBoundingClientRect").mockReturnValue({width:140} as DOMRect));
    element.holdExampleMotion();expect(nodes.every(node=>node.style.width==="140px")).toBe(true);
    element.finishExampleMotion();expect(nodes.every(node=>node.style.width==="")).toBe(true);
  });
  it("renders complete Example circles and smoothly scales their radii at coincidences while live sectors remain unchanged",async()=>{
    const live=await graph(runtime({room_temperature:21,climate_temperature:21}));
    expect(live.shadowRoot!.querySelector('path[data-temperature-point="room"]')).not.toBeNull();
    const element=await example();
    element.example={...element.example!,frame:{...sample(20,1),applied_temperature:20}};await element.updateComplete;
    const markers=[...element.shadowRoot!.querySelectorAll("[data-temperature-point]")];
    expect(markers).toHaveLength(4);expect(markers.every(marker=>marker.tagName.toLowerCase()==="circle")).toBe(true);
    expect(markers.map(marker=>Number(marker.getAttribute("r")))).toEqual([11.5,9,6.5,4]);
    const motion=records.findLast(record=>record.key==="point-room")!;
    expect(motion.frames[0].transform).toContain("scaleY(");records.forEach(record=>record.progress=.4);
    element.holdExampleMotion();expect(records.every(record=>record.state==="paused")).toBe(true);
    const geometry=(element as unknown as {captureExampleGeometry:(visual:boolean)=>Map<string,{radius?:number}>}).captureExampleGeometry(true);
    expect(geometry.get("point-room")!.radius).toBeCloseTo(6+(11.5-6)*.4);
  });
  it("honors pause and finish before a pending frame has rendered",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};element.pauseExampleMotion();await element.updateComplete;
    expect(records.length).toBeGreaterThan(0);expect(records.every(record=>record.state==="paused")).toBe(true);
    element.resumeExampleMotion();expect(records.every(record=>record.state==="running")).toBe(true);
    const count=records.length;element.example={...element.example!,frame:sample(19.8,2)};element.finishExampleMotion();await element.updateComplete;
    expect(records).toHaveLength(count);expect(records.every(record=>record.state==="idle")).toBe(true);
  });
  it("remeasures labels from their intermediate position using only the remaining duration",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    records.forEach(record=>record.progress=.4);
    const prior=records.find(record=>record.key==="point-room")!;
    (element as unknown as {sizes:Record<string,{width:number;height:number}>}).sizes={room:{width:170,height:24}};
    await element.updateComplete;
    const next=records.findLast(record=>record.key==="point-room")!;
    expect(next).not.toBe(prior);expect(prior.animation.cancel).toHaveBeenCalledOnce();expect(next.options.duration).toBeCloseTo(660);
  });
  it("snaps manual seeks and cancels all animation on disconnect or reduced motion",async()=>{
    const element=await example();element.example={...element.example!,frame:sample(19.65,1)};await element.updateComplete;
    expect(records.length).toBeGreaterThan(0);
    preference.matches=true;
    const listener=preference.addEventListener.mock.calls[0][1] as (event:{matches:boolean})=>void;listener({matches:true});
    expect(records.every(record=>record.state==="idle")).toBe(true);
    const count=records.length;element.example={...element.example!,frame:sample(19.8,2)};await element.updateComplete;expect(records).toHaveLength(count);
    preference.matches=false;element.exampleTransitionMs=0;element.example={...element.example!,frame:sample(20,3)};await element.updateComplete;expect(records).toHaveLength(count);
    element.exampleTransitionMs=1100;element.example={...element.example!,frame:sample(19.7,4)};await element.updateComplete;
    expect(records.length).toBeGreaterThan(count);element.remove();expect(records.every(record=>record.state==="idle")).toBe(true);
    expect(preference.removeEventListener).toHaveBeenCalled();
  });
  it("keeps each view's canvas and axis stable across collisions, missing rails and fixed ranges",async()=>{
    const element=await example();element.exampleTransitionMs=0;
    const canvas=()=>element.shadowRoot!.querySelector<HTMLElement>(".canvas")!.style.height;
    const axis=()=>element.shadowRoot!.querySelector("[data-main-axis]")!.getAttribute("y1");
    const normal=canvas(),initialAxis=axis();
    for (const room of [18.7,20,20.3,21]) {element.example={...element.example!,frame:{...sample(room),applied_temperature:20}};await element.updateComplete;expect(canvas()).toBe(normal);expect(axis()).toBe(initialAxis);}
    element.example={...element.example!,context:{...element.example!.context,reference:"low",target_temp_low:20,target_temp_high:24},frame:{...sample(20),target_temperature:undefined,applied_temperature:undefined,target_temp_low:20,target_temp_high:24,applied_target_temp_low:20,applied_target_temp_high:24}};
    await element.updateComplete;expect(canvas()).toBe(normal);expect(axis()).toBe(initialAxis);
    expect(element.shadowRoot!.querySelector(".modes")).toBeNull();expect(element.shadowRoot!.querySelector(".detail-actions")).toBeNull();expect(element.shadowRoot!.querySelector("[data-example-badge]")).not.toBeNull();
    element.exampleGuided=false;await element.updateComplete;
    [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".modes button")].find(button=>button.textContent==="Detailed")!.click();await element.updateComplete;
    const detailed=canvas();expect(detailed).not.toBe(normal);expect(axis()).toBe(initialAxis);
    element.example={...element.example!,frame:{...element.example!.frame,room_temperature:22}};await element.updateComplete;expect(canvas()).toBe(detailed);expect(axis()).toBe(initialAxis);
  });
  it("never animates the live graph or fabricates an example during runtime updates",async()=>{
    const element=await graph();element.exampleTransitionMs=1100;element.exampleGuided=true;element.status=runtime({room_temperature:19.65});await element.updateComplete;
    expect(records).toHaveLength(0);expect(element.shadowRoot!.querySelector(".modes")).not.toBeNull();expect(element.shadowRoot!.querySelector(".detail-actions")).not.toBeNull();
  });
  it("reserves two narrow opt-in toolbar rows across longer demand and shorter withdrawal labels",async()=>{
    const element=await example();element.exampleTransitionMs=0;element.exampleGuided=false;
    (element as unknown as {width:number}).width=306;await element.updateComplete;
    const detailed=[...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".modes button")].find(button=>button.textContent==="Detailed")!;detailed.click();await element.updateComplete;
    const canvas=element.shadowRoot!.querySelector<HTMLElement>(".canvas")!.style.height;
    const toolbar=()=>element.shadowRoot!.querySelector<HTMLElement>(".toolbar")!;
    expect(toolbar().getAttribute("data-example-rows")).toBe("2");expect(toolbar().querySelector(".modes")).not.toBeNull();
    element.example={...element.example!,frame:{...element.example!.frame,demand:false,phase:"towards_lower",stage:"withdrawal"}};await element.updateComplete;
    expect(toolbar().getAttribute("data-example-rows")).toBe("2");expect(element.shadowRoot!.querySelector<HTMLElement>(".canvas")!.style.height).toBe(canvas);
    element.exampleGuided=true;await element.updateComplete;expect(toolbar().hasAttribute("data-example-rows")).toBe(false);expect(toolbar().querySelector(".modes")).toBeNull();
    element.example=undefined;await element.updateComplete;expect(toolbar().hasAttribute("data-example-rows")).toBe(false);expect(toolbar().querySelector(".modes")).not.toBeNull();
  });
});
