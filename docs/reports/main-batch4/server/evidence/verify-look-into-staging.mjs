// Offline publication, ownership and receipt audit. No application/network boot.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity, assertLegalReleaseReady } from '../../../../../shared/legal/releaseGuard.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const input = '6e4473cf7479849635d1fb70916191b49c46709a';
const startingHead = 'c5367f07dcc72575b56dc25a346ea1142bc9d133';
const implementation = 'e708c81e22c468cb7966de247367c26cd7ed3331';
const base = 'docs/reports/main-batch4/', evidence = `${base}server/evidence/`;
const git = (...args) => execFileSync('git', args, { cwd: root });
const read = path => fs.readFileSync(root + path);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const pins = {
  'contracts.md': '4545fc2ceaf11ec8bff320b1c9eb42b8f6cb9616f382256b83c8e9fb7ac2de0d',
  'server/main-message-attachments.md': '72e0df21aa90373c8af403f02b333b9d4ab38caa47930e52a630b53ff5200954',
  'server/attachment-contract.json': '8290ebfbe57ee919da0da9785ec818fff6ac5a37b470ad6a40601b537c7744c2',
  'server/evidence/main-message-attachments-verification.json': 'b972737255fc69ce4c7bd79600ff9addd9b1031c47642855ccabd12da2e87cc7',
  'server/evidence/main-message-attachments-tests.txt': '4223fc29a7589310d8ea18f1c29f1c0beac90a9da18983431d9f788ec899689b',
  'server/evidence/main-message-attachments-before.json': '19f812f3e36adf4bacdd4031d33712a2e5512b52502790c7505511d9aa060afc',
  'index.md': 'ab20b85bb556302bf8a602f9e41c12d74b0bf4750dea2635f13c4a74198ebe4a',
};
for (const [path, sha] of Object.entries(pins)) assert.equal(hash(git('show', `${input}:${base}${path}`)), sha, path);
git('merge-base', '--is-ancestor', input, startingHead);
git('merge-base', '--is-ancestor', startingHead, implementation);
git('merge-base', '--is-ancestor', implementation, 'HEAD');

const runtime = ['backend-logic/roraArch/mainController.js', 'backend-logic/roraArch/services/lookIntoService.js',
  'backend-logic/roraArch/services/lookIntoMessageAccess.js', 'backend-logic/roraArch/services/lookIntoMessageAttachments.js'];
const tests = ['backend-logic/tests/mainBatch4LookIntoMessageAttachments.test.mjs', 'backend-logic/tests/msgMediaSafetySend.test.mjs'];
assert.deepEqual(git('diff', '--name-only', input, '--', 'backend-logic').toString().trim().split('\n').sort(), [...runtime, ...tests].sort());
assert.equal(git('ls-files', '--others', '--exclude-standard', '--', 'backend-logic', 'shared').toString(), '');
assert.deepEqual(git('diff', '--name-only', input, '--', 'shared').toString().trim().split('\n'), ['shared/legal/release.json']);
const preserved = ['rora-frontend', 'infra', 'embed-worker', 'backend-logic/scripts/sql', 'backend-logic/verseArch',
  'backend-logic/roraArch/schemas', 'backend-logic/roraArch/models', 'backend-logic/roraArch/reliability',
  'backend-logic/roraArch/services/mainMessageAttachments.js', 'backend-logic/roraArch/services/messagingService.js',
  'backend-logic/shared', 'backend-logic/middlewares'];
git('diff', '--quiet', input, '--', ...preserved);
for (const path of runtime) {
  assert.equal(hash(read(path)), hash(git('show', `${implementation}:${path}`)), path);
  execFileSync(process.execPath, ['--check', path], { cwd: root });
}
for (const path of ['backend-logic', 'shared', 'rora-frontend']) assert.equal(git('rev-parse', `HEAD:${path}`).toString(), git('rev-parse', `${implementation}:${path}`).toString());
const oldService = git('show', `${input}:backend-logic/roraArch/services/lookIntoService.js`).toString();
const newAccess = read('backend-logic/roraArch/services/lookIntoMessageAccess.js').toString();
const beforeResolver = oldService.slice(oldService.indexOf('function coerceVerseId'), oldService.indexOf('// ─── Helpers')).trim();
const afterResolver = newAccess.slice(newAccess.indexOf('function coerceVerseId'), newAccess.indexOf('// Complete, bounded')).trim().replace('export async function resolveLookIntoActor', 'async function resolveLookIntoActor');
assert.equal(afterResolver, beforeResolver, 'actor resolver moved unchanged');
const model = read('backend-logic/verseArch/verseModel.js').toString();
assert.match(model, /subaccount_id: id/);
assert.match(model, /\.eq\("subaccount_id", subAccId\)/);
assert.match(oldService, /select\("sub_account_id"\)/);

