// Offline publication integrity. Runtime behavior is covered by the linked
// isolated tests and real-image proof; this verifier never calls a service.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity, assertLegalReleaseReady } from '../../../../../shared/legal/releaseGuard.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const input = '2739c3428e54a94cfb33c2b6cf9633c10a312d5f';
const prefix = 'docs/reports/main-batch4/';
const evidence = prefix + 'server/evidence/';
const read = p => fs.readFileSync(new URL(p, 'file://' + root));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root });
const pins = {
  [prefix + 'contracts.md']: '41637d4258154b17e9b690e5bacaada67797bf04ed7235748b550e7328c9a65e',
  [prefix + 'server/attachment-limits.md']: 'c7ef56e6933811003a142e08df1ae4344fc48bc115dc38c546e3dc6e04795cf9',
  [prefix + 'server/attachment-contract.json']: 'c94f8b251063d93354fcb18d119108289d5924f4765d168d84cda17ec90fc394',
  [evidence + 'attachment-limits-verification.json']: '516fb79b6056dd4c6549887d926ffe687f79c51cf11c797bfe267b689965ebd1',
  [evidence + 'attachment-limits-live.json']: '35f77b945d4f794c2d6f566a45664618a37b3e79d47ca3a1bcfc26d9bb11406c',
  [evidence + 'attachment-limits-tests.txt']: '9920ce01b436d377fa0332b14413d8b2f1531388ef9c89d62eef1524eaf561f6',
  [evidence + 'attachment-limits-legal.json']: 'a972851f4fd57501cf346b6dc0510af3ee2e8768843a88dbdb75385ad6fc8a1b',
};
for (const [p, digest] of Object.entries(pins)) assert.equal(sha(git('show', `${input}:${p}`)), digest, p);
git('merge-base', '--is-ancestor', input, 'HEAD');
git('diff', '--quiet', input, '--', 'rora-frontend', 'infra', 'embed-worker');
assert.deepEqual(git('diff', '--name-only', input, '--', 'shared').toString().trim().split('\n'), ['shared/legal/release.json']);

const runtime = ['imageUploadWorker.mjs', 'stagedMediaUpload.js', 'uploadByteLimits.js', 'uploadBytes.js'];
const hashes = Object.fromEntries(runtime.map(name => ['backend-logic/shared/' + name, sha(read('backend-logic/shared/' + name))]));
for (const p of Object.keys(hashes)) execFileSync(process.execPath, ['--check', p], { cwd: root });
const proof = JSON.parse(read(evidence + 'message-attachment-image-proof.json'));
assert.equal(proof.passed, true);
assert.equal(proof.inputBytes, 50_000_000);
assert(proof.normalizedBytes > 12 * 1024 * 1024 && proof.normalizedBytes <= 50_000_000);
assert.equal(proof.stagedBytes, proof.normalizedBytes);
assert.equal(proof.stagedSha256, proof.normalizedSha256);
assert.equal(proof.decoded.sha256, proof.decoded.expectedSha256);
assert.equal(proof.networkCalls, 0);
for (const name of runtime) assert.equal(proof.runtimeSha256[name], hashes['backend-logic/shared/' + name]);

const contract = JSON.parse(read(prefix + 'server/attachment-contract.json'));
assert.equal(contract.targetPerFileBytes, 50_000_000);
assert.equal(contract.processingFoundation.imageInputBudgetBytes, 62_914_560);
assert.equal(contract.processingFoundation.httpRouteAvailable, false);
assert.equal(contract.deployed50MbSupport, false);
assert.equal(contract.surfaces.mainAndLookIntoDm.currentPerFileBytes, 12_582_912);
assert.equal(contract.surfaces.lookIntoChannelHub.currentPerFileBytes, 10_485_760);
const logs = read(evidence + 'message-attachment-resumed-tests.txt').toString();
assert.match(logs, /Tests\s+29 passed \(29\)/);
assert.match(logs, /ℹ pass 35/);
assert.match(logs, /ℹ pass 1\n/);

const release = assertLegalArtifactIntegrity({ verifySources: true });
const oldRelease = JSON.parse(git('show', `${input}:shared/legal/release.json`));
assert.equal(release.activationAllowed, false);
assert.equal(Object.keys(release.sourceBindings).length, 307);
const { sourceBindings: oldBindings, ...oldFields } = oldRelease;
const { sourceBindings: newBindings, ...newFields } = release;
assert.deepEqual(newFields, oldFields);
for (const [p, digest] of Object.entries(oldBindings)) if (!(p in hashes)) assert.equal(newBindings[p], digest, p);
for (const [p, digest] of Object.entries(hashes)) assert.equal(newBindings[p], digest, p);
let activationIssues = [];
try { assertLegalReleaseReady({ forCollection: false, verifySources: true }); }
catch (error) { activationIssues = error.issues; }
assert(!activationIssues.some(issue => issue.startsWith('source_')));

const files = [...Object.keys(hashes), 'shared/legal/release.json', prefix + 'server/attachment-contract.json',
  'backend-logic/tests/helpers/messageAttachmentFixtures.mjs', 'backend-logic/tests/mainBatch4MessageBytes.test.mjs',
  'backend-logic/tests/mainBatch4MessageStaging.test.mjs', 'backend-logic/tests/mainBatch4ImageQueue.test.mjs',
  evidence + 'message-attachment-resumed-tests.txt', evidence + 'message-attachment-image-proof.mjs',
  evidence + 'message-attachment-image-proof.json'];
const result = {
  atUtc: new Date().toISOString(), input, passed: true, inputArtifactPins: pins,
  implementationCommit: git('log', '-1', '--format=%H', '--', 'backend-logic/shared/uploadBytes.js').toString().trim(),
  backendTree: git('rev-parse', 'HEAD:backend-logic').toString().trim(),
  sharedTree: git('rev-parse', 'HEAD:shared').toString().trim(),
  runtimeSha256: hashes, fileSha256: Object.fromEntries(files.map(p => [p, sha(read(p))])),
  focusedTests: { vitest: 29, nodeConsumers: 36, total: 65 },
  validImageProof: { inputBytes: proof.inputBytes, normalizedBytes: proof.normalizedBytes, decodedPixels: proof.decoded.pixels },
  legal: { bindingCount: 307, activationAllowed: false, unchangedPriorBindings: 303, activationIssues },
  unchangedTrees: Object.fromEntries(['rora-frontend', 'infra', 'embed-worker'].map(p => [p, git('rev-parse', `HEAD:${p}`).toString().trim()])),
  httpRouteAvailable: false, deployed50MbSupport: false,
};
fs.writeFileSync(new URL('./message-attachment-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, inputPins: 7, focusedTests: 65, bindings: 307, activationAllowed: false }) + '\n');
