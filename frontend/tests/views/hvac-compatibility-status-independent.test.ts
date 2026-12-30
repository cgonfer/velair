// @vitest-environment jsdom
import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VelairHvacCompatibilitySettings } from "../../src/velair/components/hvac-compatibility-settings-element";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import { asVelairViewHost } from "../../src/velair/host-types";
import { es } from "../../src/velair/translations/es";
import type { HvacCompatibilityGroup, ScheduleResponse } from "../../src/velair/types";
import { renderSettingsView } from "../../src/velair/views/settings-view";

customElements.define("velair-hvac-list-test", class extends VelairCard {});

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptors(proto);
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => {
    for (const name of ["showModal", "close"] as const) {
      if (original[name]) Object.defineProperty(proto, name, original[name]);
      else Reflect.deleteProperty(proto, name);
    }
  };
});

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

const west = { id: "w", name: "Roof", members: ["climate.a", "climate.b"], enabled: true, notifications: false };
const east = { id: "e", name: "Roof 2", members: ["climate.c", "climate.d"], enabled: true, notifications: true };
const idle = { id: "i", name: "Shed", members: ["climate.e", "climate.f"], enabled: false, notifications: true };
const renamed = "binary_sensor.mechanical_room";

function sensor(id: string, state: string) {
  return { state, attributes: { device_class: "problem", velair_hvac_group_id: id } };
}

async function setup(groups = [west, east, idle], withRegistry = true) {
  const card = document.createElement("velair-hvac-list-test") as VelairCard;
  card.view = "settings";
  const host = asVelairViewHost(card);
  const data = {
    configuration_revision: 17, temperature_unit: "°C", zones: {},
    configured_entities: groups.flatMap(group => group.members),
    settings: { hvac_compatibility_groups: groups },
  } as unknown as ScheduleResponse;
  host._data = data;
  const send = vi.fn(async (request: { hvac_compatibility_groups: HvacCompatibilityGroup[] }) => ({
    ...data, configuration_revision: 18, settings: { hvac_compatibility_groups: request.hvac_compatibility_groups },
  }));
  const apply = vi.spyOn(host, "_applyScheduleData").mockImplementation(() => {});
  const states = {
    "climate.a": { state: "heat" }, "climate.b": { state: "cool" },
    "binary_sensor.shed": sensor("i", "on"),
    "binary_sensor.east": sensor("e", "unknown"),
    [renamed]: sensor("w", "off"),
    ...(withRegistry ? { "binary_sensor.velair_roof_conflict": sensor("w", "on") } : {}),
  };
  const entities = Object.fromEntries(Object.keys(states).map(id => [id, {
    platform: id === "binary_sensor.velair_roof_conflict" ? "template" : "velair",
  }]));
  card.hass = { language: "en", states, entities: withRegistry ? entities : undefined, callService: vi.fn(),
    connection: { sendMessagePromise: send, subscribeMessage: vi.fn() } };
  const mount = document.createElement("div");
  document.body.append(mount);
  const draw = async () => {
    render(renderSettingsView(host, []), mount);
    const element = mount.querySelector<VelairHvacCompatibilitySettings>("velair-hvac-compatibility-settings")!;
    await element.updateComplete;
    return element;
  };
  const element = await draw();
  const root = element.shadowRoot!;
  const edit = (id: string) => root.querySelector<HTMLButtonElement>(`button[data-edit="${id}"]`)!;
  const details = root.querySelector("details")!;
  const summary = () => details.querySelector("summary")!.textContent;
  async function change(state?: string) {
    const next = { ...card.hass!.states };
    if (state) next[renamed] = sensor("w", state);
    else delete next[renamed];
    const update = vi.spyOn(card, "requestUpdate");
    card.hass = { ...card.hass!, states: next };
    expect(update).toHaveBeenCalled();
    update.mockRestore();
    expect(await draw()).toBe(element);
  }
  return { root, element, edit, details, summary, change, draw, send, apply, card };
}

