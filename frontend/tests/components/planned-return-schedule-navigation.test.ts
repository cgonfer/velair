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
