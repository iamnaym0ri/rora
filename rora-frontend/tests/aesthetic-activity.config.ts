import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: 'aesthetic-activity.spec.ts', workers: 1,
  retries: 0, timeout: 60000, reporter: 'list',
  outputDir: `${process.env.RORA_ACTIVITY_EVIDENCE || '../test-results/aesthetic-activity'}/playwright`,
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
});
