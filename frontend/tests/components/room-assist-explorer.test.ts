// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../src/velair/i18n";
import { preconditioningSettings } from "../../src/velair/domain/preconditioning";
import { roomAssistPreviewPatch, roomAssistPreviewSameOutput, roomAssistPreviewSignature } from "../../src/velair/domain/room-assist-preview";
import { VelairRoomAssistExplorer } from "../../src/velair/components/room-assist-explorer-element";
import "../../src/velair/components/room-assist-explorer-element";
import type { VelairRoomAssistGraph } from "../../src/velair/components/room-assist-graph-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import type { HomeAssistant, PreconditioningSettings, RoomAssistPreviewField, RoomAssistPreviewFrame, RoomAssistPreviewRequest, RoomAssistPreviewResponse, ScheduleResponse } from "../../src/velair/types";

const entity = "climate.example";
const fields = ["room_sensor_assist_deadband","room_sensor_assist_braking_level","room_sensor_assist_minimum_margin","room_sensor_assist_withdrawal_margin","room_sensor_assist_max_delta","room_sensor_assist_target_limit_enabled","room_sensor_assist_debounce_seconds"] as const;
function settings() { return preconditioningSettings({ room_sensor_assist_minimum_margin:1, room_sensor_assist_withdrawal_margin:null, room_sensor_assist_max_delta:2 }); }
function data(saved=settings()): ScheduleResponse { return { configuration_revision:7,temperature_unit:"°C",zones:{[entity]:{preconditioning:saved,enabled:true,schedule:{}}} } as unknown as ScheduleResponse; }
function frame(index:number): RoomAssistPreviewFrame {
  return { index,stage:(["request","continuity","withdrawal","resume"] as const)[index],direction:"heat",demand:index!==2,phase:index===2?"towards_lower":"towards_upper",
    room_temperature:[19,19.5,20.5,19][index],climate_temperature:20,target_temperature:20,applied_temperature:index===2?19:21,
    thresholds:{target:20,start_temperature:19.7,stop_temperature:20.3},target_temp_step:.5,deadband_low:19.7,deadband_high:20.3 };
}
function response(request:RoomAssistPreviewRequest, saved=settings()):RoomAssistPreviewResponse {
  return { configuration_revision:request.expected_revision??7,
    context:{entity_id:entity,hvac_mode:request.hvac_mode??"heat",available_modes:["heat","cool"],temperature_unit:"°C",minimum:5,maximum:35,step:.5,reference:null,temperature:20,climate_temperature:20,illustrative_temperature:false,illustrative_climate:false},
    settings:{current:saved,trial:{...saved,...request.preconditioning}},frames:{current:[0,1,2,3].map(frame),trial:[0,1,2,3].map(frame)},
    delay:{current:{configured:20,effective:5,other_zone_limited:true,events:[{time:0,type:"reading",reading:0},{time:.5,type:"reading",reading:1},{time:5,type:"recalculation"}]},trial:{configured:20,effective:5,other_zone_limited:true,events:[{time:0,type:"reading",reading:0},{time:.5,type:"reading",reading:1},{time:5,type:"recalculation"}]}} };
}
function anchoredResponse(request:RoomAssistPreviewRequest):RoomAssistPreviewResponse {
  const result=response(request);
  for (const variant of ["current","trial"] as const) result.frames[variant]=result.frames[variant].map((frame,index)=>({...frame,leg:index===3?"return":"outbound"}));
  if(request.cursor){
    result.cursor={...request.cursor,index:2};
    for (const variant of ["current","trial"] as const) result.frames[variant][2]={...result.frames[variant][2],room_temperature:request.cursor.room_temperature,leg:request.cursor.leg};
  }
  return result;
}
function hass(send:ReturnType<typeof vi.fn>):HomeAssistant { return {states:{[entity]:{state:"heat",attributes:{friendly_name:"Example",hvac_modes:["off","heat","cool"],min_temp:5,max_temp:35,target_temp_step:.5,current_temperature:20}}},connection:{sendMessagePromise:send},config:{unit_system:{temperature:"°C"}}} as unknown as HomeAssistant; }
async function settle(el:VelairRoomAssistExplorer) { for(let i=0;i<5;i++){await Promise.resolve();await el.updateComplete;} }
async function fixture(saved=settings(), handler?:(request:Record<string,unknown>)=>unknown) {
  const savedData=data(saved), send=vi.fn((request:Record<string,unknown>)=>handler?handler(request):Promise.resolve(request.type==="velair/preview_room_sensor_assist"?response(request as RoomAssistPreviewRequest,saved):data(saved)));
  const ha=hass(send), apply=vi.fn();
  const el=document.createElement("velair-room-assist-explorer") as VelairRoomAssistExplorer;
  el.entityId=entity;el.data=savedData;el.hass=ha;el.availableFields=fields;
  el.host={hass:ha,_data:savedData,_t:(key:Parameters<typeof translate>[1],params?:Record<string,string|number>)=>translate("en",key,params),_temperatureUnit:()=>"°C",_formatTemperature:(n:number)=>`${n} °C`,_modeLabel:(v:string)=>v,_language:()=>"en",_applyScheduleData:apply} as unknown as VelairViewHost;
  document.body.append(el);await el.updateComplete;return {el,send,ha,apply,savedData};
}
function button(el:VelairRoomAssistExplorer,text:string) { const result=[...el.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find(button=>button.textContent?.trim()===text);expect(result,text).toBeTruthy();return result!; }
async function edit(el:VelairRoomAssistExplorer,value:string) { const input=el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!;input.value=value;input.dispatchEvent(new Event("change",{bubbles:true}));await settle(el); }
beforeEach(()=>{
  Object.defineProperty(document,"hidden",{configurable:true,value:false});
  vi.stubGlobal("requestAnimationFrame",vi.fn(()=>1));vi.stubGlobal("cancelAnimationFrame",vi.fn());
  vi.stubGlobal("matchMedia",vi.fn(()=>({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  vi.spyOn(window,"confirm").mockReturnValue(true);
  Object.defineProperty(HTMLDialogElement.prototype,"showModal",{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.setAttribute("open","");})});
  Object.defineProperty(HTMLDialogElement.prototype,"close",{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.removeAttribute("open");this.dispatchEvent(new Event("close"));})});
});
afterEach(()=>{document.body.replaceChildren();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});

describe("Room Assist exploration",()=>{
  it("keeps changed demand primary when protection and a physical maximum deliver the same setpoint",async()=>{
    const saved=settings();saved.room_sensor_assist_minimum_margin=0;saved.room_sensor_assist_withdrawal_margin=0;
    const {el}=await fixture(saved,request=>{
      const result=response(request as RoomAssistPreviewRequest);result.context.maximum=20;result.context.climate_temperature=24;
      for (const variant of ["current","trial"] as const)result.frames[variant][0]={...result.frames[variant][0],room_temperature:20.7,climate_temperature:24,demand:variant === "trial",
        target_temperature:20,calculated_temperature:variant === "current"?23:25,requested_temperature:variant === "current"?20:25,applied_temperature:20,
        scheduled_target_guard:variant === "current"?"heating_ceiling":null,limited_by:variant === "trial"?"maximum":null,
        limit_temperature:variant === "trial"?20:null,thresholds:{target:20,start_temperature:18,stop_temperature:22},
        braking:{configured_level:"default",effective_level:"default",active:false,reason:null,setpoint_bound:null,stop_temperature:22,resume_temperature:18}};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_deadband");await settle(el);await edit(el,"2");
    for (const variant of ["Current","Trial"]) {
      button(el,variant).click();await settle(el);
      const text=el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent!;
      expect(text).toContain("Demand: No demand → Heating requested");expect(text).toContain("Current: Protection.");expect(text).not.toContain("Trial: Protection");
      expect(text.indexOf("Demand:")).toBeLessThan(text.indexOf("Current: Protection"));
    }
  });
  it("explains both cached protections when Default and High deliver different setpoints",async()=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);
      for (const variant of ["current","trial"] as const)result.frames[variant][0]={...result.frames[variant][0],demand:false,target_temperature:20,calculated_temperature:23,
        applied_temperature:variant === "current"?20:19,requested_temperature:variant === "current"?20:19,scheduled_target_guard:"heating_ceiling",
        thresholds:{target:20,start_temperature:20,stop_temperature:20},braking:{configured_level:variant === "current"?"default":"high",effective_level:variant === "current"?"default":"high",active:variant === "trial",reason:null,setpoint_bound:variant === "trial"?19:null,stop_temperature:20,resume_temperature:20}};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    const feedback=el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent;
    expect(feedback).toContain("Equipment · Setpoint: 20 °C → 19 °C");
    expect(feedback).toContain("Current: Protection.");expect(feedback).toContain("Trial: braking.");
  });
  it.each((["heat","cool"] as const).flatMap(direction=>[0,direction === "heat"?-1:1].map(offset=>({direction,offset}))))("attributes $direction protection only to Current with trial shift $offset",async({direction,offset})=>{
    const target=direction === "heat"?20:24,calculated=direction === "heat"?23:21;
    const saved=settings();saved.room_sensor_assist_minimum_margin=0;saved.room_sensor_assist_withdrawal_margin=0;
    const {el}=await fixture(saved,request=>{
      const result=response(request as RoomAssistPreviewRequest);result.context.hvac_mode=direction;
      for (const variant of ["current","trial"] as const)result.frames[variant][0]={...result.frames[variant][0],direction,demand:false,target_temperature:target,
        room_temperature:direction === "heat"?20.7:23.3,climate_temperature:direction === "heat"?24:20,
        applied_temperature:target+(variant === "trial"?offset:0),requested_temperature:target+(variant === "trial"?offset:0),calculated_temperature:variant === "current"?calculated:target+offset,
        scheduled_target_guard:variant === "current"?direction === "heat"?"heating_ceiling":"cooling_floor":null,
        thresholds:{target,start_temperature:target,stop_temperature:target},braking:{configured_level:"default",effective_level:"default",active:false,reason:null,setpoint_bound:null,stop_temperature:target,resume_temperature:target}};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);
    const margin=offset===0?4:5,maximum=el.shadowRoot!.querySelector<HTMLInputElement>('[data-field-editor="room_sensor_assist_max_delta"] input')!;
    maximum.value=String(margin);maximum.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    const withdrawal=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="withdrawal"]')!;withdrawal.open=true;withdrawal.dispatchEvent(new Event("toggle"));await settle(el);await edit(el,String(margin));
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).not.toContain("Trial: Protection");
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("Current: Protection.");
    button(el,"Current").click();await settle(el);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("Current: Protection.");
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;await graph.updateComplete;
    expect(graph.shadowRoot!.querySelector('[data-measure="setpoint"] small')!.textContent).toContain("Protection");
    button(el,"Trial").click();await settle(el);await graph.updateComplete;
    expect(graph.shadowRoot!.querySelector('[data-measure="setpoint"] small')).toBeNull();
    expect(el.shadowRoot!.querySelector('[data-variant-protection="current"]')!.textContent).toContain("Current: Protection");
    expect(el.shadowRoot!.querySelector('[data-variant-protection="trial"]')).toBeNull();
  });
  it("opens a read-only frozen example without creating a runtime accepted receipt",async()=>{
    const {el,send,savedData}=await fixture(), before=JSON.stringify(savedData);
    await el.open();await settle(el);
    expect(send).toHaveBeenCalledTimes(1);expect(send.mock.calls[0][0]).toMatchObject({type:"velair/preview_room_sensor_assist",entity_id:entity,preconditioning:{},expected_revision:7});
    const graph=el.shadowRoot!.querySelector("velair-room-assist-graph") as VelairRoomAssistGraph;await graph.updateComplete;
    expect(graph.status).toBeUndefined();expect(graph.example?.frame).not.toHaveProperty("control_intent");
    expect(graph.shadowRoot!.textContent).toContain("Setpoint");expect(graph.shadowRoot!.querySelector("[data-example-badge]")).not.toBeNull();
    expect(JSON.stringify(savedData)).toBe(before);
  });
  it.each(["heat","cool"] as const)("keeps graph details and cycle navigation available by default in %s without writing settings",async mode=>{
    const {el,send,savedData}=await fixture(settings(),request=>Promise.resolve(response({...request,hvac_mode:mode} as RoomAssistPreviewRequest)));
    const before=JSON.stringify(savedData);
    await el.open();await settle(el);
    const graph=el.shadowRoot!.querySelector("velair-room-assist-graph") as VelairRoomAssistGraph;await graph.updateComplete;
    expect(graph.exampleGuided).toBe(false);
    expect(graph.shadowRoot!.querySelector(".modes")).not.toBeNull();
    expect(graph.shadowRoot!.querySelector(".explanation")).not.toBeNull();
    expect(el.shadowRoot!.querySelector('[data-example-details] input[type="checkbox"]')).toBeNull();
    expect(el.shadowRoot!.querySelectorAll('[data-example-details] input[type="number"]')).toHaveLength(2);
    const stages=el.shadowRoot!.querySelectorAll<HTMLButtonElement>(".stages button");
    expect(stages).toHaveLength(4);stages[2].click();await settle(el);
    expect(stages[2].getAttribute("aria-current")).toBe("step");
    expect(graph.example?.frame.stage).toBe("withdrawal");
    expect(send).toHaveBeenCalledTimes(1);expect(JSON.stringify(savedData)).toBe(before);
  });
  it("applies only the edited explicit zero with revision, excluding example inputs and mode",async()=>{
    const {el,send,apply}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    expect(el.shadowRoot!.querySelector(".change-row .before")!.textContent).toBe("Follows request margin");
    expect(el.shadowRoot!.querySelector(".change-row .after")!.textContent).toBe("0 °C");
    button(el,"Apply changes").click();await settle(el);
    const writes=send.mock.calls.map(([r])=>r).filter(r=>r.type==="velair/update_zone_preconditioning");
    expect(writes).toEqual([{type:"velair/update_zone_preconditioning",entity_id:entity,preconditioning:{room_sensor_assist_withdrawal_margin:0},expected_revision:7}]);
    expect(apply).toHaveBeenCalledOnce();expect(el.shadowRoot!.querySelector("dialog")?.open).toBe(false);
  });
  it("returns from explicit zero to null inheritance and clears the patch when it matches saved settings",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    button(el,"Use request margin").click();await settle(el);
    expect((send.mock.calls.at(-1)![0] as unknown as RoomAssistPreviewRequest).preconditioning).toEqual({});
    expect(button(el,"Apply changes").disabled).toBe(true);
    const customized={...settings(),room_sensor_assist_withdrawal_margin:0};const other=await fixture(customized);
    await other.el.open("room_sensor_assist_withdrawal_margin");await settle(other.el);button(other.el,"Use request margin").click();await settle(other.el);
    expect((other.send.mock.calls.at(-1)![0] as unknown as RoomAssistPreviewRequest).preconditioning).toEqual({room_sensor_assist_withdrawal_margin:null});
  });
  it("switches variants at the same step and plays cached frames without requests, stopping on close",async()=>{
    const {el,send}=await fixture();await el.open();await settle(el);vi.useFakeTimers();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Next step"]')!.click();await settle(el);
    button(el,"Current").click();await settle(el);expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("1");
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("2");expect(send).toHaveBeenCalledTimes(1);
    button(el,"Discard").click();await settle(el);expect(vi.getTimerCount()).toBe(0);
  });
  it("supports reduced motion without autoplay and retains manual stepping",async()=>{
    vi.stubGlobal("matchMedia",vi.fn(()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
    const {el,send}=await fixture();await el.open();await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.disabled).toBe(true);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Next step"]')!.click();await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("1");expect(send).toHaveBeenCalledTimes(1);
  });
  it("does not replace a newer draft with a slow older response",async()=>{
    let resolve!:(value:RoomAssistPreviewResponse)=>void;let first:RoomAssistPreviewRequest|undefined;
    const {el,send}=await fixture(settings(),request=>{if(!first){first=request as RoomAssistPreviewRequest;return new Promise<RoomAssistPreviewResponse>(r=>{resolve=r;});}return Promise.resolve(response(request as RoomAssistPreviewRequest));});
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");resolve(response(first!));await settle(el);
    expect(send).toHaveBeenCalledTimes(2);expect(el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!.value).toBe("0");expect(button(el,"Apply changes").disabled).toBe(false);
  });
  it("freezes live readings but invalidates changed capabilities and preserves the patch across context refresh",async()=>{
    const {el,send,ha}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    el.hass={...ha,states:{...ha.states,[entity]:{...ha.states[entity],attributes:{...ha.states[entity].attributes,current_temperature:23}}}};await settle(el);
    expect(el.shadowRoot!.textContent).not.toContain("Configuration or device capabilities changed.");expect(send).toHaveBeenCalledTimes(2);
    el.hass={...el.hass,states:{...el.hass!.states,[entity]:{...el.hass!.states[entity],attributes:{...el.hass!.states[entity].attributes,target_temp_step:1}}}} as HomeAssistant;await settle(el);
    expect(el.shadowRoot!.textContent).toContain("Configuration or device capabilities changed.");expect(button(el,"Apply changes").disabled).toBe(true);
    el.data={...el.data!,configuration_revision:8};await settle(el);button(el,"Update example").click();await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({expected_revision:8,preconditioning:{room_sensor_assist_withdrawal_margin:0}});
  });
  it("offers direct retry after a transient load error without losing explicit zero",async()=>{
    let count=0;const {el}=await fixture(settings(),request=>++count===2?Promise.reject(new Error("temporary preview failure")):Promise.resolve(response(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");expect(el.shadowRoot!.textContent).toContain("temporary preview failure");
    button(el,"Update example").click();await settle(el);expect(el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!.value).toBe("0");expect(button(el,"Apply changes").disabled).toBe(false);
  });
  it("retains the dialog and patch after save failure and permits explicit refresh then retry",async()=>{
    let fail=true;const {el,send}=await fixture(settings(),request=>request.type==="velair/preview_room_sensor_assist"?Promise.resolve(response(request as RoomAssistPreviewRequest)):fail?Promise.reject(new Error("disk unavailable")):Promise.resolve(data()));
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");button(el,"Apply changes").click();await settle(el);
    expect(el.shadowRoot!.querySelector("dialog")?.open).toBe(true);expect(el.shadowRoot!.textContent).toContain("disk unavailable");
    fail=false;button(el,"Update example").click();await settle(el);button(el,"Apply changes").click();await settle(el);
    expect(send.mock.calls.filter(([r])=>r.type==="velair/update_zone_preconditioning")).toHaveLength(2);expect(el.shadowRoot!.querySelector("dialog")?.open).toBe(false);
  });
  it("shows event indices without pretending they are room temperatures and explains the global delay",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_debounce_seconds");await settle(el);
    const section=el.shadowRoot!.querySelector("[data-delay-example]")!;
    expect(section.textContent).toContain("Reading 1");expect(section.textContent).toContain("5 s");expect(section.textContent).toContain("Another active zone");expect(section.querySelector("li")!.textContent).not.toContain("°C");
  });
  it("preserves physical trial values and frozen example readings across Celsius/Fahrenheit refreshes",async()=>{
    let unit="°C",saved=settings();
    const {el,send,ha}=await fixture(saved,request=>{
      const req=request as RoomAssistPreviewRequest,result=response(req,saved);
      result.context={...result.context,temperature_unit:unit,temperature:req.example?.temperature??20,climate_temperature:req.example?.climate_temperature??20};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"2");
    unit="°F";saved={...settings(),room_sensor_assist_minimum_margin:1.8,room_sensor_assist_max_delta:3.6};
    el.data={...data(saved),configuration_revision:8,temperature_unit:"°F"};el.hass={...ha,config:{...ha.config,unit_system:{...ha.config.unit_system,temperature:"°F"}}};await settle(el);
    button(el,"Update example").click();await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({preconditioning:{room_sensor_assist_minimum_margin:3.6},example:{temperature:68,climate_temperature:68},expected_revision:8});
    expect(el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!.value).toBe("3.6");
    unit="°C";saved=settings();el.data={...data(saved),configuration_revision:9};el.hass=ha;await settle(el);
    button(el,"Update example").click();await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({preconditioning:{room_sensor_assist_minimum_margin:2},example:{temperature:20,climate_temperature:20},expected_revision:9});
  });
  it("renders fixed range examples with both boundaries and separate computed data",async()=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);
      result.context={...result.context,reference:"low",target_temp_low:20,target_temp_high:24};
      delete result.context.temperature;
      result.frames.current=result.frames.current.map(frame=>({...frame,target_temperature:undefined,applied_temperature:undefined,target_temp_low:20,target_temp_high:24,applied_target_temp_low:21,applied_target_temp_high:25}));result.frames.trial=result.frames.current;
      return Promise.resolve(result);
    });
    await el.open();await settle(el);const graph=el.shadowRoot!.querySelector("velair-room-assist-graph") as VelairRoomAssistGraph;await graph.updateComplete;
    expect(graph.status).toBeUndefined();expect(graph.example?.context.reference).toBe("low");
    expect(graph.shadowRoot!.querySelector('[data-measure="setpoint"]')!.textContent).toContain("21 °C – 25 °C");
    expect(graph.exampleGuided).toBe(false);
  });
  it("closes a reused zone component instead of carrying a trial into a different owner",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    el.entityId="climate.other";await settle(el);
    expect(el.shadowRoot!.querySelector("dialog")?.open).toBe(false);expect(send.mock.calls.some(([request])=>request.type==="velair/update_zone_preconditioning")).toBe(false);
  });
  it("keeps one X domain across variants and steps, without live-target tooltip claims",async()=>{
    const {el,send}=await fixture(settings(),request=>{const result=response(request as RoomAssistPreviewRequest);result.frames.trial=result.frames.trial.map(frame=>({...frame,applied_temperature:30}));return Promise.resolve(result);});
    await el.open();await settle(el);let graph=el.shadowRoot!.querySelector("velair-room-assist-graph") as VelairRoomAssistGraph;await graph.updateComplete;
    const coordinate=graph.shadowRoot!.querySelector('[data-chip-stem="target"]')!.getAttribute("x1"),domain=graph.exampleDomain;
    expect(graph.shadowRoot!.textContent).not.toContain("The real comfort target");
    button(el,"Current").click();await settle(el);graph=el.shadowRoot!.querySelector("velair-room-assist-graph") as VelairRoomAssistGraph;await graph.updateComplete;
    expect(graph.exampleDomain).toBe(domain);expect(graph.shadowRoot!.querySelector('[data-chip-stem="target"]')!.getAttribute("x1")).toBe(coordinate);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Next step"]')!.click();await settle(el);await graph.updateComplete;
    expect(graph.shadowRoot!.querySelector('[data-chip-stem="target"]')!.getAttribute("x1")).toBe(coordinate);expect(send).toHaveBeenCalledTimes(1);
  });
  it("recovers an initial missing-pair error for implicit range-only equipment",async()=>{
    const {el,ha}=await fixture(settings(),request=>{
      const req=request as RoomAssistPreviewRequest;
      if(req.example?.target_temp_low===undefined || req.example?.target_temp_high===undefined)return Promise.reject(new Error("Enter both example range boundaries"));
      const result=response(req);result.context={...result.context,reference:"low",target_temp_low:req.example.target_temp_low,target_temp_high:req.example.target_temp_high};delete result.context.temperature;
      return Promise.resolve(result);
    });
    el.data={...el.data!,zones:{...el.data!.zones,[entity]:{...el.data!.zones[entity],target_format_policy:{entity_id:entity,kind:"range",configured_modes:null,range_modes:["heat"],formats_by_mode:{heat:"range"},invalid_modes:[],uncertain:false}}}};
    el.hass={...ha,states:{...ha.states,[entity]:{...ha.states[entity],attributes:{...ha.states[entity].attributes,supported_features:2}}}};
    await el.open();await settle(el);expect(el.shadowRoot!.textContent).toContain("Enter both example range boundaries");
    let inputs=el.shadowRoot!.querySelectorAll<HTMLInputElement>(".examples input");expect(inputs).toHaveLength(3);
    inputs[0].value="20";inputs[0].dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    inputs=el.shadowRoot!.querySelectorAll<HTMLInputElement>(".examples input");inputs[1].value="24";inputs[1].dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(el.shadowRoot!.querySelector('[role="alert"]')).toBeNull();expect(el.shadowRoot!.querySelector("velair-room-assist-graph")).not.toBeNull();
  });
  it("converts retained trial values after a failed unit-change refresh",async()=>{
    let unit="°C",saved=settings(),fail=false;
    const {el,send,ha}=await fixture(saved,request=>{if(fail)return Promise.reject(new Error("temporary preview failure"));const result=response(request as RoomAssistPreviewRequest,saved);result.context={...result.context,temperature_unit:unit,temperature:(request as RoomAssistPreviewRequest).example?.temperature??20,climate_temperature:(request as RoomAssistPreviewRequest).example?.climate_temperature??20};return Promise.resolve(result);});
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"2");
    fail=true;unit="°F";saved={...settings(),room_sensor_assist_minimum_margin:1.8,room_sensor_assist_max_delta:3.6};
    el.data={...data(saved),configuration_revision:8,temperature_unit:"°F"};el.hass={...ha,config:{...ha.config,unit_system:{...ha.config.unit_system,temperature:"°F"}}};await settle(el);button(el,"Update example").click();await settle(el);
    expect(el.shadowRoot!.textContent).toContain("temporary preview failure");
    fail=false;unit="°C";saved=settings();el.data={...data(saved),configuration_revision:9};el.hass=ha;await settle(el);
    // Both the stale notice and the request-error notice provide the same safe refresh.
    button(el,"Update example").click();await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({preconditioning:{room_sensor_assist_minimum_margin:2},example:{temperature:20,climate_temperature:20},expected_revision:9});
  });
  it("starts in effective Cool consistently when the first range example cannot yet be calculated",async()=>{
    const {el,send,ha}=await fixture(settings(),request=>request.hvac_mode==="cool"?Promise.reject(new Error("Enter both example range boundaries")):Promise.resolve(response(request as RoomAssistPreviewRequest)));
    el.hass={...ha,states:{...ha.states,[entity]:{...ha.states[entity],state:"cool"}}};
    el.data={...el.data!,zones:{...el.data!.zones,[entity]:{...el.data!.zones[entity],target_format_policy:{entity_id:entity,kind:"mixed",configured_modes:["cool"],range_modes:["cool"],formats_by_mode:{heat:"single",cool:"range"},invalid_modes:[],uncertain:false}}}};
    await el.open();await settle(el);
    expect(send.mock.calls[0][0]).toMatchObject({hvac_mode:"cool"});
    const mode=el.shadowRoot!.querySelector<HTMLSelectElement>("[data-example-mode]")!;
    expect(mode.value).toBe("cool");expect(el.shadowRoot!.querySelectorAll(".examples input")).toHaveLength(3);
    mode.value="heat";mode.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({hvac_mode:"heat"});expect(el.shadowRoot!.querySelector('[role="alert"]')).toBeNull();
  });
  it("starts with the graph and closed questions, revealing only related trial controls",async()=>{
    const {el,send}=await fixture();await el.open();await settle(el);
    const body=el.shadowRoot!.querySelector(".body")!;
    expect(body.firstElementChild?.hasAttribute("data-preview-scope")).toBe(true);
    expect(el.shadowRoot!.querySelectorAll("details.question[open]")).toHaveLength(0);
    expect(el.shadowRoot!.querySelector("[data-field-editor]")).toBeNull();
    expect(el.shadowRoot!.querySelector(".changes")).toBeNull();
    const response=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="response"]')!;
    response.open=true;response.dispatchEvent(new Event("toggle"));await settle(el);
    expect([...el.shadowRoot!.querySelectorAll("[data-field-editor]")].map(node=>node.getAttribute("data-field-editor"))).toEqual(["room_sensor_assist_minimum_margin","room_sensor_assist_max_delta"]);
    expect(send).toHaveBeenCalledTimes(1);
    const withdrawal=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="withdrawal"]')!;
    withdrawal.open=true;withdrawal.dispatchEvent(new Event("toggle"));await settle(el);
    expect(response.open).toBe(false);expect(el.shadowRoot!.querySelectorAll("[data-field-editor]")).toHaveLength(1);
    await edit(el,"0");expect(send.mock.calls.at(-1)![0]).toMatchObject({preconditioning:{room_sensor_assist_withdrawal_margin:0}});
  });
  it("keeps the explained setting stable when keyboard focus moves to another editor",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const before=el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent;
    el.shadowRoot!.querySelector<HTMLInputElement>('[data-field-editor="room_sensor_assist_max_delta"] input')!.focus();await settle(el);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toBe(before);
    expect(el.shadowRoot!.querySelector("[data-explained-field]")!.textContent).toBe(translate("en","roomSensorAssistRequestMargin"));
    const question=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="response"]')!;question.open=false;question.dispatchEvent(new Event("toggle"));await settle(el);
    expect(el.shadowRoot!.querySelector("[data-explained-field]")!.textContent).toBe(translate("en","roomSensorAssistRequestMargin"));
    expect((el as unknown as {_field:string})._field).toBe("room_sensor_assist_minimum_margin");expect(send).toHaveBeenCalledTimes(2);
  });
  it("shows a nearby mobile comparison with one announcement, explicit setpoint and room decisions, and a useful slider label",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);
    const compact=el.shadowRoot!.querySelector("[data-compact-result]")!;
    expect(compact.closest(".question-content")).not.toBeNull();
    expect(compact.textContent).toContain("Setpoint");expect(compact.textContent).toContain("Heating requested");expect(compact.textContent).toContain("Room: withdraw demand at 20.3 °C");
    expect(compact.querySelector('[aria-live="polite"]')).toBeNull();
    expect(el.shadowRoot!.querySelector('input[type="range"]')!.getAttribute("aria-valuetext")).toContain("Room 19 °C");
    expect(el.shadowRoot!.querySelector("[data-preview-scope]")!.textContent).toContain("no commands");expect(send).toHaveBeenCalledTimes(1);
  });
  it("seeks a cached decision difference without more evaluations and labels comparisons of several changes",async()=>{
    const {el,send}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);
      if(Object.keys(request.preconditioning as object).length) result.frames.trial[2]={...result.frames.trial[2],applied_temperature:18};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    button(el,"See where it changes").click();await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("2");expect(send).toHaveBeenCalledTimes(2);
    const maximum=el.shadowRoot!.querySelector<HTMLInputElement>('[data-field-editor="room_sensor_assist_max_delta"] input')!;
    maximum.value="3";maximum.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("all trial changes");
  });
  it.each(["close","return"])("restores the thermal cursor and explained margin with both patches after delay %s",async(action)=>{
    const {el,send}=await fixture(settings(),request=>Promise.resolve(anchoredResponse(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    const updates=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="updates"]')!;updates.open=true;updates.dispatchEvent(new Event("toggle"));await settle(el);
    await edit(el,"5");
    if(action==="close"){updates.open=false;updates.dispatchEvent(new Event("toggle"));}else button(el,"Return to cycle").click();
    await settle(el);
    expect(el.shadowRoot!.querySelector("[data-delay-example]")).toBeNull();expect(el.shadowRoot!.querySelectorAll("details.question[open]")).toHaveLength(0);
    expect(el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!.example!.frame.room_temperature).toBe(19.08);
    expect((send.mock.calls.at(-1)![0] as RoomAssistPreviewRequest).preconditioning).toMatchObject({room_sensor_assist_minimum_margin:1.5,room_sensor_assist_debounce_seconds:5});
    expect(el.shadowRoot!.querySelector("[data-explained-field]")!.textContent).toBe(translate("en","roomSensorAssistRequestMargin"));
  });
  it("falls back to a visible thermal setting if the previous editor is hidden while viewing delay",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const updates=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="updates"]')!;updates.open=true;updates.dispatchEvent(new Event("toggle"));await settle(el);
    el.availableFields=fields.filter(field=>field!=="room_sensor_assist_minimum_margin");await settle(el);
    button(el,"Return to cycle").click();await settle(el);
    expect((el as unknown as {_field:string})._field).toBe("room_sensor_assist_deadband");
    expect(el.shadowRoot!.querySelectorAll("details.question[open]")).toHaveLength(0);
  });
  it.each([true,false])("explains a request-margin edit during withdrawal with inheritance=%s",async(inherited)=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);
      for(const variant of ["current","trial"] as const)result.frames[variant][0]={...result.frames[variant][0],demand:false,applied_temperature:18,
        minimum_margin:{configured:inherited?1.5:0,selected:"withdrawal",withdrawal_inherited:inherited,active:true,limited_by:null}};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const text=el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent;
    expect(text?.includes(translate("en","roomAssistPreviewOtherPhase"))).toBe(!inherited);
    if(inherited)expect(text).toContain("already provides at least this margin");
  });
  it.each(["heat","cool"] as const)("uses the signed final gap, not margin active, for %s no-change explanations",async(direction)=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);result.context.hvac_mode=direction;
      for(const variant of ["current","trial"] as const)result.frames[variant][0]={...result.frames[variant][0],direction,applied_temperature:direction==="heat"?19:21,
        minimum_margin:{configured:.5,selected:"request",active:false,limited_by:null}};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).not.toContain("already provides at least this margin");
  });
  it("keeps invalid example values beside their error and the last graph, without allowing Apply",async()=>{
    let fail=false;
    const {el,send}=await fixture(settings(),request=>fail?Promise.reject(new Error("Example target outside equipment limits")):Promise.resolve(response(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!,frame=graph.example!.frame;
    const target=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;fail=true;target.value="100";target.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLDetailsElement>("[data-example-details]")!.open).toBe(true);
    expect(el.shadowRoot!.querySelector("[data-example-error]")!.textContent).toContain("outside equipment limits");
    expect(el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!.value).toBe("100");expect(graph.example!.frame).toBe(frame);
    expect(el.shadowRoot!.querySelector("[data-compact-result]")!.textContent).toContain("last calculated");expect(button(el,"Apply changes").disabled).toBe(true);
    expect((send.mock.calls.at(-1)![0] as RoomAssistPreviewRequest).preconditioning).toEqual({room_sensor_assist_minimum_margin:1.5});
    button(el,"Update example").click();await settle(el);
    expect(el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")).toBe(graph);expect(graph.example!.frame).toBe(frame);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!.value).toBe("100");expect(button(el,"Apply changes").disabled).toBe(true);
    fail=false;const repaired=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;repaired.value="20";repaired.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(el.shadowRoot!.querySelector("[data-example-error]")).toBeNull();
    expect(el.shadowRoot!.querySelector<HTMLDetailsElement>("[data-example-details]")!.open).toBe(true);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!.value).toBe("20");
  });
  it("explains a changed demand decision even when the equipment setpoint is identical",async()=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest);
      if(Object.keys(request.preconditioning as object).length)result.frames.trial[0]={...result.frames.trial[0],demand:false};
      return Promise.resolve(result);
    });
    await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("Demand: Heating requested → No demand. Equipment · Setpoint is unchanged.");
  });
  it("reuses the real Spanish role labels throughout fallback explanations, sliders and pause caveats",async()=>{
    const {el}=await fixture(settings(),request=>{
      const result=response(request as RoomAssistPreviewRequest),margin=(request.preconditioning as Partial<PreconditioningSettings>).room_sensor_assist_minimum_margin;
      if(margin===1.5)result.frames.trial[0]={...result.frames.trial[0],applied_temperature:22};
      if(margin===2)result.frames.trial[0]={...result.frames.trial[0],demand:false};
      return Promise.resolve(result);
    });
    el.host={...el.host!,_t:(key,params)=>translate("es",key,params),_language:()=>"es"};
    await el.open("room_sensor_assist_minimum_margin");await settle(el);
    const feedback=()=>el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent!;
    expect(feedback()).toContain("Habitación:");expect(feedback()).not.toContain("Room:");
    expect(el.shadowRoot!.querySelector('input[type="range"]')!.getAttribute("aria-valuetext")).toContain("Habitación 19 °C");
    await edit(el,"1.1");expect(el.shadowRoot!.querySelector(".preview-support > [data-effect-navigation]")!.textContent).toContain("No cambia Consigna");
    await edit(el,"1.5");expect(feedback()).toContain("Equipo · Consigna: 21 °C → 22 °C");
    await edit(el,"2");expect(feedback()).toContain("Equipo · Consigna no cambia");
    el.shadowRoot!.querySelector<HTMLButtonElement>(`[aria-label="${translate("es","roomAssistPreviewPlay")}"]`)!.click();await settle(el);
    el.shadowRoot!.querySelector<HTMLButtonElement>(`[aria-label="${translate("es","roomAssistPreviewPause")}"]`)!.click();await settle(el);
    const caveat=el.shadowRoot!.querySelector("[data-paused-sample]")!.textContent!;
    expect(caveat).toContain("Consigna");expect(caveat).toContain("Habitación");expect(caveat).not.toContain("Setpoint");
  });
  it("keeps dynamic difference navigation below the graph and transport while retaining the sample threshold above during pause",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const preview=el.shadowRoot!.querySelector(".preview")!,feedback=preview.querySelector("[data-preview-feedback]")!;
    const action=preview.querySelector("[data-effect-navigation]")!,transport=preview.querySelector(".transport")!;
    expect(feedback.querySelector("[data-effect-navigation]")).toBeNull();
    expect(transport.compareDocumentPosition(action)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(action.parentElement!.classList.contains("preview-support")).toBe(true);
    expect(action.getAttribute("aria-hidden")).toBe("false");
    expect(preview.querySelector("[data-paused-sample]")!.getAttribute("aria-hidden")).toBe("true");
    const threshold=feedback.querySelector(".room-decision")!.textContent;
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    expect(feedback.querySelector(".room-decision")).not.toBeNull();
    expect(feedback.querySelector(".room-decision")!.textContent).toBe(threshold);
    expect(action.getAttribute("aria-hidden")).toBe("true");expect(action.hasAttribute("inert")).toBe(true);
    expect(preview.querySelector("[data-paused-sample]")!.getAttribute("aria-hidden")).toBe("false");
    expect(transport.compareDocumentPosition(preview.querySelector("[data-paused-sample]")!)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((el.constructor as typeof VelairRoomAssistExplorer).styles.cssText).toContain("min-height:2lh");
  });
  it("does not silently reuse the previous example value when a blank field is retried",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!,frame=graph.example!.frame,count=send.mock.calls.length;
    const input=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;input.value="";input.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    button(el,"Update example").click();await settle(el);
    expect(send).toHaveBeenCalledTimes(count);expect(graph.example!.frame).toBe(frame);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!.value).toBe("");expect(button(el,"Apply changes").disabled).toBe(true);
    expect(el.shadowRoot!.querySelector("[data-example-error]")!.textContent).toContain("valid number");
    input.value="20";input.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(send).toHaveBeenCalledTimes(count+1);expect(button(el,"Apply changes").disabled).toBe(false);
  });
  it("can refresh stale context with a blank example and then repair it without losing the trial",async()=>{
    const {el,send,savedData}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"1.5");
    const input=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;input.value="";input.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    el.data={...savedData,configuration_revision:8};await settle(el);expect(el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!.disabled).toBe(true);
    const count=send.mock.calls.length;button(el,"Update example").click();await settle(el);
    const repair=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;
    expect(repair.disabled).toBe(false);expect(repair.value).toBe("");expect(send).toHaveBeenCalledTimes(count);
    repair.value="20";repair.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    expect(send.mock.calls.at(-1)![0]).toMatchObject({expected_revision:8,preconditioning:{room_sensor_assist_minimum_margin:1.5}});
    expect(button(el,"Apply changes").disabled).toBe(false);
  });
  it("pauses and resumes the remaining cached transition instead of snapping or restarting it",async()=>{
    const {el,send}=await fixture();await el.open();await settle(el);vi.useFakeTimers();
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    const pause=vi.spyOn(graph,"pauseExampleMotion"),resume=vi.spyOn(graph,"resumeExampleMotion");
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    expect(graph.exampleTransitionMs).toBe(1100);
    await vi.advanceTimersByTimeAsync(400);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    const index=el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value;
    await vi.advanceTimersByTimeAsync(5000);await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe(index);
    expect(pause).toHaveBeenCalled();expect(graph.exampleTransitionMs).toBe(1100);
    resume.mockClear();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    expect(resume).toHaveBeenCalledOnce();await vi.advanceTimersByTimeAsync(650);await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe(index);
    await vi.advanceTimersByTimeAsync(60);await settle(el);
    expect(Number(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value)).toBe(Number(index)+1);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("keeps the last graph and the invalid draft visible when recalculation fails",async()=>{
    let fail=false;const {el}=await fixture(settings(),request=>fail?Promise.reject(new Error("unavailable")):Promise.resolve(response(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);
    const graph=el.shadowRoot!.querySelector("velair-room-assist-graph");fail=true;await edit(el,"0");
    expect(el.shadowRoot!.querySelector("velair-room-assist-graph")).toBe(graph);
    expect(el.shadowRoot!.textContent).toContain("Showing the last calculated example");
    expect(button(el,"Apply changes").disabled).toBe(true);
  });
  it("snaps manual navigation and variant switches, and pauses when the page is hidden",async()=>{
    const {el,send}=await fixture();await el.open();await settle(el);vi.useFakeTimers();
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"));await settle(el);
    expect(el.shadowRoot!.querySelector('[aria-label="Play"]')).not.toBeNull();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Next step"]')!.click();await settle(el);
    expect(graph.exampleTransitionMs).toBe(0);expect(vi.getTimerCount()).toBe(0);
    button(el,"Current").click();await settle(el);expect(graph.exampleTransitionMs).toBe(0);expect(send).toHaveBeenCalledTimes(1);
    Object.defineProperty(document,"hidden",{configurable:true,value:false});
  });
  it("stops playback when an example reading is cleared, retaining the trial without another request",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");vi.useFakeTimers();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    const input=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;
    input.value="";input.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    const index=el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value;
    await vi.advanceTimersByTimeAsync(5000);await settle(el);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe(index);expect(vi.getTimerCount()).toBe(0);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('[data-field-editor] input')!.value).toBe("0");expect(send).toHaveBeenCalledTimes(2);
    expect(button(el,"Apply changes").disabled).toBe(true);
  });
  it("recalculates once after a valid edit during playback and continues from cached trial frames",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);vi.useFakeTimers();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    await edit(el,"0");expect(el.shadowRoot!.querySelector('[aria-label="Pause"]')).not.toBeNull();
    expect(send.mock.calls.at(-1)![0]).toMatchObject({type:"velair/preview_room_sensor_assist",preconditioning:{room_sensor_assist_withdrawal_margin:0}});
    await vi.advanceTimersByTimeAsync(4000);await settle(el);
    expect(send).toHaveBeenCalledTimes(2);expect(send.mock.calls.some(([request])=>request.type==="velair/update_zone_preconditioning")).toBe(false);
  });
  it.each(["variant","hidden"] as const)("does not resume a pending recalculation after a later %s action",async(action)=>{
    let resolve!:(result:RoomAssistPreviewResponse)=>void,pending!:RoomAssistPreviewRequest;
    const {el}=await fixture(settings(),request=>{if((request as RoomAssistPreviewRequest).preconditioning?.room_sensor_assist_withdrawal_margin===0){pending=request as RoomAssistPreviewRequest;return new Promise<RoomAssistPreviewResponse>(r=>{resolve=r;});}return Promise.resolve(response(request as RoomAssistPreviewRequest));});
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);vi.useFakeTimers();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);await edit(el,"0");
    if(action==="variant")button(el,"Current").click();
    else {Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"));Object.defineProperty(document,"hidden",{configurable:true,value:false});}
    resolve(response(pending));await settle(el);expect(el.shadowRoot!.querySelector('[aria-label="Pause"]')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);expect(el.shadowRoot!.querySelector<HTMLInputElement>('[data-field-editor] input')!.value).toBe("0");
  });
  it("keeps paused geometry during an edit and restores the server's anchored reading instead of the old index",async()=>{
    let resolve!:(result:RoomAssistPreviewResponse)=>void,pending!:RoomAssistPreviewRequest;
    const {el,send}=await fixture(settings(),request=>{const req=request as RoomAssistPreviewRequest;if(req.cursor){pending=req;return new Promise<RoomAssistPreviewResponse>(r=>{resolve=r;});}return Promise.resolve(anchoredResponse(req));});
    await el.open("room_sensor_assist_deadband");await settle(el);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    const finish=vi.spyOn(graph,"finishExampleMotion"),pause=vi.spyOn(graph,"pauseExampleMotion");
    await edit(el,"0.8");expect(pending.cursor).toEqual({room_temperature:19.08,leg:"outbound"});
    expect(finish).not.toHaveBeenCalled();expect(pause).toHaveBeenCalled();
    resolve(anchoredResponse(pending));await settle(el);await graph.updateComplete;
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("2");
    expect(graph.example?.frame.room_temperature).toBe(19.08);expect(graph.settings?.room_sensor_assist_deadband).toBe(.8);
    expect(el.shadowRoot!.querySelector('[aria-label="Pause"]')).toBeNull();
    expect(send.mock.calls.every(([request])=>request.type==="velair/preview_room_sensor_assist")).toBe(true);
    const feedback=el.shadowRoot!.querySelector("[data-preview-feedback]")!;
    expect(feedback.compareDocumentPosition(graph)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(feedback.getAttribute("role")).toBe("status");expect(feedback.textContent).toContain("Band ±0.8 °C");
  });
  it("reuses the captured cursor for rapid edits and ignores a slower earlier anchor response",async()=>{
    const pending:{request:RoomAssistPreviewRequest;resolve:(response:RoomAssistPreviewResponse)=>void}[]=[];
    const {el}=await fixture(settings(),request=>{const req=request as RoomAssistPreviewRequest;return req.cursor?new Promise<RoomAssistPreviewResponse>(resolve=>{pending.push({request:req,resolve});}):Promise.resolve(anchoredResponse(req));});
    await el.open("room_sensor_assist_deadband");await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    const visual=vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    await edit(el,"0.8");visual.mockReturnValue(19.65);await edit(el,"0.9");
    expect(pending.map(item=>item.request.cursor)).toEqual([{room_temperature:19.08,leg:"outbound"},{room_temperature:19.08,leg:"outbound"}]);
    pending[1].resolve(anchoredResponse(pending[1].request));await settle(el);pending[0].resolve(anchoredResponse(pending[0].request));await settle(el);
    expect(graph.settings?.room_sensor_assist_deadband).toBe(.9);expect(graph.example?.frame.room_temperature).toBe(19.08);
  });
  it("keeps the thermal anchor separate from the delay clock and returns to it after editing delay",async()=>{
    const {el,send}=await fixture(settings(),request=>Promise.resolve(anchoredResponse(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_deadband");await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    const updates=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="updates"]')!;updates.open=true;updates.dispatchEvent(new Event("toggle"));await settle(el);
    await edit(el,"5");expect(send.mock.calls.at(-1)![0]).toMatchObject({cursor:{room_temperature:19.08,leg:"outbound"}});
    expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("0");
    const timing=el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-question="timing"]')!;timing.open=true;timing.dispatchEvent(new Event("toggle"));await settle(el);
    const returned=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    expect(returned.example?.frame.room_temperature).toBe(19.08);expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe("2");
  });
  it("renders separate current and trial table cells, including inherited zero and boolean values",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    const table=el.shadowRoot!.querySelector('[role="table"]')!;
    expect([...table.querySelectorAll('[role="columnheader"]')].map(node=>node.textContent)).toEqual(["Setting","Current","Trial"]);
    expect([...table.querySelectorAll('[role="cell"]')].map(node=>node.textContent)).toEqual(["Follows request margin","0 °C"]);
  });
  it("holds the complete transition without a request, then evaluates an edit at its raw paused reading",async()=>{
    const {el,send}=await fixture(settings(),request=>Promise.resolve(anchoredResponse(request as RoomAssistPreviewRequest)));
    await el.open("room_sensor_assist_deadband");await settle(el);vi.useFakeTimers();
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    const hold=vi.spyOn(graph,"holdExampleMotion"),sample=graph.example?.frame;
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    expect(send).toHaveBeenCalledTimes(1);expect(graph.example?.frame).toBe(sample);expect(hold).toHaveBeenCalled();
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("Paused at 19.08 °C");
    expect(el.shadowRoot!.querySelector(".preview")?.getAttribute("aria-busy")).toBe("false");
    expect(el.shadowRoot!.querySelector('.body > p[role="status"]')).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);await settle(el);expect(send).toHaveBeenCalledTimes(1);expect(graph.example?.frame).toBe(sample);
    await edit(el,"0.8");expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toMatchObject({cursor:{room_temperature:19.08,leg:"outbound"}});
    expect(graph.example?.frame.room_temperature).toBe(19.08);expect(graph.settings?.room_sensor_assist_deadband).toBe(.8);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).not.toContain("Paused at");
  });
  it("keeps a paused scene visible until a valid edit response, without another pause calculation",async()=>{
    let resolve!:(result:RoomAssistPreviewResponse)=>void,pending!:RoomAssistPreviewRequest;
    const {el,send}=await fixture(settings(),request=>{const req=request as RoomAssistPreviewRequest;if(req.cursor){pending=req;return new Promise<RoomAssistPreviewResponse>(r=>{resolve=r;});}return Promise.resolve(anchoredResponse(req));});
    await el.open("room_sensor_assist_deadband");await settle(el);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    const sample=graph.example?.frame;expect(send).toHaveBeenCalledTimes(1);
    await edit(el,"0.8");expect(send).toHaveBeenCalledTimes(2);expect(graph.example?.frame).toBe(sample);
    expect(el.shadowRoot!.querySelector(".preview")?.getAttribute("data-loading")).toBe("true");
    resolve(anchoredResponse(pending));await settle(el);
    expect(graph.example?.frame.room_temperature).toBe(19.08);expect(graph.settings?.room_sensor_assist_deadband).toBe(.8);
    expect(el.shadowRoot!.querySelector(".preview")?.getAttribute("aria-busy")).toBe("false");
  });
  it("clears frozen-transition feedback when explicit graph navigation releases its hold",async()=>{
    const {el}=await fixture();await el.open();await settle(el);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Play"]')!.click();await settle(el);
    const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;
    vi.spyOn(graph,"displayedExampleRoomTemperature").mockReturnValue(19.08);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Pause"]')!.click();await settle(el);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).toContain("Paused at");
    graph.dispatchEvent(new CustomEvent("room-assist-example-motion-released",{bubbles:true,composed:true}));await settle(el);
    expect(el.shadowRoot!.querySelector("[data-preview-feedback]")!.textContent).not.toContain("Paused at");
  });
});

