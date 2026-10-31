import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore, RECOVERY_KEY } from '../src/platform/recoveryStore.js';
import { discardShowcaseDraft, reconcileShowcaseDraftImage, showcaseDraftStorageType, showcaseImageUnresolved, stageShowcaseDraftImage } from '../src/blocks/features/showcase/showcaseDraftRecovery.js';

const account = 999, key = 'draft:showcase:1:999:new';
const file = { name: 'shapes.png', size: 100, type: 'image/png', lastModified: 123 };
const initial = { draft: { title: '[sweep-test] fixture' }, uploadId: 'same-upload', uploadState: 'selected', missingFile: file.name };
const never = () => assert.fail('unexpected network mutation');
const refused = code => Object.assign(Error('Transport detail must not be shown'), { response: { status: 400, data: { code, error: 'Provider detail must not be shown' } } });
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

test('CS-1 definite stage refusals retain prose and a durable marker, retire bytes and never restage that upload', async () => {
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    const f = fixture(); let calls = 0;
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => { calls++; throw refused(code); } }));
    assert.equal(calls, 1); assert.equal(f.read().uploadState, 'refused'); assert.equal(f.read().fileRefusal, code);
    assert.equal(f.read().uploadAttempt, null); assert.equal(f.read().stagedMedia, null); assert.equal(f.read().missingFile, '');
    assert.equal(f.read().uploadId, initial.uploadId); assert.deepEqual(f.read().draft, initial.draft);
    assert.equal(showcaseImageUnresolved(f.read()), false); assert.equal(showcaseDraftStorageType(f.read()), 'draft');
    const restored = createRecoveryStore({ storage: f.storage }); assert.deepEqual(restored.get(account, key), f.read());
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
    await discardShowcaseDraft({ ...f.args, discardMedia: never }); assert.equal(f.read(), null);
    assert.deepEqual(f.store.get(account, 'unrelated'), { text: 'preserve' });
  }
});

test('lookalike codes, ambiguous status and whole-request limits remain unresolved', async () => {
  for (const error of [Object.assign(refused('file_too_large_to_check'), { response: { status: 503, data: { code: 'file_too_large_to_check' } } }),
    refused('unknown'), Object.assign(refused('invalid_media_bytes'), { response: { status: 400, data: { code: 'invalid_media_bytes', reason: 'request_body_too_large' } } })]) {
    const f = fixture(); await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => { throw error; } }));
    assert.equal(showcaseImageUnresolved(f.read()), true); assert.equal(f.read().fileRefusal, undefined);
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
  }
});

test('late CS-1 refusal preserves newer text but never overwrites another account, coordinate or resource', async () => {
  const f = fixture(); await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => {
    f.store.put(account, key, { ...f.read(), draft: { title: 'newer text' } }, 'mutation'); throw refused('file_too_large_to_check');
  } }));
  assert.equal(f.read().draft.title, 'newer text'); assert.equal(f.read().fileRefusal, 'file_too_large_to_check');
  for (const change of ['account', 'coordinate', 'resource', 'save']) {
    const g = fixture(); let live = true;
    await assert.rejects(stageShowcaseDraftImage({ ...g.args, live: () => live, file, uploadId: initial.uploadId, stageMedia: async () => {
      if (change === 'account') live = false;
      else g.store.put(account, key, { ...g.read(), ...(change === 'coordinate' ? { uploadId: 'another-upload' } : change === 'resource' ? { stagedMedia: { resourceId: '91' } } : { attempt: { request: {} } }) }, 'mutation');
      throw refused('file_too_large_to_check');
    } }));
    assert.notEqual(g.read().uploadState, 'refused');
  }
});

test('failed refusal persistence never permits restaging the rejected upload', async () => {
  const f = fixture();
  await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => {
    f.failFlush(); throw refused('file_too_large_to_check');
  } }), /could not preserve/);
  await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
  assert.notEqual(f.read(), null);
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
    return { discarded: true, cleanupStatus: 'complete' };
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
  await discardShowcaseDraft({ ...f.args, intent: 'replace', replacementUploadId: 'next-upload', discardMedia: async () => ({ discarded: true, cleanupStatus: 'complete' }) });
  assert.deepEqual(f.read().draft, initial.draft); assert.equal(f.read().uploadId, 'next-upload');
  assert.equal(f.read().stagedMedia, null); assert.equal(f.read().uploadState, 'selected');
});

