import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path).toString('utf8').replace(/^\uFEFF/, ''));
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const base = 'a7e56ba1b2b042c78a9209362d6d8c272d64ec85';
const fixtureSource = '60111dd39aab49edb06d8af276060040253514cf';
const fixturePath = 'docs/reports/platform-sweep-2026-10/server/contracts/cs1-scan-contract.json';
const contract = read('docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/cs1-scan-contract.json');
assert.equal(hash(contract), 'a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa');
assert.equal(hash(execFileSync('git', ['show', `${fixtureSource}:${fixturePath}`], { cwd: root })), hash(contract));
assert.equal(JSON.parse(contract).version, 'cs1-scan-2026-10-30.1');
const legal = json('shared/legal/release.json');
assert.equal(legal.activationAllowed, false);
const mismatch = Object.entries(legal.sourceBindings).filter(([path, expected]) => hash(read(path)) !== expected).map(([path]) => path);
assert.deepEqual(mismatch.sort(), ['rora-frontend/src/blocks/features/settingsBlock.jsx', 'rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx'].sort());
const requestPath = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json';
const request = json(requestPath);
if (process.argv.includes('--update-request')) {
  request.base = base;
  for (const [path, entry] of Object.entries(request.files)) {
    entry.current = legal.sourceBindings[path]; entry.required = hash(read(path));
  }
  request.candidate = 'containing client-work commit; CS-1 Reader and visual refusals';
  request.boundFilesFinal = false;
  request.status = 'Six of eight hashes match; two contract-required CS-1 settings edits pending the cumulative client-source refresh.';
  request.instruction = 'Intermediate client-work only: do not refresh yet. Carry this cumulative eight-file request to the next client-source; preserve unrelated bindings and activationAllowed=false. Remaining CS-1 consumers may require another bound edit.';
  writeFileSync(resolve(root, requestPath), JSON.stringify(request, null, 2) + '\n');
}
for (const [path, entry] of Object.entries(request.files)) { assert.equal(hash(read(path)), entry.required); assert.equal(entry.current, legal.sourceBindings[path]); }
for (const dir of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(json(dir + '/vercel.json').git.deploymentEnabled, false);
assert.equal(git('diff', '--name-only', base, '--', 'backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios', 'rora-frontend/package-lock.json', 'docs/reports/platform-sweep-2026-10/android/social-ledger.md', 'docs/reports/platform-sweep-2026-10/android/findings.json'), '');
const prefix = 'docs/reports/platform-sweep-2026-10/android/evidence/cs1-reader-visuals/';
const output = read(prefix + 'browser-complete.txt').toString('utf8');
const browser = JSON.parse(output.match(/### Result\s+(\{[^\n]+\})/)[1]);
assert.deepEqual(browser, { checks: 116, errors: [], external: 0, realApi: 0 });
writeFileSync(resolve(here, 'browser-results.json'), JSON.stringify(browser, null, 2) + '\n');
assert.match(read(prefix + 'node-focused.txt').toString('utf8'), /pass 32/);
assert.match(read(prefix + 'node-focused.txt').toString('utf8'), /fail 0/);
assert.match(read(prefix + 'reader-back.txt').toString('utf8'), /pass 3/);
assert.match(read(prefix + 'reader-back.txt').toString('utf8'), /fail 0/);
assert.match(read(prefix + 'channel-contract.txt').toString('utf8'), /passed \(3\/3\)/);
assert.equal(read(prefix + 'lint.txt').toString('utf8').trim(), '');
const preservation = json(prefix + 'preservation.json'), previous = json('docs/reports/platform-sweep-2026-10/android/evidence/r3-media-baseline/preservation-final.json');
assert.deepEqual(preservation.accounts, [30]);
assert.equal(preservation.journalHash, previous.journalHash);
assert.deepEqual(preservation.rows, previous.rows);
for (const name of ['connect.sid', 'XSRF-TOKEN', 'rora_push_install']) assert.equal(preservation.cookies.find(c => c.name === name)?.valueHash, previous.cookies.find(c => c.name === name)?.valueHash);
const phone = json(prefix + 'phone-final-status.json');
assert.equal(phone.lock, null); assert.ok(!phone.forwards);
assert.equal(phone.rora.versionName, '1.0.0'); assert.equal(phone.rora.versionCode, '2');
const paths = git('diff', '--name-only', base, '--', 'rora-frontend/src').split('\n').filter(Boolean);
assert.equal(paths.length, 12);
for (const path of paths) assert.ok(!read(path).toString('utf8').includes('platform-sweep-cs1'), `no product fixture import: ${path}`);
assert.match(read('rora-frontend/tests/fixtures/platform-sweep-cs1-reader-visuals.jsx').toString('utf8'), /!import.meta.env.DEV/);
const result = { status: 'pass', base, fixtureSource, contractSha256: hash(contract), proof: 'source and isolated fixture; phone preservation read only',
  nodeTests: 35, channelContractChecks: 3, browser, legalBindings: { total: Object.keys(legal.sourceBindings).length, match: Object.keys(legal.sourceBindings).length - mismatch.length, pending: mismatch },
  cumulativeBindings: Object.keys(request.files).length, boundFilesFinal: false, guardedBuild: 'not run; progress chunk with two known binding mismatches',
  preservation: { account: 30, drafts: preservation.drafts, actions: preservation.actions, mutations: preservation.mutations, journalHash: preservation.journalHash, rowAndSessionHashesMatch: true,
    apkSha256: '46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b', installedSource: 'ccee4b3f', install: false, phoneLockReleased: true },
  locks: Object.fromEntries(['rora-frontend/package-lock.json', 'backend-logic/package-lock.json'].map(path => [path, hash(read(path))])),
  changedProductFiles: Object.fromEntries(paths.map(path => [path, hash(read(path))])),
  limits: ['Remaining Main/Aesthetic/Showcase composers and Verse DM/Look Into refusal consumption need continuation',
    'Main profile and Channel Hub host presentation are source-traced; their changed safe-copy dependencies have fixture coverage, not a new full editor pass',
    'No later server source incorporated; no product physical/live/independent verification', 'No install/build/deploy/env change/social action',
    'Canonical PS-SAFE-API-906 remains open; partial client implementation'] };
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ status: result.status, nodeTests: result.nodeTests, browser, legalBindings: result.legalBindings, changedProductFiles: paths }) + '\n');
