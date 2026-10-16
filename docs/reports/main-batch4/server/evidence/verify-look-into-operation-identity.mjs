// Offline progress audit. No API, database or Docker process is started here.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity, assertLegalReleaseReady } from '../../../../../shared/legal/releaseGuard.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const input = '0e53515ee64ddd0c0135335cfc2b47a028af419f';
const implementation = 'b788d16db1e3bcd4f154888e9c23598b283bfec7';
const base = 'docs/reports/main-batch4/', evidence = `${base}server/evidence/`;
const git = (...args) => execFileSync('git', args, { cwd: root });
const read = path => fs.readFileSync(root + path);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const pins = {
  'contracts.md': 'b5172ddacf4395306fea72b05daccbe3e44a907f1ae099dac1424c44709defe0',
  'server/look-into-staging.md': '47ecda4472c2278b14a35d8785e42b43944d542ade526b5fc26e2fd1c5aff369',
  'server/attachment-contract.json': '4917dd8940bf1c921ef9657e07c3d484e34e72f37db86482524d157bf813638a',
  'server/evidence/look-into-staging-verification.json': '61cf37d7ed414f632d834e7bbcf1b9031d68ec0b264445cd26e3572b9a72b1e8',
  'server/evidence/look-into-staging-first.txt': '99100b11745841b1868c24d137afd9e9fff88caa3481bd670dfcb218b6ffb9d2',
  'server/evidence/look-into-staging-before.txt': 'fa8eed91381010ae7de9e12ff5a4ac20d7570eedd57155f569a11ef156479105',
  'index.md': '6746726ecda56ece830e43dbad67c533d1bb1f67238763ef0c8c8096d9f514fb',
};
for (const [path, sha] of Object.entries(pins)) assert.equal(hash(git('show', `${input}:${base}${path}`)), sha, path);
git('merge-base', '--is-ancestor', input, implementation); git('merge-base', '--is-ancestor', implementation, 'HEAD');
const runtime = 'backend-logic/roraArch/reliability/lookIntoOperationIdentity.js';
const tests = ['backend-logic/tests/mainBatch4LookIntoOperationIdentity.test.mjs', 'backend-logic/tests/mainBatch4LookIntoOperation.pgproof.mjs'];
assert.deepEqual(git('diff', '--name-only', input, '--', 'backend-logic').toString().trim().split('\n').sort(), [runtime, ...tests].sort());
assert.equal(git('ls-files', '--others', '--exclude-standard', '--', 'backend-logic', 'shared').toString(), '');
assert.deepEqual(git('diff', '--name-only', input, '--', 'shared').toString().trim().split('\n'), ['shared/legal/release.json']);
const preserved = ['rora-frontend', 'infra', 'embed-worker', 'backend-logic/scripts/sql', 'backend-logic/verseArch',
  'backend-logic/roraArch/mainController.js', 'backend-logic/roraArch/services', 'backend-logic/roraArch/models',
  'backend-logic/roraArch/schemas', 'backend-logic/roraArch/contracts', 'backend-logic/roraArch/reliability/operationIdentity.js',
  'backend-logic/shared', 'backend-logic/middlewares', `${base}contracts.md`, `${base}server/attachment-contract.json`];
git('diff', '--quiet', input, '--', ...preserved);
assert.equal(hash(read(runtime)), hash(git('show', `${implementation}:${runtime}`)));
execFileSync(process.execPath, ['--check', runtime], { cwd: root });
for (const path of ['backend-logic', 'shared', 'rora-frontend']) assert.equal(git('rev-parse', `HEAD:${path}`).toString(), git('rev-parse', `${implementation}:${path}`).toString());

const release = assertLegalArtifactIntegrity({ verifySources: true });
const { sourceBindings: oldBindings, ...oldFields } = JSON.parse(git('show', `${input}:shared/legal/release.json`));
const { sourceBindings: bindings, ...fields } = release;
assert.deepEqual(fields, oldFields); assert.equal(release.activationAllowed, false); assert.equal(Object.keys(bindings).length, 314);
for (const [path, sha] of Object.entries(oldBindings)) assert.equal(bindings[path], sha, path);
assert.deepEqual(Object.keys(bindings).filter(path => !oldBindings[path]), [runtime]); assert.equal(bindings[runtime], hash(read(runtime)));
let activationIssues = [];
try { assertLegalReleaseReady({ forCollection: false, verifySources: false }); }
catch (error) { activationIssues = error.issues || [error.message]; }

