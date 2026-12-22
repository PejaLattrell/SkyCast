"""
Supabase access.

The Supabase client is synchronous and its HTTP/2 connection is not safe to share
between threads, so every call goes through `run_query`, which holds a lock.
Async callers should wrap these helpers in `asyncio.to_thread`.
"""
from __future__ import annotations

import threading
from functools import lru_cache
from typing import Any, Callable

from supabase import Client, create_client

from config import SUPABASE_KEY, SUPABASE_URL

_lock = threading.Lock()


@lru_cache(maxsize=1)
def _client() -> Client:
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def run_query(build: Callable[[Client], Any]) -> Any:
    with _lock:
        return build(_client()).execute()


def get_latest_snapshot(key: str) -> dict | None:
    """Return the most recent weather payload stored under `key`, or None."""
    result = run_query(
        lambda db: db.table("weather_snapshots")
        .select("weather_data")
        .eq("city_name", key)
        .order("fetched_at", desc=True)
        .limit(1)
    )
    return result.data[0]["weather_data"] if result.data else None
