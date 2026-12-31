import { describe, expect, it } from "vitest";
import {
  everydayInformationRows, MAX_INFORMATION_ROWS, mergeInformationRow, moveInformationItem, savedInformationRows,
} from "../../src/velair/domain/everyday-information";
import type { EverydayInformationItem, VelairCardConfig } from "../../src/velair/types";

const custom = (rows: unknown) => everydayInformationRows({
  everyday_information_layout: "custom", everyday_information_rows: rows,
} as VelairCardConfig);

describe("Everyday information rows", () => {
  const automatic = everydayInformationRows({});
  const withMode = everydayInformationRows({ everyday_mode_display: "indicator" });
  const items = withMode.flat();

  it.each([undefined, "auto", "classic", "compact"] as const)("keeps inactive rows dormant for %s", layout => {
    const config: VelairCardConfig = {
      everyday_information_layout: layout, everyday_information_rows: [["humidity"], ["temperature"]],
    };
    expect(savedInformationRows(config)).toBeUndefined();
    expect(everydayInformationRows(config)).toEqual([
      ["temperature", "humidity", "comfort", "windows_open", "windows_closed"],
      ["room_assist", "preconditioning", "diagnostics", "override"],
    ]);
  });

  it("uses automatic rows for empty or unusable YAML without dropping any indicator", () => {
    for (const invalid of [null, 1, {}, "compact", [null, []], [["unknown"]]]) {
      expect(custom(invalid)).toEqual(automatic);
    }
    expect(everydayInformationRows({ everyday_information_rows: [["windows_closed"]] })).toEqual(automatic);
  });

  it("accepts one item per row, discards excess rows and restores missing items exactly once", () => {
    const rows = [...items].reverse().map(item => [item]);
    expect(rows.length).toBe(MAX_INFORMATION_ROWS);
    expect(custom([...rows, ["humidity"]])).toEqual(rows);
    expect(custom([["temperature"], ...Array(MAX_INFORMATION_ROWS).fill([]), ["humidity"]]).flat()).toEqual(automatic.flat());
  });

  it("adds the mode beside readings only when requested and keeps its saved slot through merges", () => {
    expect(automatic.flat()).not.toContain("mode");
    expect(withMode[0]).toEqual(["temperature", "humidity", "comfort", "mode", "windows_open", "windows_closed"]);
    const saved = everydayInformationRows({
      everyday_information_layout: "custom", everyday_mode_display: "indicator",
      everyday_information_rows: automatic.map(row => [...row]),
    });
    expect(saved).toEqual([[...automatic[0], "mode"], automatic[1]]);
    const moved = moveInformationItem(saved, "mode", 1, "override");
    const hidden = everydayInformationRows({
      everyday_information_layout: "custom", everyday_mode_display: "hidden", everyday_information_rows: moved,
    });
    expect(hidden).toEqual(moved);
    expect(mergeInformationRow(hidden, 1)[0]).toEqual(moved.flat());
  });

  it("places dropped items on either side of the target without editing the saved array", () => {
    const saved: EverydayInformationItem[][] = [["humidity", "temperature"], [], ["override"]];
    const moved = moveInformationItem(saved, "override", 0, "humidity", true);
    expect(moved).toEqual([["humidity", "override", "temperature"], [], []]);
    expect(moveInformationItem(moved, "temperature", 0, "humidity")[0]).toEqual(["temperature", "humidity", "override"]);
    expect(mergeInformationRow(saved, 1)).toEqual([["humidity", "temperature"], ["override"]]);
    expect(saved).toEqual([["humidity", "temperature"], [], ["override"]]);
  });
});
