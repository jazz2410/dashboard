<script>
  import { onMount } from 'svelte';

  let data = $state(null);
  let loading = $state(true);
  let error = $state('');
  let controller;
  let sequence = 0;
  let disposed = false;
  const issues = $derived(data?.sources?.filter(source => source.status !== 'ok') || []);
  const publicationDate = value => new Intl.DateTimeFormat(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value));
  const checkedTime = $derived(data ? new Intl.DateTimeFormat(undefined, {
    hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
  }).format(new Date(data.checkedAt)) : null);

  onMount(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden && !loading) load(); }, 15 * 60 * 1000);
    return () => { disposed = true; sequence++; controller?.abort(); clearInterval(timer); };
  });

  async function load(refresh = false) {
    const request = ++sequence;
    controller?.abort();
    controller = new AbortController();
    loading = true;
    error = '';
    try {
      const response = await fetch(`/api/ai-news${refresh ? '?refresh=1' : ''}`, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      });
      if (!response.ok) throw new Error('Briefing unavailable');
      const next = await response.json();
      if (!next || !Array.isArray(next.items) || !Array.isArray(next.sources) || !Number.isFinite(Date.parse(next.checkedAt))) throw new Error('Invalid briefing');
      if (!disposed && request === sequence) data = next;
    } catch {
      if (!disposed && request === sequence) error = data?.items.length
        ? 'Couldn’t refresh AI updates. Showing the last loaded briefing.'
        : 'Couldn’t load AI updates. Check your connection and try again.';
    } finally { if (!disposed && request === sequence) loading = false; }
  }
</script>

<section id="ai-news-app" aria-label="AI briefing app" class="min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-[26px] py-[22px] wide:px-8 wide:py-6 compact:p-5 mobile:p-[18px]">
    <div class="app-label flex items-center gap-3">
      <svg class="size-6 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h4m3 0h3M7 16h4m3 0h3"/></svg>
      <div><h2>AI Briefing</h2><span>Recent updates, source-linked.</span></div>
    </div>
    <button type="button" aria-label="Refresh AI briefing" title="Refresh AI briefing" disabled={loading} onclick={() => load(true)} class="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-solid border-line bg-canvas text-[20px] text-muted hover:text-accent">↻</button>
  </header>

  <div class="px-[26px] pt-6 wide:px-8 compact:px-5 mobile:px-[18px]">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2"><span class="eyebrow">RECENT DEVELOPMENTS</span><span class="text-[10px] text-muted">Last 30 days</span></div>
    {#if error}
      <p role="alert" class="rounded-md border border-solid border-[#67422d] bg-[#2b211a] p-3 text-[12px] leading-relaxed text-[#ffc19d]">{error}</p>
    {:else if data?.status === 'unavailable'}
      <p role="alert" class="rounded-md border border-solid border-[#67422d] bg-[#2b211a] p-3 text-[12px] leading-relaxed text-[#ffc19d]">AI feeds are unavailable right now. Use Refresh to try again; retries are limited to once a minute.</p>
    {:else if data?.status === 'stale'}
      <p aria-live="polite" class="text-[11px] leading-relaxed text-[#e0b69c]">Sources are unavailable. Showing cached announcements from the last successful checks.</p>
    {:else if issues.length}
      <p aria-live="polite" class="text-[11px] leading-relaxed text-[#e0b69c]">Some sources are unavailable. This briefing may be incomplete.</p>
    {/if}
    {#if loading && !data}
      <div role="status" class="flex min-h-[260px] items-center justify-center gap-3 text-[12px] text-muted"><span class="loader"></span>Checking official feeds…</div>
    {:else if data?.status === 'empty'}
      <p class="py-8 text-[12px] leading-relaxed text-muted">No recent announcements were found in the tracked feeds.</p>
    {/if}
  </div>

  {#if data?.items.length}
    <div class="max-h-[42rem] overflow-y-auto mobile:max-h-none mobile:overflow-visible">
      {#each data.items as item (item.id)}
        <article data-testid="ai-story" class="min-w-0 border-b border-line px-[26px] py-5 last:border-b-0 wide:px-8 compact:px-5 mobile:px-[18px]">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-[9px]">
            <span class="font-semibold tracking-[0.8px] text-accent">{item.source}</span>
            <time datetime={item.publishedAt} title={new Date(item.publishedAt).toUTCString()} class="text-muted">{publicationDate(item.publishedAt)}</time>
          </div>
          <h3 class="m-0 font-display text-[15px] leading-[1.5] font-medium tracking-[-0.2px] [overflow-wrap:anywhere]"><a href={item.link} target="_blank" rel="noopener noreferrer" title={item.title} class="hover:text-accent">{item.title}</a></h3>
          <p class="mb-0 mt-2.5 line-clamp-3 text-[12px] leading-[1.7] text-[#aaaeb5] [overflow-wrap:anywhere]">{item.summary || 'The publisher did not provide a summary. Open the source for details.'}</p>
        </article>
      {/each}
    </div>
  {/if}

  <footer class="border-t border-line px-[26px] py-4 wide:px-8 compact:px-5 mobile:px-[18px]">
    {#if data}
      <div class="mb-3 flex flex-wrap gap-x-3 gap-y-2 text-[9px]" aria-label="Source availability">
        {#each data.sources as source (source.id)}
          <span class={source.status === 'ok' ? 'text-muted' : 'text-[#e0b69c]'} title={source.fetchedAt ? `Last successful feed check: ${new Date(source.fetchedAt).toUTCString()}` : 'No successful feed check'}>{source.name}{source.status === 'stale' ? ' · cached' : source.status === 'unavailable' ? ' · unavailable' : ''}</span>
        {/each}
      </div>
      <div class="flex flex-wrap justify-between gap-2 text-[9px] text-muted"><span>{data.items.length} source-linked {data.items.length === 1 ? 'update' : 'updates'}</span><time datetime={data.checkedAt}>Checked {checkedTime} UTC</time></div>
    {/if}
    <p class="mb-0 mt-3 text-[9px] leading-[1.7] text-[#858991]">Short publisher descriptions, not AI-generated claims. Auto-checks every 15 minutes while visible; this is not exhaustive AI news coverage. Dates are UTC.</p>
  </footer>
</section>
