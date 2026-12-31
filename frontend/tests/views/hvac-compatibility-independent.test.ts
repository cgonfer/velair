// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VelairHvacCompatibilitySettings } from "../../src/velair/components/hvac-compatibility-settings-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate } from "../../src/velair/i18n";
import type { ScheduleResponse } from "../../src/velair/types";
import type { TranslationKey } from "../../src/velair/translations";

const a = "climate.lounge", b = "climate.window", c = "climate.study", d = "climate.guest";
const reserved = { id: "roof", name: "Roof", members: [a, c], enabled: false, notifications: false };

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptors(proto);
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => {
    for (const key of ["showModal", "close"] as const) {
      if (original[key]) Object.defineProperty(proto, key, original[key]);
      else Reflect.deleteProperty(proto, key);
    }
  };
});

afterEach(() => { document.body.replaceChildren(); });

async function setup() {
  const data = {
    configured_entities: [a, b, c, d],
    configuration_revision: 10,
    room_groups: { "group.day": { id: "group.day", name: "Day", members: [a, b] } },
    member_to_unit: { [a]: "group.day", [b]: "group.day" },
    zones: { "group.day": {}, [c]: {}, [d]: {} },
    settings: { hvac_compatibility_groups: [structuredClone(reserved)] },
  } as unknown as ScheduleResponse;
  const send = vi.fn(async () => data);
  const apply = vi.fn();
  const element = new VelairHvacCompatibilitySettings();
  element.host = {
    hass: {
      connection: { sendMessagePromise: send },
      states: {
        [b]: { state: "unavailable", attributes: { friendly_name: "Window" } },
        "climate.outside": { state: "heat", attributes: { friendly_name: "Unmanaged" } },
      },
    },
    _t: (key: TranslationKey, values?: Record<string, string | number>) => translate("es", key, values),
    _applyScheduleData: apply,
  } as unknown as VelairViewHost;
  element.data = data;
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  root.querySelector("details")!.open = true;
  async function click(selector: string) {
    root.querySelector<HTMLElement>(selector)!.click();
    await element.updateComplete;
  }
  async function name(value: string) {
    const field = root.querySelector<HTMLInputElement>("input[data-field=name]")!;
    field.value = value;
    field.dispatchEvent(new Event("input"));
    await element.updateComplete;
  }
  return { data, send, apply, element, root, click, name };
}

describe("physical climate selection in Settings", () => {
  it("reserves disabled memberships across Room groups and keeps a cancelled draft local", async () => {
    const { data, send, apply, root, click, name } = await setup();
    await click("[data-action=add]");
    const choices = [...root.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(choices.map(input => [input.value, input.disabled])).toEqual([
      [a, true], [b, false], [c, true], [d, false],
    ]);
    expect(root.querySelector("dialog")!.textContent).toContain(translate("es", "hvacCompatibilityMembers"));
    expect(root.querySelector("dialog")!.textContent).not.toContain("hvacCompatibilityMembers");
    expect(root.querySelector("ha-switch[data-field=notifications]")).toHaveProperty("checked", true);
    expect(root.querySelector("ha-switch[data-field=enabled]")).toHaveProperty("checked", true);
    await name("New draft");
    await click('input[value="climate.window"]');
    await click("dialog button.secondary");
    await click("[data-action=add]");
    expect(root.querySelector("input[data-field=name]")).toHaveProperty("value", "");
    expect(root.querySelector("input:checked")).toBeNull();
    expect(data.settings.hvac_compatibility_groups).toEqual([reserved]);
    expect(send).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("preserves backend settings if a newer configuration arrives while editing a group", async () => {
    const { data, send, apply, root, click, name, element } = await setup();
    await click("[data-edit=roof]");
    await name("Unsaved");
    element.data = { ...data, configuration_revision: 11,
      settings: { ...data.settings, hvac_compatibility_groups: [{ ...reserved, name: "Updated" }] } };
    await element.updateComplete;
    await click("dialog button.primary");
    expect(root.querySelector("[role=alert]")?.textContent).toContain(translate("es", "hvacCompatibilityStale"));
    expect(send).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    await click("dialog button.secondary");
    await click("[data-edit=roof]");
    expect(root.querySelector("input[data-field=name]")).toHaveProperty("value", "Updated");
    expect(data.settings.hvac_compatibility_groups).toEqual([reserved]);
  });
});
