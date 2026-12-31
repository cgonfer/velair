// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { render } from "lit";
import type { VelairViewHost } from "../../src/velair/host-types";
import { renderClimateCard } from "../../src/velair/views/climate-card-view";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import { EVERYDAY_CLIMATE_PAUSE_ID } from "../../src/velair/constants";

describe("climate card actions", () => {
  it("updates scalar and range targets plus published HVAC modes only during Manual adjustment", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    if (!customElements.get("velair-climate-card-actions-test")) {
      customElements.define("velair-climate-card-actions-test", VelairCard);
    }
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { callService, states: { [entityId]: { state: "heat", attributes: {
      temperature: 21, min_temp: 7, max_temp: 35,
      hvac_modes: ["off", "heat", "cool"],
    } } } } as never;
    card["_data"] = {
      configured_entities: [entityId], zones: { [entityId]: { enabled: true } },
      zone_runtime: { [entityId]: { state: "scheduled", control_mode: "manual" } },
    };

    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    await card["_setClimateCardHvacMode"](entityId, "cool");
    expect(callService).toHaveBeenNthCalledWith(1, "climate", "set_temperature", {
      entity_id: entityId, temperature: 22,
    });
    expect(callService).toHaveBeenNthCalledWith(2, "climate", "set_hvac_mode", {
      entity_id: entityId, hvac_mode: "cool",
    });

    card.hass = { callService, states: { [entityId]: { state: "heat_cool", attributes: {
      target_temp_low: 18, target_temp_high: 24, min_temp: 7, max_temp: 35,
      target_temp_step: 1, supported_features: 2, hvac_modes: ["heat_cool"],
    } } } } as never;
    await card["_adjustClimateCardTarget"](entityId, "target_temp_low", 1);
    expect(callService).toHaveBeenNthCalledWith(3, "climate", "set_temperature", {
      entity_id: entityId, target_temp_low: 19, target_temp_high: 24,
    });
  });

  it("revalidates ownership, runtime and published modes before native climate services", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { callService, states: { [entityId]: { state: "heat", attributes: {
      temperature: 21, min_temp: 7, max_temp: 35, target_temp_step: 0.5, hvac_modes: ["heat"],
    } } } } as never;
    card["_data"] = {
      configured_entities: [entityId], zones: { [entityId]: { enabled: true } },
      zone_runtime: { [entityId]: { state: "scheduled", control_mode: "automatic" } },
    };
    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    card["_data"].zone_runtime[entityId] = { state: "boost", control_mode: "manual" };
    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    card["_data"].zone_runtime[entityId] = { state: "scheduled", control_mode: "manual" };
    await card["_setClimateCardHvacMode"](entityId, "cool");
    await card["_adjustClimateCardTarget"]("climate.unmanaged", "temperature", 1);
    expect(callService).not.toHaveBeenCalled();
  });

  it("accepts the exclusive Manual-adjustment pause but rejects any additional pause at service time", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { callService, states: { [entityId]: { state: "heat", attributes: {
      temperature: 21, min_temp: 7, max_temp: 35, target_temp_step: 0.5,
      hvac_modes: ["off", "heat", "cool"],
    } } } } as never;
    card["_data"] = {
      configured_entities: [entityId], zones: { [entityId]: { enabled: true } },
      zone_runtime: { [entityId]: {
        state: "paused", control_mode: "manual", pause_count: 1,
        pause_ids: ["velair.manual_adjustment"],
      } },
    };

    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    await card["_setClimateCardHvacMode"](entityId, "cool");
    expect(callService).toHaveBeenNthCalledWith(1, "climate", "set_temperature", {
      entity_id: entityId, temperature: 21.5,
    });
    expect(callService).toHaveBeenNthCalledWith(2, "climate", "set_hvac_mode", {
      entity_id: entityId, hvac_mode: "cool",
    });

    card["_data"].zone_runtime[entityId] = {
      state: "paused", control_mode: "manual", pause_count: 2,
      pause_ids: ["velair.manual_adjustment", "window.open"],
    };
    await card["_adjustClimateCardTarget"](entityId, "temperature", -1);
    await card["_setClimateCardHvacMode"](entityId, "off");
    expect(callService).toHaveBeenCalledTimes(2);
  });

  it("opens the selected climate through Home Assistant more info", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { states: { [entityId]: { state: "heat", attributes: {} } } } as never;
    const listener = vi.fn();
    card.addEventListener("hass-more-info", listener);
    card["_openClimateEntity"](entityId);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0].detail).toEqual({ entityId });
  });

  it("opens the selected climate directly in Home Assistant history", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { states: { [entityId]: { state: "heat", attributes: {} } } } as never;
    const listener = vi.fn();
    card.addEventListener("hass-more-info", listener);
    card["_openEntityHistory"](entityId);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0].detail).toEqual({ entityId, view: "history" });
  });

  it("requires explicit boost values and calls only the zone-scoped services", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    if (!customElements.get("velair-climate-card-actions-test")) {
      customElements.define("velair-climate-card-actions-test", VelairCard);
    }
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = {
      callService,
      connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
      states: { "climate.office": { state: "heat", attributes: {
        current_temperature: 20, temperature: 21, min_temp: 7, max_temp: 35,
        hvac_modes: ["off", "heat", "cool"], fan_modes: ["auto", "high"],
        preset_modes: ["eco"], swing_modes: ["off", "vertical"],
        swing_horizontal_modes: ["off", "auto"], min_humidity: 30, max_humidity: 70,
      } } },
    } as never;
    card["_data"] = { zone_runtime: { "climate.office": { state: "scheduled", target_temperature: 21 } } };
    card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);

    card["_openClimateCardBoost"]("climate.office");
    card["_updateClimateCardBoostOption"]("hvacMode", "heat");
    card["_updateClimateCardBoostOption"]("fanMode", "high");
    card["_updateClimateCardBoostOption"]("presetMode", "eco");
    card["_updateClimateCardBoostOption"]("swingMode", "vertical");
    card["_updateClimateCardBoostOption"]("swingHorizontalMode", "auto");
    card["_updateClimateCardBoost"]("humidity", "50");
    await card["_runClimateCardService"]("boost", "climate.office");
    card["_openClimateCardPause"]("climate.office");
    card["_updateClimateCardPause"]("durationMinutes", "90");
    card["_updateClimateCardPause"]("action", "turn_off");
    await card["_runClimateCardService"]("pause", "climate.office");

    expect(callService).toHaveBeenNthCalledWith(1, "velair", "boost", {
      entity_id: "climate.office",
      duration_minutes: 60,
      temperature: 21,
      hvac_mode: "heat",
      fan_mode: "high",
      preset_mode: "eco",
      swing_mode: "vertical",
      swing_horizontal_mode: "auto",
      humidity: 50,
    });
    expect(callService).toHaveBeenNthCalledWith(2, "velair", "pause_zone", {
      entity_id: "climate.office",
      expected_unpaused: true,
      action: "turn_off",
      duration_minutes: 90,
    });
    expect(callService).not.toHaveBeenCalledWith("velair", "pause", expect.anything());
  });

  it("omits duration for an explicit indefinite pause", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = { callService, connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() }, states: {} } as never;
    card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);
    card["_openClimateCardPause"]("climate.office");
    card["_updateClimateCardPause"]("indefinite", true);
    await card["_runClimateCardService"]("pause", "climate.office");
    expect(callService).toHaveBeenCalledWith("velair", "pause_zone", { entity_id: "climate.office", action: "none", expected_unpaused: true });
  });

  it("submits a one-time shutdown without creating a named pause on the Technical card", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = { callService, connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() }, states: {} } as never;
    card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);
    card["_openClimateCardPause"]("climate.office");
    card["_updateClimateCardPause"]("action", "turn_off_once");
    await card["_runClimateCardService"]("pause", "climate.office");
    expect(callService).toHaveBeenCalledExactlyOnceWith("velair", "pause_zone", {
      entity_id: "climate.office", action: "turn_off_once", duration_minutes: 60, expected_unpaused: true,
    });
  });

  it("resumes only the Everyday pause by service and never falls back to clearing all reasons", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { callService, connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() }, states: {} } as never;
    card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);
    const options = { pauseId: EVERYDAY_CLIMATE_PAUSE_ID };

    card["_openClimateCardPause"](entityId);
    card["_updateClimateCardPause"]("durationMinutes", "35");
    await card["_runClimateCardService"]("pause", entityId, options);
    await card["_runClimateCardService"]("resume", entityId, options);
    await card["_runClimateCardService"]("resume", entityId);

    expect(callService).toHaveBeenNthCalledWith(1, "velair", "pause_zone", {
      entity_id: entityId, action: "none", duration_minutes: 35, pause_id: EVERYDAY_CLIMATE_PAUSE_ID, expected_unpaused: true,
    });
    expect(callService).toHaveBeenNthCalledWith(2, "velair", "resume_zone", {
      entity_id: entityId, apply_current_schedule: true, pause_id: EVERYDAY_CLIMATE_PAUSE_ID,
    });
    expect(callService).toHaveBeenCalledTimes(2);
  });

  it("rejects a stale pause draft before the next render if ownership changes", async () => {
    const callService = vi.fn();
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    card.hass = { callService, states: {} } as never;
    card["_openClimateCardPause"](entityId);
    card["_data"] = { member_to_unit: { [entityId]: "group.office" } } as never;
    await card["_runClimateCardService"]("pause", entityId);
    expect(card["_climateCardPause"]).toBeUndefined();
    card["_openClimateCardPause"](entityId);
    card["_data"].zones = { "group.office": { pauses: [{ pause_id: "window" }] } };
    await card["_runClimateCardService"]("pause", entityId);
    expect(card["_climateCardPause"]).toBeUndefined();
    expect(callService).not.toHaveBeenCalled();
  });

  it("toggles Boost and Pause panes from the same action and keeps them mutually exclusive", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = { states: { "climate.office": { state: "heat", attributes: { current_temperature: 20, temperature: 21 } } } } as never;
    card["_data"] = { zone_runtime: { "climate.office": { state: "scheduled", target_temperature: 21 } } };

    card["_openClimateCardBoost"]("climate.office");
    expect(card["_climateCardBoost"]?.entityId).toBe("climate.office");
    expect(card["_climateCardPause"]).toBeUndefined();
    card["_openClimateCardBoost"]("climate.office");
    expect(card["_climateCardBoost"]).toBeUndefined();

    card["_openClimateCardPause"]("climate.office");
    expect(card["_climateCardPause"]?.entityId).toBe("climate.office");
    card["_openClimateCardBoost"]("climate.office");
    expect(card["_climateCardPause"]).toBeUndefined();
    expect(card["_climateCardBoost"]?.entityId).toBe("climate.office");
  });

  it("enables the household action only in new stub defaults", () => {
    expect(VelairCard.getStubConfig().climate_actions).toEqual([{ type: "boost", enabled: true }, { type: "pause", enabled: true }, { type: "planned-return", enabled: true }]);
  });
  it("guards return-pane close and switches while preserving the household episode", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const other = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    card["_openClimateCardPause"]("climate.office"); card["_openClimateCardPlannedReturn"]();
    expect(card["_climateCardPause"]).toBeUndefined(); expect(card["_climateCardPlannedReturnOpen"]).toBe(true); expect(other["_climateCardPlannedReturnOpen"]).toBe(false);
    card["_plannedReturnBusy"] = true;
    expect(card["_closeClimateCardPlannedReturn"]()).toBe(false); card["_openClimateCardBoost"]("climate.office"); expect(card["_climateCardBoost"]).toBeUndefined();
    card["_plannedReturnBusy"] = false; card["_plannedReturnDirty"] = true;
    card["_openClimateCardPause"]("climate.office"); expect(card["_climateCardPlannedReturnOpen"]).toBe(true); expect(confirm).toHaveBeenCalledOnce();
    confirm.mockReturnValue(true); card["_openClimateCardBoost"]("climate.office");
    expect(card["_climateCardPlannedReturnOpen"]).toBe(false); expect(card["_plannedReturnDirty"]).toBe(false); expect(card["_climateCardBoost"]?.entityId).toBe("climate.office");
    card["_openClimateCardPlannedReturn"](); expect(card["_climateCardBoost"]).toBeUndefined();
    card.setConfig({ view: "climate", selected_entity: "climate.bedroom" }); expect(card["_climateCardPlannedReturnOpen"]).toBe(false);
    confirm.mockRestore();
  });
  it("runs a configured Home Assistant script without interpreting its logic", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = {
      callService,
      connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
      states: { "script.ventilate": { state: "off", attributes: { friendly_name: "Ventilate" } } },
    } as never;
    card["_showSuccess"] = vi.fn();
    await card["_runClimateCardScriptAction"]({
      name: "Ventilate",
      script: "script.ventilate",
      icon: "mdi:window-open-variant",
      color: "#03a9f4",
    }, 0);
    expect(callService).toHaveBeenCalledWith("script", "turn_on", { entity_id: "script.ventilate" });
    expect(card["_showSuccess"]).toHaveBeenCalled();
    expect(card["_climateCardScriptAction"]).toBeUndefined();
    expect(card["_climateCardScriptFeedback"]).toMatchObject({
      key: "0:script.ventilate",
      status: "success",
    });
    card["_clearClimateCardScriptFeedback"]();
  });

  it("keeps a short visual error result when a script call fails", async () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = {
      callService: vi.fn().mockRejectedValue(new Error("Service rejected")),
      connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
      states: { "script.ventilate": { state: "off", attributes: {} } },
    } as never;
    await card["_runClimateCardScriptAction"]({ name: "Ventilate", script: "script.ventilate" }, 2);
    expect(card["_climateCardScriptAction"]).toBeUndefined();
    expect(card["_climateCardScriptFeedback"]).toEqual({
      key: "2:script.ventilate",
      status: "error",
      message: "Service rejected",
    });
    card["_clearClimateCardScriptFeedback"]();
  });

  it("tracks the available horizontal action scroll directions", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const row = document.createElement("div");
    Object.defineProperties(row, {
      clientWidth: { configurable: true, value: 100 },
      scrollWidth: { configurable: true, value: 260 },
      scrollLeft: { configurable: true, value: 40, writable: true },
    });
    card["_handleClimateCardActionsScroll"]({ currentTarget: row } as Event);
    expect(card["_climateCardActionsHasOverflow"]).toBe(true);
    expect(card["_climateCardActionsCanScrollLeft"]).toBe(true);
    expect(card["_climateCardActionsCanScrollRight"]).toBe(true);

    row.scrollLeft = 160;
    card["_handleClimateCardActionsScroll"]({ currentTarget: row } as Event);
    expect(card["_climateCardActionsCanScrollLeft"]).toBe(true);
    expect(card["_climateCardActionsCanScrollRight"]).toBe(false);
  });

  it("adds action arrow slots only while the content exceeds the full available width", () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const viewport = document.createElement("div");
    const row = document.createElement("div");
    viewport.append(row);
    Object.defineProperties(viewport, {
      clientWidth: { configurable: true, value: 220 },
    });
    Object.defineProperties(row, {
      clientWidth: { configurable: true, value: 172, writable: true },
      scrollWidth: { configurable: true, value: 200, writable: true },
      scrollLeft: { configurable: true, value: 0, writable: true },
    });

    card["_handleClimateCardActionsScroll"]({ currentTarget: row } as Event);

    expect(card["_climateCardActionsHasOverflow"]).toBe(false);
    expect(card["_climateCardActionsCanScrollLeft"]).toBe(false);
    expect(card["_climateCardActionsCanScrollRight"]).toBe(false);

    Object.defineProperty(row, "scrollWidth", { configurable: true, value: 300, writable: true });
    card["_handleClimateCardActionsScroll"]({ currentTarget: row } as Event);
    expect(card["_climateCardActionsHasOverflow"]).toBe(true);
    expect(card["_climateCardActionsCanScrollRight"]).toBe(true);

    Object.defineProperty(row, "scrollWidth", { configurable: true, value: 200, writable: true });
    card["_handleClimateCardActionsScroll"]({ currentTarget: row } as Event);
    expect(card["_climateCardActionsHasOverflow"]).toBe(false);
    expect(card["_climateCardActionsCanScrollLeft"]).toBe(false);
    expect(card["_climateCardActionsCanScrollRight"]).toBe(false);
  });

  it("honors confirmation and rejects missing scripts", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = {
      callService,
      connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
      states: { "script.confirmed": { state: "off", attributes: {} } },
    } as never;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await card["_runClimateCardScriptAction"]({ name: "Confirmed", script: "script.confirmed", confirmation: true }, 0);
    await card["_runClimateCardScriptAction"]({ name: "Missing", script: "script.missing" }, 1);
    expect(confirm).toHaveBeenCalled();
    expect(callService).not.toHaveBeenCalled();
    expect(card["_error"]).toBe("Script unavailable");
    confirm.mockRestore();
  });

  it("revalidates the script entity ID immediately before execution", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    card.hass = {
      callService,
      connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
      states: { "script.valid.extra": { state: "off", attributes: {} } },
    } as never;
    await card["_runClimateCardScriptAction"]({ name: "Invalid", script: "script.valid.extra" }, 0);
    expect(callService).not.toHaveBeenCalled();
    expect(card["_error"]).toBe("Script unavailable");
  });

  it("closes and cleans up More when state changes remove overflow", async () => {
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.office";
    const scripts = ["one", "two", "three"];
    card.setConfig({
      view: "climate",
      selected_entity: entityId,
      climate_actions: [
        { type: "boost" }, { type: "pause" },
        ...scripts.map((name) => ({ type: "script", name, script: `script.${name}` })),
      ],
    });
    card["_data"] = {
      configured_entities: [entityId], temperature_unit: "°C", home_assistant_temperature_unit: "°C",
      temperature_migration: { required: false }, global: { mode: "auto" },
      settings: { first_weekday: "monday", zone_order: [] },
      zones: { [entityId]: { enabled: true, schedule: {} } }, operational_status: "running",
      next_event: null, next_events: [], active_overrides: {},
      zone_runtime: { [entityId]: { state: "scheduled", control_mode: "automatic" } },
    };
    card.hass = {
      callService: vi.fn(), connection: { sendMessagePromise: vi.fn().mockResolvedValue(card["_data"]), subscribeMessage: vi.fn().mockResolvedValue(vi.fn()) },
      states: {
        [entityId]: { state: "heat", attributes: {} },
        ...Object.fromEntries(scripts.map((name) => [`script.${name}`, { state: "off", attributes: {} }])),
      },
    } as never;
    document.body.append(card);
    for (let i = 0; i < 12; i++) { await Promise.resolve(); await card.updateComplete; }
    expect(card.renderRoot.querySelector(".climate-card-actions-menu-trigger")).not.toBeNull();
    const removeListener = vi.spyOn(document, "removeEventListener");
    card["_openClimateCardActionsMenu"]();
    await card.updateComplete;
    await Promise.resolve();
    expect(card["_climateCardActionsMenuOpen"]).toBe(true);

    card["_data"] = {
      ...card["_data"],
      zone_runtime: { [entityId]: { state: "stopped", control_mode: "automatic" } },
    };
    await card.updateComplete;
    expect(card["_climateCardActionsMenuOpen"]).toBe(false);
    expect(card.renderRoot.querySelector(".climate-card-actions-menu")).toBeNull();
    expect(removeListener).toHaveBeenCalledWith("pointerdown", expect.any(Function), true);

    card["_data"] = {
      ...card["_data"],
      zone_runtime: { [entityId]: { state: "scheduled", control_mode: "automatic" } },
    };
    await card.updateComplete;
    expect(card.renderRoot.querySelector(".climate-card-actions-menu-trigger")).not.toBeNull();
    expect(card.renderRoot.querySelector(".climate-card-actions-menu")).toBeNull();
    removeListener.mockRestore();
    card.remove();
  });
});

