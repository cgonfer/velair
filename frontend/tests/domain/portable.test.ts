import { describe, expect, it } from "vitest";

import {
  portableExportSummaryItems,
  portableImportSummaryItems,
  portableSectionsFromPayload,
  unmatchedPreconditioningLearningEntities,
  validatePortablePayload,
} from "../../src/velair/domain/portable";
import { PORTABLE_MODEL_VERSION } from "../../src/velair/constants";
import type { VelairPortablePayload } from "../../src/velair/types";

const payload: VelairPortablePayload = {
  format: "velair_portable_data",
  model_version: 2,
  temperature_unit: "°C",
  sections: {
    preconditioning_learning: {
      "climate.office": { heat: { observations: [] }, cool: { observations: [] } },
      "climate.removed": { heat: { observations: [] }, cool: { observations: [] } },
    },
  },
};

describe("portable preconditioning learning", () => {
  it("accepts model26 sensor schedules without stripping references or accepting future models", () => {
    const sensorSchedule = { enabled: true, default_source: null, periods: [{
      weekdays: ["monday", "friday"], start: "22:00", end: "07:00", source: "sensor.office",
    }] };
    const current = { ...payload, model_version: 26, sections: { zones: {
      "climate.office": { preconditioning: { room_sensor_schedule: sensorSchedule } },
    } } } as unknown as VelairPortablePayload;
    expect(validatePortablePayload(current)).toEqual({ ok: true, sections: ["zones"] });
    expect(JSON.parse(JSON.stringify(current)).sections.zones["climate.office"].preconditioning.room_sensor_schedule).toEqual(sensorSchedule);
    expect(validatePortablePayload({ ...current, model_version: PORTABLE_MODEL_VERSION + 1 })).toEqual({ ok: false, errorKey: "invalidImportFile" });
  });
  it("accepts model27 braking settings while retaining model26 compatibility and rejecting future models", () => {
    const braking = { room_sensor_assist_deadband: 0.5, room_sensor_assist_braking_level: "high" };
    const current = { ...payload, model_version: 27, sections: { zones: {
      "climate.office": { preconditioning: braking },
    } } } as unknown as VelairPortablePayload;
    const roundTrip = JSON.parse(JSON.stringify(current)) as VelairPortablePayload;
    expect(validatePortablePayload(roundTrip)).toEqual({ ok: true, sections: ["zones"] });
    expect(roundTrip.sections.zones?.["climate.office"].preconditioning).toEqual(braking);
    const legacy = { ...current, model_version: 26, sections: { zones: {
      "climate.office": { preconditioning: { room_sensor_assist_deadband: 0.5 } },
    } } } as unknown as VelairPortablePayload;
    expect(validatePortablePayload(legacy)).toEqual({ ok: true, sections: ["zones"] });
    expect(validatePortablePayload({ ...current, model_version: PORTABLE_MODEL_VERSION + 1 })).toEqual({ ok: false, errorKey: "invalidImportFile" });
  });
  it("preserves internal member Comfort data without adding a selectable portable section", () => {
    const memberComfort = { "climate.office": { enabled: true, temperature_min: 19 } };
    const grouped = {
      ...payload, model_version: PORTABLE_MODEL_VERSION,
      sections: { room_groups: {}, zones: {}, member_comfort: memberComfort },
    } as VelairPortablePayload;
    expect(validatePortablePayload(grouped)).toEqual({ ok: true, sections: ["room_groups", "zones"] });
    expect(portableImportSummaryItems(grouped)).toEqual([
      { section: "room_groups", value: 0 }, { section: "zones", value: 0 },
    ]);
    expect(grouped.sections?.member_comfort).toBe(memberComfort);
  });
  it("recognizes learning as an importable portable section", () => {
    expect(validatePortablePayload(payload)).toEqual({
      ok: true,
      sections: ["preconditioning_learning"],
    });
    expect(portableSectionsFromPayload(payload)).toEqual(["preconditioning_learning"]);
  });

  it("reports exported and imported climate counts", () => {
    expect(portableExportSummaryItems(new Set(["preconditioning_learning"]), {
      zones: 3,
      templates: 2,
      preconditioningLearning: 2,
      profiles: 1,
      modes: 1,
    })).toEqual([{ section: "preconditioning_learning", value: 2 }]);
    expect(portableImportSummaryItems(payload)).toEqual([
      { section: "preconditioning_learning", value: 2 },
    ]);
  });

  it("accepts portable model v4 profiles", () => {
    const profilesPayload: VelairPortablePayload = {
      ...payload,
      model_version: 4,
      sections: { profiles: [{ key: "away", name: "Away", zones: {} }] },
    };
    expect(validatePortablePayload(profilesPayload)).toEqual({ ok: true, sections: ["profiles"] });
    expect(portableImportSummaryItems(profilesPayload)).toEqual([{ section: "profiles", value: 1 }]);
  });

  it("accepts and summarizes portable model v5 modes", () => {
    const modesPayload: VelairPortablePayload = {
      ...payload,
      model_version: 5,
      sections: { modes: [{ key: "vacation", name: "Vacation", profile_ids: ["away"] }] },
    };
    expect(validatePortablePayload(modesPayload)).toEqual({ ok: true, sections: ["modes"] });
    expect(portableImportSummaryItems(modesPayload)).toEqual([{ section: "modes", value: 1 }]);
    expect(portableExportSummaryItems(new Set(["modes"]), {
      zones: 0,
      templates: 0,
      preconditioningLearning: 0,
      profiles: 0,
      modes: 2,
    })).toEqual([{ section: "modes", value: 2 }]);
  });

  it("accepts portable model v6 temperature ranges", () => {
    const rangePayload: VelairPortablePayload = {
      ...payload,
      model_version: 6,
      sections: {
        zones: {
          "climate.office": {
            enabled: true,
            schedule: { monday: [{ start: "08:00", target_temp_low: 19, target_temp_high: 24 }] },
          },
        },
      },
    };
    expect(validatePortablePayload(rangePayload)).toEqual({ ok: true, sections: ["zones"] });
  });

  it("accepts older zone data and rejects future model data", () => {
    const current: VelairPortablePayload = {
      ...payload,
      model_version: 11,
      sections: {
        zones: {
          "climate.office": {
            enabled: true,
            schedule: {},
            preconditioning: {
              room_sensor_assist_deadband: 0.3,
            },
            external_change_policy: {
              action: "for_duration",
              duration_minutes: 90,
            },
            comfort: {
              derived_metrics: {
                humidex: { enabled: true, source: "velair" },
              },
              outdoor_comparison: {
                enabled: true,
                temperature_entity_id: "sensor.outdoor_temperature",
                humidity_entity_id: "sensor.outdoor_humidity",
              },
            },
          },
        },
      },
    };
    const roundTrip = JSON.parse(JSON.stringify(current)) as VelairPortablePayload;

    expect(PORTABLE_MODEL_VERSION).toBe(40);
    expect(validatePortablePayload(roundTrip)).toEqual({ ok: true, sections: ["zones"] });
    expect(roundTrip.sections.zones).toEqual(current.sections.zones);
    expect(validatePortablePayload({ ...roundTrip, model_version: 13 })).toEqual({ ok: true, sections: ["zones"] });
    expect(validatePortablePayload({ ...roundTrip, model_version: 14 })).toEqual({ ok: true, sections: ["zones"] });
    expect(validatePortablePayload({ ...roundTrip, model_version: 19 })).toEqual({ ok: true, sections: ["zones"] });
    expect(validatePortablePayload({ ...roundTrip, model_version: 22 })).toEqual({ ok: true, sections: ["zones"] });
    const withRangeReference = {
      ...roundTrip,
      model_version: 23,
      sections: { zones: { "climate.office": {
        ...roundTrip.sections.zones?.["climate.office"],
        target_range_reference: { heat: "high", cool: "low" },
      } } },
    };
    const referenceRoundTrip = JSON.parse(JSON.stringify(withRangeReference));
    expect(validatePortablePayload(referenceRoundTrip)).toEqual({ ok: true, sections: ["zones"] });
    expect(referenceRoundTrip.sections.zones["climate.office"].target_range_reference).toEqual({ heat: "high", cool: "low" });
    const withSupplyDelay = { ...roundTrip, model_version: 24, sections: {
      settings: { shared_demand_groups: [{ id: "boiler", on_delay_seconds: 30 }] },
    } };
    expect(validatePortablePayload(JSON.parse(JSON.stringify(withSupplyDelay)))).toEqual({ ok: true, sections: ["settings"] });
    const withDemandSource = { ...withSupplyDelay, model_version: 34, sections: {
      settings: { shared_demand_groups: [{
        id: "boiler",
        demand_source: "thermostat_activity",
        zones: { "climate.room": { demand_source: "hysteresis" } },
      }] },
    } };
    expect(validatePortablePayload(JSON.parse(JSON.stringify(withDemandSource)))).toEqual({ ok: true, sections: ["settings"] });
    const withZeroAlignment = { ...roundTrip, model_version: 35, sections: {
      zones: { "climate.office": {
        ...roundTrip.sections.zones?.["climate.office"],
        target_temp_step_alignment: "zero",
      } },
    } };
    expect(validatePortablePayload(withZeroAlignment)).toEqual({ ok: true, sections: ["zones"] });
    const withoutRetries = { ...roundTrip, model_version: 37, sections: {
      zones: { "climate.office": {
        ...roundTrip.sections.zones?.["climate.office"],
        automatic_delivery_retries: false,
      } },
    } };
    expect(validatePortablePayload(withoutRetries)).toEqual({ ok: true, sections: ["zones"] });
    const withCompatibility = { ...roundTrip, model_version: 38, sections: {
      settings: { hvac_compatibility_groups: [{
        id: "upstairs", name: "Upstairs", members: ["climate.office", "climate.bedroom"],
        enabled: true, notifications: false,
      }] },
    } };
    expect(validatePortablePayload(JSON.parse(JSON.stringify(withCompatibility)))).toEqual({ ok: true, sections: ["settings"] });
    const withOutdoorSensors = { ...roundTrip, model_version: 39, sections: {
      settings: { outdoor_sensors: { temperature_entity_id: "sensor.garden" } },
      zones: { "climate.office": { comfort: { use_global_outdoor_temperature: true } } },
    } };
    expect(validatePortablePayload(JSON.parse(JSON.stringify(withOutdoorSensors)))).toEqual({
      ok: true, sections: ["zones", "settings"],
    });
    expect(validatePortablePayload({ ...roundTrip, model_version: PORTABLE_MODEL_VERSION + 1 })).toEqual({
      ok: false,
      errorKey: "invalidImportFile",
    });
  });

  it("identifies learning entries that cannot match a managed climate", () => {
    expect(unmatchedPreconditioningLearningEntities(payload, ["climate.office"])).toEqual([
      "climate.removed",
    ]);
  });

  it("accepts raw v3 exports in either supported unit", () => {
    expect(validatePortablePayload({
      ...payload,
      model_version: 3,
      temperature_unit: "°F",
    })).toEqual({
      ok: true,
      sections: ["preconditioning_learning"],
    });
  });

  it("accepts legacy v1 temperature data as Celsius when the unit is absent", () => {
    expect(validatePortablePayload({ ...payload, model_version: 1, temperature_unit: undefined })).toEqual({
      ok: true,
      sections: ["preconditioning_learning"],
    });
  });
});


