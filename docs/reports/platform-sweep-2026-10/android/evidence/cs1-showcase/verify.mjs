import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path).toString('utf8').replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const base = '59b410e43b166bfc88d9b0f9a9f8ef93f0282f5c';
const fixtureSource = '60111dd39aab49edb06d8af276060040253514cf';
const fixturePath = 'docs/reports/platform-sweep-2026-10/server/contracts/cs1-scan-contract.json';
const fixtureSha = 'a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa';
assert.equal(hash(execFileSync('git', ['show', `${fixtureSource}:${fixturePath}`], { cwd: root })), fixtureSha);
assert.equal(hash(readFileSync(resolve(here, '../cs1-refusals/cs1-scan-contract.json'))), fixtureSha);
const inputs = {
  'docs/reports/platform-sweep-2026-10/android/r3-contract-corrections.md': '01a17ec38d0132d5175e46ebed76f5156d8a8df07bf41cd8b872b69dbfce92ce',
  'docs/reports/platform-sweep-2026-10/android/evidence/r3-contract-corrections/verification.json': '82d3ae9705bc6e53b8907ba1ce2b366b3815cf1cc381aedbfad63410b2f8208d',
  'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json': 'fea9a3d529eea76510cdd4f01fda08be8936f5f5f91d3645e6eda17275bdec04',
};
for (const [path, expected] of Object.entries(inputs)) assert.equal(hash(execFileSync('git', ['show', `${base}:${path}`], { cwd: root })), expected);
const legal = json('shared/legal/release.json'); assert.equal(legal.activationAllowed, false);
const pending = Object.entries(legal.sourceBindings).filter(([path, expected]) => hash(read(path)) !== expected).map(([path]) => path).sort();
assert.deepEqual(pending, ['rora-frontend/src/blocks/features/settingsBlock.jsx', 'rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx']);
const request = json('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json');
for (const [path, entry] of Object.entries(request.files)) { assert.equal(hash(read(path)), entry.required); assert.equal(entry.current, legal.sourceBindings[path]); }
for (const dir of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(json(dir + '/vercel.json').git.deploymentEnabled, false);
assert.equal(git('diff', '--name-only', base, '--', 'backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios', 'rora-frontend/android', 'rora-frontend/package.json', 'rora-frontend/package-lock.json', 'docs/reports/platform-sweep-2026-10/android/social-ledger.md', 'docs/reports/platform-sweep-2026-10/android/findings.json'), '');
for (const path of ['backend-logic', 'shared', 'rora-admin-portal']) assert.equal(git('rev-parse', `HEAD:${path}`), git('rev-parse', `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318:${path}`));
const output = readFileSync(resolve(here, 'browser.txt'), 'utf8');
const browser = JSON.parse(output.match(/### Result\s+(\{[^\n]+\})/)[1]);
assert.deepEqual(browser, { checks: 65, external: 0, realApi: 0, errors: [] });
writeFileSync(resolve(here, 'browser-results.json'), JSON.stringify(browser, null, 2) + '\n');
const tests = readFileSync(resolve(here, 'node-tests.txt'), 'utf8');
assert.match(tests, /pass 45/); assert.match(tests, /fail 0/);
const before = readFileSync(resolve(here, 'before.txt'), 'utf8');
assert.match(before, /pass 41/); assert.match(before, /fail 4/);
assert.equal(readFileSync(resolve(here, 'lint.txt'), 'utf8').trim(), '');
const paths = git('diff', '--name-only', base, '--', 'rora-frontend/src').split('\n').filter(Boolean);
assert.equal(paths.length, 3);
assert(paths.every(path => path.includes('/showcase/') && !Object.hasOwn(legal.sourceBindings, path)));
const screenshot = 'cs1-showcase-refusal.png';
copyFileSync(resolve(root, 'output/playwright', screenshot), resolve(here, screenshot));
const result = {
  status: 'Showcase CS-1 refusal subset passes source and isolated fixtures; overall CS-1 client work remains partial',
  base, inputHashes: inputs, fixture: { version: 'cs1-scan-2026-10-30.1', source: fixtureSource, path: fixturePath, sha256: fixtureSha, use: 'fixture only; not incorporated or deployed' },
  fixedUnverified: ['PS-SAFE-API-906 Showcase image upload/composer subset'],
  before: { pass: 41, fail: 4 }, nodeTests: { pass: 45, fail: 0 }, browser, lint: { files: 4, errors: 0, warnings: 0 },
  screenshots: { [screenshot]: hash(readFileSync(resolve(here, screenshot))) },
  legal: { total: Object.keys(legal.sourceBindings).length, matching: Object.keys(legal.sourceBindings).length - pending.length, pending, activationAllowed: false, cumulativeRequestFiles: Object.keys(request.files).length, newBindingChangesThisTurn: 0 },
  build: 'Not run. Prior #1432 ordinary integrity failure on these same two bindings carries; no new build claim or bypass. Server-owned candidate prerequisite pending.',
  changedFiles: Object.fromEntries(paths.map(path => [path, hash(read(path))])),
  lockSha256: hash(read('rora-frontend/package-lock.json')),
  deployGuards: 'three git.deploymentEnabled=false', serverIncorporation: 'none; backend/shared/admin still 1bc24f8a',
  mainUiTouched: 'none', phone: 'untouched; no physical evidence', socialLedgerDelta: 0,
};
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ status: result.status, nodeTests: result.nodeTests, browser, legal: result.legal }) + '\n');
