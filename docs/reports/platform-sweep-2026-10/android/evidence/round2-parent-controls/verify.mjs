import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const base = 'dcef355086aa84f4c830f3c55e61d3a92f11d4a2';
const dir = 'docs/reports/platform-sweep-2026-10/android';
const evidence = `${dir}/evidence/round2-parent-controls`;
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
assert.equal(git('rev-parse', 'HEAD').toString().trim(), base, 'pre-commit verifier');
assert.equal(git('branch', '--show-current').toString().trim(), 'android/platform-sweep');
const inputs = {
  'round2-parent-link.md': '32034f93d6dc939ad7170def50a2105bba6176318f401e8e7b8347bb2a021a5c',
  'evidence/round2-parent-link/verification.json': '0b7d20d1401dfb76e6b62ec98444a15cf82ffc626b70d16efec6eed2d8785fb1',
  'context.md': 'e621a1ac895b86ed2c2883c3a684e607f27571c00f9489f0fbed553beb85532c',
};
for (const [path, hash] of Object.entries(inputs)) assert.equal(sha(git('show', `${base}:${dir}/${path}`)), hash);
const contract = { commit: 'c6ec95a57d9ede111ed78eb080e7f5b8e0423c09', sha256: '0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60' };
assert.equal(sha(readFileSync(`${dir}/evidence/round2-parent-link/parent-link-contract.json`)), contract.sha256);
assert.equal(sha(git('show', `${contract.commit}:docs/reports/platform-sweep-2026-10/server/contracts/parent-link-contract.json`)), contract.sha256);
git('merge-base', '--is-ancestor', contract.commit, 'origin/server/platform-sweep');
const release = read('shared/legal/release.json'), request = read(`${dir}/legal-binding-request.json`);
const originalRequest = JSON.parse(git('show', `7f1d6b11372b9754d3654a72270c2ae6a95df90b:${dir}/legal-binding-request.json`));
const serverRelease = JSON.parse(git('show', 'e331b26c982c52a6def02e1a09d807e565bef904:shared/legal/release.json'));
const mismatches = Object.entries(release.sourceBindings).filter(([path, hash]) => sha(readFileSync(path)) !== hash).map(([path]) => path).sort();
assert.equal(Object.keys(release.sourceBindings).length, 349); assert.equal(mismatches.length, 8);
assert.deepEqual(mismatches, Object.keys(request.files).sort());
for (const [path, hashes] of Object.entries(request.files)) {
  assert.equal(sha(readFileSync(path)), hashes.required); assert.equal(release.sourceBindings[path], hashes.current);
}
for (const [path, hashes] of Object.entries(originalRequest.files)) {
  assert.deepEqual(request.files[path], hashes); assert.equal(serverRelease.sourceBindings[path], hashes.required);
}
assert.equal(release.activationAllowed, false); assert.equal(serverRelease.activationAllowed, false);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(path => [path, read(`${path}/vercel.json`).git.deploymentEnabled]));
assert(Object.values(guards).every(value => value === false));
for (const path of ['findings.json', 'social-ledger.md']) assert.equal(sha(readFileSync(`${dir}/${path}`)), sha(git('show', `${base}:${dir}/${path}`)));
const originalUntracked = read(`${dir}/evidence/round2-client-candidate/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split('\n').filter(line => line.startsWith('?? ')).map(line => line.slice(3));
assert.deepEqual(untracked.filter(path => originalUntracked.includes(path)), originalUntracked);
assert(untracked.every(path => originalUntracked.includes(path) || path.startsWith(`${evidence}/`)));
const staged = git('diff', '--cached', '--name-only').toString().trim().split('\n').filter(Boolean);
assert(staged.every(path => path.startsWith(`${dir}/`) || path.startsWith('rora-frontend/src/main/settings/')
  || path.startsWith('rora-frontend/tests/fixtures/platform-sweep-parent-') || path === 'rora-frontend/tests/fixtures/parent-controls-data.mjs'));
for (const path of staged) assert.equal(sha(git('show', `:${path}`)), sha(readFileSync(path)), `staged bytes: ${path}`);
const product = staged.filter(path => path.startsWith('rora-frontend/src/') && !path.endsWith('.test.mjs'));
assert.equal(product.length, 6);
const browser = JSON.parse(readFileSync(`${evidence}/browser.txt`, 'utf8').split('\n').find(line => line.startsWith('{"checks"')));
assert.equal(browser.checks, 47); assert.equal(browser.realApi, 0); assert.equal(browser.external, 0); assert.deepEqual(browser.pageErrors, []);
assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /pass 28/); assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /fail 0/);
assert(readFileSync(`${evidence}/lint.txt`, 'utf8').trim().split('\n').every(line => line.startsWith('npm notice run')));
const lifecycleBrowser = JSON.parse(readFileSync(`${evidence}/lifecycle-browser.txt`, 'utf8').split('\n').find(line => line.startsWith('{"checks"')));
assert.equal(lifecycleBrowser.checks,53); assert.equal(lifecycleBrowser.external,0); assert.equal(lifecycleBrowser.realApi,0); assert.deepEqual(lifecycleBrowser.pageErrors,[]);
assert.equal(request.boundFilesFinal,true);
assert.deepEqual(request.files, JSON.parse(git('show', `${base}:${dir}/legal-binding-request.json`)).files);
assert(!product.some(path => Object.hasOwn(release.sourceBindings,path)), 'no bound source edits');
const fixture = readFileSync('rora-frontend/tests/fixtures/platform-sweep-parent-link.jsx', 'utf8');
assert(fixture.includes('!import.meta.env.DEV')); assert(fixture.includes("location.hostname !== '127.0.0.1'"));
assert(readFileSync('rora-frontend/tests/fixtures/platform-sweep-parent-link.vite.mjs', 'utf8').includes("env.command !== 'serve'"));
const receipt = {
  execution: 'android-mvvgflqd-z3z9k.a1', task: 'android-fix-continue', source: 'containing client-work commit', base,
  inputHashes: inputs, consumedInboxThrough: 1367, contract,
  incorporatedServer: 'eeb1531515f5dc205f9dce9e617fa4d8968caf42',
  priorClientContractPass: { seq: 1362, source: '7f1d6b11372b9754d3654a72270c2ae6a95df90b', evidenceCommit: 'e331b26c982c52a6def02e1a09d807e565bef904', appliesToThisDelta: false },
  facets: { 'PS-AGE-API-904': 'controls/time-use client source/fixture implemented; heartbeat/423/data/events/invalidation and live proof remain' },
  tests: { node: { pass: 28, fail: 0 }, browser, lifecycleBrowser, lint: { files: 10, errors: 0, warnings: 0 } },
  sourceHashes: Object.fromEntries(product.map(path => [path, sha(git('show', `:${path}`))])),
  boundFilesFinal: true, boundSourceEdits: [], bindingsChecked: 349, mismatches, originalSixUnchangedAndPresentInServer: true, guards, activationAllowed: false,
  evidenceHashes: Object.fromEntries(['browser.txt', 'lifecycle-browser.txt', 'node.txt', 'lint.txt', 'platform-sweep-parent-controls.png'].map(path => [path, sha(readFileSync(`${evidence}/${path}`))])),
  originalUntracked, socialLedgerDelta: 0, findingsUnchanged: true, skillsUsed: ['playwright'],
  buildAttempted: false, installAttempted: false, phoneAccess: false,
  proof: { I: '28 Node + 47 controls/53 lifecycle isolated actual-component/page assertions', C: 'exact contract, source, guards and binding checks', P2: 'none', D: 'none', O: 'none' },
};
writeFileSync(`${evidence}/verification.json`, JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ productFiles: product.length, nodePass: 28, browserPass: browser.checks, bindings: mismatches.length, originalUntracked: originalUntracked.length }) + '\n');
