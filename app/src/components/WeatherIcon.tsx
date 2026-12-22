import { condition, type Glyph } from '@/lib/conditions';

const CLOUD = 'M7.2 18.5a4.2 4.2 0 0 1-.5-8.37 5.6 5.6 0 0 1 10.75-1.2A4.85 4.85 0 0 1 16.9 18.5Z';

function Sun({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g className="text-sun" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${cx} ${cy - r - 2.2}v-1.6`} transform={`rotate(${i * 45} ${cx} ${cy})`} />
      ))}
    </g>
  );
}

const Moon = ({ transform }: { transform?: string }) => (
  <path className="text-sun" fill="currentColor" transform={transform} d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2Z" />
);

const Cloud = ({ lifted = false }: { lifted?: boolean }) => (
  <path d={CLOUD} fill="currentColor" transform={lifted ? 'translate(0 -3.6)' : undefined} />
);

const Drops = ({ d }: { d: string }) => (
  <path className="text-rain" d={d} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
);

function Art({ glyph, isDay }: { glyph: Glyph; isDay: boolean }) {
  switch (glyph) {
    case 'clear':
      return isDay ? <Sun cx={12} cy={12} r={4.6} /> : <Moon />;
    case 'partly':
      return (
        <>
          {isDay ? <Sun cx={16} cy={8} r={3.4} /> : <Moon transform="translate(9.5 0) scale(.62)" />}
          <path d={CLOUD} fill="currentColor" transform="translate(-1.5 5.2) scale(.86)" />
        </>
      );
    case 'cloud':
      return <Cloud />;
    case 'fog':
      return (
        <>
          <Cloud lifted />
          <path d="M5 18h14M7.5 21.2h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'drizzle':
      return <><Cloud lifted /><Drops d="M9 18v1.6M15 18v1.6M12 20.4V22" /></>;
    case 'rain':
      return <><Cloud lifted /><Drops d="m8.4 17.8-1.2 4M12.6 17.8l-1.2 4M16.8 17.8l-1.2 4" /></>;
    case 'sleet':
      return <><Cloud lifted /><Drops d="m8.4 17.8-1.2 4M16.8 17.8l-1.2 4M12 19.8v.01" /></>;
    case 'snow':
      return <><Cloud lifted /><Drops d="M8 18.4v.01M12 18.4v.01M16 18.4v.01M10 21.6v.01M14 21.6v.01" /></>;
    case 'thunder':
      return (
        <>
          <Cloud lifted />
          <path className="text-sun" fill="currentColor" d="m13.2 13.4-4 5.2h2.7l-1 4.4 4.4-5.8h-2.8Z" />
        </>
      );
  }
}

interface WeatherIconProps {
  code: number;
  isDay: boolean;
  /** Leave out when the condition is already written next to the icon. */
  title?: string;
  className?: string;
}

export default function WeatherIcon({ code, isDay, title, className = 'h-6 w-6' }: WeatherIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 text-cloud ${className}`}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Art glyph={condition(code).glyph} isDay={isDay} />
    </svg>
  );
}
