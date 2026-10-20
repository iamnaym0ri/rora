import { defineConfig } from '../client-a422d174/rora-frontend/node_modules/@playwright/test/index.mjs';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  testDir: '.', testMatch: 'portable.spec.mjs',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4194', viewport: { width: 390, height: 844 } },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }, { name: 'webkit', use: { browserName: 'webkit' } }],
  webServer: {
    cwd: fileURLToPath(new URL('../client-a422d174/rora-frontend', import.meta.url)),
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4194 --strictPort',
    url: 'http://127.0.0.1:4194/tests/fixtures/service-notice.html',
    reuseExistingServer: false,
  },
});
