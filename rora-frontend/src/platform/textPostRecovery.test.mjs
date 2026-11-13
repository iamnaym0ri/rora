import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createComposerStages, composerRecoveryError, composerStageKey } from './composerStages.js';
import { textPostReceipt, TEXT_POST_RECEIPT_VERSION } from './textPostReceipt.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createPostingJobs } from './postingJobs.js';
import { createAuthoredPosts } from '../verses/authoredPosts.js';
import { unusableFileError } from './mediaRefusal.js';
import { postMediaView } from '../main/contracts/postAdmission.js';
import { normalizeAtlasEntry } from '../blocks/features/collection-atlas/collectionAtlasEntry.js';
import { normalizeSignal } from '../blocks/features/discovery-loop/discoveryLoopPost.js';
import { EDIT_OUTCOME } from '../main/contracts/editOutcome.js';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';
import { cleanPostMeta } from '../verses/aestheticPhone/aestheticPostMeta.js';
const samples = JSON.parse(readFileSync(new URL('../../../backend-logic/tests/fixtures/textPostReceipt225.json', import.meta.url)));
const uuid = samples.committed.body.operation.id;
function fixture(options = {}) {
  let disk, durable = true, response = () => { throw Error('lost response'); }, status = () => packet('unknown');
  const boundary = createSessionBoundary(); boundary.reset(7);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable } });
  const calls = [], reads = [], target = { kind: 'verse_post', verseId: 1, verseType: 'aesthetics' };
  const http = {
    post: async (url, form, config) => { calls.push({ url, form, config }); return response(); },
    get: async (url, config) => { reads.push({ url, config }); const result = await status(); if (result.status >= 400) throw Object.assign(Error('status'), { response: result }); return result; },
  };
  const factory = () => createComposerStages({ store, boundary, http, uuid: () => uuid, ...options });
  const stages = factory();
  const form = text => { const value = new FormData(); value.append('meta', JSON.stringify({ caption: text, verseId: 1, verseType: 'aesthetics' })); return value; };
  const post = (text = 'original', engine = stages) => engine.postText(7, 'draft', target, '/verses/aesthetic/posts/create', form(text), {}, 'original');
  const read = (engine = stages) => engine.reconcile(7, 'draft', target);
  const row = () => store.get(7, composerStageKey('draft'));
  return { stages, factory, store, boundary, calls, reads, http, target, form, post, read, row,
    durable: value => { durable = value; }, respond: fn => { response = fn; }, status: fn => { status = fn; } };
}
function packet(name) {
  const sample = structuredClone(samples[name]);
  if (sample.body.operation) sample.body.operation.id = uuid;
  return { status: sample.status, data: sample.body };
}
function hookFixture(f) {
  let index = 0, props, cleanups = [], effects = [];
  const cells = [], authoredPosts = createAuthoredPosts({ boundary: f.boundary });
  const versePostingJobs = createPostingJobs({ boundary: f.boundary });
  const hook = sourceFunction('platform/useComposerStages.js', 'useComposerStages', {
    useEffect: fn => { effects.push(fn); },
    useRef: value => cells[index++] ||= { current: value },
    useState: value => { const i = index++; if (!(i in cells)) cells[i] = value; return [cells[i], next => { cells[i] = typeof next === 'function' ? next(cells[i]) : next; }]; },
    nativeSessionBoundary: f.boundary, composerStages: f.stages, composerRecoveryError, axios: f.http, authoredPosts, unusableFileError, recoveryStore: f.store, versePostingJobs,
  });
  const render = changes => {
    index = 0; effects = [];
    props = { scope: 'draft', target: f.target, files: [], draftSnapshot: 'original', ...props, ...changes };
    return hook(props);
  };
  return { render, authoredPosts, versePostingJobs, mount: () => { cleanups = effects.map(fn => fn()).filter(fn => typeof fn === 'function'); }, unmount: () => cleanups.forEach(fn => fn()) };
}

