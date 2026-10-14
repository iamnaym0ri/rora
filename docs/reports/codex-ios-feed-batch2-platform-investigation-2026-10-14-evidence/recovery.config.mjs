import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir: '.', testMatch: ['recovery-probe.spec.ts'], timeout: 45000, retries: 0, workers: 1,
 reporter: [['list'], ['json', { outputFile: new URL('./recovery-results.json', import.meta.url).pathname }]],
 outputDir: new URL('./recovery-test-results', import.meta.url).pathname,
 use: { baseURL: 'http://127.0.0.1:4201', browserName: 'webkit', viewport: {width:390,height:844}, hasTouch:true, serviceWorkers:'block', trace:'retain-on-failure' },
 webServer: { command: `/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin/node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4201 --strictPort --config ${new URL('./vite.config.mjs',import.meta.url).pathname} --mode ios-feed-review`,
 cwd: '/Users/josh/Projects/rora-ios-feed1-r9/rora-frontend',
 port:4201, reuseExistingServer:false, timeout:45000,
 env:{VITE_BACKEND_URL:'http://127.0.0.1:4201', VITE_API_BASE_URL:'http://127.0.0.1:4201', VITE_DEV_BACKEND_URL:'http://127.0.0.1:9'}
 }
});
