<script>
  import { onMount } from 'svelte';
  import { outfit } from '../lib/weather.js';
  import { tomorrowForecast } from '../lib/forecast.js';
  import TomorrowForecast from './TomorrowForecast.svelte';
  let forecastDay = $state('today');
  let city = $state(null), data = $state(null), query = $state(''), results = $state([]);
  let loading = $state(false), searching = $state(false), error = $state(''), status = $state(''), editing = $state(true), fahrenheit = $state(false), updated = $state('');
  let requestId = 0;
  const displayTemp = (value) => value == null ? '—' : Math.round(fahrenheit ? value * 9 / 5 + 32 : value);
  const unit = $derived(fahrenheit ? '°F' : '°C');
  const c = $derived(data?.current);
  const d = $derived(data?.daily);
  const tomorrow = $derived(tomorrowForecast(data));
  const tomorrowDate = $derived(tomorrow ? new Intl.DateTimeFormat(undefined, {weekday:'short', month:'short', day:'numeric', timeZone:'UTC'}).format(new Date(`${tomorrow.date}T12:00:00Z`)) : 'Tomorrow');
  const advice = $derived(c && d ? outfit({feels: c.apparent_temperature, low: d.temperature_2m_min[0], rain: d.precipitation_probability_max[0], wind: c.wind_speed_10m, uv: d.uv_index_max[0]}) : null);
  const condition = $derived(!c ? '' : c.weather_code === 0 ? 'Clear skies' : c.weather_code < 3 ? 'Partly cloudy' : c.weather_code === 3 ? 'Overcast' : c.weather_code < 50 ? 'Foggy' : c.weather_code < 70 ? 'Rainy' : c.weather_code < 80 ? 'Snowy' : c.weather_code < 85 ? 'Rain showers' : c.weather_code < 90 ? 'Snow showers' : 'Thunderstorms');
  const hourly = $derived(data?.hourly ? data.hourly.time.map((t, i) => ({time:t, temp:data.hourly.temperature_2m[i], code:data.hourly.weather_code[i]})).filter(h => h.time >= data.current.time).slice(0, 6) : []);
  const localDate = $derived(data ? new Intl.DateTimeFormat(undefined, {weekday:'short', month:'short', day:'numeric', timeZone:data.timezone}).format(new Date()) : '');
  onMount(() => {
    try { fahrenheit = localStorage.getItem('ember-unit') === 'f'; const saved = JSON.parse(localStorage.getItem('ember-city') || 'null'); if(saved && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude)) {city = saved; editing = false; loadWeather(saved);} } catch { /* Storage is optional. */ }
  });
  async function getJSON(url) {
    const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('Weather service is unavailable. Please try again.');
    const json = await response.json();
    if (json.error) throw new Error('Weather service could not complete the request.');
    return json;
  }
  async function search(event) {
    event.preventDefault();
    if(query.trim().length < 2) {status = 'Please enter at least two characters.'; return;}
    searching = true; status = ''; results = [];
    try { const json = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=5&language=en&format=json`); results = json.results || []; if(!results.length) status = 'No cities found. Try a nearby city or a different spelling.'; }
    catch { status = 'City search is unavailable. Check your connection and try again.'; }
    finally { searching = false; }
  }
  async function selectCity(place) {
    city = place; editing = false; results = []; status = ''; data = null; forecastDay = 'today';
    try {localStorage.setItem('ember-city', JSON.stringify(place));} catch {}
    await loadWeather(place);
  }
  async function loadWeather(place = city) {
    if(!place) return;
    const id = ++requestId; loading = true; error = '';
    try {
      const json = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,weather_code,wind_speed_10m_max&hourly=temperature_2m,weather_code,apparent_temperature&timezone=auto&forecast_days=2`);
      if(!json.current || !json.daily || !json.hourly) throw new Error('Incomplete weather data');
      if(id === requestId) { data = json; updated = new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',timeZone:json.timezone}).format(new Date()); }
    } catch {if(id === requestId) error = 'We couldn’t load the weather. Check your connection and try again.';}
    finally {if(id === requestId) loading = false;}
  }
  function toggleUnit(value) {fahrenheit = value; try {localStorage.setItem('ember-unit', value ? 'f' : 'c');} catch {}}
