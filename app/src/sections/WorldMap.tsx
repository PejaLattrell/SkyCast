import { useEffect, useRef } from 'react';
import { RADIANS, subsolarPoint, sunPosition } from '@/lib/astro';
import { condition } from '@/lib/conditions';
import { formatTemp } from '@/lib/format';
import { describePoint, FEATURED, samePlace } from '@/lib/places';
import { skySwatch, smoothstep } from '@/lib/sky';
import type { Glance, Place, Unit } from '@/lib/types';
import { LAND } from './land';

/* Equirectangular: one unit per degree, cropped to where people live. */
const NORTH = 80;
const SOUTH = -56;
const HEIGHT = NORTH - SOUTH;
const SHADOW_SCALE = 2;

const left = (longitude: number) => `${((longitude + 180) / 360) * 100}%`;
const top = (latitude: number) => `${((NORTH - latitude) / HEIGHT) * 100}%`;

/** Shades each pixel by how far the sun is below the horizon there, so twilight is soft. */
function paintNight(canvas: HTMLCanvasElement, at: number) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const sun = subsolarPoint(at);
  const sinDec = Math.sin(sun.latitude * RADIANS);
  const cosDec = Math.cos(sun.latitude * RADIANS);
  const cosHour = Array.from({ length: width }, (_, x) =>
    Math.cos((x / SHADOW_SCALE - 180 - sun.longitude) * RADIANS));
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const latitude = (NORTH - y / SHADOW_SCALE) * RADIANS;
    const a = Math.sin(latitude) * sinDec;
    const b = Math.cos(latitude) * cosDec;
    for (let x = 0; x < width; x++) {
      const altitude = Math.asin(a + b * cosHour[x]) / RADIANS;
      const i = (y * width + x) * 4;
      image.data[i] = 9;
      image.data[i + 1] = 25;
      image.data[i + 2] = 68;
      image.data[i + 3] = 204 * (1 - smoothstep(-16, 3, altitude));
    }
  }
  context.putImageData(image, 0, 0);
}

interface WorldMapProps {
  glances: Glance[];
  now: number;
  unit: Unit;
  current: Place;
  onSelect: (place: Place) => void;
}

export default function WorldMap({ glances, now, unit, current, onSelect }: WorldMapProps) {
  const shadow = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shadow.current) paintNight(shadow.current, now);
  }, [now]);

  // On small screens the map is wider than the view: bring the current place into it.
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = ((current.longitude + 180) / 360) * box.scrollWidth - box.clientWidth / 2;
  }, [current]);

  const pick = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const longitude = Number((((e.clientX - box.left) / box.width) * 360 - 180).toFixed(1));
    const latitude = Number((NORTH - ((e.clientY - box.top) / box.height) * HEIGHT).toFixed(1));
    onSelect({ name: describePoint(latitude, longitude), latitude, longitude });
  };

  return (
    <div ref={scroller} className="overflow-x-auto rounded-[28px]">
      <div onClick={pick} className="relative w-full min-w-[820px] cursor-crosshair overflow-hidden bg-[#9CC5E4]" style={{ aspectRatio: `360 / ${HEIGHT}` }}>
        <svg viewBox={`0 ${90 - NORTH} 360 ${HEIGHT}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d={LAND} fill="#F3F7F4" />
        </svg>
        <canvas ref={shadow} width={360 * SHADOW_SCALE} height={HEIGHT * SHADOW_SCALE} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        {!FEATURED.some((place) => samePlace(place, current)) && (
          <span aria-hidden="true" className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#1B69CC] shadow-md" style={{ left: left(current.longitude), top: top(current.latitude) }} />
        )}
        {glances.map(({ place, temp, code, cloud }) => {
          const { altitude } = sunPosition(now, place.latitude, place.longitude);
          const label = `${place.name}, ${formatTemp(temp, unit)}, ${condition(code).label}`;
          // London and Paris are close enough to overlap, so London hangs to the left.
          const side = place.name === 'London' ? '-translate-x-full -ml-2' : 'ml-2';
          return (
            <div key={place.id} className="absolute" style={{ left: left(place.longitude), top: top(place.latitude) }}>
              <span aria-hidden="true" className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#10243E]" />
              <button
                type="button"
                aria-label={label}
                title={label}
                onClick={(e) => { e.stopPropagation(); onSelect(place); }}
                className={`absolute -translate-y-1/2 rounded-full border-2 border-white px-2.5 py-1 text-[15px] font-bold leading-tight text-white transition-transform hover:scale-110 ${side}`}
                style={{ background: skySwatch(altitude, code, cloud) }}
              >
                {formatTemp(temp, unit)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
