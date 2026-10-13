import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir: '.', testMatch: 'baseline.spec.ts', timeout: 45000, retries: 0, workers: 1,
 reporter: [['list'], ['json', { outputFile: new URL('./baseline-results.json', import.meta.url).pathname }]],
 outputDir: new URL('./test-results', import.meta.url).pathname,
 use: { baseURL: 'http://127.0.0.1:4197', browserName: 'webkit', viewport: {width:390,height:844}, hasTouch:true, serviceWorkers:'block', trace:'retain-on-failure' },
 webServer: { command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4197 --strictPort --config ../docs/reports/codex-ios-feed-batch1-platform-findings-2026-10-13-evidence/vite.config.mjs --mode ios-feed-review',
 cwd: new URL('../../../rora-frontend',import.meta.url).pathname,
 port:4197, reuseExistingServer:false, timeout:45000,
 env:{VITE_BACKEND_URL:'http://127.0.0.1:4197', VITE_API_BASE_URL:'http://127.0.0.1:4197', VITE_DEV_BACKEND_URL:'http://127.0.0.1:9'}
 }
});
