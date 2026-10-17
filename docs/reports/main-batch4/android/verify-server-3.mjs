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
const start = '5fbba5a504bae3fa99c3ed017443ecea2375ebeb';
const implementation = '00776850c5e3504b477a48b20097ec46349889bc';
const input = '59f9d63cee96d30a45591f7d521707f9b9cb038f';
const suppliedArtifactsMatched = {
  'contracts.md': 'd89334cf2d503fc0ff9092207e9fcb799401ab4a4cc790d2e1f235deda9fb292',
  'server/share-avatars.md': '4c437c864d95452488ef6364aab2d5523d2a4e2d78c401e3f614606c31dac238',
  'server/evidence/share-avatar-media.json': 'c4203409dc6a97ad7fcbdea5325ef6474414ad84f2852920d7a94e0be5b0edc6',
  'server/evidence/share-avatars-tests.txt': '1a1514e05fd6a7dadffeb963a0538c3a187fb99793979671743c2a21245c6bbd',
  'server/evidence/share-avatars-revocation.txt': 'af560d018ac4bdd8b7ae50926332ce491ead31dbd491e4e9131cafd36fb70255',
  'server/evidence/share-avatars-legal.json': '2860e9edf187b3dee1633b9d4fda290b5e0d2629aae2e6acf407e2d76f700b3d',
};
for (const [file, expected] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/${file}`)), expected, file);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n').sort();
assert.deepEqual(changed, ['ShareRecipientAvatar.jsx', 'ShareRecipientPicker.jsx', 'ShareSheetModal.jsx'].map(file => `rora-frontend/src/main/components/${file}`).sort());
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(hash, sha(git('show', `${implementation}:${file}`)), `uncommitted source ${file}`);
const unchangedConsumers = [
  'rora-frontend/src/main/components/VerseShareRecipients.jsx', 'rora-frontend/src/main/feed/shareDelivery.js',
  'rora-frontend/src/components/media/ProtectedImage.jsx', 'rora-frontend/src/platform/useProtectedMedia.js',
  'rora-frontend/src/platform/nativeMedia.js', 'rora-frontend/src/main/main.css', 'rora-frontend/src/main/feed/feedBatch.css',
];
for (const file of unchangedConsumers) assert.equal(git('diff', '86c18706ddadd9a8cee8e61edd64e567b29a7356', implementation, '--', file).length, 0, file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const release = assertLegalArtifactIntegrity({ verifySources: true });
assert.equal(release.activationAllowed, false);
const chromium = {};
for (const file of ['server-3-decode.chromium.txt', 'server-3-avatars.chromium.txt', 'server-3-picker.chromium.txt']) {
  const text = fs.readFileSync(path.join(here, file), 'utf8');
  assert(!text.includes('### Error'), file);
  chromium[file] = JSON.parse(text.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
}
const decode = JSON.parse(fs.readFileSync(path.join(here, 'server-3-settled.webkit.json'))).results;
const regression = JSON.parse(fs.readFileSync(path.join(here, 'server-3-final.webkit.json'))).results.filter(row => row.file !== 'server-3-share-decode.cjs');
assert.equal(decode.length, 1); assert.equal(regression.length, 2);
assert([...decode, ...regression].every(row => row.pass));
const receipt = {
  start, implementation, input, inputMessage: '60b2c654-07b3-4717-927e-ed9bceac7980', suppliedArtifactsMatched, sourceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  clientBackendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  requiredServerBackendTree: git('rev-parse', `${input}:backend-logic`).toString().trim(),
  serverRuntimeMergedHere: false, backendNativeSharedUnchanged: true, unchangedConsumers,
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed,
  focusedLint: '3 changed JSX files pass', focusedTests: 'protectedMedia/feedBatch 18/18 pass in this task',
  chromium, webkit: [...decode, ...regression],
  retainedFailures: ['server-3-before.chromium.txt', 'server-3-before.webkit.json', 'server-3-fixture-first.chromium.txt', 'server-3-fixture-first.webkit.json', 'server-3-decode-first.chromium.txt', 'server-3-geometry-first.chromium.txt', 'server-3-final.webkit.json'],
  evidenceLimit: 'Synthetic native mode and desktop browsers only; no authenticated production recipient API, profile31 byte fetch, phone observation, build/install/deploy or owner acceptance.',
};
fs.writeFileSync(path.join(here, 'server-3-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifactsMatched: Object.keys(suppliedArtifactsMatched).length, changedRuntimeFiles: changed.length, bindings: receipt.legalBindingsMatched, browserProbes: [Object.keys(chromium).length, receipt.webkit.length], backendNativeSharedUnchanged: true }) + '\n');
