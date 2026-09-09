import config from './playwright.config.mjs';
// The release checkout's compiled r5 review server, never the original checkout.
export default {
  ...config,
  outputDir: new URL('../browser-built-results/', import.meta.url).pathname,
  use: { ...config.use, baseURL: 'http://127.0.0.1:4186' },
  webServer: undefined,
};
