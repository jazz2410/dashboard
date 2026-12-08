<script>
  import { tick } from 'svelte';

  const storageKey = 'ember-market-tickers';
  const maxAdded = 8;
  const defaults = [
    { s: 'AMEX:SPY', d: 'SPY' },
    { s: 'BITSTAMP:BTCUSD', d: 'BTCUSD' },
    { s: 'INDEX:DEU40', d: 'DAX' },
  ];
  const valid = value => typeof value === 'string' && /^[A-Z0-9_]{1,20}:[A-Z0-9][A-Z0-9._!-]{0,23}$/.test(value);
  function readTickers() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(saved)) return [...new Set(saved.filter(value => valid(value) && !defaults.some(({s}) => s === value)))].slice(0, maxAdded);
    } catch { /* Storage is optional. */ }
    return [];
  }
  let added = $state(readTickers());
  let editing = $state(false), symbol = $state(''), error = $state(''), notice = $state('');
  let input = $state(), addButton = $state();
  async function toggleEditor() {
    editing = !editing;
    error = '';
    if (editing) { await tick(); input?.focus(); }
  }
  function save(next) {
    added = next;
    try { localStorage.setItem(storageKey, JSON.stringify(next)); return true; }
    catch { return false; }
  }
  async function addTicker(event) {
    event.preventDefault();
    const value = symbol.trim().toUpperCase();
    if (!valid(value)) { error = 'Enter an exchange and symbol, such as NASDAQ:AAPL.'; return; }
    if (added.includes(value) || defaults.some(({s}) => s === value)) { error = 'That ticker is already on your watchlist.'; return; }
    if (added.length >= maxAdded) { error = `Remove a ticker before adding another (limit: ${maxAdded} extras).`; return; }
    const persisted = save([...added, value]);
    notice = `${value} added.${persisted ? '' : ' This browser could not save the change for next time.'}`;
    symbol = error = '';
    editing = false;
    await tick();
    addButton?.focus({preventScroll:true});
  }
  async function removeTicker(value) {
    const persisted = save(added.filter(ticker => ticker !== value));
    error = '';
    notice = `${value} removed.${persisted ? '' : ' This browser could not save the change for next time.'}`;
    await tick();
    input?.focus({preventScroll:true});
  }

  // The provider stacks the numbers in a narrow iframe. Scale its two-column
  // layout to the available card width instead, without clipping the frame.
  const minimumFrameWidth = 500;
  const frameHeight = $derived(224 + added.length * 52);
  let availableWidth = $state(0);
  const frameWidth = $derived(Math.max(minimumFrameWidth, availableWidth));
  const scale = $derived((availableWidth || minimumFrameWidth) / frameWidth);

  // Use only the provider's cross-origin frame, not its script in the dashboard.
  const widgetUrl = $derived.by(() => {
    const url = new URL('https://www.tradingview-widget.com/embed-widget/market-overview/?locale=en');
    url.hash = encodeURIComponent(JSON.stringify({
      width: '100%', height: '100%', colorTheme: 'dark', isTransparent: true,
      showSymbolLogo: false, showChart: false, hideAbsoluteChange: true, onlyDescription: true,
      tabs: [{ title: 'Watchlist', symbols: [...defaults, ...added.map(s => ({s, d:s.split(':')[1]}))] }],
    }));
    return url.href;
  });
</script>

<section id="markets-app" aria-label="Markets app" class="min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-5 py-4 mobile:px-[18px]">
    <div class="app-label flex items-center gap-3">
      <svg class="size-6 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 3v18h18M6 15l4-5 4 2 6-7"/></svg>
      <div><h2>Markets</h2><span>S&amp;P 500 ETF · Bitcoin / USD · DAX 40</span></div>
    </div>
    <button bind:this={addButton} type="button" class="text-button shrink-0" aria-expanded={editing} onclick={toggleEditor}>{editing ? 'Close ticker editor' : 'Add ticker'}</button>
  </header>
  {#if editing}
    <div class="border-b border-line px-5 py-3 mobile:px-[18px]">
      <form onsubmit={addTicker}>
        <label for="market-symbol" class="block text-xs">Ticker symbol</label>
        <p id="market-symbol-help" class="my-2 text-[11px] text-muted">Use TradingView’s exchange and symbol, e.g. NASDAQ:AAPL.</p>
        <div class="flex flex-wrap gap-2">
          <input bind:this={input} bind:value={symbol} id="market-symbol" aria-describedby="market-symbol-help" aria-invalid={Boolean(error)} maxlength="48" spellcheck="false" autocomplete="off" class="min-w-0 flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink"/>
          <button type="submit" class="rounded-md border-0 bg-accent px-3 py-2 text-xs font-semibold text-canvas">Add to watchlist</button>
        </div>
        {#if error}<p role="alert" class="mb-0 mt-2 text-xs text-accent">{error}</p>{/if}
      </form>
      {#if added.length}
        <ul class="mb-0 list-none p-0 text-xs">
          {#each added as ticker (ticker)}
            <li class="flex items-center justify-between gap-2"><span class="break-all">{ticker}</span><button type="button" class="text-button shrink-0" aria-label={`Remove ${ticker}`} onclick={() => removeTicker(ticker)}>Remove</button></li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
  <div role="status" class="sr-only">{notice}</div>
  <div class="relative overflow-hidden" style:height={`${frameHeight * scale}px`}>
    <!-- Observe width without re-observing changes to the resulting frame height. -->
    <div bind:clientWidth={availableWidth} class="pointer-events-none absolute inset-x-0 top-0 h-0" aria-hidden="true"></div>
    {#key widgetUrl}
      <iframe class="block origin-top-left border-0" style:width={`${frameWidth}px`} style:height={`${frameHeight}px`} style:transform={`scale(${scale})`} src={widgetUrl} title="Watchlist current values and percentage changes" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe>
    {/key}
  </div>
  <footer class="card-footer flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-5 py-3 text-[10px] text-muted mobile:px-[18px]">
    <span>Quotes may be delayed.</span>
    <a href="https://www.tradingview.com/markets/" target="_blank" rel="noopener noreferrer">TradingView <span aria-hidden="true">↗</span></a>
  </footer>
</section>