it("initializes range-only Boost by capabilities and leaves missing limits pending", async () => {
  if (!customElements.get("velair-climate-card-actions-test")) customElements.define("velair-climate-card-actions-test", VelairCard);
  const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
  const callService = vi.fn().mockResolvedValue(undefined);
  card.hass = { callService, states: { "climate.office": { state: "heat", attributes: {
    supported_features: 394, hvac_modes: ["off", "heat", "cool", "auto"], temperature: 22,
    current_temperature: 20, min_temp: 16, max_temp: 30, target_temp_step: 0.5,
  } } } } as never;
  card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);
  card["_openClimateCardBoost"]("climate.office");
  expect(card["_climateCardBoost"]).toMatchObject({ targetKind: "range" });
  expect(card["_climateCardBoost"].low).toBeUndefined();
  expect(card["_climateCardBoost"].high).toBeUndefined();
  card["_updateClimateCardBoost"]("low", "19.5");
  card["_updateClimateCardBoost"]("high", "24");
  card["_updateClimateCardBoostOption"]("hvacMode", "auto");
  await card["_runClimateCardService"]("boost", "climate.office");
  expect(callService).toHaveBeenCalledWith("velair", "boost", { entity_id: "climate.office",
    duration_minutes: 60, target_temp_low: 19.5, target_temp_high: 24, hvac_mode: "auto" });
});

