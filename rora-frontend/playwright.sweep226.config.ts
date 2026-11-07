import { defineConfig } from '@playwright/test';
import base from './playwright.config';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

// Run only in a git-archive copy inside the managed worktree: older evidence
// specs intentionally write reports next to their source. Preserve those records.
if (!fileURLToPath(import.meta.url).replaceAll('\\', '/').includes('/.cache/sweep226-suite-')) {
  throw new Error('Run this configuration in the isolated sweep226 git-archive copy.');
}
const port = process.env.SWEEP226_BASELINE === '1' ? 4183 : 4173;
const completed = fs.existsSync('test-results/sweep226-completed.ndjson')
  ? fs.readFileSync('test-results/sweep226-completed.ndjson', 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  : [];
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const completedPattern = completed.map(row => escape(row.title.split(' > ').slice(1).join(' '))).join('|');
const completedGrep = completedPattern ? new RegExp(`(?:${completedPattern})$`) : undefined;
const keyboardCases = /aesthetic-phone-(?:phase7-keyboard-overflow|shell-phase1).*keyboard inset/;
const focusFiles = ['**/focusLanding225.spec.ts', '**/focusParity225.spec.ts'];
const channelFiles = ['**/verse-b6-channel*.spec.ts'];
const showcaseFiles = ['**/verse-b6-showcase*.spec.ts'];
export default defineConfig({
  ...base,
  workers: 6,
  // Projects describe capabilities, not new reference images. Keep the
  // repository's original unnamed-project snapshot paths and never mint a
  // missing reference during verification.
  snapshotPathTemplate: '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}{-snapshotSuffix}{ext}',
  updateSnapshots: 'none',
  globalSetup: './tests/fixtures/sweep226-suite-setup.mjs',
  grepInvert: completedGrep,
  // Preserve the owning suites' fixture server and phone capabilities. The
  // default testDir also collects these specs, but ordinary /verse routes
  // cannot serve the synthetic focus harness and desktop contexts are not phones.
  projects: [
    { name: 'ordinary', testIgnore: [...focusFiles, ...channelFiles, ...showcaseFiles],
      grepInvert: new RegExp([completedGrep?.source, keyboardCases.source].filter(Boolean).join('|')) },
    { name: 'channel-phone', testMatch: channelFiles,
      use: { isMobile: true, hasTouch: true, viewport: { width: 384, height: 832 } } },
    { name: 'showcase-phone', testMatch: showcaseFiles,
      use: { isMobile: true, hasTouch: true, viewport: { width: 414, height: 896 } } },
    { name: 'aesthetic-keyboard', testMatch: ['**/aesthetic-phone-phase7-keyboard-overflow.spec.ts', '**/aesthetic-phone-shell-phase1.spec.ts'],
      grep: keyboardCases, use: { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } } },
    { name: 'focus-fixture', testMatch: focusFiles, timeout: 20_000,
      use: { channel: 'chrome', baseURL: `http://127.0.0.1:${port + 2}`, hasTouch: true, viewport: { width: 390, height: 844 } } },
  ],
  reporter: [['./tests/fixtures/sweep226-suite-reporter.cjs'], ['line']],
  outputDir: 'test-results/sweep226-browser',
  use: {
    ...base.use,
    // Trace every targeted reproduction as needed. Recording every imported
    // development module for 3,261 tests distorts this Windows suite's deadlines.
    trace: 'off',
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: {
      proxy: { server: `http://127.0.0.1:${port + 1}` },
      args: ['--proxy-bypass-list=<-loopback>'],
    },
  },
  webServer: {
    command: 'node tests/fixtures/sweep226-suite-server.mjs',
    url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: 120_000,
  },
});
