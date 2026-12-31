// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { PlannedReturnElement } from "../../src/velair/components/planned-return-element";
import { en } from "../../src/velair/translations/en";
import type { HomeAssistant, ScheduleResponse } from "../../src/velair/types";

function savedSettings(delay: number): ScheduleResponse {
  return {
    planned_return: {
      enabled: false,
      occupancy_entity_ids: [],
      away_target: { kind: "default" },
      destination_target: { kind: "default" },
      absence_delay_minutes: delay,
      weekly: {},
    },
  } as ScheduleResponse;
}

async function openSettings() {
  const element = new PlannedReturnElement();
  const send = vi.fn<(request: unknown) => Promise<ScheduleResponse>>();
  element.hass = { connection: { sendMessagePromise: send }, states: {} } as unknown as HomeAssistant;
  element.data = savedSettings(15);
  element.settings = true;
  element.t = key => en[key];
  document.body.append(element);
  await element.updateComplete;

  const form = element.shadowRoot!.querySelector("form")!;
  const delay = form.querySelector<HTMLInputElement>("#absence-delay")!;
  const save = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const cancel = Array.from(form.querySelectorAll("button")).find(button => button.textContent?.trim() === "Cancel")!;
  const changeDelay = async (value: string) => {
    delay.value = value;
    delay.dispatchEvent(new Event("input", { bubbles: true }));
    await element.updateComplete;
  };
  return { element, form, delay, save, cancel, changeDelay, send };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("Planned Return settings action strip", () => {
  it("brings one pending action into view, then reuses that control at the editor end and after Cancel", async () => {
    const { element, form, delay, save, cancel, changeDelay, send } = await openSettings();
    const strip = save.closest("footer")!;
    const end = strip.nextElementSibling!;
    let editorEnd = window.innerHeight + 320;
    vi.spyOn(end, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, editorEnd, 0, 0));
    vi.spyOn(strip, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 360, 48));

    expect(strip.hasAttribute("data-floating")).toBe(false);
    expect(save.disabled).toBe(true);
    expect(strip.contains(cancel)).toBe(true);
    expect(delay.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await changeDelay("30");
    await vi.waitFor(() => expect(strip.hasAttribute("data-floating")).toBe(true));
    expect(save.disabled).toBe(false);
    expect(form.querySelectorAll('button[type="submit"]')).toHaveLength(1);
    expect(form.querySelector('button[type="submit"]')).toBe(save);

    editorEnd = window.innerHeight - 24;
    window.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => expect(strip.hasAttribute("data-floating")).toBe(false));
    expect(form.querySelector('button[type="submit"]')).toBe(save);

    editorEnd = window.innerHeight + 300;
    window.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => expect(strip.hasAttribute("data-floating")).toBe(true));
    cancel.click();
    await element.updateComplete;
    expect(delay.value).toBe("15");
    expect(save.disabled).toBe(true);
    expect(strip.hasAttribute("data-floating")).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("blocks an invalid draft and a second save while busy, then exposes a rejected save and retries the same edit", async () => {
    const { element, form, delay, save, cancel, changeDelay, send } = await openSettings();

    await changeDelay("-1");
    expect(save.disabled).toBe(true);
    expect(delay.getAttribute("aria-invalid")).toBe("true");
    save.click();
    expect(send).not.toHaveBeenCalled();

    let rejectSave!: (error: Error) => void;
    send.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectSave = reject; }));
    await changeDelay("45");
    save.click();
    await vi.waitFor(() => expect(save.disabled).toBe(true));
    expect(cancel.disabled).toBe(true);
    save.click();
    expect(send).toHaveBeenCalledTimes(1);

    rejectSave(new Error("Settings could not be saved"));
    await vi.waitFor(() => expect(save.disabled).toBe(false));
    expect(save.closest("footer")?.querySelector('[role="alert"]')?.textContent).toBe("Settings could not be saved");
    expect(delay.value).toBe("45");
    expect(form.querySelector('button[type="submit"]')).toBe(save);

    send.mockResolvedValueOnce(savedSettings(45));
    save.click();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    await element.updateComplete;
    expect(delay.value).toBe("45");
    expect(save.disabled).toBe(true);
    expect(cancel.disabled).toBe(true);
    expect(save.closest("footer")?.querySelector('[role="alert"]')).toBeNull();
    expect(send.mock.calls[0][0]).toMatchObject({
      type: "velair/update_planned_return",
      planned_return: { absence_delay_minutes: 45 },
    });
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
  });
});
