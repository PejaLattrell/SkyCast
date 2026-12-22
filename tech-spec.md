# SkyCast design notes

**Idea.** The sky is the interface. One element is bold (the rendered sky and the ribbon that scrubs it) and everything
below it stays quiet.

**Colour.** The hero has no fixed palette: `lib/sky.ts` derives it from sun altitude, cloud cover and precipitation.
The rest of the page uses two sets of CSS variables in `index.css`, day and night, chosen by whether the sun is up in the
selected city. Temperature colours are absolute, so 30° looks the same in every city.

**Type.** Mona Sans throughout. Headings use a wider cut, the large temperature a narrower, lighter one.

**Time.** Open-Meteo returns city-local times without a zone. They are converted to real instants once, in `toWeather`,
and formatted with the city's offset. Sun and moon positions come from SunCalc using the place and instant.

**Data shape.** `server/etl/transform.py` and `app/src/lib/openMeteo.ts` must produce the same `WeatherPayload`. When the
shape changes, bump `SCHEMA_VERSION` and the `schema` check in `api.ts`; older cached snapshots are then refetched.

**Motion.** Ambient motion is limited to the sky. Everything else moves only in response to a click, drag or key.
