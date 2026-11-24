/**
 * 2.2.19z (#2704): the APNs host is learned per installation.
 *
 * The app reports no environment. A devicectl build's token is a sandbox
 * token, an App Store / TestFlight build's a production one, and each answers
 * `BadDeviceToken` on the other host. The dispatcher sends to the host that
 * last accepted the token (production when none has), retries the other host
 * ONCE on `BadDeviceToken`, logs the rule, and remembers what accepted.
 *
 * Exercised through the real `sendOne`, with fakes only at the boundary.
 * Run: node --test tests/pushApnsEnvironment.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { APNS_ENVIRONMENT_RULE, sendOne } from "../pushArch/pushDispatchService.js";
import { FAILURE_CLASS } from "../pushArch/pushContract.js";
import { logger } from "../shared/logger.js";

const INSTALLATION = "9f1c7c22-0000-4000-8000-0000000a2704";
const NAMESPACE = "com.rorasocial.app";
const ACCEPTED = (id) => ({ accepted: true, uncertain: false, messageId: id, failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null });
const BAD_DEVICE_TOKEN = { accepted: false, uncertain: false, messageId: null, failureClass: FAILURE_CLASS.INVALID_TOKEN, code: "BadDeviceToken", retryAfterSeconds: null, providerTimestampMs: null };
// 2.2.19z live (24 Nov): a sandbox-only APNs key on the production host. Apple answers 403; classified as configuration.
const BAD_ENVIRONMENT_KEY = { accepted: false, uncertain: false, messageId: null, failureClass: FAILURE_CLASS.CONFIGURATION, code: "BadEnvironmentKeyInToken", retryAfterSeconds: null, providerTimestampMs: null };

function iphone(overrides = {}) {
  return {
    installation_id: INSTALLATION, platform: "ios", provider: "apns", app_namespace: NAMESPACE,
    environment: "development", token_hash: "hash-1", token_updated_at: "2026-11-23T09:00:00Z",
    user_id: 11, attachment_revision: 4, notifications_enabled: true, disabled_at: null,
    expires_at: "2026-12-23T00:00:00Z", ...overrides,
  };
}

/** `answers`: what each host says, e.g. { production: BAD_DEVICE_TOKEN, development: ACCEPTED("d") }. */
function harness({ installationRow = iphone(), answers, rememberFails = false } = {}) {
  const calls = { sent: [], remembered: [], disabled: [], failed: [], completed: [], suppressed: [] };
  return {
    calls,
    deps: {
      db: null,
      now: () => Date.parse("2026-11-23T22:00:00Z"),
      providerStatus: () => ({
        enabled: true, environment: "development",
        apns: { ready: true, reason: null, appNamespace: NAMESPACE, topic: NAMESPACE },
        fcm: { ready: false, reason: "fcm_service_account_file_unset" },
        available: { ios: true, android: false },
      }),
      installationModel: {
        findByInstallationId: async () => installationRow,
        readToken: async () => "device-token-value",
        disableInstallation: async (args) => { calls.disabled.push(args); return {}; },
        noteFailure: async () => 1,
        rememberApnsEnvironment: async (args) => {
          if (rememberFails) throw Object.assign(new Error("write failed"), { code: "XX000" });
          calls.remembered.push(args); return true;
        },
      },
      deliveryModel: {
        readEventForDelivery: async () => ({ id: 9001, user_id: 11, created_at: "2026-11-23T21:59:00Z", event_type: "verse_member_joined", status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room", verseId: 77 } }),
        suppressDelivery: async (args) => { calls.suppressed.push(args); },
        failDelivery: async (args) => { calls.failed.push(args); return args.retryable ? "retry" : "failed"; },
        completeDelivery: async (args) => { calls.completed.push(args); },
      },
      authority: {
        ageStatus: async () => ({ minorMode: false }),
        checkCurrentEvent: async () => ({ ok: true }),
        getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }),
        isVerseNotificationEnabled: async () => ({ allowed: true, reason: null }),
        fetchActiveMembership: async () => ({ id: 1 }),
      },
      sendApns: async (args) => { calls.sent.push(args.environment); return answers[args.environment]; },
      sendFcm: async () => { throw new Error("not an Android test"); },
    },
  };
}

