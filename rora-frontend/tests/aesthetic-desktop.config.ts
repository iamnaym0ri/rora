import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: ['aesthetic-desktop-port.spec.ts', 'aesthetic-stagger.spec.ts'], workers: 1,
  retries: 0, timeout: 45000, reporter: 'list',
  outputDir: process.env.RORA_AESTHETIC_EVIDENCE_DIR ? `${process.env.RORA_AESTHETIC_EVIDENCE_DIR}/playwright` : '../test-results/aesthetic-desktop',
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
});
