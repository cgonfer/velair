// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, VelairCardConfig, ZoneRuntimeStatus } from "../../src/velair/types";

const hall = "climate.hall";
const loft = "climate.loft";
const started = "2026-03-16T08:13:31Z";
const plus = 'button[aria-label^="Increase target"]';
const minus = 'button[aria-label^="Decrease target"]';
const room = (id: string) => `[data-thermostat="${id}"]`;
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-16T08:20:00Z"));
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

async function mount(
  presentation: "overlay" | "expandable",
  until = "2026-03-16T08:40:01Z",
  apply_mode: "automatic" | "manual" = "automatic",
) {
  const zone = { enabled: true, schedule: {} };
  const automatic: ZoneRuntimeStatus = { state: "scheduled", control_mode: "automatic", manual_adjustment_allowed: true };
  let schedule: ScheduleResponse = {
    configured_entities: [hall, loft], configuration_revision: 1, global: { mode: "auto" },
    settings: { first_weekday: "monday", zone_order: [hall, loft] },
    temperature_unit: "°C", home_assistant_temperature_unit: "°C", temperature_migration: { required: false },
    zones: { [hall]: zone, [loft]: zone }, operational_status: "running", next_event: null, next_events: [],
    active_overrides: { [hall]: { type: "boost", started_at: started, until, temperature: 20, hvac_mode: "heat" } },
    zone_runtime: {
      [hall]: { ...automatic, state: "boost", target_action: "set_temperature", target_hvac_mode: "heat", target_temperature: 20, until },
      [loft]: automatic,
    },
  };
  const attributes = {
    hvac_modes: ["off", "heat", "cool"], min_temp: 8, max_temp: 30, target_temp_step: 0.5,
    current_temperature: 21, supported_features: 1,
  };
  const service = vi.fn<HomeAssistant["callService"]>(async () => undefined);
  let publish!: () => void;
  const hass: HomeAssistant = {
    language: "en", callService: service, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
    states: {
      [hall]: { state: "heat", attributes: { ...attributes, temperature: 20 } },
      [loft]: { state: "cool", attributes: { ...attributes, temperature: 24 } },
    },
    connection: {
      async sendMessagePromise<T>() { return schedule as T; },
      async subscribeMessage<T>(listener: (value: T) => void, message: Record<string, unknown>) {
        if (message.type === "velair/subscribe_updates") {
          publish = () => listener({ loaded: true, schedule } as T);
          publish();
        }
        return () => {};
      },
    },
  };
  const config: VelairCardConfig & { type: string } = {
    type: "custom:velair-card", view: "climate-everyday", selected_entity: hall, entities: [hall, loft],
    everyday_thermostat_transition: "instant", everyday_temperature_buttons: "quick-boost",
    everyday_mode_control: "change", everyday_mode_display: "hidden",
    everyday_quick_boost: { presentation, apply_mode, initial_minutes: 35, duration_mode: "timed-or-indefinite" },
  };
  const card = document.createElement("velair-card") as VelairCard;
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  await wait();
  const root = card.shadowRoot!.querySelector("velair-everyday-climate")!.shadowRoot!;
  return {
    card, config, hass, service,
    async tap(selector: string) {
      const button = root.querySelector<HTMLButtonElement>(selector);
      if (!button || button.disabled) throw new Error(`Unavailable control: ${selector}`);
      button.click();
      await wait();
    },
    unmanageHall() {
      schedule = {
        ...schedule, configuration_revision: 2, configured_entities: [loft], zones: { [loft]: zone },
        settings: { first_weekday: "monday", zone_order: [loft] }, active_overrides: {}, zone_runtime: { [loft]: automatic },
      };
      publish();
    },
  };
}

describe.each(["expandable", "overlay"] as const)("Everyday %s with two running modes", presentation => {
  it("preserves a hidden heating expiry while a later cooling hold gets its own countdown", async () => {
    const { tap, service } = await mount(presentation);
    await tap(plus);
    await wait(1000);
    await tap(room(loft));
    await tap(minus);
    await wait(2000);
    await tap(".quick-boost-infinity");
    await wait(2999);
    expect(service).not.toHaveBeenCalled();
    await wait(1);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, hvac_mode: "heat", temperature: 20.5, expected_boost_start: started,
    });
    await tap(room(hall));
    await wait(2999);
    expect(service).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(service).toHaveBeenCalledTimes(2);
    expect(service).toHaveBeenLastCalledWith("velair", "enter_manual_adjustment", {
      entity_id: loft, hvac_mode: "cool", temperature: 23.5, expected_boost_start: "none",
    });
  });

  it("preserves the original end when manually confirming after another room was edited", async () => {
    const { tap, service } = await mount(presentation, undefined, "manual");
    await tap(plus);
    await tap(room(loft));
    await tap(minus);
    await wait(65_000);
    expect(service).not.toHaveBeenCalled();
    await tap(room(hall));
    await tap(".quick-boost-apply");
    await wait(7000);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: hall, hvac_mode: "heat", temperature: 20.5, expected_boost_start: started,
    });
  });
});

it("rechecks a timed Boost that expires while waiting for the other room's service", async () => {
  const { tap, service } = await mount("expandable", "2026-03-16T08:20:08Z");
  let finish!: () => void;
  service.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await tap(room(loft));
  await tap(minus);
  await wait(1000);
  await tap(room(hall));
  await tap(plus);
  await wait(6000);
  expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
    entity_id: loft, hvac_mode: "cool", temperature: 23.5, duration_minutes: 35, expected_boost_start: "none",
  });
  await wait(1500);
  finish();
  await wait(7000);
  expect(service).toHaveBeenCalledTimes(1);
});

it.each(["expired", "excluded", "unmanaged", "outside limits"])(
  "drops a hidden heating request (%s) without changing the cooling deadline",
  async reason => {
    const { tap, service, card, config, hass, unmanageHall } = await mount(
      "expandable", reason === "expired" ? "2026-03-16T08:20:05Z" : undefined,
    );
    await tap(plus);
    await wait(1500);
    await tap(room(loft));
    await tap(minus);
    await wait(1000);
    if (reason === "excluded") card.setConfig({ ...config, everyday_excluded_hvac_modes: { [hall]: ["heat"] } });
    if (reason === "unmanaged") unmanageHall();
    if (reason === "outside limits") {
      const device = hass.states![hall];
      card.hass = { ...hass, states: { ...hass.states, [hall]: { ...device, attributes: { ...device.attributes, max_temp: 20 } } } };
    }
    await wait(4999);
    expect(service).not.toHaveBeenCalled();
    await wait(1);
    expect(service).toHaveBeenCalledExactlyOnceWith("velair", "boost", {
      entity_id: loft, hvac_mode: "cool", temperature: 23.5, duration_minutes: 35, expected_boost_start: "none",
    });
  },
);
