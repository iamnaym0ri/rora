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
