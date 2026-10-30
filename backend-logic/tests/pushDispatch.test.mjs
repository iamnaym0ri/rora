/**
 * Enqueue and dispatch behaviour, against injected dependencies.
 *
 * These are the decisions that cannot be checked by reading: whether a
 * notification queued for account A can reach account B, whether a preference
 * changed after enqueue is honoured, whether a lookup that FAILED causes a
 * retry rather than a speculative send. Every one is exercised through the
 * real `sendOne` / `enqueueForInboxEvent`, with fakes only at the boundary.
 *
 * Run: node --test tests/pushDispatch.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  accountCategoryEnabled, accountPushEnabled, enqueueForInboxEvent,
  evaluateEligibility, runDispatchPass, sendOne,
} from "../pushArch/pushDispatchService.js";
import { FAILURE_CLASS } from "../pushArch/pushContract.js";

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";

function installation(overrides = {}) {
  return {
    installation_id: INSTALLATION,
    platform: "android",
    provider: "fcm",
    app_namespace: "com.rorasocial.trial",
    environment: "development",
    token_hash: "hash-1",
    token_updated_at: "2026-09-23T09:00:00Z",
    user_id: 11,
    attachment_revision: 4,
    notifications_enabled: true,
    disabled_at: null,
    expires_at: "2026-12-23T00:00:00Z",
    ...overrides,
  };
}

function delivery(overrides = {}) {
  return {
    id: 501, event_id: 9001, user_id: 11,
    installation_id: INSTALLATION, attachment_revision: 4,
    category: "verseMembership", attempts: 1,
    ...overrides,
  };
}

function event(overrides = {}) {
  return {
    id: 9001, user_id: 11, created_at: "2026-09-23T11:00:00Z", event_type: "verse_member_joined",
    status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room", verseId: 77 },
    ...overrides,
  };
}

/** A recorder standing in for everything outside the dispatcher. */
function harness({
  installationRow = installation(),
  eventRow = event(),
  settings = { notifications: { push: { enabled: true } } },
  versePreference = { allowed: true, reason: null },
  membership = { id: 1 },
  sendResult = { accepted: true, uncertain: false, messageId: "m1", failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null },
  providerReady = true,
  namespace = "com.rorasocial.trial",
  ageStatus = { minorMode: false },
} = {}) {
  const calls = { suppressed: [], failed: [], completed: [], disabled: [], sent: [], enqueued: [] };
  return {
    calls,
    deps: {
      db: null,
      now: () => Date.parse("2026-09-23T12:00:00Z"),
      providerStatus: () => ({
        enabled: true,
        environment: "development",
        apns: { ready: providerReady, reason: providerReady ? null : "apns_config_file_unset", appNamespace: namespace, topic: namespace },
        fcm: { ready: providerReady, reason: providerReady ? null : "fcm_service_account_file_unset", appNamespace: namespace, projectId: "p" },
        available: { ios: providerReady, android: providerReady },
      }),
      installationModel: {
        findByInstallationId: async () => installationRow,
        listDispatchable: async () => (installationRow ? [installationRow] : []),
        readToken: async () => "device-token-value",
        disableInstallation: async (args) => { calls.disabled.push(args); return {}; },
        noteFailure: async () => 1,
        isPushStoreMissing: () => false,
      },
      deliveryModel: {
        readEventForDelivery: async () => eventRow,
        enqueueDeliveries: async (rows) => { calls.enqueued.push(...rows); return rows.length; },
        suppressDelivery: async (args) => { calls.suppressed.push(args); },
        failDelivery: async (args) => { calls.failed.push(args); return args.retryable ? "retry" : "failed"; },
        completeDelivery: async (args) => { calls.completed.push(args); },
        claimDeliveries: async () => [delivery()],
        reclaimExpiredLeases: async () => 0,
        expireDeliveries: async () => 0,
        isPushStoreMissing: () => false,
      },
      authority: {
        // PS-AGE-API-903: an adult recipient unless a test says otherwise.
        ageStatus: async () => { if (ageStatus instanceof Error) throw ageStatus; return ageStatus; },
        checkCurrentEvent: async (currentEvent) => {
          if (currentEvent.event_type === "verse_removed") return { ok: true };
          if (!versePreference.allowed) return { suppress: true, reason: versePreference.reason || 'verse_muted' };
          if (!membership) return { suppress: true, reason: 'membership_ended' };
          return { ok: true };
        },
        getSettingsRow: async () => ({ settings }),
        isVerseNotificationEnabled: async () => versePreference,
        fetchActiveMembership: async () => membership,
      },
      sendApns: async (args) => { calls.sent.push(args); return sendResult; },
      sendFcm: async (args) => { calls.sent.push(args); return sendResult; },
    },
  };
}

// ─── Enqueue ─────────────────────────────────────────────────────────