test('contract version and each actual server response fixture classify safely', () => {
  assert.equal(TEXT_POST_RECEIPT_VERSION, samples.version);
  const expected = { committed: 'published', committed_unavailable: 'published', refused: 'text_refused', expired: 'text_expired' };
  for (const name of Object.keys(samples).filter(key => samples[key]?.status)) {
    const result = textPostReceipt(packet(name), { id: uuid, target: { kind: 'verse_post', verseType: 'aesthetics', verseId: 1 } }, 7);
    assert.equal(result.state, expected[name] || 'unknown', name);
  }
});

test('actual hook: lost response recovers same canonical post with one POST and one GET', async () => {
  const f = fixture(); f.status(() => packet('committed'));
  let cleared = 0; const h = hookFixture(f);
  const response = await h.render({ onRecovered: () => { cleared++; } }).post('/verses/aesthetic/posts/create', f.form('original'), {});
  assert.equal(response.data.postId, '1'); assert.equal(response.data.composerRecovered, true);
  assert.equal(f.calls.length, 1); assert.equal(f.reads.length, 1); assert.equal(f.row(), null); assert.equal(cleared, 1);
  assert.equal(f.calls[0].config.headers['Idempotency-Key'], uuid);
  assert.equal(f.reads[0].url, `/verses/aesthetic/posts/operations/${uuid}`);
  assert.deepEqual(f.reads[0].config.params, { verseType: 'aesthetics', verseId: 1 });
  const own = h.authoredPosts.read({ account: 7, verseId: 1, persona: 10 });
  assert.equal(own.length, 1); assert.equal(own[0].caption, '[sweep-test] harmless text');
});

test('acknowledged Create validates receipt, retires matching draft without an extra lookup', async () => {
  const f = fixture(); f.respond(() => packet('committed')); let cleared = 0;
  const result = await hookFixture(f).render({ onRecovered: () => { cleared++; } }).post('/verses/aesthetic/posts/create', f.form('original'), {});
  assert.equal(result.data.postId, '1'); assert.equal(f.row(), null); assert.equal(f.reads.length, 0); assert.equal(cleared, 1);
});

test('unknown, repeated submit and remount keep one identity/body; Check becomes committed', async () => {
  const f = fixture(); const h = hookFixture(f); let api = h.render();
  await assert.rejects(api.post('/verses/aesthetic/posts/create', f.form('original'), {}));
  await assert.rejects(f.post('different', f.factory()));
  assert.equal(f.calls.length, 1); assert.equal(f.row().id, uuid); assert.match(f.row().fields[0][1], /original/);
  assert.equal(h.render().canSeparate, false);
  await assert.rejects(f.stages.separate(7, 'draft', f.target, uuid));
  f.status(() => packet('committed')); api = hookFixture(f).render();
  const result = await api.check(); assert.equal(result.data.postId, '1'); assert.equal(f.calls.length, 1); assert.equal(f.row(), null);
});

test('checking publication preserves a newer draft and delivers only the original server post', async () => {
  const f = fixture(); await assert.rejects(f.post()); let cleared = 0;
  f.status(() => packet('committed')); const h = hookFixture(f);
  const result = await h.render({ draftSnapshot: 'newer', onRecovered: () => { cleared++; } }).check();
  assert.equal(result.data.post.text_content, '[sweep-test] harmless text'); assert.equal(cleared, 0); assert.equal(f.row(), null);
});

test('committed-unavailable retires original only, exposes ID and never fabricates a post', async () => {
  const f = fixture(); await assert.rejects(f.post()); f.status(() => packet('committed_unavailable'));
  const h = hookFixture(f), result = await h.render().check();
  assert.equal(result.data.postId, '1'); assert.equal(result.data.post, undefined); assert.equal(f.row(), null);
  assert.deepEqual(h.authoredPosts.read({ account: 7, verseId: 1, persona: 10 }), []);
});

