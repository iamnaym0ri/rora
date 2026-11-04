// Real handlers from the exact fetched base; no checkout overwrite or provider IO.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import config from '../release-2-2-5-media/vitest.config.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const path = 'backend-logic/roraArch/services/callService.js';
const source = execFileSync('git', ['show', `453adcd9c80754abd652c98fa7df13d649964c3b:${path}`], { cwd: root, encoding: 'utf8' });
export default { ...config, plugins: [...(config.plugins || []), {
  name: 'exact-base-call-handlers', enforce: 'pre',
  load(id) { return id.split('?')[0] === root + path ? source : null; },
}] };
