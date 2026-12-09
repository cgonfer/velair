// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTICE_AUTO_DISMISS_MS } from "../../src/velair/constants";
import { VelairFloatingNotice } from "../../src/velair/views/floating-notice";

function mount(): VelairFloatingNotice {
  const notice = new VelairFloatingNotice();
  document.body.append(notice);
  return notice;
}

describe("floating panel notices", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it("uses the same five-second completion and exit as the editor notice", async () => {
    const notice = mount();
    const current = () => notice.shadowRoot?.querySelector(".notice-row");
    notice.showSuccess("Comfort added to the bar");
    await notice.updateComplete;

    expect(current()?.querySelector('[role="status"]')?.textContent).toContain("Comfort added to the bar");
    expect(current()?.querySelector(".notice-progress-fill")).not.toBeNull();

    await vi.advanceTimersByTimeAsync(NOTICE_AUTO_DISMISS_MS - 1);
    expect(current()?.className).toContain("active");
    await vi.advanceTimersByTimeAsync(1);
    expect(current()?.className).toContain("leaving");
    expect(current()?.querySelector(".notice-progress-fill")).toBeNull();
    await vi.advanceTimersByTimeAsync(140);
    expect(current()).toBeNull();
  });

  it("restarts the countdown only for a new success even if its message is the same", async () => {
    const notice = mount();
    const fill = () => notice.shadowRoot?.querySelector(".notice-progress-fill");
    notice.showSuccess("Comfort added to the bar");
    await notice.updateComplete;
    await vi.advanceTimersByTimeAsync(3000);
    const original = fill();
    expect(original?.isConnected).toBe(true);

    notice.language = "es";
    await notice.updateComplete;
    expect(fill()).toBe(original);

    notice.showSuccess("Comfort added to the bar");
    await notice.updateComplete;
    expect(fill()).not.toBe(original);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fill()).not.toBeNull();

    notice.shadowRoot?.querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')?.click();
    await vi.advanceTimersByTimeAsync(140);
    expect(notice.shadowRoot?.querySelector('[role="status"]')).toBeNull();
  });

  it("clears the notice on disconnect", async () => {
    const notice = mount();
    notice.showSuccess("Comfort added to the bar");
    await notice.updateComplete;

    notice.remove();
    document.body.append(notice);
    await notice.updateComplete;
    expect(notice.shadowRoot?.querySelector('[role="status"]')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
