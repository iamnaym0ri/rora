import { defineConfig } from '../../../backend-logic/node_modules/vitest/dist/config.js';
import { fileURLToPath } from 'node:url';
export default defineConfig({ resolve: { alias: { vitest: fileURLToPath(new URL('../../../backend-logic/node_modules/vitest/dist/index.js', import.meta.url)) } },
  test: { include: ['rora-frontend/tests/contracts/aestheticComposer117.vitest.mjs'], setupFiles: ['backend-logic/tests/helpers/vitestSetup.mjs'] } });