</script>

<section class="weather-card min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface" id="weather-app" aria-label="Weather and clothing app">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-[26px] py-[22px] wide:px-8 wide:py-6 compact:p-5 mobile:p-[18px]"><div class="app-label flex items-center gap-3"><span class="app-icon" aria-hidden="true">☀</span><div><h2>Weather & wear</h2><span>A smarter start to your day</span></div></div><span class="app-badge">DAILY ESSENTIAL</span></header>
  <div class="weather-body px-[26px] pt-[27px] pb-0 wide:px-8 wide:pt-[30px] compact:px-5 compact:pt-[22px] mobile:px-[18px]">
    {#if editing}
      <div class="location-setup"><div class="eyebrow">MAKE IT LOCAL</div><h3>What’s it like outside?</h3><p>Choose your city for today’s forecast and an outfit that makes sense.</p>
        <form onsubmit={search} class="city-form"><label for="city-search">Search for a city</label><div class="search-row flex gap-[9px] compact:flex-wrap tablet:flex-nowrap mobile:flex-wrap"><input id="city-search" bind:value={query} placeholder="e.g. Berlin, London, New York" autocomplete="off" required minlength="2"/><button class="primary-button" disabled={searching} type="submit">{searching ? 'Searching…' : 'Find city'}<span aria-hidden="true">↗</span></button></div></form>
        <div role="status" class="search-status mt-3 text-[12px] leading-[1.7] text-[#edb08b]">{status}</div>
        {#if results.length}<ul class="city-results">{#each results as place}<li><button onclick={() => selectCity(place)}><span>{place.name}<small>{[place.admin1, place.country].filter(Boolean).join(', ')}</small></span><span aria-hidden="true">↗</span></button></li>{/each}</ul>{/if}
        {#if city}<button class="text-button" onclick={() => editing = false}>Back to {city.name}</button>{/if}
        <div class="privacy-note mt-[29px] text-[10px] leading-[1.7] text-[#92959d] mobile:mt-[22px]">No location tracking. Your city stays in this browser.</div>
      </div>
    {:else}
      <div class="location-row flex items-start justify-between gap-2.5"><div><h3>{city.name}<button class="text-button" onclick={() => {editing = true; status = '';}}>Change city ↗</button></h3><p>{city.country || 'Selected location'} <span>·</span> {forecastDay === 'tomorrow' ? tomorrowDate : localDate || 'Today'}</p></div><div class="unit-toggle" aria-label="Temperature units"><button aria-label="Use Celsius" aria-pressed={!fahrenheit} class:selected={!fahrenheit} onclick={() => toggleUnit(false)}>°C</button><button aria-label="Use Fahrenheit" aria-pressed={fahrenheit} class:selected={fahrenheit} onclick={() => toggleUnit(true)}>°F</button></div></div>
      {#if loading}<div class="loading-state flex min-h-24 items-center justify-center gap-3 text-[13px] text-muted" role="status"><span class="loader"></span>Checking the skies…</div>{/if}
      {#if error}<div class="error-state px-0 py-[45px] text-[13px] leading-[1.8] text-[#f2b18b]" role="alert"><p>{error}</p><button class="primary-button" onclick={() => loadWeather()}>Try again</button></div>{/if}
      {#if data && !loading && !error}
        <div role="group" aria-label="Forecast day" class="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-solid border-line bg-canvas p-1">
          <button type="button" aria-pressed={forecastDay === 'today'} onclick={() => forecastDay = 'today'} class={forecastDay === 'today' ? 'min-h-11 rounded-md border-0 bg-[#33261e] px-4 text-[12px] font-medium text-[#ffab7b]' : 'min-h-11 rounded-md border-0 bg-transparent px-4 text-[12px] font-medium text-muted hover:text-ink'}>Today</button>
          <button type="button" aria-pressed={forecastDay === 'tomorrow'} onclick={() => forecastDay = 'tomorrow'} class={forecastDay === 'tomorrow' ? 'min-h-11 rounded-md border-0 bg-[#33261e] px-4 text-[12px] font-medium text-[#ffab7b]' : 'min-h-11 rounded-md border-0 bg-transparent px-4 text-[12px] font-medium text-muted hover:text-ink'}>Tomorrow</button>
        </div>
        {#if forecastDay === 'today'}
        <div class="weather-main flex items-center justify-between pt-[23px] pr-2.5 pb-[27px] pl-0 mobile:px-0 mobile:pt-5 mobile:pb-[25px]"><div><div class="temperature" data-testid="temperature">{displayTemp(c.temperature_2m)}<span>{unit}</span></div><div class="condition">{condition}<span>Feels like {displayTemp(c.apparent_temperature)}°</span></div></div><div class="weather-symbol" aria-hidden="true">{c.weather_code === 0 ? '☀' : c.weather_code < 4 ? '☁' : c.weather_code < 70 ? '☂' : c.weather_code < 80 ? '❄' : '☂'}</div></div>
        <div class="weather-metrics grid grid-cols-4 border-y border-line py-[18px]"><div><span>HIGH / LOW</span><strong>{displayTemp(d.temperature_2m_max[0])}° <span>/</span> {displayTemp(d.temperature_2m_min[0])}°</strong></div><div><span>RAIN CHANCE</span><strong>{d.precipitation_probability_max[0] ?? '—'}<small>%</small></strong></div><div><span>WIND</span><strong>{Math.round(c.wind_speed_10m)}<small>km/h</small></strong></div><div><span>UV INDEX</span><strong>{d.uv_index_max[0] ?? '—'}<small>of 11+</small></strong></div></div>
        <details class="mt-3">
        <summary class="cursor-pointer rounded text-[12px] leading-10 text-accent focus-visible:outline-2 focus-visible:outline-accent">Hourly forecast &amp; what to wear</summary>
        <div class="hourly-heading"><span>THE NEXT FEW HOURS</span><span>Local time</span></div><div class="hourly-strip grid grid-cols-6 pt-[15px] pb-[23px]">{#each hourly as hour}<div><time>{hour.time.slice(11,16)}</time><span aria-hidden="true">{hour.code === 0 ? '☀' : hour.code < 4 ? '☁' : hour.code < 70 ? '☂' : '❄'}</span><strong>{displayTemp(hour.temp)}°</strong></div>{/each}</div>
        <section class="outfit-panel rounded-[9px] border border-[#4a3729] bg-outfit px-[21px] py-5 mobile:p-[18px]" aria-labelledby="outfit-heading"><div class="outfit-top flex items-center justify-between"><span class="eyebrow">YOUR OUT-THE-DOOR EDIT</span><span aria-hidden="true">↗</span></div><h3 id="outfit-heading">What to wear</h3><p class="outfit-summary">{advice.title}.</p><ul class="outfit-list m-0 grid list-none grid-cols-2 gap-x-5 gap-y-3 p-0 compact:grid-cols-1 tablet:grid-cols-2 mobile:grid-cols-1">{#each advice.items as item}<li><span aria-hidden="true">✓</span>{item}</li>{/each}</ul><p class="advice-note">Based on feels-like temperature, rain, wind and UV. Adjust for your comfort and plans.</p></section>
        </details>
        {:else}
          <TomorrowForecast forecast={tomorrow} {displayTemp} {unit} dateLabel={tomorrowDate} />
        {/if}
        <div class="weather-updated flex items-center justify-between gap-2.5 pt-[11px] pb-[13px] text-[9px] text-[#999ca3] mobile:text-[8px]"><span><span class="live-dot"></span>Updated {updated} · {data.timezone.replaceAll('_', ' ')}</span><button class="text-button" onclick={() => loadWeather()} aria-label="Refresh weather">↻ Refresh</button></div>
      {/if}
    {/if}
  </div>
  <footer class="card-footer flex items-center justify-between gap-2.5 border-t border-line px-[26px] py-4 text-[9px] text-[#8e9299] mobile:px-[18px] mobile:py-[15px] mobile:text-[8px]"><span>Forecasts, not guesswork.</span><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo ↗</a></footer>
</section>
