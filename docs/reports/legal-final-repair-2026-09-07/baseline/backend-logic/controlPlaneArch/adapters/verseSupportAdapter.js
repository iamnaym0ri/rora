// RORA CONTROL PLANE — Phase 4. THE VERSE ADAPTERS.
//
// Two families, on opposite sides of the moat, and the file is arranged so the
// boundary is visible at a glance:
//
//   PLATFORM ENVELOPE   inventory, envelope inspection, support administration
//                       → a platform tier, no grant, `verse-envelope` scope
//
//   OWNER INTERNALS     the four delegated reads
//                       → NO tier satisfies them, `verse-internal` scope, and
//                         the operation engine has already resolved a live
//                         owner grant before any of them is reached
//
// Nothing in the second family checks authority. That is not an omission: by
// the time an adapter runs, `resolveCapability` has already refused every actor
// without a live, matching, unexpired, unrevoked grant naming that exact
// capability on that exact Verse. Re-checking here would be a second
// implementation of the rule and therefore a second thing to get wrong.

import {
  inspectVerseEnvelope,
  countVerses,
  listVerseInventory,
} from "../../verseSupportArch/verseEnvelopeService.js";
import { SUPPORT_READ_ADAPTER } from "../../verseSupportArch/supportReadAdapters.js";
import * as supportService from "../../verseSupportArch/supportService.js";
import { supportModel } from "../../verseSupportArch/supportService.js";
import {
  GRANT_DURATION,
  SUPPORT_CAPABILITY_TEXT,
  projectGrant,
} from "../../verseSupportArch/supportContract.js";

// ─── PLATFORM ENVELOPE ──────────────────────────────────────────────

/** §17 — the platform-safe Verse inventory Admin has never had. */
export async function inspectVerseInventory({ params = {} } = {}) {
  const [inventory, counts, support] = await Promise.all([
    listVerseInventory({
      limit: params.limit,
      afterVerseId: params.afterVerseId,
      status: params.status,
      q: params.q,
    }),
    countVerses(),
    supportModel.supportCounts(),
  ]);
  return { ...inventory, counts, supportCounts: support };
}

/** One Verse's platform envelope, with the owner-internal locks enumerated. */
export async function inspectVerseEnvelopeOperation({ actor, params = {} } = {}) {
  if (params.verseId == null) {
    throw Object.assign(new Error("A verseId is required."), {
      status: 400, code: "verse_id_required", preEffect: true,
    });
  }
  return inspectVerseEnvelope({
    verseId: params.verseId,
    // So the response can tell THIS operator whether they hold a grant, which
    // is the first thing they want to know and the last thing they should have
    // to work out from a separate call.
    forDelegateAccountId: actor?.id ?? null,
  });
}

/**
 * An operator ASKS an owner for access. §52: a request is not authority.
 *
 * Registered as a `routine_mutation` and not something heavier on purpose. It
 * writes a row that authorizes nothing; the weight belongs on the owner's
 * approval, which does not happen here and cannot be performed by any operator.
 */
export async function requestVerseSupport({ actor, params = {} } = {}) {
  const request = await supportService.requestSupportAccess({
    verseId: params.verseId,
    actor: { id: actor?.onBehalfOf?.id ?? actor?.id, tier: actor?.onBehalfOf?.tier ?? actor?.tier },
    capabilities: params.capabilities,
    purpose: params.purpose,
    durationSeconds: params.durationSeconds,
    correlationId: params.correlationId ?? null,
  });
  return {
    requestId: String(request.id),
    verseId: String(request.verse_id),
    status: request.status,
    capabilities: request.capabilities.map((id) => ({ capabilityId: id, ...SUPPORT_CAPABILITY_TEXT[id] })),
    requestedDurationSeconds: request.requested_duration_seconds,
    expiresAt: request.request_expires_at,
    // Restated in the result so the Admin surface cannot render this as access.
    authorizes: null,
    note: "The Verse owner must approve this before any capability activates. Requesting does not grant anything, whatever your tier.",
  };
}

/** What this operator has asked for and been granted, across every Verse. */
export async function inspectMySupportAccess({ actor } = {}) {
  const accountId = actor?.onBehalfOf?.id ?? actor?.id;
  const [requests, grants] = await Promise.all([
    supportModel.listRequestsByAccount(accountId, { limit: 100 }),
    supportModel.listGrantsForDelegate(accountId, { limit: 100 }),
  ]);
  const now = new Date();
  return {
    durationPresets: GRANT_DURATION.PRESETS,
    capabilityCatalog: Object.entries(SUPPORT_CAPABILITY_TEXT).map(([capabilityId, text]) => ({ capabilityId, ...text })),
    requests: requests.map((row) => ({
      requestId: String(row.id),
      verseId: String(row.verse_id),
      status: row.status,
      purpose: row.purpose,
      capabilities: row.capabilities,
      createdAt: row.created_at,
      expiresAt: row.request_expires_at,
      resolvedAt: row.resolved_at,
      resolutionReason: row.resolution_reason,
      grantId: row.granted_grant_id != null ? String(row.granted_grant_id) : null,
    })),
    grants: grants.map((row) => projectGrant(row, row.capabilities, now)),
  };
}

// ─── OWNER INTERNALS — the four delegated reads ─────────────────────

/**
 * One dispatcher for all four, keyed by the capability the operation declares.
 *
 * Deliberately keyed by CAPABILITY rather than by operation: the capability is
 * what the owner granted and what `resolveCapability` checked, so dispatching
 * on anything else would open a gap between "what was authorized" and "what was
 * read". A capability with no entry in `SUPPORT_READ_ADAPTER` cannot be read at
 * all, which is why the registry's import-time validation requires one.
 */
function delegatedRead(capabilityId) {
  return async ({ actor, params = {} } = {}) => {
    const read = SUPPORT_READ_ADAPTER[capabilityId];
    if (typeof read !== "function") {
      throw Object.assign(new Error(`No delegated read is implemented for ${capabilityId}`), {
        status: 501, code: "support_read_not_implemented", preEffect: true,
      });
    }
    // The Verse comes from the ACTOR'S GRANT, never from the request body.
    //
    // This is the single most important line in the file. If the Verse id came
    // from `params`, an operator holding a grant on Verse 123 could ask for
    // Verse 456 and the adapter would happily read it — the capability check
    // would have passed, because it was performed against the scope the caller
    // supplied. Taking the id from the delegate actor means the thing that is
    // read is the thing the owner authorized, by construction.
    const verseId = actor?.verseId;
    if (!verseId) {
      throw Object.assign(new Error("A delegated read requires an owner grant."), {
        status: 403, code: "delegation_required", preEffect: true,
      });
    }
    return read({ verseId, limit: params.limit });
  };
}

export const supportReadOperationAdapter = Object.freeze({
  supportSummary: delegatedRead("verse.internal.support_read"),
  configuration: delegatedRead("verse.internal.config_read"),
  resources: delegatedRead("verse.internal.resource_read"),
  bindings: delegatedRead("verse.internal.binding_read"),
});
