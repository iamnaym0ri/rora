// RORA — Phase 4. THE VERSE SUPPORT MODEL.
//
// Every read and write of the five drawbridge relations. Nothing else in the
// codebase touches those tables, so the constraints in the migration and the
// vocabulary in `supportContract.js` are the complete description of what can
// be stored.
//
// The service role reaches these tables. §56: reach is not authority. This file
// deliberately contains NO authorization at all — it is a data layer, and every
// caller is `supportService.js`, which is where ownership is re-read and where
// the authority decisions live. Splitting them means an authorization bug is a
// bug in one small file rather than something scattered through queries.

import { supabase } from "../shared/db.js";
import { GRANT_STATUS, REQUEST_STATUS } from "./supportContract.js";

const GRANT_COLUMNS =
  "id, verse_id, granted_by_user_id, delegate_account_id, request_id, purpose, posture, status,"
  + " created_at, effective_at, expires_at, revoked_at, revoked_by_user_id, revocation_reason, correlation_id";

const REQUEST_COLUMNS =
  "id, verse_id, requested_by_account_id, requested_by_tier, purpose, requested_duration_seconds,"
  + " status, created_at, request_expires_at, resolved_at, resolved_by_user_id, resolution_reason,"
  + " granted_grant_id, correlation_id";

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

// ─── Canonical Verse identity ───────────────────────────────────────
//
// §22: "Do not trust frontend owner claims, stale membership data, Admin
// service-role reach. Re-read canonical Verse ownership at grant creation."
// This is that read, and it is the ONLY place ownership is established.

export async function readCanonicalVerse(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, template_key, visibility, status, owner_user_id, is_predefined, created_at")
    .eq("verse_id", Number(verseId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// ─── Requests ───────────────────────────────────────────────────────

export async function insertRequest({
  verseId, requestedByAccountId, requestedByTier, purpose,
  requestedDurationSeconds, capabilities, requestExpiresAt, correlationId,
}) {
  const request = unwrap(await supabase
    .from("verse_support_requests")
    .insert({
      verse_id: Number(verseId),
      requested_by_account_id: requestedByAccountId,
      requested_by_tier: requestedByTier,
      purpose,
      requested_duration_seconds: requestedDurationSeconds,
      request_expires_at: requestExpiresAt,
      correlation_id: correlationId || null,
    })
    .select(REQUEST_COLUMNS)
    .single());

  // The capability rows are the request's actual content. If they fail, the
  // request row is a request for nothing, so it is removed rather than left as
  // an empty ask an owner would be shown.
  try {
    unwrap(await supabase
      .from("verse_support_request_capabilities")
      .insert(capabilities.map((capability_id) => ({ request_id: request.id, capability_id })))
      .select("request_id"));
  } catch (error) {
    await supabase.from("verse_support_requests").update({
      status: REQUEST_STATUS.WITHDRAWN,
      resolved_at: new Date().toISOString(),
      resolution_reason: "capability_persist_failed",
    }).eq("id", request.id);
    throw error;
  }
  return { ...request, capabilities };
}

export async function readRequest(requestId) {
  const request = unwrap(await supabase
    .from("verse_support_requests").select(REQUEST_COLUMNS).eq("id", Number(requestId)).maybeSingle());
  if (!request) return null;
  return { ...request, capabilities: await readRequestCapabilities(request.id) };
}

export async function readRequestCapabilities(requestId) {
  const rows = unwrap(await supabase
    .from("verse_support_request_capabilities").select("capability_id").eq("request_id", Number(requestId)));
  return (rows || []).map((row) => row.capability_id).sort();
}

export async function listRequestsForVerse(verseId, { status = null, limit = 50 } = {}) {
  let query = supabase
    .from("verse_support_requests").select(REQUEST_COLUMNS)
    .eq("verse_id", Number(verseId)).order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(200, Number(limit) || 50)));
  if (status) query = query.eq("status", status);
  const rows = unwrap(await query) || [];
  return Promise.all(rows.map(async (row) => ({ ...row, capabilities: await readRequestCapabilities(row.id) })));
}

export async function listRequestsByAccount(accountId, { limit = 50 } = {}) {
  const rows = unwrap(await supabase
    .from("verse_support_requests").select(REQUEST_COLUMNS)
    .eq("requested_by_account_id", accountId).order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(200, Number(limit) || 50)))) || [];
  return Promise.all(rows.map(async (row) => ({ ...row, capabilities: await readRequestCapabilities(row.id) })));
}

