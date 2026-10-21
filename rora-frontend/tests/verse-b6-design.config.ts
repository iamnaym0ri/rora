import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: ['reader-layout-design-studio-apply.spec.ts', 'verse-b6-design-projection.spec.ts'], timeout: 60000,
  workers: 1, retries: 0, reporter: 'list',
  outputDir: '../test-results/verse-b6-design',
  use: { baseURL: 'http://127.0.0.1:4198', headless: true, trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4198 --strictPort', port: 4198, reuseExistingServer: false, timeout: 120000 },
});
