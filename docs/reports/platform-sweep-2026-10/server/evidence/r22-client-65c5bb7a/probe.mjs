// Server client-contract review probe (PS-FUNC-WEB-068 re-review): android 65c5bb7a's REAL useComposerStages hook
// (React, axios and the browser recovery store stubbed by loader.mjs) + REAL composerStages + REAL recoveryStore,
// against a mock of the server's composer-stage .2 status/upload routes and the Verse post Create.
// Mock semantics follow backend-logic/shared/composerStagedMedia.js + migration 26 at server 85990d77:
// consumption is atomic with the insert (stage -> 'published', never cleaned); an unconsumed stage expires to 410.
import assert from 'node:assert/strict';
const root = process.argv[2];
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
const { createRecoveryStore } = await import(`${root}/rora-frontend/src/platform/recoveryStore.js`);
const mem = new Map();
const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k), flush: async () => true };
globalThis.__probe = { store: createRecoveryStore({ storage }), state: { value: null, log: [] }, http: null };
const { nativeSessionBoundary } = await import(`${root}/rora-frontend/src/platform/sessionBoundary.js`);
nativeSessionBoundary.reset(30);
const { default: useComposerStages } = await import(`${root}/rora-frontend/src/platform/useComposerStages.js`);
const CONTRACT = 'composer-stage-2026-11-01.2';
const err = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });
function server() {
  const slots = new Map(), log = { uploads: [], status: [], creates: [] }; let createMode = 'ok', statusMode = 'ok', statusAfterLoss = null;
  const http = { async post(url, body) {
    const m = url.match(/\/uploads\/([^/]+)\/(\d+)(\/status)?$/);
    if (m && m[3]) {
      log.status.push(`${m[1]}:${m[2]}`);
      if (statusMode === '503') throw err(503, { code: 'media_upload_transient' });
      const e = slots.get(`${m[1]}:${m[2]}`);
      if (!e) return { data: { contract: CONTRACT, state: 'absent' } };
      if (e.state === 'expired') throw err(410, { code: 'media_upload_expired' });
      if (e.state === 'published') return { data: { contract: CONTRACT, state: 'published', reconciliationRequired: true } };
      return { data: { contract: CONTRACT, state: 'stored', media: { slot: Number(m[2]), source: e.source }, expiresAt: new Date(Date.now() + 86400e3).toISOString() } };
    }
    if (m) {
      const source = JSON.parse(body.get('source')); slots.set(`${m[1]}:${m[2]}`, { state: 'stored', source }); log.uploads.push(`${m[1]}:${m[2]}`);
      return { data: { contract: CONTRACT, state: 'stored', media: { slot: Number(m[2]), source }, expiresAt: new Date(Date.now() + 86400e3).toISOString() } };
    }
    const meta = JSON.parse(body.get('meta')); const sm = meta.stagedMedia;
    log.creates.push(sm ? { op: sm.operationId, slots: sm.items.map(i => i.slot), files: body.getAll('media').length } : { textOnly: true, files: body.getAll('media').length });
    const keys = sm ? sm.items.map(i => `${sm.operationId}:${i.slot}`) : [];
    const consume = () => { for (const k of keys) { const e = slots.get(k); if (!e || e.state !== 'stored') throw err(503, { code: 'media_upload_transient', reason: 'attachment_status_required' }); } for (const k of keys) slots.get(k).state = 'published'; };
    switch (createMode) {
      case 'ok': consume(); return { data: { post: { id: 'p' + log.creates.length } } };
      case 'lost': consume(); if (statusAfterLoss) statusMode = statusAfterLoss; throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
      case 'lost-not-reached': throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
      case '429': throw err(429, { error: 'Too many requests' });
      case 'race409': for (const k of keys) slots.get(k).state = 'published'; throw err(409, { code: 'media_upload_key_conflict', reason: 'media_upload_already_used' });
      case 'race503-published': for (const k of keys) slots.get(k).state = 'published'; throw err(503, { code: 'media_upload_transient', reason: 'attachment_status_required' });
      case 'race503-inflight': throw err(503, { code: 'media_upload_transient', reason: 'attachment_status_required' });
      default: throw Error('bad mode');
    }
  } };
  return { http, slots, log, set create(v) { createMode = v; }, set status(v) { statusMode = v; }, set afterLoss(v) { statusAfterLoss = v; } };
}
const target = { kind: 'verse_post', verseType: 'aesthetics', verseId: '1' };
const png = (name, n) => new File([new Uint8Array([137, 80, 78, 71, n])], name, { type: 'image/png' });
const form = (files) => { const fd = new FormData(); fd.append('meta', JSON.stringify({ caption: '[sweep-test] probe', mediaMeta: files.map(() => ({ alt: '' })), coverIndex: 0 })); for (const f of files) fd.append('media', f); return fd; };
const out = (o) => console.log(JSON.stringify(o));
const attempt = (h, files) => h.post('/verses/aesthetic/posts', form(files), {}).then(r => ({ ok: true, recovered: !!r?.data?.composerRecovered }), e => ({ ok: false, recovery: !!e.composerRecovery, message: e.message }));
let n = 0;
function setup(mode = 'ok') { const s = server(); globalThis.__probe.http = s.http; s.create = mode; const scope = `probe:${++n}`; const h = useComposerStages({ scope, target, files: [], enabled: true }); return { s, h, scope, row: () => globalThis.__probe.store.get(30, `composer-stage:${scope}`) }; }
// The Create's response is lost AND the follow-up status read fails (network still down): the row stays frozen.
const lostFrozen = async (s, h, files) => { s.afterLoss = '503'; const r = await attempt(h, files); s.afterLoss = null; s.status = 'ok'; return r; };
// C0 lost response, server committed, status readable -> the catch path's status read confirms at once (0 extra creates).
{ const s = server(); globalThis.__probe.http = s.http; s.create = 'lost'; const scope = 'probe:c0'; const h = useComposerStages({ scope, target, files: [], enabled: true });
  const r = await h.post('/verses/aesthetic/posts', (()=>{const fd=new FormData(); fd.append('meta', JSON.stringify({caption:'[sweep-test] probe', mediaMeta:[{alt:''}], coverIndex:0})); fd.append('media', new File([new Uint8Array([137,80,78,71,9])],'z.png',{type:'image/png'})); return fd;})(), {}).then(x=>x.data, e=>({error:e.message}));
  console.log(JSON.stringify({ case: 'C0 lost response, post committed, status readable', result: r, creates: s.log.creates.length, statusReads: s.log.status.length, rowAfter: globalThis.__probe.store.get(30, 'composer-stage:probe:c0') ?? null }));
  assert.deepEqual(r, { composerRecovered: true }); assert.equal(s.log.creates.length, 1); }