test("push is opt-in: an account that never asked is never queued", async () => {
  const off = harness({ settings: { notifications: {} } });
  assert.equal(await enqueueForInboxEvent(event(), off.deps), 0);
  assert.equal(off.calls.enqueued.length, 0);

  const explicitlyOff = harness({ settings: { notifications: { push: { enabled: false } } } });
  assert.equal(await enqueueForInboxEvent(event(), explicitlyOff.deps), 0);

  const on = harness();
  assert.equal(await enqueueForInboxEvent(event(), on.deps), 1);
  assert.equal(accountPushEnabled({ notifications: { push: { enabled: true } } }), true);
  assert.equal(accountPushEnabled({ notifications: { push: {} } }), false);
  assert.equal(accountPushEnabled(undefined), false);
});

test("a non-pushable event is never queued, however the account is configured", async () => {
  const h = harness();
  assert.equal(await enqueueForInboxEvent(event({ event_type: "friend_removed" }), h.deps), 0);
  assert.equal(await enqueueForInboxEvent(event({ event_type: "post_liked" }), h.deps), 0);
});

test("the enqueued row captures the binding revision it was queued under", async () => {
  const h = harness();
  await enqueueForInboxEvent(event(), h.deps);
  const [row] = h.calls.enqueued;
  assert.equal(row.attachment_revision, 4);
  assert.equal(row.category, "verseMembership");
  assert.equal(row.event_id, 9001);
  assert.ok(new Date(row.expires_at).getTime() > h.deps.now(), "a queued push must carry a future expiry");
});

test("enqueue never throws, whatever goes wrong underneath", async () => {
  const h = harness();
  h.deps.installationModel.listDispatchable = async () => { throw new Error("database on fire"); };
  // The notification is already committed and already readable over HTTP.
  // A push that cannot be queued must not become the product's problem.
  assert.equal(await enqueueForInboxEvent(event(), h.deps), 0);
});

// ─── Eligibility, re-checked at send ─────────────────────────────────

test("a notification queued for account A is never delivered after account B attaches", async () => {
  // The phone has moved on: same installation, new account, new revision.
  const h = harness({ installationRow: installation({ user_id: 22, attachment_revision: 5 }) });
  const result = await sendOne(delivery(), h.deps);

  assert.equal(result.outcome, "suppressed");
  assert.equal(result.reason, "account_changed");
  assert.equal(h.calls.sent.length, 0, "nothing may reach the provider");
});

test("a superseded binding on the same account is also suppressed", async () => {
  const h = harness({ installationRow: installation({ attachment_revision: 9 }) });
  const result = await sendOne(delivery({ attachment_revision: 4 }), h.deps);
  assert.equal(result.reason, "binding_superseded");
  assert.equal(h.calls.sent.length, 0);
});

test("a binding its writer has not confirmed is never sent to: retried until the writer or the sweep settles it", async () => {
  // 8B follow-up: a registration that could neither confirm nor undo its write
  // (its session ended meanwhile) leaves binding_confirmed_at NULL.
  const h = harness({ installationRow: installation({ binding_confirmed_at: null }) });
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.outcome, "retry");
  assert.equal(result.reason, "binding_unconfirmed");
  assert.equal(h.calls.sent.length, 0, "nothing may reach the provider");
  // A schema without the column reads as confirmed (unchanged behaviour), and so does a confirmed binding.
  for (const row of [installation(), installation({ binding_confirmed_at: "2026-10-03T21:00:00Z" })]) {
    const verdict = await evaluateEligibility({ delivery: delivery(), installation: row, event: event() }, harness({ installationRow: row }).deps);
    assert.notEqual(verdict.reason, "binding_unconfirmed");
  }
});

test("an account change still wins over a missing confirmation: the old account's delivery is suppressed, not retried", async () => {
  const h = harness({ installationRow: installation({ user_id: 22, attachment_revision: 5, binding_confirmed_at: null }) });
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.outcome, "suppressed");
  assert.equal(result.reason, "account_changed");
});

test("a notification already read in the app does not buzz the phone", async () => {
  for (const status of ["read", "dismissed", "resolved", "archived"]) {
    const h = harness({ eventRow: event({ status }) });
    const result = await sendOne(delivery(), h.deps);
    assert.equal(result.reason, "already_seen", `status ${status} should suppress`);
    assert.equal(h.calls.sent.length, 0);
  }
});

test("a category switched off between enqueue and send is honoured", async () => {
  const h = harness({ settings: { notifications: { push: { enabled: true }, verseMembership: false } } });
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.reason, "category_off");
  assert.equal(h.calls.sent.length, 0);

  assert.equal(accountCategoryEnabled({ notifications: { verseMembership: false } }, "verseMembership"), false);
  // An ungated platform notice has no category to consult.
  assert.equal(accountCategoryEnabled({ notifications: {} }, null), true);
});

test("a Verse muted after enqueue is honoured", async () => {
  const h = harness({ versePreference: { allowed: false, reason: "verse_muted" } });
  assert.equal((await sendOne(delivery(), h.deps)).reason, "verse_muted");
});

