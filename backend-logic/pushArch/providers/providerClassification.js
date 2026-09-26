/**
 * What a provider's answer means — the one table, for both providers.
 *
 * Pure, so every branch is testable without a network, and separated from the
 * adapters so the classification can be read and argued with on its own.
 *
 * Every string below was taken from the vendors' own documentation on
 * September 23, 2026, not from memory:
 *
 *   * APNs — "Handling notification responses from APNs". The full status/
 *     reason table is saved verbatim beside the Phase 5 report at
 *     `docs/reports/mobile-construction-phase-05-evidence/apns-responses.json`
 *     (sha256 5e7c25e8c65f5cd275539d85fe71a2ab2fc5250e5b25dafc5cc5630b9a68f696).
 *   * FCM — "Maintain registration freshness and remove stale registrations"
 *     and the Admin SDK error-handling reference.
 *
 * ─── THE RULE THAT MATTERS MOST ────────────────────────────────────────────
 *
 * Only `INVALID_TOKEN` may retire a registration, and even then the caller
 * checks the binding revision first. Everything else — a wrong key, an expired
 * certificate, a payload we built badly, a provider having a bad afternoon —
 * says something about Rora and nothing about the device. Retiring
 * registrations over those turns one operator mistake into every phone
 * re-registering at once.
 */
import { FAILURE_CLASS } from "../pushContract.js";

/**
 * APNs reason strings, by what a caller should do.
 *
 * `DeviceTokenNotForTopic` is deliberately CONFIGURATION rather than
 * INVALID_TOKEN. Apple describes it as "the device token doesn't match the
 * specified topic" — that is a statement about which app the sender claimed to
 * be, and the token is very likely fine for the app it was actually minted
 * for. Retiring it would delete a healthy registration because a bundle id was
 * wrong.
 *
 * `BadDeviceToken` IS treated as invalid, which is the standard handling, but
 * note Apple's own caveat: "verify that the request contains a valid token and
 * that the token matches the environment." A sandbox token sent to production
 * answers this way too, which is exactly why the sender binds environment on
 * the row and why the revision check below exists.
 */
const APNS_INVALID_TOKEN = new Set(["BadDeviceToken", "Unregistered", "ExpiredToken"]);

const APNS_CONFIGURATION = new Set([
  "BadCertificate", "BadCertificateEnvironment", "ExpiredProviderToken", "Forbidden",
  "InvalidProviderToken", "MissingProviderToken", "UnrelatedKeyIdInToken",
  "BadEnvironmentKeyIdInToken", "BadPath", "MethodNotAllowed", "BadTopic",
  "MissingTopic", "TopicDisallowed", "DeviceTokenNotForTopic",
  // "Update the authentication token no more than once every 20 minutes."
  // This is a statement about our own JWT cadence, so it belongs here rather
  // than with throttling — see the token cache in apnsAdapter.js.
  "TooManyProviderTokenUpdates",
]);

const APNS_BAD_PAYLOAD = new Set([
  "BadCollapseId", "BadExpirationDate", "BadMessageId", "BadPriority",
  "DuplicateHeaders", "InvalidPushType", "MissingDeviceToken", "PayloadEmpty",
  "PayloadTooLarge",
]);

const APNS_TRANSIENT = new Set(["InternalServerError", "ServiceUnavailable", "Shutdown", "IdleTimeout"]);

/**
 * @param {number|null} status  HTTP :status from APNs
 * @param {string|null} reason  the `reason` string in the JSON body
 * @returns {{ failureClass: string, code: string }}
 */
export function classifyApnsResponse(status, reason) {
  const code = String(reason || `http_${status ?? "unknown"}`);

  if (reason) {
    if (APNS_INVALID_TOKEN.has(reason)) return { failureClass: FAILURE_CLASS.INVALID_TOKEN, code };
    if (APNS_CONFIGURATION.has(reason)) return { failureClass: FAILURE_CLASS.CONFIGURATION, code };
    if (APNS_BAD_PAYLOAD.has(reason)) return { failureClass: FAILURE_CLASS.BAD_PAYLOAD, code };
    if (APNS_TRANSIENT.has(reason)) return { failureClass: FAILURE_CLASS.TRANSIENT, code };
    if (reason === "TooManyRequests") return { failureClass: FAILURE_CLASS.THROTTLED, code };
  }

  // No reason string, or one Apple added after this table was written. Fall
  // back on the status class, which is stable, and never retire a
  // registration on a guess.
  if (status === 410) return { failureClass: FAILURE_CLASS.INVALID_TOKEN, code };
  if (status === 429) return { failureClass: FAILURE_CLASS.THROTTLED, code };
  if (status === 403 || status === 404 || status === 405) return { failureClass: FAILURE_CLASS.CONFIGURATION, code };
  if (status === 400 || status === 413) return { failureClass: FAILURE_CLASS.BAD_PAYLOAD, code };
  if (status && status >= 500) return { failureClass: FAILURE_CLASS.TRANSIENT, code };
  return { failureClass: FAILURE_CLASS.TRANSIENT, code };
}

