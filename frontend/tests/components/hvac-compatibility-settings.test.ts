// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VelairHvacCompatibilitySettings } from "../../src/velair/components/hvac-compatibility-settings-element";
import { compatibilitySensorsChanged } from "../../src/velair/domain/hvac-compatibility";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate } from "../../src/velair/i18n";
import type { HomeAssistant, HvacCompatibilityGroup, ScheduleResponse } from "../../src/velair/types";
import { en } from "../../src/velair/translations/en";

beforeEach(() => {
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  return () => { Object.assign(HTMLDialogElement.prototype, { showModal, close }); };
});
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

const upstairs = { id: "ac-1", name: "Upstairs", members: ["climate.a", "climate.b"], enabled: true, notifications: false };
async function setup(groups: HvacCompatibilityGroup[] = []) {
  const element = new VelairHvacCompatibilitySettings();
  const data = {
    configuration_revision: 5,
    configured_entities: ["climate.a", "climate.b", "climate.c", "climate.d"],
    control_units: ["group.lounge", "climate.b", "climate.d"],
    room_groups: { "group.lounge": { members: ["climate.a", "climate.c"] } },
    settings: { hvac_compatibility_groups: groups },
  } as unknown as ScheduleResponse;
  const send = vi.fn(async (request: { hvac_compatibility_groups: HvacCompatibilityGroup[] }) => ({
    ...data, configuration_revision: 6, settings: { hvac_compatibility_groups: request.hvac_compatibility_groups },
  }));
  const apply = vi.fn();
  element.host = {
    hass: {
      connection: { sendMessagePromise: send }, states: {},
      entities: { "climate.a": { area_id: "lounge" } }, areas: { lounge: { name: "Lounge" } },
    }, _t: translate.bind(null, "en"), _applyScheduleData: apply,
  } as unknown as VelairViewHost;
  element.data = data;
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  root.querySelector("details")!.open = true;
  async function click(selector: string) {
    root.querySelector<HTMLElement>(selector)!.click();
    await element.updateComplete;
    await element.updateComplete;
  }
  async function name(value: string) {
    const input = root.querySelector<HTMLInputElement>("input[data-field=name]")!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await element.updateComplete;
  }
  return { data, send, apply, root, click, name, element };
}

