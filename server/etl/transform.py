"""
ETL step 2, transform: Open-Meteo's column arrays → one tidy payload.

The shape matches `WeatherPayload` in app/src/lib/types.ts. Times stay as the
city's local ISO strings next to `utcOffsetSeconds`; labels, units and astronomy
are presentation and belong to the frontend.
"""
from __future__ import annotations

from datetime import datetime, timezone

# Bump when the payload shape changes, so older cached snapshots are refetched.
SCHEMA_VERSION = 2

_HOURLY = {
    "time": "time",
    "temp": "temperature_2m",
    "code": "weather_code",
    "isDay": "is_day",
    "chance": "precipitation_probability",
    "amount": "precipitation",
    "wind": "wind_speed_10m",
    "cloud": "cloud_cover",
}

_DAILY = {
    "date": "time",
    "code": "weather_code",
    "high": "temperature_2m_max",
    "low": "temperature_2m_min",
    "amount": "precipitation_sum",
    "chance": "precipitation_probability_max",
    "uvMax": "uv_index_max",
    "windMax": "wind_speed_10m_max",
}


def _rows(columns: dict, mapping: dict[str, str]) -> list[dict]:
    """Turn parallel arrays into rows, dropping any without a temperature."""
    rows = [
        {name: columns[source][i] for name, source in mapping.items()}
        for i in range(len(columns["time"]))
    ]
    required = "temp" if "temp" in mapping else "high"
    return [
        {k: (0 if v is None else v) for k, v in row.items()}
        for row in rows
        if row[required] is not None
    ]


def _air(raw: dict | None) -> dict | None:
    """Air quality, or None when there is no reading. Never report a gap as 0."""
    current = (raw or {}).get("current") or {}
    if current.get("european_aqi") is None:
        return None
    return {"aqi": round(current["european_aqi"]), "pm25": current.get("pm2_5")}


def transform(raw: dict, place: dict, air_raw: dict | None = None) -> dict:
    now = raw["current"]
    hourly = _rows(raw["hourly"], _HOURLY)
    for hour in hourly:
        hour["isDay"] = bool(hour["isDay"])

    visibility = now.get("visibility")
    return {
        "schema": SCHEMA_VERSION,
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "place": {
            **place,
            "timezone": raw["timezone"],
            "utcOffsetSeconds": raw["utc_offset_seconds"],
        },
        "current": {
            "temp": now["temperature_2m"],
            "feelsLike": now["apparent_temperature"],
            "code": now["weather_code"],
            "isDay": bool(now["is_day"]),
            "humidity": now["relative_humidity_2m"],
            "dewPoint": now["dew_point_2m"],
            "cloud": now["cloud_cover"],
            "wind": now["wind_speed_10m"],
            "gust": now["wind_gusts_10m"],
            "windDeg": now["wind_direction_10m"],
            "uv": now["uv_index"],
            "visibilityKm": None if visibility is None else round(visibility / 1000, 1),
            "pressure": now["pressure_msl"],
        },
        "air": _air(air_raw),
        "hourly": hourly,
        "daily": _rows(raw["daily"], _DAILY),
    }
