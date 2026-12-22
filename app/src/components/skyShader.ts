export const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

/* One pass, back to front: sky, stars, sun, moon, clouds, fog, rain and snow. */
export const FRAGMENT = `
precision highp float;

uniform vec2 u_res;
uniform float u_time, u_drift, u_base, u_text;
uniform vec3 u_top, u_middle, u_horizon;
uniform vec2 u_sun, u_moon;
uniform float u_sunAlt, u_moonAlt, u_phase, u_flip;
uniform float u_cloud, u_rain, u_snow, u_fog, u_storm, u_wind;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = turn * p; a *= 0.5; }
  return v;
}

/* How much to scale a colour by so white text on it stays readable; 1 if it already is. */
float headroom(vec3 c) {
  float luminance = dot(pow(max(c, 0.0), vec3(2.2)), vec3(0.2126, 0.7152, 0.0722));
  return min(1.0, pow(0.15 / max(luminance, 0.001), 0.4545));
}

/* Maps altitude to a height on screen, keeping the horizon just above the ribbon. */
vec2 place(vec2 body, float aspect) {
  /* Tall screens lift the arc faster so the sun clears the text. */
  float curve = mix(0.45, 0.75, smoothstep(0.7, 1.4, aspect));
  float up = body.y < 0.0 ? body.y / 60.0 : pow(clamp(body.y / 80.0, 0.0, 1.0), curve) * 0.76;
  return vec2(body.x * aspect, u_base + 0.02 + up * (1.0 - u_base));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float y = clamp((uv.y - u_base) / (1.0 - u_base), 0.0, 1.0);

  float daylight = smoothstep(-7.0, 10.0, u_sunAlt);
  float night = 1.0 - smoothstep(-12.0, -4.0, u_sunAlt);
  float golden = smoothstep(16.0, 1.0, u_sunAlt) * smoothstep(-9.0, -1.0, u_sunAlt);
  float open = 1.0 - smoothstep(0.35, 0.95, u_cloud);

  vec3 col = mix(u_horizon, u_middle, smoothstep(0.0, 0.42, y));
  col = mix(col, u_top, smoothstep(0.3, 1.0, y));

  /* Stars */
  vec2 grid = p * 70.0;
  vec2 cell = floor(grid);
  float seed = hash(cell);
  vec2 spot = vec2(hash(cell + 7.1), hash(cell + 3.7)) * 0.7 + 0.15;
  float twinkle = 0.75 + 0.25 * sin(u_time * (0.6 + seed) + seed * 40.0);
  float star = step(0.93, seed) * smoothstep(0.08 + 0.10 * hash(cell + 9.2), 0.0, length(fract(grid) - spot))
             * (0.35 + 0.65 * hash(cell + 1.3));
  col += star * twinkle * night * open * smoothstep(0.05, 0.5, y);

  /* Sun */
  vec2 sun = place(u_sun, aspect);
  float sd = distance(p, sun);
  float sunUp = smoothstep(-9.0, 1.0, u_sunAlt) * (1.0 - 0.8 * smoothstep(0.35, 0.9, u_cloud));
  vec3 sunColor = mix(vec3(1.0, 0.55, 0.28), vec3(1.0, 0.95, 0.82), smoothstep(-1.0, 22.0, u_sunAlt));
  col = mix(col, sunColor, sunUp * min(1.0, 0.34 * exp(-sd * 3.0) + 0.75 * exp(-sd * 13.0)));
  float disc = smoothstep(0.050, 0.041, sd) * smoothstep(-2.5, -0.5, u_sunAlt);
  disc *= 1.0 - smoothstep(0.4, 0.72, u_cloud);
  col = mix(col, mix(sunColor, vec3(1.0, 0.99, 0.95), 0.75), disc);

  /* Moon, lit as a sphere from the direction its phase implies */
  vec2 moon = place(u_moon, aspect);
  float moonUp = smoothstep(-1.0, 4.0, u_moonAlt) * (1.0 - smoothstep(0.4, 0.9, u_cloud));
  moonUp *= mix(0.4, 1.0, 1.0 - daylight);
  const float R = 0.042;
  vec2 m = (p - moon) / R;
  float md = length(m);
  if (md < 1.0) {
    vec3 n = vec3(m, sqrt(1.0 - md * md));
    float turn = u_phase * 6.28318;
    float lit = smoothstep(-0.06, 0.12, dot(n, vec3(sin(turn) * u_flip, 0.0, -cos(turn))));
    vec3 face = vec3(0.97, 0.95, 0.89) * (0.62 + 0.52 * fbm(m * 1.7 + 4.0));
    float edge = smoothstep(1.0, 0.95, md);
    col = mix(col, face, lit * moonUp * edge);
    col += vec3(0.03, 0.04, 0.06) * (1.0 - lit) * moonUp * edge * night;
  }
  float glow = 0.5 - 0.5 * cos(u_phase * 6.28318);
  col += vec3(0.55, 0.65, 0.85) * glow * moonUp * night * smoothstep(0.9, 1.15, md) * (0.16 * exp(-md * 0.28) + 0.14 * exp(-md * 0.09));

  /* Clouds, shaded by sampling a second time towards the light */
  vec2 q = vec2(p.x * 1.9 - u_drift, uv.y * 3.4 + u_drift * 0.12);
  q += 0.22 * vec2(noise(q * 2.3 + 3.0), noise(q * 2.3 + 9.0));
  float field = fbm(q);
  vec2 towards = mix(moon, sun, step(-6.0, u_sunAlt)) - p;
  towards /= length(towards) + 0.3;
  float shaded = fbm(q + towards * 0.2);
  float edge0 = mix(0.62, 0.14, u_cloud);
  float cover = smoothstep(edge0, edge0 + 0.24, field) * smoothstep(0.0, 0.12, u_cloud);
  float lit = clamp(0.5 + (field - shaded) * 2.6, 0.0, 1.0);
  float overcast = smoothstep(0.55, 1.0, u_cloud);
  vec3 bright = mix(vec3(0.17, 0.21, 0.32), vec3(0.97, 0.98, 1.0), daylight);
  bright = mix(bright, vec3(1.0, 0.66, 0.50), golden * 0.7);
  bright = mix(bright, u_horizon * 1.02, overcast * 0.75);
  vec3 dim = mix(u_top, u_middle, 0.45) * mix(1.0, 0.86, overcast);
  /* Keep the text side calm */
  float quiet = mix(0.5, 1.0, smoothstep(0.15, 0.75, uv.x));
  quiet = mix(quiet, 1.0, overcast);
  col = mix(col, mix(dim, bright, lit), cover * mix(0.6, 0.9, u_cloud) * quiet);

  /* A slow glow inside storm clouds. Deliberately not a flash. */
  float pulse = pow(max(0.0, sin(u_time * 0.55) * sin(u_time * 0.23 + 1.0)), 6.0);
  col += vec3(0.42, 0.44, 0.62) * u_storm * pulse * exp(-distance(p, vec2(aspect * 0.74, 0.74)) * 3.5) * field;

  /* Fog */
  float bank = fbm(vec2(p.x * 1.1 - u_drift * 0.6, uv.y * 2.2));
  col = mix(col, u_horizon * 0.86, u_fog * (0.35 + 0.5 * bank) * smoothstep(1.0, 0.15, y));

  /* Rain */
  float slant = clamp(u_wind, 0.0, 80.0) * 0.006;
  float streaks = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float lanes = 46.0 + k * 34.0;
    float x = (p.x - p.y * slant) * lanes + k * 17.0;
    float id = floor(x);
    float r = hash(vec2(id, k));
    float fall = fract(p.y * (1.1 + k * 0.5) + u_time * (1.5 + r * 0.8) + r * 13.0);
    float line = smoothstep(0.5, 0.0, abs(fract(x) - 0.5) * (4.2 - k * 0.7));
    float tail = mix(0.07, 0.22, u_rain);
    streaks += line * smoothstep(0.0, 0.02, fall) * smoothstep(tail, 0.02, fall)
             * step(r, 0.05 + u_rain * 0.85) * (0.40 - k * 0.07);
  }
  col += mix(vec3(0.45, 0.55, 0.72), vec3(0.85, 0.92, 1.0), daylight) * streaks * smoothstep(0.0, 0.1, u_rain) * mix(0.6, 1.0, u_rain);

  /* Snow */
  float flakes = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float scale = 9.0 + k * 6.0;
    vec2 s = vec2(p.x - p.y * slant * 0.6, p.y) * scale;
    s.y += u_time * (0.9 + k * 0.25);
    s.x += sin(u_time * 0.5 + k * 2.0 + floor(s.y)) * 0.25;
    vec2 c = floor(s);
    float r = hash(c + k * 31.0);
    vec2 at = vec2(0.25 + 0.5 * hash(c + 5.0), 0.25 + 0.5 * r);
    flakes += step(r, 0.2 + u_snow * 0.6) * smoothstep(0.13, 0.03, length(fract(s) - at)) * (0.9 - k * 0.16);
  }
  col = mix(col, vec3(0.96, 0.98, 1.0), clamp(flakes, 0.0, 1.0) * smoothstep(0.0, 0.2, u_snow) * mix(0.6, 0.95, daylight));

  /* White text sits on the lower left and along the top. Cap the luminance there so it
     keeps at least 4.5:1 contrast whatever the weather; leave the rest of the sky alone. */
  float wide = smoothstep(0.7, 1.4, aspect);
  /* On phones only the lines low down run the full width of the screen. */
  float fullLines = mix(1.0 - smoothstep(0.40, 0.48, uv.y), 1.0, wide);
  float reach = mix(0.68, u_text, fullLines);
  float besideText = 1.0 - smoothstep(reach, reach + mix(0.3, 0.46, wide), uv.x);
  besideText *= 1.0 - smoothstep(mix(0.61, 0.72, wide), mix(0.76, 1.0, wide), uv.y);
  /* Let the sun and moon shine through wherever they are clear of the text. */
  float clear = mix(smoothstep(0.44, 0.52, sun.y), 1.0, wide);
  float shine = exp(-max(0.0, sd - 0.05) * mix(20.0, 9.0, wide)) * sunUp * smoothstep(-6.0, 2.0, u_sunAlt) * clear;
  shine = max(shine, smoothstep(1.15, 0.95, md) * moonUp * mix(smoothstep(0.44, 0.52, moon.y), 1.0, wide));
  besideText *= 1.0 - shine;
  float header = smoothstep(mix(0.84, 0.88, wide), 0.95, uv.y);
  float dimming = headroom(col);
  /* The more a colour has to give up, the more it borrows the sky's own hue, not grey.
     Sunsets keep their warmth. */
  vec3 tint = mix(u_top, u_middle, 0.55);
  vec3 calm = mix(col * dimming, tint * headroom(tint), min(1.0, (1.0 - dimming) * mix(1.9, 0.4, golden)));
  col = mix(col, calm, max(besideText, header));

  /* Dither so the gradients don't band */
  col += (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 160.0;

  gl_FragColor = vec4(col, 1.0);
}
`;
