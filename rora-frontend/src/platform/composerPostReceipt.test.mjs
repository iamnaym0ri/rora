import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composerPostSlot, composerPostReceipt, COMPOSER_STAGE_VERSION } from './composerPostReceipt.js';
import { createComposerStages, composerStageKey } from './composerStages.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createRecoveryStore } from './recoveryStore.js';

const spec = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/composer-stage-contract.json', import.meta.url)));
const fixtures = spec.consumerFixtures;
const item = fixtures.lostResponseStored.body.media;
const operationId = '00000000-0000-4000-8000-000000000492';
const target = { kind: 'verse_post', verseType: 'aesthetics', verseId: 77 };
const clone = value => structuredClone(value);
const expected = {
  lostResponseStored: 'post', lostResponsePublished: 'post', heldPending: 'post', heldRestricted: 'post',
  removed: 'post', deletedParent: 'post', sameContentOtherOperation: 'post', notConsumed: 'stored',
  otherAccount: 'unknown', otherVerse: 'unknown', legacyNoConsumerRecord: 'committed_unknown',
  consumerReadUnavailable: 'unknown', consumedPastWindow: 'post', consumedCleanedDeleted: 'post', expiredNotConsumed: 'unknown',
};
function response(name) {
  const value = clone(fixtures[name]);
  if (value.body.expiresAt) value.body.expiresAt = new Date(Date.now() + 3_600_000).toISOString();
  return value;
}
test('every server .3 consumer fixture is covered with no invented canonical coordinate', () => {
  assert.equal(spec.version, COMPOSER_STAGE_VERSION);
  assert.deepEqual(Object.keys(expected), Object.keys(fixtures));
  for (const [name, state] of Object.entries(expected)) {
    const { body } = response(name), slot = composerPostSlot(body, body.media || item, Date.now());
    assert.equal(slot.state, state, name);
    if (state === 'post') {
      assert.equal(slot.id, body.consumer.post.id);
      assert.equal(slot.postState, body.consumer.post.state);
      assert.deepEqual(Object.keys(slot).sort(), ['id', 'postState', 'state']);
    }
  }
});

