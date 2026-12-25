// @vitest-environment jsdom
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import type { VelairTargetRangeSettings } from "../../src/velair/components/target-range-settings-element";
import { asVelairViewHost } from "../../src/velair/host-types";
import type { ScheduleResponse } from "../../src/velair/types";
import { renderSettingsView } from "../../src/velair/views/settings-view";

customElements.define("velair-zone-order-test", class extends VelairCard {});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const heat = "climate.hall";
const cool = "climate.office";
const external = "climate.kitchen";
const ids = [heat, cool, external];

async function settings() {
  const card = document.createElement("velair-zone-order-test") as VelairCard;
  const host = asVelairViewHost(card);
  const climate = (friendly_name: string, state: string, min_temp: number) => ({
    state, attributes: { friendly_name, min_temp, max_temp: 32, temperature: 20, target_temp_step: 0.5 },
  });
  card.hass = {
    callService: vi.fn(), connection: { sendMessagePromise: vi.fn(), subscribeMessage: vi.fn() },
    language: "en", config: { unit_system: { temperature: "°C" } },
    states: {
      [heat]: climate("Hall", "heat", 4.6),
      [cool]: climate("Office", "cool", 5),
      [external]: climate("Kitchen", "off", 5),
    },
  };
  const assist = { room_sensor_assist_enabled: true, room_sensor_assist_high_braking_steps: 3 };
  host._data = {
    configured_entities: ids, configuration_revision: 4, temperature_unit: "°C", settings: {},
    zones: {
      [heat]: { preconditioning: assist, external_change_policy: { action: "for_duration", duration_minutes: 45 } },
      [cool]: {
        preconditioning: { room_sensor_assist_enabled: false },
        target_format_policy: {
          kind: "mixed", configured_modes: ["heat"], range_modes: ["heat"], invalid_modes: [],
          formats_by_mode: { heat: "range", cool: "single" },
        },
      },
      [external]: { execution: { type: "external" }, preconditioning: assist },
    },
  } as unknown as ScheduleResponse;
  const save = vi.spyOn(host, "_saveSettings").mockResolvedValue(undefined);
  const savePolicy = vi.spyOn(host, "_saveExternalChangePolicy").mockResolvedValue(undefined);
  const mount = document.createElement("div");
  document.body.append(mount);
  const draw = async (order = ids) => {
    render(renderSettingsView(host, order), mount);
    const view = mount.querySelector<VelairTargetRangeSettings>("velair-target-range-settings")!;
    await view.updateComplete;
    return view;
  };
  const view = await draw();
  const root = view.shadowRoot!;
  const row = (id: string) => root.querySelector<HTMLElement>(`[data-entity-id="${id}"]`)!;
  const action = (name: string) => {
    const button = [...root.querySelectorAll("button")].find(button => button.textContent?.trim() === name);
    expect(button, name).toBeDefined();
    return button!;
  };
  const click = async (element: HTMLElement) => {
    element.click();
    await view.updateComplete;
  };
  const toggle = (id: string) => click(row(id).querySelector<HTMLElement>("button[aria-expanded]")!);
  const expanded = () => [...root.querySelectorAll<HTMLElement>("[data-entity-id]")]
    .filter(item => item.querySelector('button[aria-expanded="true"]')).map(item => item.dataset.entityId);
  return { host, save, savePolicy, draw, root, row, action, click, toggle, expanded };
}

