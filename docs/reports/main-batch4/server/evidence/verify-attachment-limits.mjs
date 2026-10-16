// Offline source/receipt reconciliation. This does not test 50 MB acceptance,
// contact production, upload bytes, or run a migration.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const here = new URL('./', import.meta.url);
const input = '99b30458b3574cf52412f2976a231bba22259b4c';
const implementation = 'b833dbdb462cc622fdb4cca3a68bc159527d3942';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = p => fs.readFileSync(new URL(p, new URL('../../../../../', import.meta.url)));
const json = p => JSON.parse(read(p));
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 });
const text = (...args) => git(...args).toString().trim();
const evidence = 'docs/reports/main-batch4/server/evidence/';
const checks = [];
function check(name, fn) { fn(); checks.push(name); }

const inputArtifacts = {
  'docs/reports/main-batch4/contracts.md': '9dd1063fa4153b38ffc3b4c15729e1e4e93d7751f8e9a32ad7a49e7bf7c7a9d8',
  'docs/reports/main-batch4/server/preview-avatar.md': 'af8b1241fab645d4fb84336fb1c7976a35a66b72965c0610865fda2b7230c4bc',
  [evidence + 'preview-avatar-media.json']: '78f2fcd69f41420dfd6a6ca3c8e0538a80ba4913ea30483225e7248492baa8a1',
  [evidence + 'preview-avatar-tests.txt']: '6373bbac2716c0e8cbee375abfc738aeb498f4b2c0513820fc31aba539d81db9',
  [evidence + 'preview-avatar-legal.json']: 'd8118326c78c8f96a33d9e70dde9a8d0fffb2ae7655233d9c821f7f6f0b20066',
};
check('five immutable input artifact hashes', () => {
  for (const [p, expected] of Object.entries(inputArtifacts)) assert.equal(sha(git('show', `${input}:${p}`)), expected, p);
});
check('input is an ancestor; only multer changes in the runtime delta', () => {
  git('merge-base', '--is-ancestor', input, implementation);
  assert.deepEqual(text('diff', '--name-only', input, implementation, '--', 'backend-logic', 'shared', 'infra', 'rora-frontend', 'embed-worker').split('\n'), ['backend-logic/middlewares/multer.js']);
});
const trees = Object.fromEntries(['backend-logic', 'shared', 'infra', 'rora-frontend', 'rora-frontend/ios', 'embed-worker'].map(p => [p, text('rev-parse', `${implementation}:${p}`)]));
check('frontend/native/shared/infra/worker trees preserved', () => {
  for (const [p, tree] of Object.entries(trees)) if (p !== 'backend-logic') assert.equal(tree, text('rev-parse', `${input}:${p}`), p);
});

const contract = json('docs/reports/main-batch4/server/attachment-contract.json');
check('target arithmetic and explicit implementation gate', () => {
  assert.equal(contract.id, 'C-8.1'); assert.equal(contract.targetPerFileBytes, 50_000_000);
  assert.equal(contract.inclusive, true); assert.equal(contract.deployed50MbSupport, false);
  assert.equal(contract.status, 'target-decided-implementation-and-release-pending');
  const surfaces = contract.surfaces;
  assert.deepEqual(Object.values(surfaces).map(s => s.maxFiles), [3, 1]);
  assert.deepEqual(Object.values(surfaces).map(s => s.currentPerFileBytes), [12_582_912, 10_485_760]);
  for (const s of Object.values(surfaces)) assert.equal(s.targetSelectedFileAggregateBytes, s.maxFiles * contract.targetPerFileBytes);
  assert.equal(contract.targetTransport.filesPerRequest, 1);
  assert.equal(contract.targetTransport.maxMultipartBodyBytes, contract.targetPerFileBytes + 1_048_576);
  assert.equal(contract.targetTransport.fileUploadTimeoutMs, 240_000);
  assert.equal(contract.providerGif.serverFetchMaxBytes, 12_582_912);
});
const lock = json('backend-logic/package-lock.json');
const dependencies = Object.fromEntries(['multer', 'busboy'].map(name => [name, {
  locked: lock.packages[`node_modules/${name}`].version,
  installed: json(`backend-logic/node_modules/${name}/package.json`).version,
}]));
check('locked and installed parser versions match', () => {
  assert.deepEqual(dependencies, { multer: { locked: '2.3.0', installed: '2.3.0' }, busboy: { locked: '1.6.0', installed: '1.6.0' } });
  assert.match(read('backend-logic/node_modules/multer/lib/make-middleware.js').toString(), /busboyLimits\.fileSize = limits\.fileSize \+ 1/);
});