/**
 * FCM v1.
 *
 * `INVALID_ARGUMENT` is deliberately NOT treated as an invalid token, although
 * Google's token-management page lists it alongside `UNREGISTERED`. Their
 * wording is conditional — those codes mean a dead registration "provided the
 * message payload is completely valid" — and a sender cannot prove its own
 * payload was valid from the outside. Treating it as a payload fault keeps a
 * bug in our own message builder from deleting every registration it touches.
 * `UNREGISTERED` carries no such condition, so it does retire the row.
 *
 * `SENDER_ID_MISMATCH` means the token belongs to a different Firebase sender:
 * a configuration fact about this server, not a dead device.
 */
const FCM_CLASSES = Object.freeze({
  UNREGISTERED: FAILURE_CLASS.INVALID_TOKEN,
  INVALID_ARGUMENT: FAILURE_CLASS.BAD_PAYLOAD,
  SENDER_ID_MISMATCH: FAILURE_CLASS.CONFIGURATION,
  THIRD_PARTY_AUTH_ERROR: FAILURE_CLASS.CONFIGURATION,
  UNAUTHENTICATED: FAILURE_CLASS.CONFIGURATION,
  PERMISSION_DENIED: FAILURE_CLASS.CONFIGURATION,
  NOT_FOUND: FAILURE_CLASS.CONFIGURATION,
  QUOTA_EXCEEDED: FAILURE_CLASS.THROTTLED,
  RESOURCE_EXHAUSTED: FAILURE_CLASS.THROTTLED,
  UNAVAILABLE: FAILURE_CLASS.TRANSIENT,
  INTERNAL: FAILURE_CLASS.TRANSIENT,
  DEADLINE_EXCEEDED: FAILURE_CLASS.TRANSIENT,
  UNKNOWN: FAILURE_CLASS.TRANSIENT,
  UNSPECIFIED_ERROR: FAILURE_CLASS.TRANSIENT,
});

/**
 * @param {number|null} status  HTTP status
 * @param {object|null} body    the parsed error body: { error: { status, message, details } }
 */
export function classifyFcmResponse(status, body) {
  const detail = Array.isArray(body?.error?.details)
    ? body.error.details.find((entry) => typeof entry?.errorCode === "string")
    : null;
  const named = detail?.errorCode || body?.error?.status || null;
  const code = String(named || `http_${status ?? "unknown"}`);

  if (named && Object.hasOwn(FCM_CLASSES, named)) {
    return { failureClass: FCM_CLASSES[named], code };
  }

  if (status === 404) return { failureClass: FAILURE_CLASS.INVALID_TOKEN, code };
  if (status === 429) return { failureClass: FAILURE_CLASS.THROTTLED, code };
  if (status === 400) return { failureClass: FAILURE_CLASS.BAD_PAYLOAD, code };
  if (status === 401 || status === 403) return { failureClass: FAILURE_CLASS.CONFIGURATION, code };
  if (status && status >= 500) return { failureClass: FAILURE_CLASS.TRANSIENT, code };
  return { failureClass: FAILURE_CLASS.TRANSIENT, code };
}

/**
 * Does a provider's "this token is dead" actually refer to the token we hold?
 *
 * APNs answers a 410 with a `timestamp`: "the time … at which APNs confirmed
 * the token was no longer valid for the topic." If our token was written AFTER
 * that moment, the provider is talking about the registration this device
 * already replaced — and acting on it would delete the live one.
 *
 * With no timestamp there is nothing to compare, so the caller falls back on
 * the binding revision it captured at enqueue. Both checks exist because
 * either one alone has a hole: the revision does not change when only the
 * token rotates, and the timestamp only comes with a 410.
 */
export function invalidTokenAppliesToCurrentRow({ providerTimestampMs, tokenUpdatedAt }) {
  if (!providerTimestampMs) return true;
  const updated = tokenUpdatedAt ? new Date(tokenUpdatedAt).getTime() : NaN;
  if (!Number.isFinite(updated)) return true;
  return updated <= Number(providerTimestampMs);
}

/** Honour `Retry-After`, which both providers may send on 429/503. */
export function parseRetryAfterSeconds(value) {
  if (!value) return null;
  const seconds = Number(String(value).trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds, 3600);
  const when = Date.parse(String(value));
  if (Number.isFinite(when)) return Math.max(0, Math.min(Math.round((when - Date.now()) / 1000), 3600));
  return null;
}
