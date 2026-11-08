import { stageFailure } from '../../src/platform/stageTransport.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as module from '../../src/platform/composerStages.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { sourceFunction } from './cpSourceHarness.mjs';
import { readFileSync } from 'node:fs';
const { createComposerStages, composerStageKey, COMPOSER_STAGE_VERSION: contract } = module;
const image = (name = 'shape.png') => new File(['benign '+name], name, { type: 'image/png' });
const target = { kind: 'verse_post', verseType: 'anime', verseId: '5' }, scope = '068';
function fixture() {
  let disk, now = Date.now(), sequence = 1, statusOverride, createMode = 'success', notice;
  const calls = [], slots = new Map(), nativeSessionBoundary = createSessionBoundary(); nativeSessionBoundary.reset(999);
  const store = createRecoveryStore({ now: () => now, storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => true } });
  const axios = { async post(url, body) {
    calls.push({ url, body });
    if (url.endsWith('/create')) {
      const refs = JSON.parse(body.get('meta')).stagedMedia;
      if (createMode === 'published-lost' || createMode === 'published-race') for (const item of refs.items) {
        slots.set(`/verses/aesthetic/posts/uploads/${refs.operationId}/${item.slot}`, { contract, state: 'published', reconciliationRequired: true });
      }
      if (createMode === 'success') return { data: { postId: 777 } };
      if (createMode === 'published-lost' || createMode === 'lost') throw Error('lost');
      throw Object.assign(Error('refused'), { response: { status: createMode === 'published-race' ? 409 : Number(createMode), data: { code: createMode === '503' ? 'attachment_status_required' : 'media_upload_already_used' } } });
    }
    if (url.endsWith('/status')) {
      if (statusOverride) return statusOverride(url, body);
      return { data: slots.get(url.slice(0, -7)) || { contract, state: 'absent' } };
    }
    const result = { contract, state: 'stored', media: { slot: Number(url.split('/').at(-1)), source: JSON.parse(body.get('source')) }, expiresAt: new Date(now + 86400000).toISOString() };
    slots.set(url, result); return { data: result };
  } };
  const factory = () => createComposerStages({ store, boundary: nativeSessionBoundary, http: axios, now: () => now, uuid: () => `00000000-0000-4000-8000-${String(sequence++).padStart(12,'0')}` });
  let composerStages = factory();
  const hook = (files = [], enabled = true, options = {}) => {
    const effects = [];
    const use = sourceFunction('platform/useComposerStages.js', 'useComposerStages', {
      composerStages, nativeSessionBoundary, axios, stageFailure, recoveryStore: store, composerRecoveryError: module.composerRecoveryError || (() => Error('unknown')),
      authoredPosts: { settle: () => null, rememberCanonical() {} },
      versePublishedPosts: { refresh: async () => {} },
      useRef: v => ({ current: v }), useState: v => [v, x => { notice = x; }], useEffect: f => effects.push(f),
    });
    return { api: use({ scope, target, files, enabled, ...options }), effects };
  };
  const stage = async (files, selected = files, legacy = false, draftSnapshot) => {
    await composerStages.select(999, scope, target, files);
    const refs = await composerStages.select(999, scope, target, selected);
    await composerStages.freeze(999, scope, target, refs.operationId, legacy ? undefined : refs.items, draftSnapshot);
    return refs;
  };
  const form = files => { const f = new FormData(); f.set('meta', JSON.stringify({ caption: 'fixture', mediaMeta: files.map(() => ({ alt: 'shape' })), coverIndex: 0 })); files.forEach(file => f.append('media', file)); return f; };
  return { store, slots, calls, hook, stage, form, factory, boundary: nativeSessionBoundary,
    row: () => store.get(999, composerStageKey(scope)), notice: () => notice,
    clock: n => { now += n; }, reload: () => { composerStages = factory(); },
    status: f => { statusOverride = f; }, mode: m => { createMode = m; },
    creates: () => calls.filter(c => c.url.endsWith('/create')), uploads: () => calls.filter(c => c.body instanceof FormData && !c.url.endsWith('/create')),
    reads: () => calls.filter(c => c.url.endsWith('/status')) };
}
const published = () => ({ data: { contract, state: 'published', reconciliationRequired: true } });
const failStatus = status => () => { throw Object.assign(Error('unreadable'), { response: { status, data: { code: 'unavailable' } } }); };