describe("Room Assist panel alignment",()=>{
  it.each(["owner","disconnect"])("does not reopen or start observing after %s invalidates a pending open",async(reason)=>{
    const observe=vi.fn();
    vi.stubGlobal("ResizeObserver",class {observe=observe;disconnect=vi.fn();});
    const {el,send}=await fixture(),dialog=el.shadowRoot!.querySelector<HTMLDialogElement>("dialog")!;
    const opening=el.open();
    if(reason==="owner")el.entityId="climate.other";else el.remove();
    await opening;await settle(el);
    expect(dialog.open).toBe(false);expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();expect(send).not.toHaveBeenCalled();
  });
  it("tracks the panel and mobile viewport only while open, without accumulating observers",async()=>{
    const observers:{callback:()=>void;observe:ReturnType<typeof vi.fn>;disconnect:ReturnType<typeof vi.fn>}[]=[];
    vi.stubGlobal("ResizeObserver",class {
      observe=vi.fn();disconnect=vi.fn();
      constructor(readonly callback:()=>void){observers.push(this);}
    });
    vi.stubGlobal("innerWidth",1440);
    const {el}=await fixture(),panel=document.createElement("section"),root=panel.attachShadow({mode:"open"});
    document.body.append(panel);root.append(el);
    const bounds=vi.spyOn(panel,"getBoundingClientRect").mockReturnValue(new DOMRect(256,0,1184,900));
    const dialog=el.shadowRoot!.querySelector<HTMLDialogElement>("dialog")!;
    const size=vi.spyOn(dialog,"getBoundingClientRect").mockReturnValue(new DOMRect(0,0,980,800));
    await el.open();await settle(el);
    const tracking=()=>observers.filter(observer=>observer.observe.mock.calls.some(([target])=>target===panel));
    expect(dialog.style.getPropertyValue("--ra-explorer-dialog-center")).toBe("848px");
    expect(tracking()).toHaveLength(1);
    bounds.mockReturnValue(new DOMRect(64,0,1376,900));tracking()[0].callback();
    expect(dialog.style.getPropertyValue("--ra-explorer-dialog-center")).toBe("752px");
    vi.stubGlobal("innerWidth",390);size.mockReturnValue(new DOMRect(0,0,374,800));window.dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--ra-explorer-dialog-center")).toBe("195px");
    dialog.close();await settle(el);expect(tracking()[0].disconnect).toHaveBeenCalledOnce();
    vi.stubGlobal("innerWidth",1440);window.dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--ra-explorer-dialog-center")).toBe("195px");
    await el.open();await settle(el);expect(tracking()).toHaveLength(2);
    const center=dialog.style.getPropertyValue("--ra-explorer-dialog-center");
    el.remove();expect(tracking()[1].disconnect).toHaveBeenCalledOnce();
    bounds.mockReturnValue(new DOMRect(0,0,1440,900));window.dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--ra-explorer-dialog-center")).toBe(center);
  });
});

