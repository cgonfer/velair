import { describe, expect, it } from "vitest";
import { nextCountdownExpirationMs } from "../../src/velair/domain/scheduler-state";
import type { RoomSensorAssistStatus } from "../../src/velair/types";

const now = Date.parse("2026-12-14T12:00:00Z");
function assist(status: string, pendingUntil: string | null, enabled = true): RoomSensorAssistStatus {
  return { enabled: true, configured: true, status: "holding", equipment_shutdown: {
    enabled, applicable: true, reason: null, status, thermal_demand: false,
    requested_hvac_mode: "off", observed_hvac_mode: "off", pending_until: pendingUntil,
  } };
}
describe("equipment protection countdown refresh", () => {
  it("keeps the existing local ticker alive for the earliest pending equipment wait", () => {
    expect(nextCountdownExpirationMs(undefined, {}, now, {
      a: assist("minimum_off", "2026-12-14T12:01:30Z"), b: assist("minimum_on", "2026-12-14T12:00:30Z"),
    })).toBe(now + 30_000);
  });
  it("retains an earlier boost or pause deadline", () => {
    expect(nextCountdownExpirationMs({ paused_until: "2026-12-14T12:00:05Z" }, {}, now, {
      a: assist("minimum_off", "2026-12-14T12:01:30Z"),
    })).toBe(now + 5000);
  });
  it("stops the local ticker when waits expire or become invalid/inactive", () => {
    expect(nextCountdownExpirationMs(undefined, {}, now, {
      a: assist("minimum_off", "2026-12-14T11:59:30Z"), b: assist("minimum_on", "invalid"),
      c: assist("off", "2026-12-14T12:01:30Z"), d: assist("minimum_off", "2026-12-14T12:01:30Z", false),
    })).toBeUndefined();
  });
});
