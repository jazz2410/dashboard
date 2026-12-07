<script>
  import { onMount } from 'svelte';
  import { parseFinishDate, formatFinishDate } from '../lib/dates.js';

  let todos = $state([]);
  let description = $state('');
  let finishDate = $state('');
  let loading = $state(true);
  let saving = $state(false);
  let busyIds = $state([]);
  let confirming = $state(null);
  let error = $state('');
  let notice = $state('');
  let descriptionInput;
  let finishDateInput;
  let calendarInput;

  const remaining = $derived(todos.filter(todo => todo.status === 'In progress').length);
  const completed = $derived(todos.length - remaining);
  const ordered = $derived([...todos].sort((a, b) => Number(a.status === 'Done') - Number(b.status === 'Done') || b.id - a.id));
  const calendarDate = $derived.by(() => {
    try { return parseFinishDate(finishDate) || ''; }
    catch { return ''; }
  });

  function openCalendar() {
    try {
      if (typeof calendarInput?.showPicker === 'function') calendarInput.showPicker();
      else finishDateInput?.focus();
    } catch { finishDateInput?.focus(); }
  }

  onMount(() => { load(); });

  async function request(path = '', options = {}) {
    let response;
    try {
      response = await fetch(`/api/todos${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
    } catch { throw new Error('Couldn’t reach To-Dos. Check your connection and try again.'); }
    if (!response.ok) {
      let body;
      try { body = await response.json(); } catch { /* A non-JSON proxy error is still recoverable. */ }
      throw new Error(body?.error || 'Couldn’t save this change. Please try again.');
    }
    return response.status === 204 ? null : response.json();
  }

  async function load() {
    loading = true;
    error = '';
    try { todos = (await request()).todos; }
    catch (failure) { error = failure.message; }
    finally { loading = false; }
  }

  async function add(event) {
    event.preventDefault();
    if (!description.trim()) {
      error = 'Please enter a Description.';
      descriptionInput?.focus();
      return;
    }
    let isoFinishDate;
    try { isoFinishDate = parseFinishDate(finishDate); }
    catch (failure) {
      error = failure.message;
      finishDateInput?.focus();
      return;
    }
    saving = true;
    error = '';
    notice = '';
    try {
      const { todo } = await request('', {
        method: 'POST',
        body: JSON.stringify({ description: description.trim(), finishDate: isoFinishDate }),
      });
      todos = [todo, ...todos];
      description = '';
      finishDate = '';
      notice = 'Task added.';
      descriptionInput?.focus();
    } catch (failure) { error = failure.message; }
    finally { saving = false; }
  }

  async function setStatus(todo, event) {
    const checkbox = event.currentTarget;
    busyIds = [...busyIds, todo.id];
    error = '';
    notice = '';
    try {
      const { todo: saved } = await request(`/${todo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: todo.status === 'Done' ? 'In progress' : 'Done' }),
      });
      todos = todos.map(item => item.id === saved.id ? saved : item);
      notice = saved.status === 'Done' ? 'Task marked Done.' : 'Task moved to In progress.';
    } catch (failure) {
      checkbox.checked = todo.status === 'Done';
      error = failure.message;
    }
    finally { busyIds = busyIds.filter(id => id !== todo.id); }
  }

  async function remove(todo) {
    busyIds = [...busyIds, todo.id];
    error = '';
    notice = '';
    try {
      await request(`/${todo.id}`, { method: 'DELETE' });
      todos = todos.filter(item => item.id !== todo.id);
      confirming = null;
      notice = 'Task permanently deleted.';
    } catch (failure) { error = failure.message; }
    finally { busyIds = busyIds.filter(id => id !== todo.id); }
  }
</script>

