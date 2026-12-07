# Ember dashboard

A Svelte 5 + Vite dashboard in black, orange and grey. The first independent app card is Weather & wear; the open slot is deliberately a placeholder for future apps, not a nonfunctional button.

## Run inside this container

```sh
cd /opt/data/repos/dashboard
npm ci
npm run build
npm start
```

Preview listens on `0.0.0.0:5173`. From inside this container, open `http://127.0.0.1:5173`. This is a local Vite preview, not a production deployment. It does **not** make the dashboard publicly accessible; the VPS still needs a published port or a reverse proxy route. No host configuration has been changed. Do not expose a development server; serve `dist/` behind HTTPS for production.

Development with hot reload: `npm run dev`.

## Weather app

- Search for a city and explicitly select a match; no guessed location or geolocation permission.
- Fetches real current and daily forecast data from Open-Meteo, plus six upcoming hourly temperatures.
- Shows today's high/low, rain probability, current wind and daily UV index, in the chosen city's time zone.
- Clothing rules use current feels-like temperature, today's rain probability and UV, plus current wind. Rules are general suggestions, not all-day guarantees or severe-weather alerts.
- Celsius/Fahrenheit and city persist only in browser localStorage. No backend database, API keys, login or account required.
- Network timeouts, loading, no results, refresh and retry states included. No fabricated weather fallback.
- Refresh manually to update data; reloading also fetches fresh data.
- City queries and chosen coordinates are sent to Open-Meteo. The app does not track GPS location. Google Fonts loads the optional typefaces; system fallbacks work if blocked.
- Data attribution: Open-Meteo (`https://open-meteo.com/`). Check its licensing and usage terms before commercial deployment.

## Structure

- `src/App.svelte`: dashboard shell and card layout
- `src/apps/WeatherApp.svelte`: self-contained weather app and data loading
- `src/lib/weather.js`: deterministic clothing recommendation rules
- `src/style.css`: Tailwind theme tokens, base styles and reusable component treatments

## Styling with Tailwind CSS

Tailwind CSS v4 is compiled through `@tailwindcss/vite`—no CDN or runtime CSS generation. Dashboard and weather-card layout use utility classes directly in their Svelte templates. Reusable controls use `@apply` in the components layer.

The `@theme` block in `src/style.css` defines the existing palette and fonts, including `bg-surface`, `text-accent`, `border-line`, `font-body` and `font-display`. Named responsive variants (`wide`, `compact`, `tablet`, `mobile`) preserve the original breakpoints. Preflight is intentionally omitted so this migration does not reset the existing appearance or browser defaults.

No new runtime setup is required: `npm ci` installs Tailwind along with the other development dependencies, and both `npm run dev` and `npm run build` compile it automatically.

Add additional Svelte app components inside the `.app-grid` in `App.svelte`.

## Verification

```sh
npm test
npm run build
PLAYWRIGHT_BROWSERS_PATH=/opt/data/cache/playwright npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=/opt/data/cache/playwright npx playwright test
```

Browser tests use the real weather API, so they require an internet connection and service availability. Tests cover city selection, real forecast rendering, clothing advice, unit switching, persistence and mobile city-not-found handling.
