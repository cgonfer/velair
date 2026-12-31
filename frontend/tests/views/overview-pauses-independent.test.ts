// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/velair-card";
import { translate } from "../../src/velair/i18n";
import { dateLocale, formatDateTime } from "../../src/velair/domain/formatters";
import type { VelairCard } from "../../src/velair/components/velair-card-element";
import type { HomeAssistant, ScheduleResponse, ScheduleUpdateMessage, ScheduleZone } from "../../src/velair/types";

type Pause = NonNullable<ScheduleZone["pauses"]>[number];
const entity = "climate.study";
const unnamed = { started_at: "2026-10-13T11:00:00Z", action: "turn_off_once" };
const windowPause = { ...unnamed, pause_id: "window.study" };
const manual = { ...unnamed, action: "none", pause_id: "velair.manual_adjustment" };

function snapshot(pauses: Pause[], global = "auto"): ScheduleResponse {
  const override = pauses.length ? { type: "pause", ...pauses[0] } : null;
  return {
    configured_entities: [entity], settings: { first_weekday: "monday", zone_order: [] },
    temperature_migration: { required: false }, temperature_unit: "°C",
    active_overrides: override ? { [entity]: override } : {},
    zones: { [entity]: { enabled: true, schedule: {}, override, pauses } },
    zone_runtime: { [entity]: {
      state: pauses.length || global === "paused" ? "paused" : "scheduled",
      control_mode: pauses.includes(manual) ? "manual" : "automatic",
      manual_adjustment_allowed: false, manual_adjustment_unavailable_reason: "zone_paused",
      pause_ends_at: pauses.length === 1 ? pauses[0].until ?? null : null,
      pause_ids: pauses.flatMap(reason => reason.pause_id ?? []), pause_count: pauses.length,
      manual_pause: pauses.some(reason => !reason.pause_id),
    } },
    templates: [], modes: [], profiles: [], next_events: [],
    global: { mode: global }, operational_status: global === "paused" ? "paused" : "running",
  } as unknown as ScheduleResponse;
}