test("membership that ended after enqueue suppresses an in-Verse notification", async () => {
  const h = harness({ membership: null });
  assert.equal((await sendOne(delivery(), h.deps)).reason, "membership_ended");
});

test("a removal notice still reaches someone whose membership has just ended", async () => {
  // The recipient of `verse_removed` has lost membership by definition. This
  // is the one notice they cannot get any other way, because afterwards there
  // is no Verse to open.
  const h = harness({
    membership: null,
    eventRow: event({ event_type: "verse_removed", nav_target: { route: "verse_preview", verseId: 77 } }),
    delivery: delivery({ category: null }),
  });
  const result = await sendOne(delivery({ category: null }), h.deps);
  assert.equal(result.outcome, "accepted");
  assert.equal(h.calls.sent.length, 1);
});

test("a failed lookup retries instead of sending speculatively", async () => {
  const settingsDown = harness();
  settingsDown.deps.authority.getSettingsRow = async () => { throw new Error("settings unavailable"); };
  const first = await sendOne(delivery(), settingsDown.deps);
  assert.equal(first.outcome, "retry");
  assert.equal(first.reason, "settings_unavailable");
  assert.equal(settingsDown.calls.sent.length, 0, "an unknown preference must never be guessed as 'yes'");

  const membershipDown = harness();
  membershipDown.deps.authority.checkCurrentEvent = async () => { throw new Error("verse read failed"); };
  const second = await sendOne(delivery(), membershipDown.deps);
  assert.equal(second.reason, "authority_unavailable");
  assert.equal(membershipDown.calls.sent.length, 0);
});

test("an expired attachment is suppressed, not sent", async () => {
  const h = harness({ installationRow: installation({ expires_at: "2026-01-01T00:00:00Z" }) });
  assert.equal((await sendOne(delivery(), h.deps)).reason, "attachment_expired");
});

test("a device the person silenced is suppressed", async () => {
  const h = harness({ installationRow: installation({ notifications_enabled: false }) });
  assert.equal((await sendOne(delivery(), h.deps)).reason, "device_off");
});

test("eligibility reports a gone installation and a gone event distinctly", async () => {
  const h = harness();
  assert.deepEqual(
    await evaluateEligibility({ delivery: delivery(), installation: null, event: event() }, h.deps),
    { suppress: true, reason: "installation_gone" },
  );
  assert.deepEqual(
    await evaluateEligibility({ delivery: delivery(), installation: installation(), event: null }, h.deps),
    { suppress: true, reason: "event_gone" },
  );
});

// ─── Provider outcomes ───────────────────────────────────────────────

test("an accepted send is recorded as a receipt, not as a delivery", async () => {
  const h = harness();
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.outcome, "accepted");
  assert.deepEqual(h.calls.completed, [{ id: 501, providerMessageId: "m1", uncertain: false }]);
});

test("an invalid token retires the registration, conditional on the binding", async () => {
  const h = harness({
    sendResult: {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.INVALID_TOKEN, code: "Unregistered",
      retryAfterSeconds: null, providerTimestampMs: Date.parse("2026-09-23T11:00:00Z"),
    },
  });
  const result = await sendOne(delivery(), h.deps);

  assert.equal(result.outcome, "failed");
  assert.equal(result.retiredInstallation, true);
  // Conditional on BOTH the revision and the token hash actually used.
  assert.deepEqual(h.calls.disabled, [{
    installationId: INSTALLATION, expectedRevision: 4, tokenHash: "hash-1", reason: "Unregistered",
  }]);
  assert.equal(h.calls.failed[0].retryable, false);
});

test("an invalid-token verdict about a token we have since replaced retires nothing", async () => {
  const h = harness({
    // The device rotated its token at 11:30; Apple's verdict is from 11:00.
    installationRow: installation({ token_updated_at: "2026-09-23T11:30:00Z" }),
    sendResult: {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.INVALID_TOKEN, code: "Unregistered",
      retryAfterSeconds: null, providerTimestampMs: Date.parse("2026-09-23T11:00:00Z"),
    },
  });
  const result = await sendOne(delivery(), h.deps);

  assert.equal(h.calls.disabled.length, 0, "a live registration must survive a verdict about its predecessor");
  assert.equal(result.outcome, "retry");
  assert.equal(result.reason, "Unregistered_stale");
});

test("a configuration failure retries and never touches the registration", async () => {
  const h = harness({
    sendResult: {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.CONFIGURATION, code: "InvalidProviderToken",
      retryAfterSeconds: null, providerTimestampMs: null,
    },
  });
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.outcome, "retry");
  assert.equal(h.calls.disabled.length, 0, "one wrong key must not delete every device it touches");
  assert.equal(h.calls.failed[0].retryable, true);
});

