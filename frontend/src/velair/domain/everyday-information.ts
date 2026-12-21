import type { EverydayInformationItem as Item, EverydayModeDisplay, VelairCardConfig } from "../types";

const readings: Item[] = ["temperature", "humidity", "comfort"];
const indicators: Item[] = ["room_assist", "preconditioning", "diagnostics", "override"];
const windows: Item[] = ["windows_open", "windows_closed"];
const automatic = [[...readings, ...windows], indicators];
const automaticWithMode: Item[][] = [[...readings, "mode", ...windows], indicators];
const items = automaticWithMode.flat();

export const MAX_INFORMATION_ROWS = items.length;

export function everydayModeDisplay(config: VelairCardConfig): EverydayModeDisplay {
  const display = config.everyday_mode_display;
  return display === "indicator" || display === "hidden" ? display : "controls";
}

export function savedInformationRows(config: VelairCardConfig) {
  // Earlier editors kept inactive rows when switching back to a preset.
  return config.everyday_information_layout === "custom" && Array.isArray(config.everyday_information_rows)
    ? config.everyday_information_rows : undefined;
}

export function everydayInformationRows(config: VelairCardConfig): readonly (readonly Item[])[] {
  const defaults = everydayModeDisplay(config) === "indicator" ? automaticWithMode : automatic;
  const saved = savedInformationRows(config);
  if (!saved) return defaults;

  // Keep empty drop targets and disabled items in the editor. Only runtime collapses them.
  const missing = new Set(items);
  const rows: Item[][] = [];
  for (const row of saved) {
    if (!Array.isArray(row)) continue;
    rows.push(row.filter(item => missing.delete(item)));
    if (rows.length === MAX_INFORMATION_ROWS) break;
  }
  if (missing.size === items.length) return defaults;
  defaults.forEach((row, index) => {
    rows[Math.min(index, rows.length - 1)].push(...row.filter(item => missing.has(item)));
  });
  return rows;
}

export function informationItemEnabled(config: VelairCardConfig, item: Item): boolean {
  if (item === "mode") return everydayModeDisplay(config) === "indicator";
  if (item === "windows_open") return config.everyday_show_open_windows === true;
  if (item === "windows_closed") return config.everyday_show_closed_windows === true;
  return config[`everyday_show_${item}`] !== false;
}

export function moveInformationItem(
  rows: readonly (readonly Item[])[], item: Item, destination: number, anchor?: Item, after = false,
): Item[][] {
  const next = rows.map(row => row.filter(value => value !== item));
  const target = next[destination];
  const index = anchor ? target.indexOf(anchor) : -1;
  target.splice(index < 0 ? target.length : index + Number(after), 0, item);
  return next;
}

export function mergeInformationRow(rows: readonly (readonly Item[])[], index: number): Item[][] {
  const next = rows.map(row => [...row]);
  const start = Math.max(0, index - 1);
  next.splice(start, 2, next.slice(start, start + 2).flat());
  return next;
}