describe("HVAC compatibility settings", () => {
  it("ignores unrelated binary sensors and attribute-only changes during a conflict", () => {
    const sensor = { state: "on", attributes: { velair_hvac_group_id: upstairs.id, friendly_name: "Upstairs" } };
    const previous = { states: { "binary_sensor.roof": sensor, "binary_sensor.door": { state: "off" } } } as HomeAssistant;
    const current = { ...previous, states: {
      "binary_sensor.roof": { ...sensor, attributes: { ...sensor.attributes, friendly_name: "Roof" } },
      "binary_sensor.door": { state: "on" },
    } };
    expect(compatibilitySensorsChanged(current, previous)).toBe(false);
    const entities = { "binary_sensor.roof": { platform: "velair" }, "binary_sensor.door": { platform: "demo" } };
    expect(compatibilitySensorsChanged({ ...current, entities }, { ...previous, entities })).toBe(false);
  });

  it.each([
    { groups: [], count: 1 },
    { groups: [upstairs], count: 2 },
    { groups: [{ ...upstairs, enabled: false }], count: 3 },
  ])("explains the disabled add action only on demand with $count configured climates", async ({ groups, count }) => {
    const { element, data, root, click, send } = await setup(groups);
    element.data = { ...data, configured_entities: data.configured_entities!.slice(0, count) };
    await element.updateComplete;
    const add = () => root.querySelector<HTMLButtonElement>("[data-action=add]")!;
    const help = root.querySelector<HTMLButtonElement>(".inline-help")!;
    const tooltip = root.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(add().disabled).toBe(true);
    expect(add().getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(tooltip.textContent).toBe(en.hvacCompatibilityNoSpace);
    expect(tooltip.classList.contains("visible")).toBe(false);
    await click("[data-action=add]");
    await click(".inline-help");
    expect(tooltip.classList.contains("visible")).toBe(true);
    await click(".inline-help");
    expect(tooltip.classList.contains("visible")).toBe(false);
    help.focus();
    expect(tooltip.classList.contains("visible")).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(tooltip.classList.contains("visible")).toBe(false);
    expect(root.querySelector("dialog")).toBeNull();
    expect(send).not.toHaveBeenCalled();

    await click(".inline-help");
    element.data = data;
    await element.updateComplete;
    expect(tooltip.classList.contains("visible")).toBe(false);
    expect(root.querySelector(".inline-help")).toBeNull();
    expect(add().disabled).toBe(false);
    await click("[data-action=add]");
    expect(root.querySelector("dialog[open]")).not.toBeNull();
  });

  it("uses Velair's compact dialog actions for both creation and editing", async () => {
    const { root, click } = await setup([upstairs]);
    await click("[data-action=add]");
    expect(root.querySelectorAll("dialog footer .command-button.compact")).toHaveLength(2);
    await click("dialog .secondary");
    await click("[data-edit=ac-1]");
    expect(root.querySelectorAll("dialog footer .command-button.compact")).toHaveLength(3);
  });

  it("counts whole-row selections and focuses the next available unit after a validation error", async () => {
    const { root, click, name, send } = await setup([upstairs]);
    await click("[data-action=add]");
    const members = root.querySelector('dialog [role="group"]')!;
    const count = () => members.querySelector('[role="status"]')?.textContent;
    expect(count()).toBe("0 selected");
    expect(members.textContent).toContain("Already in Upstairs");
    const labels = members.querySelectorAll("label");
    labels[0].click();
    expect(members.querySelector("input:checked")).toBeNull();
    await click("dialog .primary");
    expect(root.activeElement).toBe(root.querySelector("[data-field=name]"));
    await name("Downstairs");
    await click("dialog [role=group] label:nth-child(3) span");
    expect(count()).toBe("1 selected");
    await click("dialog .primary");
    expect(root.activeElement).toBe(labels[3].querySelector("input"));
    await click("dialog [role=group] label:nth-child(4)");
    expect(count()).toBe("2 selected");
    expect(root.querySelector("[role=alert]")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("saves a named group of physical climates with both options enabled by default", async () => {
    const { send, apply, root, click, name } = await setup();
    await click("[data-action=add]");
    for (const [field, help] of [["enabled", en.hvacCompatibilityMonitorHelp], ["notifications", en.hvacCompatibilityNotificationsHelp]]) {
      const id = root.querySelector(`ha-switch[data-field=${field}]`)!.getAttribute("aria-describedby");
      expect(root.getElementById(id!)?.textContent).toBe(help);
    }
    expect(root.querySelector("dialog")?.textContent).toContain("Lounge · climate.a");
    await click("dialog .primary");
    expect(root.querySelector("[role=alert]")?.textContent).toBe(en.roomGroupNameRequired);
    await name("  Outdoor unit  ");
    await click('input[value="climate.a"]');
    await click("dialog .primary");
    expect(root.querySelector("[role=alert]")?.textContent).toBe(en.roomGroupMinimumMembers);
    expect(send).not.toHaveBeenCalled();
    await click('input[value="climate.d"]');
    await click("dialog .primary");
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/update_settings", expected_revision: 5,
      hvac_compatibility_groups: [{ id: expect.any(String), name: "Outdoor unit",
        members: ["climate.a", "climate.d"], enabled: true, notifications: true }],
    });
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ configuration_revision: 6 }));
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.querySelector(".group-row")?.textContent).toContain("Outdoor unit");
  });

  it.each([true, false])("preserves notifications=%s while monitoring is disabled and re-enabled", async (notifications) => {
    const { send, root, click, element } = await setup([{ ...upstairs, notifications }]);
    await click("[data-edit=ac-1]");
    const alerts = () => root.querySelector<HTMLInputElement>("ha-switch[data-field=notifications]")!;
    const monitor = () => root.querySelector<HTMLInputElement>("ha-switch[data-field=enabled]")!;
    monitor().checked = false;
    monitor().dispatchEvent(new Event("change"));
    await element.updateComplete;
    expect(alerts().hasAttribute("disabled")).toBe(true);
    expect(alerts().checked).toBe(notifications);
    await click("dialog .primary");
    expect(send.mock.calls[0][0].hvac_compatibility_groups).toEqual([{ ...upstairs, enabled: false, notifications }]);
    await click("[data-edit=ac-1]");
    expect(alerts().hasAttribute("disabled")).toBe(true);
    monitor().checked = true;
    monitor().dispatchEvent(new Event("change"));
    await element.updateComplete;
    expect(alerts().hasAttribute("disabled")).toBe(false);
    expect(alerts().checked).toBe(notifications);
  });

  it("rejects duplicate names and sends edits with stable identity, without mutating saved data", async () => {
    const { send, root, click, name, element, data } = await setup([upstairs]);
    await click("[data-action=add]");
    await name(" upstairs ");
    await click("dialog .primary");
    expect(root.querySelector("[role=alert]")?.textContent).toBe(en.hvacCompatibilityDuplicateName);
    await click("dialog .secondary");
    await click("[data-edit=ac-1]");
    await name("Roof");
    for (const [field, checked] of [["notifications", true], ["enabled", false]] as const) {
      const control = root.querySelector<HTMLInputElement>('ha-switch[data-field=' + field + ']')!;
      control.checked = checked;
      control.dispatchEvent(new Event("change"));
      await element.updateComplete;
    }
    await click("dialog .primary");
    expect(send.mock.calls[0][0].hvac_compatibility_groups).toEqual([{ ...upstairs, name: "Roof", enabled: false, notifications: true }]);
    expect(data.settings.hvac_compatibility_groups![0]).toMatchObject({ name: "Upstairs", enabled: true, notifications: false });
  });

  it("keeps a newer subscription update when the save reply arrives late", async () => {
    const { send, root, click, name, apply, element, data } = await setup([upstairs]);
    await click("[data-edit=ac-1]");
    await name("First change");
    send.mockImplementationOnce(async (request) => {
      element.data = { ...data, configuration_revision: 7,
        settings: { ...data.settings, hvac_compatibility_groups: [{ ...upstairs, name: "Later change" }] } };
      return { ...data, configuration_revision: 6, settings: { hvac_compatibility_groups: request.hvac_compatibility_groups } };
    });
    await click("dialog .primary");
    expect(apply).not.toHaveBeenCalled();
    expect(root.querySelector(".group-row")?.textContent).toContain("Later change");
  });

  it("retains the editor on save failure and requires confirmation before deletion", async () => {
    const { send, root, click, name, apply } = await setup([upstairs]);
    await click("[data-edit=ac-1]");
    await name("Roof");
    send.mockRejectedValueOnce({ code: "revision_conflict" });
    await click("dialog .primary");
    expect(root.querySelector("[role=alert]")?.textContent).toBe(en.hvacCompatibilityStale);
    expect(root.querySelector("input[data-field=name]")).toHaveProperty("value", "Roof");
    expect(apply).not.toHaveBeenCalled();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await click("dialog .danger");
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Upstairs"));
    expect(send).toHaveBeenCalledTimes(1);
    await click("dialog .danger");
    expect(send).toHaveBeenLastCalledWith({ type: "velair/update_settings", expected_revision: 5, hvac_compatibility_groups: [] });
    expect(root.querySelector("[data-edit]")).toBeNull();
  });
});
