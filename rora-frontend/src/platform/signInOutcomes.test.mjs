// Release 2.2.15 (owner brief 12 Nov 2026): app and website sign-in fixes, client side (pure parts + source contracts).
// RED on main 5ea3dced, GREEN on 2.2.15.   node --test src/platform/signInOutcomes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseOAuthReturn } from './urlPolicy.js';

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const token = 'a'.repeat(43);
const ret = (query) => `roratrial://oauth/return?attempt=${token}&state=${token}&${query}`;

test('the app return carries WHY it stopped: an allowlisted reason, only with the step error', () => {
  assert.deepEqual(parseOAuthReturn(ret('error=mobile_browser_step_required&reason=oauth_not_linked')),
    { attempt: token, state: token, code: '', error: 'mobile_browser_step_required', reason: 'oauth_not_linked' });
  assert.equal(parseOAuthReturn(ret('error=mobile_browser_step_required&reason=account_deactivated')).reason, 'account_deactivated');
  // A reason this build does not know still parses (the generic sentence follows), never as a code path.
  assert.equal(parseOAuthReturn(ret('error=mobile_browser_step_required&reason=region_required')).reason, '');
  assert.equal(parseOAuthReturn(ret('error=mobile_browser_step_required&reason=%3Cscript%3E')).reason, '');
  // Never alongside a code, never twice, never with another error.
  assert.equal(parseOAuthReturn(ret(`code=${token}&reason=oauth_not_linked`)), null);
  assert.equal(parseOAuthReturn(ret('error=mobile_browser_step_required&reason=oauth_failed&reason=oauth_not_linked')), null);
  assert.equal(parseOAuthReturn(ret('error=other&reason=oauth_not_linked')), null);
  // Unchanged: a code return, and a step error without a reason.
  assert.equal(parseOAuthReturn(ret(`code=${token}`)).code, token);
  assert.equal(parseOAuthReturn(ret('error=mobile_browser_step_required')).reason, '');
});

test('each outcome goes where the web itself lands, with the web\'s own signal (errors in place)', async () => {
  const { signInOutcomeAction } = await import('./oauthOutcome.js');
  const cases = [
    // Release 2.2.16: restated. Only a 2.2.15 API still says not_linked; the landing is gone, so it opens Create account.
    [{ outcome: 'not_linked', provider: 'google', intent: 'login' }, { navigate: '/register' }],
    [{ outcome: 'link_confirmation', provider: 'google' }, { navigate: '/login?error=oauth_email_match_confirm_link&provider=google' }],
    [{ outcome: 'two_factor', userId: 1 }, { navigate: '/login?error=oauth_two_factor_required' }],
    // A stop on the screen the person started on.
    [{ outcome: 'failed', code: 'oauth_cancelled', provider: 'apple', intent: 'login', from: '/login' }, { navigate: '/login?error=oauth_cancelled&provider=apple' }],
    [{ outcome: 'failed', code: 'signup_waitlist_only', provider: 'google', intent: 'signup', from: '/register' }, { navigate: '/register?error=signup_waitlist_only&provider=google' }],
    [{ outcome: 'failed', code: 'oauth_failed', provider: 'discord', intent: 'signup', from: '/login' }, { navigate: '/login?error=oauth_failed&provider=discord' }],
    [{ outcome: 'failed', code: 'oauth_state_mismatch', provider: 'google', intent: 'signup', from: '/main/feed' }, { navigate: '/register?error=oauth_state_mismatch&provider=google' }],
    // Settings → Connect: through the event a finished link uses, marked failed.
    [{ outcome: 'failed', code: 'connect_failed', provider: 'google', intent: 'link', from: '/main/settings' }, { linked: { result: 'connect_failed', provider: 'google', failed: true } }],
  ];
  for (const [result, expected] of cases) assert.deepEqual(signInOutcomeAction(result), expected, JSON.stringify(result));
  // A stale return for someone already signed in, with nothing in progress, says nothing.
  assert.equal(signInOutcomeAction({ outcome: 'failed', code: 'oauth_state_mismatch', intent: 'login', from: '' }, { signedIn: true }), null);
  for (const outcome of ['login', 'signup', 'link']) assert.equal(signInOutcomeAction({ outcome }), null);
});

