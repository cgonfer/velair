// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "lit";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import { VelairProfilesView } from "../../src/velair/components/profiles-view-element";
import { VelairPresetLibrary } from "../../src/velair/components/preset-library-element";
import { VelairRoomGroupsSettings } from "../../src/velair/components/room-groups-settings-element";
import { VelairSharedDemandSettings } from "../../src/velair/components/shared-demand-settings-element";
import { renderTemplatesView } from "../../src/velair/views/templates-view";
import { movedLibraryIds, movedLibrarySubsetIds, libraryItemsInOrder } from "../../src/velair/domain/library-order";
import type { LibraryKind, ScheduleResponse, SharedSupply } from "../../src/velair/types";

if (!customElements.get("test-library-order-card")) customElements.define("test-library-order-card", VelairCard);
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

function supply(id: string): SharedSupply {
  return { id, name: `Supply ${id}`, enabled: false, switch_entity_id: `switch.${id}`, direction: "heat",
    hysteresis: 0.3, minimum_off_seconds: 0, off_delay_seconds: 0, zones: {}, suspended: false };
}
function data(): ScheduleResponse {
  return { configuration_revision: 7, configured_entities: [], control_units: [], zones: {}, global: { mode: "running", active_profile_ids: [] },
    settings: { first_weekday: "monday", zone_order: [], unit_order: ["group.a", "group.b", "group.c"], shared_demand_groups: [supply("a"), supply("b"), supply("c")] },
    profiles: ["a", "b", "c"].map(key => ({ key, name: `Profile ${key}`, zones: {} })),
    modes: ["a", "b", "c"].map(key => ({ key, name: `Mode ${key}`, profile_ids: ["b", "a"] })),
    templates: ["a", "b", "c"].map(key => ({ key, name: `Template ${key}`, blocks: [] })),
    block_presets: ["a", "b", "c"].map(key => ({ key, name: `Preset ${key}`, config: { action: "turn_off" } })),
    room_groups: Object.fromEntries(["a", "b", "c"].map(key => [`group.${key}`, { id: `group.${key}`, name: `Group ${key}`, members: [`climate.${key}`], temperature_entity_id: `climate.${key}`, delivery_mode: "all" }])),
    shared_demand_status: {}, temperature_unit: "°C", } as unknown as ScheduleResponse;
}
function reordered(before: ScheduleResponse, library: LibraryKind): ScheduleResponse {
  const next = structuredClone(before); next.configuration_revision = 8;
  if (library === "room_groups") {
    const items=Object.entries(next.room_groups??{});if(items.length>1) next.room_groups=Object.fromEntries([items[1],items[0],...items.slice(2)]);
  } else if (library === "shared_demand_groups") {
    const items=next.settings.shared_demand_groups??[];if(items.length>1) next.settings.shared_demand_groups=[items[1],items[0],...items.slice(2)];
  } else { const items = next[library]!; if(items.length>1) (next as any)[library] = [items[1], items[0], ...items.slice(2)]; }
  return next;
}
function sizedData(library: LibraryKind, count: number) {
  const before=data();
  if(library==="room_groups") before.room_groups=Object.fromEntries(Object.entries(before.room_groups!).slice(0,count));
  else if(library==="shared_demand_groups") before.settings.shared_demand_groups=before.settings.shared_demand_groups!.slice(0,count);
  else (before as any)[library]=before[library]!.slice(0,count);
  return before;
}
async function fixture(library: Exclude<LibraryKind, "templates">, before = data()) {
  const response = reordered(before, library), send = vi.fn().mockResolvedValue(response);
  const card = new VelairCard();
  const host = card as any;
  card.hass = { language: "en", states: {}, connection: { sendMessagePromise: send } } as never;
  host._data = before;
  const apply = vi.spyOn(host, "_applyScheduleData").mockImplementation(() => {});
  let element: VelairProfilesView | VelairPresetLibrary | VelairRoomGroupsSettings | VelairSharedDemandSettings;
  if (library === "profiles" || library === "modes") {
    element = new VelairProfilesView(); element.hass = card.hass; element.workspace = library;
  } else if (library === "block_presets") {
    element = new VelairPresetLibrary(); element.host = host; element.hass = card.hass;
  } else if (library === "room_groups") { element = new VelairRoomGroupsSettings(); element.host = host; }
  else { element = new VelairSharedDemandSettings(); element.host = host; }
  element.data = before; document.body.append(element); await element.updateComplete;
  return { element, state: element as any, before, response, send, apply, card };
}
const ids = (root: ParentNode, library: LibraryKind) => [...root.querySelectorAll<HTMLElement>(`.library-order-controls[data-library="${library}"]`)].map(node => node.dataset.orderId);
async function move(element: { shadowRoot: ShadowRoot | null; updateComplete: Promise<boolean> }, library: LibraryKind, id = "a") {
  const button = element.shadowRoot!.querySelector<HTMLButtonElement>(`[data-library="${library}"][data-order-id="${id}"] [data-direction="down"]`)!;
  button.focus(); button.click(); await element.updateComplete;
  await vi.waitFor(() => expect(element.shadowRoot!.querySelector<HTMLButtonElement>(`[data-library="${library}"][data-order-id="${id}"] [data-direction="up"]`)?.disabled).toBe(false));
  await element.updateComplete;
}

