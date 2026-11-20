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
// The app's own storage (the WebView's localStorage): survives a process death, so it is shared by the "fresh process"
// module instances below.
const disk = new Map();
globalThis.localStorage = { getItem: (k) => (disk.has(k) ? disk.get(k) : null), setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: (k) => { disk.delete(k); } };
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

const { startMobileOAuth, finishMobileOAuth, cancelMobileOAuth, isMobileOAuthCancel, MOBILE_OAUTH_SETTLED, mobileOAuthBrowserClosed, noteMobileOAuthReturn, mobileOAuthAccountChanged } = await import('./mobileOAuth.js');
const { nativeSessionBoundary } = await import('./sessionBoundary.js');
const { describeOAuthError } = await import('../main/utils/oauthErrorCopy.js');
let processes = 0;
// Android ended Rora while the browser was in front: the return reaches a NEW process (a new module instance).
const freshProcess = () => import(`./mobileOAuth.js?process=${++processes}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const settledEvents = [];
window.addEventListener(MOBILE_OAUTH_SETTLED, (e) => settledEvents.push(e.detail));
const ATTEMPT = 'A'.repeat(43);
const httpError = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });

beforeEach(async () => {
  await cancelMobileOAuth();
  disk.clear();
  if (nativeSessionBoundary.account() !== null) nativeSessionBoundary.reset(null);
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

// ─── Release 2.2.16 (owner brief 1): the A16's "That sign-in link expired" ───────────────────────────────────────────
const KEY = 'rora.oauth.pending.v1';
const cancels = () => calls.filter((c) => c.url.endsWith('/cancel')).length;

test('Android: the browser closes ~40 ms BEFORE the return arrives (A16 logcat); the return still finishes', async () => {
  const back = await begin('google', 'login');
  mobileOAuthBrowserClosed(); // browserFinished, 22:40:13.572
  await sleep(40);
  noteMobileOAuthReturn(back(`code=${'c'.repeat(43)}`)); // appUrlOpen received, 22:40:13.609
  const result = await finishMobileOAuth(back(`code=${'c'.repeat(43)}`));
  assert.deepEqual(result, { outcome: 'login', userId: 42, next: '/app' });
  assert.equal(cancels(), 0, 'the attempt was never cancelled');
  await sleep(1600); // past the grace: nothing fires later either
  assert.equal(cancels(), 0);
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'login', outcome: 'done' }]);
});

test('Android: even unannounced, a return inside the grace period finishes (the finish itself ends the wait)', async () => {
  const back = await begin('discord', 'signup');
  replies.redeem = () => ({ outcome: 'signup_continuation', signupToken: crypto.randomUUID(), provider: 'discord' });
  mobileOAuthBrowserClosed();
  const result = await finishMobileOAuth(back(`code=${'c'.repeat(43)}`));
  assert.equal(result.outcome, 'signup');
  await sleep(1600);
  assert.equal(cancels(), 0);
});

test('Android: a closed browser with no return cancels after the window (and resets the buttons)', async () => {
  await begin('google', 'link');
  mobileOAuthBrowserClosed(30);
  assert.equal(cancels(), 0, 'not at once');
  await sleep(80);
  assert.equal(cancels(), 1);
  assert.deepEqual(settledEvents, [{ provider: 'google', intent: 'link', outcome: 'cancelled' }]);
  assert.equal(disk.has(KEY), false, 'the kept attempt is cleared with it');
});

test('process death: a return delivered to a fresh process (getLaunchUrl) finishes from the kept attempt', async () => {
  const back = await begin('apple', 'login');
  const kept = JSON.parse(disk.get(KEY));
  assert.deepEqual(Object.keys(kept).sort(), ['account', 'attempt', 'expiresAt', 'from', 'intent', 'next', 'provider', 'state', 'v', 'verifier']);
  assert.equal(kept.provider, 'apple');
  const fresh = await freshProcess();
  const result = await fresh.finishMobileOAuth(back(`code=${'c'.repeat(43)}`));
  assert.deepEqual(result, { outcome: 'login', userId: 42, next: '/app' });
  const sent = calls.filter((c) => c.url.endsWith('/redeem')).at(-1).body;
  assert.equal(sent.verifier, kept.verifier);
  assert.equal(disk.has(KEY), false, 'cleared once finished');
});

test('process death: a Connect whose return restarts the app keeps its attempt when the same account is signed in again', async () => {
  nativeSessionBoundary.reset('7', { reason: 'session_start' });
  const back = await begin('google', 'link');
  replies.redeem = () => ({ outcome: 'link_proof', result: 'success', provider: 'google', already: false });
  const fresh = await freshProcess();
  fresh.mobileOAuthAccountChanged('7'); // Auth learns the same account is still signed in
  assert.equal(disk.has(KEY), true);
  assert.deepEqual(await fresh.finishMobileOAuth(back(`code=${'c'.repeat(43)}`)), { outcome: 'link', result: 'success', provider: 'google', already: false });
  // Another account ends it, as before.
  const back2 = await begin('google', 'link');
  mobileOAuthAccountChanged('8');
  assert.equal(disk.has(KEY), false);
  assert.deepEqual(await finishMobileOAuth(back2(`code=${'c'.repeat(43)}`)), { outcome: 'failed', code: 'oauth_state_mismatch', provider: '', intent: 'login', next: '/app', from: '' });
});

test('an expired kept attempt is refused with the provider named, and cleared', async () => {
  const back = await begin('google', 'login');
  const kept = JSON.parse(disk.get(KEY));
  disk.set(KEY, JSON.stringify({ ...kept, expiresAt: Date.now() - 1 }));
  const fresh = await freshProcess();
  const result = await fresh.finishMobileOAuth(back(`code=${'c'.repeat(43)}`));
  assert.deepEqual(result, { outcome: 'failed', code: 'oauth_state_mismatch', provider: 'google', intent: 'login', next: '/app', from: '/login' });
  assert.equal(disk.has(KEY), false);
  assert.equal(calls.filter((c) => c.url.endsWith('/redeem')).length, 0, 'nothing was redeemed');
  assert.equal(cancels(), 1, 'the server attempt is released too');
});

test('a malformed kept attempt is discarded; a return for another attempt leaves the kept one alone', async () => {
  disk.set(KEY, '{"v":1,"attempt":"short"}');
  const fresh = await freshProcess();
  assert.equal((await fresh.finishMobileOAuth(`roratrial://oauth/return?attempt=${ATTEMPT}&state=${'s'.repeat(43)}&code=${'c'.repeat(43)}`)).code, 'oauth_state_mismatch');
  assert.equal(disk.has(KEY), false);
  const back = await begin('google', 'login');
  const fresh2 = await freshProcess();
  assert.equal(await fresh2.finishMobileOAuth(`roratrial://oauth/return?attempt=${'Z'.repeat(43)}&state=${'Z'.repeat(43)}&code=${'c'.repeat(43)}`), null);
  assert.equal(disk.has(KEY), true);
  assert.equal((await fresh2.finishMobileOAuth(back(`code=${'c'.repeat(43)}`))).outcome, 'login');
});

