import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const filesTestRoot = mkdtempSync(join(tmpdir(), 'ember-files-browser-'));

// A fresh test-only server and database keep personal tasks out of browser tests.
export default defineConfig({
  testDir: './tests/browser',
  metadata: { filesTestRoot },
  globalTeardown: './tests/browser-files-teardown.js',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5180', headless: true },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5180/api/todos',
    env: { PORT: '5180', HOST: '127.0.0.1', DATABASE_PATH: ':memory:', FILES_ROOT: filesTestRoot },
    reuseExistingServer: false,
  },
});
