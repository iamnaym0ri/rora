#!/usr/bin/env node
// Tests for scan-secret-history.mjs (PLATFORM-SWEEP PS-SEC-CI-021) on a
// throwaway git repository. Every credential-like value is assembled at run
// time from parts, so this file itself never matches a rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scanner = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scan-secret-history.mjs');
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-secret-history-'));
const baseline = path.join(repo, '..', `${path.basename(repo)}-baseline.json`);
const allowlist = path.join(repo, '..', `${path.basename(repo)}-allow.json`);
const git = (...args) => execFileSync('git', ['-c', 'user.name=proof', '-c', 'user.email=proof@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8' });
const run = (...extra) => spawnSync(process.execPath, [scanner, '--root', repo, '--allowlist', allowlist, '--baseline', baseline, ...extra], { encoding: 'utf8' });
const fakeUrl = (word) => ['postgresql', '://history_user', `:${word}_password_value`, '@db.invalid:5432/example'].join('');
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), text); };

try {
  fs.writeFileSync(allowlist, JSON.stringify({ version: 1, allow: [] }));
  git('init', '-q', '-b', 'main');
  write('README.md', 'clean\n'); git('add', '.'); git('commit', '-q', '-m', 'clean');
  write('config/app.env', `DATABASE_URL=${fakeUrl('first')}\n`); git('add', '.'); git('commit', '-q', '-m', 'add a leak');
  fs.rmSync(path.join(repo, 'config/app.env')); git('add', '-A'); git('commit', '-q', '-m', 'remove it');
  write('docs/parking9.md', `${fakeUrl('parked')}\n`); git('add', '.'); git('commit', '-q', '-m', 'parking file');

  // 1. A secret deleted from the tree is still found in history, redacted.
  let result = run();
  let output = `${result.stdout}${result.stderr}`;
  assert.equal(result.status, 1, output);
  assert.match(output, /database-url-password/);
  assert.match(output, /config\/app\.env/);
  assert.equal(output.includes('first_password_value'), false);
  // 2. parking* files are never read (excluded by pathspec).
  assert.equal(output.includes('parking9'), false);
  assert.equal((output.match(/::error/g) || []).length, 1);

  // 3. A reviewed baseline accepts exactly the reviewed hits; it holds no value.
  result = run('--write-baseline');
  assert.equal(result.status, 0, result.stderr);
  const doc = fs.readFileSync(baseline, 'utf8');
  assert.equal(doc.includes('first_password_value'), false);
  assert.match(doc, /"blob": "[0-9a-f]{40}"/);
  result = run();
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  assert.match(result.stdout, /1 reviewed historical hit/);

  // 4. The same content arriving through another commit (cherry-pick) is still accepted (blob key).
  git('checkout', '-q', '-b', 'side', 'HEAD~3');
  write('config/app.env', `DATABASE_URL=${fakeUrl('first')}\n`); git('add', '.'); git('commit', '-q', '-m', 'same content again');
  result = run();
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);

  // 5. Any new secret fails, even when deleted again in the next commit.
  write('src/other.js', `const url = '${fakeUrl('second')}';\n`); git('add', '.'); git('commit', '-q', '-m', 'new leak');
  fs.rmSync(path.join(repo, 'src/other.js')); git('add', '-A'); git('commit', '-q', '-m', 'hide it');
  result = run();
  output = `${result.stdout}${result.stderr}`;
  assert.equal(result.status, 1, output);
  assert.match(output, /src\/other\.js/);
  assert.equal(output.includes('second_password_value'), false);

  // 6. --refs limits the walk: main alone does not contain the side branch's leak.
  result = run('--refs', 'main');
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);

  // 7. The tree allowlist (path, rule, value fingerprint) and inline allowances apply to history too.
  write('src/inline.js', `const url = '${fakeUrl('third')}'; // secret-scan: allow=database-url-password\n`); git('add', '.'); git('commit', '-q', '-m', 'inline allowance');
  result = run('--refs', 'HEAD~3');
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  result = run('--refs', 'HEAD');
  assert.equal(result.status, 1);
  assert.equal((`${result.stdout}${result.stderr}`.match(/::error/g) || []).length, 1, 'only src/other.js remains');

  process.stdout.write('Secret history scanner tests passed: history found, redacted, parking excluded, reviewed baseline by blob, new hits fail.\n');
} finally {
  fs.rmSync(repo, { recursive: true, force: true });
  fs.rmSync(baseline, { force: true });
  fs.rmSync(allowlist, { force: true });
}
