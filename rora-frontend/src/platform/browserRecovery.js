import { createRecoveryStore, attachRecoveryBoundary } from './recoveryStore.js';
import { nativeSessionBoundary as boundary } from './sessionBoundary.js';
let storage;
try { storage = globalThis.localStorage; } catch { /* storage unavailable */ }
export const recoveryStore = createRecoveryStore({ storage });
attachRecoveryBoundary(recoveryStore, boundary);
export function recoveryOwner(account) {
  const generation = boundary.capture();
  return () => boundary.current(generation) && String(boundary.account()) === String(account);
}
