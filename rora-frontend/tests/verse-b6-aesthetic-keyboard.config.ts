import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './visual', testMatch: ['aesthetic-phone-phase7-keyboard-overflow.spec.ts',
    'aesthetic-phone-shell-phase1.spec.ts'],
  grep: /keyboard inset/, timeout: 60000, workers: 1, retries: 0, reporter: 'list',
  outputDir: '../test-results/verse-b6-aesthetic-keyboard',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } }],
  use: { baseURL: 'http://127.0.0.1:4198', headless: true, isMobile: true,
    hasTouch: true, viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4198 --strictPort',
    port: 4198, reuseExistingServer: false, timeout: 120000 },
});
