// @vitest-environment jsdom

import { html, render } from "lit";
import { renderCardContent } from "../../src/velair/views/card-content";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { VelairViewHost } from "../../src/velair/host-types";
import { overviewStyles } from "../../src/velair/styles/overview-styles";
import { responsiveStyles } from "../../src/velair/styles/responsive-styles";
import { timelineStyles } from "../../src/velair/styles/timeline-styles";
import { de } from "../../src/velair/translations/de";
import { en } from "../../src/velair/translations/en";
import { es } from "../../src/velair/translations/es";
import { fr } from "../../src/velair/translations/fr";
import { nl } from "../../src/velair/translations/nl";
import { ru } from "../../src/velair/translations/ru";
import { translationTemplate } from "../../src/velair/translations/template";
import type { ScheduleEvent } from "../../src/velair/types";
import {
  overviewTimelineBlockLabel,
  renderEvent,
  renderEventDetails,
  renderNextEvents,
  renderOverviewActiveBoosts,
  renderOverviewSummary,
  renderOverviewTimelineName,
  renderOverviewTimelineTrack,
  renderOverviewTimelines,
  renderOverviewZones,
} from "../../src/velair/views/overview-view";

function host() {
  return {
    _changedNextEventIds: new Set<string>(),
    _formatDateTime: (value: string) => `date:${value}`,
    _formatEventAction: (event: ScheduleEvent) => `${event.temperature} °C`,
    _formatEventMode: (event: ScheduleEvent) => String(event.hvac_mode),
    _formatScheduleTime: (value: string) => `time:${value}`,
    _friendlyEntityName: () => "Office",
    _hvacActionLabel: (action: string) => `action:${action}`,
    _modeLabel: (mode: string) => `mode:${mode}`,
    _nextEventChangeRevision: 1,
    _shortWeekdayName: (weekday: string) => weekday.slice(0, 3),
    _t: (key: string, params?: Record<string, string>) => `${key}${Object.values(params ?? {}).join("")}`,
    _weekdayName: (weekday: string) => weekday,
  } as unknown as VelairViewHost;
}

describe("Overview zone pause actions", () => {
  it("explains the global pause instead of offering to resume the schedule", () => {
    const container = document.createElement("div");
    const entity = "climate.office";
    const start = vi.fn();
    const card = {
      ...host(), _clearOverviewTimelineDetail: vi.fn(),
      _overviewPauseRemoval: { start, pendingRemoval: () => undefined },
      _data: {
        global: { mode: "paused" },
        zones: { [entity]: { enabled: true, schedule: {},
          pauses: [{ action: "turn_off", started_at: "2026-07-21T11:00:00Z" }] } },
        zone_runtime: { [entity]: { state: "paused", manual_adjustment_allowed: false,
          manual_adjustment_unavailable_reason: "scheduler_not_auto" } },
      },
    } as unknown as VelairViewHost;
    const draw = () => render(renderOverviewZones(card, [entity]), container);
    draw();
    expect(container.querySelector('[data-pause-action="resume"]')).toBeNull();
    expect(container.querySelector('[data-pause-action="manage"]')).toBeNull();
    container.querySelector<HTMLButtonElement>('[data-pause-action="remove"]')!.click();
    draw();
    expect(container.querySelector("dialog")).toBeNull();
    expect(container.querySelector(".zone-pause-link")?.getAttribute("aria-label")).toContain("manualUnavailableScheduler");
    expect(start).toHaveBeenCalledWith(entity, entity, card._data!.zones[entity].pauses![0], "zone");
  });

  it("targets the shared group directly from the current selector row", () => {
    const container = document.createElement("div");
    const pause = { action: "turn_off_once", started_at: "2026-07-21T11:00:00Z" };
    const start = vi.fn();
    const group = "group.office";
    const entity = "climate.office";
    const card = {
      ...host(), _clearOverviewTimelineDetail: vi.fn(),
      _overviewPauseRemoval: { start, pendingRemoval: () => undefined },
      _data: {
        member_to_unit: { [entity]: group },
        room_groups: { [group]: { name: "Study", members: [entity, "climate.desk"] } },
        zones: { [group]: { enabled: true, schedule: {}, pauses: [pause] } },
        zone_runtime: { [group]: { state: "paused", manual_adjustment_allowed: false,
          manual_adjustment_unavailable_reason: "zone_paused" } },
      },
    } as unknown as VelairViewHost;
    const draw = () => render(renderOverviewZones(card, [entity]), container);
    const click = (action: string) => {
      container.querySelector<HTMLButtonElement>(`[data-pause-action="${action}"]`)!.click();
      draw();
    };
    draw();
    const selector = container.querySelector(".overview-manual-control > .manual-control-segmented")!;
    expect(selector.nextElementSibling?.classList.contains("manual-control-reason")).toBe(true);
    expect(selector.querySelector("[aria-disabled=true]")?.getAttribute("aria-describedby"))
      .toBe(selector.nextElementSibling?.id);
    click("resume");
    expect(container.querySelector("dialog")).toBeNull();
    expect(container.querySelector(".zone-pause-link")?.getAttribute("aria-label")).toContain("Study");
    expect(container.querySelector(".zone-pause-link")?.getAttribute("title")).toContain("zonePauseGroup");
    expect(start).toHaveBeenCalledWith(entity, group, pause, "zone");
  });
});

