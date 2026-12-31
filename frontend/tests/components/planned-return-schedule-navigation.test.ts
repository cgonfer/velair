// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { PlannedReturnTarget, ResourceUsage, ScheduleResponse } from "../../src/velair/types";

type NavigationCard = {
  _data: ScheduleResponse;
  _openNextEventSchedule(entity: string, weekday?: string, target?: string | PlannedReturnTarget): Promise<void>;
  _openResourceUsage(usage: ResourceUsage): Promise<void>;
};

describe("Planned Return destination schedule navigation", () => {
  it("opens the projected previous room schedule and never assumes Default when unavailable", async () => {
    const view = document.createElement("velair-card") as unknown as NavigationCard;
    const target = { kind: "previous" } as const;
    const return_at = new Date(Date.now() + 3600000).toISOString();
    view._data = {
      configured_entities: ["climate.office"],
      profiles: [{ key: "prior", name: "Home", zones: { "climate.office": { behavior: "schedule", schedule: {} } } }],
      planned_return_status: {
        state: "away", episode_active: true, return_at, destination_target: target,
        preparation: { context: "arrival", return_at, target, zones: [
          { entity_id: "climate.office", schedule_source: "profile", profile_id: "prior", preparation: "arrival_only", state: "pending" },
        ] },
      },
    } as ScheduleResponse;
    view._openResourceUsage = vi.fn().mockResolvedValue(undefined);
    await view._openNextEventSchedule("climate.office", "monday", target);
    expect(view._openResourceUsage).toHaveBeenLastCalledWith({ source: "profile", entity_id: "climate.office", weekday: "monday", profile_key: "prior" });
    const room = view._data.planned_return_status!.preparation!.zones[0];
    room.schedule_source = "unavailable";
    await view._openNextEventSchedule("climate.office", "monday", target);
    expect(view._openResourceUsage).toHaveBeenCalledOnce();
    room.schedule_source = "default";
    await view._openNextEventSchedule("climate.office", "monday", target);
    expect(view._openResourceUsage).toHaveBeenLastCalledWith({ source: "default", entity_id: "climate.office", weekday: "monday" });
  });

  it("opens a direct Profile schedule instead of the currently active Mode or Default", async () => {
    const card = document.createElement("velair-card") as VelairCard;
    const view = card as unknown as NavigationCard;
    view._data = {
      configured_entities: ["climate.office"],
      profiles: [
        { key: "shared", name: "Return", zones: { "climate.office": { behavior: "schedule", schedule: {} } } },
        { key: "active", name: "Active", zones: { "climate.office": { behavior: "schedule", schedule: {} } } },
      ],
      modes: [{ key: "shared", name: "Mode with same key", profile_ids: ["active"] }],
      profile_selection: { base_profile_ids: ["active"], base_mode_id: "shared", zone_profile_overrides: {} },
    } as ScheduleResponse;
    view._openResourceUsage = vi.fn().mockResolvedValue(undefined);
    await view._openNextEventSchedule("climate.office", "monday", { kind: "profile", id: "shared" });
    expect(view._openResourceUsage).toHaveBeenLastCalledWith({ source: "profile", entity_id: "climate.office", weekday: "monday", profile_key: "shared" });
    await view._openNextEventSchedule("climate.office", "monday", { kind: "mode", id: "shared" });
    expect(view._openResourceUsage).toHaveBeenLastCalledWith({ source: "profile", entity_id: "climate.office", weekday: "monday", profile_key: "active" });
    await view._openNextEventSchedule("climate.office", "monday", { kind: "default" });
    expect(view._openResourceUsage).toHaveBeenLastCalledWith({ source: "default", entity_id: "climate.office", weekday: "monday" });
    expect(view._data.profile_selection?.base_profile_ids).toEqual(["active"]);
  });
});
