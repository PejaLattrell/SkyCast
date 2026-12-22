# SkyCast

A weather app that draws the sky. Pick a city and SkyCast renders what is overhead there right now:
the sun and moon where they really are, the actual cloud cover, and rain or snow leaning with the wind.
Drag along the ribbon and the sky changes with the next 24 hours.

![Sunset over Sydney, with the 24-hour ribbon along the bottom](docs/sunset.jpg)

| Midday in Dubai | Conditions in New York, after dark | Where it's day right now |
|---|---|---|
| ![Clear blue sky with the sun high](docs/day.jpg) | ![Sun path, moon phase, wind and air quality](docs/conditions.jpg) | ![World map with the night side shaded](docs/world.jpg) |

## What's interesting in here

- **The sky is one WebGL shader** ([`skyShader.ts`](app/src/components/skyShader.ts)). Sky colour comes from the sun's
  altitude, clouds are lit from the sun's direction, and the moon is shaded as a sphere at its real phase. It pauses
  when off screen and holds still for people who prefer reduced motion.
- **Text stays readable in any weather.** White text over a bright sky is hard to read, so the shader caps the brightness
  behind it to keep the forecast above 4.5:1 contrast.
- **It works when the backend doesn't.** The API gets a 1.5 second head start. If the free host is asleep or
  failing, the browser asks Open-Meteo directly and the first answer wins ([`api.ts`](app/src/lib/api.ts)).
- **The page follows the city's daylight**, turning dark when the sun sets there rather than where you are.
- **The world map has no tiles and no API key.** It is one SVG path plus a canvas that shades each pixel by how far the
  sun is below the horizon at that point.

## How it fits together

```
                  every 10 min
Open-Meteo ──▶ Python ETL ──▶ Supabase ──▶ FastAPI ──▶ React
     └──────────────── fallback if the API is slow ──────▲
```

| Part | Built with |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, WebGL, Zustand, SunCalc |
| Backend | Python, FastAPI, APScheduler, httpx |
| Database | Supabase (PostgreSQL) |
| Data | Open-Meteo forecast, air quality and geocoding |

```
app/src/
  components/   sky renderer, search, weather icons
  sections/     hero, 24-hour ribbon, week, conditions, world
  lib/          data loading, astronomy, sky colours, forecast wording
  store.ts      selected place, units, scrubbed time
server/
  etl/          fetch → transform → store
  api/          REST endpoints
  db/           Supabase client and schema
  tests/
```

## Run it locally

You need Node.js 20+, Python 3.10+ and a free [Supabase](https://supabase.com) project.

**Frontend only.** The app falls back to Open-Meteo, so it runs without the backend:

```bash
cd app
npm install
npm run dev        # http://localhost:5173
```

**With the backend:**

1. In Supabase, open the SQL Editor and run [`server/db/schema.sql`](server/db/schema.sql).
2. Copy `server/.env.example` to `server/.env` and add your project URL and `service_role` key.
3. Start the API:

```bash
cd server
pip install -r requirements.txt
uvicorn main:app --reload        # http://localhost:8000/docs
```

On Windows, `run.bat` does step 3 for you. Vite forwards `/api` to port 8000.

**Tests:**

```bash
cd app && npm test && npm run lint
cd server && pip install -r requirements-dev.txt && pytest
```

## API

| Method | Path | Returns |
|---|---|---|
| `GET` | `/api/weather?city=Manila` | Full weather for the best match on a name |
| `GET` | `/api/weather?id=1701668` | Full weather for a GeoNames id |
| `GET` | `/api/weather/featured` | Current conditions for the default cities |
| `POST` | `/api/refresh?city=Manila` | Refetches a city in the background |
| `GET` | `/api/health` | Liveness check |

A snapshot is reused until it is older than the refresh interval plus five minutes. If Open-Meteo is down, the last
snapshot is served instead.

## Settings

| Variable | Where | Purpose |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_KEY` | server | Required. Keep the `service_role` key on the server only |
| `DEFAULT_CITIES` | server | Comma-separated cities to keep fresh |
| `REFRESH_INTERVAL_MINUTES` | server | Defaults to `10` |
| `CORS_ORIGINS` | server | Comma-separated origins allowed to call the API |
| `VITE_API_BASE_URL` | app | Backend URL in production |

The frontend deploys to Vercel with `app` as the root directory. The backend runs on Render with `server` as the root
directory and `uvicorn main:app --host 0.0.0.0 --port $PORT` as the start command.

## Credits

Weather data by [Open-Meteo](https://open-meteo.com). Coastlines from [Natural Earth](https://www.naturalearthdata.com).

## License

MIT
