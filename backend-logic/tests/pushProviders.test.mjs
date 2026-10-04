/**
 * The provider adapters, against a real HTTP/2 server and synthetic FCM
 * responses.
 *
 * Mocked provider success is CONTRACT evidence, not delivery evidence. Nothing
 * here proves a phone displayed anything, and nothing here reaches Apple or
 * Google. What it does prove is that the adapter sends the headers the
 * documented API requires, and sorts the documented answers into the right
 * bucket — including the two that matter most: a permanent failure that must
 * never retire a registration, and an ambiguous outcome after the request
 * already went out.
 *
 * Run: node --test tests/pushProviders.test.mjs
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http2";
import { generateKeyPairSync } from "node:crypto";

import { buildPushPayload, FAILURE_CLASS } from "../pushArch/pushContract.js";
import { sendApns, resetApnsTokenCache, closeApnsSessions, openApnsSessionCount } from "../pushArch/providers/apnsAdapter.js";
import { sendFcm, resetFcmTokenCache } from "../pushArch/providers/fcmAdapter.js";
import {
  classifyApnsResponse, classifyFcmResponse,
  invalidTokenAppliesToCurrentRow, parseRetryAfterSeconds,
} from "../pushArch/providers/providerClassification.js";

const payload = buildPushPayload({
  eventType: "verse_join_requested",
  eventId: 5150,
  attachmentTag: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
  category: "verseJoinRequests",
});

// A real P-256 key, generated here. It signs a real ES256 JWT that the test
// server actually parses — no fabricated Apple credential is committed.
const { privateKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

const apnsConfig = { teamId: "ABCDE12345", keyId: "FGHIJ67890", topic: "com.rorasocial.trial", privateKey };

let server;
let endpoint;
/** Each test sets this to decide how the fake APNs answers. */
let respond = null;
/** Every request the server saw, so header assertions are against the wire. */
let received = [];