const DELIVERY = { id: 501, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "verseMembership", attempts: 1 };

function captureInfo() {
  const lines = [];
  const original = logger.info;
  logger.info = (fields, message) => { lines.push({ fields, message }); };
  return { lines, restore: () => { logger.info = original; } };
}

test("a new install (no environment) goes to production first; a production token is accepted there and remembered, with no retry", async () => {
  const h = harness({ answers: { production: ACCEPTED("prod-id"), development: BAD_DEVICE_TOKEN } });
  const log = captureInfo();
  try {
    assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  } finally { log.restore(); }
  assert.deepEqual(h.calls.sent, ["production"]);
  assert.deepEqual(h.calls.remembered, [{ installationId: INSTALLATION, tokenHash: "hash-1", environment: "production" }]);
  assert.equal(h.calls.completed[0].providerMessageId, "prod-id");
  assert.equal(log.lines.filter((l) => l.fields?.rule === APNS_ENVIRONMENT_RULE).length, 0);
});

test("a new install with a sandbox token: production answers BadDeviceToken, ONE retry on sandbox accepts, the rule is logged without the token, sandbox is remembered", async () => {
  const h = harness({ answers: { production: BAD_DEVICE_TOKEN, development: ACCEPTED("dev-id") } });
  const log = captureInfo();
  try {
    assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  } finally { log.restore(); }
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.deepEqual(h.calls.remembered, [{ installationId: INSTALLATION, tokenHash: "hash-1", environment: "development" }]);
  assert.equal(h.calls.disabled.length, 0, "the registration is not retired");
  assert.equal(h.calls.completed[0].providerMessageId, "dev-id");
  const ruled = log.lines.filter((l) => l.fields?.rule === APNS_ENVIRONMENT_RULE);
  assert.equal(ruled.length, 1);
  assert.deepEqual(
    { learned: ruled[0].fields.learned, refused: ruled[0].fields.refused, retried: ruled[0].fields.retried, accepted: ruled[0].fields.accepted },
    { learned: "none", refused: "production", retried: "development", accepted: true },
  );
  assert.ok(!JSON.stringify(ruled[0]).includes("device-token-value"), "no token in the log");
  assert.ok(!JSON.stringify(ruled[0]).includes(INSTALLATION), "no installation id in the log");
});

test("a remembered environment is used directly: no production attempt, nothing re-written", async () => {
  const h = harness({ installationRow: iphone({ apns_environment: "development" }), answers: { production: BAD_DEVICE_TOKEN, development: ACCEPTED("dev-id") } });
  assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  assert.deepEqual(h.calls.sent, ["development"]);
  assert.deepEqual(h.calls.remembered, []);
});

test("a remembered environment that fails later is re-learned (sandbox -> production, e.g. a store build replaced a devicectl build under the same token row)", async () => {
  const h = harness({ installationRow: iphone({ apns_environment: "development" }), answers: { production: ACCEPTED("prod-id"), development: BAD_DEVICE_TOKEN } });
  assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  assert.deepEqual(h.calls.sent, ["development", "production"]);
  assert.deepEqual(h.calls.remembered.map((r) => r.environment), ["production"]);
});

test("both hosts refuse: exactly one retry, then the registration is retired as any invalid token is; nothing remembered", async () => {
  const h = harness({ answers: { production: BAD_DEVICE_TOKEN, development: BAD_DEVICE_TOKEN } });
  const log = captureInfo();
  let outcome;
  try { outcome = await sendOne(DELIVERY, h.deps); } finally { log.restore(); }
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.equal(outcome.outcome, "failed");
  assert.equal(outcome.retiredInstallation, true);
  assert.equal(h.calls.disabled.length, 1);
  assert.equal(h.calls.disabled[0].reason, "BadDeviceToken");
  assert.deepEqual(h.calls.remembered, []);
  const ruled = log.lines.filter((l) => l.fields?.rule === APNS_ENVIRONMENT_RULE);
  assert.equal(ruled.length, 1);
  assert.equal(ruled[0].fields.accepted, false);
});

