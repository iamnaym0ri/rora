import { Capacitor } from '@capacitor/core';
import { RoraDevice } from './roraDevice.js';

// A browser/native flag alone is not proof of a device outage. Only combine
// fresh, independent observations when the request received no HTTP answer.
export async function readNetworkEvidence(error, {
  online = () => typeof navigator === 'undefined' || navigator.onLine !== false,
  native = () => Capacitor.isNativePlatform(),
  readPath = () => RoraDevice.networkPathStatus(),
} = {}) {
  if (error?.response || error?.code === 'ERR_CANCELED'
    || online() || !native()) return {};
  const started = performance.now();
  let timer;
  try {
    const path = await Promise.race([
      readPath(),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 1000); }),
    ]);
    return { confirmedOffline: performance.now() - started < 1000 && !online() && path?.noNetworkPath === true };
  } catch { return {}; }
  finally { clearTimeout(timer); }
}