test('failed removal flush retains the acknowledged receipt and retries local removal without DELETE', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' }, discardAttempt: { resourceId: '91', state: 'acknowledged', intent: 'discard', cleanupStatus: 'complete' } });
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

const legacy = { ...initial }; delete legacy.uploadState;
const reply = (state, fields = {}) => ({ ok: true, uploadId: initial.uploadId, state, ...fields });
const staged = { review: 'pending', media: { resourceId: '91', renditionKey: 'work.main' } };

test('authoritative absent releases the legacy image but only explicit discard removes the local draft', async () => {
  const f = fixture(legacy); let reads = 0;
  const result = await reconcileShowcaseDraftImage({ ...f.args, readUpload: async id => { reads++; assert.equal(id, initial.uploadId); return reply('absent'); } });
  assert.equal(result.state, 'absent'); assert.equal(reads, 1);
  assert.equal(f.read().uploadId, initial.uploadId); assert.equal(f.read().missingFile, '');
  assert.equal(showcaseImageUnresolved(f.read()), false); assert.deepEqual(f.read().draft, initial.draft);
  await discardShowcaseDraft({ ...f.args, discardMedia: never }); assert.equal(f.read(), null);
});

test('staged pending/clear recovers only resource identity, retains the newest text and does not publish', async () => {
  for (const review of ['pending', 'clear']) {
    const f = fixture(legacy);
    await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => {
      f.store.put(account, key, { ...f.read(), draft: { title: 'newer text' } }, 'mutation');
      return reply('staged', { ...staged, review, url: 'not-stored', media: { ...staged.media, url: 'not-stored' } });
    } });
    assert.equal(f.read().draft.title, 'newer text'); assert.deepEqual(f.read().stagedMedia, { resourceId: '91' });
    assert.equal(f.read().uploadAttempt, null); assert.equal(JSON.stringify(f.read()).includes('not-stored'), false);
  }
});

test('in-flight and bound remain protected from replacement, resending and discard', async () => {
  for (const state of ['in_flight', 'bound']) {
    const f = fixture({ ...legacy, stagedMedia: state === 'bound' ? { resourceId: '91' } : undefined });
    await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply(state) });
    assert.equal(showcaseImageUnresolved(f.read()), true); assert.equal(showcaseDraftStorageType(f.read()), 'mutation');
    await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: never }));
  }
});

test('failed status, unknown states, mismatched identity and malformed receipts cannot release recovery', async () => {
  const invalid = [{}, reply('unknown'), { ...reply('absent'), ok: false }, { ...reply('absent'), uploadId: 'other-upload' },
    reply('staged'), reply('staged', { ...staged, review: 'rejected' }), reply('staged', { ...staged, media: { resourceId: '91' } }),
    reply('discarded'), reply('discarded', { cleanupStatus: 'queued' })];
  for (const response of invalid) {
    const f = fixture(legacy);
    await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => response }));
    assert.deepEqual(f.read(), legacy);
  }
  for (const status of [403, 404, 503]) {
    const f = fixture(legacy);
    await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => { throw Object.assign(Error('status unavailable'), { response: { status } }); } }));
    assert.deepEqual(f.read(), legacy);
  }
});

test('status cannot cross account, upload coordinate, save intent or staged-resource identity', async () => {
  for (const change of ['account', 'coordinate', 'save', 'resource']) {
    const f = fixture(change === 'resource' ? { ...legacy, stagedMedia: { resourceId: 'different' }, discardAttempt: { state: 'pending' } } : legacy);
    let live = true;
    await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, live: () => live, readUpload: async () => {
      if (change === 'account') live = false;
      if (change === 'coordinate') f.store.put(account, key, { ...f.read(), uploadId: 'another-upload' }, 'mutation');
      if (change === 'save') f.store.put(account, key, { ...f.read(), attempt: { request: {} } }, 'mutation');
      return change === 'resource' ? reply('staged', staged) : reply('absent');
    } }));
    assert.notEqual(f.read().uploadState, 'selected');
  }
});

test('a running upload from a previous editor blocks status reads until its outcome settles', async () => {
  const f = fixture(); let release, started;
  const gate = new Promise(resolve => { release = resolve; }); const begun = new Promise(resolve => { started = resolve; });
  const pending = stageShowcaseDraftImage({ ...f.args, file, uploadId: initial.uploadId, stageMedia: async () => { started(); await gate; return { resourceId: '91' }; } });
  await begun;
  await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: never }), /still running/);
  release(); await pending; assert.equal(f.read().stagedMedia.resourceId, '91');
});

test('a delayed status cannot erase a later durable upload receipt', async () => {
  const f = fixture(legacy);
  await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => {
    f.store.put(account, key, { ...f.read(), uploadState: 'staged', stagedMedia: { resourceId: '91' } }, 'mutation');
    return reply('absent');
  } }), /changed/);
  assert.equal(f.read().stagedMedia.resourceId, '91');
});

test('lost DELETE then confirmed complete needs no second server mutation', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' } });
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: async () => { throw Error('lost'); } }));
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('discarded', { cleanupStatus: 'complete' }) });
  assert.notEqual(f.read(), null); assert.equal(f.read().discardAttempt.state, 'acknowledged');
  await discardShowcaseDraft({ ...f.args, discardMedia: never }); assert.equal(f.read(), null);
});

