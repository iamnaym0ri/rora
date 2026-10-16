// Offline publication/ownership verifier; no application or network mutation.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity, assertLegalReleaseReady } from '../../../../../shared/legal/releaseGuard.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const input = '01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e';
const implementation = '00bfdc6ccf9c83972cbe590dbee301957677a902';
const base = 'docs/reports/main-batch4/';
const evidence = `${base}server/evidence/`;
const git = (...args) => execFileSync('git', args, { cwd: root });
const read = path => fs.readFileSync(root + path);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const pins = {
  'contracts.md': '999344cb34357759f98a1ebdad889e8b124da7c46d265b0ce210ecd8fbd9e569',
  'server/upload-transport.md': '6d30a16b1b5c057d15cedda74f24cbf5e1f8ff469bba333909ce64567d7941ab',
  'server/attachment-contract.json': '9b26ebf2d4ac7a3a823cfe4547a2abc92a511981dd7b95dbd2f776d2a4565ade',
  'server/evidence/upload-transport-verification.json': '77bdee01a0c153f620ae16010aab47cbe5513922d1f3af5c7485ac39d51c0dca',
  'server/evidence/upload-transport-tests.txt': '7ce305c75baf901593b938e33b3efb9ad306d0fbbc4236b18523581863a7e0f4',
  'server/evidence/upload-transport-resume.json': 'bb0972aad9ae0c4bcc7703ccfdde1e56ae3501a82a0bfe2724baf6a40809dddb',
  'index.md': '14ad3ac3de8afea3fa33125285a6c2fb14620337b38b559ade8293cd2b85fb1b',
};
for (const [path, sha] of Object.entries(pins)) assert.equal(hash(git('show', `${input}:${base}${path}`)), sha, path);
git('merge-base', '--is-ancestor', input, implementation);
git('merge-base', '--is-ancestor', implementation, 'HEAD');

const runtime = [
  'backend-logic/shared/stagedMediaUpload.js', 'backend-logic/roraArch/services/messagingService.js',
  'backend-logic/roraArch/mainController.js', 'backend-logic/roraArch/schemas/sendMessageSchema.js',
  'backend-logic/roraArch/schemas/messageAttachmentSchema.js', 'backend-logic/roraArch/services/mainMessageAttachments.js',
];
const tests = ['backend-logic/tests/mainBatch4MainMessageAttachments.test.mjs', 'backend-logic/tests/msgMediaSafetySend.test.mjs'];
assert.deepEqual(git('diff', '--name-only', input, '--', 'backend-logic').toString().trim().split('\n').sort(), [...runtime, ...tests].sort());
assert.equal(git('ls-files', '--others', '--exclude-standard', '--', 'backend-logic', 'shared').toString(), '');
assert.deepEqual(git('diff', '--name-only', input, '--', 'shared').toString().trim().split('\n'), ['shared/legal/release.json']);
const preserved = ['rora-frontend', 'infra', 'embed-worker', 'backend-logic/scripts/sql',
  'backend-logic/roraArch/models/messagingModel.js', 'backend-logic/roraArch/reliability',
  'backend-logic/roraArch/services/lookIntoService.js', 'backend-logic/verseArch',
  'backend-logic/shared/uploadBytes.js', 'backend-logic/shared/imageUploadWorker.mjs',
  'backend-logic/shared/mediaClasses.js', 'backend-logic/shared/mediaAdmission.js',
  'backend-logic/middlewares/messageUploadTransport.js'];
git('diff', '--quiet', input, '--', ...preserved);
for (const path of runtime) {
  assert.equal(hash(read(path)), hash(git('show', `${implementation}:${path}`)), path);
  execFileSync(process.execPath, ['--check', path], { cwd: root });
}

