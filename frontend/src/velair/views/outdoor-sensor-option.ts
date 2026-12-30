import { html } from "lit";
import { entityName } from "../domain/entity-name";
import type { OutdoorMetric, OutdoorSources } from "../domain/outdoor-sensors";
import type { VelairViewHost } from "../host-types";

const GLOBAL_SENSOR = "__global__";

export function outdoorSensorSelection(host: VelairViewHost, settings: OutdoorSources, kind: OutdoorMetric) {
  const flag = `use_global_outdoor_${kind}` as const;
  const field = `outdoor_${kind}_entity_id` as const;
  const globalId = host._data?.settings?.outdoor_sensors?.[`${kind}_entity_id`];
  const localId = settings[field] ?? "";
  const selected = Boolean(settings[flag]);
  const label = globalId
    ? entityName(host.hass, globalId, undefined, host._data)
    : host._t("globalOutdoorNotConfigured");
  return {
    localId,
    value: selected ? GLOBAL_SENSOR : localId,
    selectedSource: selected ? label : null,
    globalOption: html`<option value=${GLOBAL_SENSOR} .selected=${selected} ?disabled=${!globalId}>
      ${host._t("useGlobalOutdoorSensor")}${selected ? "" : ` · ${label}`}
    </option>`,
    patch(value: string): OutdoorSources {
      if (value === GLOBAL_SENSOR) return { [flag]: true };
      return { [field]: value || null, ...(selected ? { [flag]: false } : {}) };
    },
  };
}
