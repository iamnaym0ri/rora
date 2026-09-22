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
 * `intent` is 'login' for an existing provider account, or 'signup' for a new
 * one. A signup needs the birthday screened in THIS app session first (the
 * ordinary /auth/signup/eligibility route): the browser leg has a session of
 * its own and the server refuses a signup attempt from an unscreened app.
 */
export async function startMobileOAuth(provider, intent = 'login', next = '/app') {
  if (!['login', 'signup'].includes(intent)) throw new Error('Unsupported sign-in intent');
  if (!['google', 'discord'].includes(provider)) throw new Error('Unsupported provider');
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
  if (result.error) { await cancelMobileOAuth(); throw new Error('This account needs an additional browser step. Use password login for this trial.'); }
  // Consume the local attempt before closing the browser (which emits finished).
  pending = null;
  const { data } = await axios.post('/rora/main/mobile-trial/redeem', { ...result, verifier: attempt.verifier });
  if (!nativeSessionBoundary.current(attempt.version)) throw new Error('Account changed during sign-in');
  await Browser.close().catch(() => {});
  // A signup hands back a pending token and NO session. The account does not
  // exist until complete-profile succeeds, in this app session, so the caller
  // continues onboarding in the app rather than treating this as a login.
  if (data.outcome === 'signup_continuation') {
    return { outcome: 'signup', signupToken: data.signupToken, provider: data.provider, next: '/register/complete' };
  }
  return { outcome: 'login', userId: data.userId, next: attempt.next };
}