// Release 2.2.16 (owner brief 2): restated. The 2.2.15 landing ("No Rora account uses this Google account yet. Create
// one.", the birthday, then the same provider again) is removed: the provider buttons sign up directly.
test('the 2.2.15 provider landing is gone: an old link opens Create account, and its line is no longer shown', async () => {
  const copy = await import('../main/utils/oauthErrorCopy.js');
  assert.equal(copy.describeProviderSignupLanding, undefined);
  assert.doesNotMatch(src('../pages/Register.jsx'), /providerLanding|describeProviderSignupLanding/);
  assert.match(src('../pages/Register.jsx'), /const STRIP_QUERY_KEYS = \[[^\]]*"via", "reason"/);
});

test('Disconnect owns its outcome: the server\'s sentence, never the outage notice (exact route, explicit flag, POST)', async () => {
  const { ownsConnectedAccountOutcome } = await import('../main/settings/connectedAccountsOutcome.js');
  const yes = { roraConnectedAccountOutcome: true, method: 'post' };
  for (const p of ['google', 'discord', 'apple']) assert.equal(ownsConnectedAccountOutcome(yes, `/rora/main/auth/connect/${p}/disconnect`), true);
  assert.equal(ownsConnectedAccountOutcome({ method: 'post' }, '/rora/main/auth/connect/apple/disconnect'), false);
  assert.equal(ownsConnectedAccountOutcome({ ...yes, method: 'get' }, '/rora/main/auth/connect/apple/disconnect'), false);
  for (const path of ['/rora/main/auth/connect/apple/start', '/rora/main/login', '/rora/main/auth/connect/spotify/disconnect', '/rora/main/auth/connect/apple/disconnect/x']) {
    assert.equal(ownsConnectedAccountOutcome(yes, path), false, path);
  }
  assert.match(src('../axios.jsx'), /ownsTakedownOutcome\(config, path\) \|\| ownsConnectedAccountOutcome\(config, path\)/);
  assert.match(src('../main/settings/SettingsPage.jsx'), /\{ password \},\n\s*\{ roraConnectedAccountOutcome: true \}/);
});

test('no generic toast and no trial wording for sign-in outcomes; every "Redirecting..." listens for the end', () => {
  const bridge = src('./NativePlatformBridge.jsx');
  const oauth = src('./mobileOAuth.js');
  assert.doesNotMatch(bridge, /Sign-in could not finish/);
  assert.doesNotMatch(oauth, /Use password login for this trial|additional browser step/);
  assert.match(bridge, /signInOutcomeAction\(result/);
  for (const page of ['../pages/Login.jsx', '../pages/Register.jsx', '../main/settings/SettingsPage.jsx']) {
    assert.match(src(page), /addEventListener\(MOBILE_OAUTH_SETTLED/, page);
    assert.match(src(page), /isMobileOAuthCancel\(error\)/, page);
  }
  // The native sign-in error is shown in place on Login and Register, not toasted.
  assert.doesNotMatch(src('../pages/Login.jsx'), /toast\.error\(error\.message \|\| 'System sign-in is unavailable\.'\)/);
  assert.doesNotMatch(src('../pages/Register.jsx'), /toast\.error\(error\?\.message \|\| "System sign-up is unavailable\."\)/);
});

// Release 2.2.16 (owner brief 2): restated. The provider buttons no longer screen the birthday first: the provider
// comes first and profile setup asks for it (or the provider supplied it). Email sign-up keeps its birthday step.
test('Register: the provider buttons sign up directly (no birthday step before them); email keeps its birthday step', () => {
  const page = src('../pages/Register.jsx');
  const start = page.slice(page.indexOf('const startOAuth = async'), page.indexOf('// No Discord default'));
  assert.doesNotMatch(start, /checkBirthday\(\)/);
  assert.match(start, /startMobileOAuth\(cleanProvider, "signup", nextPath\)/);
  const email = page.slice(page.indexOf('const handleStepOneSubmit'), page.indexOf('const handleVerifySubmit'));
  assert.match(email, /checkBirthday\(\)/);
  assert.match(page, /"reason", "token"/); // an old landing link's query is stripped like the other OAuth keys
});
