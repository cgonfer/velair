"""Detached configuration resources prepared at the scheduler commit boundary."""
from __future__ import annotations
from copy import deepcopy
from .day_layouts import validate_day_layout_references
from .schedule_issues import TemperatureLimitError, reported_limits, target_issues
from .schedule_resources import resolution_metadata, resolve_week, resource_usages


class PreparedConfiguration:
    """Publish configuration resources without resolving them from readers."""

    def __init__(self):
        self._resources = None
        self.generation = 0

    def rebuild(self, owner):
        """Build privately and replace one complete publication atomically."""
        data = owner._data
        diagnostics = []
        issues = []
        limits = {entity: reported_limits(owner, entity) for entity in data["zones"]}
        try:
            validate_day_layout_references(data)
        except (ValueError, TypeError, KeyError) as err:
            diagnostics.append({"source": "day_layout", "code": getattr(err, "code", "incompatible_configuration"), "message": str(err)})
        metadata = {"default": {}, "profiles": {}}
        resolved_templates = {}
        for template in data.get("templates", []):
            resolved_templates[template["key"]] = owner._resolved_template_blocks_safe(template)
            if resolved_templates[template["key"]] is None:
                diagnostics.append({"source": "template", "template_key": template["key"], "code": "incompatible_configuration", "message": "Template settings contain invalid configuration or references"})

        def resolve(destination, zone):
            entity = destination["entity_id"]
            try:
                requested = resolve_week(data, zone)
                try:
                    week = owner._resolved_resource_week(data, entity, zone)
                except ValueError as err:
                    # A linked week can fail before returning any blocks.
                    # Preserve other failures alongside the precise target
                    # issues, even when they occur earlier in the week.
                    if not isinstance(err, TemperatureLimitError):
                        diagnostics.append({**destination, "code": getattr(err, "code", "incompatible_configuration"), "message": str(err)})
                    week = None
                details = resolution_metadata(
                    data, zone, week if week is not None else requested, requested=requested
                )
                if limits[entity] is not None:
                    issues.extend(target_issues(destination, requested, details, limits[entity]))
                if week is None:
                    return None
                target = metadata["default"] if destination["source"] == "default" else metadata["profiles"].setdefault(destination["profile_key"], {})
                target[entity] = details
                return week
            except (ValueError, KeyError, TypeError, AttributeError) as err:
                diagnostics.append({**destination, "code": getattr(err, "code", "incompatible_configuration"), "message": str(err)})
                return None
        defaults = {entity: resolve({"source": "default", "entity_id": entity}, zone) for entity, zone in data["zones"].items()}
        profiles = {profile["key"]: {entity: resolve({"source": "profile", "profile_key": profile["key"], "entity_id": entity}, zone) for entity, zone in profile["zones"].items() if zone["behavior"] == "schedule"} for profile in data.get("profiles", [])}
        resources = {
            "effective_schedules": {entity: owner._effective_schedule(entity, zone) for entity, zone in data["zones"].items()},
            "block_presets": data.get("block_presets", []),
            "resolved_template_blocks": resolved_templates,
            "configuration_revision": data.get("configuration_revision", 0),
            "resource_usages": resource_usages(data),
            "resolved_default_schedules": defaults,
            "resolved_profile_schedules": profiles,
            "resolved_block_metadata": metadata,
            "resource_diagnostics": diagnostics,
            "schedule_issues": issues,
        }
        self._resources = deepcopy(resources)
        self.generation += 1

    def publish_preset_appearance(self, presets, revision):
        """Publish the library while retaining the resolved schedule generation."""
        self._resources.update(
            block_presets=deepcopy(presets),
            configuration_revision=revision,
        )

    def publish_revision(self, revision: int) -> None:
        """Advance the revision when the saved setting leaves schedules unchanged."""
        self._resources["configuration_revision"] = revision

    def snapshot(self):
        """Return a defensive copy without consulting storage or HA."""
        if self._resources is None:
            raise RuntimeError("Configuration resources have not been prepared")
        return deepcopy(self._resources)

    def preset_context(self, entity_id, weekday, start, *, profile_id=None):
        """Read compact preset provenance from the committed configuration."""
        if self._resources is None:
            return {}
        metadata = self._resources["resolved_block_metadata"]
        zones = (metadata["default"] if profile_id is None
                 else metadata["profiles"].get(profile_id, {}))
        block = next((item for item in zones.get(entity_id, {}).get(weekday, [])
                      if item["start"] == start), None)
        if block is None or "preset_key" not in block:
            return {}
        preset = next((item for item in self._resources["block_presets"]
                       if item["key"] == block["preset_key"]), None)
        if preset is None:
            return {}
        return {"preset_key": preset["key"], "preset_name": preset["name"]}
