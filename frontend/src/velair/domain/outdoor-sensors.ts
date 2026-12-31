import type { ComfortSettings, OutdoorSensors } from "../types";

export type OutdoorMetric = "temperature" | "humidity";
export type OutdoorSources = Partial<Pick<ComfortSettings,
  `outdoor_${OutdoorMetric}_entity_id` | `use_global_outdoor_${OutdoorMetric}`>>;

/** A missing global source must never silently reactivate the saved local sensor. */
export function outdoorSensorId(
  settings: OutdoorSources,
  defaults: OutdoorSensors | undefined,
  kind: OutdoorMetric,
) {
  return settings[`use_global_outdoor_${kind}`]
    ? defaults?.[`${kind}_entity_id`]
    : settings[`outdoor_${kind}_entity_id`];
}
