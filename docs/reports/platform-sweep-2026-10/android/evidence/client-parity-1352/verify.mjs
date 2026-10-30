import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const dir = 'docs/reports/platform-sweep-2026-10/android';
const candidate = '7f1d6b11372b9754d3654a72270c2ae6a95df90b';
const review = 'cabe932ff3c7bf0094eed9008c5c0e773ff698c1';
const serverContext = 'b1b9a5c457d658d81e262d3778fb63e96b6fef14';
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const inputHashes = {
  'client-parity-7f1d6b11.md': '49540542a4951b26489ae0b3e5f2dab998bdc959452a9f49ea028e91ec31ca3a',
  'evidence/client-parity-7f1d6b11/verification.json': 'e3288e468b6ab1bd6b360b948151754f62d97b2bb9c723b8fa6ee3ba9a0c9975',
  'context.md': '107e4e6a78fa5d9770ae3edf8dd3cbb6fcc155fdcd545c97bee1cb00d7cbbb9b',
};
for (const [path, expected] of Object.entries(inputHashes)) {
  assert.equal(sha(git('show', `${review}:docs/reports/platform-sweep-2026-10/imac/${path}`)), expected);
}
const release = read('shared/legal/release.json');
const serverRelease = JSON.parse(git('show', `${serverContext}:shared/legal/release.json`));
const request = read(`${dir}/legal-binding-request.json`);
const mismatches = Object.entries(release.sourceBindings)
  .filter(([path, expected]) => sha(readFileSync(path)) !== expected).map(([path]) => path).sort();
assert.equal(Object.keys(release.sourceBindings).length, 349);
assert.deepEqual(mismatches, Object.keys(request.files).sort());
assert.equal(mismatches.length, 6);
const bindingEvidence = Object.fromEntries(Object.entries(request.files).map(([path, hashes]) => {
  assert.equal(sha(readFileSync(path)), hashes.required);
  assert.equal(release.sourceBindings[path], hashes.current);
  assert.equal(serverRelease.sourceBindings[path], hashes.current);
  return [path, { ...hashes, fetchedServerBinding: serverRelease.sourceBindings[path] }];
}));
assert.equal(release.activationAllowed, false);
assert.equal(serverRelease.activationAllowed, false);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist']
  .map(path => [path, read(`${path}/vercel.json`).git.deploymentEnabled]));
assert(Object.values(guards).every(value => value === false));
for (const path of ['legal-binding-request.json', 'findings.json', 'social-ledger.md']) {
  assert.equal(sha(readFileSync(`${dir}/${path}`)), sha(git('show', `${candidate}:${dir}/${path}`)));
}
const changed = git('diff', '--name-only', candidate).toString().trim().split('\n').filter(Boolean);
assert(changed.every(path => path.startsWith(`${dir}/`)), changed.join('\n'));
const originalUntracked = read(`${dir}/evidence/round2-client-candidate/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split('\n').filter(line => line.startsWith('?? ')).map(line => line.slice(3));
assert.deepEqual(untracked.filter(path => originalUntracked.includes(path)), originalUntracked);
assert(untracked.every(path => originalUntracked.includes(path) || path.startsWith(`${dir}/`)));
const preserved = ['legal-binding-request.json', 'findings.json', 'social-ledger.md'];
const documents = ['client-parity-1352-response.md', 'context.md', 'report.md', 'evidence/client-parity-1352/verify.mjs'];
const receipt = {
  execution: 'android-mvvb8tcf-k2zsx.a1', task: 'android-address-parity', source: 'containing documentation-only commit',
  candidate, review, serverContext, incorporatedServer: 'eeb1531515f5dc205f9dce9e617fa4d8968caf42',
  inputHashes, bindingsChecked: 349, bindingEvidence, guards, activationAllowed: false,
  requestUnchanged: true, productUnchanged: true, originalUntracked,
  evidenceHashes: Object.fromEntries([...preserved, ...documents].map(path => [path, sha(readFileSync(`${dir}/${path}`))])),
  disposition: 'PS-3.11 in_progress; no finding state change; server consumable binding refresh pending',
  proof: { C: 'input/source/binding/preservation checks only', I: 'prior candidate and reviewer tests carry; no rerun', P2: 'none', D: 'none', O: 'none' },
  socialLedgerDelta: 0, skillsUsed: [], buildAttempted: false, phoneAccessed: false,
};
writeFileSync(`${dir}/evidence/client-parity-1352/verification.json`, JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ reviewArtifactsVerified: 3, bindingsChecked: 349, mismatches: 6, serverBindingsStillStale: 6, productUnchanged: true, guards }) + '\n');
