// No persistent credential/draft store. Outstanding work is scoped to one account.
export function createSessionBoundary() {
  let generation = 0;
  let account = null;
  const cleanups = new Set();
  const observers = new Set();
  return {
    capture: () => generation,
    current: version => version === generation,
    onReset(callback) { observers.add(callback); return () => observers.delete(callback); },
    register(cleanup) { cleanups.add(cleanup); return () => cleanups.delete(cleanup); },
    // `reason` says why (Auth.jsx): "logout", "signed_in", "account_change",
    // "session_expired" (the server's idle-expiry 440), "unauthenticated" (a
    // 401 it does not explain), "account_missing", "restricted", "signed_out".
    reset(nextAccount = null, { reason = null } = {}) {
      const previousAccount = account;
      generation += 1;
      account = nextAccount;
      for (const cleanup of cleanups) { try { cleanup(); } catch { /* continue clearing the boundary */ } }
      cleanups.clear();
      for (const callback of observers) { try { callback({ previousAccount, nextAccount: account, generation, reason }); } catch { /* keep clearing */ } }
    },
    account: () => account,
  };
}
export const nativeSessionBoundary = createSessionBoundary();

// A React remount alone cannot retire module-scoped recipe draft caches. Drop
// the entire bundled document when leaving an established account. Cookies stay
// HttpOnly and the next document verifies its own session through /me.
export function accountDocumentDestination(previousAccount, nextAccount) {
  if (!previousAccount || String(previousAccount) === String(nextAccount || '')) return null;
  return nextAccount ? '/app' : '/login';
}