assert.match(read(`${evidence}look-into-operation-identity-final-tests.txt`).toString(), /41 passed/);
assert.match(read(`${evidence}look-into-operation-identity-tests.txt`).toString(), /40 passed/);
const proof = JSON.parse(read(`${evidence}look-into-operation-pgproof.json`));
assert.equal(proof.result, 'PASS'); assert.equal(proof.checks.length, 10);
assert.equal(proof.checks.every(check => check.result === 'PASS'), true);
assert.equal(proof.containerRemoved, true); assert.equal(proof.dataTmpfsMb, 128);
assert.equal(proof.imageId, 'sha256:28f0e16a019e648089fc1a6d333549a55548f6019c15ae4bd7cd58b989027518');
assert.equal(proof.deploymentSchemaChanged, false); assert.equal(proof.productionReads, 0); assert.equal(proof.productionWrites, 0);
assert.equal(read(`${evidence}look-into-operation-pgproof.stderr.txt`).length, 0);
const schemaPath = 'backend-logic/scripts/sql/TRACK_B_2026-09-23_dm_notification_recovery.sql';
const schema = read(schemaPath).toString();
assert.equal(hash(schema), proof.inputs.currentMainReceiptSourceSha256);
const fragment = schema.slice(schema.indexOf('create table if not exists public.client_operation_receipts'), schema.indexOf('alter table public.main_messages add column'));
assert.equal(hash(fragment), proof.inputs.extractedDdlSha256);
const initial = JSON.parse(read(`${evidence}look-into-operation-initial-pgproof.json`));
assert.equal(initial.result, 'PASS'); assert.equal(initial.containerRemoved, true);

const artifacts = [...tests, `${base}server/look-into-operation-identity.md`, `${base}index.md`, schemaPath,
  'backend-logic/scripts/sql/2026-09-13_protected_conversations.sql', 'backend-logic/scripts/sql/2026-09-10_user_media_staging.sql',
  'backend-logic/roraArch/services/mobileRetentionService.js', 'backend-logic/roraArch/contracts/accountDeletion.js',
  `${evidence}look-into-operation-identity-final-tests.txt`, `${evidence}look-into-operation-identity-tests.txt`,
  `${evidence}look-into-operation-pgproof.json`, `${evidence}look-into-operation-initial-pgproof.json`,
  `${evidence}look-into-operation-pgproof.stderr.txt`, `${evidence}verify-look-into-operation-identity.mjs`];
const pressure = {};
for (const kind of ['io', 'memory']) {
  try { pressure[kind] = fs.readFileSync(`/proc/pressure/${kind}`, 'utf8').trim(); } catch { pressure[kind] = 'unavailable'; }
}
process.stdout.write(JSON.stringify({ unit: 'B4-S14', result: 'PASS', input, implementation, inputPins: pins,
  runtimeHashes: { [runtime]: hash(read(runtime)) },
  trees: Object.fromEntries(['backend-logic', 'shared', 'rora-frontend'].map(path => [path, git('rev-parse', `${implementation}:${path}`).toString().trim()])),
  artifacts: Object.fromEntries(artifacts.map(path => [path, hash(read(path))])),
  finalTests: { identityChecks: 41, disposablePostgresChecks: 10, workers: 1, simultaneousLocalTransactions: 2 },
  legal: { bindings: Object.keys(bindings).length, activationAllowed: release.activationAllowed, activationIssues },
  preservedPaths: preserved, publicApiChange: false, clientAdoptionReady: false, migrationFilesWritten: 0,
  productionReads: 0, productionWrites: 0,
  evidenceLimits: ['Pure identity helper is not integrated with a public send/status route.',
    'PostgreSQL proof fixtures are not production DDL or a native admission/authorization/retention transaction.',
    'Local role check is not a live runtime-identity read.', 'Host pressure samples do not establish SSH health or attribution.'],
  hostPressureAtVerification: { utc: new Date().toISOString(), ...pressure },
}, null, 2) + '\n');
