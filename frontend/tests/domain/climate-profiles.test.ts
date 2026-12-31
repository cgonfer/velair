import { describe, expect, it } from "vitest";

import { PROFILE_DESCRIPTION_MAX_LENGTH, WEEKDAYS } from "../../src/velair/constants";
import {
  activeClimateProfileZoneEffect,
  effectiveZoneProfileId,
  climateProfileInput,
  climateProfileAccentColor,
  climateProfileValidationError,
  cloneProfileScheduleDay,
  cloneProfileDayToDays,
  cloneProfileDayToClimates,
  createClimateProfileDraft,
  effectiveClimateSchedule,
  nextProfileBlockStart,
  uniqueClimateProfileName,
  withProfileZoneBehavior,
} from "../../src/velair/domain/climate-profiles";

describe("climate profiles domain", () => {
  it("validates and serializes comma temperatures from the shared profile editor", () => {
    const draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft.name = "Decimal profile";
    const zone = draft.zones["climate.office"];
    if (zone.behavior !== "schedule") throw new Error("Expected schedule");
    zone.schedule.monday = [{ start: "08:00", action: "set_temperature", hvac_mode: "cool", temperature: "19,5" },
      { start: "09:00", action: "set_temperature", hvac_mode: "heat_cool", target_temp_low: "19,5", target_temp_high: "24,5" }];
    expect(climateProfileValidationError(draft)).toBeUndefined();
    const input = climateProfileInput(draft).zones["climate.office"];
    expect(input.behavior === "schedule" && input.schedule.monday).toMatchObject([
      { temperature: 19.5 }, { target_temp_low: 19.5, target_temp_high: 24.5 },
    ]);
    expect(zone.schedule.monday[0].temperature).toBe("19,5");
    zone.schedule.monday[0].temperature = "19,";
    expect(climateProfileValidationError(draft)).toBe("schedule");
  });
  it("preserves explicit Default and sends a complete week for scheduled zones", () => {
    let draft = createClimateProfileDraft();
    draft = { ...draft, name: "Away" };
    draft = withProfileZoneBehavior(draft, "climate.office", "normal");
    draft = withProfileZoneBehavior(draft, "climate.bedroom", "schedule");

    const input = climateProfileInput(draft);

    expect(input.zones["climate.office"]).toEqual({ behavior: "normal" });
    expect(Object.keys(input.zones["climate.bedroom"].behavior === "schedule"
      ? input.zones["climate.bedroom"].schedule
      : {})).toEqual(WEEKDAYS);
  });

  it("rejects duplicate block times within a weekday", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft.name = "Holiday";
    const zone = draft.zones["climate.office"];
    if (zone.behavior === "schedule") {
      zone.schedule.monday = [
        { action: "set_temperature", start: "08:00", temperature: 20, hvac_mode: "" },
        { action: "set_temperature", start: "08:00", temperature: 21, hvac_mode: "" },
      ];
    }
    expect(climateProfileValidationError(draft)).toBe("schedule");
  });

  it.each(["none", "turn_off", "turn_off_once"] as const)("round-trips an explicit Profile pause action %s", action => {
    const zone = { behavior: "pause" as const, action };
    const draft = createClimateProfileDraft({ key: "sleep", name: "Sleep", zones: { "climate.office": zone } });
    expect(climateProfileValidationError(draft)).toBeUndefined();
    expect(climateProfileInput(draft).zones["climate.office"]).toEqual(zone);
  });

  it("rejects an unknown Profile pause action", () => {
    const draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "pause");
    draft.name = "Sleep";
    draft.zones["climate.office"] = { behavior: "pause", action: "invalid" as never };
    expect(climateProfileValidationError(draft)).toBe("schedule");
  });

  it("restores the exact draft schedule after pause and default transitions", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    const zone = draft.zones["climate.office"];
    if (zone.behavior !== "schedule") throw new Error("Expected a schedule draft");
    zone.schedule.monday = [
      {
        action: "set_temperature",
        start: "07:00",
        temperature: "20.5",
        hvac_mode: "heat",
        fan_mode: "auto",
        preset_mode: "eco",
        swing_mode: "on",
        swing_horizontal_mode: "middle",
        humidity: "45",
      },
      {
        action: "set_temperature",
        start: "15:00",
        temperature: "24",
        hvac_mode: "cool",
        fan_mode: "quiet",
        preset_mode: "comfort",
        swing_mode: "off",
        swing_horizontal_mode: "left",
        humidity: "55",
      },
    ];
    const expected = structuredClone(zone.schedule);

    draft = withProfileZoneBehavior(draft, "climate.office", "pause");
    draft = {
      ...draft,
      zones: {
        ...draft.zones,
        "climate.office": { behavior: "pause", action: "turn_off" },
      },
    };
    const pausedInput = climateProfileInput({ ...draft, name: "Seasonal" });
    expect(pausedInput.zones["climate.office"]).toEqual({
      behavior: "pause",
      action: "turn_off",
    });
    expect(pausedInput).not.toHaveProperty("rememberedSchedules");
    draft = withProfileZoneBehavior(draft, "climate.office", "schedule");
    expect(draft.zones["climate.office"]).toEqual({
      behavior: "schedule",
      day_layout_key: "individual",
      schedule: expected,
    });

    draft = withProfileZoneBehavior(draft, "climate.office", "normal");
    expect(climateProfileInput({ ...draft, name: "Seasonal" }).zones).toEqual({ "climate.office": { behavior: "normal" } });
    draft = withProfileZoneBehavior(draft, "climate.office", "schedule");
    expect(draft.zones["climate.office"]).toEqual({
      behavior: "schedule",
      day_layout_key: "individual",
      schedule: expected,
    });
    expect(climateProfileInput({ ...draft, name: "Seasonal" })).not.toHaveProperty(
      "rememberedSchedules",
    );
  });

  it("deep-clones every schedule block field to selected days only", () => {
    const sourceBlocks = [{
      action: "set_temperature" as const,
      start: "08:00",
      temperature: "23.5",
      hvac_mode: "cool",
      fan_mode: "auto",
      preset_mode: "eco",
      swing_mode: "on",
      swing_horizontal_mode: "middle",
      humidity: "50",
    }];
    const schedule = Object.fromEntries(WEEKDAYS.map((weekday) => [
      weekday,
      weekday === "monday" ? sourceBlocks : [],
    ]));

    const cloned = cloneProfileScheduleDay(
      schedule,
      "monday",
      ["tuesday", "friday"],
    );

    expect(cloned.tuesday).toEqual(sourceBlocks);
    expect(cloned.friday).toEqual(sourceBlocks);
    expect(cloned.wednesday).toEqual([]);
    expect(cloned.monday).toEqual(sourceBlocks);
    expect(cloned.tuesday).not.toBe(sourceBlocks);
    expect(cloned.tuesday[0]).not.toBe(sourceBlocks[0]);
    cloned.tuesday[0].hvac_mode = "heat";
    expect(cloned.monday[0].hvac_mode).toBe("cool");
    expect(cloned.friday[0].hvac_mode).toBe("cool");
  });

  it("chooses a distinct default time for consecutive blocks", () => {
    expect(nextProfileBlockStart([
      { start: "08:00", temperature: 20 },
      { start: "18:00", temperature: 21 },
    ])).toBe("22:00");
  });

  it("keeps all supported climate options when converting a profile draft", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft.name = "Work";
    const zone = draft.zones["climate.office"];
    if (zone.behavior === "schedule") {
      zone.schedule.monday = [{
        action: "set_temperature",
        start: "08:00",
        temperature: "21.5",
        hvac_mode: "heat",
        fan_mode: "auto",
        preset_mode: "eco",
        swing_mode: "on",
        swing_horizontal_mode: "middle",
        humidity: "45",
      }];
    }

    expect(climateProfileInput(draft).zones["climate.office"]).toMatchObject({
      behavior: "schedule",
      schedule: {
        monday: [{
          action: "set_temperature",
          start: "08:00",
          temperature: 21.5,
          hvac_mode: "heat",
          fan_mode: "auto",
          preset_mode: "eco",
          swing_mode: "on",
          swing_horizontal_mode: "middle",
          humidity: 45,
        }],
      },
    });
  });

  it("atomically clones one weekday to climates while preserving remembered schedules", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.source", "schedule");
    draft = withProfileZoneBehavior(draft, "climate.default", "schedule");
    const defaultZone = draft.zones["climate.default"];
    if (defaultZone.behavior !== "schedule") throw new Error("Expected schedule");
    defaultZone.schedule.tuesday = [{ action: "turn_off", start: "22:00" }];
    draft = withProfileZoneBehavior(draft, "climate.default", "normal");
    draft = withProfileZoneBehavior(draft, "climate.paused", "schedule");
    const pausedZone = draft.zones["climate.paused"];
    if (pausedZone.behavior !== "schedule") throw new Error("Expected schedule");
    pausedZone.schedule.wednesday = [{ action: "set_temperature", start: "09:00", temperature: "19" }];
    draft = withProfileZoneBehavior(draft, "climate.paused", "pause");
    const source = draft.zones["climate.source"];
    if (source.behavior !== "schedule") throw new Error("Expected schedule");
    source.schedule.monday = [{ action: "set_temperature", start: "08:00", target_temp_low: "18", target_temp_high: "24", hvac_mode: "heat_cool", fan_mode: "auto" }];

    const cloned = cloneProfileDayToClimates(draft, "climate.source", "monday", ["climate.default", "climate.paused"]);
    for (const entityId of ["climate.default", "climate.paused"]) {
      const zone = cloned.zones[entityId];
      expect(zone.behavior).toBe("schedule");
      if (zone.behavior !== "schedule") throw new Error("Expected schedule");
      expect(zone.schedule.monday).toEqual(source.schedule.monday);
      expect(zone.schedule.monday).not.toBe(source.schedule.monday);
    }
    const defaultResult = cloned.zones["climate.default"];
    const pausedResult = cloned.zones["climate.paused"];
    if (defaultResult.behavior !== "schedule" || pausedResult.behavior !== "schedule") throw new Error("Expected schedules");
    expect(defaultResult.schedule.tuesday).toEqual([{ action: "turn_off", start: "22:00" }]);
    expect(pausedResult.schedule.wednesday[0].temperature).toBe("19");
    expect(cloned.rememberedSchedules["climate.default"].tuesday).toEqual(defaultResult.schedule.tuesday);
    cloned.rememberedSchedules["climate.default"].monday[0].fan_mode = "quiet";
    expect(defaultResult.schedule.monday[0].fan_mode).toBe("auto");
    expect(draft.zones["climate.default"]).toEqual({ behavior: "normal" });
  });

  it("keeps a range target exclusive when converting a profile draft", () => {
    const draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft.name = "Balanced";
    const zone = draft.zones["climate.office"];
    if (zone.behavior === "schedule") {
      zone.schedule.monday = [{
        action: "set_temperature",
        start: "08:00",
        hvac_mode: "heat_cool",
        target_temp_low: "19",
        target_temp_high: "24",
      }];
    }

    const inputZone = climateProfileInput(draft).zones["climate.office"];
    expect(inputZone).toMatchObject({
      behavior: "schedule",
      schedule: { monday: [{ target_temp_low: 19, target_temp_high: 24 }] },
    });
    if (inputZone.behavior === "schedule") {
      expect(inputZone.schedule.monday[0]?.temperature).toBeUndefined();
    }
  });

  it("persists mode-only profile blocks without stale targets or climate options", () => {
    const draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    const zone = draft.zones["climate.office"];
    if (zone.behavior !== "schedule") throw new Error("Expected schedule");
    zone.schedule.monday = [{
      action: "set_hvac_mode",
      start: "08:00",
      hvac_mode: "auto",
      temperature: "21",
      fan_mode: "quiet",
    }];

    const inputZone = climateProfileInput(draft).zones["climate.office"];
    if (inputZone.behavior !== "schedule") throw new Error("Expected schedule");
    expect(inputZone.schedule.monday).toEqual([{
      action: "set_hvac_mode",
      start: "08:00",
      hvac_mode: "auto",
    }]);
  });

  it("validates icon syntax and creates a unique default name", () => {
    const draft = { ...createClimateProfileDraft(), name: "Away", icon: "briefcase" };
    expect(climateProfileValidationError(draft)).toBe("icon");
    expect(uniqueClimateProfileName("New profile", [
      { key: "one", name: "New profile", zones: {} },
      { key: "two", name: "New profile 2", zones: {} },
    ])).toBe("New profile 3");
  });

  it("limits profile descriptions before they reach persistence", () => {
    const valid = {
      ...createClimateProfileDraft(),
      name: "Away",
      description: "a".repeat(PROFILE_DESCRIPTION_MAX_LENGTH),
    };
    expect(climateProfileValidationError(valid)).toBeUndefined();
    expect(climateProfileValidationError({
      ...valid,
      description: "a".repeat(PROFILE_DESCRIPTION_MAX_LENGTH + 1),
    })).toBe("description");
  });

  it("uses a persisted accent color and derives a stable fallback", () => {
    expect(climateProfileAccentColor("away")).toBe(climateProfileAccentColor("away"));
    expect(climateProfileAccentColor()).toBe("#546e7a");
    expect(climateProfileAccentColor("away", "#abcdef")).toBe("#abcdef");
    expect(climateProfileAccentColor("away")).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("validates and serializes the profile color", () => {
    const draft = { ...createClimateProfileDraft(), name: "Away", color: "invalid" };
    expect(climateProfileValidationError(draft)).toBe("color");
    expect(climateProfileInput({ ...draft, color: "#ABCDEF" }).color).toBe("#abcdef");
  });

  it("resolves effective schedules and only reports zones changed by the active profile", () => {
    const normalSchedule = { monday: [{ start: "08:00", action: "set_temperature", temperature: 21 }] };
    const profileSchedule = { monday: [{ start: "09:00", action: "set_temperature", temperature: 18 }] };
    const data = {
      global: { mode: "auto", active_profile_ids: ["away", "sleep"] },
      zones: {
        "climate.normal": { enabled: true, schedule: normalSchedule },
        "climate.profiled": { enabled: true, schedule: normalSchedule },
        "climate.paused": { enabled: true, schedule: normalSchedule },
      },
      profiles: [{
        key: "away",
        name: "Away",
        zones: {
          "climate.profiled": { behavior: "schedule", schedule: profileSchedule },
        },
      }, {
        key: "sleep",
        name: "Sleep",
        zones: {
          "climate.paused": { behavior: "pause", action: "none" },
        },
      }],
    } as never;

    expect(effectiveClimateSchedule(data, "climate.normal")).toBe(normalSchedule);
    expect(effectiveClimateSchedule(data, "climate.profiled")).toBe(profileSchedule);
    expect(effectiveClimateSchedule(data, "climate.paused")).toBeUndefined();
    expect(activeClimateProfileZoneEffect(data, "climate.normal")).toBeUndefined();
    expect(activeClimateProfileZoneEffect(data, "climate.profiled")?.profile.name).toBe("Away");
    expect(activeClimateProfileZoneEffect(data, "climate.paused")?.profile.name).toBe("Sleep");
  });
});