for (const name of ['unknown', 'denied', 'conflict', 'unavailable', 'malformed', 'expired', 'refused']) {
  test(`${name}: status cannot authorize another Create or erase the frozen payload`, async () => {
    const f = fixture(); await assert.rejects(f.post()); f.status(() => packet(name));
    for (let i = 0; i < 2; i++) { await f.read(); await assert.rejects(f.post('replacement', f.factory())); }
    assert.equal(f.calls.length, 1); assert.equal(f.row().id, uuid); assert.match(f.row().fields[0][1], /original/);
  });
}

test('only explicit Edit draft after current typed refusal releases its action, not its draft', async () => {
  const f = fixture(); await assert.rejects(f.post()); f.status(() => packet('refused')); let cleared = 0;
  const h = hookFixture(f); await h.render({ onRecovered: () => { cleared++; } }).check();
  const api = h.render(); assert.equal(api.textRefused, true); assert.equal(api.canSeparate, false);
  await api.editRefusedText(); assert.equal(f.row(), null); assert.equal(cleared, 0); assert.equal(f.calls.length, 1);
});

test('malformed/cross-account/persona/target/post receipts never expose content', async () => {
  const f = fixture(); await assert.rejects(f.post());
  const changes = [
    d => { d.operation.version = 'future'; }, d => { d.operation.id = 3; },
    d => { d.operation.id = 'cc741226-98ab-401a-90ae-17aab93a1590'; },
    d => { d.operation.target.verseId = 2; }, d => { d.operation.target.verseType = 'other'; },
    d => { d.operation.personaId = '0'; }, d => { d.operation.canReplay = true; },
    d => { d.post.user_id = 8; }, d => { d.post.verse_subaccount_id = 11; },
    d => { d.postId = '2'; }, d => { d.post.verse_id = '2'; },
    d => { delete d.operation; }, d => { delete d.post; },
  ];
  for (const change of changes) {
    const response = packet('committed'); change(response.data); f.status(() => response);
    assert.equal((await f.read()).state, 'unknown'); assert.equal(f.row().receipt, undefined);
  }
  assert.equal(f.calls.length, 1);
});

test('canonical alias and predefined null target are matched without widening numeric targets', () => {
  const response = packet('committed'); const row = { id: uuid, target: { kind: 'verse_post', verseType: ' Aesthetic ', verseId: '1' } };
  assert.equal(textPostReceipt(response, row, 7).state, 'published');
  response.data.operation.target.verseId = null; response.data.post.verse_id = null; row.target.verseId = null;
  assert.equal(textPostReceipt(response, row, 7).state, 'published');
  row.target.verseId = 1; assert.equal(textPostReceipt(response, row, 7).state, 'unknown');
});

test('coalesced status reads are bounded even when transport ignores abort; late result cannot save', async () => {
  const f = fixture({ textTimeout: 20 }); await assert.rejects(f.post()); let finish;
  f.status(() => new Promise(resolve => { finish = resolve; }));
  const results = await Promise.all([f.read(), f.read()]);
  assert.deepEqual(results.map(r => r.state), ['unknown', 'unknown']); assert.equal(f.reads.length, 1);
  assert.equal(f.reads[0].config.signal.aborted, true);
  finish(packet('committed')); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.row().receipt, undefined); assert.equal(f.calls.length, 1);
});

test('first POST timeout keeps frozen request; later status-only recovery never repeats POST', async () => {
  const f = fixture({ textTimeout: 20 }); let finish;
  f.respond(() => new Promise(resolve => { finish = resolve; })); await assert.rejects(f.post());
  assert.equal(f.row().id, uuid); assert.equal(f.calls[0].config.signal.aborted, true);
  finish(packet('committed')); f.status(() => packet('committed'));
  assert.equal((await f.read()).state, 'published'); assert.equal(f.calls.length, 1);
});

test('account departure or replacement record rejects a delayed status before persistence', async () => {
  for (const mode of ['account', 'record']) {
    const f = fixture(); await assert.rejects(f.post()); let finish;
    f.status(() => new Promise(resolve => { finish = resolve; })); const pending = f.read();
    while (!finish) await new Promise(resolve => setImmediate(resolve));
    if (mode === 'account') f.boundary.reset(8);
    else f.store.put(7, composerStageKey('draft'), { ...f.row(), id: 'cc741226-98ab-401a-90ae-17aab93a1590' }, 'action');
    finish(packet('committed')); await assert.rejects(pending);
    assert.equal(f.row().receipt, undefined); assert.equal(f.store.get(8, composerStageKey('draft')), null);
  }
});

