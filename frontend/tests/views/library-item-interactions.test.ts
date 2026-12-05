// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleLibraryItemClick } from "../../src/velair/views/library-item-interactions";

afterEach(() => document.body.replaceChildren());

function fixture(extra = "") {
  const row = document.createElement("div"), select = vi.fn();
  row.innerHTML = `<span class="identity">Icon</span><button class="template-item-main"><strong>Name</strong></button>${extra}`;
  row.addEventListener("click", handleLibraryItemClick);
  const main = row.querySelector<HTMLButtonElement>(".template-item-main")!;
  main.addEventListener("click", select); document.body.append(row);
  return { row, main, select };
}

describe("library row selection", () => {
  it("selects once from the row, its identity icon, or the main button's contents", () => {
    const { row, main, select } = fixture();
    row.click(); expect(select).toHaveBeenCalledTimes(1);
    row.querySelector<HTMLElement>(".identity")!.click(); expect(select).toHaveBeenCalledTimes(2);
    main.querySelector("strong")!.click(); expect(select).toHaveBeenCalledTimes(3);
  });
  it("leaves a nested action to its own handler even without stopPropagation", () => {
    const { row, select } = fixture('<button class="action"><span>Delete</span></button>'), action = vi.fn();
    row.querySelector(".action")!.addEventListener("click", action);
    row.querySelector<HTMLElement>(".action span")!.click();
    expect(action).toHaveBeenCalledTimes(1); expect(select).not.toHaveBeenCalled();
  });
  it.each(["library-order-controls", "profile-item-actions", "resource-delete-control", "preset-delete-control"])("selects from empty %s space while its actual buttons stay independent", className => {
    const { row, select } = fixture(`<span class="${className}"><span class="gap">Action gap</span></span>`);
    row.querySelector<HTMLElement>(".gap")!.click(); expect(select).toHaveBeenCalledTimes(1);
  });
  it("leaves the help popover separate from row selection", () => {
    const { row, select } = fixture('<span class="inline-help-wrapper">Help</span>');
    row.querySelector<HTMLElement>(".inline-help-wrapper")!.click();expect(select).not.toHaveBeenCalled();
  });
  it("does not turn a disabled action's child click into selection", () => {
    const { row, select } = fixture('<button disabled class="action"><span>Unavailable</span></button>');
    row.querySelector(".action span")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect(select).not.toHaveBeenCalled();
  });
  it("does not bypass a disabled main button or a prevented click", () => {
    const { row, main, select } = fixture();main.disabled = true;row.click();
    expect(select).not.toHaveBeenCalled();main.disabled = false;
    const identity = row.querySelector<HTMLElement>(".identity")!;
    identity.addEventListener("click", event => event.preventDefault());
    identity.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(select).not.toHaveBeenCalled();
  });
  it.each(['<a href="#">Link</a>', '<input type="checkbox">', '<label>Label</label>', '<details><summary>Help</summary></details>', '<span role="button">Action</span>', '<span contenteditable="true">Draft</span>'])("preserves nested interactive content: %s", markup => {
    const { row, select } = fixture(`<section class="extra">${markup}</section>`);
    (row.querySelector<HTMLElement>(".extra summary") ?? row.querySelector<HTMLElement>(".extra > :first-child"))!.click();expect(select).not.toHaveBeenCalled();
  });
  it("recognises native controls inside an open shadow root", () => {
    const { row, select } = fixture('<span class="action-host"></span>');
    const shadow = row.querySelector(".action-host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = '<button><span>Action</span></button>';
    shadow.querySelector<HTMLElement>("span")!.click();expect(select).not.toHaveBeenCalled();
  });
});