describe("profile day layouts", () => {
  it("persists independent layouts and remembers them across behavior transitions", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft = withProfileZoneBehavior(draft, "climate.kitchen", "schedule");
    draft.name = "Working";
    const office = draft.zones["climate.office"];
    if (office.behavior !== "schedule") throw new Error("Expected schedule");
    office.day_layout_key = "weekdays_weekend";
    draft = withProfileZoneBehavior(draft, "climate.office", "pause");
    draft = withProfileZoneBehavior(draft, "climate.office", "normal");
    draft = withProfileZoneBehavior(draft, "climate.office", "schedule");
    const input = climateProfileInput(draft);
    expect(input.zones["climate.office"]).toMatchObject({ day_layout_key: "weekdays_weekend" });
    expect(input.zones["climate.kitchen"]).toMatchObject({ day_layout_key: "individual" });
    const duplicate = createClimateProfileDraft({ ...input, key: "working" });
    expect(climateProfileInput(duplicate).zones["climate.office"]).toMatchObject({ day_layout_key: "weekdays_weekend" });
  });

  it("applies a linked group without changing unrelated days or target layout", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "schedule");
    draft = withProfileZoneBehavior(draft, "climate.kitchen", "schedule");
    const office = draft.zones["climate.office"];
    const kitchen = draft.zones["climate.kitchen"];
    if (office.behavior !== "schedule" || kitchen.behavior !== "schedule") throw new Error("Expected schedule");
    office.day_layout_key = "weekdays_weekend";
    kitchen.day_layout_key = "all";
    office.template_links = { monday: { mode: "hours", template_key: "work", bindings: { morning: { preset_key: "cool" } } } };
    office.schedule.sunday = [{ start: "12:00", action: "set_temperature", temperature: "25", hvac_mode: "cool" }];
    const grouped = cloneProfileDayToDays(draft, "climate.office", "monday", ["monday", "tuesday", "wednesday"]);
    const zone = grouped.zones["climate.office"];
    if (zone.behavior !== "schedule") throw new Error("Expected schedule");
    expect(zone.template_links?.tuesday).toEqual(office.template_links.monday);
    expect(zone.schedule.sunday).toEqual(office.schedule.sunday);
    expect(office.template_links.tuesday).toBeUndefined();
    const copied = cloneProfileDayToClimates(grouped, "climate.office", "tuesday", ["climate.kitchen"]);
    expect(copied.zones["climate.kitchen"]).toMatchObject({ day_layout_key: "all", template_links: { tuesday: office.template_links.monday } });
  });
});


