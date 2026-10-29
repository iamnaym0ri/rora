/**
 * Notification protocol v2 (conversation notifications), unit level.
 *
 * docs/mobile/phase8b-notification-contract-v2.md. What is proved here, with
 * fakes only at the boundary:
 *   - the v2 payload grammar, and that the privacy assertion refuses anything
 *     outside it;
 *   - that protocol 1 is byte for byte what it was (APNs body, FCM message);
 *   - capability negotiation, cohort activation, the column-missing state;
 *   - the display credential: issue, expiry, revocation by every binding
 *     change, forgery;
 *   - the dispatcher branch: superseded, read, retry, badge known/unknown,
 *     other categories, old installations unchanged;
 *   - the display/avatar/badge routes and the details they answer.
 *
 * The SQL behind the conversation reads (run, supersede, unread) is proved
 * against real Postgres + PostgREST in pushNotificationsV2.pgproof.mjs.
 *
 * Run: node --test tests/pushNotificationsV2.test.mjs
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http2";
import { generateKeyPairSync } from "node:crypto";

process.env.SESSION_SECRET = process.env.SESSION_SECRET || "unit-test-session-secret-not-a-real-one";

const contract = await import("../pushArch/pushContract.js");
const {
  buildPushPayload, buildConversationPayload, assertPayloadIsPrivacySafe, withBadge,
  countLabel, newMessagesPhrase, genericConversationText, conversationCountCategory, CONVERSATION_FALLBACK_CATEGORY, ANDROID_CHANNEL_ID,
} = contract;
const { apnsBody, sendApns, resetApnsTokenCache, closeApnsSessions } = await import("../pushArch/providers/apnsAdapter.js");
const { fcmMessage, sendFcm, resetFcmTokenCache } = await import("../pushArch/providers/fcmAdapter.js");
const protocol = await import("../pushArch/pushProtocol.js");
const credential = await import("../pushArch/pushDisplayCredential.js");
const { sendOne, payloadFor } = await import("../pushArch/pushDispatchService.js");
const { attachInstallation, negotiateProtocol } = await import("../pushArch/pushRegistrationService.js");
const { badgeTotal, displayDetails, displayText, titleFor, avatarObjectFor } = await import("../pushArch/pushConversation.js");
const routes = await import("../pushArch/pushDisplayService.js");
const { pushRegisterSchema } = await import("../roraArch/schemas/pushSchemas.js");

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";
const OTHER_INSTALLATION = "9f1c7c22-0000-4000-8000-00000000beef";
const NOW = Date.parse("2026-10-02T21:00:00Z");
const TAG = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const GROUP = "0123456789abcdef0123456789abcdef";

function installationRow(overrides = {}) {
  return {
    installation_id: INSTALLATION, platform: "ios", provider: "apns",
    app_namespace: "com.rorasocial.trial", environment: "development",
    token_hash: "hash-1", token_updated_at: "2026-10-01T09:00:00Z",
    user_id: 11, attachment_revision: 4, notifications_enabled: true,
    disabled_at: null, expires_at: "2026-12-23T00:00:00Z",
    ...overrides,
  };
}

// ─── 1. The v2 grammar ───────────────────────────────────────────────

test("count wording: 1-9 as is, then 9+, with proper singular and plural", () => {
  assert.deepEqual([0, 1, 2, 9, 10, 250].map(countLabel), ["0", "1", "2", "9", "9+", "9+"]);
  assert.equal(newMessagesPhrase(1), "1 new message");
  assert.equal(newMessagesPhrase(3), "3 new messages");
  assert.equal(newMessagesPhrase(9), "9 new messages");
  assert.equal(newMessagesPhrase(10), "9+ new messages");
  assert.deepEqual(genericConversationText(1), { title: "Rora", body: "You have 1 new message" });
  assert.deepEqual(genericConversationText(42), { title: "Rora", body: "You have 9+ new messages" });
});

test("iOS hidden previews: the count travels as one of eleven fixed categories, never as a notification count", () => {
  assert.deepEqual([1, 2, 9, 10, 9999].map(conversationCountCategory),
    ["rora.conversation.n1", "rora.conversation.n2", "rora.conversation.n9", "rora.conversation.n9plus", "rora.conversation.n9plus"]);
  assert.equal(conversationCountCategory(0), CONVERSATION_FALLBACK_CATEGORY, "no count: the generic placeholder");
  assert.equal(CONVERSATION_FALLBACK_CATEGORY, "rora.conversation");
  // Every category is a fixed string; with the wording above it is the whole vocabulary.
  const vocabulary = new Set(Array.from({ length: 12 }, (_, i) => conversationCountCategory(i)));
  assert.equal(vocabulary.size, 11);
  for (const unread of [1, 5, 9, 10, 400]) {
    const payload = buildConversationPayload({ eventId: 1, attachmentTag: TAG, groupKey: GROUP, unread, alert: false });
    assert.equal(payload.apns.category, conversationCountCategory(unread));
    assert.equal(JSON.parse(apnsBody(payload)).aps.category, conversationCountCategory(unread));
  }
});

test("a conversation payload carries only opaque keys, numbers and the generic text", () => {
  const payload = buildConversationPayload({ eventId: 9001, attachmentTag: TAG, groupKey: GROUP, unread: 12, alert: true, badge: 31 });
  assert.deepEqual(payload.data, { v: "2", e: "9001", a: TAG, c: "directMessages", g: GROUP, n: "12", s: "1", b: "31" });
  assert.deepEqual(payload.visible, { title: "Rora", body: "You have 9+ new messages" });
  assert.equal(payload.collapseId, GROUP);
  assert.equal(payload.threadId, GROUP);
  assert.equal(payload.ttlSeconds, 4 * 3600);
  assert.deepEqual(payload.apns, { mutableContent: true, category: "rora.conversation.n9plus", sound: true, interruptionLevel: "active", priority: 10, badge: 31 });
  assert.deepEqual(payload.fcm, { dataOnly: true, priority: "high" });
  assert.equal(assertPayloadIsPrivacySafe(payload), true);

  const quiet = buildConversationPayload({ eventId: 9002, attachmentTag: TAG, groupKey: GROUP, unread: 2, alert: false, badge: null });
  assert.equal(quiet.data.s, "0");
  assert.equal("b" in quiet.data, false, "an unknown badge is omitted, never sent as 0");
  assert.deepEqual(quiet.apns, { mutableContent: true, category: "rora.conversation.n2", sound: false, interruptionLevel: "passive", priority: 5 });
  assert.deepEqual(quiet.fcm, { dataOnly: true, priority: "normal" }, "a quiet update takes the power-efficient lane");
  assert.equal(assertPayloadIsPrivacySafe(quiet), true);

  assert.equal(buildConversationPayload({ eventId: 1, attachmentTag: TAG, groupKey: GROUP, unread: 0, alert: true }), null, "nothing to say about a read conversation");
  assert.equal(buildConversationPayload({ eventId: 1, attachmentTag: TAG, groupKey: GROUP, unread: 1, alert: true, badge: 0 }).data.b, "0", "a KNOWN zero is sent: it clears the badge");
});

test("the privacy assertion refuses anything outside the v2 grammar", () => {
  const good = () => buildConversationPayload({ eventId: 77, attachmentTag: TAG, groupKey: GROUP, unread: 3, alert: true, badge: 5 });
  const refuses = (mutate, pattern) => {
    const payload = good();
    mutate(payload);
    assert.throws(() => assertPayloadIsPrivacySafe(payload), pattern);
  };
  refuses((p) => { p.data.name = "leah"; }, /unexpected_keys/);
  refuses((p) => { p.data.g = "42"; }, /bad_group/);
  refuses((p) => { p.data.g = GROUP.toUpperCase(); }, /bad_group/);
  refuses((p) => { p.data.n = "0"; }, /bad_count/);
  refuses((p) => { p.data.s = "yes"; }, /bad_alert_flag/);
  refuses((p) => { p.data.b = "-1"; }, /bad_badge/);
  refuses((p) => { p.apns.badge = 6; }, /badge_mismatch/);
  refuses((p) => { p.data.c = "postLikes"; }, /bad_category/);
  refuses((p) => { p.visible.body = "leahspikes sent you 3 new messages"; }, /visible_not_declared/);
  refuses((p) => { p.visible.title = "leahspikes"; }, /visible_not_declared/);
  refuses((p) => { p.apns.url = "https://x"; }, /unexpected_apns/);
  refuses((p) => { p.fcm.notification = {}; }, /bad_fcm/);
  refuses((p) => { p.apns.priority = 1; }, /bad_priority/);
  refuses((p) => { p.fcm.priority = "urgent"; }, /bad_priority/);
  refuses((p) => { p.apns.category = "rora.conversation.n4"; }, /bad_apns_category/);
  refuses((p) => { p.apns.category = "rora.conversation"; }, /bad_apns_category/);
  refuses((p) => { p.apns.category = "leahspikes"; }, /bad_apns_category/);

  const v1 = buildPushPayload({ eventType: "direct_message_received", eventId: 5, attachmentTag: TAG, category: "directMessages" });
  assert.equal(assertPayloadIsPrivacySafe(v1), true);
  assert.throws(() => assertPayloadIsPrivacySafe({ ...v1, fcm: { dataOnly: true } }), /data_only_requires_v2/, "a v1 build has no renderer for data-only");
  assert.throws(() => assertPayloadIsPrivacySafe({ ...v1, apns: { sound: false } }), /v1_presentation_fixed/);
  assert.throws(() => assertPayloadIsPrivacySafe({ ...v1, apns: { priority: 5 } }), /v1_presentation_fixed/);
  assert.throws(() => assertPayloadIsPrivacySafe({ ...v1, apns: { category: "rora.conversation.n1" } }), /v1_presentation_fixed/);
  assert.throws(() => assertPayloadIsPrivacySafe({ ...v1, fcm: { priority: "normal" } }), /data_only_requires_v2/);
  assert.equal(assertPayloadIsPrivacySafe(withBadge(v1, 7)), true, "a v1 payload may carry the badge for a v2 iPhone");
  assert.equal(withBadge(v1, null), v1, "an unknown badge leaves v1 untouched");
});

// ─── 2. Protocol 1 is unchanged on the wire ─────────────────────────

test("protocol 1: the APNs body and FCM message are byte for byte what they were", () => {
  const v1 = buildPushPayload({ eventType: "direct_message_received", eventId: 5150, attachmentTag: TAG, category: "directMessages" });
  // The literal the adapters built before v2 existed.
  const apnsBefore = JSON.stringify({
    aps: { alert: { title: v1.visible.title, body: v1.visible.body }, sound: "default", "thread-id": v1.threadId },
    r: v1.data,
  });
  assert.equal(apnsBody(v1), apnsBefore);
  const fcmBefore = {
    token: "t",
    notification: { title: v1.visible.title, body: v1.visible.body },
    data: v1.data,
    android: {
      priority: "high",
      ttl: `${v1.ttlSeconds}s`,
      collapse_key: v1.collapseId,
      notification: { channel_id: ANDROID_CHANNEL_ID, tag: v1.collapseId, visibility: "PRIVATE" },
    },
  };
  assert.equal(JSON.stringify(fcmMessage({ token: "t", payload: v1 })), JSON.stringify(fcmBefore));
});

test("protocol 2: APNs carries the alert decision and the badge; FCM is data-only", () => {
  const loud = buildConversationPayload({ eventId: 9, attachmentTag: TAG, groupKey: GROUP, unread: 2, alert: true, badge: 4 });
  const loudBody = JSON.parse(apnsBody(loud));
  assert.deepEqual(loudBody.aps, {
    alert: { title: "Rora", body: "You have 2 new messages" }, sound: "default", "thread-id": GROUP,
    badge: 4, "mutable-content": 1, "interruption-level": "active", category: "rora.conversation.n2",
  });
  assert.deepEqual(loudBody.r, loud.data);

  const quiet = buildConversationPayload({ eventId: 10, attachmentTag: TAG, groupKey: GROUP, unread: 3, alert: false, badge: null });
  const quietBody = JSON.parse(apnsBody(quiet));
  assert.equal("sound" in quietBody.aps, false, "a quiet update never carries a sound");
  assert.equal("badge" in quietBody.aps, false);
  assert.equal(quietBody.aps["interruption-level"], "passive");

  const message = fcmMessage({ token: "tok", payload: loud });
  assert.deepEqual(message, { token: "tok", data: loud.data, android: { priority: "high", ttl: "14400s" } });
  assert.equal(fcmMessage({ token: "tok", payload: quiet }).android.priority, "normal");
  for (const value of Object.values(message.data)) assert.equal(typeof value, "string");

  const v1 = buildPushPayload({ eventType: "verse_join_requested", eventId: 3, attachmentTag: TAG, category: "verseJoinRequests" });
  assert.equal(JSON.parse(apnsBody(withBadge(v1, 9))).aps.badge, 9);
});

// The same payloads over a real HTTP/2 connection, so the headers are what
// Apple would see.
const { privateKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256", privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" },
});
const apnsConfig = { teamId: "ABCDE12345", keyId: "FGHIJ67890", topic: "com.rorasocial.trial", privateKey };
let server, endpoint, received = [];
before(async () => {
  server = createServer();
  server.on("stream", (stream, headers) => {
    let body = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => { body += chunk; });
    stream.on("end", () => { received.push({ headers, body }); stream.respond({ ":status": 200 }); stream.end(); });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${server.address().port}`;
});
after(() => { closeApnsSessions(); server?.close(); });

test("APNs on the wire: the conversation key is the collapse id; the body is the v2 body", async () => {
  received = [];
  resetApnsTokenCache();
  const payload = buildConversationPayload({ eventId: 9, attachmentTag: TAG, groupKey: GROUP, unread: 2, alert: true, badge: 4 });
  const result = await sendApns({ token: "f".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  assert.equal(result.accepted, true);
  const [{ headers, body }] = received;
  assert.equal(headers["apns-collapse-id"], GROUP);
  assert.equal(headers["apns-push-type"], "alert");
  assert.equal(headers["apns-priority"], "10");
  assert.equal(body, apnsBody(payload));

  received = [];
  const quiet = buildConversationPayload({ eventId: 10, attachmentTag: TAG, groupKey: GROUP, unread: 3, alert: false, badge: null });
  assert.equal((await sendApns({ token: "f".repeat(64), payload: quiet, config: apnsConfig, environment: "development", endpoint })).accepted, true);
  assert.equal(received[0].headers["apns-priority"], "5", "a quiet update is not urgent");
  assert.equal(received[0].headers["apns-collapse-id"], GROUP);

  received = [];
  const v1 = buildPushPayload({ eventType: "verse_join_requested", eventId: 3, attachmentTag: TAG, category: "verseJoinRequests" });
  await sendApns({ token: "f".repeat(64), payload: v1, config: apnsConfig, environment: "development", endpoint });
  assert.equal(received[0].headers["apns-priority"], "10", "protocol 1 is unchanged");
});

test("FCM on the wire: a v2 message has no notification block and no collapse key", async () => {
  resetFcmTokenCache();
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("oauth2")) return { ok: true, status: 200, json: async () => ({ access_token: "synthetic" }) };
    return { ok: true, status: 200, json: async () => ({ name: "projects/p/messages/1" }) };
  };
  const payload = buildConversationPayload({ eventId: 9, attachmentTag: TAG, groupKey: GROUP, unread: 1, alert: true, badge: 1 });
  const result = await sendFcm({ token: "x".repeat(140), payload, config: { clientEmail: "c@p.iam", privateKey: rsa.privateKey, projectId: "p" }, fetchImpl });
  assert.equal(result.accepted, true);
  const sent = JSON.parse(calls.find((c) => c.url.includes("messages:send")).init.body).message;
  assert.equal("notification" in sent, false);
  assert.equal("collapse_key" in sent.android, false);
  assert.equal(sent.android.priority, "high");
  assert.deepEqual(sent.data, payload.data);
});

// ─── 3. Negotiation and activation ──────────────────────────────────

test("the cohort: unset is off, 'all' is everyone, a list is exactly those accounts", () => {
  assert.equal(protocol.cohortAllows(11, undefined), false);
  assert.equal(protocol.cohortAllows(11, ""), false);
  assert.equal(protocol.cohortAllows(11, "  "), false);
  assert.equal(protocol.cohortAllows(11, "all"), true);
  assert.equal(protocol.cohortAllows(11, "ALL"), true);
  assert.equal(protocol.cohortAllows(11, "28, 11 ,50"), true);
  assert.equal(protocol.cohortAllows(12, "28,11,50"), false);
  assert.equal(protocol.cohortAllows(11, "11x,*,-1"), false, "junk never widens the cohort");
  assert.equal(protocol.cohortAllows(0, "all"), false);
  assert.equal(protocol.cohortAllows(null, "all"), false);
});

test("a registration asks for at most what the server speaks; anything else is protocol 1", () => {
  assert.equal(protocol.requestedProtocol(undefined), 1);
  assert.equal(protocol.requestedProtocol({}), 1);
  assert.equal(protocol.requestedProtocol({ notifications: 1 }), 1);
  assert.equal(protocol.requestedProtocol({ notifications: 2 }), 2);
  assert.equal(protocol.requestedProtocol({ notifications: 7 }), 2, "a newer build is answered with 2");
  assert.equal(protocol.requestedProtocol({ notifications: 2.5 }), 1);

  const base = { platform: "android", token: "x".repeat(120) };
  assert.deepEqual(pushRegisterSchema.parse({ ...base, capabilities: { notifications: 2 } }).capabilities, { notifications: 2 });
  for (const junk of ["2", { notifications: "2" }, { notifications: 0 }, null, 7]) {
    const parsed = pushRegisterSchema.safeParse({ ...base, capabilities: junk });
    assert.equal(parsed.success, true, "a malformed capability never fails the registration");
    assert.equal(parsed.data.capabilities, undefined);
  }
});

/** A PostgREST-shaped double for the one column. */
function protocolDb({ value = 1, missing = false, fail = null } = {}) {
  const calls = [];
  const db = {
    from(table) {
      const q = { table, filters: [], op: "select" };
      const chain = {
        select(cols) { q.cols = cols; return chain; },
        update(patch) { q.op = "update"; q.patch = patch; return chain; },
        eq(k, v) { q.filters.push(["eq", k, v]); return chain; },
        neq(k, v) { q.filters.push(["neq", k, v]); return chain; },
        maybeSingle() { return chain; },
        then(resolve, reject) {
          calls.push(q);
          if (fail) return Promise.resolve({ error: fail }).then(resolve, reject);
          if (missing) return Promise.resolve({ error: { code: q.op === "update" ? "PGRST204" : "42703", message: "column push_installations.protocol does not exist" } }).then(resolve, reject);
          if (q.op === "update") { if (q.filters.some(([op, k, v]) => op === "neq" && v !== value)) value = q.patch.protocol; return Promise.resolve({ error: null }).then(resolve, reject); }
          return Promise.resolve({ data: { protocol: value }, error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
  return { db, calls, current: () => value };
}

test("the stored protocol: read, written only on change, and a missing column is protocol 1", async () => {
  protocol.resetProtocolColumnState();
  const store = protocolDb({ value: 1 });
  assert.equal(await protocol.readStoredProtocol(INSTALLATION, store.db, NOW), 1);
  assert.deepEqual(await protocol.writeStoredProtocol({ installationId: INSTALLATION, userId: 11, protocol: 2 }, store.db, NOW), { stored: true, protocol: 2 });
  const write = store.calls.at(-1);
  assert.deepEqual(write.patch, { protocol: 2 });
  assert.deepEqual(write.filters, [["eq", "installation_id", INSTALLATION], ["eq", "user_id", 11], ["neq", "protocol", 2]],
    "conditional on the account, and a no-op when nothing changed");
  assert.equal(await protocol.readStoredProtocol(INSTALLATION, store.db, NOW), 2);

  protocol.resetProtocolColumnState();
  const missing = protocolDb({ missing: true });
  assert.equal(await protocol.readStoredProtocol(INSTALLATION, missing.db, NOW), 1);
  assert.deepEqual(await protocol.writeStoredProtocol({ installationId: INSTALLATION, userId: 11, protocol: 2 }, missing.db, NOW), { stored: false, protocol: 1 });
  assert.equal(missing.calls.length, 1, "a missing column is remembered: no failing query per registration");
  assert.equal(await protocol.readStoredProtocol(INSTALLATION, missing.db, NOW + 61_000), 1);
  assert.equal(missing.calls.length, 2, "and looked for again a minute later, so applying the migration needs no restart");

  protocol.resetProtocolColumnState();
  await assert.rejects(protocol.readStoredProtocol(INSTALLATION, protocolDb({ fail: { code: "08006" } }).db, NOW), "any other failure is not a guess");
});

test("effective protocol: the cohort is checked first, and off costs no query", async () => {
  protocol.resetProtocolColumnState();
  const store = protocolDb({ value: 2 });
  assert.equal(await protocol.effectiveProtocol(installationRow(), { db: store.db, cohort: undefined }), 1);
  assert.equal(store.calls.length, 0);
  assert.equal(await protocol.effectiveProtocol(installationRow(), { db: store.db, cohort: "11" }), 2);
  assert.equal(await protocol.effectiveProtocol(installationRow({ user_id: 12 }), { db: store.db, cohort: "11" }), 1);
  assert.equal(await protocol.effectiveProtocol(installationRow({ user_id: null }), { db: store.db, cohort: "all" }), 1);
  assert.equal(await protocol.effectiveProtocol(installationRow(), { db: protocolDb({ value: 1 }).db, cohort: "all" }), 1);
});

// ─── 4. The display credential ──────────────────────────────────────

test("a credential verifies for its own binding and nothing else", () => {
  const row = installationRow();
  const issued = credential.issueDisplayCredential({ installation: row, now: NOW });
  assert.match(issued.credential, /^rpd1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);
  assert.equal(issued.expiresAt, new Date(NOW - (NOW % 1000) + 30 * 86400_000).toISOString());

  const parsed = credential.parseDisplayCredential(issued.credential, { now: NOW + 1000 });
  assert.deepEqual({ ...parsed, issuedAt: undefined }, { ok: true, installationId: INSTALLATION, revision: 4, userId: 11, issuedAt: undefined });
  assert.deepEqual(credential.bindingStillCurrent(parsed, row, { protocol: 2, now: NOW }), { ok: true });

  const revoked = (changes, protocolValue = 2) =>
    credential.bindingStillCurrent(parsed, changes === null ? null : installationRow(changes), { protocol: protocolValue, now: NOW });
  assert.equal(revoked({ attachment_revision: 5 }).code, "credential_revoked", "logout / account switch / revoke-all bump the revision");
  assert.equal(revoked({ user_id: 12, attachment_revision: 5 }).code, "credential_revoked");
  assert.equal(revoked({ user_id: null, attachment_revision: 5 }).code, "credential_revoked");
  assert.equal(revoked({ disabled_at: "2026-10-02T00:00:00Z" }).code, "credential_revoked");
  assert.equal(revoked({ expires_at: "2026-10-01T00:00:00Z" }).code, "credential_revoked");
  assert.equal(revoked(null).code, "credential_revoked", "deleted with the account");
  assert.equal(revoked({}, 1).code, "credential_revoked", "a downgraded build no longer reads details");
});

test("a credential cannot be forged, edited, carried across secrets, or used past 30 days", () => {
  const issued = credential.issueDisplayCredential({ installation: installationRow(), now: NOW }).credential;
  const [prefix, body, mac] = issued.split(".");
  const editedBody = Buffer.from(Buffer.from(body, "base64url").toString().replace(":11:", ":12:")).toString("base64url");
  const cases = {
    missing: undefined,
    empty: "",
    junk: "Bearer nonsense",
    editedAccount: `${prefix}.${editedBody}.${mac}`,
    flippedMac: `${prefix}.${body}.${mac.slice(0, -1)}${mac.endsWith("A") ? "B" : "A"}`,
    otherPrefix: `rpd2.${body}.${mac}`,
  };
  for (const [name, value] of Object.entries(cases)) {
    assert.equal(credential.parseDisplayCredential(value, { now: NOW }).code, "credential_invalid", name);
  }
  assert.equal(credential.parseDisplayCredential(issued, { now: NOW, secret: "a-different-server-secret" }).code, "credential_invalid");
  assert.equal(credential.parseDisplayCredential(issued, { now: NOW + 30 * 86400_000 + 1000 }).code, "credential_expired");
  const future = credential.issueDisplayCredential({ installation: installationRow(), now: NOW + 3600_000 }).credential;
  assert.equal(credential.parseDisplayCredential(future, { now: NOW }).code, "credential_invalid", "not issued in the future");
  assert.equal(credential.issueDisplayCredential({ installation: installationRow(), now: NOW, secret: "" }), null, "no key, no credential");
  const shortAttachment = credential.issueDisplayCredential({ installation: installationRow({ expires_at: "2026-10-10T00:00:00Z" }), now: NOW });
  assert.equal(shortAttachment.expiresAt, "2026-10-10T00:00:00.000Z", "never outlives its attachment");
});

test("the conversation key is opaque, per installation binding, and computable by the app from its secret", () => {
  const key = (overrides = {}) => credential.conversationKey({ installationId: INSTALLATION, revision: 4, threadId: "812", ...overrides });
  assert.match(key(), /^[a-f0-9]{32}$/);
  assert.equal(key(), key(), "stable for one binding and conversation");
  assert.notEqual(key({ threadId: "813" }), key());
  assert.notEqual(key({ installationId: OTHER_INSTALLATION }), key(), "two phones are not linkable by the providers");
  assert.notEqual(key({ revision: 5 }), key(), "a new binding starts new keys");
  const secret = credential.conversationSecret({ installationId: INSTALLATION, revision: 4 });
  // What the app does with `display.conversationSecret` (contract §4).
  assert.equal(credential.conversationKeyFromSecret(Buffer.from(secret.toString("base64url"), "base64url"), "812"), key());
  // The published test vector (contract §4): secret = 32 bytes of 0x01.
  assert.equal(credential.conversationKeyFromSecret(Buffer.alloc(32, 1), "812"), CONTRACT_VECTOR);
});
// Published in the contract (§4) so both phones can check their HMAC against
// the server's. Computed independently of this code:
//   python3 -c "import hmac,hashlib;print(hmac.new(bytes([1]*32),b'rora.push.conversation.v1|812',hashlib.sha256).hexdigest()[:32])"
const CONTRACT_VECTOR = "221d4689dd4b807b1fe3d619f93ebcc0";

// ─── 5. The dispatcher branch ───────────────────────────────────────

function dmEvent(overrides = {}) {
  return {
    id: 9001, user_id: 11, actor_id: 22, event_type: "direct_message_received", status: "read",
    target_type: "main_message", target_id: "5001", created_at: "2026-10-02T20:59:00Z",
    nav_target: { route: "messages", threadId: "812" }, ...overrides,
  };
}

function dispatchHarness({
  row = installationRow(), eventRow = dmEvent(), protocolValue = 2, superseded = false, unread = 3,
  alert = { alert: true, reason: "first_of_run" }, badge = { badge: 7, messages: 4, inbox: 3 }, failConversation = false,
  deliveryRow = { id: 501, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "directMessages", attempts: 1, outcome_uncertain: false },
} = {}) {
  const calls = { suppressed: [], failed: [], completed: [], sent: [], conversation: [] };
  const conversation = {
    protocolFor: async () => protocolValue,
    superseded: async (args) => { calls.conversation.push(["superseded", args]); if (failConversation) throw Object.assign(new Error("x"), { code: "08006" }); return superseded; },
    unread: async (args) => { calls.conversation.push(["unread", args]); return unread; },
    alertDecision: async (args) => { calls.conversation.push(["alert", args]); return alert; },
    badgeTotal: async (userId) => { calls.conversation.push(["badge", userId]); return badge; },
  };
  return {
    calls, delivery: deliveryRow,
    deps: {
      db: null,
      now: () => NOW,
      providerStatus: () => ({
        enabled: true, environment: "development",
        apns: { ready: true, reason: null, appNamespace: "com.rorasocial.trial", topic: "com.rorasocial.trial" },
        fcm: { ready: true, reason: null, appNamespace: "com.rorasocial.trial", projectId: "p" },
        available: { ios: true, android: true },
      }),
      installationModel: {
        findByInstallationId: async () => row, readToken: async () => "device-token",
        disableInstallation: async () => ({}), noteFailure: async () => 1, isPushStoreMissing: () => false,
      },
      deliveryModel: {
        readEventForDelivery: async () => eventRow,
        suppressDelivery: async (args) => { calls.suppressed.push(args); },
        failDelivery: async (args) => { calls.failed.push(args); return args.retryable ? "retry" : "failed"; },
        completeDelivery: async (args) => { calls.completed.push(args); },
        isPushStoreMissing: () => false,
      },
      authority: {
        ageStatus: async () => ({ minorMode: false }),
        checkCurrentEvent: async () => ({ ok: true }),
        getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }),
      },
      conversation,
      sendApns: async (args) => { calls.sent.push(args); return { accepted: true, uncertain: false, messageId: "m1" }; },
      sendFcm: async (args) => { calls.sent.push(args); return { accepted: true, uncertain: false, messageId: "m1" }; },
    },
  };
}

test("protocol 2: a DM is sent as the conversation's current notification", async () => {
  const h = dispatchHarness();
  const result = await sendOne(h.delivery, h.deps);
  assert.deepEqual(result, { outcome: "accepted", protocol: 2, alert: true });
  const [{ payload }] = h.calls.sent;
  assert.equal(payload.data.v, "2");
  assert.equal(payload.data.n, "3");
  assert.equal(payload.data.s, "1");
  assert.equal(payload.data.b, "7");
  assert.equal(payload.data.g, credential.conversationKey({ installationId: INSTALLATION, revision: 4, threadId: "812" }));
  assert.equal(payload.collapseId, payload.data.g);
  assert.deepEqual(h.calls.completed.map((c) => c.id), [501]);
});

test("protocol 2: a quiet update, an unknown badge, a superseded push and a read conversation", async () => {
  const quiet = dispatchHarness({ alert: { alert: false, reason: "run_already_alerted" }, badge: { badge: null } });
  await sendOne(quiet.delivery, quiet.deps);
  const [{ payload }] = quiet.calls.sent;
  assert.equal(payload.data.s, "0");
  assert.equal("b" in payload.data, false);
  assert.equal(payload.apns.sound, false);
  assert.equal("badge" in payload.apns, false, "unknown is never sent as 0");

  const replaced = dispatchHarness({ superseded: true });
  assert.deepEqual(await sendOne(replaced.delivery, replaced.deps), { outcome: "suppressed", reason: "superseded" });
  assert.equal(replaced.calls.sent.length, 0);

  const read = dispatchHarness({ unread: 0 });
  assert.deepEqual(await sendOne(read.delivery, read.deps), { outcome: "suppressed", reason: "already_seen" });
  assert.equal(read.calls.sent.length, 0);
});

test("protocol 2: a failed conversation read retries; it never sends a guess", async () => {
  const h = dispatchHarness({ failConversation: true });
  assert.deepEqual(await sendOne(h.delivery, h.deps), { outcome: "retry", reason: "conversation_unavailable" });
  assert.equal(h.calls.sent.length, 0);
  assert.deepEqual(h.calls.failed.map((f) => [f.code, f.retryable]), [["conversation_unavailable", true]]);
});

test("protocol 2: a stale binding is suppressed before any conversation work", async () => {
  const h = dispatchHarness({ row: installationRow({ attachment_revision: 5 }) });
  assert.deepEqual(await sendOne(h.delivery, h.deps), { outcome: "suppressed", reason: "binding_superseded" });
  assert.equal(h.calls.conversation.length, 0);
});

test("protocol 1 (old builds, or activation off): exactly the v1 payload, no conversation reads", async () => {
  const h = dispatchHarness({ protocolValue: 1 });
  assert.deepEqual(await sendOne(h.delivery, h.deps), { outcome: "accepted" });
  const [{ payload }] = h.calls.sent;
  assert.deepEqual(payload, buildPushPayload({ eventType: "direct_message_received", eventId: 9001, attachmentTag: payload.data.a, category: "directMessages" }));
  assert.equal(h.calls.conversation.length, 0);

  // A harness that predates v2 (no `conversation` dependency) is protocol 1.
  const legacy = dispatchHarness();
  delete legacy.deps.conversation;
  assert.deepEqual(await sendOne(legacy.delivery, legacy.deps), { outcome: "accepted" });
  assert.equal(legacy.calls.sent[0].payload.data.v, "1");
});

test("protocol 2, other categories: v1 copy, plus the badge on an iPhone only", async () => {
  const joinEvent = dmEvent({ event_type: "verse_join_requested", status: "actionable", nav_target: { route: "verse_preview", verseId: 77 } });
  const delivery = { id: 502, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "verseJoinRequests", attempts: 1 };

  const ios = dispatchHarness({ eventRow: joinEvent });
  await sendOne(delivery, ios.deps);
  assert.equal(ios.calls.sent[0].payload.data.v, "1");
  assert.deepEqual(ios.calls.sent[0].payload.apns, { badge: 7 });

  const android = dispatchHarness({ eventRow: joinEvent, row: installationRow({ platform: "android", provider: "fcm" }) });
  await sendOne(delivery, android.deps);
  assert.equal("apns" in android.calls.sent[0].payload, false);
  assert.equal(android.calls.conversation.some(([name]) => name === "badge"), false, "no badge read for a payload that cannot carry one");
});

test("payloadFor hands the run decision the delivery and the installation", async () => {
  const h = dispatchHarness();
  await payloadFor({ delivery: h.delivery, installation: installationRow(), event: dmEvent() }, h.deps);
  const alertCall = h.calls.conversation.find(([name]) => name === "alert")[1];
  assert.equal(alertCall.delivery.id, 501);
  assert.equal(alertCall.installationId, INSTALLATION);
  assert.equal(h.calls.conversation.find(([name]) => name === "unread")[1].threadId, "812");
});

// ─── 6. Registration ────────────────────────────────────────────────

function registrationHarness({ stored = 1, cohort = true, keys = true, writeFails = false, existing = null } = {}) {
  const calls = { writes: [] };
  const created = installationRow({ attachment_revision: 1 });
  return {
    calls,
    deps: {
      providerStatus: () => ({
        enabled: true, environment: "development",
        apns: { ready: true, appNamespace: "com.rorasocial.trial" }, fcm: { ready: true, appNamespace: "com.rorasocial.trial" },
      }),
      installationModel: {
        hashToken: (token) => `hash:${token.slice(0, 8)}`,
        findByInstallationId: async () => existing,
        findLiveByTokenHash: async () => null,
        createAttachedInstallation: async () => created,
        touchAttachment: async () => existing,
        replaceToken: async ({ installation }) => ({ ...installation, token_hash: "hash:rotated" }),
        attachAccount: async ({ installation, userId }) => ({ ...installation, user_id: userId, attachment_revision: installation.attachment_revision + 1 }),
        isPushStoreMissing: () => false,
      },
      protocol: {
        write: async (args) => { calls.writes.push(args); if (writeFails) throw Object.assign(new Error("x"), { code: "08006" }); return { stored: true, protocol: args.protocol === 2 ? stored === "missing" ? 1 : 2 : 1 }; },
        cohortAllows: () => cohort,
        keysAvailable: () => keys,
      },
      now: () => NOW,
    },
  };
}

const IOS_TOKEN = "ab".repeat(32);

test("a capable build in the cohort is answered protocol 2 with the display bundle", async () => {
  const h = registrationHarness();
  const result = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN, capabilities: { notifications: 2 } }, h.deps);
  assert.equal(result.status, 201);
  const { registration } = result.body;
  assert.equal(registration.protocol, 2);
  assert.deepEqual(Object.keys(registration.display).sort(), ["avatarPath", "bindingPath", "conversationSecret", "credential", "detailsPath", "expiresAt"]);
  assert.equal(registration.display.detailsPath, "/rora/main/push/display");
  assert.equal(registration.display.avatarPath, "/rora/main/push/display/avatar");
  assert.equal(registration.display.bindingPath, "/rora/main/push/display/binding", "r5: native's post-session binding check");
  const parsed = credential.parseDisplayCredential(registration.display.credential, { now: NOW });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.revision, 1);
  assert.equal(parsed.userId, 11);
  const secret = Buffer.from(registration.display.conversationSecret, "base64url");
  assert.equal(secret.length, 32);
  assert.equal(credential.conversationKeyFromSecret(secret, "812"),
    credential.conversationKey({ installationId: registration.installationId, revision: 1, threadId: "812" }));
  assert.deepEqual(h.calls.writes, [{ installationId: INSTALLATION, userId: 11, protocol: 2 }]);
});

test("protocol 1 answers: cohort off, no capability (a downgrade), no column, a failed write, no key", async () => {
  const cases = [
    ["cohort off", registrationHarness({ cohort: false }), { notifications: 2 }, 2],
    ["no capability", registrationHarness(), undefined, 1],
    ["column missing", registrationHarness({ stored: "missing" }), { notifications: 2 }, 2],
    ["write fails", registrationHarness({ writeFails: true }), { notifications: 2 }, 2],
    ["no server key", registrationHarness({ keys: false }), { notifications: 2 }, 2],
  ];
  for (const [name, h, capabilities, written] of cases) {
    const result = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN, capabilities }, h.deps);
    assert.equal(result.status, 201, `${name}: the registration itself succeeds`);
    assert.equal(result.body.registration.protocol, 1, name);
    assert.equal("display" in result.body.registration, false, name);
    assert.equal(h.calls.writes[0].protocol, written, `${name}: the device's own capability is still recorded`);
  }
});