test('storage failure prevents dispatch and retirement failure preserves original draft', async () => {
  const f = fixture(); f.durable(false); await assert.rejects(f.post()); assert.equal(f.calls.length, 0);
  const g = fixture(); await assert.rejects(g.post()); g.status(() => packet('committed'));
  const original = g.store.removeAndFlush; g.store.removeAndFlush = async () => false; let cleared = 0;
  const h = hookFixture(g); assert.equal(await h.render({ onRecovered: () => { cleared++; } }).check(), null);
  assert.equal(cleared, 0); assert.equal(g.row().id, uuid); g.store.removeAndFlush = original;
});

test('legacy unknown stays unknown: absence under the new contract cannot attest an old create', async () => {
  const f = fixture(); await assert.rejects(f.post()); const old = f.row(); delete old.textReceiptVersion;
  f.store.put(7, composerStageKey('draft'), old, 'action');
  assert.equal((await f.factory().reconcile(7, 'draft', f.target)).state, 'unknown');
  await assert.rejects(f.post('changed')); assert.equal(f.calls.length, 1);
});

const ownScope = { account: 7, verseId: 1, persona: 10 };
const legacySuccess = () => ({ status: 200, data: { ok: true, postId: 901,
  post: { id: 901, user_id: 7, verse_subaccount_id: 10, verse_id: 1, verse_type: 'aesthetics', caption: 'original', media: [] } } });
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const shape of ['typed', 'legacy']) test(`${shape} Create: frozen author row precedes deferred response; navigation once; quiet canonical replacement after unmount`, async () => {
  const f = fixture(); let finish; f.respond(() => new Promise(resolve => { finish = resolve; }));
  const h = hookFixture(f); let navigations = 0, frozen;
  const api = h.render(); h.mount();
  const pending = api.post('/verses/aesthetic/posts/create', f.form('original'), {}, {
    persona: 10, onPosted: ({ postId, operationId }) => {
      frozen = f.row(); assert.equal(frozen.submitted, true); assert.equal(frozen.id, operationId);
      assert.equal(f.calls.length, 0, 'presentation before Create transport');
      assert.equal(h.authoredPosts.read(ownScope)[0].id, postId);
      navigations++; h.unmount();
    },
  });
  while (!finish) await tick();
  assert.equal(navigations, 1); assert.equal(h.authoredPosts.read(ownScope)[0].caption, 'original');
  assert.equal(postMediaView(h.authoredPosts.read(ownScope)[0]).removed, false);
  finish(shape === 'typed' ? packet('committed') : legacySuccess());
  await pending;
  const posts = h.authoredPosts.read(ownScope);
  assert.equal(posts.length, 1); assert.equal(String(posts[0].id), shape === 'typed' ? '1' : '901');
  assert.equal(navigations, 1); assert.equal(f.calls.length, 1); assert.equal(f.reads.length, 0); assert.equal(f.row(), null);
});

test('legacy success is authoritative only on Create, never on untyped GET or a mismatched typed operation', async () => {
  const f = fixture(); f.respond(legacySuccess);
  const res = await hookFixture(f).render().post('/verses/aesthetic/posts/create', f.form('original'), {});
  assert.equal(res.data.postId, 901); assert.equal(f.reads.length, 0); assert.equal(f.row(), null);
  const row = { id: uuid, target: f.target, personaId: 10 };
  assert.equal(textPostReceipt(legacySuccess(), row, 7).state, 'unknown');
  for (const modify of [d => { d.operation = {}; }, d => { d.postId = 902; }, d => { d.post.user_id = 8; },
    d => { d.post.verse_id = 2; }, d => { d.post.verse_type = 'other'; }, d => { d.post.verse_subaccount_id = 11; },
    d => { delete d.post; }, d => { d.ok = false; }]) {
    const value = legacySuccess(); modify(value.data);
    assert.equal(textPostReceipt(value, row, 7, { creation: true }).state, 'unknown');
  }
});

