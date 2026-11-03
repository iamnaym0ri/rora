import { fileURLToPath } from 'node:url';
import base from '../../../../../../backend-logic/vitest.config.mjs';
export default { ...base, root: fileURLToPath(new URL('../../../../../../backend-logic/', import.meta.url)), envDir: false };
