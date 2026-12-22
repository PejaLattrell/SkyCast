import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import WeatherIcon from '@/components/WeatherIcon';
import { sunTimes } from '@/lib/astro';
import { condition, uvLabel } from '@/lib/conditions';
import { formatDate, formatDay, formatHour, formatRain, formatSpeed, formatTemp, formatTime, localDay } from '@/lib/format';
import type { Day, Hour, Weather } from '@/lib/types';
import { useWeather } from '@/store';

/** Colour by actual temperature, so 30° looks the same in every city and week. */
const SCALE: [number, string][] = [
  [-15, '#6C7BE0'], [0, '#4C9FE8'], [10, '#3DB8B0'], [18, '#8CC063'], [25, '#F2BE3C'], [32, '#EF8A3A'], [40, '#DB4F45'],
];

function temperatureGradient(low: number, high: number): string {
  const span = Math.max(1, high - low);
  const stops = SCALE.map(([t, color]) => `${color} ${(((t - low) / span) * 100).toFixed(1)}%`);
  return `linear-gradient(to right in oklab, ${stops.join(', ')})`;
}

function DayDetail({ day, hours, weather }: { day: Day; hours: Hour[]; weather: Weather }) {
  const unit = useWeather((s) => s.unit);
  const { place, offset } = weather;
  const sun = sunTimes(day.noon, place.latitude, place.longitude);
  const facts = [
    sun && `Sunrise ${formatTime(sun.sunrise, offset)}, sunset ${formatTime(sun.sunset, offset)}.`,
    `UV peaks at ${Math.round(day.uvMax)} (${uvLabel(day.uvMax).toLowerCase()}).`,
    `Wind up to ${formatSpeed(day.windMax, unit)}.`,
    day.amount > 0 && `Total ${condition(day.code).glyph === 'snow' ? 'precipitation' : 'rain'} ${formatRain(day.amount, unit)}.`,
  ].filter(Boolean);

  return (
    <div className="px-4 pb-6 pt-2 md:px-6">
      <ol className="grid grid-cols-4 gap-y-5 sm:grid-cols-8">
        {hours.filter((_, i) => i % 3 === 0).map((h) => (
          <li key={h.at} className="flex flex-col items-center gap-1.5">
            <span className="text-sm text-soft">{formatHour(h.at, offset)}</span>
            <WeatherIcon code={h.code} isDay={h.isDay} title={condition(h.code).label} className="h-8 w-8" />
            <span className="text-lg font-semibold">{formatTemp(h.temp, unit)}</span>
            <span className={`text-sm font-medium ${h.chance >= 10 ? 'text-rain' : 'text-soft'}`}>
              <span className="sr-only">Chance of rain </span>{h.chance}%
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-soft">{facts.join(' ')}</p>
    </div>
  );
}

export default function Week({ weather, now }: { weather: Weather; now: number }) {
  const unit = useWeather((s) => s.unit);
  const [open, setOpen] = useState<number | null>(1);
  const { daily, hourly, offset } = weather;

  const low = Math.min(...daily.map((d) => d.low));
  const high = Math.max(...daily.map((d) => d.high));
  const span = Math.max(1, high - low);

  const hoursByDay = useMemo(() => {
    const groups = new Map<number, Hour[]>();
    for (const h of hourly) {
      const key = localDay(h.at, offset);
      groups.set(key, [...(groups.get(key) ?? []), h]);
    }
    return groups;
  }, [hourly, offset]);

  const today = localDay(now, offset);
  const days = daily.filter((d) => localDay(d.noon, offset) >= today);

  return (
    <section id="week" aria-labelledby="week-title" className="wrap scroll-mt-6 pt-20 md:pt-28">
      <h2 id="week-title" className="heading">The week ahead</h2>
      <ul className="mt-8 rounded-[28px] bg-surface p-2">
        {days.map((day, i) => {
          const isOpen = open === i;
          const panel = `day-${i}`;
          return (
            <li key={day.noon} className={`rounded-[20px] transition-colors ${isOpen ? 'bg-inset' : ''}`}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => setOpen(isOpen ? null : i)}
                className="grid w-full grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 rounded-[20px] px-4 py-3.5 text-left hover:bg-inset sm:grid-cols-[9rem_1fr_3.5rem_minmax(8rem,16rem)_1.25rem] sm:gap-x-5 md:px-6"
              >
                <span>
                  <span className="block font-semibold">{formatDay(day.noon, offset, now)}</span>
                  <span className="text-sm text-soft">{formatDate(day.noon, offset)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <WeatherIcon code={day.code} isDay title={condition(day.code).label} className="h-8 w-8" />
                  <span aria-hidden="true" className="hidden text-soft lg:inline">{condition(day.code).label}</span>
                </span>
                <span className={`hidden text-right font-medium sm:block ${day.chance >= 10 ? 'text-rain' : 'text-soft'}`}>
                  <span className="sr-only">Chance of rain </span>{day.chance}%
                </span>
                <span className="grid grid-cols-[2.5rem_2.5rem] items-center gap-2 font-semibold sm:grid-cols-[2.5rem_1fr_2.5rem]">
                  <span className="text-right text-soft"><span className="sr-only">Low </span>{formatTemp(day.low, unit)}</span>
                  <span aria-hidden="true" className="relative hidden h-2 rounded-full bg-line sm:block">
                    <span
                      className="absolute inset-y-0 rounded-full"
                      style={{
                        left: `${((day.low - low) / span) * 100}%`,
                        right: `${((high - day.high) / span) * 100}%`,
                        background: temperatureGradient(day.low, day.high),
                      }}
                    />
                  </span>
                  <span><span className="sr-only">High </span>{formatTemp(day.high, unit)}</span>
                </span>
                <ChevronDown aria-hidden="true" className={`h-5 w-5 text-soft transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              <div id={panel} inert={!isOpen} className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="overflow-hidden">
                  <DayDetail day={day} hours={hoursByDay.get(localDay(day.noon, offset)) ?? []} weather={weather} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
