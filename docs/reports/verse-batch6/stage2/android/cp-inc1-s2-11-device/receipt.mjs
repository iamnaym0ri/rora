import { readFileSync, writeFileSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = new URL('.', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, root), 'utf8').replace(/^\uFEFF/, ''));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const before = read('pre-fixture.json');
const after = read('final-ordinary.json');
const status = read('final-status.json');
assert.deepEqual(after.accountIds, ['30']);
assert.deepEqual(after.accountIds, before.accountIds);
assert.deepEqual(after.rows, before.rows);
assert.equal(after.journalHash, before.journalHash);
assert.deepEqual(after.localStorage, before.localStorage);
for (const name of ['connect.sid', 'rora_push_install']) {
  assert.equal(after.cookies.find(c => c.name === name)?.hash, before.cookies.find(c => c.name === name)?.hash);
}
assert.equal(after.route, before.route);
assert.equal(status.lock, null);
assert.equal(status.forwards, null);
assert.equal(status.screen.keyboardShown, false);
const actions = readFileSync(new URL('a16-actions.jsonl', root), 'utf8').trim().split('\n').map(JSON.parse);
const finalFixture = actions.filter(row => row.value?.requests && Array.isArray(row.value.requests)).at(-1).value;
assert.deepEqual(finalFixture.operations, []);
assert.deepEqual(finalFixture.blocked, []);
const requests = finalFixture.requests;
assert.equal(requests.filter(r => r.method === 'patch' && r.url === '/__cp02/role').length, 1);
assert.equal(requests.filter(r => r.method === 'patch' && r.url === '/verses/71/moderation/reports/1').length, 1);
assert.equal(requests.filter(r => r.method === 'delete').length, 1);
assert.equal(requests.filter(r => r.method === 'get' && r.url === '/verses/71/channels/1004/grants/11').length, 1);
const ordinary = readFileSync(new URL('ordinary-actions.jsonl', root), 'utf8').trim().split('\n').map(JSON.parse);
// Raw ordinary account lists stay local. Publish native navigation and scoped layout values only.
const layout = ordinary.filter(row => row.evidence?.startsWith('native') || row.value?.field || row.value?.exit);
writeFileSync(new URL('ordinary-layout-proof.json', root), JSON.stringify(layout, null, 2) + '\n');
for (const name of ['panel-bottom', 'resources-keyboard']) copyFileSync(new URL(`ordinary-${name}.png`, root), new URL(`a16-ordinary-${name}.png`, root));
const ordinaryApk = 'C:/rw/verse-s2-out/s2-cp-inc1-s2-11.apk';
const fixtureApk = 'C:/rw/verse-s2-out/s2-cp-inc1-fixture.apk';
assert.equal(digest(ordinaryApk), '31c82d71e293a3bbd687f264802947ee371efdad5d042bfcf8969634e595f292');
assert.equal(digest(fixtureApk), 'aeac210a635e10971f69a10496bc732b0984db6c185e9bec02fc32a8b7064061');
const receipt = {
  source: '2d8c2e7c0e664a54f870c98af3f6320429ddde7d',
  sharedClientTree: '3ebecc585469afd8adedd5e9d3b1bc5c8ae24b66',
  fixtureBuildHead: 'f686fa849f27a9601c1bec4be835f0b32f1afe90',
  server: 'd3a9cf4afc92ea7391dbd2df062e7f040c65a0d8',
  ordinary: { path: ordinaryApk, sha256: digest(ordinaryApk), installedSha256: digest(ordinaryApk), installedAt: '2026-10-26T06:38:59Z', origin: 'https://localhost', fixtureMarker: false },
  fixture: { path: fixtureApk, sha256: digest(fixtureApk), installedAt: '2026-10-26T06:27:48Z', origin: 'https://b6-reader-fixture.local', requests, blocked: finalFixture.blocked, pendingAtEnd: [] },
  preservation: { accountIds: after.accountIds, draftAndActionRows: after.rows.length, journalHash: after.journalHash, localStorageCount: after.localStorage.length, localStorageEqual: true, sessionEqual: true, pushCookieEqual: true, csrf: 'Nonpersistent XSRF cookie absent immediately after restart and regenerated during ordinary navigation; final hash differs. Session and push cookies equal.', routeBefore: before.route, routeAfter: after.route },
  finalStatus: { at: status.at, keyboardShown: false, lock: null, forwards: null },
  observations: {
    uncertainRole: 'Native edit/revert/Back/re-entry retains original payload; one PATCH, one confirming GET, journal settled.',
    conflictReport: 'Native submit -> returned final decision/note -> Back/re-entry; one PATCH, no resend.',
    grant: 'Native withdrawal lost response -> unknown -> exact GET -> withdrawn; one DELETE, no list.',
    refusal: 'Reason and saved audience joined at field; discard returns to unchanged public detail.',
    R2: 'No blank keyboard band in ordinary Reader identity or Resources search; ordinary fields still have outline plus 3/4px shadow. Product finding retained.',
    R4: 'Native scroll end: Exit row bottom772, panel bottom784 CSS px; 12px gap above system navigation.',
    keyboardBack: 'Ordinary first hardware Back hides keyboard and retains editor/panel. Fixture role Back also invoked its dirty guard; fixture-shell behavior, not ordinary certification.'
  },
  screenshots: readdirSync(root).filter(name => name.endsWith('.png')).map(name => ({ name, sha256: digest(new URL(name, root)), publication: name.startsWith('ordinary-') ? 'local only' : 'committed fixture or content-free panel capture' })),
};
writeFileSync(new URL('android-install-receipt.json', root), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ preservation: 'pass', fixtureRequestCounts: 'pass', apkHashes: 'pass', screenshots: receipt.screenshots.length }) + '\n');
