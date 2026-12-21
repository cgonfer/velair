"""Resolve a one-shot relative Boost without retaining relative control intent."""

from __future__ import annotations

from dataclasses import dataclass
import math

from .temperature import aligned_temperature_limits, snap_temperature_to_step


@dataclass(frozen=True, slots=True)
class RelativeBoostTarget:
    """Absolute target and optional advisory about a physical boundary."""

    target: dict[str, float]
    requested: dict[str, float]
    limited_by: str | None = None
    limit: float | None = None


def resolve_relative_boost(
    reference: dict[str, float], offset: float, minimum: float, maximum: float,
    step: float | None, *, alignment: str = "minimum",
) -> RelativeBoostTarget:
    """Shift a scalar or whole range, preserving width on the device grid."""
    if isinstance(offset, bool):
        raise ValueError("temperature_offset must be a finite number")
    try:
        offset = float(offset)
    except (TypeError, ValueError, OverflowError) as err:
        raise ValueError("temperature_offset must be a finite number") from err
    if not math.isfinite(offset):
        raise ValueError("temperature_offset must be a finite number")
    keys = ("temperature",) if "temperature" in reference else ("target_temp_low", "target_temp_high")
    try:
        values = [float(reference[key]) for key in keys]
    except (KeyError, TypeError, ValueError, OverflowError) as err:
        raise ValueError("A valid current equipment target is required for a relative Boost") from err
    if any(isinstance(reference[key], bool) for key in keys) or any(
        not math.isfinite(value) or not minimum <= value <= maximum for value in values
    ) or values[0] > values[-1]:
        raise ValueError("A valid current equipment target is required for a relative Boost")
    requested_values = [value + offset for value in values]
    if any(not math.isfinite(value) for value in requested_values):
        raise ValueError("The relative Boost result must be finite")
    requested = dict(zip(keys, requested_values))
    # The current reading can still be on the previous grid. Constrain only
    # the outgoing target, after adding the offset to the actual reading.
    if step is not None:
        minimum, maximum = aligned_temperature_limits(minimum, maximum, step, alignment)
    limited_by = ("minimum" if requested_values[0] < minimum - 1e-6 else
                  "maximum" if requested_values[-1] > maximum + 1e-6 else None)
    width = values[-1] - values[0]
    if step is not None:
        if not math.isfinite(step) or step <= 0:
            raise ValueError("A valid temperature step is required")
        if not math.isclose(width / step, round(width / step), rel_tol=0, abs_tol=1e-6):
            raise ValueError("The current range width is incompatible with the temperature step")
        last = snap_temperature_to_step(maximum, minimum, maximum, step)
        if width > last - minimum + 1e-6:
            raise ValueError("The current range cannot fit within the device temperature grid")
        low = snap_temperature_to_step(requested_values[0], minimum, last - width, step)
    else:
        low = max(minimum, min(maximum - width, requested_values[0]))
    target = {key: round(low + value - values[0], 6) for key, value in zip(keys, values)}
    return RelativeBoostTarget(
        target, requested, limited_by,
        minimum if limited_by == "minimum" else maximum if limited_by else None,
    )
