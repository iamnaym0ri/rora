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
    const data = { contract, state: 'stored', media: { slot: Number(path.split('/').at(-1)), source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    slots.set(path, data); return { data };
  } };
  const stages = createComposerStages({ store, boundary, http, uuid: () => id });
  const files = [new File(['generated shapes'], 'shapes.png', { type: 'image/png' })];
  const meta = { verseId: 77, verseType: 'aesthetics', caption: '[fixture] shapes', location: '', mood: '', primaryAesthetic: 'art', vibeTags: [], hashtags: [], visibility: 'public', contentWarning: '', allowComments: true, showLikes: true, allowRemix: true, style: { layout: 'carousel', grain: 20 }, coverIndex: 0, mediaMeta: [{ alt: 'shapes' }] };
  const form = new FormData(); form.append('meta', JSON.stringify(meta)); form.append('media', files[0]);
  const setup = async () => { const reservation = await stages.reserveMedia(30, 'draft', target, files, 'draft bytes'); stages.subscribeProgress(30, 'draft', e => progress.push(e)); return reservation; };
  const post = () => stages.postMedia(30, 'draft', target, id, files, form, '/verses/aesthetic/posts/create', {}, 'draft bytes');
  return { setup, post, stages, boundary, calls, progress, files, meta, form, store,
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
