import base from '../../../vite.config.js';
export default env=>({...base(env),cacheDir:'output/playwright/journey/vite-cache'});
