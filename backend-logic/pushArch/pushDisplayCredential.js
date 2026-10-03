/**
 * The display credential: what lets a phone's notification renderer ask Rora
 * who a conversation notification is from, without a session.
 *
 * A notification renderer (the iOS service extension; Android's messaging
 * service with the app closed) has no browser session to send. It holds this
 * instead. It is:
 *
 *   - minted only by a session-authenticated registration, for an
 *     installation that has just been confirmed as the session account's;
 *   - bound to (installation, attachment revision, account) and HMAC-signed,
 *     so it cannot be edited into someone else's, and nothing in it is a
 *     grant on its own;
 *   - accepted by exactly two read-only routes (display details and avatar),
 *     never by the session middleware, so it carries no general API authority;
 *   - dead the moment the installation's revision moves (its own logout, an
 *     account switch, revoke-all, password change, deletion), or the
 *     installation is disabled, expires or stops being protocol 2.
 *
 * There is no credential table. Revocation IS the attachment revision, which
 * every one of those events already bumps.
 *
 * Format: `rpd1.<base64url(installationId:revision:userId:issuedAtSeconds)>.<base64url(mac)>`.
 * Clients treat it as opaque.
 */
import crypto from "node:crypto";
import { derivedKey, PROTOCOL_V2 } from "./pushProtocol.js";

export const DISPLAY_CREDENTIAL_PREFIX = "rpd1";
export const DISPLAY_CREDENTIAL_TTL_SECONDS = 30 * 24 * 60 * 60;
const KEY_LABEL = "rora.push.display-credential.v1";
const CONVERSATION_SECRET_LABEL = "rora.push.conversation-secret.v1";
const CONVERSATION_KEY_LABEL = "rora.push.conversation.v1";
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CREDENTIAL_ERROR = Object.freeze({
  INVALID: "credential_invalid",
  EXPIRED: "credential_expired",
  REVOKED: "credential_revoked",
});

function mac(key, body) {
  return crypto.createHmac("sha256", key).update(`${DISPLAY_CREDENTIAL_PREFIX}|${body}`).digest("base64url");
}

/**
 * A credential for this installation's current binding, or null when the
 * server has no key (then protocol 2 is unavailable altogether).
 */
export function issueDisplayCredential({ installation, now = Date.now(), secret } = {}) {
  const key = derivedKey(KEY_LABEL, secret);
  const userId = Number(installation?.user_id);
  const revision = Number(installation?.attachment_revision);
  if (!key || !UUID_SHAPE.test(String(installation?.installation_id || ""))
    || !Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(revision) || revision < 0) return null;
  const issuedAt = Math.floor(now / 1000);
  const body = Buffer.from(`${installation.installation_id}:${revision}:${userId}:${issuedAt}`).toString("base64url");
  const credentialExpiry = (issuedAt + DISPLAY_CREDENTIAL_TTL_SECONDS) * 1000;
  // Never claim a lifetime longer than the attachment it rides on.
  const attachmentExpiry = Date.parse(installation.expires_at);
  const expiresAt = new Date(Number.isFinite(attachmentExpiry) ? Math.min(credentialExpiry, attachmentExpiry) : credentialExpiry);
  return { credential: `${DISPLAY_CREDENTIAL_PREFIX}.${body}.${mac(key, body)}`, expiresAt: expiresAt.toISOString() };
}

/**
 * Authenticity and age only: no database, so a forged or mangled value is
 * refused before anything about any installation is looked at.
 */
export function parseDisplayCredential(value, { now = Date.now(), secret } = {}) {
  const key = derivedKey(KEY_LABEL, secret);
  if (!key || typeof value !== "string" || value.length > 512) return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  const match = /^rpd1\.([A-Za-z0-9_-]{1,300})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  const expected = Buffer.from(mac(key, match[1]));
  const presented = Buffer.from(match[2]);
  if (expected.length !== presented.length || !crypto.timingSafeEqual(expected, presented)) {
    return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  }
  const fields = Buffer.from(match[1], "base64url").toString("utf8").split(":");
  if (fields.length !== 4 || !UUID_SHAPE.test(fields[0])) return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  const [installationId, revisionText, userText, issuedText] = fields;
  const revision = Number(revisionText), userId = Number(userText), issuedAt = Number(issuedText);
  if (![revision, userId, issuedAt].every(Number.isSafeInteger) || userId <= 0) return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  if ((issuedAt + DISPLAY_CREDENTIAL_TTL_SECONDS) * 1000 <= now) return { ok: false, code: CREDENTIAL_ERROR.EXPIRED };
  // A clock that runs backwards must not mint the future.
  if (issuedAt * 1000 > now + 5 * 60 * 1000) return { ok: false, code: CREDENTIAL_ERROR.INVALID };
  return { ok: true, installationId, revision, userId, issuedAt };
}

/**
 * Is this credential's binding still the installation's current one?
 *
 * `installation` is the row as it is now (or null). `protocol` is its stored
 * protocol. One answer, `credential_revoked`, for every way the binding can
 * have moved on, so the response cannot be used to learn which.
 */
export function bindingStillCurrent(parsed, installation, { protocol, now = Date.now() } = {}) {
  if (!installation
    || Number(installation.user_id) !== parsed.userId
    || Number(installation.attachment_revision) !== parsed.revision
    || installation.disabled_at
    || !(Date.parse(installation.expires_at) > now)
    || protocol !== PROTOCOL_V2) {
    return { ok: false, code: CREDENTIAL_ERROR.REVOKED };
  }
  return { ok: true };
}

// ─── The conversation key ────────────────────────────────────────────────────
//
// The payload's `g`: one opaque key per (installation binding, conversation).
// It is the APNs thread/collapse id and the Android notification tag, so the
// phone keeps one notification per conversation. It must not reveal the thread
// (ids are small integers; an unkeyed hash would be reversed in seconds), and
// it differs per installation, so the providers cannot link two devices'
// notifications to one conversation.
//
// The installation is also handed its own secret, so the app can compute `g`
// for a thread it has just read and clear that conversation's notification.
// The secret only computes keys for this installation's own binding.

export function conversationSecret({ installationId, revision, secret } = {}) {
  const key = derivedKey(CONVERSATION_SECRET_LABEL, secret);
  if (!key || !installationId || !Number.isSafeInteger(Number(revision))) return null;
  return crypto.createHmac("sha256", key).update(`${installationId}|${Number(revision)}`).digest();
}

/** The `g` for one thread, given an installation's conversation secret. */
export function conversationKeyFromSecret(secretBytes, threadId) {
  if (!secretBytes || threadId == null || String(threadId).length === 0) return null;
  return crypto.createHmac("sha256", secretBytes).update(`${CONVERSATION_KEY_LABEL}|${String(threadId)}`).digest("hex").slice(0, 32);
}

export function conversationKey({ installationId, revision, threadId, secret } = {}) {
  return conversationKeyFromSecret(conversationSecret({ installationId, revision, secret }), threadId);
}