describe("profile exception import impact", () => {
  it("only reports removed Profile references or removed zone membership", async () => {
    const { portableImportRemovedProfileOverrides } = await import("../../src/velair/domain/portable");
    const data = { profile_selection: { base_profile_ids: [], base_mode_id: null, zone_profile_overrides: {
      "climate.office": "work", "climate.bedroom": "away", "climate.living": "work", "climate.default": null,
    } } } as unknown as import("../../src/velair/types").ScheduleResponse;
    const payload = { sections: { profiles: [{ key: "work", name: "Changed", zones: { "climate.office": { behavior: "normal" } } }] } };
    expect(portableImportRemovedProfileOverrides(data, payload, new Set(["profiles"])))
      .toEqual(["climate.bedroom", "climate.living"]);
    expect(portableImportRemovedProfileOverrides(data, payload, new Set(["settings"]))).toEqual([]);
    expect(portableImportRemovedProfileOverrides(data, { sections: { profiles: [] } }, new Set(["profiles"])))
      .toEqual(["climate.office", "climate.bedroom", "climate.living"]);
  });
});

it("retains model28 offset configuration and per-direction learning tags", () => {
  const current = { ...payload, model_version: 28, sections: {
    zones: { "climate.office": { preconditioning: { heating_setpoint_offset: 2, cooling_setpoint_offset: 1 } } },
    preconditioning_learning: { "climate.office": { heat: { setpoint_offset: 2, observations: [] }, cool: { setpoint_offset: 1, observations: [] } } },
  } } as unknown as VelairPortablePayload;
  const roundTrip = JSON.parse(JSON.stringify(current));
  expect(validatePortablePayload(roundTrip)).toEqual({ ok: true, sections: ["zones", "preconditioning_learning"] });
  expect(roundTrip.sections.preconditioning_learning["climate.office"].heat.setpoint_offset).toBe(2);
  expect(roundTrip.sections.zones["climate.office"].preconditioning.cooling_setpoint_offset).toBe(1);
});

