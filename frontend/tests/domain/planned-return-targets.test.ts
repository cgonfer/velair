import { describe, expect, it } from "vitest";
import { plannedReturnDraft, plannedReturnTarget, plannedReturnTargetFromKey, plannedReturnTargetKey, plannedReturnTargetPresentation } from "../../src/velair/domain/planned-return";
import { portableSectionsWithDependencies } from "../../src/velair/domain/portable";
import { currentArrivalPreparation } from "../../src/velair/domain/planned-return-preparation";
import { en } from "../../src/velair/translations/en";
import type { PlannedReturnStatus, PlannedReturnTarget } from "../../src/velair/types";

const selections: PlannedReturnTarget[] = [{ kind: "default" }, { kind: "mode", id: "shared" }, { kind: "profile", id: "shared" }];

describe("Planned Return target references", () => {
  it.each(selections)("keeps the kind in selection identity and round-trips $kind", target => {
    expect(plannedReturnTargetFromKey(plannedReturnTargetKey(target))).toEqual(target);
  });

  it("migrates legacy drafts and never submits stale compatibility aliases", () => {
    const legacy = { ...plannedReturnDraft(), away_mode_id: "old", destination_mode_id: "default" };
    delete (legacy as { away_target?: PlannedReturnTarget }).away_target;
    delete (legacy as { destination_target?: PlannedReturnTarget }).destination_target;
    const draft = plannedReturnDraft(legacy);
    expect(draft.away_target).toEqual({ kind: "mode", id: "old" });
    expect(draft.destination_target).toEqual({ kind: "default" });
    expect(draft).not.toHaveProperty("away_mode_id");
    expect(draft).not.toHaveProperty("destination_mode_id");
    expect(plannedReturnDraft({ ...legacy, away_target: { kind: "profile", id: "live" }, away_mode_id: null }).away_target)
      .toEqual({ kind: "profile", id: "live" });
  });

  it("clones endpoint references so draft edits cannot change backend state", () => {
    const config = { ...plannedReturnDraft(), away_target: { kind: "profile", id: "original" } as PlannedReturnTarget };
    const draft = plannedReturnDraft(config);
    if ("id" in draft.away_target) draft.away_target.id = "edited";
    expect(config.away_target).toEqual({ kind: "profile", id: "original" });
  });

  it("distinguishes previous setup from a named Mode without importing any libraries", () => {
    const destination = plannedReturnTargetFromKey("previous");
    expect(plannedReturnTargetKey(destination)).toBe("previous");
    expect(plannedReturnTargetFromKey("mode:previous")).toEqual({ kind: "mode", id: "previous" });
    const result = portableSectionsWithDependencies(["planned_return"], {
      modes: [], profiles: [], planned_return: { away_target: { kind: "default" }, destination_target: destination },
    });
    expect(result.has("profiles")).toBe(false);
    expect(result.has("modes")).toBe(false);
  });

  it("distinguishes equal names and stable keys and reuses Profile icons", () => {
    const data = { modes: [{ key: "shared", name: "Home", profile_ids: ["shared"] }], profiles: [{ key: "shared", name: "Home", icon: "mdi:sofa", zones: {} }] };
    const t = (key: keyof typeof en) => String(en[key]);
    expect(plannedReturnTargetPresentation(selections[1], data, t)).toEqual({ label: "Mode: Home", icon: "mdi:format-list-bulleted" });
    expect(plannedReturnTargetPresentation(selections[2], data, t)).toEqual({ label: "Profile: Home", icon: "mdi:sofa" });
    expect(plannedReturnTarget(undefined, null)).toBeUndefined();
    expect(plannedReturnTargetPresentation({ kind: "profile", id: "missing" }, data, t).label).toBe("Profile: missing");
  });

  it.each(selections.flatMap(away => selections.map(destination => [away, destination] as const)))(
    "includes portable libraries for %j and %j", (away, destination) => {
      const result = portableSectionsWithDependencies(["planned_return"], { modes: [], profiles: [], planned_return: { away_target: away, destination_target: destination } });
      expect(result.has("profiles")).toBe(away.kind !== "default" || destination.kind !== "default");
      expect(result.has("modes")).toBe(away.kind === "mode" || destination.kind === "mode");
    });

  it("accepts a direct Profile preview and rejects a Mode preview with the same key", () => {
    const now = Date.parse("2026-10-12T10:00:00Z");
    const current: PlannedReturnStatus = {
      state: "away", occupancy: "away", sources: [], origin: "manual", can_start: false, episode_active: true,
      return_at: "2026-10-12T12:00:00Z", absence_confirm_at: null, zones: [], error: null,
      preparation: { context: "arrival", return_at: "2026-10-12T12:00:00Z", mode_id: null, zones: [] },
    };
    current.destination_target = { kind: "profile", id: "shared" };
    current.destination_mode_id = null;
    current.preparation!.target = { kind: "profile", id: "shared" };
    current.preparation!.mode_id = null;
    expect(currentArrivalPreparation(current, now)).toBeDefined();
    current.preparation!.target = { kind: "mode", id: "shared" };
    expect(currentArrivalPreparation(current, now)).toBeUndefined();
  });

  it("closes grouped Profile export dependencies after resolving endpoint libraries", () => {
    const result = portableSectionsWithDependencies(["planned_return"], {
      planned_return: { away_target: { kind: "profile", id: "home" }, destination_target: { kind: "default" } },
      profiles: [{ key: "home", zones: { "group.room": { behavior: "schedule", schedule: {} } } }],
      room_groups: { "group.room": { members: ["climate.office"] } }, zones: {},
    });
    expect(result).toEqual(new Set(["planned_return", "profiles", "room_groups", "zones"]));
  });

  it("does not request absent library sections for a routine-only import", () => {
    expect(portableSectionsWithDependencies(["planned_return"], {
      planned_return: { away_target: { kind: "profile", id: "local" }, destination_target: { kind: "mode", id: "local" } },
    })).toEqual(new Set(["planned_return"]));
  });
});