describe("Climates and groups interactions", () => {
  it("summarizes collapsed devices and collapses a partial selection together", async () => {
    const { root, row, action, click, toggle, expanded, save } = await settings();
    expect(expanded()).toEqual([]);
    expect(root.querySelector("input, select, [draggable=true]")).toBeNull();
    expect(row(heat).textContent).toContain("Hall");
    expect(row(heat).textContent).toMatch(/0\.5\s*°C/);
    expect(row(heat).textContent).toMatch(/Braking\s+3/);
    expect(row(cool).textContent).toContain("Keep automatic");
    expect(row(cool).textContent).not.toContain("Braking");
    expect(row(external).textContent).not.toContain("Braking");
    for (const label of ["Expand all", "Reorder"]) expect(action(label).querySelector("ha-icon")).toBeTruthy();
    await toggle(heat);
    await toggle(external);
    expect(expanded()).toEqual([heat, external]);
    await click(action("Collapse all"));
    expect(expanded()).toEqual([]);
    await click(action("Expand all"));
    expect(expanded()).toEqual(ids);
    await toggle(cool);
    expect(expanded()).toEqual([heat, external]);
    expect(save).not.toHaveBeenCalled();
  });

  it("restores open editors by ID after a backend order update and routes edits to the moved device", async () => {
    const { root, row, action, click, toggle, expanded, save, savePolicy, host, draw } = await settings();
    await toggle(heat);
    await toggle(external);
    await click(action("Reorder"));
    expect(root.querySelector("input, select, button[aria-expanded]")).toBeNull();
    expect(root.textContent).not.toMatch(/Expand all|Collapse all/);
    const arrow = (id: string, name: string) => row(id).querySelector<HTMLButtonElement>(`button[title="${name}"]`)!;
    expect(arrow(heat, "Move up").disabled).toBe(true);
    expect(arrow(external, "Move down").disabled).toBe(true);
    await click(arrow(cool, "Move up"));
    const order = [cool, heat, external];
    expect(save).toHaveBeenCalledWith({ zone_order: order });
    host._data = { ...host._data!, configuration_revision: 5, settings: { ...host._data!.settings, zone_order: order } };
    await draw(order);
    await click(action("Done"));
    expect(expanded()).toEqual([heat, external]);
    expect(row(heat).textContent).toContain(heat);
    expect(row(external).textContent).toContain(external);
    const duration = row(heat).querySelector<HTMLInputElement>(".settings-policy-duration input")!;
    expect(duration.value).toBe("45");
    duration.value = "30";
    duration.dispatchEvent(new Event("change"));
    expect(savePolicy).toHaveBeenCalledWith(heat, { action: "for_duration", duration_minutes: 30 });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("ignores self drops and cancelled drags, then submits one complete order", async () => {
    const { row, click, action, save } = await settings();
    await click(action("Reorder"));
    const drag = (type: string) => row(external).querySelector("[draggable=true]")!
      .dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    const drop = (id: string) => row(id).dispatchEvent(new Event("drop", { bubbles: true, cancelable: true }));
    drag("dragstart");
    drop(external);
    drag("dragstart");
    drag("dragend");
    drop(heat);
    expect(save).not.toHaveBeenCalled();
    drag("dragstart");
    drop(heat);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith({ zone_order: [external, heat, cool] });
  });

  it("blocks moves while saving and retries from the last confirmed order if the data is unchanged", async () => {
    const { host, row, root, draw, click, action, save } = await settings();
    const down = () => row(heat).querySelector<HTMLButtonElement>('button[title="Move down"]')!;
    await click(action("Reorder"));
    await click(down());
    host._settingsSaving = true;
    await draw();
    expect(down().disabled).toBe(true);
    expect(root.querySelector("[draggable=true]")).toBeNull();
    await click(down());
    expect(save).toHaveBeenCalledOnce();
    // The host clears its lock without receiving a replacement schedule.
    host._settingsSaving = false;
    await draw();
    expect(down().disabled).toBe(false);
    await click(down());
    expect(save.mock.calls).toEqual([
      [{ zone_order: [cool, heat, external] }],
      [{ zone_order: [cool, heat, external] }],
    ]);
  });

  it("orders a room group as one unit and exits reorder if the list shrinks to one device", async () => {
    const { host, row, root, draw, click, action, toggle, expanded, save } = await settings();
    const group = "group.downstairs";
    host._data = {
      ...host._data!, control_units: [group, cool],
      room_groups: { [group]: {
        id: group, name: "Downstairs", members: [heat, external], temperature_entity_id: heat, delivery_mode: "all",
      } },
      control_unit_states: { [group]: host.hass!.states![heat] },
      zones: { [group]: host._data!.zones[heat], [cool]: host._data!.zones[cool] },
    };
    await draw([group, cool]);
    expect(row(group).textContent).toContain("Downstairs");
    await toggle(cool);
    await click(action("Reorder"));
    await click(row(group).querySelector<HTMLButtonElement>('button[title="Move down"]')!);
    expect(save).toHaveBeenCalledWith({ unit_order: [cool, group] });
    host._data = { ...host._data!, control_units: [cool], room_groups: {}, zones: { [cool]: host._data!.zones[cool] } };
    await draw([cool]);
    expect(expanded()).toEqual([cool]);
    expect(root.querySelector("[draggable=true]")).toBeNull();
    await draw([]);
    expect(root.querySelector("[data-entity-id]")).toBeNull();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("scopes examples, timed policy and braking to the applicable device", async () => {
    const { row, action, click } = await settings();
    await click(action("Expand all"));
    const headings = (id: string) => [...row(id).querySelectorAll("h3")].map(heading => heading.textContent?.trim());
    expect(headings(heat)).toEqual(["Behavior", "Temperature", "Room Assist"]);
    expect(row(heat).textContent).toContain("1.5 °C");
    const examples = row(heat).querySelector<HTMLDetailsElement>(".settings-step-alignment details")!;
    expect(examples.open).toBe(false);
    await click(examples.querySelector("summary")!);
    expect(examples.open).toBe(true);
    expect(examples.textContent).toContain("19.6 → 20.1 → 20.6 °C");
    expect(examples.textContent).toContain("19.5 → 20 → 20.5 °C");
    for (const id of [cool, external]) {
      expect(row(id).querySelector(".settings-step-alignment, .settings-policy-duration, .settings-high-braking-steps")).toBeNull();
      expect(headings(id)).not.toContain("Room Assist");
    }
  });

  it("flags a collapsed range review and protects the draft from ordering and concurrent saves", async () => {
    const { row, toggle, click, action, save, host, draw } = await settings();
    await toggle(cool);
    await click(row(cool).querySelector<HTMLElement>(".target-range-trigger")!);
    const cooling = () => row(cool).querySelectorAll<HTMLInputElement>(".target-range-options input")[1];
    expect(cooling().checked).toBe(false);
    await click(cooling());
    expect(row(cool).querySelector(".target-review-check")).toBeTruthy();
    await toggle(cool);
    expect(row(cool).textContent).toMatch(/\bunsaved\b/i);
    expect(action("Reorder").disabled).toBe(true);
    expect(row(cool).querySelector(".target-range-review")).toBeNull();
    await toggle(cool);
    expect(cooling().checked).toBe(true);
    expect(row(cool).querySelector(".target-review-check")).toBeTruthy();
    host._settingsSaving = true;
    await draw();
    expect(cooling().disabled).toBe(true);
    expect(row(cool).querySelector<HTMLButtonElement>(".target-review-check")!.disabled).toBe(true);
    host._settingsSaving = false;
    await draw();
    await click(row(cool).querySelector<HTMLButtonElement>(".target-review-cancel")!);
    expect(cooling().checked).toBe(false);
    expect(action("Reorder").disabled).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("shows a reported step read-only in the same locale as its summary", async () => {
    const { host, row, toggle, draw, action } = await settings();
    host.hass!.language = "es";
    await draw();
    expect(action("Desplegar todos")).toBeTruthy();
    expect(row(external).textContent).toMatch(/0,5\s*°C/);
    await toggle(external);
    expect(row(external).querySelector(".settings-reported-step")?.textContent).toMatch(/0,5\s*°C/);
    expect(row(external).querySelector("input, select")).toBeNull();
  });
});