it("accepts model29 minimum control margins without dropping configuration and rejects newer models", () => {
  const current = { ...payload, model_version: 29, sections: {
    zones: { "climate.office": { preconditioning: {
      room_sensor_assist_minimum_margin: 10, room_sensor_assist_max_delta: 10,
    } } },
  } } as unknown as VelairPortablePayload;
  const roundTrip = JSON.parse(JSON.stringify(current));
  expect(validatePortablePayload(roundTrip)).toEqual({ ok: true, sections: ["zones"] });
  expect(roundTrip.sections.zones["climate.office"].preconditioning).toEqual({
    room_sensor_assist_minimum_margin: 10, room_sensor_assist_max_delta: 10,
  });
  expect(validatePortablePayload({ ...roundTrip, model_version: PORTABLE_MODEL_VERSION + 1 })).toEqual({
    ok: false, errorKey: "invalidImportFile",
  });
});

it.each([null, 0, 1])("accepts model32 separate withdrawal margin %s and a target limit", withdrawal => {
  const current = { ...payload, model_version: 32, sections: {
    zones: { "climate.office": { preconditioning: {
      room_sensor_assist_minimum_margin: 2,
      room_sensor_assist_withdrawal_margin: withdrawal,
      room_sensor_assist_target_limit_enabled: true,
    } } },
  } } as unknown as VelairPortablePayload;
  const roundTrip = JSON.parse(JSON.stringify(current));
  expect(validatePortablePayload(roundTrip)).toEqual({ ok: true, sections: ["zones"] });
  expect(roundTrip.sections.zones["climate.office"].preconditioning.room_sensor_assist_withdrawal_margin).toBe(withdrawal);
  expect(roundTrip.sections.zones["climate.office"].preconditioning.room_sensor_assist_target_limit_enabled).toBe(true);
  expect(validatePortablePayload({ ...roundTrip, model_version: 31 })).toEqual({ ok: true, sections: ["zones"] });
});
