# Automation Events
<!-- velair-docs:start -->
Translations: [English original](automation-events.md) · [Español](automation-events.es.md) · [Français](automation-events.fr.md) · [Deutsch](automation-events.de.md) · [Italiano](automation-events.it.md) · [Nederlands](automation-events.nl.md) · [Polski](automation-events.pl.md) · [Português (Brasil)](automation-events.pt-br.md) · [Português (Portugal)](automation-events.pt-pt.md) · [Русский](automation-events.ru.md) · [Translation status](../translation-status.md)

---
<!-- velair-docs:end -->

Velair emits raw, transient Home Assistant events for runtime changes. The raw
event-bus payload exists only while Home Assistant delivers it; Velair does not
provide an event archive or replay API. Opening or refreshing the Velair panel
does not emit these events.

Diagnostics is separate. For enabled categories it can retain a sanitized
summary of selected events in a bounded in-memory history of at most 100
entries. That history is cleared whenever Velair or Home Assistant restarts, is
not Recorder history, and does not change or extend the lifetime of the
original automation event.

All events use:

```yaml
event_type: velair_event
```

Filter `event_data.event` and, for zone events, `event_data.entity_id`:

```yaml
triggers:
  - trigger: event
    event_type: velair_event
    event_data:
      event: climate_target_applied
      entity_id: climate.living_room
```

Every payload contains `domain: velair` and one of the event names below.

## External Climate Change Detected

`external_climate_change_detected` is emitted when a managed climate changes
HVAC mode or setpoint and the change cannot be attributed to a Velair climate
action. It is observational: `non-Velair` does not necessarily mean a person,
because a remote or another automation may be the source.

Detection covers `hvac_mode`, scalar `temperature`, and native
`target_temp_low`/`target_temp_high`. Environmental readings and fan, preset,
swing, or humidity options do not produce this event. Transitions to or from
`unknown` and `unavailable` are ignored. See
[External Changes and Manual Adjustment](manual-control.md) for the attribution
model, limitations, policies, and complete timelines.

```yaml
domain: velair
event: external_climate_change_detected
entity_id: climate.living_room
changed_fields: [hvac_mode, temperature]
previous:
  hvac_mode: "off"
  temperature: 24
current:
  hvac_mode: "cool"
  temperature: 23
policy: keep_automatic
```

`policy` is the policy that governs the change. During an active Manual
adjustment it remains that session's policy even if the future default in
Settings has since changed. `keep_automatic` means Velair did not create Manual
adjustment and instead re-resolved its current authority. Therefore that
detection does not have a matching `zone_control_changed` entry event.

`zone_control_changed` is emitted when the zone enters Manual adjustment or
returns to automatic control. Its `control_mode` is `manual` or `automatic` and
is deliberately separate from Velair Mode Manual.

```yaml
domain: velair
event: zone_control_changed
entity_id: climate.living_room
control_mode: manual
previous_control_mode: automatic
policy: for_duration
source: external_change
duration_minutes: 60
started_at: "2026-08-20T18:00:00+02:00"
until: "2026-08-20T19:00:00+02:00"
```

`source` is `external_change` when an outside adjustment created the session
and `explicit` when the panel or `velair.enter_manual_adjustment` captured the
live climate state. `duration_minutes` is present only for `for_duration`.

An `until_resumed` entry omits `until`. The automatic exit payload contains
`reason: expired`; an explicit exit contains `reason: resumed`. Exiting Manual
adjustment does not remove any independent pause reason that may still block
physical schedule delivery.

The equivalent service actions are:

```yaml
action: velair.set_external_change_policy
data:
  entity_id: climate.living_room
  policy: for_duration
  duration_minutes: 60
```

```yaml
action: velair.resume_automatic_control
data:
  entity_id: climate.living_room
```

## Diagnostic Issue Changed

`diagnostic_issue_changed` is emitted when a verifiable diagnostic issue is
detected or resolved. Velair establishes the issues present at startup as a
baseline, so restarting Home Assistant does not emit a burst of already-active
issues. Unchanged issues are deduplicated.

