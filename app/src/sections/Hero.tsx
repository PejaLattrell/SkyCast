import { useEffect, useMemo, useRef, useState } from 'react';
import PlaceSearch from '@/components/PlaceSearch';
import SkyCanvas from '@/components/SkyCanvas';
import { condition } from '@/lib/conditions';
import { momentAt, outlook } from '@/lib/forecast';
import { formatDay, formatTemp, formatTime } from '@/lib/format';
import { DEFAULT_PLACE } from '@/lib/places';
import { skyAt } from '@/lib/sky';
import type { Unit } from '@/lib/types';
import { useWeather } from '@/store';
import DayRibbon from './DayRibbon';

function UnitToggle() {
  const { unit, setUnit } = useWeather();
  return (
    <div role="group" aria-label="Units" className="flex h-11 shrink-0 rounded-full border border-white/25 bg-black/20 p-1 backdrop-blur-md">
      {(['C', 'F'] as Unit[]).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={unit === option}
          aria-label={option === 'C' ? 'Celsius' : 'Fahrenheit'}
          onClick={() => setUnit(option)}
          className={`w-10 rounded-full text-[15px] font-semibold transition-colors ${unit === option ? 'bg-white text-[#10243E]' : 'text-white hover:bg-white/15'}`}
        >
          °{option}
        </button>
      ))}
    </div>
  );
}

function Header() {
  return (
    <header className="relative z-20 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-5 md:flex-nowrap md:px-10 md:pt-7">
      <a href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-8 w-8">
          <path d="M6 20a10 10 0 0 1 20 0Z" fill="#FFC24B" />
          <path d="M2 23.5h28M8 28h16" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
        SkyCast
      </a>
      <nav aria-label="Sections" className="hidden gap-6 text-[15px] font-medium lg:flex">
        <a href="#week" className="underline-offset-4 hover:underline">Week</a>
        <a href="#conditions" className="underline-offset-4 hover:underline">Conditions</a>
        <a href="#world" className="underline-offset-4 hover:underline">World</a>
      </nav>
      <div className="order-last w-full md:order-none md:ml-auto md:max-w-sm">
        <PlaceSearch />
      </div>
      <div className="ml-auto md:ml-0"><UnitToggle /></div>
    </header>
  );
}

export default function Hero({ now }: { now: number }) {
  const { unit, place, weather, status, error, scrubbed, setScrubbed, select, start } = useWeather();
  const ribbon = useRef<HTMLDivElement>(null);
  const [ribbonHeight, setRibbonHeight] = useState(168);

  useEffect(() => {
    if (!ribbon.current) return;
    const observer = new ResizeObserver(([entry]) => setRibbonHeight(entry.contentRect.height));
    observer.observe(ribbon.current);
    return () => observer.disconnect();
  }, []);

  const at = scrubbed ?? now;
  // The sun's position needs no data, so the right sky shows while weather loads.
  const moment = useMemo(
    () => (weather ? momentAt(weather, at, now) : { at, temp: 0, code: 1, cloud: 25, wind: 10 }),
    [weather, at, now],
  );
  const sky = useMemo(() => skyAt(place, moment), [place, moment]);

  return (
    <section aria-label="Current weather" className="relative flex min-h-[100svh] flex-col overflow-hidden text-white">
      <SkyCanvas sky={sky} baseHeight={ribbonHeight} />
      <Header />

      <div className="relative z-10 mt-auto px-5 pb-24 pt-12 md:px-10">
        <h1 className="max-w-[16ch] text-balance text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.02em] [font-stretch:112%]">
          {status === 'unknown' ? 'We can’t find that place' : place.name}
        </h1>
        {weather ? (
          <>
            <p className="mt-2 text-lg font-medium">
              {scrubbed === null
                ? `${formatTime(now, weather.offset)} local time`
                : `${formatDay(at, weather.offset, now)}, ${formatTime(at, weather.offset)}`}
            </p>
            <p className="temperature -ml-[0.04em] mt-1 text-[clamp(8rem,23vw,19rem)]">
              {formatTemp(moment.temp, unit).slice(0, -1)}
              <span className="degree">°</span>
            </p>
            <p className="mt-3 text-2xl font-semibold tracking-tight md:text-[1.75rem]">
              {condition(moment.code).label}
              {scrubbed === null && `, feels like ${formatTemp(weather.current.feelsLike, unit)}`}
            </p>
            <div className="mt-2 min-h-[3.5rem] max-w-[46ch] text-lg leading-snug md:min-h-[2rem] text-pretty md:max-w-[620px]">
              {scrubbed === null ? (
                <p>{outlook(weather, now, unit)}</p>
              ) : (
                <button type="button" onClick={() => setScrubbed(null)} className="font-semibold underline underline-offset-4 hover:no-underline">
                  Back to now
                </button>
              )}
            </div>
          </>
        ) : status === 'error' ? (
          <div role="alert" className="mt-4 max-w-[42ch] text-xl">
            <p>{error}</p>
            <button type="button" onClick={() => void start()} className="mt-5 h-11 rounded-full bg-white px-6 text-base font-semibold text-[#10243E] hover:bg-white/90">
              Try again
            </button>
          </div>
        ) : status === 'unknown' ? (
          <div role="alert" className="mt-4 max-w-[42ch] text-xl">
            <p>The link may have a typo. Search for a city above, or start from Manila.</p>
            <button type="button" onClick={() => void select(DEFAULT_PLACE)} className="mt-5 h-11 rounded-full bg-white px-6 text-base font-semibold text-[#10243E] hover:bg-white/90">
              Show Manila
            </button>
          </div>
        ) : (
          <div role="status" className="animate-pulse">
            <span className="sr-only">Loading the weather for {place.name}</span>
            <div className="mt-4 h-5 w-40 rounded-full bg-white/25" />
            <div className="mt-8 h-[clamp(6rem,17vw,14rem)] w-[clamp(11rem,30vw,25rem)] rounded-[2rem] bg-white/20" />
            <div className="mt-8 h-7 w-72 max-w-full rounded-full bg-white/25" />
          </div>
        )}
      </div>

      <div ref={ribbon} className="relative z-10 h-36 shrink-0 md:h-[168px]">
        {weather && <DayRibbon key={place.id ?? place.name} weather={weather} now={now} />}
      </div>
    </section>
  );
}
