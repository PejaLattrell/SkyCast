import SunCalc from 'suncalc';

const DEG = 180 / Math.PI;
export const RADIANS = Math.PI / 180;
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export interface BodyPosition {
  /** Degrees above the horizon; negative when set. */
  altitude: number;
  /** -1 due east … 0 on the meridian … 1 due west. */
  across: number;
}

export function sunPosition(at: number, latitude: number, longitude: number): BodyPosition {
  const { altitude, azimuth } = SunCalc.getPosition(new Date(at), latitude, longitude);
  return { altitude: altitude * DEG, across: Math.sin(azimuth) };
}

export function moonPosition(at: number, latitude: number, longitude: number): BodyPosition {
  const { altitude, azimuth } = SunCalc.getMoonPosition(new Date(at), latitude, longitude);
  return { altitude: altitude * DEG, across: Math.sin(azimuth) };
}

/** Sunrise and sunset for the local day around `noon`. Null when the sun doesn't cross the horizon. */
export function sunTimes(noon: number, latitude: number, longitude: number) {
  const { sunrise, sunset } = SunCalc.getTimes(new Date(noon), latitude, longitude);
  const up = sunrise.getTime();
  const down = sunset.getTime();
  return Number.isNaN(up) || Number.isNaN(down) ? null : { sunrise: up, sunset: down };
}

const PHASES = [
  'New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
  'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent',
];

export function moonPhase(at: number) {
  const { fraction, phase } = SunCalc.getMoonIllumination(new Date(at));
  return { fraction, phase, name: PHASES[Math.round(phase * 8) % 8] };
}

/** The next time the moon crosses the horizon within a day of `from`, to about a minute. */
export function nextMoonEvent(from: number, latitude: number, longitude: number) {
  const height = (t: number) => moonPosition(t, latitude, longitude).altitude;
  const step = HOUR / 4;
  const wasUp = height(from) > 0;
  for (let t = from + step; t <= from + 1.1 * DAY; t += step) {
    if (height(t) > 0 === wasUp) continue;
    let lo = t - step;
    let hi = t;
    while (hi - lo > 60_000) {
      const mid = (lo + hi) / 2;
      if (height(mid) > 0 === wasUp) lo = mid;
      else hi = mid;
    }
    return { kind: wasUp ? ('sets' as const) : ('rises' as const), at: hi };
  }
  return null;
}

/** The point on Earth directly beneath the sun. */
export function subsolarPoint(at: number): { latitude: number; longitude: number } {
  const days = at / DAY + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * days) / DEG;
  const q = 280.459 + 0.98564736 * days;
  const ecliptic = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) / DEG;
  const tilt = (23.439 - 0.00000036 * days) / DEG;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const siderealTime = (280.46061837 + 360.98564736629 * days) / DEG;
  const longitude = (rightAscension - siderealTime) * DEG;
  return { latitude: declination * DEG, longitude: ((((longitude + 180) % 360) + 360) % 360) - 180 };
}
