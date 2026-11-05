import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createComposerStages, composerRecoveryError, composerStageKey } from './composerStages.js';
import { textPostReceipt, TEXT_POST_RECEIPT_VERSION } from './textPostReceipt.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createAuthoredPosts } from '../verses/authoredPosts.js';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';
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
  const hook = sourceFunction('platform/useComposerStages.js', 'useComposerStages', {
    useEffect: fn => { effects.push(fn); },
    useRef: value => cells[index++] ||= { current: value },
    useState: value => { const i = index++; if (!(i in cells)) cells[i] = value; return [cells[i], next => { cells[i] = typeof next === 'function' ? next(cells[i]) : next; }]; },
    nativeSessionBoundary: f.boundary, composerStages: f.stages, composerRecoveryError, axios: f.http, authoredPosts,
  });
  const render = changes => {
    index = 0; effects = [];
    props = { scope: 'draft', target: f.target, files: [], draftSnapshot: 'original', ...props, ...changes };
    return hook(props);
  };
  return { render, authoredPosts, mount: () => { cleanups = effects.map(fn => fn()).filter(fn => typeof fn === 'function'); }, unmount: () => cleanups.forEach(fn => fn()) };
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
