import { describe, expect, it } from "vitest";
import { activeQuickBoost, quickBoostTiming, type QuickBoostDraft } from "../../src/velair/controllers/everyday-quick-boost";
import { everydayQuickBoostInitialMinutes, everydayQuickBoostSettings, quickBoostFirstStop } from "../../src/velair/domain/everyday-climate";

describe("Quick Boost timing", () => {
  const startedAt = "2026-07-14T09:00:00.123456Z";
  const until = "2026-07-14T12:00:00.123456Z";
  const settings = { min_minutes: 10, max_minutes: 120, step_minutes: 10 };
  it("preserves an existing deadline outside the slider limits and validates new durations separately", () => {
    const active = activeQuickBoost({ started_at: startedAt, until }, Date.parse(startedAt));
    const draft: QuickBoostDraft = {
      active, entityId: "climate.lounge", mode: "heat", automatic: true, source: {} as HTMLElement,
      unit: "climate.lounge", members: ["climate.lounge"],
      target: { kind: "single", temperature: 21 }, initialTarget: { kind: "single", temperature: 20 },
      duration: { hours: "3", minutes: "0" }, initialMinutes: 180, sliderMinutes: 180,
    };
    expect(quickBoostTiming(draft, settings)).toEqual({ kind: "keep-end", until });
    expect(quickBoostTiming({ ...draft, duration: { hours: "2", minutes: "1" } }, settings)).toBeUndefined();
    expect(quickBoostTiming({ ...draft, duration: { hours: "1", minutes: "1" } }, settings))
      .toEqual({ kind: "duration", minutes: 61 });
  });

  it("cannot edit an expired or incomplete override", () => {
    expect(activeQuickBoost({ started_at: startedAt, until }, Date.parse(until))).toBeUndefined();
    expect(activeQuickBoost({ until }, Date.parse(startedAt))).toBeUndefined();
    expect(activeQuickBoost({ started_at: startedAt }, Date.parse(startedAt))).toBeUndefined();
  });
});

describe("Quick Boost initial minutes", () => {
  it.each([[undefined, 240, 10], [0, 5, 5], [0, 45, 10], [7, 45, 7], [5, 5, 5], [0, 0, 0]])(
    "derives the first stop from minimum %s and maximum %i without changing the saved bounds", (min, max, expected) => {
      const settings = everydayQuickBoostSettings({ everyday_quick_boost: { min_minutes: min, max_minutes: max, step_minutes: 10 } });
      expect(quickBoostFirstStop(settings)).toBe(expected);
      expect(settings.min_minutes).toBe(min ?? 0);
      expect(everydayQuickBoostInitialMinutes(settings, 0)).toBe(Math.min(max, min || 1));
    },
  );

  it("keeps the overlay implicit and preserves an explicit opt-out from automatic closing", () => {
    const overlay = everydayQuickBoostSettings({ everyday_quick_boost: { presentation: "overlay", auto_close_seconds: 0 } });
    expect(overlay.presentation).toBeUndefined();
    expect(overlay.auto_close_seconds).toBe(0);
    const expanded = everydayQuickBoostSettings({ everyday_quick_boost: { ...overlay, presentation: "expandable" } });
    expect(expanded).toMatchObject({ presentation: "expandable", auto_close_seconds: 0 });
  });

  it.each([0, 1, 5, 10, 15, 30, 37, 60, 299, 300])("keeps a valid inactivity delay (%s)", auto_close_seconds => {
    const settings = everydayQuickBoostSettings({ everyday_quick_boost: { auto_close_seconds } });
    expect(settings.auto_close_seconds).toBe(auto_close_seconds);
  });

  it.each([-5, 0.5, 10.1, 301, Infinity, Number.NaN, "5", null, false])("ignores unsupported inactivity delays (%s)", value => {
    const settings = everydayQuickBoostSettings({ everyday_quick_boost: { auto_close_seconds: value as number } });
    expect(settings.auto_close_seconds).toBeUndefined();
  });

  it("keeps the legacy hour implicit when the range is changed", () => {
    const short = everydayQuickBoostSettings({ everyday_quick_boost: { max_minutes: 25 } });
    expect(short).not.toHaveProperty("initial_minutes");
    expect(everydayQuickBoostInitialMinutes(short)).toBe(25);
    const wide = everydayQuickBoostSettings({ everyday_quick_boost: { ...short, max_minutes: 180 } });
    expect(everydayQuickBoostInitialMinutes(wide)).toBe(60);
  });

  it.each([0, -4, 1.25, NaN, Infinity, "45", null])("ignores an invalid saved duration (%s)", value => {
    const settings = everydayQuickBoostSettings({ everyday_quick_boost: { initial_minutes: value as number } });
    expect(everydayQuickBoostInitialMinutes(settings)).toBe(60);
  });

  it.each([[1, 5], [45, 45], [100, 92]])("normalizes %i minutes independently of the slider step", (initial, expected) => {
    const saved = { initial_minutes: initial, min_minutes: 5, max_minutes: 92, step_minutes: 15 };
    const settings = everydayQuickBoostSettings({ everyday_quick_boost: saved });
    expect(settings.initial_minutes).toBe(expected);
    expect(everydayQuickBoostInitialMinutes(settings)).toBe(expected);
    expect(saved.initial_minutes).toBe(initial);
  });
});