async function mount(
  pauses: Pause[], view: "overview" | "overview-zones" | "overview-timeline" | "climate" = "overview-zones", global = "auto",
) {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));
  let latest = snapshot(pauses, global);
  let onUpdate!: (message: ScheduleUpdateMessage) => void;
  const card = document.createElement("velair-card") as VelairCard;
  const service = vi.fn();
  const send = vi.fn(async (_message: { type: string }) => latest);
  card.setConfig({ type: "custom:velair-card", view, selected_entity: entity });
  card.hass = {
    connection: {
      sendMessagePromise: send,
      subscribeMessage: async (callback: typeof onUpdate) => {
        onUpdate = callback;
        callback({ loaded: true, schedule: latest });
        return () => undefined;
      },
    },
    callService: service, language: "es", config: { time_zone: "UTC" },
    states: { [entity]: { state: "heat", attributes: { friendly_name: "Study", hvac_modes: ["off", "heat"] } } },
  } as unknown as HomeAssistant;
  document.body.append(card);
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  send.mockClear();
  const root = card.shadowRoot!;
  const actions = (action: string) => Array.from(root.querySelectorAll<HTMLButtonElement>(
    `[data-pause-action="${action}"]`,
  ));
  return {
    card, root, actions, send, service,
    async click(action: string, index = 0) {
      const button = actions(action)[index];
      expect(button, `missing ${action} button`).toBeDefined();
      expect(button.disabled).toBeFalsy();
      button.click();
      await card.updateComplete;
    },
    async push(reasons: Pause[]) {
      latest = snapshot(reasons, global);
      onUpdate({ loaded: true, schedule: latest });
      await card.updateComplete;
    },
  };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("Overview pause ownership through the mounted card", () => {
  it.each([
    ["turn_off", "Mantener apagado"],
    ["turn_off_once", "Ajustes externos permitidos"],
    ["none", "Clima sin cambios"],
  ])("shows %s in the existing status and timeline without changing the shortcut", async (action, label) => {
    const until = "2026-10-13T14:00:00Z";
    const ui = await mount([{ ...windowPause, action, until }], "overview");
    const detail = ui.root.querySelector(".overview-zone-activity-detail");
    expect(detail?.textContent).toContain(label);
    expect(detail?.textContent).toContain(formatDateTime(until, dateLocale("es")));
    expect(ui.root.querySelector(".overview-timeline-pause")?.getAttribute("aria-label")).toContain(label);
    expect(ui.actions("resume")[0].textContent).toContain("Reanudar");
    await ui.push([]);
    expect(ui.root.querySelector(".overview-zone-activity")?.textContent).not.toContain(label);
  });

  it("does not replace an automation that starts while the Climate card pause form is open", async () => {
    const ui = await mount([], "climate");
    ui.root.querySelector<HTMLButtonElement>("button.pause")!.click();
    await ui.card.updateComplete;
    const select = ui.root.querySelector<HTMLSelectElement>(".climate-card-pause-form select")!;
    expect(select.value).toBe("none");
    select.value = "turn_off_once";
    select.dispatchEvent(new Event("change"));
    await ui.push([windowPause]);
    ui.root.querySelector<HTMLButtonElement>(".climate-card-pause-form button[type=submit]")?.click();
    await ui.card.updateComplete;
    expect(ui.service).not.toHaveBeenCalledWith("velair", "pause_zone", expect.anything());
  });

  it("keeps the existing Spanish control selector and resumes only the displayed unnamed reason", async () => {
    const ui = await mount([unnamed]);
    const selector = ui.root.querySelector(".manual-control-segmented");
    expect(selector?.textContent).toContain("Automático");
    expect(selector?.textContent).toContain("Manual");
    expect(ui.actions("manage")).toHaveLength(0);
    expect(ui.actions("resume")[0]?.textContent).toContain("Reanudar");
    await ui.click("resume");
    expect(ui.root.querySelector(".zone-pause-countdown .notice-progress-fill")).not.toBeNull();
    expect(ui.root.querySelector(".zone-pause-hint")).toBeNull();
    await ui.push([unnamed, windowPause]);
    await vi.advanceTimersByTimeAsync(4999);
    expect(ui.send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ui.send).toHaveBeenCalledTimes(1);
    expect(ui.send).toHaveBeenCalledWith({
      type: "velair/resume_zone_pause", entity_id: entity, expected_pause: unnamed,
    });
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("offers inline Undo for a named reason and cancels if it changes", async () => {
    const ui = await mount([windowPause]);
    expect(ui.actions("manage")).toHaveLength(0);
    expect(ui.actions("resume")[0]?.textContent).toContain("Reanudar");
    await ui.click("resume");
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    expect(ui.actions("undo")[0].closest(".zone-pause-actions")).not.toBeNull();
    await ui.click("undo");
    expect(ui.send).not.toHaveBeenCalled();
    await ui.click("resume");
    await ui.push([{ ...windowPause, until: "2026-10-13T14:00:00Z" }]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.actions("undo")).toHaveLength(0);
    expect(ui.send).not.toHaveBeenCalled();
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("shows only the end time for a timed reason and keeps the remaining pause warning", async () => {
    const ui = await mount([{ ...windowPause, until: "2026-10-13T14:00:00Z" }, unnamed]);
    await ui.click("manage");
    await ui.click("remove");
    const selected = ui.root.querySelector("dialog .zone-pause-item[data-selected]")!;
    expect(selected.querySelector("small")?.textContent).toContain("Hasta");
    expect(selected.textContent).not.toContain("Desde");
    expect(selected.querySelector(".zone-pause-confirm .notice span")?.textContent).toBe(translate("es", "zonePauseRemaining"));
    expect(selected.querySelector('.notice ha-icon[icon="mdi:information-outline"]')).not.toBeNull();
    expect(ui.root.querySelectorAll("dialog .zone-pause-item")).toHaveLength(2);
  });

  it("starts a separate five-second success countdown after a direct resume", async () => {
    const ui = await mount([windowPause]);
    ui.send.mockResolvedValueOnce(snapshot([]));
    await ui.click("resume");
    expect(ui.actions("confirm")).toHaveLength(0);
    const notice = () => ui.root.querySelector(".notice.success .notice-progress-fill");
    await vi.advanceTimersByTimeAsync(4999);
    expect(notice()).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await ui.card.updateComplete;
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    const progress = notice();
    expect(progress).not.toBeNull();
    await ui.push([]);
    await vi.advanceTimersByTimeAsync(4999);
    expect(notice()).toBe(progress);
    await vi.advanceTimersByTimeAsync(1);
    expect(notice()).toBeNull();
  });

  it("uses the same confirmation flow on the timeline and respects the selected owner", async () => {
    const other = { ...windowPause, pause_id: "window.hall" };
    const ui = await mount([windowPause, other], "overview-timeline");
    ui.root.querySelector<HTMLElement>(".overview-timeline-pause")!.click();
    await ui.card.updateComplete;
    expect(ui.actions("remove")).toHaveLength(2);
    await ui.click("remove", 1);
    expect(ui.send).not.toHaveBeenCalled();
    await ui.click("confirm");
    expect(ui.actions("undo")).toHaveLength(1);
    expect(ui.actions("undo")[0].closest(".zone-pause-item")?.textContent).toContain(other.pause_id);
    expect(ui.root.querySelectorAll("dialog .zone-pause-item")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(4999);
    expect(ui.send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ui.send).toHaveBeenCalledTimes(1);
    expect(ui.send).toHaveBeenCalledWith({
      type: "velair/resume_zone_pause", entity_id: entity, expected_pause: other,
    });
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("does not reopen an old confirmation when a later pause replaces an ended timeline", async () => {
    const ui = await mount([windowPause, unnamed], "overview-timeline");
    ui.root.querySelector<HTMLElement>(".overview-timeline-pause")!.click();
    await ui.card.updateComplete;
    ui.root.querySelector<HTMLButtonElement>('dialog [data-pause-action="remove"]')!.click();
    await ui.card.updateComplete;
    expect(ui.actions("confirm")).toHaveLength(1);
    await ui.push([]);
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    await ui.push([{ ...windowPause, started_at: "2026-10-13T11:57:00Z" }, unnamed]);
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    expect(ui.send).not.toHaveBeenCalled();
  });

  it("refreshes after a conflict without retrying against the replacement pause", async () => {
    const ui = await mount([unnamed]);
    ui.send.mockRejectedValueOnce({ code: "invalid_pause" }).mockResolvedValueOnce(snapshot([windowPause]));
    await ui.click("resume");
    await vi.advanceTimersByTimeAsync(5000);
    await vi.waitFor(() => expect(ui.actions("resume")[0]?.title).toContain(windowPause.pause_id));
    expect(ui.actions("resume")[0].hasAttribute("aria-haspopup")).toBe(false);
    expect(ui.actions("manage")).toHaveLength(0);
    expect(ui.send.mock.calls.filter(([msg]) => msg.type === "velair/resume_zone_pause")).toHaveLength(1);
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("limits a mixed selection to one removal and offers compact resume for the remaining reason", async () => {
    const ui = await mount([windowPause, unnamed]);
    await ui.click("manage");
    await ui.click("remove");
    ui.send.mockResolvedValueOnce(snapshot([unnamed]));
    await ui.click("confirm");
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.send).toHaveBeenCalledWith({
      type: "velair/resume_zone_pause", entity_id: entity, expected_pause: windowPause,
    });
    await vi.waitFor(() => expect(ui.actions("confirm")).toHaveLength(0));
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    await ui.card.updateComplete;
    expect(ui.actions("resume")).toHaveLength(1);
    expect(ui.actions("manage")).toHaveLength(0);
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("requires a deliberate timeline confirmation and keeps the zone shortcut direct", async () => {
    const ui = await mount([windowPause], "overview");
    const timeline = ui.root.querySelector<HTMLButtonElement>(".overview-timeline-pause")!;
    expect(timeline.getAttribute("aria-haspopup")).toBe("dialog");
    expect(timeline.textContent).toContain("En pausa");
    timeline.click();
    await ui.card.updateComplete;
    const dialog = ui.root.querySelector("dialog.zone-pause-dialog")!;
    expect(dialog.textContent).toContain(windowPause.pause_id);
    expect(dialog.textContent).not.toContain(translate("es", "zonePauseRemaining"));
    expect(ui.actions("confirm")[0].textContent).toContain("Reanudar");
    expect(ui.actions("undo")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(6000);
    expect(ui.send).not.toHaveBeenCalled();
    await ui.click("cancel");
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    timeline.click();
    await ui.card.updateComplete;
    await ui.click("confirm");
    expect(ui.actions("undo")).toHaveLength(1);
    expect(ui.actions("undo")[0].closest("dialog")).not.toBeNull();
    expect(ui.actions("resume")[0].disabled).toBe(true);
    await ui.click("undo");
    await ui.click("close");
    await ui.click("resume");
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    expect(ui.actions("undo")).toHaveLength(1);
    expect(ui.actions("undo")[0].closest(".zone-pause-actions")).not.toBeNull();
    expect(timeline.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/resume_zone_pause", entity_id: entity, expected_pause: windowPause,
    });
  });

  it("sends a single unnamed timeline resume only after confirmation and the Undo deadline", async () => {
    const ui = await mount([unnamed], "overview-timeline");
    ui.send.mockResolvedValueOnce(snapshot([]));
    ui.root.querySelector<HTMLElement>(".overview-timeline-pause")!.click();
    await ui.card.updateComplete;
    await ui.click("confirm");
    await vi.advanceTimersByTimeAsync(4999);
    expect(ui.send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ui.send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/resume_zone_pause", entity_id: entity, expected_pause: unnamed,
    });
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
  });

  it.each(["close", "replace", "add"] as const)("cancels the timeline confirmation on %s", async change => {
    const ui = await mount([windowPause], "overview-timeline", "paused");
    ui.root.querySelector<HTMLElement>(".overview-timeline-pause")!.click();
    await ui.card.updateComplete;
    expect(ui.actions("confirm")[0].textContent).toContain(translate("es", "remove"));
    expect(ui.root.querySelector(".zone-pause-confirm .notice")?.textContent)
      .toContain(translate("es", "manualUnavailableScheduler"));
    await ui.click("confirm");
    if (change === "close") await ui.click("close");
    if (change === "replace") await ui.push([unnamed]);
    if (change === "add") await ui.push([windowPause, unnamed]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    expect(ui.send).not.toHaveBeenCalled();
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("closes management if another reason expires and never removes the last one implicitly", async () => {
    const ui = await mount([windowPause, unnamed]);
    await ui.click("manage");
    await ui.click("remove");
    await ui.click("confirm");
    await ui.push([windowPause]);
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.send).not.toHaveBeenCalled();
    await ui.click("resume");
    expect(ui.actions("undo")).toHaveLength(1);
    expect(ui.root.querySelector("dialog.zone-pause-dialog")).toBeNull();
  });

  it("keeps the other pauses in the dialog and cancels on close during Undo", async () => {
    const ui = await mount([windowPause, unnamed]);
    await ui.click("manage");
    await ui.click("remove");
    expect(ui.actions("cancel")[0].matches(".command-button.secondary")).toBe(true);
    expect(ui.actions("confirm")[0].matches(".command-button.danger")).toBe(true);
    const buttons = ui.root.querySelectorAll("dialog .command-button");
    expect(buttons).toHaveLength(3);
    expect([...buttons].every(button => !button.classList.contains("compact"))).toBe(true);
    await ui.click("confirm");
    expect(ui.actions("undo")).toHaveLength(1);
    expect(ui.actions("undo")[0].closest("dialog .zone-pause-item")?.textContent).toContain(windowPause.pause_id);
    expect(ui.root.querySelector("dialog .zone-pause-countdown .zone-pause-hint")?.textContent)
      .toContain(translate("es", "zonePauseCloseCancels"));
    expect(ui.actions("remove")[0].disabled).toBe(true);
    await ui.click("close");
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.actions("undo")).toHaveLength(0);
    expect(ui.send).not.toHaveBeenCalled();
  });

  it("updates only the timer text and lets Undo cancel at the last millisecond", async () => {
    const ui = await mount([windowPause, unnamed]);
    await ui.click("manage");
    await ui.click("remove");
    await ui.click("confirm");
    expect(ui.actions("undo")[0].textContent?.trim()).toBeTruthy();
    const progress = () => ui.root.querySelector(".zone-pause-countdown .notice-progress-fill");
    const timer = () => ui.root.querySelector('[role="timer"]')?.textContent;
    expect(timer()).toContain("5");
    const initial = progress();
    expect(initial).not.toBeNull();
    const updates = vi.spyOn(ui.card, "requestUpdate");
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress()).toBe(initial);
    expect(updates).not.toHaveBeenCalled();
    expect(timer()).toContain("3");
    await vi.advanceTimersByTimeAsync(2999);
    await ui.click("undo");
    await vi.advanceTimersByTimeAsync(6000);
    expect(ui.actions("undo")).toHaveLength(0);
    expect(ui.actions("manage")).toHaveLength(1);
    expect(ui.send).not.toHaveBeenCalled();
    expect(ui.service).not.toHaveBeenCalled();
  });

  it.each(["disconnect", "expire", "replace"] as const)(
    "cancels the delayed command on %s without recreating a pause", async (event) => {
      const ui = await mount([unnamed]);
      await ui.click("resume");
      await vi.advanceTimersByTimeAsync(2000);
      if (event === "disconnect") ui.card.remove();
      if (event === "expire") await ui.push([]);
      if (event === "replace") await ui.push([{ ...unnamed, action: "turn_off" }]);
      await vi.advanceTimersByTimeAsync(6000);
      expect(ui.send).not.toHaveBeenCalled();
      expect(ui.service).not.toHaveBeenCalled();
    },
  );

  it("avoids a stale removal if a timed pause naturally ends during the Undo period", async () => {
    const ui = await mount([{ ...unnamed, until: "2026-10-13T12:00:03Z" }]);
    await ui.click("resume");
    await vi.advanceTimersByTimeAsync(5000);
    expect(ui.send).not.toHaveBeenCalled();
    expect(ui.service).not.toHaveBeenCalled();
  });

  it("does not offer to clear Manual or the global scheduler as a zone pause", async () => {
    const ui = await mount([manual], "overview-zones", "paused");
    expect(ui.root.querySelector(".overview-zone-activity")?.textContent).not.toContain("Clima sin cambios");
    expect(ui.root.querySelector(".manual-control-segmented")).not.toBeNull();
    expect(ui.actions("resume")).toHaveLength(0);
    expect(ui.actions("manage")).toHaveLength(0);
    await ui.push([]);
    expect(ui.actions("resume")).toHaveLength(0);
    expect(ui.actions("manage")).toHaveLength(0);
  });
});
