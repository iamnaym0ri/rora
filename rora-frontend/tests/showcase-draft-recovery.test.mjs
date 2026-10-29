import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore, RECOVERY_KEY } from '../src/platform/recoveryStore.js';
import { discardShowcaseDraft, showcaseDraftStorageType, showcaseImageUnresolved, stageShowcaseDraftImage } from '../src/blocks/features/showcase/showcaseDraftRecovery.js';

const account = 999, key = 'draft:showcase:1:999:new';
const file = { name: 'shapes.png', size: 100, type: 'image/png', lastModified: 123 };
const initial = { draft: { title: '[sweep-test] fixture' }, uploadId: 'same-upload', uploadState: 'selected', missingFile: file.name };
const never = () => assert.fail('unexpected network mutation');
function fixture(value = initial) {
  const rows = new Map(); let flushOK = true;
  const storage = { getItem: k => rows.get(k), setItem: (k, v) => rows.set(k, v), flush: async () => flushOK };
  const store = createRecoveryStore({ storage });
  store.put(account, key, structuredClone(value), showcaseDraftStorageType(value));
  store.put(account, 'unrelated', { text: 'preserve' });
  return { store, rows, storage, failFlush: () => { flushOK = false; }, restoreFlush: () => { flushOK = true; },
    args: { store, account, key, live: () => true }, read: () => store.get(account, key) };
}

test('legacy selection is uncertain, known selection is discardable, pending rows never expire as drafts', () => {
  assert.equal(showcaseImageUnresolved(initial), false);
  const legacy = { ...initial }; delete legacy.uploadState;
  assert.equal(showcaseImageUnresolved(legacy), true);
  for (const row of [legacy, { ...initial, uploadAttempt: {} }, { ...initial, stagedMedia: { resourceId: '91' } }, { ...initial, discardAttempt: {} }, { attempt: {} }]) {
    assert.equal(showcaseDraftStorageType(row), 'mutation');
  }
  assert.equal(showcaseDraftStorageType(initial), 'draft');
});

test('upload intent is durable before POST; only resource identity is saved, no URL or bytes', async () => {
  const f = fixture(); let calls = 0;
  const media = await stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async (actual, id) => {
    calls++; assert.strictEqual(actual, file); assert.equal(id, initial.uploadId);
    assert.deepEqual(f.read().uploadAttempt, { idempotencyKey: id, file });
    assert.equal(JSON.parse(f.rows.get(RECOVERY_KEY)).rows.find(r => r.key === key).type, 'mutation');
    return { resourceId: '91', url: 'not-stored' };
  } });
  assert.equal(calls, 1); assert.deepEqual(media, { resourceId: '91' });
  assert.equal(f.read().uploadAttempt, null); assert.deepEqual(f.read().stagedMedia, media);
  assert.deepEqual(f.store.get(account, 'unrelated'), { text: 'preserve' });
});

test('lost response, malformed success and HTTP refusal keep the original key and block another upload/discard', async () => {
  for (const result of [null, 'network', 422, 503]) {
    const f = fixture();
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => {
      if (result === null) return {};
      throw Object.assign(Error('fixture failure'), { response: { status: result } });
    } }));
    assert.equal(f.read().uploadId, initial.uploadId);
    assert.equal(showcaseImageUnresolved(f.read()), true);
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
    await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
  }
});

test('flush failure prevents upload; expired caller prevents a side effect', async () => {
  const f = fixture(); f.failFlush();
  await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
  const g = fixture();
  await assert.rejects(stageShowcaseDraftImage({ ...g.args, maySend: () => false, file, uploadId: initial.uploadId, stageMedia: never }));
  assert.deepEqual(g.read(), initial);
});

test('late upload preserves newer text; changed account or coordinate cannot overwrite another row', async () => {
  const f = fixture();
  await stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => {
    f.store.put(account, key, { ...f.read(), draft: { title: 'newer text' } }, 'mutation');
    return { resourceId: '91' };
  } });
  assert.equal(f.read().draft.title, 'newer text');
  for (const changed of ['account', 'coordinate']) {
    const g = fixture(); let live = true;
    await assert.rejects(stageShowcaseDraftImage({ ...g.args, live: () => live, file, uploadId: initial.uploadId, stageMedia: async () => {
      if (changed === 'account') live = false;
      else g.store.put(account, key, { ...initial, uploadId: 'different' });
      return { resourceId: '91' };
    } }));
    assert.equal(g.read().stagedMedia, undefined);
  }
});

test('text/selected-file draft discard deletes only this row and sends nothing', async () => {
  const f = fixture();
  assert.deepEqual(await discardShowcaseDraft({ ...f.args, discardMedia: never }), { discarded: true });
  assert.equal(f.read(), null); assert.deepEqual(f.store.get(account, 'unrelated'), { text: 'preserve' });
});

test('pending save, legacy upload and unknown discard cannot be forgotten or resent', async () => {
  const legacy = { ...initial }; delete legacy.uploadState;
  for (const value of [legacy, { ...initial, attempt: { request: {} } }, { ...initial, discardAttempt: { state: 'pending' } }]) {
    const f = fixture(value);
    await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
    assert.deepEqual(f.read(), value);
  }
});

test('confirmed staged image removal precedes local discard; upload failure never masquerades as discard', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' } }); let calls = 0;
  await discardShowcaseDraft({ ...f.args, discardMedia: async id => {
    calls++; assert.equal(id, '91'); assert.equal(f.read().discardAttempt.state, 'pending');
    return { discarded: true, cleanupStatus: 'queued' };
  } });
  assert.equal(calls, 1); assert.equal(f.read(), null);
  for (const mode of ['lost', 'malformed']) {
    const g = fixture({ ...initial, stagedMedia: { resourceId: '91' } });
    await assert.rejects(discardShowcaseDraft({ ...g.args, discardMedia: async () => { if (mode === 'lost') throw Error('lost'); return { ok: true }; } }));
    await assert.rejects(discardShowcaseDraft({ ...g.args, discardMedia: never }));
    assert.equal(g.read().stagedMedia.resourceId, '91'); assert.equal(g.read().discardAttempt.state, 'pending');
  }
});

test('replacement keeps text and rotates upload key only after acknowledged image removal', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' } });
  await discardShowcaseDraft({ ...f.args, intent: 'replace', replacementUploadId: 'next-upload', discardMedia: async () => ({ discarded: true }) });
  assert.deepEqual(f.read().draft, initial.draft); assert.equal(f.read().uploadId, 'next-upload');
  assert.equal(f.read().stagedMedia, null); assert.equal(f.read().uploadState, 'selected');
});

test('failed removal flush retains the acknowledged receipt and retries local removal without DELETE', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' }, discardAttempt: { resourceId: '91', state: 'acknowledged', intent: 'discard' } });
  f.failFlush(); await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
  assert.equal(f.read().discardAttempt.state, 'acknowledged');
  f.restoreFlush(); await discardShowcaseDraft({ ...f.args, discardMedia: never });
  assert.equal(f.read(), null);
});

test('local discard is marked before delayed storage acknowledgement so a reopened editor stays locked', async () => {
  const f = fixture(); let release;
  const gate = new Promise(resolve => { release = resolve; });
  f.store.flush = async () => {
    assert.equal(f.read().discardAttempt.state, 'acknowledged');
    assert.equal(f.read().discardAttempt.intent, 'discard');
    await gate; return true;
  };
  const operation = discardShowcaseDraft({ ...f.args, discardMedia: never });
  assert.equal(f.read().discardAttempt.state, 'acknowledged');
  release(); await operation; assert.equal(f.read(), null);
});
