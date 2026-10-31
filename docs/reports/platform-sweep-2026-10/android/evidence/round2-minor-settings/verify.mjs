import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const base = '86e0e009c5146044f3880556efdd11f15138ebb7';
const dir = 'docs/reports/platform-sweep-2026-10/android';
const evidence = `${dir}/evidence/round2-minor-settings`;
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
assert.equal(git('rev-parse', 'HEAD').toString().trim(), base);
assert.equal(git('branch', '--show-current').toString().trim(), 'android/platform-sweep');
const input = {
  'client-parity-1352-response.md': '266ae8ff42fc4b9591f15d11d128ef1f64e9064c6a82f72e66dbcc3fabe66ac1',
  'evidence/client-parity-1352/verification.json': '56438a981c2fb2c47c100979287c83bc16663458690c0b22f3c24a49188cd675',
  'context.md': '7664a7e0b91854e5bc1f860fc20c1a9db9f429e6136c288c952b39f7410dd84d',
};
for (const [path, hash] of Object.entries(input)) assert.equal(sha(git('show', `0208a5a1ec84e80eb5892ca2744828426b49d0dd:${dir}/${path}`)), hash);
const contracts = {
  'parent-link-contract.json': { commit: 'c6ec95a57d9ede111ed78eb080e7f5b8e0423c09', sha256: '0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60' },
  'minor-mode-contract.json': { commit: '8fedf215096827b3fe31c9ce4c220c582bb26534', sha256: '5a6bf45025e6cf12da50e14cb81e1b92e3a90f40da2eec9b0c52a6f76e900983' },
};
for (const [name, entry] of Object.entries(contracts)) {
  assert.equal(sha(readFileSync(`${evidence}/${name}`)), entry.sha256);
  assert.equal(sha(git('show', `${entry.commit}:docs/reports/platform-sweep-2026-10/server/contracts/${name}`)), entry.sha256);
  git('merge-base', '--is-ancestor', entry.commit, 'origin/server/platform-sweep');
}
const release = read('shared/legal/release.json');
const request = read(`${dir}/legal-binding-request.json`);
const oldRequest = JSON.parse(git('show', `${base}:${dir}/legal-binding-request.json`));
const mismatches = Object.entries(release.sourceBindings).filter(([path, expected]) => sha(readFileSync(path)) !== expected).map(([path]) => path).sort();
assert.equal(Object.keys(release.sourceBindings).length, 349);
assert.equal(mismatches.length, 7);
assert.deepEqual(mismatches, Object.keys(request.files).sort());
for (const [path, hashes] of Object.entries(request.files)) {
  assert.equal(sha(readFileSync(path)), hashes.required);
  assert.equal(release.sourceBindings[path], hashes.current);
}
for (const [path, hashes] of Object.entries(oldRequest.files)) assert.deepEqual(request.files[path], hashes);
assert.equal(release.activationAllowed, false);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(path => [path, read(`${path}/vercel.json`).git.deploymentEnabled]));
assert(Object.values(guards).every(value => value === false));
for (const path of ['findings.json', 'social-ledger.md']) assert.equal(sha(readFileSync(`${dir}/${path}`)), sha(git('show', `${base}:${dir}/${path}`)));
const originalUntracked = read(`${dir}/evidence/round2-client-candidate/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split('\n').filter(line => line.startsWith('?? ')).map(line => line.slice(3));
assert.deepEqual(untracked.filter(path => originalUntracked.includes(path)), originalUntracked);
assert(untracked.every(path => originalUntracked.includes(path) || path.startsWith(`${evidence}/`)));
const staged = git('diff', '--cached', '--name-only').toString().trim().split('\n').filter(Boolean);
assert(staged.every(path => path.startsWith(`${dir}/`) || path.startsWith('rora-frontend/src/main/settings/') || path.startsWith('rora-frontend/src/main/verseSettings/') || path.startsWith('rora-frontend/tests/fixtures/platform-sweep-minor-settings.')));
const product = staged.filter(path => path.startsWith('rora-frontend/src/'));
for (const path of product) assert.equal(sha(git('show', `:${path}`)), sha(readFileSync(path)), `staged source bytes: ${path}`);
const browser = JSON.parse(readFileSync(`${evidence}/browser.txt`, 'utf8').split(/\r?\n/).find(line => line.startsWith('{"checks"')));
assert.equal(browser.checks, 99); assert.equal(browser.realApi, 0); assert.equal(browser.external, 0);
assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /pass 7/);
assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /fail 0/);
assert.equal(readFileSync(`${evidence}/lint.txt`, 'utf8').trim(), '');
const snapshot = read(`${evidence}/preservation.json`);
assert.deepEqual(snapshot.accounts, [30]); assert.equal(snapshot.drafts, 5); assert.equal(snapshot.actions, 0); assert.equal(snapshot.mutations, 0);
assert.equal(snapshot.journalHash, '324e4d1d3315b157f006efafc5e7cd0dfa10f05f857464a910254de59bed7e89');
assert.equal(snapshot.workingHash, snapshot.journalHash);
const receipt = {
  execution: 'android-mvvbfhyg-jh60y.a2', task: 'android-fix-continue', source: 'containing client-work commit', base,
  inputHashes: input, priorAttemptHandoffVerified: 1356, consumedInboxThrough: 1358,
  incorporatedServer: 'eeb1531515f5dc205f9dce9e617fa4d8968caf42', contracts,
  facets: { 'PS-SAFE-API-014': 'settings client source/fixture implemented', 'PS-AGE-API-904': 'teen-side lock consumer source/fixture implemented; parent-link screens remain' },
  tests: { node: { tests: 7, pass: 7, fail: 0 }, browser, lint: { files: 10, errors: 0, warnings: 0 } },
  bindingsChecked: 349, mismatches, originalSixRequestsUnchanged: true, guards, activationAllowed: false,
  sourceHashes: Object.fromEntries(product.map(path => [path, sha(git('show', `:${path}`))])),
  evidenceHashes: Object.fromEntries(['browser.txt', 'node.txt', 'lint.txt', 'preservation.json', 'main-privacy-390.png'].map(path => [path, sha(readFileSync(`${evidence}/${path}`))])),
  originalUntracked, socialLedgerDelta: 0, findingsUnchanged: true, skillsUsed: ['rora-android-phone', 'playwright'],
  buildAttempted: false, installAttempted: false, phoneReadOnly: true,
  proof: { I: '7 Node + 99 isolated actual-hook/page checks', C: 'exact fixtures, source, bindings and preservation checks', P2: 'no interaction proof', D: 'none', O: 'none' },
};
writeFileSync(`${evidence}/verification.json`, JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ productFiles: product.length, nodePass: 7, browserPass: browser.checks, bindings: mismatches.length, originalUntracked: originalUntracked.length, originalSixRequestsUnchanged: true }) + '\n');
