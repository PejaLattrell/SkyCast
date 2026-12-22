/** Turning hourly data into something to say, or something to draw. */
import { HOUR } from './astro';
import { condition, type Falling } from './conditions';
import { formatHour, formatSpeed, formatTemp, localDay } from './format';
import type { Hour, Unit, Weather } from './types';

export const RIBBON_HOURS = 24;

/** The hour containing `now` and the 24 after it: 25 points, so 24 full intervals. */
export function ribbonHours(weather: Weather, now: number): Hour[] {
  const start = weather.hourly.findIndex((h) => h.at + HOUR > now);
  return start < 0 ? [] : weather.hourly.slice(start, start + RIBBON_HOURS + 1);
}

export interface Moment {
  at: number;
  temp: number;
  code: number;
  cloud: number;
  wind: number;
}

/** Conditions at any instant: measured values for now, interpolated ones for later. */
export function momentAt(weather: Weather, at: number, now: number): Moment {
  const { current, hourly } = weather;
  if (at <= now) {
    return { at, temp: current.temp, code: current.code, cloud: current.cloud, wind: current.wind };
  }
  const next = hourly.findIndex((h) => h.at >= at);
  if (next <= 0) {
    const edge = hourly[next === 0 ? 0 : hourly.length - 1];
    return { at, temp: edge.temp, code: edge.code, cloud: edge.cloud, wind: edge.wind };
  }
  const a = hourly[next - 1];
  const b = hourly[next];
  const mix = (at - a.at) / (b.at - a.at);
  const lerp = (x: number, y: number) => x + (y - x) * mix;
  return {
    at,
    temp: lerp(a.temp, b.temp),
    code: (mix < 0.5 ? a : b).code,
    cloud: lerp(a.cloud, b.cloud),
    wind: lerp(a.wind, b.wind),
  };
}

const NOUN: Record<Falling, string> = {
  rain: 'Rain', sleet: 'Freezing rain', snow: 'Snow', storm: 'Thunderstorms',
};

const isWet = (h: Hour) => condition(h.code).falling !== undefined && h.chance >= 40;

/** "3 PM", or "3 PM tomorrow" once past midnight. */
function when(at: number, offset: number, now: number): string {
  const tomorrow = localDay(at, offset) > localDay(now, offset);
  return `${formatHour(at, offset)}${tomorrow ? ' tomorrow' : ''}`;
}

function precipitation(hours: Hour[], weather: Weather, now: number): string {
  const falling = condition(weather.current.code).falling;
  const upcoming = hours.slice(1);
  if (falling) {
    const dry = upcoming.find((h) => !isWet(h));
    return dry
      ? `${NOUN[falling]} easing by ${when(dry.at, weather.offset, now)}.`
      : `${NOUN[falling]} on and off for the next 24 hours.`;
  }
  const wet = upcoming.find(isWet);
  if (!wet) return 'Dry for the next 24 hours.';
  const kind = condition(wet.code).falling ?? 'rain';
  return `${NOUN[kind]} likely around ${when(wet.at, weather.offset, now)}.`;
}

function temperature(hours: Hour[], weather: Weather, now: number, unit: Unit): string {
  const temps = hours.slice(1);
  if (temps.length === 0) return '';
  const high = temps.reduce((a, b) => (b.temp > a.temp ? b : a));
  const low = temps.reduce((a, b) => (b.temp < a.temp ? b : a));
  const here = weather.current.temp;
  const swings = [
    { hour: high, verb: 'Warming', size: high.temp - here },
    { hour: low, verb: 'Cooling', size: here - low.temp },
  ].filter((s) => s.size >= 2);
  if (swings.length === 0) return `Staying close to ${formatTemp(here, unit)}.`;
  const { hour, verb } = swings.reduce((a, b) => (b.hour.at < a.hour.at ? b : a));
  return `${verb} to ${formatTemp(hour.temp, unit)} by ${when(hour.at, weather.offset, now)}.`;
}

/** Two short sentences: what will fall, and where the temperature is heading. */
export function outlook(weather: Weather, now: number, unit: Unit): string {
  const hours = ribbonHours(weather, now);
  const parts = [precipitation(hours, weather, now), temperature(hours, weather, now, unit)];
  if (weather.current.gust >= 60) parts.push(`Gusts up to ${formatSpeed(weather.current.gust, unit)}.`);
  // Non-breaking, so a time never splits across lines.
  return parts.filter(Boolean).join(' ').replace(/ (AM|PM)/g, '\u00a0$1');
}
