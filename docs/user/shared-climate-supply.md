# Shared climate supply
<!-- velair-docs:start -->
Translations: [English original](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Translation status](../translation-status.md)

---
<!-- velair-docs:end -->

Shared climate supply controls one shared `switch`, such as a boiler request relay,
based on demand from its associated thermostats. Velair can estimate demand from
room temperatures or use the activity reported by the thermostats. Enable a
supply in **Supply control** when its configuration is ready.

## Configure a supply

Open **Supply control** in the Velair panel and choose **Add supply**. The list shows your
supplies; select one to edit its details beside the list, or below it on a narrow
screen. When no supplies exist, the empty prompt offers **Add supply**.
The **Shared supplies** list contains controlled heating or cooling circuits; it
is separate from general thermostat grouping.

Use **Move up** and **Move down** beside saved supplies to arrange this list.
The supply selector in the card editor uses the same order. Moving a supply
saves its display position independently of pending supply edits and keeps its
saved automatic-control configuration. See [Library order](usage.md#library-order).

Set **Supply name**, choose
an existing supply switch, select its **Supply purpose** (Heating or Cooling), and select the managed
thermostats supplied by that circuit. Each switch can belong to only one supply.
Velair's own control switches cannot be supply outputs.

Supply purpose describes what the shared equipment provides. It does not change
the thermostats' HVAC modes: a heating source responds only to heating demand,
and a cooling source responds only to cooling demand.

Each list entry identifies the supply purpose, thermostat count, selected switch
and saved automatic-control status. Edit the supply name, supply switch and supply
purpose directly in the top summary, alongside the enable control.
Each setting appears once; there is no separate Supply settings section. **Switch state**
is the observed entity state; the list's control summary describes the saved setup.
The toggle edits a draft until you save, so an unsaved enabled toggle can coexist
with a saved Disabled status. Demand is not evaluated while control is disabled
or suspended. Information buttons explain these distinctions, switch ownership,
supply purpose and timing without expanding the main form.

Use **Remove supply** (the trash button) in its
list entry; removal remains a draft until you save the supplies. Expand
**Timing options**, **Demand and hysteresis**, or **Associated thermostats** to edit
that part. The help icon beside the feature title opens a summary and this guide.
Switching between supplies retains their unsaved edits. **Save supplies** at the
bottom of the editor applies the complete edited list, including removals. The
action stays visible while you edit a draft and the footer is below the screen.
It remains available in the empty state when the last supply has been removed.
As in Templates and
Presets, there is no separate Discard button. Leaving the tab with unsaved changes
asks whether to discard them; returning then restores the saved list. Navigation
waits while a save or resume request is in progress.

Returning every edited value to its saved value clears the draft, so live
configuration updates and **Resume automatic control** become available again.
Saved edits reach other connected panels even when demand does
not change.

Set the supply's **Demand source** in **Demand and hysteresis**.

- **Hysteresis** is the default. Velair compares room temperature with the target
  to estimate when to request or stop heating or cooling.
- **Thermostat activity** follows reported heating or cooling. Choose this option
  only after confirming that the thermostat reports **Heating** or **Cooling**
  while the shared supply is still off.

Each associated thermostat defaults to **Use supply demand source**. You can set
a different source in **Associated thermostats**. For a thermostat that cannot
report demand before the supply starts, select **Use hysteresis** for that thermostat.

For thermostats using **Hysteresis**, choose the supply's hysteresis mode and
distances. Each thermostat inherits the mode and can override its numeric values.
In each selected thermostat row, **Thermostat hysteresis** chooses **Use supply
hysteresis** or **Custom hysteresis values**. The numeric exceptions and effective
limits appear below the thermostat's demand source.
In **Custom hysteresis** mode, each of the two values can inherit independently. Values are temperature
differences in the panel's current temperature unit; changing units converts
these differences without treating them as absolute temperatures.
Switching a thermostat to **Thermostat activity** retains its saved hysteresis
values for later use.

Numeric fields report invalid values as you edit. Hysteresis values must be
finite and non-negative; leaving a thermostat exception empty inherits the
supply value. Saving is unavailable while any supply has invalid numbers, and
the list marks the supply that needs attention.

Save explicitly to apply the configuration. Enabling the supply gives Velair
exclusive automatic control of its selected switch. Avoid having another
automation continuously control the same output.

Save failures appear beside the save action. Configuration
errors identify the affected supply, field and correction; Velair selects that
supply and opens the relevant section. The field is marked and receives focus.
Home Assistant or connection errors retain their original explanation without
assigning them to an unrelated field. Drafts remain available for correction
and retry, including after removing the final supply.

## Live status

Choose **Live status** in a saved supply's detail header to open its read-only
monitor. It uses the saved configuration, even while the editor has unsaved
changes. Newly added supplies need to be saved before their monitor is available.

The summary shows the supply switch state reported by Home Assistant, the number
of thermostats requesting supply, and the automatic-control state, including
minimum-off or switch-off waits. A request and an On switch do not confirm
physical heating, cooling, valve opening or flow.

When demand is evaluated from temperature and its readings are available, the
thermostat has a line showing its current reading, effective target and start/stop
thresholds. A hatched band using the same theme colour as Room Assist marks the
interval between the two limits, independently of whether supply is requested.
When the room requests supply, a thin coloured arrow lies on the temperature
track from the current reading towards the stop limit: orange for heating,
blue for cooling. It indicates requested temperature direction, not physical
heat flow or confirmed equipment operation. With no demand the arrow disappears
and the current marker is neutral; the static band remains visible. Temperature increases
from left to right for both heating and cooling. Values and threshold labels
remain visible without hovering, including on mobile screens.
Current and target values are centred over their actual positions on the line;
close labels use separate rows. Each start/stop marker groups its threshold
temperature and signed distance from target, so the readings and their distances
can be understood together without a separate limits table.

Labels emphasise the next relevant switching limit. During demand, **Stops at**
identifies the stop limit. Before the current reading passes the start threshold,
that threshold is simply the **Lower limit** for heating or **Upper limit** for
cooling. Once the reading passes it into the retained band, **Restarts at**
identifies the boundary for the next cycle. With no demand, **Starts at** is
highlighted and the other boundary uses a neutral limit label. Coincident limits
share a single marker. Unknown demand stays neutral without assuming a request.

For thermostats using **Thermostat activity**, the temperature line shows the
current reading and the thermostat's reported target or target range when
available. Orange waves mark a heating request and blue waves mark a cooling
request. They pulse once when a new request arrives while you are viewing the
monitor, then stay still until the request ends. With reduced motion enabled,
the waves are always still. The supply summary separately shows the observed
switch state and any timing delay. Missing activity is shown as unknown.

When Room Assist owns demand, the monitor identifies that source and uses its
room sensor and committed control limits instead of treating a corrected
thermostat setpoint as the room target. A compact **Why isn't my hysteresis
used?** question opens an explanation of Room Assist's priority and the inactive
saved supply settings. It stays closed until selected and preserves the chosen
open state during live updates. Normal start/stop instructions are not repeated
below the graph; unavailable or unevaluated data still has an explanation. For example,
a 17 °C comfort target with Room Assist limits of 16 and 18 °C means a start
distance of 1 °C below target and a stop distance of 1 °C above target, even if
the unused supply start distance is 0.2 °C. Native Room Assist ranges can use
one switching boundary: coincident start/stop markers do not mean that the
distance from the comfort target is zero. Missing readings or unevaluated demand
are shown explicitly rather than retaining an earlier request as live data.
Off thermostats and disabled or suspended supplies keep available current
readings visible without presenting unevaluated targets or control limits.

The monitor receives updates while open and stops its subscription when closed.
It shows the latest readings reported to Home Assistant; it does not increase
the devices' reporting frequency, simulate temperatures, or store a history.

## How estimated demand works

New supplies created in the panel use **Stop at target**, with **Activation
hysteresis** of **0.3 °C** or **0.54 °F** and zero **Deactivation hysteresis**. These are equivalent
temperature differences; thermostat overrides inherit the supply values unless
you choose custom values. The examples below use different values to show
each mode clearly.

When **Hysteresis** is the demand source, it defines a start threshold and a stop
threshold. Between them, previous demand is retained. All comparisons include
the threshold itself. These examples use a 22 °C target:

| Mode | Values | Heating: start / stop | Cooling: start / stop |
| --- | --- | --- | --- |
| Stop at target (default) | Activation hysteresis 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Symmetric | Symmetric hysteresis 0.5 °C per side | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Custom hysteresis | Activation hysteresis 0.5 °C; deactivation hysteresis 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

The temperature diagram in **Demand and hysteresis** updates as you edit the
supply's purpose, mode or distances. It uses a labelled example target rather than
a thermostat's live target. Temperatures appear beside their start and stop
markers; brackets link each hysteresis distance to the example target.
The labelled room-temperature axis increases to the right. The note below explains
that an existing request continues between start and stop; otherwise none starts.
Between the limits, the previous demand is retained. Heating requests supply on the
colder side, while cooling requests it on the warmer side. The diagram explains
estimated demand, without simulating equipment operation or timing delays.
Its example target is 22 °C or 72 °F. If a numeric value is empty, incomplete or
invalid while editing, a grey diagram without temperature readings preserves
the preview's height until the value is valid again.

**Activation hysteresis** is the temperature difference from the target before
heating or cooling is requested. **Deactivation hysteresis** is the temperature
difference past the target before the request stops. **Symmetric hysteresis**
applies the same temperature difference on each side of the target; it is not
the total band width. **Custom hysteresis** lets you set activation and
deactivation separately. Both accept zero; with both zero, exactly at target means no demand.
Inside the band after a restart, target change or hysteresis configuration change,
no new demand is assumed. Switching modes preserves previously entered custom
stop values, which apply again when you return to **Custom hysteresis** mode.

**Stop at target** is the recommended starting point for ordinary thermostats.
**Symmetric** and **Custom hysteresis** are advanced choices: a thermostat may close its valve or
stop its compressor at the target before the room reaches a beyond-target stop
threshold. The shared source could then remain requested. These settings estimate
demand; they do not change the thermostat's own switching limits or force heat flow.

Keep separate heating and cooling supplies' thresholds apart when they share a
range thermostat. Large stop distances can retain a heating request while cooling
starts, or vice versa. Shared supplies aggregate independently; they do not provide an
interlock between opposing outputs. Use suitable equipment interlocks where needed.

The source is requested when at least one associated thermostat has valid demand.
An off thermostat or incompatible HVAC direction does not request supply,
except for a valid pending [Equipment shutdown](#equipment-shutdown) request
owned by Room Assist.
Unavailable or missing temperature data is shown as unknown demand; it does not
retain an earlier request indefinitely. Other valid rooms can still request supply.
With no valid requesting room, the supply requests off after its configured delay.

Current thermostat targets are used, including manual changes and targets applied
by Adaptive Preconditioning or Planned Return. Pausing a schedule does not disable
automatic supply control. A valid temperature range uses its lower bound for
heating and upper bound for cooling by default. For a fixed Heat or Cool range
with a **Reference setpoint** selected in **Settings → Managed climates**, supply
control uses that same selected boundary and the fixed mode's direction. An
ambiguous target cannot request supply.

## How thermostat activity works

In Home Assistant, open **Developer tools → States** and find the thermostat's
`climate` entity. Check that its `hvac_action` attribute changes to `heating` or
`cooling`, as appropriate, while the shared supply is still off. Confirm this
before choosing **Thermostat activity**. A thermostat that only reports the action
after the supply starts needs a different demand source to start that supply.

An available thermostat in a compatible HVAC mode requests supply when its action
matches the supply purpose. An idle thermostat does not request supply. A missing
or unrecognized action is unknown demand and cannot request supply. Velair keeps
using the chosen source. To use temperature for this thermostat, select
**Use hysteresis** in its thermostat row. Other thermostats with valid demand can
still request supply.

When a room group uses **Thermostat activity**, Velair checks the group's selected
delivery thermostat or all delivery thermostats, according to its delivery mode.
Any matching active member can request supply. If none requests supply and one
of those activity readings is unknown, the room group's demand is unknown.

## Room Assist

A blue information panel at the top of **Demand and hysteresis**, before the mode
selector, explains Room Assist's priority and when the supply hysteresis applies.

When Room Assist owns a room's active target, shared supply follows its confirmed
effective demand regardless of the configured source. During ordinary regulation,
fixed heating's `towards_upper` phase requests heat and fixed cooling's
`towards_lower` phase requests cooling.
Native range control follows its committed direction. Room Assist's switching
limits remain authoritative; supply hysteresis and room overrides are not applied
a second time.

During advance preparation with a positive configured setpoint offset, Room Assist
also includes that preparation's temporary heating or cooling request in its
effective demand. Its ordinary hysteresis phase is retained separately. For
example, a heating objective of `21 °C` with preparation margin `0.1 °C` can request
heat until `20.9 °C`, even if the ordinary phase was resting. Cooling toward `24 °C`
mirrors this at `24.1 °C`. The device's temporary setpoint is not a new room objective.
When the extra ends, Room Assist resumes its ordinary demand; this may stop or
continue the request. Supply still applies its existing delays, minimum times and
aggregation across rooms, without a separate preparation rule.

Only confirmed, current control intent is used. An invalid or pending assisted
target is unknown until a valid commit is available. Retiring preparation also
invalidates its old temporary request if restoring the normal target fails.

The corrected thermostat target is not compared against an external room sensor.
Room Assist can stop requesting supply even while the thermostat still reports
the same adjusted target.

Without Room Assist, supply uses the configured demand source. When using
**Hysteresis**, a preparation offset can change the thermostat target used to
estimate demand. When using **Thermostat activity**, the request follows the
thermostat's reported action during preparation.

### Equipment shutdown

Room Assist's optional [Equipment shutdown](room-assist.md#equipment-shutdown)
can keep a climate off while retaining its current room target and hysteresis.
Supply control follows that same thermal demand; it does not apply its own
hysteresis to the corrected setpoint or treat a pending protected start as a
new room target.

When room demand appears, Supply's **Switch-on delay** starts immediately,
including while the climate waits for **Minimum time off**. Those waits run
alongside the supply's own remaining minimum-off protection. The source may
start only while demand remains valid and at least one associated terminal has
an available, accepted compatible On mode and target. The climate does not wait
for the source to turn on before accepting its own start request.

For example, if the climate has `60` seconds of protection remaining and Supply
requires `20` seconds of continuous demand, both countdowns start with demand.
The source can start after `60` seconds, subject to delivery and its own
protection; another `20`-second delay is not added then. Another room's ongoing
demand does not reset that shared confirmation clock.

When aggregate thermal demand ends, **Switch-off delay** starts while any
climate's **Minimum time on** is still completing. An already-on source is held
until the later eligible time, rather than starting a fresh full switch-off
delay after the climate hold. A minimum-on hold alone cannot start an off source.
Other requesting rooms can still keep the source on, and an unavailable terminal
or failed Off command cannot retain source demand indefinitely.

The outputs protect different equipment. Their minimum-off intervals begin at
their own mode or switch transitions, so coordinated waits are not always one
universal maximum. Automatic control does not shorten a valid physical-output
protection just because another output has finished waiting.

If the room sensor is lost, Room Assist returns the climate to its current
scheduled mode and target when start protection allows. Supply returns to the
configured demand source only after that restoration is accepted. If the readings
for that source are unusable, demand is unknown. A manual suspension of Supply
remains suspended throughout this process.

Use the switch for a **distinct shared source**, such as a boiler request relay.
A switch that indirectly turns off the same managed climate creates two command
paths for one device and is not supported as a second shutdown actuator. Velair
cannot infer arbitrary physical relationships between a switch and a climate.
The Room Assist graph shows climate requests and associated source states
separately; an accepted command or On report does not prove heat flow, valve
opening or physical compressor operation.

## Timing and manual control

**Switch-on delay** requires continuous demand before starting the supply.
If demand disappears or becomes unknown, the countdown resets. The countdown
belongs to the supply: one room can stop requesting while another continues
without restarting it. **Minimum time off** delays a new start after the switch
turns off. When demand appears, the wait is whichever is longer: the **remaining
minimum time off** or the **full switch-on delay**. They are not added together.

For example, with a 60-second minimum time off and a 20-second switch-on delay:

- If the supply has been off for a day, protection has already finished. Wait
  only 20 seconds from when demand appears.
- If demand appears immediately after shutdown, wait 60 seconds, the longer of
  the two configured times.
- If demand appears 50 seconds after shutdown, only 10 seconds of protection
  remain. Wait 20 seconds from when demand appears, allowing a start 70 seconds
  after shutdown.

Demand must remain present throughout the wait. Live status shows the remaining
wait and whether demand confirmation or minimum time off is preventing the start.
Setting either timing option to zero disables only that wait; the other still applies.

**Switch-off delay** requires a continuous period without demand before switching
off; returning demand cancels that delay. All three timing settings accept whole
seconds from 0 to 86,400 and default to zero. There is no forced
minimum on period keeping the source active after valves may have closed.

Renaming a supply or editing a currently unused stop distance does not restart
its demand cycle or switch-off delay. Re-enabling a supply uses the switch's
latest reported off transition to enforce its minimum time off.

Turning an enabled supply's switch off outside Velair suspends automatic
control. A persistent Home Assistant notification and an Activity entry explain
that the supply was turned off outside Velair and remains paused until resumed.
The pause reason also appears beside **Resume automatic control** and in Live
status. Available room temperatures remain visible while automatic control is paused.
Use **Resume automatic control** to evaluate current demand again; resuming does
not necessarily turn the supply on. A new switch-on delay starts when demand is
confirmed, and minimum time off still applies. The suspension is saved
across restarts. Saving other supply changes does not clear it. Disabling or
removing a supply requests off for its previously controlled output.

A newer manual switch-off takes precedence over a save or resume already in
progress. Resume again explicitly if you want automatic control after that
switch-off. Manual suspension also remains saved across temperature-unit
migration and restart.

An unavailable switch or failed command is displayed in the supply. Delivery
attempts are bounded and do not repeat on every sensor update. Home Assistant
accepting a command does not prove that the physical equipment operated.

Imported supplies are disabled and suspended. Review the output, rooms and demand
sources, enable the supply, save it, and explicitly resume automatic control when
appropriate. Backups that include configured demand sources require at least
portable model 34. **Zero** temperature step alignment requires model 35 and
the **Restore previous setup** return destination requires model 36. The
[exported sections](usage.md#portability) determine which model Velair uses.

## Supply correction notices

When automatic control is active and Home Assistant reports the switch on while
there is no demand, Velair requests switch-off after applying the
configured delay. If the on report had no matching Velair command and Home
Assistant reports an off transition that matches Velair's request, Velair posts
an individual correction notice. A correction counts only when Home Assistant's
context links the off report to the request and demand is known to be absent.

Three corrections for the same supply and switch within ten minutes trigger a
repeated correction notice. Individual correction, repeated correction and
pause notices each have their own notification and 15-minute reporting limit per
supply and switch. Reassigning the switch resets the count of repeated
corrections. Velair posts a persistent Home Assistant notification. When Home
Assistant's Activity integration is available, Velair also adds an **Activity**
entry for the switch.

Open the switch's on event in **Activity** to see whether Home Assistant shows
the action or automation that caused it. When only a state change is recorded,
check the device integration's logs for a command or a state refresh. For
example, a device integration can report off immediately after a request and
later report on again while the physical relay stayed on. The notices describe
the reported states and Velair's switch-off requests. Use device feedback to
verify physical switching.

## Preconditioning master and performance

The [Preconditioning master](adaptive-preconditioning.md#preconditioning-master)
constrains dependent rooms' preparation start. Shared supply instead follows room
demand. A TRV-controlled boiler installation does not automatically need a master;
Velair does not create dependencies between these settings.

The controller listens to configured entities and uses one coalescing worker and
at most one timer per supply. It does not poll, save temperature samples, or require
an open browser. Routine temperature changes without a meaningful control-state
change do not broadcast a new full panel snapshot.