The issue identity consists of `code`, an optional managed climate
`entity_id`, and an optional sensor `purpose`. The payload contains no raw
exception message, Profile/Mode/pause identifier, or inferred cause. `change`
is `detected` or `resolved`; `severity` is `warning` or `error`.

```yaml
domain: velair
event: diagnostic_issue_changed
change: detected
severity: error
code: delivery_exhausted
entity_id: climate.living_room
```

For example, notify whenever Velair detects a new error:

```yaml
alias: Notify about new Velair errors
triggers:
  - trigger: event
    event_type: velair_event
    event_data:
      event: diagnostic_issue_changed
      change: detected
      severity: error
actions:
  - action: notify.notify
    data:
      message: "Velair detected an error. Open Diagnostics for details."
```

For aggregate health, use the **Diagnostics status** sensor instead. Its entity
ID can be changed in Home Assistant, so select it from the automation editor:

```yaml
triggers:
  - trigger: state
    entity_id: sensor.velair_diagnostics_status
    to: "error"
```

## Profile Changed

`profile_changed` is emitted after a different base set of climate profiles, or
Default base schedules, has been persisted. Directly selecting the same active set
can move the native Mode entity to Manual, but emits no `profile_changed` event
because the effective profiles did not change.

```yaml
domain: velair
event: profile_changed
profile_ids:
  - away
  - bedrooms
previous_profile_ids: []
source: select
```

`source` identifies where the effective selection originated. Public values are
`panel`, `service`, and `select`; internal lifecycle operations may publish a
more specific value such as `profile_deleted` or `mode_updated`.
The ordered ID lists describe the new and previous base sets. An empty
`profile_ids` list represents a Default base; zone exceptions may still exist.
This compatibility event does not report changes only to exceptions. Use
`selection_changed` for the complete selection and effective room ownership.

For example, this automation reacts when the Profile with ID `away` becomes
part of the active set:

```yaml
alias: Notify when Away profile becomes active
triggers:
  - trigger: event
    event_type: velair_event
    event_data:
      event: profile_changed
conditions:
  - condition: template
    value_template: "{{ 'away' in trigger.event.data.profile_ids }}"
actions:
  - action: notify.notify
    data:
      message: Away profile is active
```

To react when the base returns to Default schedules, use a template condition
that checks `trigger.event.data.profile_ids == []`. Check the complete selection
to distinguish a Default base with exceptions from Default in every room.

## Profile Selection Changed

`selection_changed` reports changes to the base, its Mode association, or zone
exceptions after persistence. It uses the same `velair_event` envelope:

```yaml
domain: velair
event: selection_changed
selection:
  base_profile_ids: [winter]
  base_mode_id: winter-mode
  zone_profile_overrides:
    climate.office: remote_work
    climate.guest_room: null
previous_selection:
  base_profile_ids: [winter]
  base_mode_id: winter-mode
  zone_profile_overrides: {}
effective_zone_profiles:
  climate.office: remote_work
  climate.living_room: winter
  climate.guest_room: null
source: service
```

An absent override inherits the base; a present null explicitly uses Default.
Effective ownership describes each room, including Profiles applied partially.
It is not a receipt of successful physical device delivery. An unchanged
selection does not emit a duplicate event. Editing referenced schedules can
change climate behavior without changing selection IDs; schedule updates retain
their normal API update notifications.

## Scheduler Mode Changed

`scheduler_mode_changed` is emitted when the global mode or pause expiry changes,
including automatic expiry. Repeating the same mode and expiry does not emit it.

```yaml
domain: velair
event: scheduler_mode_changed
mode: paused
previous_mode: auto
paused_until: "2026-07-09T18:30:00+02:00"
paused_started_at: "2026-07-09T17:00:00+02:00"
```

## Climate Target Applied

