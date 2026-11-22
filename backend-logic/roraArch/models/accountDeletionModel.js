/**
 * Account deletion — the hold record, and the erasure itself.
 *
 * The purge walks `DELETION_MANIFEST` rather than a hand-written list of
 * deletes. Anything the manifest does not know about is never touched, which
 * is why `tests/settingsContract.contract.mjs` scans the live schema and fails
 * when a new user-referencing table appears without a disposition — the
 * dangerous case is a table nobody classified, silently surviving a purge.
 */
import { supabase } from "../../shared/db.js";
import { revokeAccountSessionCache } from "../services/sessionCache.js";
import {
  DELETION_MANIFEST,
  flattenManifest,
} from "../contracts/accountDeletion.js";

const TABLE = "account_deletion_requests";

export async function findPendingRequest(userId) {
  const { data, error } = await supabase.from(TABLE).select("*")
    .eq("cleanup_user_id", userId).in("status", ["pending", "purging"]).maybeSingle();
  if (error) throw error;
  return data || null;
}

async function rpcRow(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : data;
}

// Retain the service signature for callers; the database owns both the plan
// and the deadline. Caller-supplied dates can never extend the recovery window.
export async function createRequest({ userId, requestedFrom, reason, additionalInfo }) {
  return rpcRow("request_account_deletion_v2", { p_user_id: Number(userId),
    p_requested_from: requestedFrom || null, p_reason: reason || null, p_additional_info: additionalInfo || null });
}
export async function cancelRequest(userId) {
  return rpcRow("cancel_account_deletion_v2", { p_user_id: Number(userId) });
}
export async function claimPurge(requestId) {
  return rpcRow("claim_account_purge_v2", { p_request_id: requestId });
}
export async function markPurged(requestId, token) {
  return rpcRow("finish_account_purge_v2", { p_request_id: requestId, p_token: token });
}
export async function recordStep(requestId, token, step, errorCode = null) {
  return rpcRow("record_account_cleanup_step_v2", { p_request_id: requestId, p_token: token,
    p_step: step, p_error_code: errorCode });
}
export async function listDueRequests(now = new Date()) {
  const { data, error } = await supabase.from(TABLE).select("*")
    .in("status", ["pending", "purging"]).lte("purge_after", now.toISOString());
  if (error) throw error;
  return data || [];
}

/** Atomic, claim-fenced database phase. Failure rolls the phase back and
 * retains the request identity for retry; external byte work has its own steps. */
export async function purgeUserData(userId, { requestId, token, subjectEmail = null } = {}) {
  if (!requestId || !token) throw new Error("A purge claim is required");
  // The opened address feeds the in-transaction staff-record review; see
  // accountCleanupService.openCleanupSubjectAddress.
  const { data, error } = await supabase.rpc("purge_account_database_v2", {
    p_request_id: requestId, p_token: token, p_manifest: flattenManifest(), p_subject_email: subjectEmail,
  });
  if (error) throw error;
  // The purge deleted the account's session rows in SQL; the Redis copies of their lookups end now too (never throws).
  await revokeAccountSessionCache(userId);
  return { ok: true, steps: data || [], failures: [] };
}

/** Manifest tables, for the sweep's dry-run report. */
export function describeManifest() {
  const counts = DELETION_MANIFEST.reduce((acc, entry) => {
    acc[entry.disposition] = (acc[entry.disposition] || 0) + entry.columns.length;
    return acc;
  }, {});
  return { entries: DELETION_MANIFEST.length, columns: flattenManifest().length, counts };
}
