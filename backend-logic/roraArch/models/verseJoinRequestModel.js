import { supabase } from "../../shared/db.js";

/**
 * Request-to-join rows for invite-only self-Verses
 * (`2026-08-25_inbox_self_verse_realignment.sql`).
 *
 * A partial unique index enforces at most one `pending` row per
 * (verse, requester). Decided rows are kept as history, so a decline neither
 * bars a later invite nor silently dedupes a re-ask.
 */

const SELECT = "id, verse_id, requester_user_id, status, message, created_at, decided_at, decided_by_user_id, metadata";

export async function createJoinRequest({ verseId, requesterUserId, message = null, metadata = {} }) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .insert({
      verse_id: Number(verseId),
      requester_user_id: Number(requesterUserId),
      status: "pending",
      message: message || null,
      metadata,
    })
    .select(SELECT)
    .single();

  if (error) throw error;
  return data;
}

export async function findPendingRequest(verseId, requesterUserId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("verse_id", Number(verseId))
    .eq("requester_user_id", Number(requesterUserId))
    .eq("status", "pending")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getRequestById(requestId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("id", Number(requestId))
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function listPendingForVerse(verseId, { limit = 50 } = {}) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("verse_id", Number(verseId))
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function listRequestsForRequester(requesterUserId, { statuses = ["pending"], limit = 50 } = {}) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("requester_user_id", Number(requesterUserId))
    .in("status", statuses)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

/**
 * Decide a request. The `.eq("status", "pending")` guard makes this the
 * concurrency control point: two owners pressing Approve at once produce one
 * winner and one `null`, so the membership write below only ever runs once.
 */
export async function decideRequest(requestId, { status, decidedByUserId }) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({
      status,
      decided_at: new Date().toISOString(),
      decided_by_user_id: decidedByUserId != null ? Number(decidedByUserId) : null,
    })
    .eq("id", Number(requestId))
    .eq("status", "pending")
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * MAIN-B5 C5-3.04 (owner answer B2): the requester's most recent decline, for
 * the silent cool-down. Decided rows are history, so this never races the
 * pending-unique index.
 */
export async function findLatestDeclined(verseId, requesterUserId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("verse_id", Number(verseId))
    .eq("requester_user_id", Number(requesterUserId))
    .eq("status", "declined")
    .order("decided_at", { ascending: false })
    .limit(1);

  if (error) throw error;
  return (data || [])[0] || null;
}

/**
 * Undo a claim whose membership write failed, so the owner can press Accept
 * again. Guarded on `approved`: it only ever reverses the claim it follows.
 */
export async function reopenApprovedRequest(requestId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({ status: "pending", decided_at: null, decided_by_user_id: null })
    .eq("id", Number(requestId))
    .eq("status", "approved")
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * A declined request inside its cool-down looks pending to the requester (the
 * decline is silent). Withdrawing it, or asking again, only moves this flag:
 * the decline and its cool-down stay exactly as the owner left them.
 */
export async function setDeclinedWithdrawn(request, withdrawn) {
  const metadata = { ...(request?.metadata || {}) };
  if (withdrawn) metadata.requester_withdrew_at = new Date().toISOString();
  else delete metadata.requester_withdrew_at;
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({ metadata })
    .eq("id", Number(request.id))
    .eq("requester_user_id", Number(request.requester_user_id))
    .eq("status", "declined")
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function cancelRequest(requestId, requesterUserId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({ status: "cancelled", decided_at: new Date().toISOString() })
    .eq("id", Number(requestId))
    .eq("requester_user_id", Number(requesterUserId))
    .eq("status", "pending")
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}
