import type { Place } from './types';

export interface FeaturedPlace extends Place {
  id: number;
  photo: string;
  timezone: string;
}

/** Cities on the world map. Coordinates are here so the sky can draw before data arrives. */
export const FEATURED: FeaturedPlace[] = [
  { id: 1701668, name: 'Manila', country: 'Philippines', latitude: 14.6042, longitude: 120.9822, timezone: 'Asia/Manila', photo: 'manila' },
  { id: 1850147, name: 'Tokyo', country: 'Japan', latitude: 35.6895, longitude: 139.6917, timezone: 'Asia/Tokyo', photo: 'tokyo' },
  { id: 2147714, name: 'Sydney', country: 'Australia', latitude: -33.8678, longitude: 151.2073, timezone: 'Australia/Sydney', photo: 'sydney' },
  { id: 292223, name: 'Dubai', country: 'United Arab Emirates', latitude: 25.0772, longitude: 55.3093, timezone: 'Asia/Dubai', photo: 'dubai' },
  { id: 2988507, name: 'Paris', country: 'France', latitude: 48.8534, longitude: 2.3488, timezone: 'Europe/Paris', photo: 'paris' },
  { id: 2643743, name: 'London', country: 'United Kingdom', latitude: 51.5085, longitude: -0.1257, timezone: 'Europe/London', photo: 'london' },
  { id: 5128581, name: 'New York', country: 'United States', latitude: 40.7143, longitude: -74.006, timezone: 'America/New_York', photo: 'new-york' },
  { id: 5391959, name: 'San Francisco', country: 'United States', latitude: 37.7749, longitude: -122.4194, timezone: 'America/Los_Angeles', photo: 'san-francisco' },
];

export const DEFAULT_PLACE: Place = FEATURED[0];

export function samePlace(a: Place, b: Place): boolean {
  return a.id !== undefined || b.id !== undefined
    ? a.id === b.id
    : a.latitude === b.latitude && a.longitude === b.longitude;
}

/** Name for a point with no city attached, e.g. "14.6° N, 121.0° E". */
export function describePoint(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(1)}° ${latitude < 0 ? 'S' : 'N'}`;
  const lon = `${Math.abs(longitude).toFixed(1)}° ${longitude < 0 ? 'W' : 'E'}`;
  return `${lat}, ${lon}`;
}

export function placeToSearch(place: Place): string {
  const params = new URLSearchParams();
  if (place.id !== undefined) {
    params.set('city', place.name);
    params.set('id', String(place.id));
  } else {
    params.set('lat', String(place.latitude));
    params.set('lon', String(place.longitude));
  }
  return `?${params}`;
}

/** What the URL asks for: a full place, a reference that needs a lookup, or nothing. */
export type PlaceRef = { place: Place } | { id: number } | { name: string } | null;

export function placeFromSearch(search: string): PlaceRef {
  const params = new URLSearchParams(search);
  const id = Number(params.get('id'));
  const name = params.get('city')?.trim();

  if (Number.isInteger(id) && id > 0) {
    const known = FEATURED.find((p) => p.id === id);
    return known ? { place: known } : { id };
  }
  if (name) {
    const known = FEATURED.find((p) => p.name.toLowerCase() === name.toLowerCase());
    return known ? { place: known } : { name };
  }
  if (params.has('lat') && params.has('lon')) {
    const latitude = Number(params.get('lat'));
    const longitude = Number(params.get('lon'));
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
      return { place: { name: describePoint(latitude, longitude), latitude, longitude } };
    }
  }
  return null;
}
