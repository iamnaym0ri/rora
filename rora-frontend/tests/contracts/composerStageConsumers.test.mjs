import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { createComposerStages, COMPOSER_STAGE_VERSION as contract, composerRecoveryError } from '../../src/platform/composerStages.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { boundedStageTask, stageFailure } from '../../src/platform/stageTransport.js';

function fixture() {
  const nativeSessionBoundary = createSessionBoundary(); nativeSessionBoundary.reset(999);
  let disk;
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => true } });
  const calls = [], stages = new Map(); let createFailure = false;
  let uploaded;
  const uploadFinished = new Promise(resolve => { uploaded = resolve; });
  const axios = { post: async (url, body) => {
    calls.push({ url, body });
    if (url.endsWith('/create')) {
      if (createFailure) throw Error('lost response');
      return { data: { postId: 997, review: { status: 'in_review', stage: 'human' } } };
    }
    if (url.endsWith('/status')) return { data: stages.get(url.slice(0, -7)) || { contract, state: 'absent' } };
    const result = { contract, state: 'stored', media: { slot: Number(url.split('/').at(-1)), source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    stages.set(url, result); uploaded(); return { data: result };
  } };
  const composerStages = createComposerStages({ store, boundary: nativeSessionBoundary, http: axios });
  return { nativeSessionBoundary, composerStages, calls, axios, uploadFinished, fail: () => { createFailure = true; } };
}
test('actual post hook starts at pick, then creates with refs only; lost creation retries only on explicit same-slot Publish', async () => {
  const h = fixture(), effects = [], file = new File(['benign'], 'shape.png', { type: 'image/png' });
  const hook = sourceFunction('platform/useComposerStages.js', 'useComposerStages', {
    ...h, composerRecoveryError, useState: value => [value, () => {}], useRef: () => ({ current: null }), useEffect: effect => effects.push(effect),
  });
  const selected = hook({ scope: 'fixture', target: { kind: 'verse_post', verseType: 'anime', verseId: '5' }, files: [file] });
  effects.forEach(effect => effect());
  await Promise.race([h.uploadFinished, new Promise((_, reject) => setTimeout(() => reject(Error('Pick did not start an upload')), 1500))]);
  assert.equal(h.calls.filter(call => call.body instanceof FormData).length, 1, 'upload happened before Publish');
  const form = () => { const body = new FormData(); body.set('meta', JSON.stringify({ caption: 'fixture', mediaMeta: [{ alt: 'shape' }], coverIndex: 0 })); body.append('media', file); return body; };
  h.fail(); await assert.rejects(selected.post('/verses/aesthetic/posts/create', form()));
  const sent = h.calls.find(call => call.url.endsWith('/create'));
  assert.equal(sent.body.get('media'), null);
  assert.equal(JSON.parse(sent.body.get('meta')).stagedMedia.items[0].alt, 'shape');
  const count = h.calls.length;
  await assert.rejects(selected.post('/verses/aesthetic/posts/create', form()));
  assert.equal(h.calls.length, count + 3, 'status, one explicit same-slot create, then status; no upload');
  assert.equal(h.calls.filter(call => call.url.endsWith('/create')).length, 2);
});
test('actual Main create callback journals staged refs and no file before accepting a held author post', async () => {
  const h = fixture(), file = new File(['benign'], 'shape.png', { type: 'image/png' });
  await h.composerStages.select(999, 'main-composer:1', { kind: 'main_post' }, [file]);
  let payload;
  const create = sourceFunction('main/composer/hooks/useContentCreate.js', 'createContent', {
    ...h, safeString: value => String(value ?? '').trim(), setUploading: () => {}, setError: () => {}, setProgress: () => {},
    unusableFileError: error => { throw error; },
    action: { submit: async form => { payload = form; return { data: { id: 997, review: { status: 'in_review', stage: 'human' } } }; } },
  });
  const result = await create({ caption: 'fixture', mediaFiles: [file], postType: 'post', contentWarning: false });
  assert.equal(result.id, 997); assert.equal(payload.get('media'), null);
  assert.equal(payload.get('contentWarning'), 'false'); assert.equal(JSON.parse(payload.get('stagedMedia')).items.length, 1);
  assert.equal(h.calls.filter(call => call.body instanceof FormData).length, 1, 'no upload at Publish');
});
test('image-edit cache reuses identical baked bytes and changes bytes only for another edit', async () => {
  let bakes = 0;
  const bake = sourceFunction('main/composer/lib/mediaBake.js', 'cachedBakeImageFile', {
    boundedStageTask, bakedFiles: new WeakMap(), bakeImageFile: async () => { bakes++; return new File([String(bakes)], 'baked.jpg', { type: 'image/jpeg' }); },
  });
  const raw = new File(['benign'], 'shape.png');
  const first = await bake(raw, { rotation: 0 });
  assert.equal(await bake(raw, { rotation: 0 }), first); assert.equal(bakes, 1);
  assert.notEqual(await bake(raw, { rotation: 90 }), first); assert.equal(bakes, 2);
});

test('Main Publish explicitly requests status-first upload recovery; a refusal never reaches create and preserves honest copy', async () => {
  let selection, submitted = 0, notice;
  const fault = stageFailure(true);
  const create = sourceFunction('main/composer/hooks/useContentCreate.js', 'createContent', {
    composerStages: { select: async (...args) => { selection = args; throw fault; } },
    nativeSessionBoundary: { account: () => 999 }, safeString: value => String(value ?? '').trim(),
    setUploading: () => {}, setError: value => { notice = value; }, setProgress: () => {},
    action: { submit: () => { submitted++; } },
  });
  await assert.rejects(create({ mediaFiles: [new File(['shape'], 'shape.png')] }), fault);
  assert.deepEqual(selection[4], { retry: true });
  assert.equal(submitted, 0); assert.equal(notice, fault.message);
});

test('native image decode that never finishes is bounded, rejects the cache, and permits a fresh local read', async () => {
  let hang = true, reads = 0;
  const bake = sourceFunction('main/composer/lib/mediaBake.js', 'cachedBakeImageFile', {
    boundedStageTask: task => boundedStageTask(task, { timeout: 20 }), bakedFiles: new WeakMap(),
    bakeImageFile: () => { reads++; return hang ? new Promise(() => {}) : Promise.resolve('decoded'); },
  });
  const raw = new File(['shape'], 'shape.png');
  await assert.rejects(bake(raw, {}), error => error.stageRecovery === true);
  hang = false;
  assert.equal(await bake(raw, {}), 'decoded'); assert.equal(reads, 2);
});