test('cleanup retry keeps intent, requires a read, and retries exactly the known resource on explicit discard', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' } }); let deletes = 0;
  const remove = async id => { deletes++; assert.equal(id, '91'); return { discarded: true, cleanupStatus: deletes === 1 ? 'retry_required' : 'complete' }; };
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: remove }), /cleanup is unfinished/);
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('discarded', { cleanupStatus: 'retry_required', media: { resourceId: '91' } }) });
  assert.equal(deletes, 1); assert.equal(f.read().discardAttempt.state, 'retry_ready');
  await discardShowcaseDraft({ ...f.args, discardMedia: remove });
  assert.equal(deletes, 2); assert.equal(f.read(), null);
});

test('cleanup retry without a resource receipt cannot guess a deletion path or forget the draft', async () => {
  const f = fixture(legacy);
  await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('discarded', { cleanupStatus: 'retry_required' }) }));
  assert.equal(showcaseImageUnresolved(f.read()), true);
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
  assert.notEqual(f.read(), null);
});

test('v2 cleanup read restores its resource from the original upload ID; changed handles fail closed', async () => {
  const f = fixture(legacy);
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async id => {
    assert.equal(id, legacy.uploadId); return reply('discarded', { cleanupStatus: 'retry_required', media: { resourceId: '91' } });
  } });
  assert.equal(f.read().discardAttempt.resourceId, '91'); assert.equal(f.read().discardAttempt.state, 'retry_ready');
  let deletes = 0;
  await discardShowcaseDraft({ ...f.args, discardMedia: async id => { deletes++; assert.equal(id, '91'); return { discarded: true, cleanupStatus: 'complete' }; } });
  assert.equal(deletes, 1); assert.equal(f.read(), null);
  const g = fixture({ ...legacy, stagedMedia: { resourceId: 'original' } });
  await assert.rejects(reconcileShowcaseDraftImage({ ...g.args, readUpload: async () => reply('discarded', { cleanupStatus: 'retry_required', media: { resourceId: 'other' } }) }));
  assert.equal(g.read().stagedMedia.resourceId, 'original');
});

test('expired and discarded upload IDs retire without replay; explicit removal is local after expiry', async () => {
  for (const response of [reply('expired', { cleanupStatus: 'pending' }), reply('expired', { cleanupStatus: 'complete' }), reply('discarded', { cleanupStatus: 'complete' })]) {
    const f = fixture(legacy);
    await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => response });
    assert.equal(f.read().uploadState, 'retired'); assert.equal(f.read().uploadId, legacy.uploadId);
    assert.deepEqual(f.read().draft, legacy.draft); assert.equal(showcaseImageUnresolved(f.read()), false);
    await assert.rejects(stageShowcaseDraftImage({ ...f.args, file, uploadId: legacy.uploadId, stageMedia: never }));
    await discardShowcaseDraft({ ...f.args, discardMedia: never }); assert.equal(f.read(), null);
  }
  for (const value of [reply('expired'), reply('expired', { cleanupStatus: 'unknown' })]) {
    const f = fixture(legacy);
    await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => value })); assert.deepEqual(f.read(), legacy);
  }
  const f = fixture({ ...legacy, stagedMedia: { resourceId: '91' } });
  await assert.rejects(reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('expired', { cleanupStatus: 'complete' }) }));
  assert.equal(f.read().stagedMedia.resourceId, '91');
});

test('staged after lost DELETE permits one explicit retry; bound-after-check refusal keeps the removal intent', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' }, discardAttempt: { resourceId: '91', state: 'pending', intent: 'discard' } });
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('staged', staged) });
  assert.equal(f.read().discardAttempt.state, 'retry_ready');
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: async () => { throw Object.assign(Error('already bound'), { response: { status: 409 } }); } }));
  assert.equal(f.read().discardAttempt.state, 'pending');
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('bound') });
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }));
});

test('confirmed absence after lost replacement preserves original replacement coordinate and text', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' }, discardAttempt: { resourceId: '91', state: 'pending', intent: 'replace', replacementUploadId: 'replacement-key' } });
  await reconcileShowcaseDraftImage({ ...f.args, readUpload: async () => reply('absent') });
  await discardShowcaseDraft({ ...f.args, discardMedia: never });
  assert.equal(f.read().uploadId, 'replacement-key'); assert.deepEqual(f.read().draft, initial.draft);
});

test('unknown legacy cleanup receipts and failed status flush are never reported as durable removal', async () => {
  const f = fixture({ ...initial, stagedMedia: { resourceId: '91' }, discardAttempt: { resourceId: '91', state: 'acknowledged', cleanupStatus: 'queued' } });
  await assert.rejects(discardShowcaseDraft({ ...f.args, discardMedia: never }), /Check image cleanup/);
  const g = fixture(legacy); g.failFlush();
  await assert.rejects(reconcileShowcaseDraftImage({ ...g.args, readUpload: async () => reply('staged', staged) }), /could not preserve/);
  assert.notEqual(g.read(), null);
});
