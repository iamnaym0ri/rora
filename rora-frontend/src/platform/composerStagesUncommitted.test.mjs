import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposerStages, COMPOSER_STAGE_VERSION as contract, composerStageKey,
  UNCOMMITTED_AFTER_MS, LEGACY_UNCOMMITTED_AFTER_MS } from './composerStages.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';

// PS-FUNC-WEB-497 (owner, 8 Nov, 2.2.7 phones): an Aesthetic post frozen by the 2.2.6 Create bug kept the
// composer blocked by "The earlier post has not been confirmed" with no way to dismiss it. Every stage was
// still stored and the server said no post consumed it (composer-stage .3 consumer `none`).
const image = (name = 'shapes.png', text = 'benign fixture bytes') => new File([text], name, { type: 'image/png' });
function harness({ consumer = 'none' } = {}) {
  let disk, clock = Date.parse('2026-11-08T01:35:52.430Z'), sequence = 1, status = 'normal';
  const boundary = createSessionBoundary(); boundary.reset(30);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => true } });
  const uuid = () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}`;
  const target = { kind: 'verse_post', verseType: 'aesthetic', verseId: '1' };
  const objects = new Map(), calls = [];
  const http = { async post(url, body) {
    calls.push(url);
    if (url.endsWith('/status')) {
      if (status === 'unreadable') throw Object.assign(Error('unreadable'), { response: { status: 503 } });
      const data = objects.get(url.slice(0, -7));
      if (!data) return { data: { contract, state: 'absent' } };
      if (status === 'consumed') return { data: { ...data, consumer: { state: 'post', post: { id: '3523', state: 'posted' } } } };
      return { data: consumer === null ? data : { ...data, consumer: { state: consumer } } };
    }
    const source = JSON.parse(body.get('source'));
    const data = { contract, state: 'stored', media: { slot: Number(url.split('/').at(-1)), source },
      expiresAt: new Date(clock + 86_400_000).toISOString() };
    objects.set(url, data);
    return { data };
  } };
  const stages = createComposerStages({ http, store, boundary, uuid, now: () => clock });
  return { stages, store, target, calls, advance: ms => { clock += ms; }, setStatus: value => { status = value; } };
}
async function frozenPost(h, files = [image('a.png', 'one'), image('b.png', 'two')]) {
  const picked = await h.stages.select(30, 'aesthetic:1:1:new', h.target, files);
  await h.stages.freeze(30, 'aesthetic:1:1:new', h.target, picked.operationId, picked.items, '{"caption":"kept"}');
  return picked;
}
const row = h => h.store.get(30, composerStageKey('aesthetic:1:1:new'));

test('a Create that may still be in flight stays fenced (stored, not confirmed)', async () => {
  const h = harness(); const picked = await frozenPost(h);
  h.advance(UNCOMMITTED_AFTER_MS - 1000);
  const result = await h.stages.reconcile(30, 'aesthetic:1:1:new', h.target);
  assert.equal(result.state, 'stored');
  assert.equal(row(h)?.id, picked.operationId, 'the fence is kept');
});

test('long after the Create, every stage stored and consumed by no post: released, draft kept, new post allowed', async () => {
  const h = harness(); const picked = await frozenPost(h);
  assert.ok(Number.isFinite(row(h).submittedAt), 'the submission time is recorded');
  h.advance(UNCOMMITTED_AFTER_MS);
  const result = await h.stages.reconcile(30, 'aesthetic:1:1:new', h.target);
  assert.deepEqual(result, { state: 'not_published', operationId: picked.operationId, draftSnapshot: '{"caption":"kept"}' });
  assert.equal(row(h), null, 'the fence is released');
  const next = await h.stages.select(30, 'aesthetic:1:1:new', h.target, [image('c.png', 'three')]);
  assert.notEqual(next.operationId, picked.operationId, 'a new post is a new operation');
});

test('a row frozen before submittedAt existed (the phones\' 2.2.6 row) releases after the legacy window', async () => {
  const h = harness(); await frozenPost(h);
  const legacy = { ...row(h) }; delete legacy.submittedAt;
  h.store.put(30, composerStageKey('aesthetic:1:1:new'), legacy, 'action'); await h.store.flush();
  h.advance(UNCOMMITTED_AFTER_MS);
  assert.equal((await h.stages.reconcile(30, 'aesthetic:1:1:new', h.target)).state, 'stored', 'the short window does not apply');
  h.advance(LEGACY_UNCOMMITTED_AFTER_MS);
  assert.equal((await h.stages.reconcile(30, 'aesthetic:1:1:new', h.target)).state, 'not_published');
  assert.equal(row(h), null);
});

test('never released without the server\'s own `none`: an older server (no consumer) or an unreadable stage stays fenced', async () => {
  const older = harness({ consumer: null }); await frozenPost(older);
  older.advance(LEGACY_UNCOMMITTED_AFTER_MS * 4);
  assert.equal((await older.stages.reconcile(30, 'aesthetic:1:1:new', older.target)).state, 'stored');
  assert.ok(row(older));
  const unreadable = harness(); await frozenPost(unreadable);
  unreadable.advance(LEGACY_UNCOMMITTED_AFTER_MS * 4); unreadable.setStatus('unreadable');
  assert.equal((await unreadable.stages.reconcile(30, 'aesthetic:1:1:new', unreadable.target)).state, 'unknown');
  assert.ok(row(unreadable));
});

test('a consumed stage is a published post, never released, whatever the age', async () => {
  const h = harness(); await frozenPost(h);
  h.advance(LEGACY_UNCOMMITTED_AFTER_MS * 4); h.setStatus('consumed');
  const result = await h.stages.reconcile(30, 'aesthetic:1:1:new', h.target);
  assert.equal(result.state, 'published');
  assert.equal(result.receipt.data.postId, '3523');
});

test('Use draft for a new post on a released row needs no unconfirmed copy', async () => {
  const h = harness(); const picked = await frozenPost(h);
  h.advance(UNCOMMITTED_AFTER_MS);
  assert.deepEqual(await h.stages.separate(30, 'aesthetic:1:1:new', h.target, picked.operationId), { state: 'separate' });
  assert.equal(h.store.entries(30, 'composer-stage:').length, 0);
});
