import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReaderWorkFileStages, READER_FILE_CONTRACT as contract, readerFileFailure, saveReaderEditWithFile } from './readerWorkFileStage.js';
import { createReaderWork } from './readerCreateRequest.js';

const id = '00000000-0000-4000-8000-000000000001';
const file = () => new File(['benign generated text'], 'notes.txt', { type: 'text/plain' });
const error = (status, code) => Object.assign(Error(code), { response: { status, data: { code } } });
const published = JSON.parse(readFileSync(new URL('../../../../../docs/reports/platform-sweep-2026-10/server/contracts/reader-work-file-stage-contract.json', import.meta.url)));
test('Reader stage consumes the incorporated .2 wire contract', () => {
  assert.equal(contract, published.version);
  assert.equal(contract, published.routes.stage.answers['201'].contract);
  assert.equal(contract, published.routes.status.states.absent.body.contract);
});
function fixture() {
  let disk, state = 'absent', review = 'pending', lost = false, readable = true, durable = true, current = true, cleanup = 'complete';
  const calls = [];
  const body = () => ({ ok: true, contract: published.version, operationId: id, state, review, cleanupStatus: cleanup,
    expiresAt: new Date(Date.now() + 86400000).toISOString(), file: { resourceId: 'resource-1' }, ...(state === 'consumed' ? { workId: '55' } : {}) });
  const http = {
    async get(url) { calls.push(['get', url]); if (!readable) throw error(503, 'UPLOAD_STATUS_UNAVAILABLE'); return { data: body() }; },
    async post(url, data) {
      calls.push(['post', url, data]); assert.equal(disk.operationId, id); assert.match(disk.source.sha256, /^[a-f0-9]{64}$/);
      state = 'staged'; if (lost) throw Error('lost response'); return { data: body() };
    },
    async delete(url) { calls.push(['delete', url]); state = 'discarded'; return { data: body() }; },
  };
  const make = () => createReaderWorkFileStages({ http, verseId: 99,
    persist: async row => { if (!durable) throw Error('disk failure'); disk = structuredClone(row); },
    guard: () => { if (!current) throw Error('session changed'); },
  });
  return { calls, http, make, stages: make(), row: () => disk || { operationId: id }, state: s => { state = s; },
    review: v => { review = v; }, lost: () => { lost = true; }, readable: v => { readable = v; },
    durable: v => { durable = v; }, current: v => { current = v; }, cleanup: v => { cleanup = v; } };
}
test('pick persists before upload; pending file publishes as a reference, no multipart file or client claim', async () => {
  const h = fixture(), picked = await h.stages.prepare(h.row(), file());
  assert.equal(picked.review, 'pending'); assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
  const prepared = await h.stages.prepare(h.row());
  let sent;
  await createReaderWork({ post: async (_url, body) => { sent = body; return { data: { postId: 55 } }; } },
    { idempotencyKey: 'create-key', reader: { resourceIds: [prepared.file.resourceId] } });
  assert.deepEqual([...sent.keys()], ['meta']);
  assert.deepEqual(JSON.parse(sent.get('meta')).reader, { resourceIds: ['resource-1'] });
  assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
});
test('lost response plus reload reads status, reuses resource, never uploads again', async () => {
  const h = fixture(); h.lost(); assert.equal((await h.stages.prepare(h.row(), file())).state, 'staged');
  assert.equal((await h.make().prepare(h.row())).file.resourceId, 'resource-1');
  assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
});
for (const state of ['absent']) test(`${state}: only same saved bytes replay under the same id`, async () => {
  const h = fixture(); await h.stages.prepare(h.row(), file()); h.state(state);
  await assert.rejects(h.make().prepare(h.row(), new File(['changed'], 'notes.txt', { type: 'text/plain' })));
  await assert.rejects(h.make().prepare(h.row(), undefined, { retry: true }), /Reselect/);
  await h.make().prepare(h.row(), file(), { retry: true });
  const posts = h.calls.filter(c => c[0] === 'post'); assert.equal(posts.length, 2); assert.equal(posts[0][1], posts[1][1]);
  assert.equal(await posts[0][2].get('file').text(), await posts[1][2].get('file').text());
});
for (const state of ['in_flight', 'reserved', 'unknown', 'expired', 'discarded']) test(`${state} cannot authorize upload or publish`, async () => {
  const h = fixture(); h.state(state); await assert.rejects(h.stages.prepare(h.row(), file()));
  assert.equal(h.calls.filter(c => c[0] === 'post').length, 0);
});
test('503, missing contract and wrong identity never mean absent', async () => {
  for (const mode of ['503', 'contract', 'identity']) {
    const h = fixture();
    if (mode === '503') h.readable(false);
    else h.http.get = async () => ({ data: { ok: true, contract: mode === 'contract' ? null : contract, operationId: mode === 'identity' ? 'other' : id, state: 'absent' } });
    await assert.rejects(h.stages.prepare(h.row(), file())); assert.equal(h.calls.filter(c => c[0] === 'post').length, 0);
  }
});

