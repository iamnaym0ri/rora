import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposerStages, composerStageKey, COMPOSER_STAGE_VERSION as contract } from './composerStages.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
const id = '00000000-0000-4000-8000-000000000119';
const target = { kind: 'verse_post', verseType: 'aesthetics', verseId: 77 };
function fixture() {
  let disk, mode = 'ok', readMode = 'normal';
  const boundary = createSessionBoundary(); boundary.reset(30);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => true } });
  const calls = [], slots = new Map(), progress = [];
  const http = { async post(path, body, config) {
    calls.push({ path, body, config });
    if (path.endsWith('/create')) {
      if (mode === 'refused') throw Object.assign(Error('private'), { response: { status: 422, data: { code: 'content_refused' } } });
      if (mode === 'lost-published') { for (const key of slots.keys()) slots.set(key, { contract, state: 'published', reconciliationRequired: true }); throw Error('lost'); }
      if (mode === 'lost') throw Error('lost');
      return { data: { postId: 501, media: [{ url: 'https://fixture.invalid/private-image' }] }, config: { headers: { Authorization: 'not-for-storage' } }, request: {} };
    }
    if (path.endsWith('/status')) return { data: readMode === 'unknown' ? { contract, state: 'reserved' }
      : readMode === 'absent' ? { contract, state: 'absent' } : slots.get(path.slice(0, -7)) || { contract, state: 'absent' } };
    config.onUploadProgress({ loaded: 50, total: 100 });
    if (mode.startsWith('upload-')) throw Object.assign(Error('private'), { response: {
      status: mode === 'upload-refused' ? 400 : 403, data: { code: mode === 'upload-refused' ? 'file_too_large_to_check' : 'forbidden' } } });
    const data = { contract, state: 'stored', media: { slot: Number(path.split('/').at(-1)), source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    slots.set(path, data); return { data };
  } };
  const factory = () => createComposerStages({ store, boundary, http, uuid: () => id });
  const stages = factory();
  const files = [new File(['generated shapes'], 'shapes.png', { type: 'image/png' })];
  const meta = { verseId: 77, verseType: 'aesthetics', caption: '[fixture] shapes', location: '', mood: '', primaryAesthetic: 'art', vibeTags: [], hashtags: [], visibility: 'public', contentWarning: '', allowComments: true, showLikes: true, allowRemix: true, style: { layout: 'carousel', grain: 20 }, coverIndex: 0, mediaMeta: [{ alt: 'shapes' }] };
  const form = new FormData(); form.append('meta', JSON.stringify(meta)); form.append('media', files[0]);
  const setup = async () => { const reservation = await stages.reserveMedia(30, 'draft', target, files, 'draft bytes'); stages.subscribeProgress(30, 'draft', e => progress.push(e)); return reservation; };
  const post = () => stages.postMedia(30, 'draft', target, id, files, form, '/verses/aesthetic/posts/create', {}, 'draft bytes');
  return { setup, post, stages, factory, boundary, calls, progress, files, meta, form, store, http,
    row: () => store.get(30, composerStageKey('draft')), mode: value => { mode = value; }, read: value => { readMode = value; },
    creates: () => calls.filter(c => c.path.endsWith('/create')), uploads: () => calls.filter(c => c.body instanceof FormData && !c.path.endsWith('/create')) };
}
test('real Aesthetic metadata and staged references survive create, with one stable key and real byte progress', async () => {
  const h = fixture(); await h.setup(); const result = await h.post();
  assert.equal(result.receipt.data.postId, 501); assert.equal(h.creates().length, 1); assert.equal(h.uploads().length, 1);
  const sent = JSON.parse(h.creates()[0].body.get('meta')); const { stagedMedia, ...meta } = sent;
  assert.deepEqual(meta, h.meta); assert.equal(stagedMedia.operationId, id); assert.equal(stagedMedia.items[0].alt, 'shapes'); assert.equal(stagedMedia.items[0].isCover, true);
  assert.equal(h.creates()[0].body.get('media'), null); assert.equal(h.creates()[0].config.headers['Idempotency-Key'], id);
  assert.equal(h.progress[0].loaded, h.files[0].size / 2); assert.equal(h.progress.at(-1).loaded, h.files[0].size);
  assert.deepEqual(h.row().receipt, { data: { postId: 501 } });
});
test('lost response: no automatic create; deliberate retry first reads status and sends identical frozen fields/key', async () => {
  const h = fixture(); await h.setup(); h.mode('lost'); await assert.rejects(h.post());
  assert.equal(h.creates().length, 1); const first = h.creates()[0];
  h.form.set('meta', JSON.stringify({ caption: 'new editor must not replace original' }));
  h.mode('ok'); const before = h.calls.length; await h.post();
  assert.ok(h.calls[before].path.endsWith('/status')); assert.equal(h.creates().length, 2); assert.equal(h.uploads().length, 1);
  assert.deepEqual([...h.creates()[1].body], [...first.body]); assert.equal(h.creates()[1].config.headers['Idempotency-Key'], id);
});

test('a reopened draft resumes only matching image bytes and keeps original metadata', async () => {
  const h = fixture(); await h.setup(); h.mode('lost'); await assert.rejects(h.post());
  const saved = h.row();
  const resumed = await h.stages.reserveMedia(30, 'draft', target, h.files, 'new text');
  assert.equal(resumed.resumed, true); assert.deepEqual(resumed.fields, saved.fields);
  await assert.rejects(h.stages.reserveMedia(30, 'draft', target, [new File(['other'], 'shapes.png', { type: 'image/png' })], 'new'));
  assert.equal(h.row().draftSnapshot, 'draft bytes');
});
for (const state of ['unknown', 'absent']) test(`${state} receipt never authorizes create, fresh upload, or key replacement`, async () => {
  const h = fixture(); await h.setup(); h.mode('lost'); await assert.rejects(h.post()); h.read(state);
  await assert.rejects(h.post()); assert.equal(h.creates().length, 1); assert.equal(h.uploads().length, 1); assert.equal(h.row().id, id);
});
test('published lost response is reconciled without another post', async () => {
  const h = fixture(); await h.setup(); h.mode('lost-published'); const result = await h.post();
  assert.equal(result.state, 'published'); assert.equal(h.creates().length, 1);
});
test('422 is final across repeated Try again; original durable draft and identity stay', async () => {
  const h = fixture(); await h.setup(); h.mode('refused');
  await assert.rejects(h.post(), e => e.postingRefused); await assert.rejects(h.post(), e => e.postingRefused);
  assert.equal(h.creates().length, 1); assert.equal(h.row().draftSnapshot, 'draft bytes'); assert.equal(h.row().id, id);
});
test('account boundary prevents sending from a retained callback', async () => {
  const h = fixture(); await h.setup(); h.boundary.reset(28); await assert.rejects(h.post()); assert.equal(h.calls.length, 0);
});
test('late Create receipt cannot overwrite a newer saved operation after an explicit separation', async () => {
  const h = fixture(); await h.setup();
  const original = h.http.post; let finish, started;
  const dispatched = new Promise(resolve => { started = resolve; });
  h.http.post = async (...args) => {
    if (args[0].endsWith('/create')) { started(); await new Promise(resolve => { finish = resolve; }); }
    return original(...args);
  };
  const sending = h.post(); await dispatched;
  const newerId = id.replace('119', '493');
  h.store.put(30, composerStageKey('draft'), { ...h.row(), id: newerId, draftSnapshot: 'newer' }, 'action');
  finish(); await assert.rejects(sending);
  assert.equal(h.row().id, newerId); assert.equal(h.row().receipt, undefined); assert.equal(h.row().draftSnapshot, 'newer');
});
test('reloaded content refusal is definite, and explicit Edit draft releases only that request without sending', async () => {
  const h = fixture(); await h.setup(); h.mode('refused'); await assert.rejects(h.post());
  h.store.put(30, 'draft:draft', { caption: 'newer prose' });
  const engine = h.factory(), count = h.calls.length;
  assert.equal((await engine.reconcile(30, 'draft', target)).state, 'media_refused');
  await assert.rejects(engine.editRefusedMedia(30, 'draft', target, 'stale-id'));
  await engine.editRefusedMedia(30, 'draft', target, id);
  assert.equal(h.row(), null); assert.equal(h.calls.length, count);
  assert.deepEqual(h.store.get(30, 'draft:draft'), { caption: 'newer prose' });
});
test('Edit draft after a refused upload keeps the refused fingerprint; same bytes never upload again', async () => {
  const h = fixture(); await h.setup(); h.mode('upload-refused'); await assert.rejects(h.post());
  const engine = h.factory(), count = h.calls.length;
  const result = await engine.reconcile(30, 'draft', target);
  assert.equal(result.state, 'media_refused'); assert.equal(result.fileRefusal, 'file_too_large_to_check');
  await engine.editRefusedMedia(30, 'draft', target, id);
  assert.equal(h.row().posting, false);
  assert.equal((await engine.reconcile(30, 'draft', target)).state, 'upload_refused');
  await assert.rejects(engine.select(30, 'draft', target, h.files));
  assert.equal(h.calls.length, count); assert.equal(h.creates().length, 0);
  // Changing only the file bytes selects a new slot; the rejected old slot
  // cannot falsely refuse the new frozen selection.
  h.mode('ok');
  const changed = [new File(['new benign bytes'], 'shapes.png', { type: 'image/png' })];
  await engine.select(30, 'draft', target, changed);
  await engine.reserveMedia(30, 'draft', target, changed, 'new draft');
  assert.notEqual((await engine.reconcile(30, 'draft', target)).state, 'media_refused');
});
for (const mode of ['lost', 'upload-forbidden']) test(`${mode} never permits Edit draft to retire an uncertain request`, async () => {
  const h = fixture(); await h.setup(); h.mode(mode); await assert.rejects(h.post());
  const count = h.calls.length;
  await assert.rejects(h.factory().editRefusedMedia(30, 'draft', target, id));
  assert.equal(h.row().id, id); assert.equal(h.calls.length, count);
});