const release = assertLegalArtifactIntegrity({ verifySources: true });
const { sourceBindings: previous, ...oldFields } = JSON.parse(git('show', `${input}:shared/legal/release.json`));
const { sourceBindings: bindings, ...fields } = release;
assert.deepEqual(fields, oldFields); assert.equal(release.activationAllowed, false); assert.equal(Object.keys(bindings).length, 313);
for (const [path, sha] of Object.entries(previous)) if (!runtime.includes(path)) assert.equal(bindings[path], sha, path);
for (const path of runtime) assert.equal(bindings[path], hash(read(path)), path);
assert.deepEqual(Object.keys(bindings).filter(path => !previous[path]).sort(), runtime.slice(2).sort());
let activationIssues = [];
try { assertLegalReleaseReady({ forCollection: false, verifySources: false }); }
catch (error) { activationIssues = error.issues || [error.message]; }

const contract = JSON.parse(read(`${base}server/attachment-contract.json`));
const previousContract = JSON.parse(git('show', `${input}:${base}server/attachment-contract.json`));
assert.equal(contract.targetPerFileBytes, 50_000_000); assert.equal(contract.deployed50MbSupport, false);
assert.deepEqual(contract.mainStagedCommit, previousContract.mainStagedCommit);
assert.deepEqual(contract.surfaces, previousContract.surfaces);
const native = contract.lookIntoFileStages;
assert.equal(native.stage.perFileBytes, contract.targetPerFileBytes);
assert.equal(native.stage.maxBodyBytes, native.stage.perFileBytes + 1_048_576);
assert.equal(native.statusRead.mutates, false); assert.equal(native.commit, null); assert.equal(native.messageOperationStatus, null);
assert.equal(native.clientAdoptionReady, false); assert.equal(native.uploadIdIsOperationReceipt, false); assert.equal(native.schemaChange, false);
assert.equal(native.blockCheck.exactCountRequired, true); assert.equal(native.blockCheck.maxOtherNativeMembers, 1000);
assert.equal(native.blockCheck.ownerBatchSize, 100); assert.equal(native.blockCheck.restrictionIsBlock, false);
const outputs = {
  'look-into-staging-first.txt': /63 passed/,
  'look-into-staging-consumers.txt': /48 passed/,
  'look-into-staging-main-consumers.txt': /39 passed/,
  'look-into-staging-native-contract.txt': /passed: 55\s+failed: 0/,
  'look-into-staging-before.txt': /2 failed \| 46 skipped/,
};
for (const [path, pattern] of Object.entries(outputs)) assert.match(read(evidence + path).toString(), pattern);

const artifacts = [...tests, ...Object.keys(outputs).map(path => evidence + path), `${base}contracts.md`,
  `${base}server/look-into-staging.md`, `${base}server/attachment-contract.json`, `${base}index.md`,
  'backend-logic/verseArch/verseModel.js', 'backend-logic/scripts/sql/2026-09-10_user_media_staging.sql',
  `${evidence}verify-look-into-staging.mjs`];
const pressure = {};
for (const kind of ['io', 'memory']) {
  try { pressure[kind] = fs.readFileSync(`/proc/pressure/${kind}`, 'utf8').trim(); } catch { pressure[kind] = 'unavailable'; }
}
process.stdout.write(JSON.stringify({
  unit: 'B4-S13', result: 'PASS', input, startingHead, implementation, inputPins: pins,
  runtimeHashes: Object.fromEntries(runtime.map(path => [path, hash(read(path))])),
  trees: Object.fromEntries(['backend-logic', 'shared', 'rora-frontend'].map(path => [path, git('rev-parse', `${implementation}:${path}`).toString().trim()])),
  artifacts: Object.fromEntries(artifacts.map(path => [path, hash(read(path))])),
  tests: { vitest: 150, newStageHttpAuthority: 63, sendAdmissionConsumers: 48, mainStageConsumers: 39,
    newCases: 65, nativeIdentityAssertions: 55, prechangeFailures: 2, workers: 1, sequential: true },
  legal: { bindings: Object.keys(bindings).length, activationAllowed: release.activationAllowed, activationIssues },
  preservedPaths: preserved, actorResolverMovedUnchanged: true, schemaChanges: 0, productionReads: 0, productionWrites: 0,
  evidenceLimits: ['Isolated auth/rate-limit/database/RPC/storage boundaries; no live transaction or schema proof.',
    'Native file-stage/status only; native staged message commit and operation recovery remain pending.',
    'Structural video fixtures are not playback proof. Earlier full-size parser/image evidence carries separately.',
    'Host pressure snapshots do not establish SSH health or task attribution.'],
  hostPressureAtVerification: { utc: new Date().toISOString(), ...pressure },
}, null, 2) + '\n');