const live = json(evidence + 'attachment-limits-live.json');
check('read-only audit scope and unchanged API deployment', () => {
  assert.equal(live.readOnly, true);
  assert.deepEqual([live.applicationSessionsCreated, live.socialWrites, live.uploads], [0, 0, 0]);
  assert.deepEqual(live.transaction, { read_only: 'on', role: 'service_role' });
  assert.equal(live.health.status, 200); assert.equal(live.health.health, 'ok');
  assert.equal(live.health.deployedSha, '79b56524cfd64e52d574a683a9f42fef4a7175e9');
  assert.equal(live.health.deployedSha, live.deployments.find(d => d.role === 'api').commit);
});
check('both live bucket caps exceed target; three runtime reads passed', () => {
  assert.deepEqual(live.buckets.map(b => b.id).sort(), ['channel-hub-attachments', 'rora-media']);
  for (const b of live.buckets) { assert.equal(b.public, false); assert.equal(Number(b.file_size_limit), 52_428_800); }
  assert.equal(live.tables.length, 3);
  for (const t of live.tables) assert(t.runtimeReadPassed && t.runtime_select && t.relrowsecurity);
});
check('two live Hub constraints and allocator still cap at 10 MiB', () => {
  const hub = live.constraints.filter(c => c.table_name.startsWith('channel_hub') && c.conname.endsWith('_size_bytes_check'));
  assert.equal(hub.length, 2); assert(hub.every(c => c.definition.includes('size_bytes <= 10485760')));
  assert(live.functions.find(f => f.name === 'allocate_channel_hub_attachment_stage').byteChecks.some(c => c.includes('BETWEEN 1 AND 10485760')));
});
check('worker files match exact deployed source; configured-limit absences are recorded', () => {
  const worker = live.deployments.find(d => d.role === 'worker').commit;
  for (const [p, hash] of Object.entries(live.workerSourceHashes)) { assert.equal(sha(git('show', `${worker}:${p}`)), hash); assert.equal(sha(read(p)), hash); }
  for (const p of ['RORA_SCAN_MAX_INLINE_BYTES', 'RORA_VIDEO_INLINE_MAX_BYTES']) assert.equal(live.configuredValues.worker[p].present, false);
  assert.equal(live.unverified.length, 4);
});
function tap(file, passes, failures) {
  const log = read(evidence + file).toString();
  assert.match(log, new RegExp(`^# tests ${passes + failures}$`, 'm'));
  assert.match(log, new RegExp(`^# pass ${passes}$`, 'm'));
  assert.match(log, new RegExp(`^# fail ${failures}$`, 'm'));
}
check('focused results and historical failures remain distinct', () => {
  tap('attachment-limits-tests.txt', 37, 0);
  tap('attachment-client-contract-tests.txt', 9, 0);
  tap('attachment-chat-existing-before.txt', 30, 1);
  tap('attachment-limits-initial-assumption.txt', 5, 1);
  assert.match(read(evidence + 'attachment-byte-tests.txt').toString(), /Tests\s+5 passed \(5\)/);
});
const legal = json(evidence + 'attachment-limits-legal.json');
check('legal receipt and unchanged manifest', () => {
  assert(legal.passed); assert.equal(legal.bindingCount, 306); assert.equal(legal.activationAllowed, false);
  assert.equal(legal.pathIsBound, false); assert.equal(sha(read('shared/legal/release.json')), legal.manifestSha256);
  assert.equal(legal.manifestSha256, sha(git('show', `${input}:shared/legal/release.json`)));
});
const paths = [
  'backend-logic/package-lock.json', 'backend-logic/middlewares/multer.js', 'backend-logic/roraArch/mainController.js',
  'backend-logic/roraArch/services/messagingService.js', 'backend-logic/roraArch/services/lookIntoService.js',
  'backend-logic/verseArch/verseController.js', 'backend-logic/server.js', 'backend-logic/shared/uploadBytes.js',
  'backend-logic/shared/imageUploadWorker.mjs', 'backend-logic/shared/mediaUpload.js', 'backend-logic/shared/stagedMediaUpload.js',
  'backend-logic/shared/externalMediaImport.js', 'backend-logic/shared/mediaWorkerDispatch.js',
  ...['attachmentRoutes.js', 'attachmentInspection.js', 'attachmentSchemas.js', 'attachmentService.js', 'privateAttachmentStorage.js'].map(p => `backend-logic/verseArch/channelHub/attachments/${p}`),
  'rora-frontend/src/main/messages/lib/attachmentTypes.js', 'rora-frontend/src/main/messages/lib/messageNormalize.js',
  'rora-frontend/src/main/messages/lib/lookIntoCommunication.js', 'rora-frontend/src/main/messages/components/MessageComposer.jsx',
  'rora-frontend/src/main/sections/MessagesSection.jsx', 'rora-frontend/src/axios.jsx',
  'rora-frontend/src/platform/NativeFileInput.jsx', 'rora-frontend/src/platform/attachmentTransfer.js', 'rora-frontend/capacitor.config.ts',
  ...['reliableSendController.js', 'reliableSendTransport.js'].map(p => `rora-frontend/src/blocks/features/channel-hub/runtime/send/${p}`),
  ...Object.keys(live.workerSourceHashes),
];
const sourceHashes = {};
check('all audited runtime paths match implementation source', () => {
  for (const p of paths) { sourceHashes[p] = sha(read(p)); assert.equal(sourceHashes[p], sha(git('show', `${implementation}:${p}`)), p); }
});
const receipts = [
  'attachment-limits-live.json', 'attachment-limits-tests.txt', 'attachment-byte-tests.txt', 'attachment-client-contract-tests.txt',
  'attachment-chat-existing-before.txt', 'attachment-limits-initial-assumption.txt', 'attachment-limits-legal.json',
  'attachment-limits-audit.mjs', 'attachment-limits-baseline.test.mjs', 'verify-attachment-limits.mjs',
];
const out = {
  atUtc: new Date().toISOString(), input, implementation, trees, passed: true,
  kind: 'offline source/receipt consistency, not 50 MB end-to-end acceptance', checks, dependencies,
  installedMulterMiddlewareSha256: sha(read('backend-logic/node_modules/multer/lib/make-middleware.js')),
  inputArtifacts, sourceHashes,
  contractSha256: sha(read('docs/reports/main-batch4/server/attachment-contract.json')),
  receiptHashes: Object.fromEntries(receipts.map(p => [p, sha(read(evidence + p))])),
  focusedPasses: 51, deployed50MbSupport: false,
};
fs.writeFileSync(new URL('attachment-limits-verification.json', here), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, checks: checks.length, sourceHashes: paths.length, focusedPasses: 51, deployed50MbSupport: false }) + '\n');
