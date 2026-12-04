// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { VelairProfilesView } from "../../src/velair/components/profiles-view-element";
import { climateProfileInput, createClimateProfileDraft, visibleActiveSetupProfiles } from "../../src/velair/domain/climate-profiles";
import type { ScheduleResponse } from "../../src/velair/types";
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });
const units = ["climate.living", "climate.guest"];
function data(): ScheduleResponse {
  return {
    configuration_revision: 7, configured_entities: units, control_units: units, zones: {}, settings: {
      first_weekday: "monday", zone_order: units, unit_order: units
    }, temperature_unit: "°C", global: { mode: "running", active_profile_ids: ["base"] },
    profiles: [
      {
        key: "base", name: "Everyday", zones: { "climate.living": { behavior: "normal" } }
      }, {
        key: "guest", name: "Guest rooms", show_in_active_setup: false, zones: { "climate.guest": { behavior: "pause", action: "turn_off" } }
      }, {
        key: "holiday", name: "Holiday", show_in_active_setup: true, zones: {}
      }
    ],
    modes: [
      {
        key: "guests", name: "Guest Mode", profile_ids: ["guest"]
      }
    ], templates: [], block_presets: [], profile_selection: {
      base_profile_ids: ["base"], base_mode_id: null, zone_profile_overrides: { "climate.guest": "guest" }
    }
  } as unknown as ScheduleResponse;
}
async function fixture(options: {
  compact?: boolean;
  workspace?: "both" | "profiles" | "modes";
  controls?: "both" | "profiles" | "modes";
  value?: ScheduleResponse;
  language?: string;
} = {}) {
  const element = new VelairProfilesView(), value = options.value ?? data(), send = vi.fn().mockResolvedValue({
    ...value, configuration_revision: 8, profiles: value.profiles!.map(p => p.key === "guest" ? { ...p, show_in_active_setup: true } : p)
  });
  element.hass = {
    language: options.language ?? "en", states: Object.fromEntries(units.map(id => [
      id, {
        entity_id: id, state: "off", attributes: { friendly_name: id, hvac_modes: ["off", "heat", "cool"] }
      }
    ])), connection: { sendMessagePromise: send }
  } as never;
  element.data = value;
  element.compact = options.compact ?? false;
  element.workspace = options.workspace ?? "both";
  element.activeSetupControls = options.controls ?? "both";
  document.body.append(element);
  await element.updateComplete;
  return {
    element, send, state: element as unknown as { _dirty: boolean; _selectedKey: string | null }
  };
}
const choiceIds = (element: VelairProfilesView) => [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".active-setup-profile-choice [data-profile-id]")].map(b => b.dataset.profileId);
describe("Profile visibility in Active setup", () => {
  it("defaults legacy Profiles to visible and preserves their saved relative order", () => {
    const profiles = data().profiles!;
    expect(visibleActiveSetupProfiles(profiles).map(p => p.key)).toEqual(["base", "holiday"]);
    expect(profiles.map(p => p.key)).toEqual(["base", "guest", "holiday"]);
    expect(visibleActiveSetupProfiles()).toEqual([]);
  });
  it.each([false, true])("serializes explicit visibility %s through draft conversion", show => {
    const profile = { ...data().profiles![1], show_in_active_setup: show }, draft = createClimateProfileDraft(profile);
    expect(draft.show_in_active_setup).toBe(show);
    expect(climateProfileInput(draft).show_in_active_setup).toBe(show);
  });
  it("does not invent a visibility update for legacy draft input", () => {
    const profile = data().profiles![0];
    expect(climateProfileInput(createClimateProfileDraft(profile))).not.toHaveProperty("show_in_active_setup");
  });
  it.each([false, true])("filters only the manual chooser (compact=%s)", async (compact) => {
    const { element } = await fixture({ compact });
    expect(choiceIds(element)).toEqual(["base", "holiday"]);
    expect(element.shadowRoot!.querySelector('[data-profile-id="guest"]')).toBeNull();
    expect(element.shadowRoot!.querySelector('.active-setup-exception-list')?.textContent).toContain("Guest rooms");
    expect(element.shadowRoot!.querySelector('[data-mode-selection="custom:guests"]')?.textContent).toContain("Guest rooms");
    expect(element.data!.profiles).toHaveLength(3);
  });
  it("retains hidden active base names and exception details", async () => {
    const value = data();
    value.profiles![0].show_in_active_setup = false;
    const { element, send } = await fixture({ compact: true, value });
    expect(choiceIds(element)).toEqual(["holiday"]);
    expect(element.shadowRoot!.querySelector('.active-setup-mode')?.textContent).toContain("Everyday");
    const detail = element.shadowRoot!.querySelector<HTMLButtonElement>('[data-exception-group="guest"]')!;
    detail.click();
    await element.updateComplete;
    expect(detail.getAttribute('aria-expanded')).toBe('true');
    expect(element.shadowRoot!.querySelector('.exception-detail-zones')?.textContent).toContain("climate.guest");
    expect(send).not.toHaveBeenCalled();
  });
  it("keeps hidden Profiles available in the Profile library and Mode configuration", async () => {
    const { element } = await fixture({ workspace: "profiles" });
    expect(element.shadowRoot!.querySelector('.profile-library')?.textContent).toContain("Guest rooms");
    const modes = await fixture({ workspace: "modes" });
    modes.element.shadowRoot!.querySelector<HTMLButtonElement>('.mode-item.custom .mode-item-main')!.click();
    await modes.element.updateComplete;
    expect([...modes.element.shadowRoot!.querySelectorAll('.mode-profile-choice code')].map(n => n.textContent)).toContain("guest");
  });
  it.each(["both", "profiles"] as const)("keeps Default and honest empty copy when all Profiles are hidden (%s)", async (controls) => {
    const value = data();
    value.profiles = value.profiles!.map(p => ({ ...p, show_in_active_setup: false }));
    const { element } = await fixture({
      compact: true, controls, value
    });
    expect(choiceIds(element)).toEqual([]);
    expect(element.shadowRoot!.querySelector('[data-mode-selection="default"]')).not.toBeNull();
    expect(element.shadowRoot!.querySelector('.active-setup-empty')?.textContent).toBe("No Profiles are shown in this chooser.");
  });
  it("retains the original empty-library wording when no Profiles exist", async () => {
    const value = data();
    value.profiles = [];
    const { element } = await fixture({ compact: true, value });
    expect(element.shadowRoot!.querySelector('.active-setup-empty')?.textContent).toBe("No profiles");
  });
  it("honours Modes-only cards independently of the per-Profile preference", async () => {
    const { element } = await fixture({ compact: true, controls: "modes" });
    expect(choiceIds(element)).toEqual([]);
    expect(element.shadowRoot!.querySelector('[data-mode-selection="custom:guests"]')).not.toBeNull();
  });
  it("changes only the editor draft until save, then sends a boolean and current revision", async () => {
    const { element, send, state } = await fixture({ workspace: "profiles" });
    const button = [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>('.profile-item-main')].find(b => b.textContent?.includes("Guest rooms"))!;
    button.click();
    await element.updateComplete;
    const toggle = element.shadowRoot!.querySelector<HTMLElement & {
      checked: boolean;
    }>('#profile-visibility-switch')!;
    expect(toggle.checked).toBe(false);
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
    await element.updateComplete;
    expect(state._dirty).toBe(true);
    expect(element.data!.profiles!.find(p => p.key === "guest")!.show_in_active_setup).toBe(false);
    expect(send).not.toHaveBeenCalled();
    element.shadowRoot!.querySelector<HTMLButtonElement>('.profile-group-save-actions > .icon-button.primary')!.click();
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: "velair/set_profile", expected_revision: 7, profile: expect.objectContaining({ key: "guest", show_in_active_setup: true })
    })));
    await element.updateComplete;
    expect(state._dirty).toBe(false);
  });
  it("preserves saved visibility when staying on a draft and translates its label", async () => {
    const { element, state, send } = await fixture({ workspace: "profiles", language: "es" });
    const button = [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>('.profile-item-main')].find(b => b.textContent?.includes("Guest rooms"))!;
    button.click();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('#profile-visibility-label')?.textContent?.trim()).toBe("Mostrar en Configuración activa");
    expect((element.shadowRoot!.querySelector('#profile-visibility-switch') as HTMLElement & { accessibleLabel: string }).accessibleLabel).toBe("Mostrar en Configuración activa");
    const toggle = element.shadowRoot!.querySelector<HTMLElement & {
      checked: boolean;
    }>('#profile-visibility-switch')!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
    await element.updateComplete;
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    element.shadowRoot!.querySelector<HTMLButtonElement>('.profile-item-main')!.click();
    await element.updateComplete;
    expect(state._selectedKey).toBe('guest');
    expect(element.data!.profiles!.find(p => p.key === 'guest')!.show_in_active_setup).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
  it("discards a visibility draft without changing the saved preference or chooser", async () => {
    const { element, send, state } = await fixture({ workspace: "profiles" });
    const buttons = [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".profile-item-main")];
    buttons.find(button => button.textContent?.includes("Guest rooms"))!.click();
    await element.updateComplete;
    const toggle = element.shadowRoot!.querySelector<HTMLElement & { checked: boolean }>("#profile-visibility-switch")!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    await element.updateComplete;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    buttons[0].click();
    await element.updateComplete;
    expect(state._selectedKey).toBe("base");
    expect(state._dirty).toBe(false);
    expect(element.data!.profiles!.find(profile => profile.key === "guest")!.show_in_active_setup).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(choiceIds(element)).not.toContain("guest");
  });
  it("keeps a rejected visibility save in the draft and leaves the saved chooser intact", async () => {
    const { element, send, state } = await fixture({ workspace: "profiles" });
    const error = vi.fn();
    element.addEventListener("profile-error", error);
    send.mockRejectedValue(new Error("Configuration changed"));
    [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>(".profile-item-main")]
      .find(button => button.textContent?.includes("Guest rooms"))!.click();
    await element.updateComplete;
    const toggle = element.shadowRoot!.querySelector<HTMLElement & { checked: boolean }>("#profile-visibility-switch")!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    await element.updateComplete;
    element.shadowRoot!.querySelector<HTMLButtonElement>(".profile-group-save-actions > .icon-button.primary")!.click();
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
    expect((error.mock.calls[0][0] as CustomEvent<string>).detail).toContain("Configuration changed");
    expect(state._dirty).toBe(true);
    expect(element.data!.profiles!.find(profile => profile.key === "guest")!.show_in_active_setup).toBe(false);
    expect(choiceIds(element)).not.toContain("guest");
  });
  it("reacts to a backend visibility update without changing order or active summaries", async () => {
    const { element } = await fixture({ compact: true }), next = structuredClone(element.data!);
    next.configuration_revision = 8;
    next.profiles!.find(p => p.key === 'guest')!.show_in_active_setup = true;
    element.data = next;
    await element.updateComplete;
    expect(choiceIds(element)).toEqual(['base', 'guest', 'holiday']);
    expect(element.shadowRoot!.querySelector('.active-setup-exception-list')?.textContent).toContain('Guest rooms');
  });
});
