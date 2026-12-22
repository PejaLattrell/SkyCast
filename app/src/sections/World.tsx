import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import WeatherIcon from '@/components/WeatherIcon';
import { loadGlances } from '@/lib/api';
import { sunPosition } from '@/lib/astro';
import { condition } from '@/lib/conditions';
import { formatTemp, formatTime } from '@/lib/format';
import { FEATURED, type FeaturedPlace } from '@/lib/places';
import { css, mixRgb, smoothstep, type Rgb } from '@/lib/sky';
import type { Glance, Place } from '@/lib/types';
import { useWeather } from '@/store';

const WorldMap = lazy(() => import('./WorldMap'));

const NIGHT: Rgb = [0.3, 0.4, 0.72];
const DUSK: Rgb = [0.95, 0.55, 0.4];

/** Tints a daytime photo to match the light in that city right now. */
function lightOn(place: Place, now: number) {
  const { altitude } = sunPosition(now, place.latitude, place.longitude);
  const day = smoothstep(-6, 14, altitude);
  return { backgroundColor: css(mixRgb(NIGHT, DUSK, smoothstep(-9, 2, altitude))), opacity: 0.92 * (1 - day) };
}

const zoneTime = (now: number, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(now);

function Postcard({ place, glance, now, onSelect }: {
  place: FeaturedPlace;
  glance?: Glance;
  now: number;
  onSelect: (place: Place) => void;
}) {
  const unit = useWeather((s) => s.unit);
  return (
    <button
      type="button"
      onClick={() => onSelect(place)}
      className="group relative isolate block aspect-[4/5] w-full overflow-hidden rounded-[22px] bg-inset text-left text-white"
    >
      <img
        src={`/cities/${place.photo}.webp`}
        alt=""
        loading="lazy"
        width={560}
        height={700}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
      />
      <span className="absolute inset-0 mix-blend-multiply" style={lightOn(place, now)} />
      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 via-45% to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 md:p-5">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-tight md:text-xl">{place.name}</span>
          <span className="text-[15px]">
            {glance ? formatTime(now, glance.offset) : zoneTime(now, place.timezone)}
          </span>
        </span>
        {glance && (
          <span className="flex flex-col items-end gap-1">
            <WeatherIcon code={glance.code} isDay={glance.isDay} title={condition(glance.code).label} className="h-7 w-7 [--cloud:#fff] [--rain:#9CCBFF] [--sun:#FFC24B]" />
            <span className="text-2xl font-semibold leading-none">{formatTemp(glance.temp, unit)}</span>
          </span>
        )}
      </span>
    </button>
  );
}

export default function World({ now }: { now: number }) {
  const { unit, place: current, select } = useWeather();
  const [glances, setGlances] = useState<Glance[]>([]);
  const [near, setNear] = useState(false);
  const section = useRef<HTMLElement>(null);

  // The coastline data and city temperatures only load once the section is close to view.
  useEffect(() => {
    if (!section.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: '600px' },
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (near) loadGlances(FEATURED).then(setGlances).catch(console.error);
  }, [near]);

  const go = (place: Place) => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    void select(place);
  };

  return (
    <section ref={section} id="world" aria-labelledby="world-title" className="wrap scroll-mt-6 pt-20 md:pt-28">
      <h2 id="world-title" className="heading">Where it’s day right now</h2>
      <p className="mt-3 max-w-[52ch] text-lg text-soft">
        The shaded part of the map is in darkness. Pick any point to see the sky from there.
      </p>
      <div className="mt-8 min-h-[310px] rounded-[28px] bg-surface">
        {near && (
          <Suspense fallback={null}>
            <WorldMap glances={glances} now={now} unit={unit} current={current} onSelect={go} />
          </Suspense>
        )}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {FEATURED.map((place) => (
          <li key={place.id}>
            <Postcard place={place} glance={glances.find((g) => g.place.id === place.id)} now={now} onSelect={go} />
          </li>
        ))}
      </ul>
    </section>
  );
}
