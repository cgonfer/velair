// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../src/velair/i18n";
import { preconditioningSettings } from "../../src/velair/domain/preconditioning";
import { equipmentShutdownReasonKey, equipmentShutdownSecondsValid, equipmentShutdownSetpointRetained, equipmentShutdownStatusKey } from "../../src/velair/domain/equipment-shutdown";
import { roomAssistPreviewConvertPatch, roomAssistPreviewHasEffect, roomAssistPreviewPatch, ROOM_ASSIST_PREVIEW_FIELDS } from "../../src/velair/domain/room-assist-preview";
import { VelairRoomAssistGraph } from "../../src/velair/components/room-assist-graph-element";
import "../../src/velair/components/room-assist-graph-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { EquipmentShutdownStatus, RoomAssistPreviewFrame, RoomSensorAssistStatus } from "../../src/velair/types";

const shutdown = (patch: Partial<EquipmentShutdownStatus> = {}): EquipmentShutdownStatus => ({
  enabled:true, applicable:true, reason:null, status:"off", thermal_demand:false,
  requested_hvac_mode:"off", observed_hvac_mode:"off", pending_until:null, ...patch,
});
const frame = (equipment_shutdown?: EquipmentShutdownStatus): RoomAssistPreviewFrame => ({
  index:0, stage:"withdrawal", direction:"heat", demand:false, phase:"towards_lower", room_temperature:21,
  climate_temperature:21.5, target_temperature:21, applied_temperature:20,
  thresholds:{target:21,start_temperature:20.5,stop_temperature:21}, equipment_shutdown,
});

afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); });

describe("equipment shutdown public settings and comparison", () => {
  it("keeps existing installations disabled with independent zero timing defaults", () => {
    expect(preconditioningSettings()).toMatchObject({room_sensor_assist_shutdown_enabled:false,
      room_sensor_assist_minimum_on_seconds:0, room_sensor_assist_minimum_off_seconds:0});
    const saved = preconditioningSettings();
    const draft = {...saved, room_sensor_assist_shutdown_enabled:true, room_sensor_assist_minimum_on_seconds:60};
    expect(roomAssistPreviewPatch(saved,draft,ROOM_ASSIST_PREVIEW_FIELDS)).toEqual({
      room_sensor_assist_shutdown_enabled:true,room_sensor_assist_minimum_on_seconds:60,
    });
    expect(saved.room_sensor_assist_shutdown_enabled).toBe(false);
  });
  it("converts temperature edits while preserving time and switch edits across units", () => {
    const patch = {room_sensor_assist_deadband:1,room_sensor_assist_debounce_seconds:20,
      room_sensor_assist_minimum_on_seconds:60,room_sensor_assist_minimum_off_seconds:120,room_sensor_assist_shutdown_enabled:true};
    expect(roomAssistPreviewConvertPatch(patch,"°C","°F")).toEqual({...patch,room_sensor_assist_deadband:1.8});
    expect(patch.room_sensor_assist_deadband).toBe(1);
  });
  it.each([-1,.5,86401,Number.NaN,Infinity,"60",true,null])("rejects invalid duration %s instead of rounding it", value => {
    expect(equipmentShutdownSecondsValid(value)).toBe(false);
  });
  it.each([0,60,86400])("accepts whole-second boundary %s", value => expect(equipmentShutdownSecondsValid(value)).toBe(true));
  it("compares Off and timing actions independently of equal numerical setpoints", () => {
    expect(roomAssistPreviewHasEffect(frame(),frame(shutdown()))).toBe(true);
    const current=frame(shutdown({status:"minimum_off",requested_hvac_mode:"heat",pending_seconds:60}));
    const trial=frame(shutdown({status:"minimum_off",requested_hvac_mode:"heat",pending_seconds:120}));
    expect(roomAssistPreviewHasEffect(current,trial)).toBe(true);
    expect(roomAssistPreviewHasEffect(current,structuredClone(current))).toBe(false);
  });
  it("treats a waiting restart as a retained setpoint rather than an active target", () => {
    expect(equipmentShutdownSetpointRetained(shutdown({status:"minimum_off",thermal_demand:true,requested_hvac_mode:"heat"}))).toBe(true);
    expect(equipmentShutdownSetpointRetained(shutdown({enabled:false}))).toBe(false);
  });
  it("explains native fallback even while the regulation cannot apply", () => {
    expect(equipmentShutdownStatusKey(shutdown({applicable:false,status:"fallback",reason:"room_sensor_unavailable"}))).toBe("equipmentShutdownFallback");
  });
  it("identifies disabled Room Assist without reporting an unsupported HVAC mode", () => {
    expect(equipmentShutdownReasonKey("assist_disabled")).toBe("roomSensorStatusDisabled");
    expect(equipmentShutdownReasonKey("disabled")).toBe("roomSensorStatusDisabled");
  });
});

describe("shared equipment shutdown graphic", () => {
  it("keeps the room target and retained setpoint visible with independent source state", async () => {
    vi.stubGlobal("requestAnimationFrame",vi.fn(()=>1)); vi.stubGlobal("cancelAnimationFrame",vi.fn());
    const el = document.createElement("velair-room-assist-graph") as VelairRoomAssistGraph;
    el.host = {
      _t:(key:Parameters<typeof translate>[1],params?:Record<string,string>)=>translate("en",key,params),
      _formatTemperature:(value:number)=>`${value} °C`,_temperatureUnit:()=>"°C",_modeLabel:(value:string)=>value,
      _formatDateTime:(value:string)=>value,_formatScheduleTime:(value:string)=>value,
    } as unknown as VelairViewHost;
    el.entityId="climate.test";
    el.status={...frame(),enabled:true,configured:true,status:"holding",start:"17:00",
      control_intent:{active:true,valid:true,demand:false,direction:"heat",thresholds:{heat:{target:21,start_temperature:20.5,stop_temperature:21}}},
      equipment_shutdown:shutdown({supplies:[{id:"boiler",name:"Boiler",status:"demand",output_state:"on",pending_until:null}]}),
    } as RoomSensorAssistStatus;
    document.body.append(el); await el.updateComplete;
    const root=el.shadowRoot!;
    expect(root.querySelector('[data-measure="target"]')!.textContent).toContain("21 °C");
    expect(root.querySelector('[data-measure="setpoint"]')!.textContent).toContain("Retained setpoint");
    expect(root.querySelector('[data-measure="setpoint"]')!.textContent).toContain("20 °C");
    expect(root.querySelector('[data-retained="true"]')).not.toBeNull();
    expect(root.querySelector('[data-equipment-shutdown]')!.textContent).toContain("Off by Room Assist regulation");
    expect(root.querySelector('[data-shutdown-supply="boiler"]')!.textContent).toContain("Switch reports On");
    expect(root.querySelector('[data-equipment-shutdown]')!.textContent).toContain("Reported mode: off");
    expect(root.textContent).toContain("Reactivate");
    el.status={...el.status,equipment_shutdown:shutdown({enabled:false})}; await el.updateComplete;
    expect(root.querySelector('[data-equipment-shutdown]')).toBeNull();
    expect(root.querySelector('[data-retained="true"]')).toBeNull();
  });
});