test('missing status route is unsupported; unknown remains quiet and fenced across submit/remount', async () => {
  const f = fixture(); f.status(() => ({ status: 404, data: { error: 'not found' } }));
  const h = hookFixture(f); let navigations = 0;
  await h.render().post('/verses/aesthetic/posts/create', f.form('original'), {}, { persona: 10, onPosted: () => { navigations++; } });
  assert.equal((await f.read()).state, 'unsupported');
  assert.equal(h.render().recovery, null); assert.equal(h.authoredPosts.read(ownScope).length, 1);
  await assert.rejects(f.post('different', f.factory()));
  assert.equal(f.calls.length, 1); assert.equal(navigations, 1); assert.equal(f.row().id, uuid);
  assert.match(f.row().fields[0][1], /original/);
  await assert.rejects(f.stages.separate(7, 'draft', f.target, uuid));
});

for (const shape of ['typed', 'legacy']) test(`${shape} definite refusal replaces optimistic row with generic removal after navigation`, async () => {
  const f = fixture(); let finish; f.respond(() => new Promise((_, reject) => { finish = reject; }));
  f.status(() => shape === 'typed' ? packet('refused') : { status: 404, data: {} });
  const h = hookFixture(f); const api = h.render(); h.mount();
  const pending = api.post('/verses/aesthetic/posts/create', f.form('original'), {}, { persona: 10, onPosted: () => h.unmount() });
  while (!finish) await tick();
  finish(Object.assign(Error('refused'), { response: shape === 'typed' ? packet('refused') : { status: 422, data: { ok: false, code: 'content_refused' } } }));
  await pending;
  const row = h.authoredPosts.read(ownScope)[0];
  assert.equal(postMediaView(row).removed, true); assert.deepEqual(row.media, []); assert.equal(row.caption, '');
  assert.equal(f.calls.length, 1); assert.equal(f.row().id, uuid);
});

test('optimistic callbacks cannot expose a departing account or publish before durable freeze', async () => {
  const f = fixture(); f.durable(false); const h = hookFixture(f); let posts = 0;
  await assert.rejects(h.render().post('/verses/aesthetic/posts/create', f.form('original'), {}, { persona: 10, onPosted: () => { posts++; } }));
  assert.equal(posts, 0); assert.equal(f.calls.length, 0); assert.deepEqual(h.authoredPosts.read(ownScope), []);
  const g = fixture(); let finish; g.respond(() => new Promise(resolve => { finish = resolve; }));
  const hh = hookFixture(g); const pending = hh.render().post('/verses/aesthetic/posts/create', g.form('original'), {}, { persona: 10, onPosted: () => {} });
  while (!finish) await tick(); g.boundary.reset(8); finish(legacySuccess()); await pending;
  assert.deepEqual(hh.authoredPosts.read({ ...ownScope, account: 8 }), []);
  g.boundary.reset(7); assert.deepEqual(hh.authoredPosts.read(ownScope), []);
});

test('durably acknowledged legacy receipt survives interrupted local retirement without GET or another POST', async () => {
  const f = fixture(); f.respond(legacySuccess); const response = await f.post();
  assert.equal(response.data.postId, 901); assert.equal((await f.read(f.factory())).state, 'published');
  assert.equal((await f.post('other', f.factory())).data.postId, 901);
  assert.equal(f.calls.length, 1); assert.equal(f.reads.length, 0);
});


