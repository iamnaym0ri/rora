import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './visual', testMatch: 'verse-b6-showcase*.spec.ts', timeout: 120000,
  workers: 1, retries: 0, reporter: 'list', outputDir: '../test-results/verse-b6-showcase',
  use: { baseURL: 'http://127.0.0.1:4197', headless: true, isMobile: true, hasTouch: true,
    viewport: { width: 414, height: 896 }, trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4197 --strictPort', port: 4197,
    reuseExistingServer: false, timeout: 120000 },
});
