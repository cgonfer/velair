import { describe, expect, it } from "vitest";
import { everydayDurationMinutes, everydayDurationValue } from "../../src/velair/domain/everyday-climate";

describe("Everyday climate duration", () => {
  it("accepts fractional hours typed with either decimal separator", () => {
    expect(everydayDurationMinutes("1,5", "hours")).toBe(90);
    expect(everydayDurationMinutes(".5", "hours")).toBe(30);
  });

  it("preserves integer-minute durations when switching to localized hours", () => {
    for (const minutes of [1, 21, 59, 61, 10079, 10080]) {
      expect(everydayDurationMinutes(everydayDurationValue(minutes, "hours", "es"), "hours")).toBe(minutes);
      expect(everydayDurationValue(minutes, "minutes", "es")).toBe(String(minutes));
    }
  });

  it("rejects amounts below one minute, above a week, and fractional minutes", () => {
    expect(everydayDurationMinutes("0,01", "hours")).toBeUndefined();
    expect(everydayDurationMinutes("168.001", "hours")).toBeUndefined();
    expect(everydayDurationMinutes("1.5", "minutes")).toBeUndefined();
    expect(everydayDurationMinutes("1e2", "minutes")).toBeUndefined();
    expect(everydayDurationMinutes("", "hours")).toBeUndefined();
  });
});
