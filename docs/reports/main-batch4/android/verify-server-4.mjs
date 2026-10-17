import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const start = '175c8c0745da13e2b5ce9078366b059f4e43b679';
const implementation = '78e9ac7304a260f1adc7dd9599d92a56b07d5409';
const input = '99b30458b3574cf52412f2976a231bba22259b4c';
const suppliedArtifactsMatched = {
  'contracts.md': '9dd1063fa4153b38ffc3b4c15729e1e4e93d7751f8e9a32ad7a49e7bf7c7a9d8',
  'server/preview-avatar.md': 'af8b1241fab645d4fb84336fb1c7976a35a66b72965c0610865fda2b7230c4bc',
  'server/evidence/preview-avatar-media.json': '78f2fcd69f41420dfd6a6ca3c8e0538a80ba4913ea30483225e7248492baa8a1',
  'server/evidence/preview-avatar-tests.txt': '6373bbac2716c0e8cbee375abfc738aeb498f4b2c0513820fc31aba539d81db9',
  'server/evidence/preview-avatar-legal.json': 'd8118326c78c8f96a33d9e70dde9a8d0fffb2ae7655233d9c821f7f6f0b20066',
};
for (const [file, expected] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/${file}`)), expected, file);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.deepEqual(changed, ['rora-frontend/src/pages/VersePreviewPage.jsx']);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(hash, sha(git('show', `${implementation}:${file}`)), `source ${file}`);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const unchangedConsumers = ['rora-frontend/src/components/media/ProtectedImage.jsx', 'rora-frontend/src/platform/useProtectedMedia.js', 'rora-frontend/src/platform/nativeMedia.js', 'rora-frontend/src/main/main.css'];
for (const file of unchangedConsumers) assert.equal(git('diff', start, implementation, '--', file).length, 0, file);
const release = assertLegalArtifactIntegrity({ verifySources: true });
assert.equal(release.activationAllowed, false);
const chromiumText = fs.readFileSync(path.join(here, 'server-4-final.chromium.txt'), 'utf8');
assert(!chromiumText.includes('### Error'));
const chromium = JSON.parse(chromiumText.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
const webkit = JSON.parse(fs.readFileSync(path.join(here, 'server-4-second.webkit.json'), 'utf8')).results;
assert.equal(webkit.length, 1); assert(webkit[0].pass);
for (const result of [chromium, webkit[0].result]) {
  assert.equal(result.results.length, 8);
  assert.deepEqual(result.layouts.map(row => row.avatar), [76, 38]);
  assert.equal(result.mediaRequests.length, 9);
  assert.equal(result.proof.bytes.created.length, 3);
  assert.deepEqual([...result.proof.bytes.created].sort(), [...result.proof.bytes.revoked].sort());
  assert.equal(result.proof.bytes.fetches.length, 5);
  assert(result.proof.reads.every(row => row.method === 'get'));
}
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, implementation, input, inputMessage: '8803e11a-b39a-4572-9198-b462d3fdb3d7', suppliedArtifactsMatched, sourceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  clientBackendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  requiredServerBackendTree: git('rev-parse', `${input}:backend-logic`).toString().trim(),
  requiredServerSharedTree: git('rev-parse', `${input}:shared`).toString().trim(),
  serverRuntimeMergedHere: false, backendNativeSharedUnchanged: true, unchangedConsumers,
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed,
  ledgerIdsPreserved: ids(ledger).length, focusedLint: 'VersePreviewPage.jsx passed',
  focusedTests: 'protectedMedia and phoneShellMenu: 14/14 passed in this task',
  chromium, webkit,
  retainedHarnessFailures: ['server-4-first.chromium.txt', 'server-4-first.webkit.json', 'server-4-diagnostic.webkit.json', 'server-4-viewport-harness.chromium.txt'],
  evidenceLimit: 'Isolated desktop browsers with synthetic native mode. No installed candidate, real authenticated preview response/decode, build/install/deploy, social action or owner acceptance.',
};
fs.writeFileSync(path.join(here, 'server-4-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifactsMatched: Object.keys(suppliedArtifactsMatched).length, changedRuntimeFiles: changed.length, bindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved, browserJourneys: 2, backendNativeSharedUnchanged: true }) + '\n');
