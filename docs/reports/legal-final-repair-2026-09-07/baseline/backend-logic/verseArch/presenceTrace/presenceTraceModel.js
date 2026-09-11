// HYBRID CLUB — Phase 3 Presence Trace Model (backend, DB layer)
// Owner: the single reader/writer of verse_presence_traces.
//
// Every read requires verseId; every write requires verseId. No path queries by
// templateKey / archetype / recipeKey-alone, and aesthetic_club is never used as
// identity (instance scope = verse_id). Read paths enforce expiry + visibility
// (expires_at > now AND status='visible') so a not-yet-pruned expired trace
// never appears in the recent stream.
//
// Graceful degradation: when verse_presence_traces is absent (the migration
// 2026-06-15_verse_ambient_trace.sql has not been applied), reads return [] and
// writes return null — never a 500. Mirrors promptEngineModel.js.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_presence_traces") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

export const TRACE_TABLE_ABSENT = "TRACE_TABLE_ABSENT";

const TRACE_COLS =
  "id, verse_id, subaccount_id, recipe_instance_id, kind, note, surface_ref, " +
  "status, featured_at, featured_by, created_at, edited_at, expires_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function insertTrace(row) {
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .insert([row])
    .select(TRACE_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_presence_traces table missing — trace not persisted");
      return { ok: false, code: TRACE_TABLE_ABSENT };
    }
    throw error;
  }
  return { ok: true, trace: data };
}

export async function getTraceById({ traceId, verseId }) {
  const vid = num(verseId);
  if (!traceId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .select(TRACE_COLS)
    .eq("id", traceId)
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

/**
 * Recent LIVE traces for a verse: visible + not expired, newest first. The
 * expires_at filter is the read-time recency enforcement (so expiry holds even
 * before a prune runs). Scoped by verse_id.
 */
export async function listRecentTraces({ verseId, limit = 50, nowIso = new Date().toISOString() }) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .select(TRACE_COLS)
    .eq("verse_id", vid)
    .eq("status", "visible")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 50, 200));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function getLatestTraceByMember({ verseId, subaccountId, nowIso = new Date().toISOString() }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (vid == null || sid == null) return null;
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .select(TRACE_COLS)
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .eq("status", "visible")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function updateTraceRow({ traceId, verseId, patch }) {
  const vid = num(verseId);
  if (!traceId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .update(patch)
    .eq("id", traceId)
    .eq("verse_id", vid)
    .select(TRACE_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function updateOwnedTrace({ traceId, verseId, subaccountId, patch }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!traceId || vid == null || sid == null) return null;
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .update(patch)
    .eq("id", String(traceId))
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .eq("status", "visible")
    .select(TRACE_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function deleteOwnedTrace({ traceId, verseId, subaccountId }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!traceId || vid == null || sid == null) return { ok: false, removed: false, code: "MISSING_SCOPE" };
  const { data, error } = await supabase
    .from("verse_presence_traces")
    .delete()
    .eq("id", String(traceId))
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, removed: false, code: TRACE_TABLE_ABSENT };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) && data.length === 1 };
}

/**
 * Non-destructive prune: flip expired visible traces to status='expired'.
 * Returns the number of rows pruned. Scoped by verse when verseId is supplied;
 * a global prune (verseId null) is allowed for an operator job.
 */
export async function pruneExpiredTraces({ verseId = null, nowIso = new Date().toISOString() }) {
  let q = supabase
    .from("verse_presence_traces")
    .update({ status: "expired" })
    .eq("status", "visible")
    .lt("expires_at", nowIso)
    .select("id");
  if (verseId != null) q = q.eq("verse_id", num(verseId));
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: TRACE_TABLE_ABSENT, pruned: 0 };
    throw error;
  }
  return { ok: true, pruned: Array.isArray(data) ? data.length : 0 };
}

// ─── Instance-native identity reads (shared shape with the Prompt Engine) ────

export async function getVerseRow(verseId) {
  const vid = num(verseId);
  if (vid == null) return null;
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, template_key, is_predefined, compiled_payload")
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getActiveMembership({ verseId, userId }) {
  const vid = num(verseId);
  const uid = num(userId);
  if (vid == null || uid == null) return null;
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("id, verse_id, user_id, role, subaccount_id, status")
    .eq("verse_id", vid)
    .eq("user_id", uid)
    .eq("status", "active")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getActiveMemberCount(verseId) {
  const vid = num(verseId);
  if (vid == null) return 0;
  const { count, error } = await supabase
    .from("verse_memberships")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", vid)
    .eq("status", "active");
  if (error) return 0;
  return count || 0;
}
