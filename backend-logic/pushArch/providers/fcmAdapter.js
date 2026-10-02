/**
 * FCM HTTP v1.
 *
 * ─── WHY AN ACCESS-TOKEN CACHE ─────────────────────────────────────────────
 *
 * Every send needs an OAuth access token, and minting one is a round trip to
 * Google plus an RSA signature. Google issues them with an hour's life; this
 * refreshes at fifty minutes and shares one in-flight mint between concurrent
 * senders, so a batch of forty notifications performs one token exchange
 * rather than forty.
 *
 * ─── WHY AN ANDROID TOKEN NEVER REACHES APNs, AND VICE VERSA ───────────────
 *
 * `@capacitor/push-notifications` 8.1.2's own type documentation says of
 * `Token.value`: "On iOS it contains the APNS token. On Android it contains
 * the FCM token." They are different namespaces of different providers. The
 * installation row records which one it holds and the dispatcher picks the
 * adapter from that, so there is no path where a raw APNs token is posted to
 * FCM as though it were a registration.
 *
 * Nothing here fabricates a project, a credential or a success. With no
 * service account present the caller never reaches this file.
 */
import { createSign } from "node:crypto";
import { logger } from "../../shared/logger.js";
import { ANDROID_CHANNEL_ID, FAILURE_CLASS } from "../pushContract.js";
import { classifyFcmResponse, parseRetryAfterSeconds } from "./providerClassification.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const ACCESS_TOKEN_MAX_AGE_MS = 50 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

let cachedToken = null;
let inflight = null;

/** Exposed so a test can force a re-mint without waiting out the cache. */
export function resetFcmTokenCache() { cachedToken = null; inflight = null; }

async function accessToken({ clientEmail, privateKey }, now = Date.now(), fetchImpl = fetch) {
  if (cachedToken && cachedToken.clientEmail === clientEmail && now - cachedToken.issuedAt < ACCESS_TOKEN_MAX_AGE_MS) {
    return cachedToken.value;
  }
  // One mint, however many senders ask at once.
  if (inflight) return await inflight;

  const issuedAt = Math.floor(now / 1000);
  const body = `${base64url({ alg: "RS256", typ: "JWT" })}.${base64url({
    iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: issuedAt, exp: issuedAt + 300,
  })}`;
  const assertion = `${body}.${createSign("RSA-SHA256").update(body).end().sign(privateKey).toString("base64url")}`;

  inflight = (async () => {
    const response = await fetchImpl(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error("fcm_auth_rejected");
    const json = await response.json();
    if (!json?.access_token) throw new Error("fcm_auth_incomplete");
    cachedToken = { clientEmail, issuedAt: now, value: json.access_token };
    return json.access_token;
  })().finally(() => { inflight = null; });

  return await inflight;
}

/**
 * The FCM message, from what pushContract built and validated.
 *
 * Protocol 1 is a notification message, drawn by Android itself, and is
 * byte for byte what it always was. A protocol-2 conversation push is
 * data-only: the app's own renderer draws it (names, picture, count, a public
 * lock-screen version), and replaces the conversation's notification by tag.
 * It sets no `collapse_key`, because FCM keeps at most four collapse keys per
 * device and conversations would evict each other while the phone is offline.
 */
export function fcmMessage({ token, payload }) {
  // A duration string with the `s` suffix, per the message-lifespan docs.
  const ttl = `${Math.max(1, Number(payload.ttlSeconds) || 0)}s`;
  if (payload.fcm?.dataOnly === true) {
    // High only for the first message of a run: FCM may deprioritize an app
    // whose high-priority data messages do not end in a visible notification.
    return { token, data: payload.data, android: { priority: payload.fcm.priority === "normal" ? "normal" : "high", ttl } };
  }
  return {
    token,
    notification: { title: payload.visible.title, body: payload.visible.body },
    // FCM requires every data value to be a string. pushContract already
    // builds them that way; this is the contract, not a coercion.
    data: payload.data,
    android: {
      priority: "high",
      ttl,
      // Collapses an uncertain retry onto the first attempt while it is still
      // pending on the device.
      collapse_key: payload.collapseId,
      notification: {
        channel_id: ANDROID_CHANNEL_ID,
        tag: payload.collapseId,
        // Android 13+ shows notifications on the lock screen; keep the body
        // off it. The copy is generic anyway, and this costs nothing.
        visibility: "PRIVATE",
      },
    },
  };
}

/**
 * Send one notification.
 *
 * @returns the same shape as the APNs adapter, so the dispatcher never
 *          branches on which provider it just used.
 */
export async function sendFcm({ token, payload, config, now = Date.now(), fetchImpl = fetch }) {
  let authorization;
  try {
    authorization = await accessToken(config, now, fetchImpl);
  } catch (error) {
    logger.error({ context: "push.fcm", err: error }, "FCM access token could not be obtained");
    return {
      accepted: false, uncertain: false, messageId: null,
      failureClass: FAILURE_CLASS.CONFIGURATION,
      code: error?.message === "fcm_auth_rejected" ? "fcm_auth_rejected" : "fcm_auth_failed",
      retryAfterSeconds: null, providerTimestampMs: null,
    };
  }

  const message = fcmMessage({ token, payload });

  let response;
  let sent = false;
  try {
    const request = fetchImpl(`https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${authorization}`, "content-type": "application/json" },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    sent = true;
    response = await request;
  } catch (error) {
    // The request went out and we never heard back. FCM may have taken it.
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return {
      accepted: false,
      uncertain: sent,
      messageId: null,
      failureClass: sent ? FAILURE_CLASS.UNCERTAIN : FAILURE_CLASS.TRANSIENT,
      code: timedOut ? "fcm_timeout" : "fcm_network_error",
      retryAfterSeconds: null,
      providerTimestampMs: null,
    };
  }

  if (response.ok) {
    let name = null;
    try { name = (await response.json())?.name || null; } catch { name = null; }
    return { accepted: true, uncertain: false, messageId: name, failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null };
  }

  let body = null;
  try { body = await response.json(); } catch { body = null; }
  const { failureClass, code } = classifyFcmResponse(response.status, body);
  return {
    accepted: false,
    uncertain: false,
    messageId: null,
    failureClass,
    code,
    retryAfterSeconds: parseRetryAfterSeconds(response.headers?.get?.("retry-after")),
    // FCM sends no equivalent of Apple's 410 timestamp, so the caller falls
    // back on the binding revision it captured at enqueue.
    providerTimestampMs: null,
  };
}
