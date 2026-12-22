from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)  # not used as a context manager, so the scheduler never starts
KEY = "geo:1701668"


def make_stale(backend):
    old = datetime.now(timezone.utc) - timedelta(hours=5)
    backend.store[KEY]["fetchedAt"] = old.isoformat()


def test_second_request_is_served_from_cache(backend):
    assert client.get("/api/weather?city=Manila").status_code == 200
    assert client.get("/api/weather?city=MANILA").status_code == 200
    assert client.get("/api/weather?id=1701668").status_code == 200
    assert backend.fetches == 1


def test_stale_snapshot_is_refetched(backend):
    """Regression: a searched city used to keep its first snapshot forever."""
    client.get("/api/weather?city=Manila")
    make_stale(backend)
    client.get("/api/weather?city=Manila")
    assert backend.fetches == 2


def test_old_schema_is_refetched(backend):
    backend.store[KEY] = {"location": "Manila", "current": {}}
    assert client.get("/api/weather?city=Manila").json()["schema"] == 2


def test_outage_serves_stale_data_then_502(backend):
    client.get("/api/weather?city=Manila")
    make_stale(backend)
    backend.fail = httpx.ConnectError("down")
    assert client.get("/api/weather?city=Manila").status_code == 200
    backend.store.clear()
    assert client.get("/api/weather?city=Manila").status_code == 502


@pytest.mark.parametrize("query,status", [("city=Nowhereville", 404), ("id=5", 404), ("", 422), ("city=%20", 422)])
def test_bad_lookups(backend, query, status):
    assert client.get(f"/api/weather?{query}").status_code == status


def test_featured_is_trimmed(backend):
    body = client.get("/api/weather/featured").json()
    assert len(body) == 2
    assert set(body[0]) == {"place", "current", "fetchedAt"}


def test_refresh_path(backend):
    """Regression: this was mounted at /api/api/refresh."""
    assert client.post("/api/refresh?city=Manila").status_code == 202
    assert backend.fetches == 1
