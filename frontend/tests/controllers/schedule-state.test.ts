import { describe, expect, it, vi } from "vitest";

import { ACTION_SET_TEMPERATURE } from "../../src/velair/constants";
import { applyScheduleData, selectEntity, selectWeekday } from "../../src/velair/controllers/schedule-state";
import type { ScheduleResponse } from "../../src/velair/types";

const scheduleResponse = (): ScheduleResponse => ({
  active_overrides: {},
  configured_entities: ["climate.bedroom", "climate.office"],
  global: { mode: "auto" },
  next_event: null,
  next_events: [],
  operational_status: "running",
  temperature_unit: "°C",
  home_assistant_temperature_unit: "°F",
  temperature_migration: {
    required: true,
    source_unit: "°C",
    target_unit: "°F",
    temperature_revision: 0,
  },
  settings: { first_weekday: "saturday", zone_order: ["climate.office"] },
  templates: [{ key: "comfort", name: "Comfort", blocks: [{ action: ACTION_SET_TEMPERATURE, start: "08:00", temperature: 21, hvac_mode: "heat" }] }],
  zones: {
    "climate.bedroom": { enabled: true, schedule: { saturday: [], sunday: [] } as any },
    "climate.office": {
      enabled: true,
      schedule: { saturday: [{ action: ACTION_SET_TEMPERATURE, start: "08:00", temperature: 20, hvac_mode: "heat" }], sunday: [] } as any,
    },
  },
});

function host() {
  const state = {
    _config: {},
    _copyTargets: new Set<string>(),
    _dirty: false,
    _draftBlocks: [],
    _hasExternalConfig: false,
    _selectedTemplateKey: "comfort",
    _selectedWeekday: "monday",
    _subscribing: false,
    _templateDirty: false,
    _templateDraftBlocks: [],
    _templateDraftKey: "",
    _zoneTargets: new Set<string>(),
    _api: () => undefined,
    _confirmDiscardChanges: vi.fn(() => true),
    _applyScheduleData(data: ScheduleResponse, options?: { forceDraft?: boolean }) {
      applyScheduleData(this, data, options);
    },
    _loadSchedule: async () => undefined,
    _initialScheduleWeekday: (firstWeekday: string) => firstWeekday,
    _markDirty() {
      this._dirty = true;
    },
    _orderedZoneIds(entityIds: string[]) {
      return ["climate.office", ...entityIds.filter((entityId) => entityId !== "climate.office")];
    },
    _visibleZoneIds(entityIds: string[]) {
      const ordered = this._orderedZoneIds(entityIds);
      const selected = this._config.entities ?? [];
      return selected.length ? ordered.filter((entityId: string) => selected.includes(entityId)) : ordered;
    },
    _resetDraftBlocks() {
      const zone = this._selectedEntity ? this._data?.zones[this._selectedEntity] : undefined;
      this._draftBlocks = (zone?.schedule?.[this._selectedWeekday] ?? []).map((block: any) => ({
        action: block.action,
        hvac_mode: block.hvac_mode ?? "",
        start: block.start,
        temperature: block.temperature ?? 21,
      }));
      this._dirty = false;
    },
    _resetTemplateDraft(template?: any) {
      this._templateDraftKey = template?.key ?? "";
      this._templateDraftBlocks = template ? template.blocks.map((block: any) => ({ ...block })) : [];
      this._templateDirty = false;
    },
    _scheduleTemplates() {
      return this._data?.templates ?? [];
    },
    _syncPauseTick() {},
    _t: (key: string) => key,
  } as any;
  return state;
}

