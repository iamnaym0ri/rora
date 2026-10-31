import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { createSessionBoundary } from './sessionBoundary.js';

let sequence = 0;
async function adapter({ native = true, platform = 'android', available = true, read } = {}) {
  const boundary = createSessionBoundary(); boundary.reset('fixture-account');
  const calls = { reads: 0, posts: [], refresh: 0 };
  const signal = { platform, source: platform === 'android' ? 'google_play_age_signals' : 'apple_declared_age_range',
    status: 'shared', lowerBound: 16, upperBound: 17, observedAt: '2026-10-29T12:00:00Z' };
  const fixture = { boundary, native, platform, available,
    async read() { calls.reads++; return read ? read() : { signal }; },
    async post(path, body, options) { calls.posts.push({ path, body, options }); return { data: {} }; },
  };
  globalThis.__ageAdapterFixture = fixture;
  const stubs = {
    '@capacitor/core': `const f=globalThis.__ageAdapterFixture; export const Capacitor={getPlatform:()=>f.platform,isPluginAvailable:()=>f.available}; export const registerPlugin=name=>{if(name!=='RoraAgeSignals')throw Error('plugin mismatch');return {read:f.read};};`,
    '../axios.jsx': `export default {post:globalThis.__ageAdapterFixture.post};`,
    './native.js': `export const isNativeTrial=()=>globalThis.__ageAdapterFixture.native;`,
    './sessionBoundary.js': `export const nativeSessionBoundary=globalThis.__ageAdapterFixture.boundary;`,
  };
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./storeAgeSignals.js', import.meta.url))], bundle: true,
    platform: 'node', format: 'esm', write: false, plugins: [{ name: 'native-fixture', setup(build) {
      build.onResolve({ filter: /.*/ }, args => stubs[args.path] ? { path: args.path, namespace: 'native-fixture' } : undefined);
      build.onLoad({ filter: /.*/, namespace: 'native-fixture' }, args => ({ contents: stubs[args.path], loader: 'js' }));
    } }],
  });
  const api = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}#${sequence++}`);
  return { api, boundary, calls, signal, refresh: async () => { calls.refresh++; } };
}

test('actual native adapter includes signup ageSignal and posts the bare launch contract', async () => {
  const h = await adapter();
  assert.deepEqual(await h.api.signupAgeSignal(), { ageSignal: h.signal });
  assert.equal(await h.api.syncStoreAgeSignal(h.refresh), 'reported');
  assert.deepEqual(h.calls.posts[0].body, h.signal);
  assert.equal(h.calls.posts[0].path, '/rora/main/account/age-signal');
  assert.equal(h.calls.posts[0].options.timeout, 10000);
  assert.equal(h.calls.refresh, 1);
  await h.api.syncStoreAgeSignal(h.refresh); assert.equal(h.calls.posts.length, 1);
});
test('web adapter never opens native or adds a store signal', async () => {
  const h = await adapter({ native: false, platform: 'web' });
  assert.deepEqual(await h.api.signupAgeSignal(), {});
  assert.equal(await h.api.syncStoreAgeSignal(h.refresh), 'unsupported');
  assert.equal(h.calls.reads, 0); assert.equal(h.calls.posts.length, 0);
});
test('missing iOS bridge is unavailable, never a fabricated shared result', async () => {
  const h = await adapter({ platform: 'ios', available: false });
  const { ageSignal } = await h.api.signupAgeSignal();
  assert.equal(ageSignal.status, 'unavailable'); assert.equal(ageSignal.source, 'apple_declared_age_range');
  assert.equal('lowerBound' in ageSignal, false); assert.equal(h.calls.reads, 0);
});
test('native failure reports only a generic error, never provider details', async () => {
  const h = await adapter({ read: () => { throw new Error('fixture provider diagnostic'); } });
  const { ageSignal } = await h.api.signupAgeSignal();
  assert.equal(ageSignal.status, 'error'); assert.equal(JSON.stringify(ageSignal).includes('diagnostic'), false);
});
test('signup cannot submit a late age answer after its auth boundary changes', async () => {
  let finish;
  const h = await adapter({ read: () => new Promise(resolve => { finish = resolve; }) });
  const pending = h.api.signupAgeSignal(); await Promise.resolve(); h.boundary.reset('different-account');
  finish({ signal: h.signal }); await assert.rejects(pending, /session changed/); assert.equal(h.calls.posts.length, 0);
});

test('only an exact held 201 for the established account retains the signup signal', async () => {
  const h = await adapter();
  const response = { status: 201, data: { ageSignalPending: true, user: { id: 'fixture-account', eligibilityReviewRequired: true } } };
  for (const invalid of [{ ...response, status: 503 }, { ...response, status: 200 },
    { status: 503, data: { accountCreated: true, ...response.data } },
    { ...response, data: { ...response.data, ageSignalPending: false } },
    { ...response, data: { ...response.data, user: { id: 'other', eligibilityReviewRequired: true } } }]) {
    assert.equal(h.api.retainSignupAgeSignal(invalid, h.signal), false);
  }
  assert.equal(h.api.retainSignupAgeSignal(response, h.signal), true);
  assert.equal(await h.api.syncStoreAgeSignal(h.refresh), 'reported');
  assert.equal(h.calls.reads, 0); assert.deepEqual(h.calls.posts[0].body, h.signal);
  assert.equal(h.calls.refresh, 1);
});
