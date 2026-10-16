// Offline source/evidence publication audit; no application or network writes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity, assertLegalReleaseReady } from '../../../../../shared/legal/releaseGuard.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const input = 'cd5a0dc38237317cdf479250c024aa4e3f9cdf96';
const prefix = 'docs/reports/main-batch4/';
const evidence = prefix + 'server/evidence/';
const read = p => fs.readFileSync(root + p);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root });
const pins = {
  [prefix + 'contracts.md']: '5bbf5c400f3ba542f6f23f08da1674323f090428806b456e9d4d0132c6a20336',
  [prefix + 'server/message-attachment-bytes.md']: 'bbfe0f74e85f5bf6d16553ce972b602607bfbfeca7a55b83562e40bba3e1461b',
  [prefix + 'server/attachment-contract.json']: '2729d8397e08b3c16d7755a5cd1f0482701fda243b889ebce61810aaca21d97f',
  [evidence + 'message-attachment-verification.json']: '173d4eb4a8ceaaa8380315b0a19f00091876f16bf6638f5834f8ed2db4a2fec4',
  [evidence + 'message-attachment-image-proof.json']: '6a7008a9af8bb19ef75af49b5f2f71b1da1e3338f10557b2247fa935590e455e',
  [evidence + 'message-attachment-resumed-tests.txt']: '9dd6cdd54589debeafd0e2be00a52180be9492de4fead89e1ec01d7f6ace95a5',
  [prefix + 'index.md']: '12ffef4b50f257bdbb5aacbf0a1589b335ad12ee9f3cf882d219a7c5eda48d7e',
};
for (const [p, digest] of Object.entries(pins)) assert.equal(sha(git('show', `${input}:${p}`)), digest, p);
git('merge-base', '--is-ancestor', input, 'HEAD');
git('diff', '--quiet', input, '--', 'rora-frontend', 'infra', 'embed-worker');
const runtime = ['backend-logic/middlewares/messageUploadTransport.js', 'backend-logic/roraArch/mainController.js', 'backend-logic/verseArch/channelHub/attachments/attachmentRoutes.js'];
const tests = ['backend-logic/tests/chatAttachmentLimits.test.mjs', 'backend-logic/tests/mainBatch4UploadTransport.test.mjs'];
assert.deepEqual(git('diff', '--name-only', input, '--', 'backend-logic').toString().trim().split('\n').sort(), [...runtime, ...tests].sort());
assert.deepEqual(git('diff', '--name-only', input, '--', 'shared').toString().trim().split('\n'), ['shared/legal/release.json']);
const hashes = Object.fromEntries(runtime.map(p => [p, sha(read(p))]));
const resume = JSON.parse(read(evidence + 'upload-transport-resume.json'));
assert.deepEqual(hashes, resume.preservedRuntimeSha256);
for (const p of runtime) execFileSync(process.execPath, ['--check', p], { cwd: root });

const contract = JSON.parse(read(prefix + 'server/attachment-contract.json'));
assert.equal(contract.targetPerFileBytes, 50_000_000);
assert.equal(contract.deployed50MbSupport, false);
assert.equal(contract.surfaces.mainAndLookIntoDm.currentPerFileBytes, 12_582_912);
assert.equal(contract.surfaces.lookIntoChannelHub.currentPerFileBytes, 10_485_760);
const transport = contract.transportFoundation;
assert.equal(transport.new50MbHttpRouteAvailable, false);
assert.equal(transport.perProcessActiveMultipartRequests, 2);
assert.equal(transport.perActorActiveMultipartRequests, 1);
assert.equal(transport.requestBodyTimeoutMs, 240_000);
for (const route of transport.currentRoutes) assert.equal(route.maxBodyBytes, route.perFileBytes * route.maxFiles + 1_048_576);
assert.equal(transport.internalStageParser.maxBodyBytes, 50_000_000 + 1_048_576);
assert.match(read(evidence + 'upload-transport-before.txt').toString(), /ℹ fail 3/);
assert.match(read(evidence + 'upload-transport-tests.txt').toString(), /ℹ pass 17\nℹ fail 0/);
assert.match(read(evidence + 'upload-transport-consumers.txt').toString(), /ℹ pass 31\nℹ fail 0/);
assert.match(read(evidence + 'upload-transport-hub-consumers.txt').toString(), /13 passed, 0 failed/);

const release = assertLegalArtifactIntegrity({ verifySources: true });
const old = JSON.parse(git('show', `${input}:shared/legal/release.json`));
const { sourceBindings: oldBindings, ...oldFields } = old;
const { sourceBindings: bindings, ...fields } = release;
assert.deepEqual(fields, oldFields);
assert.equal(release.activationAllowed, false);
assert.equal(Object.keys(bindings).length, 308);
for (const [p, digest] of Object.entries(oldBindings)) if (p !== runtime[1]) assert.equal(bindings[p], digest, p);
assert.equal(bindings[runtime[0]], hashes[runtime[0]]);
assert.equal(bindings[runtime[1]], hashes[runtime[1]]);
let activationIssues = [];
try { assertLegalReleaseReady({ forCollection: false, verifySources: false }); }
catch (error) { activationIssues = error.issues; }
assert(!activationIssues.some(issue => issue.startsWith('source_')));

const files = [...runtime, ...tests, 'shared/legal/release.json', prefix + 'contracts.md', prefix + 'index.md',
  prefix + 'server/upload-transport.md', prefix + 'server/attachment-contract.json',
  ...['before.txt', 'initial.txt', 'tests.txt', 'consumers.txt', 'hub-consumers.txt', 'resume.json'].map(suffix => evidence + 'upload-transport-' + suffix)];
const result = {
  atUtc: new Date().toISOString(), input, passed: true, inputArtifactPins: pins,
  implementationCommit: git('log', '-1', '--format=%H', '--', runtime[0]).toString().trim(),
  backendTree: git('rev-parse', 'HEAD:backend-logic').toString().trim(),
  sharedTree: git('rev-parse', 'HEAD:shared').toString().trim(),
  runtimeSha256: hashes, fileSha256: Object.fromEntries(files.map(p => [p, sha(read(p))])),
  focusedTests: { transport: 17, chatConsumers: 31, hubLifecycle: 13, total: 61 },
  baselineFailures: 3, actual50MbDecodeClaimedHere: false,
  legal: { bindingCount: 308, unchangedPriorBindings: 306, activationAllowed: false, activationIssues },
  unchangedTrees: Object.fromEntries(['rora-frontend', 'infra', 'embed-worker'].map(p => [p, git('rev-parse', `HEAD:${p}`).toString().trim()])),
  new50MbHttpRouteAvailable: false, deployed50MbSupport: false, serverComplete: false,
};
fs.writeFileSync(new URL('./upload-transport-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, inputPins: 7, focusedTests: 61, bindings: 308, activationAllowed: false }) + '\n');
