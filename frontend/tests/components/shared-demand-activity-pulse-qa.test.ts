// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair/components/shared-demand-live-element";
import type { VelairSharedDemandLive } from "../../src/velair/components/shared-demand-live-element";
import type { VelairViewHost } from "../../src/velair/host-types";
import { en } from "../../src/velair/translations/en";
import type { HomeAssistant, SharedDemandStatus, SharedDemandZoneStatus, SharedSupply } from "../../src/velair/types";

type Surface = "dashboard" | "modal";
type LiveMessage = { loaded: boolean; shared_demand?: Record<string, SharedDemandStatus> };

const living = "climate.living";
const office = "climate.office";
const supplyId = "shared_equipment";
const pulseSelector = "[data-activity-pulse]";

const settings = (direction: SharedSupply["direction"], id = supplyId): SharedSupply => ({
  id, direction, name: "Shared equipment", switch_entity_id: "switch.equipment", enabled: true,
  demand_source: "thermostat_activity", hysteresis: 0.3, minimum_off_seconds: 0,
  off_delay_seconds: 0, suspended: false, zones: { [living]: {} },
});

const activity = (demand: boolean | null, telemetry: Partial<SharedDemandZoneStatus> = {}): SharedDemandZoneStatus => ({
  source: "thermostat_activity", demand, reason: demand === null ? "missing_hvac_action" : null,
  temperature_unit: "°C", ...telemetry,
});

const message = (
  zones: Record<string, SharedDemandZoneStatus>, id = supplyId, overrides: Partial<SharedDemandStatus> = {},
): LiveMessage => {
  const demand = Object.values(zones).some(zone => zone.demand === true);
  return {
    loaded: true,
    shared_demand: { [id]: { status: demand ? "demand" : "idle", output_state: demand ? "on" : "off", demand, zones, ...overrides } },
  };
};

function installAnimationProbe() {
  const pulses: Array<{
    zone: string | null;
    cancel: ReturnType<typeof vi.fn>;
    finish: () => void;
    iterations: number | undefined;
  }> = [];
  const animationDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value(this: Element, _frames: Keyframe[], options: KeyframeAnimationOptions) {
      let finish!: () => void;
      const finished = new Promise<void>(resolve => { finish = resolve; });
      const cancel = vi.fn();
      pulses.push({ zone: this.getAttribute("data-activity-pulse"), cancel, finish, iterations: options.iterations });
      return { cancel, finished };
    },
  });
  return {
    pulses,
    restore: () => {
      if (animationDescriptor) Object.defineProperty(Element.prototype, "animate", animationDescriptor);
      else Reflect.deleteProperty(Element.prototype, "animate");
    },
  };
}

function installMotionPreference(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches, media: "(prefers-reduced-motion: reduce)" });
  vi.stubGlobal("matchMedia", vi.fn(() => query));
  return (reduced: boolean) => {
    query.matches = reduced;
    query.dispatchEvent(Object.assign(new Event("change"), { matches: reduced, media: query.media }));
  };
}

