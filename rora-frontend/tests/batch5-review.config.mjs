import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  testDir: '.', testMatch: 'batch5-review.spec.mjs', workers: 1, timeout: 30000,
  outputDir: '../../output/playwright/batch5-review',
  use: { baseURL: 'http://127.0.0.1:5192', browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, screenshot: 'only-on-failure' },
  webServer: { cwd: fileURLToPath(new URL('..', import.meta.url)), command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5192 --strictPort',
    url: 'http://127.0.0.1:5192/tests/fixtures/batch5-links.html', reuseExistingServer: false },
});
