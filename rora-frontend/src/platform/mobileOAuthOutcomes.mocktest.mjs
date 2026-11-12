// Release 2.2.15: the app's OAuth client (mobileOAuth.js) with its platform edges mocked: Capacitor, the system
// browser, the iOS auth session, the API client. Every ending is an outcome the screen can show in place, and every
// ending announces itself so each "Redirecting..." resets. RED on main 5ea3dced, GREEN on 2.2.15.
//   node --test --experimental-test-module-mocks src/platform/mobileOAuthOutcomes.mocktest.mjs
import { mock, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Node cannot load a .jsx file; the app's API client (src/axios.jsx) is replaced by the stand-in below.
register(`data:text/javascript,${encodeURIComponent("export async function load(url, context, next) { if (url.endsWith('/src/axios.jsx')) return { format: 'module', shortCircuit: true, source: 'export default globalThis.__mockAxios;' }; return next(url, context); }")}`);

globalThis.window = Object.assign(new EventTarget(), { location: { pathname: '/login' } });
const platform = { name: 'android', iosOpen: null };
const calls = [];
const replies = { attempt: null, redeem: null, cancel: null };
const browser = { opened: [], closed: 0 };
mock.module('@capacitor/core', { namedExports: {
  Capacitor: { getPlatform: () => platform.name },
  registerPlugin: () => ({ open: (args) => platform.iosOpen(args) }),
} });
mock.module('@capacitor/browser', { namedExports: { Browser: {
  open: async ({ url }) => { browser.opened.push(url); },
  close: async () => { browser.closed += 1; },
} } });
const reply = async (r) => { if (r instanceof Error) throw r; return { data: r }; };
globalThis.__mockAxios = {
  defaults: { baseURL: 'https://api.rorasocial.com' },
  post: async (url, body) => {
    calls.push({ url, body });
    if (url.endsWith('/attempt')) return reply(replies.attempt(body));
    if (url.endsWith('/redeem')) return reply(replies.redeem(body));
    return reply(replies.cancel ? replies.cancel(body) : '');
  },
};

const { startMobileOAuth, finishMobileOAuth, cancelMobileOAuth, isMobileOAuthCancel, MOBILE_OAUTH_SETTLED } = await import('./mobileOAuth.js');
const settledEvents = [];
window.addEventListener(MOBILE_OAUTH_SETTLED, (e) => settledEvents.push(e.detail));
const ATTEMPT = 'A'.repeat(43);
const httpError = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });

beforeEach(async () => {
  await cancelMobileOAuth();
  calls.length = 0; settledEvents.length = 0; browser.opened.length = 0; browser.closed = 0;
  platform.name = 'android';
  replies.attempt = () => ({ attempt: ATTEMPT, browserUrl: `https://api.rorasocial.com/rora/main/auth/google/start?intent=login&mobile_attempt=${ATTEMPT}` });
  replies.redeem = () => ({ userId: 42 });
  replies.cancel = null;
});
async function begin(provider = 'google', intent = 'login') {
  replies.attempt = () => ({ attempt: ATTEMPT, browserUrl: `https://api.rorasocial.com/rora/main/auth/${provider}/start?intent=${intent}&mobile_attempt=${ATTEMPT}` });
  await startMobileOAuth(provider, intent, '/app');
  const { state } = calls.filter((c) => c.url.endsWith('/attempt')).at(-1).body;
  return (query) => `roratrial://oauth/return?attempt=${ATTEMPT}&state=${state}&${query}`;
}

test('a provider account no Rora account uses: the outcome is not_linked (no exception, no trial wording)', async () => {
  const back = await begin('google', 'login');
  const result = await finishMobileOAuth(back('error=mobile_browser_step_required&reason=oauth_not_linked'));
  assert.deepEqual(result, { outcome: 'not_linked', provider: 'google', intent: 'login', next: '/app', from: '/login' });
  assert.ok(calls.some((c) => c.url.endsWith('/cancel')), 'the attempt is released');
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'login', outcome: 'cancelled' }]);
});

test('every other stop is the web\'s code for the screen it started on; a stop without a reason is the generic one', async () => {
  let back = await begin('apple', 'signup');
  window.location.pathname = '/register';
  assert.deepEqual(await finishMobileOAuth(back('error=mobile_browser_step_required&reason=oauth_cancelled')),
    { outcome: 'failed', code: 'oauth_cancelled', provider: 'apple', intent: 'signup', next: '/app', from: '/login' });
  window.location.pathname = '/login';
  back = await begin('google', 'login');
  assert.equal((await finishMobileOAuth(back('error=mobile_browser_step_required'))).code, 'oauth_failed');
  back = await begin('google', 'link');
  assert.equal((await finishMobileOAuth(back('error=mobile_browser_step_required'))).code, 'connect_failed');
});

