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
const start = '17ac23a817a7279118bb66363dc8699edec0b694';
const implementation = 'eea788300e10d961a7da794bbf8cf71d1378dcc7';
const ios = 'd3a0d724f4cd57ed95fe189487e43922aed11acb';
const inputs = {
  'ios-6-create-reporting.md': '883dcbf53cd6b50c31f122ecb487c12dc13d12d916f4bb6b6d4c852d6e1e702c',
  'ios-6-consumption.json': '7fb8a96db65b3bd1c0f9014ba5e169a18ed9a2270310621e75843046e605af86',
};
for (const [file, expected] of Object.entries(inputs)) assert.equal(sha(git('show', `${start}:docs/reports/main-batch4/android/${file}`)), expected, file);
const peerReports = Object.fromEntries(['unit-4-messages.md', 'unit-6-native-media.md'].map(file => [file, sha(git('show', `${ios}:docs/reports/main-batch4/ios/${file}`))]));
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.equal(changed.length, 6);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(git('show', `${implementation}:${file}`))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(sha(fs.readFileSync(path.join(root, file))), hash, file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared', 'infra']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const cli = file => {
  const text = fs.readFileSync(path.join(here, file), 'utf8');
  assert(!text.includes('### Error'), file);
  return JSON.parse(text.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
};
const wk = file => JSON.parse(fs.readFileSync(path.join(here, file), 'utf8')).results;
assert.equal(cli('unit-10-baseline.chromium.txt').bugReproduced, true);
assert.equal(wk('unit-10-first.webkit.json')[0].result.bugReproduced, true);
const chromium = cli('unit-10-final.chromium.txt');
const wkResult = wk('unit-10-settled.webkit.json')[0]; assert.equal(wkResult.pass, true);
const webkit = wkResult.result;
for (const result of [chromium, webkit]) {
  assert.equal(result.cases.length, 7); assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []);
  assert.equal(result.proof.reads.length, 20); assert(result.proof.reads.every(row => row.method === 'get'));
  assert.equal(result.mediaReads.length, 9); assert.equal(result.proof.bytes.fetches.length, 7);
  assert(result.proof.bytes.fetches.every(row => row.credentials === 'include' && row.cache === 'no-store'));
  assert.equal(result.proof.bytes.created.length, 5);
  assert(result.proof.bytes.created.every(url => result.proof.bytes.revoked.includes(url)));
  assert.deepEqual(result.proof.opens, [101, 101]); assert.deepEqual(result.proof.enters, [920]);
  assert(result.cases[2].size.height < 200); assert.equal(result.cases[2].size.imageWidth, 120);
  assert(result.mediaReads.includes('https://b4-media.invalid/verses/920/showcase/works/101/image'));
  assert(result.mediaReads.includes('https://b4-legacy.invalid/original-object.png'));
}
const regression = wk('unit-10-navigation-repeat.webkit.json')[0];
assert.equal(regression.pass, true); assert.equal(regression.result.cases.length, 7);
assert.deepEqual(regression.result.errors, []); assert.deepEqual(regression.result.external, []);
assert(regression.result.fixtureWrites.every(row => /presence\/heartbeat|\/read$/.test(row.path)));
const tests = fs.readFileSync(path.join(here, 'unit-10-tests.txt'), 'utf8');
assert(/(?:#|ℹ) pass 36/.test(tests)); assert(/(?:#|ℹ) fail 0/.test(tests));
assert(fs.readFileSync(path.join(here, 'unit-10-lint.txt'), 'utf8').includes('0 errors, 0 warnings'));
const captures = Object.fromEntries(['chromium', 'webkit'].map(engine => {
  const file = `unit-10-preview.${engine}.png`, bytes = fs.readFileSync(path.join(here, file));
  return [file, { sha256: sha(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'unmodified synthetic browser fixture; inspected' }];
}));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const ids = value => [...value.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, implementation, inputMessage: '09ed2422-6ed6-4bf8-b2a4-db09f618a077', inputs,
  task: 'android-continue', execution: 'android-mvb668yc-7ol6z', sourceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  backendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  backendNativeSharedInfraUnchanged: true, focusedTests: 36, lint: '0 errors, 0 warnings',
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: legal.activationAllowed,
  ledgerIdsPreserved: ids(ledger).length, chromium, webkit, regression: regression.result, captures,
  latestConsumedServer: '2739c3428e54a94cfb33c2b6cf9633c10a312d5f', latestConsumedIos: ios, peerReports,
  limits: ['Native candidate touch/VoiceOver and decode unverified; no installed correction or owner acceptance.',
    'Caser Verse195/work1943 legacy media still needs server authorized original-object resolution and phone decode.',
    'Main Look Into flattened discussion, inline editing/durable operation adaptation and tab-list position remain pending.',
    'One initial full-app local loading timeout and one absent local-server attempt retained; causes not attributed to production.',
    'No build/install/phone/production/schema/environment/deploy or real social actions.'],
};
fs.writeFileSync(path.join(here, 'unit-10-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputs: 2, peerReports: 2, runtimeFiles: 5, tests: 36, browsers: 2, legalBindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