test("a bad payload is terminal and retries nothing", async () => {
  const h = harness({
    sendResult: {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.BAD_PAYLOAD, code: "PayloadTooLarge",
      retryAfterSeconds: null, providerTimestampMs: null,
    },
  });
  assert.equal((await sendOne(delivery(), h.deps)).outcome, "failed");
  assert.equal(h.calls.failed[0].retryable, false);
});

test("an ambiguous outcome is retried and recorded as uncertain", async () => {
  const h = harness({
    sendResult: {
      accepted: false, uncertain: true, messageId: null,
      failureClass: FAILURE_CLASS.UNCERTAIN, code: "fcm_timeout",
      retryAfterSeconds: null, providerTimestampMs: null,
    },
  });
  const result = await sendOne(delivery(), h.deps);
  assert.equal(result.outcome, "retry");
  assert.equal(result.uncertain, true);
  assert.equal(h.calls.failed[0].uncertain, true, "the row must say the outcome was never observed");
});

test("Retry-After raises the backoff floor", async () => {
  const h = harness({
    sendResult: {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.THROTTLED, code: "TooManyRequests",
      retryAfterSeconds: 300, providerTimestampMs: null,
    },
  });
  await sendOne(delivery(), h.deps);
  assert.equal(h.calls.failed[0].baseBackoffSeconds, 300, "a provider asking for five minutes must not be retried in twenty seconds");
});

test("a namespace from another deployment is terminal, missing configuration is not", async () => {
  const wrongNamespace = harness({ namespace: "com.someone.else" });
  const first = await sendOne(delivery(), wrongNamespace.deps);
  assert.equal(first.outcome, "suppressed");
  assert.equal(first.reason, "namespace_mismatch");

  const notConfigured = harness({ providerReady: false });
  const second = await sendOne(delivery(), notConfigured.deps);
  assert.equal(second.outcome, "retry", "an operator fix away is retryable, bounded by the attempt budget");
});

test("a token that will not decrypt is suppressed rather than sent as undefined", async () => {
  const h = harness();
  h.deps.installationModel.readToken = async () => null;
  assert.equal((await sendOne(delivery(), h.deps)).reason, "token_unreadable");
  assert.equal(h.calls.sent.length, 0);
});

// ─── The worker pass ─────────────────────────────────────────────────

test("a pass claims nothing while push is disabled", async () => {
  const h = harness();
  h.deps.providerStatus = () => ({ enabled: false, environment: "development", apns: {}, fcm: {}, available: { ios: false, android: false } });
  const summary = await runDispatchPass({ worker: "w1" }, h.deps);
  assert.equal(summary.skipped, "push_disabled");
  assert.equal(summary.claimed, 0);
});

test("a pass claims nothing when no provider is configured", async () => {
  const h = harness({ providerReady: false });
  const summary = await runDispatchPass({ worker: "w1" }, h.deps);
  // Claiming work nothing can send would burn every queued notification's
  // attempt budget against a configuration problem.
  assert.equal(summary.skipped, "no_provider_configured");
});

test("a pass recovers lapsed leases and expires stale rows before claiming", async () => {
  const order = [];
  const h = harness();
  h.deps.deliveryModel.reclaimExpiredLeases = async () => { order.push("reclaim"); return 2; };
  h.deps.deliveryModel.expireDeliveries = async () => { order.push("expire"); return 1; };
  h.deps.deliveryModel.claimDeliveries = async () => { order.push("claim"); return [delivery()]; };

  const summary = await runDispatchPass({ worker: "w1" }, h.deps);
  assert.deepEqual(order, ["reclaim", "expire", "claim"]);
  assert.equal(summary.reclaimed, 2);
  assert.equal(summary.expired, 1);
  assert.equal(summary.accepted, 1);
});

test("one exploding delivery neither abandons the batch nor holds its lease", async () => {
  const h = harness();
  h.deps.deliveryModel.claimDeliveries = async () => [delivery({ id: 1 }), delivery({ id: 2 })];
  let first = true;
  h.deps.installationModel.findByInstallationId = async () => {
    if (first) { first = false; throw new Error("unexpected"); }
    return installation();
  };

  const summary = await runDispatchPass({ worker: "w1" }, h.deps);
  assert.equal(summary.accepted, 1, "the second delivery must still be attempted");
  assert.equal(summary.retried, 1);
  assert.ok(
    h.calls.failed.some((call) => call.code === "worker_exception"),
    "the failed row must be released rather than left holding a lease until it lapses",
  );
});

