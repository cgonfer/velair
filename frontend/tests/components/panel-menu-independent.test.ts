// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LitElement, html, nothing } from "lit";
import { property } from "lit/decorators.js";
import { VelairPanel } from "../../src/velair/views/panel";
import type { HomeAssistant } from "../../src/velair/types";

// Scenarios recorded with the primary agent before implementation inspection.
// This native-menu contract double is not the actual Home Assistant component.
// Contracts: home-assistant/frontend src/components/ha-menu-button.ts at
// 20260128.6 (properties) and dev (contexts); src/data/context/index.ts at dev.
// Context transport is simplified; real HA context integration is unverified.
// Real viewport CSS and native keyboard behavior require browser verification.
type Ui = { dockedSidebar: string; kioskMode: boolean };
type Profile = "legacy" | "context";
let profile: Profile;
let contexts: { narrow: boolean; ui: Ui; external: boolean };
class NativeMenuContract extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant & Ui;
  @property({ type: Boolean }) narrow = false;
  private nativeContext?: typeof contexts;
  connectedCallback() {
    super.connectedCallback();
    if (profile === "context") {
      const event = new Event("context-request", { bubbles: true, composed: true });
      Object.assign(event, { context: "qa-native-menu-state", callback: (value: typeof contexts) => { this.nativeContext = value; this.requestUpdate(); } });
      this.dispatchEvent(event);
    }
  }
  protected render() {
    const ui = profile === "legacy" ? this.hass : this.nativeContext?.ui;
    const narrow = profile === "legacy" ? this.narrow : this.nativeContext?.narrow;
    if (!ui || ui.kioskMode || (profile === "context" && this.nativeContext?.external) || !(narrow || ui.dockedSidebar === "always_hidden")) return nothing;
    return html`<button aria-label="Toggle sidebar" @click=${() => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }))}></button>`;
  }
}
customElements.define("ha-menu-button", NativeMenuContract);
customElements.define("qa-independent-menu-panel", class extends VelairPanel {});
const menu = (panel: VelairPanel) => panel.shadowRoot!.querySelector<NativeMenuContract>("ha-menu-button")!;
const button = (panel: VelairPanel) => menu(panel).shadowRoot!.querySelector<HTMLButtonElement>("button");
async function settle(panel: VelairPanel) { await panel.updateComplete; await menu(panel).updateComplete; }
async function mount(width: number, sidebar: string, narrow: boolean, kioskMode = false, external = false) {
  vi.stubGlobal("innerWidth", width);
  contexts = { narrow, ui: { dockedSidebar: sidebar, kioskMode }, external };
  const provider = document.createElement("div");
  provider.addEventListener("context-request", (event) => {
    const request = event as Event & { context: string; callback(value: typeof contexts): void };
    if (request.context === "qa-native-menu-state") { event.stopPropagation(); request.callback(contexts); }
  });
  const panel = document.createElement("qa-independent-menu-panel") as VelairPanel;
  panel.hass = { ...contexts.ui, language: "en" } as unknown as HomeAssistant;
  panel.narrow = narrow;
  provider.append(panel); document.body.append(provider); await settle(panel);
  return { panel, provider };
}
async function change(panel: VelairPanel, sidebar: string, narrow: boolean) {
  contexts.ui = { ...contexts.ui, dockedSidebar: sidebar }; contexts.narrow = narrow;
  panel.hass = { ...panel.hass!, ...contexts.ui } as HomeAssistant;
  panel.narrow = narrow; menu(panel).requestUpdate(); await settle(panel);
}
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); });

describe.each<Profile>(["legacy", "context"])("independent native menu behavior (%s contract double)", (version) => {
  it.each([871, 1024, 1440])("retains menu access with Always hide the sidebar at %ipx", async (width) => {
    profile = version; const { panel } = await mount(width, "always_hidden", false);
    expect(button(panel)).not.toBeNull();
  });
  it("follows live sidebar preference and narrow-state changes without replacing the native menu", async () => {
    profile = version; const { panel } = await mount(1024, "auto", false); const original = menu(panel);
    expect(button(panel)).toBeNull();
    await change(panel, "always_hidden", false); expect(button(panel)).not.toBeNull();
    await change(panel, "always_expanded", false); expect(button(panel)).toBeNull();
    await change(panel, "auto", true); expect(button(panel)).not.toBeNull();
    await change(panel, "auto", false); expect(button(panel)).toBeNull();
    expect(menu(panel)).toBe(original);
  });
  it("retains hidden-sidebar access across responsive updates and reconnect", async () => {
    profile = version; const { panel, provider } = await mount(390, "always_hidden", true);
    expect(button(panel)).not.toBeNull();
    await change(panel, "always_hidden", false); expect(button(panel)).not.toBeNull();
    panel.remove(); provider.append(panel); await settle(panel);
    const listener = vi.fn(); provider.addEventListener("hass-toggle-menu", listener);
    const control = button(panel)!;
    expect(control.getAttribute("aria-label")).toBe("Toggle sidebar"); expect(control.tabIndex).toBe(0);
    expect(panel.shadowRoot!.querySelectorAll("ha-menu-button")).toHaveLength(1);
    control.click(); expect(listener).toHaveBeenCalledTimes(1); expect(listener.mock.calls[0][0].composed).toBe(true);
  });
  it("respects native kiosk suppression even when the sidebar is hidden", async () => {
    profile = version; const { panel } = await mount(390, "always_hidden", true, true);
    expect(button(panel)).toBeNull();
  });
});
it("preserves current HA external-sidebar suppression", async () => {
  profile = "context"; const { panel } = await mount(390, "always_hidden", true, false, true);
  expect(button(panel)).toBeNull();
});
it("does not suppress the native menu host through Velair CSS", () => {
  // Supplemental source guard; JSDOM cannot establish shadow-root media layout.
  for (const [, selectors, declarations] of VelairPanel.styles.cssText.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.includes("ha-menu-button")) expect(declarations).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:\s*none/);
  }
});
