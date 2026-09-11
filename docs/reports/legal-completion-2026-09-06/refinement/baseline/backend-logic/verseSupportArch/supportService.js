// RORA — Phase 4. THE VERSE SUPPORT SERVICE.
//
// Where owner authority is established and where a grant becomes a delegation.
// Four responsibilities, and nothing else:
//
//   1. an OPERATOR may ASK for access                  (a request is not authority)
//   2. an OWNER may GRANT it                           (canonical ownership, re-read)
//   3. an OWNER may REVOKE it                          (immediately, durably)
//   4. the control plane may LOAD a live delegation    (checked on every request)
//
// ─── THE ONE THING THIS FILE MUST NEVER DO ──────────────────────────────────
//
// §30: "Do not implement support by impersonating the Verse owner. Do not mint
// a fake owner session, owner JWT, owner cookie."
//
// It does not. There is no session minting here, no cookie, no JWT, and no path
// that returns owner credentials. `loadDelegation` returns a plain, checked,
// frozen description of an authorization, and `delegateActor` turns it into an
// actor that still carries the human operator inside it. The operator stays the
// operator throughout.
//
// ─── AND WHY OWNERSHIP IS RE-READ RATHER THAN PASSED IN ─────────────────────
//
// §22 names three things not to trust: frontend owner claims, stale membership,
// and Admin service-role reach. All three are ways of saying the same thing —
// the caller must not supply the fact that authorizes the call. So
// `createGrant` takes the acting user's id and goes and looks up
// `verses.owner_user_id` itself. A user who owned the Verse ten minutes ago and
// transferred it cannot grant support on it.

import { logger } from "../shared/logger.js";
import * as model from "./supportModel.js";
import {
  GRANT_STATE,
  REQUEST_STATUS,
  REQUEST_TTL_SECONDS,
  SUPPORT_CAPABILITY_TEXT,
  SupportContractError,
  deriveGrantState,
  normalizeCapabilities,
  normalizeDurationSeconds,
  normalizePurpose,
  projectGrant,
  toDelegation,
} from "./supportContract.js";

function fail(code, message, status = 400) {
  return new SupportContractError(code, message, status);
}

/**
 * The canonical ownership check. The single source of "may this person grant?".
 *
 * A predefined Verse (`owner_user_id IS NULL`) has no owner who could grant
 * support, and the answer is `no_owner` rather than a generic refusal — an
 * operator who asks for support on the `aesthetics` Verse should be told that
 * nobody can approve it, not that they were denied.
 */
export async function assertCanGrant({ verseId, actingUserId }) {
  const verse = await model.readCanonicalVerse(verseId);
  if (!verse) throw fail("verse_not_found", "Verse not found.", 404);
  if (verse.owner_user_id == null) {
    throw fail("verse_has_no_owner",
      "This Verse is platform-predefined and has no owner who could grant support access.", 409);
  }
  if (String(verse.owner_user_id) !== String(actingUserId)) {
    throw fail("not_verse_owner", "Only the current owner of this Verse may grant support access.", 403);
  }
  return verse;
}

// ─── 1. Requesting (§52) ────────────────────────────────────────────

/**
 * An operator asks an owner for access.
 *
 * "If implemented, a request is not authority. No support capability activates
 * until owner approval is durably established. Do not automatically grant
 * because Root requested it." — §52. Nothing here writes a grant.
 */
