// =====================================================================
// Outreach drafts — persistence (Track A / A2a)
// =====================================================================
//
// The only module that reads or writes `public.verse_outreach_drafts`.
//
// EVERY STATUS TRANSITION IS CONDITIONAL. `transitionDraft` updates
// `where id = … and status = 'active'` and returns the row it moved, or null
// when it moved nothing — which is how a caller learns it lost a race. A2b's
// claim will use the same helper with `toStatus: 'claimed'`, so claim, expiry
// and discard can race and exactly one of them wins.
//
// No function here hard-deletes a row. `created_at` and `expires_at` are never
// written by this module: the migration's defaults set both from one
// transaction clock and a check constraint refuses any other pair.

import { supabase } from "../../shared/db.js";
import { DRAFT_STATUS, REDACTED_COMMUNITY_NAME } from "./outreachDraftContract.js";

const TABLE = "verse_outreach_drafts";

// Columns the application reads. The sealed token is read only by the operator
// panel path, never by the preview route.
const DRAFT_COLUMNS = [
  "id", "verse_id", "verse_slug", "created_by_user_id", "community_public_name",
  "recipe_key", "preview_token_hash", "preview_token_tail", "status",
  "created_at", "expires_at", "ended_at", "ended_reason",
].join(", ");
const DRAFT_COLUMNS_WITH_SEAL = `${DRAFT_COLUMNS}, preview_token_sealed`;

/** Cheap reachability probe, run before any paid generation. */
export async function probeDraftTable() {
  const { error } = await supabase.from(TABLE).select("id").limit(1);
  if (error) throw error;
  return true;
}

export async function insertReservation(row) {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      verse_slug: row.verse_slug,
      created_by_user_id: row.created_by_user_id,
      community_public_name: row.community_public_name,
      recipe_key: row.recipe_key,
      preview_token_hash: row.preview_token_hash,
      preview_token_tail: row.preview_token_tail,
      preview_token_sealed: row.preview_token_sealed,
      status: DRAFT_STATUS.ACTIVE,
    })
    .select(DRAFT_COLUMNS)
    .single();
  if (error) throw error;
  return data;
}

/**
 * Bind the created Verse to its reservation. Conditional on the row still
 * being an unbound, active reservation, so a retry after a lost response is a
 * no-op rather than a second bind.
 */
export async function bindVerse({ draftId, verseId }) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ verse_id: verseId })
    .eq("id", draftId)
    .eq("status", DRAFT_STATUS.ACTIVE)
    .is("verse_id", null)
    .select(DRAFT_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * The one transition writer. Moves an ACTIVE draft to a terminal status and
 * returns the moved row, or null if the draft was not active (already
 * terminal, or another writer won the race).
 */
export async function transitionDraft({ draftId, toStatus, reason, endedAt }) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ status: toStatus, ended_at: endedAt, ended_reason: reason })
    .eq("id", draftId)
    .eq("status", DRAFT_STATUS.ACTIVE)
    .select(DRAFT_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchDraftByTokenHash(tokenHash) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS)
    .eq("preview_token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchDraftById(draftId, { withSeal = false } = {}) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(withSeal ? DRAFT_COLUMNS_WITH_SEAL : DRAFT_COLUMNS)
    .eq("id", draftId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listDraftsByCreator(userId, { limit = 200 } = {}) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS_WITH_SEAL)
    .eq("created_by_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/** Active drafts whose expiry has passed. */
export async function listOverdueActive({ nowIso, limit = 200 }) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS)
    .eq("status", DRAFT_STATUS.ACTIVE)
    .lte("expires_at", nowIso)
    .order("expires_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/** Reservations whose request never bound a Verse, older than `beforeIso`. */
export async function listStaleUnbound({ beforeIso, limit = 200 }) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS)
    .eq("status", DRAFT_STATUS.ACTIVE)
    .is("verse_id", null)
    .lt("created_at", beforeIso)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/**
 * Ended drafts whose community name is past its retention window and has not
 * been replaced yet (Track A / A2c, R3).
 */
export async function listRedactableNames({ beforeIso, limit = 500 }) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS)
    .neq("status", DRAFT_STATUS.ACTIVE)
    .lt("ended_at", beforeIso)
    .neq("community_public_name", REDACTED_COMMUNITY_NAME)
    .order("ended_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/**
 * Replaces one community name with the marker. Conditional, like every other
 * write here: an active draft is never touched, and a row already redacted
 * updates nothing, so running the job twice changes nothing the first did not.
 */
export async function redactCommunityName({ draftId }) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ community_public_name: REDACTED_COMMUNITY_NAME })
    .eq("id", draftId)
    .neq("status", DRAFT_STATUS.ACTIVE)
    .neq("community_public_name", REDACTED_COMMUNITY_NAME)
    .select(DRAFT_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Recently ended drafts — the expiry job re-checks that each one's Verse
 * really was closed (a closure can fail after the status transition
 * succeeded, and the job must finish it). Unbound rows are included: their
 * Verse, if any, is found through the reserved slug.
 */
export async function listRecentlyEnded({ sinceIso, limit = 500 }) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(DRAFT_COLUMNS)
    .in("status", [DRAFT_STATUS.EXPIRED, DRAFT_STATUS.DISCARDED])
    .gte("ended_at", sinceIso)
    .order("ended_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/**
 * Everything the exclusion guard hides: every draft that is not claimed —
 * active, expired and discarded alike — by Verse id AND by reserved slug, so
 * an unbound reservation's Verse is hidden too.
 */
export async function listExcludedDraftCoordinates({ complete = false } = {}) {
  const rows = [];
  for (let offset = 0; ; offset += 250) {
    let query = supabase.from(TABLE).select("verse_id, verse_slug").neq("status", DRAFT_STATUS.CLAIMED);
    if (complete) query = query.order("id", { ascending: true }).range(offset, offset + 249);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data || []));
    if (!complete || (data || []).length < 250) return rows;
  }
}

/** Direct, uncached membership check for one Verse (write-time guards). */
export async function findUnclaimedDraftForVerse({ verseId = null, verseSlug = null }) {
  // The slug is interpolated into a PostgREST filter below, so only the Verse
  // slug alphabet is accepted; anything else is simply not a draft slug.
  if (verseSlug != null && !/^[a-z0-9-]{1,64}$/.test(String(verseSlug))) verseSlug = null;
  if (!(Number(verseId) > 0) && !verseSlug) return null;
  let query = supabase
    .from(TABLE)
    .select("id, verse_id, verse_slug, status")
    .neq("status", DRAFT_STATUS.CLAIMED)
    .limit(1);
  query = Number(verseId) > 0 && verseSlug
    ? query.or(`verse_id.eq.${Number(verseId)},verse_slug.eq.${verseSlug}`)
    : Number(verseId) > 0
      ? query.eq("verse_id", Number(verseId))
      : query.eq("verse_slug", verseSlug);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}

export const outreachDraftModel = Object.freeze({
  probeDraftTable,
  insertReservation,
  bindVerse,
  transitionDraft,
  fetchDraftByTokenHash,
  fetchDraftById,
  listDraftsByCreator,
  listOverdueActive,
  listStaleUnbound,
  listRecentlyEnded,
  listRedactableNames,
  redactCommunityName,
  listExcludedDraftCoordinates,
  findUnclaimedDraftForVerse,
});