describe("base and zone profile exceptions", () => {
  it("distinguishes omitted participation from explicit Default through editing", () => {
    let draft = withProfileZoneBehavior(createClimateProfileDraft(), "climate.office", "normal");
    draft.name = "Working";
    const persisted = climateProfileInput(draft);
    expect(climateProfileInput(createClimateProfileDraft({ ...persisted, key: "working" })).zones)
      .toEqual({ "climate.office": { behavior: "normal" } });
    draft = withProfileZoneBehavior(draft, "climate.office", "unconfigured");
    expect(climateProfileInput(draft).zones).toEqual({});
  });

  it("resolves each zone independently and does not fall through explicit Default", () => {
    const base = { key: "winter", name: "Winter", zones: { "climate.office": { behavior: "pause", action: "turn_off" }, "climate.bedroom": { behavior: "pause", action: "none" } } };
    const exception = { key: "work", name: "Work", zones: { "climate.office": { behavior: "schedule", schedule: { monday: [] } }, "climate.bedroom": { behavior: "normal" } } };
    const response = { profiles: [base, exception], global: { active_profile_ids: ["winter"] },
      profile_selection: { base_profile_ids: ["winter"], base_mode_id: null, zone_profile_overrides: { "climate.office": "work", "climate.bedroom": null } },
      zones: { "climate.bedroom": { schedule: { monday: [{ start: "09:00", action: "turn_off" }] } } },
    } as unknown as import("../../src/velair/types").ScheduleResponse;
    expect(effectiveZoneProfileId(response, "climate.office")).toBe("work");
    expect(activeClimateProfileZoneEffect(response, "climate.office")?.profile.key).toBe("work");
    expect(effectiveZoneProfileId(response, "climate.bedroom")).toBeNull();
    expect(effectiveClimateSchedule(response, "climate.bedroom")).toBe(response.zones["climate.bedroom"].schedule);
    delete response.profile_selection!.zone_profile_overrides["climate.office"];
    expect(activeClimateProfileZoneEffect(response, "climate.office")?.profile.key).toBe("winter");
  });
});
