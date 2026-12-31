import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { auditCatalog, exitStatus } from "../../scripts/translation-audit.mjs";
import { auditServiceCatalog, serviceTranslationKeys } from "../../scripts/service-translation-audit.mjs";

// Requirements-first QA: these literal oracles were frozen before inspecting the
// implementation. Missing locale text permits development fallback; release
// auditing must still report it. Section descriptions are intentionally absent.
const definitions = {
  future_service: {
    name: "Future service",
    description: "Configure a managed climate.",
    fields: {
      entity_id: { required: true, example: "climate.living_room", selector: { entity: { domain: "climate" } } },
      settings: {
        name: "Settings",
        collapsed: true,
        fields: {
          hvac_mode: {
            selector: { select: { options: [{ value: "heat", label: "Heating" }, { value: "cool", label: "Cooling" }] } },
            example: { fields: { invented: { name: "Example data", description: "Never a service field" } } },
          },
        },
      },
    },
  },
  no_fields: { name: "Resume", description: "Resume scheduling." },
};

const expectedKeys = [
  "services.future_service.description",
  "services.future_service.fields.entity_id.description",
  "services.future_service.fields.entity_id.name",
  "services.future_service.fields.hvac_mode.description",
  "services.future_service.fields.hvac_mode.name",
  "services.future_service.name",
  "services.future_service.sections.settings.name",
  "services.no_fields.description",
  "services.no_fields.name",
];

const complete = {
  services: {
    future_service: {
      name: "Configurar clima",
      description: "Configura una entidad de clima gestionada.",
      fields: {
        entity_id: { name: "Entidad de clima", description: "Usa climate.living_room para el clima gestionado." },
        hvac_mode: { name: "Modo HVAC", description: "Usa heat o cool; conserva entity_id y HVAC." },
      },
      sections: { settings: { name: "Ajustes" } },
    },
    no_fields: { name: "Reanudar", description: "Reanuda la programación." },
  },
};

const clone = () => structuredClone(complete);
const issue = (findings: any[], key: string, kind = "error") =>
  expect(findings).toEqual(expect.arrayContaining([expect.objectContaining({ key, kind })]));

