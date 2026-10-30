import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const base = '205fe73832a4ac7b53de43302dd46e59bc8e299c';
const dir = 'docs/reports/platform-sweep-2026-10/android';
const evidence = `${dir}/evidence/round2-parent-link`;
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
assert.equal(git('rev-parse', 'HEAD').toString().trim(), base, 'pre-commit verifier');
assert.equal(git('branch', '--show-current').toString().trim(), 'android/platform-sweep');
const inputs = {
  'round2-minor-settings.md': 'eb629230e7399c3eeb782810319515146f3e79dffa2c2cc02d0a283c5229ce89',
  'evidence/round2-minor-settings/verification.json': '79540a70a014197d421b3cd015f8af53a00989ed061ee8b83a1d8be6fa7b9c4a',
  'context.md': 'f10439522722bb2e3cfb8501583eaced0a13ed6b5a0092850dbe61acf487b5e1',
};
for (const [path, hash] of Object.entries(inputs)) assert.equal(sha(git('show', `${base}:${dir}/${path}`)), hash);
const contract = { commit: 'c6ec95a57d9ede111ed78eb080e7f5b8e0423c09', sha256: '0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60' };
assert.equal(sha(readFileSync(`${evidence}/parent-link-contract.json`)), contract.sha256);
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
  || path === 'rora-frontend/src/main/MainShell.jsx' || path.startsWith('rora-frontend/tests/fixtures/platform-sweep-parent-link.')));
for (const path of staged) assert.equal(sha(git('show', `:${path}`)), sha(readFileSync(path)), `staged bytes: ${path}`);
const product = staged.filter(path => path.startsWith('rora-frontend/src/') && !path.endsWith('.test.mjs'));
assert.equal(product.length, 6);
const browser = JSON.parse(readFileSync(`${evidence}/browser.txt`, 'utf8').split('\n').find(line => line.startsWith('{"checks"')));
assert.equal(browser.checks, 53); assert.equal(browser.realApi, 0); assert.equal(browser.external, 0); assert.deepEqual(browser.pageErrors, []);
assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /pass 14/); assert.match(readFileSync(`${evidence}/node.txt`, 'utf8'), /fail 0/);
assert.equal(readFileSync(`${evidence}/lint.txt`, 'utf8').trim(), '');
const fixture = readFileSync('rora-frontend/tests/fixtures/platform-sweep-parent-link.jsx', 'utf8');
assert(fixture.includes('!import.meta.env.DEV')); assert(fixture.includes("location.hostname !== '127.0.0.1'"));
assert(readFileSync('rora-frontend/tests/fixtures/platform-sweep-parent-link.vite.mjs', 'utf8').includes("env.command !== 'serve'"));
const receipt = {
  execution: 'android-mvvfqmc0-71s8g.a1', task: 'android-fix-continue', source: 'containing client-work commit', base,
  inputHashes: inputs, consumedInboxThrough: 1364, contract,
  incorporatedServer: 'eeb1531515f5dc205f9dce9e617fa4d8968caf42',
  priorClientContractPass: { seq: 1362, source: '7f1d6b11372b9754d3654a72270c2ae6a95df90b', evidenceCommit: 'e331b26c982c52a6def02e1a09d807e565bef904', appliesToThisDelta: false },
  facets: { 'PS-AGE-API-904': 'lifecycle client source/fixture implemented; controls/time/data/events/invalidation and live proof remain' },
  tests: { node: { pass: 14, fail: 0 }, browser, lint: { files: 10, errors: 0, warnings: 0 } },
  sourceHashes: Object.fromEntries(product.map(path => [path, sha(git('show', `:${path}`))])),
  bindingsChecked: 349, mismatches, originalSixUnchangedAndPresentInServer: true, guards, activationAllowed: false,
  evidenceHashes: Object.fromEntries(['browser.txt', 'node.txt', 'lint.txt', 'parent-link-contract.json', 'platform-sweep-parent-link-confirmation.png', 'platform-sweep-parent-link-confirmation-actions.png'].map(path => [path, sha(readFileSync(`${evidence}/${path}`))])),
  originalUntracked, socialLedgerDelta: 0, findingsUnchanged: true, skillsUsed: ['playwright'],
  buildAttempted: false, installAttempted: false, phoneAccess: false,
  proof: { I: '14 Node + 53 isolated actual-component/page assertions', C: 'exact contract, source, guards and binding checks', P2: 'none', D: 'none', O: 'none' },
};
writeFileSync(`${evidence}/verification.json`, JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ productFiles: product.length, nodePass: 14, browserPass: browser.checks, bindings: mismatches.length, originalUntracked: originalUntracked.length }) + '\n');
