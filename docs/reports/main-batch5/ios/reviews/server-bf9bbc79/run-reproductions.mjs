// Run from any directory: node run-reproductions.mjs /absolute/exact/source/checkout
// No tracked implementation files change. The generated fixture tests are
// removed in finally. All service I/O is mocked by the reviewed test harnesses.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const source = path.resolve(process.argv[2] || '.');
const commit = 'bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16';
if (execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim() !== commit) throw new Error('Wrong source commit');
const backend = path.join(source, 'backend-logic');
const local = path.dirname(fileURLToPath(import.meta.url));
const generated = path.join(backend, '.imac-review-fixtures');
mkdirSync(generated); // Refuse to overwrite an existing run.
const cases = [
  ['mainBatch5BugReport.test.mjs', 'bug-race.append.mjs'],
  ['mainBatch5Reports.test.mjs', 'report-race.append.mjs'],
  ['mainBatch5ShareAccess.test.mjs', 'share-boundaries.append.mjs'],
];
try {
  for (const [base, addition] of cases) {
    const fixture = readFileSync(path.join(backend, 'tests', base), 'utf8').replaceAll("'./helpers/", "'../tests/helpers/");
    writeFileSync(path.join(generated, base), fixture + readFileSync(path.join(local, addition), 'utf8'));
  }
  const result = spawnSync(process.execPath, [path.join(backend, 'node_modules/vitest/vitest.mjs'), 'run', '.imac-review-fixtures', '-t', 'REVIEW'], {
    cwd: backend, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'isolated-review-fixture' },
  });
  process.exitCode = result.status ?? 1;
} finally { rmSync(generated, { recursive: true }); }
