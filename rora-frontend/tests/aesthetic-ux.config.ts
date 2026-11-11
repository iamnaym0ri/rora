import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: 'aesthetic-ux.spec.ts', workers: 1,
  retries: 0, timeout: 60000, reporter: 'list',
  outputDir: `${process.env.RORA_AESTHETIC_EVIDENCE_DIR || '../test-results/aesthetic-ux'}/playwright`,
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1280, height: 720 }, trace: 'retain-on-failure' },
});