// ─── PS-AGE-API-903 (owner 16-8): minor push quiet hours ─────────────────────
// The harness clock is 2026-09-23T12:00:00Z, a Wednesday in September.
// A zone as the latest registration recorded it (after its last_seen_at).
const zoned = (time_zone, { reportedAt = "2026-09-23T09:00:01Z", lastSeenAt = "2026-09-23T09:00:00Z" } = {}) => ({
  ...installation(), time_zone, time_zone_reported_at: reportedAt, last_seen_at: lastSeenAt,
});
test("903: a minor's push in quiet hours is suppressed (minor_quiet_hours); the same moment for an adult is sent", async () => {
  const quietZone = "America/Los_Angeles"; // 05:00 local: overnight
  const minor = harness({ ageStatus: { minorMode: true }, installationRow: zoned(quietZone) });
  const suppressed = await sendOne(delivery(), minor.deps);
  assert.deepEqual(suppressed, { outcome: "suppressed", reason: "minor_quiet_hours" });
  assert.equal(minor.calls.sent.length, 0);
  const adult = harness({ ageStatus: { minorMode: false }, installationRow: zoned(quietZone) });
  assert.equal((await sendOne(delivery(), adult.deps)).outcome, "accepted");
});

test("903: a minor outside quiet hours is sent; an unknown zone is quiet; an unreadable age status retries, never sends", async () => {
  const awake = harness({ ageStatus: { minorMode: true }, installationRow: zoned("Asia/Tokyo") }); // 21:00 Wednesday
  assert.equal((await sendOne(delivery(), awake.deps)).outcome, "accepted");
  const unknownZone = harness({ ageStatus: { minorMode: true }, installationRow: zoned(null) });
  assert.deepEqual(await sendOne(delivery(), unknownZone.deps), { outcome: "suppressed", reason: "minor_quiet_hours" });
  const unknownAge = harness({ ageStatus: { band: "unknown", minorMode: true }, installationRow: zoned("America/New_York") }); // 08:00 school
  assert.equal((await sendOne(delivery(), unknownAge.deps)).reason, "minor_quiet_hours");
  const down = harness({ ageStatus: new Error("db down"), installationRow: zoned("Asia/Tokyo") });
  const result = await evaluateEligibility({ delivery: delivery(), installation: zoned("Asia/Tokyo"), event: event() }, down.deps);
  assert.deepEqual(result, { retry: true, reason: "age_status_unavailable" });
  assert.equal(down.calls.sent.length, 0);
});

// The iMac's review of 65d3093d (D), reviewerPushGaps: the old zone was Tokyo
// (21:00, awake); the device moved to Los Angeles (05:00, quiet) and that
// registration's zone write FAILED. The installation must read as unknown.
import { recordInstallationTimeZone, currentInstallationTimeZone } from "../pushArch/pushInstallationModel.js";
test("903 review D: a failed zone refresh never leaves the older zone trusted; the next recorded zone restores dispatch", async () => {
  const failure = { code: "57014", message: "fixture cancelled update" };
  const q = { update: () => q, eq: () => q, then: (resolve, reject) => Promise.resolve({ error: failure }).then(resolve, reject) };
  q.select = () => q;
  await assert.rejects(() => recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone: "America/Los_Angeles", generation: "2026-09-23T11:00:00Z" }, { from: () => q }));
  // Registered with Tokyo at 09:00; the 11:00 registration refreshed the row but its zone write failed.
  const stale = zoned("Asia/Tokyo", { reportedAt: "2026-09-23T09:00:01Z", lastSeenAt: "2026-09-23T11:00:00Z" });
  assert.equal(currentInstallationTimeZone(stale), null);
  const h = harness({ ageStatus: { minorMode: true }, installationRow: stale });
  assert.deepEqual(await sendOne(delivery(), h.deps), { outcome: "suppressed", reason: "minor_quiet_hours" });
  assert.equal(h.calls.sent.length, 0);
  // Recovery: the next registration records Los Angeles (quiet now) ...
  const recordedLa = zoned("America/Los_Angeles", { reportedAt: "2026-09-23T11:30:01Z", lastSeenAt: "2026-09-23T11:30:00Z" });
  assert.equal((await sendOne(delivery(), harness({ ageStatus: { minorMode: true }, installationRow: recordedLa }).deps)).reason, "minor_quiet_hours");
  // ... or Tokyo again (awake): the zone is current, the minor's push is sent.
  const recordedTokyo = zoned("Asia/Tokyo", { reportedAt: "2026-09-23T11:30:01Z", lastSeenAt: "2026-09-23T11:30:00Z" });
  assert.equal((await sendOne(delivery(), harness({ ageStatus: { minorMode: true }, installationRow: recordedTokyo }).deps)).outcome, "accepted");
  // An adult is never affected by the zone's state.
  assert.equal((await sendOne(delivery(), harness({ ageStatus: { minorMode: false }, installationRow: stale }).deps)).outcome, "accepted");
});

