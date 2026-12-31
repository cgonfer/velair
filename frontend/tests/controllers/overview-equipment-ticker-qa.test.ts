// @vitest-environment jsdom

// Expectations recorded with the parent before inspecting the new ticker integration.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asSchedulerControlsHost, nextCountdownExpirationMs, stopPauseTick, syncPauseTick } from "../../src/velair/controllers/scheduler-controls";

const now = Date.parse("2026-12-14T12:00:00Z");
const at = (seconds: number) => new Date(now + seconds * 1000).toISOString();
function wait(seconds: number, patch: Record<string, unknown> = {}) {
  return {
    enabled: true, configured: true, status: "holding",
    equipment_shutdown: { enabled: true, applicable: true, status: "minimum_off", pending_until: at(seconds), ...patch },
  };
}
function fixture() {
  const data = {
    global: {}, active_overrides: {} as Record<string, { type: string; until: string }>,
    room_sensor_assist: { "climate.study": wait(4) } as Record<string, ReturnType<typeof wait>>,
  };
  const update = vi.fn();
  const api = vi.fn();
  const load = vi.fn();
  const host = asSchedulerControlsHost({
    _data: data, requestUpdate: update, _api: api, _loadSchedule: load,
    _nextCountdownExpirationMs: () => nextCountdownExpirationMs(host),
    _stopPauseTick: () => stopPauseTick(host),
    _syncPauseTick: () => syncPauseTick(host),
  });
  return { host, data, update, api, load };
}

describe("Overview equipment countdown: independent local refresh acceptance", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  it("refreshes an open Overview locally without fetching or invoking APIs", () => {
    const { host, update, api, load } = fixture();
    syncPauseTick(host);
    vi.advanceTimersByTime(2000);
    expect(update.mock.calls.length).toBeGreaterThan(0);
    expect(nextCountdownExpirationMs(host)).toBe(now + 4000);
    expect(Date.now()).toBe(now + 2000);
    expect(api).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it("refreshes at expiry, then stops the equipment-only ticker", () => {
    const { host, update } = fixture();
    syncPauseTick(host);
    vi.advanceTimersByTime(4500);
    expect(update).toHaveBeenCalled();
    expect(nextCountdownExpirationMs(host)).toBeUndefined();
    expect(host._pauseTick).toBeUndefined();
    const count = update.mock.calls.length;
    vi.advanceTimersByTime(10_000);
    expect(update).toHaveBeenCalledTimes(count);
  });

  it.each([null, "invalid", at(-1)])("does not start a timer for unusable deadline %s", pending_until => {
    const { host, data, update } = fixture();
    data.room_sensor_assist["climate.study"] = wait(4, { pending_until });
    syncPauseTick(host);
    vi.advanceTimersByTime(10_000);
    expect(update).not.toHaveBeenCalled();
    expect(host._pauseTick).toBeUndefined();
  });

  it("uses changed absolute deadlines without restarting elapsed protection", () => {
    const { host, data, update } = fixture();
    syncPauseTick(host);
    vi.advanceTimersByTime(1000);
    data.room_sensor_assist["climate.study"] = wait(8);
    syncPauseTick(host);
    expect(nextCountdownExpirationMs(host)).toBe(now + 8000);
    vi.advanceTimersByTime(3500);
    expect(host._pauseTick).toBeDefined();
    data.room_sensor_assist["climate.study"] = wait(5);
    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalled();
    expect(host._pauseTick).toBeUndefined();
  });

  it("stops when the last equipment wait is removed or becomes inapplicable", () => {
    const { host, data } = fixture();
    syncPauseTick(host);
    data.room_sensor_assist["climate.study"] = wait(4, { applicable: false });
    syncPauseTick(host);
    expect(host._pauseTick).toBeUndefined();
    data.room_sensor_assist["climate.study"] = wait(4);
    syncPauseTick(host);
    expect(host._pauseTick).toBeDefined();
    data.room_sensor_assist = {};
    syncPauseTick(host);
    expect(host._pauseTick).toBeUndefined();
  });

  it.each(["pause", "boost"])("keeps existing %s refresh after equipment protection expires", kind => {
    const { host, data, update } = fixture();
    if (kind === "pause") Object.assign(data.global, { paused_until: at(8) });
    else data.active_overrides["climate.other"] = { type: "boost", until: at(8) };
    syncPauseTick(host);
    vi.advanceTimersByTime(4500);
    expect(host._pauseTick).toBeDefined();
    expect(nextCountdownExpirationMs(host)).toBe(now + 8000);
    const count = update.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(update.mock.calls.length).toBeGreaterThan(count);
    vi.advanceTimersByTime(3500);
    expect(host._pauseTick).toBeUndefined();
  });

  it.each(["pause", "boost"])("does not drop equipment refresh after an earlier %s deadline", kind => {
    const { host, data, update } = fixture();
    if (kind === "pause") Object.assign(data.global, { paused_until: at(2) });
    else data.active_overrides["climate.other"] = { type: "boost", until: at(2) };
    syncPauseTick(host);
    expect(nextCountdownExpirationMs(host)).toBe(now + 2000);
    vi.advanceTimersByTime(2500);
    expect(nextCountdownExpirationMs(host)).toBe(now + 4000);
    expect(host._pauseTick).toBeDefined();
    const count = update.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(update.mock.calls.length).toBeGreaterThan(count);
    vi.advanceTimersByTime(1000);
    expect(host._pauseTick).toBeUndefined();
  });

  // Post-inspection cadence boundary: long waits must enter the existing short-wait cadence.
  it("adapts a long wait to the existing frequent refresh near expiry", () => {
    const { host, data, update } = fixture();
    data.room_sensor_assist["climate.study"] = wait(95);
    syncPauseTick(host);
    vi.advanceTimersByTime(10_000);
    const count = update.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(update.mock.calls.length).toBeGreaterThan(count);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("shares one timer across multiple equipment waits and clears it on cleanup", () => {
    const { host, data, update } = fixture();
    data.room_sensor_assist["climate.second"] = wait(6, { status: "minimum_on" });
    syncPauseTick(host);
    syncPauseTick(host);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(4500);
    expect(nextCountdownExpirationMs(host)).toBe(now + 6000);
    expect(vi.getTimerCount()).toBe(1);
    stopPauseTick(host);
    const count = update.mock.calls.length;
    vi.advanceTimersByTime(10_000);
    expect(update).toHaveBeenCalledTimes(count);
    expect(vi.getTimerCount()).toBe(0);
  });
});