export async function requestSupportAccess({
  verseId, actor, capabilities, purpose, durationSeconds, correlationId = null,
}) {
  const verse = await model.readCanonicalVerse(verseId);
  if (!verse) throw fail("verse_not_found", "Verse not found.", 404);
  if (verse.owner_user_id == null) {
    throw fail("verse_has_no_owner", "This Verse has no owner who could approve a support request.", 409);
  }

  const normalizedCapabilities = normalizeCapabilities(capabilities);
  const normalizedPurpose = normalizePurpose(purpose);
  const seconds = normalizeDurationSeconds(durationSeconds);

  const open = await model.listRequestsForVerse(verseId, { status: REQUEST_STATUS.PENDING, limit: 50 });
  if (open.some((row) => String(row.requested_by_account_id) === String(actor.id))) {
    throw fail("support_request_already_pending",
      "You already have a support request awaiting this owner's decision.", 409);
  }

  return model.insertRequest({
    verseId,
    requestedByAccountId: actor.id,
    requestedByTier: actor.tier,
    purpose: normalizedPurpose,
    requestedDurationSeconds: seconds,
    capabilities: normalizedCapabilities,
    requestExpiresAt: new Date(Date.now() + REQUEST_TTL_SECONDS * 1000).toISOString(),
    correlationId,
  });
}

export async function withdrawRequest({ requestId, actor }) {
  const request = await model.readRequest(requestId);
  if (!request) throw fail("support_request_not_found", "Support request not found.", 404);
  if (String(request.requested_by_account_id) !== String(actor.id)) {
    throw fail("not_request_owner", "Only the operator who made this request may withdraw it.", 403);
  }
  const updated = await model.resolveRequest(requestId, {
    status: REQUEST_STATUS.WITHDRAWN,
    resolvedByUserId: null,
    reason: "withdrawn_by_operator",
  });
  if (!updated) throw fail("support_request_not_pending", "This request is no longer pending.", 409);
  return updated;
}

// ─── 2. Granting (§19–§26) ──────────────────────────────────────────

/**
 * The owner authorizes. This function IS the drawbridge being lowered.
 *
 * A grant may be created from a request or directly. Either way the granted
 * capabilities are the OWNER'S choice: an owner approving a request may grant a
 * subset of what was asked for, and the grant records what was granted rather
 * than what was requested. §19's "requested capabilities / granted
 * capabilities" distinction exists because those are genuinely different facts.
 */
export async function createGrant({
  verseId, actingUserId, delegateAccountId = null, capabilities,
  purpose, durationSeconds, requestId = null, correlationId = null,
}) {
  const verse = await assertCanGrant({ verseId, actingUserId });

  const normalizedCapabilities = normalizeCapabilities(capabilities);
  const seconds = normalizeDurationSeconds(durationSeconds);
  const normalizedPurpose = normalizePurpose(purpose);

  let resolvedRequest = null;
  let recipient = delegateAccountId;
  if (requestId != null) {
    resolvedRequest = await model.readRequest(requestId);
    if (!resolvedRequest) throw fail("support_request_not_found", "Support request not found.", 404);
    if (String(resolvedRequest.verse_id) !== String(verse.verse_id)) {
      throw fail("support_request_verse_mismatch", "That request is for a different Verse.", 409);
    }
    if (resolvedRequest.status !== REQUEST_STATUS.PENDING) {
      throw fail("support_request_not_pending", "That request has already been resolved.", 409);
    }
    // THE RECIPIENT COMES FROM THE REQUEST, not from the request body.
    //
    // An owner approving request #12 is approving the operator who made request
    // #12. Taking the recipient from the body would mean a crafted or tampered
    // request could redirect the grant to a different operator while the owner's
    // screen showed the original one — the owner would have consented to
    // something other than what was stored. The body's value, if supplied, must
    // agree; it is never the source.
    if (delegateAccountId != null && String(resolvedRequest.requested_by_account_id) !== String(delegateAccountId)) {
      throw fail("support_request_delegate_mismatch", "That request was made by a different operator.", 409);
    }
    recipient = resolvedRequest.requested_by_account_id;
    // An owner may narrow, never widen. Granting a capability nobody asked for
    // would mean the approval screen showed one thing and stored another.
    const asked = new Set(resolvedRequest.capabilities);
    const extra = normalizedCapabilities.filter((id) => !asked.has(id));
    if (extra.length) {
      throw fail("support_capability_not_requested",
        `This request did not ask for: ${extra.join(", ")}`, 409);
    }
  }

  if (!recipient) {
    throw fail("support_delegate_required",
      "A grant must name the operator it is for, or the request it approves.", 400);
  }

  const existing = await model.readLiveGrantFor({ verseId: verse.verse_id, delegateAccountId: recipient });
  if (existing && deriveGrantState(existing) === GRANT_STATE.ACTIVE) {
    throw fail("support_grant_already_active",
      "This operator already holds a live support grant on this Verse. Revoke it first to change its terms.", 409);
  }
  if (existing) {
    // A `granted` row that is no longer live (expired). Close it so the unique
    // partial index does not refuse the replacement, and so the history shows
    // an expired grant rather than one that silently became a new one.
    await model.revokeGrant(existing.id, {
      revokedByUserId: actingUserId,
      reason: "superseded_by_new_grant_after_expiry",
    });
  }

  const now = new Date();
  const grant = await model.insertGrant({
    verseId: verse.verse_id,
    grantedByUserId: actingUserId,
    delegateAccountId: recipient,
    requestId: resolvedRequest?.id ?? null,
    purpose: normalizedPurpose,
    effectiveAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + seconds * 1000).toISOString(),
    capabilities: normalizedCapabilities,
    correlationId,
  });

  if (resolvedRequest) {
    await model.resolveRequest(resolvedRequest.id, {
      status: REQUEST_STATUS.APPROVED,
      resolvedByUserId: actingUserId,
      reason: "approved_by_owner",
      grantId: grant.id,
    });
  }

  logger.info({
    context: "verseSupport", verseId: verse.verse_id, grantId: grant.id,
    capabilities: normalizedCapabilities, expiresAt: grant.expires_at,
  }, "Verse support grant created by owner");

  return grant;
}

