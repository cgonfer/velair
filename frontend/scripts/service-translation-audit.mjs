const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

// Home Assistant flattens section fields but translates section labels separately.
function serviceRequirements(definitions) {
  if (!object(definitions)) throw new Error("services.yaml: expected a service mapping");
  const requirements = [];
  const services = new Map();
  const add = (key, requiredByHA = true) => requirements.push({ key, requiredByHA });
  for (const [serviceId, definition] of Object.entries(definitions)) {
    if (!object(definition)) throw new Error(`services.yaml: ${serviceId} must be an object`);
    const prefix = `services.${serviceId}`;
    const model = { fields: new Set(), sections: new Set() };
    services.set(serviceId, model);
    add(`${prefix}.name`);
    add(`${prefix}.description`);
    function fields(values) {
      if (values === undefined) return;
      if (!object(values)) throw new Error(`services.yaml: ${serviceId} fields must be an object`);
      for (const [id, value] of Object.entries(values)) {
        if (value !== null && !object(value)) throw new Error(`services.yaml: ${serviceId}.${id} must be an object`);
        if (value && Object.hasOwn(value, "fields")) {
          if (model.sections.has(id)) throw new Error(`services.yaml: duplicate section ${serviceId}.${id}`);
          model.sections.add(id);
          add(`${prefix}.sections.${id}.name`);
          if (Object.hasOwn(value, "description")) add(`${prefix}.sections.${id}.description`, false);
          fields(value.fields);
        } else {
          if (model.fields.has(id)) throw new Error(`services.yaml: duplicate field ${serviceId}.${id}`);
          model.fields.add(id);
          add(`${prefix}.fields.${id}.name`);
          // HA permits omitted field descriptions; complete release coverage does not.
          add(`${prefix}.fields.${id}.description`, false);
        }
      }
    }
    fields(definition.fields);
  }
  return { requirements: requirements.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0), services };
}

export function serviceTranslationKeys(definitions) {
  return serviceRequirements(definitions).requirements.map(({ key }) => key);
}

function lookup(catalogue, path) {
  let value = catalogue;
  for (const part of path.split(".")) {
    if (!object(value) || !Object.hasOwn(value, part)) return { present: false };
    value = value[part];
  }
  return { present: true, value };
}

export function auditServiceCatalog(definitions, catalogue, { canonical = false } = {}) {
  const { requirements, services } = serviceRequirements(definitions);
  const findings = [];
  const error = (key, reason) => findings.push({ kind: "error", key, reason });
  if (!object(catalogue)) return [{ kind: "error", key: "catalog", reason: "expected a catalogue object" }];
  function mapping(value, key) {
    if (object(value)) return true;
    error(key, "expected a translation mapping");
    return false;
  }
  if (Object.hasOwn(catalogue, "services") && mapping(catalogue.services, "services")) {
    for (const [serviceId, service] of Object.entries(catalogue.services)) {
      const prefix = `services.${serviceId}`;
      const model = services.get(serviceId);
      if (!model) {
        error(prefix, "service is not declared in services.yaml");
        continue;
      }
      if (!mapping(service, prefix)) continue;
      for (const group of ["fields", "sections"]) {
        if (!Object.hasOwn(service, group) || !mapping(service[group], `${prefix}.${group}`)) continue;
        for (const [id, metadata] of Object.entries(service[group])) {
          const path = `${prefix}.${group}.${id}`;
          if (!model[group].has(id)) error(path, `${group === "fields" ? "field" : "section"} is not declared in services.yaml`);
          else mapping(metadata, path);
        }
      }
    }
  }
  for (const { key, requiredByHA } of requirements) {
    const result = lookup(catalogue, key);
    if (!result.present) {
      const parent = key.slice(0, key.lastIndexOf("."));
      const invalidPresentEntry = requiredByHA && lookup(catalogue, parent).present;
      findings.push({
        kind: canonical || invalidPresentEntry ? "error" : "pending", key,
        reason: invalidPresentEntry ? "required metadata missing from a present translation entry" : "missing service text required by services.yaml",
      });
    } else if (typeof result.value !== "string" || !result.value.trim()) {
      error(key, "service text must be a non-empty string");
    }
  }
  return findings;
}
