const link = 'font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-current';

export default function Footer() {
  return (
    <footer className="wrap pb-12 pt-20 text-soft md:pt-28">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <p className="max-w-[62ch]">
          Forecasts and air quality come from <a className={link} href="https://open-meteo.com">Open-Meteo</a>.
          The sky, sun and moon are calculated for each place and drawn live in your browser.
        </p>
        <a className={link} href="https://github.com/PejaLattrell/SkyCast">Source code on GitHub</a>
      </div>
    </footer>
  );
}
