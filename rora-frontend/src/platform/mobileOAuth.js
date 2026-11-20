import { Capacitor, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import axios from '../axios.jsx';
import { parseOAuthReturn, parseInternalDestination } from './urlPolicy.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

const TrialAuth = registerPlugin('TrialAuth');
let pending = null;
/**
 * Release 2.2.16 (owner brief 1, the A16): two Android facts the in-memory attempt did not survive.
 *
 * 1. Order. Chrome's Custom Tab closes BEFORE the app receives the return: logcat showed `browserFinished` about
 *    40 ms before `appUrlOpen`. Treating the close as a cancel ended the attempt (here and on the server), so the
 *    return that followed found nothing and read as an expired sign-in, for every provider. A closed browser is now
 *    a cancel only if no return for this attempt arrives within BROWSER_CLOSE_GRACE_MS.
 *
 * 2. Process death. A budget phone can end Rora while the browser is in front (the A16's lmkd did, in this test).
 *    The attempt (attempt id, state, PKCE verifier, provider, intent, the screen it began on, where to go next, its
 *    expiry and the account it began under) is kept in the app's own storage for its five minutes only, and cleared
 *    on every ending, so a return delivered to a fresh process (getLaunchUrl) still finishes.
 *    Why the verifier may live there: localStorage in the app's WebView is app-private storage (Android: the app's
 *    data directory; iOS: the app's container), the same place the WebView keeps the session cookie. The verifier
 *    alone is useless: redemption also needs the single-use code the provider leg produced, the state, and THIS app
 *    session's cookie, because the server binds the attempt to the app session that created it (handoffStore).
 *    The provider's code itself is never stored (linkDelivery.js), only read from the return.
 */
const PENDING_KEY = 'rora.oauth.pending.v1';
const BROWSER_CLOSE_GRACE_MS = 1_500;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const PROVIDERS = ['google', 'discord', 'apple'];
// Release 2.2.19n (N11; server brief 2219n S3): `add_account`, from the add-account Log in, signs an existing account
// in or continues to create a new one, and links it to this device either way.
const INTENTS = ['login', 'signup', 'link', 'add_account'];
let closeTimer = null;
function storage() { try { return globalThis.localStorage || null; } catch { return null; } }
function remember(attempt) {
  try {
    storage()?.setItem(PENDING_KEY, JSON.stringify({ v: 1, attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier,
      provider: attempt.provider, intent: attempt.intent, from: attempt.from, next: attempt.next, expiresAt: attempt.expiresAt, account: attempt.account ?? null }));
  } catch { /* storage unavailable: the attempt still finishes in this process, as before */ }
}
function forget() { try { storage()?.removeItem(PENDING_KEY); } catch { /* nothing kept */ } }
/** The kept attempt, or null; anything malformed is removed. Expiry is judged by the caller (it must be told). */
function kept() {
  let record = null;
  try { record = JSON.parse(storage()?.getItem(PENDING_KEY) || 'null'); } catch { record = null; }
  if (!record) return null;
  const valid = record.v === 1 && TOKEN.test(String(record.attempt)) && TOKEN.test(String(record.state)) && TOKEN.test(String(record.verifier))
    && PROVIDERS.includes(record.provider) && INTENTS.includes(record.intent) && Number.isFinite(record.expiresAt)
    && typeof record.next === 'string' && typeof record.from === 'string' && (record.account === null || typeof record.account === 'string');
  if (!valid) { forget(); return null; }
  // A kept attempt has no in-memory session generation; it is held to the account it began under instead.
  return { ...record, version: nativeSessionBoundary.capture(), restored: true };
}
/** The same app session as when the attempt began: the generation in this process, the account across processes. */
function sameSession(attempt) {
  if (!attempt.restored) return nativeSessionBoundary.current(attempt.version);
  const account = nativeSessionBoundary.account();
  // Still unknown in a fresh process (null) is not a change; another account is.
  return account === null || account === (attempt.account ?? null);
}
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
  const attempt = pending || kept();
  pending = null;
  forget();
  if (!attempt) return;
  settled(attempt, 'cancelled');
  if (!attempt.attempt) return;
  try { await axios.post('/rora/main/mobile-trial/cancel', { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier }); } catch { /* TTL bounds unreachable cancellation */ }
}
/**
 * Android's browser closed (Browser `browserFinished`). Release 2.2.16: a cancel only if no return for this attempt
 * arrives within the grace period; a return that does arrive finishes normally (noteMobileOAuthReturn, finish).
 */