`climate_target_applied` is emitted after Velair applies a scheduled target,
mode-only action, option-only action, turn-off action, restored schedule,
startup schedule, or `velair.set_temperature` / `velair.set_hvac_mode`
service call.
Unsupported optional settings are omitted.

```yaml
domain: velair
event: climate_target_applied
entity_id: climate.bedroom
action: set_temperature
temperature: 23
hvac_mode: cool
fan_mode: low
preset_mode: sleep
swing_mode: off
swing_horizontal_mode: center
humidity: 50
weekday: thursday
start: "22:30"
target_when: "2026-07-09T22:30:00+02:00"
source: scheduled_event
```

Common `source` values are `scheduled_event`, `current_schedule`,
`schedule_saved`, `scheduler_resumed`, `startup`, `service_set_temperature`,
`service_set_hvac_mode`, `boost_ended`, `zone_paused`, `zone_resumed`, and
`zone_pause_expired`.

For a range target, `temperature` is omitted and the event contains both limits:

```yaml
target_temp_low: 20
target_temp_high: 24
hvac_mode: heat_cool
```

For a mode-only block, `action` is `set_hvac_mode`, `hvac_mode` is the
mode Velair applied, and all temperature target fields are omitted. This lets
automations distinguish a mode handoff from a target change.
The same payload shape is used by `velair.set_hvac_mode`, with
`source: service_set_hvac_mode` and without schedule-only `weekday` or `start`
fields.

For an option-only block, `action` is `set_climate_options`. The event includes
the applied optional fields, such as `preset_mode` or `fan_mode`, and omits
temperature targets and `hvac_mode`. These blocks do not turn on a climate that
is off.

## Preconditioning Plan Updated

`preconditioning_plan_updated` is emitted when a new early-start plan is
published or any of its calculation inputs or results change. Identical
recalculations are deduplicated. Planning during startup can emit this event;
calculating data only for a panel response does not.

```yaml
domain: velair
event: preconditioning_plan_updated
entity_id: climate.living_room
scheduled_when: "2026-01-15T07:00:00+01:00"
preconditioning_when: "2026-01-15T05:35:00+01:00"
lead_minutes: 85
direction: heat
target_kind: scalar
target_boundary: temperature
boundary_temperature: 21
target_temperature: 21
current_temperature: 17.8
temperature_delta: 3.2
hvac_mode: heat
preset_mode: comfort
model_source: history
complete_sample_count: 12
partial_sample_count: 3
invalid_sample_count: 1
similar_sample_count: 15
comfort_percentile: 90
used_outdoor_temperature: true
outdoor_temperature: -1.5
weekday: thursday
start: "07:00"
preconditioning_diagnostics:
  direction: heat
  target_kind: scalar
  target_boundary: temperature
  boundary_temperature: 21
  current_temperature: 17.8
  delta_temperature: 3.2
  complete_sample_count: 12
  partial_sample_count: 3
  invalid_sample_count: 1
  similar_sample_count: 15
  comfort_percentile: 90
  complete_rate_minutes_per_degree: 23.4
  complete_estimate_minutes: 74.88
  partial_floor_minutes: 82
  combined_estimate_minutes: 82
  rounded_estimate_minutes: 85
  final_lead_minutes: 85
  limited_by_min_start: false
  limited_by_max_lead: false
  source: history
  used_outdoor_temperature: true
  initial_model_lead_minutes: 110
```

For a native range plan, `target_temperature` is `null` and the payload includes
the complete `target_temp_low` and `target_temp_high` pair. `target_kind` is
`range`, `target_boundary` is `low` or `high`, and `boundary_temperature` is the
single effective boundary used by the predictor. `temperature_delta` is measured
against that boundary. Scalar plans keep `target_kind: scalar` and
`target_boundary: temperature`.

For example, a heating prediction for a `20–24 °C` range includes:

```yaml
direction: heat
target_kind: range
target_boundary: low
boundary_temperature: 20
target_temperature: null
target_temp_low: 20
target_temp_high: 24
current_temperature: 18
temperature_delta: 2
hvac_mode: heat_cool
```

