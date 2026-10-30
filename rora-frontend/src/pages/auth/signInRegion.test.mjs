import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmSignInRegion, signInRegionRequired, SIGN_IN_REGION_PATH } from './signInRegion.js';
import { describeOAuthError } from '../../main/utils/oauthErrorCopy.js';
import { readFileSync } from 'node:fs';
import { KNOWN_OAUTH_ERROR_CODES } from '../../main/utils/oauthErrorCopy.js';

test('only exact 428 prompts; OAuth exposes the picker action', () => {
  for (const status of [200, 400, 403, 428, 503]) assert.equal(signInRegionRequired({ response: { status, data: { code: 'region_required' } } }), status === 428);
  assert.equal(describeOAuthError('region_required', 'apple').action, 'confirm_region');
});
test('confirmation uses fixed same-session path, exact state only, and a confirmed login response', async () => {
  const calls = [], controller = new AbortController(), result = { successful: true, user: { id: 999 } };
  const http = { post: async (...args) => { calls.push(args); return { status: 200, data: result }; } };
  assert.deepEqual(await confirmSignInRegion(http, 'CA', { signal: controller.signal }), result);
  assert.deepEqual(calls, [[SIGN_IN_REGION_PATH, { region: 'CA' }, { withCredentials: true, signal: controller.signal }]]);
  for (const region of ['ZZ', '', 'ca', 'CA&token=x', null]) await assert.rejects(confirmSignInRegion(http, region));
  assert.equal(calls.length, 1);
});
test('aborted, retired and malformed confirmations never become authenticated users', async () => {
  const controller = new AbortController(); controller.abort(); let posts = 0;
  const http = { post: async () => { posts++; return { status: 200, data: { successful: true, user: { id: 999 } } }; } };
  await assert.rejects(confirmSignInRegion(http, 'CA', { signal: controller.signal }));
  await assert.rejects(confirmSignInRegion(http, 'CA', { current: () => false }));
  assert.equal(posts, 0);
  let current = true;
  await assert.rejects(confirmSignInRegion({ post: async () => { current = false; return http.post(); } }, 'CA', { current: () => current }));
  for (const response of [{ status: 202, data: { successful: true, user: { id: 999 } } }, { status: 200, data: { successful: true } }, { status: 200, data: { user: { id: 999 } } }]) {
    await assert.rejects(confirmSignInRegion({ post: async () => response }, 'CA'));
  }
});
test('each refusal or outage is returned once without replay', async () => {
  for (const status of [400, 401, 403, 503, undefined]) {
    let calls = 0; const error = Object.assign(Error('fixture'), { response: { status } });
    await assert.rejects(confirmSignInRegion({ post: async () => { calls++; throw error; } }, 'CA'), e => e === error);
    assert.equal(calls, 1);
  }
});

// The pure vocabulary check from authOAuthContract.mjs, without importing its
// backend service graph (not installed on this client checkout).
test('every OAuth error emitted by the exact merged backend has actionable client copy', () => {
  const emitted = new Set(['google_failed', 'discord_failed', 'apple_failed']);
  for (const path of ['services/authOnboardingService.js', 'mainController.js']) {
    const source = readFileSync(new URL(`../../../../backend-logic/roraArch/${path}`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/error:\s*"([a-z0-9_]+)"/g)) emitted.add(match[1]);
    for (const match of source.matchAll(/return\s+"((?:oauth|connect)_[a-z0-9_]+)"/g)) emitted.add(match[1]);
  }
  emitted.delete('invalid_signup_mode'); assert(emitted.size >= 10); assert(emitted.has('region_required'));
  for (const code of emitted) {
    assert(KNOWN_OAUTH_ERROR_CODES.includes(code), code);
    const copy = describeOAuthError(code, 'apple'); assert(copy.title && copy.message && copy.action, code);
  }
});
