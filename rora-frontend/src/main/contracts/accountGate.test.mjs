import test from "node:test";
import assert from "node:assert/strict";
import { resolveAccountState, ACCOUNT_STATUS } from "./accountState.js";
import { resolveGateDecision, GATE } from "./accountGate.js";

const transportFailure = { request: {}, response: undefined };
const failure = (status, code, extra = {}) => ({ response: { status, data: { code, ...extra } } });

test("an unresolved probe renders a loading state, never content and never login", () => {
  const state = resolveAccountState({ probe: { settled: false } });
  assert.deepEqual(resolveGateDecision(state), { kind: GATE.LOADING });
});

test("an active account renders the route with no banner", () => {
  const state = resolveAccountState({
    probe: { settled: true, user: { id: 7 } }, legalStatus: { acceptedAll: true }, legalKnown: true,
  });
  assert.deepEqual(resolveGateDecision(state), { kind: GATE.RENDER, banner: null });
});

test("a COLD START that cannot reach the backend is an offline screen, not a sign-out", () => {
  const state = resolveAccountState({ probe: { settled: true, failure: transportFailure, lastKnownUser: null } });
  assert.equal(state.status, ACCOUNT_STATUS.BACKEND_UNAVAILABLE);
  const decision = resolveGateDecision(state, { currentPath: "/main/feed" });
  assert.equal(decision.kind, GATE.OFFLINE);
  assert.equal(decision.code, "transport_unavailable");
});

test("a WARM session that loses the backend keeps its screen and gets an inline retry", () => {
  const state = resolveAccountState({ probe: { settled: true, failure: transportFailure, lastKnownUser: { id: 7 } } });
  assert.equal(state.allowsProtectedContent, true);
  assert.deepEqual(resolveGateDecision(state), { kind: GATE.RENDER, banner: "offline" });
});

test("a 5xx and a 429 are both unavailable, not restrictions", () => {
  for (const f of [failure(503, "account_status_unavailable"), failure(500, ""), failure(429, "rate_limited")]) {
    const state = resolveAccountState({ probe: { settled: true, failure: f, lastKnownUser: null } });
    assert.equal(resolveGateDecision(state).kind, GATE.OFFLINE, JSON.stringify(f.response));
  }
});

test("no session redirects to sign-in and carries the destination", () => {
  const state = resolveAccountState({ probe: { settled: true, user: null } });
  const decision = resolveGateDecision(state, { currentPath: "/verse/reading-room/feed" });
  assert.equal(decision.kind, GATE.REDIRECT);
  assert.equal(decision.to, "/login?session=true");
  assert.equal(decision.next, "/verse/reading-room/feed");
  assert.equal(decision.clearPendingOAuth, false);
});

test("an expired session says so on the way to sign-in", () => {
  const state = resolveAccountState({ probe: { settled: true, failure: failure(401, "not_authenticated") } });
  const decision = resolveGateDecision(state, { currentPath: "/settings", sessionQuery: "expired" });
  assert.equal(decision.to, "/login?session=expired");
});

test("a session that names a deleted account goes to sign-in, not to an offline screen", () => {
  const state = resolveAccountState({ probe: { settled: true, failure: failure(401, "session_user_missing") } });
  assert.equal(state.status, ACCOUNT_STATUS.ACCOUNT_MISSING);
  assert.equal(resolveGateDecision(state).kind, GATE.REDIRECT);
});

test("a pending OAuth intent redirects with the guard bucket and asks for the intent to be cleared", () => {
  const state = resolveAccountState({ probe: { settled: true, user: null } });
  const decision = resolveGateDecision(state, { pendingOAuth: { trace: "t1", next: "/main/verses" }, currentPath: "/app" });
  assert.equal(decision.kind, GATE.REDIRECT);
  assert.match(decision.to, /error=session_missing/);
  assert.match(decision.to, /oauth_trace=t1/);
  assert.equal(decision.next, "/main/verses");
  assert.equal(decision.clearPendingOAuth, true);
});

test("every named restriction becomes a restricted screen that keeps its code", () => {
  const cases = [
    [failure(403, "account_suspended", { suspended_until: "2026-10-01T00:00:00Z", appeal_eligible: true }), ACCOUNT_STATUS.SUSPENDED],
    [failure(403, "account_banned"), ACCOUNT_STATUS.BANNED],
    [failure(403, "eligibility_review_required"), ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED],
    [failure(403, "account_pending_deletion", { pendingDeletion: { status: "pending" } }), ACCOUNT_STATUS.PENDING_DELETION],
    [failure(403, "legal_acceptance_required"), ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED],
    [failure(403, "birthday_required"), ACCOUNT_STATUS.BIRTHDAY_REQUIRED],
    [failure(403, "something_new"), ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED],
  ];
  for (const [f, expected] of cases) {
    const state = resolveAccountState({ probe: { settled: true, failure: f } });
    assert.equal(state.status, expected, f.response.data.code);
    const decision = resolveGateDecision(state);
    assert.equal(decision.kind, GATE.RESTRICTED, f.response.data.code);
    assert.equal(decision.status, expected);
  }
});

test("a two-factor challenge or an unfinished signup is not protected content", () => {
  for (const flags of [{ twoFactorPending: true }, { signupPending: true }]) {
    const state = resolveAccountState({ probe: { settled: true, user: null }, ...flags });
    assert.equal(resolveGateDecision(state).kind, GATE.REDIRECT);
  }
});
