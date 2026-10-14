import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';
export default defineConfig({ ...base,
  testMatch: 'review-auth-availability.spec.ts',
  outputDir: '/tmp/rora-admin-f22-webkit-results',
  use: { ...base.use, browserName: 'webkit', trace: 'off' },
});
