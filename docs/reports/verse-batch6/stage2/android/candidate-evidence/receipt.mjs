// Read existing artifacts only; no phone interaction or production access.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root = new URL('.', import.meta.url);
const raw = n => readFileSync(new URL(n, root), 'utf8').replace(/^\uFEFF/, '');
const read = n => JSON.parse(raw(n));
const hash = b => createHash('sha256').update(b).digest('hex');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const base = git('rev-parse', '3c5c32d3'), product = git('rev-parse', 'eef4bf0f1');
const server = git('rev-parse', '5f938b1e'), ios = git('rev-parse', '95ae9d777');
const paths = git('diff', '--name-only', base, product, '--', 'rora-frontend/src').split('\n');
assert.equal(paths.length, 5);
for (const path of ['rora-frontend/src/main', 'rora-frontend/android', 'rora-frontend/ios', 'backend-logic', 'shared']) assert.equal(git('rev-parse', `${base}:${path}`), git('rev-parse', `${product}:${path}`), path);
for (const path of ['backend-logic', 'shared/contracts']) assert.equal(git('rev-parse', `${server}:${path}`), git('rev-parse', `${product}:${path}`), path);
assert.equal(git('rev-parse', `${ios}:rora-frontend/ios`), git('rev-parse', `${product}:rora-frontend/ios`));
const supplied = {
  'docs/reports/verse-batch6/stage2/imac/cp09-ce76bc7f-review.md': '02ded4a9850ba98af375004a526c6590cb74ec2fc7c5751d12a2212eeb334d57',
  'docs/reports/verse-batch6/stage2/imac/final-ios-source-20261027.md': 'f745a7f5b0835949c8358f924e4d3ea5cc9302d0e372aea73e7b69fcae50f091',
  'docs/reports/verse-batch6/stage2/imac/cp09-iphone-proof-table.md': 'e8c53bf300588938bfc2c927aafd3b68c10c1f81d6795313e9c60618ddeb438d',
  'docs/reports/verse-batch6/stage2/imac/cp09-iphone-setting-delta.md': '38aa826b73206be2042559bd8226595e8d2c149bfa8c8468401aa57fe404bdfc',
  'docs/reports/verse-batch6/stage2/imac/cp09-ce76bc7f-evidence/ios-install-receipt.json': 'c035a1589cb64720a68b3bc6549012dde3c6ab1114a56f5c92287b523c040151',
  'docs/batch6/agent-context/imac.md': '7acab1d345c92e8b7a05fc50bc91b6b18ecb8863ba9a92e1ad1988caa60e8c20',
};
for (const [path, expected] of Object.entries(supplied)) assert.equal(hash(execFileSync('git', ['show', `${ios}:${path}`])), expected, path);
const pre = read('pre-install-fresh.json'), post = read('preservation-final.json'), final = read('final-status.json');
for (const key of ['accountIds', 'route', 'journalHash', 'rows', 'localStorage']) assert.deepEqual(post[key], pre[key], key);
assert.deepEqual(post.accountIds, ['30']); assert.equal(post.rows.length, 0);
for (const name of ['connect.sid', 'rora_push_install']) assert.deepEqual(post.cookies.filter(c => c.name === name), pre.cookies.filter(c => c.name === name), name);
assert.equal(final.lock, null); assert.equal(final.forwards, null); assert.equal(final.screen.keyboardShown, false);
assert.equal(raw('font-before.txt').trim(), '1.0'); assert.equal(raw('font-final.txt').trim(), '1.0');
const signer = '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556';
assert.ok(raw('signature-final.txt').includes(signer));
function artifact(tag, source, installed, fixture) {
  const path = `C:/rw/verse-s2-out/s2-${tag}.apk`, bytes = readFileSync(path), zip = readZip(bytes);
  const config = JSON.parse(entryBytes(bytes, zip.find(e => e.name === 'assets/capacitor.config.json')));
  const js = zip.filter(e => e.name.startsWith('assets/public/') && e.name.endsWith('.js')).map(e => entryBytes(bytes, e).toString('utf8')).join('\n');
  assert.equal(config.server.hostname, fixture ? 'b6-reader-fixture.local' : 'localhost');
  for (const marker of ['__CP09_FULL__', '__CP04_FIXTURE__', '__CP05_FIXTURE__', '__CP0607_FIXTURE__', 'Candidate resources']) assert.equal(js.includes(marker), fixture, marker);
  const sha256 = hash(bytes); if (installed) assert.ok(raw(installed).includes(sha256));
  return { path, source: git('rev-parse', source), sha256, bytes: bytes.length, hostname: config.server.hostname, fixture, installed: !!installed, bundledAssetCount: zip.filter(e => e.name.startsWith('assets/public/') && !e.name.endsWith('/')).length };
}
const artifacts = [artifact('candidate-fixture', 'a724a2ca3', null, true), artifact('candidate-fixture2', product, 'installed-fixture.txt', true), artifact('candidate-ordinary', product, 'installed-ordinary.txt', false)];
const before = read('statement-before.json').value, saved = read('statement-saved.json').value, reopened = read('statement-reopened.json').value;
const writes = reopened.requests.filter(r => r.method === 'patch' && r.path.endsWith('/admin/config'));
assert.equal(writes.length, 1);
const tagline = writes[0].body.builder_config.tagline;
assert.notEqual(before.fields.find(f => f.id === 'sw-wall-statement').value, tagline);
assert.equal(reopened.fields.find(f => f.id === 'sw-wall-statement').value, tagline);
assert.ok(reopened.requests.slice(reopened.requests.indexOf(writes[0]) + 1).some(r => r.method === 'get' && r.path.endsWith('/showcase/runtime')));
assert.match(saved.text, /Candidate checked\./);
assert.match(read('resource-edit-entry.json').value.text, /Edit resource/);
assert.match(read('reader-about-label.json').value.text, /Comment on Reader works/);
assert.doesNotMatch(read('reader-about-label.json').value.text, /Post in Verse chat/);
const actions = raw('actions.jsonl').trim().split('\n').map(JSON.parse);
const geometry = actions.find(v => v.value?.scale === '130%' && Array.isArray(v.value.heading));
assert.equal(geometry.value.scroll, 0); assert.ok(geometry.value.heading[0].top > 100);
const smoke = read('ordinary-smoke.json'); assert.equal(smoke[0].value.fixture, false); assert.equal(smoke.at(-1).value.path, pre.route); assert.equal(smoke.at(-1).value.dialogs, 0); assert.equal(smoke.at(-1).value.overflow, false);
assert.match(raw('focused-after.txt'), /pass 5/); assert.match(raw('focused-before.txt'), /fail 4/); assert.match(raw('focused-before.txt'), /pass 1/);
assert.match(raw('freeze.txt'), /9813\/9813 passed/); assert.match(raw('isolation.txt'), /17 files clean/); assert.match(raw('operations.txt'), /18\/18/);
const release = JSON.parse(readFileSync('shared/legal/release.json', 'utf8')); assert.equal(release.activationAllowed, false);
for (const path of paths) assert.equal(JSON.stringify(release).includes(path), false, `No existing legal binding: ${path}`);
const receipt = { base, product, server, ios, sharedClientTree: git('rev-parse', `${product}:rora-frontend/src`), paths,
  nativeTree: git('rev-parse', `${product}:rora-frontend/ios`), backendAndContractsEqual: true, mainUnchanged: true, inputArtifactHashes: supplied,
  artifacts, installed: { ...artifacts.at(-1), signer, signingPreserved: true, fixtureAbsent: true, lastUpdateTime: final.rora.lastUpdateTime },
  preservation: { accountIds: post.accountIds, route: post.route, durableRows: post.rows.length, journalHash: post.journalHash, journalEqual: true, localStorageEqual: true, sessionEqual: true, pushEqual: true,
    cookieChanges: pre.cookies.filter(c => !post.cookies.some(d => d.name === c.name && d.host === c.host && d.hash === c.hash)).map(c => ({ name: c.name, host: c.host, state: post.cookies.some(d => d.name === c.name && d.host === c.host) ? 'changed' : 'absent' })) },
  final: { fontScale: 1, osSizeChanged: false, resourceFixtureCssScale: '130%', keyboardShown: false, lock: null, forwards: null, smoke: 'PASS' },
  tests: { focused: '5/5', oldSource: '1 pass / 4 fail: text, blank, Edit entry, Reader label', isolation: 17, operations: 18, freeze: '9813/9813', legal: 'activationAllowed=false; same four inherited readiness failures; no bound source changed' },
  observations: { statement: { writes: 1, freshRuntimeRead: true, reopenedValueEqual: true, rawBlankFallback: 'focused test only' }, resource: geometry.value, about: 'Reader member label; no changed capabilities or request' },
  limits: ['Development candidate, not combined R2 or release install.', '18 P-half rows stay UNVERIFIED with their existing reasons; no fixture reruns or promotions.', 'Fresh statement runtime GET is recorded but the predecessor fixture does not snapshot that GET response; updated wall capture and reopened value support client projection only.', 'Resource CSS130 is not an OS text-size proof; prior normal OS passes carry; iPhone successor review remains required.', 'No production access, real business writes, new DB proof or owner acceptance.'],
  screenshots: readdirSync(root).filter(n => n.endsWith('.png')).map(name => ({ name, sha256: hash(readFileSync(new URL(name, root))) })),
};
writeFileSync(new URL('android-install-receipt.json', root), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ product, installed: receipt.installed.sha256, preservation: receipt.preservation, final: receipt.final, screenshots: receipt.screenshots.length }) + '\n');
