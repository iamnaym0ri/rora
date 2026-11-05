import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '../visual', testMatch: 'focusLanding225.spec.ts', workers: 1, retries: 0,
  timeout: 20000, reporter: 'list', outputDir: '../../../output/playwright/focus-landing225',
  use: { channel: 'chrome', headless: true, hasTouch: true, trace: 'retain-on-failure' },
  projects: [{ name: 'current', use: { baseURL: 'http://127.0.0.1:5253' } },
    { name: 'baseline', use: { baseURL: 'http://127.0.0.1:5256' } }],
});
