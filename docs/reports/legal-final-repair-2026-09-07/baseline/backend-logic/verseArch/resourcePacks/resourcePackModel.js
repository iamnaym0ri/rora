// CROSS-VERSE RESOURCE PACKS — XR-R1 Model (backend, DB layer)
// Owner: the single reader/writer for verse_resource_import_runs, plus the small
// verse-scoped reads the placement resolver needs (active cadence + live
// channels). Mirrors verseResourceModel.js: every function takes an injectable
// `db = supabase` (so the contract test runs against a fake chainable client),
// every read/write is verse-scoped, and missing tables degrade gracefully
// (PGRST205 / 42P01 → honest "absent" rather than a 500).

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const IMPORT_RUNS_TABLE_ABSENT = "IMPORT_RUNS_TABLE_ABSENT";

const RUN_COLS =
  "id, target_verse_id, source_type, source_pack_slug, source_pack_version, " +
  "status, imported_by_user_id, summary, error, created_at, completed_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isMissingTableError(err, tableHint = "verse_resource_import_runs") {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes(tableHint) && (msg.includes("does not exist") || msg.includes("schema cache"));
}

// ─── Import run writes ───────────────────────────────────────────────────────

export async function createImportRun(
  { targetVerseId, sourcePackSlug, sourcePackVersion, importedByUserId = null, summary = {} },
  db = supabase
) {
  const row = {
    target_verse_id: num(targetVerseId),
    source_type: "official_resource_pack",
    source_pack_slug: String(sourcePackSlug),
    source_pack_version: String(sourcePackVersion),
    status: "pending",
    imported_by_user_id: importedByUserId != null ? num(importedByUserId) : null,
    summary: summary && typeof summary === "object" ? summary : {},
  };
  const { data, error } = await db.from("verse_resource_import_runs").insert([row]).select(RUN_COLS).single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ targetVerseId }, "verse_resource_import_runs table missing — import run not persisted");
      return { ok: false, code: IMPORT_RUNS_TABLE_ABSENT };
    }
    return { ok: false, code: error.code || "IMPORT_RUN_INSERT_FAILED", error };
  }
  return { ok: true, run: data };
}

export async function updateImportRun({ runId, targetVerseId, patch }, db = supabase) {
  const vid = num(targetVerseId);
  if (!runId || vid == null) return null;
  const { data, error } = await db
    .from("verse_resource_import_runs")
    .update({ ...patch })
    .eq("id", String(runId))
    .eq("target_verse_id", vid)
    .select(RUN_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export function completeImportRun({ runId, targetVerseId, summary = {} }, db = supabase) {
  return updateImportRun(
    { runId, targetVerseId, patch: { status: "completed", summary, completed_at: new Date().toISOString() } },
    db
  );
}

export function failImportRun({ runId, targetVerseId, status = "failed", error = {}, summary = null }, db = supabase) {
  const patch = { status, error: error && typeof error === "object" ? error : { message: String(error) }, completed_at: new Date().toISOString() };
  if (summary && typeof summary === "object") patch.summary = summary;
  return updateImportRun({ runId, targetVerseId, patch }, db);
}

// ─── Import run reads ────────────────────────────────────────────────────────

// Duplicate gate: returns the COMPLETED run for this Verse + pack slug + version,
// or null. Failed/pending/rolled_back runs are intentionally ignored so a failed
// import can be retried (parking2 §14).
export async function getCompletedImportRun(
  { targetVerseId, sourcePackSlug, sourcePackVersion },
  db = supabase
) {
  const vid = num(targetVerseId);
  if (vid == null) return null;
  const { data, error } = await db
    .from("verse_resource_import_runs")
    .select(RUN_COLS)
    .eq("target_verse_id", vid)
    .eq("source_type", "official_resource_pack")
    .eq("source_pack_slug", String(sourcePackSlug))
    .eq("source_pack_version", String(sourcePackVersion))
    .eq("status", "completed")
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// Set of completed (slug → version) pairs for a Verse, used by the pack LIST to
// flag already-imported packs without N round trips.
export async function listCompletedImportRuns({ targetVerseId }, db = supabase) {
  const vid = num(targetVerseId);
  if (vid == null) return [];
  const { data, error } = await db
    .from("verse_resource_import_runs")
    .select("source_pack_slug, source_pack_version, status")
    .eq("target_verse_id", vid)
    .eq("status", "completed");
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

export async function listImportRunsForVerse({ targetVerseId, limit = 50 }, db = supabase) {
  const vid = num(targetVerseId);
  if (vid == null) return [];
  const { data, error } = await db
    .from("verse_resource_import_runs")
    .select(RUN_COLS)
    .eq("target_verse_id", vid)
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 50, 100));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

// ─── Placement-context reads (live, verse-scoped) ────────────────────────────
// Small reads the resolver depends on. Both fail closed (null / []) when their
// tables are absent so an Open Hours / Channel placement just warns instead of
// 500ing — exactly the Resource Core degradation stance.

export async function getActiveCadenceForVerse({ verseId }, db = supabase) {
  const vid = num(verseId);
  if (vid == null) return null;
  const { data, error } = await db
    .from("verse_cadences")
    .select("id, verse_id, status")
    .eq("verse_id", vid)
    .eq("status", "active")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error, "verse_cadence")) return null;
    logger.warn({ err: error, verseId: vid }, "resourcePack active cadence read failed");
    return null;
  }
  return data || null;
}

export async function listChannelsForVerse({ verseId }, db = supabase) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await db
    .from("verse_chat_channels")
    .select("id, verse_id, room_id, slug, name, status, sort_index, created_at")
    .eq("verse_id", vid)
    .eq("status", "active")
    .order("sort_index", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (isMissingTableError(error, "verse_chat_channels")) return [];
    logger.warn({ err: error, verseId: vid }, "resourcePack channels read failed");
    return [];
  }
  return Array.isArray(data) ? data : [];
}
