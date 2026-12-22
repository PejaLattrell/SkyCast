import { describe, expect, it, vi } from 'vitest';
import { toWeather, withHeadStart } from './api';
import { HOUR, moonPhase, subsolarPoint, sunPosition, sunTimes } from './astro';
import { compass, condition } from './conditions';
import { formatDay, formatTemp, formatTime } from './format';
import { momentAt, outlook, ribbonHours } from './forecast';
import { toPayload, type RawForecast } from './openMeteo';
import { placeFromSearch, placeToSearch } from './places';
import { skyColors } from './sky';

const MANILA = { id: 1701668, name: 'Manila', latitude: 14.6, longitude: 120.98 };
// 2026-06-12, 1:20 PM in Manila (UTC+8).
const NOW = Date.UTC(2026, 5, 12, 5, 20);

function weather(change: (raw: RawForecast) => void = () => {}) {
  const time = [0, 1].flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => `2026-06-${12 + d}T${String(h).padStart(2, '0')}:00`),
  );
  const fill = (v: number) => time.map(() => v);
  const raw: RawForecast = {
    timezone: 'Asia/Manila',
    utc_offset_seconds: 28800,
    current: {
      temperature_2m: 30, apparent_temperature: 33, weather_code: 1, is_day: 1,
      relative_humidity_2m: 60, dew_point_2m: 21, cloud_cover: 10, wind_speed_10m: 10,
      wind_gusts_10m: 20, wind_direction_10m: 90, uv_index: 6, visibility: 20000, pressure_msl: 1010,
    },
    hourly: {
      time, temperature_2m: fill(30), weather_code: fill(1), is_day: fill(1),
      precipitation_probability: fill(0), precipitation: fill(0), wind_speed_10m: fill(10), cloud_cover: fill(10),
    },
    daily: {
      time: ['2026-06-12', '2026-06-13'], weather_code: [1, 1], temperature_2m_max: [31, 32],
      temperature_2m_min: [25, 25], precipitation_sum: [0, 0], precipitation_probability_max: [0, 0],
      uv_index_max: [9, 9], wind_speed_10m_max: [15, 15],
    },
  };
  change(raw);
  return toWeather(toPayload(raw, MANILA, null));
}

describe('time', () => {
  it('converts city-local times to real instants', () => {
    const w = weather();
    expect(w.hourly[13].at).toBe(Date.UTC(2026, 5, 12, 5));
    expect(formatTime(NOW, w.offset)).toBe('1:20 PM');
    expect(w.daily.map((d) => formatDay(d.noon, w.offset, NOW))).toEqual(['Today', 'Tomorrow']);
  });

  it('starts the ribbon at the current hour', () => {
    const hours = ribbonHours(weather(), NOW);
    expect(hours).toHaveLength(25);
    expect(hours[0].at).toBe(Date.UTC(2026, 5, 12, 5));
  });

  it('interpolates between hours but reports measured values for now', () => {
    const w = weather((raw) => { raw.hourly.temperature_2m[15] = 20; });
    expect(momentAt(w, NOW, NOW).temp).toBe(30);
    expect(momentAt(w, Date.UTC(2026, 5, 12, 6, 30), NOW).temp).toBe(25);
  });
});

describe('outlook', () => {
  it('describes a steady dry day', () => {
    expect(outlook(weather(), NOW, 'C')).toBe('Dry for the next 24 hours. Staying close to 30°.');
  });

  it('gives the time rain arrives and respects the unit', () => {
    const w = weather((raw) => {
      raw.hourly.weather_code[26] = 63;
      raw.hourly.precipitation_probability[26] = 80;
      raw.hourly.temperature_2m[20] = 25;
    });
    expect(outlook(w, NOW, 'F')).toBe('Rain likely around 2\u00a0AM tomorrow. Cooling to 77° by 8\u00a0PM.');
  });

  it('says when current rain ends', () => {
    const w = weather((raw) => {
      raw.current.weather_code = 95;
      for (const i of [14, 15]) {
        raw.hourly.weather_code[i] = 95;
        raw.hourly.precipitation_probability[i] = 90;
      }
    });
    expect(outlook(w, NOW, 'C')).toContain('Thunderstorms easing by 4\u00a0PM.');
  });
});

describe('astronomy', () => {
  it('puts the sun over the tropic at the June solstice', () => {
    const { latitude, longitude } = subsolarPoint(Date.UTC(2026, 5, 21, 12));
    expect(latitude).toBeCloseTo(23.4, 1);
    expect(Math.abs(longitude)).toBeLessThan(1);
  });

  it('agrees with SunCalc about where the sun is overhead', () => {
    const at = Date.UTC(2026, 9, 3, 17, 40);
    const { latitude, longitude } = subsolarPoint(at);
    expect(sunPosition(at, latitude, longitude).altitude).toBeGreaterThan(89.5);
  });

  it('matches published Manila sun times, and handles polar night', () => {
    const times = sunTimes(Date.UTC(2026, 11, 22, 4), 14.6, 120.98);
    const expected = Date.UTC(2026, 11, 21, 22, 16); // 6:16 AM local
    expect(Math.abs(times!.sunrise - expected)).toBeLessThan(HOUR / 12);
    expect(sunTimes(Date.UTC(2026, 11, 22, 12), 78.2, 15.6)).toBeNull();
  });

  it('names the phase', () => {
    // Full moon: 3 January 2026, 10:03 UTC.
    expect(moonPhase(Date.UTC(2026, 0, 3, 10)).name).toBe('Full moon');
  });
});

describe('misc', () => {
  it('round-trips places through the URL', () => {
    const ref = placeFromSearch(placeToSearch({ name: 'x', latitude: -33.9, longitude: 151.2 }));
    expect(ref).toMatchObject({ place: { name: '33.9° S, 151.2° E' } });
    expect(placeFromSearch('?city=tokyo')).toMatchObject({ place: { id: 1850147 } });
    expect(placeFromSearch('?city=Berlin')).toEqual({ name: 'Berlin' });
    expect(placeFromSearch('')).toBeNull();
  });

  it('never prints minus zero', () => {
    expect(formatTemp(-0.3, 'C')).toBe('0°');
  });

  it('handles compass wrap-around and unknown codes', () => {
    expect(compass(359)).toBe('north');
    expect(condition(1234).label).toBe('Overcast');
  });

  it('keeps sky colours in range at every sun angle', () => {
    for (let altitude = -90; altitude <= 90; altitude += 3) {
      for (const color of Object.values(skyColors(altitude, 0.5, 1))) {
        for (const v of color) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
  });

  it('falls back when the API is slow or fails, and not when it is quick', async () => {
    const fallback = vi.fn(async () => 'direct');
    expect(await withHeadStart(Promise.resolve('api'), fallback, 20)).toBe('api');
    expect(fallback).not.toHaveBeenCalled();
    expect(await withHeadStart(Promise.reject(new Error('429')), fallback, 20)).toBe('direct');
    expect(await withHeadStart(new Promise(() => {}), fallback, 5)).toBe('direct');
  });
});
