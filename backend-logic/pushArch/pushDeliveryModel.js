/**
 * The outbox.
 *
 * Reads and enqueues go through PostgREST like the rest of the backend. Every
 * state transition goes through the SQL functions instead, because a claim
 * needs `FOR UPDATE SKIP LOCKED` and PostgREST cannot express it — the same
 * conclusion the self-Verse media queue reached in
 * `2026-09-02_self_verse_job_lease.sql`.
 */
import { supabase } from "../shared/db.js";
import { MAX_ATTEMPTS, BASE_BACKOFF_SECONDS } from "./pushContract.js";

export function isPushStoreMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "42P01" || code === "42883" || code === "PGRST205" || code === "PGRST202" ||
    (message.includes("push_deliveries") && message.includes("does not exist"));
}

/**
 * Enqueue one notification to a set of installations.
 *
 * `ignoreDuplicates` is the whole point: the unique index on
 * (event_id, installation_id) makes a second enqueue for the same pair write
 * nothing at all. That is what lets the inline enqueue and the reconciliation
 * sweep both run over the same event without anyone's phone buzzing twice.
 */
export async function enqueueDeliveries(rows, db = supabase) {
  if (!rows.length) return 0;
  const { data, error } = await db
    .from("push_deliveries")
    .upsert(rows, { onConflict: "event_id,installation_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  return (data || []).length;
}

export async function claimDeliveries({ worker, limit = 20, leaseSeconds = 120 }, db = supabase) {
  const { data, error } = await db.rpc("push_claim_deliveries_v1", {
    p_worker: worker, p_limit: limit, p_lease_seconds: leaseSeconds,
  });
  if (error) throw error;
  return data || [];
}

export async function reclaimExpiredLeases(limit = 100, db = supabase) {
  const { data, error } = await db.rpc("push_reclaim_expired_leases_v1", { p_limit: limit });
  if (error) throw error;
  return Number(data || 0);
}

export async function completeDelivery({ id, providerMessageId = null, uncertain = false }, db = supabase) {
  const { error } = await db.rpc("push_complete_delivery_v1", {
    p_id: id, p_provider_message_id: providerMessageId, p_uncertain: uncertain,
  });
  if (error) throw error;
}

export async function failDelivery({
  id, code, retryable, uncertain = false,
  maxAttempts = MAX_ATTEMPTS, baseBackoffSeconds = BASE_BACKOFF_SECONDS,
}, db = supabase) {
  const { data, error } = await db.rpc("push_fail_delivery_v1", {
    p_id: id,
    p_error_code: code,
    p_retryable: retryable,
    p_max_attempts: maxAttempts,
    p_base_backoff_seconds: baseBackoffSeconds,
    p_uncertain: uncertain,
  });
  if (error) throw error;
  return data || null;
}

export async function suppressDelivery({ id, reason }, db = supabase) {
  const { error } = await db.rpc("push_suppress_delivery_v1", { p_id: id, p_reason: reason });
  if (error) throw error;
}

export async function expireDeliveries(limit = 500, db = supabase) {
  const { data, error } = await db.rpc("push_expire_deliveries_v1", { p_limit: limit });
  if (error) throw error;
  return Number(data || 0);
}

export async function deliveryHealth(db = supabase) {
  const { data, error } = await db.rpc("push_delivery_health_v1");
  if (error) throw error;
  return data || null;
}

/**
 * The reconciliation sweep's read: notifications inside a bounded window that
 * are still missing delivery coverage.
 *
 * This is the answer to the event-commit/enqueue gap. `createInboxEvent`
 * commits the notification and THEN enqueues, so a process that dies between
 * the two leaves a notification nobody was told about. Rather than pretend
 * that window does not exist — or put a trigger on a shared, high-traffic
 * table to close it — the worker looks back over a bounded window and picks
 * up what the inline path missed. Duplicate work is free, because the
 * idempotency index absorbs it.
 *
 * WHY THIS IS AN RPC AND NOT TWO POSTGREST READS. It used to be: take the
 * oldest `limit` notifications in the window, then drop the ones already
 * queued. That spends the budget BEFORE the filter, and in ordinary operation
 * nearly every row in the window is already queued — so the whole limit went
 * on finished work and a real hole further down the window was never reached.
 * Raising the limit moves that cliff without removing it. PostgREST cannot
 * express the anti-join that fixes it, exactly as it cannot express the
 * claim's `FOR UPDATE SKIP LOCKED`, so this follows the same precedent the
 * rest of this file already set.
 *
 * The window is bounded on BOTH sides: `sinceIso` so the scan stays small, and
 * `untilIso` so the sweep does not race the inline enqueue for an event
 * written a moment ago and produce a burst of conflicting writes. `after` is
 * the keyset cursor the caller pages with, so a pass that runs out of budget
 * can resume instead of restarting on the same prefix forever.
 */
export async function findRecoverableEvents(
  { sinceIso, untilIso, eventTypes, limit = 200, after = null },
  db = supabase,
) {
  if (!eventTypes?.length) return [];
  const { data, error } = await db.rpc("push_find_recoverable_events_v1", {
    p_since: sinceIso,
    p_until: untilIso,
    p_event_types: eventTypes,
    p_limit: limit,
    p_after_created_at: after?.createdAt ?? null,
    p_after_id: after?.id ?? null,
  });
  if (error) throw error;
  return data || [];
}

/**
 * The event a delivery announces, re-read at send time.
 *
 * Deliberately a fresh read rather than a value copied onto the delivery row:
 * the point is to see what is true NOW. A notification the person already
 * read in the app, or dismissed, or that was purged with their account, must
 * not still reach their phone.
 */
export async function readEventForDelivery(eventId, db = supabase) {
  const { data, error } = await db
    .from("inbox_events")
    .select("id, user_id, actor_id, event_type, status, nav_target, action_payload, target_type, target_id, parent_type, parent_id, created_at")
    .eq("id", eventId).maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function purgeForUser(userId, db = supabase) {
  const { error } = await db.from("push_deliveries").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function deleteTerminalBefore(cutoffIso, db = supabase) {
  const { data, error } = await db
    .from("push_deliveries").delete()
    .not("terminal_at", "is", null)
    .lt("terminal_at", cutoffIso)
    .select("id");
  if (error) throw error;
  return (data || []).length;
}