describe("Room Assist dismissal",()=>{
  function modal(el:VelairRoomAssistExplorer) {
    const dialog=el.shadowRoot!.querySelector<HTMLDialogElement>("dialog")!;
    vi.spyOn(dialog,"getBoundingClientRect").mockReturnValue({left:100,right:700,top:100,bottom:600,width:600,height:500} as DOMRect);
    return dialog;
  }
  function pointer(target:Element,type:string,x=20,y=20) {
    target.dispatchEvent(new MouseEvent(type,{bubbles:true,composed:true,clientX:x,clientY:y}));
  }
  function outside(dialog:HTMLDialogElement) { pointer(dialog,"pointerdown");pointer(dialog,"click"); }
  function cancel(dialog:HTMLDialogElement) {
    const event=new Event("cancel",{cancelable:true});dialog.dispatchEvent(event);expect(event.defaultPrevented).toBe(true);
  }
  it("closes on a clean backdrop click and restores focus without another request",async()=>{
    const {el,send}=await fixture(),entry=el.shadowRoot!.querySelector<HTMLButtonElement>(".entry")!;
    entry.focus();await el.open();await settle(el);const dialog=modal(el);
    outside(dialog);await settle(el);
    expect(dialog.open).toBe(false);expect(window.confirm).not.toHaveBeenCalled();
    expect(el.shadowRoot!.activeElement).toBe(entry);expect(send).toHaveBeenCalledTimes(1);
  });
  it("retains explicit-zero settings when discard is declined, and closes when confirmed",async()=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");
    const dialog=modal(el),calls=send.mock.calls.length;
    vi.mocked(window.confirm).mockReturnValue(false);outside(dialog);await settle(el);
    expect(window.confirm).toHaveBeenCalledWith("Discard unsaved changes?");expect(dialog.open).toBe(true);
    expect(el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!.value).toBe("0");
    vi.mocked(window.confirm).mockReturnValue(true);outside(dialog);await settle(el);
    expect(dialog.open).toBe(false);expect(send).toHaveBeenCalledTimes(calls);
    expect(send.mock.calls.some(([request])=>request.type==="velair/update_zone_preconditioning")).toBe(false);
  });
  it.each(["X","Escape","Discard"])("guards %s with the same dirty confirmation",async(action)=>{
    const {el}=await fixture();await el.open("room_sensor_assist_deadband");await settle(el);await edit(el,".8");const dialog=modal(el);
    const dismiss=()=>action==="Escape" ? cancel(dialog) : action==="X"
      ? el.shadowRoot!.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click() : button(el,"Discard").click();
    vi.mocked(window.confirm).mockReturnValue(false);dismiss();await settle(el);
    expect(dialog.open).toBe(true);expect(window.confirm).toHaveBeenCalledTimes(1);
    vi.mocked(window.confirm).mockReturnValue(true);dismiss();await settle(el);expect(dialog.open).toBe(false);
  });
  it.each(["0",""])("protects a focused, uncommitted number (%s) without calculating on Escape",async(raw)=>{
    const {el,send}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);
    const input=el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!,dialog=modal(el);
    input.focus();input.value=raw;const count=send.mock.calls.length;
    vi.mocked(window.confirm).mockReturnValue(false);cancel(dialog);await settle(el);
    expect(dialog.open).toBe(true);expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(input.value).toBe(raw);expect(el.shadowRoot!.activeElement).toBe(input);expect(send).toHaveBeenCalledTimes(count);
  });
  it("recognizes a focused number reverted to its saved value before blur",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);await edit(el,"2");
    const input=el.shadowRoot!.querySelector<HTMLInputElement>("[data-field-editor] input")!;
    input.focus();input.value="1";const dialog=modal(el);cancel(dialog);await settle(el);
    expect(dialog.open).toBe(false);expect(window.confirm).not.toHaveBeenCalled();
  });
  it("does not warn for scenario-only edits or settings restored to their saved value",async()=>{
    const {el}=await fixture();await el.open("room_sensor_assist_minimum_margin");await settle(el);
    await edit(el,"2");await edit(el,"1");
    const example=el.shadowRoot!.querySelector<HTMLInputElement>(".examples input")!;
    example.value="21";example.dispatchEvent(new Event("change",{bubbles:true}));await settle(el);
    const dialog=modal(el);outside(dialog);await settle(el);
    expect(dialog.open).toBe(false);expect(window.confirm).not.toHaveBeenCalled();
  });
  it.each(["padding","drag-out","drag-in","pointercancel","popup"])("does not dismiss for %s",async(action)=>{
    const {el}=await fixture();await el.open("room_sensor_assist_deadband");await settle(el);await edit(el,".8");const dialog=modal(el);
    if(action==="popup"){
      const graph=el.shadowRoot!.querySelector<VelairRoomAssistGraph>("velair-room-assist-graph")!;await graph.updateComplete;
      const popup=graph.shadowRoot!.querySelector(".inline-help-tooltip")!;pointer(popup,"pointerdown",800,300);pointer(popup,"click",800,300);
    }else{
      pointer(dialog,"pointerdown",action==="padding" || action==="drag-out" ? 150 : 20,150);
      if(action==="pointercancel")dialog.dispatchEvent(new Event("pointercancel"));
      pointer(dialog,"click",action==="padding" || action==="drag-in" ? 150 : 20,150);
    }
    expect(dialog.open).toBe(true);expect(window.confirm).not.toHaveBeenCalled();
  });
  it("blocks dismissal while saving and closes a successful Apply without discard confirmation",async()=>{
    let resolve!:(value:ScheduleResponse)=>void;
    const {el,send}=await fixture(settings(),request=>request.type==="velair/preview_room_sensor_assist"
      ? Promise.resolve(response(request as RoomAssistPreviewRequest)) : new Promise<ScheduleResponse>(r=>{resolve=r;}));
    await el.open("room_sensor_assist_withdrawal_margin");await settle(el);await edit(el,"0");const dialog=modal(el);
    button(el,"Apply changes").click();await settle(el);outside(dialog);cancel(dialog);
    expect(dialog.open).toBe(true);expect(window.confirm).not.toHaveBeenCalled();
    resolve(data());await settle(el);expect(dialog.open).toBe(false);expect(window.confirm).not.toHaveBeenCalled();
    expect(send.mock.calls.filter(([request])=>request.type==="velair/update_zone_preconditioning")).toHaveLength(1);
  });
  it("still protects the draft after a failed Apply",async()=>{
    const {el}=await fixture(settings(),request=>request.type==="velair/preview_room_sensor_assist"
      ? Promise.resolve(response(request as RoomAssistPreviewRequest)) : Promise.reject(new Error("disk unavailable")));
    await el.open("room_sensor_assist_deadband");await settle(el);await edit(el,".8");button(el,"Apply changes").click();await settle(el);
    const dialog=modal(el);vi.mocked(window.confirm).mockReturnValue(false);outside(dialog);expect(dialog.open).toBe(true);
    expect(window.confirm).toHaveBeenCalledTimes(1);expect(el.shadowRoot!.textContent).toContain("disk unavailable");
  });
});