test("relaunch and token rotation keep the revision, so an issued credential stays valid", async () => {
  const existing = installationRow({ token_hash: `hash:${IOS_TOKEN.slice(0, 8)}` });
  const before = credential.issueDisplayCredential({ installation: existing, now: NOW }).credential;

  const relaunch = registrationHarness({ existing });
  const relaunched = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN, installationId: INSTALLATION, capabilities: { notifications: 2 } }, relaunch.deps);
  assert.equal(relaunched.status, 200);
  assert.equal(relaunched.body.registration.protocol, 2);

  const rotate = registrationHarness({ existing });
  const rotated = await attachInstallation({ userId: 11, platform: "ios", token: "cd".repeat(32), installationId: INSTALLATION, capabilities: { notifications: 2 } }, rotate.deps);
  assert.equal(rotated.status, 200);
  const parsed = credential.parseDisplayCredential(before, { now: NOW });
  assert.deepEqual(credential.bindingStillCurrent(parsed, { ...existing, token_hash: "hash:rotated" }, { protocol: 2, now: NOW }), { ok: true });
  assert.equal(rotated.body.registration.attachmentTag, relaunched.body.registration.attachmentTag);
});

test("an account switch on the phone is a new binding: the old credential is revoked", async () => {
  const existing = installationRow({ user_id: null, attachment_revision: 5 });
  const old = credential.parseDisplayCredential(credential.issueDisplayCredential({ installation: installationRow({ attachment_revision: 4 }), now: NOW }).credential, { now: NOW });
  const h = registrationHarness({ existing });
  const result = await attachInstallation({ userId: 12, platform: "ios", token: IOS_TOKEN, installationId: INSTALLATION, capabilities: { notifications: 2 } }, h.deps);
  assert.equal(result.status, 201);
  const fresh = credential.parseDisplayCredential(result.body.registration.display.credential, { now: NOW });
  assert.equal(fresh.userId, 12);
  assert.equal(fresh.revision, 6);
  assert.equal(credential.bindingStillCurrent(old, installationRow({ user_id: 12, attachment_revision: 6 }), { protocol: 2, now: NOW }).code, "credential_revoked");
});

