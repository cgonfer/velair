# Climate Delivery Coordination

Velair separates authoritative intent from delivery. Persisted configuration
and scheduler runtime determine *what* should happen; the runtime-only climate
delivery coordinator controls *when* an accepted Home Assistant call can be
completed safely.

## Contract

A delivery request supplies a resolver rather than a captured payload. The
coordinator invokes the resolver immediately before each attempt. The resolver
returns an async delivery sequence for the current generation or `None` when
there is no longer an authoritative action.

Per managed climate, the coordinator provides:

- a generation that invalidates older work;
- an async lock around the complete mode/target/options sequence;
- an event-driven availability wait for `unknown`, `unavailable`, or a missing
  Home Assistant state;
- up to two retries, sharing one per-delivery-episode budget between recoverable
  `HomeAssistantError` exceptions and accepted but unconfirmed targets;
- teardown cancellation with no persisted recovery state.

The scheduler must resolve the priority stack again on recovery: stop and
temperature-migration gates, global mode, zone Pause or Boost, effective Mode
and Profile schedule, active Adaptive Preconditioning, then Room Assist's
current calculated target. A closure containing yesterday's service data is
not an authoritative resolver.

## Success boundary

`ClimateManager` uses blocking Home Assistant service calls for every physical
target operation. A scalar or range application can include HVAC mode and
supported fan, preset, swing, horizontal swing, and humidity calls. An
option-only block uses the same boundary but sends only its selected option
services, without a target or HVAC mode. Those calls are sequential, so a
failure can leave earlier controls changed without reporting a successful
block application. The entire sequence must complete before the scheduler
can perform applicable success effects:

- emits `climate_target_applied` or Room Assist applied/restored events;
- writes an applied logbook entry;
- marks an early target applied;
- starts an Adaptive Preconditioning learning session.

The early-target and learning effects apply only to target-based
preconditioning. That success boundary records command acceptance, not physical convergence.
Physical confirmation remains the responsibility of the climate integration's
state reporting.

Planned Return retains a stable preparation identity when delivery is deferred
to the coordinator. Handing off work does not mark the early target applied or
schedule immediate timer retries. A successful current delivery completes that
preparation, including normal schedule application, Keep automatic reassertion,
or Boost restoration. Changes to the authoritative intent still retire obsolete
work; recovery always resolves the current action.

## Mode and target in one intent

A block with both an HVAC mode and a single target sends the mode first. The
service call can return before Home Assistant reports the new mode. In that case
the following `climate.set_temperature` call also names the mode, because an
integration may need it to interpret the target. ESPHome climates with separate
heating and cooling setpoints reject a single target while the reported mode is
`off`. Once the mode has been reported, the target is sent alone.

## Reported-target confirmation

Each accepted physical mode or target call contributes its normalized payload to
a task-scoped delivery receipt. Only actually commanded, non-null control fields
are compared. Room Assist therefore confirms its final corrected target, and a
scalar target does not require an integration to remove inactive range attributes.
The pure climate comparison is shared with command-settling diagnostics rather
than inferred again from the current schedule or from Diagnostics being opened.

Reports arriving before the first deadline need no recovery coroutine or event
waiter. A pending receipt arms one cancellable timer per logical owner, and its
existing availability listener compares relevant reports synchronously. A match
cancels the timer and shares the existing Diagnostics notification coalescing.
At expiry, the timer checks the current receipt and starts a recovery worker only
if the target still differs. The worker rechecks before sending because a report
can arrive between the timer callback and task execution.

Pending timers count as recovery work for cancellation and reconnect gating, but
the listener keeps ownership of comparisons until a worker actually starts.
Unrelated state events and other zones do not restart the budget. The first retry is due after
2 seconds, the second after a further 10 seconds, and the last attempt has a
5-second confirmation-only deadline. State events can resolve the discrepancy
earlier. These waits never hold the delivery lock or delay another zone's normal
delivery. No periodic device reads or polling are added.

Confirmed settling fields are retired using the immediately preceding synchronous
receipt comparison, without reading or matching those values again. Normal pending
and confirmed outcomes do not allocate discarded recovery-history evidence. If a
worker waits for availability, a reconnect that already reports the expected
target confirms it without resending.

Every retry reads current reported state and re-resolves the current authoritative
intent. New targets, pauses, Manual adjustment, stop or unload retire obsolete
work. A later standalone Room Assist write replaces its earlier confirmation
receipt. Retrying an already accepted intent does not duplicate its applied event,
logbook entry or preconditioning learning session.

A genuine unavailable-to-available transition preserves existing reconnection
delivery and starts a fresh episode, even after the previous episode exhausted
its retries. Ordinary reports never reset the budget. A retained unconfirmed
receipt may resolve on a late matching report without another write.

Diagnostics preserves accepted-call delivery status and adds confirmation status,
attempt count and bounded expected/reported evidence. Silent failures that recover
leave a `recovered` entry in the delivery history; an exhausted silent failure is
`unconfirmed`. A matching Home Assistant report is not independent physical-device
verification, because some integrations publish optimistic values.

Room Assist listener refreshes, target restoration, and clearing use the same
per-climate delivery boundary as schedule delivery. The lock order is always
delivery first and Room Assist runtime state second. Success commits contain
only logs, events, notifications, and learning/session bookkeeping; a failure
in those side effects is logged but never causes the physical sequence to be
retried.

Manual services are intentionally non-resilient one-shots. They may use the
same serialization boundary, but must not register delayed availability work
or retry an obsolete manual payload.
