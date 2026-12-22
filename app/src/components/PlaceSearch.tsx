import { useEffect, useId, useRef, useState } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import { searchPlaces } from '@/lib/openMeteo';
import { FEATURED } from '@/lib/places';
import type { Place } from '@/lib/types';
import { useWeather } from '@/store';

type Option = { kind: 'locate' } | { kind: 'place'; place: Place };

const LOCATE: Option = { kind: 'locate' };
const SUGGESTED: Option[] = [LOCATE, ...FEATURED.slice(0, 5).map((place): Option => ({ kind: 'place', place }))];

const detail = (place: Place) =>
  [place.region, place.country].filter((part) => part && part !== place.name).join(', ');

export default function PlaceSearch() {
  const select = useWeather((s) => s.select);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<{ query: string; places: Place[]; failed?: boolean } | null>(null);
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const term = query.trim();
  const searching = term.length >= 2;

  useEffect(() => {
    if (!searching) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(term, 6, abort.signal)
        .then((places) => { setFound({ query: term, places }); setActive(0); })
        .catch(() => { if (!abort.signal.aborted) setFound({ query: term, places: [], failed: true }); });
    }, 180);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [term, searching]);

  const options: Option[] = searching
    ? (found?.places ?? []).map((place) => ({ kind: 'place', place }))
    : SUGGESTED;
  const upToDate = searching && found?.query === term;

  let message = notice;
  if (!message && upToDate && found.failed) message = 'Search isn\u2019t responding. Check your connection.';
  else if (!message && upToDate && found.places.length === 0) message = `No places called \u201c${term}\u201d. Check the spelling.`;

  const close = () => {
    setOpen(false);
    setQuery('');
    setFound(null);
    setActive(0);
    input.current?.blur();
  };

  const locate = () => {
    setNotice('Finding your location\u2026');
    if (!('geolocation' in navigator)) {
      setNotice('This browser can\u2019t share your location. Search for your city instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setNotice('');
        close();
        // About 1 km of precision is plenty for weather, and kinder to privacy.
        void select({
          name: 'Your location',
          latitude: Number(coords.latitude.toFixed(2)),
          longitude: Number(coords.longitude.toFixed(2)),
        });
      },
      () => setNotice('Location access is off for this site. Search for your city instead.'),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };

  const choose = (option: Option | undefined) => {
    if (!option) return;
    if (option.kind === 'locate') return locate();
    close();
    void select(option.place);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!searching || upToDate) choose(options[active]);
    } else if (e.key === 'Escape') {
      close();
    }
  };

  return (
    <div className="relative w-full" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-4 z-10 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/80" />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Search for a city"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search for a city"
        value={query}
        onFocus={() => { setNotice(''); setOpen(true); }}
        onChange={(e) => { setQuery(e.target.value); setNotice(''); setActive(0); setOpen(true); }}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-full border border-white/25 bg-black/20 pl-11 pr-4 text-base text-white backdrop-blur-md transition-colors placeholder:text-white/80 hover:bg-black/30 focus:bg-black/40 focus:outline-none focus-visible:border-white"
      />
      {open && (options.length > 0 || message) && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-3xl bg-surface p-2 text-ink shadow-2xl shadow-black/30">
          <ul id={listId} role="listbox" aria-label="Places">
            {options.map((option, i) => (
              <li
                key={option.kind === 'locate' ? 'locate' : option.place.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={() => choose(option)}
                className={`cursor-pointer rounded-2xl px-3 py-2.5 ${i === active ? 'bg-paper' : ''}`}
              >
                {option.kind === 'locate' ? (
                  <span className="flex items-center gap-2.5 font-semibold">
                    <LocateFixed aria-hidden="true" className="h-[18px] w-[18px] text-rain" />
                    Use my location
                  </span>
                ) : (
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="font-semibold">{option.place.name}</span>
                    <span className="truncate text-sm text-soft">{detail(option.place)}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {message && <p role="status" className="px-3 py-2.5 text-sm text-soft">{message}</p>}
        </div>
      )}
    </div>
  );
}
