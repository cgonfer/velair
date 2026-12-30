import type { HomeAssistant, HvacCompatibilityGroup } from "../types";

export type CompatibilityStatus = "conflict" | "unavailable" | "unknown" | "ok";

// HA replaces the registry on additions, removals and renames. Ordinary state
// updates only need to check the small set of Velair binary sensors.
const sensorIds = new WeakMap<NonNullable<HomeAssistant["entities"]>, string[]>();

function compatibilityCandidates(hass: HomeAssistant): string[] {
  const registry = hass.entities;
  if (!registry) {
    return Object.keys(hass.states ?? {}).filter(id =>
      id.startsWith("binary_sensor.") && hass.states?.[id]?.attributes?.velair_hvac_group_id);
  }
  let ids = sensorIds.get(registry);
  if (!ids) {
    ids = Object.keys(registry).filter(id => id.startsWith("binary_sensor.") && registry[id].platform === "velair");
    sensorIds.set(registry, ids);
  }
  return ids;
}

export function compatibilitySensorsChanged(current: HomeAssistant, previous: HomeAssistant): boolean {
  if (current.states === previous.states) return false;
  const ids = compatibilityCandidates(current);
  if (!current.entities && ids.length !== compatibilityCandidates(previous).length) return true;
  return ids.some(id => {
    const next = current.states?.[id];
    const last = previous.states?.[id];
    return next?.state !== last?.state
      || next?.attributes?.velair_hvac_group_id !== last?.attributes?.velair_hvac_group_id;
  });
}

export function compatibilityStatuses(groups: HvacCompatibilityGroup[], hass?: HomeAssistant) {
  const statuses = new Map<string, CompatibilityStatus>();
  for (const group of groups) {
    if (group.enabled) statuses.set(group.id, "unavailable");
  }
  if (statuses.size && hass) {
    for (const id of compatibilityCandidates(hass)) {
      const sensor = hass.states?.[id];
      const group = sensor?.attributes?.velair_hvac_group_id;
      if (!sensor || !group || !statuses.has(group)) continue;
      const state = sensor.state;
      statuses.set(group, state === "on" ? "conflict" : state === "off" ? "ok"
        : state === "unknown" ? "unknown" : "unavailable");
    }
  }
  const active = new Set(statuses.values());
  const overall = (["conflict", "unavailable", "unknown", "ok"] as const).find(status => active.has(status));
  return { statuses, overall };
}
