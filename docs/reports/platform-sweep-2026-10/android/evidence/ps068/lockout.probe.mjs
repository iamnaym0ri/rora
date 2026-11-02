// Server review probe (PS-FUNC-WEB-068): android 7dfa382b createComposerStages + the REAL createRecoveryStore.
// After a Verse post Create whose response is lost (stages frozen), the next post with media in the same composer
// scope is refused even with NEW files, and the server's answer for the frozen slot ("published" = the earlier
// create consumed it) is never read. The only exit is the store's 7-day draft TTL.
import assert from 'node:assert/strict';
const root = process.argv[2];
const { createComposerStages } = await import(`${root}/rora-frontend/src/platform/composerStages.js`);
const { createRecoveryStore } = await import(`${root}/rora-frontend/src/platform/recoveryStore.js`);
let clock = Date.parse('2026-11-02T00:00:00Z');
const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k), flush: async () => true };
const store = createRecoveryStore({ storage, now: () => clock });
const boundary = { capture: () => 1, current: () => true, account: () => 30 };
const calls = []; let serverSlot = 'absent';
const http = { post: async (url, body) => {
  calls.push(url);
  const contract = 'composer-stage-2026-11-01.2';
  if (url.endsWith('/status')) return { data: serverSlot === 'absent' ? { contract, state: 'absent' }
    : serverSlot === 'published' ? { contract, state: 'published', reconciliationRequired: true }
    : { contract, state: 'stored', media: { slot: 0, source: JSON.parse(JSON.stringify(body.source)) }, expiresAt: new Date(clock + 3600e3).toISOString() } };
  const source = JSON.parse(body.get('source'));
  serverSlot = 'stored';
  return { data: { contract, state: 'stored', media: { slot: 0, source }, expiresAt: new Date(clock + 3600e3).toISOString() } };
} };
const stages = createComposerStages({ store, boundary, http, now: () => clock });
const target = { kind: 'verse_post', verseType: 'aesthetics', verseId: '1' };
const scope = 'aesthetic:1:1:new';
const png = (name, n) => new File([new Uint8Array([137, 80, 78, 71, n])], name, { type: 'image/png' });
const picked = await stages.select(30, scope, target, [png('a.png', 1)]);
await stages.freeze(30, scope, target, picked.operationId);           // Create sent; its response is lost
serverSlot = 'published';                                               // the server consumed the stage: the post exists
const before = calls.length;
const out = await stages.select(30, scope, target, [png('b.png', 2)]).then(() => 'allowed', (e) => e.message);
console.log(JSON.stringify({ case: 'next post with NEW media, same Verse composer', outcome: out, statusReadsOfFrozenSlot: calls.slice(before).filter((u) => u.endsWith('/status')).length }));
assert.match(out, /Publication is not confirmed/);
clock += 6 * 86400e3;
console.log(JSON.stringify({ case: 'six days later', outcome: await stages.select(30, scope, target, [png('c.png', 3)]).then(() => 'allowed', (e) => e.message) }));
clock += 1.1 * 86400e3;
serverSlot = 'absent';  // the mock server has one slot; a NEW operation's slot is absent there
console.log(JSON.stringify({ case: 'after the 7-day draft TTL', outcome: await stages.select(30, scope, target, [png('d.png', 4)]).then(() => 'allowed', (e) => e.message) }));
// A DEFINITE refusal that wrote nothing (the create's own 429 rate limit, 5/min; or a 400 meta validation, 403):
// useComposerStages.post releases the fence only for 422 content_refused, so the slot is still 'stored' on the
// server (nothing consumed) and the composer is locked all the same.
{
  const mem2 = new Map(); let c2 = Date.parse('2026-11-02T00:00:00Z'); let slot2 = 'absent'; const calls2 = [];
  const storage2 = { getItem: (k) => mem2.get(k) ?? null, setItem: (k, v) => mem2.set(k, v), removeItem: (k) => mem2.delete(k), flush: async () => true };
  const store2 = createRecoveryStore({ storage: storage2, now: () => c2 });
  const http2 = { post: async (url, body) => {
    calls2.push(url); const contract = 'composer-stage-2026-11-01.2';
    if (url.endsWith('/status')) return { data: slot2 === 'absent' ? { contract, state: 'absent' }
      : { contract, state: 'stored', media: { slot: 0, source: JSON.parse(JSON.stringify(body.source)) }, expiresAt: new Date(c2 + 3600e3).toISOString() } };
    slot2 = 'stored'; return { data: { contract, state: 'stored', media: { slot: 0, source: JSON.parse(body.get('source')) }, expiresAt: new Date(c2 + 3600e3).toISOString() } };
  } };
  const s2 = createComposerStages({ store: store2, boundary, http: http2, now: () => c2 });
  const p = await s2.select(30, scope, target, [png('a.png', 1)]);
  await s2.freeze(30, scope, target, p.operationId);            // useComposerStages.post line 31
  const createError = { response: { status: 429, data: { error: 'Too many requests' } } };  // verseController.js:103
  const releases = createError.response.status === 422 && createError.response.data?.code === 'content_refused'; // post() lines 38-40
  const sameFile = await s2.select(30, scope, target, [png('a.png', 1)]).then(() => 'allowed', (e) => e.message);
  const newFile = await s2.select(30, scope, target, [png('b.png', 2)]).then(() => 'allowed', (e) => e.message);
  console.log(JSON.stringify({ case: 'definite 429 at Create (nothing written; server slot still stored)', fenceReleased: releases, serverSlot: slot2, sameFileRetry: sameFile, newFilePost: newFile }));
  assert.equal(releases, false); assert.equal(slot2, 'stored'); assert.match(sameFile, /Publication is not confirmed/); assert.match(newFile, /Publication is not confirmed/);
}
// Negative control: a text-only post in the same locked composer is unaffected (post() bypasses stages with no files).
console.log(JSON.stringify({ case: 'negative control: text-only post', path: 'useComposerStages.post line 26: no File in media -> axios.post directly (no select/freeze)' }));
console.log('PROBE OK');
