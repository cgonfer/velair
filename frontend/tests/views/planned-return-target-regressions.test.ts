// @vitest-environment jsdom
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import { renderDiagnosticsView } from "../../src/velair/views/diagnostics-view";
import { translate } from "../../src/velair/i18n";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { DiagnosticHistoryItem, DiagnosticsSnapshot, PlannedReturnTarget, ScheduleResponse } from "../../src/velair/types";

function historyMessage(data: Record<string, unknown>): string {
  const snapshot: DiagnosticsSnapshot = {
    generated_at: "2026-11-28T10:00:00Z", history_limit: 100,
    history_policy: { categories: { control: true, room_assist: true, preconditioning: true, planned_return: true, comfort: true, delivery: true, availability: true }, runtime_only: true, cleared_on_restart: true },
    overall: { status: "ok", scheduler_mode: "auto", scheduler_status: "scheduled", unit_counts: { ok: 0, warning: 0, error: 0 }, issues: [] },
    units: {}, history: [{ at: "2026-11-28T10:00:00Z", kind: "event", category: "planned_return", severity: "info", data: { event: "planned_return_changed", transition: "departed", origin: "manual", ...data } } as DiagnosticHistoryItem],
  };
  const host = {
    _data: { diagnostics: snapshot, modes: [{ key: "same", name: "Home", profile_ids: [] }], profiles: [{ key: "same", name: "Home", zones: {} }] },
    _config: {}, _language: () => "en", _friendlyEntityName: (id: string) => id,
    _formatDateTime: (value: string) => value, _temperatureUnit: () => "°C", _formatTemperature: (value: number) => `${value} °C`,
    _schedulerModeLabel: (value: string) => value, _schedulerStatusLabel: (value: string) => value,
    _modeLabel: (value: string) => value, _t: (key: Parameters<typeof translate>[1], values?: Record<string, string | number>) => translate("en", key, values),
  } as unknown as VelairViewHost;
  const container = document.createElement("div");
  render(renderDiagnosticsView(host), container);
  return container.querySelector(".diagnostics-history-message")?.textContent ?? "";
}

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

describe("typed Planned Return diagnostics history", () => {
  it("keeps Profile and Mode identities visible when their names and keys match", () => {
    const message = historyMessage({
      away_target: { kind: "profile", id: "same" }, away_mode_id: null,
      destination_target: { kind: "mode", id: "same" }, destination_mode_id: "same",
      target: { kind: "profile", id: "same" }, mode_id: null,
    });
    expect(message).toContain("Away setup: Profile: Home");
    expect(message).toContain("Return setup: Mode: Home");
    expect(message.match(/Profile: Home/g)).toHaveLength(2);
    expect(message.match(/Mode: Home/g)).toHaveLength(1);
    expect(message).not.toContain("[object Object]");
  });

  it.each([null, { kind: "unknown", id: "private" }, { kind: "profile", id: 42 }, { kind: "profile" }])(
    "ignores malformed typed history values and retains valid legacy references (%j)", malformed => {
      const message = historyMessage({ away_target: malformed, away_mode_id: "same", destination_target: malformed, destination_mode_id: "default", target: malformed, mode_id: "same" });
      expect(message).toContain("Away setup: Mode: Home");
      expect(message).toContain("Return setup: Default");
      expect(message).not.toContain("private");
      expect(message).not.toContain("[object Object]");
      expect(message).not.toContain("42");
    },
  );

  it("renders typed Default and redacted Profile identifiers without inventing a Mode", () => {
    const message = historyMessage({ away_target: { kind: "default" }, destination_target: { kind: "profile", id: "REDACTED" } });
    expect(message).toContain("Away setup: Default");
    expect(message).toContain("Return setup: Profile: REDACTED");
    expect(message).not.toContain("Mode:");
    expect(historyMessage({})).not.toContain("Default");
  });
});

type NavigationCard = {
  _data: ScheduleResponse;
  _hasExternalConfig: boolean;
  _openNextEventSchedule(entity: string, weekday?: string, target?: PlannedReturnTarget): Promise<void>;
};

describe("Planned Return schedule routing from Lovelace", () => {
  it.each([
    [{ kind: "profile", id: "same" }, "/velair/schedules/profiles", "same"],
    [{ kind: "mode", id: "same" }, "/velair/schedules/profiles", "mode-profile"],
    [{ kind: "default" }, "/velair/schedules/default", null],
  ] as const)("opens the explicit %j target for a grouped member without changing active Profiles", async (target, pathname, profile) => {
    const card = document.createElement("velair-card") as VelairCard;
    const view = card as unknown as NavigationCard;
    view._hasExternalConfig = true;
    view._data = {
      configured_entities: ["climate.member"], control_units: ["room_group.living"], member_to_unit: { "climate.member": "room_group.living" },
      profiles: ["same", "mode-profile", "active"].map(key => ({ key, name: key, zones: { "room_group.living": { behavior: "schedule", schedule: {} } } })),
      modes: [{ key: "same", name: "Same key mode", profile_ids: ["mode-profile"] }],
      profile_selection: { base_profile_ids: ["active"], base_mode_id: null, zone_profile_overrides: {} },
      effective_zone_profiles: { "room_group.living": "active" }, effective_profile_ids: ["active"],
    } as ScheduleResponse;
    const before = JSON.stringify(view._data);
    const url = window.location.href;
    const event = vi.fn(); window.addEventListener("location-changed", event);
    try {
      await view._openNextEventSchedule("climate.member", "saturday", target);
      expect(window.location.pathname).toBe(pathname);
      const query = new URLSearchParams(window.location.search);
      expect(query.get("entity_id")).toBe("room_group.living");
      expect(query.get("weekday")).toBe("saturday");
      expect(query.get("profile_key")).toBe(profile);
      expect(event).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(view._data)).toBe(before);
    } finally {
      window.removeEventListener("location-changed", event);
      window.history.replaceState(null, "", url);
    }
  });
});
