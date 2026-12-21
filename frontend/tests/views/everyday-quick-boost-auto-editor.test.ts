// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "../../src/velair-card";
import type { VelairCardConfig } from "../../src/velair/types";
import type { VelairCardEditor } from "../../src/velair/views/card-editor";
import { everydayQuickBoostSettings, quickBoostDelaySeconds } from "../../src/velair/domain/everyday-climate";

const limits = { min_minutes: 10, max_minutes: 130, step_minutes: 5, initial_minutes: 47 };
const base: VelairCardConfig = {
  type: "custom:velair-card", view: "climate-everyday", selected_entity: "climate.hall",
  everyday_temperature_buttons: "quick-boost", everyday_quick_boost: limits,
};

afterEach(() => document.body.replaceChildren());

describe("Everyday Quick Boost application settings", () => {
  it("uses safe whole seconds and opts into indefinite control only for a named mode", () => {
    expect(quickBoostDelaySeconds({})).toBe(6);
    for (const seconds of [2, 3, 5, 120, 40000]) {
      expect(quickBoostDelaySeconds({ apply_delay_seconds: seconds })).toBe(Math.max(3, seconds));
    }
    expect(quickBoostDelaySeconds({ apply_delay_seconds: 2147484 })).toBe(2147483);
    for (const seconds of [null, true, "7", Infinity, NaN, 4.5]) {
      const settings = everydayQuickBoostSettings({
        everyday_quick_boost: { apply_delay_seconds: seconds as number, duration_mode: "always" as never },
      });
      expect(settings.duration_mode).toBeUndefined();
      expect(quickBoostDelaySeconds(settings)).toBe(6);
    }
  });

  it("only opts into automatic application for an exact match", () => {
    for (const apply_mode of [undefined, "manual", "auto", true, 1, "AUTOMATIC"]) {
      const config = { ...base, everyday_quick_boost: { ...limits, apply_mode } } as VelairCardConfig;
      expect(everydayQuickBoostSettings(config)).toEqual(limits);
    }
  });

  it("bounds whole inactivity seconds independently of automatic application and restores the default after Never", async () => {
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    editor.setConfig({ ...base, everyday_quick_boost: { ...limits, apply_mode: "automatic", apply_delay_seconds: 14, auto_close_seconds: 30 } });
    document.body.append(editor);
    await editor.updateComplete;
    const root = editor.shadowRoot!;
    const delay = root.querySelector<HTMLInputElement>('[name="auto_close_seconds"]')!;
    const never = root.querySelector<HTMLInputElement>('[name="auto_close_never"]')!;
    expect([delay.type, delay.min, delay.max, delay.step, delay.value]).toEqual(["number", "1", "300", "1", "30"]);
    expect(never.checked).toBe(false);
    const saved: VelairCardConfig[] = [];
    editor.addEventListener("config-changed", event => saved.push((event as CustomEvent).detail.config));
    for (const [value, expected] of [["0", "1"], ["301", "300"], ["73", "73"], ["", "73"], ["1.5", "73"]]) {
      delay.value = value;
      delay.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
      expect(delay.value).toBe(expected);
    }
    expect(saved.map(config => config.everyday_quick_boost?.auto_close_seconds)).toEqual([1, 300, 73]);
    editor.setConfig(JSON.parse(JSON.stringify(saved.at(-1))));
    await editor.updateComplete;
    expect(delay.value).toBe("73");
    never.click();
    await editor.updateComplete;
    expect(delay.disabled).toBe(true);
    expect(saved.at(-1)?.everyday_quick_boost?.auto_close_seconds).toBe(0);
    never.click();
    await editor.updateComplete;
    expect(delay.disabled).toBe(false);
    expect(delay.value).toBe("10");
    expect(saved.at(-1)?.everyday_quick_boost).toEqual({ ...limits, apply_mode: "automatic", apply_delay_seconds: 14, auto_close_seconds: 10 });
  });

  it("keeps the delay and duration across presentation and application changes", async () => {
    const editor = document.createElement("velair-card-editor") as VelairCardEditor;
    editor.setConfig(base);
    document.body.append(editor);
    await editor.updateComplete;
    const root = editor.shadowRoot!;
    root.querySelector<HTMLElement>('[data-everyday-section="controls"] summary')!.click();
    await editor.updateComplete;
    let saved = base;
    editor.addEventListener("config-changed", event => { saved = (event as CustomEvent).detail.config; });
    const select = (name: string) => root.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
    async function change(name: string, value: string) {
      const control = select(name)!;
      control.value = value;
      control.dispatchEvent(new Event("change", { bubbles: true }));
      await editor.updateComplete;
    }
    const text = () => root.querySelector(".everyday-quick-boost-settings")?.textContent;
    expect(select("apply_mode")!.value).toBe("manual");
    expect(select("auto_close_seconds")).toBeNull();
    expect(select("apply_delay_seconds")).toBeNull();
    expect(select("duration_mode")!.value).toBe("timed");
    await change("apply_mode", "automatic");
    expect(select("auto_close_seconds")!.value).toBe("10");
    expect(select("apply_delay_seconds")!.value).toBe("6");
    expect(text()).not.toContain("expand or collapse");
    select("auto_close_never")!.click();
    await editor.updateComplete;
    await change("presentation", "expandable");
    expect(saved.everyday_quick_boost).toEqual({
      ...limits, apply_mode: "automatic", presentation: "expandable", auto_close_seconds: 0,
    });
    await change("everyday_temperature_buttons", "policy");
    expect(select("apply_mode")).toBeNull();
    editor.setConfig(saved);
    await editor.updateComplete;
    await change("everyday_temperature_buttons", "quick-boost");
    expect(select("apply_mode")!.value).toBe("automatic");
    expect(select("auto_close_seconds")!.disabled).toBe(true);
    expect((select("auto_close_never") as HTMLInputElement).checked).toBe(true);
    await change("apply_mode", "manual");
    expect(text()).toContain("expand or collapse");
    await change("presentation", "overlay");
    expect(select("auto_close_seconds")).toBeNull();
    expect(saved.everyday_quick_boost).toEqual({ ...limits, auto_close_seconds: 0 });
    await change("duration_mode", "timed-or-indefinite");
    expect(saved.everyday_quick_boost?.duration_mode).toBe("timed-or-indefinite");
    await change("duration_mode", "indefinite");
    expect(text()).toContain("Default timer duration");
    await change("apply_mode", "automatic");
    expect(select("apply_delay_seconds")!.getAttribute("min")).toBe("3");
    await change("apply_delay_seconds", "1");
    expect(saved.everyday_quick_boost?.apply_delay_seconds).toBe(3);
    expect(select("apply_delay_seconds")!.value).toBe("3");
    await change("apply_delay_seconds", "7.5");
    expect(select("apply_delay_seconds")!.value).toBe("3");
    await change("apply_delay_seconds", "9");
    await change("apply_mode", "manual");
    expect(select("apply_delay_seconds")).toBeNull();
    expect(saved.everyday_quick_boost).toEqual({
      ...limits, duration_mode: "indefinite", auto_close_seconds: 0, apply_delay_seconds: 9,
    });
    await change("duration_mode", "timed");
    await change("apply_mode", "automatic");
    expect(select("apply_delay_seconds")!.value).toBe("9");
    expect(saved.everyday_quick_boost?.duration_mode).toBeUndefined();
    expect(saved.everyday_quick_boost?.initial_minutes).toBe(47);
  });
});