test('actual Aesthetic submit callback presents and navigates before deferred HTTP, through actual recovery hook/engine', async () => {
  const f = fixture(); let finish; f.respond(() => new Promise(resolve => { finish = resolve; }));
  const h = hookFixture(f); const api = h.render(); h.mount();
  const state = {}, intents = [], capture = key => value => { state[key] = value; };
  const submit = sourceFunction('verses/aestheticPhone/AestheticPhoneComposer.jsx', 'submit', {
    canPost: true, nativeSessionBoundary: f.boundary, scopeRef: { current: 'draft' }, draftScope: 'draft',
    setUploading: capture('uploading'), setUploadError: capture('error'), setRefusedFingerprint: capture('refused'),
    media: [], verseId: 1, verseType: 'aesthetics', caption: 'original', runtime: { userId: 7, subaccountId: 10 }, userSubAccount: { id: 10 },
    primaryAesthetic: null, vibeTags: [], derivedHashtags: [], visibility: 'private', contentWarning: false, mode: 'create', postId: null,
    CREATE_ENDPOINT: '/verses/aesthetic/posts/create', UPDATE_ENDPOINT: '/verses/aesthetic/posts/update', postStages: api,
    discardSavedDraft: () => { state.discarded = true; }, emitIntent: intent => { intents.push(intent); h.unmount(); }, unusableFileError, cleanPostMeta,
  });
  // A submit that throws before its POST must fail the test, never leave this wait spinning.
  let failed; const pending = submit(); pending.catch(error => { failed = error; });
  while (!finish) { if (failed) throw failed; await tick(); }
  assert.equal(state.uploading, false); assert.equal(intents.length, 1); assert.equal(intents[0].type, 'POST_CREATED');
  assert.equal(intents[0].payload.postId, `local:${f.row().id}`);
  assert.equal(h.authoredPosts.read(ownScope)[0].id, intents[0].payload.postId);
  finish(legacySuccess()); await pending;
  assert.equal(h.authoredPosts.read(ownScope)[0].id, 901); assert.equal(intents.length, 1); assert.equal(f.calls.length, 1);
});

for (const outcome of ['success', 'unknown', 'refused']) test(`media ${outcome}: author presentation before create acknowledgement, durable stage identity and no extra POST`, async () => {
  const f = fixture(), contract = 'composer-stage-2026-11-01.2'; let finish, writes = 0, stored;
  const file = new File(['generated benign shape fixture'], 'shape.png', { type: 'image/png' });
  f.http.post = async (path, form) => {
    if (path.endsWith('/create')) { writes++; return new Promise((resolve, reject) => { finish = { resolve, reject }; }); }
    if (path.endsWith('/status')) return { data: stored || { contract, state: 'absent' } };
    stored = { contract, state: 'stored', media: { slot: 0, source: JSON.parse(form.get('source')) }, expiresAt: new Date(Date.now()+86400000).toISOString() };
    return { data: stored };
  };
  f.stages = createComposerStages({ store: f.store, boundary: f.boundary, http: f.http, uuid: () => uuid });
  await f.stages.select(7, 'draft', f.target, [file]);
  const h = hookFixture(f), api = h.render({ files: [file] }); h.mount();
  const form = f.form('original'); form.append('media', file); let navigations = 0;
  const pending = api.post('/verses/aesthetic/posts/create', form, {}, { persona: 10, media: [{ file, kind: 'image' }], onPosted: () => {
    assert.equal(writes, 0); assert.equal(f.row().posting, true); navigations++; h.unmount();
  } });
  while (!finish) await tick();
  assert.equal(navigations, 1); assert.equal(h.authoredPosts.read(ownScope)[0].id, `local:${uuid}`);
  if (outcome === 'success') finish.resolve(legacySuccess());
  else finish.reject(outcome === 'refused' ? Object.assign(Error('refused'), { response: { status: 422, data: { code: 'content_refused' } } }) : Error('lost'));
  await pending;
  const post = h.authoredPosts.read(ownScope)[0]; assert.equal(writes, 1); assert.equal(navigations, 1);
  assert.equal(postMediaView(post).removed, outcome === 'refused');
  assert.equal(h.versePostingJobs.snapshot().length, outcome === 'success' ? 0 : 1);
  if (outcome !== 'success') assert.equal(h.versePostingJobs.snapshot()[0].state, 'error');
  if (outcome === 'success') { assert.equal(post.id, 901); assert.equal(f.row(), null); }
  if (outcome === 'unknown') { assert.equal(f.row().submitted, true); assert.match(post.media[0].url, /^blob:/); }
});