export async function denyRequest({ requestId, actingUserId, reason }) {
  const request = await model.readRequest(requestId);
  if (!request) throw fail("support_request_not_found", "Support request not found.", 404);
  await assertCanGrant({ verseId: request.verse_id, actingUserId });
  const updated = await model.resolveRequest(requestId, {
    status: REQUEST_STATUS.DENIED,
    resolvedByUserId: actingUserId,
    reason: String(reason || "denied_by_owner").slice(0, 500),
  });
  if (!updated) throw fail("support_request_not_pending", "This request is no longer pending.", 409);
  return updated;
}

// ─── 3. Revoking (§27) ──────────────────────────────────────────────

/**
 * The owner takes it back, immediately.
 *
 * "Do not overstate revocation guarantees if a response is already in flight."
 * — §27. The honest statement, returned to the caller and rendered by the owner
 * UI: every FUTURE authority check fails, because `loadDelegation` re-reads the
 * row on every request and `status = 'revoked'` derives `GRANT_STATE.REVOKED`.
 * A read whose query is already executing is not interrupted. There is no
 * cached delegation to invalidate, which is exactly why that window is one
 * in-flight request rather than a cache TTL.
 */
export async function revokeGrantAsOwner({ grantId, actingUserId, reason }) {
  const grant = await model.readGrant(grantId);
  if (!grant) throw fail("support_grant_not_found", "Support grant not found.", 404);
  await assertCanGrant({ verseId: grant.verse_id, actingUserId });

  const updated = await model.revokeGrant(grantId, {
    revokedByUserId: actingUserId,
    reason: String(reason || "revoked_by_owner").slice(0, 500),
  });
  if (!updated) throw fail("support_grant_not_active", "This grant was already revoked.", 409);

  logger.info({ context: "verseSupport", grantId, verseId: grant.verse_id }, "Verse support grant revoked by owner");
  return {
    grant: { ...updated, capabilities: grant.capabilities },
    revocationEffect: {
      futureChecksDenied: true,
      inFlightRequestsInterrupted: false,
      note: "Every authority check from this moment forward is denied. A support read whose query had already been issued is not interrupted.",
    },
  };
}

