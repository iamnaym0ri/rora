import { Capacitor, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import axios from '../axios.jsx';
import { parseOAuthReturn, parseInternalDestination } from './urlPolicy.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

const TrialAuth = registerPlugin('TrialAuth');
let pending = null;
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const randomToken = () => encode(crypto.getRandomValues(new Uint8Array(32)));
export async function cancelMobileOAuth() {
  const attempt = pending;
  pending = null;
  if (!attempt?.attempt) return;
  try { await axios.post('/rora/main/mobile-trial/cancel', { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier }); } catch { /* TTL bounds unreachable cancellation */ }
}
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
  pending = { verifier, state, version, intent, next: parseInternalDestination(next, import.meta.env.VITE_MOBILE_SITE_ORIGIN) || '/app', expiresAt: Date.now() + 300_000 };
  const { data } = await axios.post('/rora/main/mobile-trial/attempt', { challenge, state, provider, intent });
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
  catch { await cancelMobileOAuth(); throw new Error('Could not open system sign-in'); }
}
export async function finishMobileOAuth(value) {
  const result = parseOAuthReturn(value);
  if (!result) return null;
  const attempt = pending;
  if (!attempt || attempt.expiresAt <= Date.now() || attempt.attempt !== result.attempt || attempt.state !== result.state
    || !nativeSessionBoundary.current(attempt.version)) throw new Error('Sign-in expired. Start again in this app.');
  if (result.error) {
    await cancelMobileOAuth();
    throw new Error(attempt.intent === 'link'
      ? 'That provider account could not be confirmed. Try connecting it again.'
      : 'This account needs an additional browser step. Use password login for this trial.');
  }
  // Consume the local attempt before closing the browser (which emits finished).
  pending = null;
  let data;
  try {
    ({ data } = await axios.post('/rora/main/mobile-trial/redeem', { ...result, verifier: attempt.verifier }));
  } catch (error) {
    // A link conflict is a DECIDED outcome the person needs to read, not a
    // failed request: the server answers 409 with the same vocabulary the web
    // flow uses. Anything else is a real failure and still throws.
    const body = error?.response?.data;
    if (body?.outcome === 'link_proof') {
      await Browser.close().catch(() => {});
      return { outcome: 'link', result: body.result, provider: body.provider, already: false };
    }
    throw error;
  }
  if (!nativeSessionBoundary.current(attempt.version)) throw new Error('Account changed during sign-in');
  await Browser.close().catch(() => {});
  // A signup hands back a pending token and NO session. The account does not
  // exist until complete-profile succeeds, in this app session, so the caller
  // continues onboarding in the app rather than treating this as a login.
  if (data.outcome === 'signup_continuation') {
    return { outcome: 'signup', signupToken: data.signupToken, provider: data.provider, next: '/register/complete' };
  }
  // The provider matched, but a second factor is outstanding. No session
  // exists yet; the app carries the challenge and must still present the code.
  if (data.outcome === 'two_factor_continuation') {
    return { outcome: 'two_factor', userId: data.userId, next: attempt.next };
  }
  // A link changes no session at all. The caller refreshes its own view of the
  // connected providers; there is nothing to navigate to.
  if (data.outcome === 'link_proof') {
    return { outcome: 'link', result: data.result, provider: data.provider, already: data.already === true };
  }
  return { outcome: 'login', userId: data.userId, next: attempt.next };
}