const a = png('a.png', 1), b = png('b.png', 2), c = png('c.png', 3);

// C1 lost response after the server consumed (the post exists) -> Post again: status-first, 0 new creates/uploads.
{ const { s, h, row } = setup('lost'); const first = await lostFrozen(s, h, [a]); const opId = row()?.id;
  s.create = 'ok'; const c0 = s.log.creates.length, u0 = s.log.uploads.length, st0 = s.log.status.length;
  const again = await attempt(h, [a]);
  out({ case: 'C1 lost response, post existed, Post again', first, again, newCreates: s.log.creates.length - c0, newUploads: s.log.uploads.length - u0, statusReads: s.log.status.length - st0, rowAfter: row() ?? null, frozenOp: opId });
  assert.equal(first.ok, false); assert.equal(again.recovered, true); assert.equal(s.log.creates.length - c0, 0); assert.equal(s.log.uploads.length - u0, 0); assert.equal(row(), null); }
// C2 same, but the member picks NEW files: still 0 creates, the new file is never uploaded under a new slot.
{ const { s, h, row } = setup('lost'); await lostFrozen(s, h, [a]); s.create = 'ok'; const u0 = s.log.uploads.length;
  const again = await attempt(h, [b, c]);
  out({ case: 'C2 lost response, post existed, Post with NEW files', again, creates: s.log.creates.length, newUploads: s.log.uploads.length - u0, rowAfter: row() ?? null });
  assert.equal(again.recovered, true); assert.equal(s.log.creates.length, 1); assert.equal(s.log.uploads.length - u0, 0); }
// C3 definite 429 (nothing written; stage still stored) -> fence with truthful copy; then ONE create with the same stagedMedia.
{ const { s, h, row } = setup('429'); const first = await attempt(h, [a]); const frozen = row();
  s.create = 'ok'; const again = await attempt(h, [a]);
  out({ case: 'C3 definite 429, then Post with the same file', first, frozenSubmitted: frozen?.submitted, again, creates: s.log.creates, uploads: s.log.uploads.length, rowAfter: row() ?? null });
  assert.equal(first.recovery, true); assert.equal(frozen.submitted, true); assert.equal(again.ok, true); assert.equal(again.recovered, false);
  assert.equal(s.log.creates.length, 2); assert.deepEqual(s.log.creates[1], { op: s.log.creates[0].op, slots: [0], files: 0 }); assert.equal(s.log.uploads.length, 1); assert.equal(row(), null); }
// C4 stored + DIFFERENT files -> refused with copy, nothing sent.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a]); s.create = 'ok';
  const again = await attempt(h, [b]);
  out({ case: 'C4 stored, Post with different files', again, creates: s.log.creates.length, uploads: s.log.uploads.length, stillFrozen: row()?.submitted });
  assert.equal(again.recovery, true); assert.match(again.message, /Reselect the same files/); assert.equal(s.log.creates.length, 1); assert.equal(s.log.uploads.length, 1); assert.equal(row().submitted, true); }
// C5 raced 409 media_upload_already_used on the explicit retry (the in-flight original committed) -> status -> published; no new slot.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a]); const op = row().id; s.create = 'race409';
  const again = await attempt(h, [a]);
  out({ case: 'C5 explicit retry races the original: 409', again, creates: s.log.creates.length, uploads: s.log.uploads.length, opUnchanged: s.log.creates.every(x => x.op === op), rowAfter: row() ?? null });
  assert.equal(again.recovered, true); assert.equal(s.log.creates.length, 2); assert.equal(s.log.uploads.length, 1); assert.equal(row(), null); }
