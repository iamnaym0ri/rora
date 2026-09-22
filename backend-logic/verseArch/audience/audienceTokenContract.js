/**
 * The audience service token (Track A / A2c, R7).
 *
 * Same shape as every other Rora token — 32 random bytes, base64url, stored as
 * a domain-separated SHA-256 hash plus a six-character display tail — under
 * its OWN domain string. A draft preview token cannot open this API and this
 * token cannot open a preview, because the domains differ.
 *
 * THE RAW TOKEN IS NOT STORED. It is shown once, when the operator mints it,
 * and never again: there is no re-display requirement here as there was for
 * the outreach preview link, so there is nothing to seal and nothing to leak.
 * A lost token is revoked and replaced.
 *
 * SCOPES ARE READ-ONLY AND CLOSED. Two exist. There is no write scope, no
 * draft creation scope, and nothing here can be widened by a request.
 */
import { randomBytes } from "node:crypto";

import { lookupHash } from "../../shared/protectedData.js";

/** Its own domain. Never `verse_invite`, never `verse_outreach_preview`. */
export const AUDIENCE_TOKEN_LOOKUP_LABEL = "audience_service_token";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const AUDIENCE_SCOPE = Object.freeze({
  METRICS_READ: "metrics:read",
  FEEDBACK_READ: "feedback:read",
});

export const ALL_AUDIENCE_SCOPES = Object.freeze([
  AUDIENCE_SCOPE.METRICS_READ,
  AUDIENCE_SCOPE.FEEDBACK_READ,
]);

export function generateAudienceToken() {
  return randomBytes(32).toString("base64url");
}

export function isWellFormedAudienceToken(token) {
  return typeof token === "string" && TOKEN_PATTERN.test(token);
}

export function audienceTokenHash(token) {
  const value = String(token || "").trim();
  return value ? lookupHash(value, AUDIENCE_TOKEN_LOOKUP_LABEL) : null;
}

export function audienceTokenTail(token) {
  const value = String(token || "");
  return value ? value.slice(-6) : null;
}

/** Only the two known scopes survive; anything else is dropped, not honoured. */
export function normalizeScopes(scopes) {
  const requested = Array.isArray(scopes) ? scopes : [];
  const kept = [...new Set(requested.map((s) => String(s || "").trim().toLowerCase()))]
    .filter((scope) => ALL_AUDIENCE_SCOPES.includes(scope));
  return kept;
}

/**
 * Reads a bearer token out of the Authorization header. Returns null for
 * anything malformed, so a caller never hashes a header shaped like something
 * else.
 */
export function readBearerToken(header) {
  const raw = String(header || "").trim();
  if (!raw.toLowerCase().startsWith("bearer ")) return null;
  const token = raw.slice(7).trim();
  return isWellFormedAudienceToken(token) ? token : null;
}

/** Live means: not revoked, and not expired, judged per request. */
export function isTokenLive(row, now = Date.now()) {
  if (!row) return false;
  if (row.revoked_at) return false;
  const expires = new Date(row.expires_at).getTime();
  return Number.isFinite(expires) && expires > (now instanceof Date ? now.getTime() : now);
}

export function hasScope(row, scope) {
  return Array.isArray(row?.scopes) && row.scopes.includes(scope);
}

/**
 * The Verses this token may read, given its grants and the Verses' CURRENT
 * owners.
 *
 * A grant records the owner it was given under. If the Verse has since
 * changed hands, the grant is void: the new owner never agreed to it. This is
 * the whole of "grants end on ownership transfer", and it is evaluated on
 * every request rather than cached, so a transfer takes effect immediately.
 */
export function authorizedVerseIds({ grants, ownersByVerseId }) {
  const allowed = [];
  const dropped = [];
  for (const grant of grants || []) {
    if (grant.revoked_at) continue;
    const verseId = Number(grant.verse_id);
    const currentOwner = ownersByVerseId?.get?.(verseId) ?? ownersByVerseId?.[verseId];
    if (currentOwner == null) { dropped.push({ verseId, reason: "verse_missing" }); continue; }
    if (Number(currentOwner) !== Number(grant.granted_owner_user_id)) {
      dropped.push({ verseId, reason: "ownership_changed" });
      continue;
    }
    allowed.push(verseId);
  }
  return { allowed, dropped };
}
