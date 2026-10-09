import { createRecoveryStore, attachRecoveryBoundary } from './recoveryStore.js';
import { nativeSessionBoundary as boundary } from './sessionBoundary.js';
import { isNativeTrial } from './native.js';
import { createDurableRecoveryStorage } from './durableRecoveryStorage.js';
let storage;
try { storage = globalThis.localStorage; } catch { /* storage unavailable */ }
if (isNativeTrial()) storage = createDurableRecoveryStorage({ storage, indexedDB: globalThis.indexedDB });
export const recoveryReady = storage?.ready || Promise.resolve(true);
export const recoveryStore = createRecoveryStore({ storage });
attachRecoveryBoundary(recoveryStore, boundary);
export function recoveryOwner(account) {
  const generation = boundary.capture();
  return () => boundary.current(generation) && String(boundary.account()) === String(account);
}
