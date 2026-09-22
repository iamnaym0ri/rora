import test from "node:test";
import assert from "node:assert/strict";

import {
  ACCOUNT_STATUS,
  ACCOUNT_ACTION,
  classifyAuthFailure,
  resolveAccountState,
  allowsProtectedContent,
  clearsAccountScope,
  isRetryable,
} from "./accountState.js";

/** An axios-shaped rejection. `response: undefined` is a transport failure. */
const httpError = (status, data) => ({ response: { status, data } });
const transportError = () => Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });

const settledUser = (user) => ({ settled: true, user });
const settledFailure = (failure, lastKnownUser = null) => ({ settled: true, failure, lastKnownUser });

const acceptedLegal = { acceptedAll: true, pendingDeletion: null };
const activeInput = { probe: settledUser({ id: 7 }), legalStatus: acceptedLegal, legalKnown: true };

test("an unreachable backend is not a logout", () => {
  const state = resolveAccountState({ ...activeInput, probe: settledFailure(transportError(), { id: 7 }) });

  assert.equal(state.status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE);
  assert.equal(state.retryable, true);
  assert.equal(clearsAccountScope(state.status), false, "account-scoped state must survive an unreachable backend");
  assert.deepEqual(state.user, { id: 7 }, "the last known account is kept for the retry");
  assert.deepEqual(state.actions, [ACCOUNT_ACTION.RETRY]);
});

test("a connection that drops mid-session does not blank the screen", () => {
  // Already signed in, then the connection went. Those bytes were authorized
  // and delivered before the blip, and no new ones can arrive while the
  // backend is unreachable, so hiding them buys nothing and costs the session.
  const midSession = resolveAccountState({ ...activeInput, probe: settledFailure(transportError(), { id: 7 }) });
  assert.equal(midSession.allowsProtectedContent, true);

  // A cold start is the opposite case: nothing is known, so nothing shows.
  const coldStart = resolveAccountState({ probe: settledFailure(transportError(), null) });
  assert.equal(coldStart.status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE);
  assert.equal(coldStart.allowsProtectedContent, false, "an unknown account must never reveal protected content");
  assert.equal(coldStart.user, null);
});

test("the server's own unavailable code maps to the same retryable state", () => {
  const state = resolveAccountState({
    probe: settledFailure(httpError(503, { code: "account_status_unavailable" })),
  });
  assert.equal(state.status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE);
  assert.equal(isRetryable(state.status), true);
});

test("only an actual 401 signs the account out", () => {
  const anonymous = resolveAccountState({ probe: settledFailure(httpError(401, { code: "not_authenticated" })) });
  assert.equal(anonymous.status, ACCOUNT_STATUS.ANONYMOUS);
  assert.equal(clearsAccountScope(anonymous.status), true);
  assert.equal(anonymous.user, null, "a decisive 401 drops the account");

  const missing = resolveAccountState({ probe: settledFailure(httpError(401, { code: "session_user_missing" })) });
  assert.equal(missing.status, ACCOUNT_STATUS.ACCOUNT_MISSING);
  assert.equal(clearsAccountScope(missing.status), true);
});

test("a 5xx or a rate limit is never mistaken for a sign-out", () => {
  for (const status of [500, 502, 503, 504, 429]) {
    const state = resolveAccountState({ probe: settledFailure(httpError(status, {})) });
    assert.equal(state.status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE, `HTTP ${status}`);
    assert.equal(clearsAccountScope(state.status), false, `HTTP ${status} must not clear the account`);
  }
});

test("an unrecognised restriction is a restriction, not a logout", () => {
  const state = resolveAccountState({ probe: settledFailure(httpError(403, { code: "some_future_gate" })) });
  assert.notEqual(state.status, ACCOUNT_STATUS.ANONYMOUS);
  assert.equal(state.allowsProtectedContent, false);
  assert.equal(state.code, "some_future_gate", "the server's code survives for the report");
});

