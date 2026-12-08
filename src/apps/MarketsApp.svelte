<script>
  // The provider stacks the numbers in a narrow iframe. Scale its two-column
  // layout to the available card width instead, without clipping the frame.
  const minimumFrameWidth = 500;
  const frameHeight = 224; // Leave room for TradingView branding below the quotes.
  let availableWidth = $state(0);
  const frameWidth = $derived(Math.max(minimumFrameWidth, availableWidth));
  const scale = $derived((availableWidth || minimumFrameWidth) / frameWidth);

  // Use only the provider's cross-origin frame, not its script in the dashboard.
  const widgetUrl = new URL('https://www.tradingview-widget.com/embed-widget/market-overview/?locale=en');
  widgetUrl.hash = encodeURIComponent(JSON.stringify({
    width: '100%', height: '100%', colorTheme: 'dark', isTransparent: true,
    showSymbolLogo: false, showChart: false, hideAbsoluteChange: true, onlyDescription: true,
    tabs: [{ title: 'Watchlist', symbols: [
      { s: 'AMEX:SPY', d: 'SPY' },
      { s: 'BITSTAMP:BTCUSD', d: 'BTCUSD' },
      { s: 'INDEX:DEU40', d: 'DAX' },
    ] }],
  }));
</script>

<section id="markets-app" aria-label="Markets app" class="min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-5 py-4 mobile:px-[18px]">
    <div class="app-label flex items-center gap-3">
      <svg class="size-6 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 3v18h18M6 15l4-5 4 2 6-7"/></svg>
      <div><h2>Markets</h2><span>S&amp;P 500 ETF · Bitcoin / USD · DAX 40</span></div>
    </div>
  </header>
  <div class="relative overflow-hidden" style:height={`${frameHeight * scale}px`}>
    <!-- Observe width without re-observing changes to the resulting frame height. -->
    <div bind:clientWidth={availableWidth} class="pointer-events-none absolute inset-x-0 top-0 h-0" aria-hidden="true"></div>
    <iframe class="block origin-top-left border-0" style:width={`${frameWidth}px`} style:height={`${frameHeight}px`} style:transform={`scale(${scale})`} src={widgetUrl.href} title="Current value and percentage change for SPY, Bitcoin and DAX" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe>
  </div>
  <footer class="card-footer flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-5 py-3 text-[10px] text-muted mobile:px-[18px]">
    <span>Quotes may be delayed.</span>
    <a href="https://www.tradingview.com/markets/" target="_blank" rel="noopener noreferrer">TradingView <span aria-hidden="true">↗</span></a>
  </footer>
</section>
