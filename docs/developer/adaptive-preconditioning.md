# Adaptive Preconditioning

Adaptive preconditioning lets Velair apply a scheduled comfort target before the visible block time so the room is more likely to be at the requested temperature when the block starts.

Adaptive Preconditioning runs locally inside Home Assistant. Its settings,
learning samples, temperature history, observations, and calibration data are
not sent to an external controller. Externally executed zones are excluded from
preconditioning; the separate external execution boundary can publish only
their effective weekly schedule.

This page documents implementation details. User-facing setup and examples are documented in [Adaptive Preconditioning](../user/adaptive-preconditioning.md).

## Scope

Adaptive preconditioning works for managed `climate.*` entities with scalar
targets, native `heat_cool` ranges and fixed-mode pairs with a configured
reference boundary.

It does not apply to `Off` blocks, unsupported HVAC directions, blocks where Velair cannot determine whether heat or cool is needed, or sessions interrupted by boosts, pauses, scheduler stop/resume, schedule changes, or disabled preconditioning.

Preconditioning is always adaptive. Velair predicts lead minutes from the current temperature delta and local learning samples.

## Per-climate configuration

Stored per climate:

```json
{
  "enabled": true,
  "max_lead_minutes": 1440,
  "minimum_delta_temperature": 0.3,
  "learning_history_size": 120,
  "similar_sample_count": 25,
  "comfort_percentile": 80,
  "adaptive_percentile_enabled": true,
  "partial_expiry_days": 30,
  "recency_decay_days": 30,
  "min_start_minutes": 10,
  "fallback_minutes_per_degree": 25,
  "use_outdoor_temperature": true,
  "outdoor_temperature_entity_id": "sensor.outdoor_temperature"
}
```

Key meanings:

- `minimum_delta_temperature`: ignores tiny temperature gaps that are likely sensor noise.
- `min_start_minutes`: ignores predictions too small to be operationally useful.
- `max_lead_minutes`: caps any adaptive early start. The default is 1440 minutes, so a climate can plan long rural or low-insulation warm-up/cool-down periods without changing this setting first.
- `learning_history_size`: maximum stored useful samples (`complete` + `partial`) per climate direction. Diagnostic `invalid` samples use a separate fixed limit of 10 per direction.
- `similar_sample_count`: maximum nearest samples considered for one prediction.
- `comfort_percentile`: percentile used when enough complete similar samples exist.
- `adaptive_percentile_enabled`: adjusts the active history percentile from recent complete/partial outcomes of the same mode and enables a small margin for corroborated misses.
- `partial_expiry_days`: limits how long partial lower bounds can influence predictions.
- `recency_decay_days`: controls how quickly older samples lose influence in `exp(-age_days / recency_decay_days)`.
- `fallback_minutes_per_degree`: initial model before enough complete samples exist.
- `use_outdoor_temperature`: enables optional local outdoor temperature context for stored learning samples and history similarity.
- `outdoor_temperature_entity_id`: optional Home Assistant sensor used as the outdoor temperature source. Velair reads its numeric state. Missing or non-numeric outdoor temperature never invalidates learning, and outdoor temperature does not alter the initial model before enough history exists.

Room Assist stores additional per-climate fields in the same backend settings object. Those fields and their runtime behavior are documented in [Room Assist internals](room-assist.md).

## Activation

For heat:

```text
delta_t = target_temp - current_temp
```

For cool:

```text
delta_t = current_temp - target_temp
```

If `delta_t <= minimum_delta_temperature`, Velair returns no preconditioning lead and does not start a learning session.

The comparison excludes equality even when subtraction introduces a floating-point
residue. For example, `21 - 20.7` is at the `0.3 °C` threshold.
In fixed `heat` or `cool` mode with two setpoints, the selected reference
boundary supplies the target and the mode supplies the direction. Without a
configured reference, or for an `auto` range, the nominal pair applies at its
scheduled time without preparation or learning.

For a native `heat_cool` range `[low, high]`, target resolution is exclusive:

- below `low - minimum_delta_temperature`: `heat`, boundary `low`;
- above `high + minimum_delta_temperature`: `cool`, boundary `high`;
- otherwise: no early start or learning session.

