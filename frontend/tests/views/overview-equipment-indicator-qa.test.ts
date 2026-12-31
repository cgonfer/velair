// @vitest-environment jsdom

// Independent acceptance scenarios recorded with the parent before source inspection.
import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderOverviewZones } from "../../src/velair/views/overview-view";
import { dictionaryLabel, translate } from "../../src/velair/i18n";
import { en } from "../../src/velair/translations/en";
import { translationTemplate } from "../../src/velair/translations/template";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { EquipmentShutdownStatus, HassState, RoomSensorAssistStatus, ZoneRuntimeStatus } from "../../src/velair/types";

const entity = "climate.study";
const now = new Date("2026-12-14T12:00:00Z");
const deadline = "2026-12-14T12:01:30Z";
const physical = (state: string, action?: string): HassState => ({
  state, attributes: { hvac_modes: ["off", "heat", "cool"], hvac_action: action },
});

function assist(patch: Partial<EquipmentShutdownStatus> = {}): RoomSensorAssistStatus {
  return {
    enabled: true, configured: true, status: "holding",
    equipment_shutdown: {
      enabled: true, applicable: true, reason: null, status: "off", thermal_demand: false,
      requested_hvac_mode: "off", observed_hvac_mode: "off", pending_until: null, ...patch,
    },
  };
}

function fixture(options: {
  state?: HassState | null;
  runtime?: Partial<ZoneRuntimeStatus> | null;
  assistance?: RoomSensorAssistStatus;
  language?: "en" | "es";
} = {}) {
  const language = options.language ?? "en";
  const host = {
    hass: { states: { ...(options.state === null ? {} : { [entity]: options.state ?? physical("off") }) } },
    _data: {
      global: { mode: "auto" }, operational_status: "running",
      settings: {}, zones: { [entity]: { enabled: true, schedule: {} } },
      zone_runtime: options.runtime === null ? {} : { [entity]: {
        state: "scheduled", control_mode: "automatic", hvac_mode: "heat", ...options.runtime,
      } },
      room_sensor_assist: options.assistance ? { [entity]: options.assistance } : {},
      next_events: [{ entity_id: entity, when: "2026-12-14T18:00:00Z" }],
    },
    _t: (key: never, values?: Record<string, string | number>) => translate(language, key, values),
    _hvacActionLabel: (value: string) => dictionaryLabel(language, "hvacActions", value),
    _modeLabel: (value: string) => dictionaryLabel(language, "hvacModes", value),
    _formatRemaining: (ms: number) => `${Math.ceil(ms / 1000)} s`,
    _formatDateTime: (value: string) => value,
    _formatTemperature: (value: number) => `${value} °C`,
    _friendlyEntityName: (id: string) => id,
    _pauseExpirationMs: () => undefined,
  } as unknown as VelairViewHost;
  return host;
}

function heading(host: VelairViewHost, ids = [entity]) {
  const root = document.createElement("div");
  render(renderOverviewZones(host, ids), root);
  return [...root.querySelectorAll<HTMLElement>(".overview-zone-activity")];
}
const text = (element: HTMLElement) => element.textContent!.replace(/\s+/g, " ").trim();
const primary = (element: HTMLElement) => element.querySelector("strong")?.textContent?.trim();

