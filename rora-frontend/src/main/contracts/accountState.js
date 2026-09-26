/**
 * Account State Contract — the one name for "where this account stands"
 *
 * This is a PROJECTION, not a second authority. Every status below is a name
 * for a decision the server already made and already returned a code for:
 * `requireAuth` (middlewares/requireAuth.js) answers 401 `unauthorized` /
 * `session_user_missing`, 403 `eligibility_review_required` /
 * `account_pending_deletion` / `legal_acceptance_required` / `birthday_required`
 * / `account_suspended` / `account_banned`, and 503 `account_status_unavailable`.
 * Nothing here decides access; it decides which screen truthfully describes the
 * server's answer.
 *
 * Why it exists: `AuthProvider` used to expose only `user | null` plus a handful
 * of derived booleans, so any surface that wanted to render "suspended" versus
 * "offline" versus "signed out" had to re-derive authorization itself. Phase 3
 * renders from `status` and never re-implements a gate.
 *
 * The load-bearing distinction is BACKEND_UNAVAILABLE. A phone cold-starts
 * offline routinely. A transport failure is not a logout: the state keeps the
 * last known account and is retryable, and the caller must not clear the
 * session on it.
 */

export const ACCOUNT_STATUS = Object.freeze({
  /** No authoritative answer yet. Show nothing protected. */
  RESOLVING: "resolving",
  /** The server said there is no session. */
  ANONYMOUS: "anonymous",
  /** Fully usable. */
  ACTIVE: "active",
  /** We could not reach a verdict. NOT a logout — retry, keep the session. */
  BACKEND_UNAVAILABLE: "backend_unavailable",
  /** Password accepted, challenge outstanding. Never an authenticated session. */
  TWO_FACTOR_PENDING: "two_factor_pending",
  /** Provider/password signup began but required gates are unfinished. */
  SIGNUP_INCOMPLETE: "signup_incomplete",
  /** Server demands a birthday before protected content. */
  BIRTHDAY_REQUIRED: "birthday_required",
  /** Current legal documents are unaccepted. */
  LEGAL_ACCEPTANCE_REQUIRED: "legal_acceptance_required",
  /** Age/eligibility needs human review. */
  ELIGIBILITY_REVIEW_REQUIRED: "eligibility_review_required",
  /** Deletion scheduled; recoverable until the purge deadline. */
  PENDING_DELETION: "pending_deletion",
  /** Temporary moderation removal. */
  SUSPENDED: "suspended",
  /** Permanent moderation removal. */
  BANNED: "banned",
  /** Session referenced an account that no longer exists. */
  ACCOUNT_MISSING: "account_missing",
});

/**
 * What a surface may offer in each state. Advisory for presentation only —
 * offering an action never grants it; the server re-checks on every call.
 */
export const ACCOUNT_ACTION = Object.freeze({
  SIGN_IN: "sign_in",
  RETRY: "retry",
  ACCEPT_LEGAL: "accept_legal",
  ENTER_BIRTHDAY: "enter_birthday",
  ENTER_CODE: "enter_code",
  COMPLETE_SIGNUP: "complete_signup",
  RESTORE_ACCOUNT: "restore_account",
  APPEAL: "appeal",
  CONTACT_SUPPORT: "contact_support",
  SIGN_OUT: "sign_out",
});

const ACTIONS_BY_STATUS = Object.freeze({
  [ACCOUNT_STATUS.RESOLVING]: [],
  [ACCOUNT_STATUS.ANONYMOUS]: [ACCOUNT_ACTION.SIGN_IN],
  [ACCOUNT_STATUS.ACTIVE]: [],
  [ACCOUNT_STATUS.BACKEND_UNAVAILABLE]: [ACCOUNT_ACTION.RETRY],
  [ACCOUNT_STATUS.TWO_FACTOR_PENDING]: [ACCOUNT_ACTION.ENTER_CODE, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.SIGNUP_INCOMPLETE]: [ACCOUNT_ACTION.COMPLETE_SIGNUP, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.BIRTHDAY_REQUIRED]: [ACCOUNT_ACTION.ENTER_BIRTHDAY, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED]: [ACCOUNT_ACTION.ACCEPT_LEGAL, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED]: [ACCOUNT_ACTION.CONTACT_SUPPORT, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.PENDING_DELETION]: [ACCOUNT_ACTION.RESTORE_ACCOUNT, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.SUSPENDED]: [ACCOUNT_ACTION.APPEAL, ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.BANNED]: [ACCOUNT_ACTION.SIGN_OUT],
  [ACCOUNT_STATUS.ACCOUNT_MISSING]: [ACCOUNT_ACTION.SIGN_IN],
});

/** Only ACTIVE may render protected content. Everything else suspends it. */
export function allowsProtectedContent(status) {
  return status === ACCOUNT_STATUS.ACTIVE;
}

/**
 * States where the session is gone and the client should drop account-scoped
 * state. BACKEND_UNAVAILABLE is deliberately absent: we do not know, so we keep
 * what we have and retry.
 */
export function clearsAccountScope(status) {
  return status === ACCOUNT_STATUS.ANONYMOUS || status === ACCOUNT_STATUS.ACCOUNT_MISSING;
}

/** A state the caller should retry rather than treat as final. */
export function isRetryable(status) {
  return status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE;
}