The existing predictor receives that effective boundary as `target_temp`.
Runtime application still sends the complete `target_temp_low` /
`target_temp_high` union. Range observations retain `target_temp` for backwards
compatibility and may additionally store both boundaries plus
`target_boundary`. Older observations without those optional fields remain
valid. Absolute boundary values are converted during Celsius/Fahrenheit
migration; `delta_t` keeps delta conversion semantics.

## Room Assist Interaction

By default, Adaptive Preconditioning uses the climate entity's `current_temperature`.

When Room Sensor Assist is enabled with a selected room sensor, Adaptive Preconditioning uses that sensor as the effective room temperature for decisions, learning, and active temperature listeners. Stored observations record `temperature_source: "room_sensor"` and `room_temperature_entity_id` when that happens, so climate-temperature and room-sensor observations remain distinguishable.

When a range starts early, Room Sensor Assist follows that future complete band
and uses its existing range-shift rules. No polling is introduced.

The detailed source-selection rules, actuator-side target adjustment, runtime status, restoration behavior, and Room Assist events are documented in [Room Assist internals](room-assist.md).

## Replanning Before Start

Velair schedules one Home Assistant timer for the next scheduler action. It does not poll climates continuously.

When the scheduler is in auto mode, Velair also listens to state changes for managed climates that are enabled, have preconditioning enabled, and have at least one future temperature block that could be preconditioned. If a climate reports a new `current_temperature` before preconditioning has started, Velair compares it with the last temperature that triggered planning for that climate.

Climates with preconditioning disabled are never included in either the replanning listener or the active-learning listener. They therefore create no preconditioning temperature-change callbacks, recalculation timers, learning sessions, or observation writes. Disabling preconditioning also discards any runtime session for that climate without saving it. Existing historical samples remain stored so they are available if the user enables the feature again.

A replan is scheduled only when the movement is relevant:

```text
threshold = min(0.2, minimum_delta_temperature)
```

If `minimum_delta_temperature` is configured as `0`, Velair uses `0.2` as the runtime replan threshold to avoid recalculating on unchanged or noisy sensor updates.

The replan itself is debounced by 30 seconds. Multiple temperature updates inside that window produce one scheduler recalculation.

This is runtime-only behavior:

- it does not persist data;
- it does not create learning observations;
- it is disabled outside auto mode;
- it ignores climates without preconditioning enabled;
- it ignores climates that are already inside an active preconditioning learning session, because those updates are handled by the learning-session listener.

## Automation Events

When the authoritative scheduler plan gains a new preconditioning start or an existing start changes, Velair fires `velair_event` with `event: preconditioning_plan_updated`. Pure calculations used to render the panel or answer the WebSocket API do not fire this event, and an unchanged plan is not emitted repeatedly.

When a previously published plan disappears, the scheduler emits
`preconditioning_plan_cancelled` with the last plan payload and a cancellation
reason. When a learning session persists a sample, it emits
`preconditioning_observation_recorded` with the final `complete`, `partial`, or
`invalid` observation and the retained sample count.

The payload contains the prediction context already available at planning time:

- `entity_id`;
- `scheduled_when`, the original schedule block time;
- `preconditioning_when`, the calculated early start;
- `lead_minutes`;
- `direction`, `heat` or `cool`;
- `target_kind`, `target_boundary`, and `boundary_temperature`;
- either scalar `target_temperature` or the complete `target_temp_low` and
  `target_temp_high` range;
- `current_temperature` and `temperature_delta`, measured against the effective
  boundary;
- `hvac_mode`;
- `model_source`, `initial_model` or `history`;
- `complete_sample_count`, `partial_sample_count`, `invalid_sample_count`, and `similar_sample_count`;
- `comfort_percentile`;
- `used_outdoor_temperature` and `outdoor_temperature` when available;
- `preconditioning_diagnostics`, a compact calculation breakdown for the authoritative plan;
- `weekday` and `start`.

`lead_minutes` is the authoritative result to use in automations. `preconditioning_diagnostics` is intended for inspection and UI explainability. It includes:

- `direction`, `target_kind`, `target_boundary`, `boundary_temperature`, and
  the captured `current_temperature`;
