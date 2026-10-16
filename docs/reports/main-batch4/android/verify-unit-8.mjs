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
const start = '5faa9c2939a7ce38a9a40c1cfd30c0d41cc100b7';
const implementation = '94ba449555667462aafe647b8d94051f0650dcb5';
const input = 'c7f8c0083a92f913e429f1255f753ab01fb68b4d';
const iosHashes = {
  'ios/unit-8-caret.md': 'b5f83bf049aad986f124f815f73408f1941699eb5c2a5282e3a16060cdaadf51',
  'ios/unit-8-caret/evidence.json': 'c1a58b6f764ad9faf7e62b5e5eb2aa92017ed488a0bbc382a1b889ec47e35e1a',
  'ios/unit-8-caret/verification.json': '29406963e2eed796db8114783351623e401933716f558c9d855e3e4a151f51c5',
  'index.md': 'a62f1b9b6d696f9cf54adea9819ee7bb07cc24a792231ecc9cdbf4e751a3a778',
};
const continuationHashes = {
  'android/server-5-attachment-contract.md': '9e04baecd39f52afdcf7049b987a611e23df7cb95b8f25de7031653b1c5c2284',
  'android/server-5-consumption.json': '6ae77f787bba2cb8ad8e001a0c972bc1126d73b6637e81ef4497c7298f156eaa',
};
for (const [pin, hashes] of [[input, iosHashes], [start, continuationHashes]]) {
  for (const [file, hash] of Object.entries(hashes)) assert.equal(sha(git('show', `${pin}:docs/reports/main-batch4/${file}`)), hash, file);
}
for (const dir of ['rora-frontend', 'backend-logic']) assert.equal(git('rev-parse', `${input}:${dir}`).toString(), git('rev-parse', `8de78a8b100e91055ed02401c9864bdb53af21c2:${dir}`).toString());
const native = JSON.parse(git('show', `${input}:docs/reports/main-batch4/ios/unit-8-caret/evidence.json`));
const publishedCaptures = native.publishedCaptures.map(row => {
  assert.equal(sha(git('show', `${input}:docs/reports/main-batch4/ios/unit-8-caret/${row.file}`)), row.sha256);
  return { file: row.file, sha256: row.sha256, reportedBlueBounds: row.bluePixels.bounds };
});
assert.equal(publishedCaptures.length, 4);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.deepEqual(changed, [
  'rora-frontend/src/main/feed/MainCommentsSheet.jsx',
  'rora-frontend/src/main/feed/feedBatch.css',
  'rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx',
  'rora-frontend/src/main/mobile/useBodyScrollLock.js',
  'rora-frontend/src/main/mobile/useModalFocus.js',
]);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(hash, sha(git('show', `${implementation}:${file}`)), file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const cli = file => {
  const text = fs.readFileSync(path.join(here, file), 'utf8'); assert(!text.includes('### Error'), file);
  return JSON.parse(text.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
};
const chromium = cli('unit-8-final.chromium.txt');
const chromiumComposer = cli('unit-8-composer.chromium.txt');
const webkit = JSON.parse(fs.readFileSync(path.join(here, 'unit-8-corrected.webkit.json'), 'utf8')).results;
assert.equal(webkit.length, 1); assert(webkit[0].pass);
for (const result of [chromium, webkit[0].result]) {
  assert.equal(result.closed.text, '');
  assert.equal(result.closed.sheet.height, 424);
  assert.equal(result.typing.layer.height, 896);
  assert.equal(result.typing.sheet.bottom, 508);
  assert.equal(result.panned.sheet.bottom, 508);
  assert.deepEqual(result.typing.selection, [2, 9]);
  assert.deepEqual(result.panned.selection, [2, 9]);
  assert.equal(result.typing.bodyTouchAction, 'auto');
  assert(!result.typing.transition.includes('height'));
  assert.equal(result.cleanup.scroll, 120);
  assert.equal(result.cleanup.root, 0); assert.equal(result.cleanup.inert, 0);
  assert.equal(result.accessoryHit, 'main-mobile-scrim');
  assert.deepEqual(result.requestMethods, ['get']); assert.deepEqual(result.errors, []);
  assert.equal(result.nativeCaretCertified, false);
}
const initialWebkit = JSON.parse(fs.readFileSync(path.join(here, 'unit-8-first.webkit.json'), 'utf8')).results;
assert.equal(initialWebkit[0].pass, false);
assert.equal(initialWebkit.length, 4); assert(initialWebkit.slice(1).every(row => row.pass));
assert.equal(chromiumComposer.results.length, 3);
const createRegression = JSON.parse(fs.readFileSync(path.join(here, 'unit-8-create-regression.webkit.json'), 'utf8')).results;
assert.equal(createRegression.length, 1); assert(createRegression[0].pass);
const tests = fs.readFileSync(path.join(here, 'unit-8-tests.txt'), 'utf8');
assert(tests.includes('# pass 23') && tests.includes('# fail 0'));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, implementation, input, inputMessage: '0db30e1c-4763-44a8-b34a-4b713471abb0', iosHashes,
  continuationMessage: 'ec1dabbe-8a3d-44ab-8b8b-5faa885826fb', continuationHashes,
  task: 'android-continue', execution: 'android-mvavo7qw-y7851', inputRuntimeUnchangedFromR12: true,
  publishedCaptures, sourceHashes, backendNativeSharedUnchanged: true,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  backendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  latestConsumedServer: '2739c3428e54a94cfb33c2b6cf9633c10a312d5f', serverRuntimeMergedHere: false,
  focusedLint: 'Four changed JS/JSX files PASS', focusedTests: 23,
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: legal.activationAllowed, ledgerIdsPreserved: ids(ledger).length,
  chromium, chromiumComposer, webkit, affectedWebkitRegressions: initialWebkit.slice(1), createRegression,
  retainedFailures: ['unit-8-first.chromium.txt', 'unit-8-first.webkit.json', 'unit-8-second.chromium.txt'],
  limits: 'Native R12 caret reproduction consumed and published images inspected; no corrected phone, native selection/IME/accessibility or root pan closure. Browser viewport events are synthetic. No build/install/deploy, phone access or production/social write.',
};
fs.writeFileSync(path.join(here, 'unit-8-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputs: 6, captures: 4, sourceFiles: changed.length, focusedTests: 23, bindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
