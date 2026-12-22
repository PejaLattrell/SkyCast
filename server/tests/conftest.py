"""
Tests never touch a real database: dummy credentials are set before config loads
(load_dotenv does not override existing variables) and storage is a dict.
"""
import os
import sys
from pathlib import Path

os.environ["SUPABASE_URL"] = "https://test.invalid"
os.environ["SUPABASE_KEY"] = "test"
os.environ["DEFAULT_CITIES"] = "Manila,Tokyo"
sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest

from api import routes
from etl import pipeline

MANILA = {
    "id": 1701668, "name": "Manila", "region": "National Capital Region",
    "country": "Philippines", "latitude": 14.6, "longitude": 120.98,
}


def raw_forecast(days: int = 2) -> dict:
    hours = [f"2026-06-{12 + d}T{h:02d}:00" for d in range(days) for h in range(24)]
    n = len(hours)
    return {
        "timezone": "Asia/Manila",
        "utc_offset_seconds": 28800,
        "current": {
            "temperature_2m": 30.7, "apparent_temperature": 33.5, "weather_code": 51,
            "is_day": 1, "relative_humidity_2m": 56, "dew_point_2m": 20.9,
            "cloud_cover": 8, "wind_speed_10m": 14.3, "wind_gusts_10m": 42.5,
            "wind_direction_10m": 96, "uv_index": 5.75, "visibility": 35640.0,
            "pressure_msl": 1011.1,
        },
        "hourly": {
            "time": hours,
            "temperature_2m": [25.0] * n,
            "weather_code": [2] * n,
            "is_day": [int(6 <= int(t[11:13]) < 18) for t in hours],
            "precipitation_probability": [None] + [10] * (n - 1),
            "precipitation": [0.0] * n,
            "wind_speed_10m": [5.0] * n,
            "cloud_cover": [40] * n,
        },
        "daily": {
            "time": [f"2026-06-{12 + d}" for d in range(days)],
            "weather_code": [51] * days,
            "temperature_2m_max": [31.0] * days,
            "temperature_2m_min": [24.5] * days,
            "precipitation_sum": [0.3] * days,
            "precipitation_probability_max": [27] * days,
            "uv_index_max": [6.85] * days,
            "wind_speed_10m_max": [16.2] * days,
        },
    }


@pytest.fixture
def backend(monkeypatch):
    """In-memory storage plus a stubbed Open-Meteo. Set `fail` to simulate an outage."""

    class Backend:
        store: dict[str, dict] = {}
        fetches = 0
        fail: Exception | None = None

    state = Backend()
    state.store = {}

    async def by_name(name):
        return MANILA if name in ("manila", "tokyo") else None

    async def by_id(place_id):
        return MANILA if place_id == MANILA["id"] else None

    async def forecast(lat, lon):
        state.fetches += 1
        if state.fail:
            raise state.fail
        return raw_forecast()

    async def air(lat, lon):
        return {"current": {"european_aqi": 42, "pm2_5": 9.1}}

    pipeline._places.clear()
    monkeypatch.setattr(pipeline, "find_place_by_name", by_name)
    monkeypatch.setattr(pipeline, "find_place_by_id", by_id)
    monkeypatch.setattr(pipeline, "fetch_forecast", forecast)
    monkeypatch.setattr(pipeline, "fetch_air_quality", air)
    monkeypatch.setattr(
        pipeline, "store_snapshot",
        lambda p: state.store.__setitem__(f"geo:{p['place']['id']}", p),
    )
    monkeypatch.setattr(routes, "get_latest_snapshot", lambda key: state.store.get(key))
    return state
