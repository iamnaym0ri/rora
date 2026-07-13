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

// A short, non-sensitive freshness token — a truncated HMAC of (verseId,
// configRevision, effectiveHash). It lets a client detect "newer than what I
// hold" without leaking the config or the hash itself.
export function freshnessToken({ verseId, configRevision, effectiveHash }, secret = process.env.SESSION_SECRET || "vl-fallback-salt") {
  return createHmac("sha256", secret)
    .update(`${verseId}:${configRevision}:${effectiveHash || ""}`)
    .digest("hex")
    .slice(0, 16);
}

// The non-enumerable, Verse-scoped channel name. Requires the server salt to
// derive, so it is not guessable from the Verse id alone.
export function invalidationChannel(verseId, secret = process.env.SESSION_SECRET || "vl-fallback-salt") {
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

export function buildInvalidationPayload({ eventType, subjectType, configRevision, verseId, effectiveHash }) {
  const payload = {
    v: 1,
    eventType: String(eventType || "config.invalidated"),
    subjectType: subjectType ? String(subjectType) : "verse_config",
    configRevision: Number.isFinite(Number(configRevision)) ? Number(configRevision) : null,
    freshnessToken: freshnessToken({ verseId, configRevision, effectiveHash }),
  };
  for (const k of Object.keys(payload)) {
    if (FORBIDDEN.has(k)) throw new Error(`invalidation payload may not contain '${k}'`);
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
  const channel = invalidationChannel(verseId);
  const payload = buildInvalidationPayload({ eventType, subjectType, configRevision, verseId, effectiveHash });
  try {
    await broadcast(channel, payload);
    return { emitted: true, channel };
  } catch (err) {
    // Never throw into the caller's commit path.
    return { emitted: false, channel, error: String(err && err.message) };
  }
}