<section id="todos-app" aria-label="To-Dos app" class="min-w-0 overflow-hidden rounded-[13px] border border-[#323337] bg-surface">
  <header class="card-header flex items-center justify-between gap-2.5 border-b border-line px-[26px] py-[22px] wide:px-8 wide:py-6 compact:p-5 mobile:p-[18px]">
    <div class="app-label flex items-center gap-3">
      <svg class="size-6 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 6 2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M3 20l2 2 3-4M11 20h10"/></svg>
      <div><h2>To-Dos</h2><span>Jot it down. Get it done.</span></div>
    </div>
    <span class="app-badge">GET THINGS DONE</span>
  </header>

  <div class="px-[26px] pt-6 pb-5 wide:px-8 compact:px-5 mobile:px-[18px]">
    <form onsubmit={add} class="grid gap-4">
      <div>
        <label for="todo-description" class="mb-2 block text-[11px] text-[#d3d4d7]">Description <span class="text-accent" aria-hidden="true">*</span></label>
        <textarea id="todo-description" bind:this={descriptionInput} bind:value={description} required maxlength="2000" rows="3" placeholder="What would you like to get done?" class="block min-h-24 w-full resize-y rounded-md border border-solid border-[#3d3f44] bg-canvas p-3 font-body text-[12px] leading-[1.7] text-ink placeholder:text-[#7e828a]" disabled={saving}></textarea>
      </div>
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 mobile:grid-cols-1">
        <div>
          <label for="todo-finish-date" class="mb-2 block text-[11px] text-[#d3d4d7]">Finish date <span class="ml-1 text-[10px] text-muted">(optional)</span></label>
          <div class="relative">
            <input id="todo-finish-date" type="text" aria-label="Finish date" bind:this={finishDateInput} bind:value={finishDate} placeholder="dd/mm/yyyy" maxlength="10" autocomplete="off" class="min-h-11 w-full min-w-0 rounded-md border border-solid border-[#3d3f44] bg-canvas py-2 pr-12 pl-3 font-body text-[12px] text-ink placeholder:text-[#7e828a]" disabled={saving}/>
            <input type="date" data-testid="todo-calendar" aria-hidden="true" tabindex="-1" bind:this={calendarInput} value={calendarDate} min="0001-01-01" max="9999-12-31" oninput={event => finishDate = formatFinishDate(event.currentTarget.value)} class="pointer-events-none absolute top-0 right-0 h-11 w-11 opacity-0 [color-scheme:dark]" disabled={saving}/>
            <button type="button" aria-label="Open finish-date calendar" title="Choose a date" onclick={openCalendar} disabled={saving} class="absolute top-0 right-0 flex size-11 items-center justify-center rounded-md border-0 bg-transparent text-muted hover:text-accent">
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>
            </button>
          </div>
        </div>
        <button type="submit" class="primary-button w-auto! mobile:w-full!" disabled={saving || loading}>{saving ? 'Adding…' : 'Add task'}<span aria-hidden="true">+</span></button>
      </div>
    </form>

    {#if error}
      <div role="alert" class="mt-4 rounded-md border border-solid border-[#67422d] bg-[#2b211a] px-3 py-2 text-[12px] leading-relaxed text-[#ffc19d]">
        {error}
        <button type="button" class="text-button ml-2" onclick={load} disabled={loading || saving || busyIds.length > 0}>Reload tasks</button>
      </div>
    {/if}
    <p aria-live="polite" class="my-3 min-h-4 text-[10px] text-muted">{notice}</p>

    <div class="mb-4 flex items-center justify-between gap-3 border-t border-line pt-4">
      <h3 class="m-0 font-display text-[14px] font-medium">Your activities</h3>
      <span class="text-right text-[10px] text-muted">{remaining} in progress <span aria-hidden="true">·</span> {completed} done</span>
    </div>

    {#if loading}
      <p role="status" class="py-5 text-[12px] text-muted">Loading your tasks…</p>
    {:else if !todos.length && !error}
      <div class="rounded-lg border border-dashed border-line px-5 py-7">
        <p class="m-0 font-display text-[17px] font-medium">A little space to clear your head.</p>
        <p class="mb-0 mt-2 text-[11px] leading-[1.8] text-muted">Add your first activity above. A finish date can wait.</p>
      </div>
    {:else}
      <ul class="m-0 grid list-none gap-3 p-0" aria-label="Activities">
        {#each ordered as todo (todo.id)}
          <li data-testid="todo-row" class="min-w-0 rounded-lg border border-solid border-line bg-canvas p-3">
            <div class="grid grid-cols-[24px_minmax(0,1fr)_36px] items-start gap-2">
              <label class="flex min-h-11 cursor-pointer items-center justify-center">
                <input type="checkbox" checked={todo.status === 'Done'} aria-label={todo.status === 'Done' ? 'Mark task as In progress' : 'Mark task as Done'} onchange={event => setStatus(todo, event)} disabled={loading || busyIds.includes(todo.id)} class="m-0 size-[18px] cursor-pointer accent-accent"/>
              </label>
              <div class="min-w-0 pt-2.5">
                <p class="m-0 text-[12px] leading-[1.7] whitespace-pre-wrap [overflow-wrap:anywhere]" class:line-through={todo.status === 'Done'} class:opacity-60={todo.status === 'Done'}>{todo.description}</p>
                <div class="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
                  <span data-testid="todo-status" class={todo.status === 'Done' ? 'rounded bg-[#2b2c2f] px-2 py-1 text-[#b3b5bb]' : 'rounded bg-[#33261e] px-2 py-1 text-[#ffab7b]'}>{todo.status}</span>
                  {#if todo.finishDate}<time datetime={todo.finishDate} class="text-muted">Finish: {formatFinishDate(todo.finishDate)}</time>{:else}<span class="text-muted">No finish date</span>{/if}
                </div>
              </div>
              <button type="button" aria-label="Delete task" title="Delete task" class="flex min-h-11 w-9 items-center justify-center rounded-md border-0 bg-transparent text-muted hover:bg-[#29231f] hover:text-accent" disabled={loading || busyIds.includes(todo.id)} onclick={() => confirming = todo.id}>
                <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
              </button>
            </div>
            {#if confirming === todo.id}
              <div role="group" aria-label="Confirm deletion" class="mt-4 border-t border-line pt-3">
                <p class="m-0 text-[11px] leading-[1.8] text-[#e0b69c]">Delete this task permanently? This cannot be undone.</p>
                <div class="mt-2 flex flex-wrap justify-end gap-2">
                  <button type="button" class="min-h-11 rounded-md border border-solid border-line bg-transparent px-3 text-[11px] hover:bg-surface" disabled={busyIds.includes(todo.id)} onclick={() => confirming = null}>Cancel</button>
                  <button type="button" class="min-h-11 rounded-md border-0 bg-accent px-3 text-[11px] font-semibold text-[#19120e] hover:bg-[#ffab79]" disabled={busyIds.includes(todo.id)} onclick={() => remove(todo)}>{busyIds.includes(todo.id) ? 'Deleting…' : 'Delete permanently'}</button>
                </div>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  <footer class="flex flex-wrap justify-between gap-2 border-t border-line px-[26px] py-4 text-[9px] text-muted compact:px-5 mobile:px-[18px]"><span>Small steps count.</span><span>Stored on this server · SQLite</span></footer>
</section>