test("903: a restricted or held account gets no push at all (age_restricted), whatever its zone", async () => {
  const { effectiveAgeStatus } = await import("../roraArch/contracts/storeAgeSignal.js");
  const under16 = effectiveAgeStatus({ birthdayStatus: { known: true, valid: true, isMinor: false }, signals: [{ source: "apple_declared_age_range", status: "shared", lowerBound: 13, upperBound: 15 }] });
  assert.equal(under16.restricted, true); assert.equal(under16.minorMode, false);
  for (const ageStatus of [under16, { minorMode: false, restricted: false, held: true }, { minorMode: true, restricted: true }]) {
    const h = harness({ ageStatus, installationRow: zoned("Asia/Tokyo") });
    assert.deepEqual(await sendOne(delivery(), h.deps), { outcome: "suppressed", reason: "age_restricted" });
    assert.equal(h.calls.sent.length, 0);
  }
});

// The iMac's review of 7d5d944b (D), reviewerPushRace: registration A carries
// Tokyo; the newer B refreshes the row and carries Los Angeles but its zone
// write fails; A's delayed write arrives last. It must change nothing.
test("903 review D (2): a delayed write from an older registration matches nothing; the newer registration's missing zone stays unknown", async () => {
  const A = "2026-09-23T11:00:00.000Z", B = "2026-09-23T11:30:00.000Z";
  const row = { ...installation(), time_zone: null, time_zone_reported_at: null, last_seen_at: B };
  const writes = [];
  const db = { from: () => { const filters = {}; let patch = null; const q = {
    update: (p) => { patch = p; return q; }, eq: (c, v) => { filters[c] = v; return q; }, select: () => q,
    then: (resolve, reject) => {
      const matches = filters.installation_id === row.installation_id && Number(filters.user_id) === row.user_id && filters.last_seen_at === row.last_seen_at;
      if (matches) Object.assign(row, patch);
      writes.push({ matched: matches });
      return Promise.resolve({ data: matches ? [{ installation_id: row.installation_id }] : [], error: null }).then(resolve, reject);
    } }; return q; } };
  assert.deepEqual(await recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone: "Asia/Tokyo", generation: A }, db), { zone: "Asia/Tokyo", recorded: false });
  assert.deepEqual(writes, [{ matched: false }]);
  assert.equal(row.time_zone, null);
  const h = harness({ ageStatus: { minorMode: true }, installationRow: row });
  assert.deepEqual(await sendOne(delivery(), h.deps), { outcome: "suppressed", reason: "minor_quiet_hours" });
  assert.equal(h.calls.sent.length, 0);
  // The next registration (generation C) records Tokyo for itself: current again, sent at 21:00 Tokyo.
  const C = "2026-09-23T11:45:00.000Z";
  row.last_seen_at = C;
  assert.deepEqual(await recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone: "Asia/Tokyo", generation: C }, db), { zone: "Asia/Tokyo", recorded: true });
  assert.equal(currentInstallationTimeZone(row), "Asia/Tokyo");
  assert.equal((await sendOne(delivery(), harness({ ageStatus: { minorMode: true }, installationRow: row }).deps)).outcome, "accepted");
});

// The iMac's own reproduction of 7d5d944b (D) (reviewerPushRace.mjs), adapted
// only to the corrected signature: each zone write names its registration's
// generation. Real zone writer over memoryTables, real dispatcher; the provider
// is a recorder. A refreshed at 11:59:00, B refreshed at 11:59:01 and its zone
// write failed, then A's delayed write arrives.
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { quietHoursActive } from "../roraArch/contracts/minorQuietHours.js";
test("903 review D (reviewer sequence): the older registration's delayed write matches nothing; the LA quiet hours hold", async () => {
  const A = "2026-09-23T11:59:00.000000Z", B = "2026-09-23T11:59:01.000000Z";
  const mem = createMemoryTables({ push_installations: [installation({ last_seen_at: A, time_zone: null, time_zone_reported_at: null })] });
  await mem.client.from("push_installations").update({ last_seen_at: B }).eq("installation_id", INSTALLATION);
  const q = { update: () => q, eq: () => q, select: () => q, then: (resolve, reject) => Promise.resolve({ error: { code: "57014" } }).then(resolve, reject) };
  await assert.rejects(() => recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone: "America/Los_Angeles", generation: B }, { from: () => q }));
  assert.deepEqual(await recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone: "Asia/Tokyo", generation: A }, mem.client), { zone: "Asia/Tokyo", recorded: false });
  const stored = mem.tables.push_installations[0];
  assert.equal(stored.time_zone, null, "A's zone was not written");
  assert.equal(currentInstallationTimeZone(stored), null);
  const h = harness({ ageStatus: { minorMode: true }, installationRow: stored });
  assert.equal(quietHoursActive({ now: new Date(h.deps.now()), timeZone: "America/Los_Angeles" }).quiet, true);
  assert.deepEqual(await sendOne(delivery(), h.deps), { outcome: "suppressed", reason: "minor_quiet_hours" });
  assert.equal(h.calls.sent.length, 0);
});