test("negotiateProtocol without protocol dependencies (pre-v2 harness) is protocol 1", async () => {
  const result = await negotiateProtocol({ status: 200, installation: installationRow(), userId: 11, capabilities: { notifications: 2 } }, { now: () => NOW });
  assert.equal(result.body.registration.protocol, 1);
});

// ─── 7. Display details ─────────────────────────────────────────────

function detailsDb(tables) {
  return {
    from(table) {
      let rows = [...(tables[table] || [])];
      let single = false;
      const chain = {
        select() { return chain; },
        eq(k, v) { rows = rows.filter((r) => String(r[k]) === String(v)); return chain; },
        neq(k, v) { rows = rows.filter((r) => String(r[k]) !== String(v)); return chain; },
        gt(k, v) { rows = rows.filter((r) => Date.parse(r[k]) > Date.parse(v)); return chain; },
        limit(n) { rows = rows.slice(0, n); return chain; },
        maybeSingle() { single = true; return chain; },
        then(resolve, reject) {
          return Promise.resolve({ data: single ? rows[0] || null : rows, count: rows.length, error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
}

function detailsHarness({ verdict = { ok: true }, kind = "dm", title = null, lastRead = "2026-10-02T20:00:00Z", messages = 3, picture = "https://storage.example/pic.jpg", avatar = { bucket: "avatars", objectKey: "22/p.jpg" }, eventRow = dmEvent() } = {}) {
  const tables = {
    main_message_threads: [{ id: 812, kind, title }],
    main_message_participants: [
      { thread_id: 812, user_id: 11, last_read_at: lastRead },
      { thread_id: 812, user_id: 22, last_read_at: null },
    ],
    main_messages: Array.from({ length: messages }, (_, i) => ({ id: 5001 + i, thread_id: 812, sender_id: 22, created_at: `2026-10-02T20:5${i}:00Z` })),
    rora: [{ id: 22, username: "leahspikes", name: "Leah" }],
    user_profiles: [{ user_id: 22, profile_picture: picture }],
  };
  const seen = { avatarArgs: [] };
  return {
    seen,
    deps: {
      db: detailsDb(tables),
      now: () => NOW,
      readEvent: async () => eventRow,
      checkCurrentEvent: async () => verdict,
      badgeTotal: async () => ({ badge: 9, messages: 6, inbox: 3 }),
      avatarObjectFor: async (args) => { seen.avatarArgs.push(args); return avatar; },
    },
  };
}

test("display details: a DM names the counterpart the way the Messages list does", async () => {
  const h = detailsHarness();
  const result = await displayDetails({ userId: 11, eventId: "9001" }, h.deps);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    v: 2, kind: "dm", unread: 3,
    text: { title: "Leah", body: "sent you 3 new messages" },
    lock: { title: "Rora", body: "You have 3 new messages" },
    avatar: true, badge: 9,
  });
  assert.deepEqual(h.seen.avatarArgs, [{ picture: "https://storage.example/pic.jpg", viewerId: 11 }], "authorized for the recipient");
  assert.equal(titleFor({ thread: { kind: "dm" }, counterpart: { name: null, username: "leahspikes" } }), "leahspikes");
  assert.equal(titleFor({ thread: { kind: "dm" }, counterpart: null }), "Direct message");
});

test("display details: a group uses its own identity and count, never the latest sender", async () => {
  const h = detailsHarness({ kind: "group", title: "Weekend plans", messages: 12 });
  const { body } = await displayDetails({ userId: 11, eventId: 9001 }, h.deps);
  assert.equal(body.kind, "group");
  assert.deepEqual(body.text, { title: "Weekend plans", body: "9+ new messages" });
  assert.equal(body.avatar, false);
  assert.equal(h.seen.avatarArgs.length, 0, "no picture is looked up for a group");
  assert.deepEqual(displayText({ kind: "group", unread: 1, title: "x" }).text, { title: "x", body: "1 new message" });
  assert.equal(titleFor({ thread: { kind: "group", title: "  " } }), "Group conversation");
});

test("display details: read elsewhere is unread 0 with nothing to show", async () => {
  const h = detailsHarness({ lastRead: "2026-10-02T21:00:00Z" });
  const { status, body } = await displayDetails({ userId: 11, eventId: 9001 }, h.deps);
  assert.equal(status, 200);
  assert.equal(body.unread, 0);
  assert.equal(body.text, null);
  assert.equal(body.lock, null);
  assert.equal(body.avatar, false);
});

test("display details: every refusal is the same 404, and a failed authority read is 503", async () => {
  const refusals = {
    denied: detailsHarness({ verdict: { suppress: true, reason: "relationship_denied" } }),
    otherAccount: detailsHarness({ eventRow: dmEvent({ user_id: 12 }) }),
    notADm: detailsHarness({ eventRow: dmEvent({ event_type: "verse_join_requested" }) }),
    noThread: detailsHarness({ eventRow: dmEvent({ nav_target: {} }) }),
    gone: detailsHarness({ eventRow: null }),
  };
  for (const [name, h] of Object.entries(refusals)) {
    const result = await displayDetails({ userId: 11, eventId: 9001 }, h.deps);
    assert.deepEqual(result, { status: 404, body: { code: "unavailable" } }, name);
    assert.equal(h.seen.avatarArgs.length, 0, `${name}: no picture looked up`);
  }
  assert.deepEqual(await displayDetails({ userId: 11, eventId: "9001; drop" }, detailsHarness().deps), { status: 404, body: { code: "unavailable" } });
  const retry = await displayDetails({ userId: 11, eventId: 9001 }, detailsHarness({ verdict: { retry: true, reason: "x" } }).deps);
  assert.equal(retry.status, 503);
});

test("avatar objects: only Rora-hosted pictures this viewer may see; never a proxy", async () => {
  const authority = (overrides = {}) => ({
    classifyMediaValue: async (value) => value.startsWith("https://storage/") ? { class: "rora_storage", bucket: "avatars", objectKey: "22/p.jpg" }
      : value.startsWith("https://media/") ? { class: "rora_media_reference", bucket: "avatars", objectKey: "22/q.jpg" }
        : { class: "external_provider" },
    authorizeOwnedMedia: async ({ viewerId }) => (viewerId === 11 ? { bucket: "avatars", object_key: "22/p.jpg" } : null),
    restrictionForObject: async () => null,
    viewerMayHaveRestrictedMedia: async () => false,
    ...overrides,
  });
  assert.deepEqual(await avatarObjectFor({ picture: "https://storage/a", viewerId: 11, authority: authority() }), { bucket: "avatars", objectKey: "22/p.jpg" });
  assert.ok(await avatarObjectFor({ picture: "https://media/a", viewerId: 11, authority: authority() }));
  assert.equal(await avatarObjectFor({ picture: "https://provider/default.png", viewerId: 11, authority: authority() }), null, "default/external: the bundled icon");
  assert.equal(await avatarObjectFor({ picture: "https://storage/a", viewerId: 12, authority: authority() }), null, "private stays private");
  assert.equal(await avatarObjectFor({ picture: "https://storage/a", viewerId: 11, authority: authority({ restrictionForObject: async () => "mature" }) }), null, "restricted stays restricted");
  assert.equal(await avatarObjectFor({ picture: null, viewerId: 11, authority: authority() }), null);
});

test("the badge: one total, unknown when any part fails, never a fake zero", async () => {
  const counters = (direct, lookInto, inbox) => ({
    countUnreadThreads: async () => (direct instanceof Error ? Promise.reject(direct) : direct),
    countUnreadLookInto: async () => (lookInto instanceof Error ? Promise.reject(lookInto) : lookInto),
    getUnreadCount: async () => (inbox instanceof Error ? Promise.reject(inbox) : inbox),
  });
  assert.deepEqual(await badgeTotal(11, counters(4, 1, 3)), { badge: 8, messages: 5, inbox: 3 });
  assert.deepEqual(await badgeTotal(11, counters(0, 0, 0)), { badge: 0, messages: 0, inbox: 0 }, "a KNOWN zero clears the badge");
  assert.deepEqual(await badgeTotal(11, counters(4, new Error("look into down"), 3)), { badge: null });
  assert.deepEqual(await badgeTotal(11, counters(4, 1, new Error("inbox down"))), { badge: null });
  assert.deepEqual(await badgeTotal(11, counters(4, undefined, 3)), { badge: null });
});

// ─── 8. The routes ──────────────────────────────────────────────────

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: undefined, ended: false, headersSent: false };
  res.set = (k, v) => { res.headers[k.toLowerCase()] = v; return res; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; res.ended = true; res.headersSent = true; return res; };
  res.end = () => { res.ended = true; res.headersSent = true; return res; };
  return res;
}

function routeDeps({ row = installationRow(), stored = 2, allowed = true, details = { status: 200, body: { v: 2 } }, streamed = [], badge = { badge: 3, messages: 2, inbox: 1 } } = {}) {
  return {
    installationModel: { findByInstallationId: async () => row },
    readStoredProtocol: async () => stored,
    rateLimit: async () => ({ allowed }),
    details: async (args) => (typeof details === "function" ? details(args) : details),
    badgeTotal: async () => badge,
    stream: async (args) => { streamed.push(args); args.res.status(200).end(); },
    sendMediaFailure: async (res) => res.status(404).json({ ok: false }),
    privateCorp: async () => "same-site",
    now: () => NOW,
  };
}

const request = (token, query = { e: "9001" }) => ({ headers: token === undefined ? {} : { authorization: `Bearer ${token}` }, query, get(name) { return this.headers[name.toLowerCase()]; } });
const goodToken = () => credential.issueDisplayCredential({ installation: installationRow(), now: NOW }).credential;

test("routes: the credential is required, and its failures are the documented 401s", async () => {
  const cases = [
    [undefined, routeDeps(), 401, "credential_invalid"],
    ["rpd1.nope.nope", routeDeps(), 401, "credential_invalid"],
    [goodToken(), routeDeps({ row: installationRow({ attachment_revision: 5 }) }), 401, "credential_revoked"],
    [goodToken(), routeDeps({ stored: 1 }), 401, "credential_revoked"],
    [goodToken(), routeDeps({ row: null }), 401, "credential_revoked"],
    [goodToken(), routeDeps({ allowed: false }), 429, "rate_limited"],
  ];
  for (const [token, deps, status, code] of cases) {
    const res = fakeRes();
    await routes.getDisplayDetails(deps)(request(token), res);
    assert.equal(res.statusCode, status);
    assert.equal(res.body.code, code);
    assert.equal(res.headers["cache-control"], "private, no-store, max-age=0, must-revalidate");
  }
  const expired = credential.issueDisplayCredential({ installation: installationRow(), now: NOW - 31 * 86400_000 }).credential;
  const res = fakeRes();
  await routes.getDisplayDetails(routeDeps())(request(expired), res);
  assert.deepEqual([res.statusCode, res.body.code], [401, "credential_expired"]);
});

test("routes: details are answered for the credential's own account only", async () => {
  let asked = null;
  const res = fakeRes();
  await routes.getDisplayDetails(routeDeps({ details: (args) => { asked = args; return { status: 200, body: { v: 2, unread: 1 } }; } }))(request(goodToken(), { e: "9001", userId: "12" }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(asked, { userId: 11, eventId: "9001" }, "the account comes from the credential, never the query");
});

test("routes: avatar is 204 without a picture, private bytes with one, and passes refusals through", async () => {
  const none = fakeRes();
  await routes.getDisplayAvatar(routeDeps({ details: { status: 200, body: null, avatarObject: null } }))(request(goodToken()), none);
  assert.equal(none.statusCode, 204);

  const streamed = [];
  const bytes = fakeRes();
  await routes.getDisplayAvatar(routeDeps({ streamed, details: { status: 200, body: null, avatarObject: { bucket: "avatars", objectKey: "22/p.jpg" } } }))(request(goodToken()), bytes);
  assert.equal(streamed.length, 1);
  assert.equal(streamed[0].bucket, "avatars");
  assert.equal(streamed[0].cacheControl, "private, no-store, max-age=0, must-revalidate");
  assert.equal(streamed[0].corp, "same-site");

  const denied = fakeRes();
  await routes.getDisplayAvatar(routeDeps({ details: { status: 404, body: { code: "unavailable" } } }))(request(goodToken()), denied);
  assert.deepEqual([denied.statusCode, denied.body], [404, { code: "unavailable" }]);
});

test("routes: the badge route reads the session account and reports unknown honestly", async () => {
  const anonymous = fakeRes();
  await routes.getBadge(routeDeps())({ session: {} }, anonymous);
  assert.equal(anonymous.statusCode, 401);
  const known = fakeRes();
  await routes.getBadge(routeDeps())({ session: { user: { id: 11 } } }, known);
  assert.deepEqual(known.body, { badge: 3, messages: 2, inbox: 1, account: 11 }, "r5: the account lets a client drop a late answer from a previous session");
  const unknown = fakeRes();
  await routes.getBadge(routeDeps({ badge: { badge: null } }))({ session: { user: { id: 11 } } }, unknown);
  assert.deepEqual(unknown.body, { badge: null, account: 11 });
});

test("routes: a store failure is a 503, never a crash", async () => {
  const deps = routeDeps();
  deps.installationModel = { findByInstallationId: async () => { throw Object.assign(new Error("down"), { code: "08006" }); } };
  const res = fakeRes();
  await routes.getDisplayDetails(deps)(request(goodToken()), res);
  assert.deepEqual([res.statusCode, res.body.code], [503, "temporarily_unavailable"]);
});
