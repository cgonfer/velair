"""Passive comfort measurements, independent of start-time prediction."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from math import isfinite
from typing import Any


LATE_WINDOW = timedelta(minutes=15)
_STALE_AFTER = timedelta(minutes=15)


def comfort_reading(
    direction: str, temperature: float, low: float, high: float, tolerance: float,
    reported: datetime | None, now: datetime,
) -> dict[str, Any]:
    """Score the whole comfort band. A one-sided crossing can still overshoot."""
    if not isfinite(temperature):
        return {}
    freshness = "unverified"
    if isinstance(reported, datetime) and reported.tzinfo is not None:
        age = now.astimezone(timezone.utc) - reported.astimezone(timezone.utc)
        if age < timedelta(0) or age >= _STALE_AFTER:
            return {}
        freshness = "reported"
    status = "comfortable"
    if round(low - temperature, 9) > tolerance:
        status = "shortfall" if direction == "heat" else "overshoot"
    elif round(temperature - high, 9) > tolerance:
        status = "shortfall" if direction == "cool" else "overshoot"
    return {
        "comfort_status": status,
        "comfort_temp": temperature,
        "comfort_freshness": freshness,
    }


def evaluation_fields(sample: dict[str, Any]) -> dict[str, Any]:
    """Keep legacy observations intact and reject malformed optional evidence."""
    status = sample.get("comfort_status")
    if status not in ("unknown", "comfortable", "shortfall", "overshoot"):
        return {}
    result: dict[str, Any] = {"comfort_status": "unknown"}
    temperature = sample.get("comfort_temp")
    freshness = sample.get("comfort_freshness")
    if (status != "unknown" and type(temperature) in (float, int)
            and -58 <= temperature <= 212 and freshness in ("reported", "unverified")):
        result.update(comfort_status=status, comfort_temp=temperature, comfort_freshness=freshness)
    minutes = sample.get("crossing_minutes")
    if type(minutes) is not int:
        return result
    lead = sample.get("startup_minutes")
    if sample.get("reached") is True:
        early = type(lead) is int and -lead <= minutes < 0
        on_time = minutes == 0 and result["comfort_status"] in ("comfortable", "overshoot")
        if early or on_time:
            result["crossing_minutes"] = minutes
    elif (sample.get("quality") == "partial" and result["comfort_status"] == "shortfall"
          and 0 < minutes <= LATE_WINDOW.total_seconds() / 60):
        result["crossing_minutes"] = minutes
    return result


def last_evaluation(observations: list) -> dict[str, Any]:
    """Return only the latest assessment, never infer an outcome from old data."""
    if not observations or not isinstance(observations[-1], dict):
        return {}
    sample = observations[-1]
    fields = evaluation_fields(sample)
    if not fields:
        return {}
    return {"last_evaluation": {"scheduled_time": sample.get("scheduled_time"), **fields}}
