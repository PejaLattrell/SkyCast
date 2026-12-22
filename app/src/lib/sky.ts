/** What the sky looks like from a place at a moment. Used by the canvas, ribbon and postcards. */
import { moonPhase, moonPosition, sunPosition, type BodyPosition } from './astro';
import { condition } from './conditions';
import type { Moment } from './forecast';
import type { Place } from './types';

export type Rgb = [number, number, number];

const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as Rgb;
export const mixRgb = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
export const css = (c: Rgb) => `rgb(${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(' ')})`;

export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Clear-sky colours by the sun's altitude in degrees: top, middle, horizon. */
const CLEAR: [number, Rgb, Rgb, Rgb][] = (
  [
    [-18, '#040A1A', '#0A1734', '#16294F'],
    [-12, '#07122B', '#122550', '#2C3F72'],
    [-6, '#10244F', '#33457F', '#A8657A'],
    [-1, '#1C3F78', '#6C6796', '#F08E62'],
    [4, '#235690', '#7F8FB2', '#FFC07A'],
    [12, '#1D62A8', '#5593C6', '#F3DDB6'],
    [30, '#1259AE', '#3F8ACB', '#BFDDEE'],
    [70, '#0B4FA6', '#2F7DCB', '#A3D0EE'],
  ] as [number, string, string, string][]
).map(([altitude, ...colors]) => [altitude, ...colors.map(hex)] as [number, Rgb, Rgb, Rgb]);

const OVERCAST = {
  night: ['#0A101C', '#121B2B', '#1E2A3E'].map(hex),
  day: ['#4E6478', '#6D8396', '#AEBDC8'].map(hex),
};

export interface SkyColors {
  top: Rgb;
  middle: Rgb;
  horizon: Rgb;
}

export function skyColors(altitude: number, cover: number, gloom = 0): SkyColors {
  const clamped = Math.min(70, Math.max(-18, altitude));
  const next = Math.max(1, CLEAR.findIndex(([a]) => a >= clamped));
  const [fromAlt, ...from] = CLEAR[next - 1];
  const [toAlt, ...to] = CLEAR[next];
  const t = (clamped - fromAlt) / (toAlt - fromAlt);

  const daylight = smoothstep(-7, 10, altitude);
  const grey = Math.pow(cover, 1.6) * 0.92;
  const [top, middle, horizon] = [0, 1, 2].map((i) => {
    const clear = mixRgb(from[i], to[i], t);
    const cloudy = mixRgb(OVERCAST.night[i], OVERCAST.day[i], daylight);
    return mixRgb(mixRgb(clear, cloudy, grey), [0.05, 0.08, 0.13], gloom * 0.45);
  });
  return { top, middle, horizon };
}

export interface SkyState extends SkyColors {
  sun: BodyPosition;
  moon: BodyPosition;
  /** 0 new, 0.5 full. */
  moonPhase: number;
  cloud: number;
  rain: number;
  snow: number;
  fog: number;
  storm: number;
  wind: number;
  southern: boolean;
}

type SkyInput = Pick<Moment, 'at' | 'code' | 'cloud' | 'wind'>;

/** Cloud cover to draw, 0–1. Rain and overcast codes imply cloud even if the reading lags. */
export function effectiveCover(code: number, cloud: number): number {
  const { falling, intensity = 0 } = condition(code);
  const least = falling ? 0.6 + intensity * 0.35 : code === 3 ? 0.85 : code >= 45 ? 0.6 : 0;
  return Math.max(least, cloud / 100);
}

export function skyAt(place: Place, moment: SkyInput): SkyState {
  const { falling, intensity = 0 } = condition(moment.code);
  const sun = sunPosition(moment.at, place.latitude, place.longitude);
  const cloud = effectiveCover(moment.code, moment.cloud);
  const wet = falling && falling !== 'snow' ? intensity : 0;
  const storm = falling === 'storm' ? 1 : 0;
  return {
    ...skyColors(sun.altitude, cloud, Math.max(storm, wet * 0.8)),
    sun,
    moon: moonPosition(moment.at, place.latitude, place.longitude),
    moonPhase: moonPhase(moment.at).phase,
    cloud,
    rain: falling === 'sleet' ? intensity * 0.6 : wet,
    snow: falling === 'snow' ? intensity : falling === 'sleet' ? intensity * 0.5 : 0,
    fog: moment.code === 45 || moment.code === 48 ? 1 : 0,
    storm,
    wind: moment.wind,
    southern: place.latitude < 0,
  };
}

/** One colour that stands for the sky, dark enough for white text on top. */
export function skySwatch(altitude: number, code: number, cloud: number): string {
  const { middle, horizon } = skyColors(altitude, effectiveCover(code, cloud));
  const blend = mixRgb(middle, horizon, altitude < 8 ? 0.35 : 0.05);
  return css(mixRgb(blend, [0.02, 0.06, 0.14], 0.27));
}
