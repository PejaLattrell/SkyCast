import { useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { HOUR, sunPosition } from '@/lib/astro';
import { condition } from '@/lib/conditions';
import { momentAt, RIBBON_HOURS, ribbonHours } from '@/lib/forecast';
import { formatHour, formatTemp, formatTime } from '@/lib/format';
import { skySwatch } from '@/lib/sky';
import type { Weather } from '@/lib/types';
import { useWeather } from '@/store';

const STEP = 5 * 60_000;
const STEPS = (RIBBON_HOURS * HOUR) / STEP;
const PLAY_MS = 14_000;

/** Temperature line in a 0–100 box, leaving room for labels above and rain below. */
const TOP = 34;
const BOTTOM = 60;

function smoothPath(points: [number, number][]): string {
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = points[i - 1];
    const middle = (px + x) / 2;
    return `${path}C${middle} ${py} ${middle} ${y} ${x} ${y}`;
  }, '');
}

/** The next 24 hours as a strip of sky. Dragging along it changes the scene above. */
export default function DayRibbon({ weather, now }: { weather: Weather; now: number }) {
  const { unit, scrubbed, setScrubbed } = useWeather();
  const [playing, setPlaying] = useState(false);
  const { place, offset } = weather;

  const hours = useMemo(() => ribbonHours(weather, now), [weather, now]);
  const start = hours[0]?.at ?? now;
  const at = scrubbed ?? now;
  const percent = (time: number) => ((time - start) / (RIBBON_HOURS * HOUR)) * 100;

  const { gradient, line, high, low } = useMemo(() => {
    const temps = hours.map((h) => h.temp);
    const max = Math.max(...temps);
    const min = Math.min(...temps);
    const y = (temp: number) => (max - min < 1 ? 50 : BOTTOM - ((temp - min) / (max - min)) * (BOTTOM - TOP));
    const stops = hours.map((h, i) => {
      const { altitude } = sunPosition(h.at, place.latitude, place.longitude);
      return `${skySwatch(altitude, h.code, h.cloud)} ${(i / RIBBON_HOURS) * 100}%`;
    });
    return {
      gradient: `linear-gradient(to right, ${stops.join(',')})`,
      line: smoothPath(hours.map((h, i) => [(i / RIBBON_HOURS) * 100, y(h.temp)])),
      high: { index: temps.indexOf(max), y: y(max) },
      low: { index: temps.indexOf(min), y: y(min) },
    };
  }, [hours, place]);

  useEffect(() => {
    if (!playing) return;
    const from = Math.max(now, useWeather.getState().scrubbed ?? now);
    const end = start + RIBBON_HOURS * HOUR;
    let begun = 0;
    let frame = requestAnimationFrame(function tick(t) {
      begun ||= t;
      const next = from + ((t - begun) / PLAY_MS) * RIBBON_HOURS * HOUR;
      if (next >= end) {
        setScrubbed(null);
        setPlaying(false);
        return;
      }
      setScrubbed(Math.round(next / STEP) * STEP);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
    // `now` ticking over must not restart the playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, start, setScrubbed]);

  if (hours.length < RIBBON_HOURS + 1) return null;

  const moment = momentAt(weather, at, now);
  const labelled = [high, low].filter(
    ({ index }, i, all) => index > 0 && index < RIBBON_HOURS && all.findIndex((o) => o.index === index) === i,
  );

  return (
    <div className="relative h-full select-none text-white" style={{ background: gradient }}>
      <div aria-hidden="true" className="absolute inset-0">
        {hours.slice(0, RIBBON_HOURS).map((h, i) => {
          const falling = condition(h.code).falling;
          return (
            falling && (
              <div
                key={h.at}
                className="absolute bottom-8 rounded-t-[3px] bg-[#BFE0FF]/75"
                style={{ left: `calc(${(i / RIBBON_HOURS) * 100}% + 1px)`, width: `calc(${100 / RIBBON_HOURS}% - 2px)`, height: `${Math.max(4, h.chance * 0.2)}%` }}
              />
            )
          );
        })}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path d={line} fill="none" stroke="white" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {labelled.map(({ index, y }) => (
          <span
            key={index}
            className="absolute -translate-x-1/2 text-sm font-semibold"
            style={{ left: `clamp(20px, ${(index / RIBBON_HOURS) * 100}%, calc(100% - 20px))`, top: `calc(${y}% - 26px)` }}
          >
            {formatTemp(hours[index].temp, unit)}
          </span>
        ))}
        {hours.map((h, i) =>
          i % 3 === 0 && i > 0 && i < RIBBON_HOURS ? (
            <span
              key={h.at}
              className={`absolute bottom-2 -translate-x-1/2 text-[13px] font-medium ${i % 6 ? 'hidden sm:block' : ''}`}
              style={{ left: `${(i / RIBBON_HOURS) * 100}%` }}
            >
              {formatHour(h.at, offset)}
            </span>
          ) : null,
        )}
        <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${percent(at)}%` }}>
          <div className="absolute left-1/2 top-0 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg shadow-black/30" />
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={STEPS}
        value={Math.round((at - start) / STEP)}
        aria-label="Time of day shown"
        aria-valuetext={`${formatTime(at, offset)}, ${formatTemp(moment.temp, unit)}, ${condition(moment.code).label}`}
        onPointerDown={() => setPlaying(false)}
        onChange={(e) => {
          setPlaying(false);
          const picked = start + Number(e.target.value) * STEP;
          setScrubbed(picked <= now ? null : picked);
        }}
        className="ribbon-range absolute inset-x-0 -top-3 bottom-0 w-full cursor-ew-resize"
      />

      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        className="absolute -top-16 left-5 flex h-11 items-center gap-2 rounded-full border border-white/25 bg-black/25 pl-3.5 pr-4 text-[15px] font-semibold backdrop-blur-md transition-colors hover:bg-black/40 md:left-10"
      >
        {playing ? <Pause aria-hidden="true" className="h-4 w-4 fill-current" /> : <Play aria-hidden="true" className="h-4 w-4 fill-current" />}
        {playing ? 'Pause' : 'Play the next 24 hours'}
      </button>
    </div>
  );
}
