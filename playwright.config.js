import { defineConfig } from '@playwright/test';

// A fresh test-only server and database keep personal tasks out of browser tests.
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5180', headless: true },
  webServer: {
    command: 'node server/index.js --dev',
    url: 'http://127.0.0.1:5180/api/todos',
    env: { PORT: '5180', HOST: '127.0.0.1', DATABASE_PATH: ':memory:' },
    reuseExistingServer: false,
  },
});
