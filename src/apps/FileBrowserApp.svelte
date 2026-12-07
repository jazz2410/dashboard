<script>
  import { onMount } from 'svelte';

  let path = $state('/');
  let entries = $state([]);
  let truncated = $state(false);
  let hidden = $state(false);
  let loading = $state(true);
  let loaded = $state(false);
  let error = $state('');
  let notice = $state('');
  let history = $state(['/']);
  let historyIndex = $state(0);
  let formKind = $state(null);
  let name = $state('');
  let content = $state('');
  let saving = $state(false);
  let saveError = $state('');
  let selected = $state(null);
  let preview = $state(null);
  let previewLoading = $state(false);
  let previewError = $state('');
  let directorySequence = 0;
  let previewSequence = 0;
  let directoryController;
  let previewController;
  let saveController;
  let disposed = false;

  const blocked = $derived(loading || saving);
  const crumbs = $derived(path.split('/').filter(Boolean).map((part, index, parts) => ({
    name: part, path: '/' + parts.slice(0, index + 1).join('/'),
  })));
  const parentPath = $derived(path.slice(0, path.lastIndexOf('/')) || '/');
  const control = 'min-h-11 min-w-11 rounded-md border border-solid border-line bg-canvas px-3 py-2 text-[12px] hover:text-accent focus-visible:outline-2 focus-visible:outline-accent';

  onMount(() => {
    loadDirectory('/');
    return () => {
      disposed = true;
      directorySequence++;
      previewSequence++;
      directoryController?.abort();
      previewController?.abort();
      saveController?.abort();
    };
  });

  async function request(url, options = {}) {
    let response;
    try {
      response = await fetch(url, { ...options, signal: AbortSignal.any([options.signal, AbortSignal.timeout(15000)].filter(Boolean)) });
    } catch (failure) {
      if (options.signal?.aborted) throw failure;
      throw new Error('Couldn’t reach File Browser. Check your connection and try again.');
    }
    let body;
    try { body = await response.json(); } catch { throw new Error('File Browser returned an unreadable response. Please try again.'); }
    if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Couldn’t complete this request. Please try again.');
    return body;
  }

  function clearPreview() {
    previewSequence++;
    previewController?.abort();
    selected = null;
    preview = null;
    previewError = '';
    previewLoading = false;
  }

  async function loadDirectory(target, nextIndex = null) {
    const sequence = ++directorySequence;
    directoryController?.abort();
    directoryController = new AbortController();
    clearPreview();
    loading = true;
    loaded = false;
    error = '';
    entries = [];
    truncated = false;
    try {
      const query = new URLSearchParams({ path: target });
      if (hidden) query.set('hidden', '1');
      const result = await request(`/api/files?${query}`, { signal: directoryController.signal });
      if (disposed || sequence !== directorySequence) return;
      if (nextIndex !== null) historyIndex = nextIndex;
      else if (result.path !== path) {
        history = [...history.slice(0, historyIndex + 1), result.path];
        historyIndex = history.length - 1;
      }
      if (result.path !== path) {
        formKind = null;
        name = '';
        content = '';
        saveError = '';
        notice = '';
      }
      path = result.path;
      entries = result.entries;
      truncated = result.truncated;
      loaded = true;
    } catch (failure) {
      if (!disposed && sequence === directorySequence) error = failure.message;
    } finally {
      if (!disposed && sequence === directorySequence) loading = false;
    }
  }

  function navigate(target, nextIndex = null) {
    if (!blocked) loadDirectory(target, nextIndex);
  }

  async function openPreview(entry) {
    if (blocked || entry.kind !== 'file') return;
    clearPreview();
    selected = entry;
    previewLoading = true;
    const sequence = previewSequence;
    previewController = new AbortController();
    try {
      const result = await request(`/api/files/preview?${new URLSearchParams({ path: entry.path })}`, { signal: previewController.signal });
      if (!disposed && sequence === previewSequence) preview = result;
    } catch (failure) {
      if (!disposed && sequence === previewSequence) previewError = failure.message;
    } finally {
      if (!disposed && sequence === previewSequence) previewLoading = false;
    }
  }

  function showForm(kind) {
    if (blocked || !loaded) return;
    formKind = kind;
    saveError = '';
    notice = '';
  }

  async function create(event) {
    event.preventDefault();
    if (blocked || !loaded || !formKind) return;
    saveError = '';
    notice = '';
    if (!name.trim()) { saveError = 'Please enter a Name.'; return; }
    if (formKind === 'file' && content.length > 2000) { saveError = 'Initial content must be 2000 characters or fewer.'; return; }
    saving = true;
    saveController = new AbortController();
    try {
      await request('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: saveController.signal,
        body: JSON.stringify({ path, name, kind: formKind, ...(formKind === 'file' ? { content } : {}) }),
      });
      if (disposed) return;
      notice = `${formKind === 'file' ? 'File' : 'Folder'} created.`;
      formKind = null;
      name = '';
      content = '';
      await loadDirectory(path);
    } catch (failure) {
      if (!disposed) saveError = failure.message;
    } finally {
      if (!disposed) saving = false;
    }
  }

  const sizeLabel = size => size === null ? 'Size unavailable' : `${size.toLocaleString()} bytes`;
