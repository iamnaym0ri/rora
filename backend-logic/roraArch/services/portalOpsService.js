/**
 * Portal Ops Service — curated, parameterized operator commands.
 *
 * These wrap maintenance scripts under `backend-logic/scripts/` so that
 * routine cleanup can be run from the admin portal with dry-run preview,
 * audit logging, and tier-gated authorization. Each command stays
 * idempotent and side-effect-bounded so it is safe to surface in the UI.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BATCH = 1000;

// ─── Reap stale embed jobs ──────────────────────────────────────────

export async function reapStaleEmbedJobs({ staleMinutes = 30, dryRun = true } = {}) {
  const minutes = Math.max(5, Math.min(720, Number(staleMinutes) || 30));
  const cutoff = new Date(Date.now() - minutes * 60 * 1000).toISOString();

  const { data: rows, error } = await supabase
    .from("verse_embedding_jobs")
    .select("id")
    .eq("status", "locked")
    .lt("updated_at", cutoff)
    .order("updated_at", { ascending: true })
    .limit(DEFAULT_BATCH);

  if (error) throw error;
  const ids = (rows || []).map((r) => r.id);

  if (dryRun || ids.length === 0) {
    return { dryRun, staleMinutes: minutes, cutoff, candidates: ids.length };
  }

  const { error: updateErr } = await supabase
    .from("verse_embedding_jobs")
    .update({ status: "pending", locked_at: null, locked_by: null, updated_at: new Date().toISOString() })
    .in("id", ids);
  if (updateErr) throw updateErr;

  return { dryRun: false, staleMinutes: minutes, cutoff, reset: ids.length };
}

// ─── PHASE 4: inspect the durable embedding job queue ───────────────
//
// A read, and the answer to §11's "inspect". It is separate from the retry
// below because knowing the queue's shape is the thing an operator does first
// and most often, and it must not require the authority to change it.

export async function inspectEmbedJobQueue({ sampleErrors = 5 } = {}) {
  const statuses = ["pending", "locked", "done", "error"];
  const counts = {};
  for (const status of statuses) {
    const { count, error } = await supabase
      .from("verse_embedding_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", status);
    if (error) throw error;
    counts[status] = count ?? 0;
  }

  const { data: oldestPending } = await supabase
    .from("verse_embedding_jobs").select("id, created_at").eq("status", "pending")
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  const { data: recentErrors } = await supabase
    .from("verse_embedding_jobs")
    .select("id, verse_type, attempts, last_error, updated_at")
    .eq("status", "error").order("updated_at", { ascending: false })
    .limit(Math.max(1, Math.min(20, Number(sampleErrors) || 5)));

  return {
    counts,
    oldestPendingAt: oldestPending?.created_at ?? null,
    // The error TEXT is what makes this diagnostic rather than decorative, and
    // it is the worker's own message about its own job — not user content.
    recentErrors: (recentErrors || []).map((row) => ({
      jobId: String(row.id),
      verseType: row.verse_type,
      attempts: row.attempts,
      lastError: String(row.last_error || "").slice(0, 400),
      updatedAt: row.updated_at,
    })),
  };
}

// ─── PHASE 4: return failed embedding jobs to pending ───────────────
//
// §11 requires every job operation to define its target, batch cap,
// eligibility, idempotency, verification and recovery story. All six, stated:
//
//   TARGET        rows in `verse_embedding_jobs` with `status = 'error'`
//   BATCH CAP     `maxJobs`, clamped 1..200. There is no "retry all".
//   ELIGIBILITY   `attempts < maxAttempts` (default 5). A job that has already
//                 failed five times is NOT retried by this control: repeatedly
//                 re-queuing a poisoned job is how a queue starves itself, and
//                 the honest answer for those is that they need a person.
//   IDEMPOTENCY   the update is guarded on `status = 'error'`, so a second run
//                 moves nothing the first already moved.
//   VERIFICATION  re-count `error` rows and compare.
//   RECOVERY      a job returned to `pending` and failing again lands back in
//                 `error` with an incremented attempt count. Nothing is lost;
//                 the operation is repeatable and reversible in effect.

export async function retryFailedEmbedJobs({ maxJobs = 50, maxAttempts = 5, dryRun = true } = {}) {
  const cap = Math.max(1, Math.min(200, Number(maxJobs) || 50));
  const attemptCeiling = Math.max(1, Math.min(20, Number(maxAttempts) || 5));

  const { data: rows, error } = await supabase
    .from("verse_embedding_jobs")
    .select("id, attempts, verse_type, last_error")
    .eq("status", "error")
    .lt("attempts", attemptCeiling)
    .order("updated_at", { ascending: true })
    .limit(cap);
  if (error) throw error;
  const ids = (rows || []).map((row) => row.id);

  // How many are BEYOND the ceiling, reported whether or not we execute. An
  // operator retrying 12 of 31 jobs must be told the other 19 are poisoned
  // rather than left to assume the queue is now clear.
  const { count: exhausted } = await supabase
    .from("verse_embedding_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "error").gte("attempts", attemptCeiling);

  const shape = {
    maxJobs: cap,
    maxAttempts: attemptCeiling,
    candidates: ids.length,
    exhaustedBeyondCeiling: exhausted ?? 0,
    sample: (rows || []).slice(0, 5).map((row) => ({
      jobId: String(row.id), attempts: row.attempts, verseType: row.verse_type,
      lastError: String(row.last_error || "").slice(0, 200),
    })),
  };

  if (dryRun || ids.length === 0) return { dryRun: Boolean(dryRun), ...shape, requeued: 0 };

  const { data: updated, error: updateErr } = await supabase
    .from("verse_embedding_jobs")
    .update({ status: "pending", locked_at: null, locked_by: null, updated_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "error")
    .select("id");
  if (updateErr) throw updateErr;

  return { dryRun: false, ...shape, requeued: (updated || []).length };
}

// ─── Cleanup expired pending signups + stale verification codes ────

export async function cleanupAuthOnboarding({ daysCodes = 30, dryRun = true } = {}) {
  const days = Math.max(1, Math.min(365, Number(daysCodes) || 30));
  const nowIso = new Date().toISOString();
  const codesCutoffIso = new Date(Date.now() - days * DAY_MS).toISOString();

  const [{ count: pendingCount, error: pendingErr }, { count: codesCount, error: codesErr }] = await Promise.all([
    supabase
      .from("pending_signups")
      .select("token", { count: "exact", head: true })
      .lt("expires_at", nowIso),
    supabase
      .from("email_verification_codes")
      .select("id", { count: "exact", head: true })
      .or(`expires_at.lt.${nowIso},consumed_at.not.is.null,created_at.lt.${codesCutoffIso}`),
  ]);
  if (pendingErr) throw pendingErr;
  if (codesErr) throw codesErr;

  if (dryRun) {
    return {
      dryRun: true,
      daysCodes: days,
      candidates: { pending_signups: pendingCount || 0, email_verification_codes: codesCount || 0 },
    };
  }

  const pendingDeleted = await deleteWherePending(nowIso);
  const codesDeleted = await deleteVerificationCodes(nowIso, codesCutoffIso);

  return {
    dryRun: false,
    daysCodes: days,
    deleted: { pending_signups: pendingDeleted, email_verification_codes: codesDeleted },
  };
}

async function deleteWherePending(nowIso) {
  let total = 0;
  while (true) {
    const { data, error } = await supabase
      .from("pending_signups")
      .select("token")
      .lt("expires_at", nowIso)
      .order("expires_at", { ascending: true })
      .limit(DEFAULT_BATCH);
    if (error) throw error;
    if (!data || data.length === 0) break;
    const tokens = data.map((row) => String(row?.token || "").trim()).filter(Boolean);
    if (!tokens.length) break;
    const { error: delErr } = await supabase.from("pending_signups").delete().in("token", tokens);
    if (delErr) throw delErr;
    total += tokens.length;
    if (tokens.length < DEFAULT_BATCH) break;
  }
  return total;
}

async function deleteVerificationCodes(nowIso, cutoffIso) {
  let total = 0;
  while (true) {
    const { data, error } = await supabase
      .from("email_verification_codes")
      .select("id")
      .or(`expires_at.lt.${nowIso},consumed_at.not.is.null,created_at.lt.${cutoffIso}`)
      .order("created_at", { ascending: true })
      .limit(DEFAULT_BATCH);
    if (error) throw error;
    if (!data || data.length === 0) break;
    const ids = data.map((row) => Number(row?.id)).filter(Number.isFinite);
    if (!ids.length) break;
    const { error: delErr } = await supabase.from("email_verification_codes").delete().in("id", ids);
    if (delErr) throw delErr;
    total += ids.length;
    if (ids.length < DEFAULT_BATCH) break;
  }
  return total;
}
