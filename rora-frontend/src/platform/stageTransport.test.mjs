import test from 'node:test';
import assert from 'node:assert/strict';
import { stageTransport, boundedStageTask } from './stageTransport.js';
import { createComposerStages, composerStageKey, COMPOSER_STAGE_VERSION as contract } from './composerStages.js';
import { createReaderWorkFileStages, READER_FILE_CONTRACT } from '../blocks/features/reader/readerWorkFileStage.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
const id = '00000000-0000-4000-8000-000000000999';
const limits = { upload: 100, idle: 25, read: 25 };
const file = () => new File(['benign shapes'], 'shape.png', { type: 'image/png' });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

for (const surface of ['verse_post', 'verse_room', 'main_post']) {
  function setup(mode, after = 'absent') {
    let disk, uploadCount = 0, state = 'absent', source, slot, pending, stop;
    const calls = [], boundary = createSessionBoundary(); boundary.reset(999);
    const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => true } });
    const answer = () => ({ data: { contract, state, media: { slot, source }, expiresAt: new Date(Date.now()+86400000).toISOString() } });
    const http = stageTransport({ post: async (url, body, config) => {
      calls.push(url);
      if (url.endsWith('/status')) {
        if (mode === 'offline-read') throw Error('offline');
        if (mode === 'hang-read') return new Promise(() => {});
        return answer();
      }
      uploadCount++; source = JSON.parse(body.get('source')); slot = Number(url.split('/').at(-1));
      if (mode === 'success') { state = 'stored'; return answer(); }
      if (mode === 'slow') {
        for (let i = 1; i <= 3; i++) { await wait(8); config.onUploadProgress({ loaded: i }); }
        state = 'stored'; return answer();
      }
      state = after;
      if (mode === '5xx') throw Object.assign(Error('failed'), { response: { status: 503 } });
      if (mode === 'offline') throw Error('offline');
      if (mode === 'abort') throw Object.assign(Error('aborted'), { code: 'ERR_CANCELED' });
      return new Promise((resolve, reject) => {
        pending = () => { state = 'stored'; resolve(answer()); };
        stop = () => reject(Error('adapter aborted'));
        if (mode === 'hang') config.signal.addEventListener('abort', stop, { once: true });
      });
    } }, limits);
    const target = { kind: surface, verseId: '1', verseType: 'aesthetics' };
    const factory = () => createComposerStages({ http, store, boundary, uuid: () => id });
    return { target, factory, stage: factory(), store, calls, boundary,
      uploads: () => uploadCount, mode: next => { mode = next; }, resolve: () => pending?.(), stop: () => stop?.() };
  }
  for (const mode of ['hang', '5xx', 'offline', 'abort']) test(`${surface} ${mode}: terminal, absent status, no automatic replay on reopen; one explicit retry`, { timeout: 1000 }, async () => {
    const h = setup(mode), selected = [file()];
    await assert.rejects(h.stage.select(999, 'draft', h.target, selected), e => e.stageRecovery && e.stageRetryAllowed);
    assert.equal(h.uploads(), 1);
    assert.equal(h.calls.at(-1).endsWith('/status'), true);
    assert.equal(h.store.get(999, composerStageKey('draft')).slots[0].attempted, true);
    h.mode('success');
    await assert.rejects(h.factory().select(999, 'draft', h.target, selected), e => e.stageRetryAllowed);
    assert.equal(h.uploads(), 1);
    assert.equal((await h.factory().reconcile(999, 'draft', h.target)).state, 'upload_absent');
    const resumed = await h.factory().select(999, 'draft', h.target, selected, { retry: true });
    assert.equal(resumed.operationId, id); assert.equal(h.uploads(), 2);
  });
  for (const mode of ['hang', '5xx', 'abort']) test(`${surface} ${mode} after storage: status recovers without second upload`, { timeout: 1000 }, async () => {
    const h = setup(mode, 'stored');
    assert.equal((await h.stage.select(999, 'draft', h.target, [file()])).operationId, id);
    assert.equal(h.uploads(), 1); assert.ok(h.calls.at(-1).endsWith('/status'));
  });
  test(`${surface} ignored abort: bounded UI outcome but flight remains; absent never authorizes retry`, { timeout: 1000 }, async () => {
    const h = setup('ignore-abort'), selected = [file()];
    await assert.rejects(h.stage.select(999, 'draft', h.target, selected), e => e.stageRecovery && !e.stageRetryAllowed);
    await assert.rejects(h.factory().select(999, 'draft', h.target, selected, { retry: true }));
    assert.equal(h.uploads(), 1);
    h.resolve(); await wait(0);
    assert.equal((await h.factory().select(999, 'draft', h.target, selected)).operationId, id);
    assert.equal(h.uploads(), 1);
  });
  test(`${surface} Send queued behind failed pick is not an explicit retry`, { timeout: 1000 }, async () => {
    const h = setup('hang'), selected = [file()];
    const first = h.stage.select(999, 'draft', h.target, selected);
    const queued = h.stage.select(999, 'draft', h.target, selected, { retry: true });
    await Promise.all([assert.rejects(first), assert.rejects(queued)]);
    assert.equal(h.uploads(), 1);
  });
  for (const mode of ['hang-read', 'offline-read']) test(`${surface} ${mode}: terminal, zero upload`, { timeout: 1000 }, async () => {
    const h = setup(mode); await assert.rejects(h.stage.select(999, 'draft', h.target, [file()])); assert.equal(h.uploads(), 0);
  });
  test(`${surface} progressing upload succeeds; foreign account never resumes`, async () => {
    const h = setup('slow'); await h.stage.select(999, 'draft', h.target, [file()]); assert.equal(h.uploads(), 1);
    h.boundary.reset(998); await assert.rejects(h.stage.select(999, 'draft', h.target, [file()], { retry: true })); assert.equal(h.uploads(), 1);
  });
  test(`${surface} remove last file clears only an unsubmitted stage; newer selections remain`, async () => {
    const h = setup('offline');
    await assert.rejects(h.stage.select(999, 'draft', h.target, [file()]));
    await h.stage.removeUnsubmitted(999, 'draft', h.target, () => false);
    assert.ok(h.store.get(999, composerStageKey('draft')));
    await h.stage.removeUnsubmitted(999, 'draft', h.target);
    assert.equal(h.store.get(999, composerStageKey('draft')), null); assert.equal(h.uploads(), 1);
  });
}