test('published frozen slots without canonical receipt retain the fence across reload; no creates/uploads', async () => {
  const h = fixture(), files = [image(), image('two.png')]; await h.stage(files); h.reload(); h.status(published);
  const before = h.reads().length, uploads = h.uploads().length;
  await assert.rejects(h.hook().api.post('/verses/aesthetic/posts/create', h.form([image('new.png')])));
  assert.ok(h.row().submitted);
  assert.equal(h.reads().length - before, 2); assert.equal(h.creates().length, 0); assert.equal(h.uploads().length, uploads);
});

test('stored frozen slots: one explicit create uses identical refs and never stages another slot', async () => {
  const h = fixture(), files = [image()]; const refs = await h.stage(files, files, true); h.reload();
  const result = await h.hook().api.post('/verses/aesthetic/posts/create', h.form(files));
  assert.equal(result.data.postId, 777); assert.equal(h.creates().length, 1); assert.equal(h.uploads().length, 1);
  const sent = JSON.parse(h.creates()[0].body.get('meta')).stagedMedia;
  assert.equal(sent.operationId, refs.operationId); assert.deepEqual(sent.items.map(({slot,source}) => ({slot,source})), refs.items);
  assert.equal(h.creates()[0].body.get('media'), null); assert.equal(h.row(), null);
});

for (const code of ['400','403','429','409','503','lost']) test(`${code} Create then status-first explicit retry: no automatic create or new slot`, async () => {
  const h = fixture(), files = [image()], api = h.hook().api; h.mode(code);
  await assert.rejects(api.post('/verses/aesthetic/posts/create', h.form(files)));
  assert.equal(h.creates().length, 1); assert.ok(h.reads().length >= 2); assert.equal(h.uploads().length, 1); assert.ok(h.row().submitted);
  const sent = JSON.parse(h.creates()[0].body.get('meta')).stagedMedia;
  const before = h.calls.length; assert.equal(await api.check(), null);
  assert.ok(h.calls.slice(before).every(c => c.url.endsWith('/status')), 'Check again is read-only');
  h.mode('success'); await api.post('/verses/aesthetic/posts/create', h.form(files));
  assert.equal(h.creates().length, 2); assert.equal(h.uploads().length, 1);
  assert.deepEqual(JSON.parse(h.creates()[1].body.get('meta')).stagedMedia, sent);
});

for (const mode of ['published-lost','published-race']) test(`${mode}: catch reconciles committed slots without a second create`, async () => {
  const h = fixture(), files = [image()]; h.mode(mode);
  await assert.rejects(h.hook().api.post('/verses/aesthetic/posts/create', h.form(files)));
  assert.ok(h.row().submitted); assert.equal(h.creates().length, 1); assert.equal(h.uploads().length, 1);
});

for (const name of ['mixed','503','bare410','wrong-contract','reserved','wrong-source']) test(`${name}: every frozen slot read, fence preserved; zero creates/uploads`, async () => {
  const h = fixture(), files = [image(), image('two.png')]; const refs = await h.stage(files);
  h.status((url, body) => {
    if (name === 'mixed') return url.endsWith('/0/status') ? published() : { data: { contract, state: 'absent' } };
    if (name === '503' || name === 'bare410') return failStatus(name === '503' ? 503 : 410)();
    if (name === 'wrong-contract') return { data: { contract: 'other', state: 'published', reconciliationRequired: true } };
    if (name === 'wrong-source') return { data: { contract, state: 'stored', media: { slot: Number(url.split('/').at(-2)), source: { ...body.source, sha256: '0'.repeat(64) } }, expiresAt: new Date(Date.now()+100000).toISOString() } };
    return { data: { contract, state: 'reserved' } };
  });
  const reads = h.reads().length; await assert.rejects(h.hook().api.post('/verses/aesthetic/posts/create', h.form(files)), /Publication is not confirmed/);
  assert.equal(h.reads().length - reads, 2); assert.equal(h.row().id, refs.operationId); assert.ok(h.row().submitted);
  assert.equal(h.creates().length, 0); assert.equal(h.uploads().length, 2);
});

