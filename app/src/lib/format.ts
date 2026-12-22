import type { Unit } from './types';

const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const hourOnly = new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/* Epoch time + the city's offset, printed as UTC, gives the city's wall clock. */
export const formatTime = (at: number, offset: number) => clock.format(at + offset);
export const formatHour = (at: number, offset: number) => hourOnly.format(at + offset);
export const formatDate = (at: number, offset: number) => monthDay.format(at + offset);

export const localDay = (at: number, offset: number) => Math.floor((at + offset) / 86_400_000);

export function formatDay(at: number, offset: number, now: number): string {
  const delta = localDay(at, offset) - localDay(now, offset);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Tomorrow';
  return weekday.format(at + offset);
}

export const toUnit = (celsius: number, unit: Unit) => (unit === 'F' ? (celsius * 9) / 5 + 32 : celsius);

export function formatTemp(celsius: number, unit: Unit): string {
  const value = Math.round(toUnit(celsius, unit));
  return `${value === 0 ? 0 : value}°`.replace('-', '\u2212');
}

export const formatSpeed = (kmh: number, unit: Unit) =>
  unit === 'F' ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`;

export const formatDistance = (km: number, unit: Unit) =>
  unit === 'F' ? `${Math.round(km / 1.609)} mi` : `${Math.round(km)} km`;

export function formatRain(mm: number, unit: Unit): string {
  if (unit === 'F') return mm < 0.25 ? 'under 0.01 in' : `${(mm / 25.4).toFixed(2)} in`;
  return mm < 1 ? 'under 1 mm' : `${Math.round(mm)} mm`;
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
