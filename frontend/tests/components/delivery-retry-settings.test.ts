// @vitest-environment jsdom
import { render } from "lit";
import { describe, expect, it, vi } from "vitest";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import { renderSettingsZoneOrderRow } from "../../src/velair/views/settings-view";

customElements.define("velair-delivery-settings-test", class extends VelairCard {});
const id = "climate.office";

function fixture() {
  const card = document.createElement("velair-delivery-settings-test") as any;
  const send = vi.fn();
  card.hass = {
    language: "es",
    connection: { sendMessagePromise: send },
    states: { [id]: { state: "cool", attributes: { target_temp_step: 0.5 } } },
    config: { unit_system: { temperature: "°C" } },
  };
  card._data = { configuration_revision: 4, zones: { [id]: {} }, temperature_unit: "°C" };
  card._applyScheduleData = vi.fn(data => { card._data = data; });
  card._showSuccess = vi.fn();
  const root = document.createElement("div");
  function draw(busy = false) {
    render(renderSettingsZoneOrderRow(card, id, 0, 1, { busy }), root);
    return root.querySelector<HTMLInputElement>(".settings-delivery-retries ha-switch");
  }
  return { card, send, draw, root };
}

function toggle(control: HTMLInputElement) {
  control.checked = !control.checked;
  control.dispatchEvent(new Event("change"));
}

describe("automatic delivery retries", () => {
  it("defaults on, labels the switch, respects busy state and hides it for external climates", () => {
    const { card, draw, root, send } = fixture();
    const control = draw()!;
    expect(control.checked).toBe(true);
    expect(root.querySelector(`#${control.getAttribute("aria-labelledby")}`)?.textContent)
      .toBe(card._t("automaticDeliveryRetries"));
    expect(card._t("automaticDeliveryRetries")).not.toBe("automaticDeliveryRetries");
    expect(draw(true)!.hasAttribute("disabled")).toBe(true);
    toggle(control);
    expect(send).not.toHaveBeenCalled();
    card._data.zones[id].execution = { type: "external", provider: "example" };
    expect(draw()).toBeNull();
  });

  it("saves once with the current revision and follows the backend response", async () => {
    const { draw, send, card } = fixture();
    const updated = { configuration_revision: 5, zones: { [id]: { automatic_delivery_retries: false } } };
    send.mockResolvedValueOnce(updated);
    toggle(draw()!);
    expect(draw()!.hasAttribute("disabled")).toBe(true);
    expect(draw()!.checked).toBe(true);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "velair/update_zone_delivery_retries", entity_id: id,
      expected_revision: 4, automatic_delivery_retries: false,
    });
    await vi.waitFor(() => expect(card._applyScheduleData).toHaveBeenCalledWith(updated));
    expect(draw()!.checked).toBe(false);
    expect(draw()!.hasAttribute("disabled")).toBe(false);
  });

  it("keeps retries off and shows the backend error when enabling fails", async () => {
    const { draw, send, card } = fixture();
    card._data.zones[id].automatic_delivery_retries = false;
    send.mockRejectedValueOnce({ message: "Configuration changed." });
    toggle(draw()!);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ automatic_delivery_retries: true }));
    await vi.waitFor(() => expect(card._error).toBe("Configuration changed."));
    expect(card._applyScheduleData).not.toHaveBeenCalled();
    expect(draw()!.checked).toBe(false);
    expect(draw()!.hasAttribute("disabled")).toBe(false);
  });
});
