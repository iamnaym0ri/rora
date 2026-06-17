// HYBRID CLUB — Phase 5 Open Hours Cadence Model (backend, DB layer)
// Owner: the single reader/writer of verse_cadences / verse_cadence_runs, plus
//   the cadence-SCOPED reads/writes over verse_prompts (ritual prompts only —
//   cadence_id IS NOT NULL, so Hearth's always-on prompts are NEVER touched).
//
// Every read requires verseId; every write requires verseId. No path queries by
// templateKey / archetype / recipeKey-alone, and aesthetic_club is never used
// as identity (instance scope = verse_id).
//
// Graceful degradation: when the Cadence tables are absent (the migration
// 2026-06-16_open_hours_cadence.sql has not been applied yet), reads return
// empty and writes return a sentinel — never a 500. This mirrors
// promptEngineModel.js, so the Phase 5 code is safe to ship before the SQL is
// applied.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const CADENCE_TABLES_ABSENT = "CADENCE_TABLES_ABSENT";

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_cadence") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

const CADENCE_COLS =
  "id, verse_id, recipe_instance_id, name, status, timezone, recurrence_kind, " +
  "recurrence_rule, days_of_week, open_time, duration_minutes, prompt_template_text, " +
  "response_shape, response_options, starts_at, ends_at, next_run_at, last_run_at, " +
  "paused_at, skipped_until, created_by, created_at, updated_at";
const RUN_COLS =
  "id, cadence_id, verse_id, scheduled_for, prompt_id, status, created_at, completed_at, error";
const PROMPT_COLS =
  "id, verse_id, recipe_instance_id, text, response_shape, response_options, " +
  "status, opens_at, closes_at, cadence_id, created_by, created_at, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// ─── Instance-native identity reads (shared shapes with the Prompt Engine) ────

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

// ─── verse_cadences ──────────────────────────────────────────────────────────

export async function insertCadence(row) {
  const { data, error } = await supabase.from("verse_cadences").insert([row]).select(CADENCE_COLS).single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_cadences table missing — cadence not persisted");
      return { ok: false, code: CADENCE_TABLES_ABSENT };
    }
    throw error;
  }
  return { ok: true, cadence: data };
}

