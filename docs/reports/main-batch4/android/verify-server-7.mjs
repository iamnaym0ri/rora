import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
import { ATTACHMENT_RULES, checkAttachment } from '../../../../rora-frontend/src/main/messages/lib/attachmentTypes.js';
import { MAIN_STAGE_LIMITS, MAIN_STAGED_ENDPOINT } from '../../../../rora-frontend/src/main/messages/lib/mainAttachmentActions.js';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const start = 'e291d88c4951205ed32ce3142df29b929403cafd';
const implementation = 'ac54c0b055d3eeacd8fcc5f446cbc8a43f9e0967';
const input = '6e4473cf7479849635d1fb70916191b49c46709a', priorServer = '01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e';
const pins = {
  'contracts.md': '4545fc2ceaf11ec8bff320b1c9eb42b8f6cb9616f382256b83c8e9fb7ac2de0d',
  'server/main-message-attachments.md': '72e0df21aa90373c8af403f02b333b9d4ab38caa47930e52a630b53ff5200954',
  'server/attachment-contract.json': '8290ebfbe57ee919da0da9785ec818fff6ac5a37b470ad6a40601b537c7744c2',
  'server/evidence/main-message-attachments-verification.json': 'b972737255fc69ce4c7bd79600ff9addd9b1031c47642855ccabd12da2e87cc7',
  'server/evidence/main-message-attachments-tests.txt': '4223fc29a7589310d8ea18f1c29f1c0beac90a9da18983431d9f788ec899689b',
  'server/evidence/main-message-attachments-before.json': '19f812f3e36adf4bacdd4031d33712a2e5512b52502790c7505511d9aa060afc',
  'index.md': 'ab20b85bb556302bf8a602f9e41c12d74b0bf4750dea2635f13c4a74198ebe4a',
};
const peer = file => git('show', `${input}:docs/reports/main-batch4/${file}`);
for (const [file, hash] of Object.entries(pins)) assert.equal(sha(peer(file)), hash);
git('merge-base', '--is-ancestor', priorServer, input);
const contract = JSON.parse(peer('server/attachment-contract.json'));
assert.equal(contract.deployed50MbSupport, false); assert.equal(contract.mainStagedCommit.contract, 'C-8.2a');
assert.equal(MAIN_STAGED_ENDPOINT, contract.mainStagedCommit.basePath + contract.mainStagedCommit.commit.path);
assert.equal(MAIN_STAGE_LIMITS.fileBytes, contract.targetPerFileBytes);
assert.equal(MAIN_STAGE_LIMITS.selectedBytes, contract.mainStagedCommit.commit.maxSelectedBytes);
assert.equal(MAIN_STAGE_LIMITS.maxFiles, contract.mainStagedCommit.commit.maxFiles);
assert.equal(MAIN_STAGE_LIMITS.bodyBytes, contract.mainStagedCommit.stage.maxBodyBytes);
assert.equal(MAIN_STAGE_LIMITS.uploadTimeoutMs, contract.targetTransport.fileUploadTimeoutMs);
const currentBoundaries = [];
for (const [surface, key] of [['chat', 'mainAndLookIntoDm'], ['channelHub', 'lookIntoChannelHub']]) {
  const actual = ATTACHMENT_RULES[surface], expected = contract.surfaces[key];
  assert.equal(actual.maxBytes, expected.currentPerFileBytes); assert.equal(actual.maxFiles, expected.maxFiles);
  assert.deepEqual([...actual.mimes].sort(), [...expected.mimeTypes].sort());
  for (const size of [actual.maxBytes - 1, actual.maxBytes, actual.maxBytes + 1, 50_000_000, 50_000_001]) {
    const accepted = checkAttachment({ name: 'fixture.png', type: 'image/png', size }, surface).ok;
    assert.equal(accepted, size <= actual.maxBytes); currentBoundaries.push({ surface, size, accepted });
  }
}
const sourceFiles = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.equal(sourceFiles.length, 6);
const sourceHashes = Object.fromEntries(sourceFiles.map(file => {
  const hash = sha(git('show', `${implementation}:${file}`)); assert.equal(sha(fs.readFileSync(path.join(root, file))), hash); return [file, hash];
}));
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared', 'infra', 'embed-worker']) assert.equal(git('diff', start, implementation, '--', dir).length, 0);
for (const file of ['rora-frontend/src/main/messages/MessagesSection.jsx', 'rora-frontend/src/main/messages/lib/attachmentTypes.js', 'rora-frontend/src/platform/recoveryStore.js']) assert.equal(git('diff', start, implementation, '--', file).length, 0);
const serverVerification = JSON.parse(peer('server/evidence/main-message-attachments-verification.json'));
for (const [file, hash] of Object.entries(serverVerification.runtimeHashes)) assert.equal(sha(git('show', `${input}:${file}`)), hash);
const serverLegal = JSON.parse(git('show', `${input}:shared/legal/release.json`)), entries = Object.entries(serverLegal.sourceBindings);
const batch = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: entries.map(([file]) => `${input}:${file}\n`).join(''), maxBuffer: 64 * 1024 * 1024 });
let offset = 0;
for (const [file, hash] of entries) {
  const end = batch.indexOf(10, offset), header = batch.subarray(offset, end).toString(); assert.match(header, /^[0-9a-f]+ blob \d+$/);
  const size = Number(header.split(' ')[2]); offset = end + 1; assert.equal(sha(batch.subarray(offset, offset + size)), hash, file); offset += size + 1;
}
assert.equal(entries.length, 311); assert.equal(serverLegal.activationAllowed, false);
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const read = file => fs.readFileSync(path.join(here, file), 'utf8');
assert(/pass 79/.test(read('server-7-delivery-tests.txt')) && /fail 0/.test(read('server-7-delivery-tests.txt')));
const lint = JSON.parse(read('server-7-delivery-lint.json')); assert.equal(lint.length, 4); assert(lint.every(r => r.errorCount === 0 && r.warningCount === 0));
const ids = value => [...value.matchAll(/^\| (B4-\S+) \|/gm)].map(r => r[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const evidenceHashes = Object.fromEntries(fs.readdirSync(here).filter(f => /^server-7-.*\.(txt|json)$/.test(f) && f !== 'server-7-consumption.json').map(f => [f, sha(fs.readFileSync(path.join(here, f)))]));
const receipt = { task: 'android-incorporate-server', execution: 'android-mvbidens-z8lw9', inputMessage: 'af08f117-5988-457e-bc65-ef9acb73d685',
  start, implementation, input, priorServer, latestConsumedIos: 'd98701fe06de43f4d56baabf79e9126cd99de809', pins, sourceHashes, evidenceHashes,
  serverRuntimeHashes: serverVerification.runtimeHashes, mainContract: contract.mainStagedCommit, targetLimits: MAIN_STAGE_LIMITS, currentBoundaries,
  clientRuntimeTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  requiredServerBackendTree: git('rev-parse', `${input}:backend-logic`).toString().trim(), requiredServerSharedTree: git('rev-parse', `${input}:shared`).toString().trim(),
  serverRuntimeMergedHere: false, backendNativeSharedInfraWorkerUnchanged: true, productionActivation: false,
  tests: { total: 79, newAdapterCases: 19, realSubmissionHandleCases: 4, existingConsumerCases: 56 }, lint: { files: 4, errors: 0, warnings: 0 },
  localLegalBindings: Object.keys(legal.sourceBindings).length, exactServerLegalBindings: entries.length, activationAllowed: false, ledgerIdsPreserved: ids(ledger).length,
  limits: ['Main adapter and submission-handle recovery locally verified; default release gate remains closed and active picker/transport caps remain unchanged.',
    'Release-gated route selection and larger caps, ordinary Look Into/Hub contracts and server/operator dependencies remain pending.',
    'Mock HTTP/storage responses and tiny files do not establish deployed staging, valid large-media acceptance, memory, playback or native UI.',
    'No browser/phone/build/install/deploy/production request or real social action. Independent complete-client review and owner acceptance remain open.'] };
fs.writeFileSync(path.join(here, 'server-7-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ pins: 7, tests: 79, currentMetadataBoundaries: 10, localLegalBindings: receipt.localLegalBindings, serverLegalBindings: entries.length, ledgerIds: ids(ledger).length, productionActivation: false }) + '\n');
