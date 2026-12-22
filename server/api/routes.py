"""
REST endpoints.

  GET  /api/health              liveness check
  GET  /api/weather?city=Tokyo  full weather for a city name
  GET  /api/weather?id=1850147  full weather for a GeoNames id
  GET  /api/weather/featured    current conditions for the default cities
  POST /api/refresh?city=Tokyo  refetch a city in the background
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query

from config import DEFAULT_CITIES, MAX_SNAPSHOT_AGE_MINUTES
from db.client import get_latest_snapshot
from etl.pipeline import resolve_place, run_pipeline
from etl.store import snapshot_key
from etl.transform import SCHEMA_VERSION

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")

_UPSTREAM_DOWN = "The weather service isn't responding. Try again in a minute."


def is_fresh(snapshot: dict) -> bool:
    age = datetime.now(timezone.utc) - datetime.fromisoformat(snapshot["fetchedAt"])
    return age < timedelta(minutes=MAX_SNAPSHOT_AGE_MINUTES)


async def _cached(place: dict) -> dict | None:
    """Latest stored payload, or None if missing, outdated in shape or unreadable."""
    try:
        snapshot = await asyncio.to_thread(get_latest_snapshot, snapshot_key(place["id"]))
    except Exception:
        logger.exception("Could not read snapshot for %s", place["name"])
        return None
    return snapshot if snapshot and snapshot.get("schema") == SCHEMA_VERSION else None


async def _resolve_or_404(city: str | None, place_id: int | None) -> dict:
    if place_id is None and not (city and city.strip()):
        raise HTTPException(422, "Give a city name or a place id.")
    try:
        place = await resolve_place(city=city, place_id=place_id)
    except httpx.HTTPError as exc:
        logger.error("Geocoding failed: %r", exc)
        raise HTTPException(502, _UPSTREAM_DOWN) from exc
    if place is None:
        raise HTTPException(404, f"No place found for '{city or place_id}'.")
    return place


async def _load(place: dict) -> dict:
    """Fresh cache → live fetch → stale cache, in that order."""
    snapshot = await _cached(place)
    if snapshot and is_fresh(snapshot):
        return snapshot
    try:
        return await run_pipeline(place)
    except (httpx.HTTPError, KeyError) as exc:
        logger.error("Forecast fetch failed for %s: %r", place["name"], exc)
        if snapshot:
            return snapshot
        raise HTTPException(502, _UPSTREAM_DOWN) from exc


@router.get("/health")
async def health():
    return {"status": "ok", "service": "skycast-weather-api"}


@router.get("/weather")
async def get_weather(
    city: str | None = Query(None, max_length=100, description="City name, e.g. Manila"),
    place_id: int | None = Query(None, alias="id", ge=1, description="GeoNames id"),
):
    return await _load(await _resolve_or_404(city, place_id))


@router.get("/weather/featured")
async def get_featured():
    """Place and current conditions only: the full forecast would be ~25x larger."""

    async def load(city: str) -> dict:
        return await _load(await _resolve_or_404(city, None))

    results = await asyncio.gather(*(load(c) for c in DEFAULT_CITIES), return_exceptions=True)
    return [
        {"place": r["place"], "current": r["current"], "fetchedAt": r["fetchedAt"]}
        for r in results
        if isinstance(r, dict)
    ]


@router.post("/refresh", status_code=202)
async def refresh(
    background_tasks: BackgroundTasks,
    city: str | None = Query(None, max_length=100),
    place_id: int | None = Query(None, alias="id", ge=1),
):
    place = await _resolve_or_404(city, place_id)
    background_tasks.add_task(run_pipeline, place)
    return {"status": "refreshing", "place": place}
