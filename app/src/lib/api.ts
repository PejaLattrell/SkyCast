/**
 * Weather loading. The SkyCast API is tried first. It runs on a free host that
 * sleeps when idle, so if it hasn't answered within a short head start (or fails)
 * the browser asks Open-Meteo directly and whichever answers first is used.
 */
import { fetchDirect, fetchGlances } from './openMeteo';
import { samePlace, type FeaturedPlace } from './places';
import type { Current, Glance, Place, Weather, WeatherPayload } from './types';

// Empty in development, where Vite proxies /api to localhost:8000.
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
const HEAD_START_MS = 1500;
const API_TIMEOUT_MS = 12_000;

async function callApi<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`SkyCast API responded with ${response.status}`);
  return response.json() as Promise<T>;
}

export function withHeadStart<T>(
  first: Promise<T>,
  fallback: () => Promise<T>,
  headStart = HEAD_START_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const second = new Promise<T>((resolve, reject) => {
    const start = () => {
      clearTimeout(timer);
      fallback().then(resolve, reject);
    };
    timer = setTimeout(start, headStart);
    first.then(() => clearTimeout(timer), start);
  });
  return Promise.any([first, second]);
}

export function toWeather(payload: WeatherPayload): Weather {
  const offset = payload.place.utcOffsetSeconds * 1000;
  const epoch = (local: string) => Date.parse(`${local}Z`) - offset;
  return {
    place: payload.place,
    offset,
    fetchedAt: Date.parse(payload.fetchedAt),
    current: payload.current,
    air: payload.air,
    hourly: payload.hourly.map(({ time, ...hour }) => ({ ...hour, at: epoch(`${time}:00`) })),
    daily: payload.daily.map(({ date, ...day }) => ({ ...day, noon: epoch(`${date}T12:00:00`) })),
  };
}

export async function loadWeather(place: Place): Promise<Weather> {
  const direct = () => fetchDirect(place);
  const payload =
    place.id === undefined
      ? await direct()
      : await withHeadStart(
          callApi<WeatherPayload>(`/api/weather?id=${place.id}`).then((p) => {
            if (p.schema !== 2) throw new Error('Unexpected API version');
            return p;
          }),
          direct,
        );
  return toWeather(payload);
}

interface FeaturedRow {
  place: WeatherPayload['place'];
  current: Current;
}

async function glancesDirect(places: FeaturedPlace[]): Promise<Glance[]> {
  const rows = await fetchGlances(places);
  return rows.map((row, i): Glance => ({
    place: places[i],
    offset: row.utc_offset_seconds * 1000,
    temp: row.current.temperature_2m,
    code: row.current.weather_code,
    isDay: Boolean(row.current.is_day),
    cloud: row.current.cloud_cover,
  }));
}

async function glancesFromApi(places: FeaturedPlace[]): Promise<Glance[]> {
  const rows = await callApi<FeaturedRow[]>('/api/weather/featured');
  const found: Glance[] = [];
  const missing: FeaturedPlace[] = [];
  for (const place of places) {
    const row = rows.find((r) => r.place && samePlace(r.place, place));
    if (!row) {
      missing.push(place);
      continue;
    }
    const { temp, code, isDay, cloud } = row.current;
    found.push({ place, offset: row.place.utcOffsetSeconds * 1000, temp, code, isDay, cloud });
  }
  if (found.length === 0) throw new Error('The API returned none of the featured cities');
  // The server's city list is configurable, so fill any gaps directly.
  const rest = missing.length ? await glancesDirect(missing).catch(() => []) : [];
  return [...found, ...rest];
}

export function loadGlances(places: FeaturedPlace[]): Promise<Glance[]> {
  return withHeadStart(glancesFromApi(places), () => glancesDirect(places));
}
