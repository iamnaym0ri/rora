import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const start = '1c570473b0d106f20758d23c7848929b4032569e';
const implementation = 'd85c52005a84b50c61a1dd1015fe6485236eadc7';
const input = 'b52f373197f1717c21525c644f62a67ce4f393b8';
const suppliedArtifactsMatched = {
  'ios/unit-7-avatars.md': 'b5e59e3f532b5730dbfa6ff28b412e37bcccc4602db9e289e6d4c72a134748f6',
  'ios/unit-7-avatars/evidence.json': 'e2be7b71f4ddadcfdd4ca725b665e70e241208d30c56f2b55e71b0331744557a',
  'ios/unit-7-avatars/verification.json': '4d742b33d1e8b7ddd9c945b5ca80f900e68cb91b84a5c654df2c35bfd795bf98',
  'index.md': '952b70d11be078e393f833f2e0fe94d1f817bf24abe3e5421e06a09eda40be99',
};
for (const [file, hash] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/${file}`)), hash, file);
for (const dir of ['rora-frontend', 'backend-logic']) assert.equal(git('rev-parse', `${input}:${dir}`).toString(), git('rev-parse', `8de78a8b100e91055ed02401c9864bdb53af21c2:${dir}`).toString());
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.deepEqual(changed, [
  'rora-frontend/src/blocks/features/reader/ReaderView.jsx',
  'rora-frontend/src/blocks/features/showcase/ShowcaseDiscussion.jsx',
  'rora-frontend/src/components/media/ProtectedAvatar.jsx',
  'rora-frontend/src/main/messages/MessagesSection.jsx',
  'rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx',
]);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(hash, sha(git('show', `${implementation}:${file}`)), file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const unchangedConsumers = [
  'rora-frontend/src/components/media/ProtectedImage.jsx', 'rora-frontend/src/platform/useProtectedMedia.js',
  'rora-frontend/src/platform/nativeMedia.js', 'rora-frontend/src/main/main.css', 'rora-frontend/src/verse-reader.css',
  'rora-frontend/src/verse-showcase.css', 'rora-frontend/src/main/feed/MainCommentsSheet.jsx',
  'rora-frontend/src/main/messages/lib/lookIntoCommunication.js', 'rora-frontend/src/pages/VersePreviewPage.jsx',
];
for (const file of unchangedConsumers) assert.equal(git('diff', start, implementation, '--', file).length, 0, file);
const release = assertLegalArtifactIntegrity({ verifySources: true });
assert.equal(release.activationAllowed, false);
const text = fs.readFileSync(path.join(here, 'unit-7-final.chromium.txt'), 'utf8');
assert(!text.includes('### Error'));
const chromium = JSON.parse(text.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
const webkit = JSON.parse(fs.readFileSync(path.join(here, 'unit-7-final.webkit.json'), 'utf8')).results;
assert.equal(webkit.length, 1); assert(webkit[0].pass);
for (const result of [chromium, webkit[0].result]) {
  assert.equal(result.results.length, 4);
  assert(result.results.every(row => row.avatars.length === 9));
  assert.equal(result.proof.bytes.created.length, 10);
  assert.deepEqual([...result.proof.bytes.created].sort(), [...result.proof.bytes.revoked].sort());
  assert.equal(result.proof.bytes.fetches.length, 18);
  assert(result.proof.reads.every(row => row.method === 'get'));
  assert(!result.requests.some(url => url.includes('MAIN-IDENTITY')));
}
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, implementation, input, inputMessage: 'c257da51-c980-433a-befb-9ec369b15386', suppliedArtifactsMatched, inputRuntimeUnchangedFromR12: true,
  sourceHashes, unchangedConsumers, backendNativeSharedUnchanged: true,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  clientBackendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  consumedServer: '99b30458b3574cf52412f2976a231bba22259b4c', serverRuntimeMergedHere: false,
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed, ledgerIdsPreserved: ids(ledger).length,
  focusedLint: 'All five changed runtime files passed', focusedTests: 'protectedMedia and lookIntoReturnRefresh: 32/32 passed',
  chromium, webkit,
  retainedHarnessFailures: ['unit-7-first.chromium.txt', 'unit-7-first.webkit.json', 'unit-7-stale-fixture.chromium.txt', 'unit-7-stale-fixture.webkit.json', 'unit-7-session-fixture.chromium.txt', 'unit-7-session-fixture.webkit.json', 'unit-7-order-fixture.chromium.txt', 'unit-7-order-fixture.webkit.json', 'unit-7-cache-fixture.webkit.json'],
  evidenceLimit: 'Desktop browsers and synthetic native mode only. iMac evidence is R12 baseline, not candidate proof. No phone, build/install/deploy or social writes.',
};
fs.writeFileSync(path.join(here, 'unit-7-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifactsMatched: 4, changedRuntimeFiles: changed.length, bindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved, browserJourneys: 2 }) + '\n');