## Preconditioning Plan Cancelled

`preconditioning_plan_cancelled` is emitted once when a previously published
plan no longer exists, for example after a schedule edit, a smaller temperature
gap, disabling preconditioning, or leaving automatic mode. It repeats the last
published plan so an automation can identify what was cancelled.

```yaml
domain: velair
event: preconditioning_plan_cancelled
entity_id: climate.living_room
scheduled_when: "2026-01-15T07:00:00+01:00"
preconditioning_when: "2026-01-15T05:35:00+01:00"
lead_minutes: 85
direction: heat
target_kind: scalar
target_boundary: temperature
boundary_temperature: 21
target_temperature: 21
current_temperature: 17.8
temperature_delta: 3.2
hvac_mode: heat
preset_mode: comfort
model_source: history
complete_sample_count: 12
partial_sample_count: 3
invalid_sample_count: 1
similar_sample_count: 15
comfort_percentile: 90
used_outdoor_temperature: true
outdoor_temperature: -1.5
weekday: thursday
start: "07:00"
preconditioning_diagnostics:
  direction: heat
  target_kind: scalar
  target_boundary: temperature
  boundary_temperature: 21
  current_temperature: 17.8
  delta_temperature: 3.2
  complete_sample_count: 12
  partial_sample_count: 3
  invalid_sample_count: 1
  similar_sample_count: 15
  comfort_percentile: 90
  complete_rate_minutes_per_degree: 23.4
  complete_estimate_minutes: 74.88
  partial_floor_minutes: 82
  combined_estimate_minutes: 82
  rounded_estimate_minutes: 85
  final_lead_minutes: 85
  limited_by_min_start: false
  limited_by_max_lead: false
  source: history
  used_outdoor_temperature: true
  initial_model_lead_minutes: 110
reason: no_longer_planned
```

`reason` is `no_longer_planned` when recalculation removes one plan and
`scheduler_not_auto` when pausing or stopping automatic scheduling.

## Preconditioning Observation Recorded

`preconditioning_observation_recorded` is emitted after a learning observation
has been validated, trimmed to the configured history size, and persisted.
`quality` can be `complete`, `partial`, or `invalid`.

```yaml
domain: velair
event: preconditioning_observation_recorded
entity_id: climate.living_room
direction: heat
created_at: "2026-01-15T06:52:00+01:00"
scheduled_time: "2026-01-15T07:00:00+01:00"
start_time: "2026-01-15T05:35:00+01:00"
target_temp: 21
initial_temp: 17.8
observed_temp: 20.8
outdoor_temp_start: -2.1
outdoor_temp_target: -1.5
temperature_source: room_sensor
room_temperature_entity_id: sensor.living_room_temperature
delta_t: 3.2
startup_minutes: 85
reached: true
minutes_to_reach: 77
quality: complete
status: complete
reason: target_reached
minimum_delta_temperature: 0.3
max_lead_minutes: 1440
minutes_observed: 77
crossing_minutes: -8
comfort_status: unknown
stored_sample_count: 16
```

Here the room reached the threshold eight minutes early. Comfort at 07:00 is still unknown. A later passive check can update the stored observation without emitting this event again.

An invalid observation also includes `invalid_reason`.

## Comfort Assessment Changed

`comfort_assessment_changed` is emitted when `condition`, `air_quality`,
`data_quality`, `data_issues`, or an enabled derived metric's semantic state
changes. Semantic state includes availability, source, entity, unit, issues,
and condition. Numeric movement in base or derived readings still refreshes the
Velair UI and sensor attributes without emitting another automation event. This
does not flood the event bus.

