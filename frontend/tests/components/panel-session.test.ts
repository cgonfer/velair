// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { VelairPanel } from "../../src/velair/views/panel";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import type { PanelNavigationPreferences } from "../../src/velair/domain/panel-navigation";
import type { DiagnosticsSnapshot, HomeAssistant, ScheduleResponse, ScheduleUpdateMessage } from "../../src/velair/types";

class TestPanel extends VelairPanel {}
class PanelCard extends VelairCard {}
class StandaloneCard extends VelairCard {}
if (!customElements.get("session-test-panel")) customElements.define("session-test-panel", TestPanel);
if (!customElements.get("velair-panel-card")) customElements.define("velair-panel-card", PanelCard);
if (!customElements.get("session-test-card")) customElements.define("session-test-card", StandaloneCard);
const schedule = (revision = 1) => ({
  active_overrides: {}, configured_entities: [], configuration_revision: revision,
  global: { mode: "auto" }, next_event: null, next_events: [],
  operational_status: "running", settings: { first_weekday: "monday", zone_order: [] },
  temperature_unit: "°C", home_assistant_temperature_unit: "°C",
  temperature_migration: { required: false }, zones: {},
}) as unknown as ScheduleResponse;
const diagnostics = (marker: string) => ({ generated_at: marker, overall: { status: "ok", scheduler_mode: "auto", scheduler_status: "scheduled", unit_counts: { ok: 0, warning: 0, error: 0 }, issues: [] }, units: {}, history: [], history_policy: { categories: {}, runtime_only: true, cleared_on_restart: true } }) as unknown as DiagnosticsSnapshot;
type DiagnosticsMessage = { loaded: boolean; diagnostics?: DiagnosticsSnapshot };
type CardInternals = {
  _data?: ScheduleResponse; _dirty: boolean; _draftBlocks: unknown[]; _error?: string;
  _applyScheduleData(data: ScheduleResponse, options?: { forceDraft?: boolean }): void;
  _applyDiagnosticsSnapshot(data?: DiagnosticsSnapshot): void;
};
const internals = (card: VelairCard) => card as unknown as CardInternals;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function backend() {
  let current = schedule(); const streams: ((message: ScheduleUpdateMessage) => void)[] = [];
  const unsubscribe = vi.fn();
  const send = vi.fn(async (_message: { type: string }) => current);
  const subscribe = vi.fn(async (callback: (message: ScheduleUpdateMessage) => void, message: { type: string }) => {
    if (message.type === "velair/subscribe_updates") { streams.push(callback); callback({ loaded: true, schedule: current }); }
    return unsubscribe;
  });
  const hass = { callService: vi.fn(), connection: { sendMessagePromise: send, subscribeMessage: subscribe }, config: { unit_system: { temperature: "°C" } } } as unknown as HomeAssistant;
  return { hass, send, subscribe, unsubscribe, push(data: ScheduleResponse) { current = data; for (const stream of streams) stream({ loaded: true, schedule: data }); } };
}
async function panel(mock: ReturnType<typeof backend>, path = "/velair") {
  window.history.replaceState(null, "", path);
  const element = document.createElement("session-test-panel") as VelairPanel;
  element.hass = mock.hass; document.body.append(element); await element.updateComplete; await flush();
  await activeCard(element).updateComplete; return element;
}
const activeCard = (panel: VelairPanel) => panel.shadowRoot!.querySelector("velair-panel-card") as VelairCard;
async function navigate(panel: VelairPanel, view: string, subsection?: string) {
  (panel as unknown as { _selectView(view: string, source?: Event, subsection?: string): void })._selectView(view, undefined, subsection);
  await panel.updateComplete; await activeCard(panel).updateComplete; await flush();
}
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

