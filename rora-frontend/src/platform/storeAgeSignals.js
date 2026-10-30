import { Capacitor, registerPlugin } from '@capacitor/core';
import axios from '../axios.jsx';
import { isNativeTrial } from './native.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createAgeSignalReporter, normalizeStoreAgeSignal } from './storeAgeSignalClient.js';

const RoraAgeSignals = registerPlugin('RoraAgeSignals');
// iOS implements the same read() -> {signal} wire contract in its own territory.
export async function readStoreAgeSignal() {
  if (!isNativeTrial()) return null;
  const platform = Capacitor.getPlatform();
  if (!['android', 'ios'].includes(platform)) return null;
  const source = platform === 'android' ? 'google_play_age_signals' : 'apple_declared_age_range';
  let signal;
  try {
    signal = Capacitor.isPluginAvailable('RoraAgeSignals') ? (await RoraAgeSignals.read()).signal
      : { platform, source, status: 'unavailable', observedAt: new Date().toISOString() };
  } catch { signal = null; }
  return normalizeStoreAgeSignal(signal, platform);
}

// Sign-up includes the signal in its existing atomic request; no new account
// endpoint, local age decision, or persistent provider/install-ID cache.
export async function signupAgeSignal() {
  const generation = nativeSessionBoundary.capture();
  const ageSignal = await readStoreAgeSignal();
  if (!nativeSessionBoundary.current(generation)) throw new Error('Sign-up session changed. Please try again.');
  return ageSignal ? { ageSignal } : {};
}

let refreshUser = async () => {};
const reporter = createAgeSignalReporter({ boundary: nativeSessionBoundary, read: readStoreAgeSignal,
  post: (ageSignal, signal) => axios.post('/rora/main/account/age-signal', ageSignal, { signal, timeout: 10_000 }),
  refresh: () => refreshUser(),
});
export function retainSignupAgeSignal(response, signal) {
  // No success inferred from the removed 503 accountCreated shape. The existing
  // account boundary is already established by setAuthedUser at this point.
  if (response?.status !== 201 || response.data?.ageSignalPending !== true
    || response.data?.user?.eligibilityReviewRequired !== true) return false;
  return reporter.retainSignup(response.data.user.id, signal);
}
export function syncStoreAgeSignal(refresh) {
  if (!isNativeTrial()) return Promise.resolve('unsupported');
  refreshUser = refresh;
  return reporter.sync();
}