for (const name of ['absent','expired']) test(name + ': Check keeps a dispatched operation fenced across old/new status responses', async () => {
  const h = fixture(), files = [image()], refs = await h.stage(files); const api = h.hook().api;
  h.status(() => { if(name === 'absent') return { data: { contract, state: 'absent' } }; throw Object.assign(Error('expired'), { response: { status: 410, data: { code: 'media_upload_expired' } } }); });
  const before = h.calls.length; assert.equal(await api.check(), null); assert.equal(h.row().id, refs.operationId);
  assert.ok(h.calls.slice(before).every(c => c.url.endsWith('/status'))); assert.equal(h.creates().length, 0);
  await assert.rejects(api.post('/verses/aesthetic/posts/create', h.form(files)));
  assert.equal(h.creates().length, 0); assert.equal(h.uploads().length, 1);
});

test('only slots frozen for Create are read; removed unused stage does not make a false mixed result', async () => {
  const h = fixture(), files = [image(), image('unused.png')]; await h.stage(files, [files[0]]);
  h.status(url => url.endsWith('/0/status') ? published() : { data: { contract, state: 'stored' } });
  const before = h.reads().length; const res = await h.hook().api.check();
  assert.equal(res, null); assert.ok(h.row().submitted); assert.equal(h.reads().length - before, 1);
});

test('stored read followed by different files cannot allocate slots or bypass a late original Create', async () => {
  const h = fixture(), files = [image()]; await h.stage(files);
  await assert.rejects(h.hook().api.post('/verses/aesthetic/posts/create', h.form([image('new.png')])), /Reselect the same files/);
  assert.equal(h.creates().length, 0); assert.equal(h.uploads().length, 1); assert.ok(h.row().submitted);
});

test('reload without local file bytes still exposes read-only Check; no TTL eviction of unresolved submission', async () => {
  const h = fixture(); await h.stage([image()]); h.clock(8*86400000); h.reload(); assert.ok(h.row().submitted);
  h.status(failStatus(503)); const { api, effects } = h.hook([]); effects.forEach(f => f());
  await new Promise(resolve => setImmediate(resolve)); assert.match(h.notice(), /Publication is not confirmed/);
  h.status(published); assert.equal(await api.check(), null); assert.ok(h.row().submitted); assert.equal(h.creates().length, 0);
});

test('text-only create respects the existing fence; disabled edits keep their separate transport', async () => {
  const h = fixture(), files = [image()]; await h.stage(files); h.status(failStatus(503));
  const before = h.reads().length;
  await assert.rejects(h.hook().api.post('/verses/aesthetic/posts/create', h.form([])));
  assert.equal(h.creates().length, 0);
  await h.hook(files, false).api.post('/verses/aesthetic/posts/create', h.form(files));
  assert.ok(h.reads().length > before); assert.equal(h.creates().length, 1); assert.ok(h.row().submitted);
});

for (const path of ['verses/aestheticPhone/AestheticPhoneComposer.jsx','blocks/features/overlays/postCuration.jsx','blocks/features/collection-atlas/AtlasComposer.jsx','blocks/features/discovery-loop/DiscoveryLoopComposer.jsx']) test(`${path}: actual Check again callback refreshes only on confirmed publication`, async () => {
  const source = readFileSync(new URL('../../src/'+path, import.meta.url), 'utf8');
  const matches = [...source.matchAll(/onClick=\{(async \(\) => \{[\s\S]*?)\}\}>Check again/g)];
  assert.equal(matches.length, 1); const callback = matches[0][1]+'}';
  for (const result of [null, { data: { composerRecovered: true } }]) {
    let checks = 0, refreshes = 0;
    const fn = Function('postStages','emitIntent','closeImmediately','onSaved','EDIT_OUTCOME', 'return ('+callback+')')(
      { check: async () => { checks++; return result; } }, () => { refreshes++; }, () => {}, () => { refreshes++; }, { VISIBLE: 'visible' });
    await fn(); assert.equal(checks, 1); assert.equal(refreshes, result ? 1 : 0);
  }
});


