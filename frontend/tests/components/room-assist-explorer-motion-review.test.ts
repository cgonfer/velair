// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VelairRoomAssistExplorer } from "../../src/velair/components/room-assist-explorer-element";
import { VelairApiClient } from "../../src/velair/api/client";
import { preconditioningSettings } from "../../src/velair/domain/preconditioning";
import { roomAssistPreviewSignature } from "../../src/velair/domain/room-assist-preview";
import type { HomeAssistant, RoomAssistPreviewCursor, RoomAssistPreviewField, RoomAssistPreviewFrame, RoomAssistPreviewResponse } from "../../src/velair/types";

/** Hold the child commit open to exercise user actions during a parent frame update. */
type Playback = {
  _opened: boolean; _playing: boolean; _index: number; _preview: RoomAssistPreviewResponse;
  _playbackGeneration: number; _remaining: number; _deadline: number;
  _reducedMotion: boolean; _timer?: ReturnType<typeof setTimeout>;
  _advance(generation: number): Promise<void>; _play(): Promise<void>;
  _seek(index: number): void; _pause(): void; _cleanup(): void;
  _motionChanged(event: MediaQueryListEvent): void;
};
async function harness() {
  const element = new VelairRoomAssistExplorer();
  document.body.append(element); await element.updateComplete;
  const playback = element as unknown as Playback;
  playback._preview = cursorResponse();
  playback._opened = true; playback._playing = true; playback._playbackGeneration = 1;
  let release!: () => void;
  const childCommit = new Promise<boolean>(resolve => { release = () => resolve(true); });
  const graph = {
    updateComplete: childCommit,
    displayedExampleRoomTemperature: vi.fn(() => undefined),
    pauseExampleMotion: vi.fn(), holdExampleMotion: vi.fn(), resumeExampleMotion: vi.fn(), finishExampleMotion: vi.fn(),
  };
  graph.holdExampleMotion.mockImplementation(() => { graph.pauseExampleMotion(); });
  Object.defineProperty(element, "_graph", { configurable: true, get: () => graph });
  const pending = playback._advance(1);
  await element.updateComplete; await Promise.resolve();
  expect(playback._index).toBe(1);
  return { element, playback, graph, pending, release };
}
beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }); });
afterEach(() => {
  document.body.replaceChildren(); vi.useRealTimers(); vi.restoreAllMocks();
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});

describe("Room Assist playback commit interleavings", () => {
  it("does not resurrect a timer after seeking while the graph commit is pending", async () => {
    const h = await harness(); h.playback._seek(3); h.release(); await h.pending;
    expect(h.playback._index).toBe(3); expect(h.playback._playing).toBe(false);
    expect(h.graph.finishExampleMotion).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000); expect(h.playback._index).toBe(3);
  });
  it("does not resume or schedule a frame after closing during the child commit", async () => {
    const h = await harness(); h.playback._cleanup(); h.release(); await h.pending;
    expect(h.playback._opened).toBe(false); expect(h.playback._playing).toBe(false);
    expect(h.graph.finishExampleMotion).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000); expect(h.playback._index).toBe(1);
  });
  it("holds a pending transition on pause, then resumes only its remaining cached time", async () => {
    const h = await harness(); await vi.advanceTimersByTimeAsync(400);
    h.playback._pause(); expect(h.playback._remaining).toBe(700);
    h.release(); await h.pending;
    expect(h.graph.pauseExampleMotion).toHaveBeenCalledTimes(2); expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000); expect(h.playback._index).toBe(1);
    await h.playback._play(); expect(h.graph.resumeExampleMotion).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(699); expect(h.playback._index).toBe(1);
    await vi.advanceTimersByTimeAsync(1); expect(h.playback._index).toBe(2);
  });
  it("does not restart a deferred transition after reduced motion becomes enabled", async () => {
    const h = await harness(); h.playback._motionChanged({ matches: true } as MediaQueryListEvent);
    h.release(); await h.pending; await h.playback._play();
    expect(h.playback._reducedMotion).toBe(true); expect(h.playback._playing).toBe(false);
    expect(h.graph.finishExampleMotion).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });
  it("does not duplicate advancement when resumed before the previous child commit resolves", async () => {
    const h = await harness(); await vi.advanceTimersByTimeAsync(200); h.playback._pause();
    await h.playback._play(); h.release(); await h.pending;
    expect(vi.getTimerCount()).toBe(1); expect(h.graph.resumeExampleMotion).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(899); expect(h.playback._index).toBe(1);
    await vi.advanceTimersByTimeAsync(1); expect(h.playback._index).toBe(2);
    expect(vi.getTimerCount()).toBe(1);
  });
});

