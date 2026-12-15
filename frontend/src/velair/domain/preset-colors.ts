import type { BlockPreset, ResolvedBlockMetadata, ScheduleResponse } from "../types";

type PresetLibrary = Pick<ScheduleResponse, "block_presets">;

const EMPTY_COLORS: ReadonlyMap<string, string> = new Map();
const colorsByLibrary = new WeakMap<readonly BlockPreset[], ReadonlyMap<string, string>>();
const presetKeysByDay = new WeakMap<readonly ResolvedBlockMetadata[], ReadonlyMap<string, string>>();

export function normalizePresetColor(value: unknown): string | undefined {
  return typeof value === "string" && value.length === 7 && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

export function blockPresetColors(data?: PresetLibrary): ReadonlyMap<string, string> {
  const presets = data?.block_presets;
  if (!presets?.length) return EMPTY_COLORS;
  const cached = colorsByLibrary.get(presets);
  if (cached) return cached;

  const colors = new Map<string, string>();
  for (const preset of presets) {
    const color = normalizePresetColor(preset.color);
    if (color) colors.set(preset.key, color);
  }
  colorsByLibrary.set(presets, colors);
  return colors;
}

export function blockPresetColor(data?: PresetLibrary, presetKey?: string | null): string | undefined {
  return presetKey ? blockPresetColors(data).get(presetKey) : undefined;
}

export function presetKeysByStart(metadata: readonly ResolvedBlockMetadata[] | undefined): ReadonlyMap<string, string> | undefined {
  if (!metadata?.length) return undefined;
  const cached = presetKeysByDay.get(metadata);
  if (cached) return cached;

  const keys = new Map<string, string>();
  for (const { start, preset_key } of metadata) {
    if (preset_key) keys.set(start, preset_key);
  }
  presetKeysByDay.set(metadata, keys);
  return keys;
}