const CODE_TO_STATUS = Object.freeze({
  not_authenticated: ACCOUNT_STATUS.ANONYMOUS,
  unauthorized: ACCOUNT_STATUS.ANONYMOUS,
  session_user_missing: ACCOUNT_STATUS.ACCOUNT_MISSING,
  eligibility_review_required: ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED,
  account_pending_deletion: ACCOUNT_STATUS.PENDING_DELETION,
  legal_acceptance_required: ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED,
  birthday_required: ACCOUNT_STATUS.BIRTHDAY_REQUIRED,
  account_suspended: ACCOUNT_STATUS.SUSPENDED,
  account_banned: ACCOUNT_STATUS.BANNED,
  account_status_unavailable: ACCOUNT_STATUS.BACKEND_UNAVAILABLE,
});

/**
 * Classify a failed auth-bearing response.
 *
 * A request that never got a response (offline, DNS, TLS, timeout, abort) and
 * any 5xx are BACKEND_UNAVAILABLE. A 401/403 carries a code we already own. An
 * unrecognised 403 is treated as a restriction we cannot name rather than as a
 * logout, because silently signing someone out on an unknown restriction is the
 * worse failure.
 */
export function classifyAuthFailure(error) {
  const response = error?.response;
  if (!response) {
    return { status: ACCOUNT_STATUS.BACKEND_UNAVAILABLE, code: "transport_unavailable" };
  }
  const httpStatus = Number(response.status || 0);
  const code = String(response.data?.code || "").trim().toLowerCase();

  if (httpStatus >= 500 || httpStatus === 0) {
    return { status: ACCOUNT_STATUS.BACKEND_UNAVAILABLE, code: code || "backend_error" };
  }
  if (httpStatus === 429) {
    return { status: ACCOUNT_STATUS.BACKEND_UNAVAILABLE, code: code || "rate_limited" };
  }
  const mapped = CODE_TO_STATUS[code];
  if (mapped) return { status: mapped, code };
  if (httpStatus === 401) return { status: ACCOUNT_STATUS.ANONYMOUS, code: code || "not_authenticated" };
  if (httpStatus === 403) {
    return { status: ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED, code: code || "account_restricted" };
  }
  return { status: ACCOUNT_STATUS.BACKEND_UNAVAILABLE, code: code || "unexpected_response" };
}

/**
 * Build the single account state from the signals AuthProvider already holds.
 *
 * `probe` is the outcome of the last authoritative call:
 *   { settled: false }                        — still asking
 *   { settled: true, user }                   — /me returned an account
 *   { settled: true, failure: <axios error> } — /me failed
 *
 * Gate inputs (`legalStatus`, `birthdayRequired`) are the same values the
 * server already sent; they are read, never recomputed.
 */
export function resolveAccountState({
  probe = { settled: false },
  legalStatus = null,
  legalKnown = false,
  twoFactorPending = false,
  signupPending = false,
} = {}) {
  const build = (status, extra = {}) => ({
    status,
    actions: ACTIONS_BY_STATUS[status] || [],
    allowsProtectedContent: allowsProtectedContent(status),
    retryable: isRetryable(status),
    user: null,
    code: null,
    pendingDeletion: null,
    ...extra,
  });

  // A challenge outstanding in this tab outranks everything: the server has not
  // issued a session yet, so there is nothing else to describe.
  if (twoFactorPending) return build(ACCOUNT_STATUS.TWO_FACTOR_PENDING);
  if (signupPending) return build(ACCOUNT_STATUS.SIGNUP_INCOMPLETE);

  if (!probe?.settled) return build(ACCOUNT_STATUS.RESOLVING);

  if (probe.failure) {
    const { status, code } = classifyAuthFailure(probe.failure);
    const data = probe.failure?.response?.data || {};
    // A backend we could not reach tells us nothing about the account, so the
    // last known user survives for the retry.
    const lastKnown = status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE ? (probe.lastKnownUser || null) : null;
    return build(status, {
      code,
      user: lastKnown,
      // Someone already signed in, whose connection then dropped, keeps the
      // screen they were on: those bytes were authorized and delivered before
      // the blip, and no new ones can arrive while the backend is unreachable.
      // A COLD START is the opposite case — nothing is known, so nothing shows.
      allowsProtectedContent: Boolean(lastKnown),
      pendingDeletion: data.pendingDeletion || null,
      suspendedUntil: data.suspended_until || null,
      appealEligible: data.appeal_eligible === true,
    });
  }

  const user = probe.user || null;
  if (!user) return build(ACCOUNT_STATUS.ANONYMOUS);

  // Signed in. The remaining gates mirror what requireAuth would answer on the
  // next protected call, so the UI does not have to provoke a 403 to find out.
  if (legalStatus?.pendingDeletion) {
    return build(ACCOUNT_STATUS.PENDING_DELETION, { user, pendingDeletion: legalStatus.pendingDeletion });
  }
  if (user.birthdayRequired) return build(ACCOUNT_STATUS.BIRTHDAY_REQUIRED, { user });
  if (!legalKnown) return build(ACCOUNT_STATUS.RESOLVING, { user });
  if (legalStatus?.acceptedAll !== true) {
    return build(ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED, { user });
  }
  return build(ACCOUNT_STATUS.ACTIVE, { user });
}