describe("Overview equipment indicator: independent acceptance", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
  afterEach(() => vi.useRealTimers());

  it.each([
    ["cool", "heating", "Heating"], ["heat", "cooling", "Cooling"],
  ])("uses reported activity even when mode %s differs from action %s", (mode, action, label) => {
    const indicator = heading(fixture({ state: physical(mode, action) }))[0];
    expect(primary(indicator)).toBe(label);
    expect(text(indicator)).toContain("Scheduled");
    expect(text(indicator)).toContain("18:00");
  });

  it.each(["heat", "cool"])("does not invent activity from requested %s mode", mode => {
    for (const action of [undefined, "idle"]) {
      const indicator = heading(fixture({ state: physical(mode, action), runtime: { hvac_mode: mode } }))[0];
      expect(primary(indicator)).not.toMatch(/^(Heating|Cooling)$/);
      expect(indicator.classList.contains("action-heating")).toBe(false);
      expect(indicator.classList.contains("action-cooling")).toBe(false);
    }
  });

  it.each(["heating", "cooling"])("reported Off defeats stale %s activity", action => {
    const indicator = heading(fixture({ state: physical("off", action) }))[0];
    expect(primary(indicator)).toContain("Off");
    expect(indicator.classList.contains(`action-${action}`)).toBe(false);
    expect(text(indicator)).not.toMatch(/Off\s*·\s*(Manual|Schedule|Room Assist)\b/);
  });

  it.each([null, physical("unknown", "heating"), physical("unavailable", "cooling")])(
    "does not report equipment activity or cause without usable entity state %#", state => {
      const indicator = heading(fixture({ state, assistance: assist() }))[0];
      expect(primary(indicator)).not.toMatch(/Heating|Cooling|Off\s*·\s*Room Assist/);
      expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
      expect(indicator.classList.contains("action-heating")).toBe(false);
      expect(indicator.classList.contains("action-cooling")).toBe(false);
    },
  );

  it("attributes reported Off to active applicable Room Assist ownership", () => {
    const indicator = heading(fixture({ assistance: assist() }))[0];
    expect(text(indicator)).toMatch(/Off\s*·\s*Room Assist/);
    expect(text(indicator)).toContain("Scheduled");
  });

  it.each([
    { enabled: false }, { applicable: false }, { status: "fallback" },
    { status: "delivery_failed" }, { status: "requesting", requested_hvac_mode: "heat" },
  ])("does not assign Room Assist cause for inactive or inapplicable shutdown %#", patch => {
    const indicator = heading(fixture({ assistance: assist(patch) }))[0];
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it.each(["disabled", "unavailable", "not_configured"] as const)(
    "does not assign ownership while Room Assist itself is %s", status => {
      const indicator = heading(fixture({ assistance: { ...assist(), status } }))[0];
      expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
    },
  );

  it("does not call an on climate Off just because shutdown was requested", () => {
    const indicator = heading(fixture({ state: physical("heat", "heating"), assistance: assist() }))[0];
    expect(primary(indicator)).toBe("Heating");
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it("confirmed Manual Off overrides a stale Room Assist record", () => {
    const indicator = heading(fixture({ runtime: { state: "idle", control_mode: "manual" }, assistance: assist() }))[0];
    expect(text(indicator)).toMatch(/Off\s*·\s*Manual/);
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it("recognizes an explicitly active manual session without inferring one from idle", () => {
    const host = fixture({ runtime: { state: "idle", control_mode: undefined, manual_control: { active: true } as never }, assistance: assist() });
    expect(text(heading(host)[0])).toMatch(/Off\s*·\s*Manual/);
    const inactive = fixture({ runtime: { state: "idle", control_mode: undefined, manual_control: { active: false } as never } });
    expect(text(heading(inactive)[0])).not.toMatch(/Off\s*·\s*Manual/);
  });

  it.each([{ target_action: "turn_off" }, { target_action: "set_hvac_mode", target_hvac_mode: "off" }] as const)(
    "current scheduled Off intent overrides old Room Assist ownership %#", intent => {
      const indicator = heading(fixture({ runtime: intent, assistance: assist() }))[0];
      expect(text(indicator)).toMatch(/Off\s*·\s*Schedule\b/);
      expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
    },
  );

  it("missing runtime cannot silently classify Off as Manual", () => {
    const indicator = heading(fixture({ runtime: null }))[0];
    expect(primary(indicator)).toContain("Off");
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Manual/);
  });

  it.each(["boost", "paused", "stopped"] as const)("keeps %s context without claiming Room Assist Off ownership", state => {
    const indicator = heading(fixture({ runtime: { state }, assistance: assist() }))[0];
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
    expect(text(indicator)).toContain({ boost: "Boost", paused: "Paused", stopped: "Automation off" }[state]);
  });

  it("does not claim Room Assist ownership while global scheduler is paused", () => {
    const host = fixture({ assistance: assist() });
    host._data!.global.mode = "paused";
    const indicator = heading(host)[0];
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it.each(["minimum_off", "minimum_on"])("shows %s eligibility remaining from backend deadline", status => {
    const host = fixture({
      state: status === "minimum_off" ? physical("off") : physical("cool", "cooling"),
      assistance: assist({ status, pending_until: deadline, pending_seconds: 9999 }),
    });
    const indicator = heading(host)[0];
    expect(text(indicator)).toMatch(/minimum.*(off|on)/i);
    expect(text(indicator)).toContain("90 s");
    expect(text(indicator)).not.toMatch(/9999|compressor|will start|starts in|restarts in/i);
    vi.setSystemTime(new Date(now.getTime() + 30_000));
    expect(text(heading(host)[0])).toContain("60 s");
  });

  it.each([null, "invalid", "2026-12-14T11:59:59Z"])("does not invent a countdown for invalid/expired deadline %s", pending_until => {
    const indicator = heading(fixture({ assistance: assist({ status: "minimum_off", pending_until, pending_seconds: 9999 }) }))[0];
    expect(text(indicator)).not.toMatch(/NaN|9999|-[0-9]+\s*s|\b[1-9][0-9]*\s*s\b/);
  });

  // Post-inspection interaction cases extend the original activity/wait and locale scenarios.
  it("retains reported cooling visibly during a minimum ON shutdown wait", () => {
    const indicator = heading(fixture({ state: physical("cool", "cooling"), assistance: assist({
      status: "minimum_on", pending_until: deadline,
    }) }))[0];
    expect(text(indicator)).toContain("Cooling");
    expect(text(indicator)).toMatch(/minimum.*on/i);
    expect(indicator.getAttribute("aria-label")).toContain("Cooling");
  });

  it("keeps external execution context without adopting a local Room Assist cause", () => {
    const host = fixture({ assistance: assist() });
    host._data!.zones[entity].execution = { type: "external", provider: "ramses_cc" };
    const indicator = heading(host)[0];
    expect(text(indicator)).toContain("Scheduled");
    expect(text(indicator)).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it("ignores a different zone's active shutdown ownership", () => {
    const host = fixture();
    host._data!.room_sensor_assist = { "climate.other": assist() };
    expect(text(heading(host)[0])).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it.each([{ enabled: false }, { configured: false }])("does not assign ownership to disabled/unconfigured assistance %#", patch => {
    const host = fixture({ assistance: { ...assist(), ...patch } });
    expect(text(heading(host)[0])).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it("does not attribute Off to a disabled zone's stale Room Assist record", () => {
    const host = fixture({ assistance: assist() });
    host._data!.zones[entity].enabled = false;
    expect(text(heading(host)[0])).not.toMatch(/Off\s*·\s*Room Assist/);
  });

  it("keeps canonical keys in the empty-value template and resolves localized labels", () => {
    const keys = Object.keys(en).filter(key => key.startsWith("overviewEquipment")) as (keyof typeof en)[];
    expect(keys.length).toBeGreaterThan(0);
    // Approved tooling clarification: this catalogue lists keys with empty values.
    for (const key of keys) {
      expect(Object.hasOwn(translationTemplate, key)).toBe(true);
      expect(translationTemplate[key]).toBe("");
    }
    expect(translate("es", "overviewEquipmentOffRoomAssist")).toBe("Apagado · Room Assist");
    expect(translate("es", "overviewEquipmentEligibleIn", { time: "90 s" })).toBe("El control podrá actuar en 90 s");
    expect(translate("zz", "overviewEquipmentOffRoomAssist")).toBe("Off · Room Assist");
    expect(translate("zz", "overviewEquipmentEligibleIn", { time: "90 s" })).toBe("Control eligible in 90 s");
  });

  it("uses each grouped physical member readback and only its shared control owner", () => {
    const host = fixture();
    const group = "group.study";
    const second = "climate.study_second";
    const missing = "climate.study_missing";
    Object.assign(host._data!, {
      zones: { [group]: { enabled: true, schedule: {} } },
      member_to_unit: { [entity]: group, [second]: group, [missing]: group },
      room_groups: { [group]: { id: group, name: "Study", members: [entity, second, missing] } },
      zone_runtime: { [group]: { state: "scheduled", control_mode: "automatic", hvac_mode: "heat" } },
      room_sensor_assist: { [group]: assist() },
      control_unit_states: { [group]: physical("heat", "heating") },
    });
    host.hass!.states[entity] = physical("off", "heating");
    host.hass!.states[second] = physical("cool", "cooling");
    const indicators = heading(host, [entity, second, missing]);
    expect(text(indicators[0])).toMatch(/Off\s*·\s*Room Assist/);
    expect(primary(indicators[1])).toBe("Cooling");
    expect(text(indicators[1])).not.toMatch(/Off\s*·\s*Room Assist/);
    // Approved follow-up: physical context uses member mode, never the group aggregate mode.
    expect(indicators[1].querySelector(".overview-zone-activity-context")?.textContent).toContain("Cool");
    expect(indicators[1].querySelector(".overview-zone-activity-context")?.textContent).not.toContain("Heat");
    expect(primary(indicators[2])).toMatch(/Unavailable/i);
    expect(text(indicators[2])).not.toMatch(/Off\s*·\s*Room Assist/);
  });
});
