import {defineConfig} from '@playwright/test';
import base from '../../../playwright.config';
export default defineConfig({...base,testDir:'../../../tests/visual',outputDir:'./adjacent-results',use:{...base.use,browserName:"webkit",baseURL:'http://127.0.0.1:47842'},webServer:{command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 47842 --strictPort --config output/playwright/c7batch/adjacent-vite.config.mjs',url:'http://127.0.0.1:47842',cwd:process.cwd(),reuseExistingServer:false,timeout:120000}});
