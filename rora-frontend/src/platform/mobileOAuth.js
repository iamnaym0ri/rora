import { Capacitor, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import axios from '../axios.jsx';
import { parseOAuthReturn, parseInternalDestination } from './urlPolicy.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

const TrialAuth = registerPlugin('TrialAuth');
let pending = null;
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const randomToken = () => encode(crypto.getRandomValues(new Uint8Array(32)));
/**
 * Release 2.2.15 (owner brief, 8): every way an app sign-in can end — success, every error, the browser closed on
 * Android, Cancel on iOS — announces it here, so every "Redirecting..." button (Login, Register, Settings → Connect)
 * resets. Carries the provider and intent only.
 */
export const MOBILE_OAUTH_SETTLED = 'rora:oauth-settled';
function settled(attempt, outcome) {
  if (!attempt || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MOBILE_OAUTH_SETTLED, { detail: { provider: attempt.provider, intent: attempt.intent, outcome } }));
}
export async function cancelMobileOAuth() {
  const attempt = pending;
  pending = null;
  if (!attempt) return;
  settled(attempt, 'cancelled');
  if (!attempt.attempt) return;
  try { await axios.post('/rora/main/mobile-trial/cancel', { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier }); } catch { /* TTL bounds unreachable cancellation */ }
}
/**
 * Server refusals at redemption, in the web's vocabulary (main/utils/oauthErrorCopy.js). An expired or already-used
 * attempt reads as the web's expired sign-in; anything unexpected as the web's generic failure.
 */
function redeemFailureCode(error, intent) {
  const code = String(error?.response?.data?.code || '');
  if (['eligibility_required', 'eligibility_review_required'].includes(code)) return code;
  if (intent === 'link') return ['mobile_login_required', 'mobile_account_changed'].includes(code) ? 'connect_session_lost' : 'connect_failed';
  if (/^mobile_(attempt_(invalid|expired|consumed)|session_expired)$/.test(code)) return 'oauth_state_mismatch';
  return 'oauth_failed';
}
/** A sign-in that ended without a session, a token or a link: what the screen where it started should say. */
const failed = (attempt, code) => ({ outcome: 'failed', code, provider: attempt?.provider || '', intent: attempt?.intent || 'login', next: attempt?.next || '/app', from: attempt?.from || '' });
/** True for the iOS sheet's own Cancel (TrialAuthPlugin rejects with "Sign-in cancelled or invalid callback"). */
export const isMobileOAuthCancel = error => error?.mobileOAuthCancelled === true;
/**
 * Start a provider round trip in the system browser.
 *
 * `intent` is 'login' for an existing provider account, 'signup' for a new one,
 * or 'link' to attach a provider to the account already signed in here.
 *
 * A signup needs the birthday screened in THIS app session first (the ordinary
 * /auth/signup/eligibility route): the browser leg has a session of its own and
 * the server refuses a signup attempt from an unscreened app.
 *
 * A link is the inverse of the other two: it requires a signed-in app session,
 * and the server records WHICH account at that moment. The system browser stays
 * anonymous throughout - it proves the provider identity and nothing else - and
 * the link itself is performed by this app's own session at redemption.
 */
export async function startMobileOAuth(provider, intent = 'login', next = '/app') {
  if (!['login', 'signup', 'link'].includes(intent)) throw new Error('Unsupported sign-in intent');
  // Mirrors backend mobileArch/handoffProviders.js. Apple rides the same
  // system-browser round trip as the others: its start route already carries
  // the handoff wrapper, and the button that reaches here only exists when the
  // provider is configured (authProviders.js), so this list widens nothing.
  if (!['google', 'discord', 'apple'].includes(provider)) throw new Error('Unsupported provider');
  await cancelMobileOAuth();
  const version = nativeSessionBoundary.capture();
  const verifier = randomToken();
  const state = randomToken();
  const challenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  // `from` is the screen the person pressed the button on: an outcome that needs words is shown THERE, in place.
  const from = typeof window !== 'undefined' ? window.location.pathname : '';
  pending = { verifier, state, version, intent, provider, from, next: parseInternalDestination(next, import.meta.env?.VITE_MOBILE_SITE_ORIGIN) || '/app', expiresAt: Date.now() + 300_000 };
  let data;
  // `version: 2` (release 2.2.15): this app understands the stop reasons and the link confirmation outcome.
  try { ({ data } = await axios.post('/rora/main/mobile-trial/attempt', { challenge, state, provider, intent, version: 2 })); }
  catch (error) {
    const attempt = pending?.state === state ? pending : null;
    if (attempt) { pending = null; settled(attempt, 'failed'); }
    // The server's own refusal (an unscreened signup, a signed-out link) in the web's vocabulary.
    throw Object.assign(new Error('Could not start system sign-in'), { oauthCode: redeemFailureCode(error, intent) });
  }
  if (!pending || pending.state !== state || !nativeSessionBoundary.current(version)) throw new Error('Sign-in was cancelled');
  pending.attempt = data.attempt;
  const url = new URL(data.browserUrl);
  if (url.origin !== new URL(axios.defaults.baseURL).origin || url.pathname !== `/rora/main/auth/${provider}/start`
    || url.searchParams.get('mobile_attempt') !== data.attempt || !/^[A-Za-z0-9_-]{43}$/.test(data.attempt)) {
    await cancelMobileOAuth();
    throw new Error('Invalid sign-in destination');
  }
  try {
    if (Capacitor.getPlatform() === 'ios') {
      const result = await TrialAuth.open({ url: url.href });
      window.dispatchEvent(new CustomEvent('rora:oauth-return', { detail: result.url }));
    } else await Browser.open({ url: url.href });
  }
  catch (error) {
    await cancelMobileOAuth();
    // The person pressed Cancel on the iOS sheet: nothing happened, so nothing is said (the button just resets).
    if (/cancel/i.test(String(error?.message || error?.errorMessage || ''))) throw Object.assign(new Error('Sign-in cancelled'), { mobileOAuthCancelled: true });
    throw Object.assign(new Error('Could not open system sign-in'), { oauthCode: intent === 'link' ? 'connect_failed' : 'oauth_failed' });
  }
}
/**
 * Finish a provider round trip from its roratrial:// return.
 *
 * Release 2.2.15: every ending is an OUTCOME the caller can show in place, never an exception with trial wording.
 *   login | signup | two_factor | link            as before
 *   link_confirmation                              the provider's email matched an account: confirm its password
 *   not_linked                                     no Rora account uses this provider account: Create account
 *   failed { code }                                a stop the web explains, with the web's code
 */
