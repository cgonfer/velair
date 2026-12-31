# Resilient Climate Delivery
<!-- velair-docs:start -->
Translations: [English original](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Translation status](../translation-status.md)

---
<!-- velair-docs:end -->

Velair keeps scheduler-owned climate intent safe when a managed thermostat is
temporarily reconnecting.

If an entity becomes `unknown` or `unavailable`, Velair waits for Home Assistant
to report it available again. This is driven by state changes; Velair does not
poll the device. When it reconnects, Velair checks what should be active *now*.
It does not replay the command that happened to be current before the outage.

For example, suppose an Away Profile requested 17 °C while a thermostat was
offline. If Home mode is selected before it reconnects, Velair resolves and
delivers the current Home target, not the obsolete 17 °C payload. The same rule
applies to Modes, Boost, Pause, Room Assist, and early Adaptive Preconditioning.

## Automatic delivery retries

In **Settings → Climates and groups**, expand a locally controlled zone and
look under **Behavior**. **Automatic delivery retries** is on by default.
Room groups share one setting across their members.

If your hub already queues commands, turn the switch off. Velair then makes
one attempt per new request, even if Home Assistant rejects the call. For an
accepted command, Velair waits up to 5 seconds for confirmation and continues
to recognize late reports. Turning retries off stops pending retries and lets
an in-progress call finish. Saving the setting sends no climate command.

If the zone was offline before the first attempt, Velair still delivers the
current request when it reconnects. With retries off, reconnecting after an
attempt does not resend that request. A group that sends to all members
makes its attempt when at least one member is available. If some members
are offline at that point, they will miss that request with retries off.

With retries on, when Home Assistant rejects a climate call or the climate keeps
reporting a different target, Velair makes at most two additional attempts in
that delivery episode. The first retry waits about 2 seconds and the second about
10 further seconds. After the last accepted attempt, Velair allows 5 seconds
for the target report to arrive. A matching report can complete confirmation
earlier; climates that report the requested value need no retry.

Recovery is independent for each managed zone. If several separate climates
change blocks at the same time, only the one whose target remains different is
retried. The other climates are not delayed or sent their commands again. These
checks use Home Assistant's reported states and existing state-change listeners,
without periodic reads from the device.

Before retrying, Velair checks the current intention again, including any new
block, Boost or pause. A newer intention or stopping/unloading Velair cancels
obsolete pending work for that climate. Diagnostics shows whether confirmation
is pending, completed, recovered after a retry, or still unconfirmed. A recovered
silent failure also remains in the bounded delivery history.

With retries on, a reconnection keeps any pending confirmation deadline and
remaining retries. Otherwise it starts a fresh delivery episode for the current
target. Ordinary state reports never reset the retry limit. A late matching
report clears the discrepancy without sending another command.

When Home Assistant stops or restarts, Velair cancels outstanding recovery
tasks and confirmation timers without waiting for offline devices.

Manual temperature actions are one-shot. Velair does not make an old manual
target appear later after the device reconnects.

**Turn off and allow external adjustments** (`turn_off_once`) also makes
only one attempt, even with retries enabled. The zone or Profile pause
remains active if the equipment was offline. Velair skips the Off request
on reconnect so it cannot override a later external change.

An applied Velair event means Home Assistant accepted the complete climate call
sequence, including requested mode and supported options. It does not confirm
that the physical equipment has reached the temperature. Use the climate
entity's state and the device integration's diagnostics to observe physical
operation.

This behavior works for heating, cooling, scalar targets, native `heat_cool`
ranges, turn-off actions, and supported fan, preset, swing, and humidity
options. Option-only blocks use the same delivery boundary without setting a
target or HVAC mode. Their service calls run sequentially: if a later call
fails, an earlier option may already have changed, but Velair does not report
the complete block as applied.