export function mobileOAuthBrowserClosed(graceMs = BROWSER_CLOSE_GRACE_MS) {
  const attempt = pending;
  if (!attempt) return;
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => { closeTimer = null; if (pending === attempt) void cancelMobileOAuth(); }, graceMs);
}
/** A return for the attempt in progress has arrived (called as it is received, before it is finished). */
export function noteMobileOAuthReturn(value) {
  const result = parseOAuthReturn(value);
  if (result && pending && pending.attempt === result.attempt && pending.state === result.state) { clearTimeout(closeTimer); closeTimer = null; }
}
/**
 * An account boundary (Auth.jsx: sign-in, sign-out, account change). The attempt belongs to the account it began
 * under: a change to any OTHER account ends it, as before. A fresh process learning that the same account is still
 * signed in (a Connect whose return started the app again) is not a change.
 */
export function mobileOAuthAccountChanged(nextAccount) {
  const attempt = pending || kept();
  if (!attempt) return;
  if ((attempt.account ?? null) === (nextAccount ?? null)) return;
  void cancelMobileOAuth();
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
 * Release 2.2.16 (owner rule, provider sign-up): a signup no longer needs the
 * birthday screened first. The provider comes first, and profile setup asks for
 * the birthday (or the provider supplied it). A login whose provider account no
 * Rora account uses ends as the signup continuation too.
 *
 * A link is the inverse of the other two: it requires a signed-in app session,
 * and the server records WHICH account at that moment. The system browser stays
 * anonymous throughout - it proves the provider identity and nothing else - and
 * the link itself is performed by this app's own session at redemption.
 */
// `options.profileImport` (release 2.2.18, owner item 7): Settings' Discord "Import profile" asks for the profile
// import as the web's connect start does (`profile_import=1`). Sent only for a Discord link; a server without the
// field ignores it (handoffStore.create reads named fields only) and makes the plain link, as before.
export async function startMobileOAuth(provider, intent = 'login', next = '/app', options = {}) {
  if (!INTENTS.includes(intent)) throw new Error('Unsupported sign-in intent');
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
  pending = { verifier, state, version, intent, provider, from, next: parseInternalDestination(next, import.meta.env?.VITE_MOBILE_SITE_ORIGIN) || '/app', expiresAt: Date.now() + 300_000,
    account: nativeSessionBoundary.account() };
  let data;
  // `version: 2` (release 2.2.15): this app understands the stop reasons and the link confirmation outcome.
  try { ({ data } = await axios.post('/rora/main/mobile-trial/attempt', { challenge, state, provider, intent, version: 2,
    ...(options?.profileImport === true && provider === 'discord' && intent === 'link' ? { profileImport: true } : {}) })); }
  catch (error) {
    const attempt = pending?.state === state ? pending : null;
    // An API from before `add_account` refuses the word: the add-account Log in then signs in as it did before.
    if (attempt && intent === 'add_account' && error?.response?.data?.code === 'mobile_intent_unsupported') {
      pending = null;
      return startMobileOAuth(provider, 'login', next, options);
    }
    if (attempt) { pending = null; forget(); settled(attempt, 'failed'); }
    // The server's own refusal (an unscreened signup, a signed-out link) in the web's vocabulary.
    throw Object.assign(new Error('Could not start system sign-in'), { oauthCode: redeemFailureCode(error, intent) });
  }
  if (!pending || pending.state !== state || !nativeSessionBoundary.current(version)) throw new Error('Sign-in was cancelled');
  pending.attempt = data.attempt;
  const url = new URL(data.browserUrl);
  // Kept for its five minutes only once the server attempt exists (release 2.2.16: survives process death).
  if (TOKEN.test(String(data.attempt))) remember(pending);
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
  let attempt = pending;
  // Release 2.2.16: a return delivered to a fresh process (Android ended Rora while the browser was in front)
  // finishes from the attempt kept in the app's own storage.
  if (!attempt) {
    const restored = kept();
    if (restored && restored.attempt === result.attempt && restored.state === result.state) attempt = pending = restored;
    else if (restored) return null;
  }
  // A return for some OTHER attempt (a late duplicate of an earlier one) must not disturb the one in progress.
  if (attempt && (attempt.attempt !== result.attempt || attempt.state !== result.state)) return null;
  // No attempt in progress or kept (it already finished, or it expired and was cleared): the web's expired sentence.
  if (!attempt) return failed(null, 'oauth_state_mismatch');
  clearTimeout(closeTimer); closeTimer = null;
  if (attempt.expiresAt <= Date.now() || !sameSession(attempt)) {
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
  forget();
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
  if (!sameSession(attempt)) return failed(attempt, attempt.intent === 'link' ? 'connect_session_lost' : 'oauth_failed');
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
  // 2.2.19n (N11): whether the signed-in account was added to this device (`deviceLink`), when the answer says.
  const deviceLink = ['linked', 'full', 'failed'].includes(data.deviceLink) ? { deviceLink: data.deviceLink } : {};
  return { outcome: 'login', userId: data.userId, next: attempt.next, ...deviceLink };
}