for (const outcome of ['success', 'refused', 'unknown']) test(`in-flight pick-time upload ${outcome}: submit presents before upload finishes and preserves one frozen identity`, async () => {
  const f = fixture(), contract = 'composer-stage-2026-11-01.2';
  const file = new File(['benign generated rectangle'], 'rectangle.png', { type: 'image/png' });
  let finishUpload, stored, uploads = 0, creates = 0;
  f.http.post = async (path, form) => {
    if (path.endsWith('/create')) { creates++; return legacySuccess(); }
    if (path.endsWith('/status')) return { data: stored || { contract, state: 'absent' } };
    uploads++;
    return new Promise((resolve, reject) => { finishUpload = () => {
      if (outcome !== 'success') { reject(outcome === 'refused' ? Object.assign(Error('refused'), {
        response: { status: 400, data: { code: 'file_too_large_to_check' } },
      }) : Error('unknown')); return; }
      stored = { contract, state: 'stored', media: { slot: 0, source: JSON.parse(form.get('source')) }, expiresAt: new Date(Date.now()+86400000).toISOString() };
      resolve({ data: stored });
    }; });
  };
  f.stages = createComposerStages({ store: f.store, boundary: f.boundary, http: f.http, uuid: () => uuid });
  const pick = f.stages.select(7, 'draft', f.target, [file]).catch(() => {});
  while (!finishUpload) await tick();
  const h = hookFixture(f), api = h.render({ files: [file] });
  const form = f.form('original'); form.append('media', file); let navigations = 0;
  const pending = api.post('/verses/aesthetic/posts/create', form, {}, { persona: 10, media: [{ file, kind: 'image' }], onPosted: () => { navigations++; } });
  while (!navigations) await tick();
  assert.equal(creates, 0); assert.equal(uploads, 1); assert.equal(f.row().posting, true);
  assert.equal(f.row().submittedItems.length, 1); assert.equal(h.authoredPosts.read(ownScope)[0].id, `local:${uuid}`);
  assert.equal((await f.stages.reconcile(7, 'draft', f.target)).receiptUnavailable, true);
  await assert.rejects(f.factory().reserveMedia(7, 'draft', f.target, [file], 'other'));
  finishUpload(); await pick; await pending;
  assert.equal(uploads, 1); assert.equal(creates, outcome === 'success' ? 1 : 0); assert.equal(navigations, 1);
  if (outcome === 'success') assert.equal(f.row(), null);
  else { assert.equal(f.row().posting, true); assert.equal(f.row().id, uuid); }
  assert.equal(postMediaView(h.authoredPosts.read(ownScope)[0]).removed, outcome === 'refused');
});

for (const [path, view] of [['collectionAtlasBlock.jsx', 'atlas'], ['discoveryLoopBlock.jsx', 'loop']]) {
  test(`${path}: actual optimistic completion selects the feed without awaiting a network read`, async () => {
    const state = {}; let reads = 0;
    const saved = sourceFunction(`blocks/features/${path}`, 'onComposerSaved', {
      setComposeSeed: value => { state.seed = value; }, setView: value => { state.view = value; },
      setRegion: value => { state.region = value; }, setSub: value => { state.sub = value; },
      setLane: value => { state.lane = value; }, setTag: value => { state.tag = value; },
      fetchEntries: () => { reads++; return new Promise(() => {}); }, fetchSignals: () => { reads++; return new Promise(() => {}); },
    });
    await saved({ postId: `local:${uuid}`, optimistic: true });
    assert.equal(state.seed, null); assert.equal(state.view, view); assert.equal(reads, 0);
  });
}

