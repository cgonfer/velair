import { describe, expect, it } from "vitest";
import { everydayThermostatTransition } from "../../src/velair/domain/everyday-climate";

describe("Everyday thermostat transition configuration", () => {
  it("uses the chosen preset", () => {
    for (const preset of ["continuous", "cross-slide", "scale", "instant"]) {
      expect(everydayThermostatTransition(preset)).toBe(preset);
    }
  });

  it("uses continuous drag for old cards and unsupported configuration values", () => {
    for (const value of [undefined, null, "", "subtle", "visible", "fast", "toString", true, 240]) {
      expect(everydayThermostatTransition(value)).toBe("continuous");
    }
  });
});
