import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposerStages, composerRecoveryError, composerStageKey } from './composerStages.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';
function fixture() {
  let disk, durable = true, response = () => { throw Error('lost response'); };
  const boundary = createSessionBoundary(); boundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable } });
  const calls = [], target = { kind: 'verse_post', verseId: 1, verseType: 'aesthetics' };
  const http = { post: async (url, form, config) => { calls.push({ url, form, config }); return response(); } };
  const factory = () => createComposerStages({ store, boundary, http });
  const stages = factory();
  const form = text => { const value = new FormData(); value.append('meta', JSON.stringify({ caption: text, verseId: 1, verseType: 'aesthetics' })); return value; };
  const post = (text = 'original', engine = stages) => engine.postText(999, 'draft', target, '/verses/aesthetic/posts/create', form(text), {}, 'draft-snapshot');
  return { stages, factory, store, boundary, calls, http, target, form, post, durable: value => { durable = value; }, respond: fn => { response = fn; } };
}
test('actual text-only hook: unknown then retry has one transport and one durable identity', async () => {
  const f = fixture();
  const hook = sourceFunction('platform/useComposerStages.js', 'useComposerStages', {
    useEffect: () => {}, useRef: value => ({ current: value }), useState: value => [value, () => {}],
    nativeSessionBoundary: f.boundary, composerStages: f.stages, composerRecoveryError, axios: f.http,
  });
  const api = hook({ scope: 'draft', target: f.target, files: [], draftSnapshot: 'original' });
  await assert.rejects(api.post('/verses/aesthetic/posts/create', f.form('original'), {}));
  const frozen = f.store.get(999, composerStageKey('draft'));
  await assert.rejects(api.post('/verses/aesthetic/posts/create', f.form('changed'), {}));
  assert.equal(f.calls.length, 1);
  assert.ok(frozen?.submitted); assert.equal(f.calls[0].config.headers['Idempotency-Key'], frozen.id);
  assert.match(f.calls[0].form.get('meta'), /original/);
});
test('restart retains original body/identity; status is unknown without a receipt contract', async () => {
  const f = fixture(); await assert.rejects(f.post());
  const row = f.store.get(999, composerStageKey('draft'));
  await assert.rejects(f.post('replacement', f.factory()));
  assert.equal(f.calls.length, 1); assert.equal(f.store.get(999, composerStageKey('draft')).id, row.id);
  assert.equal((await f.stages.reconcile(999, 'draft', f.target)).receiptUnavailable, true);
  await assert.rejects(f.stages.separate(999, 'draft', f.target, row.id));
  assert.equal(f.calls.length, 1);
});
test('receipt is persisted before return, survives remount, and does not resend', async () => {
  const f = fixture(); f.respond(() => ({ status: 200, data: { ok: true, postId: 123, post: { id: 123, caption: 'original' } } }));
  const response = await f.post(); assert.equal(response.data.postId, 123);
  const result = await f.factory().reconcile(999, 'draft', f.target);
  assert.equal(result.state, 'published'); assert.equal(result.receipt.data.postId, 123);
  await f.post('different', f.factory()); assert.equal(f.calls.length, 1);
});
test('durability failure prevents first POST; unknown/malformed responses never release fence', async () => {
  const f = fixture(); f.durable(false); await assert.rejects(f.post()); assert.equal(f.calls.length, 0);
  for (const response of [{ data: {} }, { data: { ok: false } }, { data: { ok: true } }]) {
    const h = fixture(); h.respond(() => response); await assert.rejects(h.post()); await assert.rejects(h.post()); assert.equal(h.calls.length, 1);
  }
});
test('explicit text refusal releases only this first attempt; draft remains caller-owned', async () => {
  const f = fixture(); f.respond(() => { throw Object.assign(Error('refused'), { response: { status: 422, data: { code: 'content_refused' } } }); });
  await assert.rejects(f.post()); assert.equal(f.store.get(999, composerStageKey('draft')), null);
});
test('account switch during transport cannot publish a receipt to another account', async () => {
  const f = fixture(); let finish;
  f.respond(() => new Promise(resolve => { finish = resolve; })); const pending = f.post();
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  f.boundary.reset(998); finish({ status: 200, data: { ok: true, postId: 123 } });
  await assert.rejects(pending); assert.equal(f.store.get(998, composerStageKey('draft')), null);
});
