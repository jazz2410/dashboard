<script>
  import { onMount } from 'svelte';
  import WeatherApp from './apps/WeatherApp.svelte';
  let date = $state('');
  onMount(() => { date = new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric'}).format(new Date()); });
</script>

<svelte:head><title>Ember · Your daily dashboard</title></svelte:head>
<div class="shell">
  <aside class="sidebar" aria-label="Dashboard navigation">
    <a class="brand" href="#overview" aria-label="Ember home"><span class="brand-mark">e<span>·</span></span><span>ember<span class="brand-dot">.</span></span></a>
    <div class="workspace-label">PERSONAL WORKSPACE</div>
    <a class="nav-link active" href="#overview"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>Overview<span class="nav-count">01</span></a>
    <a class="nav-link" href="#weather-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>Weather & wear</a>
    <div class="sidebar-bottom"><span class="tiny-square"></span><div>Your space. Your pace.<small>A little less switching tabs.</small></div></div>
  </aside>
  <div class="main-wrap">
    <header class="topbar"><span><span class="muted">Workspace</span><span class="slash">/</span>Overview</span><span class="local-badge"><span></span>Personal dashboard</span></header>
    <main id="overview">
      <div class="page-heading"><div><div class="eyebrow">A LITTLE CLARITY FOR YOUR EVERYDAY</div><h1>Your day, at a glance.</h1><p>The things you need. All in one place.</p></div><div class="date-stamp"><span>TODAY</span>{date}</div></div>
      <div class="section-heading"><h2>Your apps <span>01</span></h2><span class="section-note">Small apps. Useful things.</span></div>
      <div class="app-grid">
        <WeatherApp />
        <aside class="next-app"><div class="slot-number">02 / OPEN SLOT</div><div class="plus-frame" aria-hidden="true">+</div><h2>Room for your next idea.</h2><p>A focus timer, quick notes, your daily habits. This space is ready when you are.</p><span class="future-label">MORE APPS CAN LIVE HERE</span><div class="slot-bottom">Built around your day.<span>↗</span></div></aside>
      </div>
      <footer class="page-footer"><span><span class="brand-dot">●</span> A calmer corner of the internet.</span><span>EMBER / PERSONAL OS</span></footer>
    </main>
  </div>
</div>