describe("overview next events", () => {
  it("passes climate options to the overview timeline action formatter", () => {
    const formatter = vi.fn((event: ScheduleEvent) => event.preset_mode ?? "");
    const timelineHost = { ...host(), _formatEventAction: formatter } as VelairViewHost;
    const label = overviewTimelineBlockLabel(timelineHost, "climate.office", {
      action: "set_climate_options", start: "08:00", preset_mode: "eco",
      fan_mode: "quiet", swing_mode: "vertical", swing_horizontal_mode: "left",
      humidity: 45,
    });
    expect(label).toBe("eco");
    expect(formatter).toHaveBeenCalledWith(expect.objectContaining({
      fan_mode: "quiet", preset_mode: "eco", swing_mode: "vertical",
      swing_horizontal_mode: "left", humidity: 45,
    }));
  });

  it("shows externally executed zones as an informational notice in the scheduler status", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _canResumeScheduler: () => false,
      _controlAction: undefined,
      _data: {
        global: { mode: "auto" },
        operational_status: "running",
        zones: {
          "climate.external": { enabled: true, schedule: {}, execution: { type: "external", provider: "ramses_cc" } },
          "climate.local": { enabled: true, schedule: {} },
        },
      },
      _pauseDurationMinutes: 60,
      _pauseExpirationMs: () => undefined,
    } as unknown as VelairViewHost;

    render(renderOverviewSummary(overviewHost, ["climate.external", "climate.local"]), container);

    const notice = container.querySelector(".overview-external-summary");
    expect(notice?.classList).toContain("external-execution-notice");
    expect(notice?.getAttribute("role")).toBe("status");
    expect(notice?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:information-outline");
    expect(notice?.textContent).toContain("overviewExternalZonesUnaffected1");
    expect(container.querySelector("small.overview-scheduler-detail")).toBeNull();
  });

  it.each(["publishing", "published", "failed"] as const)(
    "shows the compact factual external publication state %s",
    (state) => {
      const container = document.createElement("div");
      const overviewHost = {
        ...host(),
        _data: {
          zones: {
            "climate.office": {
              enabled: true,
              schedule: {},
              execution: { type: "external", provider: "ramses_cc" },
            },
          },
          zone_runtime: {
            "climate.office": {
              state: "externally_managed",
              hvac_mode: "heat",
              manual_adjustment_allowed: false,
              manual_adjustment_unavailable_reason: "external_execution",
            },
          },
          next_events: [{
            action: "set_temperature",
            entity_id: "climate.office",
            hvac_mode: "heat",
            start: "18:00",
            temperature: 20,
            weekday: "friday",
            when: "2026-08-29T18:00:00+02:00",
          }],
          external_execution: {
            systems: [{
              provider: "ramses_cc",
              name: "Evohome via ramses_cc",
              entities: ["climate.office"],
              capabilities: {
                can_publish: true,
                can_import: false,
                supports_profile_schedules: true,
                supported_actions: ["set_temperature"],
                supported_hvac_modes: ["heat"],
                supported_target_types: ["scalar"],
                supported_option_fields: [],
                max_switchpoints_per_day: 6,
                time_step_minutes: 5,
                implicit_midnight_change_counts_toward_limit: true,
              },
            }],
            zones: {
              "climate.office": {
                type: "external",
                provider: "ramses_cc",
                available: true,
                publication: { state, error: state === "failed" ? "controller timeout" : null },
              },
            },
          },
        },
      } as unknown as VelairViewHost;

      render(renderOverviewZones(overviewHost, ["climate.office"]), container);

      const compactKeys = {
        publishing: "overviewExternalStatusPublishing",
        published: "overviewExternalStatusAccepted",
        failed: "overviewExternalStatusFailed",
      } as const;
      const signal = container.querySelector(".overview-external-signal")!;
      const tooltip = signal.querySelector(".inline-help-tooltip")!;
      expect(signal.textContent).toContain("Evohome via ramses_cc");
      expect(signal.textContent).not.toContain(compactKeys[state]);
      expect(signal.classList).toContain("overview-zone-signal");
      expect(signal.classList).toContain(`external-${state === "published" ? "accepted" : state}`);
      expect(signal.querySelector(".overview-external-signal-accent small")?.textContent)
        .toBe("overviewExternalLabel");
      expect(signal.querySelector(":scope > strong")?.textContent).toBe("Evohome via ramses_cc");
      expect(signal.querySelector(".overview-external-state")?.getAttribute("aria-label"))
        .toBe(compactKeys[state]);
      expect(signal.querySelector(".overview-external-state")?.getAttribute("title"))
        .toBe(compactKeys[state]);
      expect(tooltip.textContent).toContain("overviewExternalExecutionDescription");
      expect(tooltip.textContent).not.toContain(`externalPublication_${state}`);
      expect(signal.querySelector(".inline-help")?.getAttribute("aria-label"))
        .toContain("overviewExternalInfoActionEvohome via ramses_cc");
      expect(signal.querySelector(".inline-help")?.classList).not.toContain("compact");
      (signal.querySelector(".inline-help") as HTMLButtonElement).click();
      expect(tooltip.classList).toContain("visible");
      const activity = container.querySelector(".overview-zone-activity")!;
      expect(activity.classList).toContain("state-scheduled");
      expect(activity.textContent).toContain("overviewZoneScheduled");
      expect(activity.textContent).toContain("mode:heat");
      expect(activity.textContent).toContain("overviewZoneNextAt");
      expect(container.querySelector(".manual-control-reason")).toBeNull();
      if (state === "failed") {
        expect(signal.getAttribute("role")).toBe("alert");
        expect(tooltip.textContent).toContain("controller timeout");
      }
      expect(container.textContent).not.toContain("not synced");
      expect(container.querySelector('[role="group"]')).toBeNull();
    },
  );

  it("matches the established Overview signal shape and keeps help viewport-safe", () => {
    const cssText = overviewStyles.cssText;

    expect(cssText).toMatch(/\.overview-zone-signal\s*\{[^}]*border-radius:\s*8px/);
    expect(cssText).toMatch(/\.overview-zone-signal\.overview-external-signal\s*\{[^}]*gap:\s*7px[^}]*min-height:\s*28px[^}]*padding:\s*0 8px 0 0/);
    expect(cssText).toMatch(/\.overview-external-signal-accent\s*\{[^}]*align-self:\s*stretch[^}]*background:\s*var\(--overview-external-accent\)[^}]*padding:\s*4px 8px/);
    expect(cssText).toMatch(/\.overview-external-signal \.overview-external-signal-accent ha-icon\s*\{[^}]*--mdc-icon-size:\s*17px[^}]*height:\s*20px[^}]*width:\s*20px/);
    expect(cssText).toMatch(/\.overview-external-signal \.overview-external-signal-accent small\s*\{[^}]*align-items:\s*center[^}]*display:\s*inline-flex[^}]*font-size:\s*11px[^}]*height:\s*20px/);
    expect(cssText).toMatch(/\.overview-external-signal > strong\s*\{[^}]*font-size:\s*12px[^}]*line-height:\s*1\.3/);
    expect(cssText).toMatch(/\.overview-external-state\s*\{[^}]*background:[^}]*var\(--overview-external-state-color\) 12%[^}]*border:[^}]*var\(--overview-external-state-color\) 34%[^}]*border-radius:\s*50%[^}]*flex:\s*0 0 20px[^}]*height:\s*20px[^}]*width:\s*20px/);
    expect(cssText).toMatch(/\.overview-external-state ha-icon\s*\{[^}]*--mdc-icon-size:\s*13px[^}]*height:\s*13px[^}]*width:\s*13px/);
    expect(cssText).toMatch(/\.overview-zone-profile\s*\{[^}]*gap:\s*7px[^}]*min-height:\s*28px/);
    expect(cssText).toMatch(/\.overview-zone-profile-accent\s*\{[^}]*gap:\s*5px[^}]*padding:\s*4px 8px/);
    expect(cssText).not.toMatch(/\.overview-zone-signal\.overview-external-signal\s*\{[^}]*border-radius:\s*999px/);
  });

  it("shows the effective Profile and timeline for an externally executed zone", () => {
    const container = document.createElement("div");
    const week = (temperature: number) => Object.fromEntries([
      "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    ].map((day) => [day, [{
      start: "00:00", action: "set_temperature", temperature, hvac_mode: "heat",
    }]]));
    const overviewHost = {
      ...host(),
      _currentTimelineNow: () => new Date("2026-07-21T12:00:00+02:00"),
      _formatTemperature: (value: number) => `${value} C`,
      _showOverviewTimelineDetail: () => undefined,
      _data: {
        global: { mode: "auto", active_profile_ids: ["away"] },
        configured_entities: ["climate.office"],
        zones: {
          "climate.office": {
            enabled: true,
            schedule: week(21),
            execution: { type: "external", provider: "ramses_cc" },
          },
        },
        profiles: [{
          key: "away", name: "Away", icon: "mdi:briefcase-outline", color: "#123456",
          zones: {
            "climate.office": { behavior: "schedule", schedule: week(18) },
          },
        }],
        zone_runtime: {
          "climate.office": {
            state: "externally_managed", target_temperature: 18,
            manual_adjustment_allowed: false,
            manual_adjustment_unavailable_reason: "external_execution",
          },
        },
      },
    } as unknown as VelairViewHost;

    render(html`
      ${renderOverviewZones(overviewHost, ["climate.office"])}
      ${renderOverviewTimelines(overviewHost, ["climate.office"])}
    `, container);

    expect(container.querySelector(".overview-zone-profile")?.textContent).toContain("Away");
    expect(container.querySelector(".overview-timeline-name.profiled ha-icon")?.getAttribute("icon"))
      .toBe("mdi:briefcase-outline");
    expect(container.querySelector(".overview-timeline-block")?.getAttribute("title"))
      .toContain("18 °C");
    expect(container.querySelector(".overview-timeline-block")?.getAttribute("title"))
      .not.toContain("21 °C");
    expect(container.querySelector('[role="group"]')).toBeNull();
  });

  it("does not invent a publication state after restart", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {}, execution: { type: "external", provider: "unknown" } } },
        external_execution: {
          systems: [],
          zones: { "climate.office": { type: "external", provider: "unknown", available: false, publication: null } },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    const signal = container.querySelector(".overview-external-signal")!;
    const tooltip = signal.querySelector(".inline-help-tooltip")!;
    expect(signal.textContent).toContain("unknown");
    expect(signal.textContent).not.toContain("overviewExternalStatusUnavailable");
    expect(signal.querySelector(".overview-external-state")?.getAttribute("aria-label"))
      .toBe("overviewExternalStatusUnavailable");
    expect(signal.classList).toContain("external-unavailable");
    expect(signal.getAttribute("role")).toBe("alert");
    expect(tooltip.textContent).not.toContain("overviewExternalProviderUnavailable");
    expect(tooltip.textContent).not.toContain("externalPublication_");
    expect(container.querySelector(".overview-zone-activity")?.classList).toContain("state-scheduled");
    expect(container.querySelector(".manual-control-reason")).toBeNull();
    expect(container.querySelector(".overview-zone-card")?.classList).toContain("state-externally_managed");
    expect(container.querySelector('[role="group"]')).toBeNull();
  });

  it("renders a permanent accessible segmented control and ignores the active option", () => {
    const container = document.createElement("div");
    const enter = vi.fn();
    const resume = vi.fn();
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: {
          "climate.office": {
            state: "scheduled",
            control_mode: "automatic",
            manual_adjustment_allowed: true,
          },
        },
      },
      _manualControlActions: {},
      _enterManualAdjustment: enter,
      _resumeAutomaticControl: resume,
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    const group = container.querySelector('[role="group"]')!;
    const options = [...group.querySelectorAll<HTMLButtonElement>('button')];

    expect(group.getAttribute("aria-label")).toBe("velairControl");
    expect(options.map((option) => option.querySelector("span")?.textContent)).toEqual([
      "overviewControlAutomatic", "overviewControlManual",
    ]);
    expect(options.map((option) => option.querySelector("ha-icon")?.getAttribute("icon"))).toEqual([
      "mdi:calendar-clock", "mdi:hand-back-right-outline",
    ]);
    expect(options.every((option) => option.querySelector("ha-icon")?.getAttribute("aria-hidden") === "true"))
      .toBe(true);
    expect(options.map((option) => option.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    options[0].click();
    expect(resume).not.toHaveBeenCalled();
    options[1].click();
    expect(enter).toHaveBeenCalledWith("climate.office");
  });

  it("resumes from Manual, keeps the active option a no-op, and blocks only migration", () => {
    const renderManual = (reason?: "already_manual" | "temperature_migration") => {
      const container = document.createElement("div");
      const resume = vi.fn();
      const overviewHost = {
        ...host(),
        _data: {
          zones: { "climate.office": { enabled: true, schedule: {} } },
          zone_runtime: {
            "climate.office": {
              state: "paused",
              control_mode: "manual",
              manual_control: { active: true, policy: "until_resumed" },
              manual_adjustment_allowed: false,
              manual_adjustment_unavailable_reason: reason ?? "already_manual",
            },
          },
        },
        _manualControlActions: {},
        _enterManualAdjustment: vi.fn(),
        _resumeAutomaticControl: resume,
      } as unknown as VelairViewHost;
      render(renderOverviewZones(overviewHost, ["climate.office"]), container);
      return { container, resume };
    };

    const normal = renderManual();
    const normalOptions = [...normal.container.querySelectorAll<HTMLButtonElement>('.manual-control-segmented button')];
    normalOptions[1].click();
    expect(normal.resume).not.toHaveBeenCalled();
    normalOptions[0].click();
    expect(normal.resume).toHaveBeenCalledWith("climate.office");

    const migration = renderManual("temperature_migration");
    const automatic = migration.container.querySelector<HTMLButtonElement>('.manual-control-segmented button')!;
    expect(automatic.getAttribute("aria-disabled")).toBe("true");
    expect(automatic.getAttribute("aria-describedby")).toBeTruthy();
    automatic.click();
    expect(migration.resume).not.toHaveBeenCalled();
  });

  it("projects per-entity busy state on both segmented options", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "scheduled", control_mode: "automatic" } },
      },
      _manualControlActions: { "climate.office": "enter" },
    } as unknown as VelairViewHost;
    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    expect([...container.querySelectorAll('.manual-control-segmented button')].map(
      (option) => option.getAttribute("aria-disabled"),
    )).toEqual(["true", "true"]);
    expect(container.querySelector('[role="group"]')?.getAttribute("aria-busy")).toBe("true");
  });

  it("shows the active Manual session policy and expiry for all policies", () => {
    const cases = [
      {
        manual_control: { active: true, policy: "until_next_block", until: "2026-08-20T22:00:00+02:00" },
        expected: "manualSessionNextBlockAtdate:2026-08-20T22:00:00+02:00",
      },
      {
        manual_control: { active: true, policy: "for_duration", duration_minutes: 45, until: "2026-08-20T19:00:00+02:00" },
        expected: "manualSessionDurationUntil45date:2026-08-20T19:00:00+02:00",
      },
      {
        manual_control: { active: true, policy: "until_resumed" },
        expected: "manualSessionUntilResumed",
      },
    ] as const;

    for (const entry of cases) {
      const container = document.createElement("div");
      const overviewHost = {
        ...host(),
        _data: {
          zones: { "climate.office": { enabled: true, schedule: {} } },
          zone_runtime: {
            "climate.office": {
              state: "paused",
              control_mode: "manual",
              manual_control: entry.manual_control,
            },
          },
        },
      } as unknown as VelairViewHost;

      render(renderOverviewZones(overviewHost, ["climate.office"]), container);
      expect(container.querySelector(".manual-control-detail")?.textContent).toContain(entry.expected);
      const options = [...container.querySelectorAll('.manual-control-segmented button')];
      expect(options.map((option) => option.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    }
  });

  it("explains that a next-block session without a future block lasts until resumed", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: {
          "climate.office": {
            state: "paused",
            control_mode: "manual",
            manual_control: { active: true, policy: "until_next_block" },
          },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    expect(container.querySelector(".manual-control-detail")?.textContent)
      .toContain("manualSessionNoNextBlock");
  });

  it("keeps Manual focusable but aria-disabled with an authoritative reason", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: {
          "climate.office": {
            state: "paused",
            control_mode: "automatic",
            manual_adjustment_allowed: false,
            manual_adjustment_unavailable_reason: "zone_paused",
          },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    const manual = container.querySelectorAll('.manual-control-segmented button')[1];
    expect(manual.getAttribute("aria-disabled")).toBe("true");
    expect(manual.getAttribute("aria-describedby")).toBeTruthy();
    expect(container.querySelector(".manual-control-reason")?.textContent)
      .toContain("manualUnavailableZonePause");
  });

  it("shows authoritative zone state and only relevant secondary signals", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} °C`,
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "scheduled", room_temperature: 20, target_temperature: 21, applied_temperature: 21 } },
        room_sensor_assist: { "climate.office": { status: "ready" } },
        comfort: { "climate.office": { enabled: true, condition: "comfortable", air_quality: "good", data_quality: "complete", data_issues: [] } },
      },
    } as unknown as VelairViewHost;
    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    const heading = container.querySelector(".overview-zone-card-heading")!;
    expect([...heading.children].map((node) => node.className)).toEqual([
      "overview-zone-card-name",
      "overview-manual-control",
      "overview-zone-activity state-scheduled",
      "overview-zone-signals",
    ]);
    expect(container.querySelector(".overview-zone-card")).not.toBeNull();
    expect(container.querySelector(".overview-zone-details .overview-zone-metrics")).not.toBeNull();
    expect(container.querySelector(".overview-zone-activity")?.textContent).toContain("overviewZoneScheduled");
    expect(container.querySelector(".overview-zone-activity-eyebrow")).toBeNull();
    expect(container.querySelectorAll(".overview-zone-metric")).toHaveLength(2);
    expect(container.querySelectorAll(".overview-zone-signal")).toHaveLength(2);
    expect(container.querySelector(".comfort-environment.normal")?.textContent)
      .toContain("overviewZoneComfort");
    expect(container.querySelector(".comfort-environment.normal")?.textContent)
      .toContain("comfortConditionComfortable");
    expect(container.querySelector(".comfort-air.normal")?.textContent)
      .toContain("comfortAirQualityGood");
  });

  it("falls back to live climate temperatures when zone runtime is absent", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} °C`,
      hass: {
        states: {
          "climate.office": {
            state: "heat",
            attributes: { current_temperature: 19.5, temperature: 21 },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    const metrics = [...container.querySelectorAll(".overview-zone-metric")].map(
      (node) => node.textContent,
    );
    expect(metrics).toEqual([
      "overviewZoneRoom19.5 °C",
      "overviewZoneTarget21 °C",
    ]);
  });

  it("ignores stale range attributes outside heat/cool mode", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} Â°C`,
      hass: {
        states: {
          "climate.office": {
            state: "heat",
            attributes: {
              current_temperature: 19.5,
              temperature: 21,
              target_temp_low: 18,
              target_temp_high: 24,
            },
          },
        },
      },
      _data: { zones: { "climate.office": { enabled: true, schedule: {} } } },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    const metrics = [...container.querySelectorAll(".overview-zone-metric")].map(
      (node) => node.textContent,
    );
    expect(metrics).toContain("overviewZoneTarget21 Â°C");
    expect(container.textContent).not.toContain("18–24");
  });

  it("does not bypass null temperatures from an authoritative zone runtime", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} °F`,
      hass: {
        states: {
          "climate.office": {
            state: "heat",
            attributes: { current_temperature: 316.4, temperature: 145 },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: {
          "climate.office": {
            state: "idle",
            room_temperature: null,
            target_temperature: null,
            applied_temperature: null,
          },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelectorAll(".overview-zone-metric")).toHaveLength(0);
    expect(container.textContent).not.toContain("316.4");
    expect(container.textContent).not.toContain("145");
  });

  it("does not render empty metrics or Applied without a Target", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} °C`,
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "idle", applied_temperature: 22 } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelectorAll(".overview-zone-metric")).toHaveLength(0);
    expect(container.querySelector(".overview-zone-details")).toBeNull();
  });

  it("does not present the climate target as the Room temperature", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _formatTemperature: (value: number) => `${value} °C`,
      hass: {
        states: {
          "climate.office": {
            state: "cool",
            attributes: { temperature: 24 },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect([...container.querySelectorAll(".overview-zone-metric small")].map(
      (node) => node.textContent,
    )).toEqual(["overviewZoneTarget"]);
  });

  it("shows Applied and signed Room Assist only while assisting", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled", target_temperature: 21, applied_temperature: 22 } },
      room_sensor_assist: { "climate.office": {
        status: "assisting",
        room_temperature: 20,
        climate_temperature: 19,
        target_temperature: 21,
        climate_target_temperature: 22,
        assist_delta: 1,
        direction: "heat",
      } },
    } } as unknown as VelairViewHost;
    render(renderOverviewZones(overviewHost, ["climate.office"]), container);
    expect(container.querySelector(".overview-zone-details .overview-assist-flow")).not.toBeNull();
    expect([...container.querySelectorAll(".overview-assist-group > small, .overview-assist-metric small, .overview-assist-offset small")].map((node) => node.textContent))
      .toEqual([
        "overviewZoneTemperature",
        "overviewZoneClimate",
        "overviewZoneSensor",
        "overviewZoneSetpoint",
        "overviewZoneClimate",
        "overviewZoneScheduledSetpoint",
        "overviewZoneOffset",
      ]);
    expect(container.textContent).not.toContain("overviewZoneBaseTarget");
    expect(container.textContent).not.toContain("overviewZoneAppliedSetpoint");
    expect(container.querySelector(".room-assist")?.textContent).toContain("overviewZoneRoomAssistActive");
    expect(container.querySelector(".room-assist")?.textContent).not.toContain("+1 °C");
  });

  it("shows the signed applied Room Assist offset while holding", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled" } },
      room_sensor_assist: { "climate.office": {
        status: "holding",
        room_temperature: 26,
        climate_temperature: 25,
        target_temperature: 24,
        climate_target_temperature: 22,
        applied_offset: -2,
        assist_delta: 2,
        direction: "heat",
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".overview-assist-offset")?.textContent)
      .toContain("-2 °C");
    expect(container.querySelector(".room-assist")?.textContent).toContain("overviewZoneRoomAssistHolding");
    expect(container.querySelector(".room-assist")?.textContent).not.toContain("-2 °C");
  });

  it("identifies scheduled target protection in the compact Room Assist signal", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value}`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled" } },
      room_sensor_assist: { "climate.office": {
        status: "holding",
        room_temperature: 21,
        climate_temperature: 19,
        target_temperature: 22,
        applied_temperature: 22,
        calculated_temperature: 20,
        scheduled_target_guard: "cooling_floor",
        direction: "cool",
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".room-assist")?.textContent)
      .toContain("overviewZoneRoomAssistGuarded");
  });

  it("shows scheduled and applied Room Assist ranges with their signed shift", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} Â°C`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled" } },
      room_sensor_assist: { "climate.office": {
        status: "assisting",
        room_temperature: 18,
        climate_temperature: 19,
        target_temp_low: 20,
        target_temp_high: 24,
        applied_target_temp_low: 21,
        applied_target_temp_high: 25,
        range_shift: 1,
        applied_offset: 9,
        direction: "heat",
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.textContent).toContain("overviewZoneScheduledRange20–24 Â°C");
    expect(container.textContent).toContain("overviewZoneAppliedRange21–25 Â°C");
    expect(container.querySelector(".overview-assist-offset")?.textContent)
      .toContain("overviewZoneRangeShift+1 Â°C");
    expect(container.textContent).not.toContain("overviewZoneOffset9 Â°C");
  });

  it("keeps a compact status structure without a fixed heading or empty context row", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _data: {
      zones: {
        "climate.office": { enabled: true, schedule: {} },
        "climate.bedroom": { enabled: true, schedule: {} },
      },
      zone_runtime: {
        "climate.office": { state: "boost", until: "2026-07-11T18:00:00Z" },
        "climate.bedroom": { state: "idle" },
      },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office", "climate.bedroom"]), container);

    const badges = [...container.querySelectorAll(".overview-zone-activity")];
    expect(badges).toHaveLength(2);
    expect(badges.every((badge) => badge.querySelector(".overview-zone-activity-icon")
      && badge.querySelector(".overview-zone-activity-copy strong"))).toBe(true);
    expect(badges.every((badge) => !badge.querySelector(".overview-zone-activity-eyebrow"))).toBe(true);
    expect(badges[1].querySelector(".overview-zone-activity-context")).toBeNull();
  });

  it("shows activity, Velair control, HVAC mode, and timing once in the status summary", () => {
    const manualContainer = document.createElement("div");
    const manualHost = {
      ...host(),
      hass: {
        states: {
          "climate.office": {
            state: "off",
            attributes: { hvac_action: "idle" },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "idle", hvac_mode: "off" } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(manualHost, ["climate.office"]), manualContainer);

    const manualActivity = manualContainer.querySelector(".overview-zone-activity");
    expect(manualActivity?.querySelector("strong")?.textContent).toBe("overviewEquipmentOff");
    expect(manualActivity?.querySelector("ha-icon")?.getAttribute("icon"))
      .toBe("mdi:power");
    expect(manualActivity?.querySelector(".overview-zone-activity-context")?.textContent)
      .toBe("overviewEquipmentNoSchedule · mode:off");
    expect(manualContainer.querySelector(".overview-zone-signal.hvac-action")).toBeNull();

    const scheduledContainer = document.createElement("div");
    const scheduledHost = {
      ...host(),
      hass: {
        states: {
          "climate.office": {
            state: "heat",
            attributes: { hvac_action: "heating" },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "scheduled", hvac_mode: "heat" } },
        next_events: [{ entity_id: "climate.office", when: "2026-07-30T16:30:00Z" }],
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(scheduledHost, ["climate.office"]), scheduledContainer);

    const scheduledActivity = scheduledContainer.querySelector(".overview-zone-activity");
    expect(scheduledActivity?.querySelector("strong")?.textContent).toBe("action:heating");
    expect(scheduledActivity?.querySelector(".overview-zone-activity-context")?.textContent)
      .toBe("overviewZoneScheduled · mode:heat");
    expect(scheduledActivity?.querySelector(".overview-zone-activity-detail")?.textContent)
      .toBe("overviewZoneNextAtdate:2026-07-30T16:30:00Z");
  });

  it("uses reported Off rather than stale idle activity without inventing a scheduled cause", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      hass: {
        states: {
          "climate.office": {
            state: "off",
            attributes: { hvac_action: "idle" },
          },
        },
      },
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        zone_runtime: { "climate.office": { state: "scheduled", hvac_mode: "off" } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    const activity = container.querySelector(".overview-zone-activity");
    expect(activity?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:power");
    expect(activity?.querySelector("strong")?.textContent).toBe("overviewEquipmentOff");
    expect(activity?.querySelector(".overview-zone-activity-summary.stacked")).not.toBeNull();
    expect(activity?.querySelector(".overview-zone-activity-context")?.textContent)
      .toBe("overviewZoneScheduled · mode:off");
  });

  it("omits missing Room Assist fields and empty groups without changing field order", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      room_sensor_assist: { "climate.office": {
        status: "assisting",
        room_temperature: 20,
        assist_delta: 1,
        direction: "heat",
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect([...container.querySelectorAll(".overview-assist-group > small")].map((node) => node.textContent))
      .toEqual(["overviewZoneTemperature"]);
    expect([...container.querySelectorAll(".overview-assist-metric small")].map((node) => node.textContent))
      .toEqual(["overviewZoneSensor"]);
    expect(container.querySelector(".overview-assist-offset")?.textContent).toContain("+1 °C");
  });

  it("merges device activity into Now and keeps the remaining secondary signals ordered", () => {
    const container = document.createElement("div");
    const climate = {
      states: {
        "climate.office": {
          state: "heat",
          attributes: { hvac_action: "heating" },
        },
      },
    };
    const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled" } },
      room_sensor_assist: { "climate.office": { status: "assisting", assist_delta: 1, direction: "heat" } },
      comfort: { "climate.office": {
        enabled: true,
        condition: "cold",
        air_quality: "poor",
        data_quality: "partial",
        data_issues: ["humidity_missing"],
      } },
    }, hass: climate } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    const activity = container.querySelector(".overview-zone-activity");
    expect(activity?.classList).toContain("action-heating");
    expect(activity?.querySelector("strong")?.textContent).toBe("action:heating");
    expect(activity?.querySelector(".overview-zone-activity-context")?.textContent)
      .toBe("overviewZoneScheduled");
    expect([...container.querySelectorAll(".overview-zone-signal")].map((node) =>
      ["room-assist", "comfort-environment", "comfort-air", "comfort-data"]
        .find((className) => node.classList.contains(className)),
    )).toEqual(["room-assist", "comfort-environment", "comfort-air", "comfort-data"]);
  });

  it("renders accessible icons and localized values for every live HVAC action", () => {
    const presentations = {
      heating: "mdi:fire",
      cooling: "mdi:snowflake",
      drying: "mdi:water-percent",
      fan: "mdi:fan",
      idle: "mdi:calendar-clock",
      off: "mdi:power",
      preheating: "mdi:radiator",
      defrosting: "mdi:snowflake-melt",
    };

    for (const [action, icon] of Object.entries(presentations)) {
      const container = document.createElement("div");
      const overviewHost = {
        ...host(),
        hass: {
          states: {
            "climate.office": {
              state: action === "off" ? "off" : "heat",
              attributes: { hvac_action: action },
            },
          },
        },
        _data: {
          zones: { "climate.office": { enabled: true, schedule: {} } },
          zone_runtime: { "climate.office": { state: "scheduled" } },
        },
      } as unknown as VelairViewHost;

      render(renderOverviewZones(overviewHost, ["climate.office"]), container);

      const activity = container.querySelector(".overview-zone-activity");
      expect(activity?.classList).toContain(`action-${action}`);
      if (action === "preheating") expect(activity?.classList).toContain("action-heating");
      if (action === "defrosting") expect(activity?.classList).toContain("action-drying");
      expect(activity?.querySelector("ha-icon")?.getAttribute("icon")).toBe(icon);
      expect(activity?.querySelector("strong")?.textContent).toBe(action === "off" ? "overviewEquipmentOff" : `action:${action}`);
      expect(activity?.querySelector(".overview-zone-activity-context")?.textContent)
        .toBe("overviewZoneScheduled");
      expect(activity?.getAttribute("aria-label")).toBe(
        action === "off" ? "overviewEquipmentOff. overviewZoneScheduled. overviewEquipmentUnknownReason" : `action:${action}. overviewZoneScheduled`,
      );
    }
  });

  it("does not infer device activity when HVAC action is invalid or missing", () => {
    for (const action of [undefined, "unknown", "unavailable", 42]) {
      const container = document.createElement("div");
      const overviewHost = {
        ...host(),
        hass: {
          states: {
            "climate.office": {
              state: "heat",
              attributes: { ...(action ? { hvac_action: action } : {}) },
            },
          },
        },
        _data: {
          zones: { "climate.office": { enabled: true, schedule: {} } },
          zone_runtime: { "climate.office": { state: "scheduled" } },
        },
      } as unknown as VelairViewHost;

      render(renderOverviewZones(overviewHost, ["climate.office"]), container);

      const activity = container.querySelector(".overview-zone-activity");
      expect(activity?.className).toBe("overview-zone-activity state-scheduled");
      expect(activity?.querySelector("strong")?.textContent).toBe("overviewEquipmentRequestedmode:heat");
      expect(activity?.querySelector(".overview-zone-activity-context")?.textContent).toBe("overviewZoneScheduled");
      expect(activity?.querySelector(".overview-zone-activity-summary.stacked")).toBeNull();
    }
  });

  it("provides concise manual-state translations alongside HVAC action dictionaries", () => {
    expect(en.overviewZoneManual).toBe("Manual");
    expect(es.overviewZoneManual).toBe("Manual");
    expect(en.overviewControlAutomatic).toBe("Automatic");
    expect(en.overviewControlManual).toBe("Manual");
    expect(es.overviewControlAutomatic).toBe("Automático");
    expect(es.overviewControlManual).toBe("Manual");
    expect(translationTemplate).toHaveProperty("overviewZoneManual");
    expect(translationTemplate).toHaveProperty("overviewControlAutomatic");
    expect(translationTemplate).toHaveProperty("overviewControlManual");
    for (const dictionary of [de, en, es, fr, nl, ru]) {
      expect(dictionary.overviewControlAutomatic.trim()).toBeTruthy();
      expect(dictionary.overviewControlManual.trim()).toBeTruthy();
      expect(dictionary.overviewControlAutomatic).not.toMatch(/\s/);
      expect(dictionary.overviewControlManual).not.toMatch(/\s/);
    }
    for (const action of [
      "heating",
      "cooling",
      "drying",
      "fan",
      "idle",
      "off",
      "preheating",
      "defrosting",
    ] as const) {
      expect(en.hvacActions[action]).toBeTruthy();
      expect(es.hvacActions[action]).toBeTruthy();
      expect(translationTemplate.hvacActions).toHaveProperty(action);
    }
  });

  it("uses restrained activity colors in Now and wraps the remaining secondary signals", () => {
    const cssText = overviewStyles.cssText;

    expect(cssText).toMatch(/\.overview-zone-signals\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(cssText).toMatch(/\.overview-zone-signals\s*\{[^}]*overflow:\s*visible/);
    expect(cssText).toMatch(/\.overview-zone-signal\s*\{[^}]*flex:\s*0 0 auto/);
    expect(cssText).toMatch(/\.overview-zone-signal\s*\{[^}]*white-space:\s*nowrap/);
    expect(cssText).toMatch(/\.overview-zone-card-heading\s*\{[^}]*grid-template-columns:\s*minmax\(150px, \.75fr\) minmax\(0, 1\.5fr\) minmax\(160px, 220px\)/);
    expect(cssText).toMatch(/\.overview-zone-activity\s*\{[^}]*align-self:\s*start[^}]*grid-column:\s*3[^}]*grid-template-columns:\s*minmax\(0, max-content\) 38px[^}]*width:\s*fit-content/);
    expect(cssText).toMatch(/\.overview-zone-activity-summary\s*\{[^}]*display:\s*grid/);
    expect(cssText).toMatch(/\.overview-zone-activity-summary strong\s*\{[^}]*font-size:\s*13px/);
    expect(cssText).toMatch(/\.overview-zone-activity-context,\s*\.overview-zone-activity-separator\s*\{[^}]*font-size:\s*12px/);
    expect(cssText).toMatch(/\.overview-zone-activity-detail\s*\{[^}]*font-size:\s*11px/);
    expect(cssText).not.toMatch(/\.overview-zone-activity-eyebrow/);
    expect(cssText).toMatch(/\.overview-zone-activity\.action-heating \.overview-zone-activity-icon\s*\{[^}]*#e65100/);
    expect(cssText).toMatch(/\.overview-zone-activity\.action-cooling \.overview-zone-activity-icon\s*\{[^}]*#0277bd/);
    expect(cssText).toMatch(/\.overview-zone-activity\.action-drying \.overview-zone-activity-icon,[\s\S]*var\(--primary-color\)/);
    expect(cssText).toMatch(/\.overview-zone-activity\.action-idle \.overview-zone-activity-icon,[\s\S]*var\(--secondary-text-color\)/);
    expect(cssText).not.toMatch(/\.overview-zone-signals\s*\{[^}]*overflow-x:\s*auto/);
    expect(cssText).not.toMatch(/\.overview-zone-signal\.hvac-action/);
    expect(cssText).toMatch(/\.manual-control-segmented\s*\{[^}]*grid-template-columns:\s*repeat\(2, max-content\)[^}]*max-width:\s*100%[^}]*width:\s*fit-content/);
    expect(cssText).toMatch(/\.manual-control-segmented\s*\{[^}]*border:[^}]*color-mix[^}]*overflow:\s*hidden/);
    expect(cssText).toMatch(/\.manual-control-segmented button\s*\{[^}]*background:\s*transparent[^}]*border-radius:\s*0[^}]*line-height:\s*1[^}]*min-height:\s*26px[^}]*white-space:\s*nowrap/);
    expect(cssText).toMatch(/\.manual-control-segmented button\s*\{[^}]*display:\s*inline-flex[^}]*gap:\s*4px/);
    expect(cssText).toMatch(/\.manual-control-segmented button ha-icon\s*\{[^}]*--mdc-icon-size:\s*13px[^}]*color:\s*currentColor/);
    const segmentRule = cssText.match(/\.manual-control-segmented button\s*\{[^}]*\}/)?.[0] ?? "";
    const selectedSegmentRule = cssText.match(/\.manual-control-segmented button\[aria-pressed="true"\]\s*\{[^}]*\}/)?.[0] ?? "";
    expect(segmentRule).toContain("border: 0");
    expect(segmentRule).not.toContain("box-shadow");
    expect(selectedSegmentRule).not.toContain("box-shadow");
    expect(cssText).toMatch(/\.manual-control-segmented button \+ button\s*\{[^}]*border-inline-start:\s*1px solid/);
    expect(cssText).toMatch(/\.manual-control-segmented button\[aria-pressed="true"\]\s*\{[^}]*background:\s*var\(--primary-color\)[^}]*var\(--text-primary-color, var\(--card-background-color\)\)/);
    expect(cssText).toMatch(/\.manual-control-segmented button:not\(\[aria-pressed="true"\]\):not\(\[aria-disabled="true"\]\):hover\s*\{[^}]*color-mix\(in srgb, var\(--primary-color\) 18%/);
    expect(cssText).toMatch(/\.manual-control-segmented button\[aria-pressed="true"\]:not\(\[aria-disabled="true"\]\):hover\s*\{[^}]*color-mix\(in srgb, var\(--primary-color\) 88%/);
    expect(cssText).toMatch(/\.manual-control-segmented button:active:not\(\[aria-disabled="true"\]\)\s*\{[^}]*filter:\s*brightness/);
    expect(cssText).toMatch(/\.manual-control-segmented button\[aria-pressed="true"\]:focus-visible\s*\{[^}]*outline-color:\s*var\(--text-primary-color, var\(--card-background-color\)\)/);
    expect(cssText).toMatch(/\.overview-zone-signals\s*\{[^}]*grid-column:\s*1 \/ -1[^}]*grid-row:\s*2/);
    expect(cssText).toMatch(/@container overview-zone-card \(max-width: 1120px\)[\s\S]*\.overview-manual-control\s*\{[^}]*grid-column:\s*1 \/ -1[^}]*grid-row:\s*2/);
    expect(cssText).toMatch(/@container overview-zone-card \(max-width: 1120px\)[\s\S]*\.overview-zone-signals\s*\{[^}]*grid-column:\s*1 \/ -1[^}]*grid-row:\s*3/);
    expect(cssText).toMatch(/@container overview-zone-card \(max-width: 600px\)[\s\S]*\.overview-zone-card-heading\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(120px, 46%\)/);
    const compactContainerRules = cssText.match(
      /@container overview-zone-card \(max-width: 600px\) \{([\s\S]*?)\n\}/,
    )?.[1] ?? "";
    const compactViewportRules = cssText.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    for (const compactRules of [compactContainerRules, compactViewportRules]) {
      expect(compactRules).toMatch(/\.overview-zone-activity\s*\{[^}]*grid-column:\s*2[^}]*grid-row:\s*1/);
      expect(compactRules).toMatch(/\.overview-zone-activity\s*\{[^}]*grid-template-columns:\s*minmax\(0, max-content\) 38px/);
      expect(compactRules).toMatch(/\.overview-zone-activity\s*\{[^}]*justify-self:\s*end[^}]*max-width:\s*100%[^}]*width:\s*fit-content/);
      expect(compactRules).not.toMatch(/\.overview-zone-activity\s*\{[^}]*(?:^|;)\s*width:\s*100%/);
    }
  });

  it.each([
    ["towards_lower", "overviewZoneRoomAssistTowardsLower"],
    ["towards_upper", "overviewZoneRoomAssistTowardsUpper"],
  ] as const)("shows the active Room Assist hysteresis phase %s", (phase, label) => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "scheduled" } },
      room_sensor_assist: { "climate.office": {
        status: "assisting",
        hysteresis_phase: phase,
        direction: "heat",
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".room-assist")?.textContent).toContain(label);
  });

  it("surfaces environmental comfort and monitored air quality as separate signals", () => {
    const chips = (condition: string, airQuality: string) => {
      const container = document.createElement("div");
      const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } }, zone_runtime: { "climate.office": { state: "idle" } },
        comfort: { "climate.office": { enabled: true, condition, air_quality: airQuality, data_quality: "complete", data_issues: [] } },
      } } as unknown as VelairViewHost;
      render(renderOverviewZones(overviewHost, ["climate.office"]), container);
      return container;
    };
    const environmentIssue = chips("hot_and_humid", "good");
    expect(environmentIssue.querySelector(".comfort-environment.warning")?.textContent)
      .toContain("comfortConditionHotAndHumid");
    expect(environmentIssue.querySelector(".comfort-air.normal")?.textContent)
      .toContain("comfortAirQualityGood");

    const airIssue = chips("comfortable", "poor");
    expect(airIssue.querySelector(".comfort-environment.normal")?.textContent)
      .toContain("comfortConditionComfortable");
    expect(airIssue.querySelector(".comfort-air.error")?.textContent)
      .toContain("comfortAirQualityPoor");
  });

  it("hides Comfort when disabled and hides only unmonitored air quality", () => {
    const renderComfort = (enabled: boolean, airQuality: string) => {
      const container = document.createElement("div");
      const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } }, zone_runtime: { "climate.office": { state: "idle" } },
        comfort: { "climate.office": { enabled, condition: "comfortable", air_quality: airQuality, data_quality: "complete", data_issues: [] } },
      } } as unknown as VelairViewHost;
      render(renderOverviewZones(overviewHost, ["climate.office"]), container);
      return container;
    };

    const disabled = renderComfort(false, "good");
    expect(disabled.querySelector(".comfort-environment")).toBeNull();
    expect(disabled.querySelector(".comfort-air")).toBeNull();

    const noAir = renderComfort(true, "not_monitored");
    expect(noAir.querySelector(".comfort-environment")?.textContent)
      .toContain("comfortConditionComfortable");
    expect(noAir.querySelector(".comfort-air")).toBeNull();
  });

  it("keeps the Comfort condition visible when sensor data is incomplete", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "idle" } },
      comfort: { "climate.office": {
        enabled: true,
        condition: "hot",
        air_quality: "not_monitored",
        data_quality: "partial",
        data_issues: ["humidity_missing"],
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".comfort-environment")?.textContent)
      .toContain("comfortConditionHot");
    expect(container.querySelector(".comfort-data")?.textContent)
      .toContain("overviewZoneSensorIssue");
  });

  it("does not duplicate a no-readings Comfort state with a Data signal", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "idle" } },
      comfort: { "climate.office": {
        enabled: true,
        condition: "no_readings",
        air_quality: "not_monitored",
        data_quality: "unavailable",
        data_issues: ["temperature_missing", "humidity_missing"],
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".comfort-environment.error")?.textContent)
      .toContain("comfortConditionNoReadings");
    expect(container.querySelector(".comfort-data")).toBeNull();
  });

  it("keeps a comfortable condition neutral when only sensor quality needs attention", () => {
    const container = document.createElement("div");
    const overviewHost = { ...host(), _data: {
      zones: { "climate.office": { enabled: true, schedule: {} } },
      zone_runtime: { "climate.office": { state: "idle" } },
      comfort: { "climate.office": {
        enabled: true,
        condition: "comfortable",
        air_quality: "not_monitored",
        data_quality: "partial",
        data_issues: ["co2_missing"],
      } },
    } } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".comfort-environment.normal")).not.toBeNull();
    expect(container.querySelector(".comfort-data.warning")).not.toBeNull();
  });

  it("shows boost, pause, and preconditioning timing", () => {
    const textFor = (runtime: Record<string, unknown>) => {
      const container = document.createElement("div");
      const overviewHost = { ...host(), _formatTemperature: (value: number) => `${value} °C`, _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } }, zone_runtime: { "climate.office": runtime },
      } } as unknown as VelairViewHost;
      render(renderOverviewZones(overviewHost, ["climate.office"]), container);
      return container.textContent ?? "";
    };
    expect(textFor({ state: "boost", until: "2026-07-11T18:00:00Z" })).toContain("overviewZoneUntil");
    expect(textFor({ state: "paused", until: "2026-07-11T18:00:00Z" })).toContain("overviewZoneResumes");
    expect(textFor({ state: "preconditioning", active_from: "2026-07-11T17:00:00Z", target_when: "2026-07-11T18:00:00Z" }))
      .toContain("overviewZoneReadyAtdate:2026-07-11T18:00:00Z");
  });

  it("aligns empty boost and next-event messages beside their icons", () => {
    const container = document.createElement("div");
    const emptyHost = {
      ...host(),
      _data: {
        configured_entities: [],
        next_events: [],
        zones: {},
      },
      _orderedZoneIds: (entityIds: string[]) => entityIds,
    } as unknown as VelairViewHost;

    render(
      html`${renderOverviewActiveBoosts(emptyHost)}${renderNextEvents(emptyHost)}`,
      container,
    );

    const emptyStates = [...container.querySelectorAll(".overview-empty-state")];
    expect(emptyStates).toHaveLength(2);
    expect(
      emptyStates.every(
        (state) =>
          state.querySelector(":scope > ha-icon") !== null &&
          state.querySelector(":scope > .overview-empty-copy .section-label") !== null &&
          state.querySelector(":scope > .overview-empty-copy .overview-muted") !== null,
      ),
    ).toBe(true);
  });

  it("keeps target temperature and mode while showing both preconditioning times", () => {
    const container = document.createElement("div");
    const event: ScheduleEvent = {
      entity_id: "climate.office",
      hvac_mode: "heat",
      start: "08:00",
      temperature: 21,
      target_when: "2026-06-22T08:00:00+02:00",
      weekday: "monday",
      when: "2026-06-22T06:45:00+02:00",
    };

    render(renderEventDetails(host(), event), container);

    expect(container.querySelector(".event-details")?.classList).toContain("preconditioned");
    expect(container.querySelector(".preconditioning-icon")?.getAttribute("title")).toBe("preconditioning");
    expect(container.querySelector(".preconditioning-icon")?.getAttribute("aria-label")).toBe("preconditioning");
    expect(container.querySelector(".preconditioning-start")?.textContent).toContain(
      "date:2026-06-22T06:45:00+02:00",
    );
    expect(container.querySelector(".preconditioning-arrow")?.getAttribute("icon")).toBe("mdi:arrow-left");
    expect(container.querySelector(".target-time")?.textContent).toContain("date:2026-06-22T08:00:00+02:00");
    expect(
      [...container.querySelector(".event-time-flow")!.children].map((element) => element.className),
    ).toEqual([
      "preconditioning-icon",
      "preconditioning-start",
      "preconditioning-arrow",
      "target-time",
    ]);
    expect(container.querySelector(".event-time-sequence small")).toBeNull();
    expect(container.querySelector(".event-target")?.textContent).toBe("21 °C");
    expect(container.querySelector(".event-mode")?.textContent).toBe("heat");
  });
  it("shows the concrete reason once on a nominal overview event", () => {
    const event: ScheduleEvent = { entity_id: "climate.office", hvac_mode: "cool", start: "08:00", temperature: 21,
      weekday: "monday", when: "2026-06-22T08:00:00+02:00", preconditioning_dependency: {
        master_entity_id: "climate.master", reason: "master_missing", reason_detail: "master_state_unknown", result: "blocked",
      } };
    const container = document.createElement("div");
    render(renderEventDetails(host(), event), container);
    expect(container.textContent).toContain("preconditioningMasterStateUnknown");
    expect(container.textContent).not.toContain("preconditioningDependencyMissing");
    expect(container.querySelectorAll(".preconditioning-dependency")).toHaveLength(1);
  });

  it.each(["heat", "cool"])("keeps the master beside its %s climate and reveals its reason on demand", (hvacMode) => {
    const container = document.createElement("div");
    document.body.append(container);
    const viewHost = {
      ...host(),
      _friendlyEntityName: (entityId: string) => entityId === "climate.master" ? "Hall" : "Office",
      _data: {
        configured_entities: ["climate.office", "climate.bedroom"],
        next_events: [
          { entity_id: "climate.office", hvac_mode: hvacMode, temperature: 21, start: "08:00",
            weekday: "monday", when: "2026-06-22T08:00:00+02:00",
            preconditioning_dependency: { master_entity_id: "climate.master", reason: "master_missing",
              reason_detail: "master_preconditioning_disabled", result: "blocked" } },
          { entity_id: "climate.bedroom", hvac_mode: "off", start: "09:00",
            weekday: "monday", when: "2026-06-22T09:00:00+02:00" },
        ],
        zones: {},
      },
      _orderedZoneIds: (entityIds: string[]) => entityIds,
    } as unknown as VelairViewHost;
    try {
      render(renderNextEvents(viewHost), container);
      const identity = container.querySelector('.effective-event[data-entity-id="climate.office"] .effective-event-identity')!;
      expect(identity.querySelector(".overview-climate-name")?.textContent).toBe("Office");
      expect(identity.querySelector(".effective-event-master")?.textContent).toContain("Hall");
      expect(container.querySelector(".preconditioning-dependency")).toBeNull();
      expect(container.querySelectorAll(".effective-event-master")).toHaveLength(1);
      const button = identity.querySelector<HTMLButtonElement>(".effective-event-master button")!;
      const tooltip = identity.querySelector('[role="tooltip"]')!;
      expect(tooltip.textContent).toContain("preconditioningMasterPreconditioningDisabled");
      expect(tooltip.textContent).not.toContain("preconditioningDependencyMissing");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(tooltip.classList.contains("visible")).toBe(false);
      button.click();
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(tooltip.classList.contains("visible")).toBe(true);
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      expect(button.getAttribute("aria-expanded")).toBe("false");
    } finally {
      container.remove();
    }
  });

  it("keeps the compact single time for a normal next event", () => {
    const container = document.createElement("div");
    const event: ScheduleEvent = {
      entity_id: "climate.office",
      hvac_mode: "cool",
      start: "18:00",
      temperature: 24,
      weekday: "monday",
      when: "2026-06-22T18:00:00+02:00",
    };

    render(renderEventDetails(host(), event), container);

    expect(container.querySelector(".event-details")?.classList).not.toContain("preconditioned");
    expect(container.querySelector(".event-time-sequence")).toBeNull();
    expect(container.querySelector(".event-time-single")).not.toBeNull();
    expect(container.querySelector(".event-time-flow")?.textContent).toBe(
      "date:2026-06-22T18:00:00+02:00",
    );
    expect(container.querySelector(".event-time-single .target-time")?.textContent).toBe(
      "date:2026-06-22T18:00:00+02:00",
    );
    expect(container.querySelector(".event-target")?.textContent).toBe("24 °C");
    expect(container.querySelector(".event-mode")?.textContent).toBe("cool");
  });

  it("marks mixed next-event lists so normal times align with precondition targets", () => {
    const container = document.createElement("div");
    const viewHost = {
      ...host(),
      _data: {
        configured_entities: ["climate.office", "climate.bedroom"],
        next_events: [
          {
            entity_id: "climate.office",
            hvac_mode: "heat",
            start: "08:00",
            target_when: "2026-06-22T08:00:00+02:00",
            temperature: 21,
            weekday: "monday",
            when: "2026-06-22T07:00:00+02:00",
          },
          {
            entity_id: "climate.bedroom",
            hvac_mode: "cool",
            start: "18:00",
            temperature: 24,
            weekday: "monday",
            when: "2026-06-22T18:00:00+02:00",
          },
        ],
        zones: {},
      },
      _orderedZoneIds: (entityIds: string[]) => entityIds,
    } as unknown as VelairViewHost;

    render(renderNextEvents(viewHost), container);

    expect(container.querySelector(".event-list")?.classList).toContain("has-preconditioning");
    expect(container.querySelector(".event-time-single .target-time")?.textContent).toContain(
      "date:2026-06-22T18:00:00+02:00",
    );
  });

  it("filters next events to the thermostats selected for this card", () => {
    const container = document.createElement("div");
    const viewHost = {
      ...host(),
      _data: {
        configured_entities: ["climate.office", "climate.bedroom"],
        next_events: [
          {
            entity_id: "climate.office",
            hvac_mode: "heat",
            start: "08:00",
            temperature: 21,
            weekday: "monday",
            when: "2026-06-22T08:00:00+02:00",
          },
          {
            entity_id: "climate.bedroom",
            hvac_mode: "cool",
            start: "18:00",
            temperature: 24,
            weekday: "monday",
            when: "2026-06-22T18:00:00+02:00",
          },
        ],
        zones: {},
      },
      _friendlyEntityName: (entityId: string) => entityId,
      _orderedZoneIds: (entityIds: string[]) => entityIds,
    } as unknown as VelairViewHost;

    render(renderNextEvents(viewHost, ["climate.bedroom"]), container);

    expect(container.textContent).not.toContain("climate.office");
    expect(container.textContent).toContain("climate.bedroom");
  });

  it("marks only an event whose preconditioning time changed", () => {
    const container = document.createElement("div");
    const viewHost = host();
    viewHost._changedNextEventIds.add("climate.office");
    const event: ScheduleEvent = {
      entity_id: "climate.office",
      hvac_mode: "heat",
      start: "08:00",
      target_when: "2026-06-22T08:00:00+02:00",
      temperature: 21,
      weekday: "monday",
      when: "2026-06-22T07:00:00+02:00",
    };

    render(renderEvent(viewHost, event), container);

    expect(container.querySelector(".event-identity")?.textContent).toContain("Office");
    expect(container.querySelector(".event-identity .overview-climate-name")).not.toBeNull();
    expect(container.querySelector(".event")?.classList).not.toContain("next-event-updated");
    expect(container.querySelector(".event-time-flow")?.classList).toContain("next-event-updated");
    expect(container.querySelector(".event-time-flow")?.classList).toContain("update-odd");
  });

  it("filters active boosts to the thermostats selected for this card", () => {
    const container = document.createElement("div");
    const viewHost = {
      ...host(),
      _data: {
        active_overrides: {
          "climate.office": {
            type: "boost",
            temperature: 21,
            until: "2027-06-22T10:00:00+02:00",
          },
          "climate.bedroom": {
            type: "boost",
            temperature: 19,
            until: "2027-06-22T10:00:00+02:00",
          },
        },
        configured_entities: ["climate.office", "climate.bedroom"],
        zones: {
          "climate.office": { enabled: true, schedule: {} },
          "climate.bedroom": { enabled: true, schedule: {} },
        },
      },
      _formatRemaining: () => "1h",
      _formatTemperature: (value: number) => `${value} C`,
      _friendlyEntityName: (entityId: string) => entityId,
      _modeLabel: (mode: string) => mode,
      _orderedZoneIds: (entityIds: string[]) => entityIds,
    } as unknown as VelairViewHost;

    render(renderOverviewActiveBoosts(viewHost, ["climate.office"]), container);

    expect(container.textContent).toContain("climate.office");
    expect(container.textContent).not.toContain("climate.bedroom");
  });
});

describe("overview timeline", () => {
  afterEach(() => vi.useRealTimers());

  it("keeps scheduled and Boost temperatures in the interactive detail of short blocks", () => {
    const container = document.createElement("div");
    const showDetail = vi.fn();
    const now = new Date("2026-12-07T04:30:00Z");
    vi.setSystemTime(now);
    const timelineHost = {
      ...host(),
      hass: { config: { time_zone: "UTC" } },
      _currentTimelineNow: () => now,
      _formatTemperature: (value: number) => `${value} °C`,
      _formatRemaining: () => "15 min",
      _showOverviewTimelineDetail: showDetail,
      _data: {
        global: { mode: "auto" },
        zones: {
          "climate.office": {
            enabled: true,
            schedule: {
              sunday: [{ start: "22:00", action: "set_temperature", temperature: 18.5, hvac_mode: "heat" }],
              monday: [
                { start: "01:30", action: "set_temperature", temperature: 19.5, hvac_mode: "heat" },
                { start: "02:00", action: "set_temperature", temperature: 21, hvac_mode: "heat" },
              ],
            },
            override: { type: "boost", started_at: "2026-12-07T04:15:00Z", until: "2026-12-07T04:45:00Z", temperature: 22.5, hvac_mode: "heat" },
          },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewTimelines(timelineHost, ["climate.office"]), container);

    const timeline = container.querySelector(".overview-timeline-panel.overview-timeline-fit-labels")!;
    expect(timeline.querySelector(".overview-timeline-carry-target")?.textContent).toBe("18.5 °C");
    const scheduled = timeline.querySelector<HTMLButtonElement>(".overview-timeline-block:not(.overview-timeline-carry-over)")!;
    const boost = timeline.querySelector<HTMLButtonElement>(".overview-timeline-boost")!;
    expect(boost.querySelector(".overview-timeline-boost-label")?.textContent).toContain("22.5 °C");
    expect(boost.querySelector('ha-icon[icon="mdi:lightning-bolt"]')).not.toBeNull();
    scheduled.click();
    boost.click();
    expect(showDetail.mock.calls.map(([, detail]) => detail)).toEqual([
      expect.stringContaining("19.5 °C"), expect.stringContaining("22.5 °C"),
    ]);
  });

  it("keeps the boost shimmer inside its responsive block geometry", () => {
    const cssText = overviewStyles.cssText;
    const shimmerRule = cssText.match(
      /\.overview-timeline-boost::before,[\s\S]*?\.overview-timeline-boost::after\s*\{[^}]*\}/,
    )?.[0] ?? "";

    expect(shimmerRule).toContain("inset: 0");
    expect(shimmerRule).toContain("width: auto");
    expect(shimmerRule).toContain("border-radius: inherit");
    expect(shimmerRule).toContain("background-repeat: no-repeat");
    expect(shimmerRule).toContain("background-size: 42% 100%");
    const keyframes = cssText.slice(
      cssText.indexOf("@keyframes velair-overview-boost-bars"),
      cssText.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(keyframes).toMatch(/background-position:\s*-72% 0[\s\S]*background-position:\s*172% 0/);
    expect(keyframes).not.toContain("transform:");
    expect(cssText).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.overview-timeline-boost::before,[\s\S]*animation:\s*none/);
  });

  it("identifies a Manual zone pause with one hand icon and accessible detail", () => {
    const container = document.createElement("div");
    const timelineHost = {
      ...host(),
      _currentTimelineNow: () => new Date("2026-08-21T12:00:00+02:00"),
      _data: {
        global: { mode: "auto" },
        zones: {
          "climate.office": {
            enabled: true,
            schedule: {},
            override: { type: "pause", action: "none", started_at: "2026-08-21T11:00:00+02:00" },
            pauses: [
              { started_at: "2026-08-21T11:00:00+02:00", action: "none", pause_id: "velair.manual_adjustment" },
              { started_at: "2026-08-21T11:30:00+02:00", action: "turn_off", pause_id: "window" },
            ],
          },
        },
        zone_runtime: {
          "climate.office": { state: "paused", control_mode: "manual" },
        },
      },
    } as unknown as VelairViewHost;

    render(html`
      ${renderOverviewTimelineName(timelineHost, "climate.office")}
      ${renderOverviewTimelineTrack(timelineHost, "climate.office", [])}
    `, container);

    const name = container.querySelector(".overview-timeline-name")!;
    const pause = container.querySelector(".overview-timeline-pause")!;
    expect(name.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:hand-back-right-outline");
    expect(pause.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:hand-back-right-outline");
    expect(name.getAttribute("title")).toContain("pauseActive - manualAdjustment");
    expect(pause.getAttribute("aria-label")).toContain("pauseActive - manualAdjustment");
    expect(pause.getAttribute("style")).toContain("left: 0%; width: 100%");
    expect(pause.parentElement?.classList.contains("paused-indefinite")).toBe(true);
    expect(pause.hasAttribute("data-kind")).toBe(false);
    expect(pause.textContent?.trim()).toBe("pauseActive");
    expect(pause.getAttribute("aria-haspopup")).toBe("dialog");
    expect(pause.getAttribute("aria-label")).toContain("zonePauseManualRemains");
    expect(name.getAttribute("title")).toContain("pauseReasons: 2");
    expect(pause.getAttribute("aria-label")).toContain("pauseReasons: 2");
    expect(pause.querySelectorAll("ha-icon")).toHaveLength(1);
  });

  it("keeps ordinary zone and global pauses distinct from Manual adjustment", () => {
    const renderPause = (global: boolean) => {
      const container = document.createElement("div");
      const timelineHost = {
        ...host(),
        _currentTimelineNow: () => new Date("2026-08-21T12:00:00+02:00"),
        _formatRemaining: () => "2h",
        _data: {
          global: global
            ? {
                mode: "paused",
                paused_started_at: "2026-08-21T11:00:00+02:00",
                paused_until: "2026-08-21T14:00:00+02:00",
              }
            : { mode: "auto" },
          zones: {
            "climate.office": {
              enabled: true,
              schedule: {},
              ...(global ? {} : { override: { type: "pause", action: "none" } }),
            },
          },
          zone_runtime: {
            "climate.office": { state: "paused", control_mode: global ? "manual" : "automatic" },
          },
        },
      } as unknown as VelairViewHost;
      render(html`
        ${renderOverviewTimelineName(timelineHost, "climate.office")}
        ${renderOverviewTimelineTrack(timelineHost, "climate.office", [])}
      `, container);
      return container;
    };

    for (const [kind, container] of [["zone", renderPause(false)], ["global", renderPause(true)]] as const) {
      expect(container.querySelector(".overview-timeline-name ha-icon")?.getAttribute("icon"))
        .toBe("mdi:pause-circle");
      expect(container.querySelector(".overview-timeline-pause ha-icon")?.getAttribute("icon"), kind)
        .toBe("mdi:pause");
      expect(container.querySelector(".overview-timeline-name")?.getAttribute("title"))
        .not.toContain("manualAdjustment");
      expect(container.querySelector(".overview-timeline-pause")?.getAttribute("aria-label"))
        .not.toContain("manualAdjustment");
    }
  });

  it("keeps responsive start-edge timeline labels inside their visible block", () => {
    const cssText = responsiveStyles.cssText;

    expect(cssText).toContain("left: var(--overview-timeline-sticky-left, calc(var(--overview-timeline-name-column) + 12px));");
    expect(cssText).toMatch(
      /\.overview-timeline-start-edge \.overview-timeline-block-main\s*\{[^}]*left:\s*var\(--overview-timeline-sticky-left, calc\(var\(--overview-timeline-name-column\) \+ 12px\)\);[^}]*position:\s*sticky/,
    );
  });
  it("keeps editor carry-over informational while Overview carry-over is interactive", () => {
    expect(timelineStyles.cssText).toMatch(
      /\.timeline-block\.timeline-carry-over,[\s\S]*pointer-events:\s*none/,
    );
    expect(timelineStyles.cssText).toMatch(
      /\.overview-timeline-block\.overview-timeline-carry-over\s*\{[^}]*cursor:\s*pointer[^}]*pointer-events:\s*auto/,
    );
  });

  it("uses the shared climate name style", () => {
    const container = document.createElement("div");
    const timelineHost = {
      ...host(),
      _data: { zones: { "climate.office": { enabled: true, schedule: {} } } },
    } as unknown as VelairViewHost;

    render(renderOverviewTimelineName(timelineHost, "climate.office"), container);

    expect(container.querySelector(".overview-timeline-name .overview-climate-name")?.textContent)
      .toBe("Office");
  });

  it("renders a dedicated empty-track label when a climate has no blocks", () => {
    const container = document.createElement("div");
    const timelineHost = {
      _currentTimelineNow: () => new Date("2026-06-22T12:00:00+02:00"),
      _data: {
        zones: {
          "climate.office": {
            enabled: true,
            schedule: {},
          },
        },
      },
      _t: (key: string) => key,
    } as unknown as VelairViewHost;

    render(renderOverviewTimelineTrack(timelineHost, "climate.office", []), container);

    expect(container.querySelector(".overview-timeline-empty")?.textContent).toBe("noBlocks");
  });

  it("renders an interactive carry-over with source, target, and mode details", () => {
    const container = document.createElement("div");
    const showDetail = vi.fn();
    const timelineHost = {
      ...host(),
      _currentTimelineNow: () => new Date("2026-08-04T12:00:00"),
      _formatTemperature: (value: number) => `${value} C`,
      _showOverviewTimelineDetail: showDetail,
      _data: { zones: { "climate.office": { enabled: true, schedule: {} } } },
    } as unknown as VelairViewHost;
    const week = {
      monday: [{ start: "22:00", action: "set_temperature", temperature: 19, hvac_mode: "heat" }],
      tuesday: [{ start: "06:00", action: "set_temperature", temperature: 21 }],
    };

    render(renderOverviewTimelineTrack(
      timelineHost,
      "climate.office",
      week.tuesday,
      week,
      "tuesday",
    ), container);

    const carry = container.querySelector(".overview-timeline-carry-over");
    expect(carry?.tagName).toBe("BUTTON");
    expect(carry?.getAttribute("type")).toBe("button");
    expect(carry?.getAttribute("title")).toContain("timelineContinuesFrommontime:22:00");
    expect(carry?.getAttribute("title")).toContain("19");
    expect(carry?.getAttribute("title")).toContain("heat");
    expect(carry?.getAttribute("aria-label")).toBe(carry?.getAttribute("title"));
    expect(carry?.textContent).toContain("heat");
    expect(carry?.getAttribute("style")).toContain("width: 25%");
    expect(carry?.classList).toContain("overview-timeline-start-edge");
    expect(container.querySelector(".overview-timeline-block:not(.overview-timeline-carry-over)")?.classList)
      .not.toContain("overview-timeline-start-edge");
    expect(container.querySelectorAll("button.overview-timeline-block")).toHaveLength(2);

    (carry as HTMLButtonElement).click();
    expect(showDetail).toHaveBeenCalledWith(
      "climate.office",
      carry?.getAttribute("title"),
      12.5,
      expect.any(Event),
    );
  });

  it("uses one color source across an Everyday timeline and its carry-over", () => {
    const container = document.createElement("div");
    const entityId = "climate.office";
    const config = { action: "set_temperature", temperature: 21, hvac_mode: "heat" };
    const week = {
      monday: [{ start: "22:00", ...config }],
      tuesday: [{ start: "07:00", ...config }, { start: "18:00", ...config }, { start: "22:00", action: "turn_off" }],
    };
    const timelineHost = {
      ...host(),
      _language: () => "en",
      _currentTimelineNow: () => new Date("2026-08-04T12:00:00"),
      _formatTemperature: (value: number) => `${value} C`,
      _data: {
        global: { mode: "auto" },
        zones: { [entityId]: { enabled: true, schedule: week } },
        profiles: [{ key: "winter", zones: { [entityId]: { behavior: "schedule", schedule: week } } }],
        effective_zone_profiles: { [entityId]: "winter" },
        block_presets: [
          { key: "morning", name: "Morning", color: "#A78BFA", config },
          { key: "night", name: "Night", color: "#2266aa", config },
          { key: "off", name: "Off", color: "#d16d47", config: { action: "turn_off" } },
        ],
        resolved_block_metadata: {
          default: { [entityId]: { tuesday: [{ start: "18:00", preset_key: "morning" }] } },
          profiles: { winter: { [entityId]: {
            monday: [{ start: "22:00", preset_key: "night" }],
            tuesday: [{ start: "07:00", preset_key: "morning" }, { start: "18:00" }, { start: "22:00", preset_key: "off" }],
          } } },
        },
      },
    } as unknown as VelairViewHost;
    const everyday = {
      formatTemperature: (value: number) => `${value} °C`,
      labels: "both",
      unit: "°C",
      colors: { enabled: true, unit: "°C", ranges: [{ max: null, color: "#d95f24" }] },
    } as const;
    const renderTrack = (enabled: boolean) => render(renderOverviewTimelineTrack(
      timelineHost, entityId, week.tuesday, week, "tuesday", "Europe/Madrid",
      { ...everyday, colors: { ...everyday.colors, enabled, ranges: [...everyday.colors.ranges] } },
    ), container);
    const attributes = (name: string) => Array.from(
      container.querySelectorAll(".overview-timeline-block"), block => block.getAttribute(name),
    );
    renderTrack(true);
    expect(attributes("data-preset-color")).toEqual([null, null, null, null]);
    expect(attributes("data-setpoint-color")).toEqual(["#d95f24", "#d95f24", "#d95f24", null]);

    renderTrack(false);
    expect(attributes("data-preset-color")).toEqual(["#2266aa", "#a78bfa", null, "#d16d47"]);
    expect(attributes("data-setpoint-color")).toEqual([null, null, null, null]);

    const data = timelineHost._data!;
    timelineHost._data = {
      ...data,
      block_presets: data.block_presets!.map(preset => preset.key === "morning" ? { ...preset, color: undefined } : preset),
    };
    renderTrack(false);
    expect(attributes("data-preset-color")).toEqual(["#2266aa", null, null, "#d16d47"]);
    expect(attributes("data-setpoint-color")).toEqual([null, null, null, null]);
  });

  it("uses Home Assistant time for the selected day, carry-over, and now marker", () => {
    const container = document.createElement("div");
    const timelineHost = {
      ...host(),
      hass: { config: { time_zone: "America/Los_Angeles" } },
      _currentTimelineNow: () => new Date("2026-08-10T00:30:00Z"),
      _data: {
        configured_entities: ["climate.office"],
        global: { mode: "auto", active_profile_ids: [] },
        zones: {
          "climate.office": {
            enabled: true,
            schedule: {
              saturday: [{ start: "23:00", action: "turn_off" }],
              sunday: [{ start: "06:00", action: "set_temperature", temperature: 18 }],
              monday: [{ start: "07:00", action: "set_temperature", temperature: 25 }],
            },
          },
        },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewTimelines(timelineHost, ["climate.office"]), container);

    expect(container.querySelector(".overview-timeline-now-label")?.textContent?.trim()).toBe("17:30");
    expect(container.querySelector(".overview-timeline-carry-over")?.getAttribute("title"))
      .toContain("timelineContinuesFromsattime:23:00");
    expect(container.querySelector(".overview-timeline-block:not(.overview-timeline-carry-over)")?.getAttribute("title"))
      .toContain("time:06:00");
    expect(container.querySelector(".overview-timeline-block:not(.overview-timeline-carry-over)")?.getAttribute("title"))
      .not.toContain("time:07:00");
  });

  it("renders the active profile schedule and identifies affected zones", () => {
    const container = document.createElement("div");
    const week = (start: string, temperature: number) => Object.fromEntries([
      "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    ].map((day) => [day, [{ start, action: "set_temperature", temperature, hvac_mode: "heat" }]]));
    const timelineHost = {
      ...host(),
      _currentTimelineNow: () => new Date("2026-07-21T12:00:00+02:00"),
      _formatTemperature: (value: number) => `${value} C`,
      _modeLabel: (mode: string) => mode,
      _showOverviewTimelineDetail: () => undefined,
      _data: {
        global: { mode: "auto", active_profile_ids: ["away"] },
        configured_entities: ["climate.office"],
        zones: { "climate.office": { enabled: true, schedule: week("08:00", 21) } },
        profiles: [{
          key: "away",
          name: "Away",
          icon: "mdi:briefcase-outline",
          color: "#123456",
          zones: { "climate.office": { behavior: "schedule", schedule: week("09:00", 18) } },
        }],
      },
    } as unknown as VelairViewHost;

    render(renderOverviewTimelines(timelineHost, ["climate.office"]), container);

    expect(container.querySelector(".overview-timeline-name.profiled ha-icon")?.getAttribute("icon"))
      .toBe("mdi:briefcase-outline");
    expect(container.querySelector(".overview-timeline-carry-over")?.getAttribute("title"))
      .toContain("18 °C");
    expect(container.querySelector(".overview-timeline-carry-over")?.getAttribute("title"))
      .not.toContain("21 °C");
    expect(container.querySelector(".overview-timeline-block:not(.overview-timeline-carry-over)")?.getAttribute("title"))
      .toContain("time:09:00");
    expect(container.querySelector(".overview-timeline-block:not(.overview-timeline-carry-over)")?.getAttribute("title"))
      .not.toContain("time:08:00");
  });

  it("lets a temporary override replace the profile marker while keeping the zone badge", () => {
    const container = document.createElement("div");
    const data = {
      global: { mode: "auto", active_profile_ids: ["away"] },
      zones: {
        "climate.office": {
          enabled: true,
          schedule: {},
          override: { type: "boost", temperature: 22, until: "2027-07-21T12:00:00+02:00" },
        },
      },
      profiles: [{
        key: "away",
        name: "Away",
        icon: "mdi:briefcase-outline",
        color: "#123456",
        zones: { "climate.office": { behavior: "pause", action: "none" } },
      }],
      zone_runtime: { "climate.office": { state: "boost" } },
      room_sensor_assist: {
        "climate.office": {
          status: "assisting",
          assist_delta: 1,
          direction: "heat",
        },
      },
      comfort: {
        "climate.office": {
          enabled: true,
          condition: "comfortable",
          air_quality: "good",
          data_quality: "partial",
          data_issues: ["humidity_missing"],
        },
      },
    } as never;
    const timelineHost = {
      ...host(),
      _data: data,
      _formatTemperature: (value: number) => `${value} C`,
      _modeLabel: (mode: string) => mode,
    } as unknown as VelairViewHost;

    render(html`
      ${renderOverviewTimelineName(timelineHost, "climate.office")}
      ${renderOverviewZones(timelineHost, ["climate.office"])}
    `, container);

    expect(container.querySelector(".overview-timeline-name.profiled")).toBeNull();
    expect(container.querySelector(".overview-zone-profile")?.textContent).toContain("Away");
    expect(container.querySelector(".overview-zone-profile")?.parentElement?.classList)
      .toContain("overview-zone-signals");
    expect(container.querySelector(".overview-zone-card-heading")?.firstElementChild?.classList)
      .toContain("overview-zone-card-name");
    expect([...container.querySelector(".overview-zone-signals")!.children].map((element) => element.className))
      .toEqual([
        "overview-zone-profile",
        "overview-zone-signal room-assist normal",
        "overview-zone-signal comfort-environment normal",
        "overview-zone-signal comfort-air normal",
        "overview-zone-signal comfort-data warning",
      ]);
    expect(container.querySelector(".overview-zone-profile ha-icon")?.getAttribute("icon"))
      .toBe("mdi:briefcase-outline");
    expect(container.querySelector(".overview-zone-profile")?.getAttribute("style"))
      .toContain("--overview-profile-accent: #123456");
    expect(container.querySelector(".overview-zone-profile-accent")).not.toBeNull();
    expect(overviewStyles.cssText).toMatch(/\.overview-zone-profile-accent\s*\{[^}]*background:\s*var\(--overview-profile-accent/);
    expect(overviewStyles.cssText).toMatch(/\.overview-zone-profile-accent\s*\{[^}]*align-items:\s*center/);
    expect(overviewStyles.cssText).toMatch(/\.overview-zone-profile\s*\{[^}]*border-radius:\s*8px/);
    expect(overviewStyles.cssText).not.toMatch(/\.overview-zone-profile\s*\{[^}]*border-radius:\s*999px/);
    expect(overviewStyles.cssText).toMatch(/\.overview-timeline-name ha-icon\s*\{[^}]*display:\s*inline-flex/);
    expect(overviewStyles.cssText).toMatch(/\.overview-timeline-name ha-icon\s*\{[^}]*height:\s*100%/);
  });

  it("keeps unverified reading metadata out of the zone overview", () => {
    const container = document.createElement("div");
    const overviewHost = {
      ...host(),
      _data: {
        zones: { "climate.office": { enabled: true, schedule: {} } },
        comfort: { "climate.office": {
          enabled: true,
          condition: "comfortable",
          air_quality: "not_monitored",
          data_quality: "unverified",
          data_issues: ["temperature_unverified"],
        } },
      },
    } as unknown as VelairViewHost;

    render(renderOverviewZones(overviewHost, ["climate.office"]), container);

    expect(container.querySelector(".overview-zone-signal.comfort-data")).toBeNull();
    expect(container.querySelector(".comfort-environment")?.textContent)
      .toContain("comfortConditionComfortable");
  });
});

it.each([
  [19, 24, "19–24 °C"],
  [19, undefined, undefined],
  [25, 19, undefined],
  [Number.NaN, 24, undefined],
])("uses range-only targets without falling back to residual scalar (%s, %s)", (low, high, expected) => {
  const container = document.createElement("div");
  const viewHost = { ...host(), _formatTemperature: (value: number) => value + " °C",
    hass: { states: { "climate.office": { state: "heat", attributes: {
      supported_features: 394, temperature: 22, target_temp_low: low, target_temp_high: high,
    } } } }, _data: { zones: { "climate.office": { enabled: true, schedule: {} } } },
  } as unknown as VelairViewHost;
  render(renderOverviewZones(viewHost, ["climate.office"]), container);
  expect((container.querySelector(".overview-zone-details")?.textContent ?? "")).not.toContain("22 °C");
  if (expected) expect(container.querySelector(".overview-zone-details")?.textContent).toContain(expected);
});

it("shows unavailable physical group members without stale activity or readings while retaining group policy", () => {
  const viewHost = host();
  viewHost.hass = { states: { "climate.valve": { state: "unavailable", attributes: { hvac_action: "heating", current_temperature: 19.3, temperature: 21 } } } } as never;
  viewHost._data = {
    configured_entities: ["climate.valve"], member_to_unit: { "climate.valve": "group.room" },
    zones: { "group.room": { enabled: true, schedule: {} } },
    zone_runtime: { "group.room": { state: "scheduled", room_temperature: 20, target_temperature: 21 } },
    next_events: [{ entity_id: "group.room", when: "2030-01-01T08:00:00Z" }],
  } as never;
  const container = document.createElement("div");
  render(renderOverviewZones(viewHost, ["climate.valve"]), container);
  const activity = container.querySelector(".overview-zone-activity")!;
  expect(activity.textContent).toContain("roomGroupUnavailable");
  expect(activity.textContent).toContain("overviewZoneScheduled");
  expect(activity.textContent).toContain("overviewZoneNextAt");
  expect(activity.textContent).not.toContain("action:heating");
  expect(container.textContent).not.toContain("19.3");
});


describe("physical next events for room groups", () => {
  function groupedHost(phase = "scheduled") {
    const event = { entity_id: "group.room", weekday: "monday", start: "08:00", when: "2030-01-07T07:00:00Z", target_when: "2030-01-07T08:00:00Z", temperature: 21, hvac_mode: "heat" };
    return {
      ...host(),
      _data: {
        configured_entities: ["climate.a", "climate.b", "climate.other"],
        control_units: ["group.room", "climate.other"],
        room_groups: { "group.room": { name: "Room", members: ["climate.b", "climate.a"] } },
        member_to_unit: { "climate.a": "group.room", "climate.b": "group.room" },
        zones: {}, next_events: [],
        next_effective_events: [{ entity_id: "group.room", phase, source: phase === "scheduled" ? "weekly_schedule" : "planned_return", when: event.when, event, weekly_event: event, return_at: event.target_when }],
      },
      _friendlyEntityName: (id: string) => id === "group.room" ? "Room" : id,
      _openNextEventSchedule: vi.fn(),
    } as unknown as VelairViewHost;
  }
  it.each(["scheduled", "preparation", "arrival", "suspended"])("projects %s per member while retaining a single authoritative group event", phase => {
    const viewHost = groupedHost(phase);
    const before = JSON.stringify(viewHost._data);
    const container = document.createElement("div");
    render(renderNextEvents(viewHost), container);
    const rows = [...container.querySelectorAll<HTMLElement>(".effective-event")];
    expect(rows.map(row => row.dataset.entityId)).toEqual(["climate.b", "climate.a"]);
    expect(rows.every(row => row.dataset.controlUnitId === "group.room" && row.dataset.phase === phase)).toBe(true);
    expect(rows.every(row => row.querySelector(".overview-group-ownership")?.textContent?.includes("Room"))).toBe(true);
    expect(container.querySelectorAll('[id="next-event-climate.a"]')).toHaveLength(1);
    expect(container.querySelectorAll('[id="next-event-climate.b"]')).toHaveLength(1);
    expect(JSON.stringify(viewHost._data)).toBe(before);
  });
  it.each([{ selected: ["climate.a"] }, { selected: ["group.room"] }])("honors physical or group filters $selected", ({ selected }) => {
    const container = document.createElement("div");
    render(renderNextEvents(groupedHost(), selected), container);
    const ids = [...container.querySelectorAll<HTMLElement>(".effective-event")].map(row => row.dataset.entityId);
    expect(ids).toEqual(selected[0] === "climate.a" ? ["climate.a"] : ["climate.b", "climate.a"]);
  });
  it("opens shared programming through the existing navigation action and retains owner update highlighting", () => {
    const viewHost = groupedHost();
    viewHost._changedNextEventIds.add("group.room");
    const container = document.createElement("div");
    render(renderNextEvents(viewHost), container);
    const row = container.querySelector('[data-entity-id="climate.a"]')!;
    const button = row.querySelector<HTMLButtonElement>("button.effective-event-schedule")!;
    expect(button.type).toBe("button");
    expect(button.getAttribute("aria-label")).toContain("climate.a");
    button.click();
    expect(viewHost._openNextEventSchedule).toHaveBeenCalledWith("climate.a", "monday", undefined);
    expect(row.querySelector(".next-event-updated")).not.toBeNull();
    expect(row.querySelector(".target-time")?.textContent).toContain("2030-01-07T08:00:00Z");
  });
  it("keeps an explicit member filter in a dashboard card even when shared selectors resolve its group", () => {
    const base = groupedHost();
    const viewHost = {
      ...base,
      _data: { ...base._data, temperature_migration: { required: false } },
      _config: { view: "overview-events", entities: ["climate.a"] },
      _effectiveView: () => "overview-events",
      _hasExternalConfig: true,
      _orderedZoneIds: (ids: string[]) => ids,
      _visibleZoneIds: () => ["group.room"],
    } as unknown as VelairViewHost;
    const container = document.createElement("div");
    render(renderCardContent(viewHost), container);
    expect([...container.querySelectorAll<HTMLElement>(".effective-event")].map(row => row.dataset.entityId)).toEqual(["climate.a"]);
  });
  it("passes the planned-return destination mode when opening its shared programming", () => {
    const viewHost = groupedHost("preparation");
    viewHost._data!.next_effective_events![0].mode_id = "home";
    const container = document.createElement("div");
    render(renderNextEvents(viewHost), container);
    container.querySelector<HTMLButtonElement>('[data-entity-id="climate.a"] .effective-event-schedule')!.click();
    expect(viewHost._openNextEventSchedule).toHaveBeenCalledWith("climate.a", "monday", "home");
  });
  it("separates climate titles from the shared group subtitle in events and today's timeline", () => {
    const viewHost = groupedHost();
    const groupName = "A long shared room group name";
    viewHost._friendlyEntityName = (id: string) => id === "group.room" ? groupName : "Physical climate";
    const events = document.createElement("div");
    const timeline = document.createElement("div");
    render(renderNextEvents(viewHost, ["climate.a"]), events);
    render(renderOverviewTimelineName(viewHost, "climate.a"), timeline);
    for (const container of [events, timeline]) {
      const identity = container.querySelector(".overview-climate-identity")!;
      expect(identity.querySelector(".overview-climate-name")?.textContent).toBe("Physical climate");
      const subtitle = identity.querySelector(".overview-group-subtitle")!;
      expect(subtitle.textContent).toBe(groupName);
      expect(subtitle.getAttribute("title")).toContain(groupName);
      expect(identity.firstElementChild?.nextElementSibling).toBe(subtitle);
    }
    // Event spans are secondary 12px text. Keep the original strong title so
    // that generic event styling cannot also dim/shrink the climate name.
    expect(events.querySelector(".effective-event-schedule > strong.overview-climate-name")?.textContent)
      .toBe("Physical climate");
    expect(events.querySelector(".effective-event-schedule > span.overview-climate-name")).toBeNull();
    expect(timeline.querySelector(".overview-timeline-name")?.getAttribute("title")).toContain(groupName);
  });
  it("does not manufacture group rows when the authoritative projection is empty", () => {
    const viewHost = groupedHost();
    viewHost._data!.next_effective_events = [];
    const container = document.createElement("div");
    render(renderNextEvents(viewHost), container);
    expect(container.querySelector(".effective-event")).toBeNull();
  });
});
