/**
 * APNs, over HTTP/2, with a token-based connection.
 *
 * ─── WHY THE JWT IS CACHED ─────────────────────────────────────────────────
 *
 * Apple answers `TooManyProviderTokenUpdates` (429) with the instruction
 * "update the authentication token no more than once every 20 minutes", and
 * separately rejects a token older than an hour as `ExpiredProviderToken`.
 * A naive sender that signs a fresh JWT per notification therefore works
 * perfectly for one message and gets throttled the moment there is traffic.
 * The cache below refreshes on a 50-minute cadence: comfortably inside the
 * hour, comfortably outside the twenty minutes.
 *
 * ─── WHY THE SESSION IS REUSED ─────────────────────────────────────────────
 *
 * A worker sends a batch. Opening an HTTP/2 connection per notification would
 * pay a TLS handshake per push and, on iOS, `UnrelatedKeyIdInToken` exists
 * precisely because Apple tracks the key a connection was opened with. One
 * session per configuration, reconnected when it breaks.
 *
 * ─── WHAT AN AMBIGUOUS OUTCOME IS ──────────────────────────────────────────
 *
 * If the request times out after the bytes went out, Apple may have accepted
 * it and we will never know. That is reported as `uncertain` rather than as a
 * failure, so the caller retries under the same collapse id and the
 * bookkeeping says plainly that the outcome was not observed.
 *
 * No live send happens until `RORA_PUSH_ENABLED` is on AND a real key file is
 * present. Nothing in this file fabricates a credential or a success.
 */
import { createSign, randomUUID } from "node:crypto";
import { connect } from "node:http2";
import { logger } from "../../shared/logger.js";
import { FAILURE_CLASS } from "../pushContract.js";
import { classifyApnsResponse, parseRetryAfterSeconds } from "./providerClassification.js";

const HOSTS = Object.freeze({
  production: "https://api.push.apple.com",
  development: "https://api.sandbox.push.apple.com",
});

const JWT_MAX_AGE_MS = 50 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

let signed = null;

function providerToken({ teamId, keyId, privateKey }, now = Date.now()) {
  if (signed && signed.keyId === keyId && now - signed.issuedAt < JWT_MAX_AGE_MS) return signed.value;
  const issuedAt = Math.floor(now / 1000);
  const body = `${base64url({ alg: "ES256", kid: keyId })}.${base64url({ iss: teamId, iat: issuedAt })}`;
  const signature = createSign("SHA256")
    .update(body)
    .end()
    .sign({ key: privateKey, dsaEncoding: "ieee-p1363" })
    .toString("base64url");
  signed = { keyId, issuedAt: now, value: `${body}.${signature}` };
  return signed.value;
}

/** Exposed so a test can prove the cadence without waiting fifty minutes. */
export function resetApnsTokenCache() { signed = null; }

const sessions = new Map();

// A connection left idle can be dropped on the way without either end being
// told (a NAT or load balancer forgets it). A request on it then waits for an
// answer that never comes, and reusing it fails every retry the same way: the
// phone 8B D3 window, 2026-10-03 23:59Z, the first iPhone send after 3 h 21 min
// idle timed out twice on one connection. So an idle session is closed here
// and the next send opens a fresh one; TCP keepalive probes keep a busy
// connection's path alive and expose a dead peer; and a session a request
// timed out on is retired at once. Measured on production the same night: a
// session idle 5 min 41 s still answered (00:07:56Z -> 00:13:37Z); one idle
// 8 min 24 s did not (00:13:37Z -> 00:22:01Z). Two minutes keeps a wide margin;
// a reconnect costs one TLS handshake.
const SESSION_IDLE_MS = 2 * 60_000;
const KEEPALIVE_MS = 30_000;