export async function resolveRequest(requestId, { status, resolvedByUserId, reason, grantId = null }) {
  return unwrap(await supabase
    .from("verse_support_requests")
    .update({
      status,
      resolved_at: new Date().toISOString(),
      resolved_by_user_id: resolvedByUserId ?? null,
      resolution_reason: reason || null,
      granted_grant_id: grantId,
    })
    // The guard is the point: a request already resolved cannot be resolved
    // again, so a double-approve cannot mint a second grant.
    .eq("id", Number(requestId)).eq("status", REQUEST_STATUS.PENDING)
    .select(REQUEST_COLUMNS).maybeSingle());
}

// ─── Grants ─────────────────────────────────────────────────────────

export async function insertGrant({
  verseId, grantedByUserId, delegateAccountId, requestId,
  purpose, effectiveAt, expiresAt, capabilities, correlationId,
}) {
  const grant = unwrap(await supabase
    .from("verse_support_grants")
    .insert({
      verse_id: Number(verseId),
      granted_by_user_id: Number(grantedByUserId),
      delegate_account_id: delegateAccountId,
      request_id: requestId != null ? Number(requestId) : null,
      purpose,
      effective_at: effectiveAt,
      expires_at: expiresAt,
      correlation_id: correlationId || null,
    })
    .select(GRANT_COLUMNS)
    .single());

  try {
    unwrap(await supabase
      .from("verse_support_grant_capabilities")
      .insert(capabilities.map((capability_id) => ({ grant_id: grant.id, capability_id })))
      .select("grant_id"));
  } catch (error) {
    // A grant with no capabilities authorizes nothing but LOOKS like access to
    // an owner reading their history. Revoke it immediately rather than leave a
    // row that misrepresents what happened.
    await supabase.from("verse_support_grants").update({
      status: GRANT_STATUS.REVOKED,
      revoked_at: new Date().toISOString(),
      revocation_reason: "capability_persist_failed",
    }).eq("id", grant.id);
    throw error;
  }
  return { ...grant, capabilities };
}

export async function readGrant(grantId) {
  const grant = unwrap(await supabase
    .from("verse_support_grants").select(GRANT_COLUMNS).eq("id", Number(grantId)).maybeSingle());
  if (!grant) return null;
  return { ...grant, capabilities: await readGrantCapabilities(grant.id) };
}

export async function readGrantCapabilities(grantId) {
  const rows = unwrap(await supabase
    .from("verse_support_grant_capabilities").select("capability_id").eq("grant_id", Number(grantId)));
  return (rows || []).map((row) => row.capability_id).sort();
}

/**
 * The AUTHORITY LOOKUP. Called on every delegated request, never cached.
 *
 * Deliberately filtered on `status = 'granted'` ONLY, and not on `expires_at`.
 * Expiry is derived by `deriveGrantState` from the row that comes back, so a
 * grant that has run out is READ and then judged rather than silently absent —
 * which is how the denial can say `expired` instead of "no grant found". Two
 * different operator problems, two different answers (§63).
 */
export async function readLiveGrantFor({ verseId, delegateAccountId }) {
  const grant = unwrap(await supabase
    .from("verse_support_grants").select(GRANT_COLUMNS)
    .eq("verse_id", Number(verseId))
    .eq("delegate_account_id", delegateAccountId)
    .eq("status", GRANT_STATUS.GRANTED)
    .maybeSingle());
  if (!grant) return null;
  return { ...grant, capabilities: await readGrantCapabilities(grant.id) };
}

