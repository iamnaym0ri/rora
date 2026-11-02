import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createComposerStages, COMPOSER_STAGE_VERSION as contract, composerStageKey } from './composerStages.js';
import { createRoomOperations, roomOperationKey } from './roomOperations.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';

test('client consumes the incorporated server contract version, including the 728 correction', () => {
  const spec = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/composer-stage-contract.json', import.meta.url), 'utf8'));
  assert.equal(contract, spec.version);
  assert.equal(spec.version, 'composer-stage-2026-11-01.2');
});

const image = (name = 'shapes.png', text = 'benign fixture bytes') => new File([text], name, { type: 'image/png' });
function harness(kind = 'verse_post') {
  let disk, durable = true, sequence = 1, statusMode = 'normal', uploadMode = 'normal';
  const boundary = createSessionBoundary(); boundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable } });
  const uuid = () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}`;
  const target = { kind, ...(kind === 'main_post' ? {} : { verseType: 'anime', verseId: '5' }) };
  const calls = [], objects = new Map();
  const http = { async post(url, body, config) {
    calls.push({ url, body, config });
    const status = url.endsWith('/status'), path = status ? url.slice(0, -7) : url;
    if (status) {
      if (statusMode === 'bare404') throw Object.assign(Error('unconfirmed'), { response: { status: 404 } });
      if (statusMode === 'unknown') return { data: { contract, state: 'reserved' } };
      if (statusMode === 'published') return { data: { contract, state: 'published', reconciliationRequired: true } };
      if (statusMode === 'wrong-contract') return { data: { state: 'absent' } };
      return { data: objects.get(path) || { contract, state: 'absent' } };
    }
    assert.ok(store.entries(999, 'composer-stage:').length, 'identity persisted before upload');
    const source = JSON.parse(body.get('source'));
    assert.ok(body.get('file') instanceof File); assert.equal(body.get('attachment'), null);
    const data = { contract, state: 'stored', media: { slot: Number(path.split('/').at(-1)), source }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    if (uploadMode === 'refused') throw Object.assign(Error('refused'), { response: { status: 400, data: { code: 'file_too_large_to_check' } } });
    objects.set(path, data);
    if (uploadMode === 'lost') throw Error('lost response');
    return { data };
  } };
  const factory = () => createComposerStages({ http, store, boundary, uuid });
  return { target, http, store, boundary, calls, objects, uuid, factory, stages: factory(), status: value => { statusMode = value; }, upload: value => { uploadMode = value; }, durable: value => { durable = value; } };
}

for (const kind of ['main_post', 'verse_post', 'verse_room']) test(`${kind}: pick uploads; Send reuses the exact stored reference`, async () => {
  const h = harness(kind), files = [image()];
  const picked = await h.stages.select(999, 'draft', h.target, files);
  const sending = await h.stages.select(999, 'draft', h.target, files);
  assert.deepEqual(sending, picked);
  assert.equal(h.calls.filter(c => c.body instanceof FormData).length, 1);
  assert.equal(h.calls[0].body.source.sha256, picked.items[0].source.sha256);
  assert.equal(h.calls[0].config.params.verseType, kind === 'main_post' ? undefined : 'anime');
  await h.stages.consumed(999, 'draft', h.target, picked.operationId);
  assert.equal(h.store.get(999, composerStageKey('draft')), null);
});
test('reorder/remove preserves slots; changed bytes with the same filename get another slot', async () => {
  const h = harness(), a = image(), b = image('other.png');
  const first = await h.stages.select(999, 'draft', h.target, [a, b]);
  assert.deepEqual((await h.stages.select(999, 'draft', h.target, [b, a])).items.map(i => i.slot), [1, 0]);
  const changed = await h.stages.select(999, 'draft', h.target, [image('shapes.png', 'different benign bytes')]);
  assert.equal(changed.operationId, first.operationId); assert.equal(changed.items[0].slot, 2);
});
test('one-slot room replacement uses a new operation, never overwrites slot zero', async () => {
  const h = harness('verse_room');
  const first = await h.stages.select(999, 'draft', h.target, [image()]);
  const second = await h.stages.select(999, 'draft', h.target, [image('new.png')]);
  assert.notEqual(first.operationId, second.operationId); assert.equal(second.items[0].slot, 0);
});
test('lost upload response plus reload reconciles stored bytes without upload', async () => {
  const h = harness(), file = image(); h.upload('lost');
  assert.equal((await h.stages.select(999, 'draft', h.target, [file])).operationId.length, 36);
  const refs = await h.factory().select(999, 'draft', h.target, [file]);
  assert.equal(refs.items.length, 1); assert.equal(h.calls.filter(c => c.body instanceof FormData).length, 1);
});
for (const state of ['bare404', 'unknown', 'published', 'wrong-contract']) test(`${state} stage cannot authorize an upload`, async () => {
  const h = harness(); h.status(state);
  await assert.rejects(h.stages.select(999, 'draft', h.target, [image()]));
  assert.equal(h.calls.filter(c => c.body instanceof FormData).length, 0);
});
test('definite file refusal remains refused across reloads without another request', async () => {
  const h = harness(), file = image(); h.upload('refused');
  await assert.rejects(h.stages.select(999, 'draft', h.target, [file]));
  const count = h.calls.length;
  await assert.rejects(h.factory().select(999, 'draft', h.target, [file])); assert.equal(h.calls.length, count);
});
test('unknown post creation freezes stages across reload, including changed selections', async () => {
  const h = harness(), picked = await h.stages.select(999, 'draft', h.target, [image()]);
  await h.stages.freeze(999, 'draft', h.target, picked.operationId);
  const count = h.calls.length; h.status('unknown');
  await assert.rejects(h.factory().select(999, 'draft', h.target, [image('new.png')]));
  assert.equal(h.calls.length, count + 1); h.status('normal');
  await h.stages.refused(999, 'draft', h.target, picked.operationId);
  await h.stages.select(999, 'draft', h.target, [image('new.png')]);
});
test('storage failure, account change and destination change cannot write uploads', async () => {
  const h = harness(); h.durable(false);
  await assert.rejects(h.stages.select(999, 'draft', h.target, [image()])); assert.equal(h.calls.length, 0);
  h.durable(true); h.boundary.reset(998);
  await assert.rejects(h.stages.select(999, 'draft', h.target, [image()])); assert.equal(h.calls.length, 0);
  h.boundary.reset(999);
  await assert.rejects(h.stages.select(999, 'draft', { ...h.target, verseId: '6' }, [image()])); assert.equal(h.calls.length, 0);
});
test('room attachment: pick, keyed send, lost response, committed receipt; no second upload or send', async () => {
  const h = harness('verse_room'), target = { verseType: 'anime', verseId: '5', channelKey: 'general' }, key = roomOperationKey(target), file = image();
  const stagePost = h.http.post;
  let sends = 0, sentId, sentFields;
  h.http.post = async (url, body, config) => {
    if (url !== '/verses/chat/send') return stagePost(url, body, config);
    sends++; sentId = config.headers['Idempotency-Key']; sentFields = Object.fromEntries(body);
    assert.equal(body.get('attachments'), null);
    assert.equal(JSON.parse(body.get('stagedMedia')).operationId, sentId);
    throw Error('lost send reply');
  };
  h.http.get = async () => ({ data: { contract: 'cs6-room-retry-2026-11-01.4', operationId: sentId, state: 'committed', committed: true,
    messageId: '00000000-0000-4000-8000-000000000999', result: { message: { id: '00000000-0000-4000-8000-000000000999', content: 'fixture' } } } });
  const make = () => createRoomOperations({ http: h.http, store: h.store, boundary: h.boundary, uuid: h.uuid });
  const ops = make(); await ops.stage(999, key, target, [file]);
  const body = new FormData(); for (const [k, v] of Object.entries({ ...target, content: 'fixture' })) body.set(k, v); body.append('attachments', file);
  await assert.rejects(ops.execute(999, key, { body }));
  const result = await make().execute(999, key, { mode: 'check' });
  assert.equal(result.data.message.content, 'fixture'); assert.equal(sends, 1);
  assert.equal(h.calls.filter(c => c.body instanceof FormData).length, 1);
  assert.equal(JSON.parse(sentFields.stagedMedia).items.length, 1);
});
