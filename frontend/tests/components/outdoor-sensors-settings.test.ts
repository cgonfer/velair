// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VelairOutdoorSensorsSettings } from "../../src/velair/components/outdoor-sensors-settings-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import { translate } from "../../src/velair/i18n";
import type { OutdoorSensors, ScheduleResponse } from "../../src/velair/types";
import { en } from "../../src/velair/translations/en";

beforeEach(() => {
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  return () => { Object.assign(HTMLDialogElement.prototype, { showModal, close }); };
});
afterEach(() => { document.body.replaceChildren(); });

const globals = { temperature_entity_id: "sensor.garden", humidity_entity_id: "sensor.humidity" };
const openButton = "[data-action=apply-to-zones]";

async function setup(outdoor_sensors: OutdoorSensors = globals) {
  const data = {
    configuration_revision: 10,
    settings: { outdoor_sensors },
    control_units: ["group.lounge", "climate.remote"],
    room_groups: { "group.lounge": { name: "Lounge", members: ["climate.ac", "climate.floor"] } },
    comfort_settings: {
      "climate.ac": { outdoor_temperature_entity_id: "sensor.balcony", outdoor_humidity_entity_id: "sensor.humidity" },
      "climate.floor": { use_global_outdoor_humidity: true },
    },
    zones: {
      "group.lounge": { preconditioning: { enabled: false } },
      "climate.remote": { execution: { type: "external" } },
    },
  } as unknown as ScheduleResponse;
  const send = vi.fn(async (request: { outdoor_sensors?: OutdoorSensors }) => ({
    ...data, configuration_revision: 11,
    settings: { ...data.settings, outdoor_sensors: request.outdoor_sensors ?? outdoor_sensors },
  }));
  const apply = vi.fn();
  const element = new VelairOutdoorSensorsSettings();
  element.data = data;
  element.host = {
    hass: {
      connection: { sendMessagePromise: send },
      states: {
        "sensor.garden": { attributes: { device_class: "temperature" } },
        "sensor.humidity": { attributes: { device_class: "humidity" } },
      },
    },
    _t: translate.bind(null, "en"), _applyScheduleData: apply,
  } as unknown as VelairViewHost;
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  root.querySelector("details")!.open = true;
  async function click(selector: string) {
    root.querySelector<HTMLElement>(selector)!.click();
    await element.updateComplete;
    await element.updateComplete;
  }
  async function select(field: string, value: string) {
    const input = root.querySelector<HTMLSelectElement>(`[data-setting="${field}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event("change"));
    await element.updateComplete;
    await element.updateComplete;
    return input;
  }
  return { data, send, apply, element, root, click, select };
}

describe("Outdoor sensors settings", () => {
  it("saves the sensor pair separately from assignment and restores the last confirmed value after failure", async () => {
    const { root, send, select, apply } = await setup({});
    expect(root.querySelector(openButton)).toHaveProperty("disabled", true);
    const temperature = await select("temperature_entity_id", "sensor.garden");
    expect([...temperature.options].map(option => option.value)).toEqual(["", "sensor.garden"]);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/update_settings", expected_revision: 10,
      outdoor_sensors: { temperature_entity_id: "sensor.garden", humidity_entity_id: null },
    });
    expect(temperature.value).toBe("sensor.garden");
    send.mockRejectedValueOnce({ message: "Failed to write" });
    await select("humidity_entity_id", "sensor.humidity");
    expect(send).toHaveBeenLastCalledWith({
      type: "velair/update_settings", expected_revision: 11, outdoor_sensors: globals,
    });
    expect(root.querySelector("[role=alert]")?.textContent).toBe("Failed to write");
    expect(root.querySelector("[data-setting=humidity_entity_id]")).toHaveProperty("value", "");
    expect(apply).toHaveBeenCalledTimes(1);
    await select("temperature_entity_id", "");
    expect(root.querySelector(openButton)).toHaveProperty("disabled", true);
  });

  it("uses the Settings surface and keeps the primary trigger compact", async () => {
    const { root } = await setup();
    expect(root.querySelector(openButton)?.className).toContain("primary compact");
    expect(root.querySelector("details")?.className).toContain("settings-disclosure");
  });

  it("selects Comfort and Preconditioning independently and counts physical readings", async () => {
    const { root, send, click, data } = await setup();
    await click(openButton);
    const status = () => root.querySelector("dialog [role=status] strong")?.textContent;
    expect(status()).toBe(translate("en", "outdoorSensorsPreview", { count: 0 }));
    expect(root.querySelector("dialog .primary")).toHaveProperty("disabled", true);
    expect(root.querySelector('[data-zone="climate.remote"][data-field=preconditioning_temperature]')).toBeNull();
    await click("[data-all=comfort]");
    expect(status()).toBe(translate("en", "outdoorSensorsPreview", { count: 5 }));
    expect(root.querySelector("[role=status]")?.textContent).toContain(translate("en", "outdoorSensorsReplacements", { count: 1 }));
    expect(root.querySelector("[data-replace=comfort_temperature]")).toHaveProperty("checked", true);
    expect(root.querySelector("[data-all=comfort]")).toHaveProperty("checked", true);
    await click('[data-zone="climate.remote"][data-field=comfort_temperature]');
    expect(root.querySelector("[data-all=comfort]")).toHaveProperty("indeterminate", true);
    await click("[data-feature=preconditioning]");
    expect(root.querySelector("[data-all=preconditioning]")).toHaveProperty("checked", false);
    expect(root.querySelector('[data-zone="climate.remote"]')).toBeNull();
    await click("[data-all=preconditioning]");
    await click("[data-feature=comfort]");
    await click('[data-zone="group.lounge"][data-field=comfort_humidity]');
    expect(status()).toBe(translate("en", "outdoorSensorsPreview", { count: 4 }));
    await click("dialog .primary");
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/apply_outdoor_sensors", expected_revision: 10,
      assignments: [
        { zone_id: "group.lounge", field: "comfort_temperature", replace_custom: true },
        { zone_id: "climate.remote", field: "comfort_humidity", replace_custom: false },
        { zone_id: "group.lounge", field: "preconditioning_temperature", replace_custom: false },
      ],
    });
    expect(data.zones["group.lounge"].preconditioning).toEqual({ enabled: false });
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.querySelector("[role=status]")?.textContent).toBe(en.outdoorSensorsApplied);
  });

  it("names the local sensor for a mixed group and resets consent on cancel", async () => {
    const { root, send, click } = await setup({ temperature_entity_id: "sensor.garden" });
    await click(openButton);
    expect(root.querySelector("[data-field=comfort_humidity]")).toBeNull();
    await click("[data-all=comfort]");
    expect(root.querySelector("[data-replace=comfort_temperature]")?.closest("label")?.textContent).toContain("sensor.balcony");
    await click("[data-replace=comfort_temperature]");
    expect(root.querySelector("[data-all=comfort]")).toHaveProperty("indeterminate", true);
    expect(root.querySelector("[role=status] span")).toBeNull();
    await click("[data-all=comfort]");
    expect(root.querySelector("[data-replace=comfort_temperature]")).toHaveProperty("checked", true);
    await click("dialog .secondary");
    expect(send).not.toHaveBeenCalled();
    await click(openButton);
    expect(root.querySelector("dialog .primary")).toHaveProperty("disabled", true);
    await click('[data-zone="group.lounge"][data-field=comfort_temperature]');
    expect(root.querySelector("[data-replace=comfort_temperature]")).toHaveProperty("checked", false);
    await click("[data-replace=comfort_temperature]");
    await click("dialog .primary");
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      assignments: [{ zone_id: "group.lounge", field: "comfort_temperature", replace_custom: true }],
    }));
  });

  it("clearing Comfort also withdraws explicit replacements without affecting Preconditioning", async () => {
    const { data, root, click, send } = await setup();
    data.zones["climate.remote"].comfort = {
      outdoor_temperature_entity_id: "sensor.other",
    } as NonNullable<ScheduleResponse["zones"][string]["comfort"]>;
    await click(openButton);
    await click("[data-all=comfort]");
    await click("[data-feature=preconditioning]");
    await click("[data-all=preconditioning]");
    await click("[data-feature=comfort]");
    const custom = '[data-zone="climate.remote"][data-field=comfort_temperature]';
    expect(root.querySelector(custom)).toHaveProperty("checked", true);
    await click("[data-all=comfort]");
    expect(root.querySelector(custom)).toHaveProperty("checked", false);
    await click("dialog .primary");
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      assignments: [{ zone_id: "group.lounge", field: "preconditioning_temperature", replace_custom: false }],
    }));
  });

  it("offers Select all even when every editable reading is a different local sensor", async () => {
    const { data, root, click, send } = await setup({ humidity_entity_id: "sensor.humidity" });
    data.control_units = ["climate.remote"];
    data.zones["climate.remote"].comfort = {
      outdoor_humidity_entity_id: "sensor.local",
    } as NonNullable<ScheduleResponse["zones"][string]["comfort"]>;
    await click(openButton);
    expect(root.querySelector("[data-feature]")).toBeNull();
    expect(root.querySelector(".metric")?.textContent).toBe(en.comfortHumidity);
    await click("[data-all=comfort]");
    expect(root.querySelector("[data-field=comfort_humidity]")).toHaveProperty("checked", true);
    expect(root.querySelector("[role=status]")?.textContent).toContain(translate("en", "outdoorSensorsReplacements", { count: 1 }));
    await click("dialog .primary");
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      assignments: [{ zone_id: "climate.remote", field: "comfort_humidity", replace_custom: true }],
    }));
  });

  it("blocks stale selections and ignores older server responses", async () => {
    const { root, element, data, click, send, apply, select } = await setup();
    await click(openButton);
    element.data = { ...data, configuration_revision: 12 };
    await element.updateComplete;
    expect(root.querySelector("[role=alert]")?.textContent).toBe(en.outdoorSensorsStale);
    await click("dialog .primary");
    expect(send).not.toHaveBeenCalled();
    await click("dialog .secondary");
    await select("temperature_entity_id", "");
    expect(apply).not.toHaveBeenCalled();
    expect(element.data.configuration_revision).toBe(12);
  });
});