export async function listGrantsForVerse(verseId, { limit = 50 } = {}) {
  const rows = unwrap(await supabase
    .from("verse_support_grants").select(GRANT_COLUMNS)
    .eq("verse_id", Number(verseId)).order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(200, Number(limit) || 50)))) || [];
  return Promise.all(rows.map(async (row) => ({ ...row, capabilities: await readGrantCapabilities(row.id) })));
}

export async function listGrantsForDelegate(delegateAccountId, { limit = 50 } = {}) {
  const rows = unwrap(await supabase
    .from("verse_support_grants").select(GRANT_COLUMNS)
    .eq("delegate_account_id", delegateAccountId).order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(200, Number(limit) || 50)))) || [];
  return Promise.all(rows.map(async (row) => ({ ...row, capabilities: await readGrantCapabilities(row.id) })));
}

export async function revokeGrant(grantId, { revokedByUserId, reason }) {
  return unwrap(await supabase
    .from("verse_support_grants")
    .update({
      status: GRANT_STATUS.REVOKED,
      revoked_at: new Date().toISOString(),
      revoked_by_user_id: revokedByUserId != null ? Number(revokedByUserId) : null,
      revocation_reason: reason || null,
    })
    // Guarded on the current status so revoking twice is a no-op rather than a
    // second revocation that overwrites who did it first.
    .eq("id", Number(grantId)).eq("status", GRANT_STATUS.GRANTED)
    .select(GRANT_COLUMNS).maybeSingle());
}

// ─── Access events ──────────────────────────────────────────────────

/**
 * Append one access event. THROWS on failure, deliberately.
 *
 * §29: "If required audit persistence fails: do not disclose." The caller is
 * the operation engine, which writes this BEFORE the delegated read and
 * abandons the operation if it throws. A best-effort write here would mean an
 * owner's history could silently miss the one access they most needed to see.
 */
export async function recordAccessEvent({
  grantId, verseId, actorAccountId, actorTier, capabilityId,
  operationId, purpose, correlationId, outcome, denialReason = null,
}) {
  return unwrap(await supabase
    .from("verse_support_access_events")
    .insert({
      grant_id: Number(grantId),
      verse_id: Number(verseId),
      actor_account_id: actorAccountId,
      actor_tier: actorTier,
      capability_id: capabilityId,
      operation_id: operationId,
      purpose,
      correlation_id: correlationId,
      outcome,
      denial_reason: denialReason,
    })
    .select("id, occurred_at")
    .single());
}

export async function listAccessEventsForVerse(verseId, { limit = 100 } = {}) {
  return unwrap(await supabase
    .from("verse_support_access_events")
    .select("id, grant_id, capability_id, operation_id, purpose, correlation_id, outcome, denial_reason, occurred_at, actor_tier")
    .eq("verse_id", Number(verseId)).order("occurred_at", { ascending: false })
    .limit(Math.max(1, Math.min(500, Number(limit) || 100)))) || [];
}

export async function listAccessEventsForGrant(grantId, { limit = 100 } = {}) {
  return unwrap(await supabase
    .from("verse_support_access_events")
    .select("id, capability_id, operation_id, purpose, correlation_id, outcome, denial_reason, occurred_at")
    .eq("grant_id", Number(grantId)).order("occurred_at", { ascending: false })
    .limit(Math.max(1, Math.min(500, Number(limit) || 100)))) || [];
}

/** Aggregate counts for the Admin metrics surface. Cheap, and never per-Verse detail. */
export async function supportCounts() {
  const [granted, revoked, events, pending] = await Promise.all([
    supabase.from("verse_support_grants").select("id", { count: "exact", head: true }).eq("status", GRANT_STATUS.GRANTED),
    supabase.from("verse_support_grants").select("id", { count: "exact", head: true }).eq("status", GRANT_STATUS.REVOKED),
    supabase.from("verse_support_access_events").select("id", { count: "exact", head: true }),
    supabase.from("verse_support_requests").select("id", { count: "exact", head: true }).eq("status", REQUEST_STATUS.PENDING),
  ]);
  return {
    grantsNotRevoked: granted.count ?? 0,
    grantsRevoked: revoked.count ?? 0,
    accessEvents: events.count ?? 0,
    pendingRequests: pending.count ?? 0,
  };
}
