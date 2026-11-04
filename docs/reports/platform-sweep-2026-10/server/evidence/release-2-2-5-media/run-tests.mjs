import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const at = relative => fileURLToPath(new URL(relative, import.meta.url));
const env = {
  PATH: process.env.PATH, NODE_ENV: 'test', TZ: 'UTC',
  SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-no-network',
  NODE_OPTIONS: `--require=${at('./no-env.cjs')}`,
};
const node = process.argv[2] === '--node';
const standalone = process.argv[2] === '--script';
const args = node ? ['--test', ...process.argv.slice(3)] : standalone ? process.argv.slice(3)
  : [at('../../../../../../backend-logic/node_modules/vitest/vitest.mjs'),
    'run', '--config', at('./vitest.config.mjs'), '--maxWorkers', '1', ...process.argv.slice(2)];
const result = spawnSync(process.execPath, args,
{ env, cwd: at('../../../../../../'), stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
