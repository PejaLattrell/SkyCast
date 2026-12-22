"""ETL step 3, store: write snapshots to Supabase and prune old ones."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from db.client import run_query


def snapshot_key(place_id: int) -> str:
    """
    Storage key for a place. City names are not unique (there are dozens of
    Springfields), so snapshots are keyed by GeoNames id.
    """
    return f"geo:{place_id}"


def store_snapshot(payload: dict) -> None:
    place = payload["place"]
    key = snapshot_key(place["id"])
    run_query(
        lambda db: db.table("cities").upsert(
            {
                "name": key,
                "country": place["country"],
                "latitude": place["latitude"],
                "longitude": place["longitude"],
            },
            on_conflict="name",
        )
    )
    run_query(
        lambda db: db.table("weather_snapshots").insert(
            {
                "city_name": key,
                "fetched_at": payload["fetchedAt"],
                "weather_data": payload,
            }
        )
    )


def prune_old_snapshots(keep_hours: int = 24) -> None:
    """Delete every snapshot older than `keep_hours`, whichever city it is for."""
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=keep_hours)).isoformat()
    run_query(lambda db: db.table("weather_snapshots").delete().lt("fetched_at", cutoff))