// ─── Release 2.2.19n (N11; server brief 2219n S3): the add-account Log in ─────────────────────────────────────────
test('the add-account Log in asks for add_account, and its sign-in says whether this phone took the account', async () => {
  const back = await begin('google', 'add_account');
  assert.equal(calls.filter((c) => c.url.endsWith('/attempt')).at(-1).body.intent, 'add_account');
  assert.equal(JSON.parse(disk.get(KEY)).intent, 'add_account', 'kept across a process death like the others');
  replies.redeem = () => ({ userId: 52, deviceLink: 'full' });
  assert.deepEqual(await finishMobileOAuth(back(`code=${'c'.repeat(43)}`)), { outcome: 'login', userId: 52, next: '/app', deviceLink: 'full' });
  // A new identity continues to profile setup, as a sign-up does.
  const back2 = await begin('google', 'add_account');
  replies.redeem = () => ({ outcome: 'signup_continuation', signupToken: 'tok', provider: 'google' });
  assert.equal((await finishMobileOAuth(back2(`code=${'c'.repeat(43)}`))).outcome, 'signup');
  // Anything else in deviceLink is not passed on.
  const back3 = await begin('google', 'add_account');
  replies.redeem = () => ({ userId: 52, deviceLink: '<x>' });
  assert.deepEqual(await finishMobileOAuth(back3(`code=${'c'.repeat(43)}`)), { outcome: 'login', userId: 52, next: '/app' });
});

test('an API from before add_account: the add-account Log in signs in as it did before, with no failure announced', async () => {
  replies.attempt = (body) => (body.intent === 'add_account'
    ? httpError(400, { code: 'mobile_intent_unsupported' })
    : { attempt: ATTEMPT, browserUrl: `https://api.rorasocial.com/rora/main/auth/google/start?intent=login&mobile_attempt=${ATTEMPT}` });
  await startMobileOAuth('google', 'add_account', '/app');
  assert.deepEqual(calls.filter((c) => c.url.endsWith('/attempt')).map((c) => c.body.intent), ['add_account', 'login']);
  assert.equal(browser.opened.length, 1);
  assert.deepEqual(settledEvents, [], 'the "Redirecting..." button keeps waiting for the real ending');
  // Any other refusal is still the web's code, announced.
  replies.attempt = () => httpError(400, { code: 'eligibility_required' });
  await assert.rejects(startMobileOAuth('google', 'add_account', '/app'), (error) => error.oauthCode === 'eligibility_required');
  assert.deepEqual(settledEvents.at(-1), { provider: 'google', intent: 'add_account', outcome: 'failed' });
});

test('the expired sentence never reads "your your provider" (no provider known)', () => {
  const copy = describeOAuthError('oauth_state_mismatch', '');
  assert.doesNotMatch(`${copy.title} ${copy.message}`, /your your/i);
  assert.match(copy.message, /The security check on your provider sign-in didn't match/);
  for (const code of ['oauth_provider_refused', 'oauth_cancelled', 'oauth_email_match_needs_link', 'connect_failed', 'connect_state_mismatch']) {
    const c = describeOAuthError(code, '');
    assert.doesNotMatch(`${c.title} ${c.message}`, /your your|the your|this your|(^|[.!?] )your provider/, code);
  }
  // A known provider's sentences are untouched.
  assert.match(describeOAuthError('oauth_state_mismatch', 'google').message, /on your Google sign-in/);
});
