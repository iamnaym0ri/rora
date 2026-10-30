import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppVersionPolicy, requiredAppUpdate, storeUpdateUrl, versionGateExempt, appApiRequest } from '../src/platform/appVersionPolicy.js';

const android = { platform: 'android', minimumVersion: '2.0.0+42', storeUrl: 'https://play.google.com/store/apps/details?id=com.rora.app' };
const refusal = data => ({ response: { status: 426, data: { ok: false, code: 'update_required', ...data } } });
const probe = (data = android) => ({ ok: true, updateRequired: true, ...data });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('only exact full-app refusal and current native platform trigger the gate', () => {
  assert.equal(requiredAppUpdate(refusal(android), 'android').minimumVersion, '2.0.0+42');
  for (const platform of [null, 'web', 'ios']) assert.equal(requiredAppUpdate(refusal(android), platform), null);
  for (const status of [200, 400, 403, 409, 422, 500]) assert.equal(requiredAppUpdate({ response: { status, data: refusal(android).response.data } }, 'android'), null);
  for (const data of [{ ...android, minimumVersion: null }, { ...android, minimumVersion: 'x' }, { state: 'update_required', recipeKey: 'unknown' }]) {
    assert.equal(requiredAppUpdate(refusal(data), 'android'), null);
  }
  assert.equal(requiredAppUpdate({ response: { status: 426, data: { ...android, code: 'recipe_update_required' } } }, 'android'), null);
});

test('store links are constrained to the platform store, without credentials or active schemes', () => {
  assert.equal(storeUpdateUrl(android.storeUrl, 'android'), android.storeUrl);
  assert.equal(storeUpdateUrl('https://apps.apple.com/us/app/rora/id123456', 'ios'), 'https://apps.apple.com/us/app/rora/id123456');
  for (const url of [null, '', 'javascript:alert(1)', 'intent://store', '//play.google.com/store/apps/details?id=com.rora.app',
    'https://play.google.com.evil.test/store/apps/details?id=com.rora.app', 'https://u:p@play.google.com/store/apps/details?id=com.rora.app',
    'https://play.google.com:444/store/apps/details?id=com.rora.app', 'https://play.google.com/url?q=https://elsewhere.test',
    'https://play.google.com/store/apps/details', 'https://play.google.com/store/apps/details?id=x', 'https://play.google.com/store/apps/details?id=com.rora.app#x']) {
    assert.equal(storeUpdateUrl(url, 'android'), null, String(url));
  }
  assert.equal(storeUpdateUrl(android.storeUrl, 'ios'), null);
});

test('web never probes or applies a native update', async () => {
  const store = createAppVersionPolicy(null); let calls = 0;
  assert.equal(await store.check(() => { calls++; }), false);
  assert.equal(store.receive(refusal(android)), false); assert.equal(store.isRequired(), false); assert.equal(calls, 0);
});

test('failed or malformed probes do not manufacture a requirement', async () => {
  for (const data of [{}, { ...probe(), platform: 'ios' }, { ...probe(), updateRequired: 'true' }, { ...probe(), minimumVersion: null }]) {
    const store = createAppVersionPolicy('android');
    assert.equal(await store.check(async () => data), false); assert.equal(store.isRequired(), false); assert(store.getSnapshot().error);
  }
  const store = createAppVersionPolicy('android');
  assert.equal(await store.check(async () => { throw Error('offline'); }), false); assert.equal(store.isRequired(), false);
  assert.equal(await store.check(async () => ({ ...probe(), updateRequired: false, minimumVersion: null })), true);
});

test('coalesces probes; late allowed/older-required response cannot lift or downgrade a 426', async () => {
  for (const data of [{ ...probe(), updateRequired: false }, probe()]) {
    const store = createAppVersionPolicy('android'), pending = deferred(); let calls = 0;
    const first = store.check(() => { calls++; return pending.promise; });
    assert.equal(store.check(() => { throw Error('duplicate'); }), first);
    await Promise.resolve(); store.receive(refusal({ ...android, minimumVersion: '3.0.0' }));
    pending.resolve(data); await first;
    assert.equal(calls, 1); assert.equal(store.getSnapshot().required.minimumVersion, '3.0.0');
    await store.check(async () => ({ ...probe(), updateRequired: false }));
    assert.equal(store.getSnapshot().required.minimumVersion, '3.0.0');
    await store.check(async () => { throw Error('offline'); }); assert.equal(store.isRequired(), true);
  }
});

test('a required probe can refresh a missing store link without any action replay', async () => {
  const store = createAppVersionPolicy('android');
  store.receive(refusal({ ...android, storeUrl: null }));
  await store.check(async () => probe()); assert.equal(store.getSnapshot().required.storeUrl, android.storeUrl);
  let notifications = 0; const off = store.subscribe(() => notifications++);
  store.receive(refusal(android)); assert.equal(notifications, 1); off();
});

test('local refusal exemptions match the server and are method-specific', () => {
  assert(versionGateExempt('/rora/main/app/version-policy', 'get'));
  assert(versionGateExempt('/rora/main/legal/catalog', 'get'));
  assert(versionGateExempt('/rora/main/legal/catalog', 'head'));
  assert(versionGateExempt('/rora/main/logout', 'post'));
  for (const [path, method] of [['/rora/main/messages', 'post'], ['/verses/1/chat', 'post'], ['/rora/main/app/version-policy', 'post'], ['/rora/main/logout', 'get']]) assert.equal(versionGateExempt(path, method), false);
});

test('an unrelated HTTP caller cannot activate or receive the API compatibility gate', () => {
  const api = 'https://api.rora.invalid', page = 'https://app.rora.invalid';
  assert(appApiRequest({ url: '/rora/main/me', baseURL: api }, api, page));
  assert(appApiRequest({ url: '/verses/123' }, api, page));
  assert(appApiRequest({ url: '/rora/main/me' }, undefined, page));
  for (const url of ['https://elsewhere.invalid/rora/main/me', '/rora/mainly', '/media/file', '/health']) assert.equal(appApiRequest({ url }, api, page), false);
});