test('a refused redemption is an outcome with the web\'s words, and it resets the button (the 12 Nov Google link)', async () => {
  let back = await begin('google', 'link');
  replies.redeem = () => httpError(400, { code: 'mobile_attempt_invalid' });
  const linked = await finishMobileOAuth(back(`code=${'c'.repeat(43)}`));
  assert.deepEqual(linked, { outcome: 'failed', code: 'connect_failed', provider: 'google', intent: 'link', next: '/app', from: '/login' });
  assert.deepEqual(settledEvents.at(-1), { provider: 'google', intent: 'link', outcome: 'failed' });
  back = await begin('google', 'login');
  assert.equal((await finishMobileOAuth(back(`code=${'c'.repeat(43)}`))).code, 'oauth_state_mismatch');
  back = await begin('google', 'signup');
  replies.redeem = () => httpError(403, { code: 'eligibility_review_required' });
  assert.equal((await finishMobileOAuth(back(`code=${'c'.repeat(43)}`))).code, 'eligibility_review_required');
  back = await begin('google', 'login');
  replies.redeem = () => httpError(503, { code: 'mobile_trial_unavailable' });
  assert.equal((await finishMobileOAuth(back(`code=${'c'.repeat(43)}`))).code, 'oauth_failed');
  // A decided link conflict is still the link outcome the Settings copy explains.
  back = await begin('google', 'link');
  replies.redeem = () => httpError(409, { outcome: 'link_proof', result: 'connect_taken_by_other_account', provider: 'google' });
  assert.deepEqual(await finishMobileOAuth(back(`code=${'c'.repeat(43)}`)), { outcome: 'link', result: 'connect_taken_by_other_account', provider: 'google', already: false });
});

test('an email match continues: the link_confirmation outcome, and the redemption sends only attempt, state, code, verifier', async () => {
  const back = await begin('google', 'login');
  replies.redeem = () => ({ outcome: 'link_confirmation', provider: 'google' });
  assert.deepEqual(await finishMobileOAuth(back(`code=${'c'.repeat(43)}`)), { outcome: 'link_confirmation', provider: 'google', next: '/app' });
  const sent = calls.filter((c) => c.url.endsWith('/redeem')).at(-1).body;
  assert.deepEqual(Object.keys(sent).sort(), ['attempt', 'code', 'state', 'verifier']);
  // The attempt declares handoff version 2, so the server sends this build the 2.2.15 return shapes.
  assert.equal(calls.filter((c) => c.url.endsWith('/attempt')).at(-1).body.version, 2);
  assert.deepEqual(settledEvents.at(-1), { provider: 'google', intent: 'login', outcome: 'done' });
});

test('Android: closing the browser ends the attempt and announces it (Settings, Login and Register reset)', async () => {
  await begin('google', 'link');
  await cancelMobileOAuth(); // what the bridge's browserFinished listener calls
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'link', outcome: 'cancelled' }]);
});

test('iOS: Cancel on the sheet is a silent, announced end; a sheet that cannot start is the web\'s failure', async () => {
  platform.name = 'ios';
  platform.iosOpen = async () => { throw new Error('Sign-in cancelled or invalid callback'); };
  await assert.rejects(begin('google', 'link'), (error) => isMobileOAuthCancel(error));
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'link', outcome: 'cancelled' }]);
  platform.iosOpen = async () => { throw new Error('Could not start system sign-in'); };
  await assert.rejects(begin('google', 'login'), (error) => !isMobileOAuthCancel(error) && error.oauthCode === 'oauth_failed');
});

test('a refused attempt (an unscreened signup) is the web\'s code, and announced', async () => {
  replies.attempt = () => httpError(400, { code: 'eligibility_required' });
  await assert.rejects(startMobileOAuth('google', 'signup', '/app'), (error) => error.oauthCode === 'eligibility_required');
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'signup', outcome: 'failed' }]);
});

test('a late duplicate of another attempt\'s return does not disturb the one in progress', async () => {
  await begin('google', 'login');
  assert.equal(await finishMobileOAuth(`roratrial://oauth/return?attempt=${'Z'.repeat(43)}&state=${'Z'.repeat(43)}&code=${'c'.repeat(43)}`), null);
  assert.equal(settledEvents.length, 0);
  assert.equal(calls.filter((c) => c.url.endsWith('/redeem')).length, 0);
});
