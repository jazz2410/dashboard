import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Verify the complete build integration, not just an installed dependency.
test('Tailwind is wired into Vite and used by the dashboard and weather app', async () => {
  const root = new URL('../', import.meta.url);
  const read = path => readFile(new URL(path, root), 'utf8');
  const config = await read('vite.config.js');
  assert.match(config, /@tailwindcss\/vite/);
  assert.match(config, /tailwindcss\(\)/);
  const css = await read('src/style.css');
  assert.match(css, /tailwindcss\/utilities\.css/);
  assert.match(css, /@theme/);
  assert.match(css, /--color-accent:\s*#ff8a4c/);
  assert.match(await read('src/App.svelte'), /class="[^"]*\bflex\b/);
  assert.match(await read('src/apps/WeatherApp.svelte'), /class="[^"]*\bbg-surface\b/);
});
