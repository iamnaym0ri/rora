import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const directory = 'docs/reports/platform-sweep-2026-10/android/evidence/round228';
const paths = new Set(execFileSync('git', ['ls-files', 'rora-frontend'], { encoding: 'utf8' }).trim().split(/\r?\n/));
paths.add('rora-frontend/tests/contracts/pexelsAsPosts228.test.mjs');
const files = [...paths].filter(file => file.endsWith('.test.mjs') && /from ['"]node:test['"]/.test(readFileSync(file, 'utf8'))).sort();
const batches = [];
for (let offset = 0; offset < files.length; offset += 60) {
  const batch = files.slice(offset, offset + 60);
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=4', ...batch], { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 });
  const output = `${run.stdout || ''}${run.stderr || ''}`;
  writeFileSync(`${directory}/node-${offset}.txt`, output);
  batches.push({ files: batch, exit: run.status, summary: output.split(/\r?\n/).filter(line => /^(ℹ|#) (tests|pass|fail|skipped|cancelled)/.test(line)) });
  process.stdout.write(`batch ${offset}: ${run.status}\n`);
}
writeFileSync(`${directory}/node.json`, JSON.stringify({ files: files.length, batches }, null, 2) + '\n');
if (batches.some(batch => batch.exit !== 0)) process.exitCode = 1;