- `delta_temperature`;
- selected `complete_sample_count`, `partial_sample_count`, `invalid_sample_count`, and `similar_sample_count`;
- `comfort_percentile`;
- `complete_rate_minutes_per_degree` when the history model is active;
- `complete_estimate_minutes`;
- `partial_floor_minutes`;
- `combined_estimate_minutes`;
- `rounded_estimate_minutes`;
- `final_lead_minutes`;
- `limited_by_min_start` and `limited_by_max_lead`;
- `source`, `used_outdoor_temperature`, and `initial_model_lead_minutes`.

The same diagnostics object is included in `next_events` for events that actually start early, so the frontend can show calculation details without recalculating the model.

See [Automation Events](../user/automation-events.md#preconditioning-plan-updated)
for the complete public payload examples.

Example with a 20-minute initial rate per degree Celsius and no history:

```text
20:00 block target = 21 C
18:00 current = 18 C
initial prediction = start at 18:30

18:10 current rises to 20 C
temperature movement is relevant
Velair debounces and recalculates
new prediction = start at 19:10
```

## Stored Samples

Adaptive samples are stored per climate:

```json
{
  "entity_id": "climate.living_room",
  "mode": "heat",
  "created_at": "2026-06-16T05:20:00+02:00",
  "scheduled_time": "2026-06-16T07:00:00+02:00",
  "start_time": "2026-06-16T04:00:00+02:00",
  "target_temp": 21.0,
  "initial_temp": 18.0,
  "observed_temp": 20.8,
  "outdoor_temp_start": null,
  "outdoor_temp_target": null,
  "delta_t": 3.0,
  "startup_minutes": 180,
  "reached": true,
  "minutes_to_reach": 80,
  "quality": "complete",
  "crossing_minutes": -100,
  "comfort_status": "comfortable",
  "comfort_temp": 21.1,
  "comfort_freshness": "reported"
}
```

In storage, observations are grouped by direction:

```json
{
  "preconditioning_learning": {
    "climate.living_room": {
      "heat": {
        "observations": []
      },
      "cool": {
        "observations": []
      }
    }
  }
}
```

Qualities:

- `complete`: the target threshold was reached before or at the scheduled comfort time.
- `partial`: the target was not reached by the scheduled comfort time; this is a censored lower bound, not a fake completion time.
- `invalid`: retained for diagnosis when a sample is unsafe for learning.

Invalid samples never participate in prediction.

## Passive comfort evaluation

The learning session measures time to the first observed threshold crossing.
The optional comfort fields answer a different question about that same
attempt. Was the room within tolerance when the block began?

- `comfort_status` is `comfortable`, `shortfall`, `overshoot` or `unknown`.
  The tolerance is `minimum_delta_temperature` on both sides of the target
  or selected fixed-mode boundary. For native `heat_cool`, extend both ends
  of the scheduled range. Below the band is a heating shortfall or cooling
  overshoot. Above it is a cooling shortfall or heating overshoot.
- `comfort_temp` is the effective room temperature in the installation's
  unit. `comfort_freshness` is `reported` for a usable source timestamp or
  `unverified` when the source provides no usable timestamp. The callback
  must run within the scheduled minute. Missing readings, reports dated after
  the scheduled instant and reports at least 15 minutes old cannot establish
  comfort at the scheduled time.
- `crossing_minutes` is the observed crossing relative to the block, rounded
  to minutes. Negative values indicate early arrival. A partial with a
  shortfall can record a positive delay from a comparable source update
  within 15 minutes after the scheduled time. No update means no measured
  delay. The original observation stays partial.

For example, heating reaches 18.4 °C at 06:35 for an 18.5 °C block at 06:45
with a 0.1 °C tolerance. The sample is complete, with `crossing_minutes: -10`.
If the room falls to 17.95 °C by 06:45, `comfort_status` is `shortfall`.
The original completion time and quality remain intact.

The check can update the same stored observation after its initial save.
It sends no command, extends no offset, emits no second observation event
and has no weight in prediction. A changed reference or interrupted control
can end the check. Pending checks are not reconstructed after restart.
Older samples without these fields still train the model. The latest
assessment is available in the [direction summary](api.md).

## Prediction

For each event, Velair predicts from the current context:

```json
{
  "mode": "heat",
  "target_temp": 21.0,
  "current_temp": 19.0,
  "outdoor_temp_target": null
}
```

The predictor:

1. Filters valid local samples for the same mode.
2. Sorts by similarity using `delta_t`, `target_temp`, and optional `outdoor_temp_target`.
3. Keeps up to `similar_sample_count` nearest samples. When exact matches
   overflow that limit, [recent evidence](#repeated-identical-conditions)
   can resolve the tie.
4. Uses the initial model if fewer than five completions qualify for the
   rate calculation:

```text
lead = 30 + fallback_minutes_per_degree * delta_t
```

The initial model is then rounded up to the next 5-minute boundary and capped by `max_lead_minutes`. It is intentionally simple because Velair does not yet know the real room/device thermal capacity.

Outdoor temperature is not applied as a fixed adjustment to the initial model. It is stored with learning samples and used later as part of similarity/distance when enough complete samples with outdoor context exist.

5. Uses a recency-weighted thermal potential percentile when at least five
   completions qualify for the rate calculation:

```text
minutes_per_degree = minutes_to_reach / delta_t
weight = exp(-age_days / recency_decay_days)
similarity_weight = exp(-distance)
final_weight = weight * similarity_weight
complete_estimate = percentile(minutes_per_degree) * current_delta_t
```

6. Treats partial samples as lower bounds:

```text
increment = max(1, ceil(startup_minutes * 0.20))
floor = startup_minutes + increment
```

This is the starting bound. [Context and later completions](#contextual-partial-floors)
can reduce it for the current prediction. The largest remaining bound wins.

7. Checks for a [corroborated miss](#margin-for-a-corroborated-miss) in a
   trained zone. Uses `max(complete_estimate, partial_floor)`, rounds up to
   a five-minute boundary and applies the configured limits.

If a climate only produces partial samples and has fewer than 5 complete similar samples, Velair still uses the initial model as the main estimate and can only increase it when an active partial floor is higher. It does not convert partial samples into complete thermal-rate evidence, because a partial only proves that the chosen lead was not enough; it does not prove when the room would actually have reached the target.

Rounding preserves exact five-minute multiples, including floating-point
residue from rate calculations. A floor of `96` becomes `100`, and `100`
remains `100`. A rounded lead below `min_start_minutes` suppresses preparation.

### Repeated identical conditions

When more exact matches exist than slots, a stable distance sort can keep
selecting old observations indefinitely. Velair compares the seven most recent
exact matches with the weighted rate of the selected completions. Five must
agree on a change before recency breaks the tie. A completed run needs at least
20% more or 20% fewer minutes per degree. A recent partial counts only toward
slower recovery, and only if the usual time was already insufficient.
The newest matches then enter the same weighted estimator. This rule leaves
near matches and the outdoor eligibility filter unchanged.

For that comparison only, when at least three of the last five runs completed,
the latest run anchors the age of the partial evidence. This avoids reversing
a confirmed change just because time passes. It cannot reactivate an expired
floor. If obsolete partials occupy too many exact-match slots to train the
model, eligible tied samples can fill those slots when at least five
completions are available.

If partial attempts still leave fewer than five completions in that window,
the rate calculation can use the five newest identical completions with
valid timestamps no later than the prediction. This exception is limited
to overflowing exact matches. Partial floors and diagnostic counts still
refer to the selected window. For example, four completed samples and one
partial in a five-sample window can yield `source: history` when a fifth
identical completion is available outside it. Read the source directly
instead of inferring it from `complete_sample_count`.

### Contextual partial floors

Discard floors older than `partial_expiry_days`. For each remaining selected
partial, let `D` be its original gap, `d` today's gap and `B` its starting
bound. With at least five selected completions and `d < D`, use:

```text
scaled = 20 + (B - 20) * d / D
bound = min(B, max(second_fastest_completed_minutes, scaled))
```

Otherwise use `B`. The 20-minute term preserves warm-up time, and the second
fastest completion prevents a single unusually quick recovery from setting
the minimum for a slow room.

Check all valid later completions in the same direction with a scaled
distance from the partial below 2. With fewer than three, keep the bound.
Otherwise let `S` be their third-largest gap, `n` the attempted minutes and
`estimate` the main prediction before applying any partial floors.

```text
coverage = max(0, min(D, d) - S) / max(0.5 / temperature_delta_scale, D - S)
weight = coverage * clamp((n - 60) / 30, 0, 1)
```

Zero weight retires the floor. A positive weight retains that proportion of
any extra time above the estimate. The strongest active floor is rounded up
to whole minutes for diagnostics and combination. A partial can never lower
the main prediction. Age expiry applies to the floor, independently of the
recent-outcome percentile and the separate exact-match test.

### Dynamic Comfort Percentile

When `adaptive_percentile_enabled` is `true`, Velair examines up to the last 10 `complete` or `partial` observations for the same mode (`heat` or `cool`):

```text
partial_rate = partial_count / recent_complete_or_partial_count
```

`invalid` observations and observations from the other mode do not count. If fewer than 10 matching observations exist, Velair uses all available matching observations. With no matching observations, it keeps the configured `comfort_percentile`.

The active percentile is selected as follows:

```text
partial_rate > 20%  -> max(configured_percentile, 90)
partial_rate < 10%  -> min(configured_percentile, 80)
10% to 20%          -> configured_percentile
```

The boundaries are strict: exactly `10%` or exactly `20%` keeps the configured percentile. Disabling `adaptive_percentile_enabled` also keeps the configured percentile unchanged.

Examples with `comfort_percentile = 80`:

```text
8 complete + 2 partial = 20% partial -> active percentile 80
7 complete + 3 partial = 30% partial -> active percentile 90
3 complete + 2 partial = 40% partial -> active percentile 90
```

Example with `comfort_percentile = 90`:

```text
10 complete + 0 partial = 0% partial -> active percentile 80
```

This adjustment affects the weighted history percentile. It does not change the initial model used before enough complete similar samples exist.

### Margin for a corroborated miss

With `adaptive_percentile_enabled` on, a history-based lead that already
qualifies for preparation can receive a small additional margin. The
contextual partial floor must be below the main estimate. Both of the
following must be present in a full window of ten valid observations for
the same direction:

- An unexpired partial at a scaled distance below 0.5 from today's context,
  with at least `estimate - 5` minutes available.
- A completion at a scaled distance below 2 whose rate at today's gap
  implies at least `estimate + 1` minutes.

Both observations need valid timestamps within the partial expiry period,
up to the prediction time. If outdoor matching is active, both need outdoor
readings. This check uses the last ten valid attempts, even if the nearest
sample selection for the thermal estimate is smaller. Older completions
remain available to the thermal estimate.

The resulting floor is `ceil(estimate) + 1` minutes. This can add at most
one five-minute step to the scheduled lead. It leaves the percentile
unchanged and cannot trigger an early start on its own. The diagnostics
include this margin in `partial_floor_minutes`, even when three successes
have retired the original floor.

For example, consider ten consecutive daily attempts with the same 2 °C
heating gap. The first fell short after 55 minutes, eight completed in
60 minutes each and the last took 64. With the default 80th percentile
the main estimate is 60 minutes. The original 66-minute bound has retired.
The recent miss and 64-minute recovery justify a 61-minute floor, rounded
to 65. With the dynamic setting off the same history gives 60 minutes.

## Examples

No samples, heat from 19 to 21:

```json
{
  "source": "initial_model",
  "recommended_lead_minutes": 80,
  "complete_sample_count": 0
}
```

Five equally weighted completions with `delta_t = 2` and `minutes_to_reach` of 40, 50, 60, 70, and 80:

```json
{
  "source": "history",
  "comfort_percentile": 80,
  "recommended_lead_minutes": 70,
  "complete_sample_count": 5
}
```

Same samples plus a partial with `startup_minutes` 90:

```json
{
  "source": "history",
  "recommended_lead_minutes": 110,
  "partial_sample_count": 1
}
```

Heat and cool are independent. A climate may learn strong heat performance and weak cool performance, or vice versa.

History is scaled by learned thermal potential. For example, if five similar complete samples all represent `delta_t = 1` and their 80th percentile is `35` minutes per degree, a new `delta_t = 5` prediction becomes:

```text
35 min/degree * 5 degrees = 175 minutes
```

The opposite also scales down:

```text
35 min/degree * 1 degree = 35 minutes
```

### Partial Refuted By Later Complete Samples

A partial sample can stop acting as a lower bound before it expires if later local evidence proves that similar conditions are now reaching comfort successfully.

Example with the same heating target and gap throughout:

```text
P1 partial  created 08:00  startup_minutes 90
R1 complete created 09:00  minutes_to_reach 60
R2 complete created 10:00  minutes_to_reach 65
R3 complete created 11:00  minutes_to_reach 70
```

When Velair evaluates `P1`, it looks for later complete samples that are sufficiently similar:

```text
R1 is later than P1 and similar -> counts
R2 is later than P1 and similar -> counts
R3 is later than P1 and similar -> counts
```

Because there are at least 3 later similar complete samples, `P1` is ignored as a partial floor:

```text
P1 floor would be 90 + ceil(90 * 0.20) = 108
rounded up would be 110
but P1 is refuted -> no partial floor from P1
```

The later complete samples can still participate in the recency-weighted percentile. Earlier complete samples are not removed by this rule; they only lose influence naturally through recency weighting and similarity selection.

The same partial would still count if only two later similar complete samples existed:

```text
P1 partial
R1 complete later and similar
R2 complete later and similar

later similar complete count = 2
P1 still acts as a lower bound for this gap
```

### A smaller gap after a long attempt

This illustrative replay uses a heating target of 18.5 °C at 06:45, a
180-minute cap, a 0.1 °C threshold, no outdoor sensor and the default
80th percentile. Start with six synthetic completions, one per day on
days 1–6, expressed as (gap in °C, minutes):

```text
(0.8, 55), (1.05, 77), (1.2, 86), (1.35, 97), (1.5, 110), (1.65, 119)
```

On day 10, 150 minutes proved insufficient for a 2.5 °C gap. Its starting
bound is 180 minutes. Add each subsequent completion only after predicting
its own row, keeping the recorded durations fixed for comparison.

| Day | Room °C | Gap °C | Main estimate (min) | Partial floor (min) | Lead (min) | Start | Completion (min) |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| 17 | 16.60 | 1.90 | 139.33 | 142 | 145 | 04:20 | 132 |
| 18 | 17.65 | 0.85 | 62.33 | 77 | 80 | 05:25 | 70 |
| 22 | 16.65 | 1.85 | 135.67 | 139 | 140 | 04:25 | 136 |

On day 18 the scaled bound is 74.4 minutes. The second fastest completion
takes 77 minutes, so the plan rounds up to 80. The old unconditional bound
would have produced 180 minutes on all three days. This compares plans only.
Changing the start can also change the actual gap and recovery duration.

### Worked Prediction Example

This example shows the full current predictor behavior with local data only.

Configuration:

```text
minimum_delta_temperature = 0.3
min_start_minutes = 5
max_lead_minutes = 120
fallback_minutes_per_degree = 25
comfort_percentile = 80
similar_sample_count = 5
partial_expiry_days = 30
recency_decay_days = 30
adaptive_percentile_enabled = false
```

Current event:

```text
now = 2026-05-20
mode = heat
target_temp = 21.0
current_temp = 18.8
delta_t = 21.0 - 18.8 = 2.2
```

Because `2.2 > 0.3`, Velair can predict an early start.

Stored local observations:

```text
A complete age 1d   target 21 delta 2.0 minutes_to_reach 55
B complete age 2d   target 21 delta 2.3 minutes_to_reach 65
C partial  age 3d   target 21 delta 2.1 startup_minutes 70
D complete age 5d   target 20 delta 2.2 minutes_to_reach 50
E complete age 8d   target 21 delta 3.5 minutes_to_reach 95
F complete age 12d  target 22 delta 2.0 minutes_to_reach 75
G partial  age 49d  target 21 delta 2.2 startup_minutes 80
H invalid  age 1d   target 21 delta 2.2 minutes_to_reach 2
I complete age 20d  target 21 delta 1.8 minutes_to_reach 45
J partial  age 6d   target 21 delta 2.8 startup_minutes 100
```

`H` is invalid, so it is counted for diagnostics but never used for prediction.

Similarity is currently:

```text
distance = abs(current_delta_t - sample_delta_t) + abs(current_target - sample_target)
```

If no outdoor entity is configured, or the configured entity has no numeric temperature, distance is:

```text
G: abs(2.2 - 2.2) + abs(21 - 21) = 0.0
B: abs(2.2 - 2.3) + abs(21 - 21) = 0.1
C: abs(2.2 - 2.1) + abs(21 - 21) = 0.1
A: abs(2.2 - 2.0) + abs(21 - 21) = 0.2
I: abs(2.2 - 1.8) + abs(21 - 21) = 0.4
J: abs(2.2 - 2.8) + abs(21 - 21) = 0.6
D: abs(2.2 - 2.2) + abs(21 - 20) = 1.0
F: abs(2.2 - 2.0) + abs(21 - 22) = 1.2
E: abs(2.2 - 3.5) + abs(21 - 21) = 1.3
```

With `similar_sample_count = 5`, Velair keeps:

```text
G, B, C, A, I
```

That gives:

```text
complete samples = B, A, I
partial samples = G, C
```

There are only 3 complete similar samples. Velair needs 5 complete similar samples before using the history percentile, so the main estimate comes from the initial model:

```text
initial = 30 + fallback_minutes_per_degree * delta_t
initial = 30 + 25 * 2.2
initial = 85
```

Partial handling:

```text
G is 49 days old -> older than partial_expiry_days -> ignored as a floor
C is 3 days old -> active
C floor = 70 + ceil(70 * 0.20)
C floor = 70 + 14 = 84
```

`J` is not selected when `similar_sample_count = 5`, so it does not affect this prediction.

Three later similar completions covering at least the 2.1 °C gap would
retire `C` as a floor even before its age limit.

The combined estimate is:

```text
estimate = max(initial, active_partial_floor)
estimate = max(85, 84)
estimate = 85
```

After rounding up and applying min/max limits:

```json
{
  "source": "initial_model",
  "recommended_lead_minutes": 85,
  "similar_sample_count": 5,
  "complete_sample_count": 3,
  "partial_sample_count": 2,
  "invalid_sample_count": 1
}
```

If the same data is evaluated with `similar_sample_count = 9`, all non-invalid observations above enter the similar set. Velair then has 6 complete similar samples, so it uses the history percentile.

Velair first converts each complete sample to thermal effort:

```text
minutes_per_degree = minutes_to_reach / sample_delta_t
```

Then it applies recency and similarity weights. The newest selected
completion is one day old. Subtracting that common day from each age
preserves the percentile and keeps the weights numerically stable.

```text
recency_weight = exp(-(age_days - 1) / recency_decay_days)
similarity_weight = exp(-distance)
final_weight = recency_weight * similarity_weight
```

With `similar_sample_count = 9`, the selected samples keep the similarity order:

```text
G, B, C, A, I, J, D, F, E
```

Only complete samples participate in the history percentile. In selected-sample order, those complete samples are:

```text
B 65 min / 2.3 C = 28.3 min/C, distance 0.1, age 2d  -> final weight 0.875
A 55 min / 2.0 C = 27.5 min/C, distance 0.2, age 1d  -> final weight 0.819
I 45 min / 1.8 C = 25.0 min/C, distance 0.4, age 20d -> final weight 0.356
D 50 min / 2.2 C = 22.7 min/C, distance 1.0, age 5d  -> final weight 0.322
F 75 min / 2.0 C = 37.5 min/C, distance 1.2, age 12d -> final weight 0.209
E 95 min / 3.5 C = 27.1 min/C, distance 1.3, age 8d  -> final weight 0.216
```

For the percentile, Velair then sorts those complete samples by `minutes_per_degree` from lowest to highest and accumulates their weights:

```text
D 22.7 min/C -> cumulative 0.322
I 25.0 min/C -> cumulative 0.678
E 27.1 min/C -> cumulative 0.894
A 27.5 min/C -> cumulative 1.712
B 28.3 min/C -> cumulative 2.587
F 37.5 min/C -> cumulative 2.796
```

Percentile threshold:

```text
total_weight ≈ 2.796
threshold ≈ 2.796 * 0.80 ≈ 2.237
```

The cumulative weight first passes `2.237` at sample B. Use its unrounded rate:

```text
complete_rate = 65 / 2.3 min/C
complete_estimate = (65 / 2.3) * 2.2 ≈ 62.174
```

Partial handling now checks all selected partial samples:

```text
G is expired by partial_expiry_days -> ignored
C is active -> floor 84
J is not expired, but it has 3 later similar complete samples:
  B complete age 2d target 21 delta 2.3 -> later and similar
  A complete age 1d target 21 delta 2.0 -> later and similar
  D complete age 5d target 20 delta 2.2 -> later and similar
J starting bound = 100 + ceil(100 * 0.20) = 120
scaled bound = 20 + 100 * 2.2 / 2.8 ≈ 98.571
third-largest later gap = 2.0
weight = (2.2 - 2.0) / (2.8 - 2.0) = 0.25
J floor = ceil(62.174 + (98.571 - 62.174) * 0.25) = 72
```

The floor from `C` still dominates the reduced floor from `J`:

```text
estimate = max(62.174, 84, 72) = 84
rounded up to next 5 = 85
```

Result:

```json
{
  "source": "history",
  "recommended_lead_minutes": 85,
  "similar_sample_count": 9,
  "complete_sample_count": 6,
  "partial_sample_count": 3,
  "invalid_sample_count": 1,
  "comfort_percentile": 80
}
```

This shows the current roles of the main knobs:

- `similar_sample_count` decides whether enough nearby complete samples exist to use history.
- `recency_decay_days` makes recent complete samples matter more inside the thermal-potential percentile.
- Similarity distance also affects the percentile weight, so closer samples matter more than farther samples even after both were selected.
- `comfort_percentile` chooses how conservative the complete-sample thermal potential is.
- `partial_expiry_days` prevents old partial lower bounds from forcing high lead times forever.
- Active partials can still raise the final estimate above the complete-sample percentile.
- Three later similar completions retire the floor for the gaps they cover.
- Invalid samples are retained for visibility but excluded from prediction.

## API Summary

`preconditioning_learning` is local status for the panel. Users may explicitly include it in a local portable export. Imports match the exact climate entity ID, ignore unmanaged IDs, replace learning only for matching climates present in the file, and preserve learning for local climates omitted from the backup.

```json
{
  "status": "ready",
  "required_samples": 5,
  "total_samples": 6,
  "heat": {
    "status": "ready",
    "sample_count": 5,
    "total_samples": 6,
    "required_samples": 5,
    "effective_lead_minutes": null,
    "effective_lead_source": "history",
    "partial_sample_count": 1,
    "complete_sample_count": 5,
    "invalid_sample_count": 0,
    "lead_limited_by_max": false,
    "last_quality": "partial",
    "last_evaluation": {
      "scheduled_time": "2026-06-17T07:00:00+02:00",
      "comfort_status": "shortfall",
      "comfort_temp": 20.4,
      "comfort_freshness": "reported",
      "crossing_minutes": 7
    },
    "model_source": "history",
    "comfort_percentile": 80,
    "similar_sample_count": 25
  }
}
```

Direction statuses are `learning`, `ready`, or `unsupported`.

Effective lead sources:

- `initial_model`: Velair is using the initial model for future event-specific predictions.
- `history`: Velair has enough complete similar samples for event-specific predictions.
- `unsupported`: the direction cannot be used for that climate.

## Retention And Reset

Velair keeps up to `learning_history_size` useful samples (`complete` + `partial`) per climate direction, preserving the newest useful samples. It also keeps only the 10 newest `invalid` samples per direction for diagnostics. Invalid samples never consume the useful learning quota and therefore cannot evict data used by the predictor.

Heat and cool samples are stored separately, so a long cooling season cannot evict heating calibration data, and a long heating season cannot evict cooling calibration data. Velair trims history as it saves a new sample. A scheduled assessment or a late crossing can update that row once. Early arrivals due at the same time share one write. Neither retention nor comfort evaluation requires polling.

Users can reset learning for one climate direction from the Preconditioning tab. The reset deletes only that direction's samples; schedules, settings, templates, and the other direction's learning history are kept.

Restoring one climate's default tuning keeps its enabled state and Room Assist settings. Both setpoint offsets return to zero. Velair clears learning only for directions whose offset changes. For example, restoring a heating offset of +2 °C and a cooling offset of 0 °C clears heating samples and keeps cooling samples.

## Limitations

Velair can close a session early only when the effective room temperature source emits a state update. By default that source is the climate entity's `current_temperature`; when Room Sensor Assist is enabled with a selected `room_temperature_entity_id`, it is the selected sensor. If the active source does not publish temperature changes during the preconditioning window, Velair evaluates the result at the scheduled comfort time.

Outdoor temperature support is local-only and optional. The Preconditioning tab uses a dropdown filtered to local `sensor.*` temperature entities, and Velair reads the selected sensor's numeric state. It does not call external weather services, and missing outdoor temperature never invalidates learning.
