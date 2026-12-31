import { orderedControlUnitIds } from "./control-units";
import type { OutdoorSensorField, ScheduleResponse } from "../types";

export type OutdoorAssignment = {
  zone: string;
  field: OutdoorSensorField;
  available: number;
  custom: string[];
};

/** Count physical Comfort readings separately, even in a shared control unit. */
export function outdoorAssignments(data: ScheduleResponse) {
  const sensors = data.settings.outdoor_sensors;
  const comfort: OutdoorAssignment[] = [];
  const preconditioning: OutdoorAssignment[] = [];
  for (const zone of orderedControlUnitIds(data)) {
    const config = data.zones[zone];
    if (!config) continue;
    for (const metric of ["temperature", "humidity"] as const) {
      const global = sensors?.[`${metric}_entity_id`];
      if (!global) continue;
      const choice: OutdoorAssignment = { zone, field: `comfort_${metric}`, available: 0, custom: [] };
      for (const member of data.room_groups?.[zone]?.members ?? [zone]) {
        const source = data.comfort_settings?.[member] ?? config.comfort;
        if (source?.[`use_global_outdoor_${metric}`]) continue;
        const local = source?.[`outdoor_${metric}_entity_id`];
        if (local && local !== global) choice.custom.push(local);
        else choice.available++;
      }
      comfort.push(choice);
    }
    if (sensors?.temperature_entity_id && config.execution?.type !== "external") {
      const source = config.preconditioning;
      const local = source?.outdoor_temperature_entity_id;
      const choice: OutdoorAssignment = { zone, field: "preconditioning_temperature", available: 0, custom: [] };
      if (!source?.use_global_outdoor_temperature) {
        if (local && local !== sensors.temperature_entity_id) choice.custom.push(local);
        else choice.available++;
      }
      preconditioning.push(choice);
    }
  }
  return { comfort, preconditioning };
}
