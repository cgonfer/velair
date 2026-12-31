// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/velair/views/navigation-introduction";
import type {
  VelairNavigationIntroduction,
  NavigationIntroductionOutcome,
} from "../../src/velair/views/navigation-introduction";

const nativeShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const nativeClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

const tabs = (root: ShadowRoot) => [...root.querySelectorAll(".scene ha-tab-group-tab")].map(tab => tab.getAttribute("panel"));
const exampleCatalog = (root: ShadowRoot) => root.querySelector(".scene velair-navigation-catalog")!.shadowRoot!;

const mount = async (reducedMotion = false, language: "en" | "es" = "en") => {
  vi.stubGlobal("matchMedia", () => ({
    matches: reducedMotion,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const element = document.createElement("velair-navigation-introduction") as VelairNavigationIntroduction;
  element.language = language;
  const outcomes: NavigationIntroductionOutcome[] = [];
  element.addEventListener("velair-navigation-introduction-dismissed", event => {
    outcomes.push((event as CustomEvent<NavigationIntroductionOutcome>).detail);
  });
  document.body.append(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  const dialog = root.querySelector<HTMLDialogElement>("dialog")!;
  return {
    dialog,
    outcomes,
    root,
    click: async (selector: string) => {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      await element.updateComplete;
    },
  };
};

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) {
    this.open = true;
  } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function (this: HTMLDialogElement) {
    this.open = false;
  } });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (nativeShowModal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", nativeShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (nativeClose) Object.defineProperty(HTMLDialogElement.prototype, "close", nativeClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

describe("navigation introduction", () => {
  it("defers the introduction when the browser cannot open its dialog", async () => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { value: undefined, configurable: true });
    const { dialog, outcomes } = await mount();
    expect(dialog.open).toBe(false);
    expect(outcomes).toEqual(["deferred"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses Spanish action and scene labels", async () => {
    const { root } = await mount(false, "es");
    const caption = root.querySelector(".scene-caption");
    expect(root.querySelector(".skip")?.textContent?.trim()).toBe("Saltar");
    expect(root.querySelector(".player-controls")?.textContent?.trim()).not.toContain("Animación");
    expect(caption?.textContent).toBe("Antes");
    await vi.advanceTimersByTimeAsync(2400);
    expect(caption?.textContent).toBe("Ahora");
  });

  it("reports completion only on the final review action", async () => {
    const { click, dialog, outcomes, root } = await mount();
    expect(dialog.open).toBe(true);
    await click(".next");
    await click(".next");
    expect(root.querySelector(".progress")?.textContent?.trim()).toBe("3 of 3");
    expect(outcomes).toEqual([]);
    await click(".next");
    expect(dialog.open).toBe(false);
    expect(outcomes).toEqual(["completed"]);
  });

  it("suppresses the notice only when Skip is used with the opt-out checked", async () => {
    const { click, outcomes, root } = await mount();
    root.querySelector<HTMLInputElement>("input")!.checked = true;
    await click(".skip");
    expect(outcomes).toEqual(["suppressed"]);
  });

  it.each(["close", "skip", "cancel", "backdrop"])("defers the notice when dismissed through %s", async method => {
    const { click, dialog, outcomes, root } = await mount();
    if (method !== "skip") root.querySelector<HTMLInputElement>("input")!.checked = true;
    if (method === "cancel") dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    else if (method === "backdrop") {
      vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(new DOMRect(30, 30, 300, 240));
      for (const type of ["pointerdown", "click"]) {
        dialog.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 40, clientY: 40 }));
      }
      expect(outcomes).toEqual([]);
      for (const type of ["pointerdown", "click"]) {
        dialog.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 5, clientY: 5 }));
      }
    } else await click(`.${method}`);
    expect(dialog.open).toBe(false);
    expect(outcomes).toEqual(["deferred"]);
  });

  it("shows the outcomes of each animated scene with reduced motion", async () => {
    const { click, root } = await mount(true);
    expect(root.querySelectorAll(".scene ha-tab-group")).toHaveLength(2);
    expect([...root.querySelectorAll(".scene-player .scene-caption")].map(caption => caption.textContent)).toEqual(["Before", "Now"]);
    expect(root.querySelector(".player-controls")).toBeNull();
    expect(root.querySelector(".animation-toggle")).toBeNull();
    await click(".next");
    expect(root.querySelector(".scene-toolbar .navigation-more")?.textContent?.trim()).toBe("More");
    expect(root.querySelector(".scene-toolbar .navigation-more")?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(tabs(root)).toContain("comfort");
    expect(exampleCatalog(root).querySelector('[data-pin-view="comfort"]')?.getAttribute("aria-pressed")).toBe("true");
    await click(".next");
    expect(root.querySelector(".schedule-source-option.active strong")?.textContent).toBe("Climate presets");
    expect(exampleCatalog(root).querySelector<HTMLSelectElement>('[data-default-section="templates"]')?.value).toBe("presets");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("repeats all three scenes with the real controls and cancels timers when dismissed", async () => {
    const { click, root } = await mount();
    const advance = vi.advanceTimersByTimeAsync;
    const caption = () => root.querySelector(".scene-player .scene-caption");
    const progress = () => root.querySelector(".scene-player .playback-track span");
    const firstCycle = progress();
    expect(root.querySelector(".scene")?.hasAttribute("inert")).toBe(true);
    expect(root.querySelector(".scene + .player-controls .animation-toggle")?.getAttribute("aria-controls")).toBe("navigation-intro-scene");
    expect(caption()?.textContent).toBe("Before");
    expect(tabs(root)).toHaveLength(12);
    await advance(2400);
    expect(tabs(root)).toEqual(["overview", "schedules", "sensors"]);
    expect(caption()?.textContent).toBe("Now");
    expect(caption()?.hasAttribute("data-current")).toBe(true);
    expect(progress()).toBe(firstCycle);
    await advance(2900);
    expect(tabs(root)).toHaveLength(12);
    expect(caption()?.textContent).toBe("Before");
    expect(progress()).not.toBe(firstCycle);
    await click(".next");
    expect(tabs(root)).not.toContain("comfort");
    await advance(2750);
    expect(tabs(root)).toContain("comfort");
    expect(exampleCatalog(root).querySelector('[data-pin-view="comfort"]')?.getAttribute("aria-pressed")).toBe("true");
    await advance(3000);
    expect(tabs(root)).not.toContain("comfort");
    await advance(2750);
    expect(tabs(root)).toContain("comfort");
    await click(".next");
    const presetIsPreferred = () => exampleCatalog(root).querySelector<HTMLSelectElement>('[data-default-section="templates"]')?.value === "presets";
    const presetOpens = () => root.querySelector('.scene ha-tab-group-tab[panel="templates"]')?.hasAttribute("active");
    expect(presetIsPreferred()).toBe(false);
    await advance(1400);
    expect(presetIsPreferred()).toBe(true);
    await advance(1650);
    expect(presetOpens()).toBe(true);
    await advance(3000);
    expect(presetIsPreferred()).toBe(false);
    expect(presetOpens()).toBe(false);
    await click(".step-actions button:first-child");
    expect(tabs(root)).not.toContain("comfort");
    await click(".close");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("holds the current frame while paused and starts a fresh cycle when resumed", async () => {
    const { click, root } = await mount();
    const progress = () => root.querySelector(".playback-track span");
    const firstCycle = progress();
    await vi.advanceTimersByTimeAsync(2400);
    await click(".animation-toggle");
    expect(progress()).toBe(firstCycle);
    expect(progress()?.hasAttribute("data-paused")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(8000);
    expect(tabs(root)).toEqual(["overview", "schedules", "sensors"]);
    await click(".animation-toggle");
    expect(progress()).not.toBe(firstCycle);
    expect(progress()?.hasAttribute("data-paused")).toBe(false);
    expect(tabs(root)).toHaveLength(12);
    await vi.advanceTimersByTimeAsync(2400);
    expect(tabs(root)).toEqual(["overview", "schedules", "sensors"]);
  });

  it("resets the player for the next scene without playing it while paused", async () => {
    const { click, root } = await mount();
    const progress = () => root.querySelector(".playback-track span");
    const firstScene = progress();
    await vi.advanceTimersByTimeAsync(2400);
    await click(".animation-toggle");
    await click(".next");
    expect(progress()).not.toBe(firstScene);
    expect(progress()?.hasAttribute("data-paused")).toBe(true);
    expect(tabs(root)).not.toContain("comfort");
    expect(vi.getTimerCount()).toBe(0);
  });
});