it("uses configured mixed-mode formats in Boost and native manual adjustment", async () => {
  if (!customElements.get("velair-climate-card-actions-test")) customElements.define("velair-climate-card-actions-test", VelairCard);
  const card = document.createElement("velair-climate-card-actions-test") as any;
  const callService = vi.fn().mockResolvedValue(undefined);
  const entityId = "climate.office";
  card.hass = { callService, states: { [entityId]: { state: "heat", attributes: { supported_features: 3, hvac_modes: ["heat", "cool"], temperature: 22, target_temp_low: 19, target_temp_high: 24, min_temp: 16, max_temp: 30, target_temp_step: .5 } } } };
  card._data = { configured_entities: [entityId], zones: { [entityId]: { enabled: true, target_format_policy: { entity_id: entityId, kind: "mixed", configured_modes: ["heat"], range_modes: ["heat"], formats_by_mode: { heat: "range", cool: "single" }, invalid_modes: [], uncertain: false } } }, zone_runtime: { [entityId]: { state: "scheduled", control_mode: "manual" } } };
  card._openClimateCardBoost(entityId);
  card._updateClimateCardBoostOption("hvacMode", "heat"); expect(card._climateCardBoost.targetKind).toBe("range");
  card._updateClimateCardBoost("low", "20");
  card._updateClimateCardBoostOption("hvacMode", "cool"); expect(card._climateCardBoost.targetKind).toBe("single");
  card._updateClimateCardBoost("target", "23");
  card._updateClimateCardBoostOption("hvacMode", "heat"); expect(card._climateCardBoost.low).toBe("20");
  card._updateClimateCardBoostOption("hvacMode", "cool"); expect(card._climateCardBoost.target).toBe("23");
  await card._adjustClimateCardTarget(entityId, "target_temp_low", 1);
  expect(callService).toHaveBeenCalledWith("climate", "set_temperature", { entity_id: entityId, target_temp_low: 19.5, target_temp_high: 24 });
});

  it("routes member manual actions through the shared Velair control including the shared HVAC off action", async () => {
    const callService = vi.fn().mockResolvedValue(undefined);
    const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
    const entityId = "climate.valve";
    card.hass = { callService, states: { [entityId]: { state: "heat", attributes: {
      temperature: 21, min_temp: 7, max_temp: 35, target_temp_step: .5, hvac_modes: ["off", "heat", "cool"],
    } } } } as never;
    card["_data"] = {
      configured_entities: [entityId], room_groups: { "group.room": { members: [entityId] } },
      member_to_unit: { [entityId]: "group.room" }, zones: { "group.room": { enabled: true } },
      control_unit_states: { "group.room": { state: "heat", attributes: { hvac_modes: ["off", "heat"], min_temp: 7, max_temp: 30, target_temp_step: .5 } } },
      zone_runtime: { "group.room": { state: "scheduled", control_mode: "manual" } },
    };
    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    await card["_setClimateCardHvacMode"](entityId, "cool");
    await card["_setClimateCardHvacMode"](entityId, "off");
    expect(callService).toHaveBeenNthCalledWith(1, "velair", "set_temperature", { entity_id: entityId, temperature: 21.5 });
    expect(callService).toHaveBeenNthCalledWith(2, "velair", "set_hvac_mode", { entity_id: entityId, hvac_mode: "off" });
    expect(callService).toHaveBeenCalledTimes(2);
    card.hass!.states[entityId].attributes.temperature = 30;
    await card["_adjustClimateCardTarget"](entityId, "temperature", 1);
    expect(callService).toHaveBeenCalledTimes(2);
    await card["_adjustClimateCardTarget"](entityId, "temperature", -1);
    expect(callService).toHaveBeenLastCalledWith("velair", "set_temperature", { entity_id: entityId, temperature: 29.5 });
    card.hass!.states[entityId].attributes.temperature = 7;
    await card["_adjustClimateCardTarget"](entityId, "temperature", -1);
    expect(callService).toHaveBeenCalledTimes(3);
  });