describe("panel-only shared schedule lifecycle", () => {
  it.each([
    { error: { code: "not_loaded", message: "Velair is not loaded" }, expected: "Velair is not loaded" },
    { error: { code: "unknown_error", message: "Unknown error" }, expected: "No se pudieron cargar los datos (unknown_error)" },
  ])("renders readable load errors and clears them after recovery: $expected", async ({ error, expected }) => {
    const mock = backend();
    mock.hass.language = "es";
    mock.send.mockRejectedValueOnce(error);
    mock.hass.connection.subscribeMessage = vi.fn(async () => mock.unsubscribe);
    const element = await panel(mock); const card = activeCard(element);
    await flush(); await card.updateComplete;
    const notice = card.shadowRoot!.querySelector('[data-notice-id="error"]');
    expect(notice?.textContent).toContain(expected);
    expect(notice?.textContent).not.toContain("[object Object]");
    mock.push(schedule(2));
    // Reconnect the panel to retry its failed initial request.
    element.remove(); await flush(); document.body.append(element);
    await element.updateComplete; await flush(); await activeCard(element).updateComplete;
    expect(internals(activeCard(element))._data?.configuration_revision).toBe(2);
    expect(internals(activeCard(element))._error).toBeUndefined();
  });

  it("mounts shared supplies in Supply control and retains drafts when leaving is rejected", async () => {
    const element = await panel(backend(), "/velair/supply-control");
    const card = activeCard(element);
    const supplies = card.shadowRoot!.querySelector("velair-shared-demand-settings")!;
    await flush();
    expect(supplies).not.toBeNull();
    supplies.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="add"]')!.click();
    await flush(); await card.updateComplete; await element.updateComplete;
    expect(supplies.shadowRoot!.querySelectorAll('[data-select-supply]')).toHaveLength(1);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await navigate(element, "settings");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(activeCard(element)).toBe(card);
    expect(card.shadowRoot!.querySelector("velair-shared-demand-settings")).toBe(supplies);
    expect(window.location.pathname).toBe("/velair/supply-control");
    confirm.mockReturnValue(true);
    await navigate(element, "settings");
    expect(activeCard(element).shadowRoot!.querySelector("velair-shared-demand-settings")).toBeNull();
    await navigate(element, "supply-control");
    expect(activeCard(element).shadowRoot!.querySelector("velair-shared-demand-settings")).not.toBeNull();
    expect(activeCard(element).shadowRoot!.querySelector("velair-shared-demand-settings")!.shadowRoot!.querySelectorAll("[data-select-supply]")).toHaveLength(0);
  });

  it("blocks supply navigation during save or resume without asking to discard", async () => {
    const element = await panel(backend(), "/velair/supply-control");
    const card = activeCard(element);
    const supplies = card.shadowRoot!.querySelector("velair-shared-demand-settings")!;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    supplies.dispatchEvent(new CustomEvent("velair-dirty-changed", { detail: { dirty: false, busy: true }, bubbles: true, composed: true }));
    await card.updateComplete;
    await navigate(element, "templates");
    expect(activeCard(element)).toBe(card);
    expect(window.location.pathname).toBe("/velair/supply-control");
    expect(confirm).not.toHaveBeenCalled();
    supplies.dispatchEvent(new CustomEvent("velair-dirty-changed", { detail: { dirty: false, busy: false }, bubbles: true, composed: true }));
    await card.updateComplete;
    await navigate(element, "templates");
    expect(window.location.pathname).toBe("/velair/templates/templates");
  });

  it("retains return settings when child dirty events trigger rejected tab navigation", async () => {
    const element = await panel(backend(), "/velair/planned-return");
    const card = activeCard(element);
    const controls = card.shadowRoot!.querySelector("velair-planned-return")!;
    controls.dispatchEvent(new CustomEvent("velair-dirty-changed", { detail: { dirty: true }, bubbles: true, composed: true }));
    await card.updateComplete; await element.updateComplete;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await navigate(element, "preconditioning");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(activeCard(element)).toBe(card);
    expect(card.shadowRoot!.querySelector("velair-planned-return")).toBe(controls);
    expect(window.location.pathname).toBe("/velair/planned-return");
    confirm.mockReturnValue(true);
    await navigate(element, "preconditioning");
    expect(window.location.pathname).toBe("/velair/preconditioning");
  });
  it("blocks tab navigation while the return component reports a backend operation", async () => {
    const element = await panel(backend(), "/velair/planned-return");
    const card = activeCard(element);
    const controls = card.shadowRoot!.querySelector("velair-planned-return")!;
    controls.dispatchEvent(new CustomEvent("planned-return-busy", { detail: true, bubbles: true, composed: true }));
    await navigate(element, "preconditioning");
    expect(activeCard(element)).toBe(card);
    expect(window.location.pathname).toBe("/velair/planned-return");
    controls.dispatchEvent(new CustomEvent("planned-return-busy", { detail: false, bubbles: true, composed: true }));
    await navigate(element, "preconditioning");
    expect(window.location.pathname).toBe("/velair/preconditioning");
  });
  it("shares one load and stream across top tabs and renders cached data on the new editor", async () => {
    const mock = backend(); const element = await panel(mock); const first = activeCard(element);
    for (const view of ["schedules", "modes", "templates", "room-groups", "supply-control", "sensors", "comfort", "preconditioning", "planned-return", "settings", "overview"]) {
      await navigate(element, view);
      expect(internals(activeCard(element))._data?.configuration_revision).toBe(1);
      expect(activeCard(element).shadowRoot!.querySelector(".initial-loading")).toBeNull();
    }
    expect(activeCard(element)).not.toBe(first);
    expect(mock.send.mock.calls.filter(([message]) => message.type === "velair/get_schedule")).toHaveLength(1);
    expect(mock.subscribe.mock.calls.filter(([, message]) => message.type === "velair/subscribe_updates")).toHaveLength(1);
    expect(mock.unsubscribe).not.toHaveBeenCalled(); element.remove(); await flush(); expect(mock.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("keeps the editor mounted and publishes pin changes only after confirmation", async () => {
    const mock = backend();
    const preferences: PanelNavigationPreferences = {
      pinned_views: [],
      groups: {
        schedules: { mode: "first", default_subsection: "default" },
        templates: { mode: "none", default_subsection: "templates" },
      },
      introduction: "ineligible",
      show_intro: false,
    };
    let settle!: (result?: PanelNavigationPreferences) => void;
    mock.hass.connection.sendMessagePromise = async <T>(message: Record<string, unknown>) => {
      if (message.type === "velair/get_panel_navigation") return preferences as T;
      if (message.type === "velair/update_panel_navigation") {
        return new Promise<T>((resolve, reject) => {
          settle = (result) => result ? resolve(result as T) : reject(new Error("Disk unavailable"));
        });
      }
      return await mock.send({ type: String(message.type) }) as unknown as T;
    };
    const element = await panel(mock, "/velair/schedules/profiles");
    const card = activeCard(element);
    const more = element.shadowRoot!.querySelector<HTMLAnchorElement>(".navigation-edit-menu")!;
    more.click();
    await element.updateComplete; await flush();
    const catalog = element.shadowRoot!.querySelector("velair-navigation-catalog")!;
    const comfort = catalog.shadowRoot!.querySelector<HTMLButtonElement>('[data-pin-view="comfort"]')!;
    const comfortTab = () => element.shadowRoot!.querySelector('ha-tab-group-tab[panel="comfort"]');
    comfort.click();
    await flush();
    expect(comfort.disabled).toBe(true);
    expect(comfortTab()).toBeNull();
    settle();
    await flush();
    expect(comfort.getAttribute("aria-pressed")).toBe("false");
    expect(catalog.shadowRoot!.querySelector('[role="status"]')?.textContent).toContain("Could not save your navigation preference.");
    comfort.click();
    settle({ ...preferences, pinned_views: ["comfort"] });
    await flush();
    expect(comfortTab()).not.toBeNull();
    expect(activeCard(element)).toBe(card);
    expect(window.location.pathname).toBe("/velair/more");
    more.click();
    await element.updateComplete;
    expect(activeCard(element)).toBe(card);
    expect(card.parentElement?.hidden).toBe(true);
    catalog.shadowRoot!.querySelector<HTMLButtonElement>('[data-destination="schedules/profiles"]')!.click();
    await element.updateComplete;
    expect(window.location.pathname).toBe("/velair/schedules/profiles");
    expect(activeCard(element)).toBe(card);
    expect(card.parentElement?.hidden).toBe(false);
  });

  it.each([true, false])("claims the pin hint only once for a mobile catalog visit: %s", async (mobile) => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: mobile && query === "(max-width: 600px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), })));
    const mock = backend();
    const initial: PanelNavigationPreferences = {
      pinned_views: [], groups: {
        schedules: { mode: "first", default_subsection: "default" },
        templates: { mode: "none", default_subsection: "templates" },
      }, introduction: "ineligible", show_intro: false, pin_hint_seen: false,
    };
    let confirmed = initial;
    const offer = vi.fn(() => {
      confirmed = { ...initial, pin_hint_seen: true };
      return { ...confirmed, show_pin_hint: true };
    });
    mock.hass.connection.sendMessagePromise = async <T>(message: Record<string, unknown>) => {
      if (message.type === "velair/get_panel_navigation") return confirmed as T;
      if (message.operation === "offer_pin_hint") return offer() as T;
      return await mock.send({ type: String(message.type) }) as unknown as T;
    };
    const element = await panel(mock, "/velair/more");
    const catalog = () => element.shadowRoot!.querySelector<HTMLElement & { showPinHint: boolean }>("velair-navigation-catalog");
    expect(offer).toHaveBeenCalledTimes(mobile ? 1 : 0);
    expect(catalog()?.showPinHint).toBe(mobile);
    await navigate(element, "overview");
    element.shadowRoot!.querySelector<HTMLAnchorElement>(".navigation-edit-menu")!.click();
    await element.updateComplete; await flush();
    expect(offer).toHaveBeenCalledTimes(mobile ? 1 : 0);
    expect(catalog()?.showPinHint).toBe(false);
  });

  it("keeps the catalog usable when a mobile hint offer fails and retries on a later visit", async () => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query === "(max-width: 600px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), })));
    const mock = backend();
    const preferences: PanelNavigationPreferences = {
      pinned_views: [], groups: {
        schedules: { mode: "first", default_subsection: "default" },
        templates: { mode: "none", default_subsection: "templates" },
      }, introduction: "ineligible", show_intro: false, pin_hint_seen: false,
    };
    const offer = vi.fn(async () => ({ ...preferences, pin_hint_seen: true, show_pin_hint: true }))
      .mockRejectedValueOnce(new Error("Disk unavailable"));
    mock.hass.connection.sendMessagePromise = async <T>(message: Record<string, unknown>) => {
      if (message.type === "velair/get_panel_navigation") return preferences as T;
      if (message.operation === "offer_pin_hint") return await offer() as T;
      return await mock.send({ type: String(message.type) }) as unknown as T;
    };
    const element = await panel(mock, "/velair/more");
    const catalog = () => element.shadowRoot!.querySelector<HTMLElement & { showPinHint: boolean }>("velair-navigation-catalog");
    expect(offer).toHaveBeenCalledTimes(1);
    expect(catalog()?.shadowRoot!.querySelector(".notice")).toBeNull();
    expect(catalog()?.shadowRoot!.querySelector<HTMLButtonElement>('[data-pin-view="comfort"]')?.disabled).toBe(false);
    await navigate(element, "overview");
    element.shadowRoot!.querySelector<HTMLAnchorElement>(".navigation-edit-menu")!.click();
    await element.updateComplete; await flush();
    expect(offer).toHaveBeenCalledTimes(2);
    expect(catalog()?.showPinHint).toBe(true);
  });

  it("mounts room groups in its own tab and leaves Settings free of the group editor", async () => {
    const element = await panel(backend(), "/velair/room-groups");
    expect(element.shadowRoot!.querySelector('ha-tab-group-tab[panel="room-groups"]')?.textContent).toContain("Room groups");
    expect(activeCard(element).shadowRoot!.querySelector("velair-room-groups-settings")).not.toBeNull();
    await navigate(element, "settings");
    expect(activeCard(element).shadowRoot!.querySelector("velair-room-groups-settings")).toBeNull();
    expect(activeCard(element).shadowRoot!.querySelector(".settings-zone-order")).not.toBeNull();
  });

  it("keeps the room group editor during busy or rejected dirty navigation", async () => {
    const element = await panel(backend(), "/velair/room-groups");
    const card = activeCard(element);
    const editor = card.shadowRoot!.querySelector("velair-room-groups-settings")!;
    const notify = (busy: boolean) => editor.dispatchEvent(new CustomEvent("room-groups-state-changed", {
      bubbles: true, composed: true, detail: { dirty: true, busy },
    }));
    notify(true); await card.updateComplete; await element.updateComplete;
    await navigate(element, "settings");
    expect(activeCard(element)).toBe(card);
    expect(window.location.pathname).toBe("/velair/room-groups");
    notify(false); await card.updateComplete; await element.updateComplete;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await navigate(element, "settings");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(card.shadowRoot!.querySelector("velair-room-groups-settings")).toBe(editor);
    confirm.mockReturnValue(true); await navigate(element, "settings");
    expect(window.location.pathname).toBe("/velair/settings");
  });
  it("retains subsection editor and preserves dirty drafts during push and cancelled navigation", async () => {
    const mock = backend(); const element = await panel(mock, "/velair/schedules/default"); const card = activeCard(element);
    const draft = [{ id: "local draft" }]; internals(card)._draftBlocks = draft; internals(card)._dirty = true;
    mock.push(schedule(2)); await card.updateComplete;
    expect(internals(card)._draftBlocks).toBe(draft);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await navigate(element, "settings"); expect(activeCard(element)).toBe(card);
    expect(window.location.pathname).toBe("/velair/schedules/default"); expect(internals(card)._draftBlocks).toBe(draft);
    confirm.mockReturnValue(true); await navigate(element, "schedules", "profiles"); expect(activeCard(element)).toBe(card);
  });
  it("keeps diagnostics overlays local and forceDraft confined to the originating editor", async () => {
    const mock = backend(); const element = await panel(mock, "/velair/schedules/default"); const oldCard = activeCard(element);
    const diagnostics = { generated_at: "local" } as DiagnosticsSnapshot;
    internals(oldCard)._applyDiagnosticsSnapshot(diagnostics);
    await navigate(element, "templates"); const card = activeCard(element);
    expect(internals(card)._data?.diagnostics).toBeUndefined();
    const draft = [{ id: "keep" }]; internals(card)._draftBlocks = draft; internals(card)._dirty = true;
    internals(oldCard)._applyScheduleData(schedule(3), { forceDraft: true }); await card.updateComplete;
    expect(internals(card)._data?.configuration_revision).toBe(3); expect(internals(card)._draftBlocks).toBe(draft);
  });
  it("publishes a nested save completing after its editor unmounts", async () => {
    const mock = backend(); const element = await panel(mock); const oldCard = activeCard(element);
    let resolve!: (data: ScheduleResponse) => void;
    mock.send.mockImplementationOnce(() => new Promise((yes) => { resolve = yes; }));
    const pending = oldCard.hass!.connection.sendMessagePromise({ type: "velair/set_profile" });
    await navigate(element, "settings"); const card = activeCard(element);
    resolve(schedule(4)); await pending; await card.updateComplete;
    expect(internals(card)._data?.configuration_revision).toBe(4);
  });
  it("preserves local save errors through normal runtime pushes", async () => {
    const mock = backend(); const element = await panel(mock); const card = activeCard(element);
    internals(card)._error = "save conflict"; mock.push(schedule(2)); await card.updateComplete;
    expect(internals(card)._error).toBe("save conflict");
  });
  it("clears a session-owned load error when a deliberate refresh succeeds", async () => {
    const mock = backend(); mock.send.mockRejectedValueOnce(new Error("load unavailable"));
    mock.subscribe.mockImplementationOnce(async () => mock.unsubscribe);
    const element = await panel(mock); const card = activeCard(element);
    expect(internals(card)._error).toBe("load unavailable");
    await (card as unknown as { _loadSchedule(): Promise<void> })._loadSchedule(); await card.updateComplete;
    expect(internals(card)._error).toBeUndefined(); expect(internals(card)._data?.configuration_revision).toBe(1);
  });
  it("replaces diagnostics subscription along with the panel connection and rejects old diagnostics", async () => {
    const first = backend(); const second = backend();
    let oldCallback!: (message: { loaded: boolean; diagnostics?: DiagnosticsSnapshot }) => void;
    first.hass.connection.subscribeMessage = vi.fn(async (callback, message) => {
      if (message.type === "velair/subscribe_diagnostics") {
        oldCallback = callback as typeof oldCallback;
        oldCallback({ loaded: true, diagnostics: diagnostics("old") });
      }
      return first.unsubscribe;
    });
    second.hass.connection.subscribeMessage = vi.fn(async (callback, message) => {
      if (message.type === "velair/subscribe_diagnostics") {
        (callback as (message: DiagnosticsMessage) => void)({ loaded: true, diagnostics: diagnostics("new") });
      }
      return second.unsubscribe;
    });
    const element = await panel(first, "/velair/diagnostics"); const card = activeCard(element); await flush();
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("old");
    element.hass = second.hass; await element.updateComplete; await card.updateComplete; await flush();
    oldCallback({ loaded: true, diagnostics: diagnostics("late-old") }); await card.updateComplete;
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("new");
    expect(first.unsubscribe).toHaveBeenCalledTimes(2);
    expect(vi.mocked(second.hass.connection.subscribeMessage).mock.calls.filter(([, message]) => message.type === "velair/subscribe_diagnostics")).toHaveLength(1);
  });
  it("does not let an old pending diagnostics subscription clear the new connection's busy flag", async () => {
    const first = backend(); const second = backend();
    let finishOld!: (unsubscribe: () => void) => void; let finishNew!: (unsubscribe: () => void) => void;
    const oldDiagnostics = new Promise<() => void>((resolve) => { finishOld = resolve; });
    const newDiagnostics = new Promise<() => void>((resolve) => { finishNew = resolve; });
    first.hass.connection.subscribeMessage = vi.fn(async (_callback, message) => message.type === "velair/subscribe_diagnostics" ? oldDiagnostics : first.unsubscribe);
    second.hass.connection.subscribeMessage = vi.fn(async (_callback, message) => message.type === "velair/subscribe_diagnostics" ? newDiagnostics : second.unsubscribe);
    const element = await panel(first, "/velair/diagnostics"); const card = activeCard(element);
    element.hass = second.hass; await element.updateComplete; await card.updateComplete; await flush();
    finishOld(first.unsubscribe); await flush();
    expect(vi.mocked(second.hass.connection.subscribeMessage).mock.calls.filter(([, message]) => message.type === "velair/subscribe_diagnostics")).toHaveLength(1);
    expect((card as unknown as { _subscribingDiagnostics: boolean })._subscribingDiagnostics).toBe(true);
    finishNew(second.unsubscribe); await flush(); await card.updateComplete;
    expect(vi.mocked(second.hass.connection.subscribeMessage).mock.calls.filter(([, message]) => message.type === "velair/subscribe_diagnostics")).toHaveLength(1);
  });
  it.each([true, false])("uses only the diagnostics stream before setup completes (initial loaded: %s)", async (initialLoaded) => {
    const mock = backend();
    let callback!: (message: DiagnosticsMessage) => void;
    let finish!: (unsubscribe: () => void) => void;
    const subscribed = new Promise<() => void>((resolve) => { finish = resolve; });
    const unsubscribe = vi.fn();
    mock.hass.connection.subscribeMessage = vi.fn(async (handler, message) => {
      if (message.type !== "velair/subscribe_diagnostics") return mock.unsubscribe;
      callback = handler as typeof callback;
      callback({ loaded: initialLoaded, diagnostics: initialLoaded ? diagnostics("initial") : undefined });
      return subscribed;
    });
    const element = await panel(mock, "/velair/diagnostics"); const card = activeCard(element);
    expect(internals(card)._data?.diagnostics?.generated_at).toBe(initialLoaded ? "initial" : undefined);
    expect((card as unknown as { _subscribingDiagnostics: boolean })._subscribingDiagnostics).toBe(true);
    callback({ loaded: true, diagnostics: diagnostics("live") }); await card.updateComplete;
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("live");
    finish(unsubscribe); await flush();
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("live");
    expect(mock.send.mock.calls).not.toContainEqual([{ type: "velair/get_diagnostics" }]);
    expect(vi.mocked(mock.hass.connection.subscribeMessage).mock.calls.filter(([, message]) => message.type === "velair/subscribe_diagnostics")).toHaveLength(1);
    callback({ loaded: false }); await card.updateComplete;
    expect(internals(card)._data?.diagnostics).toBeUndefined();
    callback({ loaded: true, diagnostics: diagnostics("recovered") }); await card.updateComplete;
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("recovered");
    expect(mock.send.mock.calls).not.toContainEqual([{ type: "velair/get_diagnostics" }]);
    element.remove(); await flush(); expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("can retry a rejected diagnostics subscription without a separate snapshot request", async () => {
    const mock = backend(); let attempts = 0;
    mock.hass.connection.subscribeMessage = vi.fn(async (callback, message) => {
      if (message.type === "velair/subscribe_diagnostics") {
        if (++attempts === 1) throw new Error("stream unavailable");
        (callback as (message: DiagnosticsMessage) => void)({ loaded: true, diagnostics: diagnostics("retried") });
      }
      return mock.unsubscribe;
    });
    const element = await panel(mock, "/velair/diagnostics"); const card = activeCard(element);
    expect(internals(card)._error).toBeTruthy();
    expect((card as unknown as { _subscribingDiagnostics: boolean })._subscribingDiagnostics).toBe(false);
    await (card as unknown as { _syncDiagnosticsSubscription(): Promise<void> })._syncDiagnosticsSubscription();
    await card.updateComplete;
    expect(attempts).toBe(2);
    expect(internals(card)._data?.diagnostics?.generated_at).toBe("retried");
    expect(mock.send.mock.calls).not.toContainEqual([{ type: "velair/get_diagnostics" }]);
  });
  it.each(["navigation", "disconnect"])("ignores late diagnostics and cleans a pending stream after %s", async (action) => {
    const mock = backend();
    let callback!: (message: DiagnosticsMessage) => void;
    let finish!: (unsubscribe: () => void) => void;
    const subscribed = new Promise<() => void>((resolve) => { finish = resolve; });
    const unsubscribe = vi.fn();
    mock.hass.connection.subscribeMessage = vi.fn(async (handler, message) => {
      if (message.type !== "velair/subscribe_diagnostics") return mock.unsubscribe;
      callback = handler as typeof callback;
      return subscribed;
    });
    const element = await panel(mock, "/velair/diagnostics"); const card = activeCard(element);
    if (action === "navigation") await navigate(element, "settings");
    else { element.remove(); await flush(); }
    const apply = vi.spyOn(card, "_applyDiagnosticsSnapshot");
    callback({ loaded: true, diagnostics: diagnostics("late") });
    finish(unsubscribe); await flush();
    expect(apply).not.toHaveBeenCalled();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(mock.send.mock.calls).not.toContainEqual([{ type: "velair/get_diagnostics" }]);
  });
  it("leaves independently mounted Lovelace cards with their own load and subscription", async () => {
    const mock = backend(); const element = await panel(mock);
    const card = document.createElement("session-test-card") as VelairCard; card.hass = mock.hass; document.body.append(card);
    await card.updateComplete; await flush();
    expect(mock.send.mock.calls.filter(([message]) => message.type === "velair/get_schedule")).toHaveLength(2);
    expect(mock.subscribe.mock.calls.filter(([, message]) => message.type === "velair/subscribe_updates")).toHaveLength(2);
    element.remove(); await flush(); expect(mock.unsubscribe).toHaveBeenCalledTimes(1);
    mock.push(schedule(5)); await card.updateComplete; expect(internals(card)._data?.configuration_revision).toBe(5);
    card.remove(); await flush(); expect(mock.unsubscribe).toHaveBeenCalledTimes(2);
  });
});
