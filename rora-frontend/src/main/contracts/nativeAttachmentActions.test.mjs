import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeAttachmentActions, nativeAttachmentRefusal, nativeMediaRemoved } from '../messages/lib/nativeAttachmentActions.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';

const account = 90001, scope = 'message:native:aesthetic_club:41:isolated';
const id = '22222222-2222-4222-8222-222222222222', threadId = '11111111-1111-4111-8111-111111111111';
const committed = { state: 'committed', operationId: id, resultId: '33333333-3333-4333-8333-333333333333', createdAt: '2026-10-17T00:00:00Z', refreshThread: true };
const file = (name = 'original.png', body = 'fixture', type = 'image/png') => new File([body], name, { type });
const refusal = (status, code) => Object.assign(Error(code), { response: { status, data: { code } } });
function setup({ handler, released = true, flush = async () => true } = {}) {
  const data = new Map(), calls = [], stages = new Map();
  const store = createRecoveryStore({ storage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k), flush } });
  const boundary = createSessionBoundary(); boundary.reset(account);
  let enabled = released, result = null;
  const http = { post: async (url, body, config) => {
    assert(store.get(account, `action:${scope}`)?.attempts > 0, 'durable intent precedes HTTP');
    const call = { url, body, config }; calls.push(call);
    if (handler) { const value = await handler({ ...call, calls, stages, boundary }); if (value !== undefined) return value; }
    if (url.includes('/operations/')) {
      assert(url.includes(id));
      if (url.endsWith('/status')) return { data: result || { state: 'absent', operationId: id, reconciliationRequired: true } };
      result = committed; return { data: { success: true, operation: result, replayed: false } };
    }
    assert.equal(config.params.verseId, 41);
    if (url.endsWith('/status')) return { data: stages.get(url.slice(0, -7)) || { state: 'absent' } };
    assert(body instanceof FormData); assert.equal(config.timeout, 240000);
    const value = { state: 'stored', attachment: { slot: Number(url.split('/').at(-1)), source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    stages.set(url, value); return { data: value };
  } };
  const options = { store, boundary, http, isReleased: () => enabled, uuid: () => id };
  return { actions: createNativeAttachmentActions(options), restart: () => createNativeAttachmentActions(options), calls, stages, boundary,
    enable: value => { enabled = value; }, result: value => { result = value; },
    input: files => ({ verseKey: 'aesthetic_club', verseId: 41, threadId, text: 'Exact saved text', files }),
  };
}

test('native three-file sequential staging binds Verse/thread/operation/source and commits one exact JSON', async () => {
  const x = setup(), files = [file('日本語.png'), file('second.gif', 'gif', 'image/gif'), file('third.mov', 'movie', 'video/quicktime')];
  const p = await x.actions.prepareAttachments(account, scope, x.input(files));
  assert.equal(x.calls.length, 0); assert.equal(p.row.id, id);
  const result = await x.actions.run(account, scope, { files: p.liveFiles });
  assert.equal(x.calls.length, 7); assert.deepEqual(x.calls.at(-1).body, p.row.snapshot.fields);
  assert.deepEqual(result.data.operation, committed); assert.equal(result.data.message, undefined);
  assert(x.calls.slice(0, -1).every(c => c.url.includes(`/aesthetic_club/threads/${threadId}/uploads/${id}/`)));
  assert.equal(x.actions.get(account, scope).state, 'confirmed');
});

test('CS1 typed file refusals stop retries across restart but preserve unknown operations and exact status reads', async () => {
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes', 'file_too_large']) {
    const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw refusal(400, code); } });
    const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
    const saved = x.actions.get(account, scope);
    assert.equal(saved.state, 'unknown'); assert.equal(saved.stopped, true);
    assert.equal(nativeAttachmentRefusal(saved), code);
    assert.deepEqual(saved.snapshot, p.row.snapshot);
    assert.equal(x.actions.clear(account, scope), false); assert.equal(x.actions.discard(account, scope), false);
    const resumed = x.restart(), before = x.calls.length;
    await assert.rejects(resumed.run(account, scope, { files: p.liveFiles }), { code: 'operation_stopped' });
    assert.equal(x.calls.length, before);
    assert.equal(await resumed.run(account, scope, { checkOnly: true }), null);
    assert.equal(x.calls.length, before + 1); assert.deepEqual(x.calls.at(-1).body, p.row.snapshot.fields);
    assert.equal(nativeAttachmentRefusal(resumed.get(account, scope)), code);
    x.result(committed);
    assert.deepEqual((await resumed.run(account, scope, { checkOnly: true })).data.operation, committed);
    assert.equal(resumed.get(account, scope).state, 'confirmed');
    assert.equal(x.calls.filter(c => c.body instanceof FormData).length, 1);
    assert(x.calls.every(c => !c.url.endsWith('/send')));
  }
});

