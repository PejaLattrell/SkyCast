"""ETL orchestration: fetch → transform → store."""
from __future__ import annotations

import asyncio
import logging

from config import DEFAULT_CITIES
from etl.fetch import fetch_air_quality, fetch_forecast, find_place_by_id, find_place_by_name
from etl.store import prune_old_snapshots, store_snapshot
from etl.transform import transform

logger = logging.getLogger(__name__)

# Places never move, so geocoding results are kept for the life of the process.
_places: dict[int | str, dict] = {}
_PLACE_CACHE_LIMIT = 2000


async def resolve_place(*, city: str | None = None, place_id: int | None = None) -> dict | None:
    """Resolve a GeoNames id or a city name to a place. The id wins if both are given."""
    cache_key = place_id if place_id is not None else (city or "").strip().casefold()
    if cache_key in _places:
        return _places[cache_key]

    if place_id is not None:
        place = await find_place_by_id(place_id)
    else:
        place = await find_place_by_name(cache_key)

    if place:
        if len(_places) >= _PLACE_CACHE_LIMIT:
            _places.clear()
        _places[cache_key] = place
    return place


async def run_pipeline(place: dict) -> dict:
    """
    Fetch fresh weather for a place and store it. Fetch errors propagate;
    a failed database write is logged and the fresh data is still returned.
    """
    raw, air = await asyncio.gather(
        fetch_forecast(place["latitude"], place["longitude"]),
        fetch_air_quality(place["latitude"], place["longitude"]),
    )
    payload = transform(raw, place, air)
    try:
        await asyncio.to_thread(store_snapshot, payload)
    except Exception:
        logger.exception("Could not store snapshot for %s", place["name"])
    return payload


async def _refresh(city: str) -> None:
    place = await resolve_place(city=city)
    if place is None:
        raise LookupError(f"No place called {city!r}")
    await run_pipeline(place)


async def refresh_default_cities() -> None:
    """Runs on startup and every REFRESH_INTERVAL_MINUTES."""
    results = await asyncio.gather(
        *(_refresh(city) for city in DEFAULT_CITIES), return_exceptions=True
    )
    for city, result in zip(DEFAULT_CITIES, results):
        if isinstance(result, Exception):
            logger.error("Refresh failed for %s: %r", city, result)
    try:
        await asyncio.to_thread(prune_old_snapshots)
    except Exception:
        logger.exception("Could not prune old snapshots")
    ok = sum(not isinstance(r, BaseException) for r in results)
    logger.info("Refreshed %d of %d cities", ok, len(DEFAULT_CITIES))
