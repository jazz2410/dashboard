<script>
  import { outfit } from '../lib/weather.js';

  let { forecast, displayTemp, unit, dateLabel } = $props();
  const advice = $derived(forecast?.feels != null ? outfit({
    feels: forecast.feels, rain: forecast.rain, wind: forecast.wind, uv: forecast.uv,
  }) : null);
</script>

<section aria-label="Tomorrow forecast">
  {#if !forecast}
    <div class="py-10 text-[12px] leading-relaxed text-muted">
      <h3 class="m-0 font-display text-[20px] font-medium text-ink">Tomorrow’s forecast is unavailable.</h3>
      <p class="mb-0 mt-3">Today’s weather is still available. Use Refresh to try loading tomorrow again.</p>
    </div>
  {:else}
    <div class="mt-6 flex flex-wrap items-center justify-between gap-2">
      <span class="eyebrow">TOMORROW’S OUTLOOK</span>
      <time datetime={forecast.date} class="text-[11px] text-muted">{dateLabel}</time>
    </div>
    <div class="weather-main flex items-center justify-between pt-[23px] pr-2.5 pb-[27px] pl-0 mobile:px-0 mobile:pt-5 mobile:pb-[25px]">
      <div>
        <p class="m-0 mb-2 text-[10px] text-muted">Forecast high</p>
        <div class="temperature" data-testid="tomorrow-temperature">{displayTemp(forecast.high)}<span>{unit}</span></div>
        <div class="condition">{forecast.condition}<span>{forecast.feels === null ? 'Midday feels-like unavailable' : `Midday feels like ${displayTemp(forecast.feels)}°`}</span></div>
      </div>
      <div class="weather-symbol" aria-hidden="true">{forecast.icon}</div>
    </div>
    <div class="weather-metrics grid grid-cols-4 border-y border-line py-[18px]">
      <div><span>HIGH / LOW</span><strong>{displayTemp(forecast.high)}° <span>/</span> {displayTemp(forecast.low)}°</strong></div>
      <div><span>RAIN CHANCE</span><strong>{forecast.rain ?? '—'}{#if forecast.rain !== null}<small>%</small>{/if}</strong></div>
      <div><span>MAX WIND</span><strong>{forecast.wind === null ? '—' : Math.round(forecast.wind)}{#if forecast.wind !== null}<small>km/h</small>{/if}</strong></div>
      <div><span>UV INDEX</span><strong>{forecast.uv ?? '—'}{#if forecast.uv !== null}<small>of 11+</small>{/if}</strong></div>
    </div>
    {#if forecast.hours.length}
      <div class="hourly-heading"><span>THROUGH TOMORROW</span><span>Local time</span></div>
      <div class="hourly-strip grid grid-cols-6 pt-[15px] pb-[23px]">
        {#each forecast.hours as hour (hour.time)}
          <div><time>{hour.time}</time><span aria-hidden="true">{hour.icon}</span><strong>{displayTemp(hour.temperature)}°</strong></div>
        {/each}
      </div>
    {/if}
    <section class="outfit-panel mt-4 rounded-[9px] border border-[#4a3729] bg-outfit px-[21px] py-5 mobile:p-[18px]" aria-labelledby="tomorrow-outfit-heading">
      <div class="outfit-top flex items-center justify-between"><span class="eyebrow">A HEAD START ON TOMORROW</span><span aria-hidden="true">↗</span></div>
      <h3 id="tomorrow-outfit-heading">What to wear tomorrow</h3>
      {#if advice}
        <p class="outfit-summary">{advice.title}.</p>
        <ul class="outfit-list m-0 grid list-none grid-cols-2 gap-x-5 gap-y-3 p-0 compact:grid-cols-1 tablet:grid-cols-2 mobile:grid-cols-1">
          {#each advice.items as item}<li><span aria-hidden="true">✓</span>{item}</li>{/each}
        </ul>
        <p class="advice-note">Based on the midday feels-like forecast and available rain, maximum wind and UV forecasts. Mornings and evenings may need different layers; adjust for your plans.</p>
      {:else}
        <p class="mb-0 text-[12px] leading-relaxed text-muted">Clothing advice is unavailable without a midday feels-like forecast. Check the high/low above and plan layers.</p>
      {/if}
    </section>
    <p class="mb-0 mt-3 text-[9px] leading-relaxed text-muted">This is a forecast, not current conditions. It may change before tomorrow.</p>
  {/if}
</section>
