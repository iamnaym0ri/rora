import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const dir = 'docs/reports/platform-sweep-2026-10/android';
const evidence = `${dir}/evidence/round2-client-candidate`;
const input = '9f0c90a8a142619e376b56049ce9ee2af702a44f';
const retryBase = '7249896a150e8c71e2ac1cfa8e5671db00a185c6';
const reviewBase = 'b5c927f4e56ee2451500688119f70fa7439c4abb';
const server = 'eeb1531515f5dc205f9dce9e617fa4d8968caf42';
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = file => hash(readFileSync(file));
const read = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const inputHashes = {
  'round2-held-legacy-comments.md': '494428020e7720cb247f1533f45ed5b9d2ccc264f422e8b8d0226b37b7c6b3e5',
  'evidence/round2-held-legacy-comments/verification.json': 'a62682bb4255df38c254d6d6b38b511b2698a8e3227484fb2ce6a7adc6339b0c',
  'context.md': '79e49e92eb2b70a685aac9771d2dddd2d99f0a92c4eabb124bebc462f33e328d',
  'legal-binding-request.json': 'b5694df5b5537a6f0d4fddba7a861af3415235a8623cbf9bfa199c13ed691878',
};
for (const [file, expected] of Object.entries(inputHashes)) assert.equal(hash(git('show', `${input}:${dir}/${file}`)), expected, file);
assert.equal(git('diff', '--name-only', 'ccee4b3f', reviewBase, '--', 'rora-frontend').toString().trim(), '');
assert.equal(git('diff', '--name-only', server, 'HEAD', '--', 'backend-logic', 'rora-admin-portal', 'shared', 'docs/reports/platform-sweep-2026-10/server').toString().trim(), '');
assert.equal(git('diff', '--name-only', reviewBase, 'HEAD', '--', 'rora-frontend/ios').toString().trim(), '');
for (const file of ['social-ledger.md', 'findings.json']) assert.equal(fileHash(`${dir}/${file}`), hash(git('show', `${retryBase}:${dir}/${file}`)));
const release = read('shared/legal/release.json'), request = read(`${dir}/legal-binding-request.json`);
assert.equal(release.activationAllowed, false);
const mismatches = Object.entries(release.sourceBindings).filter(([file, expected]) => fileHash(file) !== expected).map(([file]) => file).sort();
assert.deepEqual(mismatches, Object.keys(request.files).sort()); assert.equal(mismatches.length, 6);
for (const [file, expected] of Object.entries(request.files)) {
  assert.equal(expected.current, release.sourceBindings[file]); assert.equal(expected.required, fileHash(file));
}
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(name => [name, read(`${name}/vercel.json`).git.deploymentEnabled]));
assert(Object.values(guards).every(value => value === false));
assert.equal(read(`${evidence}/node-test-files.json`).length, 130);
const finalOutput = readFileSync(`${evidence}/node-tests-final.txt`, 'utf8');
for (const fact of ['tests 1007', 'pass 1003', 'fail 0', 'skipped 4']) assert(finalOutput.includes(fact));
const lint = read(`${evidence}/lint.json`); assert.equal(lint.length, 11);
assert(lint.every(row => row.errorCount === 0 && row.warningCount === 0));
const build = readFileSync(`${evidence}/build.txt`, 'utf8');
assert(build.includes('9813/9813 passed')); assert(build.includes('0 modules transformed'));
assert.deepEqual([...build.matchAll(/source_mismatch:([^\r\n]+)/g)].map(match => match[1]).sort(), mismatches);
const changedFiles = [...new Set([
  ...git('diff', '--name-only', reviewBase, 'HEAD', '--', 'rora-frontend').toString().trim().split('\n'),
  ...git('diff', '--name-only', 'HEAD', '--', 'rora-frontend').toString().trim().split('\n'),
])].filter(Boolean).sort();
const clientHashes = Object.fromEntries(changedFiles.map(file => [file, existsSync(file) ? fileHash(file) : null]));
const reports = readdirSync(dir).filter(file => /^round2-.*\.md$/.test(file) && !['round2-client-candidate.md', 'round2-idle-1342.md'].includes(file)).sort().map(file => {
  const path = `${dir}/${file}`, receipt = `${dir}/evidence/${file.slice(0, -3)}/verification.json`;
  return { path, commit: git('log', '-1', '--format=%H', '--', path).toString().trim(), sha256: fileHash(path),
    ...(existsSync(receipt) ? { receipt, receiptSha256: fileHash(receipt) } : {}) };
});
const failures = filename => readFileSync(`${evidence}/${filename}`, 'utf8').split(/\r?\ntest at /).slice(1).map(block => {
  const lines = block.split(/\r?\n/); return { location: lines[0], name: lines[1].replace(/ \([\d.]+ms\)$/, '') };
});
const before = failures('node-tests.txt'), baseline = failures('baseline-tests.txt');
assert.equal(before.length, 24); assert.equal(baseline.length, 13);
const proof = {
  execution: 'android-mvv8xwq1-qn3hj.a2', source: 'containing commit', input, retryBase, reviewBase, incorporatedServer: server,
  candidateScope: 'cumulative client before 904/014 delta; source review only, build blocked by exact six bindings',
  inputHashes, clientHashes, historicalReports: reports,
  current: { node: { files: 130, tests: 1007, pass: 1003, fail: 0, skipped: 4, skippedReason: 'macOS/Xcode-only iOS native proofs' },
    correctedTests: { initialFailures: before, reproducedBaselineFailures: baseline, focusedPass: 124, productChanged: false, retiredThisTurn: 0 },
    lint: { files: 11, errors: 0, warnings: 0 },
    ordinaryBuild: { permittedByCheckGo: true, isolationFiles: 17, contractsPass: 18, freezePass: 9813, transformedModules: 0, result: 'legal_artifact_mismatch', mismatches, artifact: null } },
  phone: { evidence: 'read-only observation/js-inspection, not touch or fresh authentication/signing proof', at: '2026-10-30T18:13:07.821Z',
    foreground: true, route: '/main/messages', journalAccountNamespaces: [30], drafts: 5, actions: 0, mutations: 0,
    journalHash: '324e4d1d3315b157f006efafc5e7cd0dfa10f05f857464a910254de59bed7e89',
    apkSha256: '46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b', version: '1.0.0+2', install: false, input: false, forwardsRetained: false },
  guards, activationAllowed: false, originalUntracked: read(`${dir}/evidence/round2-held-legacy-comments/verification.json`).proof.C.originalUntracked,
  socialLedgerSha256: fileHash(`${dir}/social-ledger.md`), socialLedgerDelta: 'none', skills: ['rora-android-phone'],
  limitations: ['904/014 client delta follows consumable Round 2 server-source', 'six bindings require server refresh before ordinary build/install',
    'server client-contract and iMac client-parity pending', 'A16/iPhone/current artifact/live verification pending', 'O-15 provider and Round 3 store records remain owner prerequisites'],
};
proof.evidenceHashes = Object.fromEntries(readdirSync(evidence).filter(name => name !== 'verification.json').map(name => [`${evidence}/${name}`, fileHash(`${evidence}/${name}`)]));
for (const name of ['round2-client-candidate.md', 'context.md', 'legal-binding-request.json', 'report.md']) proof.evidenceHashes[`${dir}/${name}`] = fileHash(`${dir}/${name}`);
writeFileSync(`${evidence}/verification.json`, JSON.stringify(proof, null, 2) + '\n');
process.stdout.write(JSON.stringify({ clientFiles: changedFiles.length, historicalReports: reports.length, node: proof.current.node, legalMismatches: mismatches.length, guards }) + '\n');
