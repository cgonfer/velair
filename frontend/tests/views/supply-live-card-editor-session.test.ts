// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { VelairCardEditor } from "../../src/velair/views/card-editor";
import { isRuntimeScheduleSnapshot } from "../../src/velair/controllers/schedule-runtime-updates";
import { acquireLovelaceScheduleSession } from "../../src/velair/controllers/lovelace-schedule-sessions";
import type { HomeAssistant, ScheduleResponse, ScheduleUpdateMessage } from "../../src/velair/types";

customElements.define("test-live-supply-editor-session", class extends VelairCardEditor {});
afterEach(() => document.body.replaceChildren());

function snapshot(ids = ["living", "office"], revision = 7): ScheduleResponse {
  return { configured_entities: [], zones: {}, configuration_revision: revision,
    settings: { shared_demand_groups: ids.map(id => ({ id, name: `${id} supply` })) } } as unknown as ScheduleResponse;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
function transport(fetch = Promise.resolve(snapshot()), subscription?: Promise<() => void>) {
  let push!: (message: ScheduleUpdateMessage) => void;
  const unsubscribe = vi.fn();
  const connection = {
    sendMessagePromise: vi.fn().mockReturnValue(fetch),
    subscribeMessage: vi.fn((callback: typeof push) => { push = callback; return subscription ?? Promise.resolve(unsubscribe); }),
  };
  return { hass: { language: "en", connection, states: {} } as unknown as HomeAssistant, connection, unsubscribe, push: (message: ScheduleUpdateMessage) => push(message) };
}
async function mount(hass: HomeAssistant) {
  const element = document.createElement("test-live-supply-editor-session") as VelairCardEditor;
  element.setConfig({ view: "supply-live", supply_id: "living", title: "My unsaved title", supply_show_header: false });
  element.hass = hass; document.body.append(element); await element.updateComplete;
  return element as VelairCardEditor & { _scheduleData: ScheduleResponse; _config: Record<string, unknown> };
}
function selector(element: VelairCardEditor): HTMLSelectElement {
  return element.shadowRoot!.querySelector<HTMLSelectElement>(".supply-live-selector")!;
}
function values(element: VelairCardEditor) { return [...selector(element).options].map(option => option.value); }
async function mountLegacy(hass: HomeAssistant) {
  const element = document.createElement("test-live-supply-editor-session") as any;
  element.setConfig({ view: "climate", title: "Keep my draft" }); element.hass = hass;
  document.body.append(element); await element.updateComplete;
  return element;
}

describe("Supply card editor live library lifecycle", () => {
  it("uses real subscription callbacks to refresh library order and preserve native selection and unsaved card configuration", async () => {
    const api = transport(), element = await mount(api.hass);
    await vi.waitFor(() => expect(values(element)).toEqual(["", "living", "office"]));
    expect(api.connection.subscribeMessage).toHaveBeenCalledExactlyOnceWith(expect.any(Function), { type: "velair/subscribe_updates", partial_updates: true });
    for (const id of ["office", "living", "office"]) {
      selector(element).value = id; selector(element).dispatchEvent(new Event("change")); await element.updateComplete;
    }
    const config = { ...element._config };
    api.push({ loaded: true, schedule: snapshot(["office", "living"], 8) });
    await vi.waitFor(() => expect(values(element)).toEqual(["", "office", "living"]));
    expect(selector(element).value).toBe("office"); expect(element._config).toEqual(config);
    const full = element._scheduleData;
    const lease = acquireLovelaceScheduleSession(api.hass, {});
    try {
      api.push({ loaded: true, operation_status: null }); await element.updateComplete;
      expect(isRuntimeScheduleSnapshot(lease.session.state.data!)).toBe(true);
    } finally {
      lease.release();
    }
    expect(element._scheduleData).toBe(full); expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(1);
    api.push({ loaded: true, schedule: snapshot(["living"], 9) });
    await vi.waitFor(() => expect(selector(element).selectedOptions[0].textContent).toContain("office"));
    expect(selector(element).value).toBe("office"); expect(element._config).toEqual(config);
    api.push({ loaded: true, schedule: snapshot(["office", "living"], 10) });
    await vi.waitFor(() => expect(selector(element).selectedOptions[0].textContent).toBe("office supply"));
    expect(element._config).toEqual(config);
  });
  it("ignores an initial fetch that finishes after a newer configuration push", async () => {
    const fetch = deferred<ScheduleResponse>(), api = transport(fetch.promise), element = await mount(api.hass);
    api.push({ loaded: true, schedule: snapshot(["office", "living"], 8) });
    await vi.waitFor(() => expect(values(element)).toEqual(["", "office", "living"]));
    fetch.resolve(snapshot()); await Promise.resolve(); await element.updateComplete;
    expect(values(element)).toEqual(["", "office", "living"]); expect(element._scheduleData.configuration_revision).toBe(8);
  });
  it.each(["disconnect", "view", "connection"] as const)("releases a deferred subscription and ignores old callbacks/fetch after %s changes", async change => {
    const fetch = deferred<ScheduleResponse>(), subscribing = deferred<() => void>();
    const old = transport(fetch.promise, subscribing.promise), element = await mount(old.hass);
    old.push({ loaded: true, schedule: snapshot(["office", "living"], 8) });
    await vi.waitFor(() => expect(element._scheduleData.configuration_revision).toBe(8));
    if (change === "disconnect") element.remove();
    else if (change === "view") element.setConfig({ view: "active-setup", title: "Keep this title" });
    else {
      const fresh = transport(Promise.resolve(snapshot(["fresh"], 9)));
      element.hass = fresh.hass;
    }
    await element.updateComplete;
    const disposed = vi.fn(); subscribing.resolve(disposed);
    await vi.waitFor(() => expect(disposed).toHaveBeenCalledTimes(1));
    old.push({ loaded: true, schedule: snapshot(["stale"], 90) }); fetch.resolve(snapshot(["stale-fetch"], 91));
    await Promise.resolve(); await element.updateComplete;
    expect(element._scheduleData.settings.shared_demand_groups!.map(item => item.id)).toEqual(change === "connection" ? ["fresh"] : ["office", "living"]);
    expect(old.connection.subscribeMessage).toHaveBeenCalledTimes(1);
    if (change === "view") expect(element._config.title).toBe("Keep this title");
  });
  it("shares one fetch/subscription across open supply editors and releases it only after the final editor closes", async () => {
    const api = transport(), first = await mount(api.hass), second = await mount(api.hass);
    await vi.waitFor(() => expect(values(second)).toEqual(["", "living", "office"]));
    expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(1); expect(api.connection.subscribeMessage).toHaveBeenCalledTimes(1);
    first.remove(); await Promise.resolve(); expect(api.unsubscribe).not.toHaveBeenCalled();
    second.remove(); await vi.waitFor(() => expect(api.unsubscribe).toHaveBeenCalledTimes(1));
  });
  it("loads cached configuration marked as runtime-only on first acquisition and when returning to the supply view", async () => {
    const api = transport(), owner = {}, lease = acquireLovelaceScheduleSession(api.hass, owner);
    try {
      await vi.waitFor(() => expect(lease.session.state.data?.configuration_revision).toBe(7));
      api.push({ loaded: true, operation_status: null });
      expect(isRuntimeScheduleSnapshot(lease.session.state.data!)).toBe(true);
      const element = await mount(api.hass);
      await vi.waitFor(() => expect(values(element)).toEqual(["", "living", "office"]));
      element.setConfig({ view: "active-setup", title: "Keep my edited title" }); await element.updateComplete;
      api.push({ loaded: true, schedule: snapshot(["office", "living"], 8) }); api.push({ loaded: true, operation_status: null });
      expect(isRuntimeScheduleSnapshot(lease.session.state.data!)).toBe(true);
      element.setConfig({ view: "supply-live", supply_id: "office", title: "Keep my edited title", supply_show_header: false });
      await vi.waitFor(() => expect(values(element)).toEqual(["", "office", "living"]));
      expect(selector(element).value).toBe("office"); expect(element._config.title).toBe("Keep my edited title");
      expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(1); expect(api.connection.subscribeMessage).toHaveBeenCalledTimes(1);
      element.remove();
    } finally { lease.release(); }
  });
});

describe("Legacy card editor fetch lifecycle", () => {
  it.each(["resolve", "reject"] as const)("starts a new connection fetch and ignores old %s without clearing the new loading state", async completion => {
    const oldFetch = deferred<ScheduleResponse>(), freshFetch = deferred<ScheduleResponse>();
    const old = transport(oldFetch.promise), fresh = transport(freshFetch.promise), element = await mountLegacy(old.hass);
    expect(old.connection.sendMessagePromise).toHaveBeenCalledTimes(1); expect(element._loading).toBe(true);
    element.hass = fresh.hass; await element.updateComplete;
    expect(fresh.connection.sendMessagePromise).toHaveBeenCalledTimes(1); expect(element._loading).toBe(true);
    if (completion === "resolve") oldFetch.resolve(snapshot(["stale"], 90)); else oldFetch.reject(new Error("Stale connection failure"));
    await Promise.resolve(); await element.updateComplete;
    expect(element._loading).toBe(true); expect(element._error).toBeUndefined(); expect(element._scheduleData).toBeUndefined();
    freshFetch.resolve(snapshot(["fresh"], 9)); await vi.waitFor(() => expect(element._loaded).toBe(true));
    expect(element._loading).toBe(false); expect(element._scheduleData.configuration_revision).toBe(9); expect(element._config.title).toBe("Keep my draft");
  });
  it("invalidates a pending fetch through hass removal and an inactive view, then starts the current fetch when data is needed", async () => {
    const oldFetch = deferred<ScheduleResponse>(), freshFetch = deferred<ScheduleResponse>();
    const old = transport(oldFetch.promise), fresh = transport(freshFetch.promise), element = await mountLegacy(old.hass);
    element.hass = undefined; await element.updateComplete;
    expect(element._loading).toBe(false); expect(element._loaded).toBe(false);
    element.setConfig({ view: "active-setup", title: "Keep my draft" }); element.hass = fresh.hass; await element.updateComplete;
    expect(fresh.connection.sendMessagePromise).not.toHaveBeenCalled(); expect(element._scheduleData).toBeUndefined();
    element.setConfig({ view: "climate", title: "Keep my draft" }); await element.updateComplete;
    expect(fresh.connection.sendMessagePromise).toHaveBeenCalledTimes(1);
    oldFetch.reject(new Error("Old failure")); await Promise.resolve(); await element.updateComplete;
    expect(element._loading).toBe(true); expect(element._error).toBeUndefined();
    freshFetch.resolve(snapshot(["fresh"], 9)); await vi.waitFor(() => expect(element._loaded).toBe(true));
    expect(element._scheduleData.configuration_revision).toBe(9);
  });
  it.each(["pending", "error"] as const)("retries a canceled or failed legacy fetch on reconnect with the same element/hass after %s", async phase => {
    const first = deferred<ScheduleResponse>(), second = deferred<ScheduleResponse>(), api = transport(first.promise);
    api.connection.sendMessagePromise.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const element = await mountLegacy(api.hass);
    if (phase === "error") { first.reject(new Error("Connection failed")); await vi.waitFor(() => expect(element._error).toBe("Connection failed")); }
    element.remove(); document.body.append(element); await element.updateComplete;
    expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(2); expect(element._loading).toBe(true);
    if (phase === "pending") { first.resolve(snapshot(["stale"], 90)); await Promise.resolve(); await element.updateComplete; }
    expect(element._loading).toBe(true); expect(element._scheduleData).toBeUndefined();
    second.resolve(snapshot(["current"], 9)); await vi.waitFor(() => expect(element._loaded).toBe(true));
    expect(element._loading).toBe(false); expect(element._scheduleData.configuration_revision).toBe(9);
    await element.updateComplete; expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(2);
  });
  it("cancels a pending legacy fetch on view change and restarts when a resource view returns", async () => {
    const first = deferred<ScheduleResponse>(), second = deferred<ScheduleResponse>(), api = transport(first.promise);
    api.connection.sendMessagePromise.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const element = await mountLegacy(api.hass);
    element.setConfig({ view: "active-setup" }); await element.updateComplete; expect(element._loading).toBe(false);
    first.reject(new Error("Old view failure")); await Promise.resolve(); await element.updateComplete; expect(element._error).toBeUndefined();
    element.setConfig({ view: "climate" }); await element.updateComplete;
    expect(api.connection.sendMessagePromise).toHaveBeenCalledTimes(2); expect(element._loading).toBe(true);
    second.resolve(snapshot(["current"], 9)); await vi.waitFor(() => expect(element._loaded).toBe(true));
  });
  it("clears cached connection data even when the current view does not need a library", async () => {
    const old = transport(), fresh = transport(Promise.resolve(snapshot(["fresh"], 9))), element = await mountLegacy(old.hass);
    await vi.waitFor(() => expect(element._loaded).toBe(true));
    element.setConfig({ view: "active-setup" }); await element.updateComplete;
    element.hass = fresh.hass; await element.updateComplete;
    expect(element._loaded).toBe(false); expect(element._scheduleData).toBeUndefined(); expect(fresh.connection.sendMessagePromise).not.toHaveBeenCalled();
    element.setConfig({ view: "climate" }); await element.updateComplete;
    await vi.waitFor(() => expect(element._scheduleData?.configuration_revision).toBe(9));
    expect(fresh.connection.sendMessagePromise).toHaveBeenCalledTimes(1);
  });
});