describe("schedule state controller", () => {
  it("initializes selection from backend settings and ordered zones", () => {
    const state = host();

    applyScheduleData(state, scheduleResponse());

    expect(state._config).toEqual({ first_weekday: "saturday", zone_order: ["climate.office"] });
    expect(state._selectedWeekday).toBe("saturday");
    expect(state._selectedEntity).toBe("climate.office");
    expect(state._draftBlocks).toEqual([
      { action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "08:00", temperature: 20 },
    ]);
    expect(state._templateDraftKey).toBe("comfort");
  });

  it("respects explicit user selection while staying on schedules", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());

    selectWeekday(state, "sunday");
    selectEntity(state, "climate.bedroom");
    applyScheduleData(state, scheduleResponse());

    expect(state._selectedWeekday).toBe("sunday");
    expect(state._selectedEntity).toBe("climate.bedroom");
  });

  it("uses today's weekday only for the initial Schedules load", () => {
    const state = host();
    state._initialScheduleWeekday = vi.fn(() => "wednesday");

    applyScheduleData(state, scheduleResponse());
    expect(state._selectedWeekday).toBe("wednesday");

    selectWeekday(state, "sunday");
    applyScheduleData(state, scheduleResponse());

    expect(state._selectedWeekday).toBe("sunday");
    expect(state._initialScheduleWeekday).toHaveBeenCalledTimes(1);
  });

  it("keeps a dirty Default draft when changing thermostat or day is cancelled", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());
    state._dirty = true;
    state._dirtyEntityId = "climate.office";
    state._draftBlocks = [{ action: ACTION_SET_TEMPERATURE, start: "09:00", temperature: 23 }];
    state._confirmDiscardChanges.mockReturnValue(false);

    expect(selectEntity(state, "climate.bedroom")).toBe(false);
    expect(selectWeekday(state, "sunday")).toBe(false);
    expect(state._selectedEntity).toBe("climate.office");
    expect(state._selectedWeekday).toBe("saturday");
    expect(state._draftBlocks[0].temperature).toBe(23);
    expect(state._dirty).toBe(true);
    expect(state._confirmDiscardChanges).toHaveBeenCalledTimes(2);
  });

  it("discards a dirty Default draft only after confirmation", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());
    state._dirty = true;
    state._dirtyEntityId = "climate.office";
    state._draftBlocks = [{ action: ACTION_SET_TEMPERATURE, start: "09:00", temperature: 23 }];

    expect(selectWeekday(state, "sunday")).toBe(true);
    expect(state._selectedWeekday).toBe("sunday");
    expect(state._draftBlocks).toEqual([]);
    expect(state._dirty).toBe(false);

    state._dirty = true;
    state._draftBlocks = [{ action: ACTION_SET_TEMPERATURE, start: "10:00", temperature: 24 }];
    expect(selectEntity(state, "climate.bedroom")).toBe(true);
    expect(state._selectedEntity).toBe("climate.bedroom");
    expect(state._draftBlocks).toEqual([]);
    expect(state._dirty).toBe(false);
    expect(state._confirmDiscardChanges).toHaveBeenCalledTimes(2);
  });

  it("preserves a dirty stored-unit draft when mismatch data reloads", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());
    state._draftBlocks = [
      { action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "09:00", temperature: 22.7 },
    ];
    state._dirty = true;
    state._dirtyEntityId = "climate.office";

    const reloaded = scheduleResponse();
    reloaded.zones["climate.office"].schedule.saturday[0].temperature = 70;
    applyScheduleData(state, reloaded);

    expect(state._draftBlocks).toEqual([
      { action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "09:00", temperature: 22.7 },
    ]);
    expect(state._dirty).toBe(true);
  });

  it("replaces a dirty template draft after a forced unit-migration reload", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());
    state._templateDraftBlocks = [
      { action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "08:00", temperature: 22 },
    ];
    state._templateDirty = true;

    const migrated = scheduleResponse();
    migrated.temperature_unit = "°F";
    migrated.home_assistant_temperature_unit = "°F";
    migrated.temperature_migration = {
      required: false,
      source_unit: "°F",
      target_unit: "°F",
      temperature_revision: 1,
    };
    migrated.templates[0].blocks[0].temperature = 70;

    applyScheduleData(state, migrated, { forceDraft: true });

    expect(state._templateDraftBlocks).toEqual([
      { action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "08:00", temperature: 70 },
    ]);
    expect(state._templateDirty).toBe(false);
  });

  it("drops a selected template that no longer exists", () => {
    const state = host();
    const data = scheduleResponse();
    data.templates = [];

    applyScheduleData(state, data);

    expect(state._selectedTemplateKey).toBe("");
    expect(state._templateDraftBlocks).toEqual([]);
  });

  it("keeps an unpersisted template when a new schedule snapshot arrives", () => {
    const state = host();
    applyScheduleData(state, scheduleResponse());
    const draft = { key: "new", name: "New template", blocks: [] };
    const blocks = [{ action: ACTION_SET_TEMPERATURE, hvac_mode: "heat", start: "09:00", temperature: 22 }];
    Object.assign(state, {
      _newTemplateDraft: draft, _templateDraftKey: draft.key, _selectedTemplateKey: "",
      _templateDirty: true, _templateDraftBlocks: blocks,
    });

    applyScheduleData(state, { ...scheduleResponse(), configuration_revision: 10 });

    expect(state._newTemplateDraft).toBe(draft);
    expect(state._templateDraftBlocks).toBe(blocks);
    expect(state._templateDirty).toBe(true);
    expect(state._selectedTemplateKey).toBe("");
    expect(state._scheduleTemplates().map(template => template.key)).toEqual(["comfort"]);
  });

  it("moves selection to a visible thermostat when a Lovelace card filters entities", () => {
    const state = host();
    state._config = { entities: ["climate.bedroom"] };
    state._hasExternalConfig = true;
    state._selectedEntity = "climate.office";

    applyScheduleData(state, scheduleResponse());

    expect(state._selectedEntity).toBe("climate.bedroom");
  });
});


describe("selected draft layout conflicts", () => {
  it("preserves a pending draft when another session changes its saved layout", () => {
    const state = host();
    Object.assign(state, { _selectedEntity: "climate.office", _dirty: true, _draftSavedDayLayoutKey: "individual", _draftDayLayoutKey: "all" });
    const data = scheduleResponse(); data.zones["climate.office"].day_layout_key = "weekdays_weekend";
    applyScheduleData(state as never, data);
    expect((state as any)._dayLayoutConflict).toBe(true);
    expect((state as any)._draftDayLayoutKey).toBe("all");
    expect(state._dirty).toBe(true);
  });
});
