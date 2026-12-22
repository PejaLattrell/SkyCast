"""
SkyCast API entry point.

On startup the default cities are fetched in the background, then refreshed on a
schedule. Requests are served immediately either way.
"""
import asyncio
import logging
import os
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from api.routes import router
from config import REFRESH_INTERVAL_MINUTES
from etl.pipeline import refresh_default_cities

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    first_run = asyncio.create_task(refresh_default_cities())
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(refresh_default_cities, "interval", minutes=REFRESH_INTERVAL_MINUTES)
    scheduler.start()
    logger.info("Refreshing every %d minutes", REFRESH_INTERVAL_MINUTES)
    yield
    scheduler.shutdown(wait=False)
    first_run.cancel()


app = FastAPI(
    title="SkyCast Weather API",
    description="ETL pipeline from Open-Meteo to Supabase",
    version="2.0.0",
    lifespan=lifespan,
)

# Comma-separated list of allowed origins; defaults to the Vite dev and preview servers.
_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173"
)
allowed_origins = [o.strip().rstrip("/") for o in _origins.split(",") if o.strip()]
logger.info("CORS allowed origins: %s", allowed_origins)

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(router)
