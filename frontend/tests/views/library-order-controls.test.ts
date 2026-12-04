// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "lit";
import { focusLibraryOrderControl, renderLibraryOrderControls } from "../../src/velair/views/library-order-controls";

afterEach(() => document.body.replaceChildren());
function fixture(total: number, index: number, disabled = false) {
  const root = document.createElement("div"), move = vi.fn();document.body.append(root);
  render(renderLibraryOrderControls({library:"profiles",id:"a",name:"A",total,index,disabled,t:key=>key,move}),root);
  return {root,move};
}
describe("saved-item ordering eligibility", () => {
  it.each([[0,-1],[1,0],[1,-1],[2,-1],[2,2]])("renders no controls for total %i and index %i", (total,index) => {
    const {root,move}=fixture(total,index);expect(root.querySelector(".library-order-controls")).toBeNull();expect(root.querySelector("button")).toBeNull();expect(move).not.toHaveBeenCalled();
  });
  it.each([0,1])("only enables a valid neighbour for saved index %i", index => {
    const {root,move}=fixture(2,index),buttons=root.querySelectorAll<HTMLButtonElement>("button");
    expect(buttons).toHaveLength(2);expect(buttons[0].disabled).toBe(index===0);expect(buttons[1].disabled).toBe(index===1);
    buttons[index===0?1:0].click();expect(move).toHaveBeenCalledExactlyOnceWith(index===0?1:-1);
  });
  it("keeps controls visible but inactive during a saved-library request", () => {
    const {root,move}=fixture(2,0,true),buttons=root.querySelectorAll<HTMLButtonElement>("button");
    expect(buttons).toHaveLength(2);buttons.forEach(button=>{expect(button.disabled).toBe(true);button.click();});expect(move).not.toHaveBeenCalled();
  });
  it("removes controls cleanly when a subscription reduces the inventory to one", () => {
    const {root}=fixture(2,0);root.querySelector<HTMLButtonElement>('[data-direction="down"]')!.focus();
    render(renderLibraryOrderControls({library:"profiles",id:"a",name:"A",total:1,index:0,t:key=>key,move:vi.fn()}),root);
    expect(root.querySelector(".library-order-controls")).toBeNull();expect(()=>focusLibraryOrderControl(root,"profiles","a",1)).not.toThrow();
  });
});