describe("independent service translation acceptance", () => {
  it("finds metadata-less leaves, flattens section fields, and excludes technical examples and selector options", () => {
    expect(serviceTranslationKeys(definitions)).toEqual(expectedKeys);
    expect(auditServiceCatalog(definitions, complete, { canonical: true })).toEqual([]);
    expect(auditServiceCatalog(definitions, complete)).toEqual([]);
  });

  it("detects a whole service hidden from both English and the locale", () => {
    const english = clone();
    const locale = clone();
    delete english.services.future_service;
    delete locale.services.future_service;
    // The existing English-derived audit cannot discover this omitted service.
    expect(auditCatalog(english, locale)).toEqual([]);
    const canonical = auditServiceCatalog(definitions, english, { canonical: true });
    const translated = auditServiceCatalog(definitions, locale);
    for (const key of expectedKeys.filter(key => key.startsWith("services.future_service."))) {
      issue(canonical, key);
      issue(translated, key, "pending");
    }
    expect(exitStatus(canonical)).toBe(2);
    expect(exitStatus(translated)).toBe(1);
  });

  it("detects a whole nested leaf hidden from both English and the locale", () => {
    const catalogue = clone();
    delete catalogue.services.future_service.fields.hvac_mode;
    for (const suffix of ["name", "description"]) {
      const key = `services.future_service.fields.hvac_mode.${suffix}`;
      issue(auditServiceCatalog(definitions, catalogue, { canonical: true }), key);
      issue(auditServiceCatalog(definitions, catalogue), key, "pending");
    }
  });

  it("preserves development fallback while reporting every missing release text", () => {
    const findings = auditServiceCatalog(definitions, {});
    expect(findings.map(({ key }: any) => key).sort()).toEqual(expectedKeys);
    expect(findings.every(({ kind }: any) => kind === "pending")).toBe(true);
    expect(auditCatalog(complete, {}).some(({ kind }: any) => kind === "error")).toBe(false);
    expect(exitStatus(findings)).toBe(1);
  });

  it.each([null, "", " \t\n", 42, false, [], {}])("rejects malformed present names: %j", invalid => {
    const catalogue: any = clone();
    catalogue.services.future_service.name = invalid;
    issue(auditServiceCatalog(definitions, catalogue), "services.future_service.name");
    expect(exitStatus(auditServiceCatalog(definitions, catalogue))).toBe(2);
  });

  it("rejects malformed field descriptions and section names rather than treating them as fallback", () => {
    const catalogue: any = clone();
    catalogue.services.future_service.fields.entity_id.description = {};
    catalogue.services.future_service.sections.settings.name = "  ";
    const findings = auditServiceCatalog(definitions, catalogue);
    issue(findings, "services.future_service.fields.entity_id.description");
    issue(findings, "services.future_service.sections.settings.name");
  });

  it.each([null, "invalid", false, [], 42])("rejects a malformed present service mapping: %j", invalid => {
    const catalogue: any = clone();
    catalogue.services.future_service = invalid;
    expect(exitStatus(auditServiceCatalog(definitions, catalogue))).toBe(2);
  });

  it("rejects malformed present services, fields, and sections containers", () => {
    for (const invalid of [null, "", false, [], 42]) {
      expect(exitStatus(auditServiceCatalog(definitions, { services: invalid }))).toBe(2);
      const badFields: any = clone();
      badFields.services.future_service.fields = invalid;
      expect(exitStatus(auditServiceCatalog(definitions, badFields))).toBe(2);
      const badSections: any = clone();
      badSections.services.future_service.sections = invalid;
      expect(exitStatus(auditServiceCatalog(definitions, badSections))).toBe(2);
    }
  });

  // Post-inspection HA schema clarification: fallback may omit mappings, but a
  // present mapping still needs every name required by Home Assistant's schema.
  it("rejects missing mandatory metadata on present mappings while permitting omitted field descriptions", () => {
    for (const [mapping, key] of [
      ["serviceName", "services.future_service.name"],
      ["serviceDescription", "services.future_service.description"],
      ["fieldName", "services.future_service.fields.entity_id.name"],
      ["sectionName", "services.future_service.sections.settings.name"],
    ]) {
      const catalogue: any = clone();
      if (mapping === "serviceName") delete catalogue.services.future_service.name;
      if (mapping === "serviceDescription") delete catalogue.services.future_service.description;
      if (mapping === "fieldName") delete catalogue.services.future_service.fields.entity_id.name;
      if (mapping === "sectionName") delete catalogue.services.future_service.sections.settings.name;
      issue(auditServiceCatalog(definitions, catalogue), key);
    }
    const catalogue: any = clone();
    delete catalogue.services.future_service.fields.entity_id.description;
    const findings = auditServiceCatalog(definitions, catalogue);
    issue(findings, "services.future_service.fields.entity_id.description", "pending");
    expect(exitStatus(findings)).toBe(1);
  });

  it("treats a null or empty YAML leaf as a field requiring both texts", () => {
    const keys = serviceTranslationKeys({ bare: { fields: { first: null, second: {} } } });
    expect(keys).toEqual([
      "services.bare.description",
      "services.bare.fields.first.description",
      "services.bare.fields.first.name",
      "services.bare.fields.second.description",
      "services.bare.fields.second.name",
      "services.bare.name",
    ]);
  });

  it("requires only section names, including sections inside sections", () => {
    expect(serviceTranslationKeys({ grouped: { fields: { outer: { fields: { inner: { fields: { target: {} } } } } } } })).toEqual([
      "services.grouped.description",
      "services.grouped.fields.target.description",
      "services.grouped.fields.target.name",
      "services.grouped.name",
      "services.grouped.sections.inner.name",
      "services.grouped.sections.outer.name",
    ]);
  });

  // Post-inspection contract clarification from the official HA schema: section
  // descriptions are optional, but existing user-facing YAML descriptions count.
  it("includes an explicitly provided section description without inventing one", () => {
    expect(serviceTranslationKeys({ grouped: { fields: { settings: { name: "Settings", description: "Advanced options.", fields: { target: {} } } } } })).toEqual([
      "services.grouped.description",
      "services.grouped.fields.target.description",
      "services.grouped.fields.target.name",
      "services.grouped.name",
      "services.grouped.sections.settings.description",
      "services.grouped.sections.settings.name",
    ]);
  });

  it("rejects obsolete canonical service, field, and section mappings", () => {
    const catalogue: any = clone();
    catalogue.services.obsolete_service = { name: "Old", description: "Old" };
    catalogue.services.future_service.fields.obsolete_field = { name: "Old", description: "Old" };
    catalogue.services.future_service.sections.obsolete_section = { name: "Old" };
    const findings = auditServiceCatalog(definitions, catalogue, { canonical: true });
    for (const path of ["services.obsolete_service", "services.future_service.fields.obsolete_field", "services.future_service.sections.obsolete_section"]) {
      expect(findings.some(({ key, kind }: any) => kind === "error" && (key === path || key.startsWith(`${path}.`))), path).toBe(true);
    }
  });

  it("preserves placeholder multiplicity and semantic-review blockers alongside coverage", () => {
    const source = { services: { action: { name: "Set {zone}", description: "Cool {zone}; report {zone}." } } };
    const oldSource = { services: { action: { name: "Set {zone}", description: "Heat {zone}; report {zone}." } } };
    const stale = { services: { action: { name: "Ajustar {zone}", description: "Calentar {zone}; informar {zone}." } } };
    issue(auditCatalog(source, stale, oldSource, stale), "services.action.description", "review");
    expect(exitStatus(auditCatalog(source, stale, oldSource, stale))).toBe(1);
    const missingPlaceholder = { services: { action: { name: "Ajustar {zone}", description: "Enfriar {zone}." } } };
    issue(auditCatalog(source, missingPlaceholder), "services.action.description");
    const renamedPlaceholder = { services: { action: { name: "Ajustar {zona}", description: "Enfriar {zone}; informar {zone}." } } };
    issue(auditCatalog(source, renamedPlaceholder), "services.action.name");
  });

  it("accepts unchanged technical identifiers and English-equal HVAC labels", () => {
    const source = { services: { action: { name: "HVAC", description: "Use heat and cool with entity_id." } } };
    const locale = { services: { action: { name: "HVAC", description: "Usa heat y cool con entity_id." } } };
    expect(auditCatalog(source, locale)).toEqual([]);
  });

  it("checks shipped English against actual YAML rather than only against locale key sets", () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
    const actualDefinitions = parse(readFileSync(resolve(root, "custom_components/velair/services.yaml"), "utf8"));
    const english = JSON.parse(readFileSync(resolve(root, "custom_components/velair/translations/en.json"), "utf8"));
    expect(auditServiceCatalog(actualDefinitions, english, { canonical: true })).toEqual([]);
  });

  it("wires YAML-only omissions into the release CLI even when English and locale agree", async () => {
    const originalArgs = process.argv;
    const originalExitCode = process.exitCode;
    const output: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((...values) => output.push(values.join(" ")));
    const error = vi.spyOn(console, "error").mockImplementation((...values) => output.push(values.join(" ")));
    vi.resetModules();
    vi.doMock("node:fs", () => ({
      readFileSync(path: string) {
        const normalized = String(path).replaceAll("\\", "/");
        if (normalized.endsWith("/services.yaml")) return "hidden_service:\n  fields:\n    hidden_field: {}\n";
        if (normalized.includes("/frontend/src/velair/translations/")) return "export const fixture = {};";
        if (normalized.includes("/custom_components/velair/translations/")) return "{}";
        throw new Error(`Unexpected fixture read: ${normalized}`);
      },
      readdirSync(path: string) {
        return String(path).replaceAll("\\", "/").includes("/frontend/") ? ["en.ts", "es.ts"] : ["en.json", "es.json"];
      },
    }));
    vi.doMock("node:child_process", () => ({
      execFileSync(_command: string, args: string[]) {
        if (args[0] === "rev-parse") return "fixture-commit";
        if (args[0] === "ls-tree") {
          const directory = args.at(-1)!.replace(/\/$/, "");
          return `${directory}/en${directory.startsWith("frontend/") ? ".ts" : ".json"}\n${directory}/es${directory.startsWith("frontend/") ? ".ts" : ".json"}\n`;
        }
        if (args[0] === "show") return args[1].endsWith(".ts") ? "export const fixture = {};" : "{}";
        throw new Error(`Unexpected fixture git command: ${args.join(" ")}`);
      },
    }));
    try {
      process.argv = [process.execPath, "check-translations.mjs", "--base", "v-independent-fixture"];
      process.exitCode = 0;
      await import("../../scripts/check-translations.mjs");
      expect(process.exitCode).toBe(2);
      expect(output.join("\n")).toContain("services.hidden_service.name");
      expect(output.join("\n")).toContain("services.hidden_service.fields.hidden_field.name");
      expect(output.join("\n")).toContain("services.hidden_service.fields.hidden_field.description");
    } finally {
      process.argv = originalArgs;
      process.exitCode = originalExitCode;
      vi.doUnmock("node:fs");
      vi.doUnmock("node:child_process");
      vi.resetModules();
      log.mockRestore();
      error.mockRestore();
    }
  });
});
