import { defineConfig } from '@playwright/test';
const run=process.env.C7_UI_RUN || 'header-results';
export default defineConfig({ testDir:'./tests/visual', timeout:60000, retries:0, workers:1, reporter:[['list'],['json',{outputFile:`output/playwright/${run}.json`}]], outputDir:`output/playwright/${run}`, use:{baseURL:'http://127.0.0.1:4186',headless:true,trace:'retain-on-failure'}, webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4186 --strictPort',port:4186,reuseExistingServer:false,timeout:60000} });