describe("preview draft contract",()=>{
  it("compares null inheritance independently from zero and excludes hidden settings",()=>{
    const saved=settings(),trial={...saved,room_sensor_assist_withdrawal_margin:0,heating_setpoint_offset:2};
    expect(roomAssistPreviewPatch(saved,trial,fields)).toEqual({room_sensor_assist_withdrawal_margin:0});
    expect(roomAssistPreviewPatch(saved,trial,["room_sensor_assist_deadband"])).toEqual({});
  });
  it("compares numeric scalar and pair requests rather than rounded display strings",()=>{
    const left={...frame(0),applied_temperature:20.01},right={...frame(0),applied_temperature:20.02};
    expect(left.applied_temperature.toFixed(1)).toBe(right.applied_temperature.toFixed(1));expect(roomAssistPreviewSameOutput(left,right)).toBe(false);
    expect(roomAssistPreviewSameOutput({...left,applied_temperature:undefined,applied_target_temp_low:20.01,applied_target_temp_high:24.01},{...right,applied_temperature:undefined,applied_target_temp_low:20.02,applied_target_temp_high:24.02})).toBe(false);
  });
  it("ignores live readings in context signatures but detects unit, capability, owner and revision changes",()=>{
    const send=vi.fn(),ha=hass(send),saved=data(),signature=roomAssistPreviewSignature(saved,ha,entity);
    expect(roomAssistPreviewSignature(saved,{...ha,states:{...ha.states,[entity]:{...ha.states[entity],attributes:{...ha.states[entity].attributes,current_temperature:25}}}},entity)).toBe(signature);
    expect(roomAssistPreviewSignature({...saved,configuration_revision:8},ha,entity)).not.toBe(signature);
    expect(roomAssistPreviewSignature({...saved,temperature_unit:"°F"},ha,entity)).not.toBe(signature);
    expect(roomAssistPreviewSignature({...saved,member_to_unit:{[entity]:"room.new"}},ha,entity)).not.toBe(signature);
    const fallbackHass={...ha,states:{...ha.states,[entity]:{...ha.states[entity],attributes:{...ha.states[entity].attributes,target_temp_step:undefined}}}};
    const baseline=roomAssistPreviewSignature(saved,fallbackHass,entity);
    expect(roomAssistPreviewSignature({...saved,zones:{...saved.zones,[entity]:{...saved.zones[entity],target_temp_step_override:.5}}},fallbackHass,entity)).not.toBe(baseline);
    expect(roomAssistPreviewSignature({...saved,zones:{...saved.zones,[entity]:{...saved.zones[entity],last_reported_target_temp_step:.5}}},fallbackHass,entity)).not.toBe(baseline);
  });
});