```yaml
domain: velair
event: comfort_assessment_changed
entity_id: climate.office
condition: hot_and_humid
air_quality: elevated
data_quality: complete
data_issues: []
range_summary:
  status: mixed
  thermal_relation: mixed
  positions:
    temperature: above
    humidity: above
    humidex: within
previous_range_summary:
  status: outside_range
  thermal_relation: aligned
  positions:
    temperature: above
    humidity: above
    humidex: above
range_summary_changed: true
range_status_changed: true
temperature:
  metric: temperature
  availability: current
  freshness: reported
  condition: hot
  source: sensor
  entity_id: sensor.office_temperature
  value: 27.1
  min: 20
  max: 24
humidity:
  metric: humidity
  availability: current
  freshness: reported
  condition: humid
  source: sensor
  entity_id: sensor.office_humidity
  value: 67
  min: 40
  max: 60
comfort_zone:
  model: temperature_aware
  temperature_min: 20
  temperature_max: 24
  points:
    - temperature: 20
      humidity_min: 40
      humidity_max: 60
    - temperature: 24
      humidity_min: 35
      humidity_max: 50
  effective_humidity_range:
    temperature: 27.1
    minimum: 35
    maximum: 50
co2:
  metric: co2
  availability: current
  condition: elevated
  source: sensor
  entity_id: sensor.office_co2
  value: 1180
  attention: 1000
  max: 1500
derived_metrics:
  humidex:
    metric: humidex
    availability: current
    condition: null
    source: velair
    entity_id: null
    value: 23.8
    unit: null
    temperature_range_position: within
    issues: []
    input_entity_ids:
      - sensor.office_temperature
      - sensor.office_humidity
  dew_point:
    metric: dew_point
    availability: current
    condition: null
    source: velair
    entity_id: null
    value: 15.1
    unit: °C
    issues: []
    input_entity_ids:
      - sensor.office_temperature
      - sensor.office_humidity
outdoor:
  enabled: true
  data_quality: complete
  data_issues: []
  temperature:
    metric: outdoor_temperature
    availability: current
    source: sensor
    entity_id: sensor.outdoor_temperature
    value: 18
    unit: °C
  humidity:
    metric: outdoor_humidity
    availability: current
    source: sensor
    entity_id: sensor.outdoor_humidity
    value: 55
    unit: "%"
  indoor_absolute_humidity:
    metric: indoor_absolute_humidity
    availability: current
    source: velair
    entity_id: null
    value: 12.7
    unit: g/m³
    input_entity_ids:
      - sensor.office_temperature
      - sensor.office_humidity
  absolute_humidity:
    metric: outdoor_absolute_humidity
    availability: current
    source: velair
    entity_id: null
    value: 8.5
    unit: g/m³
    input_entity_ids:
      - sensor.outdoor_temperature
      - sensor.outdoor_humidity
  guidance_thresholds:
    temperature_delta: 1
    temperature_unit: °C
    humidity_delta_percentage_points: 5
    absolute_humidity_delta_g_m3: 1
  comparison:
    temperature:
      availability: current
      delta: -9.1
      effect: cooler
      potential: cooling
      blocked_by: []
    humidity:
      availability: current
      absolute_humidity_delta: -4.2
      equivalent_indoor_relative_humidity: 43
      equivalent_indoor_relative_humidity_delta: -24
      effect: drier
      potential: drying
      blocked_by: []
insights:
  - code: co2_elevated
    kind: context
    tone: attention
    metrics:
      - co2
  - code: ventilation_may_help_cool
    kind: context
    tone: cool
    metrics:
      - temperature
      - outdoor
ventilation_opportunity:
  state: comfort_possible
  evaluation_scope: temperature_and_humidity
  potential_effects:
    - cooling
    - drying
  blocked_by: []
  reason: outdoor_conditions_within_comfort
```

The range fields are intended for simple automations without replacing the
compatible physical `condition` field:

