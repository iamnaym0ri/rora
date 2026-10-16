import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { ATTACHMENT_RULES, checkAttachment } from '../../../../rora-frontend/src/main/messages/lib/attachmentTypes.js';
import { validateHubAttachmentStageReceipt } from '../../../../rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const start = 'e8c85a47f8292d510b580e2e02b9d6919cab3fee';
const implementation = 'a68d692bb6d586d37a6194676f12375ae8661d9a';
const input = '01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e';
const priorServer = '2739c3428e54a94cfb33c2b6cf9633c10a312d5f';
const suppliedArtifactsMatched = {
  'contracts.md': '999344cb34357759f98a1ebdad889e8b124da7c46d265b0ce210ecd8fbd9e569',
  'server/upload-transport.md': '6d30a16b1b5c057d15cedda74f24cbf5e1f8ff469bba333909ce64567d7941ab',
  'server/attachment-contract.json': '9b26ebf2d4ac7a3a823cfe4547a2abc92a511981dd7b95dbd2f776d2a4565ade',
  'server/evidence/upload-transport-verification.json': '77bdee01a0c153f620ae16010aab47cbe5513922d1f3af5c7485ac39d51c0dca',
  'server/evidence/upload-transport-tests.txt': '7ce305c75baf901593b938e33b3efb9ad306d0fbbc4236b18523581863a7e0f4',
  'server/evidence/upload-transport-resume.json': 'bb0972aad9ae0c4bcc7703ccfdde1e56ae3501a82a0bfe2724baf6a40809dddb',
  'index.md': '14ad3ac3de8afea3fa33125285a6c2fb14620337b38b559ade8293cd2b85fb1b',
};
for (const [file, hash] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/${file}`)), hash, file);
git('merge-base', '--is-ancestor', priorServer, input);
const contract = JSON.parse(git('show', `${input}:docs/reports/main-batch4/server/attachment-contract.json`));
assert.equal(contract.targetPerFileBytes, 50_000_000);
assert.equal(contract.inclusive, true);
assert.equal(contract.deployed50MbSupport, false);
assert.equal(contract.processingFoundation.httpRouteAvailable, false);
const transport = contract.transportFoundation;
assert.equal(transport.new50MbHttpRouteAvailable, false);
assert.equal(transport.perActorActiveMultipartRequests, 1);
assert.equal(transport.perProcessActiveMultipartRequests, 2);
assert.equal(transport.queueLength, 0);
assert.equal(transport.requestBodyTimeoutMs, 240_000);
assert.equal(transport.internalStageParser.perFileBytes, contract.targetPerFileBytes);
assert.equal(transport.internalStageParser.maxBodyBytes, 51_048_576);
assert.equal(contract.targetTransport.filesPerRequest, 1);
assert.equal(contract.targetTransport.concurrentUploadsPerComposer, 1);
assert.deepEqual(transport.currentRoutes.map(row => row.maxBodyBytes), [38_797_312, 38_797_312, 11_534_336]);
for (const route of transport.currentRoutes) assert.equal(route.maxBodyBytes, route.maxFiles * route.perFileBytes + 1_048_576);
assert.deepEqual(transport.newErrors, {
  request_body_too_large: { status: 400, code: 'file_too_large' },
  upload_capacity: { status: 503, code: 'media_upload_transient', retryAfterSeconds: 3 },
  upload_request_timeout: { status: 503, code: 'media_upload_transient', retryAfterSeconds: 3 },
});
const currentBoundaries = [];
for (const [surface, key] of [['chat', 'mainAndLookIntoDm'], ['channelHub', 'lookIntoChannelHub']]) {
  const actual = ATTACHMENT_RULES[surface], published = contract.surfaces[key];
  assert.equal(actual.maxBytes, published.currentPerFileBytes);
  assert.equal(actual.maxFiles, published.maxFiles);
  assert.deepEqual([...actual.mimes].sort(), [...published.mimeTypes].sort());
  assert.equal(published.targetSelectedFileAggregateBytes, actual.maxFiles * contract.targetPerFileBytes);
  for (const size of [actual.maxBytes - 1, actual.maxBytes, actual.maxBytes + 1, 50_000_000, 50_000_001]) {
    const result = checkAttachment({ name: 'isolated.png', type: 'image/png', size }, surface);
    assert.equal(result.ok, size <= actual.maxBytes);
    currentBoundaries.push({ surface, size, accepted: result.ok });
  }
}
const hubReceiptBoundaries = [];
for (const sizeBytes of [10_485_760, 10_485_761, 50_000_000]) {
  const result = validateHubAttachmentStageReceipt({ version: 1, stageId: '11111111-1111-4111-8111-111111111111', actionKey: '22222222-2222-4222-8222-222222222222',
    target: { verseId: 9001, roomId: 9002, channelId: 9003 }, ordinal: 0,
    attachment: { name: 'isolated.png', mediaClass: 'image', mimeType: 'image/png', sizeBytes }, status: 'verified', expiresAt: '2026-10-16T23:00:00Z', replayed: false });
  assert.equal(result.ok, sizeBytes <= 10_485_760); hubReceiptBoundaries.push({ sizeBytes, ...result });
}
const sourceFiles = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.deepEqual(sourceFiles, ['rora-frontend/src/main/messages/MessagesSection.jsx', 'rora-frontend/src/platform/messageUploadRequest.test.mjs', 'rora-frontend/src/platform/reliableSendPolicy.js']);
const sourceHashes = Object.fromEntries(sourceFiles.map(file => {
  const hash = sha(git('show', `${implementation}:${file}`));
  assert.equal(sha(fs.readFileSync(path.join(root, file))), hash); return [file, hash];
}));
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared', 'infra']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
for (const file of ['rora-frontend/src/main/messages/lib/attachmentTypes.js', 'rora-frontend/src/platform/reliableActions.js', 'rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js', 'rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js', 'rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js']) assert.equal(git('diff', start, implementation, '--', file).length, 0, file);
const serverVerification = JSON.parse(git('show', `${input}:docs/reports/main-batch4/server/evidence/upload-transport-verification.json`));
for (const [file, hash] of Object.entries(serverVerification.runtimeSha256)) assert.equal(sha(git('show', `${input}:${file}`)), hash);
// One read-only Git batch verifies source bytes without checking out server files.
const serverLegal = JSON.parse(git('show', `${input}:shared/legal/release.json`));
const entries = Object.entries(serverLegal.sourceBindings);
const batch = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: entries.map(([file]) => `${input}:${file}\n`).join(''), maxBuffer: 64 * 1024 * 1024 });
let offset = 0;
for (const [file, hash] of entries) {
  const end = batch.indexOf(10, offset), header = batch.subarray(offset, end).toString();
  assert.match(header, /^[0-9a-f]+ blob \d+$/);
  const size = Number(header.split(' ')[2]); offset = end + 1;
  assert.equal(sha(batch.subarray(offset, offset + size)), hash, file); offset += size + 1;
}
assert.equal(entries.length, 308); assert.equal(serverLegal.activationAllowed, false);
const localLegal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(localLegal.activationAllowed, false);
const read = file => fs.readFileSync(path.join(here, file), 'utf8');
assert(/pass 41/.test(read('server-6-tests.txt')) && /fail 0/.test(read('server-6-tests.txt')));
assert(read('server-6-hub-tests.txt').includes('7 passed, 0 failed'));
assert(/pass 3/.test(read('server-6-before.txt')) && /fail 3/.test(read('server-6-before.txt')));
const lint = JSON.parse(read('server-6-lint.json')); assert.equal(lint.length, 3);
assert(lint.every(row => row.errorCount === 0 && row.warningCount === 0));
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(m => m[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const evidenceHashes = Object.fromEntries(['server-6-before.txt', 'server-6-tests.txt', 'server-6-hub-tests.txt', 'server-6-lint.json'].map(file => [file, sha(fs.readFileSync(path.join(here, file)))]));
const receipt = {
  start, implementation, input, priorServer, inputMessage: '15bdb1c9-4a74-46e5-bdaf-e139098a5e28', task: 'android-incorporate-server', execution: 'android-mvbhi430-zpok7',
  suppliedArtifactsMatched, contract, currentBoundaries, hubReceiptBoundaries, sourceHashes, evidenceHashes,
  serverRuntimeHashesMatched: serverVerification.runtimeSha256,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  inheritedBackendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  requiredServerBackendTree: git('rev-parse', `${input}:backend-logic`).toString().trim(),
  requiredServerSharedTree: git('rev-parse', `${input}:shared`).toString().trim(),
  serverRuntimeMergedHere: false, backendNativeSharedInfraUnchanged: true,
  focusedTests: { policyJournalPicker: 41, hubAttachment: 7, newCases: 6 }, retainedBefore: { passed: 3, failed: 3 }, lint: { files: 3, errors: 0, warnings: 0 },
  legalBindingsMatched: Object.keys(localLegal.sourceBindings).length, exactServerLegalBindingsMatched: entries.length, activationAllowed: false, ledgerIdsPreserved: ids(ledger).length,
  limits: ['No new 50 MB HTTP entitlement: current file/count/MIME/receipt limits and timeouts stay active.',
    'Existing Main receipt recovery retained; ordinary Look Into still lacks a published receipt/staged commit contract.',
    'Server 61 checks and processing proof attributed, not rerun here; metadata-only size probes are not byte acceptance.',
    'No browser/phone/native preview, build/install/deploy, production request or social send. Independent review and owner acceptance open.'],
};
fs.writeFileSync(path.join(here, 'server-6-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifacts: 7, tests: 48, metadataBoundaries: 13, localBindings: receipt.legalBindingsMatched, serverBindings: entries.length, ledgerIds: ids(ledger).length }) + '\n');