// ─── PS-AGE-API-903, the iMac's review of 35a36bb9 (D): every ordering of a
// zone write against registration create, renew, replace, attach and logout,
// under ONE rule: each registration write sets a fresh generation strictly
// above the one it read, and the database write itself is fenced on
// last_seen_at < that generation (it can never move back); a zone write
// applies only while the row still carries its own generation; dispatch trusts
// a zone only while its stamp is the current generation. Real model over
// memoryTables; delays are injected at the database boundary; the provider is
// a recorder. ───────────────────────────────────────────────────────────────
import * as realModel from "../pushArch/pushInstallationModel.js";
import { attachInstallation } from "../pushArch/pushRegistrationService.js";
const G0 = "2026-09-23T10:00:00.000000Z";
const binding = (over = {}) => installation({ session_ref: null, last_seen_at: G0, time_zone: null, time_zone_reported_at: null, binding_confirmed_at: "2026-09-23T09:00:00Z", ...over });
const zone = (db, generation, timeZone) => realModel.recordInstallationTimeZone({ installationId: INSTALLATION, userId: 11, timeZone, generation }, db);
const renewArgs = { installationId: INSTALLATION, userId: 11, expectedRevision: 4, expectedLabel: null };
/** A client whose next update on push_installations runs `during()` after the writer allocated its generation and before the write lands. */
function pausedUpdate(mem, during) {
  let fired = false;
  return { from(name) {
    const q = mem.client.from(name);
    if (name !== "push_installations") return q;
    const update = q.update.bind(q);
    q.update = (patch) => { const u = update(patch); const finish = u.maybeSingle.bind(u);
      u.maybeSingle = async () => { if (!fired) { fired = true; await during(); } return finish(); }; return u; };
    return q;
  } };
}
async function dispatchAs(row, ageStatus = { minorMode: true }) {
  const h = harness({ ageStatus, installationRow: row });
  return { outcome: await sendOne(delivery(), h.deps), sent: h.calls.sent.length };
}

test("903 D ordering 1 (the reviewer's): an older renewal that allocated first and lands after a newer renewal + zone matches nothing; LA stands", async () => {
  const mem = createMemoryTables({ push_installations: [binding()] });
  let newer;
  const older = await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, pausedUpdate(mem, async () => {
    newer = String((await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client)).last_seen_at);
    assert.equal((await zone(mem.client, newer, "America/Los_Angeles")).recorded, true);
  }));
  assert.equal(older, null, "the older renewal is fenced out");
  const row = mem.tables.push_installations[0];
  assert.equal(row.last_seen_at, newer, "the generation never moved back");
  assert.equal(currentInstallationTimeZone(row), "America/Los_Angeles");
  assert.deepEqual(await dispatchAs(row), { outcome: { outcome: "suppressed", reason: "minor_quiet_hours" }, sent: 0 });
});

test("903 D ordering 2: the same overlap with the newer zone write FAILING leaves the zone unknown (quiet), never the older one", async () => {
  const mem = createMemoryTables({ push_installations: [binding({ time_zone: "Asia/Tokyo", time_zone_reported_at: G0 })] });
  const older = await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, pausedUpdate(mem, async () => {
    await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client); // its zone write then fails: nothing recorded
  }));
  assert.equal(older, null);
  const row = mem.tables.push_installations[0];
  assert.equal(currentInstallationTimeZone(row), null, "the Tokyo zone belongs to G0, which is no longer current");
  assert.deepEqual(await dispatchAs(row), { outcome: { outcome: "suppressed", reason: "minor_quiet_hours" }, sent: 0 });
  assert.equal((await dispatchAs(row, { minorMode: false })).outcome.outcome, "accepted", "an adult is unaffected");
});

test("903 D ordering 3: replace token — an older rotation landing after a newer renewal changes nothing (neither generation nor token)", async () => {
  // sealToken needs a protected-data key: a synthetic fixture key for this test only.
  const saved = { a: process.env.RORA_DATA_KEY_ACTIVE, k: process.env.RORA_DATA_KEY_T1 };
  process.env.RORA_DATA_KEY_ACTIVE = "t1"; process.env.RORA_DATA_KEY_T1 = Buffer.alloc(32, 7).toString("base64");
  try {
    const mem = createMemoryTables({ push_installations: [binding({ token_hash: "h:old" })] });
    const read = { ...mem.tables.push_installations[0] };
    let renewedAt;
    const older = await realModel.replaceToken({ installation: read, token: "x".repeat(150) }, pausedUpdate(mem, async () => {
      renewedAt = String((await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client)).last_seen_at);
    }));
    const row = mem.tables.push_installations[0];
    assert.equal(older, null, "the older rotation is fenced out");
    assert.equal(row.token_hash, "h:old", "the token did not regress");
    assert.equal(row.last_seen_at, renewedAt, "the generation did not regress");
  } finally {
    if (saved.a === undefined) delete process.env.RORA_DATA_KEY_ACTIVE; else process.env.RORA_DATA_KEY_ACTIVE = saved.a;
    if (saved.k === undefined) delete process.env.RORA_DATA_KEY_T1; else process.env.RORA_DATA_KEY_T1 = saved.k;
  }
});

