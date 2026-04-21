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