before(async () => {
  server = createServer();
  server.on("stream", (stream, headers) => {
    received.push(headers);
    respond(stream, headers);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  closeApnsSessions();
  server?.close();
});

function reset() {
  received = [];
  resetApnsTokenCache();
  resetFcmTokenCache();
}

// ─── APNs, over a real HTTP/2 connection ─────────────────────────────

test("APNs: an accepted notification carries the documented headers", async () => {
  reset();
  respond = (stream) => { stream.respond({ ":status": 200 }); stream.end(); };

  const result = await sendApns({ token: "f".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });

  assert.equal(result.accepted, true);
  assert.equal(result.uncertain, false);
  assert.ok(result.messageId, "an apns-id should be recorded for tracing");

  const [headers] = received;
  assert.equal(headers[":method"], "POST");
  assert.equal(headers[":path"], `/3/device/${"f".repeat(64)}`);
  assert.equal(headers["apns-topic"], "com.rorasocial.trial");
  assert.equal(headers["apns-push-type"], "alert");
  assert.equal(headers["apns-collapse-id"], "e5150");
  assert.match(headers.authorization, /^bearer [\w-]+\.[\w-]+\.[\w-]+$/, "a three-part ES256 JWT");

  // apns-expiration is an ABSOLUTE unix time, not a duration. A duration here
  // would expire every notification in 1970.
  const expiration = Number(headers["apns-expiration"]);
  const nowSeconds = Math.floor(Date.now() / 1000);
  assert.ok(expiration > nowSeconds, "expiration must be in the future");
  assert.ok(expiration <= nowSeconds + payload.ttlSeconds + 5, "expiration must be the TTL, not something larger");
});

test("APNs: the provider JWT is reused across sends", async () => {
  reset();
  respond = (stream) => { stream.respond({ ":status": 200 }); stream.end(); };

  await sendApns({ token: "a".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  await sendApns({ token: "b".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });

  // Apple throttles a provider that re-signs more often than every twenty
  // minutes (`TooManyProviderTokenUpdates`), so two sends must share one JWT.
  assert.equal(received[0].authorization, received[1].authorization);
});

test("APNs: a 410 is an invalid token and carries the moment it died", async () => {
  reset();
  const timestamp = Date.now() - 60_000;
  respond = (stream) => {
    stream.respond({ ":status": 410, "content-type": "application/json" });
    stream.end(JSON.stringify({ reason: "Unregistered", timestamp }));
  };

  const result = await sendApns({ token: "c".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  assert.equal(result.accepted, false);
  assert.equal(result.failureClass, FAILURE_CLASS.INVALID_TOKEN);
  assert.equal(result.code, "Unregistered");
  assert.equal(result.providerTimestampMs, timestamp);
});

test("APNs: a bad provider token is a configuration fault, not a dead device", async () => {
  reset();
  respond = (stream) => {
    stream.respond({ ":status": 403, "content-type": "application/json" });
    stream.end(JSON.stringify({ reason: "InvalidProviderToken" }));
  };

  const result = await sendApns({ token: "d".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  assert.equal(result.failureClass, FAILURE_CLASS.CONFIGURATION);
  // The whole point: one wrong key must not delete every registration it
  // touches.
  assert.notEqual(result.failureClass, FAILURE_CLASS.INVALID_TOKEN);
});

test("APNs: throttling reports Retry-After", async () => {
  reset();
  respond = (stream) => {
    stream.respond({ ":status": 429, "retry-after": "45", "content-type": "application/json" });
    stream.end(JSON.stringify({ reason: "TooManyRequests" }));
  };

  const result = await sendApns({ token: "e".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  assert.equal(result.failureClass, FAILURE_CLASS.THROTTLED);
  assert.equal(result.retryAfterSeconds, 45);
});

test("APNs: a connection dropped after the request went out is UNCERTAIN, not failed", async () => {
  reset();
  // The request arrives, then the stream dies with no response. Apple may or
  // may not have taken it, and the bookkeeping has to say so.
  respond = (stream) => { stream.destroy(); };

  const result = await sendApns({ token: "0".repeat(64), payload, config: apnsConfig, environment: "development", endpoint });
  assert.equal(result.accepted, false);
  assert.equal(result.uncertain, true, "an outcome nobody observed must not be recorded as a clean failure");
  assert.equal(result.failureClass, FAILURE_CLASS.UNCERTAIN);
});

// A dead path: everything sent on a connection is swallowed and nothing comes
// back (a NAT that forgot the connection). New connections work. This is the
// phone 8B D3 window's iPhone send at 2026-10-03 23:59Z.
function deadPathAfterFirstSession() {
  const seen = new Map();
  let sessionsSeen = 0;
  respond = (stream) => {
    if (!seen.has(stream.session)) seen.set(stream.session, (sessionsSeen += 1));
    if (seen.get(stream.session) === 1) return; // swallowed: no status, ever
    stream.respond({ ":status": 200 });
    stream.end();
  };
  return { sessions: () => sessionsSeen };
}

test("APNs: a request that gets no answer retires its connection, so the retry connects afresh and is accepted", async () => {
  reset();
  closeApnsSessions();
  const path = deadPathAfterFirstSession();
  const first = await sendApns({ token: "2".repeat(64), payload, config: apnsConfig, environment: "development", endpoint, requestTimeoutMs: 300 });
  assert.equal(first.accepted, false);
  assert.equal(first.code, "apns_timeout");
  assert.equal(first.uncertain, true, "it went out; whether Apple took it is unknown");
  const retry = await sendApns({ token: "2".repeat(64), payload, config: apnsConfig, environment: "development", endpoint, requestTimeoutMs: 300 });
  assert.equal(retry.accepted, true, `the retry reused the dead connection (${retry.code})`);
  assert.equal(path.sessions(), 2, "a second connection was opened");
  closeApnsSessions();
});

test("APNs: a connection idle past its limit is closed, and the next send opens a new one", async () => {
  reset();
  closeApnsSessions();
  const order = new Map();
  let opened = 0;
  let firstAnswered = false;
  respond = (stream) => {
    if (!order.has(stream.session)) order.set(stream.session, (opened += 1));
    const n = order.get(stream.session);
    // The first connection answers once, then its path dies while it sits
    // idle: anything sent on it later is swallowed.
    if (n === 1 && firstAnswered) return;
    if (n === 1) firstAnswered = true;
    stream.respond({ ":status": 200 });
    stream.end();
  };
  const warm = await sendApns({ token: "3".repeat(64), payload, config: apnsConfig, environment: "development", endpoint, requestTimeoutMs: 300, sessionIdleMs: 150 });
  assert.equal(warm.accepted, true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(openApnsSessionCount(), 0, "the idle connection was closed");
  const later = await sendApns({ token: "3".repeat(64), payload, config: apnsConfig, environment: "development", endpoint, requestTimeoutMs: 300, sessionIdleMs: 150 });
  assert.equal(later.accepted, true, `the send after a long idle used the stale connection (${later.code})`);
  assert.equal(opened, 2, "a new connection carried it");
  closeApnsSessions();
});

test("APNs: an unsignable key fails as configuration without reaching the network", async () => {
  reset();
  respond = (stream) => { stream.respond({ ":status": 200 }); stream.end(); };

  const result = await sendApns({
    token: "1".repeat(64), payload,
    config: { ...apnsConfig, privateKey: "-----BEGIN PRIVATE KEY-----\nnot a key\n-----END PRIVATE KEY-----" },
    environment: "development", endpoint,
  });
  assert.equal(result.failureClass, FAILURE_CLASS.CONFIGURATION);
  assert.equal(received.length, 0, "a send with no usable credential must not open a request");
});

// ─── FCM, with synthetic responses ───────────────────────────────────

const fcmConfig = { projectId: "rora-trial-proj", clientEmail: "svc@rora.iam.gserviceaccount.com", privateKey: null };

function fcmFetch(responses) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("oauth2.googleapis.com")) {
      return { ok: true, status: 200, json: async () => ({ access_token: "synthetic-access-token", expires_in: 3600 }) };
    }
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  impl.calls = calls;
  return impl;
}

const rsa = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
fcmConfig.privateKey = rsa.privateKey;

test("FCM: an accepted message carries a duration TTL, the channel and a collapse key", async () => {
  reset();
  const fetchImpl = fcmFetch([{ ok: true, status: 200, json: async () => ({ name: "projects/rora/messages/42" }) }]);

  const result = await sendFcm({ token: "x".repeat(140), payload, config: fcmConfig, fetchImpl });
  assert.equal(result.accepted, true);
  assert.equal(result.messageId, "projects/rora/messages/42");

  const send = fetchImpl.calls.find((call) => call.url.includes("messages:send"));
  const body = JSON.parse(send.init.body);
  // FCM's android.ttl is a duration STRING with an `s` suffix, unlike APNs'
  // absolute apns-expiration. Getting these two the same way round is the
  // single most common way to build a sender that silently drops everything.
  assert.match(body.message.android.ttl, /^\d+s$/);
  assert.equal(body.message.android.collapse_key, "e5150");
  assert.equal(body.message.android.notification.channel_id, "rora_notifications");
  assert.equal(body.message.android.notification.visibility, "PRIVATE");
  // Every data value must be a string, or FCM rejects the message.
  for (const value of Object.values(body.message.data)) assert.equal(typeof value, "string");
});

test("FCM: the access token is minted once and reused", async () => {
  reset();
  const fetchImpl = fcmFetch([
    { ok: true, status: 200, json: async () => ({ name: "m1" }) },
    { ok: true, status: 200, json: async () => ({ name: "m2" }) },
  ]);

  await sendFcm({ token: "y".repeat(140), payload, config: fcmConfig, fetchImpl });
  await sendFcm({ token: "z".repeat(140), payload, config: fcmConfig, fetchImpl });

  const auths = fetchImpl.calls.filter((call) => call.url.includes("oauth2.googleapis.com"));
  assert.equal(auths.length, 1, "a batch should perform one token exchange, not one per notification");
});

test("FCM: UNREGISTERED retires the registration, INVALID_ARGUMENT does not", async () => {
  reset();
  const unregistered = await sendFcm({
    token: "u".repeat(140), payload, config: fcmConfig,
    fetchImpl: fcmFetch([{
      ok: false, status: 404, headers: { get: () => null },
      json: async () => ({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }),
    }]),
  });
  assert.equal(unregistered.failureClass, FAILURE_CLASS.INVALID_TOKEN);

  reset();
  const invalid = await sendFcm({
    token: "i".repeat(140), payload, config: fcmConfig,
    fetchImpl: fcmFetch([{
      ok: false, status: 400, headers: { get: () => null },
      json: async () => ({ error: { status: "INVALID_ARGUMENT", details: [{ errorCode: "INVALID_ARGUMENT" }] } }),
    }]),
  });
  // Google lists INVALID_ARGUMENT beside UNREGISTERED, but conditionally:
  // "provided the message payload is completely valid". A sender cannot prove
  // its own payload was valid, so this must not delete registrations — a bug
  // in our message builder would otherwise wipe every device it touched.
  assert.equal(invalid.failureClass, FAILURE_CLASS.BAD_PAYLOAD);
});

test("FCM: a rejected token exchange is a configuration fault and sends nothing", async () => {
  reset();
  const fetchImpl = async (url) => {
    if (String(url).includes("oauth2.googleapis.com")) return { ok: false, status: 401, json: async () => ({}) };
    throw new Error("should not have reached messages:send");
  };
  const result = await sendFcm({ token: "q".repeat(140), payload, config: fcmConfig, fetchImpl });
  assert.equal(result.failureClass, FAILURE_CLASS.CONFIGURATION);
  assert.equal(result.accepted, false);
});

test("FCM: a timeout after the request went out is uncertain", async () => {
  reset();
  const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
  const result = await sendFcm({
    token: "t".repeat(140), payload, config: fcmConfig, fetchImpl: fcmFetch([timeout]),
  });
  assert.equal(result.uncertain, true);
  assert.equal(result.failureClass, FAILURE_CLASS.UNCERTAIN);
  assert.equal(result.code, "fcm_timeout");
});

// ─── The classification table itself ─────────────────────────────────

test("APNs reason strings are sorted the way Apple documents them", () => {
  const expected = {
    BadDeviceToken: FAILURE_CLASS.INVALID_TOKEN,
    Unregistered: FAILURE_CLASS.INVALID_TOKEN,
    ExpiredToken: FAILURE_CLASS.INVALID_TOKEN,
    ExpiredProviderToken: FAILURE_CLASS.CONFIGURATION,
    InvalidProviderToken: FAILURE_CLASS.CONFIGURATION,
    MissingProviderToken: FAILURE_CLASS.CONFIGURATION,
    TopicDisallowed: FAILURE_CLASS.CONFIGURATION,
    BadCertificateEnvironment: FAILURE_CLASS.CONFIGURATION,
    TooManyProviderTokenUpdates: FAILURE_CLASS.CONFIGURATION,
    PayloadTooLarge: FAILURE_CLASS.BAD_PAYLOAD,
    BadCollapseId: FAILURE_CLASS.BAD_PAYLOAD,
    TooManyRequests: FAILURE_CLASS.THROTTLED,
    InternalServerError: FAILURE_CLASS.TRANSIENT,
    ServiceUnavailable: FAILURE_CLASS.TRANSIENT,
    Shutdown: FAILURE_CLASS.TRANSIENT,
  };
  for (const [reason, expectedClass] of Object.entries(expected)) {
    assert.equal(classifyApnsResponse(400, reason).failureClass, expectedClass, `${reason} misclassified`);
  }

  // `DeviceTokenNotForTopic` says the sender claimed the wrong app. The token
  // is probably healthy for the app it was minted for, so retiring it would
  // delete a good registration over a bundle id.
  assert.equal(classifyApnsResponse(400, "DeviceTokenNotForTopic").failureClass, FAILURE_CLASS.CONFIGURATION);

  // An unknown reason falls back on the status class and never retires on a
  // guess — except a 410, which means exactly one thing.
  assert.equal(classifyApnsResponse(503, "SomethingAppleAddedLater").failureClass, FAILURE_CLASS.TRANSIENT);
  assert.equal(classifyApnsResponse(410, null).failureClass, FAILURE_CLASS.INVALID_TOKEN);
  assert.equal(classifyApnsResponse(403, null).failureClass, FAILURE_CLASS.CONFIGURATION);
});

test("FCM codes are sorted the way Google documents them", () => {
  const expected = {
    UNREGISTERED: FAILURE_CLASS.INVALID_TOKEN,
    INVALID_ARGUMENT: FAILURE_CLASS.BAD_PAYLOAD,
    SENDER_ID_MISMATCH: FAILURE_CLASS.CONFIGURATION,
    THIRD_PARTY_AUTH_ERROR: FAILURE_CLASS.CONFIGURATION,
    QUOTA_EXCEEDED: FAILURE_CLASS.THROTTLED,
    UNAVAILABLE: FAILURE_CLASS.TRANSIENT,
    INTERNAL: FAILURE_CLASS.TRANSIENT,
  };
  for (const [code, expectedClass] of Object.entries(expected)) {
    const result = classifyFcmResponse(400, { error: { status: code, details: [{ errorCode: code }] } });
    assert.equal(result.failureClass, expectedClass, `${code} misclassified`);
  }
});

test("a provider's verdict about a token we have already replaced is ignored", () => {
  const apnsSaidAt = Date.parse("2026-09-23T10:00:00Z");

  // Our token predates Apple's verdict: it really is talking about ours.
  assert.equal(invalidTokenAppliesToCurrentRow({
    providerTimestampMs: apnsSaidAt, tokenUpdatedAt: "2026-09-23T09:00:00Z",
  }), true);

  // Our token is NEWER than the moment Apple decided the old one was dead.
  // Acting on this would delete the registration the device is using now —
  // the exact failure the binding-revision and timestamp checks exist for.
  assert.equal(invalidTokenAppliesToCurrentRow({
    providerTimestampMs: apnsSaidAt, tokenUpdatedAt: "2026-09-23T10:30:00Z",
  }), false);

  // FCM sends no timestamp; with nothing to compare, fall through to the
  // caller's revision check rather than refusing to ever retire anything.
  assert.equal(invalidTokenAppliesToCurrentRow({ providerTimestampMs: null, tokenUpdatedAt: "2026-09-23T10:30:00Z" }), true);
});

test("Retry-After is read in both the forms providers send", () => {
  assert.equal(parseRetryAfterSeconds("30"), 30);
  assert.equal(parseRetryAfterSeconds(null), null);
  assert.equal(parseRetryAfterSeconds("not a date"), null);
  assert.equal(parseRetryAfterSeconds("99999"), 3600, "an absurd wait is clamped");
  const httpDate = new Date(Date.now() + 120_000).toUTCString();
  const parsed = parseRetryAfterSeconds(httpDate);
  assert.ok(parsed >= 110 && parsed <= 125, `expected about 120s, got ${parsed}`);
});