test("903 D ordering 4: attach/transfer — a write that allocated before a newer renewal landed is fenced out", async () => {
  const mem = createMemoryTables({ push_installations: [binding()] });
  const read = { ...mem.tables.push_installations[0] };
  const older = await realModel.attachAccount({ installation: read, userId: 22, from: { userId: 11, sessionRef: null } }, pausedUpdate(mem, async () => {
    await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client);
  }));
  assert.equal(older, null, "decided again from a fresh read by the service (conflict)");
  assert.equal(Number(mem.tables.push_installations[0].user_id), 11);
});

test("903 D ordering 5: logout — a zone write delayed past a detach matches nothing; a later registration needs its own zone", async () => {
  const mem = createMemoryTables({ push_installations: [binding()] });
  const a = await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client);
  assert.ok(await realModel.detachAccount({ installationId: INSTALLATION, expectedRevision: 4, reason: "logout" }, mem.client));
  assert.equal((await zone(mem.client, a.last_seen_at, "Asia/Tokyo")).recorded, false, "a detached row takes no zone");
  assert.equal(mem.tables.push_installations[0].time_zone, null);
});

test("903 D ordering 6: create, then renew — the create's zone is current only until the renewal; the renewal's own zone restores it", async () => {
  const mem = createMemoryTables({ push_installations: [binding()] });
  // Generations are copied as strings: the in-memory double returns its stored row object.
  const g1 = String((await realModel.touchAttachment({ ...renewArgs, expectedSeen: G0 }, mem.client)).last_seen_at);
  assert.equal((await zone(mem.client, g1, "Asia/Tokyo")).recorded, true);
  assert.equal(currentInstallationTimeZone(mem.tables.push_installations[0]), "Asia/Tokyo");
  const g2 = String((await realModel.touchAttachment({ ...renewArgs, expectedSeen: g1 }, mem.client)).last_seen_at);
  assert.equal(currentInstallationTimeZone(mem.tables.push_installations[0]), null, "unknown until the renewal records its own");
  assert.equal((await zone(mem.client, g1, "Asia/Tokyo")).recorded, false, "the old generation's late write matches nothing");
  assert.equal((await zone(mem.client, g2, "America/Los_Angeles")).recorded, true);
  assert.equal(currentInstallationTimeZone(mem.tables.push_installations[0]), "America/Los_Angeles");
});

test("903 D: a fresh generation is strictly above the one read, even when this process's clock is behind it", () => {
  const ahead = "2099-01-01T00:00:00.000001Z";
  assert.ok(realModel.stampMicros(realModel.registrationStamp(Date.parse("2026-01-01T00:00:00Z"), ahead)) > realModel.stampMicros(ahead));
});

test("903 D (service): the REAL attachInstallation answers a superseded same-binding renewal 200 WITHOUT a generation, so no zone is recorded", async () => {
  const mem = createMemoryTables({ push_installations: [binding({ token_hash: "h:" + "z".repeat(150), platform: "android", provider: "fcm" })] });
  const bound = (db) => ({ ...realModel, hashToken: (t) => `h:${t}`, isPushStoreMissing: () => false,
    findByInstallationId: (id) => realModel.findByInstallationId(id, db), findLiveByTokenHash: (a) => realModel.findLiveByTokenHash(a, db),
    touchAttachment: (a) => realModel.touchAttachment(a, db), replaceToken: (a) => realModel.replaceToken(a, db),
    attachAccount: (a) => realModel.attachAccount(a, db), createAttachedInstallation: (a) => realModel.createAttachedInstallation(a, db),
    confirmBinding: (a) => realModel.confirmBinding(a, db), detachAccount: (a) => realModel.detachAccount(a, db) });
  const deps = (db) => ({ installationModel: bound(db), now: () => Date.now(),
    providerStatus: () => ({ enabled: true, environment: "development", fcm: { ready: true, appNamespace: "com.rorasocial.trial", projectId: "p" }, apns: { ready: true, appNamespace: "com.rorasocial.trial", topic: "t" } }) });
  const args = { userId: 11, platform: "android", token: "z".repeat(150), installationId: INSTALLATION };
  let newer;
  const older = await attachInstallation(args, deps(pausedUpdate(mem, async () => {
    newer = await attachInstallation(args, deps(mem.client));
    assert.equal((await zone(mem.client, newer.registrationGeneration, "America/Los_Angeles")).recorded, true);
  })));
  assert.equal(newer.status, 200);
  assert.ok(newer.registrationGeneration, "the newer registration has its generation");
  assert.equal(older.status, 200, "the superseded renewal still answers (the binding is live)");
  assert.equal(older.registrationGeneration, undefined, "no generation: registerInstallation records no zone (timeZoneRecorded false)");
  assert.equal(currentInstallationTimeZone(mem.tables.push_installations[0]), "America/Los_Angeles");
});
