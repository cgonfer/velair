// @vitest-environment jsdom

import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";

import { scheduleSavedMessage } from "../../src/velair/domain/schedule-issues";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate, weekdayName } from "../../src/velair/i18n";
import type { ScheduleIssue } from "../../src/velair/types";
import { VelairPanel } from "../../src/velair/views/panel";
import { renderScheduleIssueNotice, renderScheduleIssues } from "../../src/velair/views/schedule-issues";

const base: ScheduleIssue = {
  source: "profile", profile_key: "winter", entity_id: "climate.room",
  weekday: "monday", start: "06:00", code: "temperature_out_of_range",
  field: "target_temp_low", value: 14.5, minimum: 16, maximum: 26, unit: "°C",
};

function panel(issues?: ScheduleIssue[]) {
  const data = {
    schedule_issues: issues,
    profiles: [{ key: "winter", name: "Winter" }, { key: "guest", name: "Guest" }],
    templates: [{ key: "early", name: "Early" }],
    block_presets: [{ key: "eco", name: "Economy" }],
  };
  const host = {
    _data: data, _language: () => "es", _t: translate.bind(null, "es"),
    _weekdayName: weekdayName.bind(null, "es"), _openResourceUsage: vi.fn(), _editPreset: vi.fn(),
    _draft: [{ ...base, value: 12 }],
  } as unknown as VelairViewHost;
  const diagnostics = document.createElement("section");
  const schedules = document.createElement("section");
  render(renderScheduleIssues(host), diagnostics);
  render(renderScheduleIssueNotice(host), schedules);
  return { host, data, diagnostics, schedules };
}

customElements.define("repair-test-panel", VelairPanel);

afterEach(() => {
  document.body.replaceChildren();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("repair saved targets in the panel", () => {
  it("counts affected blocks once across dual fields, duplicate reports and separate profiles", () => {
    const high: ScheduleIssue = { ...base, field: "target_temp_high", value: 28 };
    const issues = [
      base, high, { ...high }, { ...high, weekday: "friday" }, { ...base, weekday: "friday" },
      { ...base, profile_key: "guest" },
    ];
    const { diagnostics, schedules, host } = panel(issues);
    const rows = diagnostics.querySelectorAll(".schedule-issue-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Winter");
    expect(rows[0].textContent).toContain("14,5 °C");
    expect(rows[0].textContent).toContain("28 °C");
    expect(rows[0].textContent).toContain("06:00");
    for (const day of ["monday", "friday"]) {
      expect(rows[0].textContent).toContain(weekdayName("es", day));
    }
    expect(rows[1].textContent).toContain("Guest");
    expect(rows[1].textContent).not.toContain("28 °C");
    const count = translate("es", "scheduleIssueMultiple", { count: 3 });
    expect(count).toContain("3");
    expect(schedules.textContent).toContain(count);
    expect(diagnostics.textContent).toContain(count);
    expect(scheduleSavedMessage("Saved", issues, host._t)).toContain(count);
    rows[1].querySelector("button")!.click();
    expect(host._openResourceUsage).toHaveBeenCalledWith(
      expect.objectContaining({ source: "profile", profile_key: "guest", weekday: "monday" }),
    );
  });

  it("routes identical targets to their own preset, shared template or local hours binding", () => {
    const linked: ScheduleIssue = { ...base, template_key: "early", slot_id: "first", template_link_mode: "full" };
    const { diagnostics, host, data } = panel([
      { ...linked, preset_key: "eco" }, { ...linked, weekday: "tuesday" },
      { ...linked, weekday: "wednesday", template_link_mode: "hours" },
    ]);
    const buttons = diagnostics.querySelectorAll("button");
    expect(buttons).toHaveLength(3);
    buttons.forEach(button => button.click());
    expect(host._editPreset).toHaveBeenCalledExactlyOnceWith("eco");
    expect(host._openResourceUsage).toHaveBeenCalledWith(expect.objectContaining({
      weekday: "tuesday", template_key: "early", template_link_mode: "full", slot_id: "first",
    }));
    expect(host._openResourceUsage).toHaveBeenCalledWith(expect.objectContaining({
      weekday: "wednesday", profile_key: "winter", template_link_mode: "hours", slot_id: "first",
    }));
    data.schedule_issues = [];
    buttons.forEach(button => button.click());
    expect(host._editPreset).toHaveBeenCalledTimes(1);
    expect(host._openResourceUsage).toHaveBeenCalledTimes(2);
  });

  it("keeps a dirty editor mounted on cancel, then opens Diagnostics and routes a full link to Templates", async () => {
    window.history.replaceState(null, "", "/velair/schedules/profiles");
    const root = document.createElement("repair-test-panel") as VelairPanel;
    document.body.append(root);
    await root.updateComplete;
    const card = () => root.shadowRoot!.querySelector("velair-panel-card")!;
    const original = card();
    const issue: ScheduleIssue = { ...base, template_key: "early", slot_id: "first", template_link_mode: "full" };
    const { schedules } = panel([issue]);
    original.append(schedules);
    original.dispatchEvent(new CustomEvent("velair-dirty-changed", { detail: { dirty: true } }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    schedules.querySelector("button")!.click();
    await root.updateComplete;
    expect(confirm).toHaveBeenCalledOnce();
    expect(card()).toBe(original);
    expect(window.location.pathname).toBe("/velair/schedules/profiles");
    confirm.mockReturnValue(true);
    schedules.querySelector("button")!.click();
    await root.updateComplete;
    expect(window.location.pathname).toBe("/velair/diagnostics");
    card().dispatchEvent(new CustomEvent("velair-open-resource-usage", { detail: issue }));
    await root.updateComplete;
    expect(window.location.pathname).toBe("/velair/templates/templates");
    expect(card()).toHaveProperty("resourceUsage", issue);
  });

  it("keeps notices and post-save feedback clear for a clean snapshot or older backend despite a draft", () => {
    for (const issues of [undefined, []]) {
      const { diagnostics, schedules, host } = panel(issues);
      expect(diagnostics.textContent).toBe("");
      expect(schedules.textContent).toBe("");
      expect(scheduleSavedMessage("Saved", issues, host._t)).toBe("Saved");
    }
  });
});
