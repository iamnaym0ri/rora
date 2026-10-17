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
const start = '35a2ed5d6592a0562ae0509e0213ddbef739d27d';
const input = '2739c3428e54a94cfb33c2b6cf9633c10a312d5f';
const priorServer = '99b30458b3574cf52412f2976a231bba22259b4c';
const suppliedArtifactsMatched = {
  'contracts.md': '41637d4258154b17e9b690e5bacaada67797bf04ed7235748b550e7328c9a65e',
  'server/attachment-limits.md': 'c7ef56e6933811003a142e08df1ae4344fc48bc115dc38c546e3dc6e04795cf9',
  'server/attachment-contract.json': 'c94f8b251063d93354fcb18d119108289d5924f4765d168d84cda17ec90fc394',
  'server/evidence/attachment-limits-verification.json': '516fb79b6056dd4c6549887d926ffe687f79c51cf11c797bfe267b689965ebd1',
  'server/evidence/attachment-limits-live.json': '35f77b945d4f794c2d6f566a45664618a37b3e79d47ca3a1bcfc26d9bb11406c',
  'server/evidence/attachment-limits-tests.txt': '9920ce01b436d377fa0332b14413d8b2f1531388ef9c89d62eef1524eaf561f6',
  'server/evidence/attachment-limits-legal.json': 'a972851f4fd57501cf346b6dc0510af3ee2e8768843a88dbdb75385ad6fc8a1b',
};
for (const [file, hash] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/${file}`)), hash, file);
git('merge-base', '--is-ancestor', priorServer, input);
assert.deepEqual(git('diff', '--name-only', priorServer, input, '--', 'backend-logic', 'rora-frontend', 'shared').toString().trim().split('\n'), ['backend-logic/middlewares/multer.js']);
const contract = JSON.parse(git('show', `${input}:docs/reports/main-batch4/server/attachment-contract.json`));
assert.equal(contract.targetPerFileBytes, 50_000_000);
assert.equal(contract.inclusive, true);
assert.equal(contract.deployed50MbSupport, false);
assert.equal(contract.targetTransport.status, 'design-boundary-only-no-new-route-published');
assert.equal(contract.targetTransport.maxMultipartBodyBytes, contract.targetPerFileBytes + 1_048_576);
assert.equal(contract.targetTransport.fileUploadTimeoutMs, 240_000);
assert.equal(contract.targetTransport.filesPerRequest, 1);
assert.equal(contract.targetTransport.concurrentUploadsPerComposer, 1);
assert.equal(contract.providerGif.serverFetchMaxBytes, 12_582_912);
const currentBoundaries = [], currentPolicies = {};
for (const [surface, key] of [['chat', 'mainAndLookIntoDm'], ['channelHub', 'lookIntoChannelHub']]) {
  const actual = ATTACHMENT_RULES[surface], policy = contract.surfaces[key];
  assert.equal(actual.maxBytes, policy.currentPerFileBytes);
  assert.equal(actual.maxFiles, policy.maxFiles);
  assert.deepEqual([...actual.mimes].sort(), [...policy.mimeTypes].sort());
  assert.equal(policy.targetSelectedFileAggregateBytes, actual.maxFiles * contract.targetPerFileBytes);
  currentPolicies[surface] = { perFileBytes: actual.maxBytes, maxFiles: actual.maxFiles, selectedFileUpperBoundBytes: actual.maxBytes * actual.maxFiles, mimes: actual.mimes };
  // Metadata-only boundary probes. No large File, preview or network allocation.
  for (const size of [actual.maxBytes - 1, actual.maxBytes, actual.maxBytes + 1, contract.targetPerFileBytes, contract.targetPerFileBytes + 1]) {
    const file = { name: 'boundary.png', type: 'image/png', size };
    const result = checkAttachment(file, surface);
    assert.equal(result.ok, size <= actual.maxBytes);
    if (!result.ok) assert.equal(result.reason, 'size');
    else assert.equal(result.file, file);
    currentBoundaries.push({ surface, size, accepted: result.ok, reason: result.reason || null });
  }
}
const hubReceiptBoundaries = [];
for (const sizeBytes of [10_485_760, 10_485_761, 50_000_000]) {
  const receipt = { version: 1, stageId: '11111111-1111-4111-8111-111111111111', actionKey: '22222222-2222-4222-8222-222222222222',
    target: { verseId: 9001, roomId: 9002, channelId: 9003 }, ordinal: 0,
    attachment: { name: 'boundary.png', mediaClass: 'image', mimeType: 'image/png', sizeBytes },
    status: 'verified', expiresAt: '2026-10-16T12:00:00Z', replayed: false };
  const result = validateHubAttachmentStageReceipt(receipt);
  assert.equal(result.ok, sizeBytes <= 10_485_760);
  if (!result.ok) assert.deepEqual(result.issues, ['invalid_attachment_size']);
  hubReceiptBoundaries.push({ sizeBytes, ...result });
}
for (const dir of ['rora-frontend', 'backend-logic', 'shared']) assert.equal(git('diff', start, '--', dir).length, 0, `runtime changed: ${dir}`);
const sourceFiles = [
  'rora-frontend/src/main/messages/lib/attachmentTypes.js', 'rora-frontend/src/main/messages/lib/messageNormalize.js',
  'rora-frontend/src/main/messages/components/AttachmentPicker.jsx', 'rora-frontend/src/main/messages/components/MessageComposer.jsx',
  'rora-frontend/src/main/messages/MessagesSection.jsx', 'rora-frontend/src/platform/NativeFileInput.jsx',
  'rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js',
  'rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js',
  'rora-frontend/src/blocks/features/channel-hub/contracts/sendRetryContract.js',
];
const sourceHashes = Object.fromEntries(sourceFiles.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));
const release = assertLegalArtifactIntegrity({ verifySources: true });
assert.equal(release.activationAllowed, false);
const pickerTests = fs.readFileSync(path.join(here, 'server-5-picker-tests.txt'), 'utf8');
assert(pickerTests.includes('# pass 9') && pickerTests.includes('# fail 0'));
assert(fs.readFileSync(path.join(here, 'server-5-hub-tests.txt'), 'utf8').includes('7 passed, 0 failed'));
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, input, inputMessage: '31214e71-d61f-41aa-9b6a-3270edcc8d0a', priorServer, suppliedArtifactsMatched,
  outcome: 'No runtime change needed for current C-8.1 contracts; C-8.2 and release receipts required before larger uploads.',
  contract, currentPolicies, currentBoundaries, hubReceiptBoundaries, sourceHashes,
  frontendTree: git('rev-parse', `${start}:rora-frontend`).toString().trim(),
  clientBackendTree: git('rev-parse', `${start}:backend-logic`).toString().trim(),
  requiredServerBackendTree: git('rev-parse', `${input}:backend-logic`).toString().trim(),
  runtimeUnchanged: true, serverRuntimeMergedHere: false, focusedTests: { picker: 9, hubReliableAttachment: 7 },
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed, ledgerIdsPreserved: ids(ledger).length,
  limits: 'Metadata-only client validation and receipt tests; no accepted large-media bytes, browser/phone rerun, upload, build/install/deploy or production access. U6 preview evidence carried with its WebKit/native gaps.',
};
fs.writeFileSync(path.join(here, 'server-5-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifactsMatched: 7, currentBoundaryCases: currentBoundaries.length, hubReceiptCases: hubReceiptBoundaries.length, tests: 16, runtimeUnchanged: true, bindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