function session(host, { idleMs = SESSION_IDLE_MS } = {}) {
  const existing = sessions.get(host);
  if (existing && !existing.closed && !existing.destroyed) return existing;
  const client = connect(host);
  client.on("connect", (connected, socket) => {
    try { socket?.setKeepAlive?.(true, KEEPALIVE_MS); } catch { /* not a TCP socket */ }
  });
  client.on("error", (error) => {
    logger.warn({ context: "push.apns", err: error }, "APNs connection error; it will be reopened");
    if (sessions.get(host) === client) sessions.delete(host);
  });
  client.on("close", () => { if (sessions.get(host) === client) sessions.delete(host); });
  client.setTimeout(idleMs, () => retireSession(host, client, { graceful: true }));
  sessions.set(host, client);
  return client;
}

/**
 * Stop using a session. Graceful (idle): in-flight streams finish first.
 * Not graceful (a request timed out on it): it is presumed dead and dropped,
 * so the retry connects afresh instead of waiting on the same dead path.
 */
function retireSession(host, client, { graceful = false } = {}) {
  if (sessions.get(host) === client) sessions.delete(host);
  try { if (graceful) client.close(); else client.destroy(); } catch { /* already gone */ }
}

/** Test seam: how many sessions are open. */
export function openApnsSessionCount() { return sessions.size; }

export function closeApnsSessions() {
  for (const [host, client] of sessions) {
    try { client.close(); } catch { /* already gone */ }
    sessions.delete(host);
  }
}

/**
 * The request body, from what pushContract built and validated.
 *
 * A protocol-1 payload carries no `apns` options and produces exactly the
 * bytes it always has. `apns` (protocol 2, and the badge for a protocol-2
 * iPhone) can only add the presentation keys the contract allows.
 */
export function apnsBody(payload) {
  const options = payload.apns || {};
  const aps = { alert: { title: payload.visible.title, body: payload.visible.body } };
  // A quiet update is the only payload without a sound.
  if (options.sound !== false) aps.sound = "default";
  aps["thread-id"] = payload.threadId;
  if (Number.isInteger(options.badge)) aps.badge = options.badge;
  // Lets the notification service extension fetch the names and picture.
  if (options.mutableContent === true) aps["mutable-content"] = 1;
  if (options.interruptionLevel) aps["interruption-level"] = options.interruptionLevel;
  // The hidden-preview count category (pushContract: conversationCountCategory).
  if (options.category) aps.category = options.category;
  // Rora's own data, exactly what pushContract built and validated.
  return JSON.stringify({ aps, r: payload.data });
}

/**
 * Send one notification.
 *
 * @returns {Promise<{ accepted: boolean, uncertain: boolean, messageId: string|null,
 *                     failureClass: string|null, code: string|null,
 *                     retryAfterSeconds: number|null, providerTimestampMs: number|null }>}
 */
