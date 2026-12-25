// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { EverydayThermostatScroll } from "../../src/velair/controllers/everyday-thermostat-scroll";

function fixture(direction: 1 | -1 = 1) {
  const nav = document.createElement("nav");
  nav.innerHTML = `
    <button class="thermostat-previous"></button>
    <div class="thermostat-tabs"><div class="thermostat-names">
      <button data-thermostat="first">First</button>
      <button data-thermostat="second">Second</button>
      <button data-thermostat="third">Third</button>
    </div></div>
    <button class="thermostat-next"></button>`;
  const rail = nav.querySelector<HTMLElement>(".thermostat-tabs")!;
  const previous = nav.querySelector<HTMLButtonElement>(".thermostat-previous")!;
  const next = nav.querySelector<HTMLButtonElement>(".thermostat-next")!;
  let width = 145;
  let scroll = 0;
  const didSelect = vi.fn();
  const controller = new EverydayThermostatScroll(didSelect);
  const scrollBy = vi.fn(({ left = 0 }: ScrollToOptions) => { scroll += left; });
  Object.defineProperty(nav, "clientWidth", { get: () => width });
  Object.defineProperties(rail, {
    clientWidth: { get: () => nav.hasAttribute("data-overflow") ? 100 : width },
    scrollWidth: { get: () => Math.max(nav.hasAttribute("data-show-activity") ? 249 : 204, width) },
    scrollBy: { value: scrollBy },
  });
  rail.getBoundingClientRect = () => new DOMRect(0, 0, rail.clientWidth, 40);
  rail.querySelectorAll("button").forEach((button, index) => {
    button.getBoundingClientRect = () => new DOMRect(20 + direction * index * 72 - scroll, 0, 60, 40);
  });
  return { nav, rail, previous, next, controller, didSelect, scrollBy,
    setWidth: (value: number) => { width = value; } };
}

describe("Everyday scrollable thermostat selector", () => {
  it.each([1, -1] as const)("centers the selected thermostat and advances in list order in direction %s", direction => {
    const { nav, previous, next, controller, didSelect, scrollBy } = fixture(direction);
    controller.update(nav, "second");
    expect(nav.hasAttribute("data-overflow")).toBe(true);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 72 * direction, behavior: "instant" });
    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(false);
    controller.advance(1);
    expect(didSelect).toHaveBeenCalledExactlyOnceWith("third");
    controller.update(nav, "third");
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 72 * direction, behavior: "instant" });
    controller.settle();
    expect(didSelect).toHaveBeenCalledExactlyOnceWith("third");
    expect(next.disabled).toBe(true);
    controller.disconnect();
  });

  it.each([1, -1] as const)("moves just the name row on committed changes and ignores its scroll events in direction %s", direction => {
    const { nav, rail, controller, didSelect, scrollBy } = fixture(direction);
    const names = rail.querySelector<HTMLElement>(".thermostat-names")!;
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    Object.defineProperty(names, "animate", { value: animate });
    controller.update(nav, "second");
    expect(animate).not.toHaveBeenCalled();
    controller.update(nav, "third", true);
    expect(animate).toHaveBeenCalledWith(
      [{ transform: `translateX(${72 * direction}px)` }, { transform: "translateX(0px)" }],
      { duration: 180, easing: "cubic-bezier(.2,.7,.25,1)" },
    );
    controller.update(nav, "third");
    controller.settle();
    expect(didSelect).not.toHaveBeenCalled();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(scrollBy).toHaveBeenCalledTimes(2);
    controller.update(nav, "second", true);
    expect(cancel).toHaveBeenCalledTimes(1);
    controller.disconnect();
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it("snaps to the closest thermostat and publishes its selection only when centered", () => {
    const { nav, rail, previous, controller, didSelect, scrollBy } = fixture();
    controller.update(nav, "first");
    rail.scrollBy({ left: 53 });
    rail.classList.add("horizontal-dragging");
    controller.settle();
    expect(didSelect).not.toHaveBeenCalled();
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 53 });
    rail.classList.remove("horizontal-dragging");
    controller.settle();
    expect(scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: 19 }));
    expect(didSelect).not.toHaveBeenCalled();
    controller.settle();
    expect(didSelect).toHaveBeenCalledExactlyOnceWith("second");
    controller.update(nav, "second");
    expect(previous.disabled).toBe(false);
    controller.disconnect();
  });

  it("selects immediately when the names fit", () => {
    const { nav, controller, didSelect, setWidth, scrollBy } = fixture();
    setWidth(224);
    controller.update(nav, "first");
    expect(nav.hasAttribute("data-overflow")).toBe(false);
    controller.advance(1);
    expect(didSelect).not.toHaveBeenCalled();
    controller.choose("third");
    expect(didSelect).toHaveBeenCalledExactlyOnceWith("third");
    expect(scrollBy).not.toHaveBeenCalled();
    controller.disconnect();
  });

  it("remeasures the list when activity dots affect button widths", () => {
    const { nav, controller, didSelect, setWidth, scrollBy } = fixture();
    setWidth(224);
    controller.update(nav, "first");
    expect(nav.hasAttribute("data-overflow")).toBe(false);

    nav.setAttribute("data-show-activity", "");
    controller.update(nav, "first");
    expect(nav.hasAttribute("data-overflow")).toBe(true);
    scrollBy.mockClear();

    nav.querySelector('[data-thermostat="second"]')!.setAttribute("title", "Cooling");
    controller.update(nav, "first");
    expect(scrollBy).not.toHaveBeenCalled();

    nav.removeAttribute("data-show-activity");
    controller.update(nav, "first");
    expect(nav.hasAttribute("data-overflow")).toBe(false);
    expect(didSelect).not.toHaveBeenCalled();
    controller.disconnect();
  });
});
