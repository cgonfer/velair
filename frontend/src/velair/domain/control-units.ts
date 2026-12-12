import type { HassState, HomeAssistant, ScheduleResponse, VelairCardConfig } from "../types";
import { orderedZoneIds } from "./settings";
import { entityName, entityNameContext } from "./entity-name";

/** Physical inventory stays distinct from the backend-owned policy identities. */
export function controlUnitId(data: ScheduleResponse | undefined, entityId: string): string {
  return data?.member_to_unit?.[entityId] ?? entityId;
}

export function controlUnitIds(data?: ScheduleResponse): string[] {
  return data?.control_units ?? data?.configured_entities ?? [];
}

export function orderedControlUnitIds(data?: ScheduleResponse): string[] {
  return orderedZoneIds(controlUnitIds(data), data?.settings?.unit_order ?? data?.settings?.zone_order);
}

export function expandedControlUnitIds(data?: ScheduleResponse): string[] {
  return orderedControlUnitIds(data).flatMap(id => data?.room_groups?.[id]?.members ?? [id]);
}

/** Physical views accept both explicit members and legacy/group card filters. */
export function filteredPhysicalClimateIds(data?: ScheduleResponse, selected?: string[]): string[] {
  const physical = expandedControlUnitIds(data);
  return selected?.length
    ? physical.filter(id => selected.includes(id) || selected.includes(controlUnitId(data, id)))
    : physical;
}

export function everydayClimateEntityIds(
  data: ScheduleResponse | undefined,
  config: Pick<VelairCardConfig, "entities" | "selected_entity" | "zone_order">,
): string[] {
  const managed = (data?.configured_entities ?? []).filter(id => id.startsWith("climate."));
  const requested = config.entities ?? (config.selected_entity ? [config.selected_entity] : undefined);
  const selected = requested ? requested.filter(id => managed.includes(id)) : managed;
  return orderedZoneIds([...new Set(selected)], [...new Set(config.zone_order)]);
}

export function controlUnitState(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, entityId: string): HassState | undefined {
  return data?.room_groups?.[entityId] ? data.control_unit_states?.[entityId] : hass?.states?.[entityId];
}

export function controlUnitZone(data: ScheduleResponse | undefined, entityId: string) {
  return data?.zones?.[controlUnitId(data, entityId)];
}

export function controlUnitName(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, id: string): string {
  return data?.room_groups?.[id]?.name ?? entityName(hass, id, undefined, data);
}

export function controlUnitNameContext(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, id: string): string | undefined {
  return data?.room_groups?.[id] ? undefined : entityNameContext(hass, id, data);
}

export function controlUnitLabel(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined, id: string): string {
  const name = controlUnitName(data, hass, id);
  const context = controlUnitNameContext(data, hass, id);
  return context ? `${name} · ${context}` : name;
}

/** Read-only view inputs; these are not registered Home Assistant entities. */
export function controlUnitStates(data: ScheduleResponse | undefined, hass: HomeAssistant | undefined): Record<string, HassState> {
  return { ...hass?.states, ...data?.control_unit_states };
}