// C5b raced 503 while the original is still in flight (stage still stored) -> fence kept, no automatic retry, no new slot.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a]); s.create = 'race503-inflight';
  const again = await attempt(h, [a]);
  out({ case: 'C5b explicit retry races the original: 503, original still in flight', again, creates: s.log.creates.length, uploads: s.log.uploads.length, stillFrozen: row()?.submitted });
  assert.equal(again.recovery, true); assert.equal(s.log.creates.length, 2); assert.equal(s.log.uploads.length, 1); assert.equal(row().submitted, true); }
// C5c raced 503 after the original committed -> published -> recovered.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a]); s.create = 'race503-published';
  const again = await attempt(h, [a]);
  out({ case: 'C5c explicit retry races the original: 503, original committed', again, creates: s.log.creates.length, uploads: s.log.uploads.length, rowAfter: row() ?? null });
  assert.equal(again.recovered, true); assert.equal(row(), null); }
// C6 the frozen stage expired (410) -> the next explicit Post starts a NEW operation, one upload, one create.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a]); const op = row().id; for (const e of s.slots.values()) e.state = 'expired'; s.create = 'ok';
  const again = await attempt(h, [a]);
  out({ case: 'C6 frozen stage expired (410), Post again', again, creates: s.log.creates.length, newOperation: s.log.creates[1]?.op !== op, uploads: s.log.uploads.length, rowAfter: row() ?? null });
  assert.equal(again.ok, true); assert.notEqual(s.log.creates[1].op, op); assert.equal(s.log.uploads.length, 2); }
// C7 mixed slots (one published, one stored) -> fence kept, nothing sent.
{ const { s, h, row } = setup('lost-not-reached'); await attempt(h, [a, b]); const op = row().id; s.slots.get(`${op}:0`).state = 'published'; s.create = 'ok';
  const again = await attempt(h, [a, b]); const chk = await h.check();
  out({ case: 'C7 mixed published/stored', again, check: chk, creates: s.log.creates.length, uploads: s.log.uploads.length, stillFrozen: row()?.submitted, copy: globalThis.__probe.state.value });
  assert.equal(again.recovery, true); assert.equal(chk, null); assert.equal(s.log.creates.length, 1); assert.equal(s.log.uploads.length, 2); assert.equal(row().submitted, true); }
// C8 status unreadable (503) -> fence kept; Check again after recovery -> published -> confirmed.
{ const { s, h, row } = setup('lost'); await lostFrozen(s, h, [a]); s.status = '503'; s.create = 'ok';
  const again = await attempt(h, [a]); const stillFrozen = row()?.submitted; s.status = 'ok'; const chk = await h.check();
  out({ case: 'C8 status 503 then Check again', again, stillFrozen, check: chk, creates: s.log.creates.length, rowAfter: row() ?? null });
  assert.equal(again.recovery, true); assert.equal(stillFrozen, true); assert.deepEqual(chk, { data: { composerRecovered: true } }); assert.equal(s.log.creates.length, 1); assert.equal(row(), null); }
// C9 negative control: text-only Post bypasses stages entirely, even with a frozen row in the scope.
{ const { s, h, row } = setup('lost'); await lostFrozen(s, h, [a]); s.create = 'ok'; const st0 = s.log.status.length;
  const r = await attempt(h, []);
  out({ case: 'C9 text-only post with a frozen media row', r, statusReads: s.log.status.length - st0, lastCreate: s.log.creates.at(-1), stillFrozen: row()?.submitted });
  assert.equal(r.ok, true); assert.equal(s.log.status.length - st0, 0); assert.deepEqual(s.log.creates.at(-1), { textOnly: true, files: 0 }); }
// C10 the frozen row is a non-evictable 'action' row: 8 days later it is still there and still status-first (no silent new Create).
{ const { s, h, row } = setup('lost'); await lostFrozen(s, h, [a]); skew += 8 * 86400e3; s.create = 'ok';
  const kept = !!row(); const again = await attempt(h, [a]); skew = 0;
  out({ case: 'C10 8 days later', rowKept: kept, again, creates: s.log.creates.length });
  assert.equal(kept, true); assert.equal(again.recovered, true); assert.equal(s.log.creates.length, 1); }
// C11 account switch while the status read is in flight -> no consume, no create.
{ const { s, h, row } = setup('lost'); await lostFrozen(s, h, [a]); s.create = 'ok';
  const orig = s.http.post; s.http.post = async (...x) => { const r = await orig(...x); nativeSessionBoundary.reset(28); return r; };
  const again = await attempt(h, [a]); nativeSessionBoundary.reset(30); s.http.post = orig;
  out({ case: 'C11 account switch during the status read', again, creates: s.log.creates.length, rowKeptForAccount30: !!row() });
  assert.equal(again.ok, false); assert.equal(s.log.creates.length, 1); assert.equal(!!row(), true); }
console.log('PROBE OK');
