/** WMO weather codes: what to call them, which icon to use, what falls from the sky. */

export type Glyph =
  | 'clear' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'sleet' | 'snow' | 'thunder';

export type Falling = 'rain' | 'sleet' | 'snow' | 'storm';

interface Condition {
  label: string;
  glyph: Glyph;
  falling?: Falling;
  /** 0–1, drives how hard it rains or snows in the rendered sky. */
  intensity?: number;
}

const CONDITIONS: Record<number, Condition> = {
  0: { label: 'Clear', glyph: 'clear' },
  1: { label: 'Mostly clear', glyph: 'clear' },
  2: { label: 'Partly cloudy', glyph: 'partly' },
  3: { label: 'Overcast', glyph: 'cloud' },
  45: { label: 'Fog', glyph: 'fog' },
  48: { label: 'Freezing fog', glyph: 'fog' },
  51: { label: 'Light drizzle', glyph: 'drizzle', falling: 'rain', intensity: 0.2 },
  53: { label: 'Drizzle', glyph: 'drizzle', falling: 'rain', intensity: 0.3 },
  55: { label: 'Heavy drizzle', glyph: 'drizzle', falling: 'rain', intensity: 0.45 },
  56: { label: 'Light freezing drizzle', glyph: 'sleet', falling: 'sleet', intensity: 0.3 },
  57: { label: 'Freezing drizzle', glyph: 'sleet', falling: 'sleet', intensity: 0.5 },
  61: { label: 'Light rain', glyph: 'rain', falling: 'rain', intensity: 0.4 },
  63: { label: 'Rain', glyph: 'rain', falling: 'rain', intensity: 0.65 },
  65: { label: 'Heavy rain', glyph: 'rain', falling: 'rain', intensity: 1 },
  66: { label: 'Light freezing rain', glyph: 'sleet', falling: 'sleet', intensity: 0.45 },
  67: { label: 'Freezing rain', glyph: 'sleet', falling: 'sleet', intensity: 0.9 },
  71: { label: 'Light snow', glyph: 'snow', falling: 'snow', intensity: 0.35 },
  73: { label: 'Snow', glyph: 'snow', falling: 'snow', intensity: 0.65 },
  75: { label: 'Heavy snow', glyph: 'snow', falling: 'snow', intensity: 1 },
  77: { label: 'Snow grains', glyph: 'snow', falling: 'snow', intensity: 0.3 },
  80: { label: 'Light showers', glyph: 'rain', falling: 'rain', intensity: 0.45 },
  81: { label: 'Showers', glyph: 'rain', falling: 'rain', intensity: 0.7 },
  82: { label: 'Heavy showers', glyph: 'rain', falling: 'rain', intensity: 1 },
  85: { label: 'Snow showers', glyph: 'snow', falling: 'snow', intensity: 0.55 },
  86: { label: 'Heavy snow showers', glyph: 'snow', falling: 'snow', intensity: 1 },
  95: { label: 'Thunderstorm', glyph: 'thunder', falling: 'storm', intensity: 0.85 },
  96: { label: 'Thunderstorm with hail', glyph: 'thunder', falling: 'storm', intensity: 1 },
  99: { label: 'Severe thunderstorm with hail', glyph: 'thunder', falling: 'storm', intensity: 1 },
};

export function condition(code: number): Condition {
  return CONDITIONS[code] ?? CONDITIONS[3];
}

export function uvLabel(uv: number): string {
  const value = Math.round(uv);
  if (value <= 2) return 'Low';
  if (value <= 5) return 'Moderate';
  if (value <= 7) return 'High';
  if (value <= 10) return 'Very high';
  return 'Extreme';
}

/** European AQI bands, as published by the European Environment Agency. */
export const AQI_BANDS = [
  { upTo: 20, label: 'Good', color: '#3FAE8C', advice: 'Clean air. A good time to be outside.' },
  { upTo: 40, label: 'Fair', color: '#8DBB4B', advice: 'Fine for almost everyone.' },
  { upTo: 60, label: 'Moderate', color: '#EDB833', advice: 'Sensitive people may notice it on long efforts.' },
  { upTo: 80, label: 'Poor', color: '#EE8133', advice: 'Consider shortening hard exercise outdoors.' },
  { upTo: 100, label: 'Very poor', color: '#D84A4A', advice: 'Move exercise indoors if you can.' },
  { upTo: Infinity, label: 'Extremely poor', color: '#8E3B86', advice: 'Stay indoors and keep windows closed.' },
];

export function aqiBand(aqi: number) {
  return AQI_BANDS.find((band) => aqi <= band.upTo) ?? AQI_BANDS[AQI_BANDS.length - 1];
}

const BEAUFORT: [number, string, string][] = [
  [2, 'Calm', 'Smoke rises straight up.'],
  [6, 'Light air', 'Smoke drifts, but flags hang still.'],
  [12, 'Light breeze', 'You can feel it on your face.'],
  [20, 'Gentle breeze', 'Leaves and small twigs keep moving.'],
  [29, 'Moderate breeze', 'Loose paper lifts and small branches sway.'],
  [39, 'Fresh breeze', 'Small trees start to sway.'],
  [50, 'Strong breeze', 'Umbrellas are hard to hold.'],
  [62, 'Near gale', 'Walking into it takes effort.'],
  [75, 'Gale', 'Twigs break off trees.'],
  [89, 'Strong gale', 'Roof tiles can come loose.'],
  [103, 'Storm', 'Trees can be uprooted. Stay inside.'],
  [118, 'Violent storm', 'Widespread damage is likely. Stay inside.'],
  [Infinity, 'Hurricane force', 'Take shelter now.'],
];

export function beaufort(kmh: number): { name: string; effect: string } {
  const [, name, effect] = BEAUFORT.find(([below]) => kmh < below) ?? BEAUFORT[BEAUFORT.length - 1];
  return { name, effect };
}

const DIRECTIONS = [
  'north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest',
];

export function compass(degrees: number): string {
  return DIRECTIONS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}