for (const surface of ['desktop', 'atlas', 'loop']) test(`${surface}: actual submit callback uses the frozen author row and exits before Create resolves`, async () => {
  const f = fixture(); let finish; f.respond(() => new Promise(resolve => { finish = resolve; }));
  const h = hookFixture(f), api = h.render(); h.mount();
  const events = [], state = {}, capture = key => value => { state[key] = value; };
  const common = {
    nativeSessionBoundary: f.boundary, postStages: api, verseId: 1, verseType: 'aesthetics',
    persona: 10, author: { displayName: 'Fixture' }, setError: capture('error'),
    recoveryOwner: () => () => true, setBusy: capture('busy'),
    title: 'Title', caption: 'original', note: 'Note', sourceUrl: '', sourceLabel: '', sourceType: 'original', credit: '',
    file: null, isEdit: false, hasMediaOnEdit: false, tagsText: '', interestText: '', moodText: '', promptLabel: '', dropLabel: '',
    sectionLabel: '', capturedAt: '', sortIndex: '', resourceIds: [], canFeature: false, featured: false, pinned: false, seedEntry: null,
    visibility: 'private', toList: () => [], LIMITS: new Proxy({}, { get: () => 1000 }), EDIT_OUTCOME,
    CREATE_ENDPOINT: '/verses/aesthetic/posts/create', UPDATE_ENDPOINT: '/update',
    onSaved: payload => { events.push(payload); h.unmount(); },
  };
  const path = surface === 'desktop' ? 'blocks/features/overlays/postCuration.jsx'
    : surface === 'atlas' ? 'blocks/features/collection-atlas/AtlasComposer.jsx' : 'blocks/features/discovery-loop/DiscoveryLoopComposer.jsx';
  const submit = sourceFunction(path, 'submit', { ...common,
    canPost: true, loading: false, submittingRef: { current: false },
    scopeRef: { current: 'draft' }, refusalScope: 'draft', setLoading: capture('busy'),
    runtime: { userId: 7, subaccountId: 10 }, userSubAccount: { id: 10 },
    draftKey: 'desktop-fixture',
    draft: { mode: 'create', caption: 'original', media: [] }, normalizedAspectRatio: 'auto',
    behavior: { createEndpoint: '/verses/aesthetic/posts/create' },
    emitIntent: payload => events.push(payload), closeImmediately: () => { state.closed = true; h.unmount(); },
  });
  const pending = submit(); while (!finish) await tick();
  assert.equal(events.length, 1); assert.equal(state.busy, false);
  const post = h.authoredPosts.read(ownScope)[0]; assert.equal(post.id, `local:${f.row().id}`);
  if (surface === 'desktop') { assert.equal(state.closed, true); assert.equal(events[0].type, 'POST_CREATED'); }
  else {
    assert.equal(events[0].optimistic, true);
    const projected = surface === 'atlas' ? normalizeAtlasEntry(post) : normalizeSignal(post);
    assert.equal(projected.id, post.id); assert.equal(projected.title, 'Title'); assert.equal(postMediaView(projected.rawPost).removed, false);
  }
  finish(legacySuccess()); await pending;
  assert.equal(events.length, 1); assert.equal(f.calls.length, 1); assert.equal(f.reads.length, 0);
});

for (const changed of [false, true]) test(`quiet success after navigation retires only the original durable draft; newer edits=${changed}`, async () => {
  const f = fixture(), original = { caption: 'original' }; let finish;
  f.store.put(7, 'draft:draft', original); f.store.put(7, 'draft:other', { caption: 'keep' });
  f.respond(() => new Promise(resolve => { finish = resolve; }));
  const h = hookFixture(f), api = h.render({ draftSnapshot: JSON.stringify(original) }); h.mount();
  const pending = api.post('/verses/aesthetic/posts/create', f.form('original'), {}, { persona: 10, onPosted: () => h.unmount() });
  while (!finish) await tick();
  if (changed) f.store.put(7, 'draft:draft', { caption: 'newer' });
  finish(legacySuccess()); await pending;
  assert.deepEqual(f.store.get(7, 'draft:draft'), changed ? { caption: 'newer' } : null);
  assert.deepEqual(f.store.get(7, 'draft:other'), { caption: 'keep' });
  assert.equal(f.calls.length, 1);
});
