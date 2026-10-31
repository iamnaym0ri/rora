import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const operation = '733c1dce-9e70-41d1-9c82-0f06b7bd287d';
const release = '662e3cf2f48468b657189c424bf9c95a12ab5f41';
// Keep only the owned test's receipts, never unrelated thread metadata.
for (const name of ['send-receipt.json', 'unsend-receipt.json']) {
  const receipt = read(name);
  receipt.requests = receipt.requests.filter(r => r.path.includes(operation) || r.path === '/rora/main/messages/send-staged' || r.path === '/rora/main/messages/339');
  receipt.minimisation = 'Owned test only; no request headers, credentials, media URLs or unrelated response metadata';
  writeFileSync(new URL(name, import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
}
const before = read('preservation-before.json'), after = read('preservation-after.json');
const prior = read('../release1/preservation-after.json');
assert.equal(before.journalHash, prior.journalHash);
assert.deepEqual(before.accounts, [30]); assert.deepEqual(after.accounts, [30]);
const originals = before.rows.filter(r => r.key !== 'draft:message:main:2');
assert.equal(originals.length, 4);
for (const row of originals) assert.deepEqual(after.rows.find(r => r.key === row.key), row);
assert.deepEqual(after.rows.map(r => r.key).sort(), before.rows.map(r => r.key).sort());
for (const snapshot of [before, after]) {
  assert.equal(snapshot.drafts, 5); assert.equal(snapshot.actions, 0); assert.equal(snapshot.mutations, 0);
  assert.deepEqual(snapshot.dmEnvelope, {textEmpty:true, replyEmpty:true, files:0, selection:0, gifHint:false});
  assert.equal(snapshot.journalHash, snapshot.workingHash);
}
assert.deepEqual(after.cookies, before.cookies);
assert.deepEqual(after.storage.filter(s => !s.key.startsWith('rora.recovery')), before.storage.filter(s => !s.key.startsWith('rora.recovery')));
const send = read('send-receipt.json'), unsend = read('unsend-receipt.json');
const uploads = send.requests.filter(r => r.path.endsWith('/0'));
assert.equal(uploads.length, 1); assert.equal(uploads[0].httpStatus, 201); assert.equal(uploads[0].response.state, 'stored');
const publishes = send.requests.filter(r => r.path === '/rora/main/messages/send-staged');
assert.equal(publishes.length, 1); assert.equal(publishes[0].httpStatus, 201);
assert.equal(publishes[0].response.payload.id, 339); assert.equal(publishes[0].response.payload.senderId, 30);
assert.equal(publishes[0].response.payload.threadId, 2);
assert(unsend.requests.some(r => r.method === 'DELETE' && r.path === '/rora/main/messages/339' && r.httpStatus === 200 && r.response.messageId === 339));
const logs = readFileSync(new URL('phone-actions.jsonl', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const persisted = logs.find(r => r.result?.value?.found === true && r.result.value.failed === false);
assert(persisted?.result.value.images.some(i => i.loaded && i.alt === 'sweep-release1-retry-android-20261029.png'));
const absent = logs.find(r => r.result?.value?.testRemaining === false && r.result.value.failedCount === 0);
assert(absent.result.value.composerEmpty); assert.equal(absent.result.value.images, 0);
const healthBefore = read('health-before.json'), healthAfter = read('health-after-upload.json'), healthFinal = read('health-final.json');
assert.equal(healthBefore.knownContent.window.scans, 0);
for (const h of [healthAfter, healthFinal]) {
  assert.equal(h.httpStatus, 200); assert.equal(h.status, 'ok'); assert.equal(h.deployedSha, release);
  assert.equal(h.knownContent.state, 'ready'); assert(h.knownContent.window.scans >= 1);
  assert.equal(h.knownContent.window.successRate, 1);
  assert.equal(h.knownContent.holds.not_ready, 0); assert.equal(h.knownContent.holds.matcher_error, 0);
  assert.equal(h.knownContent.lastErrorReason, null); assert(h.knownContent.lastSuccessAt);
}
const a = read('installed-before.json'), b = read('installed-after.json');
assert.equal(a.sha256, b.sha256); assert.equal(a.release, release); assert.equal(new Set(Object.values(a.frontendTrees)).size, 1);
const localApk = 'C:/rw/verse-s2-out/s2-s2-ux2r.apk';
assert.equal(createHash('sha256').update(readFileSync(localApk)).digest('hex'), a.sha256);
const end = read('phone-end.json'); assert.equal(end.rora.foreground, false); assert.equal(end.screen.keyboardShown, false); assert(!end.forwards); assert(!end.lock);
const cleanup = read('generated-file-cleanup.json'); assert.equal(cleanup.result, 'generated-file-absent');
const guards = ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json'].map(path => ({path, disabled:JSON.parse(readFileSync(path, 'utf8')).git?.deploymentEnabled === false}));
assert(guards.every(g => g.disabled)); assert.equal(JSON.parse(readFileSync('shared/legal/release.json', 'utf8')).activationAllowed, false);
const result = {
  at:new Date().toISOString(), release, verdict:'Android unchanged installed artifact and benign upload/reversal verified; no new install',
  operation, slot:0, messageId:339, threadId:2, account:30, counterparty:28,
  nativeSends:1, uploadAttempts:uploads.length, storedHttp:201, publishedHttp:201, unsendHttp:200,
  persistedObservationAt:persisted.at, absentObservationAt:absent.at,
  preservation:{originalRowsUnchanged:4, totalDrafts:5, actions:0, mutations:0, cookieHashesUnchanged:true, pushStorageUnchanged:true, changedRow:'existing empty draft:message:main:2 envelope only', wholeJournalUnchanged:false, finalJournal:after.journalHash},
  installedApkSha256:a.sha256, localApk, frontendTrees:a.frontendTrees,
  healthBefore, healthAfter, healthFinal, globalCountersNotAttributedWhollyToAndroid:true,
  cleanup, phoneEnd:end, guards, activationAllowed:false,
  limits:['Sender-side persistence/image proof, not a separate peer-device receipt', 'Prior cancelled operation storage reconciliation remains with server', 'No new build/install, store step, owner acceptance or batch-wide completion claim']
};
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({verdict:result.verdict, operation, messageId:339, preservation:result.preservation, installedApkSha256:a.sha256}) + '\n');