let animationProbe: ReturnType<typeof installAnimationProbe>;
const dialogMethods = ["showModal", "close"] as const;
const dialogDescriptors = dialogMethods.map(method => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, method));
beforeEach(() => {
  animationProbe = installAnimationProbe();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(() => {
  document.body.replaceChildren();
  animationProbe.restore();
  dialogMethods.forEach((method, index) => {
    const descriptor = dialogDescriptors[index];
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, method, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, method);
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function openMonitor(surface: Surface, supply: SharedSupply) {
  const subscriptions: Array<(value: LiveMessage) => void> = [];
  const connection = new EventTarget();
  const hass = {
    language: "en",
    connection: Object.assign(connection, {
      subscribeMessage: (callback: (value: LiveMessage) => void) => {
        subscriptions.push(callback);
        return Promise.resolve(vi.fn());
      },
    }),
  } as unknown as HomeAssistant;
  const host = {
    hass,
    _friendlyEntityName: (id: string) => id === living ? "Living room" : "Office",
    _hvacActionLabel: (action: string) => action === "heating" ? "Heating" : action === "cooling" ? "Cooling" : action,
    _t: (key: keyof typeof en, values: Record<string, string | number> = {}) =>
      Object.entries(values).reduce((copy, [name, value]) => copy.replace(`{${name}}`, String(value)), en[key]),
  } as unknown as VelairViewHost;
  const element = document.createElement("velair-shared-demand-live") as VelairSharedDemandLive;
  element.embedded = surface === "dashboard";
  element.supply = supply;
  element.hass = hass;
  element.host = host;
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  const show = async () => {
    root.querySelector<HTMLButtonElement>("[data-live-trigger]")!.click();
    await element.updateComplete;
  };
  if (surface === "modal") await show();
  return {
    element, root, show, subscriptions, connection,
    room: (zone = living) => root.querySelector<HTMLElement>(`[data-live-zone="${zone}"]`)!,
    publish: async (value: LiveMessage, subscription = subscriptions.length - 1) => {
      subscriptions[subscription](value);
      await element.updateComplete;
    },
  };
}

function expectReportedActivity(room: HTMLElement, label: "Heating" | "Cooling") {
  expect(room.querySelector(".live-room-header .pill")?.textContent).toBe("Requesting supply");
  expect(room.querySelector(".activity-state")?.textContent).toContain(label);
  expect(room.querySelector(".activity-waves")).not.toBeNull();
}

describe("live thermostat activity graph acceptance", () => {
  it.each([
    { surface: "dashboard" as const, direction: "heat" as const, label: "Heating" as const,
      telemetry: { temperature: 20.25, target: 22 }, readings: ["20.25 °C", "22 °C"] },
    { surface: "modal" as const, direction: "cool" as const, label: "Cooling" as const,
      telemetry: { temperature: 26.25, target_low: 19.5, target_high: 24.5 }, readings: ["19.5 °C", "24.5 °C", "26.25 °C"] },
  ])("shows actual $direction readings and a single onset pulse in the $surface", async scenario => {
    installMotionPreference(false);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
    const monitor = await openMonitor(scenario.surface, settings(scenario.direction));

    await monitor.publish(message({ [living]: activity(false, scenario.telemetry) }));
    expect(monitor.room().querySelector(".activity-waves")).toBeNull();
    expect(animationProbe.pulses).toHaveLength(0);

    await monitor.publish(message({ [living]: activity(true, scenario.telemetry) }, supplyId, {
      status: "on_delay", pending_until: "2026-01-01T10:00:03Z", output_state: "off",
    }));
    const room = monitor.room();
    expect(room.classList.contains(scenario.direction)).toBe(true);
    const axis = room.querySelector(".activity-axis")!;
    expect(axis).not.toBeNull();
    for (const reading of scenario.readings) expect(axis.textContent).toContain(reading);
    expect(axis.querySelector(".live-band, .live-demand, .live-boundary")).toBeNull();
    expect(monitor.root.querySelector(".legend-band, .legend-demand")).toBeNull();
    expect(room.querySelector(pulseSelector)).not.toBeNull();
    expectReportedActivity(room, scenario.label);
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
    expect(animationProbe.pulses[0].iterations ?? 1).toBe(1);
    expect([...monitor.root.querySelectorAll("button")].some(button => /replay/i.test(button.textContent ?? ""))).toBe(false);

    animationProbe.pulses[0].finish();
    await vi.advanceTimersByTimeAsync(1000);
    await monitor.element.updateComplete;
    expect(monitor.root.querySelector(".live-countdown")?.textContent).toContain("2 s");
    await monitor.publish(message({ [living]: activity(true, { ...scenario.telemetry, temperature: 23.25 }) }));
    expect(monitor.room().querySelector(".activity-axis")?.textContent).toContain("23.25 °C");
    expectReportedActivity(monitor.room(), scenario.label);
    expect(animationProbe.pulses).toHaveLength(1);

    await monitor.publish(message({ [living]: activity(false, scenario.telemetry) }));
    expect(monitor.room().querySelector(".activity-waves, .activity-state")).toBeNull();
    await monitor.publish(message({ [living]: activity(true, scenario.telemetry) }));
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living, living]);
  });

  it("keeps activity and each valid reading when another temperature is missing", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("dashboard", settings("heat"));
    await monitor.publish(message({ [living]: activity(true, { temperature: 18.75 }) }));
    expectReportedActivity(monitor.room(), "Heating");
    expect(monitor.room().textContent).toContain("18.75 °C");
    expect(monitor.room().textContent).not.toMatch(/target|setpoint/i);

    await monitor.publish(message({ [living]: activity(true, { target_low: 19.5, target_high: 22.75 }) }));
    expect(monitor.room().querySelector(".activity-state")?.textContent).toContain("Heating");
    expect(monitor.room().textContent).toContain("19.5 °C");
    expect(monitor.room().textContent).toContain("22.75 °C");
    expect(monitor.room().textContent).not.toMatch(/\bcurrent\b/i);

    await monitor.publish(message({ [living]: activity(true, { target: 21.75 }) }));
    expect(monitor.room().querySelector(".activity-state")?.textContent).toContain("Heating");
    expect(monitor.room().textContent).toContain("21.75 °C");
    expect(monitor.room().textContent).not.toMatch(/\bcurrent\b/i);

    await monitor.publish(message({ [living]: activity(true, { target_low: 19.5, temperature: NaN }) }));
    expect(monitor.room().querySelector(".activity-state")?.textContent).toContain("Heating");
    expect(monitor.room().querySelector(".activity-axis")).toBeNull();
    expect(monitor.room().textContent).not.toMatch(/NaN|19\.5/);
    expect(animationProbe.pulses).toHaveLength(0);
  });

  it("primes active snapshots after a missing action, unavailable feed and reconnect", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("dashboard", settings("heat"));
    const telemetry = { temperature: 19, target: 21 };
    const active = message({ [living]: activity(true, telemetry) });
    const idle = message({ [living]: activity(false, telemetry) });

    await monitor.publish(active);
    expectReportedActivity(monitor.room(), "Heating");
    await monitor.publish(idle);
    await monitor.publish(message({ [living]: activity(null, telemetry) }));
    expect(monitor.room().textContent).toContain("Thermostat activity is unavailable.");
    expect(monitor.room().querySelector(".activity-waves, .activity-state")).toBeNull();
    await monitor.publish(active);
    expectReportedActivity(monitor.room(), "Heating");

    await monitor.publish(idle);
    await monitor.publish({ loaded: false });
    await monitor.publish(active);
    expectReportedActivity(monitor.room(), "Heating");
    await monitor.publish(idle);
    monitor.connection.dispatchEvent(new Event("disconnected"));
    await monitor.element.updateComplete;
    monitor.connection.dispatchEvent(new Event("ready"));
    await monitor.element.updateComplete;
    expect(monitor.subscriptions).toHaveLength(2);
    await monitor.publish(idle, 0);
    await monitor.publish(active);
    expectReportedActivity(monitor.room(), "Heating");
    expect(animationProbe.pulses).toHaveLength(0);

    await monitor.publish(idle);
    await monitor.publish(active);
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
  });

  it("primes on modal reopen, supply switch and newly observed zone while preserving per-room onsets", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("modal", settings("heat"));
    const telemetry = { temperature: 19, target: 21 };
    const active = activity(true, telemetry);
    const idle = activity(false, telemetry);
    await monitor.publish(message({ [living]: idle }));
    monitor.root.querySelector("dialog")!.close();
    await monitor.element.updateComplete;
    expect(monitor.root.activeElement).toBe(monitor.root.querySelector("[data-live-trigger]"));
    await monitor.show();
    await monitor.publish(message({ [living]: active }));
    expectReportedActivity(monitor.room(), "Heating");

    await monitor.publish(message({ [living]: idle }));
    const newSupply = "other_equipment";
    monitor.element.supply = settings("heat", newSupply);
    await monitor.element.updateComplete;
    await monitor.publish(message({ [living]: active }, newSupply));
    expectReportedActivity(monitor.room(), "Heating");

    monitor.element.supply = { ...settings("heat", newSupply), zones: { [office]: {}, [living]: {} } };
    await monitor.element.updateComplete;
    await monitor.publish(message({ [office]: active, [living]: idle }, newSupply));
    expectReportedActivity(monitor.room(office), "Heating");
    expect(animationProbe.pulses).toHaveLength(0);
    await monitor.publish(message({ [office]: active, [living]: active }, newSupply));
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
  });

  it("cancels motion on demand end or a reduced-motion change and never replays the same onset", async () => {
    const setReducedMotion = installMotionPreference(true);
    const monitor = await openMonitor("dashboard", settings("cool"));
    const telemetry = { temperature: 28, target: 24 };
    const active = message({ [living]: activity(true, telemetry) });
    const idle = message({ [living]: activity(false, telemetry) });

    await monitor.publish(idle);
    await monitor.publish(active);
    expectReportedActivity(monitor.room(), "Cooling");
    expect(animationProbe.pulses).toHaveLength(0);
    setReducedMotion(false);
    await monitor.element.updateComplete;
    expect(animationProbe.pulses).toHaveLength(0);

    await monitor.publish(idle);
    await monitor.publish(active);
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
    setReducedMotion(true);
    await monitor.element.updateComplete;
    expect(animationProbe.pulses[0].cancel).toHaveBeenCalledOnce();
    expectReportedActivity(monitor.room(), "Cooling");
    setReducedMotion(false);
    await monitor.element.updateComplete;
    await monitor.publish(active);
    expect(animationProbe.pulses).toHaveLength(1);

    await monitor.publish(idle);
    await monitor.publish(active);
    expect(animationProbe.pulses).toHaveLength(2);
    await monitor.publish(idle);
    expect(animationProbe.pulses[1].cancel).toHaveBeenCalledOnce();
    expect(monitor.room().querySelector(".activity-waves")).toBeNull();
  });

  it("does not use a previous source or direction as the baseline for an onset", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("dashboard", settings("heat"));
    const telemetry = { temperature: 24, target: 22 };
    const idle = activity(false, telemetry);
    const active = activity(true, telemetry);
    await monitor.publish(message({ [living]: { ...idle, source: "estimated" } }));
    await monitor.publish(message({ [living]: active }));
    expectReportedActivity(monitor.room(), "Heating");

    await monitor.publish(message({ [living]: idle }));
    monitor.element.supply = settings("cool");
    await monitor.element.updateComplete;
    await monitor.publish(message({ [living]: active }));
    expectReportedActivity(monitor.room(), "Cooling");
    expect(animationProbe.pulses).toHaveLength(0);

    await monitor.publish(message({ [living]: idle }));
    await monitor.publish(message({ [living]: active }));
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
  });

  it("ignores an active heating snapshot that races with cooling reconfiguration", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("dashboard", settings("heat"));
    const telemetry = { temperature: 24, target: 22 };
    const active = { [living]: activity(true, telemetry) };
    const heating = message(active, supplyId, { direction: "heat" });
    const cooling = message(active, supplyId, { direction: "cool" });
    await monitor.publish(heating);
    expectReportedActivity(monitor.room(), "Heating");
    await monitor.publish(cooling);
    expectReportedActivity(monitor.room(), "Heating");

    monitor.element.supply = settings("cool");
    await monitor.element.updateComplete;
    expect(monitor.root.querySelector(".activity-state, .activity-waves")).toBeNull();
    await monitor.publish(heating);
    expect(monitor.root.querySelector(".activity-state, .activity-waves")).toBeNull();

    await monitor.publish(cooling);
    expectReportedActivity(monitor.room(), "Cooling");
    expect(animationProbe.pulses).toHaveLength(0);
    await monitor.publish(message({ [living]: activity(false, telemetry) }, supplyId, { direction: "cool" }));
    await monitor.publish(cooling);
    expect(animationProbe.pulses.map(pulse => pulse.zone)).toEqual([living]);
  });

  it("keeps the hysteresis graph beside a nonmatching activity room", async () => {
    installMotionPreference(false);
    const monitor = await openMonitor("dashboard", {
      ...settings("heat"), zones: { [living]: { demand_source: "hysteresis" }, [office]: {} },
    });
    const measured = { temperature: 19.5, target: 21, temperature_unit: "°C" };
    const hysteresis: SharedDemandZoneStatus = {
      ...measured, demand: true, source: "estimated", start_temperature: 20.7, stop_temperature: 21,
    };
    await monitor.publish(message({
      [living]: hysteresis, [office]: activity(false, { ...measured, reason: "incompatible_mode" }),
    }));
    expect(monitor.room().querySelector(".live-axis .live-band")).not.toBeNull();
    expect(monitor.room().querySelector(".live-axis .live-demand")).not.toBeNull();
    expect(monitor.room().textContent).toContain("Stops at");
    expect(monitor.room().querySelector(".activity-axis, .activity-waves")).toBeNull();
    expect(monitor.room(office).querySelector(".activity-state, .activity-waves, .live-band, .live-demand")).toBeNull();
    expect(animationProbe.pulses).toHaveLength(0);
  });
});
