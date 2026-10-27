// Existing evidence only; no device operations or production access.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root = new URL('.', import.meta.url);
const raw = path => readFileSync(new URL(path, root), 'utf8').replace(/^\uFEFF/, '');
const read = path => JSON.parse(raw(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const base = git('rev-parse', '411d40c7'), product = git('rev-parse', 'e4666d7c4');
const server = git('rev-parse', '5f938b1e'), ios = git('rev-parse', '95ae9d777');
const review = '7aa5d50e48dd0e742dd6f6579a4cde192adb5ad5';
const supplied = {
  'docs/reports/verse-batch6/stage2/imac/client-review-411d40c7.md': '4ce1865198cd2a2216e718ad781fb2c2e06e390a111307975721674831fc1e71',
  'docs/reports/verse-batch6/stage2/imac/client-review-411d40c7-evidence/real-entry-tests.txt': 'f08e6d84f3e9b4c21a7ab5dadd61beed662b08db1fe704859013f58e6f166406',
  'docs/reports/verse-batch6/stage2/imac/client-review-411d40c7-evidence/real-entry-observations.json': '84be7791c75ee6b74c63040086ec23f35ce4a6434c202a0152dfae2de622438c',
  'docs/batch6/agent-context/imac.md': 'bf859bef817838494c2bcc66d944255ed15112fd535c60e38a8f3bb718b06363',
};
for (const [path, expected] of Object.entries(supplied)) assert.equal(hash(execFileSync('git', ['show', `${review}:${path}`])), expected, path);
for (const path of ['backend-logic', 'shared/contracts']) assert.equal(git('rev-parse', `${product}:${path}`), git('rev-parse', `${server}:${path}`), path);
for (const path of ['rora-frontend/ios', 'rora-frontend/android', 'rora-frontend/src/main']) assert.equal(git('rev-parse', `${product}:${path}`), git('rev-parse', `${base}:${path}`), path);
assert.equal(git('rev-parse', `${product}:rora-frontend/ios`), git('rev-parse', `${ios}:rora-frontend/ios`));
for (const ref of [server, ios]) assert.ok(Number(git('show', '-s', '--format=%ct', product)) > Number(git('show', '-s', '--format=%ct', ref)));
const paths = git('diff', '--name-only', base, product, '--', 'rora-frontend/src').split('\n');
assert.deepEqual(paths, ['rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx', 'rora-frontend/src/blocks/features/showcase/ShowcaseStatementEditor.jsx', 'rora-frontend/src/verseNav.jsx']);
const proofPath = 'docs/reports/verse-batch6/stage2/android/client-candidate-proof.md';
const partialRows = text => text.replaceAll('\r\n', '\n').split('\n').filter(line => /^\| \d+ \|/.test(line));
const oldRows = partialRows(execFileSync('git', ['show', `${base}:${proofPath}`], { encoding: 'utf8' }));
assert.equal(oldRows.length, 18);
assert.deepEqual(partialRows(readFileSync(proofPath, 'utf8')), oldRows, 'all18 partial-row reasons unchanged');
const release = JSON.parse(execFileSync('git', ['show', `${product}:shared/legal/release.json`], { encoding: 'utf8' }));
assert.equal(release.activationAllowed, false);
const boundHash = hash(execFileSync('git', ['show', `${product}:rora-frontend/src/verseNav.jsx`]));
assert.ok(JSON.stringify(release).includes(boundHash), 'legal binding equals normalized committed source');
const pre = read('preservation-before.json'), post = read('preservation-final.json'), final = read('final-status.json');
for (const key of ['accountIds', 'route', 'journalHash', 'rows', 'localStorage']) assert.deepEqual(post[key], pre[key], key);
assert.deepEqual(post.accountIds, ['30']); assert.equal(post.rows.length, 0);
for (const name of ['connect.sid', 'rora_push_install']) assert.deepEqual(post.cookies.filter(c => c.name === name), pre.cookies.filter(c => c.name === name), name);
assert.equal(final.lock, null); assert.equal(final.forwards, null); assert.equal(final.screen.keyboardShown, false);
assert.equal(raw('font-before.txt').trim(), '1.0'); assert.equal(raw('font-final.txt').trim(), '1.0');
const signer = '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556';
assert.ok(raw('signature-final.txt').includes(signer));
function artifact(fixture) {
  const tag = fixture ? 'fixture' : 'ordinary';
  const path = `C:/rw/verse-s2-out/s2-candidate-correction-${tag}.apk`, bytes = readFileSync(path), zip = readZip(bytes);
  const config = JSON.parse(entryBytes(bytes, zip.find(e => e.name === 'assets/capacitor.config.json')));
  const js = zip.filter(e => e.name.startsWith('assets/public/') && e.name.endsWith('.js')).map(e => entryBytes(bytes, e).toString()).join('\n');
  assert.equal(config.server.hostname, fixture ? 'b6-reader-fixture.local' : 'localhost');
  for (const marker of ['__CP09_FULL__', '__CP04_FIXTURE__', '__CP05_FIXTURE__', '__CP0607_FIXTURE__', 'Candidate resources']) assert.equal(js.includes(marker), fixture, marker);
  const sha256 = hash(bytes); assert.ok(raw(`installed-${tag}.txt`).includes(sha256));
  return { path, source: product, sha256, bytes: bytes.length, hostname: config.server.hostname, fixture, installed: true };
}
const before = read('statement-real-entry.json').value, after = read('statement-reopened.json').value;
const initial = before.requests.find(r => r.path.includes('/enter/')).response.verse;
assert.equal(Object.hasOwn(initial, 'builder_config'), false);
assert.equal(before.fields.find(f => f.id === 'sw-wall-statement').value, initial.manifest.builderSurface.tagline);
assert.equal(before.requests.filter(r => r.method === 'patch').length, 0);
const writes = after.requests.filter(r => r.method === 'patch' && r.path.endsWith('/admin/config'));
assert.equal(writes.length, 1);
const canonical = writes[0].response.verse.compiled_payload.manifest.builderSurface.tagline;
assert.notEqual(canonical, writes[0].response.verse.builder_config.tagline);
assert.equal(after.fields.find(f => f.id === 'sw-wall-statement').value, canonical);
const fresh = after.requests.slice(after.requests.indexOf(writes[0]) + 1).find(r => r.path.endsWith('/showcase/runtime') && r.method === 'get');
assert.equal(fresh.response.runtime.identity.statement, canonical);
assert.ok(raw('statement-confirmed.json').includes('Content and identity'));
const actions = raw('actions.jsonl').trim().split('\n').map(JSON.parse);
assert.ok(actions.some(row => row.value?.disabled === true && row.value?.writes === 0 && row.value?.entryWithoutConfig === true));
assert.ok(actions.some(row => row.value?.disabled === true && row.value?.writes === 1 && row.value?.value === canonical));
const smoke = read('ordinary-smoke.json'); assert.equal(smoke[0].value.fixture, false); assert.equal(smoke.at(-1).value.path, pre.route);
assert.equal(smoke.at(-1).value.dialogs, 0); assert.equal(smoke.at(-1).value.overflow, false);
assert.match(raw('real-entry-before.txt'), /pass 2/); assert.match(raw('real-entry-before.txt'), /fail 8/); assert.match(raw('real-entry-after.txt'), /pass 10/);
assert.match(raw('freeze.txt'), /9813\/9813 passed/); assert.match(raw('operations.txt'), /18\/18/); assert.match(raw('isolation.txt'), /17 files clean/);
const receipt = { base, product, server, ios, review, inputArtifactHashes: supplied, paths,
  sharedClientTree: git('rev-parse', `${product}:rora-frontend/src`), iosNativeTree: git('rev-parse', `${product}:rora-frontend/ios`),
  backendAndContractsEqual: true, nativeEqual: true, mainUnchanged: true, activationAllowed: false, refreshedLegalBinding: { path: 'rora-frontend/src/verseNav.jsx', sha256: boundHash },
  artifacts: [artifact(true), artifact(false)], signer, installedAt: final.rora.lastUpdateTime,
  preservation: { accountIds: post.accountIds, route: post.route, journalHash: post.journalHash, durableRows: post.rows.length, sessionEqual: true, pushEqual: true, localStorageEqual: true,
    cookieChanges: pre.cookies.filter(c => !post.cookies.some(d => c.host === d.host && c.name === d.name && c.hash === d.hash)).map(c => ({ host: c.host, name: c.name, state: post.cookies.some(d => c.host === d.host && c.name === d.name) ? 'changed' : 'absent' })) },
  final: { fontScale: 1, osSizeChanged: false, keyboardShown: false, lock: null, forwards: null, smoke: 'PASS', fixtureAbsentFromOrdinary: true },
  tests: { realEntry: '10/10', oldSource: '2 pass / 8 fail', isolation: 17, operations: 18, freeze: '9813/9813', lint: '0 errors; same 3 inherited warnings', legal: 'same 4 inherited readiness issues' },
  observations: { initialWithoutBuilderConfig: true, disabledUnchangedSave: true, writes: 1, staleResponseColumn: true, freshRuntimeResponse: true, canonicalReopen: true, automaticPanelReturn: true },
  limits: ['Development candidate, not combined R2 or release install.', 'Fixture memory transport is not deployed persistence; fresh-entry/blank/uncertainty proof is I, not new native proof.', '18 P-half rows remain UNVERIFIED with exact earlier reasons; no reruns/promotions.', 'Corrected iPhone statement and six-file Back delta await independent physical review.', 'No production access, real business writes, new DB proof or owner acceptance.'],
  screenshots: readdirSync(root).filter(n => n.endsWith('.png')).map(name => ({ name, sha256: hash(readFileSync(new URL(name, root))) })),
};
writeFileSync(new URL('android-install-receipt.json', root), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ product, installed: receipt.artifacts.at(-1).sha256, preservation: receipt.preservation, final: receipt.final, screenshots: receipt.screenshots.length }) + '\n');
