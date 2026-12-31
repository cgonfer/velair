# Room Assist
<!-- velair-docs:start -->
Translations: [English original](room-assist.md) · [Español](room-assist.es.md) · [Français](room-assist.fr.md) · [Deutsch](room-assist.de.md) · [Italiano](room-assist.it.md) · [Nederlands](room-assist.nl.md) · [Polski](room-assist.pl.md) · [Português (Brasil)](room-assist.pt-br.md) · [Português (Portugal)](room-assist.pt-pt.md) · [Русский](room-assist.ru.md) · [Translation status](../translation-status.md)

---
<!-- velair-docs:end -->

Room Assist lets Velair use a separate room temperature sensor for one managed climate while still controlling the real `climate.*` entity.

With a **Temperature only** block, Room Assist is suspended while the climate
is off. It does not turn the climate on or restore an earlier HVAC mode when
clearing its previous correction. After an external turn-on, it can assist
using the actual compatible mode without requesting a mode change. Updating
the scheduled target while off still depends on the climate integration.

This is useful for TRVs, radiator valves, wall thermostats, or AC units whose built-in temperature reading does not represent the real room temperature. For example, a TRV mounted next to a radiator may report `22 °C` while the room sensor still reports `20.5 °C`.

All calculations use the managed climate entity's native Home Assistant unit. The examples below use Celsius for readability, but the same hysteresis limits, signed correction, scheduled-target protection, range width, target step, and physical-limit handling apply directly in Fahrenheit. For example, a `4 °F` room error is a `4 °F` correction; it is not treated as an absolute temperature or given the Celsius-to-Fahrenheit offset.

Room Assist is local and event-driven. Velair does not poll continuously and does not send sensor data outside Home Assistant.

## What It Does

Velair keeps the scheduled target as the real user target, but temporarily adjusts the target sent to the climate entity from the external room sensor and the climate's own reading.

