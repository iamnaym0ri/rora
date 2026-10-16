import original from '../../vite.config.js';
import { fileURLToPath } from 'node:url';
export default env => ({
  ...original(env),
  server: { ...original(env).server, proxy: {} },
  envDir: fileURLToPath(new URL('./batch4-empty-env', import.meta.url)),
  cacheDir: 'output/playwright/main-batch4-report-overview/node_modules/.vite-cache',
  define: { ...original(env).define, 'import.meta.env.VITE_BACKEND_URL': JSON.stringify('https://b4-fixture.invalid') },
});
