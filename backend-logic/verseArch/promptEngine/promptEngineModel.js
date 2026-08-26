// HYBRID CLUB — Phase 2 Prompt Engine Model (backend, DB layer)
// Owner: the single reader/writer of verse_prompts / verse_prompt_responses /
//   verse_prompt_response_reactions, plus the instance-native membership and
//   verse-row reads the service needs.
//
// Every read requires verseId; every write requires verseId. No path queries by
// templateKey / archetype / recipeKey-alone, and aesthetic_club is never used as
// identity (instance scope = verse_id).
//
// Graceful degradation: when the Prompt-Engine tables are absent (the migration
// docs/scripts/sql/2026-06-15_verse_prompt_engine.sql has not been applied yet),
// reads return empty and writes return null — never a 500. This mirrors
// recipeInstanceService.js, so the Phase 2 code is safe to ship before the
// operator applies the SQL.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_prompt") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

export const PROMPT_TABLES_ABSENT = "PROMPT_TABLES_ABSENT";

const PROMPT_COLS =
  "id, verse_id, recipe_instance_id, text, response_shape, response_options, " +
  "status, opens_at, closes_at, cadence_id, created_by, created_at, updated_at";
const RESPONSE_COLS =
  "id, prompt_id, verse_id, subaccount_id, value, status, created_at, edited_at, updated_at";
const REACTION_COLS =
  "id, response_id, prompt_id, verse_id, subaccount_id, reaction, created_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// ─── Instance-native identity reads ──────────────────────────────────────────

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

/**
 * Resolve the viewer's ACTIVE membership in this verse (instance-native).
 * Returns `{ id, role, subaccount_id, status }` or null (non-member / inactive).
 */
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

// ─── Prompts ─────────────────────────────────────────────────────────────────

export async function insertPrompt(row) {
  const { data, error } = await supabase
    .from("verse_prompts")
    .insert([row])
    .select(PROMPT_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_prompts table missing — prompt not persisted");
      return null;
    }
    throw error;
  }
  return data;
}

