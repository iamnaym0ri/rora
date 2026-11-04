// Exact fetched prior service and route chain against the final setup fixtures.
// No checkout overwrite, server bootstrap, env-file read or provider IO.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import config from '../release-2-2-5-media/vitest.config.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const base = 'f834e60ff9686ba7cafd2e47c236b38155425d4b';
const servicePath = 'backend-logic/roraArch/services/callService.js';
const prior = path => execFileSync('git', ['show', `${base}:${path}`], { cwd: root, encoding: 'utf8' });
const service = prior(servicePath);
const controller = prior('backend-logic/roraArch/mainController.js');
const testPath = 'backend-logic/tests/callSetup225.test.mjs';
const tests = readFileSync(root + testPath, 'utf8').replace(
  "readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8')",
  JSON.stringify(controller),
);
export default { ...config, plugins: [...(config.plugins || []), {
  name: 'exact-base-call-setup', enforce: 'pre',
  load(id) {
    const p = id.split('?')[0];
    return p === root + servicePath ? service : p === root + testPath ? tests : null;
  },
}] };