export async function getCadenceById({ cadenceId, verseId }) {
  const vid = num(verseId);
  if (!cadenceId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_cadences").select(CADENCE_COLS)
    .eq("id", cadenceId).eq("verse_id", vid).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listCadencesForVerse({ verseId, recipeInstanceId = null, status = null }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase.from("verse_cadences").select(CADENCE_COLS).eq("verse_id", vid);
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  if (status) q = q.eq("status", status);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function getActiveCadenceForVerse({ verseId, recipeInstanceId = null }) {
  const vid = num(verseId);
  if (vid == null) return null;
  let q = supabase.from("verse_cadences").select(CADENCE_COLS).eq("verse_id", vid).eq("status", "active");
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q.order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function updateCadenceRow({ cadenceId, verseId, patch }) {
  const vid = num(verseId);
  if (!cadenceId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_cadences")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", cadenceId).eq("verse_id", vid)
    .select(CADENCE_COLS).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

/**
 * Due active cadences across all verses (the scheduler's hot path) — status
 * active, next_run_at <= now. Optionally scoped by verseId for a single-verse
 * run. Returns [] when the table is absent.
 */
export async function listDueCadences({ now = new Date().toISOString(), limit = 100, verseId = null }) {
  let q = supabase.from("verse_cadences").select(CADENCE_COLS)
    .eq("status", "active").not("next_run_at", "is", null).lte("next_run_at", now);
  if (verseId != null) q = q.eq("verse_id", num(verseId));
  const { data, error } = await q.order("next_run_at", { ascending: true }).limit(Math.min(Number(limit) || 100, 500));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// ─── verse_cadence_runs (idempotency backstop) ───────────────────────────────

/**
 * Claim a (cadence, scheduledFor) tick. Inserts a run-log row; the UNIQUE
 * constraint makes a duplicate claim fail closed. Returns:
 *   { ok:true, run }                       — claimed (first time)
 *   { ok:false, code:'ALREADY_RAN', run }  — already claimed (idempotent no-op)
 *   { ok:false, code:CADENCE_TABLES_ABSENT }
 */
export async function claimCadenceRun({ cadenceId, verseId, scheduledFor }) {
  const vid = num(verseId);
  if (!cadenceId || vid == null || !scheduledFor) return { ok: false, code: "MISSING_SCOPE" };
  const iso = new Date(scheduledFor).toISOString();
  const { data, error } = await supabase
    .from("verse_cadence_runs")
    .insert([{ cadence_id: cadenceId, verse_id: vid, scheduled_for: iso, status: "spawned" }])
    .select(RUN_COLS).single();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: CADENCE_TABLES_ABSENT };
    // 23505 = unique_violation → this tick already ran.
    if (String(error.code) === "23505") {
      const existing = await getRunFor({ cadenceId, scheduledFor: iso });
      return { ok: false, code: "ALREADY_RAN", run: existing };
    }
    throw error;
  }
  return { ok: true, run: data };
}

export async function getRunFor({ cadenceId, scheduledFor }) {
  if (!cadenceId || !scheduledFor) return null;
  const { data, error } = await supabase
    .from("verse_cadence_runs").select(RUN_COLS)
    .eq("cadence_id", cadenceId).eq("scheduled_for", new Date(scheduledFor).toISOString()).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function completeCadenceRun({ runId, promptId = null, status = "spawned", error: errMsg = null }) {
  if (!runId) return null;
  const { data, error } = await supabase
    .from("verse_cadence_runs")
    .update({ prompt_id: promptId, status, error: errMsg, completed_at: new Date().toISOString() })
    .eq("id", runId).select(RUN_COLS).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listRunsForVerse({ verseId, limit = 50 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await supabase
    .from("verse_cadence_runs").select(RUN_COLS).eq("verse_id", vid)
    .order("scheduled_for", { ascending: false }).limit(Math.min(Number(limit) || 50, 200));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// ─── Ritual prompts (cadence-linked verse_prompts ONLY) ──────────────────────
//
// These NEVER touch Hearth prompts: every query filters cadence_id IS NOT NULL.

export async function insertRitualPrompt(row) {
  const { data, error } = await supabase.from("verse_prompts").insert([row]).select(PROMPT_COLS).single();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data;
}

export async function getLiveRitualPrompt({ verseId, recipeInstanceId = null }) {
  const vid = num(verseId);
  if (vid == null) return null;
  let q = supabase.from("verse_prompts").select(PROMPT_COLS)
    .eq("verse_id", vid).eq("status", "live").not("cadence_id", "is", null);
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q.order("opens_at", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listLiveRitualPrompts({ verseId, cadenceId = null }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase.from("verse_prompts").select(PROMPT_COLS)
    .eq("verse_id", vid).eq("status", "live").not("cadence_id", "is", null);
  if (cadenceId) q = q.eq("cadence_id", cadenceId);
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function listRitualPromptsForVerse({ verseId, limit = 200 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await supabase.from("verse_prompts").select(PROMPT_COLS)
    .eq("verse_id", vid).not("cadence_id", "is", null)
    .order("opens_at", { ascending: false }).limit(Math.min(Number(limit) || 200, 500));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

/**
 * Live ritual prompts whose close window has passed (closes_at <= now). Cadence
 * prompts ONLY — Hearth's always-on prompts (cadence_id NULL) are excluded.
 */
export async function listDueToCloseRituals({ now = new Date().toISOString(), limit = 200, verseId = null }) {
  let q = supabase.from("verse_prompts").select(PROMPT_COLS)
    .eq("status", "live").not("cadence_id", "is", null)
    .not("closes_at", "is", null).lte("closes_at", now);
  if (verseId != null) q = q.eq("verse_id", num(verseId));
  const { data, error } = await q.order("closes_at", { ascending: true }).limit(Math.min(Number(limit) || 200, 1000));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function updateRitualPromptRow({ promptId, verseId, patch }) {
  const vid = num(verseId);
  if (!promptId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_prompts")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", promptId).eq("verse_id", vid).not("cadence_id", "is", null)
    .select(PROMPT_COLS).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function countResponsesForPrompts({ verseId, promptIds = [] }) {
  const vid = num(verseId);
  if (vid == null || promptIds.length === 0) return {};
  const { data, error } = await supabase
    .from("verse_prompt_responses").select("id, prompt_id, subaccount_id")
    .eq("verse_id", vid).in("prompt_id", promptIds).eq("status", "visible");
  if (error) {
    if (isMissingTableError(error)) return {};
    throw error;
  }
  const counts = {};
  for (const r of data || []) {
    const key = String(r.prompt_id);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export async function listResponsesForRitualPrompts({ verseId, promptIds = [] }) {
  const vid = num(verseId);
  if (vid == null || promptIds.length === 0) return [];
  const { data, error } = await supabase
    .from("verse_prompt_responses").select("id, prompt_id, verse_id, subaccount_id, status, created_at")
    .eq("verse_id", vid).in("prompt_id", promptIds).eq("status", "visible");
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// ─── Table availability (for honest support state) ───────────────────────────

export async function getTableAvailability() {
  const probe = async (table) => {
    const { error } = await supabase.from(table).select("id", { head: true, count: "exact" }).limit(1);
    return !(error && isMissingTableError(error));
  };
  const [cadences, runs] = await Promise.all([probe("verse_cadences"), probe("verse_cadence_runs")]);
  return { cadences, runs };
}
