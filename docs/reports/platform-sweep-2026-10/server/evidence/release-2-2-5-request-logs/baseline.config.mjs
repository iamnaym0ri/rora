import { fileURLToPath } from 'node:url';
import config from '../release-2-2-5-media/vitest.config.mjs';
export default { ...config, test: { ...config.test, setupFiles: [...config.test.setupFiles, fileURLToPath(new URL('./baseline-setup.mjs', import.meta.url))] } };
