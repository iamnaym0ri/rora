import test from 'node:test';
import assert from 'node:assert/strict';
import { createMainAttachmentActions, mainAttachmentInput, MAIN_STAGED_ENDPOINT, MAIN_STAGE_LIMITS } from '../messages/lib/mainAttachmentActions.js';
import { sendFailureDecision } from '../../platform/reliableSendPolicy.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';

const account = 90001, scope = 'message:main:isolated', threadId = '11111111-1111-4111-8111-111111111111';
const operation = '22222222-2222-4222-8222-222222222222';
const file = (name = 'original.png', bytes = 'fixture', type = 'image/png') => new File([bytes], name, { type });
const answered = (status, code) => Object.assign(Error(code), { response: { status, data: { code } } });
const missing = () => answered(404, 'operation_not_found');
function setup({ released = true, handler, flush = async () => true } = {}) {
  const data = new Map(), events = [], stages = new Map();
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k), flush };
  const store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); boundary.reset(account);
  let enabled = released;
  const http = {
    get: async (url, config) => { events.push({ method: 'GET', url, config }); if (handler) { const r = await handler({ method: 'GET', url, config, events, stages, store, boundary }); if (r !== undefined) return r; } throw missing(); },
    post: async (url, body, config) => {
      events.push({ method: 'POST', url, body, config });
      const row = store.get(account, `action:${scope}`);
      assert(row?.id === operation && row.attempts > 0, 'journal must precede every network stage');
      if (handler) { const r = await handler({ method: 'POST', url, body, config, events, stages, store, boundary }); if (r !== undefined) return r; }
      if (url.endsWith('/cancel')) return { status: 200, data: { state: 'cancelled', operationId: operation } };
      if (url.endsWith('/status')) return { data: stages.get(url.slice(0, -7)) || { state: 'absent' } };
      if (url === MAIN_STAGED_ENDPOINT) return { data: { message: { id: 'one-held-message' } } };
      assert(body instanceof FormData); assert.deepEqual([...body.keys()], ['source', 'attachment']);
      const source = JSON.parse(body.get('source')), attachment = body.get('attachment');
      assert.equal(source.name, attachment.name); assert.equal(source.size, attachment.size);
      const result = { state: 'stored', attachment: { slot: Number(url.split('/').at(-1)), source }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
      stages.set(url, result); return { data: result };
    },
  };
  const options = { store, boundary, http, uuid: () => operation, isReleased: () => enabled };
  return { actions: createMainAttachmentActions(options), restart: () => createMainAttachmentActions(options), store, boundary, stages, events, storage, enable: value => { enabled = value; },
    prepare: files => ({ files, threadId, text: 'Exact caption', replyToMessageId: null }) };
}

test('closed release gate preserves current transport and makes no journal or network change', async () => {
  const x = setup({ released: false });
  await assert.rejects(x.actions.prepareAttachments(account, scope, x.prepare([file()])), { code: 'attachment_release_pending' });
  assert.equal(x.actions.get(account, scope), null); assert.equal(x.events.length, 0);
});

test('server capacity refusal at staging stops commit without legacy fallback or lost journal', async () => {
  const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw answered(503, 'upload_processing_unavailable'); } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }), error => error.response?.status === 503);
  assert.equal(x.actions.get(account, scope).state, 'unknown');
  assert.equal(x.actions.clear(account, scope), false);
  assert(x.events.every(r => r.url !== MAIN_STAGED_ENDPOINT && r.url !== '/rora/main/messages/send'));
});
test('three sequential stages commit one message with the original name, order, payload and ID', async () => {
  const x = setup(); const files = [file('日本語.png'), file('second.gif', 'gif', 'image/gif'), file('third.mov', 'movie', 'video/quicktime')];
  const prepared = await x.actions.prepareAttachments(account, scope, x.prepare(files));
  assert.equal(prepared.row.id, operation); assert.equal(prepared.row.attempts, 0);
  assert.equal(JSON.stringify(prepared.row).includes('blob:'), false);
  assert(prepared.row.snapshot.fields.stagedAttachments.every(r => /^[a-f0-9]{64}$/.test(r.source.sha256)));
  await x.actions.run(account, scope, { files: prepared.liveFiles });
  assert.equal(x.events.length, 7);
  assert(x.events.slice(0, -1).every((r, i) => i % 2 ? r.body instanceof FormData : r.url.endsWith('/status')));
  const commit = x.events.at(-1); assert.equal(commit.url, MAIN_STAGED_ENDPOINT);
  assert.equal(commit.config.headers['Idempotency-Key'], operation); assert.deepEqual(commit.body, prepared.row.snapshot.fields);
  assert.equal(x.actions.get(account, scope).state, 'confirmed');
  assert(x.events.filter(r => r.body instanceof FormData).every(r => r.config.timeout === 240000));
});

