import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: 'desktop-ui.spec.ts', workers: 1, retries: 0,
  timeout: 45000, reporter: 'list',
  outputDir: process.env.RORA_DESKTOP_EVIDENCE_DIR ? `${process.env.RORA_DESKTOP_EVIDENCE_DIR}/playwright` : '../test-results/desktop-ui',
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 900 }, headless: true, trace: 'retain-on-failure' },
});
