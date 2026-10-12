import base from '../../../vite.config.js';
export default env=>({...base(env),cacheDir:'output/playwright/c7batch/adjacent-cache',server:{...base(env).server,hmr:false}});
