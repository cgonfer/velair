// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlannedReturnElement } from "../../src/velair/components/planned-return-element";
import { plannedReturnDraft } from "../../src/velair/domain/planned-return";
import { translate } from "../../src/velair/i18n";
import type { HomeAssistant, ScheduleResponse } from "../../src/velair/types";
import type { SupportedLanguage } from "../../src/velair/translations";

function response(away = "original", destination = "return"): ScheduleResponse {
  return {
    planned_return: {
      ...plannedReturnDraft(), occupancy_entity_ids: ["binary_sensor.household"],
      away_target: { kind: "profile", id: away }, destination_target: { kind: "profile", id: destination },
    },
    planned_return_status: {
      state: "idle", occupancy: "home", sources: [], origin: null, can_start: true,
      return_at: null, absence_confirm_at: null, zones: [], error: null,
    },
    modes: [],
    profiles: ["original", "return", "draft", "remote"].map(key => ({ key, name: key, zones: {} })),
    temperature_unit: "°C",
  } as ScheduleResponse;
}

async function mount(data = response(), language: SupportedLanguage = "en") {
  const element = new PlannedReturnElement();
  const send = vi.fn().mockResolvedValue(data);
  element.data = data;
  element.settings = true;
  element.t = (key, values) => translate(language, key, values);
  element.hass = {
    language, config: { time_zone: "Europe/Madrid" },
    states: { "binary_sensor.household": { state: "on" } }, connection: { sendMessagePromise: send },
  } as unknown as HomeAssistant;
  document.body.append(element);
  await element.updateComplete;
  return { element, send, root: element.shadowRoot! };
}

function selector(root: ShadowRoot, endpoint: "away" | "destination") {
  return root.querySelector<HTMLSelectElement>(`select[data-field="${endpoint}_target"]`)!;
}

async function choose(element: PlannedReturnElement, endpoint: "away" | "destination", value: string) {
  const select = selector(element.shadowRoot!, endpoint);
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await element.updateComplete;
}

afterEach(() => document.body.replaceChildren());

describe("canonical Planned Return settings during live updates", () => {
  it("retains a dirty Profile through a library refresh and Cancel adopts the latest saved selection", async () => {
    const { element, send, root } = await mount();
    await choose(element, "away", "profile:draft");
    expect(selector(root, "away").value).toBe("profile:draft");
    expect(element.data?.planned_return?.away_target).toEqual({ kind: "profile", id: "original" });
    const remote = response("remote");
    remote.profiles = remote.profiles!.filter(profile => profile.key !== "draft");
    remote.modes = [{ key: "draft", name: "Wrong mode", profile_ids: ["remote"] }];
    element.data = remote;
    await element.updateComplete;
    const current = selector(root, "away");
    expect(current.value).toBe("profile:draft");
    expect(current.selectedOptions[0].textContent).toBe("Profile: draft");
    expect(send).not.toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>(".footer-actions button[type=button]")!.click();
    await element.updateComplete;
    expect(selector(root, "away").value).toBe("profile:remote");
    expect(root.querySelector<HTMLButtonElement>(".footer-actions button[type=submit]")!.disabled).toBe(true);
    element.data = response();
    await element.updateComplete;
    expect(selector(root, "away").value).toBe("profile:original");
    expect(send).not.toHaveBeenCalled();
  });

  it("locks both targets during Save and keeps the submitted snapshot stable through changes and live pushes", async () => {
    const { element, send, root } = await mount();
    await choose(element, "away", "profile:draft");
    let complete!: (data: ScheduleResponse) => void;
    send.mockImplementationOnce(() => new Promise<ScheduleResponse>(resolve => { complete = resolve; }));
    root.querySelector<HTMLButtonElement>(".footer-actions button[type=submit]")!.click();
    await element.updateComplete;
    expect(send).toHaveBeenCalledTimes(1);
    expect(selector(root, "away").disabled).toBe(true);
    expect(selector(root, "destination").disabled).toBe(true);
    const submitted = send.mock.calls[0][0] as { planned_return: ScheduleResponse["planned_return"] };
    expect(submitted.planned_return).toMatchObject({
      away_target: { kind: "profile", id: "draft" }, destination_target: { kind: "profile", id: "return" },
    });
    expect(submitted.planned_return).not.toHaveProperty("away_mode_id");
    expect(submitted.planned_return).not.toHaveProperty("destination_mode_id");
    // A disabled native select cannot be changed by a user, but stale events
    // and backend pushes must not mutate the object already sent to the API.
    await choose(element, "away", "profile:remote");
    await choose(element, "destination", "default");
    element.data = response("remote", "remote");
    await element.updateComplete;
    expect(submitted.planned_return!.away_target).toEqual({ kind: "profile", id: "draft" });
    expect(submitted.planned_return!.destination_target).toEqual({ kind: "profile", id: "return" });
    expect(send).toHaveBeenCalledTimes(1);
    const saved = response("draft");
    complete(saved);
    await vi.waitFor(() => expect(selector(root, "away").disabled).toBe(false));
    await element.updateComplete;
    expect(selector(root, "away").value).toBe("profile:draft");
    expect(selector(root, "destination").value).toBe("profile:return");
    element.remove();
    const remounted = await mount(saved);
    expect(selector(remounted.root, "away").value).toBe("profile:draft");
    expect(selector(remounted.root, "destination").value).toBe("profile:return");
    expect(remounted.send).not.toHaveBeenCalled();
  });

  it.each(["en", "es"] as const)("renders a Profile-only saved configuration using maintained %s fallback", async language => {
    const { root, send } = await mount(response(), language);
    expect(selector(root, "away").selectedOptions[0].textContent).toBe(`${translate(language, "plannedReturnProfileKind")}: original`);
    expect(selector(root, "destination").selectedOptions[0].textContent).toBe(`${translate(language, "plannedReturnProfileKind")}: return`);
    expect(root.querySelector(".away-mode .field-label")?.textContent).toBe(translate(language, "plannedReturnChooseAwaySetup"));
    expect(root.querySelector(".return-mode .field-label")?.textContent).toBe(translate(language, "plannedReturnChooseReturnSetup"));
    expect(root.querySelector(".presence-settings .section-label")?.textContent).toBe(translate(language, "plannedReturnAwayAndReturn"));
    if (language === "es") expect(translate(language, "plannedReturnAwayAndReturn")).not.toBe(translate("en", "plannedReturnAwayAndReturn"));
    expect(root.textContent).not.toContain("plannedReturnChooseAwaySetup");
    expect(send).not.toHaveBeenCalled();
  });
});
