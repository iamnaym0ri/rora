// =====================================================================
// Variant Layer — Config Core — Realtime invalidation (Phase 3, §21)
// =====================================================================
//
// Privacy-safe, BOUNDED configuration-invalidation signals. After a Config Core
// transaction commits, open owner clients are told only that their configuration
// is STALE — never what changed. The event is a stale-state signal; clients
// refetch authoritative scoped state. The event is NEVER authoritative config.
//
// Allowed payload (brief §21): eventType, subjectType, configRevision, and an
// optional short freshness token. NEVER: config, before/after, patches,
// participation, private content, owner identity, member data, resources, or
// private names/slugs.
//
// Channel privacy: Supabase Realtime channels are an unauthenticated enumeration
// surface unless private-channel authorization is configured. This module scopes
// the channel to a NON-ENUMERABLE token derived from the Verse identity + a
// server secret, so knowing the channel name requires already knowing the Verse
// AND the server salt (owner clients receive the token from an authenticated
// endpoint). If a stronger authenticated-membership mechanism exists it should be
// preferred; the limitation is reported (brief §21.1).

import { createHmac } from "node:crypto";

// Bumped whenever the invalidation wire protocol (payload shape / channel scheme)
// changes. Exposed to the client through the owner-only capability endpoint so a
// stale client can detect a protocol it does not understand.
export const INVALIDATION_PROTOCOL_VERSION = 1;

// D-030: a public/fixed fallback salt is NOT permitted in production. When
// invalidation is enabled the server secret MUST be securely configured, and the
// owner-facing capability path must FAIL CLOSED without it. The channel token and
// freshness token are HMAC-derived from this secret, so a weak/absent secret
// would make the "non-enumerable" channel guessable — exactly what must not ship.
const MIN_SECRET_LEN = 16;
// The previous public fallback value — explicitly rejected so an old env that
// still carries it is treated as "no secret" rather than silently trusted.
const FORBIDDEN_PUBLIC_SALT = "vl-fallback-salt";

export class InvalidationSecretError extends Error {
  constructor(message) {
    super(message || "invalidation secret is not securely configured");
    this.name = "InvalidationSecretError";
    this.code = "invalidation_secret_unconfigured";
  }
}

// Is a securely configured invalidation secret present? (Non-throwing predicate
// for the capability endpoint's fail-closed decision.)
export function hasConfiguredInvalidationSecret() {
  const s = String(process.env.SESSION_SECRET || "").trim();
  return s.length >= MIN_SECRET_LEN && s !== FORBIDDEN_PUBLIC_SALT;
}

// Return the securely configured secret, or THROW (fail closed). No public
// fallback — the channel/token cannot be derived without a real secret.
export function getInvalidationSecret() {
  const s = String(process.env.SESSION_SECRET || "").trim();
  if (s.length < MIN_SECRET_LEN || s === FORBIDDEN_PUBLIC_SALT) {
    throw new InvalidationSecretError();
  }
  return s;
}

// A short, non-sensitive freshness token — a truncated HMAC of (verseId,
// configRevision, effectiveHash). It lets a client detect "newer than what I
// hold" without leaking the config or the hash itself. Requires a configured
// secret (throws InvalidationSecretError when absent — no public fallback).
export function freshnessToken({ verseId, configRevision, effectiveHash }, secret = getInvalidationSecret()) {
  return createHmac("sha256", secret)
    .update(`${verseId}:${configRevision}:${effectiveHash || ""}`)
    .digest("hex")
    .slice(0, 16);
}

// The non-enumerable, Verse-scoped channel name. Requires the server secret to
// derive, so it is not guessable from the Verse id alone; the numeric Verse id
// never appears in the returned token. Throws InvalidationSecretError when no
// secret is configured (no public fallback — D-030).
export function invalidationChannel(verseId, secret = getInvalidationSecret()) {
  const tag = createHmac("sha256", secret).update(`verse-config-invalidation:${verseId}`).digest("hex").slice(0, 24);
  return `vl-cfg-inv-${tag}`;
}

// Build the bounded invalidation payload. THROWS if a forbidden field is present
// (defense in depth) so no private data can ever ride an invalidation event.
const FORBIDDEN = new Set([
  "config", "before", "after", "beforeConfig", "afterConfig", "patch", "patches",
  "participation", "participationPolicy", "content", "owner", "ownerId", "ownerUserId",
  "member", "members", "resource", "resources", "name", "slug", "builderConfig",
]);

// The exact, minimal set of keys an invalidation payload may carry. Anything
// else is refused (defense in depth) so no private data can ever ride an event.
const ALLOWED_PAYLOAD_KEYS = new Set(["v", "eventType", "subjectType", "configRevision", "freshnessToken"]);

export function buildInvalidationPayload({ eventType, subjectType, configRevision, verseId, effectiveHash }) {
  const payload = {
    v: INVALIDATION_PROTOCOL_VERSION,
    eventType: String(eventType || "config.invalidated"),
    subjectType: subjectType ? String(subjectType) : "verse_config",
    configRevision: Number.isFinite(Number(configRevision)) ? Number(configRevision) : null,
    freshnessToken: freshnessToken({ verseId, configRevision, effectiveHash }),
  };
  for (const k of Object.keys(payload)) {
    // Reject both any forbidden field AND any key outside the tiny allowlist.
    if (FORBIDDEN.has(k) || !ALLOWED_PAYLOAD_KEYS.has(k)) {
      throw new Error(`invalidation payload may not contain '${k}'`);
    }
  }
  return payload;
}

/**
 * Emit a bounded invalidation broadcast for a Verse. Requires a broadcast
 * function (injected; typically a Supabase Realtime channel `.send`) so this
 * module stays testable and transport-agnostic. Best-effort: a broadcast
 * failure must never block or corrupt the committed Config Core transaction
 * (the client also refetches on reconnect).
 */
export async function emitInvalidation(broadcast, { eventType, subjectType, configRevision, verseId, effectiveHash }) {
  try {
    // Derive the channel + payload INSIDE the try so a missing secret (or any
    // transport failure) is swallowed — a broadcast is best-effort and must never
    // break or block the committed Config Core transaction. When invalidation is
    // enabled it is the OWNER-facing capability endpoint (not this fire-and-forget
    // path) that fails closed on a missing secret; here we simply do not emit.
    const channel = invalidationChannel(verseId);
    const payload = buildInvalidationPayload({ eventType, subjectType, configRevision, verseId, effectiveHash });
    await broadcast(channel, payload);
    return { emitted: true, channel };
  } catch (err) {
    return { emitted: false, error: String(err && err.message) };
  }
}
