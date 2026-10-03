/**
 * Notification account boundaries (contract r5 §8), unit level.
 *
 *   - the binding route answers what a client needs after its web session ends;
 *   - a registration records which session registered the installation;
 *   - logout detaches this session's device through a third carrier, the
 *     installation's own session_ref, even when the other two are lost.
 *
 * The SQL side (isdistinct write, revoke-one-session detach) is proved against
 * real Postgres + PostgREST in pushNotificationsV2.pgproof.mjs.
 *
 * Run: node --test tests/pushAccountBoundaries.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SESSION_SECRET = process.env.SESSION_SECRET || "unit-test-session-secret-not-a-real-one";
const credential = await import("../pushArch/pushDisplayCredential.js");
const routes = await import("../pushArch/pushDisplayService.js");
const registration = await import("../pushArch/pushRegistrationService.js");
const { sessionRowKey } = await import("../roraArch/services/protectedSessionStore.js");

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";
const NOW = Date.parse("2026-10-03T03:00:00Z");
const row = (overrides = {}) => ({
  installation_id: INSTALLATION, user_id: 30, attachment_revision: 9, disabled_at: null,
  expires_at: "2026-12-30T00:00:00Z", notifications_enabled: true, ...overrides,
});

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: undefined, headersSent: false };
  res.set = (k, v) => { res.headers[k.toLowerCase()] = v; return res; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; res.headersSent = true; return res; };
  res.end = () => { res.headersSent = true; return res; };
  return res;
}
const bearer = (token) => ({ headers: { authorization: `Bearer ${token}` }, query: {}, get(name) { return this.headers[name.toLowerCase()]; } });
const deps = ({ installation = row(), stored = 2, eligible = true } = {}) => ({
  installationModel: { findByInstallationId: async () => installation },
  readStoredProtocol: async () => stored,
  rateLimit: async () => ({ allowed: true }),
  accountEligible: async () => eligible,
  now: () => NOW,
});
const token = (installation = row(), now = NOW) => credential.issueDisplayCredential({ installation, now }).credential;

test("binding route: active while the binding holds, with the credential's expiry", async () => {
  const res = fakeRes();
  await routes.getDisplayBinding(deps())(bearer(token()), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { v: 2, status: "active", expiresAt: new Date(NOW + 30 * 86400_000).toISOString() });
  assert.equal(res.headers["cache-control"], "private, no-store, max-age=0, must-revalidate");
});

test("binding route: every revocation class answers credential_revoked, and nothing else leaks", async () => {
  const cases = {
    logoutOrSwitchOrRevoke: deps({ installation: row({ attachment_revision: 10 }) }),
    reattachedToAnotherAccount: deps({ installation: row({ user_id: 28, attachment_revision: 10 }) }),
    detached: deps({ installation: row({ user_id: null, attachment_revision: 10 }) }),
    deleted: deps({ installation: null }),
    downgraded: deps({ stored: 1 }),
    restrictedOrDeletionPending: deps({ eligible: false }),
  };
  for (const [name, d] of Object.entries(cases)) {
    const res = fakeRes();
    await routes.getDisplayBinding(d)(bearer(token()), res);
    assert.deepEqual([res.statusCode, res.body], [401, { code: "credential_revoked" }], name);
  }
});

test("binding route: an expired or forged credential is not a revocation", async () => {
  const expired = fakeRes();
  await routes.getDisplayBinding(deps())(bearer(token(row(), NOW - 31 * 86400_000)), expired);
  assert.deepEqual([expired.statusCode, expired.body.code], [401, "credential_expired"]);
  const forged = fakeRes();
  await routes.getDisplayBinding(deps())(bearer("rpd1.nope.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), forged);
  assert.deepEqual([forged.statusCode, forged.body.code], [401, "credential_invalid"]);
});

test("a successful registration records the registering session's row key, never the id", async () => {
  const calls = [];
  const d = { installationModel: { recordSessionRef: async (args) => { calls.push(args); return true; } } };
  const ok = { status: 200, body: { registration: { installationId: INSTALLATION } } };
  assert.equal(await registration.rememberSessionRef({ result: ok, userId: 30, sessionId: "raw-session-id-123" }, d), true);
  assert.deepEqual(calls, [{ installationId: INSTALLATION, userId: 30, sessionRef: sessionRowKey("raw-session-id-123") }]);
  assert.notEqual(calls[0].sessionRef, "raw-session-id-123");

  assert.equal(await registration.rememberSessionRef({ result: { status: 409, body: {} }, userId: 30, sessionId: "s" }, d), false, "a failed registration records nothing");
  const failing = { installationModel: { recordSessionRef: async () => { throw Object.assign(new Error("down"), { code: "08006" }); } } };
  assert.equal(await registration.rememberSessionRef({ result: ok, userId: 30, sessionId: "s" }, failing), false, "never fails the registration");
});

test("logout detaches this session's device by session_ref even when both other carriers are lost", async () => {
  const detachCalls = [];
  const d = {
    installationModel: {
      findByInstallationId: async () => null,
      detachForSessionRefs: async (args) => { detachCalls.push(args); return 1; },
    },
  };
  const result = await registration.detachSessionInstallation({ userId: 30, session: {}, sessionId: "raw-session-id-123", cookieValue: null }, d);
  assert.deepEqual(result, { detached: true });
  assert.deepEqual(detachCalls, [{ userId: 30, sessionRefs: [sessionRowKey("raw-session-id-123")], reason: "logout" }]);

  const browser = await registration.detachSessionInstallation({ userId: 30, session: {}, sessionId: "browser", cookieValue: null }, {
    installationModel: { findByInstallationId: async () => null, detachForSessionRefs: async () => 0 },
  });
  assert.deepEqual(browser, { detached: false }, "a browser session registered nothing and detaches nothing");

  const noUser = await registration.detachSessionInstallation({ userId: null, session: {}, sessionId: "x" }, d);
  assert.deepEqual(noUser, { detached: false });
});
