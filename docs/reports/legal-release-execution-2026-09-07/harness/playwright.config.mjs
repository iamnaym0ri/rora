import config from '../../../../rora-frontend/playwright.config.ts';
import { fileURLToPath } from 'node:url';
// Never reuse the original checkout's development server as release evidence.
const frontend = fileURLToPath(new URL('../../../../rora-frontend/', import.meta.url));
export default {
  ...config,
  testDir: `${frontend}/tests/visual`,
  outputDir: fileURLToPath(new URL('../browser-results/', import.meta.url)),
  use: { ...config.use, baseURL: 'http://127.0.0.1:4193' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4193 --strictPort',
    cwd: frontend,
    port: 4193,
    reuseExistingServer: false,
    timeout: 120000,
  },
};
