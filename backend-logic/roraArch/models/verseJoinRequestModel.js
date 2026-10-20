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
 * MAIN-B5 C5-3.04 (iMac review #496 R1): Accept is one reconcilable operation.
 *
 * The owner's Accept CLAIMS the request (pending -> approved, single winner on
 * the status guard) together with `metadata.acceptance = { state:
 * "in_progress", attempt, startedAt }`. Until the membership exists the
 * acceptance stays in progress: the requester still reads "requested", a
 * cancel or a duplicate Accept cannot consume it, and the owner's card stays
 * actionable. Success marks it `done`; a failure releases it back to pending
 * (only the attempt that holds it can). Every step is guarded on the attempt
 * id, so a stale attempt can never overwrite a newer one. The membership itself
 * is written by D12 (`acceptWithinAttempt`) in the same transaction that
 * re-checks the attempt under a row lock (iMac review #502 R1).
 */
export const ACCEPTANCE_IN_PROGRESS = "in_progress";
export const ACCEPTANCE_DONE = "done";

export function acceptanceOf(request) {
  const acceptance = request?.metadata?.acceptance;
  return acceptance && typeof acceptance === "object" ? acceptance : null;
}

export function acceptanceInProgress(request) {
  return request?.status === "approved" && acceptanceOf(request)?.state === ACCEPTANCE_IN_PROGRESS;
}

const withAcceptance = (request, acceptance) => {
  const metadata = { ...(request?.metadata || {}) };
  if (acceptance) metadata.acceptance = acceptance;
  else delete metadata.acceptance;
  return metadata;
};

/** Claim a PENDING request for acceptance. Null when someone else decided first. */
export async function claimAcceptance(request, { decidedByUserId, attempt, now = new Date() }) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({
      status: "approved",
      decided_at: now.toISOString(),
      decided_by_user_id: Number(decidedByUserId),
      metadata: withAcceptance(request, { state: ACCEPTANCE_IN_PROGRESS, attempt, startedAt: now.toISOString() }),
    })
    .eq("id", Number(request.id))
    .eq("status", "pending")
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Take over an in-progress acceptance whose attempt went silent. Single winner on the old attempt id. */
export async function reclaimAcceptance(request, { decidedByUserId, attempt, now = new Date() }) {
  const previous = acceptanceOf(request)?.attempt;
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({
      decided_at: now.toISOString(),
      decided_by_user_id: Number(decidedByUserId),
      metadata: withAcceptance(request, { state: ACCEPTANCE_IN_PROGRESS, attempt, startedAt: now.toISOString() }),
    })
    .eq("id", Number(request.id))
    .eq("status", "approved")
    .contains("metadata", { acceptance: { state: ACCEPTANCE_IN_PROGRESS, attempt: previous } })
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** The membership exists: the acceptance is done. Guarded on this attempt. */
export async function completeAcceptance(request, { attempt, now = new Date() }) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({ metadata: withAcceptance(request, { state: ACCEPTANCE_DONE, attempt, completedAt: now.toISOString() }) })
    .eq("id", Number(request.id))
    .eq("status", "approved")
    .contains("metadata", { acceptance: { state: ACCEPTANCE_IN_PROGRESS, attempt } })
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * The membership write failed: hand the request back as pending, with no
 * decision recorded, so the owner's card can Accept again. Only the attempt
 * that holds the claim can release it.
 */
export async function releaseAcceptance(request, { attempt }) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .update({ status: "pending", decided_at: null, decided_by_user_id: null, metadata: withAcceptance(request, null) })
    .eq("id", Number(request.id))
    .eq("status", "approved")
    .contains("metadata", { acceptance: { state: ACCEPTANCE_IN_PROGRESS, attempt } })
    .select(SELECT)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * D12: create the membership AND mark the acceptance done in one transaction,
 * only while the request is still this attempt's acceptance in progress and
 * the caller still owns the Verse. Returns `{ outcome: "accepted", created }`,
 * or `{ outcome: "superseded" | "missing" | "not_owner" }` with nothing
 * changed. A raise (a ban, invalid input) commits nothing and is thrown.
 */
export async function acceptWithinAttempt(request, { attempt, ownerUserId, profiledata }) {
  const { data, error } = await supabase.rpc("accept_verse_join_request_v1", {
    p_request_id: Number(request.id),
    p_attempt: String(attempt),
    p_owner_user_id: Number(ownerUserId),
    p_profiledata: profiledata || {},
  });
  if (error) throw error;
  return data && typeof data === "object" ? data : { outcome: "missing" };
}

/** The requester's acceptance in progress for this Verse, if any. */
export async function findAcceptanceInProgress(verseId, requesterUserId) {
  const { data, error } = await supabase
    .from("verse_join_requests")
    .select(SELECT)
    .eq("verse_id", Number(verseId))
    .eq("requester_user_id", Number(requesterUserId))
    .eq("status", "approved")
    .contains("metadata", { acceptance: { state: ACCEPTANCE_IN_PROGRESS } })
    .order("decided_at", { ascending: false })
    .limit(1);

  if (error) throw error;
  return (data || [])[0] || null;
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