type CursorPlayback = Playback & {
  _field: RoomAssistPreviewField; _signature: string; _positionGeneration: number;
  _cyclePosition?: { index: number; cursor?: RoomAssistPreviewCursor };
  _calculate(cursor?: RoomAssistPreviewCursor): Promise<void>;
  _captureCursor(): RoomAssistPreviewCursor | undefined;
  _chooseField(field: RoomAssistPreviewField): void; _restartExample(): void;
  _visibilityChanged(): void;
  _edit(field: RoomAssistPreviewField, value: number): void;
};
const anchor: RoomAssistPreviewCursor = { room_temperature: 19.08, leg: "outbound" };
function cursorResponse(cursor?: RoomAssistPreviewCursor): RoomAssistPreviewResponse {
  const settings = preconditioningSettings(undefined);
  const frames = [18.7, 19.65, cursor?.room_temperature ?? 20.3, 21].map((room, index): RoomAssistPreviewFrame => ({
    index, stage: "continuity", leg: "outbound", direction: "heat", demand: true, phase: "towards_upper",
    room_temperature: room, climate_temperature: 20, target_temperature: 20, applied_temperature: 21,
    thresholds: { target: 20, start_temperature: 19.7, stop_temperature: 20.3 },
  }));
  const delay = { configured: 20, effective: 20, other_zone_limited: false,
    events: [{ time: 0, type: "reading" as const, reading: 0 }, { time: 20, type: "recalculation" as const }] };
  return {
    configuration_revision: 0,
    context: { entity_id: "", hvac_mode: "heat", available_modes: ["heat", "cool"], temperature_unit: "°C",
      minimum: 5, maximum: 35, step: .5, reference: null, temperature: 20, climate_temperature: 20,
      illustrative_temperature: false, illustrative_climate: false },
    settings: { current: settings, trial: { ...settings } }, frames: { current: frames, trial: frames },
    delay: { current: delay, trial: delay }, ...(cursor ? { cursor: { ...cursor, index: 2 } } : {}),
  };
}
async function cursorHarness() {
  const element = new VelairRoomAssistExplorer(); document.body.append(element); await element.updateComplete;
  const playback = element as unknown as CursorPlayback;
  const hass = { states: {}, config: { unit_system: { temperature: "°C" } } } as HomeAssistant;
  element.hass = hass; playback._signature = roomAssistPreviewSignature(undefined, hass, "");
  playback._preview = cursorResponse(); playback._index = 1; playback._opened = true;
  Object.assign(playback, { _saved: playback._preview.settings.current, _draft: { ...playback._preview.settings.trial } });
  const graph = { updateComplete: Promise.resolve(true), displayedExampleRoomTemperature: vi.fn(() => anchor.room_temperature),
    pauseExampleMotion: vi.fn(), holdExampleMotion: vi.fn(), resumeExampleMotion: vi.fn(), finishExampleMotion: vi.fn() };
  graph.holdExampleMotion.mockImplementation(() => { graph.pauseExampleMotion(); });
  Object.defineProperty(element, "_graph", { configurable: true, get: () => graph });
  Object.defineProperty(element, "_validationError", { configurable: true, value: () => "" });
  await element.updateComplete;
  return { element, playback, graph };
}
describe("Room Assist paused position authority", () => {
  it("holds an explicit intermediate pause without a request or replacing its computed sample", async () => {
    const h = await cursorHarness(), before = JSON.stringify(h.playback._preview);
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist");
    h.playback._playing = true; await h.playback._play();
    expect(request).not.toHaveBeenCalled(); expect(h.graph.holdExampleMotion).toHaveBeenCalled();
    expect(h.playback._playing).toBe(false); expect(h.graph.finishExampleMotion).not.toHaveBeenCalled();
    expect(JSON.stringify(h.playback._preview)).toBe(before); expect(h.playback._captureCursor()).toEqual(anchor);
    expect(h.playback._playing).toBe(false); expect(vi.getTimerCount()).toBe(0);
  });
  it("does not recalculate a pause already at its cached room reading", async () => {
    const h = await cursorHarness(); h.graph.displayedExampleRoomTemperature.mockReturnValue(19.65);
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist");
    h.playback._playing = true; await h.playback._play();
    expect(h.playback._playing).toBe(false); expect(request).not.toHaveBeenCalled();
  });
  it("keeps the same held sample on hide/show without a hidden or visible-return lookup", async () => {
    const h = await cursorHarness(), before = JSON.stringify(h.playback._preview);
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist");
    h.playback._playing = true;
    Object.defineProperty(document, "hidden", { configurable: true, value: true }); h.playback._visibilityChanged();
    expect(request).not.toHaveBeenCalled(); expect(h.playback._playing).toBe(false);
    Object.defineProperty(document, "hidden", { configurable: true, value: false }); h.playback._visibilityChanged();
    h.playback._visibilityChanged(); expect(request).not.toHaveBeenCalled();
    expect(JSON.stringify(h.playback._preview)).toBe(before); expect(h.playback._captureCursor()).toEqual(anchor);
    h.playback._cleanup(); h.graph.displayedExampleRoomTemperature.mockReturnValue(19.25);
    h.playback._visibilityChanged(); expect(request).not.toHaveBeenCalled();
  });
  it("calculates only explicit edits from the held raw cursor and ignores an older edit result", async () => {
    const h = await cursorHarness();
    const pending: Array<{ resolve: (response: RoomAssistPreviewResponse) => void; response: RoomAssistPreviewResponse }> = [];
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist").mockImplementation(input => new Promise(resolve => {
      const response = cursorResponse(input.cursor); response.settings.trial = { ...response.settings.trial, ...input.preconditioning };
      pending.push({ resolve, response });
    }));
    h.playback._playing = true; await h.playback._play();
    expect(request).not.toHaveBeenCalled();
    h.playback._edit("room_sensor_assist_deadband", .8);
    h.graph.displayedExampleRoomTemperature.mockReturnValue(19.65);
    h.playback._edit("room_sensor_assist_deadband", .9);
    expect(request.mock.calls.map(([input]) => input.cursor)).toEqual([anchor, anchor]);
    pending[1].resolve(pending[1].response); await Promise.resolve(); await h.element.updateComplete;
    pending[0].resolve(pending[0].response); await Promise.resolve(); await h.element.updateComplete;
    expect(h.playback._preview.settings.trial.room_sensor_assist_deadband).toBe(.9);
    expect(h.playback._preview.frames.trial[h.playback._index].room_temperature).toBe(19.08);
    expect(h.playback._playing).toBe(false); expect(vi.getTimerCount()).toBe(0);
  });
  it("keeps interpolated geometry when opening another regulation question", async () => {
    const h = await cursorHarness(); h.playback._chooseField("room_sensor_assist_withdrawal_margin");
    expect(h.graph.pauseExampleMotion).toHaveBeenCalledOnce(); expect(h.graph.finishExampleMotion).not.toHaveBeenCalled();
    expect(h.playback._captureCursor()).toEqual(anchor); expect(h.playback._index).toBe(1);
  });
  it("restores the requested anchor after hide/show without reviving playback", async () => {
    const h = await cursorHarness(); let release!: (response: RoomAssistPreviewResponse) => void;
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist")
      .mockImplementation(() => new Promise(resolve => { release = resolve; }));
    h.playback._playing = true;
    const pending = h.playback._calculate(anchor);
    Object.defineProperty(document, "hidden", { configurable: true, value: true }); h.playback._visibilityChanged();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    release(cursorResponse(anchor)); await pending;
    expect(h.playback._index).toBe(2); expect(h.playback._playing).toBe(false); expect(vi.getTimerCount()).toBe(0);
    expect(request).toHaveBeenCalledOnce(); expect(request.mock.calls[0][0].cursor).toEqual(anchor);
  });
  it("updates a saved thermal anchor while delay is open without moving the delay index", async () => {
    const h = await cursorHarness(); let release!: (response: RoomAssistPreviewResponse) => void;
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist")
      .mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const pending = h.playback._calculate(anchor);
    h.playback._chooseField("room_sensor_assist_debounce_seconds");
    release(cursorResponse(anchor)); await pending;
    expect(h.playback._index).toBe(0); expect(h.playback._cyclePosition).toEqual({ index: 2, cursor: anchor, field: "room_sensor_assist_deadband" });
    h.playback._chooseField("room_sensor_assist_deadband");
    expect(h.playback._index).toBe(2); expect(request).toHaveBeenCalledOnce();
  });
  it("clears the prior thermal cycle when example context deliberately restarts in delay view", async () => {
    const h = await cursorHarness();
    h.playback._chooseField("room_sensor_assist_debounce_seconds");
    expect(h.playback._cyclePosition?.cursor).toEqual(anchor);
    const request = vi.spyOn(VelairApiClient.prototype, "previewRoomSensorAssist").mockResolvedValue(cursorResponse());
    h.playback._restartExample(); await Promise.resolve(); await h.element.updateComplete;
    expect(h.playback._cyclePosition).toBeUndefined(); expect(request.mock.calls[0][0]).not.toHaveProperty("cursor");
    h.playback._chooseField("room_sensor_assist_deadband");
    expect(h.playback._index).toBe(0); expect(request).toHaveBeenCalledOnce();
  });
});
