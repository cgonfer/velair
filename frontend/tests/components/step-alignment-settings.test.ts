// @vitest-environment jsdom
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VelairCard } from "../../src/velair/components/velair-card-element";
import { renderSettingsZoneOrderRow } from "../../src/velair/views/settings-view";

customElements.define("velair-step-alignment-test", class extends VelairCard {});
const id = "climate.office";

function fixture(minimum = 44.6, step: number | null = 0.5) {
  const card = document.createElement("velair-step-alignment-test") as any;
  const send = vi.fn();
  card.hass = {
    connection: { sendMessagePromise: send },
    states: { [id]: { state: "heat", attributes: {
      min_temp: minimum, max_temp: 95, temperature: 68, target_temp_step: step,
    } } },
    config: { unit_system: { temperature: "°F" } },
  };
  const zone = { target_temp_step_override: 0.25, target_temp_step_alignment: undefined as string | undefined };
  card._data = { configuration_revision: 4, zones: { [id]: zone }, temperature_unit: "°F" };
  card._applyScheduleData = vi.fn();
  card._showSuccess = vi.fn();
  const container = document.createElement("div");
  function draw() {
    render(renderSettingsZoneOrderRow(card, id, 0, 1), container);
    return container.querySelector<HTMLSelectElement>(".settings-step-alignment select");
  }
  return { card, send, draw, zone, container };
}

afterEach(() => vi.restoreAllMocks());

describe("temperature step alignment settings", () => {
  it("uses the published step and physical minimum even when Zero is selected", () => {
    const { draw, container, zone, card } = fixture();
    expect(draw()!.value).toBe("minimum");
    expect(container.querySelector("input[aria-labelledby^=target-temp-step-label]")).toBeNull();
    zone.target_temp_step_alignment = "zero";
    expect(draw()!.value).toBe("zero");
    expect(container.textContent).toContain("67.6 → 68.1 → 68.6 °F");
    expect(container.textContent).toContain("67.5 → 68 → 68.5 °F");
    card._settingsSaving = true;
    expect(draw()!.disabled).toBe(true);
  });

  it("hides equivalent choices and illustrates a fractional fallback step accurately", () => {
    expect(fixture(45).draw()).toBeNull();
    const { draw, container } = fixture(44.6, null);
    expect(draw()).not.toBeNull();
    expect(container.textContent).toContain("67.75 → 68 → 68.25 °F");
  });

  it("uses the effective lower limit when the climate omits min_temp", () => {
    const { card, draw, container } = fixture(44.6, 0.9);
    delete card.hass.states[id].attributes.min_temp;
    expect(draw()!.value).toBe("minimum");
    expect(container.textContent).toContain("67.1 → 68 → 68.9 °F");
    expect(container.textContent).toContain("67.5 → 68.4 → 69.3 °F");
  });

  it("leaves the saved selection intact on cancellation and sends one revision-checked change on confirmation", async () => {
    const { draw, send, card } = fixture();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const select = draw()!;
    const change = () => {
      select.value = "zero";
      select.dispatchEvent(new Event("change"));
    };
    change();
    expect(confirm).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    expect(select.value).toBe("minimum");
    const updated = { configuration_revision: 5 };
    send.mockResolvedValueOnce(updated);
    change();
    expect(send).toHaveBeenCalledWith({
      type: "velair/update_zone_target_temp_step_alignment", entity_id: id,
      expected_revision: 4, target_temp_step_alignment: "zero",
    });
    await vi.waitFor(() => expect(card._applyScheduleData).toHaveBeenCalledWith(updated));
  });

  it("reports blocked saves and keeps the previous choice", async () => {
    const { draw, send, card, zone } = fixture();
    zone.target_temp_step_alignment = "zero";
    vi.spyOn(window, "confirm").mockReturnValue(true);
    send.mockRejectedValueOnce({ message: "Finish the active Boost first." });
    const select = draw()!;
    select.value = "minimum";
    select.dispatchEvent(new Event("change"));
    await vi.waitFor(() => expect(card._error).toBe("Finish the active Boost first."));
    expect(card._applyScheduleData).not.toHaveBeenCalled();
    expect(select.value).toBe("zero");
    expect(draw()!.disabled).toBe(false);
  });
});
