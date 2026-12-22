export type Unit = 'C' | 'F';

/** A location that can be looked up. `id` is its GeoNames id; map picks have none. */
export interface Place {
  id?: number;
  name: string;
  region?: string | null;
  country?: string;
  latitude: number;
  longitude: number;
}

/** Wire format, produced by server/etl/transform.py and by openMeteo.ts. */
export interface WeatherPayload {
  schema: 2;
  fetchedAt: string;
  place: Place & { timezone: string; utcOffsetSeconds: number };
  current: Current;
  air: { aqi: number; pm25: number | null } | null;
  hourly: (Omit<Hour, 'at'> & { time: string })[];
  daily: (Omit<Day, 'noon'> & { date: string })[];
}

export interface Current {
  temp: number;
  feelsLike: number;
  code: number;
  isDay: boolean;
  humidity: number;
  dewPoint: number;
  cloud: number;
  wind: number;
  gust: number;
  windDeg: number;
  uv: number;
  visibilityKm: number | null;
  pressure: number;
}

export interface Hour {
  /** Epoch milliseconds. */
  at: number;
  temp: number;
  code: number;
  isDay: boolean;
  chance: number;
  amount: number;
  wind: number;
  cloud: number;
}

export interface Day {
  /** Epoch milliseconds of local noon. */
  noon: number;
  code: number;
  high: number;
  low: number;
  amount: number;
  chance: number;
  uvMax: number;
  windMax: number;
}

export interface Weather {
  place: Place;
  /** Milliseconds to add to an epoch time to get the city's wall clock. */
  offset: number;
  fetchedAt: number;
  current: Current;
  air: WeatherPayload['air'];
  hourly: Hour[];
  daily: Day[];
}

export interface Glance {
  place: Place;
  offset: number;
  temp: number;
  code: number;
  isDay: boolean;
  cloud: number;
}