For current-state templates and state triggers, see the complete
[Environmental Condition entity contract](zone-sensors.md#environmental-condition).
Use this event when the previous value or the exact transition matters.

| `status` | Meaning |
| --- | --- |
| `within_range` | Every usable monitored value is inside its configured range. |
| `outside_range` | At least one usable monitored value is outside its configured range, with temperature and Humidex aligned when both are enabled. |
| `mixed` | Current temperature and Humidex occupy different range positions. |
| `unavailable` | A required monitored value, or enabled Humidex, cannot currently be evaluated. |

| `thermal_relation` | Meaning |
| --- | --- |
| `aligned` | Current temperature and Humidex have the same position. |
| `mixed` | Current temperature and Humidex have different positions. |
| `not_evaluated` | Humidex is disabled. |
| `unavailable` | Temperature or enabled Humidex cannot currently be evaluated. |

Each entry in `positions` is `below`, `within`, `above`, or `null`. The event
also includes the previous complete summary. `range_summary_changed` reports
any status, thermal-relation, or position change;
`range_status_changed` reports only an aggregate `status` change. Both flags
are `false` when another part of the Comfort assessment caused the event.

`comfort_zone` uses the managed climate's temperature unit. Its effective range
is the same one used by the humidity condition and outdoor guidance. With the
Guided or custom temperature-aware model it is `null` when temperature cannot be evaluated, so
automations should not substitute the legacy fixed humidity limits.
Ordinary numeric movement of that range updates entity attributes and the API
without emitting an event unless a documented semantic result also changes.
The event also carries the current `ventilation_opportunity`. Changes to its
state, scope, effects, blockers, or reason are semantic; numeric outdoor churn
that leaves those fields unchanged does not emit another event.

For example, this automation reacts only when a zone newly moves outside its
configured ranges:

```yaml
automation:
  - alias: "Velair office outside configured ranges"
    triggers:
      - trigger: event
        event_type: velair_event
        event_data:
          domain: velair
          event: comfort_assessment_changed
          entity_id: climate.office
    conditions:
      - condition: template
        value_template: >-
          {{ trigger.event.data.range_status_changed
             and trigger.event.data.range_summary.status == 'outside_range' }}
    actions:
      - action: notify.notify
        data:
          message: "The office moved outside its configured Comfort ranges."
```

`insights` is an ordered, runtime-only interpretation of current indoor data.
Its fields are stable identifiers rather than localized prose. A semantic
insight change can emit this event; stale, missing, or invalid readings do not
produce an insight. The payload contains the complete current list, including
`insights: []` when the final contextual insight disappears. The existing
`condition` field remains the assessment summary and is not duplicated as an
insight.

When outdoor comparison is enabled, this event also carries the complete
`outdoor` subtree. Its own quality and issues never alter the indoor
`data_quality` or `data_issues`. Events react to changes in availability,
quality, `effect`, `potential`, `blocked_by`, or the insight list; ordinary
numeric movement within the same semantic result does not emit another event.
`guidance_thresholds` reports the effective per-zone sensitivity used to reach
that result. Editing a threshold without changing the semantic result refreshes
current state but does not emit an event.
Current metric payloads include `freshness: reported | unverified`. The indoor or outdoor `data_quality` can be `unverified` when all readings are usable but at least one has no verifiable report timestamp. Direct sensors can become stale at their report deadline without a state-value change.
The subtree provides indoor absolute humidity explicitly; consumers must not
reconstruct it from rounded deltas.
The ventilation codes describe an opportunity or trade-off only. They do not
mean Velair opened a window or changed the climate.

Only the Humidex derived payload includes `temperature_range_position`. It is
always present there and is `below`, `within`, `above`, or `null`; crossing
between those values can emit this event. The field is an observational
comparison with the configured temperature range, not a comfort verdict or a
climate-control instruction.

## Room Sensor Assist State Changed

`room_sensor_assist_state_changed` is emitted when Room Assist is enabled or
disabled through the panel, Lovelace card, API, or service. Repeating the same
state does not emit it.

```yaml
domain: velair
event: room_sensor_assist_state_changed
entity_id: climate.living_room
enabled: true
previous_enabled: false
room_temperature_entity_id: sensor.living_room_temperature
deadband: 0.3
max_delta: 3
debounce_seconds: 20
```

## Room Sensor Assist Updated

`room_sensor_assist_updated` is emitted only after Room Assist sends a changed
temporary target to the climate. Movements smaller than the climate target step
do not emit it.

```yaml
domain: velair
event: room_sensor_assist_updated
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
target_temperature: 21
applied_temperature: 23.5
room_temperature: 18
climate_temperature: 20.5
assist_delta: 3
applied_offset: 3
direction: heat
hvac_mode: heat
hysteresis_phase: towards_upper
hysteresis_target: 21.3
deadband_low: 20.7
deadband_high: 21.3
reason: scheduled_event
```

For a fixed scalar `heat` or `cool` target with a non-zero deadband, the four
hysteresis fields identify the committed runtime phase, its active edge, and
the nominal band. They are omitted for a zero deadband, scalar automatic modes,
and native ranges. With Default or Moderate braking, the phase remains unchanged
while the room crosses the scheduled center and reverses only after the
external sensor reaches the opposite edge. High starts the non-driving phase
at the scheduled target while retaining the existing reactivation limit.

An updated event can also include additive `braking` metadata for the committed
policy, including when a fixed-mode range uses a configured reference:

```yaml
braking:
  configured_level: high
  effective_level: high
  active: true
  stop_temperature: 20.5
  resume_temperature: 20
  setpoint_bound: 19.5
  reason: null
```

This example describes heating with a `20.5 °C` target, `0.5 °C` deadband and
`0.5 °C` equipment step. The effective level is `default` when additional
braking cannot apply; the configured level is retained and `reason` explains
why. Thresholds or the setpoint bound can be `null` when unavailable. The
metadata describes demand withdrawal, not a confirmed physical HVAC stop.
Consumers of older events can ignore the object. See
[Optional braking](room-assist.md#optional-braking) for switching rules.

When the scheduled target protects a fixed heating or cooling result, the
scalar update adds two optional fields:

```yaml
target_temperature: 22
calculated_temperature: 20
applied_temperature: 22
scheduled_target_guard: cooling_floor
direction: cool
```

`calculated_temperature` is the supported target before scheduled protection.
Existing event automations remain compatible because the fields are additive
and omitted when the protection is not active.

For a native range, scalar target fields are omitted and both complete bands
are reported:

```yaml
target_temp_low: 19
target_temp_high: 24
applied_target_temp_low: 23
applied_target_temp_high: 28
room_temperature: 18
climate_temperature: 22
assist_delta: 1
range_shift: 4
direction: heat
hvac_mode: heat_cool
```

## Room Sensor Assist Restored

`room_sensor_assist_restored` is emitted when Room Assist stops managing its
temporary target and restores the normal scheduled target where possible. For
a fixed heating or cooling cycle, reaching the active deadband edge remains
part of `room_sensor_assist_updated`; it reverses the hysteresis phase and can
change the signed `applied_offset`. The scheduled target remains the safety
boundary during the non-driving phase even if the climate entity's own reading
drifts. If target-step rounding makes a new thermostat command unnecessary,
the phase still changes in live status but no update event is emitted, as
described above. `reason` explains an emitted transition.

```yaml
domain: velair
event: room_sensor_assist_restored
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
target_temperature: 21
applied_temperature: 21
room_temperature: 21.1
climate_temperature: 20.5
assist_delta: 0
applied_offset: 0
direction: heat
hvac_mode: heat
reason: assist_disabled
```

Other reasons include `assist_disabled`, `boost_started`, `manual_target`,
`missing_temperature`, `no_active_target`, `not_auto`, `schedule_changed`,
`schedule_cleared`, `scheduler_mode_changed`, `scheduler_stopped`,
`settings_updated`, `turn_off`, `unsupported_mode`, `zone_paused`, and
`zone_unavailable`. `unsupported_temperature_range` remains possible for a
legacy scalar target that cannot be applied while the effective climate mode
requires a native range; valid range blocks are supported.

## Boost Started

`boost_started` is emitted after a boost target and override have been applied
and persisted. Replacing an active boost emits another `boost_started`.

Range boosts use `target_temp_low` and `target_temp_high` instead of
`temperature`. Their restoration payload preserves the same target form.

```yaml
domain: velair
event: boost_started
entity_id: climate.bedroom
temperature: 22
hvac_mode: cool
fan_mode: high
preset_mode: comfort
swing_mode: vertical
swing_horizontal_mode: wide
humidity: 48
started_at: "2026-07-09T14:00:00+02:00"
until: "2026-07-09T15:30:00+02:00"
```

## Boost Ended

`boost_ended` is emitted when a boost expires or is cancelled. `reason` is
`expired` or `manual`. `restoration` describes the state Velair then applies.

```yaml
domain: velair
event: boost_ended
entity_id: climate.bedroom
temperature: 22
hvac_mode: cool
fan_mode: high
preset_mode: comfort
swing_mode: vertical
swing_horizontal_mode: wide
humidity: 48
started_at: "2026-07-09T14:00:00+02:00"
until: "2026-07-09T15:30:00+02:00"
reason: manual
restoration:
  type: schedule
  source: boost_ended
  target:
    action: set_temperature
    temperature: 24
    hvac_mode: cool
    fan_mode: low
    preset_mode: sleep
    swing_mode: off
    swing_horizontal_mode: center
    humidity: 50
    weekday: thursday
    start: "15:00"
```

`restoration.type` can be `schedule`, `previous_state`, or `none`. A scheduled
restoration also emits `climate_target_applied` with `source: boost_ended`.

## Zone Paused

`zone_paused` is emitted when a managed zone changes from zero reasons to one.
If the initial `turn_off` or `turn_off_once` command succeeds, Velair emits
`climate_target_applied` first for that turn-off. A `turn_off_once` reason
allows subsequent external changes while the schedule remains paused.

```yaml
domain: velair
event: zone_paused
entity_id: climate.guest_room
started_at: "2026-07-09T12:00:00+02:00"
until: "2026-07-12T18:00:00+02:00"
action: turn_off
pause_id: velair_window_guard
```

`zone_pause_added`, `zone_pause_updated`, and `zone_pause_removed` describe
individual reason changes and include `pause_id` when identified. An exact
identified replay emits no event. Legacy and manual reasons omit the ID.

```yaml
domain: velair
event: zone_pause_added
entity_id: climate.guest_room
started_at: "2026-07-09T12:00:00+02:00"
until: null
action: turn_off
pause_id: velair_window_guard
```

```yaml
domain: velair
event: zone_pause_updated
entity_id: climate.guest_room
started_at: "2026-07-09T12:00:00+02:00"
until: "2026-07-09T18:00:00+02:00"
action: turn_off
pause_id: velair_window_guard
```

```yaml
domain: velair
event: zone_pause_removed
entity_id: climate.guest_room
started_at: "2026-07-09T12:00:00+02:00"
until: "2026-07-09T18:00:00+02:00"
action: turn_off
pause_id: velair_window_guard
reason: expired
```

## Zone Resumed

`zone_resumed` is emitted only when the final reason is removed manually or
expires.
When the current schedule is reapplied, a later `climate_target_applied` event
describes that target.

```yaml
domain: velair
event: zone_resumed
entity_id: climate.guest_room
started_at: "2026-07-09T12:00:00+02:00"
until: "2026-07-12T18:00:00+02:00"
action: turn_off
pause_id: velair_window_guard
reason: expired
```

## Operations Without Runtime Events

Creating templates, changing panel preferences, importing data, and resetting
settings update configuration but do not emit runtime automation events.
Schedule edits do not have a dedicated configuration event, although they can
produce plan cancellation/update events or `climate_target_applied` when they
change the currently active target.

## Delivery Meaning

An applied event is emitted only after Home Assistant accepts the complete
mode, target, and supported-option call sequence for the current Velair
intention. Failed or superseded attempts do not emit it. The event confirms
command acceptance, not that the physical equipment has already reached the
requested temperature or HVAC state.