// ─── 4. Loading a delegation (§26, the hot path) ────────────────────

/**
 * Resolve the live delegation for (operator, Verse), or a typed refusal.
 *
 * Called on EVERY delegated request. Returns a `{ delegation, state, reason }`
 * triple rather than throwing, because "no grant" and "expired grant" and
 * "revoked grant" are three different things an operator should be told apart,
 * and a thrown error collapses them into whatever the catch block decides.
 *
 * Note the deliberate absence of any tier check. A Root operator loading a
 * delegation gets exactly the same answer as a Moderator: the one the grants
 * table gives. §26: "Root platform tier must not extend an owner grant."
 */
export async function loadDelegation({ verseId, delegateAccountId, now = new Date() }) {
  const grant = await model.readLiveGrantFor({ verseId, delegateAccountId });
  if (!grant) {
    return { delegation: null, state: null, reason: "no_grant_for_this_operator_and_verse" };
  }
  const state = deriveGrantState(grant, now);
  const delegation = toDelegation(grant, grant.capabilities, now);
  if (state !== GRANT_STATE.ACTIVE) {
    return { delegation, state, reason: `grant_${state}` };
  }
  return { delegation, state, reason: null };
}

// ─── Projections ────────────────────────────────────────────────────

/**
 * The OWNER'S view (§28).
 *
 * "Do not dump generic platform Admin audit logs into user UX. Provide a scoped
 * owner-facing projection." So this returns grants and access events for ONE
 * Verse and nothing else — no other Verse, no platform activity, no operator
 * identity beyond the tier that acted. The operator's account id is
 * deliberately withheld: an owner needs to know that a Rora administrator read
 * their configuration under grant #12 at 14:03, not which staff member it was.
 */
export async function ownerSupportHistory({ verseId, actingUserId, limit = 100 }) {
  await assertCanGrant({ verseId, actingUserId });
  const [grants, requests, events] = await Promise.all([
    model.listGrantsForVerse(verseId, { limit }),
    model.listRequestsForVerse(verseId, { limit }),
    model.listAccessEventsForVerse(verseId, { limit }),
  ]);
  const now = new Date();
  const usageByGrant = new Map();
  for (const event of events) {
    const key = String(event.grant_id);
    if (!usageByGrant.has(key)) usageByGrant.set(key, { allowed: 0, denied: 0, lastUsedAt: null });
    const entry = usageByGrant.get(key);
    entry[event.outcome === "allowed" ? "allowed" : "denied"] += 1;
    if (!entry.lastUsedAt || event.occurred_at > entry.lastUsedAt) entry.lastUsedAt = event.occurred_at;
  }
  return {
    verseId: String(verseId),
    grants: grants.map((grant) => ({
      ...projectGrant(grant, grant.capabilities, now),
      usage: usageByGrant.get(String(grant.id)) || { allowed: 0, denied: 0, lastUsedAt: null },
    })),
    pendingRequests: requests
      .filter((row) => row.status === REQUEST_STATUS.PENDING && new Date(row.request_expires_at) > now)
      .map((row) => ({
        requestId: String(row.id),
        purpose: row.purpose,
        requestedDurationSeconds: row.requested_duration_seconds,
        requestedAt: row.created_at,
        expiresAt: row.request_expires_at,
        capabilities: row.capabilities.map((id) => ({ capabilityId: id, ...SUPPORT_CAPABILITY_TEXT[id] })),
      })),
    accessHistory: events.map((event) => ({
      occurredAt: event.occurred_at,
      grantId: String(event.grant_id),
      capability: SUPPORT_CAPABILITY_TEXT[event.capability_id]?.label || event.capability_id,
      purpose: event.purpose,
      outcome: event.outcome,
      // The tier, not the person. Scoped to what an owner needs.
      byRoraRole: event.actor_tier,
    })),
  };
}

export { model as supportModel };
