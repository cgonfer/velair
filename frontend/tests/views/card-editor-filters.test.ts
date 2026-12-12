// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { VelairCardEditor } from "../../src/velair/views/card-editor";
import { render } from "lit";

customElements.define("test-physical-card-editor", VelairCardEditor);

function editor(view: string, entities?: string[]) {
  const element = document.createElement("test-physical-card-editor") as any;
  element.setConfig({ view, entities, zone_order: ["climate.a", "climate.single", "climate.b"] });
  element._entities = ["climate.a", "climate.single", "climate.b"];
  element._scheduleData = {
    configured_entities: element._entities,
    control_units: ["group.room", "climate.single"],
    room_groups: { "group.room": { members: ["climate.b", "climate.a"] } },
    member_to_unit: { "climate.a": "group.room", "climate.b": "group.room" },
  };
  return element;
}

describe("physical card editor selections", () => {
  it("keeps the chosen supply selected after native user changes and a library reorder", async () => {
    const element = editor("supply-live");
    const living = { id: "living", name: "Living room" }, office = { id: "office", name: "Office" };
    element._scheduleData = { settings: { shared_demand_groups: [living, office] } };
    element.setConfig({ view: "supply-live", supply_id: "living" });
    document.body.append(element);
    const update = async () => { element.requestUpdate(); await element.updateComplete; };
    await update();
    const select = element.shadowRoot!.querySelector(".supply-live-selector") as HTMLSelectElement;
    // Visiting both options gives them native dirty selectedness before the rows move.
    for (const id of ["office", "living", "office"]) {
      select.value = id; select.dispatchEvent(new Event("change")); await update();
      expect(select.value).toBe(id); expect(element._config.supply_id).toBe(id);
    }
    element._scheduleData = { settings: { shared_demand_groups: [office, living] } }; await update();
    expect([...select.options].map(option => option.value)).toEqual(["", "office", "living"]);
    expect(select.value).toBe("office"); expect(element._config.supply_id).toBe("office");
    expect([...select.selectedOptions].map(option => option.value)).toEqual(["office"]);
    element._scheduleData = { settings: { shared_demand_groups: [living] } }; await update();
    expect(select.value).toBe("office"); expect(element._config.supply_id).toBe("office");
    element._scheduleData = { settings: { shared_demand_groups: [office, living] } }; await update();
    expect(select.value).toBe("office");
    element.remove();
  });
  it("defaults group visibility on and persists the editor switch independently of the name", () => {
    const element = editor("climate");
    const container = document.createElement("div");
    render(element._renderClimateToggle("climateCardShowGroup", "climate_show_group"), container);
    const checkbox = container.querySelector<HTMLInputElement>("input")!;
    expect(checkbox.checked).toBe(true);
    const changes: any[] = [];
    element.addEventListener("config-changed", (event: CustomEvent) => changes.push(event.detail.config));
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event("change"));
    expect(changes.at(-1).climate_show_group).toBe(false);
    expect(changes.at(-1).climate_show_name).toBeUndefined();
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change"));
    expect(changes.at(-1).climate_show_group).not.toBe(false);
  });
  it.each(["overview", "overview-zones", "overview-timeline", "overview-events", "comfort"])("offers individual climates and preserves selection in %s", view => {
    const element = editor(view, ["climate.a"]);
    expect(element._orderedEntities()).toEqual(["climate.a", "climate.single", "climate.b"]);
    expect(element._selectedEntities()).toEqual(["climate.a"]);
    element._toggleEntityVisibility("climate.b", true);
    expect(element._config.entities).toEqual(["climate.a", "climate.b"]);
    element.setConfig({ view, entities: ["group.room"] });
    expect(element._selectedEntities()).toEqual(["climate.b", "climate.a"]);
  });

  it("retains unit selectors for shared configuration and physical selection without groups", () => {
    const shared = editor("schedules", ["climate.a"]);
    expect(shared._selectedEntities()).toEqual(["group.room"]);
    const single = editor("overview-zones", ["climate.a"]);
    delete single._scheduleData.room_groups;
    delete single._scheduleData.member_to_unit;
    delete single._scheduleData.control_units;
    expect(single._orderedEntities()).toEqual(["climate.a", "climate.single", "climate.b"]);
    expect(single._selectedEntities()).toEqual(["climate.a"]);
  });

  it("keeps the existing technical configuration when visiting Everyday use", () => {
    const element = editor("climate");
    const original = {
      type: "custom:velair-card",
      view: "climate",
      selected_entity: "climate.b",
      climate_show_preconditioning: false,
    };
    element.setConfig(original);
    element._updateView("climate-everyday");
    expect(element._selectedEntities()).toEqual(["climate.b"]);
    expect(element._orderedEntities()[0]).toBe("climate.b");
    element._updateView("climate");
    expect(element._config).toEqual(original);
  });

  it("shows Everyday thermostats in YAML order and makes the visual order explicit", () => {
    const element = editor("climate-everyday");
    element.setConfig({ view: "climate-everyday", entities: ["climate.b", "climate.a", "climate.b", "climate.unknown"] });
    expect(element._selectedEntities()).toEqual(["climate.b", "climate.a"]);
    expect(element._orderedEntities()).toEqual(["climate.b", "climate.a", "climate.single"]);
    element._updateZoneOrder(["climate.a", "climate.single", "climate.b"]);
    expect(element._selectedEntities()).toEqual(["climate.a", "climate.b"]);
    element._toggleEntityVisibility("climate.single", true);
    expect(element._config.entities).toEqual(["climate.a", "climate.single", "climate.b"]);
  });
});