test('rollback route errors preserve the exact stage identity and bytes; recovery reads first', async () => {
  for (const cause of [error(404, 'READER_NOT_FOUND'), error(503, 'UPLOAD_STATUS_UNAVAILABLE'), Error('network')]) {
    const h = fixture(); await h.stages.prepare(h.row(), file());
    const saved = structuredClone(h.row()), read = h.http.get;
    h.http.get = async () => { h.calls.push(['get-failed']); throw cause; };
    await assert.rejects(h.make().prepare(h.row(), file()));
    assert.deepEqual(h.row(), saved);
    assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
    assert.equal(h.calls.filter(c => c[0] === 'delete').length, 0);
    h.http.get = read;
    const resumed = await h.make().prepare(h.row(), file());
    assert.equal(resumed.file.resourceId, saved.file.resourceId);
    assert.equal(h.calls.at(-1)[0], 'get');
    assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
  }
});

test('a .1 answer or unknown future version cannot authorize a stage or publication', async () => {
  for (const wire of ['reader-work-file-stage-2026-11-01.1', 'reader-work-file-stage-unknown']) {
    const h = fixture();
    h.http.get = async () => ({ data: { ...published.routes.status.states.absent.body, operationId: id, contract: wire } });
    await assert.rejects(h.stages.prepare(h.row(), file()));
    assert.equal(h.calls.filter(c => c[0] === 'post').length, 0);
  }
});
test('consumed status reconciles workId and cannot DELETE or upload', async () => {
  const h = fixture(); h.state('consumed');
  assert.equal((await h.stages.prepare(h.row(), file())).workId, '55');
  assert.equal((await h.stages.discard(h.row())).state, 'consumed');
  assert.equal(h.calls.filter(c => c[0] !== 'get').length, 0);
});
test('discard checks status first; incomplete cleanup keeps identity for idempotent removal', async () => {
  const h = fixture(); await h.stages.prepare(h.row(), file()); h.cleanup('retry_required');
  await assert.rejects(h.stages.discard(h.row()), /could not be removed/);
  h.cleanup('complete'); assert.equal((await h.stages.discard(h.row())).state, 'discarded');
  assert.equal(h.calls.filter(c => c[0] === 'delete').length, 2);
});
test('refusal is per-file, generic; pending is never a refusal', async () => {
  const h = fixture(); h.state('staged'); h.review('refused');
  await assert.rejects(h.stages.prepare(h.row(), file()), e => Boolean(readerFileFailure(e)));
  assert.equal(readerFileFailure(error(409, 'READER_WORK_FILE_PENDING')), null);
  assert.equal(readerFileFailure(error(400, 'file_too_large_to_check')).message, 'This file is too large to check.');
  for (const code of ['READER_WORK_FILE_REFUSED', 'READER_WORK_FILE_UNAVAILABLE', 'READER_WORK_FILE_STAGE_USED', 'STAGE_KEY_REUSED']) {
    assert.match(readerFileFailure(error(409, code)).message, /can't be used/);
  }
});
test('disk failure or changed session makes no network request', async () => {
  for (const mode of ['durable', 'current']) {
    const h = fixture(); h[mode](false); await assert.rejects(h.stages.prepare(h.row(), file())); assert.equal(h.calls.length, 0);
  }
});
test('overlapping pick and Publish share one upload', async () => {
  const h = fixture(), f = file(), row = h.row();
  const a = h.stages.prepare(row, f), b = h.stages.prepare(row, f); assert.equal(a, b);
  await Promise.all([a, b]); assert.equal(h.calls.filter(c => c[0] === 'post').length, 1);
});
test('edit pending waits quietly for clear then retries the exact send once', async () => {
  const h = fixture(); const stage = await h.stages.prepare(h.row(), file()); let sends = 0, waits = 0;
  const result = await saveReaderEditWithFile({ stage, stages: h.stages, wait: async () => { if (++waits === 2) h.review('clear'); },
    send: async () => { if (++sends === 1) throw error(409, 'READER_WORK_FILE_PENDING'); return { saved: true }; } });
  assert.equal(result.saved, true); assert.equal(sends, 2); assert.equal(waits, 2);
});
test('edit read failure is bounded and never permits another PATCH', async () => {
  const h = fixture(), stage = await h.stages.prepare(h.row(), file()); h.readable(false); let sends = 0;
  await assert.rejects(saveReaderEditWithFile({ stage, stages: h.stages, wait: async () => {}, attempts: 3,
    send: async () => { sends++; throw error(409, 'READER_WORK_FILE_PENDING'); } }), /edits are kept/);
  assert.equal(sends, 1);
});
test('edit unknown PATCH, other 409 and failed clear retry are never blindly resent', async () => {
  for (const cause of [Error('lost'), error(503, 'unavailable'), error(409, 'conflict')]) {
    const h = fixture(); let sends = 0;
    await assert.rejects(saveReaderEditWithFile({ stage: h.row(), stages: h.stages, send: async () => { sends++; throw cause; } }));
    assert.equal(sends, 1); assert.equal(h.calls.length, 0);
  }
});