export async function finishMobileOAuth(value) {
  const result = parseOAuthReturn(value);
  if (!result) return null;
  const attempt = pending;
  // A return for some OTHER attempt (a late duplicate of an earlier one) must not disturb the one in progress.
  if (attempt && (attempt.attempt !== result.attempt || attempt.state !== result.state)) return null;
  // No attempt in progress (the app restarted, or it already finished): the web's expired-sign-in sentence.
  if (!attempt) return failed(null, 'oauth_state_mismatch');
  if (attempt.expiresAt <= Date.now() || !nativeSessionBoundary.current(attempt.version)) {
    await cancelMobileOAuth();
    return failed(attempt, attempt.intent === 'link' ? 'connect_failed' : 'oauth_state_mismatch');
  }
  if (result.error) {
    await cancelMobileOAuth();
    await Browser.close().catch(() => {});
    if (result.reason === 'oauth_not_linked' && attempt.intent !== 'link') {
      return { outcome: 'not_linked', provider: attempt.provider, intent: attempt.intent, next: attempt.next, from: attempt.from };
    }
    return failed(attempt, result.reason || (attempt.intent === 'link' ? 'connect_failed' : 'oauth_failed'));
  }
  // Consume the local attempt before closing the browser (which emits finished).
  pending = null;
  let data;
  try {
    ({ data } = await axios.post('/rora/main/mobile-trial/redeem', { attempt: result.attempt, state: result.state, code: result.code, verifier: attempt.verifier }));
  } catch (error) {
    settled(attempt, 'failed');
    await Browser.close().catch(() => {});
    // A link conflict is a DECIDED outcome the person needs to read, not a
    // failed request: the server answers 409 with the same vocabulary the web
    // flow uses.
    const body = error?.response?.data;
    if (body?.outcome === 'link_proof') return { outcome: 'link', result: body.result, provider: body.provider, already: false };
    return failed(attempt, redeemFailureCode(error, attempt.intent));
  }
  settled(attempt, 'done');
  if (!nativeSessionBoundary.current(attempt.version)) return failed(attempt, attempt.intent === 'link' ? 'connect_session_lost' : 'oauth_failed');
  await Browser.close().catch(() => {});
  // A signup hands back a pending token and NO session. The account does not
  // exist until complete-profile succeeds, in this app session, so the caller
  // continues onboarding in the app rather than treating this as a login.
  if (data.outcome === 'signup_continuation') {
    return { outcome: 'signup', signupToken: data.signupToken, provider: data.provider, next: attempt.next };
  }
  // The provider matched, but a second factor is outstanding. No session
  // exists yet; the app carries the challenge and must still present the code.
  if (data.outcome === 'two_factor_continuation') {
    return { outcome: 'two_factor', userId: data.userId, next: attempt.next };
  }
  // The provider's email matched an account that does not use it yet. No
  // session and no link: the proposal now lives in this app session, and the
  // web's own confirm step (the account's password) decides.
  if (data.outcome === 'link_confirmation') {
    return { outcome: 'link_confirmation', provider: data.provider, next: attempt.next };
  }
  // A link changes no session at all. The caller refreshes its own view of the
  // connected providers; there is nothing to navigate to.
  if (data.outcome === 'link_proof') {
    return { outcome: 'link', result: data.result, provider: data.provider, already: data.already === true };
  }
  return { outcome: 'login', userId: data.userId, next: attempt.next };
}