export async function sendApns({
  token, payload, config, environment, now = Date.now(), endpoint = null,
  // Test seams, like `endpoint`: function parameters, never configuration.
  requestTimeoutMs = REQUEST_TIMEOUT_MS, sessionIdleMs = SESSION_IDLE_MS,
}) {
  // `endpoint` is a function PARAMETER, never configuration and never
  // anything a stored row can set, so no deployment or database value can
  // redirect notifications. The dispatcher never passes it; the contract test
  // points it at a local HTTP/2 server so the adapter can be exercised
  // against real status codes and real reason bodies.
  const host = endpoint || HOSTS[environment] || HOSTS.development;
  const messageId = randomUUID();

  // `apns-expiration` is an ABSOLUTE unix time, not a duration. Zero would
  // mean "deliver once, immediately or not at all", which is not what a TTL
  // means here.
  const expiration = Math.floor(now / 1000) + Math.max(1, Number(payload.ttlSeconds) || 0);

  const body = apnsBody(payload);

  let authorization;
  try {
    authorization = providerToken(config, now);
  } catch (error) {
    logger.error({ context: "push.apns", err: error }, "APNs provider token could not be signed");
    return { accepted: false, uncertain: false, messageId: null, failureClass: FAILURE_CLASS.CONFIGURATION, code: "apns_sign_failed", retryAfterSeconds: null, providerTimestampMs: null };
  }

  return await new Promise((resolve) => {
    let settled = false;
    // True once the request body has actually gone out. Before that a failure
    // is unambiguous; after it, a timeout cannot be distinguished from a slow
    // acceptance.
    let sent = false;
    const finish = (result) => { if (!settled) { settled = true; resolve(result); } };

    let request;
    let client;
    try {
      client = session(host, { idleMs: sessionIdleMs });
      request = client.request({
        ":method": "POST",
        ":path": `/3/device/${token}`,
        authorization: `bearer ${authorization}`,
        "apns-topic": config.topic,
        "apns-push-type": "alert",
        // 10 unless the contract chose the power-efficient lane (a quiet update).
        "apns-priority": payload.apns?.priority === 5 ? "5" : "10",
        "apns-id": messageId,
        "apns-expiration": String(expiration),
        "apns-collapse-id": payload.collapseId,
        "content-type": "application/json",
      });
    } catch (error) {
      logger.warn({ context: "push.apns", err: error }, "APNs request could not be opened");
      return finish({ accepted: false, uncertain: false, messageId: null, failureClass: FAILURE_CLASS.TRANSIENT, code: "apns_connect_failed", retryAfterSeconds: null, providerTimestampMs: null });
    }

    let status = null;
    let retryAfter = null;
    const chunks = [];

    request.setEncoding("utf8");
    request.on("response", (headers) => {
      status = Number(headers[":status"]);
      retryAfter = parseRetryAfterSeconds(headers["retry-after"]);
    });
    request.on("data", (chunk) => { chunks.push(chunk); });
    request.on("error", (error) => {
      finish({
        accepted: false,
        uncertain: sent,
        messageId: null,
        failureClass: sent ? FAILURE_CLASS.UNCERTAIN : FAILURE_CLASS.TRANSIENT,
        code: error?.code ? `apns_${String(error.code).toLowerCase()}` : "apns_stream_error",
        retryAfterSeconds: null,
        providerTimestampMs: null,
      });
    });
    request.setTimeout(requestTimeoutMs, () => {
      request.destroy();
      // No answer at all: presume the connection dead, so the retry does not
      // wait on it again.
      retireSession(host, client);
      logger.warn({ context: "push.apns", code: "apns_timeout" }, "APNs request timed out; its connection is retired");
      finish({
        accepted: false, uncertain: sent, messageId: null,
        failureClass: FAILURE_CLASS.UNCERTAIN, code: "apns_timeout",
        retryAfterSeconds: null, providerTimestampMs: null,
      });
    });
    // A peer that closes the stream without ever sending `:status` does NOT
    // emit `error` — the stream simply ends. Reaching the end handler with no
    // status means the request went out and nothing came back, which is an
    // unobserved outcome, not a clean failure. Treating it as transient would
    // quietly record "APNs said no" about a notification APNs may well have
    // accepted.
    request.on("close", () => {
      finish({
        accepted: false, uncertain: sent, messageId: null,
        failureClass: sent ? FAILURE_CLASS.UNCERTAIN : FAILURE_CLASS.TRANSIENT,
        code: "apns_stream_closed", retryAfterSeconds: null, providerTimestampMs: null,
      });
    });
    request.on("end", () => {
      if (status === null) {
        return finish({
          accepted: false, uncertain: sent, messageId: null,
          failureClass: sent ? FAILURE_CLASS.UNCERTAIN : FAILURE_CLASS.TRANSIENT,
          code: "apns_no_response", retryAfterSeconds: null, providerTimestampMs: null,
        });
      }
      if (status === 200) {
        return finish({ accepted: true, uncertain: false, messageId, failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null });
      }
      let parsed = null;
      try { parsed = chunks.length ? JSON.parse(chunks.join("")) : null; } catch { parsed = null; }
      const { failureClass, code } = classifyApnsResponse(status, parsed?.reason || null);
      return finish({
        accepted: false,
        uncertain: false,
        messageId: null,
        failureClass,
        code,
        retryAfterSeconds: retryAfter,
        // Present only on a 410, and the only way to tell whether Apple is
        // talking about the token we currently hold.
        providerTimestampMs: Number.isFinite(Number(parsed?.timestamp)) ? Number(parsed.timestamp) : null,
      });
    });

    request.end(body);
    sent = true;
  });
}
