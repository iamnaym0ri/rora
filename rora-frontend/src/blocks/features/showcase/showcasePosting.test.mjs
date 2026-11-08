import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareShowcasePosting, submitShowcasePosting } from './showcasePosting.js';
import { discardShowcaseDraft } from './showcaseDraftRecovery.js';
import { createRecoveryStore } from '../../../platform/recoveryStore.js';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  let disk, active = true, mode = 'ok', read = 'absent', flush = true;
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => flush } });
  const key = 'draft:showcase:1:77:new', account = 30, calls = [], progress = [];
  const file = new File(['generated colours'], 'shapes.png', { type: 'image/png' });
  const draft = { title: 'Shapes', statement: 'Fixture text', resourceIds: [], visibility: 'members' };
  store.put(account, key, { draft, attemptId: 'create_original', uploadId: 'upload_original', uploadState: 'selected' });
  const actions = {
    async stageMedia(bytes, id, options) { calls.push(['stage', id, bytes]); options.onUploadProgress({ loaded: 5, total: 10 }); return { resourceId: 'resource_fixture' }; },
    async createWork(request) { calls.push(['create', structuredClone(request)]);
      if (mode === 'refused') throw Object.assign(Error('private'), { response: { status: 422, data: { code: 'content_refused' } } });
      if (mode === 'lost') throw Error('lost');
      return { work: { id: 'native_work', title: request.showcase.title } };
    },
    async readCreateReceipt(id) { calls.push(['receipt', id]);
      if (read === 'unknown') throw Error('unavailable');
      return read === 'committed' ? { operationId: id, state: 'committed', committed: true, result: { id: 'native_work' } } : null;
    },
    async readWork(id) { calls.push(['work', id]); return { id, title: 'Shapes' }; },
    async readRuntime() { calls.push(['capability']); return { operations: { keyedCreateReplay: read !== 'no_replay' } }; },
    async checkWorks() { calls.push(['check']); },
    async readUpload(id) { calls.push(['upload-status', id]); return { ok: true, uploadId: id, state: 'staged', review: 'pending', media: { resourceId: 'resource_fixture', renditionKey: 'work.main' } }; },
  };
  const args = { store, account, key, live: () => active, file, actions, progress: n => progress.push(n) };
  return { args, actions, calls, progress, row: () => store.get(account, key),
    patch: fields => store.put(account, key, { ...store.get(account, key), ...fields }, 'mutation'),
    prepare: () => prepareShowcasePosting(args), send: posting => submitShowcasePosting({ ...args, posting }),
    mode: v => { mode = v; }, read: v => { read = v; }, flush: v => { flush = v; }, leave: () => { active = false; } };
}
test('Showcase freezes the actual request, stages bytes, publishes once and retires only the original draft', async () => {
  const h = fixture(), posting = await h.prepare();
  const result = await h.send(posting);
  assert.equal(result.work.id, 'native_work'); assert.equal(h.row(), null);
  assert.deepEqual(h.progress, [45, 90]);
  const request = h.calls.find(c => c[0] === 'create')[1];
  assert.equal(request.showcase.statement, 'Fixture text'); assert.equal(request.showcase.coverResourceId, 'resource_fixture');
  assert.equal(request.visibility, 'members'); assert.equal(request.idempotencyKey, 'create_original');
});
test('late success keeps newer prose while retaining its canonical receipt', async () => {
  const h = fixture(), posting = await h.prepare(), pending = deferred();
  h.actions.createWork = async () => { h.patch({ draft: { ...h.row().draft, title: 'New draft' } }); return pending.promise; };
  const result = h.send(posting);
  await new Promise(resolve => setImmediate(resolve)); pending.resolve({ work: { id: 'native_work' } }); await result;
  assert.equal(h.row().draft.title, 'New draft'); assert.equal(h.row().attempt.result.work.id, 'native_work');
});
test('ambiguous create only reads; explicit retry checks receipt and fresh capability, exact key/payload, one upload', async () => {
  const h = fixture(), posting = await h.prepare(); h.mode('lost'); await assert.rejects(h.send(posting));
  assert.equal(h.calls.filter(c => c[0] === 'create').length, 1);
  h.patch({ draft: { ...h.row().draft, title: 'New text' } }); h.mode('ok'); const before = h.calls.length;
  await h.send(posting);
  assert.deepEqual(h.calls.slice(before).map(c => c[0]), ['receipt', 'capability', 'create']);
  const creates = h.calls.filter(c => c[0] === 'create'); assert.deepEqual(creates[0], creates[1]);
  assert.equal(h.calls.filter(c => c[0] === 'stage').length, 1); assert.equal(h.row().draft.title, 'New text');
});
for (const state of ['unknown', 'no_replay']) test(`${state} never authorizes a second Showcase create`, async () => {
  const h = fixture(), posting = await h.prepare(); h.mode('lost'); await assert.rejects(h.send(posting));
  h.read(state); await assert.rejects(h.send(posting));
  assert.equal(h.calls.filter(c => c[0] === 'create').length, 1); assert.equal(h.row().posting.id, posting.id);
});
test('a lost create receipt recovers the canonical native work without a resend', async () => {
  const h = fixture(), posting = await h.prepare(); h.mode('lost'); h.read('committed');
  assert.equal((await h.send(posting)).work.id, 'native_work'); assert.equal(h.row(), null);
  assert.equal(h.calls.filter(c => c[0] === 'create').length, 1);
});
test('final refusal keeps the draft and never resends even on Try again', async () => {
  const h = fixture(), posting = await h.prepare(); h.mode('refused');
  await assert.rejects(h.send(posting), e => e.postingRefused); await assert.rejects(h.send(posting), e => e.postingRefused);
  assert.equal(h.calls.filter(c => c[0] === 'create').length, 1); assert.equal(h.row().draft.title, 'Shapes');
});
test('definite refusal first received on a same-key replay is durable and prevents another resend', async () => {
  const h = fixture(), posting = await h.prepare(); h.mode('lost'); await assert.rejects(h.send(posting));
  h.mode('refused'); await assert.rejects(h.send(posting), error => error.postingRefused);
  assert.equal(h.row().attempt.refused, true);
  await assert.rejects(h.send(posting), error => error.postingRefused);
  assert.equal(h.calls.filter(call => call[0] === 'create').length, 2);
  assert.equal(h.row().draft.title, 'Shapes');
});
test('storage refusal prevents any network mutation', async () => {
  const h = fixture(); h.flush(false); await assert.rejects(h.prepare()); assert.equal(h.calls.length, 0);
});
test('account departure during upload cannot publish or retire another account draft', async () => {
  const h = fixture(), posting = await h.prepare();
  h.actions.stageMedia = async () => { h.leave(); return { resourceId: 'resource_fixture' }; };
  await assert.rejects(h.send(posting)); assert.equal(h.calls.length, 0); assert.equal(h.row().draft.title, 'Shapes');
});
test('reload recovery of an uncertain upload reads the exact coordinate before publishing', async () => {
  const h = fixture(), posting = await h.prepare();
  h.patch({ uploadState: 'pending', uploadAttempt: { idempotencyKey: 'upload_original' } }); h.args.file = null;
  await h.send(posting); assert.equal(h.calls[0][0], 'upload-status'); assert.equal(h.calls.some(c => c[0] === 'stage'), false);
});
test('saved posting cannot be discarded while its outcome is unresolved', async () => {
  const h = fixture(); await h.prepare();
  await assert.rejects(discardShowcaseDraft(h.args)); assert.equal(h.row().draft.title, 'Shapes');
});