function decimalBoostCard(range = false, mode = "heat") {
  if (!customElements.get("velair-climate-card-actions-test")) customElements.define("velair-climate-card-actions-test", VelairCard);
  const card = document.createElement("velair-climate-card-actions-test") as VelairCard & Record<string, any>;
  const entityId = "climate.office";
  const callService = vi.fn().mockResolvedValue(undefined);
  card["_config"] = { view: "climate", selected_entity: entityId };
  card["_data"] = {
    configured_entities: [entityId], temperature_unit: "°C", home_assistant_temperature_unit: "°C",
    temperature_migration: { required: false }, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [] },
    zones: { [entityId]: { enabled: true, schedule: {} } }, operational_status: "running",
    next_event: null, next_events: [], active_overrides: {},
    zone_runtime: { [entityId]: { state: "scheduled", control_mode: "automatic" } },
  };
  card.hass = { callService, states: { [entityId]: { state: mode, attributes: {
    supported_features: range ? 2 : 1, hvac_modes: ["off", "heat", "cool", "heat_cool"],
    temperature: 24, target_temp_low: 19, target_temp_high: 25,
    min_temp: 7, max_temp: 35, target_temp_step: 0.5, min_humidity: 30, max_humidity: 70,
  } } } } as never;
  card["_loadSchedule"] = vi.fn().mockResolvedValue(undefined);
  card["_showSuccess"] = vi.fn();
  card["_openClimateCardBoost"](entityId);
  card["_climateCardBoost"] = { ...card["_climateCardBoost"], targetKind: range ? "range" : "single" };
  return { card, callService, entityId };
}

