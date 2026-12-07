import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('development does not watch Vite’s generated module graph with Node', async () => {
  const root = new URL('../', import.meta.url);
  const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
  assert.doesNotMatch(pkg.scripts.dev, /--watch(?:\s|=|$)/,
    'Node --watch can restart on Vite temporary config imports; Vite handles frontend hot reload.');
  const browserConfig = await readFile(new URL('playwright.config.js', root), 'utf8');
  assert.match(browserConfig, /command:\s*['"]npm run dev['"]/,
    'Browser tests must exercise the same development command used on the laptop.');
});