test("only BadDeviceToken or BadEnvironmentKeyInToken switches hosts: a transient failure is retried later on the same host, with no second send", async () => {
  const transient = { accepted: false, uncertain: false, messageId: null, failureClass: FAILURE_CLASS.TRANSIENT, code: "ServiceUnavailable", retryAfterSeconds: null, providerTimestampMs: null };
  const h = harness({ answers: { production: transient, development: ACCEPTED("dev-id") } });
  const outcome = await sendOne(DELIVERY, h.deps);
  assert.deepEqual(h.calls.sent, ["production"]);
  assert.equal(outcome.outcome, "retry");
  assert.deepEqual(h.calls.remembered, []);
});

test("a failed remember never fails the send: it was accepted, the next send learns again", async () => {
  const h = harness({ answers: { production: BAD_DEVICE_TOKEN, development: ACCEPTED("dev-id") }, rememberFails: true });
  assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.equal(h.calls.completed.length, 1);
});

test("the row's own environment (the deployment's partition) is unchanged by any of this: a row from another partition is still refused", async () => {
  const h = harness({ installationRow: iphone({ environment: "production" }), answers: { production: ACCEPTED("prod-id"), development: ACCEPTED("dev-id") } });
  const outcome = await sendOne(DELIVERY, h.deps);
  assert.deepEqual(outcome, { outcome: "suppressed", reason: "environment_mismatch" });
  assert.deepEqual(h.calls.sent, []);
});

test("2.2.19z live: a sandbox-only key on production (BadEnvironmentKeyInToken), ONE retry on sandbox accepts the sandbox token and sandbox is remembered", async () => {
  const h = harness({ answers: { production: BAD_ENVIRONMENT_KEY, development: ACCEPTED("dev-id") } });
  const log = captureInfo();
  try {
    assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  } finally { log.restore(); }
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.deepEqual(h.calls.remembered, [{ installationId: INSTALLATION, tokenHash: "hash-1", environment: "development" }]);
  assert.equal(h.calls.disabled.length, 0);
  assert.equal(h.calls.completed[0].providerMessageId, "dev-id");
  const ruled = log.lines.filter((l) => l.fields?.rule === APNS_ENVIRONMENT_RULE);
  assert.deepEqual({ refused: ruled[0].fields.refused, refusedCode: ruled[0].fields.refusedCode, retried: ruled[0].fields.retried, accepted: ruled[0].fields.accepted },
    { refused: "production", refusedCode: "BadEnvironmentKeyInToken", retried: "development", accepted: true });
});

test("a sandbox-only key and a PRODUCTION token (a store build): production refuses the key, sandbox calls the token bad; the registration is NOT retired, the key's failure is retried later", async () => {
  const h = harness({ answers: { production: BAD_ENVIRONMENT_KEY, development: BAD_DEVICE_TOKEN } });
  const outcome = await sendOne(DELIVERY, h.deps);
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.equal(outcome.outcome, "retry");
  assert.equal(outcome.reason, "BadEnvironmentKeyInToken");
  assert.equal(h.calls.disabled.length, 0, "a fault in Rora's key never retires a healthy token");
  assert.deepEqual(h.calls.remembered, []);
  assert.equal(h.calls.failed[0].code, "BadEnvironmentKeyInToken");
  assert.equal(h.calls.failed[0].retryable, true);
});

test("a production-only key and a sandbox token: production calls the token bad, sandbox refuses the key; not retired, retried later", async () => {
  const h = harness({ answers: { production: BAD_DEVICE_TOKEN, development: BAD_ENVIRONMENT_KEY } });
  const outcome = await sendOne(DELIVERY, h.deps);
  assert.deepEqual(h.calls.sent, ["production", "development"]);
  assert.equal(outcome.outcome, "retry");
  assert.equal(h.calls.disabled.length, 0);
  assert.deepEqual(h.calls.remembered, []);
});

test("a remembered sandbox host whose key later becomes production-only: sandbox refuses the key, production accepts, production is remembered", async () => {
  const h = harness({ installationRow: iphone({ apns_environment: "development" }), answers: { production: ACCEPTED("prod-id"), development: BAD_ENVIRONMENT_KEY } });
  assert.deepEqual(await sendOne(DELIVERY, h.deps), { outcome: "accepted" });
  assert.deepEqual(h.calls.sent, ["development", "production"]);
  assert.deepEqual(h.calls.remembered.map((r) => r.environment), ["production"]);
});