test('an account change during the status read cannot acknowledge or consume the old submission', async () => {
  const h = fixture(); await h.stage([image()]);
  h.status(() => { h.boundary.reset(998); return published(); });
  assert.equal(await h.hook().api.check(), null); assert.ok(h.row().submitted);
  assert.equal(h.creates().length, 0);
});


test('a late Check after unmount cannot refresh or consume the former composer', async () => {
  const h = fixture(); await h.stage([image()]);
  const { api, effects } = h.hook([]); const cleanups = effects.map(f => f());
  h.status(published); const checking = api.check(); cleanups.forEach(fn => fn?.());
  assert.equal(await checking, null); assert.ok(h.row().submitted); assert.equal(h.creates().length, 0);
});

for (const state of ['stored', 'published', 'expired', 'unknown']) test(`mount shows the proven ${state} state without a Create`, async () => {
  const h = fixture(); await h.stage([image()]);
  if (state === 'published') h.status(published);
  if (state === 'expired') h.status(() => ({ data: { contract, state: 'absent' } }));
  if (state === 'unknown') h.status(failStatus(503));
  h.hook().effects.forEach(fn => fn()); await new Promise(resolve => setImmediate(resolve));
  const expected = { stored: /same files/, published: /was published/, expired: /not confirmed/, unknown: /not confirmed/ };
  assert.match(h.notice(), expected[state]); assert.equal(h.creates().length, 0);
});

test('confirmed recovery clears the unchanged submission draft, never a different current draft or legacy unknown snapshot', async () => {
  for (const current of ['original', 'changed', undefined]) {
    const h = fixture(); let cleared = 0;
    await h.stage([image()], undefined, false, 'original');
    h.store.put(999, composerStageKey(scope), { ...h.row(), receipt: { data: { postId: 777 } } }, 'action');
    const result = await h.hook([], true, { draftSnapshot: current, onRecovered: () => { cleared++; } }).api.check();
    assert.equal(result.data.composerRecovered, true);
    assert.equal(cleared, current === 'original' ? 1 : 0);
  }
});

test('explicit separate-post choice preserves the uncertain original and allocates new stages only on subsequent Publish', async () => {
  const h = fixture(), files = [image()], old = await h.stage(files); h.status(failStatus(503));
  const api = h.hook().api; await api.check(); const before = h.uploads().length;
  await api.separate();
  assert.equal(h.row(), null); assert.equal(h.creates().length, 0); assert.equal(h.uploads().length, before);
  assert.equal(h.store.entries(999, `${composerStageKey(scope)}:unconfirmed:`)[0].value.id, old.operationId);
  h.status(null); await api.post('/verses/aesthetic/posts/create', h.form(files));
  assert.notEqual(JSON.parse(h.creates()[0].body.get('meta')).stagedMedia.operationId, old.operationId);
  assert.equal(h.uploads().length, before + 1);
});

test('separate choice rechecks publication and rejects stale operation or account, never creates', async () => {
  const h = fixture(), old = await h.stage([image()]);
  const api = h.hook().api; await api.check(); h.status(published);
  assert.equal(await api.separate(), null); assert.ok(h.row().submitted); assert.equal(h.creates().length, 0);
  assert.equal(h.store.entries(999, `${composerStageKey(scope)}:unconfirmed:`).length, 0);
  await assert.rejects(h.factory().separate(999, scope, target, '00000000-0000-4000-8000-999999999999'));
  h.boundary.reset(998);
  await assert.rejects(h.factory().separate(999, scope, target, old.operationId));
});


test('pick-time stage failure is visible; Check performs no upload/Create, then explicit Publish recovers', async () => {
  const h = fixture(), files = [image()]; h.status(failStatus(503));
  const { api, effects } = h.hook(files); effects.forEach(effect => effect());
  for (let i = 0; i < 50 && !h.notice(); i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.match(h.notice(), /file upload is not confirmed/);
  assert.equal(h.uploads().length, 0); assert.equal(h.creates().length, 0);
  h.status(null); await api.check(); assert.equal(h.uploads().length, 0); assert.equal(h.creates().length, 0);
  await api.post('/verses/aesthetic/posts/create', h.form(files));
  assert.equal(h.uploads().length, 1); assert.equal(h.creates().length, 1);
});
