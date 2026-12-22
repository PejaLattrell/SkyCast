"""Central configuration: loads .env and exposes typed settings."""
from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()

# ── Supabase ──────────────────────────────────────────────────
# Tolerate a pasted REST URL ("https://x.supabase.co/rest/v1/").
SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").rstrip("/").removesuffix("/rest/v1")
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise EnvironmentError(
        "SUPABASE_URL and SUPABASE_KEY must be set in server/.env\n"
        "Copy server/.env.example to server/.env and fill in your Supabase credentials."
    )

# ── ETL ───────────────────────────────────────────────────────
REFRESH_INTERVAL_MINUTES: int = int(os.getenv("REFRESH_INTERVAL_MINUTES", "10"))

# A snapshot older than this is refetched on request. It is a little longer than
# the refresh interval so the scheduled cities are always served from cache.
MAX_SNAPSHOT_AGE_MINUTES: int = REFRESH_INTERVAL_MINUTES + 5

DEFAULT_CITIES: list[str] = [
    c.strip()
    for c in os.getenv(
        "DEFAULT_CITIES",
        "Tokyo,Paris,New York,Sydney,Dubai,London,Manila,San Francisco",
    ).split(",")
    if c.strip()
]

# ── Open-Meteo ────────────────────────────────────────────────
GEOCODING_SEARCH_URL = "https://geocoding-api.open-meteo.com/v1/search"
GEOCODING_GET_URL = "https://geocoding-api.open-meteo.com/v1/get"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

CURRENT_FIELDS = ",".join([
    "temperature_2m",
    "apparent_temperature",
    "weather_code",
    "is_day",
    "relative_humidity_2m",
    "dew_point_2m",
    "cloud_cover",
    "wind_speed_10m",
    "wind_gusts_10m",
    "wind_direction_10m",
    "uv_index",
    "visibility",
    "pressure_msl",
])

HOURLY_FIELDS = ",".join([
    "temperature_2m",
    "weather_code",
    "is_day",
    "precipitation_probability",
    "precipitation",
    "wind_speed_10m",
    "cloud_cover",
])

DAILY_FIELDS = ",".join([
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "precipitation_probability_max",
    "uv_index_max",
    "wind_speed_10m_max",
])