test("each restriction code keeps its own identity and payload", () => {
  const suspended = resolveAccountState({
    probe: settledFailure(httpError(403, { code: "account_suspended", suspended_until: "2026-10-01T00:00:00Z", appeal_eligible: true })),
  });
  assert.equal(suspended.status, ACCOUNT_STATUS.SUSPENDED);
  assert.equal(suspended.suspendedUntil, "2026-10-01T00:00:00Z");
  assert.equal(suspended.appealEligible, true);
  assert.ok(suspended.actions.includes(ACCOUNT_ACTION.APPEAL));

  const banned = resolveAccountState({ probe: settledFailure(httpError(403, { code: "account_banned", appeal_eligible: false })) });
  assert.equal(banned.status, ACCOUNT_STATUS.BANNED);
  assert.equal(banned.actions.includes(ACCOUNT_ACTION.APPEAL), false, "a ban offers no appeal action");

  const eligibility = resolveAccountState({ probe: settledFailure(httpError(403, { code: "eligibility_review_required" })) });
  assert.equal(eligibility.status, ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED);

  const deletion = resolveAccountState({
    probe: settledFailure(httpError(403, { code: "account_pending_deletion", pendingDeletion: { status: "pending", purgeAfter: "2026-10-20" } })),
  });
  assert.equal(deletion.status, ACCOUNT_STATUS.PENDING_DELETION);
  assert.equal(deletion.pendingDeletion.purgeAfter, "2026-10-20");
  assert.ok(deletion.actions.includes(ACCOUNT_ACTION.RESTORE_ACCOUNT));
});

test("a pending challenge is never an authenticated session", () => {
  const state = resolveAccountState({ ...activeInput, twoFactorPending: true });
  assert.equal(state.status, ACCOUNT_STATUS.TWO_FACTOR_PENDING);
  assert.equal(state.allowsProtectedContent, false, "a challenge outranks a settled /me");
  assert.equal(state.user, null);
});

test("an unfinished signup does not reach protected content", () => {
  const state = resolveAccountState({ ...activeInput, signupPending: true });
  assert.equal(state.status, ACCOUNT_STATUS.SIGNUP_INCOMPLETE);
  assert.equal(state.allowsProtectedContent, false);
});

test("gates are read from the server's answer, in the order requireAuth applies them", () => {
  const deletion = resolveAccountState({
    probe: settledUser({ id: 7, birthdayRequired: true }),
    legalStatus: { acceptedAll: false, pendingDeletion: { status: "pending" } },
    legalKnown: true,
  });
  assert.equal(deletion.status, ACCOUNT_STATUS.PENDING_DELETION, "recovery outranks the other gates");

  const birthday = resolveAccountState({
    probe: settledUser({ id: 7, birthdayRequired: true }),
    legalStatus: { acceptedAll: false },
    legalKnown: true,
  });
  assert.equal(birthday.status, ACCOUNT_STATUS.BIRTHDAY_REQUIRED, "birthday precedes legal");

  const legal = resolveAccountState({
    probe: settledUser({ id: 7 }),
    legalStatus: { acceptedAll: false },
    legalKnown: true,
  });
  assert.equal(legal.status, ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED);
  assert.ok(legal.actions.includes(ACCOUNT_ACTION.ACCEPT_LEGAL));
});

test("an outstanding legal answer is not evidence that acceptance is missing", () => {
  const state = resolveAccountState({ probe: settledUser({ id: 7 }), legalStatus: null, legalKnown: false });
  assert.equal(state.status, ACCOUNT_STATUS.RESOLVING);
  assert.equal(state.allowsProtectedContent, false);
});

test("only a fully cleared account renders protected content", () => {
  const state = resolveAccountState(activeInput);
  assert.equal(state.status, ACCOUNT_STATUS.ACTIVE);
  assert.equal(state.allowsProtectedContent, true);
  assert.deepEqual(state.actions, []);

  for (const status of Object.values(ACCOUNT_STATUS)) {
    assert.equal(
      allowsProtectedContent(status),
      status === ACCOUNT_STATUS.ACTIVE,
      `${status} must not reveal protected content`,
    );
  }
});

test("an unsettled probe reveals nothing", () => {
  const state = resolveAccountState({});
  assert.equal(state.status, ACCOUNT_STATUS.RESOLVING);
  assert.equal(state.allowsProtectedContent, false);
  assert.deepEqual(state.actions, []);
});

test("classifyAuthFailure separates transport from verdict", () => {
  assert.equal(classifyAuthFailure(transportError()).status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE);
  assert.equal(classifyAuthFailure(transportError()).code, "transport_unavailable");
  assert.equal(classifyAuthFailure(httpError(401, {})).status, ACCOUNT_STATUS.ANONYMOUS);
  assert.equal(classifyAuthFailure(httpError(403, { code: "legal_acceptance_required" })).status, ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED);
});