test('CS1 body-limit, capacity and network failures retain existing status-first recovery', async () => {
  for (const error of [Object.assign(refusal(400, 'file_too_large'), { response: { status: 400, data: { code: 'file_too_large', reason: 'request_body_too_large' } } }), refusal(503, 'file_too_large_to_check'), Error('lost')]) {
    const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw error; } });
    const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
    const saved = x.actions.get(account, scope);
    assert.equal(saved.state, 'unknown'); assert.equal(saved.stopped, undefined); assert.equal(nativeAttachmentRefusal(saved), '');
    assert.deepEqual(saved.snapshot, p.row.snapshot);
  }
});

test('CS6 only an exact definite native L1 refusal removes the sender display across restart without resend', async () => {
  for (const extra of [{ definite: true, operation: { state: 'not_committed' } }, {},
    { definite: false, operation: { state: 'not_committed' } }, { definite: true, operation: { state: 'unknown' } }]) {
    const error = refusal(400, 'invalid_media_bytes'); Object.assign(error.response.data, extra);
    const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw error; } });
    const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
    const saved = x.actions.get(account, scope);
    const removed = extra.definite === true && extra.operation?.state === 'not_committed';
    assert.equal(nativeMediaRemoved(saved), removed);
    assert.equal(saved.state, removed ? 'failed' : 'unknown');
    assert.equal(saved.stopped, true);
    assert.deepEqual(saved.snapshot, p.row.snapshot);
    const resumed = x.restart(), count = x.calls.length;
    assert.equal(nativeMediaRemoved(resumed.get(account, scope)), removed);
    await assert.rejects(resumed.run(account, scope, { files: p.liveFiles }));
    assert.equal(x.calls.length, count, 'refusal cannot dispatch another POST');
    assert.equal(nativeMediaRemoved({ ...saved, state: 'confirmed' }), false);
    assert.equal(nativeMediaRemoved({ ...saved, committedUnavailable: true }), false);
  }
});

test('native five-file order survives restart and an uncertain commit without a second send', async () => {
  const x = setup({ handler: ({ url }) => { if (url.endsWith('/send')) { x.result(committed); throw Error('lost acknowledgment'); } } });
  const files = Array.from({ length: 5 }, (_, i) => file(`${i}.png`, `image-${i}`)).reverse();
  const p = await x.actions.prepareAttachments(account, scope, x.input(files));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
  await x.restart().run(account, scope);
  assert.equal(x.calls.filter(call => call.url.endsWith('/send')).length, 1);
  assert.deepEqual(x.calls.at(-1).body, p.row.snapshot.fields);
  assert.deepEqual(p.row.snapshot.fields.stagedAttachments.map(ref => ref.source.name), files.map(file => file.name));
});
test('closed gate and persistence failures prevent dispatch and keep the saved text', async () => {
  const closed = setup({ released: false });
  await assert.rejects(closed.actions.prepareAttachments(account, scope, closed.input([file()])), { code: 'attachment_release_pending' });
  assert.equal(closed.actions.get(account, scope), null);
  const x = setup({ flush: async () => false });
  await assert.rejects(x.actions.prepareAttachments(account, scope, x.input([file()])), { code: 'operation_storage_unavailable' });
  assert.equal(x.calls.length, 0); assert.equal(x.actions.get(account, scope).snapshot.fields.text, 'Exact saved text');
});
test('lost commit is recovered with the exact body before stages/files, even after rollback', async () => {
  const x = setup({ handler: ({ url }) => { if (url.endsWith('/send')) { x.result(committed); throw Error('lost reply'); } } });
  const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
  x.enable(false); const resumed = x.restart();
  const result = await resumed.run(account, scope);
  assert.deepEqual(result.data.operation, committed); assert.equal(x.calls.length, 4);
  assert.equal(x.calls.at(-1).url, `/rora/main/messages/look-into/operations/${id}/status`);
  assert.deepEqual(x.calls.at(-1).body, p.row.snapshot.fields);
});
test('lost upload recovery checks operation then stored stage without reuploading bytes', async () => {
  let once = false;
  const x = setup({ handler: ({ url, body, stages }) => {
    if (body instanceof FormData && !once) { once = true; stages.set(url, { state: 'stored', attachment: { slot: 0, source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() }); throw Error('lost upload reply'); }
  } });
  const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await x.actions.run(account, scope, { files: p.liveFiles });
  assert.equal(x.calls.filter(c => c.body instanceof FormData).length, 1);
  assert(x.calls[2].url.endsWith('/status')); assert.equal(x.calls.length, 4);
  assert.equal(x.calls.filter(c => c.url.endsWith('/send')).length, 1);
});
test('status absence is read-only and keeps uncertainty; explicit retry cannot replace original file or text', async () => {
  const x = setup(); const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope), { code: 'attachment_reselect' });
  const before = x.calls.length;
  assert.equal(await x.actions.run(account, scope, { checkOnly: true }), null);
  assert.equal(x.calls.length, before + 1); assert.equal(x.actions.clear(account, scope), false);
  await assert.rejects(x.actions.run(account, scope, { files: [file('changed.png')] }), { code: 'attachment_reselect' });
  assert.deepEqual(x.actions.get(account, scope).snapshot, p.row.snapshot);
  await x.actions.run(account, scope, { files: [file()] });
  assert.equal(x.calls.at(-1).body.text, 'Exact saved text');
});
test('404/503/403/409/410 never fallback or erase native evidence', async () => {
  for (const status of [404,503,403,409,410]) {
    const x = setup({ handler: ({ url }) => { if (url.endsWith('/send')) throw refusal(status, 'operation_unavailable'); } });
    const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
    assert.equal(x.actions.get(account, scope).state, 'unknown'); assert.equal(x.actions.clear(account, scope), false);
    assert(x.calls.every(c => !c.url.includes('/actions/') && !c.url.endsWith('/look-into/send')));
  }
});

