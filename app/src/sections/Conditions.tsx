import { useMemo, type ReactNode } from 'react';
import { DAY, HOUR, moonPhase, nextMoonEvent, sunPosition, sunTimes } from '@/lib/astro';
import { AQI_BANDS, aqiBand, beaufort, compass, uvLabel } from '@/lib/conditions';
import { formatDistance, formatDuration, formatSpeed, formatTemp, formatTime, localDay } from '@/lib/format';
import type { Weather } from '@/lib/types';
import { useWeather } from '@/store';

function Panel({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`flex flex-col rounded-[28px] bg-surface p-6 md:p-7 ${className}`}>
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  );
}

const Big = ({ children }: { children: ReactNode }) => (
  <p className="text-[2rem] font-semibold leading-tight tracking-tight">{children}</p>
);

function SunPath({ weather, now }: { weather: Weather; now: number }) {
  const { place, offset } = weather;
  const { latitude, longitude } = place;
  const midnight = localDay(now, offset) * DAY - offset;

  const { curve, horizon, scale, sun, change } = useMemo(() => {
    const altitudes = Array.from({ length: 97 }, (_, i) => sunPosition(midnight + (i * HOUR) / 4, latitude, longitude).altitude);
    const max = Math.max(...altitudes, 5);
    const min = Math.min(...altitudes, -5);
    const scale = (altitude: number) => 6 + ((max - altitude) / (max - min)) * 88;
    const noon = midnight + DAY / 2;
    const today = sunTimes(noon, latitude, longitude);
    const yesterday = sunTimes(noon - DAY, latitude, longitude);
    return {
      curve: altitudes.map((a, i) => `${i ? 'L' : 'M'}${(i / 96) * 100} ${scale(a)}`).join(''),
      horizon: scale(0),
      scale,
      sun: today,
      change: today && yesterday ? today.sunset - today.sunrise - (yesterday.sunset - yesterday.sunrise) : 0,
    };
  }, [midnight, latitude, longitude]);

  const altitude = sunPosition(now, latitude, longitude).altitude;
  const x = (at: number) => ((at - midnight) / DAY) * 100;
  const seconds = Math.round(Math.abs(change) / 1000);
  const drift = seconds < 5
    ? 'about the same as yesterday'
    : `${seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} seconds`} ${change > 0 ? 'longer' : 'shorter'} than yesterday`;

  return (
    <Panel title="Sun" className="lg:col-span-8">
      <div className="mt-1">
        {sun ? (
          <>
            <Big>{formatDuration(sun.sunset - sun.sunrise)} of daylight</Big>
            <p className="mt-1 text-soft">That is {drift}.</p>
          </>
        ) : (
          <Big>{altitude > 0 ? 'The sun stays up all day' : 'The sun stays down all day'}</Big>
        )}
      </div>
      <div aria-hidden="true" className="relative mt-auto h-48 pt-6">
        <div className="relative h-full">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <clipPath id="day-side"><rect width="100" height={horizon} /></clipPath>
              <clipPath id="night-side"><rect y={horizon} width="100" height={100 - horizon} /></clipPath>
            </defs>
            <path d={`${curve}L100 ${horizon}L0 ${horizon}Z`} clipPath="url(#day-side)" className="fill-sun/20" />
            <path d={curve} clipPath="url(#day-side)" fill="none" className="stroke-sun" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            <path d={curve} clipPath="url(#night-side)" fill="none" className="stroke-cloud" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            <path d={`M0 ${horizon}H100`} className="stroke-line" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <div
            className={`absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-surface ${altitude > -0.8 ? 'bg-sun' : 'bg-cloud'}`}
            style={{ left: `${x(now)}%`, top: `${scale(altitude)}%` }}
          />
        </div>
      </div>
      {sun && (
        <dl className="mt-5 flex justify-between gap-6">
          <div><dt className="text-soft">Sunrise</dt><dd className="text-lg font-semibold">{formatTime(sun.sunrise, offset)}</dd></div>
          <div className="text-right"><dt className="text-soft">Sunset</dt><dd className="text-lg font-semibold">{formatTime(sun.sunset, offset)}</dd></div>
        </dl>
      )}
    </Panel>
  );
}

function MoonDisc({ phase, southern }: { phase: number; southern: boolean }) {
  // Lit half plus or minus an ellipse: the terminator is a circle seen at an angle.
  const waning = phase > 0.5;
  const p = waning ? 1 - phase : phase;
  const width = Math.abs(Math.cos(p * 2 * Math.PI)) * 50;
  const lit = `M50 0A50 50 0 0 1 50 100A${width} 50 0 0 ${p < 0.25 ? 0 : 1} 50 0Z`;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="h-36 w-36">
      <clipPath id="moon-lit"><path d={lit} transform={waning !== southern ? 'matrix(-1 0 0 1 100 0)' : undefined} /></clipPath>
      <circle cx="50" cy="50" r="50" className="fill-line" />
      <g clipPath="url(#moon-lit)">
        <circle cx="50" cy="50" r="50" fill="#F1E9D2" />
        <g fill="#D9CFB4">
          <circle cx="36" cy="30" r="12" /><circle cx="60" cy="27" r="8" /><circle cx="70" cy="42" r="9" />
          <circle cx="27" cy="52" r="10" /><circle cx="42" cy="58" r="6" /><circle cx="56" cy="82" r="4" />
        </g>
      </g>
    </svg>
  );
}

function MoonPanel({ weather, now }: { weather: Weather; now: number }) {
  const { place, offset } = weather;
  const { phase, fraction, name } = moonPhase(now);
  const quarterHour = Math.floor(now / (HOUR / 4)) * (HOUR / 4);
  const next = useMemo(
    () => nextMoonEvent(quarterHour, place.latitude, place.longitude),
    [quarterHour, place.latitude, place.longitude],
  );
  return (
    <Panel title="Moon" className="md:col-span-1 lg:col-span-4">
      <div className="grid flex-1 place-items-center py-6"><MoonDisc phase={phase} southern={place.latitude < 0} /></div>
      <Big>{name}</Big>
      <p className="mt-1 text-soft">
        {Math.round(fraction * 100)}% lit.{next && ` It ${next.kind} at ${formatTime(next.at, offset)}.`}
      </p>
    </Panel>
  );
}

function WindPanel({ weather }: { weather: Weather }) {
  const unit = useWeather((s) => s.unit);
  const { wind, gust, windDeg } = weather.current;
  const { name, effect } = beaufort(wind);
  return (
    <Panel title="Wind" className="lg:col-span-4">
      <div className="grid flex-1 place-items-center py-6">
        <svg viewBox="-60 -60 120 120" aria-hidden="true" className="h-40 w-40">
          {Array.from({ length: 36 }, (_, i) => (
            <path key={i} d={`M0 -57V${i % 9 ? -52 : -47}`} transform={`rotate(${i * 10})`} className={i % 9 ? 'stroke-line' : 'stroke-cloud'} strokeWidth="2" strokeLinecap="round" />
          ))}
          {[['N', 0, -31], ['E', 36, 4], ['S', 0, 40], ['W', -36, 4]].map(([label, x, y]) => (
            <text key={label} x={x} y={y} textAnchor="middle" className="fill-soft text-[12px] font-semibold">{label}</text>
          ))}
          {/* Points the way the air is moving */}
          <g transform={`rotate(${windDeg + 180})`} className="transition-transform duration-700">
            <path d="M0 24V-14" className="stroke-rain" strokeWidth="5" strokeLinecap="round" />
            <path d="M0 -26 9 -9H-9Z" className="fill-rain stroke-rain" strokeWidth="3" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <Big>{formatSpeed(wind, unit)}</Big>
      <p className="mt-1 text-soft">{name} from the {compass(windDeg)}, gusting to {formatSpeed(gust, unit)}. {effect}</p>
    </Panel>
  );
}

function AirPanel({ weather }: { weather: Weather }) {
  const { air } = weather;
  if (!air) {
    return (
      <Panel title="Air quality" className="lg:col-span-4">
        <p className="mt-2 text-soft">There’s no air quality reading for this place right now.</p>
      </Panel>
    );
  }
  const band = aqiBand(air.aqi);
  const index = AQI_BANDS.indexOf(band);
  const floor = index * 20;
  const within = index === AQI_BANDS.length - 1 ? 0.5 : (air.aqi - floor) / 20;
  return (
    <Panel title="Air quality" className="lg:col-span-4">
      <div aria-hidden="true" className="flex flex-1 flex-col justify-center py-10">
        <div className="relative flex gap-1">
          {AQI_BANDS.map((b, i) => (
            <span key={b.label} className="h-3 flex-1 rounded-full" style={{ background: b.color, opacity: i === index ? 1 : 0.35 }} />
          ))}
          <span
            className="absolute top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[6px] border-surface"
            style={{ left: `${((index + within) / AQI_BANDS.length) * 100}%`, background: band.color }}
          />
        </div>
      </div>
      <Big>{band.label}, {air.aqi}</Big>
      <p className="mt-1 text-soft">
        {band.advice}{air.pm25 !== null && ` Fine particles (PM2.5) are at ${Math.round(air.pm25)} µg/m³.`}
      </p>
    </Panel>
  );
}

function Readings({ weather }: { weather: Weather }) {
  const unit = useWeather((s) => s.unit);
  const { humidity, dewPoint, uv, pressure, visibilityKm, cloud } = weather.current;
  const rows = [
    ['Humidity', `${Math.round(humidity)}%`],
    ['Dew point', formatTemp(dewPoint, unit)],
    ['UV index', `${Math.round(uv)}, ${uvLabel(uv).toLowerCase()}`],
    ['Cloud cover', `${Math.round(cloud)}%`],
    ['Visibility', visibilityKm === null ? 'No reading' : formatDistance(visibilityKm, unit)],
    ['Pressure', `${Math.round(pressure)} hPa`],
  ];
  return (
    <Panel title="Readings" className="lg:col-span-4">
      <dl className="mt-3 flex flex-1 flex-col justify-between">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-soft">{label}</dt>
            <dd className="text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export default function Conditions({ weather, now }: { weather: Weather; now: number }) {
  const { name } = weather.place;
  return (
    <section id="conditions" aria-labelledby="conditions-title" className="wrap scroll-mt-6 pt-20 md:pt-28">
      <h2 id="conditions-title" className="heading">
        {weather.place.id === undefined ? 'Conditions right now' : `Right now in ${name}`}
      </h2>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <div className="contents md:[&>*]:col-span-2 lg:[&>*]:col-span-8"><SunPath weather={weather} now={now} /></div>
        <MoonPanel weather={weather} now={now} />
        <WindPanel weather={weather} />
        <AirPanel weather={weather} />
        <Readings weather={weather} />
      </div>
    </section>
  );
}
