"""ETL step 1, fetch: Open-Meteo geocoding, forecast and air quality."""
from __future__ import annotations

import logging

import httpx

from config import (
    AIR_QUALITY_URL,
    CURRENT_FIELDS,
    DAILY_FIELDS,
    FORECAST_URL,
    GEOCODING_GET_URL,
    GEOCODING_SEARCH_URL,
    HOURLY_FIELDS,
)

logger = logging.getLogger(__name__)


async def _get_json(url: str, params: dict) -> dict:
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
        return response.json()


def _to_place(raw: dict) -> dict:
    return {
        "id": raw["id"],
        "name": raw["name"],
        "region": raw.get("admin1"),
        "country": raw.get("country", ""),
        "latitude": raw["latitude"],
        "longitude": raw["longitude"],
    }


async def find_place_by_name(name: str) -> dict | None:
    """Best geocoding match for a city name, or None if nothing matches."""
    data = await _get_json(
        GEOCODING_SEARCH_URL,
        {"name": name, "count": 1, "language": "en", "format": "json"},
    )
    results = data.get("results")
    return _to_place(results[0]) if results else None


async def find_place_by_id(place_id: int) -> dict | None:
    """Look up a place by its GeoNames id, or None if the id is unknown."""
    try:
        return _to_place(await _get_json(GEOCODING_GET_URL, {"id": place_id}))
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (400, 404):
            return None
        raise


async def fetch_forecast(latitude: float, longitude: float) -> dict:
    return await _get_json(
        FORECAST_URL,
        {
            "latitude": latitude,
            "longitude": longitude,
            "current": CURRENT_FIELDS,
            "hourly": HOURLY_FIELDS,
            "daily": DAILY_FIELDS,
            "timezone": "auto",
            "forecast_days": 7,
        },
    )


async def fetch_air_quality(latitude: float, longitude: float) -> dict | None:
    """Air quality is optional: return None rather than failing the whole fetch."""
    try:
        return await _get_json(
            AIR_QUALITY_URL,
            {"latitude": latitude, "longitude": longitude, "current": "european_aqi,pm2_5"},
        )
    except httpx.HTTPError as exc:
        logger.warning("Air quality unavailable: %s", exc)
        return None