describe("Climate-card decimal Boost regression", () => {
  it.each(["heat", "cool"])("preserves sequential point/comma edits and sends numbers in %s", async (mode) => {
    for (const range of [false, true]) for (const separator of [".", ","]) {
      const { card, callService, entityId } = decimalBoostCard(range, mode);
      const container = document.createElement("div");
      const draw = () => render(renderClimateCard(card as unknown as VelairViewHost, entityId), container);
      draw();
      const fields = range ? ["low", "high"] : ["target"];
      for (const field of fields) {
        const input = container.querySelector<HTMLInputElement>(`input[data-target-field="${field}"]`)!;
        expect(input.type).toBe("text");
        for (const value of ["2", "24", `24${separator}`, `24${separator}5`]) {
          input.value = value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          draw();
          expect(container.querySelector(`input[data-target-field="${field}"]`)).toBe(input);
          expect(input.value).toBe(value);
          expect(card["_climateCardBoost"][field]).toBe(value);
          if (value.endsWith(separator)) {
            expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
            container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
            expect(callService).not.toHaveBeenCalled();
          }
        }
      }
      expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
      await card["_runClimateCardService"]("boost", entityId);
      expect(callService).toHaveBeenCalledWith("velair", "boost", {
        entity_id: entityId, duration_minutes: 60,
        ...(range ? { target_temp_low: 24.5, target_temp_high: 24.5 } : { temperature: 24.5 }),
      });
      render(null, container);
    }
  });

  it.each(["", "24.", "24,", "24..5", "24,5.0", "NaN", "Infinity", "0x18", "2e1", "6.5", "35.5", "24.2"])("blocks direct service invocation for scalar draft %s", async (target) => {
    const { card, callService, entityId } = decimalBoostCard();
    card["_updateClimateCardBoost"]("target", target);
    await card["_runClimateCardService"]("boost", entityId);
    expect(callService).not.toHaveBeenCalled();
    expect(card["_climateCardBoost"].target).toBe(target);
    expect(card["_error"]).toBeTruthy();
  });

  it.each([["", "25"], ["24.", "25"], ["19", "25,"], ["25", "24.5"], ["19.2", "25"], ["19", "35.5"]])("blocks invalid native range %s/%s", async (low, high) => {
    const { card, callService, entityId } = decimalBoostCard(true);
    card["_updateClimateCardBoost"]("low", low);
    card["_updateClimateCardBoost"]("high", high);
    await card["_runClimateCardService"]("boost", entityId);
    expect(callService).not.toHaveBeenCalled();
  });

  it.each([["durationMinutes", "0"], ["durationMinutes", "1.5"], ["durationMinutes", "10081"], ["durationMinutes", ""], ["humidity", "29"], ["humidity", "70.5"], ["humidity", "71"]])("retains integer and bounds checks for %s=%s", async (field, value) => {
    const { card, callService, entityId } = decimalBoostCard();
    card["_updateClimateCardBoost"](field, value);
    await card["_runClimateCardService"]("boost", entityId);
    expect(callService).not.toHaveBeenCalled();
  });

  it("uses configured fallback steps and Fahrenheit device grids for numeric Boost targets", async () => {
    for (const fahrenheit of [false, true]) {
      const { card, callService, entityId } = decimalBoostCard();
      const attributes = card.hass!.states[entityId].attributes;
      if (fahrenheit) {
        card["_data"].temperature_unit = "°F";
        attributes.min_temp = 41; attributes.max_temp = 95; attributes.target_temp_step = 0.9;
      } else {
        delete attributes.target_temp_step;
        card["_data"].zones[entityId].target_temp_step_override = 0.5;
      }
      card["_updateClimateCardBoost"]("target", fahrenheit ? "68,9" : "24,5");
      await card["_runClimateCardService"]("boost", entityId);
      expect(callService).toHaveBeenCalledWith("velair", "boost", { entity_id: entityId, duration_minutes: 60, temperature: fahrenheit ? 68.9 : 24.5 });
    }
  });
});
