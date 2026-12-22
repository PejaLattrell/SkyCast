/**
 * Direct Open-Meteo access: geocoding, map points, and the fallback used when the
 * SkyCast API is asleep or unreachable. `toPayload` mirrors server/etl/transform.py.
 */
import type { Place, WeatherPayload } from './types';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1';

const CURRENT =
  'temperature_2m,apparent_temperature,weather_code,is_day,relative_humidity_2m,dew_point_2m,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,visibility,pressure_msl';
const HOURLY =
  'temperature_2m,weather_code,is_day,precipitation_probability,precipitation,wind_speed_10m,cloud_cover';
const DAILY =
  'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max';

type Column = (number | null)[];
type Columns<K extends string> = { time: string[] } & Record<K, Column>;

export interface RawForecast {
  timezone: string;
  utc_offset_seconds: number;
  current: Record<string, number>;
  hourly: Columns<
    | 'temperature_2m' | 'weather_code' | 'is_day' | 'precipitation_probability'
    | 'precipitation' | 'wind_speed_10m' | 'cloud_cover'
  >;
  daily: Columns<
    | 'weather_code' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_sum'
    | 'precipitation_probability_max' | 'uv_index_max' | 'wind_speed_10m_max'
  >;
}

export interface RawAir {
  current?: { european_aqi?: number | null; pm2_5?: number | null };
}

interface RawPlace {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

async function getJson<T>(url: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, { signal });
  if (!response.ok) throw new Error(`Open-Meteo responded with ${response.status}`);
  return response.json() as Promise<T>;
}

const toPlace = (raw: RawPlace): Place => ({
  id: raw.id,
  name: raw.name,
  region: raw.admin1,
  country: raw.country,
  latitude: raw.latitude,
  longitude: raw.longitude,
});

export async function searchPlaces(name: string, count = 6, signal?: AbortSignal): Promise<Place[]> {
  const data = await getJson<{ results?: RawPlace[] }>(
    `${GEOCODE}/search`,
    { name, count: String(count), language: 'en', format: 'json' },
    signal,
  );
  return (data.results ?? []).map(toPlace);
}

export async function findPlaceById(id: number): Promise<Place> {
  return toPlace(await getJson<RawPlace>(`${GEOCODE}/get`, { id: String(id) }));
}

export function toPayload(raw: RawForecast, place: Place, air: RawAir | null): WeatherPayload {
  const { current: now, hourly: h, daily: d } = raw;
  const aqi = air?.current?.european_aqi;
  return {
    schema: 2,
    fetchedAt: new Date().toISOString(),
    place: { ...place, timezone: raw.timezone, utcOffsetSeconds: raw.utc_offset_seconds },
    current: {
      temp: now.temperature_2m,
      feelsLike: now.apparent_temperature,
      code: now.weather_code,
      isDay: Boolean(now.is_day),
      humidity: now.relative_humidity_2m,
      dewPoint: now.dew_point_2m,
      cloud: now.cloud_cover,
      wind: now.wind_speed_10m,
      gust: now.wind_gusts_10m,
      windDeg: now.wind_direction_10m,
      uv: now.uv_index,
      visibilityKm: now.visibility == null ? null : now.visibility / 1000,
      pressure: now.pressure_msl,
    },
    air: aqi == null ? null : { aqi: Math.round(aqi), pm25: air?.current?.pm2_5 ?? null },
    hourly: h.time.flatMap((time, i) => {
      const temp = h.temperature_2m[i];
      if (temp === null) return [];
      return {
        time,
        temp,
        code: h.weather_code[i] ?? 0,
        isDay: Boolean(h.is_day[i]),
        chance: h.precipitation_probability[i] ?? 0,
        amount: h.precipitation[i] ?? 0,
        wind: h.wind_speed_10m[i] ?? 0,
        cloud: h.cloud_cover[i] ?? 0,
      };
    }),
    daily: d.time.flatMap((date, i) => {
      const high = d.temperature_2m_max[i];
      const low = d.temperature_2m_min[i];
      if (high === null || low === null) return [];
      return {
        date,
        high,
        low,
        code: d.weather_code[i] ?? 0,
        amount: d.precipitation_sum[i] ?? 0,
        chance: d.precipitation_probability_max[i] ?? 0,
        uvMax: d.uv_index_max[i] ?? 0,
        windMax: d.wind_speed_10m_max[i] ?? 0,
      };
    }),
  };
}

export async function fetchDirect(place: Place): Promise<WeatherPayload> {
  const at = { latitude: String(place.latitude), longitude: String(place.longitude) };
  const [raw, air] = await Promise.all([
    getJson<RawForecast>(FORECAST, {
      ...at, current: CURRENT, hourly: HOURLY, daily: DAILY, timezone: 'auto', forecast_days: '7',
    }),
    getJson<RawAir>(AIR, { ...at, current: 'european_aqi,pm2_5' }).catch(() => null),
  ]);
  return toPayload(raw, place, air);
}

export interface GlanceRow {
  utc_offset_seconds: number;
  current: { temperature_2m: number; weather_code: number; is_day: number; cloud_cover: number };
}

/** Current conditions for several places in one request. */
export async function fetchGlances(places: Place[]): Promise<GlanceRow[]> {
  const rows = await getJson<GlanceRow | GlanceRow[]>(FORECAST, {
    latitude: places.map((p) => p.latitude).join(','),
    longitude: places.map((p) => p.longitude).join(','),
    current: 'temperature_2m,weather_code,is_day,cloud_cover',
    timezone: 'auto',
  });
  return Array.isArray(rows) ? rows : [rows];
}
