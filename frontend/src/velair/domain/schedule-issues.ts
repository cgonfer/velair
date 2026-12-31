import type { ScheduleIssue } from "../types";
import type { TranslationKey } from "../translations";

interface IssueGroup {
  issue: ScheduleIssue;
  days: string[];
  targets: ScheduleIssue[];
}

interface IssueSummary {
  count: number;
  groups: IssueGroup[];
}

// A schedule response is replaced, never mutated, by the panel session.
// Keep regrouping off unrelated climate and diagnostics updates.
const snapshots = new WeakMap<ScheduleIssue[], IssueSummary>();

export function scheduleIssueSummary(issues?: ScheduleIssue[]): IssueSummary | undefined {
  if (!issues?.length) return;
  const cached = snapshots.get(issues);
  if (cached) return cached;
  const blocks = new Map<string, Map<string, ScheduleIssue>>();
  for (const issue of issues) {
    const key = JSON.stringify([issue.source, issue.profile_key, issue.entity_id, issue.weekday, issue.start]);
    let fields = blocks.get(key);
    if (!fields) blocks.set(key, fields = new Map());
    fields.set(issue.field, issue);
  }
  const groups = new Map<string, IssueGroup>();
  for (const fields of blocks.values()) {
    const targets = [...fields.values()].sort((a, b) =>
      Number(a.field === "target_temp_high") - Number(b.field === "target_temp_high"));
    const issue = targets[0];
    const key = JSON.stringify([issue.source, issue.profile_key, issue.entity_id, issue.start, issue.hvac_mode,
      issue.preset_key, issue.template_key, issue.template_link_mode, issue.slot_id,
      targets.map(t => [t.field, t.value, t.minimum, t.maximum, t.unit])]);
    const existing = groups.get(key);
    if (existing) existing.days.push(issue.weekday);
    else groups.set(key, { issue, days: [issue.weekday], targets });
  }
  const result = { count: blocks.size, groups: [...groups.values()] };
  snapshots.set(issues, result);
  return result;
}

export function scheduleIssueMessage(count: number, t: (key: TranslationKey, fields?: Record<string, number>) => string) {
  return count === 1 ? t("scheduleIssueSingle") : t("scheduleIssueMultiple", { count });
}

export function scheduleSavedMessage(message: string, issues: ScheduleIssue[] | undefined,
  t: (key: TranslationKey, fields?: Record<string, number>) => string) {
  const summary = scheduleIssueSummary(issues);
  return summary ? `${message}. ${scheduleIssueMessage(summary.count, t)}` : message;
}