export async function getPromptById({ promptId, verseId }) {
  const vid = num(verseId);
  if (!promptId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_prompts")
    .select(PROMPT_COLS)
    .eq("id", promptId)
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function getLivePromptForVerse({ verseId, recipeInstanceId = null }) {
  const vid = num(verseId);
  if (vid == null) return null;
  let q = supabase
    .from("verse_prompts")
    .select(PROMPT_COLS)
    .eq("verse_id", vid)
    .eq("status", "live");
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function listPromptsForVerse({ verseId, status = null, limit = 50 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase.from("verse_prompts").select(PROMPT_COLS).eq("verse_id", vid);
  if (status) q = q.eq("status", status);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(Math.min(Number(limit) || 50, 200));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function updatePromptRow({ promptId, verseId, patch }) {
  const vid = num(verseId);
  if (!promptId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_prompts")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", promptId)
    .eq("verse_id", vid)
    .select(PROMPT_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// ─── Responses ───────────────────────────────────────────────────────────────

export async function getViewerResponse({ promptId, verseId, subaccountId }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!promptId || vid == null || sid == null) return null;
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .select(RESPONSE_COLS)
    .eq("prompt_id", promptId)
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

/**
 * Upsert a response (one per member per prompt). Insert on first response,
 * update (set edited_at) on a repeat — created_at is preserved on edit. The
 * unique(prompt_id, subaccount_id) constraint is the race backstop.
 */
export async function upsertResponse({ promptId, verseId, subaccountId, value }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!promptId || vid == null || sid == null) {
    return { ok: false, code: "MISSING_SCOPE" };
  }
  const existing = await getViewerResponse({ promptId, verseId: vid, subaccountId: sid });
  const nowIso = new Date().toISOString();
  if (existing) {
    const { data, error } = await supabase
      .from("verse_prompt_responses")
      .update({ value, status: "visible", edited_at: nowIso, updated_at: nowIso })
      .eq("id", existing.id)
      .eq("verse_id", vid)
      .eq("subaccount_id", sid)
      .select(RESPONSE_COLS)
      .maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return { ok: false, code: PROMPT_TABLES_ABSENT };
      throw error;
    }
    return { ok: true, response: data, edited: true };
  }
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .insert([{ prompt_id: promptId, verse_id: vid, subaccount_id: sid, value, status: "visible" }])
    .select(RESPONSE_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: PROMPT_TABLES_ABSENT };
    throw error;
  }
  return { ok: true, response: data, edited: false };
}

export async function getResponseById({ responseId, verseId }) {
  const vid = num(verseId);
  if (!responseId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .select(RESPONSE_COLS)
    .eq("id", responseId)
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function deleteOwnedResponse({ responseId, promptId, verseId, subaccountId }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!responseId || !promptId || vid == null || sid == null) {
    return { ok: false, code: "MISSING_SCOPE", removed: false };
  }

  const { error: reactionError } = await supabase
    .from("verse_prompt_response_reactions")
    .delete()
    .eq("response_id", String(responseId))
    .eq("prompt_id", String(promptId))
    .eq("verse_id", vid);
  if (reactionError && !isMissingTableError(reactionError)) throw reactionError;

  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .delete()
    .eq("id", String(responseId))
    .eq("prompt_id", String(promptId))
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: PROMPT_TABLES_ABSENT, removed: false };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) && data.length === 1 };
}

export async function listResponses({ promptId, verseId, limit = 100 }) {
  const vid = num(verseId);
  if (!promptId || vid == null) return [];
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .select(RESPONSE_COLS)
    .eq("prompt_id", promptId)
    .eq("verse_id", vid)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 100, 500));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function listResponsesForVerse({ verseId, limit = 1000 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .select("id, prompt_id, verse_id, subaccount_id, created_at")
    .eq("verse_id", vid)
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 1000, 5000));
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// ─── Reactions (narrow, instance-native adapter) ─────────────────────────────

/**
 * Toggle a member's reaction on a response. Returns `{ reacted, count }`. Scoped
 * by verseId/promptId/responseId/subaccountId — never templateKey.
 */
export async function toggleResponseReaction({ responseId, promptId, verseId, subaccountId, reaction = "like" }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (!responseId || vid == null || sid == null) return { ok: false, code: "MISSING_SCOPE" };
  const { data: existing, error: readErr } = await supabase
    .from("verse_prompt_response_reactions")
    .select("id")
    .eq("response_id", responseId)
    .eq("subaccount_id", sid)
    .eq("reaction", reaction)
    .maybeSingle();
  if (readErr) {
    if (isMissingTableError(readErr)) return { ok: false, code: PROMPT_TABLES_ABSENT };
    throw readErr;
  }
  let reacted;
  if (existing) {
    const { error } = await supabase.from("verse_prompt_response_reactions").delete().eq("id", existing.id);
    if (error) throw error;
    reacted = false;
  } else {
    const { error } = await supabase
      .from("verse_prompt_response_reactions")
      .insert([{ response_id: responseId, prompt_id: promptId, verse_id: vid, subaccount_id: sid, reaction }]);
    if (error) {
      if (isMissingTableError(error)) return { ok: false, code: PROMPT_TABLES_ABSENT };
      throw error;
    }
    reacted = true;
  }
  const count = await countResponseReactions(responseId);
  return { ok: true, reacted, count };
}

export async function countResponseReactions(responseId) {
  if (!responseId) return 0;
  const { count, error } = await supabase
    .from("verse_prompt_response_reactions")
    .select("id", { count: "exact", head: true })
    .eq("response_id", responseId);
  if (error) return 0;
  return count || 0;
}

export async function listReactionsForResponses({ verseId, responseIds = [] }) {
  const vid = num(verseId);
  if (vid == null || responseIds.length === 0) return [];
  const { data, error } = await supabase
    .from("verse_prompt_response_reactions")
    .select(REACTION_COLS)
    .eq("verse_id", vid)
    .in("response_id", responseIds);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}
