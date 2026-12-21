import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4192';
export default defineConfig({
  testDir: './checks',
  testMatch: '**/*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: { baseURL, locale: 'ru-RU', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],
  webServer: {
    command: 'vite build --mode emulator --outDir .cache/emulator && vite preview --outDir .cache/emulator --host 127.0.0.1 --port 4192 --strictPort',
    url: baseURL,
    timeout: 60_000,
  },
});
