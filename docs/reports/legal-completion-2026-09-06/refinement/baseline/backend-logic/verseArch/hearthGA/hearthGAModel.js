// HYBRID CLUB — Phase 4 Hearth GA Model (backend, DB layer)
// Owner: the single reader/writer for verse_hearth_drops and
// verse_hearth_pins. Every read/write is scoped by verse_id; no path queries by
// templateKey/archetype/recipeKey-alone.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const HEARTH_GA_TABLES_ABSENT = "HEARTH_GA_TABLES_ABSENT";

const DROP_COLS =
  "id, verse_id, recipe_instance_id, subaccount_id, kind, body, url, status, created_at, updated_at, edited_at";
const PIN_COLS =
  "id, verse_id, recipe_instance_id, target_type, target_id, label, status, created_by, created_at, unpinned_by, unpinned_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_hearth_") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

// ─── Instance-native identity reads ─────────────────────────────────────────

export async function getVerseRow(verseId) {
  const vid = num(verseId);
  if (vid == null) return null;
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, template_key, is_predefined, owner_user_id, compiled_payload")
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

async function tableAvailable(table) {
  const { error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .limit(1);
  if (error) {
    if (isMissingTableError(error)) return false;
    logger.warn({ err: error, table }, "Hearth GA table availability check failed");
    return false;
  }
  return true;
}

export async function getTableAvailability() {
  const [drops, pins] = await Promise.all([
    tableAvailable("verse_hearth_drops"),
    tableAvailable("verse_hearth_pins"),
  ]);
  return { drops, pins, available: drops && pins };
}

// ─── Soft drops ─────────────────────────────────────────────────────────────

export async function insertDrop(row) {
  const { data, error } = await supabase
    .from("verse_hearth_drops")
    .insert([row])
    .select(DROP_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_hearth_drops table missing — drop not persisted");
      return { ok: false, code: HEARTH_GA_TABLES_ABSENT };
    }
    throw error;
  }
  return { ok: true, drop: data };
}

export async function getDropById({ dropId, verseId }) {
  const vid = num(verseId);
  if (!dropId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_hearth_drops")
    .select(DROP_COLS)
    .eq("id", String(dropId))
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listDropsForVerse({ verseId, status = "visible", limit = 20 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase
    .from("verse_hearth_drops")
    .select(DROP_COLS)
    .eq("verse_id", vid)
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 20, 100));
  if (status) q = q.eq("status", String(status));
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function updateDropRow({ dropId, verseId, patch }) {
  const vid = num(verseId);
  if (!dropId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_hearth_drops")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", String(dropId))
    .eq("verse_id", vid)
    .select(DROP_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function updateOwnedDrop({ dropId, verseId, subaccountId, patch }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!dropId || vid == null || sid == null) return null;
  const { data, error } = await supabase
    .from("verse_hearth_drops")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", String(dropId))
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .eq("status", "visible")
    .select(DROP_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function deleteOwnedDrop({ dropId, verseId, subaccountId }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!dropId || vid == null || sid == null) return { ok: false, removed: false, code: "MISSING_SCOPE" };
  const { data, error } = await supabase
    .from("verse_hearth_drops")
    .delete()
    .eq("id", String(dropId))
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, removed: false, code: HEARTH_GA_TABLES_ABSENT };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) && data.length === 1 };
}

// ─── Pinned Drop ────────────────────────────────────────────────────────────

export async function getPinById({ pinId, verseId }) {
  const vid = num(verseId);
  if (!pinId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_hearth_pins")
    .select(PIN_COLS)
    .eq("id", String(pinId))
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function getActivePin({ verseId, recipeInstanceId = null }) {
  const vid = num(verseId);
  if (vid == null) return null;
  let q = supabase
    .from("verse_hearth_pins")
    .select(PIN_COLS)
    .eq("verse_id", vid)
    .eq("status", "active");
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listPinsForVerse({ verseId, status = null, limit = 50 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase
    .from("verse_hearth_pins")
    .select(PIN_COLS)
    .eq("verse_id", vid)
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 50, 200));
  if (status) q = q.eq("status", String(status));
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function deactivateActivePins({ verseId, recipeInstanceId = null, unpinnedBy = null }) {
  const vid = num(verseId);
  if (vid == null) return { ok: true, removed: [] };
  let q = supabase
    .from("verse_hearth_pins")
    .update({
      status: "removed",
      unpinned_by: unpinnedBy != null ? Number(unpinnedBy) : null,
      unpinned_at: new Date().toISOString(),
    })
    .eq("verse_id", vid)
    .eq("status", "active")
    .select(PIN_COLS);
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: HEARTH_GA_TABLES_ABSENT, removed: [] };
    throw error;
  }
  return { ok: true, removed: data || [] };
}

export async function insertPin(row) {
  const { data, error } = await supabase
    .from("verse_hearth_pins")
    .insert([row])
    .select(PIN_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_hearth_pins table missing — pin not persisted");
      return { ok: false, code: HEARTH_GA_TABLES_ABSENT };
    }
    throw error;
  }
  return { ok: true, pin: data };
}

export async function unpinById({ pinId, verseId, unpinnedBy = null }) {
  const vid = num(verseId);
  if (!pinId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_hearth_pins")
    .update({
      status: "removed",
      unpinned_by: unpinnedBy != null ? Number(unpinnedBy) : null,
      unpinned_at: new Date().toISOString(),
    })
    .eq("id", String(pinId))
    .eq("verse_id", vid)
    .eq("status", "active")
    .select(PIN_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// ─── Existing invite/checklist support ──────────────────────────────────────

export async function countInviteRows({ verseId }) {
  const vid = num(verseId);
  if (vid == null) return { available: false, count: 0 };
  const { count, error } = await supabase
    .from("verse_invites")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", vid)
    .is("revoked_at", null);
  if (error) {
    logger.warn({ err: error, verseId }, "countInviteRows failed");
    return { available: false, count: 0 };
  }
  return { available: true, count: count || 0 };
}