describe("library ordering", () => {
  const libraries=["profiles","modes","block_presets","room_groups","shared_demand_groups"] as const;
  it.each(libraries.flatMap(library=>[0,1,2].map(count=>[library,count] as const)))("shows %s arrows only for at least two saved rows (saved=%i)", async (library,count) => {
    const {element,state,send}=await fixture(library,sizedData(library,count));expect(ids(element.shadowRoot!,library)).toHaveLength(count>1?count:0);
    if(count<2){
      if(library==="profiles"||library==="modes") await state._moveLibrary(library,"a",1);
      else await state._moveLibrary(library==="room_groups"?"group.a":"a",1);
      expect(send).not.toHaveBeenCalled();
    }
  });
  it.each(libraries)("updates %s eligibility when saved items arrive or disappear in a subscription", async library => {
    const one=sizedData(library,1),{element,card,send}=await fixture(library,one);
    expect(ids(element.shadowRoot!,library)).toHaveLength(0);
    const two=sizedData(library,2);two.configuration_revision=8;element.data=two;(card as any)._data=two;await element.updateComplete;expect(ids(element.shadowRoot!,library)).toHaveLength(2);
    const latest=structuredClone(one);latest.configuration_revision=9;element.data=latest;(card as any)._data=latest;await element.updateComplete;expect(ids(element.shadowRoot!,library)).toHaveLength(0);expect(send).not.toHaveBeenCalled();
  });
  it.each([1,2])("does not count a new Room group draft with %i saved groups", async count => {
    const {element,state,send}=await fixture("room_groups",sizedData("room_groups",count));
    element.shadowRoot!.querySelectorAll<HTMLDialogElement>("dialog").forEach(dialog=>{dialog.close=vi.fn();});state._add();await element.updateComplete;
    expect(element.shadowRoot!.querySelectorAll(".library-selectable-item")).toHaveLength(count+1);
    expect(ids(element.shadowRoot!,"room_groups")).toEqual(count>1?["group.a","group.b"]:[]);
    await state._moveLibrary(state._group.id,-1);expect(send).not.toHaveBeenCalled();
  });
  it("does not create an ordering inventory from one saved supply and a new draft", async () => {
    const {element,state,send}=await fixture("shared_demand_groups",sizedData("shared_demand_groups",1));state._add();await element.updateComplete;
    expect(element.shadowRoot!.querySelectorAll(".library-selectable-item")).toHaveLength(2);expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual([]);
    await state._moveLibrary("a",1);expect(send).not.toHaveBeenCalled();
  });
  it("reorders two saved supplies while keeping a new draft out of storage and discard", async () => {
    const {element,state,send,response}=await fixture("shared_demand_groups",sizedData("shared_demand_groups",2));state._add();await element.updateComplete;
    const draftId=state._selectedSupplyId;state._patch("a",{name:"Unsaved A"});await element.updateComplete;
    expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual(["a","b"]);await state._moveLibrary("a",1);await element.updateComplete;
    expect(send).toHaveBeenCalledExactlyOnceWith({type:"velair/reorder_library",library:"shared_demand_groups",ordered_ids:["b","a"],expected_revision:7});
    expect(state._supplies().map((item:SharedSupply)=>item.id)).toEqual(["b","a",draftId]);expect(state._draft.find((item:SharedSupply)=>item.id==="a").name).toBe("Unsaved A");expect(state._selectedSupplyId).toBe(draftId);expect(state._revision).toBe(8);
    element.remove();const restored=await fixture("shared_demand_groups",response);expect(ids(restored.element.shadowRoot!,"shared_demand_groups")).toEqual(["b","a"]);expect(restored.state.hasUnsavedChanges).toBe(false);expect(restored.state._supplies().some((item:SharedSupply)=>item.id===draftId)).toBe(false);
  });
  it("hides all supply controls when pending removals leave only one visible saved row", async () => {
    const {element,state,send}=await fixture("shared_demand_groups");state._begin();state._draft=[supply("a"),supply("draft")];state._newSupplies.add("draft");await element.updateComplete;
    expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual([]);await state._moveLibrary("a",1);expect(send).not.toHaveBeenCalled();expect(element.data!.settings.shared_demand_groups).toHaveLength(3);
  });
  it("does not authorize a stale supply draft when saved rows are reordered", async () => {
    const {element,state,send}=await fixture("shared_demand_groups",sizedData("shared_demand_groups",2));state._add();await element.updateComplete;state._revision=6;
    await state._moveLibrary("a",1);await element.updateComplete;expect(state._revision).toBe(6);send.mockClear();state._revealSaveError=vi.fn().mockResolvedValue(undefined);await state._save();expect(send).not.toHaveBeenCalled();expect(state._error).toBeTruthy();
  });
  it.each(libraries)("ignores a deferred %s reorder after a newer singleton snapshot", async library => {
    const {element,state,card,send,response,apply}=await fixture(library,sizedData(library,2));let accept!:(value:ScheduleResponse)=>void;send.mockReturnValue(new Promise<ScheduleResponse>(resolve=>{accept=resolve;}));
    const old=element.shadowRoot!.querySelector<HTMLButtonElement>(`[data-library="${library}"] [data-direction="down"]`)!;old.click();await element.updateComplete;
    const singleton=sizedData(library,1);singleton.configuration_revision=9;element.data=singleton;(card as any)._data=singleton;await element.updateComplete;expect(ids(element.shadowRoot!,library)).toEqual([]);
    accept(response);await vi.waitFor(()=>expect(state._busy).toBe(library==="profiles"||library==="modes"?undefined:false));await element.updateComplete;
    old.dispatchEvent(new MouseEvent("click",{bubbles:true,composed:true}));await element.updateComplete;
    expect(element.data).toBe(singleton);expect(send).toHaveBeenCalledTimes(1);expect(apply).not.toHaveBeenCalled();expect(ids(element.shadowRoot!,library)).toEqual([]);
  });
  it("restores ordering eligibility after discarding an unsaved supply removal", async () => {
    const before=sizedData("shared_demand_groups",2),{element,state,send}=await fixture("shared_demand_groups",before);state._remove("b");await element.updateComplete;
    expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual([]);expect(send).not.toHaveBeenCalled();element.remove();
    const restored=await fixture("shared_demand_groups",before);expect(ids(restored.element.shadowRoot!,"shared_demand_groups")).toEqual(["a","b"]);
  });
  it("shows supply arrows only after a second draft is successfully saved", async () => {
    const withRoom=(id:string)=>({...supply(id),zones:{"group.a":{}}}),initial=sizedData("shared_demand_groups",1);initial.control_units=["group.a"];initial.settings.shared_demand_groups=[withRoom("a")];
    const {element,state,card,send,before}=await fixture("shared_demand_groups",initial);
    (card.hass as any).states={"switch.a":{state:"off",attributes:{}},"switch.new":{state:"off",attributes:{}}};state._begin();state._draft=[withRoom("a"),withRoom("new")];state._newSupplies.add("new");await element.updateComplete;
    send.mockRejectedValueOnce({message:"Save failed"});state._revealSaveError=vi.fn().mockResolvedValue(undefined);await state._save();await element.updateComplete;
    expect(element.data).toBe(before);expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual([]);expect(state.hasUnsavedChanges).toBe(true);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({type:"velair/update_shared_demand"}));
    const saved=structuredClone(before);saved.configuration_revision=8;saved.settings.shared_demand_groups=[withRoom("a"),withRoom("new")];send.mockResolvedValueOnce(saved);await state._save();await element.updateComplete;
    expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual(["a","new"]);expect(state.hasUnsavedChanges).toBe(false);expect(send).toHaveBeenLastCalledWith(expect.objectContaining({type:"velair/update_shared_demand",expected_revision:7}));
  });
  it("saves an explicitly added supply after reordering without reverting the confirmed order", async () => {
    const withRoom=(id:string)=>({...supply(id),zones:{"group.a":{}}}),initial=sizedData("shared_demand_groups",2);initial.control_units=["group.a"];initial.settings.shared_demand_groups=[withRoom("a"),withRoom("b")];
    const {element,state,card,send,response}=await fixture("shared_demand_groups",initial);
    (card.hass as any).states=Object.fromEntries(["a","b","new"].map(id=>[`switch.${id}`,{state:"off",attributes:{}}]));state._begin();state._draft=[withRoom("a"),withRoom("b"),withRoom("new")];state._newSupplies.add("new");await element.updateComplete;
    await state._moveLibrary("a",1);await element.updateComplete;expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual(["b","a"]);
    const saved=structuredClone(response);saved.configuration_revision=9;saved.settings.shared_demand_groups=[withRoom("b"),withRoom("a"),withRoom("new")];send.mockResolvedValueOnce(saved);await state._save();await element.updateComplete;
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({type:"velair/update_shared_demand",expected_revision:8,groups:saved.settings.shared_demand_groups}));expect(ids(element.shadowRoot!,"shared_demand_groups")).toEqual(["b","a","new"]);
  });
  it.each(["modes","block_presets"] as const)("does not count a new unsaved %s editor as a second stored item", async library => {
    const {element,state,send}=await fixture(library,sizedData(library,1));if(library==="modes")state._createMode();else state._edit();await element.updateComplete;
    expect(ids(element.shadowRoot!,library)).toEqual([]);expect(send).not.toHaveBeenCalled();
  });
  it.each([0,1,2])("counts only %i saved Templates when rendering controls", count => {
    const before=sizedData("templates",count),container=document.createElement("div");
    const host={_data:before,_scheduleTemplates:()=>before.templates,_selectedTemplateKey:"",_templateDraftBlocks:[],_templateLabel:(item:{name:string})=>item.name,_templateNameInputValue:()=>"",_templateListClass:()=>"template-list-wrap",_moveTemplateItem:vi.fn(),_selectTemplate:vi.fn(),_t:(key:string)=>key,_templateAction:undefined} as any;
    render(renderTemplatesView(host),container);expect(ids(container,"templates")).toHaveLength(count>1?count:0);expect(host._moveTemplateItem).not.toHaveBeenCalled();
  });
  it.each([
    ["profiles", "_selectedKey", "b"], ["modes", "_selectedModeKey", "b"],
    ["block_presets", "_key", "b"], ["room_groups", "_selectedId", "group.b"],
    ["shared_demand_groups", "_selectedSupplyId", "b"],
  ] as const)("selects %s from the row gaps through its existing main button exactly once", async (library, selectedKey, id) => {
    const { element, state, send } = await fixture(library);
    if (library === "room_groups") {
      element.shadowRoot!.querySelectorAll<HTMLDialogElement>("dialog").forEach(dialog => { dialog.close = vi.fn(); });
    }
    const row = element.shadowRoot!.querySelector(`[data-library="${library}"][data-order-id="${id}"]`)!.closest<HTMLElement>(".library-order-item")!;
    const main = row.querySelector<HTMLButtonElement>(".template-item-main")!, selected = vi.fn();
    main.addEventListener("click", selected);row.click();await element.updateComplete;
    expect(selected).toHaveBeenCalledTimes(1);expect(state[selectedKey]).toBe(id);expect(send).not.toHaveBeenCalled();
    main.click();await element.updateComplete;expect(selected).toHaveBeenCalledTimes(2);
  });
  it.each([
    ["profiles", "_deleteProfile"], ["modes", "_deleteMode"], ["block_presets", "_delete"],
    ["room_groups", "_requestRemove"], ["shared_demand_groups", "_remove"],
  ] as const)("keeps %s delete actions separate from row selection", async (library, method) => {
    const { element, state } = await fixture(library), remove = vi.spyOn(state, method).mockImplementation(() => undefined);
    const row = element.shadowRoot!.querySelector(`[data-library="${library}"]`)!.closest<HTMLElement>(".library-order-item")!;
    const selected = vi.fn();row.querySelector(".template-item-main")!.addEventListener("click", selected);
    const button = row.querySelector<HTMLButtonElement>(".template-item-delete")!;expect(button.disabled).toBe(false);button.click();
    expect(remove).toHaveBeenCalledTimes(1);expect(selected).not.toHaveBeenCalled();
  });
  it.each(["profiles", "modes", "block_presets"] as const)("retains %s discard protection when selecting through a row gap", async library => {
    const { element, state } = await fixture(library);
    const key = library === "profiles" ? "_selectedKey" : library === "modes" ? "_selectedModeKey" : "_key";
    const row = (id: string) => element.shadowRoot!.querySelector(`[data-library="${library}"][data-order-id="${id}"]`)!.closest<HTMLElement>(".library-order-item")!;
    row("a").click();await element.updateComplete;
    if (library === "profiles") state._dirty = true;
    else if (library === "modes") state._modeDirty = true;
    else state._name = "Unsaved preset name";
    await element.updateComplete;const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    row("b").click();await element.updateComplete;
    expect(confirm).toHaveBeenCalledTimes(1);expect(state[key]).toBe("a");
  });
  it("keeps Profile activation and exception actions separate from editing", async () => {
    const { element, state } = await fixture("profiles");
    const activate = vi.spyOn(state, "_activate").mockResolvedValue(undefined), apply = vi.spyOn(state, "_changeOverrides").mockResolvedValue(undefined);
    const row = element.shadowRoot!.querySelector('[data-library="profiles"][data-order-id="b"]')!.closest<HTMLElement>(".library-order-item")!;
    const selected = vi.fn();row.querySelector(".template-item-main")!.addEventListener("click", selected);
    const activation = row.querySelector<HTMLButtonElement>(".profile-item-activate")!, exception = row.querySelector<HTMLButtonElement>(".profile-item-apply")!;
    expect(activation.disabled).toBe(false);expect(exception.disabled).toBe(false);activation.click();exception.click();
    expect(activate).toHaveBeenCalledExactlyOnceWith("b");expect(apply).toHaveBeenCalledTimes(1);expect(selected).not.toHaveBeenCalled();
  });
  it.each(["profiles", "modes"] as const)("keeps the %s identity icon selectable above its order controls", async library => {
    const { element, state, send } = await fixture(library);
    const selectedKey = library === "profiles" ? "_selectedKey" : "_selectedModeKey";
    await move(element, library);
    expect(state[selectedKey]).toBe("");
    const controls = element.shadowRoot!.querySelector<HTMLElement>(`[data-library="${library}"][data-order-id="a"]`)!;
    const icon = controls.parentElement!.querySelector<HTMLElement>(".library-item-leading-icon")!;
    icon.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    await element.updateComplete;
    expect(state[selectedKey]).toBe("a");
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "velair/reorder_library", library, ordered_ids: ["b", "a", "c"], expected_revision: 7 });
  });

  it("moves only the requested identity and preserves unknown/new draft ordering", () => {
    const input = ["a", "b", "c"];
    expect(movedLibraryIds(input, "b", -1)).toEqual(["b", "a", "c"]); expect(input).toEqual(["a", "b", "c"]);
    expect(movedLibraryIds(input, "a", -1)).toBeUndefined(); expect(movedLibraryIds(input, "missing", 1)).toBeUndefined();
    expect(movedLibrarySubsetIds(input, ["a", "c"], "a", 1)).toEqual(["c", "b", "a"]);
    const items = [{ id: "a", draft: true }, { id: "new" }, { id: "b" }, { id: "other" }];
    expect(libraryItemsInOrder(items, ["b", "a"], item => item.id)).toEqual([items[2], items[0], items[1], items[3]]);
  });
  it.each(["profiles", "modes", "block_presets", "room_groups", "shared_demand_groups"] as const)("persists %s through the narrow API, keeps focus with its identity and fixes boundary controls", async library => {
    const { element, send, before } = await fixture(library);
    const id = library === "room_groups" ? "group.a" : "a";
    const root = element.shadowRoot!;
    const first = root.querySelector<HTMLButtonElement>(`[data-library="${library}"] [data-direction="up"]`)!;
    expect(first.disabled).toBe(true); expect(first.getAttribute("aria-label")).toContain(library === "room_groups" ? "Group a" : library === "shared_demand_groups" ? "Supply a" : library === "block_presets" ? "Preset a" : library === "modes" ? "Mode a" : "Profile a");
    await move(element, library, id);
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "velair/reorder_library", library, ordered_ids: library === "room_groups" ? ["group.b", "group.a", "group.c"] : ["b", "a", "c"], expected_revision: 7 });
    expect(ids(root, library)).toEqual(library === "room_groups" ? ["group.b", "group.a", "group.c"] : ["b", "a", "c"]);
    expect((root.activeElement?.parentElement as HTMLElement)?.dataset.orderId).toBe(id);
    expect(before.modes![0].profile_ids).toEqual(["b", "a"]);
  });
  it("keeps a dirty Profile and rebases only its own current revision", async () => {
    const { element, state } = await fixture("profiles");
    element.shadowRoot!.querySelector<HTMLButtonElement>(".profile-item-main")!.click(); await element.updateComplete;
    state._draft = { ...state._draft, name: "Unsaved profile" }; state._setDirty(true); await element.updateComplete;
    await move(element, "profiles");
    expect(state._draft.name).toBe("Unsaved profile"); expect(state._dirty).toBe(true); expect(state._selectedKey).toBe("a"); expect(state._configurationRevision).toBe(8);
  });
  it("does not authorize an already stale Profile draft after ordering", async () => {
    const { element, state } = await fixture("profiles"); state._dirty = true; state._configurationRevision = 6;
    await move(element, "profiles"); expect(state._configurationRevision).toBe(6);
  });
  it("keeps a dirty preset and its selected identity after ordering", async () => {
    const { element, state } = await fixture("block_presets");
    (element as VelairPresetLibrary).editPreset("a"); await element.updateComplete;
    state._name = "Unsaved preset"; await element.updateComplete;
    await move(element, "block_presets");
    expect(state._key).toBe("a"); expect(state._name).toBe("Unsaved preset"); expect(state._isDirty).toBe(true); expect(state._revision).toBe(8);
  });
  it("publishes the rebased preset draft so navigation restores a saveable draft", async () => {
    const { element, state, card, response, send } = await fixture("block_presets");
    let published: any;
    element.addEventListener("velair-dirty-changed", event => { published = (event as CustomEvent).detail; });
    (element as VelairPresetLibrary).editPreset("a"); await element.updateComplete;
    state._name = "Unsaved preset"; await element.updateComplete;
    await move(element, "block_presets");
    expect(published.draft.revision).toBe(8); expect(published.busy).toBe(false);
    element.remove();
    const restored = new VelairPresetLibrary(); restored.host = card as any; restored.hass = card.hass;
    restored.data = response; restored.draft = published.draft; document.body.append(restored); await restored.updateComplete;
    expect((restored as any)._name).toBe("Unsaved preset");
    restored.shadowRoot!.querySelector<HTMLButtonElement>(".template-detail-actions button")!.click();
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "velair/set_block_preset", key: "a", name: "Unsaved preset", expected_revision: 8 })));
  });
  it("keeps a dirty group and its preview revision while reordering saved groups", async () => {
    const { element, state } = await fixture("room_groups");
    state._change({ name: "Unsaved group" }); await element.updateComplete;
    await move(element, "room_groups", "group.a");
    expect(state._group.name).toBe("Unsaved group"); expect(state._selectedId).toBe("group.a"); expect(state._dirty).toBe(true); expect(state._revision).toBe(8);
  });
  it("preserves supply field edits while rebasing its saved snapshot and display order", async () => {
    const { element, state, response } = await fixture("shared_demand_groups");
    state._patch("a", { name: "Unsaved supply" }); await element.updateComplete;
    await move(element, "shared_demand_groups");
    expect(state._draft.find((item: SharedSupply) => item.id === "a").name).toBe("Unsaved supply");
    expect(state._selectedSupplyId).toBe("a"); expect(state.hasUnsavedChanges).toBe(true); expect(state._revision).toBe(8);
    expect(state._snapshot).toBe(JSON.stringify(response.settings.shared_demand_groups));
    expect(state._supplies().map((item: SharedSupply) => item.id)).toEqual(["b", "a", "c"]);
  });
  it("moves visible supplies across pending removals without saving membership changes or new draft rows", async () => {
    const { element, state, before, send } = await fixture("shared_demand_groups");
    state._begin(); state._draft = [supply("a"), supply("c"), supply("new")]; state._newSupplies.add("new");
    await element.updateComplete;
    const response = structuredClone(before); response.configuration_revision = 8;
    response.settings.shared_demand_groups = [supply("c"), supply("b"), supply("a")]; send.mockResolvedValue(response);
    expect(element.shadowRoot!.querySelector('[data-order-id="new"]')).toBeNull();
    await move(element, "shared_demand_groups");
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "velair/reorder_library", library: "shared_demand_groups", ordered_ids: ["c", "b", "a"], expected_revision: 7 });
    expect(ids(element.shadowRoot!, "shared_demand_groups")).toEqual(["c", "a"]);
    expect([...element.shadowRoot!.querySelectorAll<HTMLElement>("[data-select-supply]")].map(row=>row.dataset.selectSupply)).toEqual(["c","a","new"]);
    expect(state._draft.map((item: SharedSupply) => item.id)).toEqual(["c", "a", "new"]);
    expect(element.data!.settings.shared_demand_groups!.map(item => item.id)).toEqual(["c", "b", "a"]);
  });
  it("leaves confirmed order and dirty content unchanged on failure", async () => {
    const { element, state, send } = await fixture("shared_demand_groups");
    state._patch("a", { name: "Unsaved supply" }); await element.updateComplete;
    send.mockRejectedValue({ message: "Configuration changed; reload before saving" });
    element.shadowRoot!.querySelector<HTMLButtonElement>('[data-order-id="a"] [data-direction="down"]')!.click();
    await vi.waitFor(() => expect(state._error).toContain("Configuration changed")); await element.updateComplete;
    expect(ids(element.shadowRoot!, "shared_demand_groups")).toEqual(["a", "b", "c"]);
    expect(state._draft[0].name).toBe("Unsaved supply"); expect(state._revision).toBe(7);
  });
  it.each(["profiles", "modes", "block_presets", "room_groups", "shared_demand_groups"] as const)("ignores a delayed %s reorder reply after a newer subscription", async library => {
    const { element, state, before, response, send, card, apply } = await fixture(library);
    let accept!: (value: ScheduleResponse) => void;
    send.mockReturnValue(new Promise<ScheduleResponse>(resolve => { accept = resolve; }));
    const id = library === "room_groups" ? "group.a" : "a";
    element.shadowRoot!.querySelector<HTMLButtonElement>(`[data-library="${library}"][data-order-id="${id}"] [data-direction="down"]`)!.click();
    await element.updateComplete;
    const newer = { ...before, configuration_revision: 9 };
    element.data = newer; (card as any)._data = newer; await element.updateComplete;
    accept(response); await vi.waitFor(() => expect(state._busy).toBe(library === "profiles" || library === "modes" ? undefined : false));
    expect(element.data).toBe(newer); expect(apply).not.toHaveBeenCalled();
  });
  it("keeps dirty Mode membership order intact while available Profile choices follow their library", async () => {
    const { element, state } = await fixture("modes");
    element.shadowRoot!.querySelector<HTMLButtonElement>(".mode-item.custom .template-item-main")!.click(); await element.updateComplete;
    state._modeDraft = { ...state._modeDraft, name: "Unsaved Mode", profileIds: ["b", "a"] }; state._modeDirty = true;
    await element.updateComplete; await move(element, "modes");
    expect(state._modeDraft.name).toBe("Unsaved Mode"); expect(state._modeDraft.profileIds).toEqual(["b", "a"]);
    expect([...element.shadowRoot!.querySelectorAll(".mode-profile-choice code")].map(node => node.textContent)).toEqual(["a", "b", "c"]);
  });
  it("renders Template controls and delegates the intended move without selecting or saving the template", () => {
    const container = document.createElement("div"), moveTemplate = vi.fn();
    const before = data();
    const host = { _data: before, _scheduleTemplates: () => before.templates, _selectedTemplateKey: "", _templateDraftBlocks: [],
      _templateLabel: (item: { name: string }) => item.name, _templateNameInputValue: () => "", _templateListClass: () => "template-list-wrap",
      _moveTemplateItem: moveTemplate, _selectTemplate: vi.fn(), _t: (key: string) => key, _templateAction: undefined } as any;
    render(renderTemplatesView(host), container);
    container.querySelector<HTMLButtonElement>('[data-library="templates"][data-order-id="a"] [data-direction="down"]')!.click();
    expect(moveTemplate).toHaveBeenCalledExactlyOnceWith("a", 1); expect(host._selectTemplate).not.toHaveBeenCalled();
    const row = container.querySelector('[data-library="templates"][data-order-id="a"]')!.closest<HTMLElement>(".library-order-item")!;
    row.click();expect(host._selectTemplate).toHaveBeenCalledExactlyOnceWith("a");
    row.querySelector<HTMLButtonElement>(".template-item-main")!.click();expect(host._selectTemplate).toHaveBeenCalledTimes(2);
    host._selectTemplate.mockClear().mockImplementation((key: string) => { host._selectedTemplateKey = key; });
    host._deleteSelectedTemplate = vi.fn();
    container.querySelector('[data-library="templates"][data-order-id="b"]')!.closest(".library-order-item")!.querySelector<HTMLButtonElement>(".template-item-delete")!.click();
    expect(host._selectTemplate).toHaveBeenCalledExactlyOnceWith("b");expect(host._deleteSelectedTemplate).toHaveBeenCalledTimes(1);
  });
  it("saves template display order while retaining dirty fields and an already-stale schedule revision", async () => {
    const before = data(), response = reordered(before, "templates");
    const reorder = vi.fn().mockResolvedValue(response), apply = vi.fn(), root = document.createElement("div");
    const state = { _api: () => ({ reorderLibrary: reorder }), _data: before, _templateAction: undefined,
      _scheduleTemplates: () => before.templates, _templateConfigurationRevision: 7, _draftConfigurationRevision: 6,
      _templateNameDraft: "Unsaved template", _templateDirty: true, _isScheduleResponseCurrent: () => true,
      _applyScheduleData: apply, updateComplete: Promise.resolve(true), renderRoot: root };
    await (VelairCard.prototype as any)._moveTemplateItem.call(state, "a", 1);
    expect(reorder).toHaveBeenCalledExactlyOnceWith("templates", ["b", "a", "c"], 7);
    expect(apply).toHaveBeenCalledExactlyOnceWith(response); expect(state._templateConfigurationRevision).toBe(8);
    expect(state._draftConfigurationRevision).toBe(6); expect(state._templateNameDraft).toBe("Unsaved template"); expect(state._templateDirty).toBe(true);
  });
  it("does not rebase a template draft from a delayed reply older than its current snapshot", async () => {
    const before = data(), response = reordered(before, "templates"), apply = vi.fn();
    let accept!: (value: ScheduleResponse) => void;
    const reorder = vi.fn().mockReturnValue(new Promise<ScheduleResponse>(resolve => { accept = resolve; }));
    const state = { _api: () => ({ reorderLibrary: reorder }), _data: before, _templateAction: undefined,
      _scheduleTemplates: () => before.templates, _templateConfigurationRevision: 7, _draftConfigurationRevision: 7,
      _isScheduleResponseCurrent: () => true, _applyScheduleData: apply, updateComplete: Promise.resolve(true), renderRoot: document.createElement("div") };
    const pending = (VelairCard.prototype as any)._moveTemplateItem.call(state, "a", 1);
    state._data = { ...before, configuration_revision: 9 }; accept(response); await pending;
    expect(apply).not.toHaveBeenCalled(); expect(state._templateConfigurationRevision).toBe(7); expect(state._draftConfigurationRevision).toBe(7);
  });
});