const release = assertLegalArtifactIntegrity({ verifySources: true });
const old = JSON.parse(git('show', `${input}:shared/legal/release.json`));
const { sourceBindings: oldBindings, ...oldFields } = old;
const { sourceBindings: bindings, ...fields } = release;
assert.deepEqual(fields, oldFields);
assert.equal(release.activationAllowed, false);
assert.equal(Object.keys(bindings).length, 311);
for (const [path, sha] of Object.entries(oldBindings)) if (!runtime.includes(path)) assert.equal(bindings[path], sha, path);
for (const path of runtime) assert.equal(bindings[path], hash(read(path)), path);
let activationIssues = [];
try { assertLegalReleaseReady({ forCollection: false, verifySources: false }); }
catch (error) { activationIssues = error.issues || [error.message]; }

const contract = JSON.parse(read(`${base}server/attachment-contract.json`));
assert.equal(contract.targetPerFileBytes, 50_000_000);
assert.equal(contract.deployed50MbSupport, false);
assert.equal(contract.surfaces.mainAndLookIntoDm.currentPerFileBytes, 12_582_912);
assert.equal(contract.surfaces.lookIntoChannelHub.currentPerFileBytes, 10_485_760);
const main = contract.mainStagedCommit;
assert.equal(main.stage.perFileBytes, contract.targetPerFileBytes);
assert.equal(main.stage.maxBodyBytes, main.stage.perFileBytes + 1_048_576);
assert.equal(main.commit.maxSelectedBytes, main.commit.maxFiles * main.stage.perFileBytes);
assert.equal(main.statusRead.mutates, false);
assert.equal(main.commit.singleCanonicalMessage, true);
assert.equal(main.commit.path, '/messages/send-staged');
assert.equal(main.schemaChange, false);
assert.match(read(`${evidence}main-message-attachments-tests.txt`).toString(), /93 passed/);
assert.match(read(`${evidence}main-message-attachments-initial-tests.txt`).toString(), /1 failed \| 34 passed/);
const before = JSON.parse(read(`${evidence}main-message-attachments-before.json`));
assert.equal(before.input, input);
assert.equal(before.schemaSha256, hash(git('show', `${input}:backend-logic/roraArch/schemas/sendMessageSchema.js`)));
assert.equal(before.stageRouteCount, 0);
assert.equal(before.stagedAttachmentsRetained, false);

const schemaSources = ['backend-logic/scripts/sql/2026-09-10_user_media_staging.sql', 'backend-logic/scripts/sql/2026-09-08_legal_media_legacy_context.sql'];
const runtimeHashes = Object.fromEntries(runtime.map(path => [path, hash(read(path))]));
const artifacts = [...tests, ...schemaSources, `${base}contracts.md`, `${base}server/main-message-attachments.md`,
  `${base}server/attachment-contract.json`, `${base}index.md`, `${evidence}main-message-attachments-tests.txt`,
  `${evidence}main-message-attachments-initial-tests.txt`, `${evidence}main-message-attachments-before.json`];
const pressure = {};
for (const kind of ['io', 'memory']) {
  try { pressure[kind] = fs.readFileSync(`/proc/pressure/${kind}`, 'utf8').trim(); } catch { pressure[kind] = 'unavailable'; }
}
process.stdout.write(JSON.stringify({
  unit: 'B4-S12', result: 'PASS', input, implementation, inputPins: pins, runtimeHashes,
  trees: Object.fromEntries(['backend-logic', 'shared', 'rora-frontend'].map(path => [path, git('rev-parse', `${implementation}:${path}`).toString().trim()])),
  artifacts: Object.fromEntries(artifacts.map(path => [path, hash(read(path))])),
  focusedTests: { total: 93, stageHttpAndIdentity: 39, sendAdmissionConsumers: 46, stagingConsumers: 8, newCases: 46, workers: 1 },
  legal: { bindings: Object.keys(bindings).length, activationAllowed: release.activationAllowed, activationIssues },
  preservedPaths: preserved, schemaChanges: 0, productionReads: 0, productionWrites: 0,
  evidenceLimits: ['Isolated auth, database, storage and recipient-effect boundaries; no live transaction/deployment proof.',
    'Actual 50 MB parser and valid-image evidence carries separately from B4-S11/B4-S10.',
    'Structural video fixtures are not playback proof.', 'Host pressure snapshots do not establish SSH health or task attribution.'],
  hostPressureAtVerification: { utc: new Date().toISOString(), ...pressure },
}, null, 2) + '\n');
