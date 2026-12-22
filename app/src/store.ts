import { create } from 'zustand';
import { loadWeather } from '@/lib/api';
import { findPlaceById, searchPlaces } from '@/lib/openMeteo';
import { DEFAULT_PLACE, placeFromSearch, placeToSearch, samePlace, type PlaceRef } from '@/lib/places';
import type { Place, Unit, Weather } from '@/lib/types';

const PLACE_KEY = 'skycast:place';
const UNIT_KEY = 'skycast:unit';

function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full quota: the choice just won't be remembered.
  }
}

interface WeatherStore {
  unit: Unit;
  place: Place;
  /** Null until the first load for `place` succeeds. */
  weather: Weather | null;
  /** `unknown` means the URL names a place that doesn't exist. */
  status: 'loading' | 'ready' | 'error' | 'unknown';
  error: string;
  /** A time picked on the ribbon, or null for the present. */
  scrubbed: number | null;
  setUnit: (unit: Unit) => void;
  setScrubbed: (at: number | null) => void;
  select: (place: Place, options?: { fromUrl?: boolean }) => Promise<void>;
  refresh: () => Promise<void>;
  /** Load whatever the URL asks for, else the last place viewed. Also used to retry. */
  start: () => Promise<void>;
}

async function resolve(ref: Exclude<PlaceRef, null>): Promise<Place | undefined> {
  if ('place' in ref) return ref.place;
  if ('id' in ref) return findPlaceById(ref.id);
  return (await searchPlaces(ref.name, 1))[0];
}

export const useWeather = create<WeatherStore>((set, get) => ({
  unit: readStored<Unit>(UNIT_KEY) === 'F' ? 'F' : 'C',
  place: DEFAULT_PLACE,
  weather: null,
  status: 'loading',
  error: '',
  scrubbed: null,

  setUnit: (unit) => {
    writeStored(UNIT_KEY, unit);
    set({ unit });
  },

  setScrubbed: (scrubbed) => set({ scrubbed }),

  select: async (place, { fromUrl = false } = {}) => {
    const same = samePlace(place, get().place);
    set({ place, scrubbed: null, status: 'loading', ...(same ? {} : { weather: null }) });
    if (!fromUrl) {
      writeStored(PLACE_KEY, place);
      const search = placeToSearch(place);
      if (search !== window.location.search) window.history.pushState(null, '', `/${search}`);
    }
    await get().refresh();
  },

  refresh: async () => {
    const { place } = get();
    try {
      const weather = await loadWeather(place);
      // Ignore an answer for a city the user has already moved on from.
      if (samePlace(get().place, place)) set({ weather, status: 'ready' });
    } catch (error) {
      console.error(error);
      // Keep showing what we have if a background refresh fails.
      if (samePlace(get().place, place) && !get().weather) {
        set({ status: 'error', error: `Couldn't load the weather for ${place.name}. Check your connection, then try again.` });
      }
    }
  },

  start: async () => {
    set({ status: 'loading', error: '' });
    const ref = placeFromSearch(window.location.search);
    if (!ref) return get().select(readStored<Place>(PLACE_KEY) ?? DEFAULT_PLACE, { fromUrl: true });
    try {
      const place = await resolve(ref);
      if (place) return get().select(place, { fromUrl: true });
      set({ status: 'unknown', weather: null });
    } catch {
      set({ status: 'error', error: 'Couldn\u2019t look up that place. Check your connection, then try again.' });
    }
  },
}));
