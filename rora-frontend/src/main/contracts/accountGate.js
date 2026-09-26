/**
 * What a protected route renders for a given account state.
 *
 * `Protect` used to read `user | null` and treat every falsy user as
 * "signed out", which on a phone turned an unreachable backend into the login
 * screen. This is the one place that turns the account-state PROJECTION
 * (`accountState.js`) into a rendering decision, so the decision can be tested
 * without a DOM and every protected route reaches the same verdict.
 *
 * Nothing here grants access: `render` means "the server already said this
 * account is active" (or that it WAS, and the connection dropped — those bytes
 * are already on screen and nothing new can arrive), and every other kind is a
 * screen that names what the server said.
 */
import { ACCOUNT_STATUS } from "./accountState.js";

export const GATE = Object.freeze({
  /** No verdict yet. Show a loading state, never protected content. */
  LOADING: "loading",
  /** Render the protected route. `banner` may ask for an inline offline notice. */
  RENDER: "render",
  /** Cold start with no verdict: an offline screen with retry, NOT a sign-out. */
  OFFLINE: "offline",
  /** A named restriction the server returned. Show its screen. */
  RESTRICTED: "restricted",
  /** No session. Send to sign-in, carrying the pending destination. */
  REDIRECT: "redirect",
});

/**
 * @param {object} accountState — from `useAuth().accountState`
 * @param {object} context
 * @param {object|null} context.pendingOAuth — a stored OAuth intent, if any
 * @param {string} context.currentPath — where the person was trying to go
 * @param {string} context.sessionQuery — the `session` query value, if present
 */
export function resolveGateDecision(accountState, { pendingOAuth = null, currentPath = "/", sessionQuery = "" } = {}) {
  const status = accountState?.status || ACCOUNT_STATUS.RESOLVING;

  if (status === ACCOUNT_STATUS.RESOLVING) return { kind: GATE.LOADING };
  if (status === ACCOUNT_STATUS.ACTIVE) return { kind: GATE.RENDER, banner: null };

  if (status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE) {
    // Someone already signed in keeps their screen and gets an inline retry.
    // A cold start knows nothing, so it gets the offline screen instead —
    // and, critically, NOT the login page.
    if (accountState?.allowsProtectedContent && accountState?.user) return { kind: GATE.RENDER, banner: "offline" };
    return { kind: GATE.OFFLINE, code: accountState?.code || "transport_unavailable" };
  }

  if (status === ACCOUNT_STATUS.ANONYMOUS || status === ACCOUNT_STATUS.ACCOUNT_MISSING
    || status === ACCOUNT_STATUS.TWO_FACTOR_PENDING || status === ACCOUNT_STATUS.SIGNUP_INCOMPLETE) {
    if (pendingOAuth) {
      const params = new URLSearchParams({ error: "session_missing", oauth_bucket: "protect_guard_redirect" });
      if (pendingOAuth.trace) params.set("oauth_trace", pendingOAuth.trace);
      return { kind: GATE.REDIRECT, to: `/login?${params.toString()}`, next: pendingOAuth.next || currentPath, clearPendingOAuth: true };
    }
    const session = sessionQuery === "expired" ? "expired" : "true";
    return { kind: GATE.REDIRECT, to: `/login?session=${session}`, next: currentPath, clearPendingOAuth: false };
  }

  // suspended, banned, eligibility_review_required, pending_deletion,
  // legal_acceptance_required, birthday_required: a decided restriction. The
  // signed-in versions of the last three are owned by AuthProvider's own gates
  // and never reach here with a user; these are the cold-start shapes, where
  // the server refused /me with the code and there is no user to gate.
  return { kind: GATE.RESTRICTED, status, code: accountState?.code || null };
}