function fixture(names = ['lostResponseStored', 'lostResponsePublished']) {
  let disk, durable = true, override, calls = [];
  const boundary = createSessionBoundary(); boundary.reset(30);
  const storage = { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable };
  const store = createRecoveryStore({ storage });
  const items = names.map((_, slot) => ({ slot, source: clone(item.source) }));
  const row = { id: operationId, target, at: Date.now(), submitted: true, posting: true, slots: items,
    submittedItems: items, fields: [['meta', '{}']], endpoint: '/verses/aesthetic/posts/create', draftSnapshot: 'exact original draft' };
  store.put(30, composerStageKey('draft'), row, 'action');
  const http = { post: async (url, body, config) => {
    assert.ok(url.endsWith('/status'), 'recovery must never create/upload');
    calls.push({ url, body, config });
    if (override) return override();
    const slot = Number(url.split('/').at(-2)), packet = response(names[slot]);
    if (packet.body.media) packet.body.media = items[slot];
    if (packet.status !== 200) throw Object.assign(Error('unavailable'), { response: { status: packet.status, data: packet.body } });
    return { data: packet.body };
  } };
  const factory = () => createComposerStages({ store: createRecoveryStore({ storage }), boundary, http });
  return { store, boundary, calls, items, row: () => store.get(30, composerStageKey('draft')), factory,
    override: fn => { override = fn; }, durable: value => { durable = value; } };
}
test('lost two-image response adopts one exact parent, persists across reload, and does not read again or resend', async () => {
  const h = fixture(), result = await h.factory().reconcile(30, 'draft', target);
  assert.deepEqual(result.receipt, { data: { postId: '1', postState: 'posted' } });
  assert.equal(result.draftSnapshot, 'exact original draft'); assert.equal(h.calls.length, 2);
  assert.equal((await h.factory().reconcile(30, 'draft', target)).receipt.data.postId, '1');
  assert.equal(h.calls.length, 2); assert.equal(h.row().receipt.data.postId, '1');
  assert.ok(h.calls.every(call => call.config.params.verseId === 77 && call.config.params.verseType === 'aesthetics'));
});
for (const name of ['heldPending', 'heldRestricted', 'consumedPastWindow']) test(name + ': author adopts a normal posted receipt even past stage expiry', async () => {
  const h = fixture([name]); const result = await h.factory().reconcile(30, 'draft', target);
  assert.deepEqual(result.receipt.data, { postId: '1', postState: 'posted' });
  assert.doesNotMatch(JSON.stringify(result), /quarantine|soft_hidden|scan|review/);
});
for (const name of ['removed', 'deletedParent', 'consumedCleanedDeleted']) test(name + ': terminal receipt stays with draft; explicit Edit retires it with no send', async () => {
  const h = fixture([name]); await h.factory().reconcile(30, 'draft', target);
  const engine = h.factory(), read = await engine.reconcile(30, 'draft', target);
  assert.equal(read.state, 'media_refused'); assert.equal(h.row().draftSnapshot, 'exact original draft');
  const result = await engine.postMedia(30, 'draft', target, operationId, [], new FormData(), '/verses/aesthetic/posts/create');
  assert.equal(result.receipt.data.postId, '1'); assert.equal(h.calls.length, 1);
  await assert.rejects(engine.editRefusedMedia(30, 'draft', target, 'wrong-operation'));
  await engine.editRefusedMedia(30, 'draft', target, operationId);
  assert.equal(h.row(), null); assert.equal(h.calls.length, 1);
});
for (const name of ['otherAccount', 'otherVerse', 'consumerReadUnavailable', 'expiredNotConsumed']) test(name + ': absence/failure/expiry keeps the request and cannot create', async () => {
  const h = fixture([name]); const result = await h.factory().reconcile(30, 'draft', target);
  assert.equal(result.state, 'unknown'); assert.ok(h.row().submitted);
  await assert.rejects(h.factory().postMedia(30, 'draft', target, operationId, [], new FormData(), '/verses/aesthetic/posts/create'));
});
test('legacy committed, mixed parents, mixed outcome and an unreadable sibling retain a non-replayable fence', async () => {
  for (const names of [['legacyNoConsumerRecord'], ['lostResponseStored', 'sameContentOtherOperation'],
    ['lostResponseStored', 'removed'], ['lostResponseStored', 'consumerReadUnavailable']]) {
    const h = fixture(names), result = await h.factory().reconcile(30, 'draft', target);
    assert.equal(result.state, 'published'); assert.equal(result.receiptUnavailable, true); assert.equal(result.receipt, undefined);
    const separate = await h.factory().separate(30, 'draft', target, operationId);
    assert.equal(separate.receiptUnavailable, true); assert.ok(h.row().submitted);
    assert.equal(h.store.entries(30, 'composer-stage:draft:unconfirmed:').length, 0);
  }
});
test('identical bytes in concurrent operations adopt different exact parent ids', async () => {
  const a = fixture(['lostResponseStored']), b = fixture(['sameContentOtherOperation']);
  const results = await Promise.all([a.factory().reconcile(30, 'draft', target), b.factory().reconcile(30, 'draft', target)]);
  assert.deepEqual(results.map(result => result.receipt.data.postId), ['1', '2']);
});
test('wrong local scope or account and a boundary reset during read cannot adopt a receipt', async () => {
  const h = fixture();
  await assert.rejects(h.factory().reconcile(30, 'draft', { ...target, verseId: 78 }));
  await assert.rejects(h.factory().reconcile(28, 'draft', target)); assert.equal(h.calls.length, 0);
  h.override(() => { h.boundary.reset(28); return { data: response('lostResponseStored').body }; });
  await assert.rejects(h.factory().reconcile(30, 'draft', target)); assert.equal(h.row().receipt, undefined);
});
test('durability failure and a newer operation prevent adoption', async () => {
  const h = fixture(); h.durable(false); await assert.rejects(h.factory().reconcile(30, 'draft', target));
  h.durable(true);
  h.override(() => {
    h.store.put(30, composerStageKey('draft'), { ...h.row(), id: operationId.replace('492', '493') }, 'action');
    return { data: response('lostResponseStored').body };
  });
  await assert.rejects(h.factory().reconcile(30, 'draft', target)); assert.equal(h.row().receipt, undefined);
});
test('a slow posted answer cannot replace an already saved removal', async () => {
  const h = fixture(['lostResponseStored']);
  h.override(() => {
    h.store.put(30, composerStageKey('draft'), { ...h.row(), receipt: { data: { postId: '1', postState: 'removed' } } }, 'action');
    return { data: response('lostResponseStored').body };
  });
  const result = await h.factory().reconcile(30, 'draft', target);
  assert.equal(result.receipt.data.postState, 'removed'); assert.equal(h.row().receipt.data.postState, 'removed');
});
test('malformed receipts cannot authorize adoption or replay; old .2 remains compatible', () => {
  for (const mutate of [d => { d.consumer.post.id = 'local:1'; }, d => { d.consumer.post.id = -1; },
    d => { d.consumer.post.id = Number.MAX_SAFE_INTEGER + 2; }, d => { d.consumer.post.state = 'review'; },
    d => { d.media.slot = 3; }, d => { d.media.source.sha256 = '0'.repeat(64); }, d => { d.contract = 'future'; }]) {
    const d = response('lostResponseStored').body; mutate(d);
    assert.equal(composerPostSlot(d, item, Date.now()).state, 'unknown');
  }
  const stored = response('notConsumed').body; stored.contract = 'composer-stage-2026-11-01.2'; delete stored.consumer;
  assert.equal(composerPostSlot(stored, item, Date.now()).state, 'stored');
  assert.equal(composerPostSlot({ contract: stored.contract, state: 'published', reconciliationRequired: true }, item, Date.now()).state, 'committed_unknown');
  assert.deepEqual(composerPostReceipt([]), { state: 'unknown' });
});
