import {defineConfig} from '@playwright/test';
import {fileURLToPath} from 'node:url';
export default defineConfig({testDir:'.',testMatch:'review.spec.ts',timeout:120000,retries:0,workers:1,
reporter:[['list'],['json',{outputFile:process.env.FEED_REVIEW_JSON||'output/playwright/feed-review-corrections/results.json'}]],
outputDir:'./test-results',
use:{baseURL:'http://127.0.0.1:4197',browserName:'chromium',viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',trace:'retain-on-failure'},
webServer:{command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4197 --strictPort --config output/playwright/feed-review-corrections/vite.config.mjs --mode ios-feed-review',cwd:fileURLToPath(new URL('../../../',import.meta.url)),port:4197,reuseExistingServer:process.env.FEED_REVIEW_REUSE==='1',timeout:120000,env:{VITE_BACKEND_URL:'http://127.0.0.1:4197',VITE_API_BASE_URL:'http://127.0.0.1:4197',VITE_DEV_BACKEND_URL:'http://127.0.0.1:9'}}});
