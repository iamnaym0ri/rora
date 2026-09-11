// HYBRID CLUB — Phase 3 Ambient Room State Model (backend, DB layer)
// Owner: the single reader/writer of verse_ambient_state.
//
// Every read requires verseId; every write requires verseId. No path queries by
// templateKey / archetype / recipeKey-alone, and aesthetic_club is never used as
// identity (instance scope = verse_id). Latest-wins: set = upsert on the
// (verse_id, kind) primary key.
//
// Graceful degradation: when verse_ambient_state is absent (the migration
// backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql has not been
// applied yet), reads return null and writes return null — never a 500. This
// mirrors promptEngineModel.js, so the Phase 3 code is safe to ship before the
// operator applies the SQL.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_ambient_state") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

export const AMBIENT_TABLE_ABSENT = "AMBIENT_TABLE_ABSENT";

const AMBIENT_COLS =
  "verse_id, kind, label, warmth, accent, recipe_instance_id, set_by, set_at, created_at, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function getAmbientState({ verseId, kind = "mood" }) {
  const vid = num(verseId);
  if (vid == null) return null;
  const { data, error } = await supabase
    .from("verse_ambient_state")
    .select(AMBIENT_COLS)
    .eq("verse_id", vid)
    .eq("kind", String(kind))
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function getAmbientForVerse({ verseId }) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await supabase
    .from("verse_ambient_state")
    .select(AMBIENT_COLS)
    .eq("verse_id", vid);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

/**
 * Latest-wins upsert on (verse_id, kind). Insert on first set; update on a
 * repeat (bumps set_at/updated_at and set_by). Returns
 * `{ ok, ambient, created }` or `{ ok:false, code }`.
 */
export async function upsertAmbientState({ verseId, kind, label, warmth = null, accent = null, recipeInstanceId = null, setBy = null }) {
  const vid = num(verseId);
  if (vid == null) return { ok: false, code: "MISSING_SCOPE" };
  const existing = await getAmbientState({ verseId: vid, kind });
  const nowIso = new Date().toISOString();
  const base = {
    label,
    warmth: warmth == null ? null : Number(warmth),
    accent: accent || null,
    recipe_instance_id: recipeInstanceId || null,
    set_by: setBy == null ? null : Number(setBy),
    set_at: nowIso,
    updated_at: nowIso,
  };
  if (existing) {
    const { data, error } = await supabase
      .from("verse_ambient_state")
      .update(base)
      .eq("verse_id", vid)
      .eq("kind", String(kind))
      .select(AMBIENT_COLS)
      .maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return { ok: false, code: AMBIENT_TABLE_ABSENT };
      throw error;
    }
    return { ok: true, ambient: data, created: false };
  }
  const { data, error } = await supabase
    .from("verse_ambient_state")
    .insert([{ verse_id: vid, kind: String(kind), ...base, created_at: nowIso }])
    .select(AMBIENT_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: AMBIENT_TABLE_ABSENT };
    throw error;
  }
  return { ok: true, ambient: data, created: true };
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

// moodChangeCount: a real count of mood-set audit events for this verse (the
// latest-wins table keeps no history, so the count comes from the owner-audit
// sink the service already writes to). Degrades to 0 when unavailable.
export async function countMoodChangeEvents({ verseId }) {
  const vid = num(verseId);
  if (vid == null) return 0;
  try {
    const { count, error } = await supabase
      .from("verse_owner_audit_events")
      .select("id", { count: "exact", head: true })
      .eq("verse_id", vid)
      .in("action_type", ["ambient.ambient_mood_set", "ambient.ambient_mood_updated"]);
    if (error) return 0;
    return count || 0;
  } catch {
    return 0;
  }
}
