// @vitest-environment jsdom
import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import { scheduleIssueSummary, scheduleSavedMessage } from "../../src/velair/domain/schedule-issues";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate, weekdayName } from "../../src/velair/i18n";
import type { ScheduleIssue } from "../../src/velair/types";
import { renderScheduleIssueNotice, renderScheduleIssues } from "../../src/velair/views/schedule-issues";

const saturday: ScheduleIssue = {
  source: "profile", profile_key: "winter", entity_id: "climate.room", weekday: "saturday",
  start: "01:00", code: "temperature_out_of_range", field: "temperature", value: 14,
  minimum: 16, maximum: 31, unit: "°C", hvac_mode: "heat",
};
const sunday = { ...saturday, weekday: "sunday" };

function fixture(issues: ScheduleIssue[]) {
  return {
    _data: { schedule_issues: issues, profiles: [{ key: "winter", name: "Winter" }] },
    _language: () => "en",
    _weekdayName: (day: string) => weekdayName("en", day),
    _t: translate.bind(null, "en"),
    _modeLabel: () => "Heat",
    _openResourceUsage: vi.fn(),
    _editPreset: vi.fn(),
  } as unknown as VelairViewHost;
}

describe("saved schedule issues", () => {
  it("counts distinct blocks, grouping matching days but not different HVAC modes", () => {
    const issues = [saturday, { ...saturday }, sunday, { ...sunday, weekday: "friday", hvac_mode: "cool" }];
    const summary = scheduleIssueSummary(issues);
    expect(scheduleIssueSummary(issues)).toBe(summary);
    expect(summary?.count).toBe(3);
    expect(summary?.groups.map(g => g.days)).toEqual([["saturday", "sunday"], ["friday"]]);
    expect(scheduleSavedMessage("Profile saved", issues, translate.bind(null, "en"))).toContain("3 saved blocks");
    expect(scheduleSavedMessage("Profile saved", [], translate.bind(null, "en"))).toBe("Profile saved");
  });

  it("keeps both invalid range endpoints in one row and resolves them on the next save", () => {
    const host = fixture([
      { ...saturday, field: "target_temp_low" },
      { ...saturday, field: "target_temp_high", value: 35 },
    ]);
    const root = document.createElement("div");
    render(renderScheduleIssues(host), root);
    expect(root.querySelectorAll(".schedule-issue-row")).toHaveLength(1);
    for (const text of ["1 saved block", "Winter", "Saturday", "01:00", "Heat", "Lower target: 14 °C", "Upper target: 35 °C", "16–31 °C"]) {
      expect(root.textContent).toContain(text);
    }
    host._data!.schedule_issues = [];
    render(renderScheduleIssues(host), root);
    expect(root.querySelector("details")).toBeNull();
  });

  it("opens the first affected day and routes inherited presets to their shared editor", () => {
    const host = fixture([saturday, sunday]);
    const root = document.createElement("div");
    render(renderScheduleIssues(host), root);
    expect(root.textContent).toContain("Saturday, Sunday");
    root.querySelector("button")!.click();
    expect(host._openResourceUsage).toHaveBeenCalledWith(saturday);
    host._data!.schedule_issues = [{ ...saturday, preset_key: "warm", template_key: "night", template_link_mode: "full" }];
    host._data!.block_presets = [{ key: "warm", name: "Warm nights", config: { temperature: 14 } }];
    render(renderScheduleIssues(host), root);
    expect(root.textContent).toContain("Warm nights");
    root.querySelector("button")!.click();
    expect(host._editPreset).toHaveBeenCalledWith("warm");
    expect(host._openResourceUsage).toHaveBeenCalledTimes(1);
  });

  it("offers navigation through the panel only while saved issues exist", () => {
    const root = document.createElement("div");
    const open = vi.fn();
    root.addEventListener("velair-open-schedule-issues", open);
    const host = fixture([saturday]);
    render(renderScheduleIssueNotice(host), root);
    root.querySelector("button")!.click();
    expect(open).toHaveBeenCalledOnce();
    host._data!.schedule_issues = [];
    render(renderScheduleIssueNotice(host), root);
    expect(root.textContent).toBe("");
  });
});
