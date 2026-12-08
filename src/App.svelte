<script>
  import { onMount } from 'svelte';
  import WeatherApp from './apps/WeatherApp.svelte';
  import AiNewsApp from './apps/AiNewsApp.svelte';
  import TodosApp from './apps/TodosApp.svelte';
  import FileBrowserApp from './apps/FileBrowserApp.svelte';
  import MarketsApp from './apps/MarketsApp.svelte';
  let date = $state('');
  onMount(() => { date = new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric'}).format(new Date()); });
</script>

<svelte:head><title>Ember · Your daily dashboard</title></svelte:head>
<div class="shell flex min-h-screen mobile:block">
  <aside class="sidebar fixed inset-y-0 left-0 flex w-[242px] shrink-0 flex-col border-r border-line bg-sidebar px-[22px] py-9 compact:w-[205px] compact:px-[15px] mobile:static mobile:h-auto mobile:w-full mobile:flex-row mobile:items-center mobile:gap-[15px] mobile:border-r-0 mobile:border-b mobile:px-5 mobile:py-4" aria-label="Dashboard navigation">
    <a class="brand flex items-center gap-3 px-2.5 pt-0 pb-[49px] font-display text-[30px] font-semibold tracking-[-1.5px] mobile:mr-auto mobile:gap-[9px] mobile:p-0 mobile:text-[25px]" href="#overview" aria-label="Ember home"><span class="brand-mark flex size-9 items-center justify-center rounded-[10px] bg-accent pr-1 text-[31px] leading-none tracking-[-4px] text-[#171410] mobile:size-[31px] mobile:text-[28px]">e<span>·</span></span><span>ember<span class="brand-dot">.</span></span></a>
    <div class="workspace-label mx-3 mb-4 text-[10px] tracking-[1.6px] text-[#8f9197] mobile:hidden">PERSONAL WORKSPACE</div>
    <a class="nav-link active" href="#overview"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>Overview<span class="nav-count ml-auto rounded bg-[#3a2a21] px-1.5 py-0.5 text-[10px] mobile:hidden">05</span></a>
    <a class="nav-link" href="#todos-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 6 2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M3 20l2 2 3-4M11 20h10"/></svg>To-Dos</a>
    <a class="nav-link" href="#markets-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 3v18h18M6 15l4-5 4 2 6-7"/></svg>Markets</a>
    <a class="nav-link" href="#ai-news-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h4m3 0h3M7 16h4m3 0h3"/></svg>AI Briefing</a>
    <a class="nav-link" href="#weather-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>Weather & wear</a>
    <a class="nav-link" href="#files-app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/></svg>File Browser</a>
    <div class="sidebar-bottom mt-auto flex gap-2.5 border-t border-line px-2 pt-[18px] pb-0 text-[11px] text-[#cbcbcf] mobile:hidden"><span class="tiny-square"></span><div>Your space. Your pace.<small>A little less switching tabs.</small></div></div>
  </aside>
  <div class="main-wrap ml-[242px] w-[calc(100%-242px)] compact:ml-[205px] compact:w-[calc(100%-205px)] mobile:ml-0 mobile:w-full">
    <header class="topbar flex h-[78px] items-center justify-between border-b border-line px-[44px] text-[12px] compact:px-7 mobile:h-[51px] mobile:px-5 mobile:text-[10px]"><span><span class="muted">Workspace</span><span class="slash">/</span>Overview</span><span class="local-badge"><span></span>Personal dashboard</span></header>
    <main id="overview" class="mx-auto max-w-[1450px] px-[44px] pt-[43px] pb-6 wide:pt-[52px] compact:px-7 compact:pt-8 mobile:px-[18px] mobile:pt-[30px] mobile:pb-[22px]">
      <div class="page-heading mb-[44px] flex items-center justify-between gap-5 mobile:mb-[31px]"><div><div class="eyebrow">A LITTLE CLARITY FOR YOUR EVERYDAY</div><h1>Your day, at a glance.</h1><p>The things you need. All in one place.</p></div><div class="date-stamp text-right text-[12px] whitespace-nowrap text-[#c3c4c6] compact:hidden"><span>TODAY</span>{date}</div></div>
      <div class="section-heading mb-[19px] flex items-center justify-between"><h2>Your apps <span>05</span></h2><span class="section-note">Small apps. Useful things.</span></div>
      <div class="app-grid grid grid-cols-[minmax(0,1fr)_360px] items-start gap-[22px] wide:grid-cols-[minmax(0,1fr)_400px] wide:gap-7 compact:grid-cols-1 compact:gap-[17px] tablet:grid-cols-1">
        <TodosApp />
        <MarketsApp />
        <AiNewsApp />
        <WeatherApp />
        <FileBrowserApp />
      </div>
      <footer class="page-footer mt-[30px] flex justify-between gap-4 text-[9px] text-[#7c8087] mobile:text-[8px]"><span><span class="brand-dot">●</span> A calmer corner of the internet.</span><span>EMBER / PERSONAL OS</span></footer>
    </main>
  </div>
</div>