test('five mixed attachments retain their order and ID after a definite first refusal', async () => {
  let reject = true;
  const x = setup({ handler: ({ url }) => { if (url === MAIN_STAGED_ENDPOINT && reject) { reject = false; throw answered(403, 'fixture_refusal'); } } });
  const files = Array.from({ length: 5 }, (_, i) => file(`${i}.mp4`, `clip-${i}`, 'video/mp4'));
  const p = await x.actions.prepareAttachments(account, scope, x.prepare(files));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
  assert.equal(x.actions.get(account, scope).state, 'failed');
  const before = x.events.length;
  await x.restart().run(account, scope, { files: p.liveFiles });
  assert.equal(x.events[before].method, 'GET');
  const commits = x.events.filter(call => call.url === MAIN_STAGED_ENDPOINT);
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[0].body, commits[1].body);
  assert.deepEqual(commits.map(call => call.config.headers['Idempotency-Key']), [operation, operation]);
  assert.deepEqual(commits[1].body.stagedAttachments.map(ref => ref.source.name), files.map(file => file.name));
  assert.equal(x.events.filter(call => call.body instanceof FormData).length, 5, 'stored files are not uploaded twice');
});
test('all current size/count/type/name checks precede file hashing', async () => {
  const x = setup(); let reads = 0; const first = file(); first.arrayBuffer = async () => { reads++; return new ArrayBuffer(0); };
  const tooLarge = file(); Object.defineProperty(tooLarge, 'size', { value: 50000001 });
  for (const files of [[first, tooLarge], [first, file('a/b.png')], [first, file('a.pdf', 'doc', 'application/pdf')], Array(6).fill(first), []]) {
    await assert.rejects(x.actions.prepareAttachments(account, scope, x.prepare(files)), { code: 'invalid_attachment_source' });
  }
  assert.equal(reads, 0); assert.equal(x.events.length, 0);
  assert.equal(MAIN_STAGE_LIMITS.fileBytes * 5, MAIN_STAGE_LIMITS.selectedBytes);
  assert.equal(MAIN_STAGE_LIMITS.bodyBytes, MAIN_STAGE_LIMITS.fileBytes + 1048576);
});
test('hashes an immutable local File once, canonicalizes jpg and supports numeric Main IDs', async () => {
  const x = setup(), f = file('alias.jpg', 'same', 'image/jpg'); let reads = 0; const read = f.arrayBuffer.bind(f); f.arrayBuffer = () => { reads++; return read(); };
  const p = await x.actions.prepareAttachments(account, scope, { ...x.prepare([f]), threadId: '12345' });
  assert.equal(p.row.snapshot.fields.stagedAttachments[0].source.type, 'image/jpeg');
  await x.actions.run(account, scope, { files: p.liveFiles }); assert.equal(reads, 1);
  assert(x.events[0].url.includes('/threads/12345/'));
});
test('durable checkpoint failure prevents uploads and preserves the original snapshot', async () => {
  const x = setup({ flush: async () => false });
  await assert.rejects(x.actions.prepareAttachments(account, scope, x.prepare([file()])), { code: 'operation_storage_unavailable' });
  assert.equal(x.events.length, 0); assert.equal(x.actions.get(account, scope).snapshot.fields.text, 'Exact caption');
});
test('lost upload response recovers stored status without the file bytes or another upload', async () => {
  let lost = false;
  const x = setup({ handler: ({ url, body, stages }) => {
    if (body instanceof FormData && !lost) { lost = true; stages.set(url, { state: 'stored', attachment: { slot: 0, source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() }); throw Error('lost completion'); }
  } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await x.actions.run(account, scope, { files: p.liveFiles });
  const resumed = x.restart();
  assert.deepEqual(x.events.map(r => r.method), ['POST', 'POST', 'POST', 'POST']);
  assert.equal(x.events.filter(r => r.body instanceof FormData).length, 1);
  assert.equal(resumed.get(account, scope).id, operation);
});
test('lost commit resolves through operation receipt before expired stages, absent files or rollback gate', async () => {
  let sent = false;
  const x = setup({ handler: ({ method, url }) => {
    if (url === MAIN_STAGED_ENDPOINT) { sent = true; throw Error('lost message response'); }
    if (method === 'GET' && sent) return { data: { result: { message: { id: 'original-message' } } } };
  } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
  x.enable(false); x.stages.clear(); const response = await x.restart().run(account, scope);
  assert.equal(response.data.message.id, 'original-message'); assert.equal(response.reconciled, true);
  assert.equal(x.events.filter(r => r.url === MAIN_STAGED_ENDPOINT).length, 1); assert.equal(x.events.at(-1).method, 'GET');
  assert.equal(x.events.at(-1).config.timeout, 30000);
});
test('absent/reserved stages require the exact original bytes and filename, never a new operation', async () => {
  for (const state of ['absent', 'reserved']) {
    const x = setup({ handler: ({ url }) => url.endsWith('/status') ? { data: { state } } : undefined });
    const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
    for (const files of [[], [file('different.png')], [file('original.png', 'changed')]]) {
      await assert.rejects(x.actions.run(account, scope, { files }), { code: state === 'reserved' ? 'attachment_stage_invalid' : 'attachment_reselect' });
      assert.equal(x.actions.get(account, scope).id, operation); assert.deepEqual(x.actions.get(account, scope).snapshot, p.row.snapshot);
    }
    assert.equal(x.events.filter(r => r.body instanceof FormData || r.url === MAIN_STAGED_ENDPOINT).length, 0);
  }
});
test('published stage and committed-race response reconcile; a missing receipt remains unknown', async () => {
  for (const race of [false, true]) for (const found of [false, true]) {
    const x = setup({ handler: ({ method, url }) => {
      if (method === 'GET' && found) return { data: { result: { message: { id: 'committed' } } } };
      if (url.endsWith('/status')) { if (race) throw answered(409, 'operation_already_committed'); return { data: { state: 'published', reconciliationRequired: true } }; }
    } });
    await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
    if (found) assert.equal((await x.actions.run(account, scope)).data.message.id, 'committed');
    else { await assert.rejects(x.actions.run(account, scope), { code: 'attachment_reconciliation_required' }); assert.equal(x.actions.get(account, scope).state, 'unknown'); assert.equal(x.actions.clear(account, scope), false); }
    assert.equal(x.events.length, 2); assert.equal(x.events.at(-1).method, 'GET');
  }
});
test('404/503 on dedicated commit never falls back; later refusal cannot erase an uncertain send', async () => {
  for (const status of [404, 503]) {
    let commits = 0;
    const x = setup({ handler: ({ url }) => { if (url === MAIN_STAGED_ENDPOINT) { if (++commits === 1) throw Error('lost'); throw answered(status, 'unavailable'); } } });
    const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles })); await assert.rejects(x.actions.run(account, scope));
    assert.equal(x.actions.get(account, scope).state, 'unknown'); assert.equal(x.actions.clear(account, scope), false);
    assert(x.events.every(r => r.url !== '/rora/main/messages/send')); assert.equal(commits, 2);
  }
});
test('account reset during a status read stops the upload and cannot recreate the former journal', async () => {
  const x = setup({ handler: ({ url, boundary, store }) => { if (url.endsWith('/status')) { boundary.reset(90002); store.clearAccount(account); return { data: { state: 'absent' } }; } } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }));
  assert.equal(x.events.length, 1); assert.equal(x.actions.get(account, scope), null);
});
test('local stop during upload keeps uncertain operation and prevents commit even after late success', async () => {
  let finish, started; const waiting = new Promise(r => { started = r; });
  const x = setup({ handler: ({ body }) => { if (body instanceof FormData) { started(); return new Promise(r => { finish = () => r({ data: { state: 'stored' } }); }); } } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  const flight = x.actions.run(account, scope, { files: p.liveFiles }); await waiting;
  await x.actions.stop(account, scope); finish(); await assert.rejects(flight);
  assert(x.actions.get(account, scope).stopped); assert.equal(x.actions.get(account, scope).state, 'unknown');
  assert.equal(x.events.length, 3); assert.ok(x.events.at(-1).url.endsWith('/status'));
  assert.equal(x.events.filter(event => event.url === MAIN_STAGED_ENDPOINT).length, 0);
});
test('invalid stage response, wrong source or expiry cannot authorize a commit', async () => {
  for (const answer of [{ state: 'absent' }, { state: 'stored', attachment: { slot: 2, source: {} }, expiresAt: '2000-01-01' }]) {
    const x = setup({ handler: ({ body }) => body instanceof FormData ? { data: answer } : undefined });
    const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
    await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles }), { code: 'attachment_stage_invalid' });
    assert.equal(x.events.length, 2); assert.equal(x.actions.get(account, scope).state, 'unknown');
  }
});
test('explicit cancellation remains available after release rollback', async () => {
  const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw Error('lost stage'); } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles })); x.enable(false);
  const result = await x.actions.cancelOperation(account, scope);
  assert.equal(result.state, 'cancelled'); assert.equal(x.actions.get(account, scope), null);
  assert.equal(x.events.at(-1).url, `/rora/main/actions/main_message/${operation}/cancel`);
});
test('Main adapter refuses legacy, Look Into and native-comment operation rows', async () => {
  const x = setup();
  x.store.put(account, `action:${scope}`, { v: 1, id: operation, kind: 'main_comment', endpoint: MAIN_STAGED_ENDPOINT, snapshot: { format: 'main-staged-v1' } }, 'action');
  assert.throws(() => x.actions.run(account, scope), { code: 'operation_format' }); assert.equal(x.events.length, 0);
});
test('existing composer form preserves ordered attachments/reply/GIF and rejects duplicate or unexpected fields', () => {
  const form = new FormData(); form.append('threadId', threadId); form.append('text', 'caption'); form.append('replyToMessageId', '12'); form.append('gif', JSON.stringify({ id: 'existing-provider' }));
  form.append('attachments', file('one.png')); form.append('attachments', file('two.png'));
  const input = mainAttachmentInput(form);
  assert.deepEqual(input.files.map(f => f.name), ['one.png', 'two.png']); assert.equal(input.replyToMessageId, '12'); assert.deepEqual(input.gif, { id: 'existing-provider' });
  form.append('threadId', '999'); assert.throws(() => mainAttachmentInput(form), { code: 'invalid_attachment_source' });
  const injected = new FormData(); injected.append('stagedAttachments', '[]'); assert.throws(() => mainAttachmentInput(injected), { code: 'invalid_attachment_source' });
});
test('rollback with no operation receipt keeps saved identity and stops rather than retrying a closed release', async () => {
  const x = setup({ handler: ({ body }) => { if (body instanceof FormData) throw Error('lost stage'); } });
  const p = await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  await assert.rejects(x.actions.run(account, scope, { files: p.liveFiles })); x.enable(false);
  let error; try { await x.actions.run(account, scope); } catch (e) { error = e; }
  assert.equal(error.code, 'attachment_release_pending'); assert.equal(x.events.at(-1).method, 'GET');
  assert.equal(x.actions.get(account, scope).state, 'unknown'); assert.deepEqual(x.actions.get(account, scope).snapshot, p.row.snapshot);
  assert.equal(sendFailureDecision(error, 0).action, 'stop'); assert.equal(sendFailureDecision(error, 0).outcome, 'unknown');
});
test('saved slot gaps preserve array order and do not choose files by slot number', async () => {
  const x = setup(), p = await x.actions.prepareAttachments(account, scope, x.prepare([file('first.png'), file('second.png')]));
  const saved = x.actions.get(account, scope); saved.snapshot.fields.stagedAttachments[0].slot = 2; saved.snapshot.fields.stagedAttachments[1].slot = 0;
  x.store.put(account, `action:${scope}`, saved, 'action');
  await x.actions.run(account, scope, { files: p.liveFiles });
  assert.deepEqual(x.events.filter(r => r.body instanceof FormData).map(r => [r.url.split('/').at(-1), r.body.get('attachment').name]), [['2', 'first.png'], ['0', 'second.png']]);
  assert.deepEqual(x.events.at(-1).body.stagedAttachments.map(r => r.slot), [2, 0]);
});
test('an unrelated pending snapshot cannot be overwritten or trigger another file read', async () => {
  const x = setup(); await x.actions.prepareAttachments(account, scope, x.prepare([file()]));
  const original = x.actions.get(account, scope), next = file('new.png'); next.arrayBuffer = () => { throw Error('must not read'); };
  await assert.rejects(x.actions.prepareAttachments(account, scope, x.prepare([next])), { code: 'operation_pending' });
  assert.deepEqual(x.actions.get(account, scope), original); assert.equal(x.events.length, 0);
});