Optional [Equipment shutdown](#equipment-shutdown) also lets that same demand
decision switch a compatible climate off and restore its scheduled mode when
demand returns. It is disabled by default.

For a single target in fixed `heat` or `cool`, a non-zero deadband creates two switching limits. With **Default** braking, Room Assist remembers which limit it is moving toward and changes direction only when the external room sensor reaches the opposite limit. This creates a real external-sensor hysteresis cycle instead of allowing the climate's internal sensor to start a new cycle near the central target. Maximum assist delta caps the signed correction calculated from the active limit. Optional braking levels can withdraw demand more firmly; **High** begins that withdrawal at the scheduled target instead of the far switching limit.

Scalar `auto` and `heat_cool` targets, and native `heat_cool` ranges, retain their neutral or range-margin behavior. Velair does not force those modes to alternate between active heating and cooling across a scalar hysteresis cycle.

The climate entity remains the actuator. Velair does not create a virtual climate entity and does not bypass device firmware. If your thermostat or TRV supports binding an external sensor directly, that device-native option is still usually the best first choice.

For two setpoints in fixed `heat` or `cool`, first select **Reference setpoint**
for that climate and mode in **Settings → Climates and groups**. Choose **Lower
setpoint** or **Upper setpoint** according to which value your device actually
uses in that mode; Velair does not infer this from its range capability. The
selection is shared with Adaptive Preconditioning.

Room Assist uses the selected boundary as its fixed heating or cooling target,
including the scalar hysteresis cycle and scheduled-target protection. It moves
both setpoints by the same amount, preserving their separation. Both boundaries
must fit the climate's target step and physical limits, so the other boundary
can limit the available correction. Physical-limit information remains available
in the graph and **Technical data**.

With **Not configured**, fixed-mode pairs are delivered unchanged without Room
Assist correction. Ranges in `auto` remain unsupported for assistance; native
`heat_cool` bands keep their existing behavior. Saved Room Assist settings are
retained. A reference or mode change clears obsolete assistance without restoring
an old corrected target over the new intent.

## Setup

1. Open the Room Assist tab.
2. Expand the climate you want to configure.
3. Under **Room Sensor Assist**, choose **Fixed sensor** or **By schedule**, configure the selected option, and save any mode change.
4. Enable Room Sensor Assist.
5. Adjust Room Assist deadband to set the lower and upper switching limits for
   fixed heating or cooling around its scalar target or selected range reference,
   or the neutral margin for scalar automatic modes and native `heat_cool` bands.
6. Adjust Maximum assist delta if the default is too small for that room or
   lower than the target gap the thermostat may need to stop heating or
   cooling.
7. Optionally choose **Braking: Moderate** or **High** for stronger demand withdrawal. These levels require a Room Assist deadband greater than zero. **Default** preserves the existing behavior.
8. Optionally set **Minimum request margin** if small corrections do not make the thermostat respond. **Minimum withdrawal margin** initially follows it; enter a separate value or choose **Use request margin** to restore inheritance. Both margins must fit within Maximum assist delta. Leave request at `0` and withdrawal inherited to preserve the existing behavior.
9. Optionally enable **Limit setpoint to scheduled target** for fixed heating or cooling. This prevents the final assisted setpoint from going below the scheduled heating target or above the scheduled cooling target. It is off by default.
10. Adjust Refresh delay if sensor updates feel too slow or too chatty.
11. Optionally expand **Equipment shutdown** and enable **Turn equipment off when demand ends**. Configure **Minimum time on** and **Minimum time off** for commanded mode changes; both default to `0` seconds.

Only the selected option is shown. When **Fixed sensor** is already the saved mode, changing its sensor saves immediately. Switching between **Fixed sensor** and **By schedule** changes a draft: **Save** applies the mode and its settings, and **Cancel** restores the saved configuration. Switching options retains the fixed sensor and the saved schedule; it does not activate both at once.

### Understand and try

The settings are grouped by purpose and all groups start collapsed; expand the
ones you need. **When to request and withdraw** contains the band and braking.
**Thermostat response** contains both
minimum margins and Maximum assist delta. **Protection and updates** contains
the scheduled-target limit and Refresh delay. **Equipment shutdown** contains
the optional Off action and its minimum mode times. Closed groups summarize their
saved values, including withdrawal inheritance and an enabled target limit.
The normal controls still save when changed. Longer explanations are available
from their help buttons instead of occupying the configuration permanently.

Choose **Understand and try**, or **See effect** inside a field's help, to open
an independent trial. The graph comes first. Questions below it explain the
available adjustments and reveal their controls; opening a question does not
choose values. General entry starts with these questions closed. **See effect**
opens the question for that field. Each question offers a way to compare changes;
its field descriptions explain what each control changes. An information message
above the graph follows the selected step without covering its contents.
The visible example notice states that no commands are sent and temporary
preparation is not included. **Room**, **Target**, **Equipment** and **Setpoint**
use the same names as the live Room Assist graph. Here, Setpoint is a computed
example request, never evidence of delivery. The message distinguishes that
equipment setpoint from the room reading at which demand stops or resumes.

1. Select the example's fixed Heat or Cool mode.
   Scalar targets and fixed ranges with a configured reference are supported.
   Auto and native Heat/Cool remain configurable but are not reproduced here.
2. Open a question and edit its trial values. Related controls appear together,
   for example request margin and maximum correction.
   A withdrawal value of zero remains independent; **Use request margin**
   restores inheritance.
   A compact comparison beside the active controls keeps the result accessible
   on mobile. Its explanation follows the edited or explicitly selected setting;
   tabbing to another input does not attribute the previous change to that input.
   With several changes pending, Current/Trial compares the complete trial.
   **See where it changes** navigates cached results without changing values or
   sending another preview request. A setting need not change every sample;
   existing device steps, limits and phase can absorb its effect.
3. Switch between **Current** and **Trial** at the same example step. Play,
   pause or step forward/backward. Playback moves the graph smoothly between
   computed samples; pause holds the entire visible transition, including every
   marker, connector and circle size. The graph reserves its
   height so overlapping labels do not move the surrounding controls. It says
   **Example** and **Setpoint**; these are computed requests, not delivered
   commands. Device steps, physical limits and protections can absorb a change.
   While paused, **Setpoint** retains its name and identifies the last calculated
   equipment value with a separate explanation; it is not an interpolated command.
   The Room chip shows the reading at
   the frozen position. Editing a regulation setting keeps that room reading
   and outward or return part of the cycle. Both variants recalculate their own
   phase history at that reading; the old sample number is not reused as a
   substitute for the same temperature. A band change updates the hatching and
   legend even when High braking still withdraws at the scheduled target.
4. Expand **Example data and details** to inspect or edit the example target and internal
   reading. Available real values initialize the example; supplied values are
   identified when a reading was unavailable. These inputs are never applied to
   the real schedule or equipment mode. Graph details, technical data and cycle
   stage shortcuts are always available.
   Changing example mode, target or internal reading starts a new cycle.
   Example ranges must retain a positive, deliverable width with the equipment's
   step and limits. Incompatible values are rejected rather than silently
   narrowing the band. Correct them in the example data; they are retained after
   an error, and the previous graph is identified as the last calculated example.
5. After editing, review the aligned **Current** and **Trial** columns in
   **Changes to apply** and choose **Apply changes**, or discard the trial.
   Only edited Room Assist settings are saved. If configuration, ownership,
   capabilities or units change, update and review the example before applying.
   A failed request retains the draft for correction or retry.

Click outside the dialog, use its close button, press Escape or choose **Discard**
to leave the example. If Room Assist settings differ from their saved values,
confirm before discarding them; cancelling keeps the trial open. Changes to
illustrative readings, example mode and playback do not require confirmation.
The dialog stays open while **Apply changes** is saving.

The room readings follow an illustrative outward-and-return path; the internal
reading is frozen unless edited. The example does not predict room movement,
thermal inertia or heating/cooling time. It shows ordinary regulation without a
temporary preparation extra. High uses the step count already configured in
Settings; its depth is not a second editable setting in the trial.

Refresh delay has a separate virtual event sequence. The first reading starts
the update window; later readings update its input without extending that
deadline. Velair currently uses the smallest delay among active Room Assist
candidates. The example shows configured and effective delay when another zone
reduces it. Virtual seconds describe this event window, not a thermal forecast.
Visiting this event view retains the paused room-cycle position for returning
to the graph. **Return to cycle**, or closing the delay question, restores that
position and keeps the trial settings. Refresh delay changes update timing, not
the spatial control band.
Playback, pause and resume reuse computed results without preview requests.
Pausing captures the illustration immediately; it does not replace the drawing
with an earlier or later calculated sample. A setting edit evaluates the frozen
room reading through the read-only preview. Complete circles change size smoothly
when temperatures coincide or separate; the live graph keeps its existing markers.
Visual motion does not interpolate new control
decisions: numeric requests remain the calculated sample values. Playback pauses
when the page is hidden and stops when closed; reduced-motion users can
navigate without automatic playback. Explicit graph-view navigation releases the
frozen illustration to its calculated sample. Exploring never sends climate commands,
saves configuration, changes live phase or adds learning observations.

### Optional braking

Braking changes the setpoint sent to the equipment while keeping your scheduled
temperature as the real room target. It is available in fixed **Heat** and
**Cool**, including two-setpoint devices with a configured reference setpoint.
It does not change scalar automatic modes or native `heat_cool` bands.

Let **T** be the scheduled target, **H** the Room Assist deadband and **S** the
equipment's effective target step:

| Braking | Heating: withdraw demand | Heating: request heat again | Cooling: withdraw demand | Cooling: request cooling again |
| --- | --- | --- | --- | --- |
| Default | Existing behavior | Existing behavior | Existing behavior | Existing behavior |
| Moderate | At T + H | At T − H | At T − H | At T + H |
| High | At T | At T − H | At T | At T + H |

During withdrawal, **Moderate** limits the heating setpoint to at most **T − S**
or the cooling setpoint to at least **T + S**. **High** uses **two steps** by default.
If the existing calculation already withdraws more demand, Velair keeps that
stronger result. These are fixed limits while braking is active: sensor updates
do not keep subtracting or adding another step.

To change High's depth for one zone, open **Settings → Climates and groups**
and set **High braking steps** for that climate or group. The setting accepts
whole numbers from `2` through `10` and shows the equivalent temperature
difference using the equipment's effective target step and current unit. It is
saved independently for each zone; it applies only when **High** is selected in
Room Assist. **Default** and **Moderate** do not use this setting.

For example, `3` steps at `0.5 °C` each equal a `1.5 °C` difference. Three steps
at `1 °F` each equal a `3 °F` difference. The step count is not a temperature and
does not change during Celsius/Fahrenheit conversion; the equivalent difference
follows the effective equipment step. Room Assist keeps its existing selector
and displays the configured count and equivalent difference.

For example, with a `20.5 °C` heating target, `0.5 °C` deadband and `0.5 °C`
equipment step:

- **Moderate** withdraws demand at `21 °C`, with an equipment setpoint no higher
  than `20 °C`.
- **High** with its default two steps withdraws demand at `20.5 °C`, with an equipment setpoint no higher
  than `19.5 °C`.
- With **High braking steps** set to `3`, High still withdraws at `20.5 °C`,
  but its equipment setpoint is no higher than `19 °C`.
- Both request heat again when the external sensor reaches `20 °C`.

Changing High's step count changes the setpoint limit, not the withdrawal or
reactivation temperature. In cooling, the corresponding limit is above the
scheduled target instead of below it. This is a fixed adjustment; it does not
increase progressively while the room remains outside the band.

Before withdrawal begins, the existing assistance calculation is unchanged.
Braking remains active until the reactivation limit is reached, even when the
room crosses the central target. When assistance starts or restarts with the
room already inside its band, it keeps the existing prudent initialization
without deliberately starting a conditioning cycle.

The live status shows the effective withdrawal and reactivation temperatures.
The graph keeps the nominal deadband visible and distinguishes the effective
braking thresholds. Shared supply demand follows the same committed phase.

Disable **Equipment shutdown** and choose **Default** before setting the deadband to zero. A saved braking level
is retained when the current mode or temperature reference cannot use it, and
the live status explains why additional braking is inactive. Invalid stored
combinations suspend additional braking rather than silently changing your
deadband.

Physical minimum and maximum setpoints can limit the available braking. With
two setpoints, the complete pair moves together and either boundary can limit
the shift. **Technical data** distinguishes the requested and applied result and the graph
identifies the reached limit.

Braking reduces requested heating or cooling; it does not confirm that the
valve, compressor or thermostat has stopped. Device control, minimum run times
and thermal inertia can still cause overshoot. This setting does not learn
cycles or withdraw demand before the scheduled target. Validate it with real
heating and cooling cycles before relying on a level for a particular room.

### Equipment shutdown

**Turn equipment off when demand ends** changes the action taken at the existing
Room Assist switching limits. It does not create another hysteresis or change
Default, Moderate or High thresholds. Without the option, withdrawal changes the
equipment setpoint as before. With it, Room Assist can send `off` and later
restore the current scheduled **Heat** or **Cool** mode and target.

This option requires a valid external room sensor, a positive Room Assist
deadband, an explicit Heat or Cool block and a climate that advertises `off`.
Fixed-mode ranges use their configured **Reference setpoint**. **Temperature
only**, **Keep current mode**, automatic modes and native bidirectional ranges
keep their existing behavior. Saved settings are retained while a block or
device cannot use them; live status explains the inactive reason.

For example, with Heat at `21 °C`, a `1 °C` deadband and High braking, Room Assist
withdraws demand at `21 °C` and requests heat again at `20 °C`. Equipment shutdown
uses those same limits to request Off and Heat. The room objective remains
`21 °C` while the climate is off. Cooling reverses the temperature direction.

**Minimum time on** and **Minimum time off** accept whole seconds from `0` to
`86400`. Both default to `0`, which disables that wait. Minimum time on postpones
only a temperature-driven shutdown. Until it ends, the existing setpoint
withdrawal remains in effect. An explicit Off block or manual takeover still
takes priority. Minimum time off protects a new automatic start, including
native restoration, Boost and later schedule blocks. Changing a setting
recalculates the remaining protection from the original mode transition; it
does not restart a full countdown on every sensor update.

If the room sensor becomes unavailable, Velair suspends this regulation and
restores the current scheduled mode and target when start protection allows.
After that restoration is accepted, [Supply control](shared-climate-supply.md#equipment-shutdown)
can use the equipment's native target and temperature again. When a climate
hides its internal temperature while off, the external room sensor can still
determine when demand returns; the scheduled target is restored before ordinary
setpoint correction resumes with valid device readings.

Turning this option off retains its saved times and any already pending start
protection. Restarting Home Assistant respects the existing setting for applying
the active schedule at startup. Velair does not persist an old target or a
hysteresis phase to replay. It reconstructs mode protection from available state
and waits the full configured interval if the transition age is uncertain.

The graph keeps the existing stop and resume limits and adds the requested
shutdown/reactivation action, mode, waiting reason and eligible time. A setpoint
retained while off is context, not a request to operate. Associated Supply
statuses appear separately because another room can keep a shared source on.
**Understand and try** shows the same action and a separate illustrative timing
sequence: the temperature-path samples do not imply elapsed time. Neither the
graph, accepted service calls nor reported modes establish physical compressor
or valve operation; minimum times protect commanded mode transitions.

Room Assist switches the managed `climate`, not a separate switch. A Supply
switch must operate a distinct shared source, not provide a second route to
turn the same climate off. See [Equipment shutdown and shared supply](shared-climate-supply.md#equipment-shutdown)
for the coordinated timing rules.

Portable exports use model **33** to preserve Equipment shutdown and its times,
separate request and withdrawal margins, the optional scheduled-target limit,
High braking step count, braking level and preparation offsets. Older
supported imports without a High step count use `2`. Keep a backup
from the earlier version if you need to downgrade; older Velair versions cannot
import model 33 exports. Older supported imports without Equipment shutdown
settings leave it disabled with both minimum times at `0`.

### Minimum control margin

Some thermostats need a substantial gap between their internal temperature and
the requested setpoint before they respond. A radiator-mounted sensor can read
several degrees above the room while the external room sensor still asks for
heat. **Minimum request margin** requests at least this gap while asking for
heating or cooling. **Minimum withdrawal margin** strengthens the correction in
the opposite direction when withdrawing demand. Request defaults to `0`;
withdrawal follows request unless you enter a separate number. The default
behavior is unchanged, including updates from older clients.

These settings have different purposes:

| Setting | Purpose |
| --- | --- |
| Room Assist deadband | Determines the external-room switching or neutral band. |
| Minimum request margin | Strengthens a request relative to the thermostat's internal reading. |
| Minimum withdrawal margin | Strengthens withdrawal; initially follows the request margin. |
| Maximum assist delta | Caps that correction; raising the maximum alone does not request a larger correction. |
| Braking | Changes demand-withdrawal thresholds and adds a scheduled-target protection. |

Both margins support `0–10 °C` (`0–18 °F`) and cannot exceed Maximum assist delta.
If the settings conflict, Velair asks you to increase the maximum first or reduce
the margin. It does not change either setting automatically. The input increments
follow the equipment's effective target step.

Room Assist first checks its ordinarily rounded setpoint against the equipment's
internal reading. If that gap already reaches the selected minimum in the
requested direction and stays within the maximum, the setpoint is kept. The
minimum is not added to an already sufficient correction.

With an effective `0.5 °C` step:

| Internal reading | Ordinary setpoint | Minimum | Result before later protections |
| --- | --- | --- | --- |
| `22 °C` | `23.5 °C` | `0.5 °C` upwards | Keep `23.5 °C`: the gap is already `1.5 °C`. |
| `22.2 °C` | `22.5 °C` | `0.5 °C` upwards | Use `23 °C`: `22.5 °C` provides only `0.3 °C`. |
| `22.3 °C` | `22 °C` | `0.5 °C` downwards | Use `21.5 °C`: `22 °C` provides only `0.3 °C`. |

Upwards applies to requesting heat or withdrawing cooling; downwards applies to
requesting cooling or withdrawing heat. The comparison uses the internal reading
as reported, without rounding that reading to the setpoint step first.

A positive minimum also retains the existing maximum-correction protection.
For example, withdrawing heat from an internal `21.4 °C`, an ordinary `20.5 °C`
setpoint is `0.9 °C` away. With maximum `0.6 °C` and minimum `0.1 °C`, use
`21 °C` to stay within the maximum. A zero minimum keeps the legacy calculation
and rounding unchanged. Neither minimum changes the room's switching band.

For example, configure a `19.5 °C` heating target, `±0.3 °C` deadband, **Default**
braking, and both margin and maximum at `10 °C`. With an internal reading of
`21.5 °C` and a compatible `0.5 °C` target step:

| External room sensor | Room Assist phase | Requested equipment setpoint |
| --- | --- | --- |
| At or below `19.2 °C` | Request heat towards `19.8 °C` | `31.5 °C`: internal reading + 10 |
| Rising through the band | Keep requesting heat | Current internal reading + 10 |
| Reaches `19.8 °C` | Withdraw heat until `19.2 °C` | `11.5 °C`: internal reading − 10 |

The internal reading can change, so subsequent requests use its current value.
The room target remains `19.5 °C`; the large equipment setpoints do not widen
the room's comfort band. Moderate or High braking retains its own stop/resume
thresholds and keeps an existing stronger withdrawal result.

Fixed cooling works in the opposite direction. For a `24 °C` target,
`±0.3 °C` deadband, internal reading of `26 °C`, and margin/maximum of `10 °C`,
Room Assist requests `16 °C` while cooling is needed and requests `36 °C` when
the room reaches `23.7 °C`, before applying device limits. Cooling resumes at
`24.3 °C`. With zero deadband and no retained phase, only non-zero corrections
are strengthened; equality stays neutral.

Automatic scalar modes and native **Heat/Cool** ranges strengthen only active
heating or cooling requests. Inside the room's neutral band they keep the
existing maintenance behavior. Lowering a setpoint strongly to stop heating
could otherwise start cooling on a bidirectional device. For native ranges,
both boundaries move together and retain their original separation. Fixed-mode
pairs use their configured reference setpoint; unsupported range configurations
remain unsupported.

Device steps and physical limits can prevent the requested margin. For example,
with internal reading `21.7 °C`, margin/maximum `10 °C` and a `0.5 °C` grid,
there is no grid point exactly `10 °C` away. Velair chooses a valid correction
within the maximum when possible and reports that the step limits the margin.
With two setpoints, preserving the range width can further restrict movement.
The live explanation and **Technical data** identify an active or limited margin.

Scheduled-target protection, braking and temporary preparation offsets can
produce a final displacement larger than Maximum assist delta. That setting
limits the Room Assist correction rather than every subsequent protection or
temporary extra. During preparation, the margin follows the current preparation
direction before its extra is added.

This feature requests a setpoint gap. It does not confirm physical valve
opening, compressor operation or an immediate stop. Use the lowest margin that
works for your equipment and check complete real heating or cooling cycles.

Setting withdrawal to `0` removes only its minimum reinforcement. Normal signed
correction and the selected braking still apply. For example, with a heating
target of `20 °C`, room reading `21 °C`, equipment reading `20 °C`, zero deadband
and Default braking, Room Assist can still request `19 °C`. In cooling, target
`24 °C`, room `23 °C` and equipment `24 °C` can similarly request `25 °C`.
Choose **Use request margin** to remove the override, rather than copying the
current request value: future request edits will then affect withdrawal too.

### Optional scheduled-target limit

**Limit setpoint to scheduled target** adds a final protection to Room Assist
output. Heating cannot send a setpoint below the nominal scheduled target;
cooling cannot send one above it. The examples above therefore send at least
`20 °C` in heating and at most `24 °C` in cooling. An off-grid heating target uses
the first valid equipment step above it; cooling uses the first step below it.
Fixed-mode ranges use the configured reference and move both limits together,
preserving their deliverable width. If no valid target fits the physical limits
and step, the existing delivery error is shown instead of crossing the boundary.

This protection runs after the ordinary correction, minimum margins, braking
and any preparation extra. It can override a Moderate or High braking setpoint,
but it does not change the room's stop/resume thresholds. Maximum assist delta
still caps the earlier correction; the final protection can exceed that cap.
The graph and technical data show the final request and explain an intercepted
braking request. Preparation's effective extra can be partly or entirely
absorbed; its base plus effective extra still equals the final request.

The setting is retained but inactive for automatic modes and native Heat/Cool
bands, or when Room Assist is not applicable; its status explains why. Keep and
Temperature only use it when the effective mode is fixed heating or cooling.
New scheduled blocks, Profiles and explicit user orders can still change the
nominal target. Shared Climate Supply continues to use the room's existing
demand and thresholds, independently of this final setpoint protection.

### Optional sensor schedule (beta)

Room Assist can follow different temperature references during the week without changing your temperature schedules, Profiles or Modes. Choose **By schedule** under **Room Sensor Assist** to configure it. Choose **Fixed sensor** to return to the fixed room sensor.

Choose a default reference and add periods with weekdays, start/end times and a reference. Save the complete draft to apply it;
Cancel discards your edits. References can be temperature sensors exposed to
Home Assistant or the climate's own temperature. Outside the periods, the default
reference applies. Periods may cross midnight and belong to their selected start
days; overlapping periods are rejected. Start times are inclusive and end times
are exclusive. Times follow Home Assistant's configured time zone.

For example, choose **No Room Assist correction** as the default and an office
sensor from 08:00 to 17:00, Monday to Friday. Your existing Summer/Winter
temperature schedules continue to determine the desired temperature. During work
hours, Room Assist calculates corrections using the office sensor. Otherwise,
Velair sends the normal scheduled target and the thermostat regulates using its
own reference. This does not change which physical sensor the device firmware
uses internally.

The single Room Assist switch controls whether assistance is enabled. Turning it off keeps both configurations saved. Choosing **Fixed sensor** and saving returns to the retained fixed room sensor. If an external reference is unavailable, Velair
suspends its correction and uses the normal scheduled target when it owns
automatic control; it does not silently choose another room or reuse an old
reading. Assistance resumes when that reference becomes usable again.

Reference changes do not take control away from Manual adjustment, Boost or
pauses. When automatic control resumes, Velair uses the reference valid then.
For room groups, the climate's own temperature means the group's configured
temperature reference.

**Beta limitation:** a reference changes at its exact scheduled time. Adaptive
Preconditioning does not start an advance target across a reference change; it
recalculates after that transition. Switching rooms is not a request to prepare
the next room early. Learning observations are matched to their temperature
source so a reading jump between rooms is not treated as heating or cooling.

All selected external readings must be available independently in Home Assistant.
For Nest, a setup using the official integration for the thermostat and another
integration for a remote sensor needs installation testing. Keep Nest's own
reference fixed if you intend to use the thermostat reading as one stable room
reference. Velair does not select Nest's internal active sensor. A shared HVAC
system still affects every room it supplies; choosing a reference does not create
independent physical zones.

### Room groups

Choose the group in Room Assist and use the same sensor selector, enable switch,
deadband, maximum correction and refresh controls. The group's own temperature
comes from the member selected in **Room groups → Temperature reference**; the
optional external room sensor is configured here. Disabling or clearing Room
Assist returns the effective measurement to that member's temperature.

The group has one shared Room Assist configuration and correction, rather than
an independent controller for each member. Velair keeps the scheduled room target
and sends the assisted command through the group's existing command-delivery
mode: all members by default, or the explicitly selected recipient when the
installation already propagates commands. Device capability, step and temperature
limit checks still apply to the actual command destinations. Members remain
individually visible in Overview.

Room Sensor Assist does not require Adaptive Preconditioning. It can run on normal scheduled blocks and on blocks that Adaptive Preconditioning has started early.

A temperature block set to **Keep current mode** still applies its scheduled
target. Room Assist uses the mode that the climate is actually running; if the
climate is off, Velair starts it in a compatible supported mode. **Keep current
mode** does not mean "keep the thermostat target unchanged" for a temperature
block. An option-only block has no target, so Room Assist does not run for it.

Refresh delay is the debounce applied after the room sensor or climate temperature changes. The default is `20` seconds. Set it to `0` for immediate recalculation, or up to `300` seconds to group frequent sensor updates.

Room Assist deadband is independent from Adaptive Preconditioning's minimum
delta. It defaults to `0.3 °C` or `1 °F`, accepts `0` to disable the deadband,
and can be configured in `0.1` degree steps up to `5 °C` or `9 °F`. Saving it
while Room Assist is active refreshes the assisted target immediately.

The live graph draws the nominal deadband as a thin hatched strip immediately
above the temperature axis, with a matching legend below. Effective stop and
resume thresholds come from the committed control state, so **High** can stop
demand at the target while the full nominal strip remains visible. For scalar
automatic modes the strip represents the neutral margin. Native `heat_cool`
ranges hatch only the outer margins beside the nominal band, with an
**Outer margin** legend. A zero deadband draws no hatched area; the legend shows
the configured zero margin. These indicators describe configured boundaries,
not sensor movement. Hiding `show_room_assist_deadband` in a Lovelace Room Assist
card hides the setting, strip and legend together.

When upgrading from a version where Room Assist shared Adaptive
Preconditioning's minimum delta, Velair copies the existing value into the new
Room Assist deadband once. This preserves the previously configured band width,
including a historical value that is not on the newer 0.1-degree input step;
fixed `heat` and `cool` then use that value with the hysteresis cycle described
below.
After migration the two settings are independent: changing one never changes
the other. A newly configured or reset zone uses the unit-aware default above.

## Understanding The Live Status

The Room Assist tab reports what Velair can currently do for each managed
climate instead of requiring you to infer it from the thermostat target:

| Status | Meaning |
| --- | --- |
| **Not configured** | No external room sensor has been selected. |
| **Disabled** | A room sensor is stored, but Room Assist is switched off. |
| **Idle** | Room Assist is enabled, but there is no active compatible temperature block or no usable calculation yet. |
| **Ready** | Velair has the readings and target needed to calculate assistance, but no assisted target has been applied yet. |
| **Assisting** | Velair has applied a temporary corrected target or shifted range. |
| **Holding** | Room Assist is keeping an automatic scalar target neutral, holding a native `heat_cool` range, or scheduled-target protection is keeping a target on the safe side. A fixed `heat` or `cool` cycle can instead remain **Assisting** while it travels through the deadband. |
| **Blocked** | A pause, Boost, Manual state, or another scheduler state currently has priority over Room Assist. |
| **Unavailable** | The managed climate or required target capability cannot currently be used. The interface shows the available reason when one is known. |

When Room Assist is active, Overview condenses this information into **Toward
lower limit**, **Toward upper limit**, **Active**, **Holding**, or **Scheduled
protection**, as applicable, and shows the scheduled and applied values. A
thermostat minimum or maximum is different from scheduled
protection: the graph labels the reached physical limit, **Technical data** separates
requested and applied values, and Home Assistant receives one persistent notification
until that physical limit clears.

## Fixed Heating Hysteresis Example

Scenario with **Default** braking:

- Scheduled block: `21 °C`, `heat`
- Room Assist deadband: `±0.3 °C`
- Lower limit: `20.7 °C`
- Upper limit: `21.3 °C`
- Maximum assist delta: `2 °C`
- Climate temperature step: `0.1 °C`

The cycle works step by step:

1. The room and climate sensors both report `21.0 °C`. Because this is a new
   fixed-heating cycle inside the band, Velair initializes safely **towards the
   lower limit**.
2. The active hysteresis target is `20.7 °C`. The correction is calculated
   from that edge, not from the central `21 °C` schedule:

   ```text
   correction = 20.7 - 21.0 = -0.3 °C
   climate target = 21.0 + (-0.3) = 20.7 °C
   ```

   This is a deliberately non-driving heating target, subject to the climate's
   supported step and physical limits.
3. If the room passes through `20.9 °C`, Velair remains in the same phase. It
   does not request heat merely because the room crossed the central `21 °C`
   schedule.
4. When the external room reaches `20.7 °C`, Velair switches **towards the
   upper limit** at `21.3 °C`.
5. Suppose the room is `20.7 °C` and the climate sensor is `20.5 °C`. The new
   correction requests heat:

   ```text
   correction = 21.3 - 20.7 = +0.6 °C
   climate target = 20.5 + 0.6 = 21.1 °C
   ```

6. Velair keeps targeting the upper limit while the room passes through
   `21.0 °C`. At `21.3 °C` it switches back towards `20.7 °C`, applies a
   negative correction, and repeats the cycle.

The visible schedule target remains `21 °C`. The temporary target is only the
value sent to the thermostat. If the calculated correction exceeds Maximum
assist delta, Velair caps it before adding it to the climate's current reading.

The fixed-mode phase is runtime-only. A new block, target or HVAC mode, clearing
Room Assist, or reloading Velair starts a fresh cycle. If a fresh `heat` cycle
begins while the room is inside the band, it starts towards the lower limit so
it does not immediately request heat.

When this protection changes the result, the Room Assist live status explains
both values. It identifies the calculated target and the target actually kept
by Velair, and Overview shows a compact `Scheduled protection` state. This is
normal protective behavior rather than a thermostat error, so it does not
create a persistent Home Assistant notification. Physical thermostat limits
remain identified in the graph and **Technical data**, with their separate notification.

The climate device remains responsible for compressor protection, minimum run
times, and its physical response. The hysteresis cycle gives Velair a stronger
setpoint strategy, but it cannot guarantee the exact moment at which the
device's relay, valve, or compressor changes state.

## Heating With A Capped Delta

Scenario:

- Scheduled block: `25 °C`, `heat`
- Room sensor: `18 °C`
- Climate current temperature: `17.1 °C`
- Room Assist deadband: `0 °C` (legacy signed correction)
- Maximum assist delta: `5 °C`

The real room gap is large:

```text
25 - 18 = 7 °C
```

Velair caps the assist delta at the configured limit:

```text
assist delta = 5 °C
climate target = 17.1 + 5 = 22.1 °C
```

With a `0.5 °C` step, the heating target is rounded down to `22 °C`.

This prevents Room Assist from sending unrealistic targets to the thermostat while still keeping it open enough to heat the room.

## Fixed Cooling Hysteresis Example

Scenario with **Default** braking:

- Scheduled block: `24 °C`, `cool`
- Room Assist deadband: `±0.5 °C`
- Lower limit: `23.5 °C`
- Upper limit: `24.5 °C`
- Maximum assist delta: `2 °C`
- Climate temperature step: `0.5 °C`

Cooling is symmetric, but a fresh cycle inside the band initializes safely
**towards the upper limit** so it does not immediately request cooling:

1. With both sensors at `24.0 °C`, the active edge is `24.5 °C`:

   ```text
   correction = 24.5 - 24.0 = +0.5 °C
   climate target = 24.0 + 0.5 = 24.5 °C
   ```

   Raising a fixed-cooling target discourages cooling.
2. The phase remains unchanged as the room moves through the band. When the
   external sensor reaches `24.5 °C`, Velair switches towards `23.5 °C`.
3. If the room is then `24.5 °C` and the climate sensor reports `25.0 °C`:

   ```text
   correction = 23.5 - 24.5 = -1.0 °C
   climate target = 25.0 - 1.0 = 24.0 °C
   ```

   This requests cooling.
4. Velair keeps targeting the lower edge while the room passes through
   `24.0 °C`. At `23.5 °C`, it switches back towards `24.5 °C` and repeats.

Target-step alignment and physical limits still apply to every temporary
target. Device firmware still owns the actual cooling cycle.

## How Legacy Inversion And Scheduled Protection Work Together

Signed inversion and scheduled-target protection solve two different parts of
the same control problem. Inversion changes the correction's direction after
the external room crosses the target. Scheduled protection is the final safety
boundary when that inverse correction still leaves a fixed-mode target on the
demanding side of the schedule.

The following cooling examples use a `22 °C` schedule, a `0 °C` deadband, a
`0.5 °C` target step, and a Maximum assist delta large enough not to cap the calculation. The
"without inversion" and "before protection" columns are explanatory
intermediate values; they are not selectable Room Assist modes.

| External room | Climate reading | Without inversion after crossing | Signed result before protection | Final target | Why |
| --- | --- | --- | --- | --- | --- |
| `24 °C` | `25.1 °C` | Not applicable | `23.5 °C` | `23.5 °C` | The room still needs cooling. |
| `21 °C` | `19 °C` | `19 °C` | `20 °C` | `22 °C` | Inversion raises the target, but it would still request cooling, so the scheduled floor applies. |
| `21 °C` | `25 °C` | `25 °C` | `26 °C` | `26 °C` | The stronger inverse target is already safely above the schedule, so it is preserved. |

Heating is symmetric. With a `20 °C` heating schedule, an external reading
of `21 °C`, and an internal reading of `24 °C`, the signed result is
`23 °C`; protection applies the scheduled `20 °C` ceiling instead. If
the external room is `24 °C` and the internal reading is `21.5 °C`, the
stronger inverse result is `17.5 °C`, which is already safe and remains
unchanged.

When scheduled-target protection determines the final request without a later
adjustment, the live graph identifies it beside **Setpoint**. If another limit
changes the final request, its existing indication takes priority and the earlier
guard remains explained in the details. Hover, focus or tap the chip for the calculated value, the applicable
boundary and the final result where known. **Explanation** and **Technical data**
use the same evidence. The indication requires a recorded intervention; merely
matching **Target** does not mean that protection changed the request.

The guided example shows the same cause in its graph, explanation and compact
comparison. These are computed requests, not delivered commands. **Current** and
**Trial** may have identical final setpoints even though only one was clipped;
the explanation names the affected variant without attributing its protection
to the other. For ranges, intermediate values identify the selected reference
and the final Setpoint remains the complete pair. Braking retains its own name, and
later step, range, physical or optional target limits are reported separately
rather than attributing the entire final result to the earlier protection.

This withdrawal protection differs from **Limit setpoint to scheduled target**:
the ordinary heating ceiling/cooling floor stops a non-driving request from
crossing to the demanding side. The optional limit prevents a heating setpoint
below Target or a cooling setpoint above Target. Neither explanation confirms
that the equipment has physically stopped.

This is why inversion is still useful even with scheduled protection: it can
move farther into the non-driving side when the climate reading allows it,
while protection covers the cases where the internal reading has drifted to
the wrong side.

With a non-zero deadband, fixed `heat` and `cool` use the stateful cycle above
rather than changing direction at the central target. A deadband of `0`
preserves the legacy signed calculation: correction changes sign as the room
crosses the scheduled target and no hysteresis phase is retained.

A compatible scalar `auto` or scalar `heat_cool` target also retains the
legacy signed calculation. Inside its deadband Velair uses the nearest
supported target to the climate reading instead of forcing the unit to
alternate actively between heating and cooling. A native `heat_cool` climate
keeps both user boundaries and receives the complete assisted range described
below.

## Device Hysteresis And Minimum Run Time

Room Assist controls the target sent through Home Assistant. It cannot replace
the thermostat firmware's hysteresis, compressor protection, minimum run time,
or decision about when an equal target is considered idle.

For example, a fixed-heating cycle travelling towards its lower limit sends a
target intended to discourage heating until the external sensor reaches that
edge. A device with a wide internal hysteresis or minimum run time may still
start or continue heating temporarily. Velair does not infer an undocumented
device-specific stop margin or inspect `hvac_action` to change its phase.

Scheduled protection prevents Velair from walking the target across the user
schedule as the internal sensor drifts; it does not promise an immediate HVAC
stop. Device-native external sensor binding or calibration remains the best
option when available. Use an `Off` block for a scheduled stop, or enable
[Equipment shutdown](#equipment-shutdown) when compatible fixed Heat/Cool
regulation must send an explicit Off request at its withdrawal limit.

Maximum assist delta must be large enough to permit the inverse correction the
device may need. The Room Assist editor keeps this guidance visible below the
setting name so it is not missed during configuration. For example:

```text
Thermostat stopping gap: 2.5 °C
Maximum assist delta:    2.0 °C  -> may be insufficient
Maximum assist delta:    3.0 °C  -> permits enough inverse correction
```

With Minimum control margin at `0`, setting `3 °C` does not immediately apply a `3 °C` correction. It only
allows Room Assist to reach that value when the external room difference
requires it. This setting caps the proportional correction, not the final
setpoint after scheduled-target protection. Optional braking strengthens that
protection with its one-step or two-step limit; it does not change Maximum
assist delta or apply the full maximum on every update. A non-zero
[Minimum control margin](#minimum-control-margin) can request a larger correction
even when the external room difference is small.

### Why Climate target can differ from the calculation

**Setpoint** is the value currently reported by the climate entity
while Room Assist is ready or blocked. While Room Assist is assisting or
holding an applied scalar target, it instead shows the temporary setpoint
Velair sent to the entity. Neither value is the scheduled room target or the
active hysteresis limit. A climate accepts targets on a device-specific grid,
so Velair may need to align the final setpoint to its effective published,
last-reported, manual, or default step.

For example, in fixed cooling Room Assist may calculate `23.9 °C` for a
climate that accepts `0.5 °C` steps. Velair applies `24.0 °C`: cooling is
aligned upward so it does not cool more aggressively than the calculation.
Fixed heating is aligned downward, while scalar automatic modes use the nearest
step. Expand the **Setpoint** chip or open **Technical data** to inspect the
calculation, effective step, and applied value when that evidence is available.
When alignment changed the committed setpoint, **Technical data** also shows the value
before step alignment. Physical minimum or
maximum limits and scheduled-target protection are reported separately and are
not described as step alignment.

## Heat/Cool Range Example

Room Assist also supports native `heat_cool` ranges. It treats the lower and
upper targets as one comfort band and always moves them together, so their
separation never changes.

Scenario:

- Scheduled range: `19–24 °C`
- Room sensor: `18 °C`
- Climate current temperature: `22 °C`
- Maximum assist delta: `2 °C`
- Climate temperature step: `0.5 °C`

The room is `1 °C` below the heating boundary. Velair positions the lower
boundary `1 °C` above the climate reading and moves the upper boundary by the
same amount:

```text
applied range = 23–28 °C
```

The climate reads `22 °C`, so it is below the applied lower boundary and can
request heat. If the room later rises above `24 °C`, Velair uses the upper
boundary in the same way to request cooling. When the room first enters the
scheduled band, including the configured deadband around its boundaries,
Velair positions the applied band so the climate reading is inside it. It then
keeps that holding band stable while the external room remains inside the band.
It does not chase later movement of the climate entity's internal sensor,
because that reading may itself move when a compressor, fan, valve, or radiator
is active.

The applied range is always aligned to the climate step and shifted as a whole
when physical target limits are reached. Velair never adjusts Min and Max
independently.

If a calculated scalar target or range exceeds the thermostat's supported
minimum or maximum, Velair applies the nearest valid result. The graph labels
the reached limit; **Technical data** shows the requested and applied scalar target or range.
Home Assistant also creates one persistent notification for the active limit;
repeated sensor updates do not create duplicates, and Velair dismisses it after
recovery.

## When Velair Does Nothing

Room Assist requires a valid positive effective target step. Velair uses the
managed climate's published `target_temp_step` first. When it is missing, the
last valid step previously reported by that entity protects the same target
grid. The manual per-zone fallback shown in Settings is next and defaults to `1`
when neither value exists. Saving the field while the attribute is missing makes
that explicit value authoritative by clearing the remembered observation; a
later valid report is remembered again. Velair does not infer a relationship
with another entity.

Room Assist does not apply an assisted target when:

- no room sensor is selected;
- Room Sensor Assist is disabled;
- the scheduler is not in automatic mode;
- the climate is paused or boosted;
- there is no active temperature block;
- the active block is `Off`;
- the room sensor or climate temperature is unavailable or non-numeric;
- the calculated change is smaller than the climate entity's temperature step;
- the HVAC mode cannot be interpreted as heating or cooling.

In these cases Velair keeps or restores the normal scheduled target where that is safe.

## External Adjustments and Manual Adjustment

With the default **Keep automatic** policy, Room Assist remains authoritative
and Velair recalculates and reapplies its current assisted target after a
detected external setpoint or HVAC-mode change. With any Manual policy, Room
Assist intentionally yields when the change places the climate in **Manual
adjustment**. Velair captures the complete
external climate state from the Home Assistant state-change event, clears the
active Room Assist correction without restoring the scheduled target, and
preserves the external scalar target or native `heat_cool` range. This prevents
Room Assist from immediately fighting a climate-card, physical remote, or other
non-Velair adjustment.

Example:

```text
Scheduled cooling target: 24 °C
Room Assist temporary target: 26 °C
External adjustment: 23 °C
Result during Manual adjustment: 23 °C
```

When Automatic scheduling resumes, Velair resolves the schedule or Profile
intent valid at that time. Room Assist can then calculate a new correction from
the current sensor readings; it does not revive its old `26 °C` correction or
fixed-mode hysteresis phase. Reloading Velair or Home Assistant has the same
runtime-only reset: the current block is resolved again and a safe fresh phase
is selected from the current mode and room reading.

An eligible external change either keeps automatic authority or enters/updates
Manual adjustment according to the policy saved for that climate. For policies, service examples, Boost/Profile
interactions, and attribution limits, see
[External Changes and Manual Adjustment](manual-control.md).

## Planned Return

During [Planned Return](planned-return.md), Room Assist follows each zone's
temporary arrival target once that zone starts preparing. It does not keep using
the Away Mode's temperature or switch back to it when an Away schedule block
changes. Other zones keep following Away until their own preparation starts.

For example, an Away target of 16 degrees becomes an arrival target of 21 degrees
when that room starts preparing. Room Assist may adjust the physical climate
setpoint to reach 21 degrees on the room sensor. Manual adjustment and explicit
pauses suspend its intervention for the affected zone. An explicit Mode/Profile
selection cancels the episode's advance preparation and keeps that explicit
selection. The return's **Cancel** control also removes preparation; after
confirmed departure, it restores the recorded previous Mode and Profiles. See
the [cancellation examples](planned-return.md#cancelling-a-return-examples).

## Adaptive Preconditioning

When Adaptive Preconditioning is enabled and starts a future block early, Room Assist follows that future target until the scheduled comfort time.

This matters because the current clock time may still belong to an older block. Velair treats the already-started preconditioning block as the active managed target, so Room Assist does not recalculate against the previous block.

When Room Sensor Assist is enabled, Adaptive Preconditioning also uses the selected room sensor as the effective room temperature source for decisions and learning.

Optional separate heating and cooling offsets are configured in Preconditioning.
Room Assist calculates its base target from the original room objective, then
Velair applies the preparation extra. Device limits reduce the extra; two-setpoint
bands keep their width. A positive configured offset temporarily retains the
preparation direction until the original room threshold, even when the effective
extra is zero or Room Assist inherited a non-driving phase. After that threshold
or the scheduled start, the extra ends and ordinary hysteresis and braking resume.
Native `heat_cool` ranges retain their existing braking support limitations.

Room Assist confirms its effective heating or cooling demand together with the
applied target. During preparation, this includes the temporary request while
preserving its ordinary hysteresis phase separately. Shared Climate Supply follows
that effective demand through its existing Room Assist integration; it does not
add another offset, hysteresis or preparation rule. When the extra ends, ordinary
Room Assist demand resumes. A failed or superseded command does not confirm a new
request, and a failed restore cannot leave the retired preparation requesting
supply indefinitely. See [Shared climate supply](shared-climate-supply.md#room-assist).

The graph keeps the nominal objective separate from the final Room Assist plus
preparation setpoint. Its extra badge includes a limited `0`; **Technical data** separates
the base, requested extra, effective extra and final command. During preparation,
the **Preparation ends** threshold has an information button explaining the
configured arrival margin. A target of `21 °C` with a `0.1 °C` arrival margin ends
heating preparation at `20.9 °C`; this is separate from the Room Assist control
band. See [Temporary Setpoint Offset](adaptive-preconditioning.md#temporary-setpoint-offset)
for heating, cooling and physical-limit examples.

## Automation Events

Velair emits the standard `velair_event` Home Assistant event.

Room Assist emits:

- `room_sensor_assist_state_changed`: Room Assist was enabled or disabled.
- `room_sensor_assist_updated`: Velair applied a temporary assisted climate target.
- `room_sensor_assist_restored`: Velair stopped managing the temporary assisted target and restored the normal scheduled target where possible.

See [Automation Events](automation-events.md#room-sensor-assist-state-changed)
for complete payloads and all restoration reasons.

Example event data:

```yaml
event: room_sensor_assist_updated
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
target_temperature: 21
applied_temperature: 20
room_temperature: 18
climate_temperature: 17.1
assist_delta: 3.3
applied_offset: 2.9
direction: heat
hvac_mode: heat
hysteresis_phase: towards_upper
hysteresis_target: 21.3
deadband_low: 20.7
deadband_high: 21.3
reason: current_schedule
```

The four hysteresis fields are optional. In automation events, they appear for a fixed scalar
`heat` or `cool` cycle with a non-zero deadband and are absent for legacy
zero-deadband correction, scalar automatic modes, and all ranges. Fixed ranges
with a configured reference expose their hysteresis phase in live runtime status;
their automation events retain the complete boundary pairs and `range_shift`.

Updated events can also include a `braking` object with the configured and
effective level, active phase, effective stop/resume temperatures, setpoint
bound and any inactivity reason. These additive fields describe the committed
demand policy, not physical HVAC activity. See
[Room Sensor Assist Updated](automation-events.md#room-sensor-assist-updated)
for an example.

A range update uses the complete scheduled and applied bands instead of scalar
target fields:

```yaml
event: room_sensor_assist_updated
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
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
reason: current_schedule
```

Example automation trigger:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: room_sensor_assist_updated
      entity_id: climate.living_room
```

Room Assist can also be controlled from automations with:

- `velair.enable_room_sensor_assist`
- `velair.disable_room_sensor_assist`

## Lovelace

The Room Assist view is available as a Lovelace card:

```yaml
type: custom:velair-card
view: sensors
entities:
  - climate.living_room
```

The same live graph is used in the sidebar panel and cards. Compact **Room**,
**Target**, **Equipment** and **Setpoint** chips connect vertically to their
temperature positions. Hover, focus or press a chip for details. **Normal** shows
the current request and next threshold; **Detailed** adds the room-to-objective
gap, total adjustment and any preparation extra already included in that total.
Measurement labels sit on their lines when space allows and below them otherwise.

A solid arrow represents requested heating or cooling. A dashed arrow represents
waiting and points to the resumption threshold. These arrows describe Room Assist
demand, not a measured temperature trend or proof that a valve or compressor is
running. When accepted demand is unavailable, the graph reports that uncertainty
instead of inventing a request or a waiting state.

The hatched strip immediately above the axis retains the nominal control band
and its legend. An effective braking stop is marked separately; the strip does
not imply that demand continues beyond that stop. The setpoint chip identifies
braking only when its guard actually changed the applied command. For a native
`heat_cool` range, separate brackets show the complete objective and applied bands,
with hatching at the outer Room Assist margins. Physical limits are labelled.

The graph shows the request in its status badge, readings in the temperature
chips, and the stop or restart threshold beside the arrow. When a missing room
reading prevents drawing that relation, the threshold remains in the status badge.
**Explanation** opens a short contextual explanation below the graph: how the
sensor readings differ, why a cycle continues after reaching the comfort target,
or which preparation, braking or equipment limit is affecting the adjustment.
It adds context without repeating the displayed temperatures, request or
control-band help. The graph has no separate repeated summary below it.
**Technical data** groups the equipment setpoint stages, control limits, and
source/timing in the same detail area. Readings stay in the graph instead of
appearing again in a second table. Consecutive calculated, requested, before-step
and applied values share one row when they match, with every stage still named;
different values remain separate. Range commands and their scalar reference
evidence remain distinct. Stop/resume values are not repeated as a next threshold
or identical nominal boundary, and the cycle direction is shown without repeating
its temperature. Device step and relevant protection or physical limits remain
available. Preparation extra has its own group, including requested and applied
values when they differ and a limited zero. Source/timing shows the sensor entity
and the dated block start, using the clock-only start as a fallback. Groups stack
in narrow panels and cards. Only one detail view is open at a time; select its
button again or press Escape to close it. The buttons support keyboard and touch,
and the detail stays below the graph without covering other controls. Opening or
closing a detail view does not change the control request. The graph adapts to narrow columns without changing the temperature scale
or moving a reading away from its actual position.

The Room Assist Lovelace card can also hide individual parts when you want a compact dashboard-only view:

```yaml
type: custom:velair-card
view: sensors
entities:
  - climate.living_room
show_room_assist_switch: false
show_room_assist_sensor: false
show_room_assist_deadband: false
show_room_assist_max_delta: false
show_room_assist_debounce: false
show_room_assist_live_status: true
```

Omitted `show_room_assist_*` options default to `true`.

## Technical Details

Developer-oriented details about storage fields, runtime status, assisted target calculation, restoration behavior, and events are documented in [Room Assist internals](../developer/room-assist.md).