test('two controllers cannot start the same stage concurrently before the first adapter microtask', async () => {
  let resolve, requests = 0;
  const http = stageTransport({ post: () => { requests++; return new Promise(r => { resolve = r; }); } }, limits);
  const route = `/verses/chat/uploads/${id}/0`, body = new FormData(); body.set('source', '{}');
  const first = http.post(route, body);
  await assert.rejects(http.post(route, body)); assert.equal(requests, 1);
  resolve({ data: { state: 'stored' } }); await first;
});

test('progress cannot extend the absolute bound; upstream abort is bounded even if adapter ignores it', { timeout: 1000 }, async () => {
  let tick;
  await assert.rejects(boundedStageTask(({ onUploadProgress }) => new Promise(() => {
    let loaded = 0; tick = setInterval(() => onUploadProgress({ loaded: ++loaded }), 5);
  }), { timeout: 35, idle: 25 })); clearInterval(tick);
  const controller = new AbortController();
  const task = boundedStageTask(() => new Promise(() => {}), { timeout: 100, signal: controller.signal });
  controller.abort(); await assert.rejects(task);
});

test('Reader hang then absent: retained row, auto-reopen read only, explicit retry, in-flight never replayed', { timeout: 1000 }, async () => {
  let row = { operationId: id }, state = 'absent', count = 0, fail = true;
  const body = () => ({ data: { ok: true, contract: READER_FILE_CONTRACT, operationId: id, state,
    review: 'clear', file: { resourceId: 'fixture' }, expiresAt: new Date(Date.now()+86400000).toISOString() } });
  const http = stageTransport({ get: async () => body(), post: async (_url, _data, config) => {
    count++;
    if (fail) return new Promise((_, reject) => config.signal.addEventListener('abort', () => reject(Error('abort'))));
    state = 'staged'; return body();
  } }, limits);
  const make = () => createReaderWorkFileStages({ http, verseId: 1, persist: async value => { row = value; } });
  const picked = file(); await assert.rejects(make().prepare(row, picked)); assert.equal(row.uploadAttempted, true);
  await assert.rejects(make().prepare(row, picked)); assert.equal(count, 1);
  state = 'in_flight'; await assert.rejects(make().prepare(row, picked, { retry: true })); assert.equal(count, 1);
  state = 'absent'; fail = false; assert.equal((await make().prepare(row, picked, { retry: true })).state, 'staged'); assert.equal(count, 2);
});

for (const prefix of ['/rora/main/messages/threads/2', '/rora/main/messages/look-into/aesthetics/threads/2']) {
  test(`${prefix}: lost upload recovers by status; endpoint and params retained`, async () => {
    const calls = [], source = { sha256: 'fixture' }, path = `${prefix}/uploads/${id}/0`;
    const http = stageTransport({ post: async (url, body, config) => {
      calls.push({ url, body, config }); if (body instanceof FormData) throw Error('lost');
      return { data: { state: 'stored', attachment: { slot: 0, source } } };
    } }, limits);
    const body = new FormData(); body.set('source', JSON.stringify(source)); body.set('attachment', file());
    assert.equal((await http.post(path, body, { params: { verseId: 1 } })).data.state, 'stored');
    assert.equal(calls.length, 2); assert.equal(calls[1].url, path+'/status'); assert.deepEqual(calls[1].body, { source });
    assert.deepEqual(calls[1].config.params, { verseId: 1 });
  });
}