describe("HVAC compatibility in panel Settings", () => {
  it.each([
    { groups: [west, east, idle] }, { groups: [idle, east, west] },
  ])("prioritizes live sensors regardless of group order (case %#)", async ({ groups }) => {
    const { summary, details, edit, change, root } = await setup(groups);
    expect(details.open).toBe(false);
    expect(summary()).toContain("Unknown");
    expect(edit("w").textContent).toContain("OK");
    expect(edit("e").textContent).toContain("Unknown");
    expect(edit("i").textContent).toContain("Monitoring disabled");
    expect(edit("i").textContent).not.toMatch(/Conflict|OK|Unknown|Unavailable/);
    for (const [state, expected] of [["unavailable", "Unavailable"], ["on", "Conflict"], [undefined, "Unavailable"]] as const) {
      await change(state);
      expect(details.open).toBe(false);
      expect(summary()).toContain(expected);
      expect(edit("w").textContent).toContain(expected);
      const description = edit("w").getAttribute("aria-describedby")!.split(/\s+/)
        .map(id => root.getElementById(id)!.textContent).join(" ");
      expect(description).toContain(expected);
      expect(description).toContain("Monitoring enabled");
    }
  });

  it.each([{ groups: [] }, { groups: [idle] }])("omits health when no group monitors equipment ($groups.length groups)", async ({ groups }) => {
    const { summary } = await setup(groups);
    expect(summary()).not.toMatch(/Conflict|OK|Unknown|Unavailable/);
  });

  it("clears a stale OK if a sensor disappears before the registry is loaded", async () => {
    const { summary, change } = await setup([west], false);
    expect(summary()).toContain("OK");
    await change();
    expect(summary()).toContain("Unavailable");
  });

  it("keeps a confirmed conflict above a missing sensor with Spanish selected", async () => {
    const { card, draw, summary, edit } = await setup();
    card.hass = { ...card.hass!, language: "es", states: { [renamed]: sensor("w", "on") } };
    await draw();
    const conflict = "hvacCompatibilityConflict" in es ? es.hvacCompatibilityConflict : "Conflict";
    expect(summary()).toContain(conflict);
    expect(edit("e").textContent).toContain(es.unavailable);
    expect(edit("w").textContent).toContain(conflict);
  });

  it("preserves the draft when only a renamed sensor changes and never writes to the equipment", async () => {
    const { root, summary, details, edit, element, change, send, apply, card } = await setup([west, idle]);
    expect(summary()).toContain("OK");
    details.open = true;
    expect(root.querySelector('[icon="mdi:pencil"]')).toBeNull();
    expect(edit("w").tabIndex).toBe(0);
    edit("w").querySelector("strong")!.click();
    await element.updateComplete;
    const field = root.querySelector<HTMLInputElement>("dialog[open] [data-field=name]")!;
    expect(field.value).toBe("Roof");
    field.value = "Pending edit";
    field.dispatchEvent(new Event("input"));
    await element.updateComplete;
    await change("on");
    expect(root.querySelector("dialog[open] [data-field=name]")).toHaveProperty("value", "Pending edit");
    root.querySelector<HTMLButtonElement>("dialog .secondary")!.click();
    await element.updateComplete;
    expect(edit("w").textContent).toContain("Conflict");
    expect(edit("w").textContent).not.toContain("Pending edit");
    expect(summary()).toContain("Conflict");
    expect(send).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(card.hass!.callService).not.toHaveBeenCalled();
  });

  it("confirms the selected row separately and keeps all groups on a rejected removal", async () => {
    const { root, details, element, send, apply, edit } = await setup();
    details.open = true;
    const remove = root.querySelector<HTMLButtonElement>('button[data-remove="e"]')!;
    expect(remove.getAttribute("aria-label")).toContain("Roof 2");
    expect(remove.querySelector('[icon="mdi:trash-can"]')).toBeTruthy();
    expect(remove.tabIndex).toBe(0);
    remove.focus();
    expect(root.activeElement).toBe(remove);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    remove.click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Roof 2"));
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce({ code: "revision_conflict" });
    remove.click();
    await vi.waitFor(() => expect(root.querySelector("[role=alert]")).toBeTruthy());
    const error = root.querySelector("[role=alert]")!.textContent;
    expect(error).toContain("Settings changed");
    expect(error).not.toMatch(/dialog/i);
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.querySelectorAll("[data-edit]")).toHaveLength(3);
    expect(apply).not.toHaveBeenCalled();
    remove.click();
    await vi.waitFor(() => expect(edit("e")).toBeNull());
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith({
      type: "velair/update_settings", expected_revision: 17, hvac_compatibility_groups: [west, idle],
    });
    expect(root.querySelector("dialog")).toBeNull();
    expect(element.data?.configuration_revision).toBe(18);
  });
});