test('server capacity refusal at native staging keeps the original journal and never commits', async () => {
  const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw refusal(503, 'upload_processing_unavailable'); } });
  const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }), error => error.response?.status === 503);
  assert.equal(x.actions.get(account, scope).state, 'unknown');
  assert.equal(x.actions.clear(account, scope), false);
  assert(x.calls.every(c => !c.url.endsWith('/send')));
});
test('network 404 is never converted into absence or permission to retry', async () => {
  let statusFails = false;
  const x = setup({ handler: ({ url }) => {
    if (statusFails && url.includes('/operations/') && url.endsWith('/status')) throw refusal(404, 'operation_not_found');
  } });
  await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope)); statusFails = true;
  const before = x.calls.length;
  await assert.rejects(x.actions.run(account, scope, { files: [file()] }), { code: 'attachment_status_unavailable' });
  assert.equal(x.calls.length, before + 1);
});
test('published stage requires the native committed receipt and cannot trigger another send', async () => {
  const x = setup({ handler: ({ url }) => { if (url.includes('/uploads/') && url.endsWith('/status')) return { data: { state: 'published' } }; } });
  await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope), { code: 'attachment_reconciliation_required' });
  assert.equal(x.calls.length, 2); assert.equal(x.actions.get(account, scope).state, 'unknown');
  x.result(committed); await x.actions.run(account, scope, { checkOnly: true });
  assert.equal(x.calls.length, 3);
});
test('wrong target and malformed acknowledgment fail closed', async () => {
  for (const reply of [{ success: true }, { success: true, operation: { ...committed, operationId: threadId } }, { success: true, operation: { ...committed, refreshThread: false } }]) {
    const x = setup({ handler: ({ url }) => url.endsWith('/send') ? { data: reply } : undefined });
    const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }), { code: 'attachment_receipt_invalid' });
    assert.equal(x.actions.clear(account, scope), false);
  }
  const x = setup();
  for (const fields of [{ verseId: null }, { threadId: '41' }, { recipientSubaccountId: 3 }]) {
    await assert.rejects(x.actions.prepareAttachments(account, scope, { ...x.input([file()]), ...fields }));
    assert.equal(x.actions.get(account, scope), null);
  }
});
test('account reset during stage read prevents upload/commit; attempted local remove keeps evidence and never calls cancel', async () => {
  const x = setup({ handler: ({ boundary }) => { boundary.reset(90002); return { data: { state: 'absent' } }; } });
  const p = await x.actions.prepareAttachments(account, scope, x.input([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles })); assert.equal(x.calls.length, 1);
  const y = setup(); await y.actions.prepareAttachments(account, scope, y.input([file()]));
  await assert.rejects(y.actions.run(account, scope)); const count = y.calls.length;
  await y.actions.cancelOperation(account, scope); assert.equal(y.calls.length, count);
  assert.equal(y.actions.discard(account, scope), false); assert.equal(y.actions.get(account, scope).stopped, true);
});

test('expired or foreign stored stages cannot authorize commit', async () => {
  for (const change of [{ expiresAt: '2001-01-01T00:00:00Z' }, { slot: 2 }, { digest: 'b'.repeat(64) }]) {
    const x = setup({ handler: ({ url, body }) => {
      if (url.includes('/uploads/') && url.endsWith('/status')) return { data: { state: 'stored', expiresAt: change.expiresAt || new Date(Date.now()+3600000).toISOString(), attachment: { slot: change.slot ?? 0, source: { ...body.source, ...(change.digest ? { sha256: change.digest } : {}) } } } };
    } });
    await x.actions.prepareAttachments(account, scope, x.input([file()]));
    await assert.rejects(x.actions.run(account, scope), { code: 'attachment_stage_invalid' });
    assert.equal(x.calls.length, 1); assert.equal(x.actions.clear(account, scope), false);
  }
});
test('size, count and MIME rejection precede hashing all files', async () => {
  const x = setup(), first = file(); let reads = 0;
  first.arrayBuffer = async () => { reads++; return new ArrayBuffer(0); };
  const huge = file(); Object.defineProperty(huge, 'size', { value: 50_000_001 });
  for (const files of [[first, huge], [first, file('x.pdf', 'doc', 'application/pdf')], Array(6).fill(first)]) {
    await assert.rejects(x.actions.prepareAttachments(account, scope, x.input(files)), { code: 'invalid_attachment_source' });
  }
  assert.equal(reads, 0); assert.equal(x.calls.length, 0);
});