</script>

<section id="files-app" aria-label="File Browser app" class="min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-[26px] py-[22px] wide:px-8 wide:py-6 compact:p-5 mobile:p-[18px]">
    <div class="app-label flex items-center gap-3">
      <svg class="size-6 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 7V5h6l2 2h10v13H3Z"/><path d="M3 10h18"/></svg>
      <div><h2>File Browser</h2><span>A little room for your files.</span></div>
    </div>
    <span class="app-badge">YOUR FILES</span>
  </header>

  <div class="min-w-0 space-y-4 p-[26px] wide:px-8 compact:p-5 mobile:p-[18px]">
    <div role="group" aria-label="File navigation" class="flex flex-wrap gap-2">
      <button type="button" class={control} disabled={blocked || historyIndex === 0} onclick={() => navigate(history[historyIndex - 1], historyIndex - 1)}>Back</button>
      <button type="button" class={control} disabled={blocked || historyIndex >= history.length - 1} onclick={() => navigate(history[historyIndex + 1], historyIndex + 1)}>Forward</button>
      <button type="button" class={control} disabled={blocked || path === '/'} onclick={() => navigate(parentPath)}>Up</button>
      <button type="button" class={control} disabled={blocked} onclick={() => navigate('/')}>Home</button>
      <button type="button" class={control} disabled={blocked} onclick={() => navigate(path)}>Refresh</button>
    </div>

    <nav aria-label="File breadcrumbs" class="flex min-w-0 flex-wrap items-center gap-1 text-[12px]">
      <button type="button" class={control} aria-current={path === '/' ? 'location' : undefined} disabled={blocked} onclick={() => navigate('/')}>~</button>
      {#each crumbs as crumb (crumb.path)}
        <span aria-hidden="true" class="text-muted">/</span>
        <button type="button" class="min-h-11 min-w-11 max-w-full rounded-md border-0 bg-transparent px-3 py-2 text-left text-accent [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent" aria-current={path === crumb.path ? 'location' : undefined} disabled={blocked} onclick={() => navigate(crumb.path)}>{crumb.name}</button>
      {/each}
    </nav>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <label class="flex min-h-11 cursor-pointer items-center gap-2 text-[12px] text-muted">
        <input type="checkbox" bind:checked={hidden} disabled={blocked} onchange={() => loadDirectory(path)} class="size-4 accent-accent"/>
        Show hidden files
      </label>
      <div class="flex flex-wrap gap-2">
        <button type="button" class={control} disabled={blocked || !loaded} onclick={() => showForm('file')}>New file</button>
        <button type="button" class={control} disabled={blocked || !loaded} onclick={() => showForm('directory')}>New folder</button>
      </div>
    </div>

    {#if formKind}
      <form onsubmit={create} aria-label={formKind === 'file' ? 'Create file' : 'Create folder'} class="grid min-w-0 gap-3 rounded-lg border border-solid border-line bg-canvas p-4">
        <h3 class="m-0 font-display text-[15px] font-medium">{formKind === 'file' ? 'New file' : 'New folder'}</h3>
        <div>
          <label for="files-name" class="mb-2 block text-[12px]">Name <span class="text-accent" aria-hidden="true">*</span></label>
          <input id="files-name" required bind:value={name} disabled={saving} aria-describedby="files-name-help" class="min-h-11 w-full min-w-0 rounded-md border border-solid border-line bg-surface px-3 py-2 text-[12px] text-ink focus-visible:outline-2 focus-visible:outline-accent"/>
          <p id="files-name-help" class="mb-0 mt-2 text-[11px] text-muted">One name, without slashes. Existing files are never overwritten.</p>
        </div>
        {#if formKind === 'file'}
          <div>
            <label for="files-content" class="mb-2 block text-[12px]">Initial content <span class="text-muted">(optional, up to 2000 characters)</span></label>
            <textarea id="files-content" rows="4" maxlength="2000" bind:value={content} disabled={saving} class="block min-h-24 w-full min-w-0 resize-y rounded-md border border-solid border-line bg-surface p-3 font-body text-[12px] text-ink focus-visible:outline-2 focus-visible:outline-accent"></textarea>
          </div>
        {/if}
        {#if saveError}<p role="alert" class="m-0 text-[12px] text-[#ffc19d] [overflow-wrap:anywhere]">{saveError}</p>{/if}
        <div class="flex flex-wrap gap-2">
          <button type="submit" class="primary-button w-auto!" disabled={blocked}>{saving ? 'Creating…' : formKind === 'file' ? 'Create file' : 'Create folder'}</button>
          <button type="button" class={control} disabled={saving} onclick={() => { formKind = null; saveError = ''; }}>Cancel</button>
        </div>
      </form>
    {/if}

    <p aria-live="polite" class="m-0 min-h-4 text-[11px] text-muted">{notice}</p>
    {#if error}<p role="alert" class="rounded-md border border-solid border-line p-3 text-[12px] text-[#ffc19d] [overflow-wrap:anywhere]">{error} Use Refresh to try again.</p>{/if}
    <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-4 mobile:grid-cols-1">
      <div class="min-w-0 rounded-lg border border-solid border-line bg-canvas">
        <h3 class="m-0 border-b border-line px-4 py-3 font-display text-[14px] font-medium">Files and folders</h3>
        {#if loading}
          <p role="status" class="p-4 text-[12px] text-muted">Loading folder…</p>
        {:else if loaded && !entries.length}
          <p class="p-4 text-[12px] text-muted">This folder is empty.</p>
        {:else if loaded}
          <ul aria-label="Directory entries" class="m-0 max-h-[28rem] list-none overflow-y-auto p-0">
            {#each entries as entry (entry.path)}
              <li class="min-w-0 border-b border-line last:border-b-0">
                {#if entry.kind === 'directory' || entry.kind === 'file'}
                  <button type="button" aria-label={`${entry.kind === 'directory' ? 'Open folder' : 'Preview file'} ${entry.name}`} aria-pressed={entry.kind === 'file' ? selected?.path === entry.path : undefined} disabled={blocked} onclick={() => entry.kind === 'directory' ? navigate(entry.path) : openPreview(entry)} class="flex min-h-11 w-full min-w-0 items-start gap-3 border-0 bg-transparent px-4 py-3 text-left hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent">
                    <span aria-hidden="true" class="shrink-0 text-accent">{entry.kind === 'directory' ? '▸' : '·'}</span>
                    <span class="min-w-0 flex-1"><span class="block text-[12px] [overflow-wrap:anywhere]">{entry.name}</span><span class="mt-1 block text-[10px] text-muted">{entry.kind === 'directory' ? 'Folder' : sizeLabel(entry.size)}</span></span>
                  </button>
                {:else}
                  <div class="min-h-11 px-4 py-3 text-[12px] [overflow-wrap:anywhere]"><span>{entry.name}</span><span class="mt-1 block text-[10px] text-muted">{entry.kind === 'symlink' ? 'Symbolic link' : 'Special entry'} · Not opened for safety</span></div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        {#if truncated}<p class="m-0 border-t border-line p-4 text-[11px] text-muted">This listing is truncated. Not all entries are shown.</p>{/if}
      </div>

      <div role="region" aria-label="File preview" class="min-w-0 overflow-hidden rounded-lg border border-solid border-line bg-canvas">
        <div class="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h3 class="m-0 min-w-0 font-display text-[14px] font-medium [overflow-wrap:anywhere]">{selected ? selected.name : 'Text preview'}</h3>
          {#if selected}<button type="button" class={control} disabled={saving} onclick={clearPreview}>Close preview</button>{/if}
        </div>
        <div class="min-w-0 p-4">
          {#if !selected}<p class="m-0 text-[12px] text-muted">Select a file to preview its text. Files are never executed.</p>
          {:else}
            <p class="mt-0 text-[11px] text-muted">{sizeLabel(selected.size)} · Preview limited to 64 KiB</p>
            {#if previewLoading}<p role="status" class="text-[12px] text-muted">Loading preview…</p>
            {:else if previewError}<p role="alert" class="text-[12px] text-[#ffc19d] [overflow-wrap:anywhere]">{previewError}</p>
            {:else if preview}
              {#if preview.binary}<p class="text-[12px] text-muted">Binary file. Text preview is unavailable.</p>
              {:else if preview.text !== null}
                <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to scroll the read-only preview.) -->
                <pre tabindex="0" aria-label="File text" class="m-0 max-h-[28rem] max-w-full overflow-auto whitespace-pre rounded-md bg-surface p-3 text-[12px] leading-relaxed focus-visible:outline-2 focus-visible:outline-accent">{preview.text.slice(0, 65536)}</pre>
              {:else}<p class="text-[12px] text-muted">Text preview is unavailable.</p>{/if}
              {#if preview.truncated || (preview.text?.length ?? 0) > 65536}<p class="mb-0 text-[11px] text-muted">Preview truncated. Only the beginning of this file is shown.</p>{/if}
            {/if}
          {/if}
        </div>
      </div>
    </div>
  </div>
  <footer class="flex flex-wrap justify-between gap-2 border-t border-line px-[26px] py-4 text-[9px] text-muted compact:px-5 mobile:px-[18px]"><span>Root: ~ · Confined to this server’s file root</span><span>Read-only previews · Create without overwrite</span></footer>
</section>
