import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: ['verse-b6-frame.spec.ts', 'verse-b6-reader-c.spec.ts', 'verse-b6-reader-operations.spec.ts'], timeout: 60000,
  workers: 1, retries: 0, reporter: 'list',
  outputDir: '../test-results/verse-b6',
  use: { baseURL: 'http://127.0.0.1:4196', headless: true, trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4196 --strictPort', port: 4196, reuseExistingServer: false, timeout: 120000 },
});
