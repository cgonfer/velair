"""Final directional Room Assist boundary, independent of control calculations."""
from __future__ import annotations

from dataclasses import dataclass
import math

EPSILON = 0.000001


@dataclass(frozen=True, slots=True)
class TargetLimit:
    """A boundary resolved once and reused for the base and boosted request."""

    direction: str
    boundary: float
    reference: str
    minimum: float
    maximum: float
    step: float | None

    @classmethod
    def prepare(cls, direction, nominal, reference, minimum, maximum, step):
        boundary = nominal
        if step is not None and step > 0:
            units = (nominal - minimum) / step
            boundary = minimum + step * (math.ceil(units - EPSILON) if direction == "heat"
                                         else math.floor(units + EPSILON))
        return cls(direction, round(boundary, 6), reference, minimum, maximum, step)

    def project(self, target: dict[str, float], *, enforce_boundary=True) -> dict[str, float]:
        """Shift a deliverable scalar or pair together, rejecting infeasibility."""
        anchor = target[self.reference]
        lower = self.minimum + anchor - min(target.values())
        upper = self.maximum + anchor - max(target.values())
        if enforce_boundary and self.direction == "heat":
            lower = max(lower, self.boundary)
        elif enforce_boundary:
            upper = min(upper, self.boundary)
        if self.step is not None and self.step > 0:
            lower = self.minimum + self.step * math.ceil((lower - self.minimum) / self.step - EPSILON)
            upper = self.minimum + self.step * math.floor((upper - self.minimum) / self.step + EPSILON)
            anchor_on_grid = self.minimum + self.step * math.floor((anchor - self.minimum) / self.step + .5 + EPSILON)
        else:
            anchor_on_grid = anchor
        if lower > upper + EPSILON:
            raise ValueError("Room Assist target limit cannot fit the requested target within the device limits")
        shift = max(lower, min(upper, anchor_on_grid)) - anchor
        result = {key: round(value + shift, 6) for key, value in target.items()}
        for value in result.values():
            if not math.isfinite(value) or value < self.minimum - EPSILON or value > self.maximum + EPSILON:
                raise ValueError("Room Assist target limit cannot fit the requested target within the device limits")
            if self.step is not None and self.step > 0:
                units = (value - self.minimum) / self.step
                if abs(units - round(units)) * self.step > EPSILON:
                    raise ValueError("Room Assist target limit cannot preserve the target on the device temperature step")
        return result


def project_target_limit(projector, target, offset):
    """Project delivery and rebase extra metadata without rerunning Room Assist."""
    final = projector.project(target)
    absorbed = 0.0
    if offset is not None:
        base = projector.project(offset["base_target"])
        key = projector.reference
        applied = round(final[key] - base[key], 6)
        absorbed = round(offset["applied"] - applied, 6)
        offset = {**offset, "base_target": base, "applied": applied,
                  "limited_by": offset.get("limited_by") or ("target_limit" if abs(absorbed) > EPSILON else None)}
    return final, offset, absorbed
