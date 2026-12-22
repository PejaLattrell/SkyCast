import { useEffect } from 'react';
import { useNow } from '@/components/useNow';
import { sunPosition } from '@/lib/astro';
import { DEFAULT_PLACE } from '@/lib/places';
import Conditions from '@/sections/Conditions';
import Footer from '@/sections/Footer';
import Hero from '@/sections/Hero';
import Week from '@/sections/Week';
import World from '@/sections/World';
import { useWeather } from '@/store';

const REFRESH_MS = 10 * 60_000;

export default function App() {
  const now = useNow();
  const place = useWeather((s) => s.place);
  const weather = useWeather((s) => s.weather);
  // The page turns dark when the sun has set in the city being shown.
  const dark = sunPosition(now, place.latitude, place.longitude).altitude < -3;

  useEffect(() => {
    const { start } = useWeather.getState();
    void start();
    const onPopState = () => {
      if (window.location.search || !window.location.hash) void start();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const refreshIfOld = () => {
      const { weather: shown, refresh } = useWeather.getState();
      if (!document.hidden && shown && Date.now() - shown.fetchedAt > REFRESH_MS) void refresh();
    };
    const timer = setInterval(refreshIfOld, 60_000);
    document.addEventListener('visibilitychange', refreshIfOld);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfOld);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'night' : 'day';
  }, [dark]);

  useEffect(() => {
    document.title = place === DEFAULT_PLACE && !weather ? 'SkyCast' : `${place.name} weather | SkyCast`;
  }, [place, weather]);

  return (
    <>
      <main>
        <Hero now={now} />
        {weather && (
          <>
            <Week key={`week-${place.id ?? place.name}`} weather={weather} now={now} />
            <Conditions weather={weather} now={now} />
          </>
        )}
        <World now={now} />
      </main>
      <Footer />
    </>
  );
}
